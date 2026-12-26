// Étape 4 — invente des graphies fautives des mots courants, avec les retouches que le moteur propose pour chacune.
// Usage : node fautes-ortho.mjs <données> --part 0 --parts 6 [--graine 0]
//         → <données>/ortho-<part>.tsv, ou ortho<graine>-<part>.tsv si la graine n'est pas 0
//
// Deux graines donnent deux séries de fautes ; tables.mjs réunit toutes celles qu'il trouve. C'est l'étape la plus
// longue avant l'entraînement : le moteur cherche des retouches pour chaque faute.
import fs from "node:fs";
import path from "node:path";
import { hasardDe, lireArguments, lireLexique } from "./commun.mjs";
import { fauter } from "./fauter.mjs";
import { ouvrirMoteur } from "./moteur.mjs";
import { ecrireFaute, retouches } from "./propositions.mjs";

const { donnees, part, parts, graine } = lireArguments("node fautes-ortho.mjs <données> [--part 0 --parts 6] [--graine 0]", { part: 0, parts: 1, graine: 0 });
const moteur = ouvrirMoteur();
const hasard = hasardDe(1000 + part + 100 * graine);

// Ni les formes qui ne vivent que devant « -je » (:1ś, « aimé-je »), ni les noms propres (:M).
const aFauter = ({ forme, lectures }) => forme.length > 2 && /^\p{L}[\p{L}'-]+$/u.test(forme)
    && !/:1ś/.test(lectures) && !/^>[^|]*:M/.test(lectures);

/** Combien de fautes essayer sur un mot : plus il est courant, plus on l'écrit mal souvent. */
function nombreDEssais({ courante, frequence }) {
    if (courante) {
        return 10;
    }
    if (frequence > 0.4) {
        return 3;
    }
    if (frequence > 0.33) {
        return 1;
    }
    return hasard() < 0.1 ? 1 : 0;
}

/** Une faute qui donne un autre mot du dictionnaire est l'affaire de lots.mjs. */
const estUneFaute = (graphie) => graphie.length >= 2 && /^[\p{L}'-]+$/u.test(graphie) && !/^['-]|['-]$/.test(graphie)
    && !moteur.estValide(graphie);

const mots = lireLexique(donnees).filter(aFauter);
const lignes = [];
const debut = Date.now();
let manquees = 0;

for (let i = part; i < mots.length; i += parts) {
    const mot = mots[i].forme;
    const essais = nombreDEssais(mots[i]);
    const vues = new Set();
    for (let k = 0; k < essais; k++) {
        const faute = fauter(mot, hasard).toLowerCase();
        if (vues.has(faute) || !estUneFaute(faute)) {
            continue;
        }
        vues.add(faute);
        const propositions = retouches(moteur, faute);
        // Le mot juste manque aux retouches : les mots de même son, ajoutés dans tables.mjs, le retrouvent parfois. On
        // garde donc une de ces fautes sur deux ; lots.mjs écarte celles où il manque toujours.
        if (!propositions.some(([forme]) => forme.toLowerCase() === mot.toLowerCase())) {
            manquees++;
            if (hasard() < 0.5) {
                continue;
            }
        }
        lignes.push(ecrireFaute(faute, mot, propositions));
    }
    if (((i - part) / parts) % 1000 === 0) {
        console.log(`part ${part} : mot ${i} sur ${mots.length}, ${lignes.length} fautes, ${manquees} sans le mot juste, ${((Date.now() - debut) / 1000).toFixed(0)} s`);
    }
}
// D'un seul coup : une part interrompue ne laisse pas un fichier incomplet, que tables.mjs prendrait pour entier.
fs.writeFileSync(path.join(donnees, `ortho${graine || ""}-${part}.tsv`), lignes.map((ligne) => `${ligne}\n`).join(""));
