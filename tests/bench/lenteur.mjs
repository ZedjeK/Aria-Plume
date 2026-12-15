// Aria Plume — temps du correcteur français sur des textes piégés : très longs, répétitifs, sans
// espace, pleins d'options, de points ou de tirets collés. Sert à vérifier qu'un changement des
// règles ne ralentit pas le moteur : mesurer avant et après, sur une machine calme.
//
//     node tests/bench/lenteur.mjs [--div N]
//
// --div N divise la longueur de chaque texte par N (10 pour un passage de quelques minutes).
import { createAria } from "../../extension/core/index.js";
import { nodePlatform } from "../../extension/core/platform/node.js";

const at = process.argv.indexOf("--div");
const div = Math.max(1, at > -1 ? Number(process.argv[at + 1]) || 1 : 1);
const times = (n) => Math.ceil(n / div);

const cases = {
    "mots répétés": "a ".repeat(times(6000)),
    "sans espace": "a".repeat(times(20000)),
    "options": "systemctl " + "--x=1 ".repeat(times(3000)),
    "points collés": "srv.".repeat(times(5000)) + "fr",
    "CamelCase": "DisplayName".repeat(times(3000)),
    "tirets": "Backup-".repeat(times(4000)) + "Prod",
    "et est": "le chat et ".repeat(times(2000)),
    "qui": "les tests qui ".repeat(times(2000)) + "échouait",
    "virgules": "les serveurs, ".repeat(times(3000)) + "reste",
    "accents": "été ".repeat(times(5000)),
    "apostrophes": "l'l'l'".repeat(times(3000)),
    "phrase longue": ("Les certificats SSL du domaine intranet.example.fr que nous avions installé sur srv-web-02 et ").repeat(times(300)) + "expire.",
};

const aria = createAria(nodePlatform);
for (const [name, text] of Object.entries(cases)) {
    const t0 = performance.now();
    const { matches } = await aria.check({ text, lang: "fr" });
    const ms = (performance.now() - t0).toFixed(0);
    console.log(`${name.padEnd(14)} ${String(text.length).padStart(6)} car. ${ms.padStart(7)} ms  ${matches.length} alertes`);
}
await aria.close();
