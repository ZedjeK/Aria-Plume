// Aria Plume — banc génératif de l'orthographe : une faute de frappe ou de mémoire glissée dans une phrase juste, pour
// mesurer si le mot proposé est le bon (le moteur sait presque toujours que le mot est faux ; proposer « prophétie »
// pour « porfeuille » ne sert à rien).
//
//     node tests/bench/injection-ortho-fr.mjs <sortie.mjs> <graine> <nombre> <série.mjs> [<série.mjs> …]
//     node tests/bench/serie.mjs <sortie.mjs> --par-type
//
// Les phrases justes sont le texte corrigé des séries données. Type de la faute : 1 ou 2 gestes (« 2-frappe »,
// « 2-son », « 2-mixte »…). Le même appel donne la même série.
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { parse } from "./textes-eval.mjs";

const [sortie, graine, nombre, ...fichiers] = process.argv.slice(2);
if (!fichiers.length) {
    console.error("Usage : node tests/bench/injection-ortho-fr.mjs <sortie.mjs> <graine> <nombre> <série.mjs> […]");
    process.exit(2);
}

// Générateur pseudo-aléatoire à graine (mulberry32).
let etat = Number(graine) >>> 0;
function hasard() {
    etat = (etat + 0x6d2b79f5) >>> 0;
    let t = etat;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const tirer = (liste) => liste[Math.floor(hasard() * liste.length)];

// Clavier AZERTY : les touches voisines.
const RANGS = ["azertyuiop", "qsdfghjklm", "wxcvbn"];
const VOISINES = new Map();
RANGS.forEach((rang, y) => [...rang].forEach((touche, x) => {
    const autour = [];
    RANGS.forEach((autre, y2) => [...autre].forEach((voisine, x2) => {
        if (voisine !== touche && Math.abs(y - y2) <= 1 && Math.abs((x + y * 0.4) - (x2 + y2 * 0.4)) <= 1) {
            autour.push(voisine);
        }
    }));
    VOISINES.set(touche, autour);
}));

const SONS = [["eau", "o"], ["au", "o"], ["o", "au"], ["ô", "o"], ["en", "an"], ["an", "en"], ["em", "am"], ["am", "em"], ["ain", "in"], ["ein", "in"], ["in", "ain"], ["ph", "f"],
    ["qu", "k"], ["th", "t"], ["y", "i"], ["ss", "s"], ["c", "s"], ["ç", "s"], ["ç", "ss"], ["ti", "si"], ["ai", "é"], ["ai", "è"], ["è", "ai"], ["ei", "è"], ["ge", "je"], ["gi", "ji"],
    ["œu", "eu"], ["ill", "y"], ["ch", "sh"], ["rh", "r"], ["h", ""], ["x", "cs"], ["sc", "s"], ["cc", "x"], ["gu", "g"], ["oi", "oa"], ["é", "er"], ["mm", "m"], ["nn", "n"], ["mn", "n"], ["z", "s"], ["s", "z"]];
const ACCENTS = { é: ["e", "è"], è: ["e", "é"], ê: ["e", "è"], à: ["a"], â: ["a"], î: ["i"], ô: ["o"], û: ["u"], ù: ["u"], ç: ["c"], ï: ["i"], œ: ["oe"], e: ["é"] };

const GESTES = {
    frappe: [
        (m) => { const i = 1 + Math.floor(hasard() * (m.length - 1)); return m.slice(0, i) + m.slice(i + 1); },                                   // lettre oubliée
        (m) => { const i = Math.floor(hasard() * (m.length - 1)); return m.slice(0, i) + m[i + 1] + m[i] + m.slice(i + 2); },                     // lettres inversées
        (m) => { const i = Math.floor(hasard() * m.length); const v = VOISINES.get(m[i]); return v ? m.slice(0, i) + tirer(v) + m.slice(i + 1) : m; },  // touche d'à côté
        (m) => { const i = Math.floor(hasard() * m.length); const v = VOISINES.get(m[i]); return v ? m.slice(0, i) + tirer(v) + m.slice(i) : m; },      // touche en trop
        (m) => { const i = Math.floor(hasard() * m.length); return m.slice(0, i) + m[i] + m.slice(i); },                                          // touche deux fois
    ],
    son: [
        (m) => {
            const possibles = SONS.flatMap(([de, vers]) => [...m.matchAll(new RegExp(de, "g"))].map((x) => m.slice(0, x.index) + vers + m.slice(x.index + de.length)));
            return possibles.length ? tirer(possibles) : m;
        },
        (m) => { const d = [...m.matchAll(/([bcdfglmnprst])\1/g)]; if (!d.length) { return m; } const x = tirer(d); return m.slice(0, x.index) + m.slice(x.index + 1); },     // double oublié
        (m) => { const d = [...m.matchAll(/(?<=[aeiouyéè])[cflmnprst](?=[aeiouyéè])/g)]; if (!d.length) { return m; } const x = tirer(d); return m.slice(0, x.index) + x[0] + m.slice(x.index); },  // double en trop
        (m) => { const d = [...m].map((c, i) => [c, i]).filter(([c]) => ACCENTS[c]); if (!d.length) { return m; } const [c, i] = tirer(d); return m.slice(0, i) + tirer(ACCENTS[c]) + m.slice(i + 1); },
        (m) => (/[tdsxpe]$/.test(m) ? m.slice(0, -1) : m),                                                                                       // lettre muette oubliée
    ],
};
// Part de chaque recette : ce qu'on écrit vraiment compte plus souvent un geste que deux, mais ce sont les seconds
// que le moteur rate.
const RECETTES = [["1-frappe", ["frappe"]], ["1-son", ["son"]], ["2-frappe", ["frappe", "frappe"]], ["2-son", ["son", "son"]], ["2-son", ["son", "son"]], ["2-mixte", ["son", "frappe"]], ["3-son", ["son", "son", "son"]]];

const series = (await Promise.all(fichiers.map(async (f) => (await import(pathToFileURL(path.resolve(f)).href)).textes))).flat();
const phrases = [...new Set(series.filter((t) => t.lang === "fr").map((t) => parse(t.text).right).flatMap((t) => t.split(/(?<=[.!?…])\s+|\n+/)))]
    .filter((p) => p.length >= 25 && p.length <= 220 && !/[{}|`]/.test(p));
const textes = [];
const vus = new Set();
for (let essai = 0; textes.length < Number(nombre) && essai < Number(nombre) * 60; essai++) {
    const phrase = tirer(phrases);
    const mots = [...phrase.matchAll(/(?<![\p{L}\p{N}'’-])(?:[ldjmnstcLDJMNSTC]['’]|qu['’])?([a-zà-ÿœ]{5,})(?![\p{L}\p{N}'’-])/gu)];
    if (!mots.length) {
        continue;
    }
    const trouve = tirer(mots);
    const mot = trouve[1];
    const debut = trouve.index + trouve[0].length - mot.length;
    const [type, familles] = tirer(RECETTES);
    let faux = mot;
    let gestes = 0;
    for (const famille of familles) {
        const apres = tirer(GESTES[famille])(faux);
        gestes += apres !== faux ? 1 : 0;
        faux = apres;
    }
    // Il doit rester de quoi reconnaître le mot, et chaque geste doit avoir porté.
    if (gestes !== familles.length || faux === mot || faux.length < 4 || !/^\p{L}+$/u.test(faux) || vus.has(`${mot}|${faux}`)) {
        continue;
    }
    vus.add(`${mot}|${faux}`);
    textes.push({ lang: "fr", genre: "faute", type, text: `${phrase.slice(0, debut)}{{${faux}=>${mot}|ortho}}${phrase.slice(debut + mot.length)}` });
}
fs.writeFileSync(sortie, `// Produit par tests/bench/injection-ortho-fr.mjs, graine ${graine}.\nexport const textes = [\n${textes.map((t) => `    ${JSON.stringify(t)},`).join("\n")}\n];\n`);
console.log(`${textes.length} fautes, ${phrases.length} phrases`);
