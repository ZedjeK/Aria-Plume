//! L'installation du moteur (docs/FICHE.md) : Node, les modèles de traduction et le moteur, téléchargés à part, une
//! fois, dans le dossier commun des applis Aria. Chaque fichier a sa source épinglée, sa taille et son empreinte,
//! connues de l'exe et vérifiées avant usage par le module « telechargement » du socle ; une coupure reprend où elle
//! en était. Rien ne se télécharge sans un geste de l'utilisateur, à qui le volume est annoncé.
//!
//! Le moteur et les modèles sont joints à la release de l'appli (moteur\paquet.mjs, tools\release-en-plus.txt) :
//! build.ps1 donne leur taille et leur empreinte à l'exe par la variable `ARIA_PAQUETS`.

use std::fs::{self, File};
use std::io::{self, Read};
use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::Mutex;

use aria_coeur::commun::Commun;
use aria_coeur::mises_a_jour::{Version, ecrire_version, lire_version, prefixe_telechargement};
use aria_coeur::moteurs::{self, Issue};
use aria_coeur::telechargement::{self, Attendu, telecharger};
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use zip::ZipArchive;

use crate::moteur::{self, APPLI, MODELES, MOTEUR, Moteur, NODE, PLAGE_MOTEUR, PLAGE_NODE};

/// Ce que l'exe sait des paquets de sa release ; rien dans un exe compilé sans build.ps1.
const PAQUETS: Option<&str> = option_env!("ARIA_PAQUETS");
/// La version de Node installée quand le PC n'en a pas, avec la taille et l'empreinte publiées par nodejs.org
/// (`SHASUMS256.txt`). Un correctif de sécurité de Node se reprend ici.
const NODE_INSTALLE: Version = (24, 24, 0);
const NODE_TAILLE: u64 = 37_858_374;
const NODE_SHA256: &str = "97cde0e6f2bfc44422cdb37ea507ca06f257b8bd70852ee532d44684e46561fc";
/// Node et le moteur tiennent largement dessous : au-delà, le zip n'est pas celui qu'on croit.
const TAILLE_EXTRAITE_MAX: u64 = 1024 * 1024 * 1024;
/// La part de la progression donnée aux téléchargements ; le reste va à la décompression et à l'essai.
const PART_DU_RESEAU: f64 = 0.9;
const ANNULEE: &str = "annulée";

/// Une installation à la fois : deux écriraient dans les mêmes fichiers.
static EN_COURS: Mutex<()> = Mutex::new(());

/// Un zip joint à la release, tel que moteur\paquet.mjs le décrit.
#[derive(Debug, Clone, Deserialize)]
struct Paquet {
    nom: String,
    version: String,
    taille: u64,
    sha256: String,
}

#[derive(Debug, Clone, Deserialize)]
struct Paquets {
    moteur: Paquet,
    modeles: Paquet,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Sorte {
    Node,
    Modeles,
    Moteur,
}

/// Une chose à installer : ce que c'est, sa version et son fichier.
#[derive(Debug, Clone)]
struct Piece {
    sorte: Sorte,
    version: Version,
    attendu: Attendu,
}

impl Piece {
    fn nom(&self) -> &'static str {
        match self.sorte {
            Sorte::Node => "Node",
            Sorte::Modeles => "Modèles de traduction",
            Sorte::Moteur => "Moteur de correction",
        }
    }

    fn hote(&self) -> &str {
        self.attendu.adresse.split('/').nth(2).unwrap_or_default()
    }

    /// Une version au moins aussi récente est-elle déjà en service ?
    fn installee(&self, commun: &Commun) -> bool {
        let plage = match self.sorte {
            Sorte::Modeles => return moteur::dossier_modeles(commun).is_dir(),
            Sorte::Node => PLAGE_NODE,
            Sorte::Moteur => PLAGE_MOTEUR,
        };
        moteurs::choisir(commun, self.dossier_moteur(), plage).is_some_and(|(v, _)| v >= self.version)
    }

    fn dossier_moteur(&self) -> &'static str {
        if self.sorte == Sorte::Node {
            NODE
        } else {
            moteur::PAQUET
        }
    }

    /// Où son zip se télécharge. L'empreinte dans le nom : un partiel laissé par une autre version ne se reprend pas.
    fn zip(&self, telechargements: &Path) -> PathBuf {
        let empreinte: String = self.attendu.sha256.chars().take(16).collect();
        telechargements.join(format!("{empreinte}.zip"))
    }
}

/// Ce qu'il faut pour servir, dans l'ordre où l'installer : l'essai du moteur a besoin des deux autres.
fn pieces(paquets: Option<&str>, version_appli: &str) -> Result<Vec<Piece>, String> {
    let paquets: Paquets = paquets
        .and_then(|texte| serde_json::from_str(texte).ok())
        .ok_or("Cet exe a été compilé sans build.ps1 : il ne sait pas où télécharger le moteur.")?;
    let version_node = ecrire_version(NODE_INSTALLE);
    let de_la_release = |sorte, paquet: Paquet| {
        Ok::<_, String>(Piece {
            sorte,
            version: lire_version(&paquet.version)
                .ok_or_else(|| format!("version illisible : {}", paquet.version))?,
            attendu: Attendu {
                adresse: format!("{}v{version_appli}/{}", prefixe_telechargement(), paquet.nom),
                taille: paquet.taille,
                sha256: paquet.sha256,
            },
        })
    };
    Ok(vec![
        Piece {
            sorte: Sorte::Node,
            version: NODE_INSTALLE,
            attendu: Attendu {
                adresse: format!("https://nodejs.org/dist/v{version_node}/node-v{version_node}-win-x64.zip"),
                taille: NODE_TAILLE,
                sha256: NODE_SHA256.to_owned(),
            },
        },
        de_la_release(Sorte::Modeles, paquets.modeles)?,
        de_la_release(Sorte::Moteur, paquets.moteur)?,
    ])
}

/// Une chose à télécharger, telle que l'interface l'annonce.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ATelecharger {
    pub nom: &'static str,
    pub version: String,
    pub source: String,
    /// Ce qui reste à recevoir, en octets : un téléchargement coupé reprend où il en était.
    pub reste: u64,
}

/// Où en est le moteur sur ce PC.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct EtatMoteur {
    /// Tout ce qu'il faut pour corriger et traduire est là.
    pub pret: bool,
    /// Ce qui manque, ou ce que cette version de l'appli met à jour ; vide si tout est à jour.
    pub a_telecharger: Vec<ATelecharger>,
}

fn etat_de(commun: &Commun, telechargements: &Path, pieces: &[Piece]) -> EtatMoteur {
    EtatMoteur {
        pret: moteur::trouver(commun, false).is_ok(),
        a_telecharger: pieces
            .iter()
            .filter(|piece| !piece.installee(commun))
            .map(|piece| {
                // Reçu en entier et vérifié, il a pris son nom ; sinon, c'est encore un partiel.
                let zip = piece.zip(telechargements);
                let recu = fs::metadata(&zip)
                    .or_else(|_| fs::metadata(telechargement::partiel(&zip)))
                    .map_or(0, |m| m.len());
                ATelecharger {
                    nom: piece.nom(),
                    version: ecrire_version(piece.version),
                    source: piece.hote().to_owned(),
                    reste: piece.attendu.taille.saturating_sub(recu),
                }
            })
            .collect(),
    }
}

/// Où en est le moteur, lu dans le dossier commun, sans réseau.
///
/// # Errors
/// Le moteur manque et cet exe ne sait pas où le télécharger, ou le profil de l'utilisateur est introuvable.
pub fn etat(telechargements: &Path) -> Result<EtatMoteur, String> {
    let commun = Commun::du_profil()?;
    match pieces(PAQUETS, env!("CARGO_PKG_VERSION")) {
        Ok(pieces) => Ok(etat_de(&commun, telechargements, &pieces)),
        // Un exe de développement sert quand même, avec un moteur assemblé à la main.
        Err(_) if moteur::trouver(&commun, false).is_ok() => Ok(EtatMoteur {
            pret: true,
            a_telecharger: Vec::new(),
        }),
        Err(raison) => Err(raison),
    }
}

/// Télécharge, vérifie, installe et essaie ce qui manque. `avancer` reçoit la part faite et ce qui se passe.
///
/// # Errors
/// « annulée », ou la raison en français : pas de connexion, fichier refusé, disque plein, essai raté. Ce qui servait
/// avant sert encore, et ce qui est déjà reçu est gardé.
pub fn installer(
    telechargements: &Path,
    eleve: bool,
    avancer: impl FnMut(f64, &str),
    annulee: impl Fn() -> bool,
) -> Result<String, String> {
    if eleve {
        return Err(
            "Aria Plume tourne avec les droits administrateur : relance-la normalement, puis réessaie."
                .to_owned(),
        );
    }
    let _seule = EN_COURS
        .try_lock()
        .map_err(|_| "L'installation du moteur est déjà en cours.".to_owned())?;
    let commun = Commun::du_profil()?;
    let pieces = pieces(PAQUETS, env!("CARGO_PKG_VERSION"))?;
    let bilan = installer_dans(&commun, telechargements, &pieces, avancer, annulee)?;
    // La demande suivante lance ce qui vient d'être installé.
    MOTEUR.oublier();
    Ok(bilan)
}

fn installer_dans(
    commun: &Commun,
    telechargements: &Path,
    pieces: &[Piece],
    mut avancer: impl FnMut(f64, &str),
    annulee: impl Fn() -> bool,
) -> Result<String, String> {
    let manquantes: Vec<&Piece> = pieces.iter().filter(|p| !p.installee(commun)).collect();
    let total = manquantes.iter().map(|p| p.attendu.taille).sum::<u64>().max(1);
    let mut deja = 0;
    let mut montre = None;
    for piece in &manquantes {
        recevoir(piece, &piece.zip(telechargements), &annulee, |recu| {
            let part = (deja + recu) as f64 / total as f64;
            // Un pas par pour cent : la fenêtre n'a pas besoin de chaque morceau.
            let pas = (part * 100.0) as u64;
            if montre != Some(pas) {
                montre = Some(pas);
                avancer(
                    part * PART_DU_RESEAU,
                    &format!("téléchargement : {}", piece.nom()),
                );
            }
        })?;
        deja += piece.attendu.taille;
    }
    for (rang, piece) in manquantes.iter().enumerate() {
        let part = rang as f64 / manquantes.len() as f64;
        avancer(
            PART_DU_RESEAU + (1.0 - PART_DU_RESEAU) * part,
            &format!("installation : {}", piece.nom()),
        );
        poser(commun, piece, &piece.zip(telechargements), &annulee)?;
    }
    // Tout est en service : les zips ont servi, et ce qu'une version plus ancienne avait laissé ne servira plus.
    let _ = fs::remove_dir_all(telechargements);
    let noms: Vec<String> = manquantes
        .iter()
        .map(|p| format!("{} {}", p.nom(), ecrire_version(p.version)))
        .collect();
    Ok(if noms.is_empty() {
        "tout était déjà installé".to_owned()
    } else {
        format!("installé : {}", noms.join(", "))
    })
}

/// Télécharge le zip d'une pièce, sauf s'il est déjà là, entier, d'un essai précédent.
fn recevoir(
    piece: &Piece,
    zip: &Path,
    annulee: &impl Fn() -> bool,
    mut avancer: impl FnMut(u64),
) -> Result<(), String> {
    if zip.is_file() && telechargement::verifier(zip, &piece.attendu).is_ok() {
        avancer(piece.attendu.taille);
        return Ok(());
    }
    telecharger(&piece.attendu, zip, |recu, _| avancer(recu), annulee).map_err(|raison| {
        if annulee() {
            ANNULEE.to_owned()
        } else {
            expliquer(piece, &raison)
        }
    })
}

/// La raison d'un téléchargement raté, avec quoi faire. Le socle la donne en texte seulement.
fn expliquer(piece: &Piece, raison: &str) -> String {
    let hote = piece.hote();
    if raison.contains("http status") {
        format!(
            "{hote} ne donne pas le fichier « {} » ({raison}). Réessaie plus tard.",
            piece.nom()
        )
    } else if raison.starts_with("téléchargement") {
        format!(
            "Pas de connexion avec {hote} : vérifie ton accès à Internet, puis réessaie. Ce qui est déjà reçu est \
             gardé. ({raison})"
        )
    } else {
        format!("{} : {raison}", piece.nom())
    }
}

/// Installe une pièce depuis son zip vérifié, à côté des versions précédentes, et l'inscrit au registre commun.
fn poser(commun: &Commun, piece: &Piece, zip: &Path, annulee: &impl Fn() -> bool) -> Result<(), String> {
    if piece.sorte == Sorte::Modeles {
        poser_modeles(commun, zip, annulee)?;
        return moteurs::declarer_modele(commun, APPLI, MODELES);
    }
    let (plage, garder): (_, fn(&Path) -> Option<PathBuf>) = if piece.sorte == Sorte::Node {
        (PLAGE_NODE, garder_de_node)
    } else {
        (PLAGE_MOTEUR, tel_quel)
    };
    let issue = moteurs::mettre_a_jour(
        commun,
        APPLI,
        piece.dossier_moteur(),
        plage,
        piece.version,
        |travail| extraire(zip, travail, garder, TAILLE_EXTRAITE_MAX, annulee),
        |cible| {
            if piece.sorte == Sorte::Node {
                essayer_node(cible, piece.version)
            } else {
                essayer_moteur(commun, cible)
            }
        },
    )?;
    match issue {
        Issue::Installee(_) | Issue::DejaLa(_) => {
            moteurs::declarer_moteur(commun, APPLI, piece.dossier_moteur(), piece.version)
        }
        Issue::EssaiRate(raison) => Err(format!("{} : essai raté, {raison}", piece.nom())),
        Issue::HorsPlage => Err(format!("{} : version refusée par cette appli", piece.nom())),
    }
}

/// Les modèles n'apparaissent sous leur nom qu'entiers.
fn poser_modeles(commun: &Commun, zip: &Path, annulee: &impl Fn() -> bool) -> Result<(), String> {
    let cible = moteur::dossier_modeles(commun);
    let travail = cible.with_file_name(format!("{MODELES}.tmp"));
    let echec = |e: io::Error| format!("{} : {e}", travail.display());
    match fs::remove_dir_all(&travail) {
        Err(e) if e.kind() != io::ErrorKind::NotFound => return Err(echec(e)),
        _ => {}
    }
    fs::create_dir_all(&travail).map_err(echec)?;
    extraire(zip, &travail, tel_quel, TAILLE_EXTRAITE_MAX, annulee)
        .and_then(|()| fs::rename(&travail, &cible).map_err(echec))
        .inspect_err(|_| {
            // Ce qui ne part pas est retiré à l'installation suivante.
            let _ = fs::remove_dir_all(&travail);
        })
}

/// Tout, sous son nom.
fn tel_quel(nom: &Path) -> Option<PathBuf> {
    Some(nom.to_owned())
}

/// De l'archive de Node, l'exe et sa licence : npm et ses milliers de fichiers ne servent à rien ici.
fn garder_de_node(nom: &Path) -> Option<PathBuf> {
    let mut morceaux = nom.components().skip(1);
    let fichier = PathBuf::from(morceaux.next()?.as_os_str());
    (morceaux.next().is_none()
        && ["node.exe", "LICENSE"]
            .iter()
            .any(|voulu| Path::new(voulu) == fichier))
    .then_some(fichier)
}

/// Décompresse `zip` dans `vers` ; `garder` choisit et renomme. Un nom qui sortirait du dossier fait tout refuser.
fn extraire(
    zip: &Path,
    vers: &Path,
    garder: impl Fn(&Path) -> Option<PathBuf>,
    plafond: u64,
    annulee: &impl Fn() -> bool,
) -> Result<(), String> {
    let echec = |e: &dyn std::fmt::Display| format!("décompression impossible : {e}");
    let mut archive = ZipArchive::new(File::open(zip).map_err(|e| echec(&e))?).map_err(|e| echec(&e))?;
    let mut reste = plafond;
    for numero in 0..archive.len() {
        if annulee() {
            return Err(ANNULEE.to_owned());
        }
        let entree = archive.by_index(numero).map_err(|e| echec(&e))?;
        let nom = entree
            .enclosed_name()
            .ok_or_else(|| echec(&"nom de fichier refusé"))?;
        let Some(nom) = garder(&nom).filter(|_| !entree.is_dir()) else {
            continue;
        };
        let cible = vers.join(nom);
        if let Some(parent) = cible.parent() {
            fs::create_dir_all(parent).map_err(|e| echec(&e))?;
        }
        let mut sortie = File::create(&cible).map_err(|e| echec(&e))?;
        // La taille annoncée par l'archive n'est pas crue : on compte ce qui sort vraiment.
        let ecrit = io::copy(&mut entree.take(reste + 1), &mut sortie).map_err(|e| echec(&e))?;
        reste = reste
            .checked_sub(ecrit)
            .ok_or_else(|| echec(&"archive anormalement grosse"))?;
    }
    Ok(())
}

fn essayer_node(dossier: &Path, version: Version) -> Result<(), String> {
    let mut commande = Command::new(dossier.join("node.exe"));
    commande.arg("--version").env_remove("NODE_OPTIONS");
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        // Sans console (CREATE_NO_WINDOW).
        commande.creation_flags(0x0800_0000);
    }
    let sortie = commande
        .output()
        .map_err(|e| format!("Node ne démarre pas : {e}"))?;
    let dite = String::from_utf8_lossy(&sortie.stdout).trim().to_owned();
    if dite == format!("v{}", ecrire_version(version)) {
        Ok(())
    } else {
        Err(format!("Node répond « {dite} »"))
    }
}

/// Une correction et une traduction, avec le moteur lancé comme l'appli le lancera.
fn essayer_moteur(commun: &Commun, paquet: &Path) -> Result<(), String> {
    let (_, node) = moteur::trouver_node(commun, false)?;
    let (paquet, modeles) = (paquet.to_owned(), moteur::dossier_modeles(commun));
    let essai = Moteur::new(move || Ok(moteur::commande(&node, &paquet, &modeles)));
    let demander = |demande: Value| essai.demander(demande, || false).map_err(|e| e.to_string());
    let correction = demander(json!({ "cmd": "corriger", "texte": "Il à fini.", "langue": "fr" }))?;
    let fautes = correction
        .get("matches")
        .and_then(Value::as_array)
        .map_or(0, Vec::len);
    let traduction = demander(json!({ "cmd": "traduire", "texte": "Bonjour à tous.", "de": "fr" }))?;
    let traduit = traduction.get("text").and_then(Value::as_str).unwrap_or_default();
    if fautes == 1 && !traduit.is_empty() {
        Ok(())
    } else {
        Err("le moteur démarre, mais sa réponse n'est pas celle attendue".to_owned())
    }
}

#[cfg(test)]
mod tests {
    use std::cell::Cell;
    use std::io::Write;

    use zip::ZipWriter;
    use zip::write::SimpleFileOptions;

    use super::*;
    use crate::moteur::tests::Dossier;

    const JAMAIS: fn() -> bool = || false;

    fn archive(dossier: &Path, noms: &[&str]) -> PathBuf {
        let chemin = dossier.join("essai.zip");
        let mut zip = ZipWriter::new(File::create(&chemin).unwrap());
        for nom in noms {
            zip.start_file(*nom, SimpleFileOptions::default()).unwrap();
            zip.write_all(b"contenu").unwrap();
        }
        zip.finish().unwrap();
        chemin
    }

    /// Les pièces, avec les vrais paquets du dépôt ; leurs zips sont écrits dans `dossier`.
    fn vraies_pieces(dossier: &Path) -> Vec<Piece> {
        let paquet = Path::new(env!("CARGO_MANIFEST_DIR")).join("../moteur/paquet.mjs");
        let sortie = Command::new("node")
            .arg(paquet)
            .arg("--publier")
            .arg(dossier)
            .arg("1.2.3")
            .arg(dossier.join("paquets.json"))
            .output()
            .unwrap();
        assert!(
            sortie.status.success(),
            "{}",
            String::from_utf8_lossy(&sortie.stderr)
        );
        pieces(Some(&String::from_utf8(sortie.stdout).unwrap()), "1.2.3").unwrap()
    }

    /// Personne n'écoute sur ce port du PC : la connexion est refusée, comme sans réseau.
    fn piece_injoignable(taille: u64) -> Piece {
        Piece {
            sorte: Sorte::Node,
            version: NODE_INSTALLE,
            attendu: Attendu {
                adresse: "https://127.0.0.1:9/node.zip".to_owned(),
                taille,
                sha256: "ab".to_owned(),
            },
        }
    }

    #[test]
    fn chaque_source_est_epinglee_en_https() {
        let paquet = r#"{"nom":"x.zip","version":"1.0.0","taille":5,"sha256":"ab"}"#;
        let texte = format!(r#"{{"moteur":{paquet},"modeles":{paquet}}}"#);
        let toutes = pieces(Some(&texte), "0.42.0").unwrap();
        let sortes: Vec<Sorte> = toutes.iter().map(|p| p.sorte).collect();
        assert_eq!(sortes, [Sorte::Node, Sorte::Modeles, Sorte::Moteur]);
        assert!(toutes.iter().all(|p| p.attendu.adresse.starts_with("https://")));
        let moteur = toutes.last().unwrap();
        assert!(moteur.attendu.adresse.starts_with(&prefixe_telechargement()));
        assert!(moteur.attendu.adresse.ends_with("/v0.42.0/x.zip"));
        assert_eq!(moteur.hote(), "github.com");
        assert!(PLAGE_NODE.contient(NODE_INSTALLE));
    }

    #[test]
    fn un_exe_sans_paquets_le_dit() {
        assert!(pieces(None, "0.42.0").unwrap_err().contains("build.ps1"));
        assert!(pieces(Some("{"), "0.42.0").is_err());
    }

    #[test]
    fn un_nom_qui_sort_du_dossier_est_refuse() {
        let temp = Dossier::new("sort");
        let zip = archive(&temp.0, &["../dehors.txt"]);
        let vers = temp.0.join("vers");
        assert!(extraire(&zip, &vers, tel_quel, 100, &JAMAIS).is_err());
        assert!(!temp.0.join("dehors.txt").exists());
    }

    #[test]
    fn une_archive_qui_gonfle_est_arretee() {
        let temp = Dossier::new("gonfle");
        // Trois fichiers de 7 octets pour un plafond de 20.
        let zip = archive(&temp.0, &["a", "b", "c"]);
        let raison = extraire(&zip, &temp.0.join("vers"), tel_quel, 20, &JAMAIS).unwrap_err();
        assert!(raison.contains("anormalement grosse"), "{raison}");
    }

    #[test]
    fn un_zip_change_en_route_n_est_jamais_ouvert() {
        let temp = Dossier::new("change");
        let commun = Commun::a(temp.0.join("commun"));
        let telechargements = temp.0.join("telechargements");
        fs::create_dir_all(&telechargements).unwrap();
        let faux = archive(&telechargements, &["node-v24/node.exe"]);
        // La bonne taille, pas la bonne empreinte : reçu à moitié ou déjà rangé, il est refusé et redemandé.
        let piece = piece_injoignable(fs::metadata(&faux).unwrap().len());
        let zip = piece.zip(&telechargements);
        for pose in [zip.clone(), telechargement::partiel(&zip)] {
            fs::copy(&faux, &pose).unwrap();
            let pieces = std::slice::from_ref(&piece);
            let raison = installer_dans(&commun, &telechargements, pieces, |_, _| {}, JAMAIS).unwrap_err();
            assert!(raison.starts_with("Pas de connexion"), "{raison}");
            assert!(!commun.moteurs().join(NODE).join("24.24.0").exists());
        }
    }

    #[test]
    fn de_node_seuls_l_exe_et_la_licence_sont_gardes() {
        let temp = Dossier::new("node");
        let zip = archive(
            &temp.0,
            &[
                "node-v24/node.exe",
                "node-v24/LICENSE",
                "node-v24/npm.cmd",
                "node-v24/node_modules/npm/LICENSE",
            ],
        );
        let vers = temp.0.join("vers");
        extraire(&zip, &vers, garder_de_node, 100, &JAMAIS).unwrap();
        let mut noms: Vec<_> = fs::read_dir(&vers)
            .unwrap()
            .map(|e| e.unwrap().file_name())
            .collect();
        noms.sort();
        assert_eq!(noms, ["LICENSE", "node.exe"]);
    }

    #[test]
    fn hors_ligne_l_appli_le_dit_et_un_fichier_refuse_ne_passe_pas_pour_une_coupure() {
        let temp = Dossier::new("hors-ligne");
        let commun = Commun::a(&temp.0);
        let piece = piece_injoignable(10);
        let pieces = std::slice::from_ref(&piece);
        let raison = installer_dans(&commun, &temp.0, pieces, |_, _| {}, JAMAIS).unwrap_err();
        assert!(
            raison.starts_with("Pas de connexion avec 127.0.0.1:9"),
            "{raison}"
        );
        assert!(expliquer(&piece, "téléchargement impossible : http status: 404").contains("ne donne pas"));
        assert!(
            expliquer(&piece, "fichier refusé : taille 3 au lieu de 10").starts_with("Node : fichier refusé")
        );
    }

    #[test]
    fn les_vrais_paquets_s_installent_servent_et_ne_se_retelechargent_pas() {
        let temp = Dossier::new("installe");
        let zips = temp.0.join("zips");
        let commun = Commun::a(temp.0.join("Héléna Bérani"));
        let toutes = vraies_pieces(&zips);
        // Le Node du poste tient lieu de celui à télécharger.
        let sortie = Command::new("node")
            .args(["-p", "process.execPath + '|' + process.versions.node"])
            .output()
            .unwrap();
        let texte = String::from_utf8(sortie.stdout).unwrap();
        let (exe, version) = texte.trim().split_once('|').unwrap();
        let node = commun.moteurs().join(NODE).join(version);
        fs::create_dir_all(&node).unwrap();
        fs::copy(exe, node.join("node.exe")).unwrap();
        essayer_node(&node, lire_version(version).unwrap()).unwrap();
        assert!(essayer_node(&node, (24, 0, 0)).is_err());
        let paquets = &toutes[1..];

        // Rien n'est reçu : tout est annoncé. Reçu en entier, un partiel s'installe sans réseau.
        let telechargements = temp.0.join("telechargements");
        fs::create_dir_all(&telechargements).unwrap();
        let avant = etat_de(&commun, &telechargements, paquets);
        assert!(!avant.pret);
        assert_eq!(avant.a_telecharger[0].reste, paquets[0].attendu.taille);
        for (piece, nom) in paquets.iter().zip(["modeles", "moteur"]) {
            let partiel = telechargement::partiel(&piece.zip(&telechargements));
            fs::copy(zips.join(format!("Aria-Plume-1.2.3-{nom}.zip")), partiel).unwrap();
        }
        assert_eq!(
            etat_de(&commun, &telechargements, paquets).a_telecharger[0].reste,
            0
        );

        // Annulée en pleine installation : le moteur n'est pas en service, et rien de ce qui est reçu n'est perdu.
        let arret = Cell::new(false);
        let issue = installer_dans(
            &commun,
            &telechargements,
            paquets,
            |_, detail| arret.set(detail == "installation : Moteur de correction"),
            || arret.get(),
        );
        assert_eq!(issue, Err(ANNULEE.to_owned()));
        let coupee = etat_de(&commun, &telechargements, paquets);
        assert!(!coupee.pret);
        // Son zip est entier et vérifié : il n'est plus annoncé comme à télécharger.
        let restes: Vec<_> = coupee.a_telecharger.iter().map(|a| (a.nom, a.reste)).collect();
        assert_eq!(restes, [("Moteur de correction", 0)]);

        let mut derniere = 0.0;
        let bilan = installer_dans(
            &commun,
            &telechargements,
            paquets,
            |part, _| {
                assert!((derniere..=1.0).contains(&part));
                derniere = part;
            },
            JAMAIS,
        )
        .unwrap();
        assert!(bilan.contains("Moteur de correction 1."), "{bilan}");
        let apres = etat_de(&commun, &telechargements, paquets);
        assert!(apres.pret && apres.a_telecharger.is_empty(), "{apres:?}");
        assert!(!telechargements.exists());
        assert_eq!(
            moteurs::utilisateurs_du_modele(&commun, MODELES).unwrap(),
            [APPLI]
        );
        let rien = installer_dans(&commun, &telechargements, paquets, |_, _| {}, JAMAIS).unwrap();
        assert_eq!(rien, "tout était déjà installé");
    }
}
