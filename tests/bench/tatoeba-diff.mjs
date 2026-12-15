// Aria Plume — compare deux passages de tatoeba.mjs (avant et après un changement) : alertes
// nouvelles, à lire une par une, et alertes disparues. Une alerte est la même si elle couvre les
// mêmes caractères avec la même première suggestion.
//
//     node tests/bench/tatoeba-diff.mjs <avant.jsonl> <après.jsonl>
import fs from "node:fs";

const files = process.argv.slice(2);
if (files.length !== 2) {
    console.error("Usage : node tests/bench/tatoeba-diff.mjs <avant.jsonl> <après.jsonl>");
    process.exit(2);
}
const load = (file) => new Map(fs.readFileSync(file, "utf8").split("\n").filter(Boolean).map((line) => {
    const entry = JSON.parse(line);
    return [entry.id, entry];
}));
const [before, after] = files.map(load);
const key = (alert) => `${alert[0]}|${alert[1]}|${alert[3]}`;

let added = 0;
let removed = 0;
const lines = [];
for (const id of new Set([...before.keys(), ...after.keys()])) {
    const oldKeys = new Set((before.get(id)?.alerts ?? []).map(key));
    const newKeys = new Set((after.get(id)?.alerts ?? []).map(key));
    const text = (after.get(id) ?? before.get(id)).text;
    for (const alert of after.get(id)?.alerts ?? []) {
        if (!oldKeys.has(key(alert))) {
            added++;
            lines.push(`+ ${text}\n    «${text.slice(alert[0], alert[1])}» → ${alert[3]} [${alert[2]}]`);
        }
    }
    for (const alert of before.get(id)?.alerts ?? []) {
        if (!newKeys.has(key(alert))) {
            removed++;
            lines.push(`- ${text}\n    «${text.slice(alert[0], alert[1])}» → ${alert[3]} [${alert[2]}]`);
        }
    }
}
if (lines.length) {
    console.log(lines.join("\n"));
    console.log("");
}
console.log(`${added} alertes nouvelles, ${removed} disparues`);
