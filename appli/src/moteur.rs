//! Le moteur de correction et de traduction, lancé à part sous Node (docs/FICHE.md) : trouvé dans le dossier commun
//! par le module « moteur » du socle, lancé à la première demande, relancé s'il est tombé, arrêté après un temps sans
//! demande pour rendre sa mémoire, et avec l'appli (son entrée se ferme). Une demande JSON par ligne, une réponse par ligne, rapprochées par leur numéro : plusieurs
//! demandes vivent en même temps. L'autre bout du protocole est moteur\hote.mjs.
//!
//! Ce module ne télécharge rien (voir installation.rs) et ne garde aucun texte.

use std::collections::HashMap;
use std::ffi::OsString;
use std::fmt;
use std::io::{BufRead, BufReader, Write};
use std::path::{Path, PathBuf};
use std::process::{Child, ChildStdin, Command, Stdio};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::mpsc::{self, RecvTimeoutError, Sender};
use std::sync::{Arc, LazyLock, Mutex, MutexGuard, PoisonError, Weak};
use std::time::{Duration, Instant};

use aria_coeur::commun::Commun;
use aria_coeur::fenetre::installation::est_eleve;
use aria_coeur::mises_a_jour::Version;
use aria_coeur::moteurs::{self, Plage};
use serde_json::{Value, json};

/// Le nom sous lequel l'appli s'inscrit au registre du dossier commun.
pub const APPLI: &str = "Aria-Plume";
/// Les dossiers des deux moteurs dans le dossier commun, et les versions que cette appli sait piloter. La majeure du
/// paquet est celle du protocole (moteur\VERSION).
pub const NODE: &str = "node";
pub const PLAGE_NODE: Plage = Plage {
    minimum: (24, 0, 0),
    maximum: (25, 0, 0),
};
pub const PAQUET: &str = "aria-plume";
pub const PLAGE_MOTEUR: Plage = Plage {
    minimum: (1, 0, 0),
    maximum: (2, 0, 0),
};
/// Le dossier des modèles de traduction, avec leur version (moteur\VERSION-MODELES).
pub const MODELES: &str = "bergamot-fr-en-2.0.0";
const DELAI_DE_DEMARRAGE: Duration = Duration::from_secs(30);
/// Au-delà, le moteur est tenu pour bloqué : arrêté, puis relancé à la demande suivante.
const DELAI_DE_REPONSE: Duration = Duration::from_secs(10 * 60);
/// Sans demande pendant ce temps, le moteur est arrêté : il rend de 400 Mo à 1,1 Go. Recharger ses dictionnaires lui prend
/// 2,5 secondes (mesuré le 26/12/2026) : il s'éveille dès que la fenêtre revient (icone_moteur.rs).
const REPOS: Duration = Duration::from_secs(5 * 60);
/// Le rythme auquel une attente regarde si elle est annulée.
const PAS: Duration = Duration::from_millis(100);
const ARRETE: &str = "le moteur s'est arrêté : réessaie, il redémarre";

/// Pourquoi une demande n'a pas eu de réponse.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Echec {
    /// L'utilisateur l'a annulée.
    Annulee,
    /// Le moteur est absent, ne démarre pas, est tombé ou ne répond plus. Sans texte de l'utilisateur.
    Panne(String),
    /// Le moteur a répondu qu'il ne pouvait pas (langue non prise en charge, par exemple).
    Refus(String),
}

impl fmt::Display for Echec {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::Annulee => f.write_str("annulée"),
            Self::Panne(raison) | Self::Refus(raison) => f.write_str(raison),
        }
    }
}

/// Les demandes qui attendent leur réponse ; `None` une fois la sortie du moteur fermée.
type Attentes = Arc<Mutex<Option<HashMap<u64, Sender<Result<Value, String>>>>>>;

fn verrou<T>(mutex: &Mutex<T>) -> MutexGuard<'_, T> {
    mutex.lock().unwrap_or_else(PoisonError::into_inner)
}

/// Un moteur lancé. Le lâcher l'arrête.
struct Processus {
    enfant: Mutex<Child>,
    entree: Mutex<ChildStdin>,
    attentes: Attentes,
    prochain: AtomicU64,
    /// La dernière fois qu'une demande est partie ou s'est finie.
    servi: Mutex<Instant>,
}

impl Processus {
    fn lancer(mut commande: Command) -> Result<Self, String> {
        commande
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::null());
        #[cfg(windows)]
        {
            use std::os::windows::process::CommandExt;
            // Sans console (CREATE_NO_WINDOW).
            commande.creation_flags(0x0800_0000);
        }
        let mut enfant = commande
            .spawn()
            .map_err(|e| format!("le moteur ne démarre pas : {e}"))?;
        let (Some(entree), Some(sortie)) = (enfant.stdin.take(), enfant.stdout.take()) else {
            let _ = enfant.kill();
            return Err("le moteur ne démarre pas : ses tuyaux manquent".to_owned());
        };
        // La demande 0 est le « prêt » du moteur.
        let (pret, attente_pret) = mpsc::channel();
        let attentes: Attentes = Arc::new(Mutex::new(Some(HashMap::from([(0, pret)]))));
        let lues = Arc::clone(&attentes);
        std::thread::spawn(move || {
            for ligne in BufReader::new(sortie).lines() {
                let Ok(ligne) = ligne else { break };
                distribuer(&lues, &ligne);
            }
            // Les demandes en attente apprennent que plus rien ne viendra.
            *verrou(&lues) = None;
        });
        let processus = Self {
            enfant: Mutex::new(enfant),
            entree: Mutex::new(entree),
            attentes,
            prochain: AtomicU64::new(1),
            servi: Mutex::new(Instant::now()),
        };
        match attente_pret.recv_timeout(DELAI_DE_DEMARRAGE) {
            Ok(Ok(_)) => Ok(processus),
            _ => Err("le moteur ne démarre pas".to_owned()),
        }
    }

    fn vivant(&self) -> bool {
        matches!(verrou(&self.enfant).try_wait(), Ok(None)) && verrou(&self.attentes).is_some()
    }

    fn envoyer(&self, demande: &Value) -> bool {
        let mut entree = verrou(&self.entree);
        writeln!(entree, "{demande}")
            .and_then(|()| entree.flush())
            .is_ok()
    }

    fn oublier(&self, id: u64) {
        if let Some(attentes) = verrou(&self.attentes).as_mut() {
            attentes.remove(&id);
        }
    }

    fn noter_service(&self) {
        *verrou(&self.servi) = Instant::now();
    }

    fn arreter(&self) {
        let mut enfant = verrou(&self.enfant);
        // Un moteur déjà arrêté n'est pas une erreur ici.
        let _ = enfant.kill();
        let _ = enfant.wait();
    }
}

impl Drop for Processus {
    fn drop(&mut self) {
        self.arreter();
    }
}

/// Rend une ligne du moteur à la demande qui l'attend ; une ligne illisible ou sans demandeur est ignorée.
fn distribuer(attentes: &Attentes, ligne: &str) {
    let Ok(mut reponse) = serde_json::from_str::<Value>(ligne) else {
        return;
    };
    let Some(id) = reponse.get("id").and_then(Value::as_u64) else {
        return;
    };
    let Some(demandeur) = verrou(attentes).as_mut().and_then(|a| a.remove(&id)) else {
        return;
    };
    let issue = if reponse.get("ok").and_then(Value::as_bool) == Some(true) {
        Ok(reponse.get_mut("result").map(Value::take).unwrap_or_default())
    } else {
        Err(reponse
            .get("error")
            .and_then(Value::as_str)
            .unwrap_or("erreur du moteur")
            .to_owned())
    };
    // Le demandeur a pu renoncer entre-temps.
    let _ = demandeur.send(issue);
}

type Preparation = Box<dyn Fn() -> Result<Command, String> + Send + Sync>;

/// Le moteur en service, s'il y en a un. Une demande garde son propre `Arc` jusqu'à sa réponse.
type Place = Mutex<Option<Arc<Processus>>>;

/// Arrête le processus de `place` après `repos` sans demande. Tant qu'une demande le tient, il garde sa place : la
/// suivante n'en lance pas un deuxième à côté. Finit avec le moteur, remplacé, arrêté ou lâché.
fn veiller(place: &Weak<Place>, processus: &Weak<Processus>, repos: Duration) {
    let mut attente = repos;
    loop {
        std::thread::sleep(attente);
        let Some(place) = place.upgrade() else { return };
        // Le verrou tenu, aucune demande ne peut prendre le moteur pendant le contrôle.
        let mut garde = verrou(&place);
        let Some(actuel) = garde
            .as_ref()
            .filter(|p| std::ptr::eq(Arc::as_ptr(p), processus.as_ptr()))
        else {
            return;
        };
        let calme = verrou(&actuel.servi).elapsed();
        if Arc::strong_count(actuel) > 1 {
            attente = repos;
        } else if calme < repos {
            attente = repos - calme;
        } else {
            *garde = None;
            return;
        }
    }
}

/// Le moteur de l'appli : lancé au besoin, partagé par toutes les demandes, arrêté quand plus rien ne lui est demandé.
pub struct Moteur {
    preparer: Preparation,
    processus: Arc<Place>,
    repos: Duration,
}

impl Moteur {
    /// Un moteur que `preparer` sait lancer ; rien ne démarre avant la première demande.
    pub fn new(preparer: impl Fn() -> Result<Command, String> + Send + Sync + 'static) -> Self {
        Self {
            preparer: Box::new(preparer),
            processus: Arc::new(Mutex::new(None)),
            repos: REPOS,
        }
    }

    fn processus(&self) -> Result<Arc<Processus>, String> {
        let mut garde = verrou(&self.processus);
        if let Some(processus) = garde.as_ref().filter(|p| p.vivant()) {
            return Ok(Arc::clone(processus));
        }
        *garde = None;
        let processus = Arc::new(Processus::lancer((self.preparer)()?)?);
        *garde = Some(Arc::clone(&processus));
        let (place, veille, repos) = (
            Arc::downgrade(&self.processus),
            Arc::downgrade(&processus),
            self.repos,
        );
        std::thread::spawn(move || veiller(&place, &veille, repos));
        Ok(processus)
    }

    /// Oublie le moteur lancé : la prochaine demande relance celui du dossier commun. Les demandes en cours finissent
    /// avec l'ancien.
    pub fn oublier(&self) {
        *verrou(&self.processus) = None;
    }

    /// Lance le moteur s'il dort, et lui fait charger ses dictionnaires : la première vraie demande n'attend plus. `None`
    /// s'il est déjà là.
    pub fn eveiller(&self) -> Option<Result<Value, Echec>> {
        let la = verrou(&self.processus).as_ref().is_some_and(|p| p.vivant());
        (!la).then(|| {
            self.demander(
                json!({ "cmd": "corriger", "texte": "Bonjour.", "langue": "fr" }),
                || false,
            )
        })
    }

    /// Envoie une demande (un objet JSON avec sa commande `cmd`) et attend sa réponse, tant que `annulee` rend faux.
    ///
    /// # Errors
    /// Annulation, moteur en panne, ou refus du moteur (voir [`Echec`]).
    pub fn demander(&self, demande: Value, annulee: impl Fn() -> bool) -> Result<Value, Echec> {
        self.demander_en(demande, annulee, DELAI_DE_REPONSE)
    }

    fn demander_en(
        &self,
        demande: Value,
        annulee: impl Fn() -> bool,
        delai: Duration,
    ) -> Result<Value, Echec> {
        let processus = self.processus().map_err(Echec::Panne)?;
        processus.noter_service();
        let issue = Self::servir(&processus, demande, annulee, delai);
        processus.noter_service();
        issue
    }

    fn servir(
        processus: &Processus,
        mut demande: Value,
        annulee: impl Fn() -> bool,
        delai: Duration,
    ) -> Result<Value, Echec> {
        let id = processus.prochain.fetch_add(1, Ordering::Relaxed);
        if let Some(objet) = demande.as_object_mut() {
            objet.insert("id".to_owned(), json!(id));
        }
        let (demandeur, reponse) = mpsc::channel();
        match verrou(&processus.attentes).as_mut() {
            Some(attentes) => attentes.insert(id, demandeur),
            None => return Err(Echec::Panne(ARRETE.to_owned())),
        };
        if !processus.envoyer(&demande) {
            processus.arreter();
            return Err(Echec::Panne(ARRETE.to_owned()));
        }
        let debut = Instant::now();
        loop {
            match reponse.recv_timeout(PAS) {
                Ok(issue) => return issue.map_err(Echec::Refus),
                Err(RecvTimeoutError::Disconnected) => {
                    return Err(Echec::Panne(ARRETE.to_owned()));
                }
                Err(RecvTimeoutError::Timeout) => {}
            }
            if annulee() {
                processus.oublier(id);
                processus.envoyer(&json!({ "cmd": "annuler", "cible": id }));
                return Err(Echec::Annulee);
            }
            if debut.elapsed() >= delai {
                processus.arreter();
                return Err(Echec::Panne(
                    "le moteur ne répond plus : il a été arrêté, réessaie".to_owned(),
                ));
            }
        }
    }
}

/// Le moteur de la fenêtre.
pub static MOTEUR: LazyLock<Moteur> =
    LazyLock::new(|| Moteur::new(|| commande_depuis(&Commun::du_profil()?, est_eleve())));

/// Ce qu'il faut pour lancer le moteur, trouvé dans le dossier commun.
#[derive(Debug)]
pub struct Installe {
    node: (Version, PathBuf),
    paquet: (Version, PathBuf),
    modeles: PathBuf,
}

/// Où sont les modèles de traduction, installés ou non.
pub fn dossier_modeles(commun: &Commun) -> PathBuf {
    commun.modeles().join(MODELES)
}

/// Le `node.exe` à lancer, avec sa version.
///
/// # Errors
/// Aucun Node de la plage n'est installé, ou l'appli tourne élevée.
pub fn trouver_node(commun: &Commun, eleve: bool) -> Result<(Version, PathBuf), String> {
    moteurs::a_lancer(commun, NODE, PLAGE_NODE, eleve)
        .map(|(version, dossier)| (version, dossier.join("node.exe")))
}

/// Tout ce qu'il faut pour lancer le moteur.
///
/// # Errors
/// Une pièce manque ou est incomplète, ou l'appli tourne élevée : le texte dit quoi faire.
pub fn trouver(commun: &Commun, eleve: bool) -> Result<Installe, String> {
    let pas_pret =
        |raison| format!("Le moteur de correction n'est pas prêt : {raison}. Installe-le depuis l'Accueil.");
    let node = trouver_node(commun, eleve).map_err(pas_pret)?;
    let paquet = moteurs::a_lancer(commun, PAQUET, PLAGE_MOTEUR, eleve).map_err(pas_pret)?;
    let modeles = dossier_modeles(commun);
    if !modeles.is_dir() {
        return Err(pas_pret("les modèles de traduction manquent".to_owned()));
    }
    for fichier in [
        &node.1,
        &paquet.1.join("hote.mjs"),
        &modeles.join("registry.json"),
    ] {
        if let (false, Some(dossier)) = (fichier.is_file(), fichier.parent()) {
            return Err(format!(
                "Le moteur de correction est incomplet. Supprime « {} », puis réinstalle-le depuis l'Accueil.",
                dossier.display()
            ));
        }
    }
    Ok(Installe {
        node,
        paquet,
        modeles,
    })
}

/// Le moteur est-il installé ? Lit le disque, ne lance rien.
pub fn installe() -> bool {
    Commun::du_profil().is_ok_and(|commun| trouver(&commun, false).is_ok())
}

/// La commande qui lance le moteur installé dans le dossier commun, et l'inscription de l'appli au registre.
fn commande_depuis(commun: &Commun, eleve: bool) -> Result<Command, String> {
    let Installe {
        node,
        paquet,
        modeles,
    } = trouver(commun, eleve)?;
    // Le registre dit qui se sert de quoi ; s'il est occupé par une autre appli, ce sera pour la prochaine fois.
    let _ = moteurs::declarer_moteur(commun, APPLI, NODE, node.0);
    let _ = moteurs::declarer_moteur(commun, APPLI, PAQUET, paquet.0);
    let _ = moteurs::declarer_modele(commun, APPLI, MODELES);
    Ok(commande(&node.1, &paquet.1, &modeles))
}

/// Node bridé : le moteur lit son paquet et ses modèles, lance ses workers, et rien d'autre (ni écriture, ni autre
/// programme). Rien de l'environnement de l'appli ne change ce qui s'exécute.
pub fn commande(node: &Path, paquet: &Path, modeles: &Path) -> Command {
    let mut commande = Command::new(node);
    commande.arg("--permission");
    for dossier in [paquet, modeles] {
        let mut lecture = OsString::from("--allow-fs-read=");
        lecture.push(dossier);
        commande.arg(lecture);
    }
    commande
        .arg("--allow-worker")
        .arg(paquet.join("hote.mjs"))
        .arg(modeles)
        .current_dir(paquet)
        .env_clear();
    for nom in ["SystemRoot", "TEMP", "TMP"] {
        if let Some(valeur) = std::env::var_os(nom) {
            commande.env(nom, valeur);
        }
    }
    commande
}

#[cfg(test)]
pub(crate) mod tests {
    use super::*;
    use std::fs;
    use std::sync::atomic::AtomicBool;

    /// Un dossier temporaire, effacé à la fin du test.
    pub(crate) struct Dossier(pub(crate) PathBuf);

    impl Dossier {
        pub(crate) fn new(nom: &str) -> Self {
            let chemin = std::env::temp_dir().join(format!("aria-plume-{}-{nom}", std::process::id()));
            let _ = fs::remove_dir_all(&chemin);
            fs::create_dir_all(&chemin).unwrap();
            Self(chemin)
        }
    }

    impl Drop for Dossier {
        fn drop(&mut self) {
            let _ = fs::remove_dir_all(&self.0);
        }
    }

    /// Un faux moteur : il répond, traîne, se tait ou tombe, selon la commande.
    const FAUX: &str = r#"
import readline from "node:readline";
const repondre = (o) => process.stdout.write(JSON.stringify(o) + "\n");
const annulees = [];
const entree = readline.createInterface({ input: process.stdin });
entree.on("line", (ligne) => {
    const d = JSON.parse(ligne);
    if (d.cmd === "corriger" || d.cmd === "echo") repondre({ id: d.id, ok: true, result: process.pid });
    if (d.cmd === "lent") setTimeout(() => repondre({ id: d.id, ok: true, result: "lent" }), 3000);
    if (d.cmd === "refus") repondre({ id: d.id, ok: false, error: "refusé" });
    if (d.cmd === "tombe") process.exit(3);
    if (d.cmd === "annuler") annulees.push(d.cible);
    if (d.cmd === "annulees") repondre({ id: d.id, ok: true, result: annulees });
});
entree.on("close", () => process.exit(0));
repondre({ id: 0, ok: true, result: "prêt" });
"#;

    fn faux_moteur(dossier: &Dossier) -> Moteur {
        let script = dossier.0.join("faux.mjs");
        fs::write(&script, FAUX).unwrap();
        Moteur::new(move || {
            let mut commande = Command::new("node");
            commande.arg(&script);
            Ok(commande)
        })
    }

    fn demander(moteur: &Moteur, cmd: &str) -> Result<Value, Echec> {
        moteur.demander(json!({ "cmd": cmd }), || false)
    }

    #[test]
    fn les_demandes_sont_servies_par_le_meme_moteur() {
        let dossier = Dossier::new("sert");
        let moteur = faux_moteur(&dossier);
        let premier = demander(&moteur, "echo").unwrap();
        assert_eq!(demander(&moteur, "echo").unwrap(), premier);
        assert_eq!(demander(&moteur, "refus"), Err(Echec::Refus("refusé".to_owned())));
    }

    #[test]
    fn un_moteur_arrete_est_relance_a_la_demande_suivante() {
        let dossier = Dossier::new("relance");
        let moteur = faux_moteur(&dossier);
        let premier = demander(&moteur, "echo").unwrap();
        assert!(matches!(demander(&moteur, "tombe"), Err(Echec::Panne(_))));
        let deuxieme = demander(&moteur, "echo").unwrap();
        assert_ne!(deuxieme, premier);
        // Tué entre deux demandes : la suivante est servie sans erreur.
        verrou(&moteur.processus).as_ref().unwrap().arreter();
        assert_ne!(demander(&moteur, "echo").unwrap(), deuxieme);
    }

    fn attendre_l_arret(moteur: &Moteur) {
        let debut = Instant::now();
        while verrou(&moteur.processus).is_some() {
            assert!(
                debut.elapsed() < Duration::from_secs(10),
                "le moteur ne s'arrête pas"
            );
            std::thread::sleep(Duration::from_millis(50));
        }
    }

    #[test]
    fn un_moteur_sans_demande_est_arrete_puis_relance() {
        let dossier = Dossier::new("repos");
        let mut moteur = faux_moteur(&dossier);
        moteur.repos = Duration::from_secs(2);
        let premier = demander(&moteur, "echo").unwrap();
        let processus = Arc::downgrade(verrou(&moteur.processus).as_ref().unwrap());
        // Chaque demande repousse l'arrêt.
        for _ in 0..5 {
            std::thread::sleep(Duration::from_millis(500));
            assert_eq!(demander(&moteur, "echo").unwrap(), premier);
        }
        attendre_l_arret(&moteur);
        // Plus personne ne le tient : il est tué, sa mémoire rendue.
        assert!(processus.upgrade().is_none());
        assert_ne!(demander(&moteur, "echo").unwrap(), premier);
    }

    #[test]
    fn une_demande_plus_longue_que_le_repos_garde_son_moteur() {
        let dossier = Dossier::new("repos-lent");
        let mut moteur = faux_moteur(&dossier);
        moteur.repos = Duration::from_secs(1);
        let premier = demander(&moteur, "echo").unwrap();
        std::thread::scope(|portee| {
            let lente = portee.spawn(|| demander(&moteur, "lent"));
            std::thread::sleep(Duration::from_secs(2));
            assert_eq!(
                demander(&moteur, "echo").unwrap(),
                premier,
                "un deuxième moteur a été lancé"
            );
            assert_eq!(lente.join().unwrap(), Ok(json!("lent")));
        });
        attendre_l_arret(&moteur);
    }

    #[test]
    fn un_moteur_endormi_s_eveille_une_seule_fois() {
        let dossier = Dossier::new("eveil");
        let moteur = faux_moteur(&dossier);
        let premier = moteur.eveiller().unwrap().unwrap();
        assert!(moteur.eveiller().is_none(), "il était déjà là");
        assert_eq!(demander(&moteur, "echo").unwrap(), premier);
    }

    #[test]
    fn des_demandes_simultanees_ne_se_bloquent_pas() {
        let dossier = Dossier::new("simultanees");
        let moteur = faux_moteur(&dossier);
        demander(&moteur, "echo").unwrap();
        std::thread::scope(|portee| {
            let lente = portee.spawn(|| demander(&moteur, "lent"));
            std::thread::sleep(Duration::from_millis(300));
            demander(&moteur, "echo").unwrap();
            assert!(!lente.is_finished(), "la demande rapide a attendu la lente");
            assert_eq!(lente.join().unwrap(), Ok(json!("lent")));
        });
    }

    #[test]
    fn une_demande_annulee_rend_la_main_et_previent_le_moteur() {
        let dossier = Dossier::new("annule");
        let moteur = faux_moteur(&dossier);
        demander(&moteur, "echo").unwrap();
        let drapeau = AtomicBool::new(false);
        let debut = Instant::now();
        std::thread::scope(|portee| {
            portee.spawn(|| {
                std::thread::sleep(Duration::from_millis(300));
                drapeau.store(true, Ordering::SeqCst);
            });
            let issue = moteur.demander(json!({ "cmd": "lent" }), || drapeau.load(Ordering::SeqCst));
            assert_eq!(issue, Err(Echec::Annulee));
        });
        assert!(debut.elapsed() < Duration::from_secs(2));
        // La demande « lent » était la deuxième.
        assert_eq!(demander(&moteur, "annulees").unwrap(), json!([2]));
    }

    #[test]
    fn un_moteur_muet_est_arrete_puis_relance() {
        let dossier = Dossier::new("muet");
        let moteur = faux_moteur(&dossier);
        let premier = demander(&moteur, "echo").unwrap();
        let issue = moteur.demander_en(json!({ "cmd": "rien" }), || false, Duration::from_millis(500));
        assert!(matches!(issue, Err(Echec::Panne(_))));
        assert_ne!(demander(&moteur, "echo").unwrap(), premier);
    }

    #[test]
    fn un_moteur_qui_ne_demarre_pas_se_dit() {
        let dossier = Dossier::new("demarre-pas");
        let absent = dossier.0.join("absent.mjs");
        let moteur = Moteur::new(move || {
            let mut commande = Command::new("node");
            commande.arg(&absent);
            Ok(commande)
        });
        assert_eq!(
            demander(&moteur, "echo"),
            Err(Echec::Panne("le moteur ne démarre pas".to_owned()))
        );
    }

    #[test]
    fn un_moteur_absent_hors_plage_ou_incomplet_se_dit_avec_quoi_faire() {
        let dossier = Dossier::new("absent");
        let commun = Commun::a(&dossier.0);
        let refus = commande_depuis(&commun, false).unwrap_err();
        assert!(refus.contains("node") && refus.contains("Installe-le"), "{refus}");
        // Une version majeure inconnue n'est pas lancée.
        fs::create_dir_all(commun.moteurs().join("node").join("24.1.0")).unwrap();
        fs::create_dir_all(commun.moteurs().join("aria-plume").join("2.0.0")).unwrap();
        let refus = commande_depuis(&commun, false).unwrap_err();
        assert!(refus.contains("aria-plume") && refus.contains("2.0.0"), "{refus}");
        fs::create_dir_all(commun.moteurs().join("aria-plume").join("1.0.0")).unwrap();
        let refus = commande_depuis(&commun, false).unwrap_err();
        assert!(refus.contains("modèles"), "{refus}");
        fs::create_dir_all(dossier_modeles(&commun)).unwrap();
        let refus = commande_depuis(&commun, false).unwrap_err();
        assert!(refus.contains("incomplet"), "{refus}");
        // Élevée, l'appli ne lance rien depuis le dossier commun.
        assert!(commande_depuis(&commun, true).unwrap_err().contains("élevée"));
    }

    #[test]
    fn la_version_du_paquet_est_dans_la_plage_acceptee() {
        let version = include_str!("../../moteur/VERSION").trim();
        let majeure: u32 = version.split('.').next().unwrap().parse().unwrap();
        assert_eq!(majeure, PLAGE_MOTEUR.minimum.0, "{version}");
        let modeles = include_str!("../../moteur/VERSION-MODELES").trim();
        assert_eq!(MODELES, format!("bergamot-fr-en-{modeles}"));
    }

    #[test]
    fn le_vrai_moteur_sert_avec_les_options_de_l_appli() {
        let dossier = Dossier::new("vrai");
        let racine = Path::new(env!("CARGO_MANIFEST_DIR")).join("..");
        let assemblage = Command::new("node")
            .arg(racine.join("moteur").join("paquet.mjs"))
            .arg(&dossier.0)
            .output()
            .unwrap();
        assert!(
            assemblage.status.success(),
            "{}",
            String::from_utf8_lossy(&assemblage.stderr)
        );
        let commun = Commun::a(&dossier.0);
        let paquet = commun
            .moteurs()
            .join(PAQUET)
            .join(include_str!("../../moteur/VERSION").trim());
        let modeles = dossier_modeles(&commun);
        let moteur = Moteur::new(move || Ok(commande(Path::new("node"), &paquet, &modeles)));
        let reponse = moteur
            .demander(
                json!({ "cmd": "corriger", "texte": "Il à fini.", "langue": "auto" }),
                || false,
            )
            .unwrap();
        let fautes = reponse.get("matches").and_then(Value::as_array).unwrap();
        assert_eq!(fautes.len(), 1, "{reponse}");
    }
}
