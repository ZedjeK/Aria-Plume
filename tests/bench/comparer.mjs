// Aria Plume — mesure un correcteur, le nôtre ou un autre, sur des séries de textes balisés (format
// de textes.mjs) : mêmes textes, même façon de compter (textes-eval.mjs), textes français seulement.
//
//     node tests/bench/comparer.mjs <plume|grammalecte|alertes.jsonl> <série.mjs> [<série.mjs> …] [--json sortie.json] [-v]
//
// plume         le moteur de ce dépôt, réglé comme dans serie.mjs
// grammalecte   Grammalecte seul : ses règles, son dictionnaire et ses suggestions d'orthographe, sans
//               rien d'Aria (ni règles, ni tri, ni classement, ni mots tolérés)
// alertes.jsonl un correcteur externe, passé avant : une ligne par texte fautif,
//               { "text": "…", "matches": [{ "start", "end", "kind", "suggestions": [], "rule" }] }
//               avec les positions de text.slice (unités UTF-16). Un texte absent du fichier arrête la
//               mesure : une ligne perdue ne doit pas passer pour un texte sans alerte.
//
// --json écrit les chiffres (jamais les textes) ; -v détaille les ratés et les fausses alertes.
// Ne pas utiliser -v sur une série de contrôle : ce détail ferait apprendre le contrôle.
//
// Rangement des remarques, le même pour tous (`kind`) :
//   orthographe   mot inconnu ou mal écrit
//   grammaire     accord, conjugaison, homophone, mot en trop ou manquant, majuscule fautive
//   typographie   espaces, ponctuation, virgules, guillemets, apostrophes, écriture des nombres et des unités
//   style         pléonasme, répétition, registre, lourdeur, tournure conseillée
// Grammalecte : comme dans extension/core/fr/worker.js, ses options typo, apos, esp, tab, nbsp, virg,
// poncfin, unit, num, liga et mapos sont de la typographie, ses pléonasmes du style, le reste de la
// grammaire. LanguageTool, Word… : leur outil de passage fait le même rangement et l'écrit en commentaire.
//
// Équité : une remarque de typographie ou de style hors d'une faute balisée n'est pas une fausse alerte
// et ne s'applique pas dans « un clic » ; sur une faute, elle compte comme les autres. C'est la règle
// d'evaluate(), la même pour Plume et pour un rival. Une remarque qui ne change que la forme des
// apostrophes ou des espaces (' → ’) est ôtée pour tous : la mesure tient ces formes pour égales, et
// posée sur « j'ai » elle ferait croire trouvée une faute que le correcteur n'a pas vue.
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createAria } from "../../extension/core/index.js";
import { nodePlatform } from "../../extension/core/platform/node.js";
import { createService } from "../../extension/core/service.js";
import { DEFAULTS } from "../../extension/core/shared/settings.js";
import { parse, evaluate, summarize, report, misses } from "./textes-eval.mjs";

const KINDS = new Set(["orthographe", "grammaire", "typographie", "style"]);

function usage(message) {
    console.error(`${message}\nUsage : node tests/bench/comparer.mjs <plume|grammalecte|alertes.jsonl> <série.mjs> [<série.mjs> …] [--json sortie.json] [-v]`);
    process.exit(2);
}

// --- Correcteurs : { check(text) → alertes, close() } ---

function openPlume() {
    const aria = createAria(nodePlatform);
    const settings = { ...DEFAULTS, repetitions: false };
    const service = createService({
        aria,
        getSettings: async (defaults) => Object.fromEntries(Object.keys(defaults).map((key) => [key, key in settings ? settings[key] : defaults[key]])),
        saveValues: async () => {},
    });
    return { check: async (text) => (await service.check({ text, lang: "fr" })).matches, close: () => aria.close() };
}

// Grammalecte dans un contexte isolé, avec ce qu'il attend d'un navigateur (mêmes fichiers, même ordre
// que worker.js, moins ceux d'Aria). Réglages d'origine, sauf « apos », coupé comme dans l'application.
function openGrammalecte() {
    const base = new URL("../../extension/engines/grammalecte/", import.meta.url);
    const quiet = () => {};
    const context = {
        console: { log: quiet, info: quiet, debug: quiet, warn: console.error, error: console.error },
        XMLHttpRequest: class {
            open(method, url) {
                this.url = url;
            }

            overrideMimeType() {}

            send() {
                this.responseText = fs.readFileSync(new URL(this.url), "utf8");
                this.status = 200;
            }
        },
    };
    context.self = context;
    vm.createContext(context);
    const files = ["graphspell/helpers.js", "graphspell/str_transform.js", "graphspell/char_player.js", "graphspell/lexgraph_fr.js",
        "graphspell/ibdawg.js", "graphspell/spellchecker.js", "text.js", "graphspell/tokenizer.js", "fr/conj.js", "fr/mfsp.js", "fr/phonet.js",
        "fr/cregex.js", "fr/gc_options.js", "fr/gc_functions.js", "fr/gc_rules.js", "fr/gc_rules_graph.js", "fr/gc_engine.js"];
    for (const file of files) {
        const url = new URL(file, base);
        vm.runInContext(fs.readFileSync(url, "utf8"), context, { filename: fileURLToPath(url) });
    }
    context.BASE = base.href;
    const { grammar, words, suggest } = vm.runInContext(`(() => {
        conj.init(helpers.loadFile(BASE + "fr/conj_data.json"));
        phonet.init(helpers.loadFile(BASE + "fr/phonet_data.json"));
        mfsp.init(helpers.loadFile(BASE + "fr/mfsp_data.json"));
        gc_engine.load("JavaScript", "aHSL", BASE + "graphspell/_dictionaries");
        gc_engine.setOption("apos", false);
        const speller = gc_engine.getSpellChecker();
        if (!speller || !speller.oMainDic) {
            throw new Error("Dictionnaire principal de Grammalecte non chargé");
        }
        return {
            grammar: (line) => gc_engine.parse(line, "FR", false, null, false),
            words: (line) => speller.parseParagraph(line),
            suggest: (word) => [...speller.suggest(word)].flat(),
        };
    })()`, context);
    const typography = new Set(["typo", "apos", "esp", "tab", "nbsp", "virg", "poncfin", "unit", "num", "liga", "mapos"]);
    const kindOf = (error) => (/^g\d__pleo_/.test(error.sRuleId) ? "style" : typography.has(error.sType) ? "typographie" : "grammaire");
    return {
        async check(text) {
            const matches = [];
            let offset = 0;
            for (const line of text.split("\n")) {
                for (const error of grammar(line)) {
                    matches.push({ start: offset + error.nStart, end: offset + error.nEnd, kind: kindOf(error), suggestions: [...(error.aSuggestions ?? [])], rule: error.sRuleId });
                }
                for (const token of words(line)) {
                    matches.push({ start: offset + token.nStart, end: offset + token.nEnd, kind: "orthographe", suggestions: suggest(token.sValue), rule: "spelling" });
                }
                offset += line.length + 1;
            }
            return matches;
        },
        close() {},
    };
}

function openFile(file) {
    const known = new Map();
    fs.readFileSync(file, "utf8").split(/\r?\n/).forEach((line, index) => {
        if (!line.trim()) {
            return;
        }
        const { text, matches } = JSON.parse(line);
        const valid = typeof text === "string" && Array.isArray(matches) && matches.every((m) => Number.isInteger(m.start) && Number.isInteger(m.end)
            && m.start >= 0 && m.start <= m.end && m.end <= text.length && KINDS.has(m.kind) && Array.isArray(m.suggestions));
        if (!valid) {
            throw new Error(`${file}, ligne ${index + 1} : alerte mal formée (positions, kind ou suggestions)`);
        }
        known.set(text, matches);
    });
    return {
        async check(text) {
            if (!known.has(text)) {
                throw new Error(`Texte absent de ${file} : relance le correcteur sur cette série (« ${text.slice(0, 60)}… »)`);
            }
            return known.get(text);
        },
        close() {},
    };
}

// --- Mesure ---

const plain = (text) => text.replace(/’/g, "'").replace(/[\u00a0\u202f]/g, " ");
const changesNothing = (text, match) => match.suggestions.length > 0
    && match.suggestions.every((suggestion) => plain(suggestion) === plain(text.slice(match.start, match.end)));

function figures(results) {
    const { total, byCat, byLang } = summarize(results);
    const correct = results.filter((result) => result.genre === "juste");
    const faulty = results.filter((result) => result.genre !== "juste");
    const oneClick = (list) => list.filter((result) => result.oneClick).length;
    return {
        textes: total.texts,
        fautes: total.zones,
        trouvees: total.found,
        bonMotPropose: total.fixed,
        bonMotEnTete: total.first,
        fausses: total.falseAlerts,
        faussesOrthographe: results.flatMap((result) => result.falseAlerts).filter((match) => match.kind === "orthographe").length,
        toutJustes: total.oneClick,
        fautifs: { textes: faulty.length, toutJustes: oneClick(faulty) },
        justes: { textes: correct.length, fausses: correct.reduce((sum, result) => sum + result.falseAlerts.length, 0), touches: correct.filter((result) => result.falseAlerts.length).length, toutJustes: oneClick(correct) },
        autresRemarques: results.reduce((sum, result) => sum + result.outsideRemarks.length, 0),
        parCategorie: byCat,
        resume: { total, byCat, byLang },
    };
}

const args = process.argv.slice(2);
const verbose = args.includes("-v");
const jsonAt = args.indexOf("--json");
const output = jsonAt === -1 ? null : args[jsonAt + 1];
if (jsonAt !== -1 && (!output || output.startsWith("-"))) {
    usage("Il manque le fichier de sortie après --json.");
}
const [name, ...files] = args.filter((arg, index) => !arg.startsWith("-") && (jsonAt === -1 || index !== jsonAt + 1));
if (!name || !files.length) {
    usage("Il faut un correcteur et au moins une série.");
}
if (name !== "plume" && name !== "grammalecte" && !fs.existsSync(name)) {
    usage(`Correcteur inconnu, ou fichier d'alertes introuvable : ${name}`);
}

const checker = name === "plume" ? openPlume() : name === "grammalecte" ? openGrammalecte() : openFile(name);
const all = [];
const perFile = {};
try {
    for (const file of files) {
        const { textes } = await import(pathToFileURL(path.resolve(file)).href);
        const results = [];
        for (const item of textes.filter((text) => text.lang === "fr")) {
            const parsed = parse(item.text);
            const matches = (await checker.check(parsed.wrong)).filter((match) => !changesNothing(parsed.wrong, match));
            const genre = item.genre ?? (parsed.zones.length ? "faute" : "juste");
            const result = { ...evaluate(parsed, matches), lang: "fr", genre, wrong: parsed.wrong };
            results.push(result);
            const lines = verbose ? misses(result) : [];
            if (lines.length) {
                console.log(`  ${parsed.wrong.replace(/\n/g, " / ")}`);
                lines.forEach((line) => console.log(line));
            }
        }
        all.push(...results);
        perFile[path.basename(file)] = figures(results);
    }
} finally {
    await checker.close();
}

const total = figures(all);
const label = name === "plume" || name === "grammalecte" ? name : path.basename(name);
console.log(`${label} — ${files.map((file) => path.basename(file)).join(", ")}`);
console.log(report(total.resume));
console.log(`  textes fautifs entièrement justes après correction ${total.fautifs.toutJustes}/${total.fautifs.textes}`);
console.log(`  fausses alertes : orthographe ${total.faussesOrthographe}, grammaire ${total.fausses - total.faussesOrthographe}`);
console.log(`  textes justes : ${total.justes.fausses} fausses alertes sur ${total.justes.textes} textes, ${total.justes.touches} textes touchés`);
console.log(`  remarques de typographie ou de style hors faute, non comptées : ${total.autresRemarques}`);
if (output) {
    const strip = ({ resume, ...rest }) => rest;
    const data = { correcteur: label, total: strip(total), series: Object.fromEntries(Object.entries(perFile).map(([file, value]) => [file, strip(value)])) };
    fs.writeFileSync(output, `${JSON.stringify(data, null, 2)}\n`);
}
