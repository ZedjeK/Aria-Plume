// Étape 3 — compte les mots et les paires de mots voisins dans la moitié des phrases, ce qui suffit pour savoir lesquels
// sont courants.
// Usage : node compter.mjs <données> --part 0 --parts 6     → <données>/compte-<part>.json
import fs from "node:fs";
import path from "node:path";
import { fichiersDeMorceaux, lignesDe, lireArguments, lireLexique, numeroter } from "./commun.mjs";
import { ouvrirMoteur } from "./moteur.mjs";

// Une phrase sur deux.
const ECHANTILLON = 2;
// Au-delà, les paires vues une seule fois sont oubliées pour tenir en mémoire : les comptes des paires rares sont donc
// approchés, ce qui ne change rien à celles, courantes, que mots-colles.mjs retient.
const PAIRES_GARDEES = 3e6;

const { donnees, morceaux, part, parts } = lireArguments("node compter.mjs <données> [--part 0 --parts 6] [--morceaux <dossier>]", { part: 0, parts: 1 });
const { Candidats } = ouvrirMoteur();
const { deJeton, estForme } = numeroter(Candidats, lireLexique(donnees).map(({ forme }) => forme));

const mots = new Map();
const paires = new Map();
let phrases = 0;
let jetons = 0;
const ajouter = (comptes, cle) => comptes.set(cle, (comptes.get(cle) ?? 0) + 1);

// On ne retient que les paires qu'on colle par mégarde : un premier mot court (« de », « avec ») ou élidé (« j' »).
const seColle = (mot) => mot.length <= 5 || mot.endsWith("'");

function compter(phrase) {
    let avant = null;
    for (const jeton of Candidats.decouper(phrase, estForme)) {
        jetons++;
        if (jeton.genre !== "mot") {
            avant = null;
            continue;
        }
        const majuscule = jeton.mot !== jeton.bas;
        const numero = deJeton(jeton);
        const connu = numero >= 0;
        // Un mot inconnu se compte par son texte, « ^ » devant s'il porte une majuscule.
        ajouter(mots, connu ? numero : (majuscule ? "^" : "") + jeton.bas);
        if (avant && seColle(avant) && !majuscule && connu) {
            ajouter(paires, `${avant} ${jeton.bas}`);
        }
        avant = connu ? jeton.bas : null;
    }
}

function oublierLesRares() {
    for (const [paire, compte] of paires) {
        if (compte < 2) {
            paires.delete(paire);
        }
    }
}

for (const fichier of fichiersDeMorceaux(morceaux, false)) {
    for await (const phrase of lignesDe(fichier)) {
        if (phrases++ % (parts * ECHANTILLON) !== part) {
            continue;
        }
        compter(phrase);
        if (paires.size > PAIRES_GARDEES) {
            oublierLesRares();
        }
    }
}

const comptes = {
    jetons,
    mots: [...mots].filter(([, compte]) => compte > 1),
    paires: [...paires].filter(([, compte]) => compte > 4),
};
fs.writeFileSync(path.join(donnees, `compte-${part}.json`), JSON.stringify(comptes));
console.log(`part ${part} : ${phrases} phrases lues, ${jetons} jetons, ${mots.size} mots, ${paires.size} paires`);
