//! Le moteur de correction et de traduction, lancé à part sous Node (docs/FICHE.md) : trouvé dans le dossier commun
//! par le module « moteur » du socle, lancé à la première demande, relancé s'il est tombé, arrêté avec l'appli (son
//! entrée se ferme). Une demande JSON par ligne, une réponse par ligne, rapprochées par leur numéro : plusieurs
//! demandes vivent en même temps. L'autre bout du protocole est moteur\hote.mjs.
//!
//! Ce module ne télécharge rien et ne garde aucun texte.

use std::collections::HashMap;
use std::ffi::OsString;
use std::fmt;
use std::io::{BufRead, BufReader, Write};
use std::path::Path;
use std::process::{Child, ChildStdin, Command, Stdio};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::mpsc::{self, RecvTimeoutError, Sender};
use std::sync::{Arc, LazyLock, Mutex, MutexGuard, PoisonError};
use std::time::{Duration, Instant};

use aria_coeur::commun::Commun;
use aria_coeur::moteurs::{self, Plage};
use serde_json::{Value, json};

/// Le nom sous lequel l'appli s'inscrit au registre du dossier commun.
const APPLI: &str = "Aria-Plume";
/// La version majeure du paquet du moteur que cette appli sait piloter (moteur\VERSION).
const VERSION_MOTEUR: (u32, u32, u32) = (1, 0, 0);
const VERSION_NODE: (u32, u32, u32) = (24, 0, 0);
const DELAI_DE_DEMARRAGE: Duration = Duration::from_secs(30);
/// Au-delà, le moteur est tenu pour bloqué : arrêté, puis relancé à la demande suivante.
const DELAI_DE_REPONSE: Duration = Duration::from_secs(10 * 60);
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

/// Le moteur de l'appli : lancé au besoin, partagé par toutes les demandes.
pub struct Moteur {
    preparer: Preparation,
    processus: Mutex<Option<Arc<Processus>>>,
}

impl Moteur {
    /// Un moteur que `preparer` sait lancer ; rien ne démarre avant la première demande.
    pub fn new(preparer: impl Fn() -> Result<Command, String> + Send + Sync + 'static) -> Self {
        Self {
            preparer: Box::new(preparer),
            processus: Mutex::new(None),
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
        Ok(processus)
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
        mut demande: Value,
        annulee: impl Fn() -> bool,
        delai: Duration,
    ) -> Result<Value, Echec> {
        let processus = self.processus().map_err(Echec::Panne)?;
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
    LazyLock::new(|| Moteur::new(|| commande_depuis(&Commun::du_profil()?, droits_administrateur())));

/// L'appli tourne-t-elle avec les droits administrateur ? Le socle ne le dit qu'avec son module « droits » : cette
/// fonction se retirera quand il le dira sans lui (Aria-Modele, issue 342).
#[cfg(windows)]
#[allow(unsafe_code)]
fn droits_administrateur() -> bool {
    // SAFETY : fonction sans paramètre, qui ne fait que lire le jeton du processus.
    unsafe { windows::Win32::UI::Shell::IsUserAnAdmin() }.as_bool()
}

#[cfg(not(windows))]
fn droits_administrateur() -> bool {
    false
}

/// La commande qui lance le moteur installé dans le dossier commun, et l'inscription de l'appli au registre.
fn commande_depuis(commun: &Commun, eleve: bool) -> Result<Command, String> {
    let trouver = |moteur: &str, minimum| {
        moteurs::a_lancer(commun, moteur, Plage::majeure(minimum), eleve).map_err(|raison| {
            format!(
                "Le moteur de correction n'est pas prêt : {raison}. Installe-le dans « {} », puis réessaie.",
                commun.moteurs().display()
            )
        })
    };
    let (version_node, node) = trouver("node", VERSION_NODE)?;
    let (version_moteur, paquet) = trouver("aria-plume", VERSION_MOTEUR)?;
    let node = node.join("node.exe");
    if !node.is_file() || !paquet.join("hote.mjs").is_file() {
        return Err(format!(
            "Le moteur de correction est incomplet. Supprime « {} » et « {} », puis réinstalle-le.",
            node.display(),
            paquet.display()
        ));
    }
    // Le registre dit qui se sert de quoi ; s'il est occupé par une autre appli, ce sera pour la prochaine fois.
    let _ = moteurs::declarer_moteur(commun, APPLI, "node", version_node);
    let _ = moteurs::declarer_moteur(commun, APPLI, "aria-plume", version_moteur);
    Ok(commande(&node, &paquet))
}

/// Node bridé : le moteur lit son paquet, lance ses workers, et rien d'autre (ni écriture, ni autre programme). Rien
/// de l'environnement de l'appli ne change ce qui s'exécute.
fn commande(node: &Path, paquet: &Path) -> Command {
    let mut lecture = OsString::from("--allow-fs-read=");
    lecture.push(paquet);
    let mut commande = Command::new(node);
    commande
        .arg("--permission")
        .arg(lecture)
        .arg("--allow-worker")
        .arg(paquet.join("hote.mjs"))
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
mod tests {
    use super::*;
    use std::fs;
    use std::path::PathBuf;
    use std::sync::atomic::AtomicBool;

    /// Un dossier temporaire, effacé à la fin du test.
    struct Dossier(PathBuf);

    impl Dossier {
        fn new(nom: &str) -> Self {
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
    if (d.cmd === "echo") repondre({ id: d.id, ok: true, result: process.pid });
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
        assert!(
            refus.contains("node") && refus.contains("puis réessaie"),
            "{refus}"
        );
        // Une version majeure inconnue n'est pas lancée.
        fs::create_dir_all(commun.moteurs().join("node").join("24.1.0")).unwrap();
        fs::create_dir_all(commun.moteurs().join("aria-plume").join("2.0.0")).unwrap();
        let refus = commande_depuis(&commun, false).unwrap_err();
        assert!(refus.contains("aria-plume") && refus.contains("2.0.0"), "{refus}");
        fs::create_dir_all(commun.moteurs().join("aria-plume").join("1.0.0")).unwrap();
        let refus = commande_depuis(&commun, false).unwrap_err();
        assert!(refus.contains("incomplet"), "{refus}");
        // Élevée, l'appli ne lance rien depuis le dossier commun.
        assert!(commande_depuis(&commun, true).unwrap_err().contains("élevée"));
    }

    #[test]
    fn la_version_du_paquet_est_dans_la_plage_acceptee() {
        let version = include_str!("../../moteur/VERSION").trim();
        let majeure: u32 = version.split('.').next().unwrap().parse().unwrap();
        assert_eq!(majeure, VERSION_MOTEUR.0, "{version}");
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
        let paquet = dossier.0.join(include_str!("../../moteur/VERSION").trim());
        let moteur = Moteur::new(move || Ok(commande(Path::new("node"), &paquet)));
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
