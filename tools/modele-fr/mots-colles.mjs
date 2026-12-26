// Étape 5 — colle les paires de mots courantes, comme quand l'espace ou l'apostrophe manque (« jai », « avecle »), avec
// les propositions du moteur.
// Usage : node mots-colles.mjs <données> --part 0 --parts 4     → <données>/colle-<part>.tsv
import fs from "node:fs";
import path from "node:path";
import { fichiersDe, lireArguments, lireLexique } from "./commun.mjs";
import { ouvrirMoteur } from "./moteur.mjs";
import { ecrireFaute } from "./propositions.mjs";

const PAIRES = 24000;

const { donnees, part, parts } = lireArguments("node mots-colles.mjs <données> [--part 0 --parts 4]", { part: 0, parts: 1 });
const moteur = ouvrirMoteur();
moteur.candidats.apprendreSons(lireLexique(donnees).filter(({ courante }) => courante).map(({ forme }) => forme));

function pairesCourantes() {
    const comptes = new Map();
    for (const fichier of fichiersDe(donnees, /^compte-\d+\.json$/)) {
        for (const [paire, compte] of JSON.parse(fs.readFileSync(fichier, "utf8")).paires) {
            comptes.set(paire, (comptes.get(paire) ?? 0) + compte);
        }
    }
    return [...comptes]
        .filter(([paire]) => /^\p{L}+['’]? [\p{L}]{2,}$/u.test(paire))
        .sort((a, b) => b[1] - a[1])
        .slice(0, PAIRES)
        .map(([paire]) => paire);
}

const lignes = [];
const paires = pairesCourantes();
for (let i = part; i < paires.length; i += parts) {
    const [premier, second] = paires[i].split(" ");
    const faute = premier.replaceAll("'", "") + second;
    if (moteur.estValide(faute)) {
        continue;
    }
    const juste = premier.endsWith("'") ? premier + second : `${premier} ${second}`;
    const propositions = moteur.proposer(faute, moteur.candidats);
    if (propositions.some(([forme]) => forme === juste)) {
        lignes.push(ecrireFaute(faute, `${premier} ${second}`, propositions));
    }
}
fs.writeFileSync(path.join(donnees, `colle-${part}.tsv`), `${lignes.join("\n")}\n`);
console.log(`part ${part} : ${lignes.length} mots collés`);
