// Aria Plume — mesure une ou plusieurs séries de textes balisés (fichiers .mjs qui exportent
// `textes`, au format de textes.mjs) avec le moteur de ce dépôt, comme les suites de run.mjs, mais
// sans les ajouter au banc ni les comparer à baseline.json. Sert à mesurer une série neuve.
//
//     node tests/bench/serie.mjs <série.mjs> [<série.mjs> …] [-v]
//
// -v affiche, texte par texte, les fautes ratées, mal corrigées et les fausses alertes.
// Ne pas l'utiliser sur une série de contrôle pendant qu'on corrige : ce détail ferait apprendre
// le contrôle.
import path from "node:path";
import { pathToFileURL } from "node:url";
import { createAria } from "../../extension/core/index.js";
import { nodePlatform } from "../../extension/core/platform/node.js";
import { createService } from "../../extension/core/service.js";
import { DEFAULTS } from "../../extension/core/shared/settings.js";
import { parse, evaluate, summarize, report, misses } from "./textes-eval.mjs";

const files = process.argv.slice(2).filter((arg) => !arg.startsWith("-"));
const verbose = process.argv.includes("-v");
if (!files.length) {
    console.error("Usage : node tests/bench/serie.mjs <série.mjs> [<série.mjs> …] [-v]");
    process.exit(2);
}

const aria = createAria(nodePlatform);
const settings = { ...DEFAULTS, repetitions: false };
const service = createService({
    aria,
    getSettings: async (defaults) => Object.fromEntries(Object.keys(defaults).map((key) => [key, key in settings ? settings[key] : defaults[key]])),
    saveValues: async () => {},
});

const list = (await Promise.all(files.map(async (file) => (await import(pathToFileURL(path.resolve(file)).href)).textes))).flat();
const results = [];
for (const item of list) {
    const parsed = parse(item.text);
    const { matches } = await service.check({ text: parsed.wrong, lang: item.lang });
    const result = { ...evaluate(parsed, matches), lang: item.lang, wrong: parsed.wrong };
    results.push(result);
    const lines = misses(result);
    if (verbose && lines.length) {
        console.log(`  ${parsed.wrong.replace(/\n/g, " / ")}`);
        lines.forEach((line) => console.log(line));
    }
}
console.log(report(summarize(results)));
await aria.close();
