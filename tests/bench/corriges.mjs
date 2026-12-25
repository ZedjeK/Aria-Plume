// Aria Plume — relit le texte juste de chaque texte balisé : une fois la bonne correction posée, le moteur ne doit
// plus rien souligner. Une alerte ici, l'utilisateur la voit juste après avoir accepté une correction.
//
//     node tests/bench/corriges.mjs <série.mjs> [<série.mjs> …] [-v] [--part 1/4]
//
// Séries au format de textes.mjs. -v affiche chaque alerte. Pas sur une série de contrôle pendant qu'on corrige.
import path from "node:path";
import { pathToFileURL } from "node:url";
import { createAria } from "../../extension/core/index.js";
import { nodePlatform } from "../../extension/core/platform/node.js";
import { parse } from "./textes-eval.mjs";

const args = process.argv.slice(2);
const fichiers = args.filter((a) => a.endsWith(".mjs"));
const bavard = args.includes("-v");
const [part, parts] = (args.includes("--part") ? args[args.indexOf("--part") + 1] : "1/1").split("/").map(Number);
if (!fichiers.length) {
    console.error("Usage : node tests/bench/corriges.mjs <série.mjs> [<série.mjs> …] [-v] [--part 1/4]");
    process.exit(2);
}
const aria = createAria(nodePlatform);
const textes = [...new Set((await Promise.all(fichiers.map(async (f) => (await import(pathToFileURL(path.resolve(f)).href)).textes))).flat()
    .filter((t) => t.lang === "fr").map((t) => parse(t.text).right))].filter((_, i) => i % parts === part - 1);
let alertes = 0;
let touches = 0;
for (const texte of textes) {
    const { matches } = await aria.check({ text: texte, lang: "fr" });
    const fausses = matches.filter((m) => m.kind === "orthographe" || m.kind === "grammaire");
    alertes += fausses.length;
    touches += fausses.length ? 1 : 0;
    for (const m of bavard ? fausses : []) {
        console.log([m.rule, `${texte.slice(Math.max(0, m.start - 60), m.start)}[${texte.slice(m.start, m.end)}]${texte.slice(m.end, m.end + 40)}`, `→ ${m.suggestions.slice(0, 3).join(" | ")}`].join("\t").replace(/\n/g, " / "));
    }
}
console.log(`TOTAL\ttextes=${textes.length}\talertes=${alertes}\ttouchés=${touches}`);
await aria.close();
