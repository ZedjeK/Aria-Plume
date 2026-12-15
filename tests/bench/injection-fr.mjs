// Aria Plume — banc génératif de la campagne 12 : des fautes injectées dans des phrases justes de Tatoeba.
// Chaque texte porte une seule faute, d'un type connu (« hom:a>à », « pp:être-accord »…), balisée comme
// dans les séries écrites à la main ({{fautif=>juste|cat}}). Le mot injecté existe dans le dictionnaire de
// Grammalecte : la faute est de grammaire, pas d'orthographe. Une part de phrases restent justes.
//
//     node tests/bench/injection-fr.mjs <fra_sentences.tsv> <sortie.mjs> [options]
//
//   --decalages 1,2,3,4   dixièmes de Tatoeba utilisés (rang de la phrase modulo 10) ; 0 et 5 servent à
//                         juger les fausses alertes, 7 à la validation : ne pas les mélanger au travail
//   --par-type 150        nombre de textes au plus par type de faute
//   --justes 0.15         part de textes justes en plus des textes fautifs
//   --graine 2026         même graine, mêmes textes
//   --exclure a.jsonl,…   sorties de tatoeba.mjs : les phrases que le moteur signale déjà sont écartées
//
// La sortie est une série au format de textes.mjs, à mesurer avec serie.mjs (-v pour le détail, --par-type
// pour le résultat par type). Les phrases de Tatoeba (https://tatoeba.org, licence CC BY 2.0 FR) ne sont
// pas dans le dépôt : la série produite non plus.
import fs from "node:fs";
import { createAria } from "../../extension/core/index.js";
import { nodePlatform } from "../../extension/core/platform/node.js";

// --- Arguments ---
const args = process.argv.slice(2);
const option = (name, fallback) => {
    const at = args.indexOf(`--${name}`);
    return at > -1 && args[at + 1] !== undefined ? args[at + 1] : fallback;
};
const [tsv, out] = args.filter((arg, k) => !arg.startsWith("--") && !args[k - 1]?.startsWith("--"));
if (!tsv || !out) {
    console.error("Usage : node tests/bench/injection-fr.mjs <fra_sentences.tsv> <sortie.mjs> [--decalages 1,2,3,4] [--par-type 150] [--justes 0.15] [--graine 2026] [--exclure a.jsonl,b.jsonl]");
    process.exit(2);
}
const offsets = new Set(option("decalages", "1,2,3,4").split(",").map(Number));
const perType = Math.max(1, Number(option("par-type", 150)) || 150);
const justShare = Math.max(0, Number(option("justes", 0.15)) || 0);
const seed = Number(option("graine", 2026)) || 2026;
const excluded = new Set();
for (const file of option("exclure", "").split(",").filter(Boolean)) {
    for (const line of fs.readFileSync(file, "utf8").split("\n").filter(Boolean)) {
        excluded.add(JSON.parse(line).id);
    }
}

// --- Hasard reproductible (mulberry32) ---
let state = seed | 0;
const random = () => {
    state = (state + 0x6D2B79F5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const shuffle = (list) => {
    for (let k = list.length - 1; k > 0; k--) {
        const n = Math.floor(random() * (k + 1));
        [list[k], list[n]] = [list[n], list[k]];
    }
    return list;
};

// --- Moteur : morphologie et conjugaison, gardées en cache ---
const aria = createAria(nodePlatform);
const morphCache = new Map();
async function loadMorph(words) {
    const missing = [...new Set(words.filter((w) => !morphCache.has(w)))];
    for (let k = 0; k < missing.length; k += 500) {
        const chunk = missing.slice(k, k + 500);
        const result = await aria.morphFr(chunk);
        chunk.forEach((word, n) => morphCache.set(word, result?.[n]?.morph ?? []));
    }
}
const morph = (word) => morphCache.get(word) ?? [];
const has = (word, re) => morph(word).some((m) => re.test(m));
const lemmas = (word, re) => [...new Set(morph(word).filter((m) => re.test(m)).map((m) => m.slice(1, m.indexOf("/"))))];
const conjCache = new Map();
async function conjugation(lemma) {
    if (!conjCache.has(lemma)) {
        const table = await aria.conjugate({ verb: lemma });
        conjCache.set(lemma, table?.found ? table : null);
    }
    return conjCache.get(lemma);
}
// Temps de Grammalecte → (mode, temps) de la table de conjugaison.
const TENSES = { Ip: ["Indicatif", "Présent"], Iq: ["Indicatif", "Imparfait"], If: ["Indicatif", "Futur"], Is: ["Indicatif", "Passé simple"], K: ["Conditionnel", "Présent"], Sp: ["Subjonctif", "Présent"] };
const PERSONS = ["1s", "2s", "3s", "1p", "2p", "3p"];
// Forme écrite d'un verbe à un temps et une personne, sans le pronom (« ils partent » → « partent »).
async function formOf(lemma, tense, person) {
    const table = await conjugation(lemma);
    const [moodName, tenseName] = TENSES[tense] ?? [];
    const forms = table?.moods?.find((m) => m.name === moodName)?.tenses?.find((t) => t.name === tenseName)?.forms;
    const form = forms?.[PERSONS.indexOf(person)];
    return form ? form.replace(/^(?:que |qu['’])?(?:je |j['’]|tu |il |nous |vous |ils )/, "").trim() : null;
}

// --- Découpage en mots (élisions à part, comme homophones.js) ---
const TOKEN = /(?:jusqu|lorsqu|puisqu|quoiqu|qu|[cdjlmnst])['’](?=\p{L})|[\p{L}\p{N}]+(?:-[\p{L}\p{N}]+)*|\S/giu;
const tokenize = (text) => [...text.matchAll(TOKEN)].map((m) => ({ text: m[0], lower: m[0].toLowerCase().replace("’", "'"), start: m.index, end: m.index + m[0].length, word: /^[\p{L}]/u.test(m[0]) }));

const DET_PLUR = new Set(["les", "des", "ces", "mes", "tes", "ses", "nos", "vos", "leurs", "plusieurs", "quelques", "aux"]);
const DET_FEM = new Set(["la", "une", "cette", "ma", "ta", "sa"]);
const DET_SING = new Set(["le", "la", "un", "une", "ce", "cet", "cette", "mon", "ton", "son", "ma", "ta", "sa", "notre", "votre", "leur"]);
const SUBJECTS = { "je": "1s", "j'": "1s", "tu": "2s", "il": "3s", "elle": "3s", "on": "3s", "nous": "1p", "vous": "2p", "ils": "3p", "elles": "3p" };
// Autres personnes essayées, dans l'ordre, pour une faute de personne après un pronom sujet.
const OTHER_PERSONS = { "1s": ["2s", "3s"], "2s": ["3s", "1s"], "3s": ["1s", "2s", "3p"], "1p": ["3p", "2p"], "2p": ["3p", "1p"], "3p": ["3s", "1p"] };
const CLAUSE_START = new Set(["et", "mais", "ou", "donc", "car", "puis", "alors", "que", "qu'", "quand", "si", "comme", "lorsque", "lorsqu'", "puisque", "puisqu'", "parce"]);
const ETRE = new Set(["suis", "es", "est", "sommes", "êtes", "sont", "étais", "était", "étions", "étiez", "étaient", "serai", "seras", "sera", "serons", "serez", "seront", "serais", "serait", "serions", "seriez", "seraient", "sois", "soit", "soyons", "soyez", "soient", "fus", "fut", "furent", "été"]);
const AVOIR = new Set(["ai", "as", "a", "avons", "avez", "ont", "avais", "avait", "avions", "aviez", "avaient", "aurai", "auras", "aura", "aurons", "aurez", "auront", "aurais", "aurait", "aurions", "auriez", "auraient", "eu"]);
const INFINITIVE_BEFORE = new Set(["pour", "de", "d'", "à", "sans", "veux", "veut", "voulons", "voulez", "veulent", "peux", "peut", "pouvons", "pouvez", "peuvent", "dois", "doit", "devons", "devez", "doivent", "vais", "vas", "va", "allons", "allez", "vont", "faut", "sais", "sait", "savons", "savez", "savent", "aime", "aimes", "aimons", "aimez", "aiment", "préfère", "préfères", "préfèrent", "voudrais", "voudrait", "pourrais", "pourrait", "devrais", "devrait"]);
const SUBJUNCTIVE_AFTER = ["il faut que", "faut que", "pour que", "bien que", "avant que", "à moins que", "sans que", "veux que", "voudrais que", "souhaite que", "afin que", "quoique"];

// Début de proposition : début de phrase, ponctuation ou conjonction juste avant.
const atClauseStart = (tokens, k) => k === 0 || !tokens[k - 1].word || CLAUSE_START.has(tokens[k - 1].lower);
const capitalize = (original, replacement) => (/^\p{Lu}/u.test(original) ? replacement[0].toUpperCase() + replacement.slice(1) : replacement);
const strip = (word, ends) => ends.filter((e) => word.endsWith(e) && word.length > e.length + 1).map((e) => word.slice(0, -e.length));

// Échanges d'homophones : [mot, remplacement, condition sur (tokens, k)].
const HOMOPHONES = [
    ["a", "à", (t, k) => has(t[k].lower, /^>avoir\/.*:3s/)],
    // « À » en majuscule écrit « A » : accent sur une capitale, pas une faute nette.
    ["à", "a", (t, k) => t[k].text !== "À"],
    ["et", "est", () => true],
    ["est", "et", (t, k) => has(t[k].lower, /^>être\//)],
    ["son", "sont", (t, k) => t[k + 1]?.word],
    ["sont", "son", () => true],
    ["on", "ont", (t, k) => t[k + 1]?.word],
    ["ont", "on", () => true],
    ["ou", "où", () => true],
    ["où", "ou", () => true],
    ["peu", "peut", () => true],
    ["peut", "peu", () => true],
    ["sa", "ça", (t, k) => t[k + 1]?.word],
    ["ça", "sa", () => true],
    ["ce", "se", () => true],
    ["se", "ce", () => true],
    ["la", "là", (t, k) => t[k + 1]?.word],
    ["là", "la", () => true],
    ["mais", "mes", () => true],
    ["mes", "mais", () => true],
    ["quand", "quant", () => true],
    ["quant", "quand", () => true],
    ["sans", "s'en", (t, k) => t[k + 1]?.word],
    ["leur", "leurs", (t, k) => t[k + 1]?.word && (has(t[k + 1].lower, /:V/) || has(t[k + 1].lower, /:N.*:s/)) && !has(t[k + 1].lower, /:N.*:[ip]/)],
    ["leurs", "leur", (t, k) => t[k + 1]?.word && has(t[k + 1].lower, /:N.*:p/) && !has(t[k + 1].lower, /:N.*:[is]/)],
    ["tous", "tout", (t, k) => ["les", "ces", "mes", "tes", "ses", "nos", "vos", "leurs"].includes(t[k + 1]?.lower)],
    ["tout", "tous", (t, k) => ["le", "la", "l'", "ce", "cet", "cette", "mon", "ton", "son", "ma", "ta", "sa", "un", "une"].includes(t[k + 1]?.lower)],
];

// Candidats d'une phrase : { type, cat, i, j, wrong } (i..j : mots remplacés, wrong : texte fautif).
async function candidates(tokens) {
    const found = [];
    const add = (type, cat, i, j, wrong) => found.push({ type, cat, i, j, wrong });
    for (let k = 0; k < tokens.length; k++) {
        const tok = tokens[k];
        if (!tok.word) {
            continue;
        }
        const lower = tok.lower;
        const next = tokens[k + 1];
        const prev = tokens[k - 1];

        // Homophones.
        for (const [from, to, when] of HOMOPHONES) {
            if (lower === from && when(tokens, k)) {
                add(`hom:${from}>${to}`, "hom", k, k, capitalize(tok.text, to));
            }
        }
        if ((lower === "c'" || lower === "s'") && ["est", "était"].includes(next?.lower) && next.start === tok.end) {
            const to = lower === "c'" ? "s" : "c";
            add(`hom:${lower}${next.lower}>${to}'${next.lower}`, "hom", k, k + 1, capitalize(tok.text, to) + tok.text.slice(1) + next.text);
        }
        if (lower === "s'" && next?.lower === "en" && next.start === tok.end) {
            add("hom:s'en>sans", "hom", k, k + 1, capitalize(tok.text, "sans"));
        }

        // Accords dans le groupe nominal : nom pluriel → singulier après un déterminant pluriel.
        if (DET_PLUR.has(prev?.lower) && /^\p{Ll}/u.test(tok.text) && has(lower, /:N.*:p/) && !has(lower, /:N.*:[is]/)) {
            for (const sing of strip(lower, ["s", "x"])) {
                if (lemmas(lower, /:N/).some((l) => lemmas(sing, /:N.*:[si]/).includes(l))) {
                    add("acc:nom-pluriel", "acc", k, k, sing);
                    break;
                }
            }
        }
        // Adjectif pluriel juste après un nom pluriel lui-même après un déterminant pluriel → singulier.
        if (k >= 2 && DET_PLUR.has(tokens[k - 2].lower) && has(prev.lower, /:N.*:p/) && has(lower, /:A.*:p/) && !has(lower, /:A.*:[is]/)) {
            for (const sing of strip(lower, ["s", "x"])) {
                if (lemmas(lower, /:A/).some((l) => lemmas(sing, /:A.*:[si]/).includes(l))) {
                    add("acc:adjectif-pluriel", "acc", k, k, sing);
                    break;
                }
            }
        }
        // Adjectif féminin avec un nom féminin → masculin (« une petite maison » → « une petit maison »).
        if (has(lower, /:A.*:f:s/) && !has(lower, /:A.*:[me]/)) {
            const nounAfter = DET_FEM.has(prev?.lower) && has(next?.lower ?? "", /:N.*:f/) && !has(next?.lower ?? "", /:N.*:m/);
            const nounBefore = k >= 2 && DET_FEM.has(tokens[k - 2].lower) && has(prev.lower, /:N.*:f/) && !has(prev.lower, /:N.*:m/);
            if (nounAfter || nounBefore) {
                const masc = lemmas(lower, /:A.*:f:s/).find((l) => l !== lower && has(l, /:A.*:m/));
                if (masc) {
                    add("acc:adjectif-genre", "acc", k, k, capitalize(tok.text, masc));
                }
            }
        }
        // Accord sujet-verbe avec un sujet nominal : « Les enfants jouent » → « Les enfants joue ».
        if (k >= 2 && atClauseStart(tokens, k - 2) && /^\p{Ll}/u.test(prev.text)) {
            const plural = DET_PLUR.has(tokens[k - 2].lower) && has(prev.lower, /:N.*:p/) && !has(prev.lower, /:N.*:[is]/);
            const singular = DET_SING.has(tokens[k - 2].lower) && has(prev.lower, /:N.*:s/) && !has(prev.lower, /:N.*:[ip]/);
            for (const m of morph(lower)) {
                const v = m.match(/^>([^/]+)\/:V[^/]*?:(Ip|Iq|If|K):(3[sp])/);
                if (!v || (plural && v[3] !== "3p") || (singular && v[3] !== "3s") || (!plural && !singular)) {
                    continue;
                }
                const other = await formOf(v[1], v[2], v[3] === "3p" ? "3s" : "3p");
                if (other && other !== lower && !has(other, new RegExp(`:${v[2]}:.*${v[3]}`))) {
                    add("acc:sujet-nom-verbe", "acc", k, k, other);
                    break;
                }
            }
        }

        // Participe passé accordé après « être » → forme du masculin singulier. Pas avec je, tu, on, nous ou
        // vous : le genre de la personne qui parle n'est pas connu (« j'ai été invitée » : invité est juste aussi).
        const personal = tokens.slice(Math.max(0, k - 5), k - 1).some((t) => ["je", "j'", "tu", "on", "nous", "vous", "me", "m'", "te", "t'"].includes(t.lower) || /-(?:je|tu|on|nous|vous)$/.test(t.lower));
        if (ETRE.has(prev?.lower) && !personal && has(lower, /:Q.*:(?:f|p)/) && !has(lower, /:Q.*:m:s/)) {
            for (const lemma of lemmas(lower, /:Q/)) {
                const table = await conjugation(lemma);
                const base = table?.pastParticiples?.[0];
                if (base && base !== lower) {
                    add("pp:être-accord-retiré", "pp", k, k, base);
                    break;
                }
            }
        }
        // Participe accordé juste après « avoir » : l'accord vient d'un complément placé avant (« la lettre que
        // j'ai écrite », « je les ai vues ») ; le retirer fait une faute. Seulement quand ce complément est sûrement
        // féminin ou pluriel : « les », « nous », ou un relatif « que » sans autre pronom. Avec l', la, me, te ou vous,
        // le genre de la personne n'est pas connu (« je l'ai vue » : vu est juste aussi).
        const clitics = [];
        for (let n = k - 2; n >= 0 && ["les", "la", "le", "l'", "me", "m'", "te", "t'", "nous", "vous", "se", "s'", "lui", "leur", "y", "en"].includes(tokens[n].lower); n--) {
            clitics.push(tokens[n].lower);
        }
        const objectClitic = clitics.some((c) => ["les", "la", "le", "l'", "me", "m'", "te", "t'", "nous", "vous"].includes(c));
        const unsure = clitics.some((c) => ["la", "le", "l'", "me", "m'", "te", "t'", "vous", "se", "s'"].includes(c));
        const sureObject = clitics.includes("les") || (clitics.includes("nous") && !unsure) || (!objectClitic && tokens.slice(0, k).some((t) => ["que", "qu'"].includes(t.lower)));
        if (AVOIR.has(prev?.lower) && sureObject && has(lower, /:Q.*:(?:f|p)/) && !has(lower, /:Q.*:m:s/)) {
            for (const lemma of lemmas(lower, /:Q/)) {
                const base = (await conjugation(lemma))?.pastParticiples?.[0];
                if (base && base !== lower) {
                    add("pp:avoir-accord-retiré", "pp", k, k, base);
                    break;
                }
            }
        }
        // Verbe pronominal dont le participe ne s'accorde pas (complément après, ou complément indirect :
        // « elle s'est lavé les mains », « ils se sont succédé ») : accord ajouté à tort.
        if (k >= 2 && ["se", "s'"].includes(tokens[k - 2].lower) && ETRE.has(prev.lower) && has(lower, /:Q.*:m:s/) && !has(lower, /:Q.*:[fp]/)) {
            for (const lemma of lemmas(lower, /:Q/)) {
                const forms = (await conjugation(lemma))?.pastParticiples ?? [];
                const plural = ["sont", "étaient", "seront", "seraient", "soient", "furent"].includes(prev.lower);
                const form = [forms[plural ? 2 : 1], ...forms].find((f) => f && f !== lower);
                if (forms[0] === lower && form) {
                    add("pp:pronominal-accord-ajouté", "pp", k, k, form);
                    break;
                }
            }
        }
        // Genre du déterminant (« la maison » → « le maison ») : nom d'un seul genre, qui n'est pas aussi un verbe
        // (« il la ferme »), commençant par une consonne (sinon l'élision change tout).
        const SWAP_GENDER = { "la": "le", "le": "la", "une": "un", "un": "une" };
        if (SWAP_GENDER[lower] && next?.word && /^[b-df-hj-np-tv-zç]/i.test(next.lower) && !/^h/i.test(next.lower)) {
            const wanted = ["la", "une"].includes(lower) ? "f" : "m";
            const other = wanted === "f" ? "m" : "f";
            if (has(next.lower, new RegExp(`:N.*:${wanted}`)) && !has(next.lower, new RegExp(`:N.*:(?:${other}|e)`)) && !has(next.lower, /:V/)) {
                add("acc:déterminant-genre", "acc", k, k, capitalize(tok.text, SWAP_GENDER[lower]));
            }
        }
        // Participe après « avoir », sans complément d'objet avant : accord ajouté à tort.
        const subject = SUBJECTS[tokens[k - 2]?.lower];
        if (AVOIR.has(prev?.lower) && subject && atClauseStart(tokens, k - 2) && !tokens.slice(0, k).some((t) => ["que", "qu'"].includes(t.lower)) && has(lower, /:Q.*:m:s/) && lower !== "été" && lower !== "eu") {
            for (const lemma of lemmas(lower, /:Q/)) {
                const forms = (await conjugation(lemma))?.pastParticiples ?? [];
                const wanted = { "elle": 1, "elles": 3, "ils": 2, "nous": 2, "vous": 2 }[tokens[k - 2].lower] ?? 2;
                const form = [forms[wanted], ...forms].find((f) => f && f !== lower);
                if (forms[0] === lower && form) {
                    add("pp:avoir-accord-ajouté", "pp", k, k, form);
                    break;
                }
            }
        }

        // Infinitif en -er après une préposition ou un verbe → -é ou -ez.
        if (INFINITIVE_BEFORE.has(prev?.lower) && lower.endsWith("er") && has(lower, /:Y/) && lemmas(lower, /:Y/).includes(lower)) {
            const ending = random() < 0.7 ? "é" : "ez";
            add(`conj:infinitif>${ending}`, "conj", k, k, lower.slice(0, -2) + ending);
        }
        // Participe en -é après « avoir » ou « être » → -er.
        if ((AVOIR.has(prev?.lower) || ETRE.has(prev?.lower)) && lower.endsWith("é") && has(lower, /:Q.*:m:s/) && lemmas(lower, /:Q/).some((l) => l.endsWith("er"))) {
            add("conj:participe>er", "conj", k, k, lower.slice(0, -1) + "er");
        }
        // « vous » + présent en -ez → -é.
        if (prev?.lower === "vous" && atClauseStart(tokens, k - 1) && lower.endsWith("ez") && has(lower, /:V1.*:Ip:.*2p/)) {
            add("conj:vous-ez>é", "conj", k, k, lower.slice(0, -2) + "é");
        }
        // Faute de personne après un pronom sujet (« je mangeait », « tu prend »).
        const person = SUBJECTS[prev?.lower];
        if (person && atClauseStart(tokens, k - 1) && /^\p{Ll}/u.test(tok.text)) {
            for (const m of morph(lower)) {
                const v = m.match(/^>([^/]+)\/:V[^/]*?:(Ip|Iq|If|K)(?::[A-Za-z]+)*:([123][sp])/);
                if (!v || !m.includes(`:${person}`)) {
                    continue;
                }
                let done = false;
                for (const other of OTHER_PERSONS[person]) {
                    const form = await formOf(v[1], v[2], other);
                    if (form && form !== lower && !has(form, new RegExp(`:${v[2]}(?::[A-Za-z]+)*:${person}`))) {
                        add(`conj:personne-${v[2]}`, "conj", k, k, form);
                        done = true;
                        break;
                    }
                }
                if (done) {
                    break;
                }
            }
        }
        // Participe après « avoir » écrit comme le verbe conjugué (« il a finit », « elle a prit »).
        if (AVOIR.has(prev?.lower) && has(lower, /:Q.*:m:s/) && !/[ts]$/.test(lower)) {
            for (const lemma of lemmas(lower, /:Q/)) {
                const forms = [await formOf(lemma, "Ip", "3s"), await formOf(lemma, "Is", "3s")];
                const form = forms.find((f) => f && f !== lower && /t$/.test(f) && f.startsWith(lower.slice(0, Math.max(2, lower.length - 2))));
                if (form) {
                    add("conj:participe>t", "conj", k, k, form);
                    break;
                }
            }
        }
        // Subjonctif attendu → indicatif (« il faut que tu viennes » → « tu viens »).
        if (person && k >= 2) {
            const before = tokens.slice(Math.max(0, k - 5), k - 1).map((t) => t.lower).join(" ").replace(/qu' /g, "qu'");
            if (SUBJUNCTIVE_AFTER.some((s) => before.endsWith(s.replace("que", "")) || before.endsWith(s))) {
                for (const lemma of lemmas(lower, new RegExp(`:Sp(?::[A-Za-z]+)*:${person}`))) {
                    const form = await formOf(lemma, "Ip", person);
                    if (form && form !== lower) {
                        add("conj:subjonctif>indicatif", "conj", k, k, form);
                        break;
                    }
                }
            }
        }
    }
    return found;
}

// --- Phrases retenues ---
const sentences = [];
const lines = fs.readFileSync(tsv, "utf8").split("\n");
for (let i = 0; i < lines.length; i++) {
    if (!offsets.has(i % 10)) {
        continue;
    }
    const [id, , raw] = lines[i].replace(/\r$/, "").split("\t");
    const text = raw?.trim();
    if (!text || excluded.has(id) || /[{}\d]/.test(text) || text.length < 15 || text.length > 200) {
        continue;
    }
    sentences.push({ id, text });
}
shuffle(sentences);

const counts = new Map();
const chosen = [];
const used = new Set();
const t0 = Date.now();
let scanned = 0;
for (const sentence of sentences) {
    scanned++;
    const tokens = tokenize(sentence.text);
    if (tokens.filter((t) => t.word).length < 4) {
        continue;
    }
    await loadMorph(tokens.filter((t) => t.word).map((t) => t.lower));
    const list = (await candidates(tokens)).filter((c) => (counts.get(c.type) ?? 0) < perType);
    if (!list.length) {
        continue;
    }
    // Le type le moins servi d'abord, pour garder de la variété.
    const least = Math.min(...list.map((c) => counts.get(c.type) ?? 0));
    const pool = list.filter((c) => (counts.get(c.type) ?? 0) === least);
    const pick = pool[Math.floor(random() * pool.length)];
    const right = sentence.text.slice(tokens[pick.i].start, tokens[pick.j].end);
    if (pick.wrong === right) {
        continue;
    }
    const text = `${sentence.text.slice(0, tokens[pick.i].start)}{{${pick.wrong}=>${right}|${pick.cat}}}${sentence.text.slice(tokens[pick.j].end)}`;
    chosen.push({ lang: "fr", genre: "faute", type: pick.type, id: sentence.id, text });
    used.add(sentence.id);
    counts.set(pick.type, (counts.get(pick.type) ?? 0) + 1);
    if (scanned % 5000 === 0) {
        process.stderr.write(`${scanned} phrases lues, ${chosen.length} textes, ${((Date.now() - t0) / 1000).toFixed(0)} s\n`);
    }
}
const justCount = Math.round(chosen.length * justShare);
const justes = sentences.filter((s) => !used.has(s.id)).slice(0, justCount).map((s) => ({ lang: "fr", genre: "juste", type: "juste", id: s.id, text: s.text }));
const all = shuffle([...chosen, ...justes]);

const header = [
    `// Banc génératif « injection » (campagne 12) : produit par tests/bench/injection-fr.mjs, graine ${seed},`,
    `// dixièmes ${[...offsets].join(",")} de Tatoeba, ${perType} textes au plus par type. Phrases de Tatoeba`,
    "// (https://tatoeba.org, licence CC BY 2.0 FR), une faute injectée par texte fautif.",
    "export const textes = [",
];
fs.writeFileSync(out, [...header, ...all.map((t) => `    ${JSON.stringify(t)},`), "];", ""].join("\n"));
console.log(`${chosen.length} textes fautifs, ${justes.length} justes, ${counts.size} types (${scanned} phrases lues sur ${sentences.length})`);
for (const [type, n] of [...counts].sort()) {
    console.log(`  ${type.padEnd(28)} ${n}`);
}
await aria.close();
process.exit(0);
