//! La relève de la 0.41.0 (Electron) : sa mise à jour télécharge cette appli, la décompresse dans
//! `mises-a-jour\<version>\application`, puis la lance avec `--mettre-a-jour` et se ferme. L'exe propose alors de
//! s'installer, comme depuis tout zip décompressé. Voir `docs/decisions-appli/0002-zip-de-transition.md`.

use std::path::Path;

/// L'argument que passent la 0.40 et la 0.41 à la version qu'elles viennent de télécharger.
const ARGUMENT: &str = "--mettre-a-jour";

/// Le dossier où travailler quand l'ancienne version a lancé cet exe : le sien. Il hérite sinon du dossier courant de
/// l'ancienne, souvent `programme\`, et Windows refuse de renommer un dossier où un programme travaille : l'installation
/// ne pourrait jamais mettre l'ancienne version de côté.
fn dossier_a_prendre(arguments: impl IntoIterator<Item = String>, exe: &Path) -> Option<&Path> {
    arguments
        .into_iter()
        .any(|a| a == ARGUMENT)
        .then(|| exe.parent())
        .flatten()
}

/// À appeler avant toute chose : WebView2 hérite lui aussi du dossier courant.
pub fn quitter_le_dossier_de_l_ancienne() {
    let Ok(exe) = std::env::current_exe() else {
        return;
    };
    let arguments = std::env::args_os().map(|a| a.to_string_lossy().into_owned());
    if let Some(dossier) = dossier_a_prendre(arguments, &exe) {
        // Un refus n'empêche pas de s'ouvrir : l'installation dira elle-même ce qui la bloque.
        let _ = std::env::set_current_dir(dossier);
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::moteur::tests::Dossier;
    use aria_coeur::installation::{Chemins, INFOS_BUILD, LISTE, installer, nom_exe};
    use std::fs;

    fn arguments(liste: &[&str]) -> Vec<String> {
        liste.iter().map(|a| (*a).to_owned()).collect()
    }

    #[test]
    fn seule_la_releve_de_l_ancienne_version_change_de_dossier() {
        let exe = Path::new("mises-a-jour")
            .join("application")
            .join("Aria Plume.exe");
        let releve = arguments(&["Aria Plume.exe", "--mettre-a-jour", "--attendre=42"]);
        assert_eq!(dossier_a_prendre(releve, &exe), exe.parent());
        assert_eq!(
            dossier_a_prendre(arguments(&["Aria-Plume.exe", "--silencieux"]), &exe),
            None
        );
    }

    /// Le contenu du zip de transition (`tools\zip-transition.mjs`), installé par-dessus la 0.41.0.
    #[test]
    fn le_zip_de_transition_remplace_la_0_41_et_la_garde_entiere() {
        let temp = Dossier::new("transition");
        let recu = temp.0.join("mises-a-jour").join("application");
        fs::create_dir_all(recu.join("resources").join("aria")).unwrap();
        fs::write(recu.join("resources").join("app.asar"), "témoin").unwrap();
        let exe = recu.join("Aria Plume.exe");
        fs::write(&exe, "nouvelle").unwrap();
        fs::write(recu.join(INFOS_BUILD), "Aria-Plume 0.42.0\n").unwrap();
        fs::write(recu.join(LISTE), format!("{}\n{INFOS_BUILD}\n", nom_exe())).unwrap();

        let programme = temp.0.join("programme");
        fs::create_dir_all(programme.join("resources")).unwrap();
        fs::write(programme.join("Aria Plume.exe"), "ancienne").unwrap();
        fs::write(programme.join("resources").join("app.asar"), "ancienne").unwrap();

        let chemins = Chemins {
            programme: programme.clone(),
            versions: temp.0.join("versions"),
            travail: temp.0.join("travail"),
        };
        let installe = installer(&exe, &chemins).unwrap();

        assert_eq!(installe, programme.join(nom_exe()));
        assert_eq!(fs::read_to_string(&installe).unwrap(), "nouvelle");
        assert!(
            !programme.join("resources").exists(),
            "les témoins ne s'installent pas"
        );
        let gardee = temp.0.join("programme.precedent");
        assert_eq!(
            fs::read_to_string(gardee.join("Aria Plume.exe")).unwrap(),
            "ancienne"
        );
        assert!(gardee.join("resources").join("app.asar").is_file());
    }
}
