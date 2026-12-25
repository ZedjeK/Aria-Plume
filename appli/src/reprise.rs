//! Reprise des données de la 0.41.0 (Electron), qui rangeait tout dans `reglages.json`, dans le même dossier. Le socle
//! copie d'abord ce dossier, appelle [`reprendre`] une seule fois, et montre le bilan au premier lancement.
//!
//! Chaque valeur est relue avec les règles de l'ancienne version (`extension\core\shared\settings.js`, `sanitize`) :
//! une valeur illisible est laissée et comptée, sans emporter les autres. Les réglages repris gardent leur nom sous la
//! clé `appli` : le moteur et l'extension les lisent sous ce nom. Le bilan ne cite jamais un mot de l'utilisateur.

use std::collections::HashSet;
use std::path::Path;

use aria_coeur::Dossier;
use aria_coeur::reglages::{Reglages, Vitesse};
use aria_coeur::reprise::{Bilan, TEMOIN};
use serde_json::{Map, Value, json};

type Objet = Map<String, Value>;

const FICHIER: &str = "reglages.json";
/// Le nom du fichier jusqu'à la 0.39.
const FICHIER_D_AVANT: &str = "aria-plume-reglages.json";

/// Laissé sur place, hors de la copie. Ce que l'ancienne version garde pour le navigateur et pour Office : le jeton du
/// pont et la clé du certificat ne se doublent pas. Et ses programmes : l'ancienne appli mise de côté par
/// l'installation, son dossier de téléchargement et son cache d'avant la 0.40, plusieurs centaines de Mo.
pub const LAISSES: &[&str] = &[
    "electron",
    "extension",
    "mises-a-jour",
    "office",
    "pont",
    "programme.precedent",
    "secrets",
];

/// Un fichier plus gros n'est pas de l'ancienne version, dont les listes sont bornées : il n'est pas lu.
const OCTETS_MAX: u64 = 20 * 1024 * 1024;
const MOTS_MAX: usize = 5000;
const TERMES_MAX: usize = 500;
const LISTE_MAX: usize = 2000;
const STATISTIQUES_MAX: usize = 200_000;
const GENRES: &[&str] = &["orthographe", "grammaire", "style", "typographie"];

/// Le contenu d'un ancien fichier de réglages ; `None` s'il est illisible ou démesuré.
fn lire(chemin: &Path) -> Option<Objet> {
    if std::fs::metadata(chemin).ok()?.len() > OCTETS_MAX {
        return None;
    }
    serde_json::from_slice(&std::fs::read(chemin).ok()?).ok()
}

/// L'ancienne version a-t-elle laissé des données ici ? Ses réglages n'ont pas de numéro de format, ceux du socle en ont
/// un ; un fichier illisible compte, pour être dit. Sans cette question, un PC neuf s'entendrait parler d'une ancienne
/// version. Une reprise déjà commencée compte aussi : le socle sait où elle en est.
pub fn a_reprendre(dossier: &Dossier) -> bool {
    let reglages = dossier.reglages();
    let sans_format = reglages.is_file() && lire(&reglages).is_none_or(|lu| !lu.contains_key("format"));
    sans_format
        || dossier.racine().join(FICHIER_D_AVANT).is_file()
        || dossier.sauvegardes().join(TEMOIN).is_file()
}

/// Reprend les données depuis la copie de l'ancien dossier (voir `aria_coeur::reprise::une_fois`).
pub fn reprendre(copie: &Path, dossier: &Dossier, bilan: &mut Bilan) {
    let Some(chemin) = [FICHIER, FICHIER_D_AVANT]
        .iter()
        .map(|nom| copie.join(nom))
        .find(|chemin| chemin.is_file())
    else {
        return;
    };
    let Some(ancien) = lire(&chemin) else {
        bilan.non_repris.push(
            "réglages, dictionnaire et glossaire : le fichier est illisible ; il est gardé tel quel dans la copie"
                .to_owned(),
        );
        return;
    };
    // Déjà au format du socle : rien de la 0.41.0 ici.
    if ancien.contains_key("format") {
        return;
    }
    let mut tri = Tri::default();
    tri.lire(&ancien);
    let ecrit = Reglages::modifier(dossier, |reglages| {
        reglages.appli.extend(std::mem::take(&mut tri.appli));
        reprendre_ceux_du_socle(&ancien, reglages, &mut tri);
    });
    match ecrit {
        Ok(_) => {
            bilan.repris.append(&mut tri.repris);
            bilan.non_repris.append(&mut tri.non_repris);
        }
        Err(e) => bilan
            .non_repris
            .push(format!("réglages, dictionnaire et glossaire : {e}")),
    }
    if ancien.get("startWithWindows") == Some(&Value::Bool(true)) {
        bilan.non_repris.push(
            "démarrage avec Windows : à rattacher depuis l'accueil, ou à cocher dans les Paramètres"
                .to_owned(),
        );
    }
    if ancien.contains_key("hotkey") {
        bilan
            .non_repris
            .push("raccourci clavier de correction : pas encore dans cette version".to_owned());
    }
    // `secrets` existe toujours : c'est le jeton qui dit que l'ancienne version s'en servait.
    if ["extension", "office", "pont", "secrets/pont.jeton"]
        .iter()
        .any(|nom| dossier.racine().join(nom).exists())
    {
        bilan
            .non_repris
            .push("connexion avec le navigateur et Office : pas encore dans cette version".to_owned());
    }
}

/// Le fond animé et la recherche de mises à jour : des réglages du socle, sous d'autres noms.
fn reprendre_ceux_du_socle(ancien: &Objet, reglages: &mut Reglages, tri: &mut Tri) {
    if let Some(Value::Bool(chercher)) = ancien.get("checkUpdates") {
        reglages.chercher_mises_a_jour = *chercher;
        tri.repris.push("recherche de mises à jour".to_owned());
    }
    let mut fond = false;
    if let Some(Value::Bool(actif)) = ancien.get("fond.actif") {
        reglages.fond.actif = *actif;
        fond = true;
    }
    if let Some(vitesse) = ancien.get("fond.vitesse").and_then(Value::as_str) {
        reglages.fond.vitesse = match vitesse {
            "lente" => Vitesse::Lente,
            "rapide" => Vitesse::Rapide,
            _ => Vitesse::Normale,
        };
        fond = true;
    }
    if let (Some(minimum), Some(maximum)) = (
        ancien.get("fond.minimum").and_then(Value::as_i64),
        ancien.get("fond.maximum").and_then(Value::as_i64),
    ) {
        // Le socle ramène ces bornes dans les siennes.
        reglages.fond.minimum = minimum;
        reglages.fond.maximum = maximum;
        fond = true;
    }
    if fond {
        tri.repris.push("fond animé".to_owned());
    }
}

/// Ce qui passe de l'ancien fichier au nouveau, et ce qu'on en dit.
#[derive(Default)]
struct Tri {
    appli: Objet,
    repris: Vec<String>,
    non_repris: Vec<String>,
}

/// « 1 mot », « 12 mots » : le nom est donné au singulier et au pluriel.
fn compter(nombre: usize, (un, plusieurs): (&str, &str)) -> String {
    format!("{nombre} {}", if nombre > 1 { plusieurs } else { un })
}

impl Tri {
    fn lire(&mut self, ancien: &Objet) {
        self.liste(
            ancien,
            "dictionary",
            "dictionnaire",
            ("mot", "mots"),
            MOTS_MAX,
            mot,
        );
        self.liste(
            ancien,
            "glossary",
            "glossaire",
            ("terme", "termes"),
            TERMES_MAX,
            traduction,
        );
        self.liste(
            ancien,
            "keepTerms",
            "termes à ne pas traduire",
            ("terme", "termes"),
            TERMES_MAX,
            |v| v.as_str().and_then(terme).map(Value::String),
        );
        self.liste(
            ancien,
            "ignored",
            "fautes ignorées",
            ("faute", "fautes"),
            LISTE_MAX,
            ignoree,
        );
        self.statistiques(ancien);

        let avant = self.appli.len();
        for (cle, nom) in [
            ("disabledHosts", "sites exclus"),
            ("formalHosts", "sites en français soigné"),
            ("casualHosts", "sites en français courant"),
        ] {
            let deja = self.repris.len();
            self.liste(ancien, cle, nom, ("site", "sites"), LISTE_MAX, |v| {
                v.as_str().and_then(site).map(Value::String)
            });
            // Comptés avec les autres réglages, plus bas.
            self.repris.truncate(deja);
        }
        for cle in [
            "liveEnabled",
            "hideNativeSpellcheck",
            "formalFrench",
            "reviewBeforeSend",
            "trackMistakes",
            "repetitions",
        ] {
            self.valeur(ancien, cle, |v| v.as_bool().map(Value::Bool));
        }
        self.valeur(ancien, "debounceMs", |v| borne(v, 200, 2000));
        self.valeur(ancien, "repetitionDistance", |v| borne(v, 10, 60));
        self.valeur(ancien, "translateRegister", |v| {
            parmi(v, &["site", "tu", "vous", "libre"])
        });
        self.valeur(ancien, "englishDialect", |v| {
            parmi(v, &["american", "british", "canadian", "australian", "indian"])
        });
        self.valeur(ancien, "disabledKinds", |v| {
            let genres = v.as_array()?.iter().map(|g| parmi(g, GENRES));
            genres.collect::<Option<Vec<_>>>().map(Value::Array)
        });
        self.valeur(ancien, "colors", couleurs);
        if self.appli.len() > avant {
            self.repris
                .push("réglages de correction et de traduction".to_owned());
        }
    }

    /// Une liste, élément par élément, sans doublon ; au-delà de `max`, les plus récents.
    fn liste(
        &mut self,
        ancien: &Objet,
        cle: &str,
        nom: &str,
        unite: (&str, &str),
        max: usize,
        lire: impl Fn(&Value) -> Option<Value>,
    ) {
        let Some(valeur) = ancien.get(cle) else {
            return;
        };
        let Some(elements) = valeur.as_array() else {
            self.non_repris.push(format!("{nom} : illisible"));
            return;
        };
        let mut vus = HashSet::new();
        let mut gardes = Vec::new();
        let mut perdus = 0;
        for element in elements {
            match lire(element) {
                Some(garde) if vus.insert(garde.to_string()) => gardes.push(garde),
                Some(_) => {}
                None => perdus += 1,
            }
        }
        let trop = gardes.len().saturating_sub(max);
        gardes.drain(..trop);
        if !gardes.is_empty() {
            self.repris
                .push(format!("{nom} : {}", compter(gardes.len(), unite)));
        }
        if perdus > 0 {
            self.non_repris.push(format!(
                "{nom} : {}",
                compter(perdus, ("entrée illisible", "entrées illisibles"))
            ));
        }
        if trop > 0 {
            self.non_repris.push(format!(
                "{nom} : {} de trop, les plus anciens",
                compter(trop, unite)
            ));
        }
        // Une liste vidée exprès le reste : sans elle, le moteur reprendrait la sienne.
        self.appli.insert(cle.to_owned(), Value::Array(gardes));
    }

    /// Un réglage simple ; illisible, le moteur garde sa valeur par défaut.
    fn valeur(&mut self, ancien: &Objet, cle: &str, lire: impl Fn(&Value) -> Option<Value>) {
        match ancien.get(cle).map(lire) {
            None => {}
            Some(Some(valeur)) => {
                self.appli.insert(cle.to_owned(), valeur);
            }
            Some(None) => self
                .non_repris
                .push(format!("réglage « {cle} » : illisible, valeur par défaut")),
        }
    }

    fn statistiques(&mut self, ancien: &Objet) {
        match ancien.get("mistakeStats") {
            None => return,
            Some(Value::Object(familles)) if json!(familles).to_string().len() < STATISTIQUES_MAX => {
                if !familles.is_empty() {
                    self.repris.push(format!(
                        "fautes récurrentes : {}",
                        compter(familles.len(), ("famille", "familles"))
                    ));
                }
                self.appli.insert("mistakeStats".to_owned(), json!(familles));
            }
            Some(_) => {
                self.non_repris.push("fautes récurrentes : illisibles".to_owned());
                return;
            }
        }
        if let Some(depuis) = ancien.get("mistakeStatsSince").and_then(Value::as_str)
            && depuis.len() < 40
        {
            self.appli
                .insert("mistakeStatsSince".to_owned(), Value::from(depuis));
        }
    }
}

const fn de_mot(c: char) -> bool {
    matches!(c, '\'' | '’' | '.' | '_' | '-')
}

/// Lettres, chiffres, apostrophe, point, tiret ; une lettre ou un chiffre d'abord.
fn est_un_mot(texte: &str) -> bool {
    texte.starts_with(char::is_alphanumeric) && texte.chars().all(|c| c.is_alphanumeric() || de_mot(c))
}

/// Un mot du dictionnaire : 60 caractères au plus.
fn mot(valeur: &Value) -> Option<Value> {
    let texte = valeur.as_str()?.trim();
    (est_un_mot(texte) && texte.chars().count() <= 60).then(|| Value::from(texte))
}

/// Un terme du glossaire : un à quatre mots, 60 caractères au plus.
fn terme(texte: &str) -> Option<String> {
    let mots: Vec<&str> = texte.split_whitespace().collect();
    let terme = mots.join(" ");
    let suite = |mot: &&str| mot.chars().all(|c| c.is_alphanumeric() || de_mot(c));
    (est_un_mot(mots.first()?) && mots.len() <= 4 && mots.iter().all(suite) && terme.chars().count() <= 60)
        .then_some(terme)
}

fn traduction(valeur: &Value) -> Option<Value> {
    let cote = |cle: &str| terme(valeur.get(cle)?.as_str()?);
    Some(json!({ "fr": cote("fr")?, "en": cote("en")? }))
}

/// Une faute ignorée : le mot et la règle ; un genre inconnu compte comme de la grammaire.
fn ignoree(valeur: &Value) -> Option<Value> {
    let texte =
        |cle: &str| -> Option<String> { Some(valeur.get(cle)?.as_str()?.chars().take(200).collect()) };
    let genre = valeur.get("kind").and_then(|g| parmi(g, GENRES));
    Some(json!({
        "word": texte("word")?,
        "rule": texte("rule")?,
        "kind": genre.unwrap_or_else(|| Value::from("grammaire")),
    }))
}

/// « https://Mail.Google.com/mail » → « mail.google.com ».
fn site(texte: &str) -> Option<String> {
    let texte = texte.trim().to_lowercase();
    let hote = texte.split_once("://").map_or(texte.as_str(), |(_, reste)| reste);
    let hote = hote.strip_prefix("*.").unwrap_or(hote);
    let hote = hote.split(['/', ':', '?', '#']).next()?;
    let partie = |p: &str| !p.is_empty() && p.chars().all(|c| c.is_ascii_alphanumeric() || c == '-');
    (hote == "localhost" || (hote.contains('.') && hote.split('.').all(partie))).then(|| hote.to_owned())
}

fn parmi(valeur: &Value, permises: &[&str]) -> Option<Value> {
    let texte = valeur.as_str()?;
    permises.contains(&texte).then(|| Value::from(texte))
}

/// Un nombre entier, ramené dans ses bornes.
fn borne(valeur: &Value, min: i64, max: i64) -> Option<Value> {
    let nombre = valeur.as_i64().or_else(|| {
        let arrondi = valeur.as_f64()?.round();
        // Hors de ces bornes, le réglage n'a pas de sens, et la conversion tronquerait.
        #[allow(clippy::cast_possible_truncation)]
        (arrondi.abs() < 1e9).then_some(arrondi as i64)
    })?;
    Some(Value::from(nombre.clamp(min, max)))
}

fn couleurs(valeur: &Value) -> Option<Value> {
    let mut gardees = Objet::new();
    for (genre, couleur) in valeur.as_object()? {
        if let Some(couleur) = couleur.as_str()
            && ["orthographe", "grammaire", "style"].contains(&genre.as_str())
            && couleur.len() == 7
            && couleur
                .strip_prefix('#')
                .is_some_and(|hexa| hexa.chars().all(|c| c.is_ascii_hexdigit()))
        {
            gardees.insert(genre.clone(), Value::from(couleur.to_lowercase()));
        }
    }
    Some(Value::Object(gardees))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::moteur::tests::Dossier as Temporaire;
    use aria_coeur::reprise::une_fois_sans;
    use std::fs;

    /// Le fichier que la vraie 0.41.0 a écrit pendant l'essai de mise à jour, puis rempli comme elle le remplit.
    const DE_LA_041: &str = include_str!("../../tests/reprise/reglages-0.41.0.json");

    fn dossier_avec(nom: &str, reglages: &str) -> (Temporaire, Dossier) {
        let temp = Temporaire::new(nom);
        let dossier = Dossier::a(temp.0.join(".Aria-Plume"));
        dossier.preparer().unwrap();
        fs::write(dossier.reglages(), reglages).unwrap();
        (temp, dossier)
    }

    fn rejouer(dossier: &Dossier) -> Option<Bilan> {
        une_fois_sans(dossier, dossier.racine(), LAISSES, reprendre).unwrap()
    }

    #[test]
    fn les_donnees_de_la_041_sont_reprises_sous_leur_nom() {
        let (_temp, dossier) = dossier_avec("reprise-complete", DE_LA_041);
        assert!(a_reprendre(&dossier));
        let bilan = rejouer(&dossier).unwrap();
        let ancien: Value = serde_json::from_str(DE_LA_041).unwrap();
        let reglages = Reglages::charger(&dossier);
        for cle in [
            "dictionary",
            "glossary",
            "keepTerms",
            "ignored",
            "mistakeStats",
            "mistakeStatsSince",
            "englishDialect",
            "formalFrench",
            "translateRegister",
            "repetitionDistance",
            "disabledKinds",
            "disabledHosts",
            "formalHosts",
            "casualHosts",
            "colors",
            "debounceMs",
        ] {
            assert_eq!(reglages.appli.get(cle), ancien.get(cle), "{cle}");
        }
        assert_eq!(reglages.fond.vitesse, Vitesse::Lente);
        assert_eq!((reglages.fond.minimum, reglages.fond.maximum), (3, 8));
        assert!(!reglages.chercher_mises_a_jour);
        assert_eq!(
            bilan.repris,
            [
                "dictionnaire : 3 mots",
                "glossaire : 2 termes",
                "termes à ne pas traduire : 1 terme",
                "fautes ignorées : 1 faute",
                "fautes récurrentes : 2 familles",
                "réglages de correction et de traduction",
                "recherche de mises à jour",
                "fond animé",
            ]
        );
    }

    #[test]
    fn l_ancien_fichier_est_copie_avant_et_la_reprise_ne_se_rejoue_pas() {
        let (_temp, dossier) = dossier_avec("reprise-unique", DE_LA_041);
        let bilan = rejouer(&dossier).unwrap();
        let copie = Path::new(&bilan.copie).join(FICHIER);
        assert_eq!(fs::read_to_string(copie).unwrap(), DE_LA_041);
        Reglages::modifier(&dossier, |r| {
            r.appli.insert("dictionary".to_owned(), json!(["Nouveau"]));
        })
        .unwrap();
        assert!(rejouer(&dossier).is_none());
        assert_eq!(
            Reglages::charger(&dossier).appli["dictionary"],
            json!(["Nouveau"])
        );
    }

    #[test]
    fn un_fichier_illisible_n_est_pas_efface_et_se_dit() {
        for abime in ["{ \"dictionary\": [\"Elegoo\"", "[1, 2]", ""] {
            let (_temp, dossier) = dossier_avec("reprise-illisible", abime);
            assert!(a_reprendre(&dossier));
            let bilan = rejouer(&dossier).unwrap();
            assert!(bilan.repris.is_empty());
            assert!(
                bilan.non_repris[0].contains("illisible"),
                "{:?}",
                bilan.non_repris
            );
            assert_eq!(fs::read_to_string(dossier.reglages()).unwrap(), abime);
            assert_eq!(
                fs::read_to_string(Path::new(&bilan.copie).join(FICHIER)).unwrap(),
                abime
            );
        }
    }

    #[test]
    fn un_fichier_demesure_n_est_pas_lu() {
        let (_temp, dossier) = dossier_avec("reprise-demesuree", "{}");
        let fichier = fs::File::create(dossier.reglages()).unwrap();
        fichier.set_len(OCTETS_MAX + 1).unwrap();
        assert!(a_reprendre(&dossier) && lire(&dossier.reglages()).is_none());
    }

    #[test]
    fn une_valeur_abimee_n_emporte_pas_les_autres_et_n_est_jamais_citee() {
        let (_temp, dossier) = dossier_avec(
            "reprise-valeurs",
            r##"{ "dictionary": ["Elegoo", "  VLAN ", "Elegoo", "mot intime !", 12, "-tiret"],
                 "glossary": [{ "fr": "borne  Wi-Fi", "en": "access point" }, { "fr": "seul" }, null],
                 "ignored": "tout", "keepTerms": ["un deux trois quatre cinq"],
                 "debounceMs": 90000, "translateRegister": "nous", "disabledHosts": ["https://Mail.Example.com/x", "pas un site"],
                 "mistakeStats": [], "colors": { "style": "bleu", "grammaire": "#FF8A1F" } }"##,
        );
        let bilan = rejouer(&dossier).unwrap();
        let appli = Reglages::charger(&dossier).appli;
        assert_eq!(appli["dictionary"], json!(["Elegoo", "VLAN"]));
        assert_eq!(
            appli["glossary"],
            json!([{ "fr": "borne Wi-Fi", "en": "access point" }])
        );
        assert_eq!(appli["debounceMs"], json!(2000));
        assert_eq!(appli["disabledHosts"], json!(["mail.example.com"]));
        assert_eq!(appli["colors"], json!({ "grammaire": "#ff8a1f" }));
        assert!(!appli.contains_key("translateRegister") && !appli.contains_key("ignored"));
        let dit = bilan.non_repris.join("\n");
        for attendu in [
            "dictionnaire : 3 entrées illisibles",
            "glossaire : 2 entrées illisibles",
            "termes à ne pas traduire : 1 entrée illisible",
            "fautes ignorées : illisible",
            "fautes récurrentes : illisibles",
            "sites exclus : 1 entrée illisible",
            "réglage « translateRegister » : illisible, valeur par défaut",
        ] {
            assert!(dit.contains(attendu), "{attendu} dans :\n{dit}");
        }
        assert!(!dit.contains("intime") && !dit.contains("pas un site"));
    }

    #[test]
    fn ce_qui_ne_revient_pas_encore_se_dit_et_les_secrets_ne_se_doublent_pas() {
        let (_temp, dossier) = dossier_avec(
            "reprise-manques",
            r#"{ "hotkey": "Alt+Shift+C", "startWithWindows": true }"#,
        );
        fs::create_dir_all(dossier.racine().join("secrets")).unwrap();
        fs::write(dossier.racine().join("secrets").join("pont.jeton"), "chiffré").unwrap();
        fs::create_dir_all(dossier.racine().join("programme.precedent")).unwrap();
        let bilan = rejouer(&dossier).unwrap();
        let dit = bilan.non_repris.join("\n");
        assert!(dit.contains("démarrage avec Windows") && dit.contains("raccourci clavier"));
        assert!(dit.contains("navigateur et Office"));
        for laisse in ["secrets", "programme.precedent"] {
            assert!(!Path::new(&bilan.copie).join(laisse).exists(), "{laisse}");
        }
        assert!(dossier.racine().join("secrets").join("pont.jeton").is_file());
    }

    #[test]
    fn des_reglages_du_socle_ou_absents_ne_donnent_rien_a_reprendre() {
        let (_temp, dossier) = dossier_avec("reprise-neuve", &Reglages::default().vers_json().unwrap());
        assert!(!a_reprendre(&dossier));
        assert!(rejouer(&dossier).unwrap().repris.is_empty());
        let (_temp, dossier) = dossier_avec("reprise-vide", "{}");
        fs::remove_file(dossier.reglages()).unwrap();
        assert!(!a_reprendre(&dossier));
    }

    #[test]
    fn le_nom_d_avant_la_040_se_lit_aussi() {
        let (_temp, dossier) = dossier_avec("reprise-039", "{}");
        fs::remove_file(dossier.reglages()).unwrap();
        fs::write(
            dossier.racine().join(FICHIER_D_AVANT),
            r#"{ "dictionary": ["Elegoo"] }"#,
        )
        .unwrap();
        assert_eq!(rejouer(&dossier).unwrap().repris, ["dictionnaire : 1 mot"]);
        assert!(dossier.racine().join(FICHIER_D_AVANT).is_file());
    }
}
