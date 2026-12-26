//! Le vocabulaire de l'utilisateur (dictionnaire, glossaire, termes gardés, fautes ignorées) et les réglages de la
//! correction, changés depuis l'interface ; leur export et leur import. Chaque valeur passe par [`crate::propres`].
//!
//! Ni le journal ni une erreur ne cite un mot de l'utilisateur.

use std::fs::File;
use std::io::Read;
use std::path::Path;

use aria_coeur::fenetre::{Etat, fichiers as fenetre_fichiers};
use aria_coeur::reglages::Reglages;
use aria_coeur::{Dossier, fichiers, journal, sauvegardes};
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use tauri::{AppHandle, State};

use crate::propres::{self, Objet, Tri};

/// Un fichier plus gros n'est ni un export d'Aria Plume, ni une liste de mots.
const OCTETS_MAX: u64 = 5_000_000;

/// Les réglages que les Paramètres changent un par un.
const REGLABLES: &[&str] = &[
    "colors",
    "debounceMs",
    "disabledKinds",
    "englishDialect",
    "formalFrench",
    "repetitionDistance",
    "repetitions",
    "trackMistakes",
    "translateRegister",
];

/// Les listes du vocabulaire.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Liste {
    Dictionnaire,
    Glossaire,
    Gardes,
    Ignores,
}

impl Liste {
    const fn cle(self) -> &'static str {
        match self {
            Self::Dictionnaire => "dictionary",
            Self::Glossaire => "glossary",
            Self::Gardes => "keepTerms",
            Self::Ignores => "ignored",
        }
    }

    const fn maximum(self) -> usize {
        match self {
            Self::Dictionnaire => propres::MOTS_MAX,
            Self::Glossaire | Self::Gardes => propres::TERMES_MAX,
            Self::Ignores => propres::LISTE_MAX,
        }
    }
}

/// Ce qu'un ajout a fait.
#[derive(Debug, Default, PartialEq, Eq, Serialize)]
pub struct Ajout {
    pub ajoutes: usize,
    pub deja: usize,
    /// Les traductions que la nouvelle remplace : un terme n'en a qu'une.
    pub remplaces: usize,
    pub refuses: usize,
}

/// Ce qu'un import a repris, et ce qu'il a laissé.
#[derive(Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Import {
    pub repris: Vec<String>,
    pub non_repris: Vec<String>,
}

/// Les entrées d'une liste, relues.
fn entrees(appli: &Objet, liste: Liste) -> Vec<Value> {
    match propres::a_montrer(appli).remove(liste.cle()) {
        Some(Value::Array(entrees)) => entrees,
        _ => Vec::new(),
    }
}

pub fn enregistrer(dossier: &Dossier, changer: impl FnOnce(&mut Objet)) -> Result<(), String> {
    Reglages::modifier(dossier, |reglages| changer(&mut reglages.appli))
        .map(|_| ())
        .map_err(|e| format!("rien n'a été enregistré : {e}"))
}

/// Les entrées que donne un texte saisi, et le nombre de celles qui ne conviennent pas.
fn lire_saisie(liste: Liste, texte: &str, anglais: Option<&str>) -> (Vec<Value>, usize) {
    let morceaux: Vec<&str> = match liste {
        Liste::Dictionnaire => texte
            .split(|c: char| c.is_whitespace() || matches!(c, ',' | ';'))
            .collect(),
        Liste::Gardes => texte.split([',', ';', '\n']).collect(),
        Liste::Glossaire | Liste::Ignores => vec![texte],
    };
    let mut lues = Vec::new();
    let mut refuses = 0;
    for morceau in morceaux.iter().map(|m| m.trim()).filter(|m| !m.is_empty()) {
        let lue = match liste {
            Liste::Dictionnaire => propres::mot(&Value::from(morceau)),
            Liste::Gardes => propres::terme(morceau).map(Value::from),
            Liste::Glossaire => propres::terme(morceau)
                .zip(anglais.and_then(propres::terme))
                .map(|(fr, en)| json!({ "fr": fr, "en": en })),
            // Une faute s'ignore depuis la correction, avec sa règle : elle ne se saisit pas.
            Liste::Ignores => None,
        };
        match lue {
            Some(lue) => lues.push(lue),
            None => refuses += 1,
        }
    }
    (lues, refuses)
}

/// La même entrée ? Un mot du dictionnaire garde ses majuscules (« Elegoo ») ; un terme n'en tient pas compte.
fn pareille(liste: Liste, a: &Value, b: &Value) -> bool {
    let bas = |v: &Value| v.to_string().to_lowercase();
    a == b || (liste != Liste::Dictionnaire && bas(a) == bas(b))
}

/// Les deux traductions ont-elles un côté commun ?
fn se_remplacent(a: &Value, b: &Value) -> bool {
    ["fr", "en"].iter().any(|cote| {
        let lire = |v: &Value| v.get(cote).and_then(Value::as_str).map(str::to_lowercase);
        lire(a).is_some() && lire(a) == lire(b)
    })
}

fn ajouter(dossier: &Dossier, liste: Liste, texte: &str, anglais: Option<&str>) -> Result<Ajout, String> {
    let (nouvelles, refuses) = lire_saisie(liste, texte, anglais);
    if nouvelles.is_empty() {
        return Err(match liste {
            Liste::Dictionnaire => {
                "aucun mot valide : lettres, chiffres, apostrophe, point ou tiret, 60 caractères au plus"
            }
            Liste::Glossaire => "il faut le terme français et sa traduction, de quatre mots au plus chacun",
            Liste::Gardes => {
                "terme invalide : lettres, chiffres, apostrophe, point ou tiret, quatre mots au plus"
            }
            Liste::Ignores => "une faute s'ignore depuis la correction",
        }
        .to_owned());
    }
    let mut ajout = Ajout {
        refuses,
        ..Ajout::default()
    };
    let mut pleine = false;
    enregistrer(dossier, |appli| {
        let mut gardees = entrees(appli, liste);
        // Un import peut apporter des milliers de mots : ceux du dictionnaire se cherchent d'un coup.
        let mut connues: std::collections::HashSet<String> = gardees.iter().map(Value::to_string).collect();
        for nouvelle in nouvelles {
            let connue = if liste == Liste::Dictionnaire {
                !connues.insert(nouvelle.to_string())
            } else {
                gardees.iter().any(|g| pareille(liste, g, &nouvelle))
            };
            if connue {
                ajout.deja += 1;
                continue;
            }
            if liste == Liste::Glossaire {
                let avant = gardees.len();
                gardees.retain(|g| !se_remplacent(g, &nouvelle));
                ajout.remplaces += avant - gardees.len();
            }
            gardees.push(nouvelle);
            ajout.ajoutes += 1;
            if gardees.len() > liste.maximum() {
                break;
            }
        }
        // Une liste trop longue perdrait ses plus anciennes entrées sans le dire : rien ne change.
        pleine = gardees.len() > liste.maximum();
        if !pleine && ajout.ajoutes > 0 {
            appli.insert(liste.cle().to_owned(), Value::Array(gardees));
        }
    })?;
    if pleine {
        return Err(format!(
            "cette liste s'arrête à {} entrées : rien n'a été ajouté",
            liste.maximum()
        ));
    }
    Ok(ajout)
}

/// Ne signale plus une faute : ce mot, pour cette règle.
fn ignorer(dossier: &Dossier, faute: &Value) -> Result<(), String> {
    let mot = faute
        .get("word")
        .and_then(Value::as_str)
        .unwrap_or_default()
        .trim();
    let lue = propres::ignoree(faute)
        // Un mot ou une règle coupés ne correspondraient plus à rien.
        .filter(|lue| !mot.is_empty() && lue["word"] == mot && lue["rule"] == faute["rule"])
        .ok_or("cette faute ne peut pas être ignorée")?;
    let mut pleine = false;
    enregistrer(dossier, |appli| {
        let mut gardees = entrees(appli, Liste::Ignores);
        if gardees.contains(&lue) {
            return;
        }
        gardees.push(lue);
        pleine = gardees.len() > Liste::Ignores.maximum();
        if !pleine {
            appli.insert(Liste::Ignores.cle().to_owned(), Value::Array(gardees));
        }
    })?;
    if pleine {
        return Err(format!(
            "la liste des fautes ignorées s'arrête à {} : retires-en dans Vocabulaire",
            Liste::Ignores.maximum()
        ));
    }
    Ok(())
}

fn retirer(dossier: &Dossier, liste: Liste, entree: &Value) -> Result<(), String> {
    enregistrer(dossier, |appli| {
        let mut gardees = entrees(appli, liste);
        gardees.retain(|gardee| gardee != entree);
        appli.insert(liste.cle().to_owned(), Value::Array(gardees));
    })
}

fn regler(dossier: &Dossier, cle: &str, valeur: &Value) -> Result<(), String> {
    let lue = REGLABLES
        .contains(&cle)
        .then(|| propres::simple(cle, valeur))
        .flatten()
        .ok_or("ce réglage n'accepte pas cette valeur")?;
    enregistrer(dossier, |appli| {
        appli.insert(cle.to_owned(), lue);
    })
}

/// Le fichier d'export, dans la forme de la 0.41 et de l'extension, qui savent le relire. Les fautes récurrentes n'y sont
/// pas, comme avant.
fn exporter(dossier: &Dossier) -> Result<Vec<u8>, String> {
    let mut tri = Tri::default();
    tri.lire(&Reglages::charger(dossier).appli);
    tri.appli.retain(|cle, _| !cle.starts_with("mistakeStats"));
    let contenu = json!({ "app": "Aria Plume", "version": env!("CARGO_PKG_VERSION"), "settings": tri.appli });
    serde_json::to_vec_pretty(&contenu).map_err(|e| format!("export impossible : {e}"))
}

/// Reprend un export d'Aria Plume (l'appli, la 0.41 ou l'extension). Ce que le fichier contient remplace ce qui est là,
/// après une copie de `reglages.json` ; le reste ne change pas.
fn importer(dossier: &Dossier, octets: &[u8]) -> Result<Import, String> {
    let octets = octets.strip_prefix(b"\xEF\xBB\xBF").unwrap_or(octets);
    let lu: Value = serde_json::from_slice(octets)
        .map_err(|_| "ce fichier n'est pas un export d'Aria Plume : rien n'a changé".to_owned())?;
    let mut tri = Tri::default();
    if let Some(objet) = lu.get("settings").unwrap_or(&lu).as_object() {
        tri.lire(objet);
    }
    if tri.appli.is_empty() {
        return Err("aucun réglage d'Aria Plume dans ce fichier : rien n'a changé".to_owned());
    }
    let fichier = dossier.reglages();
    if fichier.is_file() {
        sauvegardes::sauvegarder(dossier, &fichier)
            .map_err(|e| format!("rien n'a changé, la copie de tes réglages a échoué : {e}"))?;
    }
    enregistrer(dossier, |appli| appli.extend(std::mem::take(&mut tri.appli)))?;
    journal::consigner(dossier, "réglages", "importés depuis un fichier");
    Ok(Import {
        repris: tri.repris,
        non_repris: tri.non_repris,
    })
}

/// Les mots du dictionnaire, un par ligne, dans l'ordre alphabétique.
fn exporter_mots(dossier: &Dossier) -> Vec<u8> {
    let entrees = entrees(&Reglages::charger(dossier).appli, Liste::Dictionnaire);
    let mut mots: Vec<&str> = entrees.iter().filter_map(Value::as_str).collect();
    mots.sort_by_key(|mot| mot.to_lowercase());
    mots.iter()
        .flat_map(|mot| [mot, "\r\n"])
        .collect::<String>()
        .into_bytes()
}

fn importer_mots(dossier: &Dossier, octets: Vec<u8>) -> Result<Ajout, String> {
    let texte = String::from_utf8(octets)
        .map_err(|_| "ce fichier n'est pas un texte en UTF-8 : rien n'a changé".to_owned())?;
    ajouter(
        dossier,
        Liste::Dictionnaire,
        texte.trim_start_matches('\u{feff}'),
        None,
    )
}

fn verifier_accord(app: &AppHandle, chemin: &Path) -> Result<(), String> {
    if fenetre_fichiers::accorde(app, chemin) {
        Ok(())
    } else {
        Err("choisis d'abord ce fichier dans la fenêtre de Windows".to_owned())
    }
}

/// Le contenu d'un fichier choisi par l'utilisateur, sans jamais lire plus que le maximum.
fn lire_fichier(chemin: &Path) -> Result<Vec<u8>, String> {
    let illisible = |e: std::io::Error| format!("ce fichier ne se lit pas : {e}");
    let mut octets = Vec::new();
    File::open(chemin)
        .map_err(illisible)?
        .take(OCTETS_MAX + 1)
        .read_to_end(&mut octets)
        .map_err(illisible)?;
    if octets.len() as u64 > OCTETS_MAX {
        return Err("ce fichier est trop gros : rien n'a changé".to_owned());
    }
    Ok(octets)
}

fn ecrire_fichier(app: &AppHandle, etat: &Etat, chemin: &Path, contenu: &[u8]) -> Result<(), String> {
    verifier_accord(app, chemin)?;
    fichiers::reecrire(&etat.dossier, chemin, contenu)
        .map(|_| ())
        .map_err(|e| format!("export impossible : {e}"))
}

/// Le vocabulaire et les réglages de la correction, complets.
#[tauri::command(async)]
pub fn lire_propres(etat: State<'_, Etat>) -> Objet {
    propres::a_montrer(&Reglages::charger(&etat.dossier).appli)
}

/// Change un réglage de la correction ou de la traduction.
#[tauri::command(async)]
pub fn regler_propre(etat: State<'_, Etat>, cle: String, valeur: Value) -> Result<(), String> {
    regler(&etat.dossier, &cle, &valeur)
}

/// Ajoute un ou plusieurs mots à une liste ; `anglais` : la traduction, pour le glossaire.
#[tauri::command(async)]
pub fn ajouter_vocabulaire(
    etat: State<'_, Etat>,
    liste: Liste,
    texte: String,
    anglais: Option<String>,
) -> Result<Ajout, String> {
    if texte.len() as u64 > OCTETS_MAX {
        return Err("ce texte est trop long : rien n'a changé".to_owned());
    }
    ajouter(&etat.dossier, liste, &texte, anglais.as_deref())
}

/// Ignore une faute que la correction vient de signaler.
#[tauri::command(async)]
pub fn ignorer_faute(etat: State<'_, Etat>, faute: Value) -> Result<(), String> {
    ignorer(&etat.dossier, &faute)
}

/// Retire une entrée d'une liste.
#[tauri::command(async)]
pub fn retirer_vocabulaire(etat: State<'_, Etat>, liste: Liste, entree: Value) -> Result<(), String> {
    retirer(&etat.dossier, liste, &entree)
}

/// Écrit les réglages et le vocabulaire dans le fichier choisi.
#[tauri::command(async)]
pub fn exporter_propres(app: AppHandle, etat: State<'_, Etat>, chemin: String) -> Result<(), String> {
    ecrire_fichier(&app, &etat, Path::new(&chemin), &exporter(&etat.dossier)?)
}

/// Reprend les réglages et le vocabulaire du fichier choisi.
#[tauri::command(async)]
pub fn importer_propres(app: AppHandle, etat: State<'_, Etat>, chemin: String) -> Result<Import, String> {
    verifier_accord(&app, Path::new(&chemin))?;
    importer(&etat.dossier, &lire_fichier(Path::new(&chemin))?)
}

/// Écrit le dictionnaire dans le fichier choisi, un mot par ligne.
#[tauri::command(async)]
pub fn exporter_dictionnaire(app: AppHandle, etat: State<'_, Etat>, chemin: String) -> Result<(), String> {
    ecrire_fichier(&app, &etat, Path::new(&chemin), &exporter_mots(&etat.dossier))
}

/// Ajoute au dictionnaire les mots du fichier choisi.
#[tauri::command(async)]
pub fn importer_dictionnaire(app: AppHandle, etat: State<'_, Etat>, chemin: String) -> Result<Ajout, String> {
    verifier_accord(&app, Path::new(&chemin))?;
    importer_mots(&etat.dossier, lire_fichier(Path::new(&chemin))?)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::moteur::tests::Dossier as Temporaire;
    use std::fs;

    const EXPORT_041: &str = include_str!("../../tests/reprise/reglages-0.41.0.json");

    fn dossier(nom: &str) -> (Temporaire, Dossier) {
        let temp = Temporaire::new(nom);
        let dossier = Dossier::a(&temp.0);
        dossier.preparer().unwrap();
        (temp, dossier)
    }

    fn lire(dossier: &Dossier, cle: &str) -> Value {
        propres::a_montrer(&Reglages::charger(dossier).appli)[cle].clone()
    }

    #[test]
    fn plusieurs_mots_s_ajoutent_d_un_coup_sans_doublon() {
        let (_temp, dossier) = dossier("voc-mots");
        let fait = ajouter(
            &dossier,
            Liste::Dictionnaire,
            " Elegoo, systemd;Hávamál\nElegoo  <b> ",
            None,
        );
        assert_eq!(
            fait,
            Ok(Ajout {
                ajoutes: 3,
                deja: 1,
                refuses: 1,
                remplaces: 0
            })
        );
        // Un mot garde ses majuscules : « elegoo » est une autre entrée.
        ajouter(&dossier, Liste::Dictionnaire, "elegoo", None).unwrap();
        assert_eq!(
            lire(&dossier, "dictionary"),
            json!(["Elegoo", "systemd", "Hávamál", "elegoo"])
        );
    }

    #[test]
    fn une_saisie_sans_rien_de_valide_ne_change_rien() {
        let (_temp, dossier) = dossier("voc-vide");
        for texte in ["", "  ,; ", "<script>", &"a".repeat(61)] {
            assert!(ajouter(&dossier, Liste::Dictionnaire, texte, None).is_err());
        }
        assert!(ajouter(&dossier, Liste::Glossaire, "borne", None).is_err());
        assert!(ajouter(&dossier, Liste::Glossaire, "borne", Some(" ")).is_err());
        assert!(ajouter(&dossier, Liste::Ignores, "nickel", None).is_err());
        assert!(!dossier.reglages().exists());
    }

    #[test]
    fn un_terme_n_a_qu_une_traduction() {
        let (_temp, dossier) = dossier("voc-glossaire");
        ajouter(&dossier, Liste::Glossaire, "borne", Some("terminal")).unwrap();
        ajouter(
            &dossier,
            Liste::Glossaire,
            "poste  de travail",
            Some("workstation"),
        )
        .unwrap();
        let fait = ajouter(&dossier, Liste::Glossaire, "Borne", Some("access point")).unwrap();
        assert_eq!((fait.ajoutes, fait.remplaces), (1, 1));
        assert_eq!(
            lire(&dossier, "glossary"),
            json!([{ "fr": "poste de travail", "en": "workstation" }, { "fr": "Borne", "en": "access point" }])
        );
        assert_eq!(
            ajouter(&dossier, Liste::Glossaire, "borne", Some("Access point"))
                .unwrap()
                .deja,
            1
        );
    }

    #[test]
    fn une_liste_pleine_refuse_au_lieu_de_perdre_les_anciens() {
        let (_temp, dossier) = dossier("voc-pleine");
        let mots = |de: usize, a: usize| (de..a).map(|n| format!("mot{n} ")).collect::<String>();
        ajouter(
            &dossier,
            Liste::Dictionnaire,
            &mots(0, propres::MOTS_MAX - 1),
            None,
        )
        .unwrap();
        let refus = ajouter(&dossier, Liste::Dictionnaire, "un deux", None).unwrap_err();
        assert!(refus.contains("5000"), "{refus}");
        let gardes = lire(&dossier, "dictionary");
        assert_eq!(gardes.as_array().unwrap().len(), propres::MOTS_MAX - 1);
        assert_eq!(gardes[0], "mot0");
        // Une saisie démesurée est refusée tout de suite, sans tout comparer.
        let demesuree: String = (0..200_000).map(|n| format!("terme{n},")).collect();
        assert!(ajouter(&dossier, Liste::Gardes, &demesuree, None).is_err());
        assert_eq!(lire(&dossier, "keepTerms"), json!([]));
    }

    #[test]
    fn une_faute_s_ignore_une_fois_et_se_tait_par_son_mot_et_sa_regle() {
        let (_temp, dossier) = dossier("voc-ignorer");
        let faute = json!({ "word": "nickel", "rule": "spelling", "kind": "orthographe" });
        ignorer(&dossier, &faute).unwrap();
        ignorer(&dossier, &faute).unwrap();
        assert_eq!(lire(&dossier, "ignored"), json!([faute]));
        for refusee in [
            json!("nickel"),
            json!({ "word": " ", "rule": "spelling" }),
            json!({ "word": "nickel" }),
            json!({ "word": "a".repeat(201), "rule": "spelling" }),
        ] {
            assert!(ignorer(&dossier, &refusee).is_err(), "{refusee}");
        }
        assert_eq!(lire(&dossier, "ignored"), json!([faute]));
    }

    #[test]
    fn les_couleurs_et_le_delai_se_reglent_dans_leurs_bornes() {
        let (_temp, dossier) = dossier("voc-couleurs");
        assert_eq!(lire(&dossier, "debounceMs"), 500);
        regler(&dossier, "debounceMs", &json!(50)).unwrap();
        assert_eq!(lire(&dossier, "debounceMs"), 200);
        regler(
            &dossier,
            "colors",
            &json!({ "style": "#ABCDEF", "grammaire": "red;}" }),
        )
        .unwrap();
        assert_eq!(
            lire(&dossier, "colors"),
            json!({ "orthographe": "#ff5c7a", "grammaire": "#ff8a1f", "style": "#abcdef" })
        );
    }

    #[test]
    fn une_entree_se_retire_seule() {
        let (_temp, dossier) = dossier("voc-retirer");
        ajouter(&dossier, Liste::Gardes, "Aria Plume, logs", None).unwrap();
        retirer(&dossier, Liste::Gardes, &json!("logs")).unwrap();
        retirer(&dossier, Liste::Gardes, &json!("jamais vu")).unwrap();
        assert_eq!(lire(&dossier, "keepTerms"), json!(["Aria Plume"]));
    }

    #[test]
    fn un_reglage_hors_liste_ou_hors_bornes_est_refuse_ou_ramene() {
        let (_temp, dossier) = dossier("voc-regler");
        assert!(regler(&dossier, "dictionary", &json!([])).is_err());
        assert!(regler(&dossier, "mistakeStats", &json!({})).is_err());
        assert!(regler(&dossier, "englishDialect", &json!("klingon")).is_err());
        assert!(regler(&dossier, "disabledKinds", &json!(["style", "autre"])).is_err());
        regler(&dossier, "repetitionDistance", &json!(900)).unwrap();
        regler(&dossier, "disabledKinds", &json!(["style"])).unwrap();
        assert_eq!(lire(&dossier, "repetitionDistance"), 60);
        assert_eq!(lire(&dossier, "disabledKinds"), json!(["style"]));
        assert_eq!(lire(&dossier, "repetitions"), true);
    }

    #[test]
    fn un_export_se_reimporte_a_l_identique_sans_les_fautes_recurrentes() {
        let (_temp, source) = dossier("voc-export");
        importer(&source, EXPORT_041.as_bytes()).unwrap();
        let export = exporter(&source).unwrap();
        assert!(!String::from_utf8_lossy(&export).contains("mistakeStats"));
        let (_temp2, cible) = dossier("voc-import");
        let fait = importer(&cible, &export).unwrap();
        assert!(
            fait.repris.contains(&"dictionnaire : 3 mots".to_owned()),
            "{:?}",
            fait.repris
        );
        assert!(fait.non_repris.is_empty(), "{:?}", fait.non_repris);
        assert_eq!(exporter(&cible).unwrap(), export);
        assert_eq!(lire(&cible, "formalFrench"), true);
    }

    #[test]
    fn un_fichier_importe_invalide_ne_change_rien() {
        let (_temp, dossier) = dossier("voc-invalide");
        ajouter(&dossier, Liste::Dictionnaire, "Elegoo", None).unwrap();
        let avant = fs::read(dossier.reglages()).unwrap();
        for contenu in [
            "",
            "pas du json",
            "[]",
            "{}",
            "42",
            r#"{ "settings": [] }"#,
            r#"{ "autre": true }"#,
            r#"{ "dictionary": "Elegoo" }"#,
            r#"{ "dictionary": [1, "<b>"] }"#,
        ] {
            let refus = importer(&dossier, contenu.as_bytes()).unwrap_err();
            assert!(refus.contains("rien n'a changé"), "{contenu} : {refus}");
        }
        assert!(importer_mots(&dossier, vec![0xff, 0xfe, 0x41]).is_err());
        assert_eq!(fs::read(dossier.reglages()).unwrap(), avant);
    }

    #[test]
    fn l_import_garde_une_copie_et_ne_touche_pas_au_reste() {
        let (_temp, dossier) = dossier("voc-copie");
        ajouter(&dossier, Liste::Dictionnaire, "Elegoo", None).unwrap();
        ajouter(&dossier, Liste::Gardes, "logs", None).unwrap();
        let avant = fs::read(dossier.reglages()).unwrap();
        // Avec la marque d'ordre des octets que pose le Bloc-notes.
        let fait = importer(&dossier, "\u{feff}{ \"dictionary\": [\"VLAN\", 3] }".as_bytes()).unwrap();
        assert_eq!(fait.non_repris, ["dictionnaire : 1 entrée illisible"]);
        assert_eq!(lire(&dossier, "dictionary"), json!(["VLAN"]));
        assert_eq!(lire(&dossier, "keepTerms"), json!(["logs"]));
        let copie_gardee = fs::read_dir(dossier.sauvegardes())
            .unwrap()
            .flatten()
            .any(|f| fs::read(f.path()).is_ok_and(|contenu| contenu == avant));
        assert!(copie_gardee);
    }

    #[test]
    fn la_liste_de_mots_sort_triee_et_se_relit() {
        let (_temp, dossier) = dossier("voc-liste");
        ajouter(&dossier, Liste::Dictionnaire, "VLAN Elegoo systemd", None).unwrap();
        let liste = exporter_mots(&dossier);
        assert_eq!(liste, b"Elegoo\r\nsystemd\r\nVLAN\r\n");
        assert_eq!(importer_mots(&dossier, liste).unwrap().deja, 3);
    }

    #[test]
    fn un_fichier_demesure_n_est_pas_lu_en_entier() {
        let (temp, _dossier) = dossier("voc-gros");
        let gros = temp.0.join("gros.json");
        File::create(&gros).unwrap().set_len(OCTETS_MAX + 1).unwrap();
        assert!(lire_fichier(&gros).unwrap_err().contains("trop gros"));
        assert!(lire_fichier(&temp.0.join("absent.json")).is_err());
    }
}
