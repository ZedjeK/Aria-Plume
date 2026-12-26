//! Aria Plume : l'exe Windows. Le socle (crate aria-coeur, fonction `fenetre`) prépare le dossier de données,
//! propose l'installation, ouvre la fenêtre Tauri et tient tout le contrat ; l'appli lui donne son identité et ses
//! propres commandes, listées dans build.rs.

// Pas de console derrière la fenêtre, sauf en débogage.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod ancienne;
mod commandes;
mod installation;
mod moteur;
mod propres;
mod recurrentes;
mod reprise;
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

/// Les lignes de l'appli dans le menu de l'icône de notification (appli en arrière-plan). À adapter : « Agir sans
/// ouvrir » (`EntreeMenu::agir`, fait par `Appli::sur_menu`) et « Aller à » (`EntreeMenu::aller_a`, une page de
/// l'interface). Voir socle/LISEZ-MOI.md du modèle, « Icône de notification : état et menu ».
const MENU_ICONE: &[EntreeMenu] = &[
    EntreeMenu::aller_a("correction", "Correction"),
    EntreeMenu::aller_a("accueil", "Accueil"),
];

// L'état de l'icône de notification, lui, vient de l'appli : à chaque changement de son métier (un service démarre,
// s'arrête, demande attention), elle appelle `fenetre::icone::changer`. Sans cet appel, l'icône reste délavée sur
// « Rien d'actif », même quand l'appli travaille.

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
    // Le dictionnaire et les fautes récurrentes disent quelque chose de l'utilisateur : ni journal, ni diagnostic.
    .diagnostic_sans_reglages_propres();
    // La 0.41.0 rangeait ses données dans ce dossier même, dont le nom vient de l'identité. Un refus se redit dans
    // `lancer`.
    let _ = identite::definir(IDENTITE);
    if let Ok(dossier) = Dossier::du_profil()
        && reprise::a_reprendre(&dossier)
    {
        appli = appli
            .reprendre(dossier.racine(), reprise::reprendre)
            .reprendre_sans(reprise::LAISSES);
    }
    fenetre::lancer(IDENTITE, appli);
}
