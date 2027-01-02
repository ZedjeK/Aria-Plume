// Le modèle de langue français (extension/data/modele-fr.bin) : présent, il sert ; absent, abîmé ou en panne, les
// règles travaillent seules et rien ne plante. Un texte bourré de fautes garde un temps borné.
//     node tests/node/modele.mjs
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const EXTENSION = fileURLToPath(new URL("../../extension/", import.meta.url));
const MODELE = path.join("data", "modele-fr.bin");
if (!fs.existsSync(path.join(EXTENSION, MODELE))) {
    console.log("Pas de modèle dans extension/data : rien à essayer, les règles travaillent seules.");
    process.exit(0);
}
let echecs = 0;
function dire(bon, quoi, detail = "") {
    echecs += bon ? 0 : 1;
    console.log(`${bon ? "OK   " : "ÉCHEC"} ${quoi}${detail ? ` : ${detail}` : ""}`);
}

// Une copie du moteur français, pour y abîmer le modèle sans toucher au vrai.
const copie = fs.mkdtempSync(path.join(os.tmpdir(), "aria-modele-"));
for (const dossier of ["core", "data", path.join("engines", "grammalecte")]) {
    fs.cpSync(path.join(EXTENSION, dossier), path.join(copie, dossier), { recursive: true });
}
fs.writeFileSync(path.join(copie, "package.json"), JSON.stringify({ type: "module" }));
const { createAria } = await import(pathToFileURL(path.join(copie, "core", "index.js")).href);
const { nodePlatform } = await import(pathToFileURL(path.join(copie, "core", "platform", "node.js")).href);

async function corriger(textes) {
    const aria = createAria(nodePlatform);
    try {
        const out = [];
        for (const text of textes) {
            const debut = performance.now();
            const { matches } = await aria.check({ text, lang: "fr" });
            out.push({ regles: matches.map((m) => m.rule), corrections: matches.map((m) => m.suggestions[0]), ms: performance.now() - debut });
        }
        return out;
    } finally {
        await aria.close();
    }
}
const duModele = ({ regles }) => regles.some((r) => r.startsWith("aria_modele"));

// « voie » pour « voix » : seul le modèle le voit ; « enfant », les règles suffisent.
const TEMOINS = ["Les enfant jouent dehors.", "Ma sœur chante bien, elle a une très belle voie et elle travaille beaucoup sont texte."];
const original = fs.readFileSync(path.join(copie, MODELE));
const [simple] = await corriger(TEMOINS);
dire(simple.corrections.includes("enfants"), "avec le modèle, une faute simple est corrigée", simple.corrections.join(", "));
// Un accent oublié passe devant un changement d'article ; un vrai désaccord garde l'autre article.
const [accent, article] = await corriger(["Merci de votre patience, et désolé pour la gène.", "Prends la vol de dix heures."]);
dire(accent.corrections[0] === "la gêne", "« la gène » → « la gêne », pas « le gène »", accent.corrections.join(", "));
dire(article.corrections[0] === "le vol", "« la vol » → « le vol »", article.corrections.join(", "));

// Les sons du vocabulaire se lisent ensemble, un mot par ligne : « http », qui n'en a aucun, ne décale pas les suivants.
globalThis.self = globalThis;
await import(pathToFileURL(path.join(copie, "core", "fr", "modele", "candidats.js")).href);
const candidats = globalThis.Candidats.create({ isValid: () => true, getMorph: () => [], known: () => true, commonness: () => 0.5, coutDe: () => 1 });
candidats.apprendreSons(["maison", "http", "sabots", "bateau"]);
dire(["sabeaux", "bato", "méson"].map((mot) => candidats.memeSon(mot).join()).join() === "sabots,bateau,maison", "un mot sans son ne décale pas celui des autres", candidats.memeSon("sabeaux").join());

const abimes = {
    absent: null,
    vide: Buffer.alloc(0),
    "coupé de 64 Ko": original.subarray(0, original.length - 65536),
    "un octet changé": Buffer.from(original).fill(original[original.length - 5000] ^ 85, original.length - 5000, original.length - 4999),
    "au hasard": Buffer.from({ length: 5000 }, (_, i) => (i * 7919) & 255),
};
for (const [nom, contenu] of Object.entries(abimes)) {
    fs.rmSync(path.join(copie, MODELE), { force: true });
    if (contenu) {
        fs.writeFileSync(path.join(copie, MODELE), contenu);
    }
    const resultats = await corriger(TEMOINS);
    dire(resultats[0].corrections.includes("enfants") && !resultats.some(duModele), `modèle ${nom} : les règles seules, sans plantage`);
}
fs.writeFileSync(path.join(copie, MODELE), original);

// Textes démesurés : une réponse, et un temps qui suit la longueur.
const [apostrophes, court, long] = await corriger(["l'".repeat(24000), "Il as refusé de signé les contrat. ".repeat(40), "Il as refusé de signé les contrat. ".repeat(400)]);
dire(Array.isArray(apostrophes.regles), "vingt-quatre mille apostrophes : une réponse", `${Math.round(apostrophes.ms)} ms`);
dire(long.ms < 60000 && long.ms < 40 * Math.max(court.ms, 500), "quatre cents phrases fautives : un temps borné", `${Math.round(court.ms)} ms pour 40, ${Math.round(long.ms)} ms pour 400`);

fs.rmSync(copie, { recursive: true, force: true });
if (echecs) {
    console.log(`${echecs} échec(s)`);
    process.exit(1);
}
console.log("tout est bon");
