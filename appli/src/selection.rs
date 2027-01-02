//! Corriger la sélection : le raccourci global prend le texte sélectionné dans un autre logiciel, et « Renvoyer » le
//! remplace là-bas par le texte corrigé. Tout passe par le presse-papiers, comme une copie et un collage à la main ; il est
//! remis tel qu'il était.
//!
//! Le déroulement est ici, et se teste sans Windows ([`Bureau`]) ; les frappes et les fenêtres sont dans `systeme.rs`, le
//! presse-papiers dans `presse_papiers.rs`. Ni le texte ni le titre de la fenêtre d'origine ne vont au journal.

mod presse_papiers;
mod systeme;

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Mutex, MutexGuard, PoisonError};
use std::time::Duration;

use aria_coeur::fenetre::{Etat, FENETRE, ramener};
use aria_coeur::journal;
use aria_coeur::raccourcis::RaccourciDeclare;
use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager, State};

use crate::commandes::TEXTE_MAXIMAL;

/// Le nom du raccourci dans `reglages.json`, et celui de sa ligne dans le menu de l'icône.
pub const CORRIGER: &str = "corriger-selection";
/// Celle de la 0.41.
pub const PAR_DEFAUT: &str = "Alt+Maj+C";
pub const RACCOURCIS: &[RaccourciDeclare] = &[RaccourciDeclare {
    id: CORRIGER,
    description: "Corriger la sélection",
    par_defaut: Some(PAR_DEFAUT),
}];

/// L'événement qui dit à la fenêtre qu'une sélection l'attend. Il ne porte pas le texte, qu'elle vient lire.
const EVENEMENT: &str = "selection";

/// Le pas des attentes, et ce qu'on laisse à un logiciel pour copier. Une copie prend d'ordinaire moins de 100 ms.
const PAS: Duration = Duration::from_millis(25);
const PAS_DE_COPIE: u32 = 48;
/// Une fois le presse-papiers changé, le texte peut n'y arriver qu'en second.
const PAS_DE_LECTURE: u32 = 12;
/// Le menu de l'icône se range, puis Windows rend la main au logiciel d'avant.
const PAS_DE_RETOUR: u32 = 24;

/// Une fenêtre d'un autre logiciel.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Cible {
    poignee: isize,
    processus: u32,
    titre: String,
    /// Ctrl+C y arrête la commande en cours quand rien n'est sélectionné, et une sélection ne s'y remplace pas.
    terminal: bool,
}

/// Qui tient le premier plan.
#[derive(Debug, Clone, PartialEq, Eq)]
enum Devant {
    Plume,
    /// Rien à copier : la barre des tâches, ou aucune fenêtre.
    Personne,
    Autre(Cible),
}

/// Ce qu'est devenu un texte offert au collage.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Offre {
    Pris,
    /// Personne ne l'a lu : le logiciel n'a pas collé.
    Ignore,
    /// Un autre programme a pris le presse-papiers entre-temps : il est à lui.
    Remplace,
    /// Le presse-papiers ou les frappes ont été refusés.
    Refuse,
}

/// Pourquoi le texte n'a pas été pris, ou n'est pas reparti.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Refus {
    Rien,
    PasDuTexte,
    TropLong,
    Protegee,
    /// Le presse-papiers est tenu par un autre programme, ou trop plein pour être remis ensuite.
    PressePapiers,
    Frappes,
    Fermee,
    PasDevant,
    PasPris,
}

impl Refus {
    /// Pour l'utilisateur. `titre` : la fenêtre d'origine ; vide si on ne la connaît pas.
    fn dire(self, titre: &str) -> String {
        let dans = if titre.is_empty() {
            String::new()
        } else {
            format!(" dans « {titre} »")
        };
        let garde = "Il est dans le presse-papiers : colle-le avec Ctrl+V.";
        match self {
            Self::Rien => format!("Rien n'est sélectionné{dans} : choisis du texte, puis recommence."),
            Self::PasDuTexte => format!("Ce qui est sélectionné{dans} n'est pas du texte."),
            Self::TropLong => {
                format!("La sélection dépasse {TEXTE_MAXIMAL} caractères : prends-la en plusieurs fois.")
            }
            Self::Protegee => {
                "Ce logiciel tourne en administrateur : Windows interdit d'y copier. Copie ton texte \
                               toi-même, puis colle-le ici."
                    .to_owned()
            }
            Self::PressePapiers => {
                "Le presse-papiers est occupé, ou trop plein pour être remis après : copie et colle \
                                    ton texte toi-même."
                    .to_owned()
            }
            Self::Frappes => "Windows a refusé la copie ou le collage : fais-les toi-même.".to_owned(),
            Self::Fermee => {
                format!("Le texte n'a pas pu repartir : la fenêtre d'origine est fermée. {garde}")
            }
            Self::PasDevant => {
                format!("Le texte n'a pas pu repartir : la fenêtre d'origine ne revient pas devant. {garde}")
            }
            Self::PasPris => format!("Le logiciel d'origine n'a pas pris le texte. {garde}"),
        }
    }

    /// Pour le journal : la raison seule.
    fn noter(self) -> &'static str {
        match self {
            Self::Rien => "rien de sélectionné",
            Self::PasDuTexte => "la sélection n'est pas du texte",
            Self::TropLong => "sélection trop longue",
            Self::Protegee => "logiciel en administrateur",
            Self::PressePapiers => "presse-papiers occupé ou trop plein",
            Self::Frappes => "frappes refusées par Windows",
            Self::Fermee => "fenêtre d'origine fermée",
            Self::PasDevant => "fenêtre d'origine impossible à ramener",
            Self::PasPris => "texte pas pris par le logiciel d'origine",
        }
    }
}

/// Ce que le déroulement demande à Windows.
trait Bureau {
    /// Le presse-papiers, mis de côté.
    type Contenu;

    fn devant(&self) -> Devant;
    fn existe(&self, cible: &Cible) -> bool;
    /// Windows laisse passer nos frappes vers cette fenêtre.
    fn accessible(&self, cible: &Cible) -> bool;
    fn ramener(&self, cible: &Cible) -> bool;
    /// Attend que les touches du raccourci soient relâchées : sinon Ctrl+C deviendrait Ctrl+Alt+Maj+C.
    fn attendre_les_mains(&self);
    fn frapper_copier(&self, cible: &Cible) -> bool;
    /// Pose le texte dans le presse-papiers, frappe Ctrl+V, et attend de savoir s'il a été lu.
    fn offrir(&self, texte: &str, cible: &Cible) -> Offre;
    fn mettre_de_cote(&self) -> Option<Self::Contenu>;
    fn remettre(&self, contenu: Self::Contenu) -> bool;
    /// Change à chaque écriture dans le presse-papiers.
    fn numero(&self) -> u32;
    fn lire(&self) -> Option<String>;
    fn deposer(&self, texte: &str) -> bool;
    fn attendre(&self, duree: Duration);
}

/// La fenêtre à lire. Depuis le menu de l'icône, le logiciel d'avant met un instant à revenir devant.
fn viser(bureau: &impl Bureau, depuis_le_menu: bool) -> Devant {
    let mut devant = bureau.devant();
    if depuis_le_menu {
        for _ in 0..PAS_DE_RETOUR {
            if matches!(devant, Devant::Autre(_)) {
                break;
            }
            bureau.attendre(PAS);
            devant = bureau.devant();
        }
    }
    devant
}

/// Copie la sélection de `cible`. Le presse-papiers n'est touché que si le logiciel copie quelque chose.
fn copier(bureau: &impl Bureau, cible: &Cible) -> Result<String, Refus> {
    if !bureau.accessible(cible) {
        return Err(Refus::Protegee);
    }
    let avant = bureau.mettre_de_cote().ok_or(Refus::PressePapiers)?;
    bureau.attendre_les_mains();
    let numero = bureau.numero();
    if !bureau.frapper_copier(cible) {
        return Err(Refus::Frappes);
    }
    let change = (0..PAS_DE_COPIE).any(|_| {
        bureau.attendre(PAS);
        bureau.numero() != numero
    });
    if !change {
        return Err(Refus::Rien);
    }
    let mut lu = bureau.lire();
    for _ in 0..PAS_DE_LECTURE {
        if lu.is_some() {
            break;
        }
        bureau.attendre(PAS);
        lu = bureau.lire();
    }
    // Un échec laisse la sélection dans le presse-papiers, comme une copie à la main : rien à dire de plus.
    let _ = bureau.remettre(avant);
    let texte = lu.ok_or(Refus::PasDuTexte)?;
    if texte.trim().is_empty() {
        return Err(Refus::Rien);
    }
    if texte.chars().count() > TEXTE_MAXIMAL {
        return Err(Refus::TropLong);
    }
    // Les fins de ligne de l'éditeur ; celles de Windows reviennent au renvoi.
    Ok(texte.replace("\r\n", "\n").replace('\r', "\n"))
}

/// Colle `texte` à la place de la sélection de `cible`. Un texte qui ne part pas reste dans le presse-papiers.
fn coller(bureau: &impl Bureau, cible: &Cible, texte: &str) -> Result<(), Refus> {
    let texte = texte.replace("\r\n", "\n").replace('\n', "\r\n");
    let garder = |refus: Refus| {
        if bureau.deposer(&texte) {
            Err(refus)
        } else {
            Err(Refus::PressePapiers)
        }
    };
    if !bureau.existe(cible) {
        return garder(Refus::Fermee);
    }
    let avant = bureau.mettre_de_cote().ok_or(Refus::PressePapiers)?;
    // « Renvoyer » se fait aussi par Ctrl+Entrée.
    bureau.attendre_les_mains();
    if !bureau.ramener(cible) {
        return garder(Refus::PasDevant);
    }
    match bureau.offrir(&texte, cible) {
        Offre::Pris => {
            let _ = bureau.remettre(avant);
            Ok(())
        }
        Offre::Remplace => Ok(()),
        Offre::Ignore => garder(Refus::PasPris),
        Offre::Refuse => garder(Refus::Frappes),
    }
}

/// Ce que la fenêtre vient lire après le raccourci.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Prise {
    numero: u32,
    /// `null` si rien n'a pu être pris : `message` dit pourquoi.
    texte: Option<String>,
    /// Le titre de la fenêtre d'origine.
    source: String,
    /// Le texte peut repartir. Faux pour un terminal, qui ne remplace pas ce qu'on y sélectionne.
    renvoyable: bool,
    message: String,
}

/// La dernière sélection : celle que la fenêtre n'a pas encore lue, et d'où elle vient.
#[derive(Default)]
struct Suivi {
    numero: u32,
    attente: Option<Prise>,
    origine: Option<Cible>,
}

impl Suivi {
    fn noter(&mut self, cible: Option<Cible>, issue: Result<String, Refus>) {
        let source = cible.as_ref().map(|c| c.titre.clone()).unwrap_or_default();
        let (texte, message) = match issue {
            Ok(texte) => (Some(texte), String::new()),
            Err(refus) => (None, refus.dire(&source)),
        };
        // Un raccourci sans effet ne fait pas oublier d'où vient le texte déjà ouvert.
        if texte.is_some() {
            self.numero = self.numero.wrapping_add(1);
            self.origine = cible.filter(|c| !c.terminal);
        }
        self.attente = Some(Prise {
            numero: self.numero,
            renvoyable: texte.is_some() && self.origine.is_some(),
            texte,
            source,
            message,
        });
    }

    /// D'où vient la sélection `numero` ; rien si elle est déjà repartie, ou si une autre l'a remplacée.
    fn origine(&self, numero: u32) -> Option<Cible> {
        self.origine.clone().filter(|_| numero == self.numero)
    }
}

static SUIVI: Mutex<Suivi> = Mutex::new(Suivi {
    numero: 0,
    attente: None,
    origine: None,
});
/// Une prise ou un renvoi à la fois : les deux tiennent le presse-papiers.
static OCCUPE: AtomicBool = AtomicBool::new(false);

fn suivi() -> MutexGuard<'static, Suivi> {
    SUIVI.lock().unwrap_or_else(PoisonError::into_inner)
}

/// Rend la place quand la prise ou le renvoi se termine.
struct Tour;

impl Tour {
    fn prendre() -> Option<Self> {
        (!OCCUPE.swap(true, Ordering::AcqRel)).then_some(Self)
    }
}

impl Drop for Tour {
    fn drop(&mut self) {
        OCCUPE.store(false, Ordering::Release);
    }
}

fn consigner(app: &AppHandle, refus: Refus) {
    if let Some(etat) = app.try_state::<Etat>() {
        journal::consigner(&etat.dossier, "sélection", refus.noter());
    }
}

/// Prend la sélection du logiciel au premier plan et l'ouvre dans la page Correction. Sur un fil à part : le raccourci et
/// le menu n'attendent pas la copie.
pub fn corriger(app: &AppHandle, depuis_le_menu: bool) {
    let Some(tour) = Tour::prendre() else {
        return;
    };
    let app = app.clone();
    std::thread::spawn(move || {
        let _tour = tour;
        let bureau = systeme::Windows;
        let (cible, issue) = match viser(&bureau, depuis_le_menu) {
            // Depuis Plume elle-même, rien à prendre.
            Devant::Plume => return ramener(&app),
            Devant::Personne => (None, Err(Refus::Rien)),
            Devant::Autre(cible) => {
                let issue = copier(&bureau, &cible);
                (Some(cible), issue)
            }
        };
        if let Err(refus) = &issue {
            consigner(&app, *refus);
        }
        suivi().noter(cible, issue);
        ramener(&app);
        let _ = app.emit_to(FENETRE, "aller-a", "correction");
        let _ = app.emit_to(FENETRE, EVENEMENT, ());
    });
}

/// La sélection que la fenêtre n'a pas encore lue ; elle ne se lit qu'une fois.
#[tauri::command]
pub fn lire_selection() -> Option<Prise> {
    suivi().attente.take()
}

/// Remplace la sélection d'origine par le texte corrigé, puis range la fenêtre. `numero` : celui de la [`Prise`] ; une
/// sélection ne se remplace qu'une fois.
#[tauri::command(async)]
pub fn renvoyer_selection(
    app: AppHandle,
    etat: State<'_, Etat>,
    numero: u32,
    texte: String,
) -> Result<(), String> {
    if texte.trim().is_empty() || texte.chars().count() > TEXTE_MAXIMAL {
        return Err(format!(
            "le texte à renvoyer est vide, ou dépasse {TEXTE_MAXIMAL} caractères"
        ));
    }
    let Some(_tour) = Tour::prendre() else {
        return Err("un renvoi est déjà en cours".to_owned());
    };
    let cible = suivi().origine(numero).ok_or_else(|| {
        "ce texte est déjà reparti : sélectionne-le de nouveau, puis refais le raccourci".to_owned()
    })?;
    if let Err(refus) = coller(&systeme::Windows, &cible, &texte) {
        journal::consigner(&etat.dossier, "sélection", refus.noter());
        ramener(&app);
        return Err(refus.dire(&cible.titre));
    }
    suivi().origine = None;
    // Comme sa croix : elle se range dans l'icône, et l'interface sait qu'elle ne se voit plus.
    if let Some(fenetre) = app.get_webview_window(FENETRE) {
        let _ = fenetre.close();
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::cell::{Cell, RefCell};
    use std::collections::VecDeque;

    /// Un autre logiciel et un presse-papiers, en mémoire. Le presse-papiers est un texte, ou une image (`None`).
    struct Faux {
        devant: RefCell<VecDeque<Devant>>,
        selection: Option<Option<&'static str>>,
        contenu: RefCell<Option<String>>,
        numero: Cell<u32>,
        accessible: bool,
        existe: bool,
        revient: bool,
        offre: Offre,
        libre: bool,
        recu: RefCell<Option<String>>,
        frappes: Cell<u32>,
        mains: Cell<u32>,
    }

    impl Faux {
        fn new(selection: Option<Option<&'static str>>) -> Self {
            Self {
                devant: RefCell::new(VecDeque::from([Devant::Autre(cible())])),
                selection,
                contenu: RefCell::new(Some("à garder".to_owned())),
                numero: Cell::new(7),
                accessible: true,
                existe: true,
                revient: true,
                offre: Offre::Pris,
                libre: true,
                recu: RefCell::new(None),
                frappes: Cell::new(0),
                mains: Cell::new(0),
            }
        }

        fn ecrire(&self, contenu: Option<&str>) {
            *self.contenu.borrow_mut() = contenu.map(str::to_owned);
            self.numero.set(self.numero.get() + 1);
        }

        fn presse_papiers(&self) -> Option<String> {
            self.contenu.borrow().clone()
        }
    }

    impl Bureau for Faux {
        type Contenu = Option<String>;

        fn devant(&self) -> Devant {
            let mut suite = self.devant.borrow_mut();
            let premier = suite.front().cloned().unwrap_or(Devant::Personne);
            if suite.len() > 1 {
                suite.pop_front();
            }
            premier
        }
        fn existe(&self, _: &Cible) -> bool {
            self.existe
        }
        fn accessible(&self, _: &Cible) -> bool {
            self.accessible
        }
        fn ramener(&self, _: &Cible) -> bool {
            self.revient
        }
        fn attendre_les_mains(&self) {
            self.mains.set(self.mains.get() + 1);
        }
        fn frapper_copier(&self, _: &Cible) -> bool {
            self.frappes.set(self.frappes.get() + 1);
            if let Some(copie) = self.selection {
                self.ecrire(copie);
            }
            true
        }
        fn offrir(&self, texte: &str, _: &Cible) -> Offre {
            self.ecrire(Some(texte));
            match self.offre {
                Offre::Pris => *self.recu.borrow_mut() = Some(texte.to_owned()),
                Offre::Remplace => self.ecrire(Some("copié par un autre")),
                Offre::Ignore | Offre::Refuse => {}
            }
            self.offre
        }
        fn mettre_de_cote(&self) -> Option<Self::Contenu> {
            self.libre.then(|| self.presse_papiers())
        }
        fn remettre(&self, contenu: Self::Contenu) -> bool {
            self.ecrire(contenu.as_deref());
            true
        }
        fn numero(&self) -> u32 {
            self.numero.get()
        }
        fn lire(&self) -> Option<String> {
            self.presse_papiers()
        }
        fn deposer(&self, texte: &str) -> bool {
            self.ecrire(Some(texte));
            true
        }
        fn attendre(&self, _: Duration) {}
    }

    fn cible() -> Cible {
        Cible {
            poignee: 42,
            processus: 4242,
            titre: "Note - Bloc-notes".to_owned(),
            terminal: false,
        }
    }

    #[test]
    fn la_selection_est_prise_et_le_presse_papiers_remis() {
        let bureau = Faux::new(Some(Some("Bonjour,\r\nles serveur\r")));
        assert_eq!(copier(&bureau, &cible()).unwrap(), "Bonjour,\nles serveur\n");
        assert_eq!(bureau.presse_papiers().as_deref(), Some("à garder"));
        assert_eq!(bureau.mains.get(), 1, "les touches du raccourci sont attendues");
    }

    #[test]
    fn rien_de_selectionne_ne_touche_pas_au_presse_papiers() {
        let bureau = Faux::new(None);
        assert_eq!(copier(&bureau, &cible()), Err(Refus::Rien));
        assert_eq!((bureau.numero(), bureau.frappes.get()), (7, 1));
    }

    #[test]
    fn une_image_ou_des_blancs_ne_se_corrigent_pas() {
        let image = Faux::new(Some(None));
        assert_eq!(copier(&image, &cible()), Err(Refus::PasDuTexte));
        assert_eq!(image.presse_papiers().as_deref(), Some("à garder"));
        assert_eq!(
            copier(&Faux::new(Some(Some(" \r\n"))), &cible()),
            Err(Refus::Rien)
        );
    }

    #[test]
    fn un_logiciel_protege_ou_un_presse_papiers_occupe_ne_recoit_aucune_frappe() {
        let mut bureau = Faux::new(Some(Some("texte")));
        bureau.accessible = false;
        assert_eq!(copier(&bureau, &cible()), Err(Refus::Protegee));
        bureau.accessible = true;
        bureau.libre = false;
        assert_eq!(copier(&bureau, &cible()), Err(Refus::PressePapiers));
        assert_eq!(coller(&bureau, &cible(), "texte"), Err(Refus::PressePapiers));
        assert_eq!((bureau.frappes.get(), bureau.numero()), (0, 7));
    }

    #[test]
    fn le_texte_repart_avec_les_fins_de_ligne_de_windows() {
        let bureau = Faux::new(None);
        assert_eq!(coller(&bureau, &cible(), "Bonjour,\nles serveurs\r\nfin"), Ok(()));
        assert_eq!(
            bureau.recu.borrow().as_deref(),
            Some("Bonjour,\r\nles serveurs\r\nfin")
        );
        assert_eq!(bureau.presse_papiers().as_deref(), Some("à garder"));
    }

    #[test]
    fn un_texte_qui_ne_part_pas_reste_dans_le_presse_papiers() {
        for (existe, revient, offre, attendu) in [
            (false, true, Offre::Pris, Refus::Fermee),
            (true, false, Offre::Pris, Refus::PasDevant),
            (true, true, Offre::Ignore, Refus::PasPris),
            (true, true, Offre::Refuse, Refus::Frappes),
        ] {
            let mut bureau = Faux::new(None);
            (bureau.existe, bureau.revient, bureau.offre) = (existe, revient, offre);
            assert_eq!(coller(&bureau, &cible(), "corrigé"), Err(attendu));
            assert_eq!(bureau.presse_papiers().as_deref(), Some("corrigé"), "{attendu:?}");
        }
    }

    #[test]
    fn ce_qu_un_autre_programme_copie_entre_temps_est_garde() {
        let mut bureau = Faux::new(None);
        bureau.offre = Offre::Remplace;
        assert_eq!(coller(&bureau, &cible(), "corrigé"), Ok(()));
        assert_eq!(bureau.presse_papiers().as_deref(), Some("copié par un autre"));
    }

    #[test]
    fn depuis_le_menu_le_logiciel_d_avant_est_attendu() {
        let suite = [Devant::Plume, Devant::Personne, Devant::Autre(cible())];
        let bureau = Faux::new(None);
        *bureau.devant.borrow_mut() = VecDeque::from(suite.clone());
        assert_eq!(viser(&bureau, true), Devant::Autre(cible()));
        // Par le raccourci, Plume devant : rien à attendre.
        *bureau.devant.borrow_mut() = VecDeque::from(suite);
        assert_eq!(viser(&bureau, false), Devant::Plume);
    }

    #[test]
    fn une_selection_ne_se_renvoie_qu_a_son_logiciel() {
        let mut suivi = Suivi::default();
        suivi.noter(Some(cible()), Ok("un".to_owned()));
        let premiere = suivi.attente.take().unwrap();
        assert!(premiere.renvoyable && premiere.source == "Note - Bloc-notes");
        assert_eq!(suivi.origine(premiere.numero), Some(cible()));
        // Un raccourci sans effet : le texte ouvert garde son origine.
        suivi.noter(Some(cible()), Err(Refus::Rien));
        let vide = suivi.attente.take().unwrap();
        assert!(vide.texte.is_none() && !vide.renvoyable);
        assert!(
            vide.message
                .contains("Rien n'est sélectionné dans « Note - Bloc-notes »")
        );
        assert!(suivi.origine(premiere.numero).is_some());
        // Une autre sélection : l'ancien numéro ne vaut plus.
        suivi.noter(Some(cible()), Ok("deux".to_owned()));
        assert!(suivi.origine(premiere.numero).is_none());
    }

    #[test]
    fn un_terminal_se_lit_mais_ne_se_remplace_pas() {
        let mut suivi = Suivi::default();
        let terminal = Cible {
            terminal: true,
            ..cible()
        };
        suivi.noter(Some(terminal), Ok("sortie".to_owned()));
        let prise = suivi.attente.take().unwrap();
        assert!(prise.texte.is_some() && !prise.renvoyable);
        assert!(suivi.origine(prise.numero).is_none());
    }

    /// Le journal ne dit rien de l'utilisateur, et chaque refus dit quoi faire.
    #[test]
    fn un_refus_se_dit_sans_citer_le_titre_au_journal() {
        for refus in [
            Refus::Rien,
            Refus::PasDuTexte,
            Refus::TropLong,
            Refus::Protegee,
            Refus::PressePapiers,
            Refus::Frappes,
            Refus::Fermee,
            Refus::PasDevant,
            Refus::PasPris,
        ] {
            assert!(refus.dire("Titre intime").ends_with('.'));
            assert!(!refus.noter().contains("intime"));
        }
        assert!(Refus::Rien.dire("").starts_with("Rien n'est sélectionné :"));
    }

    #[test]
    fn le_raccourci_propose_est_accepte_par_le_socle() {
        for declare in RACCOURCIS {
            assert!(aria_coeur::raccourcis::id_valide(declare.id));
            let lue = aria_coeur::raccourcis::Combinaison::lire(declare.par_defaut.unwrap()).unwrap();
            assert_eq!(lue.to_string(), PAR_DEFAUT);
        }
    }
}
