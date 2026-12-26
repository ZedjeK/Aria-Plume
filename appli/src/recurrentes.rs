//! Les fautes récurrentes de l'utilisateur : les corrections qu'il accepte, comptées par famille avec quelques exemples, sous
//! la forme de la 0.41 et de l'extension (`extension\core\shared\mistakes.js`, `addMistakes`). La famille d'une faute vient de
//! l'interface, qui la tient de ce fichier.
//!
//! Rien n'est compté quand le réglage est coupé. Ces mots ne vont ni au journal, ni dans une erreur, ni dans l'export.

use aria_coeur::Dossier;
use aria_coeur::fenetre::Etat;
use aria_coeur::reglages::Reglages;
use serde::Deserialize;
use serde_json::{Value, json};
use tauri::State;

use crate::propres::Objet;
use crate::vocabulaire::enregistrer;

const EXEMPLES_MAX: usize = 3;
const LETTRES_MAX: usize = 60;
/// « Tout corriger » en apporte beaucoup d'un coup ; au-delà, le compte ne dit plus rien de plus.
const CORRECTIONS_MAX: usize = 200;
/// Bien plus que les familles qui existent : l'interface ne peut pas remplir les réglages de noms inventés.
const FAMILLES_MAX: usize = 60;

/// Une correction acceptée.
#[derive(Debug, Deserialize)]
pub struct Acceptee {
    famille: String,
    mot: String,
    correction: String,
}

fn est_une_famille(nom: &str) -> bool {
    !nom.is_empty() && nom.len() <= 40 && nom.chars().all(|c| c.is_ascii_alphabetic())
}

/// « 2026-12-26T09:30:00.000Z ».
fn est_une_date(texte: &str) -> bool {
    (10..40).contains(&texte.len())
        && texte
            .chars()
            .all(|c| c.is_ascii_digit() || matches!(c, '-' | ':' | '.' | '+' | 'T' | 'Z'))
}

fn couper(texte: &str) -> String {
    texte.trim().chars().take(LETTRES_MAX).collect()
}

fn compter(familles: &mut Objet, acceptee: &Acceptee, quand: &str) {
    let ancienne = familles.get(&acceptee.famille);
    let champ = |nom: &str| ancienne.and_then(|a| a.get(nom));
    let nombre = champ("count").and_then(Value::as_u64).unwrap_or(0);
    let mut exemples = champ("examples")
        .and_then(Value::as_array)
        .cloned()
        .unwrap_or_default();
    let exemple = json!({ "from": couper(&acceptee.mot), "to": couper(&acceptee.correction) });
    let bas = |v: &Value| v.to_string().to_lowercase();
    if exemple["from"] != "" && !exemples.iter().any(|e| bas(e) == bas(&exemple)) {
        exemples.insert(0, exemple);
        exemples.truncate(EXEMPLES_MAX);
    }
    familles.insert(
        acceptee.famille.clone(),
        json!({ "count": nombre.saturating_add(1), "last": quand, "examples": exemples }),
    );
}

fn noter(dossier: &Dossier, acceptees: &[Acceptee], quand: &str) -> Result<(), String> {
    if !est_une_date(quand) || !acceptees.iter().all(|a| est_une_famille(&a.famille)) {
        return Err("corrections illisibles : rien n'a été compté".to_owned());
    }
    let coupe = |appli: &Objet| appli.get("trackMistakes") == Some(&Value::Bool(false));
    if acceptees.is_empty() || coupe(&Reglages::charger(dossier).appli) {
        return Ok(());
    }
    enregistrer(dossier, |appli| {
        // Le réglage a pu changer entre-temps.
        if coupe(appli) {
            return;
        }
        let mut familles = match appli.remove("mistakeStats") {
            Some(Value::Object(familles)) => familles,
            _ => Objet::new(),
        };
        for acceptee in acceptees.iter().take(CORRECTIONS_MAX) {
            if familles.len() < FAMILLES_MAX || familles.contains_key(&acceptee.famille) {
                compter(&mut familles, acceptee, quand);
            }
        }
        appli.insert("mistakeStats".to_owned(), Value::Object(familles));
        appli
            .entry("mistakeStatsSince")
            .or_insert_with(|| Value::from(quand));
    })
}

fn effacer(dossier: &Dossier) -> Result<(), String> {
    enregistrer(dossier, |appli| {
        appli.remove("mistakeStats");
        appli.remove("mistakeStatsSince");
    })
}

/// Compte des corrections acceptées ; `quand` : l'heure de l'interface, au format ISO.
#[tauri::command(async)]
pub fn noter_corrections(
    etat: State<'_, Etat>,
    acceptees: Vec<Acceptee>,
    quand: String,
) -> Result<(), String> {
    noter(&etat.dossier, &acceptees, &quand)
}

/// Les familles comptées, et depuis quand.
#[tauri::command(async)]
pub fn lire_recurrentes(etat: State<'_, Etat>) -> Value {
    let appli = Reglages::charger(&etat.dossier).appli;
    json!({ "familles": appli.get("mistakeStats"), "depuis": appli.get("mistakeStatsSince") })
}

/// Remet les comptes à zéro.
#[tauri::command(async)]
pub fn effacer_recurrentes(etat: State<'_, Etat>) -> Result<(), String> {
    effacer(&etat.dossier)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::moteur::tests::Dossier as Temporaire;

    const QUAND: &str = "2026-12-26T09:30:00.000Z";

    fn dossier(nom: &str) -> (Temporaire, Dossier) {
        let temp = Temporaire::new(nom);
        let dossier = Dossier::a(&temp.0);
        dossier.preparer().unwrap();
        (temp, dossier)
    }

    fn acceptee(famille: &str, mot: &str, correction: &str) -> Acceptee {
        Acceptee {
            famille: famille.to_owned(),
            mot: mot.to_owned(),
            correction: correction.to_owned(),
        }
    }

    #[test]
    fn une_correction_acceptee_se_compte_dans_sa_famille() {
        let (_temp, dossier) = dossier("rec-compte");
        // Des comptes repris de la 0.41, dont un abîmé.
        Reglages::modifier(&dossier, |r| {
            r.appli.insert(
                "mistakeStats".to_owned(),
                json!({ "homophones": { "count": 2, "last": "x", "examples": [{ "from": "a", "to": "à" }] }, "verbe": 3 }),
            );
        })
        .unwrap();
        let lot = [
            acceptee("homophones", "A ", "À"),
            acceptee("homophones", "et", "est"),
            acceptee("verbe", "viendras", "viendra"),
        ];
        noter(&dossier, &lot, QUAND).unwrap();
        noter(&dossier, &lot[..1], "2026-12-27T00:00:00Z").unwrap();
        let appli = Reglages::charger(&dossier).appli;
        assert_eq!(
            appli["mistakeStats"]["homophones"],
            json!({ "count": 5, "last": "2026-12-27T00:00:00Z", "examples": [{ "from": "et", "to": "est" }, { "from": "a", "to": "à" }] })
        );
        assert_eq!(appli["mistakeStats"]["verbe"]["count"], 1);
        assert_eq!(appli["mistakeStatsSince"], QUAND);
        effacer(&dossier).unwrap();
        assert!(Reglages::charger(&dossier).appli.is_empty());
    }

    #[test]
    fn rien_n_est_compte_quand_le_reglage_est_coupe() {
        let (_temp, dossier) = dossier("rec-coupe");
        Reglages::modifier(&dossier, |r| {
            r.appli.insert("trackMistakes".to_owned(), json!(false));
        })
        .unwrap();
        noter(&dossier, &[acceptee("verbe", "a", "b")], QUAND).unwrap();
        assert!(!Reglages::charger(&dossier).appli.contains_key("mistakeStats"));
    }

    #[test]
    fn une_famille_ou_une_date_inventee_est_refusee() {
        let (_temp, dossier) = dossier("rec-refus");
        for famille in ["", "../x", "é", &"a".repeat(41)] {
            assert!(noter(&dossier, &[acceptee(famille, "a", "b")], QUAND).is_err());
        }
        assert!(noter(&dossier, &[acceptee("verbe", "a", "b")], "<script>alert</script>").is_err());
        let trop: Vec<Acceptee> = (0..300)
            .map(|n| {
                let lettre = |n: u32| char::from_u32(97 + n).unwrap();
                acceptee(
                    &format!("{}{}", lettre(n / 26), lettre(n % 26)),
                    &"é".repeat(500),
                    "",
                )
            })
            .collect();
        noter(&dossier, &trop, QUAND).unwrap();
        let familles = Reglages::charger(&dossier).appli["mistakeStats"].clone();
        assert_eq!(familles.as_object().unwrap().len(), FAMILLES_MAX);
        assert_eq!(familles["aa"]["examples"][0]["from"], "é".repeat(LETTRES_MAX));
    }
}
