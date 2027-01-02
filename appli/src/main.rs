//! Aria Plume : l'exe Windows. Le socle (crate aria-coeur, fonction `fenetre`) prépare le dossier de données,
//! propose l'installation, ouvre la fenêtre Tauri et tient tout le contrat ; l'appli lui donne son identité et ses
//! propres commandes, listées dans build.rs.

// Pas de console derrière la fenêtre, sauf en débogage.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod ancienne;
mod commandes;
mod icone_moteur;
mod installation;
mod moteur;
mod propres;
mod recurrentes;
mod reprise;
mod selection;
mod transition;
mod vocabulaire;

use aria_coeur::Dossier;
use aria_coeur::fenetre::icone::EntreeMenu;
use aria_coeur::fenetre::{self, Appli};
use aria_coeur::identite::{self, Identite};

/// La promesse de l'appli, en une phrase.
// Laissée sur une ligne quelle que soit sa longueur : init.ps1 y écrit une promesse de 200 caractères au plus, et
// rustfmt couperait la ligne au-delà de la largeur fixée par rustfmt.toml (issue #57).
#[rustfmt::skip]
const PROMESSE: &str = "Correcteur et traducteur français-anglais, entièrement sur ton PC.";

/// Ce que l'appli dit d'elle-même, rempli par init.ps1.
const IDENTITE: Identite = Identite {
    nom: "Plume",
    promesse: PROMESSE,
    // La version de `[workspace.package]` dans Cargo.toml : celle de l'appli, pas celle du socle.
    version: env!("CARGO_PKG_VERSION"),
    en_fond: true,
};

/// Les pages du travail dans le menu de l'icône près de l'horloge, sous leur nom de l'interface ; « Ouvrir »,
/// « Paramètres » et « Quitter » viennent du socle, l'état du moteur d'icone_moteur.rs.
const MENU_ICONE: &[EntreeMenu] = &[
    EntreeMenu::agir(selection::CORRIGER, "Corriger la sélection"),
    EntreeMenu::aller_a("correction", "Correction"),
    EntreeMenu::aller_a("traduction", "Traduction"),
    EntreeMenu::aller_a("conjugaison", "Conjugaison"),
];

fn main() {
    transition::quitter_le_dossier_de_l_ancienne();
    let mut appli = Appli::new(
        tauri::generate_context!(),
        tauri::generate_handler![
            commandes::conjuguer,
            commandes::corriger,
            commandes::etat_moteur,
            commandes::installer_moteur,
            commandes::rattacher_ancienne,
            commandes::restes_ancienne,
            commandes::synonymes,
            commandes::traduire,
            recurrentes::effacer_recurrentes,
            recurrentes::lire_recurrentes,
            recurrentes::noter_corrections,
            selection::lire_selection,
            selection::renvoyer_selection,
            vocabulaire::ajouter_vocabulaire,
            vocabulaire::exporter_dictionnaire,
            vocabulaire::exporter_propres,
            vocabulaire::ignorer_faute,
            vocabulaire::importer_dictionnaire,
            vocabulaire::importer_propres,
            vocabulaire::lire_propres,
            vocabulaire::regler_propre,
            vocabulaire::retirer_vocabulaire
        ],
    )
    .menu_icone(MENU_ICONE)
    .sur_menu(|app, _| selection::corriger(app, true))
    .raccourcis(selection::RACCOURCIS)
    .sur_raccourci(|app, _| selection::corriger(app, false))
    .preparer(|constructeur| constructeur.plugin(icone_moteur::greffon()))
    // Le dictionnaire et les fautes récurrentes disent quelque chose de l'utilisateur : ni journal, ni diagnostic.
    .diagnostic_sans_reglages_propres();
    // La 0.41.0 rangeait ses données dans ce dossier même, dont le nom vient de l'identité. Un refus se redit dans
    // `lancer`.
    let _ = identite::definir(IDENTITE);
    if let Ok(dossier) = Dossier::du_profil() {
        appli = appli
            .ancienne_version(ancienne::a_ranger(&dossier))
            .avertir_ancienne_version(ancienne::AVERTISSEMENT);
        if reprise::a_reprendre(&dossier) {
            appli = appli
                .reprendre(dossier.racine(), reprise::reprendre)
                .reprendre_sans(reprise::LAISSES);
        }
    }
    fenetre::lancer(IDENTITE, appli);
}
