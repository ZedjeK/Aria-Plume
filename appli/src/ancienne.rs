//! Ce que la 0.41.0 (Electron) a posé hors du dossier de données et qui lance encore son exe : le raccourci du Bureau et
//! le démarrage avec Windows. Son exe s'appelait « Aria Plume.exe », celui-ci « Aria-Plume.exe » : après la mise à jour,
//! tous deux visent un fichier parti. L'accueil propose de les rattacher à cette version ; rien ne change sans ce clic.
//!
//! Seul ce qui vise l'ancien exe, dans `programme\`, est concerné : un raccourci ou une entrée vers autre chose reste
//! tel quel (contrat, « Installation »).

use std::io;
use std::path::{Path, PathBuf};

use aria_coeur::fenetre::raccourci::{self, Existant};
use aria_coeur::{Dossier, ancienne_version, demarrage, installation, journal, sauvegardes};
use serde::Serialize;

const ANCIEN_EXE: &str = "Aria Plume.exe";

/// Le nom qu'Electron donne à l'entrée de démarrage quand l'appli n'en choisit pas : « electron.app. », puis son nom.
const ANCIENNE_ENTREE: &str = "electron.app.Aria Plume";

/// Ce qui lance encore l'ancien exe.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Restes {
    pub raccourci: bool,
    pub demarrage: bool,
}

/// Les entrées de démarrage avec Windows de l'utilisateur.
pub trait Entrees {
    fn commande(&self, nom: &str) -> Option<String>;
    /// Inscrit cet exe au nom de l'appli.
    fn inscrire(&self, exe: &Path) -> io::Result<()>;
    fn retirer(&self, nom: &str) -> io::Result<()>;
}

/// Celles du registre.
pub struct Registre;

impl Entrees for Registre {
    fn commande(&self, nom: &str) -> Option<String> {
        ancienne_version::windows::lire_demarrage(demarrage::CLE_RUN, nom)
    }

    fn inscrire(&self, exe: &Path) -> io::Result<()> {
        demarrage::windows::inscrire(exe)
    }

    fn retirer(&self, nom: &str) -> io::Result<()> {
        ancienne_version::windows::retirer_demarrage(demarrage::CLE_RUN, nom)
    }
}

fn ancien_exe(dossier: &Dossier) -> PathBuf {
    dossier.programme().join(ANCIEN_EXE)
}

/// La commande de l'ancienne entrée, si elle lance bien l'ancien exe.
fn ancienne_commande(ancien: &Path, entrees: &dyn Entrees) -> Option<String> {
    entrees
        .commande(ANCIENNE_ENTREE)
        .filter(|commande| demarrage::lance(commande, ancien))
}

/// Ce qui lance encore l'ancien exe ; rien tant que cet exe existe : l'ancienne version sert encore. `lien` : la place
/// du raccourci du Bureau, `None` si le Bureau est introuvable.
pub fn restes(dossier: &Dossier, lien: Option<&Path>, entrees: &dyn Entrees) -> Restes {
    let ancien = ancien_exe(dossier);
    let partie = !ancien.exists();
    Restes {
        raccourci: partie
            && lien.is_some_and(|lien| raccourci::existant(lien, &[ancien.as_path()]) == Existant::ANous),
        demarrage: partie && ancienne_commande(&ancien, entrees).is_some(),
    }
}

/// Rattache à l'exe installé ce qui lançait l'ancien, après une copie du raccourci et une note au journal. L'un n'empêche
/// pas l'autre.
///
/// # Errors
/// Ce qui n'a pas pu être rattaché, en français ; il est resté comme avant.
pub fn rattacher(dossier: &Dossier, lien: Option<&Path>, entrees: &dyn Entrees) -> Result<(), String> {
    let installe = dossier.programme().join(installation::nom_exe());
    if !installe.is_file() {
        return Err("installe d'abord l'appli".to_owned());
    }
    let ancien = ancien_exe(dossier);
    let restes = restes(dossier, lien, entrees);
    let mut rates = Vec::new();
    let mut noter = |quoi: &str, issue: Result<(), String>| {
        let bilan = match issue {
            Ok(()) => format!("{quoi} : rattaché à cette version"),
            Err(e) => {
                let rate = format!("{quoi} : {e}");
                rates.push(rate.clone());
                rate
            }
        };
        journal::consigner(dossier, "ancienne version", &bilan);
    };
    if let Some(lien) = lien.filter(|_| restes.raccourci) {
        let issue = sauvegardes::sauvegarder(dossier, lien)
            .map_err(|e| e.to_string())
            .and_then(|_| {
                raccourci::creer_ou_mettre_a_jour(lien, &installe, &[ancien.as_path()])
                    .map_err(|e| e.to_string())
            });
        noter("raccourci du Bureau", issue);
    }
    if restes.demarrage {
        noter(
            "démarrage avec Windows",
            rattacher_demarrage(dossier, &ancien, &installe, entrees),
        );
    }
    if rates.is_empty() {
        Ok(())
    } else {
        Err(rates.join(" ; "))
    }
}

/// L'ancienne entrée ne part qu'une fois celle de l'appli écrite et relue. Si l'appli a déjà la sienne, elle l'emporte,
/// activée ou non.
fn rattacher_demarrage(
    dossier: &Dossier,
    ancien: &Path,
    installe: &Path,
    entrees: &dyn Entrees,
) -> Result<(), String> {
    let Some(avant) = ancienne_commande(ancien, entrees) else {
        return Ok(());
    };
    let a_la_sienne = || {
        entrees
            .commande(demarrage::nom_valeur())
            .is_some_and(|commande| demarrage::lance(&commande, installe))
    };
    if !a_la_sienne() {
        entrees.inscrire(installe).map_err(|e| e.to_string())?;
        if !a_la_sienne() {
            return Err("Windows n'a pas gardé la nouvelle entrée".to_owned());
        }
    }
    journal::consigner(
        dossier,
        "ancienne version",
        &format!("démarrage avec Windows : « {ANCIENNE_ENTREE} » lançait {avant}"),
    );
    entrees.retirer(ANCIENNE_ENTREE).map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::moteur::tests::Dossier as Temporaire;
    use std::cell::{Cell, RefCell};
    use std::collections::BTreeMap;
    use std::fs;

    /// Un registre en mémoire ; `muet` : il accepte une inscription sans la garder.
    #[derive(Default)]
    struct Faux {
        valeurs: RefCell<BTreeMap<String, String>>,
        muet: bool,
        inscriptions: Cell<usize>,
    }

    impl Faux {
        fn avec(nom: &str, commande: &str) -> Self {
            let faux = Self::default();
            faux.valeurs
                .borrow_mut()
                .insert(nom.to_owned(), commande.to_owned());
            faux
        }
    }

    impl Entrees for Faux {
        fn commande(&self, nom: &str) -> Option<String> {
            self.valeurs.borrow().get(nom).cloned()
        }

        fn inscrire(&self, exe: &Path) -> io::Result<()> {
            self.inscriptions.set(self.inscriptions.get() + 1);
            if !self.muet {
                self.valeurs
                    .borrow_mut()
                    .insert(demarrage::nom_valeur().to_owned(), demarrage::commande_pour(exe));
            }
            Ok(())
        }

        fn retirer(&self, nom: &str) -> io::Result<()> {
            self.valeurs.borrow_mut().remove(nom);
            Ok(())
        }
    }

    /// Le poste après la mise à jour : l'exe de cette version dans `programme\`, l'ancien parti, un Bureau.
    struct Poste {
        _temp: Temporaire,
        dossier: Dossier,
        lien: PathBuf,
    }

    impl Poste {
        fn new(nom: &str) -> Self {
            let _ = aria_coeur::identite::definir(crate::IDENTITE);
            let temp = Temporaire::new(nom);
            let dossier = Dossier::a(temp.0.join("données é"));
            dossier.preparer().unwrap();
            fs::create_dir_all(dossier.programme()).unwrap();
            fs::write(dossier.programme().join(installation::nom_exe()), b"neuf").unwrap();
            let bureau = temp.0.join("Bureau");
            fs::create_dir_all(&bureau).unwrap();
            Self {
                dossier,
                lien: bureau.join("Aria Plume.lnk"),
                _temp: temp,
            }
        }

        fn installe(&self) -> PathBuf {
            self.dossier.programme().join(installation::nom_exe())
        }

        /// Un vrai raccourci de Windows vers `cible`.
        fn poser(&self, cible: &Path) {
            raccourci::creer_ou_mettre_a_jour(&self.lien, cible, &[]).unwrap();
        }

        /// La commande qu'écrivait la 0.41.0.
        fn commande(&self) -> String {
            format!("\"{}\" --silencieux", ancien_exe(&self.dossier).display())
        }

        fn restes(&self, entrees: &Faux) -> (bool, bool) {
            let restes = restes(&self.dossier, Some(&self.lien), entrees);
            (restes.raccourci, restes.demarrage)
        }
    }

    #[test]
    fn le_raccourci_et_le_demarrage_de_l_ancienne_sont_rattaches() {
        let poste = Poste::new("ancienne-tout");
        poste.poser(&ancien_exe(&poste.dossier));
        let avant = fs::read(&poste.lien).unwrap();
        let entrees = Faux::avec(ANCIENNE_ENTREE, &poste.commande());
        assert_eq!(poste.restes(&entrees), (true, true));

        rattacher(&poste.dossier, Some(&poste.lien), &entrees).unwrap();

        // Windows écrit en entier un nom court (`RUNNER~1`) : c'est le fichier visé qui se compare.
        let visee = raccourci::cible(&poste.lien).unwrap();
        assert_eq!(
            fs::canonicalize(visee).unwrap(),
            fs::canonicalize(poste.installe()).unwrap()
        );
        assert_eq!(entrees.commande(ANCIENNE_ENTREE), None);
        assert_eq!(
            entrees.commande(demarrage::nom_valeur()),
            Some(demarrage::commande_pour(&poste.installe()))
        );
        assert_eq!(poste.restes(&entrees), (false, false));
        let copie_gardee = fs::read_dir(poste.dossier.sauvegardes())
            .unwrap()
            .flatten()
            .any(|copie| fs::read(copie.path()).is_ok_and(|contenu| contenu == avant));
        assert!(copie_gardee);
    }

    #[test]
    fn ce_qui_vise_autre_chose_reste_tel_quel() {
        let poste = Poste::new("ancienne-autre");
        let ailleurs = poste.dossier.racine().join("ailleurs").join(ANCIEN_EXE);
        poste.poser(&ailleurs);
        let avant = fs::read(&poste.lien).unwrap();
        let commande = format!("\"{}\" --silencieux", ailleurs.display());
        let entrees = Faux::avec(ANCIENNE_ENTREE, &commande);
        assert_eq!(poste.restes(&entrees), (false, false));

        rattacher(&poste.dossier, Some(&poste.lien), &entrees).unwrap();

        assert_eq!(fs::read(&poste.lien).unwrap(), avant);
        assert_eq!(entrees.commande(ANCIENNE_ENTREE), Some(commande));
        assert_eq!(entrees.inscriptions.get(), 0);
    }

    #[test]
    fn rien_n_est_propose_tant_que_l_ancien_exe_est_la() {
        let poste = Poste::new("ancienne-la");
        let ancien = ancien_exe(&poste.dossier);
        poste.poser(&ancien);
        fs::write(&ancien, b"ancien").unwrap();
        let entrees = Faux::avec(ANCIENNE_ENTREE, &poste.commande());
        assert_eq!(poste.restes(&entrees), (false, false));
    }

    #[test]
    fn un_poste_sans_reste_ou_un_raccourci_illisible_ne_propose_rien() {
        let poste = Poste::new("ancienne-rien");
        assert_eq!(poste.restes(&Faux::default()), (false, false));
        assert!(!restes(&poste.dossier, None, &Faux::default()).raccourci);
        fs::write(&poste.lien, b"pas un raccourci").unwrap();
        assert_eq!(poste.restes(&Faux::default()), (false, false));
        rattacher(&poste.dossier, Some(&poste.lien), &Faux::default()).unwrap();
        assert_eq!(fs::read(&poste.lien).unwrap(), b"pas un raccourci");
    }

    #[test]
    fn l_ancienne_entree_reste_si_la_nouvelle_ne_s_ecrit_pas() {
        let poste = Poste::new("ancienne-muet");
        let mut entrees = Faux::avec(ANCIENNE_ENTREE, &poste.commande());
        entrees.muet = true;
        let refus = rattacher(&poste.dossier, Some(&poste.lien), &entrees).unwrap_err();
        assert!(refus.contains("démarrage avec Windows"), "{refus}");
        assert_eq!(entrees.commande(ANCIENNE_ENTREE), Some(poste.commande()));
    }

    #[test]
    fn l_entree_que_l_appli_a_deja_n_est_pas_reecrite() {
        let poste = Poste::new("ancienne-deja");
        let entrees = Faux::avec(ANCIENNE_ENTREE, &poste.commande());
        entrees.valeurs.borrow_mut().insert(
            demarrage::nom_valeur().to_owned(),
            demarrage::commande_pour(&poste.installe()),
        );
        rattacher(&poste.dossier, None, &entrees).unwrap();
        assert_eq!(entrees.inscriptions.get(), 0);
        assert_eq!(entrees.commande(ANCIENNE_ENTREE), None);
    }
}
