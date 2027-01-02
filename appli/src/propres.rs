//! Les réglages propres à Aria Plume, sous la clé `appli` de `reglages.json` : le vocabulaire de l'utilisateur et ce que la
//! correction signale. Leurs noms et leurs règles sont ceux du moteur et de l'extension
//! (`extension\core\shared\settings.js`, `sanitize`). La reprise de la 0.41, l'import d'un fichier et les gestes de
//! l'interface passent tous par ici : une valeur qui ne convient pas est laissée et comptée, sans emporter les autres.

use std::collections::HashSet;

use serde_json::{Map, Value, json};

pub type Objet = Map<String, Value>;

pub const MOTS_MAX: usize = 5000;
pub const TERMES_MAX: usize = 500;
pub const LISTE_MAX: usize = 2000;
const STATISTIQUES_MAX: usize = 200_000;
const GENRES: &[&str] = &["orthographe", "grammaire", "style", "typographie"];

/// Les couleurs d'origine des soulignements ; la typographie prend celle du style.
const COULEURS: &[(&str, &str)] = &[
    ("orthographe", "#ff5c7a"),
    ("grammaire", "#ff8a1f"),
    ("style", "#5c8bff"),
];

/// Les réglages d'une seule valeur.
const SIMPLES: &[&str] = &[
    "liveEnabled",
    "hideNativeSpellcheck",
    "formalFrench",
    "reviewBeforeSend",
    "trackMistakes",
    "repetitions",
    "debounceMs",
    "repetitionDistance",
    "translateRegister",
    "englishDialect",
    "disabledKinds",
    "colors",
];

/// La valeur d'un de ces réglages, ramenée dans ses bornes ; `None` si elle ne convient pas.
pub fn simple(cle: &str, valeur: &Value) -> Option<Value> {
    match cle {
        "liveEnabled"
        | "hideNativeSpellcheck"
        | "formalFrench"
        | "reviewBeforeSend"
        | "trackMistakes"
        | "repetitions" => valeur.as_bool().map(Value::Bool),
        "debounceMs" => borne(valeur, 200, 2000),
        "repetitionDistance" => borne(valeur, 10, 60),
        "translateRegister" => parmi(valeur, &["site", "tu", "vous", "libre"]),
        "englishDialect" => parmi(
            valeur,
            &["american", "british", "canadian", "australian", "indian"],
        ),
        "disabledKinds" => {
            let genres = valeur.as_array()?.iter().map(|g| parmi(g, GENRES));
            genres.collect::<Option<Vec<_>>>().map(Value::Array)
        }
        "colors" => couleurs(valeur),
        _ => None,
    }
}

/// Ce que l'interface montre : ces réglages relus, et la valeur du moteur pour ceux qui manquent.
pub fn a_montrer(appli: &Objet) -> Objet {
    let mut tri = Tri::default();
    tri.lire(appli);
    let par_defaut = json!({
        "dictionary": [], "glossary": [], "keepTerms": [], "ignored": [],
        "disabledKinds": [], "formalFrench": false, "repetitions": true, "repetitionDistance": 30,
        "englishDialect": "american", "translateRegister": "site",
        "debounceMs": 500, "trackMistakes": true, "colors": {},
    });
    let Value::Object(mut montres) = par_defaut else {
        return Objet::new();
    };
    for (cle, valeur) in &mut montres {
        if let Some(lue) = tri.appli.remove(cle) {
            *valeur = lue;
        }
    }
    // Une couleur jamais choisie, ou illisible, garde celle d'origine.
    if let Some(Value::Object(couleurs)) = montres.get_mut("colors") {
        for (genre, origine) in COULEURS {
            couleurs.entry(*genre).or_insert_with(|| Value::from(*origine));
        }
    }
    montres
}

/// Ce qui passe d'un fichier aux réglages, et ce qu'on en dit.
#[derive(Default)]
pub struct Tri {
    pub appli: Objet,
    pub repris: Vec<String>,
    pub non_repris: Vec<String>,
}

/// « 1 mot », « 12 mots » : le nom est donné au singulier et au pluriel.
pub fn compter(nombre: usize, (un, plusieurs): (&str, &str)) -> String {
    format!("{nombre} {}", if nombre > 1 { plusieurs } else { un })
}

impl Tri {
    pub fn lire(&mut self, ancien: &Objet) {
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
        for cle in SIMPLES {
            self.valeur(ancien, cle, |v| simple(cle, v));
        }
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
        // Une liste vidée exprès le reste : sans elle, le moteur reprendrait la sienne. Une liste dont rien ne se lit, elle,
        // ne remplace pas celle qui est là.
        if !gardes.is_empty() || perdus == 0 {
            self.appli.insert(cle.to_owned(), Value::Array(gardes));
        }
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
pub fn mot(valeur: &Value) -> Option<Value> {
    let texte = valeur.as_str()?.trim();
    (est_un_mot(texte) && texte.chars().count() <= 60).then(|| Value::from(texte))
}

/// Un terme du glossaire : un à quatre mots, 60 caractères au plus.
pub fn terme(texte: &str) -> Option<String> {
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
pub fn ignoree(valeur: &Value) -> Option<Value> {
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
            && COULEURS.iter().any(|(connu, _)| connu == genre)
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
