//! Le moteur suit la fenêtre : l'icône près de l'horloge dit s'il est prêt, à installer ou en panne, et il s'éveille quand
//! la fenêtre passe au premier plan. L'icône dit aussi le raccourci qui corrige la sélection, et s'il ne marche pas. Le
//! reste de l'icône et de son menu vient du socle (`aria_coeur::fenetre::icone`).

use std::sync::{Mutex, PoisonError};

use aria_coeur::fenetre::raccourcis::{EtatRaccourci, lire_raccourcis};
use aria_coeur::fenetre::{FENETRE, icone};
use aria_coeur::presence::{EtatIcone, LigneEtat, Ton};
use tauri::plugin::{self, TauriPlugin};
use tauri::{AppHandle, Manager, RunEvent, WindowEvent, Wry};

use crate::moteur::{self, Echec, MOTEUR};
use crate::selection;

/// Où en est le moteur, vu de l'icône. Arrêté pour rendre sa mémoire, il reste prêt : il repart à la demande suivante.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Sante {
    Pret,
    Absent,
    Panne,
}

/// Le raccourci qui corrige la sélection, vu de l'icône.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
enum Raccourci {
    /// Coupé dans les Paramètres, ou pas encore lu.
    #[default]
    Muet,
    Pret(String),
    /// Un autre logiciel l'a déjà pris, par exemple.
    Indisponible(String),
}

impl Raccourci {
    fn depuis(etats: &[EtatRaccourci]) -> Self {
        match etats.iter().find(|etat| etat.id == selection::CORRIGER) {
            Some(etat) if etat.actif => Self::Pret(etat.combinaison.clone()),
            Some(etat) if etat.probleme.is_some() => Self::Indisponible(etat.combinaison.clone()),
            _ => Self::Muet,
        }
    }
}

/// Le dernier état montré : l'icône ne se redessine que s'il change, pas à chaque correction.
#[derive(Debug, Clone, PartialEq, Eq)]
struct Montre {
    sante: Option<Sante>,
    raccourci: Raccourci,
}

static MONTRE: Mutex<Montre> = Mutex::new(Montre {
    sante: None,
    raccourci: Raccourci::Muet,
});

impl Montre {
    fn ecrire(&self, etat: &mut EtatIcone) {
        let (actif, moteur) = match self.sante {
            Some(Sante::Pret) => (Some("moteur prêt"), None),
            Some(Sante::Absent) => (None, Some("moteur à installer")),
            Some(Sante::Panne) => (None, Some("moteur en panne")),
            None => (None, None),
        };
        let pris = match &self.raccourci {
            Raccourci::Indisponible(combinaison) => Some(format!("raccourci {combinaison} indisponible")),
            _ => None,
        };
        let alertes: Vec<String> = moteur.map(str::to_owned).into_iter().chain(pris).collect();
        etat.actif = actif.map(str::to_owned);
        etat.attention = (!alertes.is_empty()).then(|| alertes.join(" · "));
        // Ces lignes prennent la place d'`actif` dans le menu : elles le redisent.
        etat.propres = match (&self.raccourci, actif) {
            (Raccourci::Pret(combinaison), Some(moteur)) => vec![
                LigneEtat {
                    ton: Ton::Actif,
                    texte: moteur.to_owned(),
                },
                LigneEtat {
                    ton: Ton::Repos,
                    texte: format!("{combinaison} corrige la sélection"),
                },
            ],
            _ => Vec::new(),
        };
    }
}

/// Ce que dit une lecture du disque : une panne ne s'efface pas parce que les fichiers sont là, il faut que le moteur
/// ait de nouveau répondu.
fn selon_le_disque(avant: Option<Sante>, installe: bool) -> Sante {
    match avant {
        _ if !installe => Sante::Absent,
        Some(Sante::Panne) => Sante::Panne,
        _ => Sante::Pret,
    }
}

/// Ce que dit l'issue d'une demande ; `None` si elle n'apprend rien. Un refus est une réponse : le moteur marche.
fn selon_une_demande<T>(issue: &Result<T, Echec>, installe: impl Fn() -> bool) -> Option<Sante> {
    match issue {
        Ok(_) | Err(Echec::Refus(_)) => Some(Sante::Pret),
        Err(Echec::Annulee) => None,
        Err(Echec::Panne(_)) if installe() => Some(Sante::Panne),
        Err(Echec::Panne(_)) => Some(Sante::Absent),
    }
}

fn montrer(app: &AppHandle, choisir: impl FnOnce(Option<Sante>) -> Option<Sante>) {
    let raccourci = Raccourci::depuis(&lire_raccourcis(app.state()));
    // Tenu jusqu'au dessin : de deux changements simultanés, l'icône garde le dernier.
    let mut montre = MONTRE.lock().unwrap_or_else(PoisonError::into_inner);
    let nouveau = Montre {
        sante: choisir(montre.sante).or(montre.sante),
        raccourci,
    };
    if nouveau != *montre {
        icone::changer(app, |etat| nouveau.ecrire(etat));
        *montre = nouveau;
    }
}

/// Après une lecture de ce qui est installé.
pub fn apres_lecture(app: &AppHandle, installe: bool) {
    montrer(app, |avant| Some(selon_le_disque(avant, installe)));
}

/// Après l'installation du moteur, essayé avant de servir.
pub fn apres_installation(app: &AppHandle) {
    montrer(app, |_| Some(Sante::Pret));
}

/// Après une demande au moteur.
pub fn apres_demande<T>(app: &AppHandle, issue: &Result<T, Echec>) {
    let sante = selon_une_demande(issue, moteur::installe);
    montrer(app, |_| sante);
}

/// Montre l'état du moteur dès le lancement, fenêtre ouverte ou non (démarrage avec Windows), et l'éveille quand la
/// fenêtre passe au premier plan : il charge ses dictionnaires avant qu'on lui demande quelque chose. Quand elle le quitte,
/// l'icône relit le raccourci, qui a pu changer dans les Paramètres.
pub fn greffon() -> TauriPlugin<Wry> {
    plugin::Builder::new("icone-moteur")
        .on_event(|app, evenement| {
            let eveiller = match evenement {
                RunEvent::Ready => false,
                RunEvent::WindowEvent {
                    label,
                    event: WindowEvent::Focused(devant),
                    ..
                } if label == FENETRE => *devant,
                _ => return,
            };
            let app = app.clone();
            // Lit le disque, attend le moteur : hors du fil de l'interface.
            std::thread::spawn(move || {
                let installe = moteur::installe();
                apres_lecture(&app, installe);
                if let Some(issue) = (eveiller && installe).then(|| MOTEUR.eveiller()).flatten() {
                    apres_demande(&app, &issue);
                }
            });
        })
        .build()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::MENU_ICONE;
    use aria_coeur::fenetre::icone::{Bloc, verifier_entrees};

    fn panne() -> Result<(), Echec> {
        Err(Echec::Panne("tombé".to_owned()))
    }

    #[test]
    fn l_etat_du_menu_dit_pret_a_installer_ou_en_panne() {
        let lire = |sante: Sante, raccourci: Raccourci| {
            // L'état d'avant ne doit pas rester à côté du nouveau, ce que règle le socle ne doit pas partir.
            let mut etat = EtatIcone {
                actif: Some("moteur prêt".to_owned()),
                attention: Some("moteur en panne".to_owned()),
                information: Some("mise à jour 9.9.9 disponible".to_owned()),
                ..EtatIcone::default()
            };
            let montre = Montre {
                sante: Some(sante),
                raccourci,
            };
            montre.ecrire(&mut etat);
            etat.lignes().into_iter().map(|l| l.texte).collect::<Vec<_>>()
        };
        let mise_a_jour = "Mise à jour 9.9.9 disponible";
        let muet = || Raccourci::Muet;
        assert_eq!(lire(Sante::Pret, muet()), ["Moteur prêt", mise_a_jour]);
        assert_eq!(lire(Sante::Absent, muet()), ["Moteur à installer", mise_a_jour]);
        assert_eq!(lire(Sante::Panne, muet()), ["Moteur en panne", mise_a_jour]);
        let pret = || Raccourci::Pret("Alt+Maj+C".to_owned());
        assert_eq!(
            lire(Sante::Pret, pret()),
            ["Moteur prêt", "Alt+Maj+C corrige la sélection", mise_a_jour]
        );
        assert_eq!(lire(Sante::Absent, pret()), ["Moteur à installer", mise_a_jour]);
        let pris = || Raccourci::Indisponible("Alt+Maj+C".to_owned());
        assert_eq!(
            lire(Sante::Pret, pris()),
            ["Raccourci Alt+Maj+C indisponible", "Moteur prêt", mise_a_jour]
        );
        assert_eq!(
            lire(Sante::Panne, pris()),
            ["Moteur en panne · raccourci Alt+Maj+C indisponible", mise_a_jour]
        );
    }

    #[test]
    fn le_raccourci_dit_s_il_marche() {
        let etat = |combinaison: &str, actif, probleme: Option<&str>| EtatRaccourci {
            id: selection::CORRIGER.to_owned(),
            description: String::new(),
            combinaison: combinaison.to_owned(),
            par_defaut: String::new(),
            actif,
            probleme: probleme.map(str::to_owned),
        };
        let lire = |etat| Raccourci::depuis(&[etat]);
        assert_eq!(
            lire(etat("Ctrl+Alt+K", true, None)),
            Raccourci::Pret("Ctrl+Alt+K".to_owned())
        );
        assert_eq!(
            lire(etat("Ctrl+Alt+K", false, Some("déjà pris"))),
            Raccourci::Indisponible("Ctrl+Alt+K".to_owned())
        );
        // Coupé par l'utilisateur : rien à regarder.
        assert_eq!(lire(etat("", false, None)), Raccourci::Muet);
        assert_eq!(Raccourci::depuis(&[]), Raccourci::Muet);
    }

    #[test]
    fn une_demande_dit_si_le_moteur_marche() {
        assert_eq!(selon_une_demande(&Ok(()), || true), Some(Sante::Pret));
        let refus: Result<(), _> = Err(Echec::Refus("langue non prise en charge".to_owned()));
        assert_eq!(selon_une_demande(&refus, || true), Some(Sante::Pret));
        assert_eq!(selon_une_demande(&panne(), || true), Some(Sante::Panne));
        assert_eq!(selon_une_demande(&panne(), || false), Some(Sante::Absent));
        // Annulée : le moteur n'a rien dit de lui.
        assert_eq!(selon_une_demande::<()>(&Err(Echec::Annulee), || true), None);
    }

    #[test]
    fn une_panne_dure_jusqu_a_la_prochaine_reponse() {
        assert_eq!(selon_le_disque(None, true), Sante::Pret);
        assert_eq!(selon_le_disque(None, false), Sante::Absent);
        assert_eq!(selon_le_disque(Some(Sante::Panne), true), Sante::Panne);
        assert_eq!(selon_le_disque(Some(Sante::Panne), false), Sante::Absent);
        assert_eq!(selon_le_disque(Some(Sante::Absent), true), Sante::Pret);
    }

    /// Une page renommée dans l'interface laisserait une ligne du menu sans effet, sans erreur.
    #[test]
    fn chaque_ligne_du_menu_mene_a_une_page() {
        assert_eq!(verifier_entrees(MENU_ICONE), Ok(()));
        let pages = include_str!("../../interface/src/App.svelte");
        for entree in MENU_ICONE.iter().filter(|e| e.bloc == Bloc::AllerA) {
            let page = format!("{{ id: '{}', titre: '{}'", entree.id, entree.libelle);
            assert!(pages.contains(&page), "{page}");
        }
    }
}
