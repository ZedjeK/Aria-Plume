// Ce que les étapes de fabrication ont en commun : arguments, fichiers du dossier de données, hasard rejouable et
// numéros des mots.
import fs from "node:fs";
import path from "node:path";
import readline from "node:readline";
import { parseArgs } from "node:util";

/** Arrête l'étape avec une raison lisible (2 : mauvais appel ; 1 : données absentes ou inattendues). */
export function arreter(raison, code = 1) {
    console.error(raison);
    process.exit(code);
}

/**
 * Lit « <données> --part 0 --parts 20 --graine 3 … ». Les options sont décrites par leur valeur par défaut : un nombre
 * donne une option numérique, une chaîne une option de texte. Rend { donnees, morceaux, … }.
 */
export function lireArguments(usage, defauts) {
    const tous = { ...defauts, morceaux: "" };
    const options = Object.fromEntries(Object.keys(tous).map((nom) => [nom, { type: "string" }]));
    let lus;
    try {
        lus = parseArgs({ options, allowPositionals: true });
    } catch (erreur) {
        arreter(`${erreur.message}\nUsage : ${usage}`, 2);
    }
    if (lus.positionals.length !== 1) {
        arreter(`Usage : ${usage}`, 2);
    }
    const [donnees] = lus.positionals;
    const valeurs = { ...tous };
    for (const [nom, texte] of Object.entries(lus.values)) {
        valeurs[nom] = typeof tous[nom] === "number" ? Number(texte) : texte;
        if (Number.isNaN(valeurs[nom])) {
            arreter(`--${nom} attend un nombre, pas « ${texte} ».`, 2);
        }
    }
    if ("parts" in valeurs && !(valeurs.parts >= 1 && valeurs.part >= 0 && valeurs.part < valeurs.parts)) {
        arreter("--part va de 0 à --parts moins 1.", 2);
    }
    // Plusieurs tours d'entraînement peuvent partager les mêmes morceaux, longs à refaire.
    return { ...valeurs, donnees, morceaux: valeurs.morceaux || path.join(donnees, "morceaux") };
}

/** Les fichiers d'un dossier dont le nom correspond au motif, dans l'ordre alphabétique. */
export function fichiersDe(dossier, motif) {
    return fs.readdirSync(dossier).filter((nom) => motif.test(nom)).sort().map((nom) => path.join(dossier, nom));
}

/** Les fichiers de phrases : ceux qui servent à juger le modèle ne servent jamais à l'entraîner, et inversement. */
export function fichiersDeMorceaux(dossier, pourJuger) {
    return fichiersDe(dossier, /\.txt$/).filter((fichier) => /juge/.test(path.basename(fichier)) === pourJuger);
}

/** Les lignes d'un fichier, lues au fur et à mesure (plusieurs centaines de Mo). */
export function lignesDe(fichier) {
    return readline.createInterface({ input: fs.createReadStream(fichier) });
}

export const lireJson = (donnees, nom) => JSON.parse(fs.readFileSync(path.join(donnees, nom), "utf8"));

/** Une table binaire écrite par tables.mjs, dans le type de nombres demandé. */
export function lireTable(donnees, nom, Type) {
    const octets = fs.readFileSync(path.join(donnees, `t-${nom}.bin`));
    return new Type(octets.buffer, octets.byteOffset, octets.length / Type.BYTES_PER_ELEMENT);
}

export const ecrireTable = (fichier, valeurs) => fs.writeFileSync(fichier, Buffer.from(valeurs.buffer));

/** lexique.tsv, écrit par lexique.mjs : une forme du dictionnaire par ligne. */
export function lireLexique(donnees) {
    const lignes = fs.readFileSync(path.join(donnees, "lexique.tsv"), "utf8").trimEnd().split("\n");
    return lignes.map((ligne) => {
        const [forme, lectures, frequence, , courante] = ligne.split("\t");
        return { forme, lectures, frequence: Number(frequence), courante: courante === "1" };
    });
}

/** Une suite de nombres entre 0 et 1, toujours la même pour une même graine (mulberry32). */
export function hasardDe(graine) {
    let etat = graine >>> 0;
    return () => {
        etat = (etat + 0x6d2b79f5) >>> 0;
        let t = etat;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

// Les numéros des mots. L'ordre est celui que le modèle a appris : ni SPECIAUX ni SIGNES ne se réordonnent, et
// preparation.js reconnaît les mêmes signes.
const SPECIAUX = ["<pad>", "<debut>", "<fin>", "<nombre>", "<vide>", "<ligne>", "<signe>", "<inconnu>"];
const SIGNES = [".", ",", ";", ":", "!", "?", "…", "(", ")", "\"", "«", "»", "“", "”", "-", "–", "—", "'", "’", "/", "%", "€", "&", "*", "+", "°"];
export const [DEBUT, FIN, NOMBRE, LIGNE, SIGNE, INCONNU] = [1, 2, 3, 5, 6, 7];
/** En dessous, un numéro désigne un mot spécial ou un signe : il ne porte jamais de faute. */
export const PREMIER_MOT = SPECIAUX.length + SIGNES.length;

/**
 * Donne un numéro à chaque mot : spéciaux, signes, mots élidés (« l' »), pronoms liés (« -t-il »), puis toutes les
 * formes du dictionnaire. Les mots hors dictionnaire reçoivent les leurs après `total`, dans tables.mjs.
 */
export function numeroter({ ELISIONS, LIE }, formes) {
    const fixes = [...SPECIAUX, ...SIGNES, ...Object.keys(ELISIONS), ...LIE.keys()];
    const numeros = new Map(fixes.map((mot, i) => [mot, i]));
    formes.forEach((forme, i) => {
        if (!numeros.has(forme)) {
            numeros.set(forme, fixes.length + i);
        }
    });

    /** Numéro d'un jeton de Candidats.decouper, ou -1 si le dictionnaire ne le connaît pas. */
    function deJeton(jeton) {
        if (jeton.genre === "nombre") {
            return NOMBRE;
        }
        if (jeton.genre === "ligne") {
            return LIGNE;
        }
        if (jeton.genre === "signe") {
            return numeros.get(jeton.mot) ?? SIGNE;
        }
        if (/^\p{Lu}/u.test(jeton.mot)) {
            const propre = numeros.get(jeton.mot) ?? numeros.get(jeton.mot[0] + jeton.mot.slice(1).toLowerCase());
            if (propre !== undefined) {
                return propre;
            }
        }
        return numeros.get(jeton.bas) ?? -1;
    }

    /** Numéro d'une forme en minuscules, au besoin par son nom propre (« paris » → Paris), ou -1. */
    const deForme = (bas) => numeros.get(bas) ?? numeros.get(bas[0]?.toUpperCase() + bas.slice(1)) ?? -1;

    // Pour Candidats.decouper : les formes telles que le dictionnaire les écrit, sans rattraper la casse.
    const dictionnaire = new Set(formes);
    const estForme = (mot) => dictionnaire.has(mot);

    return { numeros, premiereForme: fixes.length, total: fixes.length + formes.length, estForme, deJeton, deForme };
}

/** 0 minuscules, 1 majuscule initiale, 2 tout en majuscules, 3 mélange. */
export function casse(mot) {
    if (!/\p{L}/u.test(mot) || mot === mot.toLowerCase()) {
        return 0;
    }
    if (mot.length > 1 && mot === mot.toUpperCase()) {
        return 2;
    }
    return /^\p{Lu}[^\p{Lu}]*$/u.test(mot) ? 1 : 3;
}
