// Étape 6 — réunit tout ce que le modèle doit savoir de chaque mot, avant toute phrase : ses traits, sa fréquence et les
// formes qu'on a pu vouloir écrire à sa place.
// Usage : node tables.mjs <données>
//   lit    lexique.tsv, compte-*.json, ortho*.tsv, colle-*.tsv
//   écrit  t-*.bin (une ligne par numéro de mot), tables.json (les tailles), vocab.json (le vocabulaire du modèle),
//          noms.txt (le texte de chaque numéro, que relit le professeur)
import fs from "node:fs";
import path from "node:path";
import { ecrireTable, fichiersDe, lireArguments, lireLexique, numeroter, PREMIER_MOT } from "./commun.mjs";
import { ouvrirMoteur } from "./moteur.mjs";
import { completer, lireFaute } from "./propositions.mjs";

// Une forme trop rare n'a pas de vecteur à elle : le modèle la connaît par son lemme et ses étiquettes.
const FORMES = { minimum: 8, plafond: 40000 };
const LEMMES = { minimum: 15, plafond: 24000 };
// Mots hors dictionnaire gardés (noms propres, sigles, mots anglais), vus au moins trois fois.
const HORS_DICTIONNAIRE = { minimum: 3, plafond: 500000 };
// Un mot du dictionnaire que les textes n'ont pas montré n'a de formes voisines que s'il est assez courant.
const FREQUENCE_MINIMALE = 0.3;

const { donnees } = lireArguments("node tables.mjs <données>", {});
const moteur = ouvrirMoteur();
const { Candidats, Traits, candidats } = moteur;
const { MAX } = Traits;
const N = numeroter(Candidats, lireLexique(donnees).map(({ forme }) => forme));
const texteDe = new Map([...N.numeros].map(([mot, numero]) => [numero, mot]));

const croissant = (a, b) => b[1] - a[1];
const vocabulaire = (cles) => new Map([...cles].map((cle, i) => [cle, i + 1]));      // 0 veut dire « rien »

/** Occurrences de chaque numéro, et des mots hors dictionnaire par leur texte. */
function reunirLesComptes() {
    const parNumero = new Float64Array(N.total);
    const horsDictionnaire = new Map();
    for (const fichier of fichiersDe(donnees, /^compte-\d+\.json$/)) {
        for (const [cle, compte] of JSON.parse(fs.readFileSync(fichier, "utf8")).mots) {
            if (typeof cle === "number") {
                parNumero[cle] += compte;
            } else {
                horsDictionnaire.set(cle, (horsDictionnaire.get(cle) ?? 0) + compte);
            }
        }
    }
    return { parNumero, horsDictionnaire };
}

function lireLesFautes() {
    const fichiers = [...fichiersDe(donnees, /^ortho\d*-\d+\.tsv$/), ...fichiersDe(donnees, /^colle-\d+\.tsv$/)];
    // Une faute sans proposition finit par une tabulation : on ne rogne donc pas la fin des lignes.
    return fichiers.flatMap((fichier) => fs.readFileSync(fichier, "utf8").split("\n").filter(Boolean).map(lireFaute));
}

/**
 * Numérote ce que le dictionnaire ignore : les fautes inventées d'abord, puis les mots inconnus des textes.
 *   noms : leur texte, dans l'ordre ; propositions : numéro → corrections ; parMotJuste : mot → numéros de ses fautes.
 */
function numeroterLesInconnus(fautes, horsDictionnaire) {
    const noms = [];
    const numeroDe = new Map();
    const inscrire = (mot) => {
        if (!numeroDe.has(mot)) {
            numeroDe.set(mot, N.total + noms.length);
            noms.push(mot);
        }
        return numeroDe.get(mot);
    };
    const propositions = new Map();
    const parMotJuste = {};
    for (const { faute, juste, propositions: retouches } of fautes) {
        const numero = inscrire(faute);
        if (!propositions.has(numero)) {
            propositions.set(numero, retouches);
        }
        (parMotJuste[juste.toLowerCase()] ??= []).push(numero);
    }
    const nombreDeFautes = noms.length;
    const courants = [...horsDictionnaire].filter(([, compte]) => compte >= HORS_DICTIONNAIRE.minimum).sort(croissant).slice(0, HORS_DICTIONNAIRE.plafond);
    for (const [cle] of courants) {
        inscrire(cle.replace(/^\^/, ""));                     // « ^ » marquait la majuscule (compter.mjs)
    }
    return { noms, propositions, parMotJuste, nombreDeFautes };
}

// « l' » se décrit comme « le », « -t-il » comme « il ».
const pleins = { ...Candidats.ELISIONS, ...Object.fromEntries(Candidats.LIE) };
const enEntier = (mot) => pleins[mot] ?? mot;
const lemmesDe = (lectures) => [...new Set(lectures.map(Traits.lemme))];

/** Lectures du dictionnaire pour chaque numéro ; aucune pour les mots spéciaux et les signes. */
function lireLesLectures() {
    const lectures = new Array(N.total);
    for (const [mot, numero] of N.numeros) {
        lectures[numero] = numero < PREMIER_MOT ? [] : [...moteur.lectures(enEntier(mot))];
    }
    return lectures;
}

/** Les formes qui auront un vecteur : tous les mots spéciaux, signes et mots liés, puis les formes les plus vues. */
function choisirLesFormes(comptes) {
    const fixes = Array.from({ length: N.premiereForme - 1 }, (_, i) => i + 1);
    const vues = [...comptes.keys()].slice(N.premiereForme)
        .filter((numero) => comptes[numero] >= FORMES.minimum)
        .sort((a, b) => comptes[b] - comptes[a])
        .slice(0, FORMES.plafond);
    return vocabulaire([...fixes, ...vues]);
}

function choisirLesLemmes(comptes, lectures) {
    const parLemme = new Map();
    for (const numero of N.numeros.values()) {
        for (const lemme of lemmesDe(lectures[numero])) {
            parLemme.set(lemme, (parLemme.get(lemme) ?? 0) + comptes[numero]);
        }
    }
    const courants = [...parLemme].filter(([, compte]) => compte >= LEMMES.minimum).sort(croissant).slice(0, LEMMES.plafond);
    return vocabulaire(courants.map(([lemme]) => lemme));
}

/**
 * Les traits de chaque numéro, comme preparation.js les calcule à la correction : [forme, lemmes, étiquettes,
 * trigrammes], en numéros de vocabulaire. Les trigrammes ne servent qu'aux mots hors dictionnaire.
 */
function decrireLesMots(total, noms, lectures, formes, lemmes) {
    const etiquettes = new Map();
    const largeur = 1 + MAX.lemmes + MAX.etiquettes + MAX.trigrammes;
    const traits = new Uint16Array(total * largeur);
    const frequences = new Uint8Array(total);
    for (const [mot, numero] of N.numeros) {
        const ligne = numero * largeur;
        traits[ligne] = formes.get(numero) ?? 0;
        const connus = lemmesDe(lectures[numero]).map((lemme) => lemmes.get(lemme)).filter(Boolean);
        traits.set(connus.slice(0, MAX.lemmes), ligne + 1);
        const toutes = [...new Set(lectures[numero].flatMap((lecture) => [...Traits.etiquettes(lecture)]))];
        toutes.slice(0, MAX.etiquettes).forEach((etiquette, k) => {
            if (!etiquettes.has(etiquette)) {
                etiquettes.set(etiquette, etiquettes.size + 1);
            }
            traits[ligne + 1 + MAX.lemmes + k] = etiquettes.get(etiquette);
        });
        frequences[numero] = Math.round(100 * moteur.frequence(enEntier(mot)));
    }
    noms.forEach((nom, i) => {
        traits.set([...Traits.trigrammes(nom)], (N.total + i) * largeur + 1 + MAX.lemmes + MAX.etiquettes);
    });
    return { traits, frequences, etiquettes, largeur };
}

/** Une forme proposée, en un ou deux numéros (« c'est » : c' et est) ; null si elle n'entre pas dans deux. */
function creerDecoupage() {
    const connues = new Map();
    return (forme) => {
        if (!connues.has(forme)) {
            const numeros = Candidats.decouper(forme, moteur.estValide).map((jeton) => N.deForme(jeton.bas));
            const possible = numeros.length <= 2 && numeros.every((numero) => numero >= 0);
            connues.set(forme, possible ? [numeros[0] ?? 0, numeros[1] ?? 0] : null);
        }
        return connues.get(forme);
    };
}

// Un coût tient sur un octet : de −1,6 à 4,775, par quarantièmes (preparation.js applique les mêmes bornes).
const quantifier = (cout) => Math.max(0, Math.min(255, Math.round(64 + 40 * cout)));

/**
 * Les formes possibles de tous les numéros, bout à bout : celles du numéro n vont de debuts[n] à debuts[n + 1]. Chacune a
 * ses deux morceaux (premiers, seconds), la raison de la proposer (sortes) et son coût.
 */
function rangerLesPropositions(total, comptes, noms, corrections) {
    const enNumeros = creerDecoupage();
    const debuts = new Uint32Array(total + 1);
    const [premiers, seconds, sortes, couts] = [[], [], [], []];
    let motsAvecFormes = 0;

    function formesDe(numero) {
        if (numero >= N.total) {
            const retouches = corrections.get(numero);
            const completes = retouches ? completer(moteur, noms[numero - N.total], retouches) : [];
            return completes.map(([forme, cout]) => [forme.toLowerCase(), Candidats.SORTE.orthographe, cout]);
        }
        const mot = texteDe.get(numero);
        if (!mot || numero < PREMIER_MOT || !(comptes[numero] > 0 || moteur.frequence(mot) > FREQUENCE_MINIMALE)) {
            return [];
        }
        motsAvecFormes++;
        return candidats.pour(mot.toLowerCase()).map(([forme, sorte]) => [forme, sorte, 0]);
    }

    for (let numero = 0; numero < total; numero++) {
        debuts[numero] = premiers.length;
        const vues = new Set();
        for (const [forme, sorte, cout] of formesDe(numero)) {
            const morceaux = enNumeros(forme);
            if (!morceaux || (morceaux[0] === numero && !morceaux[1]) || vues.has(morceaux.join())) {
                continue;
            }
            vues.add(morceaux.join());
            premiers.push(morceaux[0]);
            seconds.push(morceaux[1]);
            sortes.push(sorte);
            couts.push(quantifier(cout));
        }
    }
    debuts[total] = premiers.length;
    console.log(`${premiers.length} propositions, dont celles de ${motsAvecFormes} mots du dictionnaire`);
    return { debuts, premiers, seconds, sortes, couts };
}

const { parNumero: comptes, horsDictionnaire } = reunirLesComptes();
const { noms, propositions, parMotJuste, nombreDeFautes } = numeroterLesInconnus(lireLesFautes(), horsDictionnaire);
const total = N.total + noms.length;
console.log(`${total} mots, dont ${nombreDeFautes} fautes inventées`);

const lectures = lireLesLectures();
const formes = choisirLesFormes(comptes);
const lemmes = choisirLesLemmes(comptes, lectures);
const { traits, frequences, etiquettes, largeur } = decrireLesMots(total, noms, lectures, formes, lemmes);
console.log(`${formes.size} formes, ${lemmes.size} lemmes, ${etiquettes.size} étiquettes`);

// À la correction, le moteur cherche les mots de même son parmi les formes du vocabulaire du modèle : ici aussi.
candidats.apprendreSons([...formes.keys()].map((numero) => texteDe.get(numero)));
const { debuts, premiers, seconds, sortes, couts } = rangerLesPropositions(total, comptes, noms, propositions);

const ecrire = (nom, contenu) => fs.writeFileSync(path.join(donnees, nom), contenu);
const tables = {
    traits,
    freq: frequences,
    off: debuts,
    p1: Uint32Array.from(premiers),
    p2: Uint32Array.from(seconds),
    sorte: Uint8Array.from(sortes),
    cout: Uint8Array.from(couts),
};
for (const [nom, valeurs] of Object.entries(tables)) {
    ecrireTable(path.join(donnees, `t-${nom}.bin`), valeurs);
}
ecrire("tables.json", JSON.stringify({
    total,
    baseTotal: N.total,
    larg: largeur,
    max: MAX,
    nFormes: formes.size + 1,
    nLemmes: lemmes.size + 1,
    nEtiq: etiquettes.size + 1,
    nTri: Traits.N_TRI,
    insertions: Candidats.INSERTIONS.map((mot) => N.deForme(mot)),
    premiersOOV: N.total + nombreDeFautes,
}));
ecrire("vocab.json", JSON.stringify({
    formes: [...formes].map(([numero, rang]) => [texteDe.get(numero), rang]),
    lemmes: [...lemmes],
    etiquettes: [...etiquettes],
    noms,
    juste: parMotJuste,
}));
ecrire("noms.txt", Array.from({ length: total }, (_, numero) => (numero < N.total ? texteDe.get(numero) ?? "" : noms[numero - N.total])).join("\n"));
