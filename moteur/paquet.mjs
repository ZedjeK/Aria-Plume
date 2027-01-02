// Assemble les deux paquets que l'appli télécharge à part, hors de l'exe : le moteur et les modèles de traduction.
//     node moteur/paquet.mjs <dossier commun>
//         les range comme l'appli les rangerait. Pour essayer l'appli : "$env:USERPROFILE\.Aria"
//     node moteur/paquet.mjs --publier <dossier> <version de l'appli> <paquets.json>
//         écrit les deux zips joints à la release, et ce que l'exe doit en savoir (build.ps1)
//     node moteur/paquet.mjs --figer
//         note l'empreinte du contenu de chaque version (moteur/empreintes.json)
//
// Versions : moteur/VERSION et moteur/VERSION-MODELES. La majeure du moteur est celle du protocole entre l'appli et
// l'hôte. Une version déjà installée n'est jamais remplacée : un contenu qui change sans que sa version monte
// n'arriverait chez personne. tests/node/paquets.mjs le refuse.

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import zlib from "node:zlib";

const ICI = path.dirname(fileURLToPath(import.meta.url));
const RACINE = path.join(ICI, "..");
const EXTENSION = path.join(RACINE, "extension");
const EMPREINTES = path.join(ICI, "empreintes.json");

const lireVersion = (fichier) => fs.readFileSync(path.join(ICI, fichier), "utf8").trim();
export const VERSIONS = { moteur: lireVersion("VERSION"), modeles: lireVersion("VERSION-MODELES") };

// Les mêmes octets sur tous les postes : git écrit certains textes en CRLF sous Windows.
function lire(chemin) {
    const octets = fs.readFileSync(chemin);
    return octets.includes(0) ? octets : Buffer.from(octets.toString("latin1").replaceAll("\r\n", "\n"), "latin1");
}

function ajouterDossier(contenu, source, prefixe) {
    for (const entree of fs.readdirSync(source, { recursive: true, withFileTypes: true })) {
        if (entree.isFile()) {
            const chemin = path.join(entree.parentPath, entree.name);
            contenu.set(prefixe + path.relative(source, chemin).replaceAll("\\", "/"), lire(chemin));
        }
    }
}

// Chaque paquet part avec les licences de ce qu'il porte.
function ajouterLicences(contenu) {
    contenu.set("LICENSE", lire(path.join(RACINE, "LICENSE")));
    contenu.set("LICENCES-TIERS.txt", lire(path.join(ICI, "LICENCES-TIERS.txt")));
    contenu.set("THIRD_PARTY.md", lire(path.join(EXTENSION, "THIRD_PARTY.md")));
}

/** Les fichiers d'un paquet, triés par nom : Map(nom avec des « / » → octets). */
export function contenuDe(paquet) {
    const contenu = new Map();
    if (paquet === "moteur") {
        for (const dossier of ["core", "engines", "data"]) {
            ajouterDossier(contenu, path.join(EXTENSION, dossier), `${dossier}/`);
        }
        contenu.set("hote.mjs", lire(path.join(ICI, "hote.mjs")));
        // Le paquet dit lui-même ce que sont ses fichiers : un package.json posé plus haut n'y change rien.
        contenu.set("package.json", Buffer.from(`${JSON.stringify({ type: "module", private: true })}\n`));
    } else {
        ajouterDossier(contenu, path.join(EXTENSION, "models"), "");
    }
    ajouterLicences(contenu);
    return new Map([...contenu].sort(([a], [b]) => (a < b ? -1 : 1)));
}

const sha256 = (octets) => crypto.createHash("sha256").update(octets).digest("hex");

/** L'empreinte du contenu d'un paquet : elle ne dépend ni des dates, ni de la compression. */
export const empreinteDe = (contenu) => sha256([...contenu].map(([nom, octets]) => `${sha256(octets)}  ${nom}\n`).join(""));

/** Un zip sans date ni ordre de disque : le même contenu donne le même fichier. */
export function zipper(contenu) {
    // 1er janvier 1980, le début du calendrier des zips.
    const DATE = 0x21;
    const locaux = [];
    const central = [];
    let position = 0;
    for (const [nom, octets] of contenu) {
        const nomBrut = Buffer.from(nom);
        const compresse = !nom.endsWith(".gz");
        const donnees = compresse ? zlib.deflateRawSync(octets, { level: 9 }) : octets;
        // Version 2.0, noms en UTF-8, méthode, heure, date, empreinte, tailles, longueur du nom, aucun champ en plus.
        const commun = Buffer.alloc(26);
        commun.writeUInt16LE(20, 0);
        commun.writeUInt16LE(0x800, 2);
        commun.writeUInt16LE(compresse ? 8 : 0, 4);
        commun.writeUInt16LE(DATE, 8);
        commun.writeUInt32LE(zlib.crc32(octets), 10);
        commun.writeUInt32LE(donnees.length, 14);
        commun.writeUInt32LE(octets.length, 18);
        commun.writeUInt16LE(nomBrut.length, 22);
        const place = Buffer.alloc(14);
        place.writeUInt32LE(position, 10);
        locaux.push(Buffer.from("PK\x03\x04"), commun, nomBrut, donnees);
        central.push(Buffer.from("PK\x01\x02\x14\x00", "latin1"), commun, place, nomBrut);
        position += 4 + commun.length + nomBrut.length + donnees.length;
    }
    const table = Buffer.concat(central);
    const fin = Buffer.alloc(22);
    fin.write("PK\x05\x06", "latin1");
    fin.writeUInt16LE(contenu.size, 8);
    fin.writeUInt16LE(contenu.size, 10);
    fin.writeUInt32LE(table.length, 12);
    fin.writeUInt32LE(position, 16);
    return Buffer.concat([...locaux, table, fin]);
}

/** Range les deux paquets dans un dossier commun, et rend leurs chemins : { moteur, modeles }. */
export function assembler(commun) {
    const chemins = {
        moteur: path.join(commun, "moteurs", "aria-plume", VERSIONS.moteur),
        modeles: path.join(commun, "modeles", `bergamot-fr-en-${VERSIONS.modeles}`),
    };
    for (const [paquet, dossier] of Object.entries(chemins)) {
        fs.rmSync(dossier, { recursive: true, force: true });
        for (const [nom, octets] of contenuDe(paquet)) {
            const chemin = path.join(dossier, nom);
            fs.mkdirSync(path.dirname(chemin), { recursive: true });
            fs.writeFileSync(chemin, octets);
        }
    }
    return chemins;
}

/** Écrit les zips de la release, et la fiche que l'exe embarque : nom, version, taille et empreinte de chacun. */
export function publier(dossier, versionAppli, fiche) {
    fs.mkdirSync(dossier, { recursive: true });
    const paquets = {};
    for (const paquet of ["moteur", "modeles"]) {
        const zip = zipper(contenuDe(paquet));
        // Les noms déclarés dans tools/release-en-plus.txt.
        const nom = `Aria-Plume-${versionAppli}-${paquet}.zip`;
        fs.writeFileSync(path.join(dossier, nom), zip);
        paquets[paquet] = { nom, version: VERSIONS[paquet], taille: zip.length, sha256: sha256(zip) };
    }
    fs.writeFileSync(fiche, `${JSON.stringify(paquets)}\n`);
    return paquets;
}

const empreintes = () => Object.fromEntries(
    Object.entries(VERSIONS).map(([paquet, version]) => [paquet, { version, contenu: empreinteDe(contenuDe(paquet)) }]),
);

/** Les paquets dont le contenu a changé depuis que leur version a été figée. */
export function changes() {
    const figees = JSON.parse(fs.readFileSync(EMPREINTES, "utf8"));
    return Object.entries(empreintes())
        .filter(([paquet, { version, contenu }]) => figees[paquet]?.version !== version || figees[paquet].contenu !== contenu)
        .map(([paquet]) => paquet);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    const [geste, ...reste] = process.argv.slice(2);
    if (geste === "--figer") {
        fs.writeFileSync(EMPREINTES, `${JSON.stringify(empreintes(), null, 4)}\n`);
    } else if (geste === "--publier" && reste.length === 3) {
        console.log(JSON.stringify(publier(path.resolve(reste[0]), reste[1], path.resolve(reste[2])), null, 4));
    } else if (geste && !geste.startsWith("--")) {
        const chemins = assembler(path.resolve(geste));
        console.log(`${chemins.moteur}\n${chemins.modeles}`);
    } else {
        console.error("Voir l'usage en tête de moteur/paquet.mjs.");
        process.exit(1);
    }
}
