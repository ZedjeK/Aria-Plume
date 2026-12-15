// Aria Plume — mesure une ou plusieurs séries de textes balisés (fichiers .mjs qui exportent
// `textes`, au format de textes.mjs) avec le moteur de ce dépôt, comme les suites de run.mjs, mais
// sans les ajouter au banc ni les comparer à baseline.json. Sert à mesurer une série neuve.
//
//     node tests/bench/serie.mjs <série.mjs> [<série.mjs> …] [-v] [--par-type]
//
// -v affiche, texte par texte, les fautes ratées, mal corrigées et les fausses alertes.
// --par-type ajoute le résultat par type de faute, pour une série qui en donne (champ `type`, comme
// celles d'injection-fr.mjs).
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
const byType = process.argv.includes("--par-type");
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
    const result = { ...evaluate(parsed, matches), lang: item.lang, wrong: parsed.wrong, type: item.type };
    results.push(result);
    const lines = misses(result);
    if (verbose && lines.length) {
        console.log(`  ${parsed.wrong.replace(/\n/g, " / ")}${result.type ? `  [${result.type}]` : ""}`);
        lines.forEach((line) => console.log(line));
    }
}
console.log(report(summarize(results)));
if (byType) {
    // Par type : fautes trouvées, bonne correction en tête, fausses alertes (hors des fautes balisées).
    const types = new Map();
    for (const result of results) {
        const name = result.type ?? "(sans type)";
        const row = types.get(name) ?? { texts: 0, zones: 0, found: 0, first: 0, falseAlerts: 0 };
        row.texts++;
        row.zones += result.zones.length;
        row.found += result.zones.filter((zone) => zone.found).length;
        row.first += result.zones.filter((zone) => zone.first).length;
        row.falseAlerts += result.falseAlerts.length;
        types.set(name, row);
    }
    const percent = (n, d) => (d ? `${Math.round((100 * n) / d)} %` : "—").padStart(5);
    console.log("\nPar type :");
    for (const [name, row] of [...types].sort(([a], [b]) => a.localeCompare(b))) {
        console.log(`    ${name.padEnd(28)} ${String(row.texts).padStart(5)} textes · trouvées ${percent(row.found, row.zones)} · en tête ${percent(row.first, row.zones)} · fausses alertes ${row.falseAlerts}`);
    }
}
await aria.close();
