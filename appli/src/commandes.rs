//! Les commandes de l'appli que l'interface peut appeler, en plus de celles du socle. Chacune doit aussi figurer
//! dans build.rs et dans capabilities\principale.json, sinon l'interface ne peut pas l'appeler.
//!
//! Les erreurs remontent en texte français : l'interface les montre telles quelles. Jamais de secret dedans. Le texte
//! de l'utilisateur ne s'écrit nulle part, journal compris.

use aria_coeur::fenetre::installation::est_eleve;
use aria_coeur::fenetre::{Etat, raccourci, taches};
use aria_coeur::reglages::Reglages;
use aria_coeur::{Dossier, journal};
use serde_json::{Value, json};
use std::path::PathBuf;

use tauri::{AppHandle, State};

use crate::ancienne::{self, Registre, Restes};
use crate::installation::{self, EtatMoteur};
use crate::moteur::{Echec, MOTEUR};

/// La plus longue demande acceptée de l'interface, en caractères.
const TEXTE_MAXIMAL: usize = 200_000;
/// Trois mots tiennent largement dedans.
const MOT_MAXIMAL: usize = 80;

fn verifier(texte: &str, langue: &str) -> Result<(), String> {
    if texte.chars().count() > TEXTE_MAXIMAL {
        return Err(format!(
            "ce texte dépasse {TEXTE_MAXIMAL} caractères : traite-le en plusieurs fois"
        ));
    }
    if !["auto", "fr", "en"].contains(&langue) {
        return Err("seuls le français et l'anglais sont disponibles".to_owned());
    }
    Ok(())
}

/// Note au journal les pannes du moteur (jamais ses refus, qui peuvent citer le texte).
fn dire(etat: &Etat, echec: Echec) -> String {
    if let Echec::Panne(raison) = &echec {
        journal::consigner(&etat.dossier, "moteur", raison);
    }
    echec.to_string()
}

/// Les réglages que le moteur lit, sous leur nom : dictionnaire, glossaire, français soigné… Les autres (couleurs,
/// sites, fautes récurrentes) ne le concernent pas. Il les revérifie lui-même.
const POUR_LE_MOTEUR: &[&str] = &[
    "dictionary",
    "disabledKinds",
    "englishDialect",
    "formalFrench",
    "glossary",
    "ignored",
    "keepTerms",
    "repetitionDistance",
    "repetitions",
    "translateRegister",
];

fn reglages_du_moteur(dossier: &Dossier) -> Value {
    let mut appli = Reglages::charger(dossier).appli;
    appli.retain(|cle, _| POUR_LE_MOTEUR.contains(&cle.as_str()));
    Value::Object(appli)
}

/// Les fautes d'un texte, avec leurs propositions.
#[tauri::command(async)]
pub fn corriger(etat: State<'_, Etat>, texte: String, langue: String) -> Result<Value, String> {
    verifier(&texte, &langue)?;
    let reglages = reglages_du_moteur(&etat.dossier);
    MOTEUR
        .demander(
            json!({ "cmd": "corriger", "texte": texte, "langue": langue, "reglages": reglages }),
            || false,
        )
        .map_err(|echec| dire(&etat, echec))
}

/// Les synonymes d'un mot, ou de trois au plus ; `contexte` : le texte autour, qui en dit la langue.
#[tauri::command(async)]
pub fn synonymes(
    etat: State<'_, Etat>,
    mot: String,
    contexte: String,
    langue: String,
) -> Result<Value, String> {
    verifier(&contexte, &langue)?;
    if mot.trim().is_empty() || mot.chars().count() > MOT_MAXIMAL {
        return Err("choisis un à trois mots".to_owned());
    }
    MOTEUR
        .demander(
            json!({ "cmd": "synonymes", "texte": mot, "contexte": contexte, "langue": langue }),
            || false,
        )
        .map_err(|echec| dire(&etat, echec))
}

/// La traduction d'un texte, dans l'autre langue. Une tâche du socle : visible, et annulable.
#[tauri::command(async)]
pub fn traduire(
    app: AppHandle,
    etat: State<'_, Etat>,
    texte: String,
    langue: String,
) -> Result<Value, String> {
    verifier(&texte, &langue)?;
    let tache = taches::commencer(&app, "Traduction");
    tache.avancer(None, "traduction en cours");
    let reglages = reglages_du_moteur(&etat.dossier);
    let issue = MOTEUR.demander(
        json!({ "cmd": "traduire", "texte": texte, "de": langue, "reglages": reglages }),
        || tache.annulee(),
    );
    match issue {
        Ok(reponse) => {
            tache.finir(Ok("texte traduit".to_owned()));
            Ok(reponse)
        }
        Err(echec) => {
            let raison = dire(&etat, echec);
            tache.finir(Err(raison.clone()));
            Err(raison)
        }
    }
}

/// Où se rangent les zips du moteur le temps de l'installer.
fn telechargements(etat: &Etat) -> PathBuf {
    etat.dossier.cache().join("moteur")
}

/// Où en est le moteur sur ce PC, et ce qui reste à télécharger. Sans réseau.
#[tauri::command(async)]
pub fn etat_moteur(etat: State<'_, Etat>) -> Result<EtatMoteur, String> {
    installation::etat(&telechargements(&etat))
}

/// Télécharge et installe ce qui manque au moteur. Une tâche du socle : visible, et annulable.
#[tauri::command(async)]
pub fn installer_moteur(app: AppHandle, etat: State<'_, Etat>) -> Result<(), String> {
    let tache = taches::commencer(&app, "Installation du moteur");
    let issue = installation::installer(
        &telechargements(&etat),
        est_eleve(),
        |part, detail| tache.avancer(Some(part), detail),
        || tache.annulee(),
    );
    journal::consigner(
        &etat.dossier,
        "moteur",
        issue.as_ref().map_or_else(String::as_str, String::as_str),
    );
    tache.finir(issue.clone());
    issue.map(|_| ())
}

/// Ce que la 0.41.0 a laissé hors de son dossier et qui vise encore son exe.
#[tauri::command(async)]
pub fn restes_ancienne(app: AppHandle, etat: State<'_, Etat>) -> Restes {
    ancienne::restes(&etat.dossier, raccourci::chemin(&app).as_deref(), &Registre)
}

/// Rattache ces restes à cette version, à la demande de l'utilisateur.
#[tauri::command(async)]
pub fn rattacher_ancienne(app: AppHandle, etat: State<'_, Etat>) -> Result<(), String> {
    ancienne::rattacher(&etat.dossier, raccourci::chemin(&app).as_deref(), &Registre)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::moteur::tests::Dossier as Temporaire;

    #[test]
    fn le_moteur_ne_recoit_que_les_reglages_qui_le_concernent() {
        let temp = Temporaire::new("reglages-moteur");
        let dossier = Dossier::a(&temp.0);
        dossier.preparer().unwrap();
        assert_eq!(reglages_du_moteur(&dossier), json!({}));
        Reglages::modifier(&dossier, |r| {
            r.appli.insert("dictionary".to_owned(), json!(["Elegoo"]));
            r.appli
                .insert("mistakeStats".to_owned(), json!({ "homophones": {} }));
        })
        .unwrap();
        assert_eq!(reglages_du_moteur(&dossier), json!({ "dictionary": ["Elegoo"] }));
    }
}
