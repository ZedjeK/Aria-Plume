// Aria Plume — passage du correcteur français sur des phrases justes de Tatoeba, pour repérer les
// fausses alertes. Le moteur tourne comme dans le banc (service, réglages par défaut, sans les
// répétitions) ; chaque phrase signalée en orthographe ou en grammaire donne une ligne JSON :
// { id, text, alerts: [[début, fin, règle, première suggestion], …] }.
//
//     node tests/bench/tatoeba.mjs <fra_sentences.tsv> <pas> <sortie.jsonl> [décalage]
//
// Une phrase sur <pas>, à partir du rang <décalage> : « 10 x.jsonl 0 » et « 10 y.jsonl 5 » donnent
// deux dixièmes disjoints, l'un pour la mise au point, l'autre pour la validation.
// Deux passages se comparent avec tatoeba-diff.mjs.
//
// Les phrases ne sont pas dans le dépôt : fra_sentences.tsv vient de l'export de Tatoeba
// (https://tatoeba.org/fr/downloads, phrases en français, licence CC BY 2.0 FR). Une phrase de
// Tatoeba n'est pas forcément juste : une alerte nouvelle se lit avant de conclure.
import fs from "node:fs";
import { createAria } from "../../extension/core/index.js";
import { nodePlatform } from "../../extension/core/platform/node.js";
import { createService } from "../../extension/core/service.js";
import { DEFAULTS } from "../../extension/core/shared/settings.js";

const [tsv, stepArg, out, offsetArg] = process.argv.slice(2);
if (!tsv || !out) {
    console.error("Usage : node tests/bench/tatoeba.mjs <fra_sentences.tsv> <pas> <sortie.jsonl> [décalage]");
    process.exit(2);
}
const step = Math.max(1, Number(stepArg) || 10);
const offset = Math.max(0, Number(offsetArg) || 0);

const aria = createAria(nodePlatform);
const settings = { ...DEFAULTS, repetitions: false };
const service = createService({
    aria,
    getSettings: async (defaults) => Object.fromEntries(Object.keys(defaults).map((key) => [key, key in settings ? settings[key] : defaults[key]])),
    saveValues: async () => {},
});

const lines = fs.readFileSync(tsv, "utf8").split("\n");
const fd = fs.openSync(out, "w");
let checked = 0;
let flagged = 0;
const t0 = Date.now();
for (let i = offset; i < lines.length; i += step) {
    // Format de l'export : identifiant, langue, phrase, séparés par des tabulations.
    const [id, , text] = lines[i].replace(/\r$/, "").split("\t");
    if (!text) {
        continue;
    }
    checked++;
    const { matches } = await service.check({ text, lang: "fr" });
    const alerts = matches.filter((m) => m.kind === "orthographe" || m.kind === "grammaire")
        .map((m) => [m.start, m.end, m.rule, m.suggestions?.[0] ?? ""]);
    if (alerts.length) {
        flagged++;
        fs.writeSync(fd, JSON.stringify({ id, text, alerts }) + "\n");
    }
}
fs.closeSync(fd);
console.log(`${checked} phrases, ${flagged} signalées, ${((Date.now() - t0) / 1000).toFixed(1)} s`);
await aria.close();
process.exit(0);
