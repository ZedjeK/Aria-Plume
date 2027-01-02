//! Les commandes de l'appli que l'interface peut appeler, en plus de celles du socle. Chacune doit aussi figurer
//! dans build.rs et dans capabilities\principale.json, sinon l'interface ne peut pas l'appeler.
//!
//! Les erreurs remontent en texte français : l'interface les montre telles quelles. Jamais de secret dedans. Le texte
//! de l'utilisateur ne s'écrit nulle part, journal compris.

use aria_coeur::fenetre::installation::est_eleve;
use aria_coeur::fenetre::{Etat, raccourci, taches};
use aria_coeur::reglages::Reglages;
use aria_coeur::{Dossier, journal};
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use std::path::PathBuf;
use std::sync::atomic::{AtomicU64, Ordering};

use tauri::{AppHandle, State};

use crate::ancienne::{self, Registre, Restes};
use crate::icone_moteur;
use crate::installation::{self, EtatMoteur};
use crate::moteur::{Echec, MOTEUR};

/// La plus longue demande acceptée de l'interface, en caractères.
pub const TEXTE_MAXIMAL: usize = 200_000;
/// Trois mots tiennent largement dedans.
const MOT_MAXIMAL: usize = 80;
/// Au-delà, une traduction dure plus de deux secondes : elle se montre comme une tâche, qui s'annule.
const TRADUCTION_LONGUE: usize = 5_000;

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

/// Pose une demande au moteur ; l'icône près de l'horloge apprend au passage s'il marche.
fn demander(
    app: &AppHandle,
    etat: &Etat,
    demande: Value,
    annulee: impl Fn() -> bool,
) -> Result<Value, String> {
    let issue = MOTEUR.demander(demande, annulee);
    icone_moteur::apres_demande(app, &issue);
    issue.map_err(|echec| dire(etat, echec))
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
pub fn corriger(
    app: AppHandle,
    etat: State<'_, Etat>,
    texte: String,
    langue: String,
) -> Result<Value, String> {
    verifier(&texte, &langue)?;
    let reglages = reglages_du_moteur(&etat.dossier);
    demander(
        &app,
        &etat,
        json!({ "cmd": "corriger", "texte": texte, "langue": langue, "reglages": reglages }),
        || false,
    )
}

/// Les synonymes d'un mot, ou de trois au plus ; `contexte` : le texte autour, qui en dit la langue.
#[tauri::command(async)]
pub fn synonymes(
    app: AppHandle,
    etat: State<'_, Etat>,
    mot: String,
    contexte: String,
    langue: String,
) -> Result<Value, String> {
    verifier(&contexte, &langue)?;
    if mot.trim().is_empty() || mot.chars().count() > MOT_MAXIMAL {
        return Err("choisis un à trois mots".to_owned());
    }
    demander(
        &app,
        &etat,
        json!({ "cmd": "synonymes", "texte": mot, "contexte": contexte, "langue": langue }),
        || false,
    )
}

/// Les options du conjugueur, sous les noms du moteur.
#[derive(Debug, Default, Deserialize, Serialize)]
pub struct Options {
    pronominal: bool,
    negative: bool,
    compound: bool,
    interrogative: bool,
    feminine: bool,
}

/// Tous les temps d'un verbe, donné à l'infinitif ou conjugué ; à défaut, les verbes proches.
#[tauri::command(async)]
pub fn conjuguer(
    app: AppHandle,
    etat: State<'_, Etat>,
    verbe: String,
    options: Options,
) -> Result<Value, String> {
    if verbe.trim().is_empty() || verbe.chars().count() > MOT_MAXIMAL {
        return Err("écris un seul verbe".to_owned());
    }
    demander(
        &app,
        &etat,
        json!({ "cmd": "conjuguer", "verbe": verbe, "options": options }),
        || false,
    )
}

/// Le numéro de la dernière traduction demandée : la page retraduit à chaque pause, une nouvelle demande remplace celle
/// qui tourne encore.
static TRADUCTION: AtomicU64 = AtomicU64::new(0);

fn verifier_registre(registre: Option<&str>) -> Result<(), String> {
    match registre {
        None | Some("tu" | "vous") => Ok(()),
        Some(_) => Err("choisis « tu » ou « vous »".to_owned()),
    }
}

/// La traduction d'un texte, dans l'autre langue ; `registre` : « tu » ou « vous » vers le français, sinon celui des
/// réglages. Une longue traduction est une tâche du socle : visible, et annulable.
#[tauri::command(async)]
pub fn traduire(
    app: AppHandle,
    etat: State<'_, Etat>,
    texte: String,
    langue: String,
    registre: Option<String>,
) -> Result<Value, String> {
    verifier(&texte, &langue)?;
    verifier_registre(registre.as_deref())?;
    let numero = TRADUCTION.fetch_add(1, Ordering::SeqCst) + 1;
    let tache = (texte.chars().count() > TRADUCTION_LONGUE).then(|| {
        let tache = taches::commencer(&app, "Traduction");
        tache.avancer(None, "traduction en cours");
        tache
    });
    let reglages = reglages_du_moteur(&etat.dossier);
    let issue = demander(
        &app,
        &etat,
        json!({ "cmd": "traduire", "texte": texte, "de": langue, "registre": registre, "reglages": reglages }),
        || TRADUCTION.load(Ordering::SeqCst) != numero || tache.as_ref().is_some_and(taches::Tache::annulee),
    );
    if let Some(tache) = tache {
        tache.finir(match &issue {
            Ok(_) => Ok("texte traduit".to_owned()),
            // Remplacée par la suivante : rien n'a échoué.
            Err(_) if TRADUCTION.load(Ordering::SeqCst) != numero => {
                Ok("remplacée par la suivante".to_owned())
            }
            Err(raison) => Err(raison.clone()),
        });
    }
    issue
}

/// Où se rangent les zips du moteur le temps de l'installer.
fn telechargements(etat: &Etat) -> PathBuf {
    etat.dossier.cache().join("moteur")
}

/// Où en est le moteur sur ce PC, et ce qui reste à télécharger. Sans réseau.
#[tauri::command(async)]
pub fn etat_moteur(app: AppHandle, etat: State<'_, Etat>) -> Result<EtatMoteur, String> {
    let lu = installation::etat(&telechargements(&etat));
    icone_moteur::apres_lecture(&app, lu.as_ref().is_ok_and(|moteur| moteur.pret));
    lu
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
    if issue.is_ok() {
        icone_moteur::apres_installation(&app);
    }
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
    fn seuls_tu_et_vous_se_choisissent_pour_un_texte() {
        for permis in [None, Some("tu"), Some("vous")] {
            assert_eq!(verifier_registre(permis), Ok(()));
        }
        assert!(verifier_registre(Some("libre")).is_err());
    }

    #[test]
    fn les_options_du_conjugueur_gardent_les_noms_du_moteur() {
        let lues: Options = serde_json::from_value(json!({
            "pronominal": true, "negative": false, "compound": true, "interrogative": false, "feminine": false
        }))
        .unwrap();
        let envoyees = serde_json::to_value(lues).unwrap();
        assert_eq!(envoyees["pronominal"], true);
        assert_eq!(envoyees["compound"], true);
        assert!(serde_json::from_value::<Options>(json!({ "pronominal": "oui" })).is_err());
    }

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
