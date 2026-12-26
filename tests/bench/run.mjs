// Aria Plume — banc de mesure du moteur Aria, sous Node (plus besoin de Chromium pour mesurer).
//
//     node tests/bench/run.mjs                  toutes les suites
//     node tests/bench/run.mjs fr grammalecte   seulement celles-là (fr, en, grammalecte, wordnet, textes)
//     node tests/bench/run.mjs -v               détail de chaque phrase
//     node tests/bench/run.mjs --part 1/4       une part des suites sur quatre, pour les lancer ensemble
//     node tests/bench/run.mjs --update         enregistre les chiffres comme nouvelle référence
//
// Chaque suite est comparée à baseline.json : le banc sort en erreur si une faute trouvée
// est perdue ou si une fausse alerte apparaît. Suites :
//   - fr          corpus maison (corpus-fr.mjs), moteur complet : Grammalecte + règles d'Aria
//   - en          corpus maison (corpus-en.mjs), règles anglaises d'Aria
//   - grammalecte 14 160 phrases de test de Grammalecte, règles françaises d'Aria seules :
//                 une alerte hors des zones fautives est une fausse alerte
//   - wordnet     47 478 phrases d'exemple de WordNet 3.1 (anglais correct), règles anglaises
//                 d'Aria : chaque signalement est à examiner (vraie faute ou fausse alerte)
//   - textes      une centaine de textes du quotidien avec des fautes volontaires (textes.mjs),
//                 moteur complet par le service, comme dans l'extension et l'application
//   - controle    50 textes neufs, écrits avant les correctifs tirés de « textes » et jamais
//                 regardés pendant leur mise au point : les progrès tiennent-ils ailleurs ?
//   - textes2     deuxième série (29/10/2026), français et anglais, avec des textes justes
//                 (jargon, code, adresses, Markdown, emojis) : série de travail
//   - controle2   sa série de contrôle, écrite en même temps, jamais regardée pendant les correctifs
//   - textes3     campagne 100 % français (30/10/2026) : constructions difficiles, textes justes piégeux
//   - controle3   sa série de contrôle
//   - textes4     campagne du 06/11/2026, français et anglais, écrite à l'aveugle (sans lire le
//                 moteur) : série de travail
//   - controle4   sa série de contrôle, jamais regardée pendant la mise au point
//   - textes5, controle5 : grandes séries réalistes du 06/11/2026 (français et anglais), à l'aveugle
//   - textes6, controle6 : séries du 11/11/2026 centrées sur les fausses alertes (français) : textes
//                 justes piégeux et textes à une seule faute dont le voisin est tentant, à l'aveugle
//   - textes7, controle7 : séries du 11/11/2026 centrées sur les homophones (français), à l'aveugle
//   - textes8, controle8 : séries du 11/11/2026 en anglais (homophones, accords, formes verbales), à l'aveugle
//   - textes9, controle9 : séries du 14/11/2026 centrées sur les formes verbales anglaises, à l'aveugle
//   - textes10, controle10 : campagne « correction française impeccable » du 14/12/2026 : textes
//                 réalistes courts (10, controle-10) et longs (10b, controle-10b), écrits à l'aveugle par
//                 quatre rédacteurs séparés (le contrôle n'est jamais lu par qui corrige le moteur)
//   - textes11, controle11 : campagne 11 (tour 2) du 14/12/2026, trois angles (professionnel et technique,
//                 quotidien et familier, soigné et administratif), cinq rédacteurs séparés, à l'aveugle
//   - controle12 : contrôle de la campagne 12 (tour 3) du 15/12/2026, deux angles (écrits du quotidien,
//                 écrits professionnels et techniques), deux rédacteurs séparés, à l'aveugle ; le travail de la
//                 campagne se fait sur des fautes injectées dans Tatoeba (injection-fr.mjs), hors du banc
//   - textes13, controle13 : campagne 13 du 24/12/2026, trois angles de travail (13a orthographe et conjugaison,
//                 13b accords et participes, 13c homophones et textes justes piégeux) et un contrôle toutes
//                 familles, quatre rédacteurs séparés, à l'aveugle ; plusieurs fautes par texte
//   - bac13       les cinq bacs à sable de la campagne 13 (accords, conjugaison, homophones, orthographe,
//                 participes) : phrases courtes, fautives ou justes et tentantes, écrites par chaque correcteur
//   - textes15, controle15 : campagne 15 du 25/12/2026, six rédacteurs séparés, à l'aveugle ; travail : 15a orthographe et
//                 frappe, 15b accords, conjugaison et participes, 15c homophones, syntaxe et ponctuation, 15d longs textes et
//                 phrases justes ; contrôle : écrits du quotidien (15a), écrits soignés et phrases justes (15b)
//   - bac15       ponctuation, espaces et majuscules
//   - bac14       tour 14 : le mot proposé en premier sur des fautes d'orthographe réelles, et les phrases qu'on obtient
//                 après avoir accepté une correction, où rien ne doit plus être souligné
//   - traduction3, trcontrole3 : séries de traduction du 14/11/2026 (fr→en et en→fr), à l'aveugle
//   - traduction2, trcontrole2 : grandes séries de traduction du 06/11/2026 (fr→en et en→fr)
//   - grandfr, granden, grandtr : grand banc génératif (grand-banc.mjs) — sujets, personnes, temps,
//                 accords, homophones, orthographe, fautes de frappe ; traduction : temps, négation,
//                 genre, nombres, tu/vous. Une ligne par famille ; --grand N cas par famille (60)
//   - traduction  traduction fr ↔ en (traduction.mjs) : sens respecté (formes attendues, contresens
//                 interdits), tutoiement ou vouvoiement, chrF ; --brut : le modèle seul, sans les
//                 réécritures d'Aria (pour mesurer ce qu'elles apportent)
//   - trcontrole  sa série de contrôle (traduction-controle.mjs)

import fs from "node:fs";
import zlib from "node:zlib";
import { createAria } from "../../extension/core/index.js";
import { nodePlatform } from "../../extension/core/platform/node.js";
import { findEnglishRules } from "../../extension/core/en/rules.js";
import { corpus as corpusFr } from "./corpus-fr.mjs";
import { corpus as corpusEn } from "./corpus-en.mjs";
import { createService } from "../../extension/core/service.js";
import { DEFAULTS } from "../../extension/core/shared/settings.js";
import { textes } from "./textes.mjs";
import { textes as controle } from "./textes-controle.mjs";
import { textes as textes2 } from "./textes-2.mjs";
import { textes as controle2 } from "./textes-controle-2.mjs";
import { textes as textes3 } from "./textes-3.mjs";
import { textes as controle3 } from "./textes-controle-3.mjs";
import { textes as textes4fr } from "./textes-4-fr.mjs";
import { textes as textes4en } from "./textes-4-en.mjs";
import { textes as controle4fr } from "./textes-controle-4-fr.mjs";
import { textes as controle4en } from "./textes-controle-4-en.mjs";
import { phrases as traduction } from "./traduction.mjs";
import { phrases as trcontrole } from "./traduction-controle.mjs";
import { parse, evaluate, summarize, report, misses } from "./textes-eval.mjs";
import * as trEval from "./traduction-eval.mjs";
import { buildFrench, buildEnglish, buildTranslation } from "./grand-banc.mjs";

const args = process.argv.slice(2);
const verbose = args.includes("-v");
const update = args.includes("--update");
const raw = args.includes("--brut");
const genres = args.includes("--genres");
// Grand banc génératif : cas par famille (--grand 200 pour un passage plus long).
const GRAND = Number(args[args.indexOf("--grand") + 1]) > 0 && args.includes("--grand") ? Number(args[args.indexOf("--grand") + 1]) : 60;
const SUITES = ["fr", "en", "grammalecte", "wordnet", "textes", "controle", "textes2", "controle2", "textes3", "controle3", "textes4", "controle4", "traduction", "trcontrole", "grandfr", "granden", "grandtr", "textes5", "controle5", "textes6", "controle6", "textes7", "controle7", "textes8", "controle8", "textes9", "controle9", "textes10", "controle10", "textes11", "controle11", "controle12", "textes13", "controle13", "bac13", "bac14", "textes15", "controle15", "bac15", "traduction3", "trcontrole3", "traduction2", "trcontrole2"];
const chosen = args.filter((a) => SUITES.includes(a));
// « --part 2/4 » : la deuxième de quatre parts, qui réunies couvrent toutes les suites, une seule fois chacune.
const part = args.includes("--part") ? /^([1-9])\/([1-9])$/.exec(args[args.indexOf("--part") + 1])?.slice(1).map(Number) : null;
if (args.includes("--part") && (!part || part[0] > part[1])) {
    throw new Error("--part attend une part et un nombre de parts : --part 2/4.");
}
// Durées relevées, en secondes, pour des parts qui finissent ensemble ; une suite absente d'ici compte pour 20.
const LONGUES = { textes15: 180, textes13: 116, bac13: 115, textes11: 106, controle15: 105, textes10: 87, controle10: 71, controle11: 70, controle12: 65, grandfr: 57, controle13: 53, wordnet: 46, textes5: 43 };
function partager(noms, [numero, nombre]) {
    const parts = Array.from({ length: nombre }, () => ({ duree: 0, noms: [] }));
    for (const nom of [...noms].sort((a, b) => (LONGUES[b] ?? 20) - (LONGUES[a] ?? 20))) {
        const courte = parts.reduce((a, b) => (b.duree < a.duree ? b : a));
        courte.duree += LONGUES[nom] ?? 20;
        courte.noms.push(nom);
    }
    return parts[numero - 1].noms;
}
const suites = part ? partager(chosen.length ? chosen : SUITES, part) : chosen.length ? chosen : SUITES;
const here = (path) => new URL(path, import.meta.url);
const readGzip = (path) => zlib.gunzipSync(fs.readFileSync(here(path))).toString("utf8");
const log = (...parts) => console.log(...parts);
const detail = (...parts) => verbose && console.log(...parts);

// Un moteur neuf par suite : le résultat ne dépend pas des suites jouées avant (le correcteur anglais classe parfois
// deux propositions autrement selon ce qu'il a déjà lu).
let aria = null;
const results = {};

// --- fr : corpus maison, moteur complet ---
async function benchFr() {
    let hit = 0, miss = 0, wrongFix = 0, first = 0, fa = 0, ok = 0;
    for (let [text, bad, fix, opts] of corpusFr) {
        // 4e élément facultatif : { formal: true } (français écrit soigné), { repetitions: n }.
        const { matches } = await aria.check({ text, lang: "fr", formal: !!opts?.formal, repetitions: opts?.repetitions ?? 0 });
        const show = matches.map((m) => `«${text.slice(m.start, m.end)}»→${m.suggestions.slice(0, 3).join("|")} [${m.rule}]`).join("  ");
        if (bad) {
            // « mot#2 » : la 2e occurrence du mot (pour les répétitions).
            const [, word, nth] = /^(.*?)(?:#(\d+))?$/u.exec(bad);
            const after = /\p{L}$/u.test(word) ? "(?![\\p{L}])" : "";
            const occurrences = [...text.matchAll(new RegExp(`(?<![\\p{L}])${word}${after}`, "gu"))];
            const idx = occurrences[(Number(nth) || 1) - 1]?.index ?? -1;
            const m = matches.find((m) => m.start <= idx && m.end >= idx + word.length);
            if (!m) {
                miss++;
                log(`  RATÉ     ${text}   ${show}`);
            } else if (!m.suggestions.some((s) => s.includes(fix))) {
                wrongFix++;
                log(`  MAUVAISE ${text}   ${show}`);
            } else {
                hit++;
                if (m.suggestions[0].replace("’", "'").includes(fix)) {
                    first++;
                    detail(`  OK       ${text}   ${show}`);
                } else {
                    log(`  2e RANG  ${text}   ${show}`);
                }
            }
        } else {
            // Phrase juste : seules comptent les alertes de grammaire et de style.
            const alerts = matches.filter((m) => m.kind !== "orthographe" && m.kind !== "typographie" && !/apostrophe|typo/.test(m.rule));
            if (alerts.length) {
                fa++;
                log(`  FAUSSE   ${text}   ${show}`);
            } else {
                ok++;
                detail(`  OK       ${text}`);
            }
        }
    }
    log(`  fautes détectées ${hit}/${hit + miss + wrongFix} (bonne correction en 1re position ${first}) | phrases justes sans alerte ${ok}/${ok + fa}`);
    return { found: hit, firstRank: first, total: hit + miss + wrongFix, falseAlerts: fa, correct: ok + fa };
}

// --- en : corpus maison, règles anglaises d'Aria ---
function benchEn() {
    let hit = 0, miss = 0, fa = 0, ok = 0;
    const show = (text, found) => found.map((f) => `«${text.slice(f.start, f.end)}»→${f.suggestions[0]}`).join(" ");
    for (const [text, bad, fix] of corpusEn) {
        const found = findEnglishRules(text);
        if (bad) {
            const idx = text.search(new RegExp(`(?<![A-Za-z'’])${bad.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![A-Za-z])`));
            const m = found.find((f) => f.start <= idx && f.end >= idx + bad.length);
            if (m && m.suggestions[0] === fix) {
                hit++;
                detail(`  OK      ${text}   ${show(text, found)}`);
            } else {
                miss++;
                log(`  RATÉ    ${text}   ${show(text, found)}`);
            }
        } else if (found.length) {
            fa++;
            log(`  FAUSSE  ${text}   ${show(text, found)}`);
        } else {
            ok++;
        }
    }
    log(`  fautes trouvées ${hit}/${hit + miss} | phrases justes sans alerte ${ok}/${ok + fa}`);
    return { found: hit, total: hit + miss, falseAlerts: fa, correct: ok + fa };
}

// --- grammalecte : phrases de test de Grammalecte, règles d'Aria seules ---
async function benchGrammalecte() {
    const data = JSON.parse(readGzip("data/grammalecte-tests.json.gz")).aData;
    let fa = 0, inZone = 0;
    for (const raw of data) {
        const line = raw.replace(/^\d+\s+/, "").replace(/^__\w+__\s+/, "");
        const marked = line.split(/\s+->>\s+/)[0].trim();
        const plain = marked.replace(/\{\{|\}\}/g, "");
        // Zones fautives {{…}}, en positions du texte nettoyé.
        const zones = [];
        let offset = 0;
        marked.replace(/\{\{(.*?)\}\}/g, (all, inner, index) => {
            zones.push([index - offset, index - offset + inner.length]);
            offset += 4;
            return all;
        });
        for (const f of await aria.rulesFr({ text: plain })) {
            if (zones.some(([s, e]) => f.start < e && f.end > s)) {
                inZone++;
            } else {
                fa++;
                log(`  HORS ZONE ${f.rule.padEnd(30)} «${plain.slice(f.start, f.end)}» ${plain}`);
            }
        }
    }
    log(`  phrases ${data.length} | alertes hors zone ${fa} | déclenchements dans une zone fautive ${inZone}`);
    return { sentences: data.length, outsideZone: fa, inZone };
}

// --- wordnet : exemples de WordNet, anglais correct ---
function benchWordnet() {
    const lines = readGzip("data/wordnet-examples.txt.gz").split("\n").filter(Boolean);
    const byRule = {};
    let flagged = 0;
    for (const line of lines) {
        for (const m of findEnglishRules(line)) {
            flagged++;
            byRule[m.rule] = (byRule[m.rule] ?? 0) + 1;
            log(`  SIGNALÉ  ${m.rule.padEnd(22)} «${line.slice(m.start, m.end)}» ${line}`);
        }
    }
    log(`  phrases ${lines.length} | signalements ${flagged} ${JSON.stringify(byRule)}`);
    return { sentences: lines.length, flagged };
}

// --- textes : textes du quotidien, moteur complet par le service (réglages par défaut, sans répétitions) ---
async function benchTextes(list = textes, { families = false } = {}) {
    const settings = { ...DEFAULTS, repetitions: false };
    const service = createService({
        aria,
        getSettings: async (defaults) => Object.fromEntries(Object.keys(defaults).map((key) => [key, key in settings ? settings[key] : defaults[key]])),
        saveValues: async () => {},
    });
    const results = [];
    for (const item of list) {
        const parsed = parse(item.text);
        const { matches } = await service.check({ text: parsed.wrong, lang: item.lang });
        const result = { ...evaluate(parsed, matches), lang: item.lang, wrong: parsed.wrong, genre: item.genre };
        results.push(result);
        const lines = misses(result);
        if (lines.length) {
            detail(`  ${parsed.wrong.replace(/\n/g, " / ")}`);
            lines.forEach((line) => detail(line));
        }
    }
    const summary = summarize(results);
    log(report(summary));
    // Grand banc : une ligne par famille (cas fautifs : trouvées, en tête ; cas justes : fausses alertes).
    if (families || genres) {
        const byFamily = {};
        for (const r of results) {
            const name = String(r.genre ?? "?").replace(/:juste$/, "");
            const f = (byFamily[`${r.lang}:${name}`] ??= { zones: 0, found: 0, first: 0, right: 0, alerts: 0 });
            f.zones += r.zones.length;
            f.found += r.zones.filter((z) => z.found).length;
            f.first += r.zones.filter((z) => z.first).length;
            if (/:juste$/.test(r.genre ?? "")) {
                f.right += 1;
                f.alerts += r.falseAlerts.length ? 1 : 0;
            }
        }
        const pct = (a, b) => (b ? `${Math.round((100 * a) / b)} %` : "—").padStart(5);
        for (const [name, f] of Object.entries(byFamily).sort()) {
            log(`    ${name.padEnd(24)} fautes ${String(f.zones).padStart(4)} · trouvées ${pct(f.found, f.zones)} · en tête ${pct(f.first, f.zones)} · justes ${String(f.right).padStart(4)} · avec fausse alerte ${pct(f.alerts, f.right)}`);
        }
    }
    const { total } = summary;
    return { found: total.found, fixed: total.fixed, firstRank: total.first, total: total.zones, falseAlerts: total.falseAlerts, oneClick: total.oneClick };
}

// Pour chaque mesure : faut-il qu'elle monte (more) ou qu'elle baisse (less) ?
// --- traduction : service complet (réécritures, registre), ou modèle seul avec --brut ---
async function benchTraduction(list) {
    const settings = { ...DEFAULTS };
    const service = createService({
        aria,
        getSettings: async (defaults) => Object.fromEntries(Object.keys(defaults).map((key) => [key, key in settings ? settings[key] : defaults[key]])),
        saveValues: async () => {},
    });
    const rows = await Promise.all(list.map(async (phrase) => {
        const to = phrase.from === "fr" ? "en" : "fr";
        const result = raw
            ? await aria.translate({ text: phrase.text, from: phrase.from, to, rewrite: false })
            : await service.translate({ text: phrase.text, from: phrase.from, to, register: phrase.register });
        const verdict = trEval.judge(phrase, result.text);
        return { phrase, output: result.text, verdict, best: trEval.bestStats(result.text, phrase.ref) };
    }));
    for (const row of rows) {
        if (!row.verdict.ok) {
            const why = [
                ...row.verdict.missing.map((g) => `manque [${g.slice(0, 4).join(" | ")}]`),
                ...row.verdict.forbidden.map((f) => `interdit «${f}»`),
                ...(row.verdict.register ? [] : [`registre attendu « ${row.phrase.register} »`]),
            ].join(" ; ");
            const oneLine = (text) => text.replace(/\n/g, " / ");
            detail(`  ${row.phrase.from} ${oneLine(row.phrase.text)}\n     → ${oneLine(row.output)}\n       ${why}`);
        }
    }
    const summary = trEval.summarize(rows);
    log(trEval.report(summary, { genres }));
    const { total } = summary;
    return { ok: total.ok, total: total.phrases, register: total.register, chrf: total.chrf };
}

const DIRECTION = { ok: "more", chrf: "more", register: "more", found: "more", fixed: "more", oneClick: "more", firstRank: "more", inZone: "more", falseAlerts: "less", outsideZone: "less", flagged: "less" };

const RUNNERS = { fr: benchFr, en: benchEn, grammalecte: benchGrammalecte, wordnet: benchWordnet, textes: () => benchTextes(textes), controle: () => benchTextes(controle), textes2: () => benchTextes(textes2), controle2: () => benchTextes(controle2), textes3: () => benchTextes(textes3), controle3: () => benchTextes(controle3), textes4: () => benchTextes([...textes4fr, ...textes4en]), controle4: () => benchTextes([...controle4fr, ...controle4en]), traduction: () => benchTraduction(traduction), trcontrole: () => benchTraduction(trcontrole), grandfr: async () => benchTextes(await buildFrench(aria, { perFamily: GRAND }), { families: true }), granden: async () => benchTextes(buildEnglish({ perFamily: GRAND }), { families: true }), grandtr: async () => benchTraduction(await buildTranslation(aria, { perFamily: GRAND })),
    textes5: async () => benchTextes(await loadSets(["./textes-5-fr.mjs", "./textes-5-en.mjs"], "textes")),
    controle5: async () => benchTextes(await loadSets(["./textes-controle-5-fr.mjs", "./textes-controle-5-en.mjs"], "textes")),
    textes6: async () => benchTextes(await loadSets(["./textes-6-fr.mjs"], "textes")),
    controle6: async () => benchTextes(await loadSets(["./textes-controle-6-fr.mjs"], "textes")),
    textes7: async () => benchTextes(await loadSets(["./textes-7-fr.mjs"], "textes")),
    controle7: async () => benchTextes(await loadSets(["./textes-controle-7-fr.mjs"], "textes")),
    textes8: async () => benchTextes(await loadSets(["./textes-8-en.mjs"], "textes")),
    controle8: async () => benchTextes(await loadSets(["./textes-controle-8-en.mjs"], "textes")),
    textes9: async () => benchTextes(await loadSets(["./textes-9-en.mjs"], "textes")),
    controle9: async () => benchTextes(await loadSets(["./textes-controle-9-en.mjs"], "textes")),
    textes10: async () => benchTextes(await loadSets(["./textes-10-fr.mjs", "./textes-10b-fr.mjs"], "textes")),
    controle10: async () => benchTextes(await loadSets(["./textes-controle-10-fr.mjs", "./textes-controle-10b-fr.mjs"], "textes")),
    textes11: async () => benchTextes(await loadSets(["./textes-11a-fr.mjs", "./textes-11b-fr.mjs", "./textes-11c-fr.mjs"], "textes")),
    controle11: async () => benchTextes(await loadSets(["./textes-controle-11a-fr.mjs", "./textes-controle-11b-fr.mjs"], "textes")),
    controle12: async () => benchTextes(await loadSets(["./textes-controle-12a-fr.mjs", "./textes-controle-12b-fr.mjs"], "textes")),
    textes13: async () => benchTextes(await loadSets(["./textes-13a-fr.mjs", "./textes-13b-fr.mjs", "./textes-13c-fr.mjs"], "textes")),
    controle13: async () => benchTextes(await loadSets(["./textes-controle-13-fr.mjs"], "textes")),
    bac13: async () => benchTextes(await loadSets(["accords", "conjugaison", "homophones", "orthographe", "participes"].map((famille) => `./bac-13-${famille}-fr.mjs`), "textes")),
    textes15: async () => benchTextes(await loadSets(["./textes-15a-fr.mjs", "./textes-15b-fr.mjs", "./textes-15c-fr.mjs", "./textes-15d-fr.mjs"], "textes")),
    controle15: async () => benchTextes(await loadSets(["./textes-controle-15a-fr.mjs", "./textes-controle-15b-fr.mjs"], "textes")),
    bac15: async () => benchTextes(await loadSets(["./bac-15-ponctuation-fr.mjs"], "textes")),
    bac14: async () => benchTextes(await loadSets(["orthographe", "corriges"].map((famille) => `./bac-14-${famille}-fr.mjs`), "textes")),
    traduction2: async () => benchTraduction(await loadSets(["./traduction-2-fr.mjs", "./traduction-2-en.mjs"], "phrases")),
    trcontrole2: async () => benchTraduction(await loadSets(["./traduction-controle-2-fr.mjs", "./traduction-controle-2-en.mjs"], "phrases")),
    traduction3: async () => benchTraduction(await loadSets(["./traduction-3-fr.mjs", "./traduction-3-en.mjs"], "phrases")),
    trcontrole3: async () => benchTraduction(await loadSets(["./traduction-controle-3-fr.mjs", "./traduction-controle-3-en.mjs"], "phrases")) };
// Séries du 06/11/2026, chargées à la demande (« --seul en » ou « --seul fr » pour une langue).
async function loadSets(files, key) {
    const only = args.includes("--seul") ? args[args.indexOf("--seul") + 1] : null;
    const lists = await Promise.all(files.filter((f) => !only || f.includes(`-${only}.mjs`)).map(async (f) => (await import(f))[key]));
    return lists.flat();
}
const baselineFile = here("baseline.json");
const baseline = fs.existsSync(baselineFile) ? JSON.parse(fs.readFileSync(baselineFile, "utf8")) : {};
let regressions = 0;
for (const name of suites) {
    log(`\n=== ${name}`);
    const start = performance.now();
    aria = createAria(nodePlatform);
    try {
        results[name] = await RUNNERS[name]();
        const ref = baseline[name];
        for (const [key, value] of Object.entries(results[name])) {
            const before = ref?.[key];
            if (before === undefined || before === value || !DIRECTION[key]) {
                continue;
            }
            const better = DIRECTION[key] === "more" ? value > before : value < before;
            log(`  ${better ? "MIEUX" : "MOINS BIEN"} : ${key} ${before} → ${value}`);
            regressions += better ? 0 : 1;
        }
        log(`  (${((performance.now() - start) / 1000).toFixed(1)} s)`);
    } finally {
        await aria.close();
    }
}

if (update && raw) {
    log("\n--brut : référence non mise à jour (le modèle seul ne sert qu'à comparer).");
} else if (update) {
    fs.writeFileSync(baselineFile, `${JSON.stringify({ ...baseline, ...results }, null, 4)}\n`);
    log("\nRéférence mise à jour (baseline.json).");
} else if (regressions) {
    log(`\n${regressions} recul(s) par rapport à la référence.`);
    process.exitCode = 1;
} else {
    log("\nAucun recul par rapport à la référence.");
}
