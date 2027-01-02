// Étape 2 — sort toutes les formes du dictionnaire de Grammalecte, une par ligne :
// forme, lectures (séparées par « | »), fréquence de 0 à 1, logarithme de fréquence, 1 si la forme est courante.
// Usage : node lexique.mjs <données>          → <données>/lexique.tsv
import fs from "node:fs";
import path from "node:path";
import { lireArguments } from "./commun.mjs";
import { ouvrirMoteur } from "./moteur.mjs";

const { donnees } = lireArguments("node lexique.mjs <données>", {});
const { evaluer } = ouvrirMoteur();

// Le dictionnaire est un graphe : des arcs qui portent une lettre et mènent à un nœud. On le suit jusqu'à chaque nœud
// final. Au-delà de nChar, l'arc ne porte plus une lettre mais une étiquette : il ne mène à aucune forme de plus.
const formes = evaluer(`(() => {
    const { lByDic: arcs, _arcMask: ARC, _finalNodeMask: FINAL, _lastArcMask: DERNIER, nChar, dCharVal } = spellChecker.oMainDic;
    const formes = [];
    const lettres = [];
    const suivre = (noeud, rang) => {
        for (let position = noeud; ; position += 2) {
            const arc = arcs[position];
            const lettre = arc & ARC;
            if (lettre <= nChar) {
                const cible = arcs[position + 1];
                lettres[rang] = dCharVal.get(lettre);
                if (arcs[cible] & FINAL) {
                    formes.push(lettres.slice(0, rang + 1).join(""));
                }
                suivre(cible, rang + 1);
            }
            if (arc & DERNIER) {
                return;
            }
        }
    };
    suivre(0, 0);
    return formes;
})()`);

const decrire = evaluer(`(forme) => [
    forme,
    spellChecker.getMorph(forme).join("|"),
    commonness(forme).toFixed(3),
    AriaFrequences.logp(forme).toFixed(1),
    AriaFrequences.known(forme) ? 1 : 0,
].join("\\t")`);

fs.mkdirSync(donnees, { recursive: true });
fs.writeFileSync(path.join(donnees, "lexique.tsv"), `${formes.map((forme) => decrire(forme)).join("\n")}\n`);
console.log(`${formes.length} formes`);
