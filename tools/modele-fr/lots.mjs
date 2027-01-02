// Étape 7 — les phrases bruitées, en nombres, prêtes pour l'entraînement.
// Usage : node lots.mjs <données> --graine 3 --part 0 --parts 20 [--genre propre|juge] [--morceaux <dossier>]
//   sans genre  → lots/g<graine>-<part>-<n>.* : des fautes dans une partie des phrases, pour entraîner
//   propre      → lots/p-<part>-<n>.* : aucune faute ajoutée, pour trier les phrases des corpus (trier.py)
//   juge        → lots/juge-<part>-<n>.* : phrases tenues à l'écart de l'entraînement, pour suivre ses progrès
//
// Un lot tient en fichiers binaires, une valeur par mot sauf indication :
//   .t numéros des mots   .k casses   .y cibles (codes de bruiter.mjs)   .o début de chaque phrase
//   .f fusions possibles, quatre nombres chacune : place dans le lot, deux numéros, rang
//   .i (propre) rang de chaque phrase dans les corpus
import fs from "node:fs";
import path from "node:path";
import { creerBruiteur } from "./bruiter.mjs";
import { arreter, ecrireTable, fichiersDeMorceaux, hasardDe, lignesDe, lireArguments, lireLexique, numeroter } from "./commun.mjs";
import { ouvrirMoteur } from "./moteur.mjs";

const MOTS_PAR_LOT = 6e6;
const PHRASES_DU_JUGE = 60000;
// [part de mots fautifs, part des phrases] : une phrase sur cinq reste juste, pour que le modèle apprenne à se taire.
const TAUX = [[0, 0.22], [0.04, 0.17], [0.09, 0.23], [0.17, 0.22], [0.3, 0.16]];
const SANS_FAUTE = [[0, 1]];

const { donnees, morceaux, part, parts, graine, genre } = lireArguments("node lots.mjs <données> --graine 3 [--part 0 --parts 20] [--genre propre|juge] [--morceaux <dossier>]", { part: 0, parts: 1, graine: 0, genre: "" });
if (!["", "propre", "juge"].includes(genre)) {
    arreter(`--genre vaut propre ou juge, pas « ${genre} ».`, 2);
}
const [juge, propre] = [genre === "juge", genre === "propre"];
const prefixe = genre === "" ? `g${graine}` : juge ? "juge" : "p";

const moteur = ouvrirMoteur();
const numeros = numeroter(moteur.Candidats, lireLexique(donnees).map(({ forme }) => forme));
const bruiteur = creerBruiteur(moteur, numeros, donnees, hasardDe(graine * 7919 + part), propre ? SANS_FAUTE : TAUX);

const deux = (nombre) => String(nombre).padStart(2, "0");
const nouveauLot = () => ({ types: [], casses: [], cibles: [], debuts: [0], fusions: [], rangs: [] });
let lot = nouveauLot();
let lotsEcrits = 0;
let mots = 0;
fs.mkdirSync(path.join(donnees, "lots"), { recursive: true });

function ecrireLeLot() {
    const base = path.join(donnees, "lots", `${prefixe}-${deux(part)}-${deux(lotsEcrits)}`);
    ecrireTable(`${base}.t`, Uint32Array.from(lot.types));
    ecrireTable(`${base}.k`, Uint8Array.from(lot.casses));
    ecrireTable(`${base}.y`, Int16Array.from(lot.cibles));
    ecrireTable(`${base}.o`, Uint32Array.from(lot.debuts));
    ecrireTable(`${base}.f`, Uint32Array.from(lot.fusions));
    if (propre) {
        ecrireTable(`${base}.i`, Uint32Array.from(lot.rangs));
    }
    lotsEcrits++;
    lot = nouveauLot();
}

function ajouter({ types, casses, cibles, fusions }, rang) {
    const debut = lot.types.length;
    for (const [place, premier, second, rangDeFusion] of fusions) {
        lot.fusions.push(debut + place, premier, second, rangDeFusion);
    }
    for (let i = 0; i < types.length; i++) {
        lot.types.push(types[i]);
        lot.casses.push(casses[i]);
        lot.cibles.push(cibles[i]);
    }
    lot.debuts.push(lot.types.length);
    lot.rangs.push(rang);
    mots += types.length;
    if (lot.types.length > MOTS_PAR_LOT) {
        ecrireLeLot();
    }
}

// Les phrases que trier.py a écartées, un bit par rang de phrase dans les corpus : elles portent sans doute une faute.
const fichierDeTri = path.join(donnees, "jetees.bin");
const ecartees = genre === "" && fs.existsSync(fichierDeTri) ? fs.readFileSync(fichierDeTri) : null;
const estEcartee = (rang) => ecartees !== null && (ecartees[rang >> 3] & (1 << (rang & 7))) !== 0;

let phrases = 0;
for (const fichier of fichiersDeMorceaux(morceaux, juge)) {
    for await (const phrase of lignesDe(fichier)) {
        const rang = phrases++;
        if (rang % parts !== part || estEcartee(rang)) {
            continue;
        }
        const bruitee = bruiteur.bruiter(phrase);
        if (bruitee) {
            ajouter(bruitee, rang);
        }
        if (juge && phrases > PHRASES_DU_JUGE) {
            break;
        }
    }
}
if (lot.types.length) {
    ecrireLeLot();
}
console.log(`part ${part} : ${phrases} phrases lues, ${mots} mots, ${bruiteur.fautes} fautes, ${lotsEcrits} lots`);
