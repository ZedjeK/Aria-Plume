// Aria Plume — worker français (Grammalecte 2.3, fichiers d'origine non modifiés)
"use strict";

const BASE = new URL("../../engines/grammalecte/", self.location).href;

importScripts(...[
    "graphspell/helpers.js",
    "graphspell/str_transform.js",
    "graphspell/char_player.js",
    "graphspell/lexgraph_fr.js",
    "graphspell/ibdawg.js",
    "graphspell/spellchecker.js",
    "text.js",
    "graphspell/tokenizer.js",
    "fr/conj.js",
    "fr/mfsp.js",
    "fr/phonet.js",
    "fr/cregex.js",
    "fr/gc_options.js",
    "fr/gc_functions.js",
    "fr/gc_rules.js",
    "fr/gc_rules_graph.js",
    "fr/gc_engine.js",
].map((file) => BASE + file));
importScripts(new URL("homophones.js", self.location).href);
// Familles de règles d'Aria, une par fichier : chacune s'inscrit auprès de Homophones avant create().
importScripts(...["accords", "conjugaison", "homophones", "participes", "precision", "typographie"].map((famille) => new URL(`familles/${famille}.js`, self.location).href));
importScripts(new URL("register.js", self.location).href);
importScripts(new URL("proches.js", self.location).href);
importScripts(new URL("../shared/frequences-data.js", self.location).href, new URL("../shared/frequences.js", self.location).href);
// Poids de la fréquence d'usage dans le classement des suggestions : à coût de frappe proche, le
// mot courant passe devant le mot rare (« encire » → encore avant encre, « fesait » → faisait).
const FREQUENCY_WEIGHT = 1.2;
const commonness = (word) => (self.AriaFrequences?.ready ? self.AriaFrequences.commonness(word) : 0.5);

const MAX_SUGGESTIONS = 5;
let spellChecker = null;
let homophones = null;
let register = null;
let proches = null;

function init() {
    const start = performance.now();
    conj.init(helpers.loadFile(BASE + "fr/conj_data.json"));
    phonet.init(helpers.loadFile(BASE + "fr/phonet_data.json"));
    mfsp.init(helpers.loadFile(BASE + "fr/mfsp_data.json"));
    gc_engine.load("JavaScript", "aHSL", BASE + "graphspell/_dictionaries");
    spellChecker = gc_engine.getSpellChecker();
    if (!spellChecker || !spellChecker.oMainDic) {
        throw new Error("Dictionnaire principal de Grammalecte non chargé");
    }
    homophones = Homophones.create((word) => spellChecker.getMorph(word));
    proches = Proches.create(spellChecker.oMainDic);
    register = Register.create({ getMorph: (word) => spellChecker.getMorph(word), getConj: (verb, tense, who) => conj.getConj(verb, tense, who), getFemForm: (word, plural) => mfsp.getFemForm(word, plural) });
    // Apostrophe droite ' acceptée : pas de « l'homme » → « l’homme ».
    gc_engine.setOption("apos", false);
    return { ms: performance.now() - start };
}

// --- Suggestions d'orthographe ---
// Grammalecte rate certaines fautes de frappe simples (« chente » → « chante »).
// On ajoute donc les mots du dictionnaire à une seule modification de distance,
// classés selon la probabilité de la faute de frappe, avant ses propres suggestions.

const LETTERS = [..."abcdefghijklmnopqrstuvwxyzàâäçéèêëîïôöùûüÿœæ-'"];
const VOWELS = new Set([..."aeiouyàâäéèêëîïôöùûüÿœæ"]);
const ACCENT_BASE = { à: "a", â: "a", ä: "a", ç: "c", é: "e", è: "e", ê: "e", ë: "e", î: "i", ï: "i", ô: "o", ö: "o", ù: "u", û: "u", ü: "u", ÿ: "y" };
const AZERTY_ROWS = ["azertyuiop", "qsdfghjklm", "wxcvbn"];
const MAX_EDIT_CANDIDATES_WORDS = 30;
let editCandidatesBudget = 0;

const stripAccent = (c) => ACCENT_BASE[c] ?? c;

function keyboardNeighbours(a, b) {
    for (let row = 0; row < AZERTY_ROWS.length; row++) {
        const col = AZERTY_ROWS[row].indexOf(a);
        if (col === -1) {
            continue;
        }
        for (let r = row - 1; r <= row + 1; r++) {
            const line = AZERTY_ROWS[r];
            if (line && [col - 1, col, col + 1].some((c) => line[c] === b)) {
                return true;
            }
        }
    }
    return false;
}

// Lettres qui se prononcent pareil : fautes d'oreille plutôt que de clavier (« manje » → mange).
const SAME_SOUND = new Set(["gj", "jg", "cs", "sc", "sz", "zs", "ck", "kc", "kq", "qk", "iy", "yi"]);

function substitutionCost(a, b) {
    if (stripAccent(a) === stripAccent(b)) {
        return 0.5;  // accent oublié ou en trop
    }
    if (SAME_SOUND.has(a + b)) {
        return 0.6;
    }
    if (VOWELS.has(a) && VOWELS.has(b)) {
        return 0.8;
    }
    // Une lettre accentuée a été tapée exprès : la remplacer par une autre lettre est peu probable
    // (« véls » → vélos plutôt que vols).
    const accented = a !== stripAccent(a) ? 0.3 : 0;
    return (keyboardNeighbours(a, b) ? 0.9 : 1.2) + accented;
}

// Mots du dictionnaire à une modification de la faute, du plus probable au moins probable.
// person : personne attendue d'après le sujet juste avant (« je ne sai » → :1s), ou null.
const capitalize = (text) => text[0].toUpperCase() + text.slice(1);
const RARE = (morphs) => morphs.length > 0 && morphs.every((m) => !m.endsWith("/*"));

// Graphies d'un même son (« fesait » → faisait, « souvant » → souvent, « aparament » → apparemment) :
// des fautes d'oreille de plusieurs lettres, que les retouches d'une lettre ne trouvent pas.
const SOUND_SWAPS = [["ai", "e"], ["e", "ai"], ["ai", "è"], ["è", "ai"], ["ei", "è"], ["é", "ai"], ["ai", "é"], ["au", "o"], ["o", "au"], ["eau", "o"],
    ["ph", "f"], ["f", "ph"], ["qu", "k"], ["k", "qu"], ["c", "qu"], ["qu", "c"], ["ss", "s"], ["s", "ss"], ["an", "en"], ["en", "an"], ["am", "em"], ["em", "am"],
    ["in", "ain"], ["ain", "in"], ["in", "ein"], ["ein", "in"], ["g", "gu"], ["gu", "g"], ["c", "ç"], ["ç", "c"], ["s", "c"], ["c", "s"], ["ill", "y"], ["y", "ill"],
    ["er", "é"], ["é", "er"], ["ez", "é"], ["t", "tt"], ["tt", "t"], ["l", "ll"], ["ll", "l"], ["m", "mm"], ["mm", "m"], ["n", "nn"], ["nn", "n"], ["p", "pp"], ["pp", "p"],
    ["r", "rr"], ["rr", "r"], ["f", "ff"], ["ff", "f"], ["c", "cc"], ["cc", "c"], ["ent", "ant"], ["ant", "ent"], ["emment", "amment"], ["amment", "emment"],
    // « évidament », « récament » → évidemment, récemment : adverbes en -emment écrits comme ils se disent.
    ["ament", "emment"], ["ement", "emment"], ["ament", "amment"]];

// Mots qui s'élident, du plus long au plus court : « jusqua » → jusqu'à, « lorsquil » → lorsqu'il,
// « quelqun » → quelqu'un, « presquîle » → presqu'île, « daccord » → d'accord.
const ELIDING = ["jusqu", "lorsqu", "puisqu", "quoiqu", "presqu", "quelqu", "qu", "d", "l", "j", "m", "t", "s", "n", "c"];
const ELIDED = /^(jusqu|lorsqu|puisqu|quoiqu|presqu|quelqu|qu|[dljmtsnc])'(.+)$/;
// L'élision ne se fait que devant une voyelle ou un h : pas de « d'sole » pour « desole ».
const ELISION_START = /^[aeiouyhâàäéèêëîïôöùûüœæ]/;
// Le mot élidé tel qu'on l'écrit sans accent : « jusqua » → jusqu'à, « presquile » → presqu'île.
const AFTER_ELISION = { jusqu: { a: "à", ou: "où" }, presqu: { ile: "île", iles: "îles" } };

// context : { person, infinitive, notFinite } d'après les mots avant (voir spellingContext).
// « jai » → j'ai, « cest » → c'est, « daccord » → d'accord ; mais pas « sai » → s'ai.
function elisionFits(candidate, rest) {
    const morphs = spellChecker.getMorph(rest);
    const has = (re) => morphs.some((m) => re.test(m));
    switch (candidate.slice(0, candidate.indexOf("'"))) {
        case "j": return has(/:V[^/]*:1s/) || rest === "y" || rest === "en";
        case "n": case "m": case "t": return has(/:V/) || ["y", "en"].includes(rest);
        case "s": return has(/:V[^/]*:3[sp]/) || ["il", "ils"].includes(rest);
        case "c": return ["est", "était", "étaient", "eût", "a", "en"].includes(rest);
        case "d": return has(/:[NAWY]/);
        case "l": return has(/:[NAV]/);
        // (Campagne 13 : « qu' » s'élide devant n'importe quel mot, « quà » → qu'à, « quavec », « quaucun » ; un mot courant.)
        case "qu": if (rest !== "i" && commonness(rest) >= 0.6) { return true; } // falls through
        case "lorsqu": case "puisqu": case "quoiqu": return ["il", "ils", "elle", "elles", "on", "un", "une", "en"].includes(rest);
        case "jusqu": return ["à", "au", "aux", "alors", "ici", "où", "en", "ailleurs"].includes(rest);
        case "presqu": return ["île", "îles"].includes(rest);
        case "quelqu": return ["un", "une"].includes(rest);
        default: return false;
    }
}

// Accents oubliés ou faux, autant qu'il y en a : « ete » → été, « deja » → déjà, « interet » → intérêt.
// La faute la plus fréquente en français tapé : elle passe devant les fautes de frappe, et une
// première lettre sans accent (« ecole », « Ecris ») n'est pas une première lettre fausse. Chaque
// accent de plus coûte un peu : « Depêche » → Dépêche avant Dépêché.
const ACCENT_CHOICES = { a: "aàâ", e: "eéèêë", i: "iîï", o: "oô", u: "uùûü", c: "cç" };
const MAX_ACCENT_VARIANTS = 400;
const ACCENT_ONLY_COST = 0.3;
const EXTRA_ACCENT_COST = 0.05;

function accentVariants(lower) {
    let variants = [""];
    for (const letter of stripAccents(lower)) {
        const choices = ACCENT_CHOICES[letter] ?? letter;
        if (variants.length * choices.length > MAX_ACCENT_VARIANTS) {
            return [];  // mot trop long : les retouches d'une lettre suffiront
        }
        variants = variants.flatMap((variant) => [...choices].map((choice) => variant + choice));
    }
    return variants;
}

function editCandidates(word, context = {}) {
    return scoredEditCandidates(word, context).map(([candidate]) => candidate);
}

// Ce que la place du mot dans la phrase ajoute au coût d'une proposition (négatif : elle s'y attend) : terminaison,
// nombre, personne du sujet, nom propre, infinitif…
function placeCost(lower, form, morphs, context, capitalized) {
    const person = context.person ?? null;
    let score = 0;
    // Même terminaison que le mot écrit (« rappelerons » → rappellerons, pas rappelons) : elle porte
    // le temps et la personne, la faute est ailleurs.
    if (lower.length >= 6 && form.length >= 6 && lower.slice(-4) === form.toLowerCase().slice(-4) && /(?:ons|ez|ent|ais|ait|aient|rai|ras|ra|ront|rez|rons|ions|iez)$/.test(lower)) {
        score -= 0.2;
    }
    if (context.number && morphs.some((m) => /:[NA]/.test(m) && new RegExp(`:[${context.number}i](?=[:/]|$)`).test(m))) {
        score -= 0.3;
    }
    if (RARE(morphs)) {
        score += 0.4;  // mots rares ou étrangers (« wai ») après les mots courants
    }
    if (person && morphs.some((m) => /:V/.test(m) && m.includes(person))) {
        score -= 0.7;  // « je ne sai » : le verbe à la bonne personne passe devant (sais)
        if (morphs.some((m) => /:V/.test(m) && m.includes(person) && /:Ip/.test(m))) {
            score -= 0.2;  // présent plutôt que passé simple (sais avant osai)
        }
    }
    if (capitalized && morphs.some((m) => /:M/.test(m))) {
        score -= 0.3;  // mot avec majuscule : les noms propres d'abord
    }
    const onlyFinite = morphs.length > 0 && morphs.every((m) => /:V[^/]*:(Ip|Iq|Is|If|K|Sp|Sq|E)/.test(m) && !/:(Q|Y|P)(?=[:/]|$)/.test(m));
    if (morphs.length > 0 && morphs.every((m) => /:S[q]/.test(m))) {
        score += 0.8;  // imparfait du subjonctif (arrêtât) : après les formes courantes (arrêta)
    }
    if (context.notFinite && onlyFinite) {
        score += 0.6;  // après un déterminant ou « est », pas un verbe conjugué (« était suvent » → souvent)
    }
    if (context.infinitive && morphs.some((m) => /:Y/.test(m))) {
        score -= 0.5;  // « merci de remplire » → remplir
    }
    return score;
}

// Fautes de frappe : une lettre oubliée (0.75), deux lettres inversées (0.7), une touche voisine
// (0.9), une voyelle pour une autre (0.8), des accents seulement (0.3)… Renvoie [[mot, coût], …] trié.
function scoredEditCandidates(word, context = {}) {
    const lower = word.toLowerCase();
    const capitalized = /^\p{Lu}/u.test(word);
    const costs = new Map();
    const add = (candidate, cost) => {
        if (candidate && candidate !== lower && !candidate.endsWith("è") && (!costs.has(candidate) || costs.get(candidate) > cost)) {
            costs.set(candidate, cost);
        }
    };
    // « oeuf » → œuf, « coeur » → cœur : le e dans l'o, que le clavier n'offre pas.
    if (lower.includes("oe")) {
        add(lower.replace(/oe/g, "œ"), 0.2);
    }
    // « volontée » → volonté : le e final en trop après é.
    if (/ées?$/.test(lower)) {
        add(lower.replace(/ée(s?)$/, "é$1"), 0.4);
    }
    for (const [from, to] of SOUND_SWAPS) {
        let at = lower.indexOf(from);
        while (at !== -1) {
            // En fin de mot, « e » → « ai » change le temps du verbe (remplire → remplirai) : plus rare.
            add(lower.slice(0, at) + to + lower.slice(at + from.length), at === 0 || at + from.length === lower.length ? 0.8 : 0.4);
            at = lower.indexOf(from, at + 1);
        }
    }
    // « daccord », « lhomme », « jusquen » → d'accord, l'homme, jusqu'en : l'apostrophe oubliée ;
    // « quelqun », « jusqa » → quelqu'un, jusqu'à : le u oublié avec elle.
    for (const prefix of ELIDING) {
        for (const written of prefix.length > 2 ? [prefix, prefix.slice(0, -1)] : [prefix]) {
            const rest = lower.slice(written.length);
            if (lower.startsWith(written) && ELISION_START.test(rest)) {
                add(`${prefix}'${AFTER_ELISION[prefix]?.[rest] ?? rest}`, written === prefix ? 0.3 : 0.5);
            }
        }
    }
    for (const variant of accentVariants(lower)) {
        const changes = [...variant].filter((letter, i) => letter !== lower[i]).length;
        add(variant, ACCENT_ONLY_COST + EXTRA_ACCENT_COST * (changes - 1));
    }
    // « remplire », « saisire » → remplir, saisir : un e final en trop.
    if (/[^e]e$/.test(lower)) {
        add(lower.slice(0, -1), 0.6);
    }
    for (let i = 0; i <= lower.length; i++) {
        const left = lower.slice(0, i);
        const right = lower.slice(i);
        // La première lettre est rarement fausse : une retouche à cet endroit coûte plus.
        const first = i === 0 ? 0.3 : 0;
        if (right) {
            add(left + right.slice(1), (right[0] === left.at(-1) || right[0] === right[1] ? 0.6 : 1) + first);
        }
        if (right.length > 1) {
            add(left + right[1] + right[0] + right.slice(2), 0.7 + first);
        }
        for (const letter of LETTERS) {
            if (right) {
                add(left + letter + right.slice(1), substitutionCost(right[0], letter) + first);
            }
            // « Pierr » → Pierre : le e final oublié est une faute très française.
            const forgottenE = letter === "e" && right === "" ? (left.endsWith("é") ? 0.4 : 0.7) : 0.75;  // « idé » → idée
            add(left + letter + right, (letter === left.at(-1) || letter === right[0] ? 0.6 : forgottenE) + first);
        }
    }
    const valid = [];
    for (const [candidate, cost] of costs) {
        // Nom propre : « Laurant » → Laurent (le dictionnaire ne le connaît qu'avec sa majuscule).
        const elision = ELIDED.exec(candidate);
        const elided = elision && ELISION_START.test(elision[2]) && spellChecker.isValid(elision[2]) && elisionFits(candidate, elision[2]) ? elision[2] : undefined;
        // « presqu'île », « aujourd'hui », « c'est-à-dire » : le dictionnaire les écrit d'un bloc, avec l'apostrophe courbe.
        const typographic = candidate.replace(/'/g, "’");
        const form = elided || (!elision && spellChecker.isValid(candidate)) || (typographic !== candidate && spellChecker.isValid(typographic)) ? candidate
            : !elision && capitalized && spellChecker.isValid(capitalize(candidate)) ? capitalize(candidate) : null;
        if (!form) {
            continue;
        }
        const morphs = spellChecker.getMorph(elided ?? form);
        let score = cost - FREQUENCY_WEIGHT * (commonness(elided ?? form) - 0.5);
        score += placeCost(lower, form, morphs, context, capitalized);
        // « il faut redémaré » : le participe est à une lettre, l'infinitif à deux ; on propose l'infinitif.
        if (context.infinitive) {
            const participle = morphs.find((m) => /:Q/.test(m) && /er\//.test(m));
            const infinitive = participle?.slice(1, participle.indexOf("/"));
            if (infinitive && infinitive !== candidate && spellChecker.isValid(infinitive)) {
                valid.push([infinitive, score - 0.3]);
            }
        }
        valid.push([candidate, score]);
    }
    valid.sort((a, b) => a[1] - b[1]);
    return valid;
}

// Ce que les mots d'avant laissent attendre : un verbe à telle personne, un infinitif, ou
// surtout pas un verbe conjugué (après un déterminant ou un auxiliaire).
const AFTER_DETERMINER = /(?:^|[\s(«"])(?:le|la|les|un|une|des|du|ce|cet|cette|ces|mon|ton|son|ma|ta|sa|mes|tes|ses|notre|votre|nos|vos|leur|leurs|chaque|plusieurs|quelques|aucun|aucune)\s+$|(?:^|[\s(«"])l['’]$/iu;
const AFTER_AUXILIARY = /(?:^|\s)(?:suis|es|est|sommes|êtes|sont|étais|était|étions|étiez|étaient|serai|seras|sera|serons|serez|seront|serais|serait|seraient|ai|as|a|avons|avez|ont|avais|avait|avaient|aura|aurait|auraient)\s+(?:(?:très|trop|assez|vraiment|bien|déjà|pas|plus|jamais|toujours|souvent|encore)\s+)?$/iu;
const BEFORE_INFINITIVE = /(?:^|[\s'’])(?:de|d['’]|à|peux|peut|pouvons|pouvez|peuvent|pouvait|pouvaient|pourrait|pourrais|pourraient|dois|doit|devons|devez|doivent|devait|devaient|devrait|devrais|devraient|veux|veut|voulons|voulez|veulent|voulait|voudrait|voudrais|vais|vas|va|allons|allez|vont|allait|faut|faudra|faudrait|fallait|pour|sans|savoir|aller|vouloir|pouvoir|devoir|faire|laisser)\s*(?:(?:le|la|les|l['’]|lui|leur|me|te|se|nous|vous|y|en|m['’]|t['’]|s['’])\s*)?$/iu;
const NOUN_SUBJECT = /(?:^|[.!?;,]\s*|^\s*)(le|la|un|une|ce|cet|cette|mon|ton|son|ma|ta|sa|notre|votre|leur|les|des|ces|mes|tes|ses|nos|vos|leurs)\s+[\p{L}-]+(?:\s+[\p{L}-]+)?\s+$|(?:^|[.!?;,]\s*)l['’][\p{L}-]+(?:\s+[\p{L}-]+)?\s+$/iu;
// Campagne 11 : le même sujet après un mot qui ouvre une proposition (« Si la commande renvoit une
// erreur » → renvoie ; « dont la carte vous », « quand le client nous ») : un déterminant et un nom
// (vérifié dans le dictionnaire), éventuellement un pronom complément.
const C11CJ_NOUN_SUBJECT = /(?:^|[\s,;:(])(?:si|que|qu['’]|quand|lorsque|lorsqu['’]|puisque|puisqu['’]|comme|dont|où)\s*(le|la|un|une|ce|cet|cette|mon|ton|son|ma|ta|sa|notre|votre|leur|les|ces|mes|tes|ses|nos|vos|leurs)\s+(\p{L}+)\s+(?:(?:nous|vous|lui|leur|me|te|se|y|en)\s+|[mts]['’]\s*)?$/iu;

// Campagne 11 : le modèle de langue ne fait pas passer devant une forme qui n'est pas à la personne du
// sujet quand la première l'était (« Un technicien vous appelera » : appellera, pas « vous appeler »).
// Seulement entre deux formes du même verbe : entre un verbe et un nom, le modèle tranche (« La
// nouvelle procédrue » → procédure, pas procède).
function c11cjKeepPerson(context, ranked, reranked) {
    if (!context.person || reranked[0] === ranked[0] || !ranked[0]) {
        return reranked;
    }
    const atPerson = (word) => c11cjMorph(word).some((m) => /:V[^/]*:(Ip|Iq|Is|If|K|Sp|Sq)/.test(m) && m.includes(context.person));
    const lemmas = (word) => new Set(c11cjMorph(word).filter((m) => /:V/.test(m)).map((m) => m.slice(1, m.indexOf("/"))));
    // (L'infinitif seulement : c'est lui que les paires de mots attirent après « vous », « nous ».)
    const sameVerb = [...lemmas(ranked[0])].some((l) => lemmas(reranked[0]).has(l)) && c11cjMorph(reranked[0]).every((m) => /:V[^/]*:Y/.test(m));
    return sameVerb && atPerson(ranked[0]) && !atPerson(reranked[0]) ? ranked : reranked;
}

// Campagne 13 : le sujet que retrouve la famille conjugaison (familles/conjugaison.js), quand les motifs plus
// anciens n'ont rien reconnu : « L'inspecteur l'interrogea, mais celui-ci maintena », « Les frères s'assirent et
// attendire ». Rangé à part (subject) : il ne sert qu'aux formes inventées, pas au classement des retouches.
const C13_BEFORE_INFINITIVE = new Set(["pouvoir", "devoir", "vouloir", "aller", "falloir", "savoir", "oser", "préférer"]);
function c13SpellingContext(before) {
    const context = spellingContext(before);
    if (context.person || context.infinitive || context.notFinite || context.gerund) {
        return context;
    }
    // Un verbe qui se fait suivre de l'infinitif, à n'importe quelle forme (« Je voulais reservé une table », « nous
    // devions commencé ») : BEFORE_INFINITIVE n'en liste que les formes les plus courantes.
    const modal = /(?:^|[\s'’])(\p{L}{3,})\s+(?:(?:pas|plus|jamais|bien|aussi|me|te|se|nous|vous|le|la|les|lui|leur|y|en)\s+|[mtsl]['’]){0,2}$/iu.exec(c11cjTail(before))?.[1];
    if (modal && spellChecker.getMorph(modal.toLowerCase()).some((m) => C13_BEFORE_INFINITIVE.has(m.slice(1, m.indexOf("/"))) && /:V[^/]*:(?:Ip|Iq|Is|If|K|Sp|Sq)/.test(m))) {
        return { infinitive: true };
    }
    const subject = Homophones.sujetAvant(`${c11cjTail(before, 300)}zzz`, Math.min(before.length, c11cjTail(before, 300).length));
    return subject ? { ...context, subject: `:${subject.person}` } : context;
}

function spellingContext(before) {
    if (/(?:^|\s)mises?\s+à\s+$/iu.test(before)) {
        return { notFinite: true };  // « mise à jur » → jour
    }
    if (/(?:^|[\s,])en\s+$/iu.test(before)) {
        return { gerund: true };  // « en changant » → changeant
    }
    const person = expectedPerson(before);
    if (person) {
        return { person };
    }
    if (BEFORE_INFINITIVE.test(before)) {
        return { infinitive: true };
    }
    if (AFTER_DETERMINER.test(before)) {
        // « ces salads » → salades : le nombre du déterminant oriente le choix.
        const plural = /(?:^|[\s(«"])(?:les|des|ces|mes|tes|ses|nos|vos|leurs|plusieurs|quelques)\s+$/iu.test(before);
        return { notFinite: true, number: plural ? "p" : /(?:^|[\s(«"])(?:un|une|le|la|ce|cet|cette|mon|ton|son|ma|ta|sa|chaque)\s+$|l['’]$/iu.test(before) ? "s" : null };
    }
    if (AFTER_AUXILIARY.test(before)) {
        // Campagne 11 : après un auxiliaire, on attend un participe (« ont participés » → participé).
        return { notFinite: true, auxiliary: true };
    }
    const subject = NOUN_SUBJECT.exec(before) ?? C11CJ_NOUN_SUBJECT.exec(c11cjTail(before));
    if (subject && (subject.length === 2 || c11cjMorph(subject[2]).some((m) => /:N/.test(m)))) {
        return { person: /^(les|des|ces|mes|tes|ses|nos|vos|leurs)$/i.test(subject[1] ?? "") ? ":3p" : ":3s" };
    }
    // Prénom en tête de phrase : « Jeanne fermat les volets » (campagne 11 : aussi avec un pronom
    // complément, « Paul vous appelera demain » → appellera).
    const clitic = /(?:(?:^|\s)(?:nous|vous|lui|leur|me|te)\s+|\s[mt]['’])$/iu.exec(c11cjTail(before));
    const name = clitic && expectedPerson(before) === null ? `${before.slice(0, before.length - clitic[0].length)} ` : before;
    if (/(?:^|[.!?]\s+)\p{Lu}\p{Ll}{2,}\s+$/u.test(name) && !/(?:^|[.!?]\s+)(?:Hier|Demain|Aujourd'hui|Ensuite|Puis|Alors|Mais|Donc|Enfin|Soudain|Parfois|Souvent|Toujours|Pourtant|Ici|Là|Bonjour|Salut|Merci|Bref)\s+$/u.test(name)) {
        return { person: ":3s" };
    }
    return {};
}

// Personne attendue après un pronom sujet, éventuellement suivi de « ne » et d'un pronom
// complément : « je ne sai », « tu le fai », « il s'apel ».
const SUBJECT_PERSON = { "j'": ":1s", je: ":1s", tu: ":2s", il: ":3s", elle: ":3s", on: ":3s", nous: ":1p", vous: ":2p", ils: ":3p", elles: ":3p" };
const BEFORE_VERB = /(?:^|[\s(«"'’])(j['’]|je|tu|il|elle|on|nous|vous|ils|elles)(?:\s+|(?<=['’]))(?:(?:ne\s+|n['’]))?(?:(?:me|te|se|le|la|les|lui|leur|y|en|nous|vous)\s+|[mtsl]['’])?$/iu;

function expectedPerson(before) {
    const found = BEFORE_VERB.exec(before);
    const subject = found?.[1]?.toLowerCase().replace("’", "'");
    // Campagne 11 : « nous », « vous » complément ne donnent pas la personne (« Un technicien vous appelera »).
    if ((subject === "nous" || subject === "vous") && c11cjObjectPronoun(before.slice(0, found.index + found[0].toLowerCase().indexOf(subject)))) {
        return null;
    }
    return subject ? SUBJECT_PERSON[subject] : null;
}

// Campagne 11 (conjugaison) : « nous » ou « vous » seul devant le verbe, juste après un nom, un prénom,
// un verbe ou une préposition, est complément (« Un technicien vous appelera », « je vais vous appeler »,
// « pour vous aider », « la date qui vous conviendra ») : le verbe n'est pas à sa personne. Après une
// conjonction, un adverbe ou la ponctuation, il reste sujet (« quand vous pensez », « Demain vous
// partez ») ; après « qui », seulement si « qui » reprend « nous » ou « vous » (« c'est vous qui vous trompez »).
// Fin d'un texte (au plus 120 caractères, à partir d'un début de mot) : une ligne peut faire 40 Ko, et
// ces motifs, essayés pour chaque faute, ne regardent que les derniers mots avant elle.
function c11cjTail(text, size = 120) {
    return text.length <= size ? text : text.slice(-size).replace(/^\S*/, "");
}
const C11CJ_DETERMINERS = new Set(["le", "la", "l'", "les", "un", "une", "des", "du", "ce", "cet", "cette", "ces", "mon", "ton", "son", "ma", "ta", "sa", "mes", "tes", "ses", "notre", "votre", "nos", "vos", "leur", "leurs", "chaque", "aucun", "aucune", "plusieurs", "quelques", "certains", "certaines"]);
const C11CJ_PREPOSITIONS = new Set(["à", "de", "d'", "pour", "par", "sans", "avec", "chez", "contre", "envers", "entre", "vers", "sur", "sous", "après", "avant", "selon", "malgré"]);
function c11cjObjectPronoun(head) {
    const words = c11cjTail(head).replace(/’/g, "'").match(/\p{L}+(?:-\p{L}+)*'?|[^\s\p{L}]/gu) ?? [];
    const last = words.at(-1);
    if (!last || !/^\p{L}/u.test(last)) {
        return false;
    }
    const lower = last.toLowerCase();
    if (lower === "qui") {
        return !!words.at(-2) && !["nous", "vous"].includes(words.at(-2).toLowerCase());
    }
    if (C11CJ_PREPOSITIONS.has(lower)) {
        return true;
    }
    // Prénom connu (« Paul vous appelera ») ou inconnu (« Anatole vous rappellera ») : complément.
    const named = /^\p{Lu}/u.test(last) ? spellChecker.getMorph(last) : [];
    if (named.some((m) => /:M/.test(m))) {
        return true;
    }
    const morphs = spellChecker.getMorph(lower);
    if (!morphs.length) {
        return /^\p{Lu}/u.test(last) && !named.length;
    }
    if (morphs.some((m) => /:[GWJ]/.test(m)) || SUBJECT_PERSON[lower]) {
        return false;
    }
    // Un nom seulement dans un groupe nominal (« Un technicien vous », « le directeur de l'agence nous ») ;
    // « Bonjour vous allez bien ? » : « vous » reste sujet.
    const determined = words.slice(-3, -1).some((w) => C11CJ_DETERMINERS.has(w.toLowerCase()));
    return morphs.some((m) => (/:N/.test(m) && determined) || /:V[^/]*:(Ip|Iq|Is|If|K|Sp|Sq|Y)/.test(m));
}

function matchCase(original, candidate) {
    if (original.length > 1 && original === original.toUpperCase()) {
        return candidate.toUpperCase();
    }
    if (original[0] !== original[0].toLowerCase()) {
        return candidate[0].toUpperCase() + candidate.slice(1);
    }
    return candidate;
}

// Le calcul des suggestions natives coûte quelques dizaines de ms par mot :
// en correction en direct, les mêmes mots reviennent à chaque analyse, d'où ce cache.
const suggestionCache = new Map();
// Campagne 13 : les propositions d'un calcul ordinaire avec leur coût (voir c13Costs), sous la même clé.
const c13CostCache = new Map();
const SUGGESTION_CACHE_MAX = 2000;

const spellingKey = (word, context) => `${word}|${context.person ?? ""}|${context.infinitive ? "Y" : ""}|${context.notFinite ? "N" : ""}|${context.gerund ? "P" : ""}|${context.number ?? ""}|${context.auxiliary ? "A" : ""}|${context.subject ?? ""}`;
function spellSuggestions(word, context = {}) {
    const key = spellingKey(word, context);
    const cached = suggestionCache.get(key);
    if (cached) {
        return cached;
    }
    const result = computeSpellSuggestions(word, context, (costs) => c13CostCache.set(key, costs));
    if (suggestionCache.size >= SUGGESTION_CACHE_MAX) {
        const oldest = suggestionCache.keys().next().value;
        suggestionCache.delete(oldest);
        c13CostCache.delete(oldest);
    }
    suggestionCache.set(key, result);
    return result;
}

// --- Formes fautives courantes (barbarismes) ---
// « chevals » → chevaux, « faisez » → faites, « disez » → dites : des fautes qui ne sont pas
// des fautes de frappe. On reconstruit la forme juste avec les règles du pluriel et le module
// de conjugaison de Grammalecte, et on la propose en premier.

const PERSON_ENDINGS = [
    // « rappelerons », « rappelerez » : terminaison du futur des verbes en -er.
    [/erons$/, [":1p"], [":If"]], [/erez$/, [":2p"], [":If"]],
    [/iez$/, [":2p"]], [/ez$/, [":2p"]], [/ions$/, [":1p"]], [/ons$/, [":1p"]],
    [/aient$/, [":3p"]], [/ront$/, [":3p"], [":If"]], [/ent$/, [":3p"]],
    [/ait$/, [":3s"]], [/ais$/, [":1s", ":2s"]], [/rai$/, [":1s"], [":If"]], [/ras$/, [":2s"], [":If"]],
];
const TENSES = [":Ip", ":If", ":Iq", ":K", ":Sp", ":Is"];  // du plus courant au plus rare
let verbsByPrefix = null;

function verbsStartingWith(prefix) {
    if (!verbsByPrefix) {
        verbsByPrefix = new Map();
        for (const verb of Object.keys(conj._dVerb)) {
            const key = verb.slice(0, 2);
            if (!verbsByPrefix.has(key)) {
                verbsByPrefix.set(key, []);
            }
            verbsByPrefix.get(key).push(verb);
        }
    }
    return verbsByPrefix.get(prefix.slice(0, 2))?.filter((v) => v.startsWith(prefix)) ?? [];
}

// Distance de Damerau-Levenshtein (transpositions comptées 1), arrêtée au-delà de max.
function damerau(a, b, max) {
    if (Math.abs(a.length - b.length) > max) {
        return max + 1;
    }
    const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
    for (let j = 1; j <= b.length; j++) {
        d[0][j] = j;
    }
    for (let i = 1; i <= a.length; i++) {
        let rowMin = Infinity;
        for (let j = 1; j <= b.length; j++) {
            const cost = a[i - 1] === b[j - 1] ? 0 : 1;
            d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
            if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
                d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
            }
            rowMin = Math.min(rowMin, d[i][j]);
        }
        if (rowMin > max) {
            return max + 1;
        }
    }
    return d[a.length][b.length];
}

// Verbe mal écrit, retrouvé par son infinitif puis conjugué à la personne du sujet (banc du
// 06/11/2026) : « Elle peind » → peint, « Vous pouvé » → pouvez, « Il achette » → achète,
// « Jeanne fermat » → ferma, « Les Romains construisire » → construisirent, « En changant » → changeant.
const STRIP_ENDINGS = ["issaient", "eraient", "èrent", "irent", "urent", "aient", "ions", "iez", "ons", "ant", "ez", "ent", "ait", "ais", "ai", "ât", "at", "a", "es", "e", "ée", "ées", "és", "é", "is", "it", "ie", "i", "us", "ut", "u", "t", "d", "s", "x", "ment", ""];
const ALL_PERSONS = [":1s", ":2s", ":3s", ":1p", ":2p", ":3p"];

function contextVerbForm(word, context) {
    const lower = word.toLowerCase();
    if (lower.length < 4 || !/^\p{Ll}+$/u.test(lower) || typeof conj === "undefined") {
        return null;
    }
    // (« envoit » → envoyer : le y des verbes en -oyer, -uyer, -ayer s'écrit souvent i.)
    const variants = new Set([lower, lower.replace(/ett/, "et").replace(/ell/, "el"), lower.replace(/([bcdfglmnprst])\1/, "$1"), lower.replace(/g([aoâ])/, "ge$1"), lower.replace(/c([aoâu])/, "ç$1"), lower.replace(/[èê]/, "e"), lower.replace(/([oua])i(?=[tse]?$|ent$)/, "$1y")]);
    const lemmas = new Set();
    for (const variant of variants) {
        for (const end of STRIP_ENDINGS) {
            if (!variant.endsWith(end)) {
                continue;
            }
            const stem = variant.slice(0, variant.length - end.length);
            if (stem.length < 2) {
                continue;
            }
            for (const infinitive of ["er", "ir", "re", "oir", "dre"]) {
                if (conj._dVerb[stem + infinitive]) {
                    lemmas.add(stem + infinitive);
                }
            }
        }
    }
    if (lemmas.size === 0) {
        const plain = stripAccents(lower);
        for (const verb of verbsStartingWith(lower.slice(0, 5)).concat(plain !== lower ? verbsStartingWith(plain.slice(0, 5)) : []).slice(0, 40)) {
            lemmas.add(verb);
        }
    }
    const plainWord = stripAccents(lower);
    let best = null;
    const consider = (form, bonus = 0) => {
        if (!form || form === lower) {
            return;
        }
        const plainForm = stripAccents(form);
        const distance = damerau(plainWord, plainForm, 3) + (plainForm !== form || plainWord !== lower ? (form === lower ? 0 : 0.3) : 0) - bonus;
        if (!best || distance < best.distance) {
            best = { form, distance };
        }
    };
    for (const lemma of lemmas) {
        // « peind » → peindre plutôt que peiner : le mot est le début de l'infinitif.
        const own = lemma.startsWith(lower) ? 0.2 : 0;
        if (context.gerund) {
            consider(conj.getConj(lemma, ":P", ":P"), own);
            continue;
        }
        const persons = context.person ? [context.person] : ALL_PERSONS;
        for (const tense of [":Ip", ":Iq", ":Is", ":If", ":K"]) {
            for (const who of persons) {
                // « fermat », « frappat » : un passé simple écrit comme le subjonctif (« fermât »).
                // « marchairent » → marchèrent : la terminaison écrite (-rent) dit le temps voulu.
                const form = conj.getConj(lemma, tense, who);
                const sameEnding = form && form.length > 4 && lower.slice(-4) === form.slice(-4) ? (tense === ":Is" && /rent$/.test(lower) && !/aient$/.test(lower) ? 1.5 : 0.4) : 0;
                consider(form, own + sameEnding + (tense === ":Is" && /[aâ]t$/.test(lower) ? 0.6 : 0));
            }
        }
    }
    return best && best.distance <= (context.person || context.gerund ? 2.5 : 1.5) ? best : null;
}

// Campagne 13 : forme verbale inventée. Celui qui se trompe de conjugaison garde un vrai radical du verbe et lui
// met la terminaison d'un autre modèle : « maintena » (mainten + a → maintint), « s'asseyèrent » (assey + èrent →
// assirent), « vidrons » (vid + rons → viderons), « croivait » (croiv, à une lettre de croi + ait → croyait). On
// coupe le mot en radical et terminaison, on cherche le verbe qui a ce radical, et on lit le temps et la personne
// dans la terminaison ; la personne du sujet, quand on le trouve, l'emporte (« les dockers déchargait » →
// déchargeaient). Les terminaisons faibles (e, s, t, a…), communes à trop de mots, ne servent qu'avec un sujet.
const C13_ENDINGS = [
    [/^(?:è|e)rent$|^(?:i|î|u|û)rent$/, ":Is", ["3p"]],
    [/^(?:a|â|i|î|u|û)mes?$/, ":Is", ["1p"]],
    [/^(?:â|î|û)tes$/, ":Is", ["2p"]], [/^ites$/, ":Ip", ["2p"]],
    [/^e?raient$/, ":K", ["3p"]], [/^e?rait$/, ":K", ["3s"]], [/^e?rais$/, ":K", ["1s", "2s"]], [/^e?rions$/, ":K", ["1p"]], [/^e?riez$/, ":K", ["2p"]],
    [/^e?ront$/, ":If", ["3p", "1p"]], [/^e?rons$/, ":If", ["1p"]], [/^e?rez$/, ":If", ["2p"]], [/^e?ras$/, ":If", ["2s"]], [/^e?ra$/, ":If", ["3s"]], [/^e?rai$/, ":If", ["1s"]],
    [/^aient$/, ":Iq", ["3p"]], [/^ait$/, ":Iq", ["3s"]], [/^ais$/, ":Iq", ["1s", "2s"]], [/^ions$/, ":Iq", ["1p"]], [/^iez$/, ":Iq", ["2p"]],
    [/^on[st]$/, ":Ip", ["1p"]], [/^ez$/, ":Ip", ["2p"]], [/^ent$/, ":Ip", ["3p"]],
    [/^(?:a|â|î|û)t$/, ":Is", ["3s"]],
];
// (« -ates », « -utes » sans accent : « crates », « gates » sont des mots d'une autre langue ; il faut « vous ».)
const C13_WEAK_ENDINGS = [[/^(?:a|u)tes$/, ":Is", ["2p"]], [/^(?:a|it|ut)$/, ":Is", ["3s"]], [/^(?:ire|ure|ère|ere)$/, ":Is", ["3p"]], [/^(?:|e|es|s|t|d|ds|x|ts)$/, ":Ip", ["3s", "1s", "2s"]]];
// Radicaux comparés à l'oreille : « mang » et « mange(ons) », « ennui » et « ennuy(ons) », « commenc » et « commenç ».
// (Le « y » d'un verbe s'écrit souvent « i », pas l'inverse : « paryons » n'est pas « parions ».)
// (Le « s » simple et le « ss » n'ont pas le même son entre voyelles : « fesait » n'est pas « fessait ».)
const c13Stem = (stem) => stripAccents(stem).replace(/([bcdfglmnprt])\1/g, "$1").replace(/ge$/, "g");
let c13StemIndex = null;
function c13VerbsNear(word) {
    if (!c13StemIndex) {
        c13StemIndex = new Map();
        for (const verb of Object.keys(conj._dVerb)) {
            const key = stripAccents(verb[0]);  // (« buvat » → boire : la première lettre seule est sûre)
            if (!c13StemIndex.has(key)) {
                c13StemIndex.set(key, []);
            }
            c13StemIndex.get(key).push({ verb, stems: null });
        }
    }
    const list = c13StemIndex.get(stripAccents(word[0])) ?? [];
    for (const entry of list) {
        if (!entry.stems) {
            const form = (tense, who) => conj.getConj(entry.verb, tense, who) || "";
            entry.stems = new Set([
                form(":Ip", ":1p").replace(/ons$/, ""), form(":Ip", ":3p").replace(/ent$/, ""), form(":Ip", ":3s").replace(/[etd]$/, ""),
                form(":Iq", ":3s").replace(/ait$/, ""), form(":Is", ":3p").replace(/(?:è|i|u|în|in)rent$/, ""), entry.verb.replace(/(?:er|ir|re|oir)$/, ""),
            ].filter((stem) => stem.length >= 2).map(c13Stem).flatMap((stem) => (stem.endsWith("y") ? [stem, `${stem.slice(0, -1)}i`] : [stem])));
        }
    }
    return list;
}
const c13FiniteAt = (entry, person) => /:(?:Ip|Iq|Is|If|K|Sp|Sq)(?=[:/])/.test(entry) && entry.includes(`:${person}`);
function c13InventedForm(word, context) {
    const lower = word.toLowerCase();
    if (lower.length < 4 || !/^\p{Ll}+$/u.test(lower) || context.notFinite || context.gerund || typeof conj === "undefined") {
        return null;
    }
    // Infinitif suivi d'une lettre muette, là où un infinitif est attendu (« pour prendrent », « n'as qu'à prendres »).
    if (context.infinitive) {
        const stripped = /^(.+(?:er|ir|re|oir))(?:nt|s|t|e|es)$/.exec(lower)?.[1];
        return stripped && conj._dVerb[stripped] ? { form: stripped, cost: 0 } : null;
    }
    const subject = (context.person ?? context.subject ?? "").replace(":", "");
    const persons = /^[123][sp]$/.test(subject) ? subject : null;
    let best = null;
    // Une consonne simple pour une double, ou l'inverse (« nous pourions » : pourrions, « il jettait » : jetait) : le
    // verbe et sa terminaison sont bons ; à la personne du sujet, c'est cette forme, sinon l'orthographe décide.
    let doubled = false;
    for (let k = 1; k < lower.length; k++) {
        if (/[bcdfglmnprt]/.test(lower[k])) {
            const other = lower[k] === lower[k - 1] ? lower.slice(0, k) + lower.slice(k + 1) : lower.slice(0, k) + lower[k] + lower.slice(k);
            const verbal = c11cjMorph(other).filter((m) => /:V/.test(m));
            doubled ||= verbal.length > 0;
            if (persons && verbal.some((m) => c13FiniteAt(m, persons)) && (!best || commonness(other) > commonness(best.form))) {
                best = { form: other, cost: 0, near: 0 };
            }
        }
    }
    // (Un verbe rare n'explique rien : « il souffra » est souffrir, pas soufrer.)
    if (doubled && (!best || commonness(best.form) > 0.15)) {
        return best;
    }
    best = null;
    const endings = persons ? [...C13_ENDINGS, ...C13_WEAK_ENDINGS] : C13_ENDINGS;
    const verbs = c13VerbsNear(lower);
    for (let cut = Math.max(2, lower.length - 7); cut <= lower.length; cut++) {
        const found = endings.filter(([re]) => re.test(lower.slice(cut)));
        if (!found.length) {
            continue;
        }
        const stem = c13Stem(lower.slice(0, cut));
        for (const { verb, stems } of verbs) {
            let near = stems.has(stem) ? 0 : null;
            if (near === null && !(best?.near === 0) && stem.length >= 4 && verb[1] === lower[1] && [...stems].some((s) => s.length >= 3 && damerau(stem, s, 1) <= 1)) {
                near = 0.7;
            }
            if (near === null) {
                continue;
            }
            for (const [, tense, own] of found) {
                if ((near && own.length === 3) || (own[0] === "2p" && tense === ":Is" && own[0] !== persons)) {
                    continue;  // terminaison faible et radical approché : trop de mots y répondraient
                }
                // (« -ons », « -ez » ne se mettent pas pour une 3e personne du singulier : « Nous espérons que la réponse
                // vous conviendra et restont » garde « nous ».)
                const who = persons && !(persons === "3s" && ["1p", "2p"].includes(own[0]) && own.length === 1) ? persons : own[0];
                const form = conj.getConj(verb, tense, `:${who}`);
                // (À une lettre d'une vraie forme, avec un radical approché : une faute de frappe, que l'orthographe et le
                // contexte départagent mieux.)
                if (!form || form === lower || (near && damerau(lower, form, 1) <= 1)) {
                    continue;
                }
                // Le verbe le plus courant d'abord, puis le radical le plus long (« vid + rons » avant « vidr + ons »).
                // (« peind » : tout le radical de peindre, plutôt que « pein » + d.)
                const cost = near + (own.includes(who) ? 0 : 0.2) + (own.length === 3 ? 0.4 * (lower.length - cut) : 0) + 1.2 * (1 - commonness(form)) + 0.05 * damerau(stripAccents(lower), stripAccents(form), 4);
                if (!best || near < best.near || (near === best.near && cost < best.cost)) {
                    best = { form, cost, near };
                }
            }
        }
    }
    return best;
}

function barbarismSuggestions(word) {
    const lower = word.toLowerCase();
    const found = [];
    let confident = false;  // forme reconstruite sûre : les suggestions approchantes sont inutiles
    // Pluriel irrégulier : « chevals » → chevaux, « travails » → travaux, « bijous » → bijoux.
    if (/[sx]$/.test(lower) && lower.length > 3) {
        const base = lower.slice(0, -1);
        if (spellChecker.getMorph(base).some((m) => /:[NA]/.test(m) && /:[si]/.test(m))) {
            for (const plural of (suggPlur(base, true) || "").split("|")) {
                // (« locox », « chevaus » : un « x » mis pour le « s » du pluriel ne se voit pas, c'est une autre faute.)
                if (plural && plural !== lower && spellChecker.isValid(plural) && !(lower.endsWith("x") && plural === `${base}s`)) {
                    found.push(plural);
                    confident = true;
                }
            }
        }
    }
    // Participe passé accordé alors qu'il est invariable : « succédés » → succédé, « plus » → plu.
    const participle = /^(.+[éiu])(e|s|es)$/.exec(lower);
    if (participle && spellChecker.getMorph(participle[1]).some((m) => /:Q/.test(m))) {
        found.push(participle[1]);
        confident = true;
    }
    // Conjugaison : on retrouve la personne d'après la terminaison, puis les verbes qui
    // commencent comme le mot. Le cas typique est un vrai radical du verbe avec une
    // terminaison régulière (« fais » + « ez », « voy » + « ent », « envoie » + « rai ») :
    // ces verbes passent en premier, puis la forme la plus proche.
    const ending = PERSON_ENDINGS.find(([re]) => re.test(lower));
    if (ending && lower.length >= 5 && editCandidatesBudget > 0) {
        let verbs = verbsStartingWith(lower.slice(0, 2));
        if (verbs.length > 400) {
            verbs = verbsStartingWith(lower.slice(0, 3));
        }
        const scored = [];
        for (const verb of verbs) {
            const stems = new Set([
                (conj.getConj(verb, ":Ip", ":1p") || "").replace(/ons$/, ""),
                (conj.getConj(verb, ":Ip", ":3s") || "").replace(/[etd]$/, ""),
                conj.getConj(verb, ":Ip", ":3s") || "",
                verb.replace(/(er|ir|re|oir)$/, ""),
            ].filter((stem) => stem.length >= 2));
            const stemMatch = [...stems].some((stem) => lower.startsWith(stem) && /^(ez|iez|ons|ions|ent|aient|ais|ait|rai|ras|ra|rons|rez|ront|erai|eras|era|erons|erez|eront)$/.test(lower.slice(stem.length)));
            TENSES.forEach((tense, rank) => {
                if (ending[2] && !ending[2].includes(tense)) {
                    return;  // « -rai », « -ras » : futur seulement
                }
                for (const who of ending[1]) {
                    const form = conj.getConj(verb, tense, who);
                    if (!form || form === lower) {
                        continue;
                    }
                    const distance = damerau(lower, form, 3);
                    if (distance === 1 || (distance <= 3 && stemMatch)) {
                        scored.push({ form, distance, rank, stemMatch });
                    }
                }
            });
        }
        scored.sort((x, y) => Number(y.stemMatch) - Number(x.stemMatch) || x.rank - y.rank || x.distance - y.distance);
        // Si la meilleure forme vient d'un vrai radical, on ne garde que celles-là.
        const best = scored[0]?.stemMatch ? scored.filter((x) => x.stemMatch) : scored;
        found.push(...best.slice(0, 2).map((x) => x.form));
        confident ||= scored[0]?.stemMatch === true;
    }
    return { list: [...new Set(found)].map((c) => matchCase(word, c)), confident };
}

// Fautes d'usage très répandues (souvent calquées sur l'anglais) : la bonne forme d'abord.
const COMMON_MISSPELLINGS = { connection: "connexion", connections: "connexions", developpement: "développement", apartement: "appartement",
    dilemne: "dilemme", appeller: "appeler", courier: "courrier", abonement: "abonnement", éffacer: "effacer", éffacé: "effacé",
    conaissance: "connaissance", parmis: "parmi", malgrés: "malgré", language: null, addresse: "adresse", enveloppe: null,
    exemples: null, example: "exemple", examples: "exemples", independant: "indépendant", responsable: null, comfortable: "confortable",
    traffic: "trafic", litterature: "littérature", mariage: null, professionel: "professionnel", professionelle: "professionnelle",
    personnel: null, rationel: "rationnel", traditionel: "traditionnel", fonctionel: "fonctionnel", optionel: "optionnel",
    adresser: null, hazard: "hasard", rythme: null, rhytme: "rythme", ryhtme: "rythme",
    // « aujourd'hui » écrit de mémoire, sans l'apostrophe ni le h (campagne 11) : sans cette entrée, la
    // suggestion la plus proche était « Haubourdin », et le mot passait pour un nom propre devant une virgule.
    aujourdui: "aujourd'hui", aujourd: "aujourd'hui", ajourdhui: "aujourd'hui", aujourdhuit: "aujourd'hui", aujourdhuis: "aujourd'hui",
    // Trop de lettres d'écart, ou un mot écrit en deux, pour que la recherche des mots proches les retrouve.
    asmathique: "asthmatique", asmatique: "asthmatique", asmathiques: "asthmatiques", asmatiques: "asthmatiques", asme: "asthme",
    plutard: "plus tard", plutart: "plus tard", longtant: "longtemps", lontant: "longtemps", lontemps: "longtemps", lontan: "longtemps", longtan: "longtemps",
    "maréchals-ferrants": "maréchaux-ferrants", "maréchal-ferrants": "maréchaux-ferrants", "maréchaux-ferrant": "maréchaux-ferrants",
    rendévou: "rendez-vous", rendevous: "rendez-vous", rendezvous: "rendez-vous", randévous: "rendez-vous", rendévous: "rendez-vous",
    avecque: "avec", avecques: "avec", biensur: "bien sûr", biensûr: "bien sûr", peutetre: "peut-être", peutêtre: "peut-être", quelquechose: "quelque chose",
    vraimant: "vraiment", malgrè: "malgré", toutafait: "tout à fait", desfois: "des fois", quesque: "qu'est-ce que", keske: "qu'est-ce que" };

// Même faute d'usage pour toute une famille de mots : « rénumération », « rénumérer », « rénuméré »
// → rémunération, rémunérer, rémunéré (« énumération » est à une lettre, mais ce n'est pas le sens).
const COMMON_MISSPELLED_STEMS = [["rénumér", "rémunér"], ["renumer", "rémunér"], ["obnibul", "obnubil"]];

// Mot à trait d'union dont un morceau est faux : on corrige le morceau, pas le tout (« Fau-t-il » donnait « Fa-t-il »,
// « maréchals-ferrants » « maréchales-ferrantes »). Le pronom sujet garde son « -t- » quand la voyelle le demande.
const HYPHEN_SUBJECT = /^(\p{L}+?)(?:-t)?-(tu|il|elle|on|nous|vous|ils|elles)$/iu;
function hyphenatedSuggestions(word, context) {
    if (!word.includes("-")) {
        return [];
    }
    // « Est-ceque », « Qu'est-ceque » : l'espace oubliée.
    const question = /^(.*est-ce)(que|qu['’].+)$/i.exec(word);
    if (question) {
        return [`${question[1]} ${question[2]}`];
    }
    const subject = HYPHEN_SUBJECT.exec(word);
    if (subject) {
        const [, verb, pronoun] = subject;
        const person = `:${C13_INVERTED[pronoun.toLowerCase()]}`;
        const conjugated = (form) => spellChecker.getMorph(form).some((m) => /:V/.test(m) && m.includes(person));
        const forms = conjugated(verb) ? [verb] : spellSuggestions(verb, { ...context, person }).filter((form) => /^\p{L}+$/u.test(form) && conjugated(form));
        return forms.map((form) => `${form}${/^(?:il|elle|on)$/i.test(pronoun) && /[aec]$/i.test(form) ? "-t" : ""}-${pronoun}`).filter((form) => form !== word).slice(0, MAX_SUGGESTIONS);
    }
    // Le mot entier d'abord : une majuscule oubliée (« villeneuve-d'Ascq »), une lettre fausse dans un composé du
    // dictionnaire (« wek-end » → week-end).
    if ([capitalize(word), capitalize(word).replace(/'/g, "’")].some((form) => spellChecker.isValid(form))) {
        return [capitalize(word)];
    }
    const whole = scoredEditCandidates(word, context).filter(([form]) => form.includes("-")).map(([form]) => matchCase(word, form));
    const parts = word.split("-");
    if (parts.length > 4 || parts.some((part) => !/^\p{L}+$/u.test(part) && !/^\p{L}['’]\p{L}+$/u.test(part))) {
        return whole.slice(0, MAX_SUGGESTIONS);
    }
    let choices = [""];
    parts.forEach((part, k) => {
        const own = part.length < 2 || spellChecker.isValid(part) ? [part] : spellSuggestions(part, {}).filter((form) => !/[\s-]/.test(form)).slice(0, 3);
        choices = choices.flatMap((start) => own.map((form) => (k ? `${start}-${form}` : form)));
    });
    // Seulement un composé que le dictionnaire connaît d'un bloc (« gran-parents » → grands-parents) : les morceaux d'un
    // identifiant (« aria-github ») donneraient des mots sans rapport.
    const known = choices.flatMap((form) => [form, form.replace("-", "s-")]).filter((form) => spellChecker.lookup(form.toLowerCase()));
    return [...new Set([...whole, ...known])].filter((form) => form !== word).slice(0, MAX_SUGGESTIONS);
}

// Les suggestions de Grammalecte, longues à chercher et les mêmes dans toutes les phrases.
const nativeCache = new Map();
function nativeSuggestions(word) {
    let list = nativeCache.get(word);
    if (!list) {
        list = [...spellChecker.suggest(word, MAX_SUGGESTIONS + 5)].flat().map((w) => w.replace(/’/g, "'"));
        if (nativeCache.size >= SUGGESTION_CACHE_MAX) {
            nativeCache.clear();
        }
        nativeCache.set(word, list);
    }
    return list;
}

// noteCosts : reçoit les propositions et leur coût quand elles viennent des retouches, pas d'une forme sûre.
function computeSpellSuggestions(word, context = {}, noteCosts = null) {
    const known = COMMON_MISSPELLINGS[word.toLowerCase()];
    if (known) {
        return [matchCase(word, known)];
    }
    for (const [wrong, right] of COMMON_MISSPELLED_STEMS) {
        const fixed = word.toLowerCase().startsWith(wrong) ? right + word.toLowerCase().slice(wrong.length) : null;
        if (fixed && spellChecker.isValid(fixed)) {
            return [matchCase(word, fixed)];
        }
    }
    const hyphenated = hyphenatedSuggestions(word, context);
    if (hyphenated.length) {
        return hyphenated;
    }
    const barbarism = barbarismSuggestions(word);
    // Apostrophe droite, comme les retouches : « quoiqu’il » et « quoiqu'il » ne font qu'une suggestion.
    const native = nativeSuggestions(word);
    let scored = [];
    if (word.length <= 25 && editCandidatesBudget > 0) {
        editCandidatesBudget--;
        // Les suggestions de Grammalecte départagent les ex aequo (« potres » → portes avant pitres).
        const nativeRank = new Map(native.map((w, i) => [w.toLowerCase(), i]));
        scored = scoredEditCandidates(word, context)
            .map(([candidate, cost]) => [candidate, cost - (nativeRank.has(candidate) ? 0.15 - 0.02 * Math.min(nativeRank.get(candidate), 5) : 0)])
            .sort((a, b) => a[1] - b[1]);
        c11spNoteEdit(word, context, scored);  // campagne 11 : pour la seconde passe (voir c11spBestEdit)
    }
    // Campagne 13 : forme inventée, dont le radical est vraiment celui d'un verbe (« maintena » → maintint). Pas quand
    // il ne manque au mot que des accents (« repeta » → répéta, pas une autre forme). Un radical à une lettre près
    // (« croivait ») seulement si aucune retouche simple ne donne un verbe à la personne du sujet.
    const invented = c13InventedForm(word, context);
    const accentFix = scored.find(([candidate, cost]) => cost <= 0.5 && stripAccents(candidate) === stripAccents(word.toLowerCase()));
    if (invented && !accentFix && (invented.near !== 0.7 || invented.cost < 1.3)) {
        const others = [...barbarism.list, ...(barbarism.confident ? [] : scored.map(([c]) => matchCase(word, c)))];
        return [...new Set([matchCase(word, invented.form), ...others])].slice(0, MAX_SUGGESTIONS);
    }
    if (barbarism.confident) {
        // « faisez » → faites, sans « baisez » ni « taisez » ; sauf un simple accent oublié (« reparez » → réparez).
        // Campagne 11 : après un auxiliaire, l'accent n'est préféré que s'il donne un participe (« ont
        // participés » → participé, pas « participes »).
        const accent = scored.find(([candidate, cost]) => cost <= 0.5 && stripAccents(candidate) === stripAccents(word.toLowerCase())
            && (!context.auxiliary || spellChecker.getMorph(candidate).some((m) => /:Q/.test(m))));
        return [...new Set([...(accent ? [matchCase(word, accent[0])] : []), ...barbarism.list])].slice(0, MAX_SUGGESTIONS);
    }
    const suggestions = scored.map(([c]) => matchCase(word, c));
    // Formes reconstruites peu sûres : à leur rang parmi les retouches, sinon juste après la première.
    const extra = barbarism.list.filter((c) => !suggestions.includes(c));
    suggestions.splice(Math.min(1, suggestions.length), 0, ...extra);
    suggestions.push(...native);
    // Même mot à la majuscule près (« bruxelles » → Bruxelles), « Ca » → Ça : en tête.
    const near = !context.person && suggestions.find((s) => s !== word && ((s.toLowerCase() === word.toLowerCase() && /^\p{Lu}\p{Ll}/u.test(s)) || (word.toLowerCase() === "ca" && s.toLowerCase() === "ça")));
    if (near) {
        suggestions.unshift(near);
    }
    // Un verbe conjugué d'après son sujet passe devant (« Elle peind » → peint, pas « pend »).
    const verbForm = !context.infinitive && !context.notFinite && (context.person || context.gerund || /(?:at|ât|ûment|îment|âment)$/.test(word)) ? contextVerbForm(word, context) : null;
    if (verbForm) {
        suggestions.unshift(matchCase(word, verbForm.form));
    }
    const list = [...new Set(suggestions.map(repairElision))].filter((s) => !/['’]$/.test(s) && !elisionStem(s));
    if (scored.length || list.length) {
        noteCosts?.(c13Costs(word, list, scored, context));
    }
    return list.slice(0, MAX_SUGGESTIONS);
}

// --- Campagne 13 : classement des propositions d'orthographe par le coût ET par le contexte ---
// Jusque-là, le coût de la faute choisissait cinq propositions, puis le modèle de langue n'en remontait une que
// si elle l'emportait de loin. Le bon mot restait souvent second (« Les supports se kassent », « ce qui se pace
// par un outil »), ou n'arrivait pas dans les cinq. Ici, les deux s'additionnent : coût de la faute (qui compte
// déjà la fréquence du mot) et écart de vraisemblance entre les deux mots voisins, plafonné, sur C13_KEPT
// propositions. S'y ajoutent trois sources que les retouches d'une lettre ne donnent pas :
//   - deux graphies d'un même son dans le mot (« acurance », « silanse », « nouvo ») ;
//   - deux mots collés (« commele » → comme le) ;
//   - le trait d'union oublié avec l'espace (« Avezvous » → Avez-vous, « atil » → a-t-il, « audessus »).
const C13_KEPT = 24;
const C13_CONTEXT_WEIGHT = 0.08;
const C13_CONTEXT_MAX = 10;
// Un écart plus petit ne dit rien (« au 3 janvier inclu » : inclus, inclut) : l'ordre des coûts reste.
const C13_CONTEXT_NOISE = 0.5;
// Chaque mot de plus ajoute un facteur au calcul de vraisemblance : on le rend aux propositions en deux mots.
const C13_EXTRA_WORD = 5;
const C13_ACCENTS_FIRST = 0.6;
const C13_TYPED_ACCENT = 0.2;
const C13_SOUND_SWAPS = [...SOUND_SWAPS, ["ss", "c"], ["c", "ss"], ["ss", "ç"], ["ss", "t"], ["o", "eau"], ["au", "eau"], ["eau", "au"], ["au", "ô"], ["ai", "ê"], ["ei", "ai"], ["ei", "ê"],
    ["e", "ei"], ["j", "g"], ["j", "ge"], ["g", "ge"], ["z", "s"], ["c", "k"], ["am", "an"], ["em", "en"], ["en", "em"], ["an", "am"], ["im", "in"], ["in", "im"], ["om", "on"], ["on", "om"],
    ["y", "i"], ["i", "y"], ["il", "ill"], ["ie", "ille"], ["f", "ph"], ["eu", "œu"], ["èr", "err"], ["èn", "enn"], ["èt", "ett"], ["èl", "ell"], ["ès", "ess"]];

function c13SwapSounds(lower, visit) {
    for (const [from, to] of C13_SOUND_SWAPS) {
        for (let at = lower.indexOf(from); at !== -1; at = lower.indexOf(from, at + 1)) {
            visit(lower.slice(0, at) + to + lower.slice(at + from.length), at === 0 || at + from.length === lower.length);
        }
    }
}

// Mots français d'une ou deux lettres qui peuvent être collés à un autre (ni « es », ni « re », ni « an », que le
// dictionnaire connaît aussi : « en voté » n'explique pas « envoté »).
const C13_SHORT_WORDS = new Set("a à y ai as au ce de du en et eu il je la là le me ne ni on ou où pu sa se si su ta te tu un va vu ça ma".split(" "));
const C13_AFTER_ORDER = new Set(["moi", "toi", "le", "la", "les", "lui", "leur", "nous", "vous", "y", "en"]);
const C13_INVERTED = { tu: "2s", vous: "2p", nous: "1p", il: "3s", elle: "3s", on: "3s", ils: "3p", elles: "3p" };
const C13_HYPHEN_PREFIXES = new Set(["sous", "demi", "semi", "mini", "ex", "vice", "quasi", "non", "mi", "avant", "arrière", "après", "contre"]);

// Deux mots collés, ou un trait d'union oublié : après un impératif (« Dismoi »), entre un verbe et son sujet
// (« Avezvous », « sembletil »), avant « ci » et « là » (« moisci »), avec « même » (« toimême »), après un préfixe
// (« sousonglets »), ou dans un mot composé du dictionnaire (« beauxparents »).
function c13Unglue(lower, add) {
    const usual = (word) => (word.length > 2 || C13_SHORT_WORDS.has(word)) && spellChecker.isValid(word) && !RARE(spellChecker.getMorph(word));
    for (let cut = 1; cut < lower.length; cut++) {
        const left = lower.slice(0, cut);
        const right = lower.slice(cut);
        if (!usual(left)) {
            continue;
        }
        const morphs = spellChecker.getMorph(left);
        const has = (re) => morphs.some((m) => re.test(m));
        // « cejour-là », « cettefois-ci » : le démonstratif et son nom.
        if (/^(?:ce|cet|cette|ces)$/.test(left) && /^\p{L}{3,}-(?:ci|là)$/u.test(right) && spellChecker.isValid(right.slice(0, -3))) {
            add(`${left} ${right}`, 0.1);
        }
        const euphonic = /^t(il|elle|on)$/.exec(right)?.[1];
        if (euphonic && /[ae]$/.test(left) && has(/:V[^/]*:(?:Ip|If|Is)[^/]*:3s/)) {
            add(`${left}-t-${euphonic}`, 0.3 - FREQUENCY_WEIGHT * (commonness(left) - 0.5));
        }
        if (!usual(right)) {
            continue;
        }
        const common = Math.min(commonness(left), commonness(right));
        if (common < 0.2) {
            continue;
        }
        const cost = 0.95 - FREQUENCY_WEIGHT * (common - 0.5);
        if (common >= 0.5) {
            add(`${left} ${right}`, cost);
        }
        const person = C13_INVERTED[right];
        const linked = (C13_AFTER_ORDER.has(right) && has(/:V[^/]*:E/))
            || (person && has(new RegExp(`:V[^/]*:(?:Ip|Iq|If|K|Is|Sp)[^/]*:${person}`)))
            || (/^(?:ci|là)$/.test(right) && has(/:N/))
            || (/^mêmes?$/.test(right) && /^(?:moi|toi|soi|lui|elle|nous|vous|eux|elles)$/.test(left))
            || (C13_HYPHEN_PREFIXES.has(left) && spellChecker.getMorph(right).some((m) => /:N/.test(m)));
        if (spellChecker.isValid(`${left}-${right}`)) {
            add(`${left}-${right}`, Math.min(cost, 0.4));
        } else if (linked) {
            add(`${left}-${right}`, cost - 0.4);
        }
    }
}

// Les mots du dictionnaire à deux lettres près (trois quand le mot est long et que rien de courant n'est plus
// proche), avec leur coût (voir proches.js) : « porfeuille » → portefeuille, « certifacit » → certificat.
const NEAR_MIN = 4;
const NEAR_MAX = 20;
const NEAR_LONG = 9;
const NEAR_COST_MAX = 2.6;
const NEAR_KEPT = 30;
const NEAR_AGREEMENT = 0.25;
const NEAR_AFTER_SINGLE = 0.2;
// Mots cherchés ainsi par appel, comme MAX_EDIT_CANDIDATES_WORDS : un texte anglais vérifié en français n'est fait que
// de mots inconnus.
let nearBudget = 0;
const nearCache = new Map();
function nearForms(word, context) {
    const lower = word.toLowerCase();
    if (lower.length < NEAR_MIN || lower.length > NEAR_MAX || !/^\p{L}+$/u.test(lower)) {
        return [];
    }
    let near = nearCache.get(lower);
    if (!near) {
        if (nearBudget <= 0) {
            return [];
        }
        nearBudget--;
        near = nearestWords(lower);
        if (nearCache.size >= SUGGESTION_CACHE_MAX) {
            nearCache.clear();
        }
        nearCache.set(lower, near);
    }
    // Le bon verbe à la personne de son sujet (« Nos voisins démménage » → déménagent, plus loin du mot écrit que
    // « déménage ») : une marque muette de plus.
    const person = context.person ?? context.subject;
    const agreed = !person ? [] : near.slice(0, 5).flatMap(([form, typed]) => {
        const morphs = spellChecker.getMorph(form);
        const finite = morphs.find((m) => /:V[^/]*:(?:Ip|Iq|If|K)/.test(m));
        if (!finite || morphs.some((m) => /:V/.test(m) && m.includes(person))) {
            return [];
        }
        const right = conj.getConj(finite.slice(1, finite.indexOf("/")), `:${/:(Ip|Iq|If|K)/.exec(finite)[1]}`, person);
        return right && right !== lower && spellChecker.isValid(right) ? [[right, typed, typed + NEAR_AGREEMENT - FREQUENCY_WEIGHT * (commonness(form) - 0.5)]] : [];
    });
    return [...near, ...agreed].filter(([form]) => !form.endsWith("è")).map(([form, , cost]) => [form, cost + placeCost(lower, form, spellChecker.getMorph(form), context, /^\p{Lu}/u.test(word))]);
}

// [[forme, coût de la faute, coût moins la fréquence], …], sans regarder la phrase.
function nearestWords(lower) {
    const rate = (limit) => proches.trouver(lower, limit).flatMap((form) => {
        const typed = form === lower ? Infinity : proches.coutDe(lower, form, NEAR_COST_MAX);
        return typed === Infinity ? [] : [[form, typed, typed - FREQUENCY_WEIGHT * (commonness(form) - 0.5)]];
    }).sort((a, b) => a[2] - b[2]).slice(0, NEAR_KEPT);
    let near = rate(2);
    if (lower.length >= NEAR_LONG && !near.some(([form]) => self.AriaFrequences?.known(form))) {
        near = rate(3);
    }
    return near;
}

// « convoquè », « proclamè » : la 1re personne de l'inversion (« proclamè-je »), que le dictionnaire connaît seule.
// Sans « -je » derrière, c'est un accent faux.
const LONE_GRAVE = /(?<![\p{L}\p{N}'’-])(\p{L}{2,}è)(?![\p{L}\p{N}'’-])/gu;
function loneGraveErrors(line) {
    return [...line.matchAll(LONE_GRAVE)].filter(([word]) => {
        const morphs = spellChecker.getMorph(word);
        return morphs.length > 0 && morphs.every((m) => /:1ś/.test(m));
    }).map((found) => ({ nStart: found.index, nEnd: found.index + found[0].length, sValue: found[0] }));
}

// Les propositions et leur coût : [[mot, coût], …], du moins au plus coûteux.
function c13Costs(word, list, scored, context) {
    const lower = word.toLowerCase();
    const plain = stripAccents(lower);
    const costs = new Map();
    const add = (form, cost) => costs.set(form, Math.min(cost, costs.get(form) ?? Infinity));
    // Quand un simple accent donne un mot, il passe devant les autres retouches, même celles que le sujet appelle
    // (« Les commandes arrivees ce jour » : arrivées, pas « arrivent »). Et un accent tapé, même faux, veut dire
    // qu'il y en a un (« repassê » : repassé, pas « repasse »).
    const accentsOnly = scored.some(([form]) => form.toLowerCase() !== lower && stripAccents(form) === plain && !RARE(spellChecker.getMorph(form)));
    for (const [form, cost] of scored) {
        let extra = 0;
        if (accentsOnly && stripAccents(form.toLowerCase()) !== plain) {
            extra = C13_ACCENTS_FIRST;
        } else if (form.length === lower.length && stripAccents(form.toLowerCase()) === plain) {
            extra = C13_TYPED_ACCENT * [...lower].filter((letter, i) => letter !== stripAccent(letter) && form[i].toLowerCase() === stripAccent(letter)).length;
        }
        add(matchCase(word, form), cost + extra);
    }
    // Ce que le calcul met en tête avant même les retouches (verbe à la personne du sujet, majuscule) le reste.
    if (list[0] && (!accentsOnly || list[0].toLowerCase() === lower) && list[0] !== (scored[0] && matchCase(word, scored[0][0]))) {
        // (La même graphie à la majuscule près, « alger » → Alger, est plus sûre que toute autre lettre.)
        add(list[0], (scored[0]?.[1] ?? 1) - (list[0].toLowerCase() === lower ? 1.2 : 0.1));
    }
    // Propositions de Grammalecte que nos retouches n'ont pas : plusieurs lettres de différence.
    list.forEach((form, rank) => {
        if (!costs.has(form)) {
            add(form, 1.7 + 0.03 * rank - FREQUENCY_WEIGHT * ((form.includes(" ") ? 0.45 : commonness(form)) - 0.5));
        }
    });
    if (lower.length >= 4 && lower.length <= 16) {
        const known = new Set([lower, ...[...costs.keys()].map((form) => form.toLowerCase())]);
        const consider = (form, cost) => {
            if (known.has(form)) {
                return;
            }
            known.add(form);
            if (!spellChecker.isValid(form)) {
                return;
            }
            const morphs = spellChecker.getMorph(form);
            const agrees = context.person && morphs.some((m) => /:V/.test(m) && m.includes(context.person));
            add(matchCase(word, form), cost - FREQUENCY_WEIGHT * (commonness(form) - 0.5) + (RARE(morphs) ? 0.4 : 0) - (agrees ? 0.7 : 0));
        };
        // Une graphie du même son coûte 0,45 (0,7 au bord du mot) ; la seconde 0,55 (0,8) ; un accent de plus 0,35.
        const once = [];
        c13SwapSounds(lower, (form, edge) => once.push([form, edge ? 0.7 : 0.45]));
        for (const [form, cost] of once) {
            consider(form, cost);
        }
        for (const [form, cost] of once) {
            for (const variant of accentVariants(form)) {
                consider(variant, cost + 0.35);
            }
            c13SwapSounds(form, (twice, edge) => consider(twice, cost + (edge ? 0.8 : 0.55)));
        }
    }
    // Quand un seul geste donne déjà un mot courant (« vétifiées » → vérifiées), deux gestes sont moins probables.
    const single = scored.some(([form, cost]) => cost <= 1.1 && self.AriaFrequences?.known(form)) ? new Set(scored.map(([form]) => form.toLowerCase())) : null;
    for (const [form, near] of nearForms(word, context)) {
        const cost = near + (single && !single.has(form) ? NEAR_AFTER_SINGLE : 0);
        add(matchCase(word, form), cost + (accentsOnly && stripAccents(form) !== plain ? C13_ACCENTS_FIRST : 0));
    }
    if (lower.length >= 4 && lower.length <= 24) {
        c13Unglue(lower, (form, cost) => costs.set(matchCase(word, form), cost));
    }
    // Les mêmes mots avec le trait d'union passent devant l'espace seul.
    for (const form of [...costs.keys()].filter((f) => f.includes(" "))) {
        const linked = costs.get(form.replace(/ /g, "-"));
        if (linked !== undefined) {
            costs.set(form, Math.max(costs.get(form), linked + 0.5));
        }
    }
    return [...costs].filter(([form]) => form !== word && !/['’]$/.test(form) && !elisionStem(form)).sort((a, b) => a[1] - b[1]).slice(0, C13_KEPT);
}

// Les propositions dans l'ordre du coût et du contexte, ou null quand le mot a une forme sûre (barbarisme, verbe
// reconstruit) ou que le modèle de langue manque.
function c13RankInContext(line, start, end, word, context) {
    const costs = c13CostCache.get(spellingKey(word, context));
    if (!costs?.length || !loadNgrams()) {
        return null;
    }
    // Le contexte s'arrête aux ponctuations fortes, comme pour contextRerank.
    const before = c11cjTail(line.slice(0, start)).split(/[.!?;:\n]/).at(-1);
    const after = line.slice(end, end + 120).split(/[.!?;:\n]/)[0];
    const likely = (form) => self.AriaNgrammes.score("fr", before, form, after) + C13_EXTRA_WORD * (self.AriaNgrammes.tokens(form, "fr").length - 1);
    const scored = costs.map(([form, cost]) => ({ form, cost, value: form.includes("-") ? Math.max(likely(form), likely(form.replace(/-/g, " "))) : likely(form) }));
    const top = Math.max(...scored.map((x) => x.value));
    const total = (x) => x.cost + C13_CONTEXT_WEIGHT * Math.max(0, Math.min(C13_CONTEXT_MAX, top - x.value) - C13_CONTEXT_NOISE);
    return scored.sort((a, b) => total(a) - total(b)).map((x) => x.form).slice(0, MAX_SUGGESTIONS);
}

// « jusqu », « quelqu », « presqu » : des morceaux d'élision, jamais une correction à eux seuls.
function elisionStem(word) {
    const morphs = spellChecker.getMorph(word.toLowerCase());
    return morphs.length > 0 && morphs.every((m) => /:F\//.test(m));
}

// « lorsqu il », « presqu arrivé » (suggestions de Grammalecte) : l'apostrophe quand l'élision se fait
// (lorsqu'il), sinon le mot entier (presque arrivé).
function repairElision(suggestion) {
    const split = /^(\S+) (\S+)$/.exec(suggestion);
    if (!split || !elisionStem(split[1])) {
        return suggestion;
    }
    const joined = `${split[1]}'${split[2]}`;
    return ELISION_START.test(split[2]) && elisionFits(joined.toLowerCase(), split[2]) ? joined : `${split[1]}e ${split[2]}`;
}

const stripAccents = (text) => [...text].map(stripAccent).join("");

// --- Accords liés : une seule vague, des corrections complètes ---
// Grammalecte signale souvent un même accord en plusieurs morceaux :
//   « au matins »           → « au » → aux, « matins » → matin (deux options contradictoires)
//   « Les enfant sont prêt » → « enfant » → enfants, puis « prêt » → prêts (les deux à faire)
// On réunit les fautes liées (l'explication de l'une cite le mot de l'autre) et on cherche
// les phrases entièrement corrigées : on applique les suggestions une à une et on refait
// analyser le passage par Grammalecte, jusqu'à ce qu'il n'y trouve plus rien.
// On souligne alors tout le passage et on propose ces versions complètes.

const MAX_SUGGESTIONS_PER_ERROR = 3;
const MAX_FIX_DEPTH = 4;
const MAX_PARSES_PER_CLUSTER = 40;
const MAX_SOLUTIONS = 3;
const SENTENCE_END = /[.!?…]/;
const solutionCache = new Map();
const SOLUTION_CACHE_MAX = 500;
const quote = (word) => `« ${word} »`;

// Grammalecte cite les mots entre “…” ou « … » (avec des espaces insécables).
function mentions(line, part, other) {
    const word = line.slice(other.start, other.end).trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return word !== "" && new RegExp(`[“«]\\s*${word}\\s*[”»]`).test(part.message);
}

function sentenceBounds(line, start, end) {
    let from = start;
    while (from > 0 && !SENTENCE_END.test(line[from - 1])) {
        from--;
    }
    let to = end;
    while (to < line.length && !SENTENCE_END.test(line[to])) {
        to++;
    }
    return [from, Math.min(line.length, to + 1)];
}

function clusters(line, errors) {
    const parent = errors.map((_, i) => i);
    const find = (i) => (parent[i] === i ? i : (parent[i] = find(parent[i])));
    for (let i = 0; i < errors.length; i++) {
        for (let j = i + 1; j < errors.length; j++) {
            const [si] = sentenceBounds(line, errors[i].start, errors[i].end);
            const [sj] = sentenceBounds(line, errors[j].start, errors[j].end);
            if (si === sj && (mentions(line, errors[i], errors[j]) || mentions(line, errors[j], errors[i]))) {
                parent[find(i)] = find(j);
            }
        }
    }
    const groups = new Map();
    errors.forEach((error, i) => {
        const root = find(i);
        groups.set(root, [...(groups.get(root) ?? []), error]);
    });
    return [...groups.values()];
}

// Recherche en largeur des versions du passage sans faute (les moins modifiées d'abord).
function solveRegion(sentence, regionStart, regionEnd) {
    const key = `${sentence}|${regionStart}|${regionEnd}`;
    if (solutionCache.has(key)) {
        return solutionCache.get(key);
    }
    const queue = [{ text: sentence, end: regionEnd, depth: 0 }];
    const seen = new Set([sentence]);
    const solutions = [];
    let parses = 0;
    while (queue.length > 0 && parses < MAX_PARSES_PER_CLUSTER && solutions.length < MAX_SOLUTIONS) {
        const node = queue.shift();
        parses++;
        const errors = gc_engine.parse(node.text, "FR", false, null, false)
            .filter((e) => e.nStart >= regionStart && e.nEnd <= node.end);
        if (errors.length === 0) {
            if (node.depth > 0) {
                solutions.push(node.text.slice(regionStart, node.end));
            }
            continue;
        }
        if (node.depth >= MAX_FIX_DEPTH) {
            continue;
        }
        for (const error of errors) {
            for (const suggestion of (error.aSuggestions || []).filter((sugg) => sugg !== "").slice(0, MAX_SUGGESTIONS_PER_ERROR)) {
                const text = node.text.slice(0, error.nStart) + suggestion + node.text.slice(error.nEnd);
                if (!seen.has(text)) {
                    seen.add(text);
                    const delta = suggestion.length - (error.nEnd - error.nStart);
                    queue.push({ text, end: node.end + delta, depth: node.depth + 1 });
                }
            }
        }
    }
    const result = [...new Set(solutions)];
    if (solutionCache.size >= SOLUTION_CACHE_MAX) {
        solutionCache.delete(solutionCache.keys().next().value);
    }
    solutionCache.set(key, result);
    return result;
}

function levenshtein(a, b) {
    let previous = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
        const current = [i];
        for (let j = 1; j <= b.length; j++) {
            current[j] = Math.min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        }
        previous = current;
    }
    return previous[b.length];
}

// Écarte les versions où un mot change de nature (« maisons » → « méson ») :
// un accord ne touche que la fin des mots.
function plausible(original, candidate) {
    const before = original.trim().split(/\s+/);
    const after = candidate.trim().split(/\s+/);
    if (before.length !== after.length) {
        return true;
    }
    return before.every((word, i) => {
        const other = after[i];
        if (word === other || word.length <= 3 || other.length <= 3) {
            return true;
        }
        let prefix = 0;
        while (prefix < word.length && word[prefix].toLowerCase() === other[prefix]?.toLowerCase()) {
            prefix++;
        }
        return prefix >= Math.min(word.length, other.length) - 2;
    });
}

// Les corrections les plus proches du texte d'origine d'abord ; on écarte celles qui s'en éloignent trop.
function rankSolutions(original, solutions) {
    const scored = solutions
        .filter((solution) => plausible(original, solution))
        .map((solution) => ({ solution, distance: levenshtein(original, solution) }))
        .sort((a, b) => a.distance - b.distance);
    if (scored.length === 0) {
        return [];
    }
    const limit = scored[0].distance * 2 + 2;
    return scored.filter((s) => s.distance <= limit).map((s) => s.solution);
}

function buildMerged(line, parts, start, end) {
    const [from, to] = sentenceBounds(line, start, end);
    let solutions = rankSolutions(line.slice(start, end), solveRegion(line.slice(from, to), start - from, end - from));
    if (solutions.length === 0) {
        return null;
    }
    // « Leurs voiture est en panne » : « Leurs voitures » corrige le passage mais fâche le verbe ; on
    // préfère les versions qui laissent toute la phrase sans faute (« Leur voiture est… »).
    if (solutions.length > 1) {
        const sentence = line.slice(from, to);
        const errorsWith = (solution) => gc_engine.parse(sentence.slice(0, start - from) + solution + sentence.slice(end - from), "FR", false, null, false).length;
        // Dans un accord, c'est plus souvent le déterminant ou l'adjectif qui est faux que le nom
        // (« quel heure » → quelle heure, pas « quel heurt ») : on compte les noms modifiés.
        const before = line.slice(start, end).trim().split(/\s+/);
        const nounsChanged = (solution) => solution.trim().split(/\s+/).filter((word, k) => before[k] && word !== before[k] && word !== `${before[k]}s` && word !== `${before[k]}x`
            && spellChecker.getMorph(before[k].replace(/^[A-ZÀ-Ý]/, (c) => c.toLowerCase())).some((m) => /:N/.test(m)) && !spellChecker.getMorph(before[k].toLowerCase()).some((m) => /:[DA]/.test(m))).length;
        const scored = solutions.map((solution, index) => ({ solution, index, errors: errorsWith(solution), nouns: nounsChanged(solution) }));
        solutions = scored.sort((a, b) => a.errors - b.errors || a.nouns - b.nouns || a.index - b.index).map((x) => x.solution);
    }
    // Campagne 10 : le genre qu'une règle d'Aria a trouvé pour un participe passe dans la correction
    // d'ensemble, où Grammalecte ne propose que le masculin (« Les demandes reçues… ne pourrons pas être
    // traité » → pourront pas être traitées, pas « traités »).
    const region = line.slice(start, end).split(/\s+/);
    for (const part of parts.filter((p) => p.ariaGender && p.ariaGender.start >= start && p.ariaGender.end <= end)) {
        const k = line.slice(start, part.ariaGender.start).split(/\s+/).length - 1;
        const variants = solutions.map((solution) => {
            const words = solution.split(/\s+/);
            const word = words[k];
            const stem = (w) => w.replace(/e?s?$/, "");
            if (words.length !== region.length || !word || word === part.ariaGender.text || stem(word) !== stem(part.ariaGender.text)) {
                return null;
            }
            return solution.split(/(\s+)/).map((piece, n) => (n === 2 * k ? part.ariaGender.text : piece)).join("");
        }).filter(Boolean);
        if (variants.length) {
            solutions = [...new Set([variants[0], ...solutions])];
        }
    }
    // « Elles montre » : on corrige d'abord le verbe (Elles montrent) plutôt que le pronom (Elle montre).
    const firstWord = line.slice(start, end).trim().split(/\s+/)[0];
    if (/^(il|elle|ils|elles)$/i.test(firstWord)) {
        const keeps = (solution) => (solution.trim().split(/\s+/)[0] === firstWord ? 1 : 0);
        solutions = [...solutions].sort((a, b) => keeps(b) - keeps(a));
    }
    const words = [...new Set(parts.map((part) => quote(line.slice(part.start, part.end).trim())))];
    const list = words.length > 1 ? `${words.slice(0, -1).join(", ")} et ${words.at(-1)}` : words[0];
    const verb = words.length > 1 ? "ne s'accordent pas" : ": l'accord se répercute sur la suite de la phrase";
    return {
        start,
        end,
        // (Campagne 15 : des remarques de mise en forme regroupées restent de la mise en forme.)
        kind: parts.every((part) => part.kind === "typographie") ? "typographie" : "grammaire",
        detail: [...new Set(parts.map((part) => part.detail))].join("+"),
        message: `${list} ${verb}. ${solutions.length > 1 ? "Choisis la correction à garder." : "Voici la correction complète."}`,
        suggestions: solutions,
        rule: parts.map((part) => part.rule).join("+"),
    };
}

function mergeCluster(line, unsortedParts) {
    const parts = [...unsortedParts].sort((a, b) => a.start - b.start);
    const start = Math.min(...parts.map((p) => p.start));
    const end = Math.max(...parts.map((p) => p.end));
    const merged = buildMerged(line, parts, start, end);
    return merged ? [merged] : parts;  // pas de version entièrement correcte : fautes séparées
}

// Accord en cascade : corriger « enfant » en « enfants » fait apparaître « mange » → « mangent ».
// On applique la première suggestion, on refait analyser la phrase, et si de nouvelles fautes
// surgissent, on souligne tout le passage concerné avec la phrase entièrement corrigée.
const cascadeCache = new Map();

function cascadeEnd(line, error) {
    const suggestion = error.suggestions.find((sugg) => sugg !== "");
    if (suggestion === undefined) {
        return null;
    }
    const [from, to] = sentenceBounds(line, error.start, error.end);
    const sentence = line.slice(from, to);
    const key = `${sentence}|${error.start - from}|${error.end - from}|${suggestion}`;
    if (cascadeCache.has(key)) {
        const cached = cascadeCache.get(key);
        return cached === null ? null : cached + from;
    }
    const localStart = error.start - from;
    const localEnd = error.end - from;
    const before = new Set(gc_engine.parse(sentence, "FR", false, null, false).map((e) => `${e.nStart}:${e.nEnd}`));
    const fixed = sentence.slice(0, localStart) + suggestion + sentence.slice(localEnd);
    const delta = suggestion.length - (localEnd - localStart);
    let end = null;
    for (const e of gc_engine.parse(fixed, "FR", false, null, false)) {
        if (e.nStart < localEnd + delta && e.nEnd > localStart) {
            continue;  // la correction elle-même
        }
        // Positions ramenées dans le texte d'origine.
        const start0 = e.nStart >= localEnd + delta ? e.nStart - delta : e.nStart;
        const end0 = e.nEnd >= localEnd + delta ? e.nEnd - delta : e.nEnd;
        if (!before.has(`${start0}:${end0}`) && start0 >= localEnd) {
            end = Math.max(end ?? 0, end0);
        }
    }
    if (cascadeCache.size >= SOLUTION_CACHE_MAX) {
        cascadeCache.delete(cascadeCache.keys().next().value);
    }
    cascadeCache.set(key, end);
    return end === null ? null : end + from;
}

function groupLinkedErrors(line, errors) {
    const groups = clusters(line, errors).sort((a, b) => Math.min(...a.map((e) => e.start)) - Math.min(...b.map((e) => e.start)));
    const result = [];
    let consumedUntil = -1;
    for (const group of groups) {
        const groupStart = Math.min(...group.map((e) => e.start));
        if (groupStart < consumedUntil) {
            continue;  // déjà couverte par un passage regroupé
        }
        if (group.length > 1) {
            const merged = mergeCluster(line, group);
            result.push(...merged);
            consumedUntil = Math.max(...merged.map((m) => m.end));
            continue;
        }
        const [error] = group;
        const end = cascadeEnd(line, error);
        if (end !== null) {
            const inside = errors.filter((e) => e.start >= error.start && e.end <= end);
            const merged = buildMerged(line, inside, error.start, end);
            if (merged) {
                result.push(merged);
                consumedUntil = end;
                continue;
            }
        }
        result.push(error);
        consumedUntil = error.end;
    }
    return result.sort((a, b) => a.start - b.start);
}

// --- Synonymes ---
// Thésaurus fourni avec Grammalecte, chargé au premier usage (environ 6 Mo).
// Il ne connaît que les formes de base (« marcher », « serveur ») : pour « marchait » ou
// « serveurs », on cherche le lemme et on accorde chaque synonyme comme le mot d'origine.
let thesaurus = null;
const MAX_SYNONYM_GROUPS = 8;

function loadThesaurus() {
    if (!thesaurus) {
        thesaurus = new Map();
        for (const file of ["fr/thesaurus1_data.json", "fr/thesaurus2_data.json"]) {
            for (const [word, groups] of Object.entries(JSON.parse(helpers.loadFile(BASE + file)))) {
                thesaurus.set(word, groups);
            }
        }
    }
    return thesaurus;
}

// « (Adjectif Nom) » → « adjectif, nom » ; les étiquettes inconnues (« (?) ») sont laissées vides.
function posLabel(raw) {
    const words = String(raw).replace(/[()]/g, "").toLowerCase().split(/\s+/)
        .map((w) => ({ adj: "adjectif", interj: "interjection", preposition: "préposition" }[w] ?? w))
        .filter((w) => /^(nom|verbe|adjectif|adverbe|pronom|préposition|conjonction|interjection|déterminant|determinant)$/.test(w));
    return [...new Set(words.map((w) => w.replace("determinant", "déterminant")))].join(", ");
}

const firstOf = (list) => (list ? list.split("|")[0] : "");

// Met le synonyme (forme de base) à la même forme que le mot d'origine, d'après ses étiquettes.
function inflect(synonym, tags) {
    if (/:Y/.test(tags) || (!/:V/.test(tags) && /:[me]:[si]/.test(tags) && !/:[fp]/.test(tags.replace(/:[me]:[si]/, "")))) {
        return synonym;  // infinitif, ou masculin singulier : rien à changer
    }
    if (/\s/.test(synonym)) {
        return null;  // locution : on ne sait pas l'accorder proprement
    }
    let form = "";
    if (/:V/.test(tags)) {
        if (!conj.isVerb(synonym)) {
            return null;
        }
        if (/:Q/.test(tags)) {
            const [, gender = "m", number = "s"] = /:([mfe]):([spi])/.exec(tags) ?? [];
            form = conj.getConj(synonym, ":Q", `:${gender === "f" ? "f" : "m"}:${number === "p" ? "p" : "s"}`);
        } else {
            const tense = /:(Ip|Iq|Is|If|K|Sp|Sq|E)/.exec(tags)?.[1];
            const persons = tags.match(/:[123][sp]/g) ?? [];
            const who = persons.includes(":3s") ? ":3s" : persons[0];
            form = tense && who ? conj.getConj(synonym, `:${tense}`, who) : "";
        }
    } else if (/:[NA]/.test(tags)) {
        const feminine = /:f/.test(tags);
        const plural = /:p/.test(tags);
        const synonymMorph = spellChecker.getMorph(synonym);
        if (/:A/.test(tags)) {
            const adjective = synonymMorph.filter((m) => /:A/.test(m) && !/:V/.test(m));
            if (adjective.length === 0) {
                return null;  // « bien » (adverbe) ne s'accorde pas comme « belles »
            }
            if (adjective.some((m) => /:e:i/.test(m))) {
                form = synonym;  // adjectif invariable (« bien », « super »)
            } else if (feminine) {
                form = firstOf(plural ? suggFemPlur(synonym) : suggFemSing(synonym));
            } else {
                form = plural ? firstOf(suggMasPlur(synonym)) || (/[sx]$/.test(synonym) ? synonym : "") : synonym;
            }
        } else if (!synonymMorph.some((m) => /:N/.test(m))) {
            return null;
        } else {
            form = plural ? firstOf(suggPlur(synonym, true)) : synonym;
        }
    }
    return form && spellChecker.isValid(form) ? form : null;
}

// Groupes d'une entrée du thésaurus, sans le mot lui-même et sans les groupes en double.
function addGroups(groups, label, words, word) {
    const lower = word.toLowerCase();
    const list = [...new Set(words.map((w) => w.replace(/\s+/gu, " ").trim()))].filter((w) => w && w.toLowerCase() !== lower);
    // Un groupe déjà contenu dans un autre (le thésaurus répète parfois une liste) est sauté.
    if (list.length && !groups.some((g) => list.every((w) => g.words.includes(w)))) {
        groups.push({ pos: label, words: list });
        return true;
    }
    return false;
}

function synonyms(word) {
    const data = loadThesaurus();
    // « l'écran » → « écran » ; « qu'importe » → « importe ».
    const clean = word.trim().replace(/’/g, "'").replace(/^(?:[ldjmnstc]|qu|jusqu|lorsqu|puisqu)'(?=\p{L})/iu, "");
    const lookup = (w) => data.get(w) ?? data.get(w.toLowerCase());
    const groups = [];
    const lemmas = [];
    // 1. L'entrée du mot tel quel (« grande », « rapide »).
    const exact = lookup(clean);
    if (exact) {
        for (const [pos, words] of exact) {
            addGroups(groups, posLabel(pos), words, clean);
        }
        if (groups.length) {
            lemmas.push(clean);
        }
    }
    // 2. Les lemmes (« grande » → « grand », « marchait » → « marcher »), synonymes accordés comme le mot.
    let inflected = false;
    const morphs = [...new Set([...spellChecker.getMorph(clean), ...spellChecker.getMorph(clean.toLowerCase())])];
    for (const morph of morphs) {
        const lemma = morph.slice(1, morph.indexOf("/"));
        const tags = morph.slice(morph.indexOf("/") + 1);
        if (!lemma || lemma.toLowerCase() === clean.toLowerCase()) {
            continue;
        }
        const entry = lookup(lemma);
        if (!entry) {
            continue;
        }
        const category = /:V/.test(tags) ? "verbe" : /:N/.test(tags) ? "nom" : /:A/.test(tags) ? "adjectif" : /:W/.test(tags) ? "adverbe" : null;
        for (const [pos, list] of entry) {
            const label = posLabel(pos);
            if (category && label && !label.includes(category) && !(category === "nom" && label.includes("adjectif")) && !(category === "adjectif" && label.includes("nom"))) {
                continue;
            }
            const words = list.map((syn) => inflect(syn, tags)).filter(Boolean);
            if (addGroups(groups, label, words, clean)) {
                inflected = true;
                if (!lemmas.includes(lemma)) {
                    lemmas.push(lemma);
                }
            }
        }
    }
    return { word: clean, lemma: lemmas.join(", ") || clean, inflected, groups: groups.slice(0, MAX_SYNONYM_GROUPS) };
}

// --- Conjugueur ---
// Module de conjugaison de Grammalecte (classe Verb). On accepte aussi une forme conjuguée
// (« marchait » → « marcher ») et un verbe pronominal (« se lever », « s'asseoir »).
function findInfinitive(input) {
    let word = input.trim().replace(/’/g, "'").replace(/\s+/g, " ");
    let pronominal = false;
    const pro = /^(?:se |s')(.+)$/iu.exec(word);
    if (pro) {
        word = pro[1];
        pronominal = true;
    }
    const candidates = [word, word.toLowerCase()];
    for (const candidate of candidates) {
        if (conj.isVerb(candidate)) {
            return { infinitive: candidate, pronominal, fromForm: false };
        }
    }
    const lemmas = [];
    const present = new Set();
    for (const candidate of candidates) {
        for (const morph of spellChecker.getMorph(candidate)) {
            const lemma = morph.slice(1, morph.indexOf("/"));
            if (/:V/.test(morph) && conj.isVerb(lemma) && !lemmas.includes(lemma)) {
                lemmas.push(lemma);
            }
            if (/:V.*:Ip/.test(morph)) {
                present.add(lemma);
            }
        }
    }
    // La même forme pour deux verbes : le présent d'abord (« vis » : vivre avant voir), et le verbe courant (« suis » :
    // être avant suivre, « faut » : falloir avant faillir).
    const rank = (lemma) => (["être", "falloir"].includes(lemma) ? 2 : 0) + (present.has(lemma) ? 1 : 0);
    lemmas.sort((a, b) => rank(b) - rank(a));
    return lemmas.length ? { infinitive: lemmas[0], others: lemmas.slice(1), pronominal, fromForm: true } : null;
}

function conjugate(input, options = {}) {
    if (!String(input ?? "").trim()) {
        throw new Error("Aucun verbe à conjuguer.");
    }
    const found = findInfinitive(String(input).slice(0, 60));
    if (!found) {
        // Proposer des verbes proches (« conjuger » → « conjuguer »).
        const word = String(input).trim().toLowerCase();
        const suggestions = spellSuggestions(word, { infinitive: true }).filter((w) => conj.isVerb(w)).slice(0, 5);
        return { found: false, input: String(input).trim(), suggestions };
    }
    const verb = new Verb(found.infinitive);
    // Pronominal : impossible (-1), possible (0), obligatoire (1), cas particuliers (2).
    const pronominal = verb.nPronominable === 1 || (verb.nPronominable !== -1 && (options.pronominal || found.pronominal));
    const negative = !!options.negative;
    const compound = !!options.compound;
    const interrogative = !!options.interrogative;
    const feminine = !!options.feminine;
    const t = verb.createConjTable(pronominal, negative, compound, interrogative, feminine);
    const persons = (prefix, count = 6) => Array.from({ length: count }, (_, i) => t[`${prefix}${i + 1}`] ?? "");
    const tense = (title, prefix, count) => (t[title] ? { name: t[title], forms: persons(prefix, count) } : null);
    const moods = [
        { name: "Indicatif", tenses: [tense("t_ipre", "ipre"), tense("t_iimp", "iimp"), tense("t_ipsi", "ipsi"), tense("t_ifut", "ifut")] },
        { name: "Subjonctif", tenses: [tense("t_spre", "spre"), tense("t_simp", "simp")] },
        { name: "Conditionnel", tenses: [tense("t_conda", "conda"), tense("t_condb", "condb")] },
        { name: "Impératif", tenses: [tense("t_impe", "impe", 3)] },
    ].map((mood) => ({ ...mood, tenses: mood.tenses.filter((x) => x && x.forms.some(Boolean)) })).filter((mood) => mood.tenses.length);
    return {
        found: true,
        input: String(input).trim(),
        infinitive: found.infinitive,
        others: found.others ?? [],
        fromForm: found.fromForm,
        info: verb.sInfo,
        // « se lever » : je me suis levé.
        auxiliary: pronominal ? "être" : verb.sVerbAux,
        pronominable: verb.nPronominable,
        incomplete: verb.bUncomplete,
        options: { pronominal, negative, compound, interrogative, feminine },
        infinitiveForm: t.infi,
        presentParticiple: t.ppre,
        pastParticiples: [t.ppas1, t.ppas2, t.ppas3, t.ppas4].filter(Boolean),
        moods,
    };
}

// --- Répétitions ---
// Même mot plein (nom, adjectif, verbe, adverbe en -ment) revenu à moins de « distance » mots,
// comparé par lemme (« serveur » / « serveurs », « redémarre » / « redémarré »). On souligne
// la répétition, pas la première occurrence, et on propose des synonymes accordés.
const REPEAT_WORD = /[\p{L}]+(?:[-'’][\p{L}]+)*/gu;
// Verbes trop courants pour qu'une répétition gêne (« il faut… il faut… »).
const COMMON_VERBS = new Set(["être", "avoir", "faire", "aller", "pouvoir", "devoir", "vouloir", "falloir", "savoir", "dire", "mettre", "prendre", "venir", "voir", "donner", "passer"]);
const MAX_REPEAT_SYNONYMS = 4;  // le thésaurus mêle les sens : les premiers sont les plus sûrs
// Unités et mesures : « huit heures… deux heures » n'est pas une maladresse.
const REPEAT_UNITS = new Set(["heure", "minute", "seconde", "jour", "semaine", "mois", "année", "fois", "euro", "dollar", "mètre", "kilomètre", "gramme", "kilo", "litre", "pourcent", "octet", "mégaoctet", "gigaoctet", "page", "ligne"]);
const NUMBER_WORD = /^(\d+([.,]\d+)?|un|une|deux|trois|quatre|cinq|six|sept|huit|neuf|dix|onze|douze|treize|quatorze|quinze|seize|vingt|trente|quarante|cinquante|soixante|cent|cents|mille|plusieurs|quelques)$/i;

function contentLemma(word, sentenceStart) {
    if (word.length < 4 || (word === word.toUpperCase() && /\p{Lu}/u.test(word))) {
        return null;  // mots courts, sigles (VLAN, DNS)
    }
    if (/^\p{Lu}/u.test(word) && !sentenceStart) {
        return null;  // nom propre (Captur, Elegoo)
    }
    const morphs = spellChecker.getMorph(word).concat(sentenceStart ? spellChecker.getMorph(word.toLowerCase()) : []);
    if (morphs.length === 0 || morphs.some((m) => /:[MG]/.test(m) && !/:[NAV]/.test(m))) {
        return null;  // inconnu, nom propre, mot grammatical
    }
    // Un mot dont une lecture est grammaticale (« son », « bien ») est laissé de côté.
    if (morphs.some((m) => /:G/.test(m))) {
        return null;
    }
    const lemmas = new Set();
    for (const m of morphs) {
        const lemma = m.slice(1, m.indexOf("/"));
        if (/:V/.test(m)) {
            if (COMMON_VERBS.has(lemma)) {
                return null;
            }
            lemmas.add(lemma);
        } else if (/:[NA]/.test(m) || (/:W/.test(m) && /ment$/.test(lemma))) {
            lemmas.add(lemma.toLowerCase());
        }
    }
    if (lemmas.size === 0) {
        return null;
    }
    const lemma = [...lemmas].sort((a, b) => a.length - b.length || a.localeCompare(b))[0];
    return lemma.length >= 4 ? lemma : null;
}

function repetitionSynonyms(word) {
    try {
        const result = synonyms(word);
        return [...new Set(result.groups.flatMap((g) => g.words))].filter((w) => !/\s/.test(w)).slice(0, MAX_REPEAT_SYNONYMS);
    } catch {
        return [];
    }
}

function findRepetitions(text, distance, taken) {
    const words = [];
    let previousEnd = 0;
    for (const match of text.matchAll(REPEAT_WORD)) {
        const between = text.slice(previousEnd, match.index);
        const sentenceStart = words.length === 0 || /[.!?…\n]\s*$/.test(between);
        words.push({ text: match[0], start: match.index, end: match.index + match[0].length, sentenceStart });
        previousEnd = match.index + match[0].length;
    }
    const lastSeen = new Map();  // lemme → indice du mot
    const results = [];
    words.forEach((word, index) => {
        // « l'écran » : on regarde le mot après l'élision.
        const elided = /^(?:[ldjmnstc]|qu|jusqu|lorsqu|puisqu)['’](.+)$/iu.exec(word.text);
        const surface = elided ? elided[1] : word.text;
        const start = elided ? word.end - surface.length : word.start;
        const lemma = contentLemma(surface, word.sentenceStart);
        if (!lemma || REPEAT_UNITS.has(lemma)) {
            return;
        }
        const before = lastSeen.get(lemma);
        lastSeen.set(lemma, index);
        if (before === undefined || index - before > distance) {
            return;
        }
        if (taken.some((m) => start < m.end && word.end > m.start)) {
            return;  // déjà soulignée pour une autre faute
        }
        const gap = index - before;
        results.push({
            start,
            end: word.end,
            kind: "style",
            detail: "répétition",
            message: `«\u00a0${words[before].text.replace(/^(?:[ldjmnstc]|qu|jusqu|lorsqu|puisqu)['’]/iu, "")}\u00a0» est déjà employé ${gap} mot${gap > 1 ? "s" : ""} plus tôt. Un synonyme ?`,
            suggestions: repetitionSynonyms(surface),
            rule: "aria_repetition",
        });
    });
    return results;
}

// --- Homophones ---
// Nos règles (homophones.js) complètent Grammalecte. Quand l'une se déclenche, la
// phrase est réanalysée avec la correction : les fautes que Grammalecte signalait
// à cause du mauvais homophone (« Il ces trompé » → « trompé » à mettre au pluriel)
// disparaissent alors, et on les retire.
const sameFix = (error, fix) => error.suggestions.some((sugg) => sugg.toLowerCase().replace("’", "'") === fix.toLowerCase().replace("’", "'"));

function addHomophones(line, grammar) {
    const all = homophones.find(line, { formal: formalMode });
    // Grammalecte a déjà vu la faute et propose notre correction, mais pas en premier
    // (« Il et parti » → ait, est, hait) : on la remonte en tête.
    // Accord d'un participe : Grammalecte ne voit pas toujours le genre du nom repris (« Ces vidéos,
    // tu les as regardé » → regardés) ; la règle d'Aria, qui a trouvé le nom, donne le bon genre.
    const genderOnly = (a, b) => a && b && a !== b && a.replace(/e?s?$/, "") === b.replace(/e?s?$/, "");
    for (const h of all) {
        for (const e of grammar) {
            if (e.start <= h.start && e.end >= h.end && sameFix(e, h.suggestions[0]) && !sameFix({ suggestions: e.suggestions.slice(0, 1) }, h.suggestions[0])) {
                const fix = e.suggestions.find((sugg) => sameFix({ suggestions: [sugg] }, h.suggestions[0]));
                e.suggestions = [fix, ...e.suggestions.filter((sugg) => sugg !== fix)];
            } else if (e.start === h.start && e.end === h.end && /_(ppas_cod_avant|accord_attribut|ppas_relative)$/.test(h.rule) && genderOnly(e.suggestions[0], h.suggestions[0])) {
                e.suggestions = [h.suggestions[0], ...e.suggestions.filter((sugg) => sugg !== h.suggestions[0])];
                // Campagne 10 : retenu pour une correction d'ensemble éventuelle (voir buildMerged).
                e.ariaGender = { start: h.start, end: h.end, text: h.suggestions[0] };
            }
        }
    }
    // Accords de participe que nos règles jugent justes (« elles se sont parlé ») : on retire
    // la faute signalée par Grammalecte.
    // Un veto « inside » ne retire que les fautes comprises dans le passage (« en vert sauge » : la faute
    // sur « vert » ; une faute qui déborde sur le nom d'avant, « les chaise bleu marine », reste).
    const vetoes = all.vetoes ?? [];
    const vetoed = (e, v) => (v.inside ? e.start >= v.start && e.end <= v.end : e.start < v.end && e.end > v.start) && (v.rule ?? /ppas/).test(e.rule);
    grammar = grammar.filter((e) => !vetoes.some((v) => vetoed(e, v)));
    // Nos corrections passent toujours devant : la phrase est réanalysée avec elles, et les fautes de
    // Grammalecte qu'elles règlent disparaissent (même quand Grammalecte proposait la même chose,
    // pour que ses fautes liées ne soient pas regroupées autrement, « ce perd » → « ce pers »).
    // Règles d'accord d'Aria (pluriel, attribut, sujet-verbe…) : elles complètent Grammalecte. S'il
    // signale déjà quelque chose au même endroit, sa correction (pensée pour la phrase entière) prime ;
    // on remonte seulement la nôtre en tête si elle figure dans ses propositions.
    // Règles complémentaires (campagne du 06/11/2026) : elles aussi cèdent la place à Grammalecte.
    const WEAK = /_(pluriel_nom|accord_attribut|accord_sujet_verbe|ppas_relative|a_ete|a_verbe_avoir|prep_infinitif|et_est_attribut|a_prep|imperatif_consigne|couleur_pluriel|futur_conditionnel|imperatif_2s|ppas_cod_avant|ppas_avoir_invariable|accord_nom_adjectif|pluriel_nombre|elision)$/;
    // Campagne 10 : participe mis au pluriel sans connaître le genre (« Les VLAN 10, 20 et 30 seront
    // basculé ») : cède aussi la place à Grammalecte, sans changer l'ordre de ses propositions.
    // Campagne 13 : une règle de conjugaison qui dit la même chose que Grammalecte (« rien ne vous obliges » : oblige)
    // lui laisse sa faute, sur laquelle s'appuie la recherche d'un homophone voisin (voir « _voisin ») ; de même un
    // participe retrouvé (« Les enfants sont partit a la plage » : partis, et « a » → à).
    const same = (h) => /_(?:c13_personne_temps_choisi|participe_accorde)$/.test(h.rule) && grammar.some((e) => e.start === h.start && e.end === h.end && e.suggestions[0]?.toLowerCase() === h.suggestions[0].toLowerCase());
    const weak = (h) => WEAK.test(h.rule) || /_ppas_pluriel$/.test(h.rule) || same(h);
    const found = all.filter((h) => !weak(h) || !grammar.some((e) => e.start < h.end && e.end > h.start));
    // Accords de la campagne 10 qui ont cédé la place à Grammalecte : ils serviront à classer ses
    // corrections regroupées (voir preferAriaAgreement).
    // Campagne 11 : aussi le pluriel du nom et l'accord de l'attribut, quand Grammalecte regroupe les fautes
    // d'une même chaîne (« Mes amie sont venu » : « amie sont venue » ou « amies sont venues » ; nos deux
    // règles disent amies et venues).
    const hints = [...(all.hints ?? []), ...all.filter((h) => (h.prefer || /_(pluriel_nom|accord_attribut)$/.test(h.rule)) && !found.includes(h))];
    if (found.length === 0) {
        return { grammar, extra: [], vetoes, hints };
    }
    // Campagne 10 : le texte corrigé se construit dans l'ordre du texte, une seule correction par
    // endroit (deux règles sur le même mot, « nous somme », donnaient un texte faux et la nouvelle
    // analyse perdait les fautes suivantes : « qu'elle n'a pas été retenu »).
    let fixed = "";
    let cursor = 0;
    const shifts = [];
    for (const h of [...found].sort((a, b) => a.start - b.start)) {
        if (h.start < cursor) {
            continue;
        }
        fixed += line.slice(cursor, h.start);
        shifts.push({ at: h.end, delta: h.suggestions[0].length - (h.end - h.start), from: fixed.length, to: fixed.length + h.suggestions[0].length, h });
        fixed += h.suggestions[0];
        cursor = h.end;
    }
    fixed += line.slice(cursor);
    const shift = (pos) => pos + shifts.filter((s) => s.at <= pos).reduce((sum, s) => sum + s.delta, 0);
    const reparsed = gc_engine.parse(fixed, "FR", false, null, false);
    const after = new Set(reparsed.map((e) => `${e.sRuleId}|${e.nStart}|${e.nEnd}`));
    const overlaps = (e) => found.some((h) => e.start < h.end && e.end > h.start);
    const kept = [];
    for (const e of grammar) {
        if (overlaps(e)) {
            continue;
        }
        if (after.has(`${e.rule}|${shift(e.start)}|${shift(e.end)}`)) {
            kept.push(e);
            continue;
        }
        // Campagne 10 : accord de participe toujours faux au même endroit, mais revu par une autre règle
        // de Grammalecte une fois nos corrections faites (« Les anomalies bloquante devront être corrigé » :
        // avec « bloquantes », il voit le sujet) : on le garde, avec la correction de la nouvelle analyse.
        const moved = /ppas/.test(e.rule) && reparsed.find((a) => /ppas/.test(a.sRuleId) && a.nStart === shift(e.start) && a.nEnd === shift(e.end) && (a.aSuggestions || []).length);
        if (moved) {
            kept.push({ ...e, rule: moved.sRuleId, message: moved.sMessage, suggestions: moved.aSuggestions.map((sugg) => followCase(line.slice(e.start, e.end), sugg)) });
        }
    }
    // Campagne 10 : accord de participe que Grammalecte ne voit qu'une fois l'homophone d'avant corrigé
    // (« plusieurs cyclistes son déjà tombé » → sont… tombés) : on l'ajoute s'il suit, à trois mots au
    // plus et sans ponctuation entre eux, l'une de nos corrections d'homophone qui donne un auxiliaire
    // (son → sont, on → ont, à → a), et ne touche à rien de ce qui est déjà signalé. Pas après « et » →
    // « est », trop incertain (« Prenez un numéro et faites la queue »).
    const AUXILIARY = /^(?:sont|ont|est|a|s'est|ai|as)$/i;
    for (const a of reparsed) {
        if (!/ppas/.test(a.sRuleId) || !(a.aSuggestions || []).length || shifts.some((s) => a.nStart < s.to && a.nEnd > s.from)) {
            continue;
        }
        const unshift = (pos) => pos - shifts.filter((s) => s.to <= pos).reduce((sum, s) => sum + s.delta, 0);
        const start = unshift(a.nStart);
        const end = unshift(a.nEnd);
        const cause = shifts.find((s) => s.h.end <= start && s.h.detail === "homophone" && AUXILIARY.test(s.h.suggestions[0]) && !/^et$/i.test(line.slice(s.h.start, s.h.end))
            && line.slice(s.h.end, start).trim().split(/\s+/).filter(Boolean).length <= 3 && !/[,;:.!?]/.test(line.slice(s.h.end, start)));
        if (!cause || grammar.some((e) => e.start < end && start < e.end) || found.some((h) => h.start < end && start < h.end)) {
            continue;
        }
        kept.push({ start, end, kind: "grammaire", detail: a.sType, message: a.sMessage, suggestions: a.aSuggestions.map((sugg) => followCase(line.slice(start, end), sugg)), rule: a.sRuleId });
    }
    return { grammar: kept, extra: found, vetoes, hints };
}

// « Les horaires reste inchangés » : Grammalecte regroupe les deux fautes et propose d'abord « restes
// inchangés » (« reste » lu comme un nom) ; la règle d'accord d'Aria, qui a trouvé le sujet, attend
// « restent ». Parmi ses versions du passage, celles qui contiennent notre correction, au même mot,
// passent devant (seulement quand le passage garde le même nombre de mots).
function preferAriaAgreement(line, grammar, hints) {
    if (!hints.length) {
        return grammar;
    }
    return grammar.map((e) => {
        const inside = hints.filter((h) => e.start <= h.start && h.end <= e.end);
        if (!inside.length || e.suggestions.length < 2) {
            return e;
        }
        const words = line.slice(e.start, e.end).trim().split(/\s+/);
        const fits = (sugg) => inside.every((h) => {
            const index = line.slice(e.start, h.start).trim().split(/\s+/).filter(Boolean).length;
            const parts = sugg.trim().split(/\s+/);
            return parts.length === words.length && parts[index]?.toLowerCase() === h.suggestions[0].toLowerCase();
        });
        if (fits(e.suggestions[0]) || !e.suggestions.some(fits)) {
            return e;
        }
        return { ...e, suggestions: [...e.suggestions.filter(fits), ...e.suggestions.filter((sugg) => !fits(sugg))] };
    });
}

// Remarque de Grammalecte sans correction à proposer, qui disparaît quand on corrige sa voisine
// (« C'est chaussures me font mal » : « chaussures » ne tient qu'à « C'est » → Ces) : on la retire.
// On n'en déduit pas plus : une faute qui a sa propre correction est gardée même si elle disparaît
// avec sa voisine, car c'est parfois une vraie faute que Grammalecte ne voit plus (« Les piles usagé
// doivent être déposé »), et entre deux corrections qui se valent, rien ne dit laquelle est la bonne
// (mesuré sur les contrôles le 11/11/2026 : les deux variantes faisaient perdre des fautes).
const MAX_DEPENDENT_ERRORS = 6;

function dropDependents(line, grammar) {
    if (grammar.length < 2 || grammar.length > MAX_DEPENDENT_ERRORS || grammar.every((e) => e.suggestions.some((sugg) => sugg !== ""))) {
        return grammar;
    }
    const fixOf = (e) => e.suggestions.find((sugg) => sugg !== "");
    // b disparaît-elle une fois a corrigée ?
    const settles = (a, b) => {
        const fix = fixOf(a);
        const shift = b.start >= a.end ? fix.length - (a.end - a.start) : 0;
        return !gc_engine.parse(line.slice(0, a.start) + fix + line.slice(a.end), "FR", false, null, false)
            .some((e) => e.sRuleId === b.rule && e.nStart === b.start + shift && e.nEnd === b.end + shift);
    };
    return grammar.filter((b) => fixOf(b) !== undefined || !grammar.some((a) => a !== b && fixOf(a) !== undefined
        && !(a.start < b.end && b.start < a.end)
        && sentenceBounds(line, a.start, a.end)[0] === sentenceBounds(line, b.start, b.end)[0]
        && settles(a, b)));
}

// Homophone grammatical mal choisi à côté d'une faute de Grammalecte : il signale souvent le voisin
// (« Les maçons on travaillé » → travaillait, « Où son passés les ciseaux » → passé) alors que c'est
// l'homophone qui est faux. Pour chaque faute de grammaire, on essaie les autres formes des
// homophones voisins : si la phrase n'a plus cette faute, n'en a aucune nouvelle, que Grammalecte ne
// trouve rien à redire à la forme essayée, et que le modèle de langue l'appuie (il l'a déjà vue entre
// ces deux mots et la juge plus probable que la forme écrite, ou la nature des voisins la désigne),
// c'est elle qu'on propose, à la place de la faute. Sans le modèle de langue, la règle se trompe : remplacer un mot suffit parfois à faire
// taire Grammalecte (« de la col forte » → « là col »).
const SWAP_FAMILIES = ["a à as", "on ont", "son sont", "et est", "ou où", "la là l'a l'as", "ça sa", "mais mes m'est met mets", "ma m'a", "ta t'a",
    "mon m'ont", "ton t'ont", "ce se", "ces ses c'est s'est", "ni n'y", "si s'y", "sans s'en", "dans d'en", "quand qu'en quant",
    "quelle qu'elle", "quelles qu'elles", "peu peut peux", "du dû", "quelque quelques", "cette sept", "tout tous", "leur leurs"];
const SWAPS = new Map();
for (const family of SWAP_FAMILIES) {
    const forms = family.split(" ");
    for (const form of forms) {
        SWAPS.set(form, [...new Set([...(SWAPS.get(form) ?? []), ...forms.filter((other) => other !== form)])]);
    }
}
const SWAP_RULES = /conj|gn_|ppas|conf_|infi|vmode|imp_|sgpl|eleu/;
const SWAP_WINDOW = 3;        // mots regardés avant la faute
const MAX_SWAP_ERRORS = 4;    // au-delà, la phrase est trop abîmée pour raisonner ainsi

// Nature d'un mot voisin, d'après le dictionnaire : même calcul que tools/build-contextes.mjs.
function natureOfWord(original) {
    const lower = original.toLowerCase().replace(/[’`]/g, "'");
    const morphs = spellChecker.getMorph(lower);
    return self.AriaNgrammes.natureOf(lower, morphs.length ? morphs : spellChecker.getMorph(original), /^\p{Lu}/u.test(original));
}

const TIME_NOUNS = /(?:lundis?|mardis?|mercredis?|jeudis?|vendredis?|samedis?|dimanches?|jours?|soirs?|matins?|nuits?|week-ends?|fois|étés?|hivers?|vacances|temps|soirées?|matinées?|après-midi|semaines?|mois|années?|ans?)\s+$/i;

// Phrase ouverte par un impératif qui n'appelle pas une question indirecte (« Sortez du parking ou
// j'appelle la police ») : « ou » y annonce la menace ou l'autre choix (= sinon), pas un lieu. « Dis-moi
// où tu vas », « montre-moi où » gardent « où ».
const WHERE_VERBS = new Set(["savoir", "dire", "montrer", "indiquer", "expliquer", "demander", "regarder", "voir", "deviner", "rappeler", "préciser", "écrire", "chercher", "trouver", "imaginer", "raconter", "apprendre", "noter", "vérifier"]);
function imperativeOpening(before) {
    const first = /^[\s«"“]*(\p{L}+)/u.exec(before.split(/[.!?\n]/).at(-1))?.[1];
    const morphs = first ? spellChecker.getMorph(first.toLowerCase()) : [];
    return morphs.some((m) => /:E:/.test(m)) && !morphs.some((m) => /:N/.test(m)) && !morphs.some((m) => WHERE_VERBS.has(m.slice(1, m.indexOf("/"))));
}
// Campagne 11 : « a » / « à » et « s'est » / « c'est » devant un infinitif ou un participe. Grammalecte
// signale l'infinitif après l'auxiliaire (« la brocante de l'école a attirer un monde fou » → attiré) ;
// changer l'auxiliaire en « à » le fait taire, mais la proposition n'a plus de verbe : on ne le fait pas.
// Et quand la faute est l'infinitif écrit pour le participe (« s'est installer » → installé), c'est ce
// mot qu'on corrige, pas l'auxiliaire voisin (« c'est installer »). Épargne « J'ai une maison a vendre »
// (« ai » reste le verbe de la proposition : « à vendre »).
const C11CJ_AUX_SWAP = new Set(["a", "as", "est", "ont", "sont", "s'est", "m'est", "t'est"]);
const C11CJ_CLAUSE_BREAK = /[,;:.!?()«»"]|(?:^|\s)(?:qui|que|qu['’]|dont|où|combien|si|quand|lorsque|lorsqu['’]|puisque|puisqu['’]|comme|parce|car|mais|puis)(?=\s|$)/giu;
const C11CJ_ER_TWIN = /(?:er|é|ée|és|ées)$/i;
function c11cjSwapLosesVerb(line, word, fix, error) {
    const own = word.text.toLowerCase().replace("’", "'");
    const flagged = line.slice(error.start, error.end);
    if (!C11CJ_AUX_SWAP.has(own) || error.start < word.end || !/^\p{L}+$/u.test(flagged) || !C11CJ_ER_TWIN.test(flagged)
        || line.slice(word.end, error.start).trim().split(/\s+/).filter(Boolean).length > 2) {
        return false;
    }
    const stem = flagged.toLowerCase().replace(C11CJ_ER_TWIN, "");
    if (!error.suggestions.some((s) => s.toLowerCase() !== flagged.toLowerCase() && C11CJ_ER_TWIN.test(s) && s.toLowerCase().replace(C11CJ_ER_TWIN, "") === stem)) {
        return false;
    }
    const swapped = fix.toLowerCase().replace("’", "'");
    if (["c'est", "ces", "ses"].includes(swapped)) {
        return true;
    }
    if (c11cjMorph(swapped).some((m) => /:V[^/]*:(Ip|Iq|Is|If|K|Sp|Sq)/.test(m))) {
        return false;
    }
    const [from, to] = sentenceBounds(line, word.start, word.end);
    let a = from;
    let b = to;
    for (const found of line.slice(from, to).matchAll(C11CJ_CLAUSE_BREAK)) {
        const at = from + found.index;
        if (at + found[0].length <= word.start) {
            a = at + found[0].length;
        } else if (at >= word.end && b === to) {
            b = at;
        }
    }
    const others = `${line.slice(a, word.start)} ${line.slice(word.end, b)}`.match(/\p{L}+/gu) ?? [];
    return !others.some((w) => {
        const morphs = c11cjMorph(w);
        return C11CJ_AUX_FORMS.has(w.toLowerCase()) || (morphs.some((m) => /:V[^/]*:(Ip|Iq|Is|If|K|Sp|Sq|E)/.test(m)) && !morphs.some((m) => !/:V/.test(m)));
    });
}


// Campagne 11 : homophone qui ne règle la phrase qu'avec la faute qui le suit. « Tu a oublier » : avec
// « as », il reste « oublier » → oublié ; « Plusieurs coureurs son arrivé » : avec « sont », « arrivé » →
// arrivés. La règle ci-dessous exigeait une phrase sans faute nouvelle, et jugeait la forme d'après ses
// voisins tels qu'écrits (« as oublier », « sont partie » : jamais vus). Ici, on corrige aussi les fautes
// d'accord sûres qui suivent l'homophone dans la phrase (une seule suggestion, ou au genre près ; deux
// nouvelles au plus), on vérifie qu'il n'en reste pas d'autre, puis on compare au modèle de langue la
// phrase ainsi corrigée et celle que donne la correction de Grammalecte (« Tu à oublier… » contre « Tu
// as oublié… ») : la nôtre doit l'emporter nettement (d'un peu, si la nature des voisins appuie déjà la
// forme). Ce qu'elle épargne :
//   - un homophone sans lien avec la faute : la faute se corrige de la même façon avant et après
//     (« un pique-nique et une tenue adapté » : « adapté » → adaptée dans les deux cas, « et » reste) ;
//   - une correction de Grammalecte meilleure (« Ces livre son trop lourd » : « Ces livres » l'emporte
//     sur « S'est livré »).
// La forme passe après celles qui règlent tout d'un coup ; parmi les autres, celle que Grammalecte
// proposait déjà (« C'est enfants sont adorable » → Ces, puis Ses).
const C11SP_SWAP_PENALTY = 1000;
const C11SP_SWAP_MARGIN = 2;
function c11spSwapChain({ line, text, word, fix, delta, error, grammar, to, after, keyOf, byNature, own }) {
    const fixEnd = word.start + fix.length;
    // La faute est sur l'homophone, ou juste après lui (deux mots au plus) : c'est là qu'une faute en
    // masque une autre ; ailleurs, on ne refait pas analyser la phrase. De même si l'homophone écrit est
    // déjà bien entouré pour le modèle de langue et que rien n'appuie l'autre forme.
    const gap = line.slice(word.end, error.start);
    if ((!(error.start <= word.start && error.end >= word.end) && !(error.start >= word.end && !/[,;:.!?]/.test(gap) && gap.trim().split(/\s+/).filter(Boolean).length <= 2))
        || (after === null && own?.attested)) {
        return null;
    }
    after ??= gc_engine.parse(text, "FR", false, null, false).map((e) => ({ rule: e.sRuleId, start: e.nStart, end: e.nEnd, suggestions: e.aSuggestions || [] }));
    const shift = (pos) => (pos >= word.end ? pos + delta : pos);
    const before = new Set(grammar.map((e) => keyOf(e, shift(e.start) - e.start)));
    const errorKey = keyOf(error, shift(error.start) - error.start);
    if (after.some((e) => keyOf(e) === errorKey || (e.start < fixEnd && e.end > word.start))) {
        return null;
    }
    const sure = (e) => e.suggestions.length > 0 && e.suggestions[0] !== "" && e.suggestions.every((sugg) => c11spGenderOnly(sugg, e.suggestions[0]));
    const fresh = after.filter((e) => !before.has(keyOf(e)));
    // Fautes liées à l'homophone : nouvelles, ou déjà là mais juste après lui (« as oublier »).
    const linked = (e) => fresh.includes(e) || (!/[,;:.!?]/.test(text.slice(fixEnd, e.start)) && text.slice(fixEnd, e.start).trim().split(/\s+/).filter(Boolean).length <= 2);
    // Accord d'un verbe, d'un participe ou d'un adjectif seulement : pas d'un nom, que l'homophone ferait
    // changer de genre ou de nombre (« Ces technicienne manquent » : « C'est technicien » n'a pas de sens).
    const agreeing = (e) => {
        const morphs = spellChecker.getMorph(text.slice(e.start, e.end).toLowerCase());
        const adjective = morphs.some((m) => /:A/.test(m)) && !morphs.some((m) => /:N/.test(m));
        return /ppas/.test(e.rule) ? adjective || morphs.some((m) => /:Q/.test(m)) : morphs.some((m) => /:[QYV]/.test(m));
    };
    const chain = after.filter((e) => e.start >= fixEnd && e.end <= to + delta && /ppas|conj|infi/.test(e.rule) && sure(e) && linked(e) && agreeing(e));
    if (!chain.length || fresh.length > 2 || !fresh.every((e) => chain.includes(e))) {
        return null;
    }
    // Homophone sans lien avec la faute : si la faute n'est pas sur lui, il doit changer la façon de la
    // corriger, elle (« coureurs son arrivé » : avec « sont », « arrivé » → arrivés et non plus arrivée).
    // Écartés : rien de nouveau sur le mot fautif (« Mathilde et Bastien s'est rencontrés » : « et » →
    // est ne change rien à « rencontrés » ; « trois chatons, sevré et propres » : « est » fait apparaître
    // une faute ailleurs, sur « propres »), ou la même correction (« un pique-nique et une tenue adapté »).
    const ownFix = error.suggestions.find((sugg) => sugg !== "");
    const covers = error.start <= word.start && error.end >= word.end;
    if (!covers && !chain.some((e) => fresh.includes(e) && e.start < shift(error.end) && shift(error.start) < e.end && e.suggestions[0] !== ownFix)) {
        return null;
    }
    let corrected = text;
    for (const e of [...chain].sort((a, b) => b.start - a.start)) {
        corrected = corrected.slice(0, e.start) + e.suggestions[0] + corrected.slice(e.end);
    }
    if (fresh.length && gc_engine.parse(corrected, "FR", false, null, false).length > after.length - chain.length) {
        return null;
    }
    // La phrase corrigée par nous contre celle que donne la correction de Grammalecte, et, si la faute
    // est sur l'homophone, contre celle où il reste tel quel (« qui lui a prêter » : « lui a prêté »
    // l'emporte sur « lui as prêté ») ; des deux côtés, les fautes qui étaient déjà là sont corrigées de
    // la même façon.
    const [from] = sentenceBounds(line, word.start, word.end);
    const old = chain.filter((e) => before.has(keyOf(e))).map((e) => ({ start: e.start - delta, end: e.end - delta, text: e.suggestions[0] }));
    const edited = (edits) => {
        let out = line;
        let last = Infinity;
        for (const edit of [...edits].sort((a, b) => b.start - a.start)) {
            if (edit.end <= last) {
                out = out.slice(0, edit.start) + edit.text + out.slice(edit.end);
                last = edit.start;
            }
        }
        return self.AriaNgrammes.score("fr", "", out.slice(from), "");
    };
    const rivals = [edited(ownFix === undefined ? old : [...old, { start: error.start, end: error.end, text: ownFix }])];
    if (covers) {
        rivals.push(edited(old));
    }
    const gain = self.AriaNgrammes.score("fr", "", corrected.slice(from), "") - Math.max(...rivals);
    if (!(gain >= C11SP_SWAP_MARGIN || (byNature && gain > 0))) {
        return null;
    }
    // Forme que Grammalecte proposait déjà pour ce mot : en tête, dans son ordre.
    const rank = covers ? error.suggestions.findIndex((sugg) => sugg.toLowerCase() === fix.toLowerCase()) : -1;
    return { fix, remaining: new Set(after.map((e) => keyOf(e))), delta, value: gain + (rank >= 0 ? 100 - 10 * rank : 0) - C11SP_SWAP_PENALTY };
}

// Campagne 11 : homophone qui règle à lui seul la faute d'un voisin. Deux garde-fous, au modèle de langue
// sur toute la phrase (gain renvoyé, ou null si la forme est écartée) :
//   - la faute du voisin avait sa propre correction, sûre : la phrase avec elle doit être moins
//     probable que la phrase avec l'homophone (« s'est installer à Grenoble » : « s'est installé »
//     l'emporte sur « c'est installer », qui ne faisait que masquer la faute) ;
//   - Grammalecte ne proposait rien (« Elle part s'en grand enthousiasme » : « grand » n'est pas un
//     verbe) : le gain doit être net (C11SP_SWAP_MARGIN), à vérifier par l'appelant.
function c11spSwapAlone(line, text, word, error) {
    const [from] = sentenceBounds(line, word.start, word.end);
    const ownFix = error.suggestions.find((sugg) => sugg !== "");
    const covers = error.start <= word.start && error.end >= word.end;
    if (covers || (ownFix !== undefined && !error.suggestions.every((sugg) => c11spGenderOnly(sugg, ownFix)))) {
        return 0;  // la faute est sur l'homophone, ou sa correction n'est pas sûre : la règle d'avant décide
    }
    const theirs = ownFix === undefined ? line : line.slice(0, error.start) + ownFix + line.slice(error.end);
    const gain = self.AriaNgrammes.score("fr", "", text.slice(from), "") - self.AriaNgrammes.score("fr", "", theirs.slice(from), "");
    return ownFix !== undefined && gain <= 0 ? null : gain;
}

// Campagne 11 : « a » est-il le seul verbe conjugué de sa proposition ? Alors il ne peut pas devenir
// « à » (« la brocante de l'école a attirer un monde fou » : la faute est « attirer », que « à » masquait).
// Un nom après un déterminant ne compte pas (« un monde », « ce matin »).
const C11SP_CLAUSE_OPEN = new Set(["que", "qu'", "quand", "lorsque", "lorsqu'", "si", "comme", "combien", "où", "qui", "dont", "parce", "puisque", "puisqu'", "car", "mais", "et", "ou"]);
function c11spOnlyVerb(line, word) {
    const tokens = Homophones.tokenize(line);
    const k = tokens.findIndex((t) => t.start === word.start);
    if (k < 0) {
        return false;
    }
    const stop = (t) => (t.punct && /[.!?…;:,()«»"“”]/.test(t.text)) || C11SP_CLAUSE_OPEN.has(t.lower);
    let a = k;
    while (a > 0 && !stop(tokens[a - 1])) {
        a--;
    }
    let b = k;
    while (b + 1 < tokens.length && !stop(tokens[b + 1])) {
        b++;
    }
    for (let j = a; j <= b; j++) {
        const morph = j === k || tokens[j].punct ? [] : spellChecker.getMorph(tokens[j].lower);
        const noun = j > 0 && C11SP_DETS.has(tokens[j - 1].lower) && morph.some((m) => /:[NA]/.test(m));
        if (!noun && morph.some((m) => C11SP_FINITE.test(m))) {
            return false;
        }
    }
    return true;
}

// Campagne 11 : sauf sur un mot qu'une règle d'Aria juge juste (veto « _voisin », voir campagne11Precision :
// « Mamie a adorer les photos » : « a » est l'auxiliaire, la faute est sur l'infinitif).
function swapHomophones(line, grammar, vetoes = []) {
    const candidates = grammar.filter((e) => SWAP_RULES.test(e.rule) && !/pleo|typo|esp|apos|maj|nbsp|redon/.test(e.rule));
    if (candidates.length === 0 || grammar.length > MAX_SWAP_ERRORS || !loadNgrams()) {
        return grammar;
    }
    const words = [...line.matchAll(/[\p{L}]+(?:['’][\p{L}]+)?/gu)].map((m) => ({ text: m[0], start: m.index, end: m.index + m[0].length }));
    const keyOf = (e, shift = 0) => `${e.rule}|${e.start + shift}|${e.end + shift}`;
    // Ce que la nature des voisins suggère, avec des seuils plus bas que pour signaler seul : ici
    // Grammalecte a déjà vu que quelque chose cloche.
    const hints = self.AriaNgrammes.confusions("fr", line, { natureOfWord, threshold: 3, acrossCommas: true, context: { min: 3, ratio: 10, maxOwn: 2 } });
    let result = grammar;
    const replaced = new Set();
    const added = [];
    for (const error of candidates) {
        if (replaced.has(error)) {
            continue;
        }
        const [from, to] = sentenceBounds(line, error.start, error.end);
        const first = words.findIndex((w) => w.end > error.start);
        if (first < 0) {
            continue;
        }
        // L'homophone : dans la faute, juste après, ou dans les quelques mots qui la précèdent.
        let last = first;
        while (last + 1 < words.length && words[last + 1].start < error.end) {
            last++;
        }
        const around = words.filter((w, k) => k >= first - SWAP_WINDOW && k <= last + 1 && w.start >= from && w.end <= to);
        let chosen = null;
        for (const word of around) {
            if (vetoes.some((v) => v.rule?.test("aria_homophone_voisin") && v.start <= word.start && word.end <= v.end)) {
                continue;
            }
            const own = self.AriaNgrammes.fit("fr", line.slice(0, word.start), word.text, line.slice(word.end));
            const forms = SWAPS.get(word.text.toLowerCase().replace("’", "'"));
            if (!forms) {
                continue;
            }
            const fixes = [];
            for (const form of forms) {
                const fix = matchCase(word.text, form);
                if (c11cjSwapLosesVerb(line, word, fix, error)) {
                    continue;
                }
                // Campagne 11 : « a » → « à » ne doit pas laisser la proposition sans verbe (voir c11spOnlyVerb).
                if (/^a$/i.test(word.text) && form === "à" && c11spOnlyVerb(line, word)) {
                    continue;
                }
                const fits = self.AriaNgrammes.fit("fr", line.slice(0, word.start), fix, line.slice(word.end));
                const byWords = own && fits && !fits.edge && fits.attested && !own.attested && fits.value > own.value;
                const byNature = hints.some((h) => h.start === word.start && h.end === word.end && h.suggestion.toLowerCase() === fix.toLowerCase());
                const text = line.slice(0, word.start) + fix + line.slice(word.end);
                const delta = fix.length - (word.end - word.start);
                let after = null;
                // Campagne 11 : sans l'appui du modèle de langue, la forme peut encore passer si Grammalecte
                // ne proposait rien pour sa faute (voir c11spSwapAlone).
                const bare = !byWords && !byNature && !error.suggestions.some((sugg) => sugg !== "");
                if (byWords || byNature || bare) {
                    after = gc_engine.parse(text, "FR", false, null, false).map((e) => ({ rule: e.sRuleId, start: e.nStart, end: e.nEnd, suggestions: e.aSuggestions || [] }));
                    const before = new Set(grammar.map((e) => keyOf(e, e.start >= word.end ? delta : 0)));
                    const errorKey = keyOf(error, error.start >= word.end ? delta : 0);
                    const touchesFix = (e) => e.start < word.start + fix.length && e.end > word.start;
                    if (!after.some((e) => keyOf(e) === errorKey || !before.has(keyOf(e)) || touchesFix(e))) {
                        const gain = c11spSwapAlone(line, text, word, error);
                        if (gain === null || (bare && gain < C11SP_SWAP_MARGIN)) {
                            continue;
                        }
                        fixes.push({ fix, remaining: new Set(after.map((e) => keyOf(e))), delta, value: bare ? gain - C11SP_SWAP_PENALTY / 2 : byNature ? 100 : fits.value - own.value });
                        continue;
                    }
                }
                // Campagne 11 : l'homophone ne règle la phrase qu'avec la faute qui le suit (voir c11spSwapChain).
                const chained = c11spSwapChain({ line, text, word, fix, delta, error, grammar, to, after, keyOf, byNature, own });
                if (chained) {
                    fixes.push(chained);
                }
            }
            fixes.sort((a, b) => b.value - a.value);
            // Entre plusieurs homophones voisins, celui que le contexte appuie le plus.
            if (fixes.length > 0 && (!chosen || fixes[0].value > chosen.fixes[0].value)) {
                chosen = { word, fixes };
            }
        }
        if (!chosen) {
            continue;
        }
        const { word, fixes } = chosen;
        // Les fautes de la phrase que la nouvelle forme règle disparaissent avec elle.
        for (const e of grammar) {
            if (e.start >= from && e.end <= to && !fixes[0].remaining.has(keyOf(e, e.start >= word.end ? fixes[0].delta : 0))) {
                replaced.add(e);
            }
        }
        added.push({
            start: word.start,
            end: word.end,
            kind: "grammaire",
            detail: "homophone",
            message: `Homophone : avec « ${fixes[0].fix} », la phrase est correcte.`,
            suggestions: fixes.map((f) => f.fix),
            rule: "aria_homophone_voisin",
        });
    }
    if (added.length > 0) {
        result = [...grammar.filter((e) => !replaced.has(e) && !added.some((a) => e.start < a.end && e.end > a.start)), ...added].sort((a, b) => a.start - b.start);
    }
    return result;
}

// « Français écrit soigné » : règle du « ne » oublié de Grammalecte et règles de registre d'Aria.
// Les caches de réanalyse dépendent des options : on les vide quand le réglage change.
let formalMode = false;

function setFormal(formal) {
    if (formal !== formalMode) {
        formalMode = formal;
        gc_engine.setOption("neg", formal);
        solutionCache.clear();
        cascadeCache.clear();
    }
}

// Grammalecte met parfois sa suggestion en capitales (« C' » → « CE N' ») : on suit la casse du texte.
function followCase(original, suggestion) {
    const letters = original.replace(/[^\p{L}]/gu, "");
    const shouting = suggestion.replace(/[^\p{L}]/gu, "").length > 1 && suggestion === suggestion.toUpperCase();
    if (shouting && (letters.length <= 1 || letters !== letters.toUpperCase())) {
        const lower = suggestion.toLowerCase();
        return /^\p{Lu}/u.test(original) ? lower[0].toUpperCase() + lower.slice(1) : lower;
    }
    return suggestion;
}

// « Le serveur à redémarré » : Grammalecte propose deux corrections contraires, « a » sur « à »
// et « redémarrer » sur le participe. Une seule est juste : si la proposition a déjà un sujet
// pronom (« il reste plein de choses à organisé »), c'est l'infinitif ; sinon (« le serveur… »),
// c'est « a ». On retire l'autre.
const A_VERB_RULE = /^g\d__conf_a_à_verbe__/;
const SUBJECT_PRONOUN = /(?:^|[\s'’])(je|j|tu|il|elle|on|nous|vous|ils|elles)(?=[\s'’])/i;

function resolveAOrInfinitive(line, grammar) {
    const drop = new Set();
    for (const onA of grammar) {
        if (!A_VERB_RULE.test(onA.rule) || !/^à(?!\p{L})/u.test(line.slice(onA.start, onA.end))) {
            continue;
        }
        const onVerb = grammar.find((m) => m !== onA && m.start >= onA.end && m.start - onA.end <= 12
            && (A_VERB_RULE.test(m.rule) || /^g\d__infi_/.test(m.rule)));
        if (!onVerb) {
            continue;
        }
        const clause = line.slice(0, onA.start).split(/[.!?;:,\n]|\b(?:et|mais|puis|qui|que)\b/).pop();
        drop.add(SUBJECT_PRONOUN.test(clause) ? onA : onVerb);
    }
    return grammar.filter((m) => !drop.has(m));
}

// « La tâche planifiée était désactiver » : Grammalecte propose désactivé | désactivée. On met
// en tête la forme qui s'accorde avec le sujet (désactivée).
function orderParticiples(line, grammar) {
    return grammar.map((match) => {
        if (match.suggestions.length < 2 || !(/ppas/.test(match.rule) || /conf_a_à_verbe|infi/.test(match.rule))) {
            return match;
        }
        const lastWord = line.slice(match.start, match.end).trim().split(/\s+/).at(-1);
        if (!spellChecker.getMorph(lastWord.toLowerCase()).some((m) => /:[QY]/.test(m))) {
            return match;  // « vides » n'est pas un participe : on ne propose pas « vidé »
        }
        const agreement = homophones.agreementBefore(line, match.start);
        if (!agreement) {
            return match;
        }
        const [gender, number] = agreement.split(":");
        const genders = gender === "?" ? "mfe" : `${gender}e`;
        const fits = (suggestion) => {
            const word = suggestion.trim().split(/\s+/).at(-1);
            return spellChecker.getMorph(word).some((m) => /:Q/.test(m) && new RegExp(`:[${genders}]:[${number}i]`).test(m));
        };
        const best = match.suggestions.findIndex(fits);
        if (best <= 0) {
            return match;
        }
        return { ...match, suggestions: [match.suggestions[best], ...match.suggestions.filter((_, i) => i !== best)] };
    });
}

// Jargon informatique passé dans le français courant des équipes techniques : pas une faute.
const IT_WORDS = new Set(["switch", "switchs", "switches", "firewall", "firewalls", "backup", "backups", "hotfix", "hotfixes", "release", "releases",
    "merge", "merges", "push", "rollback", "rollbacks", "frontend", "front-end", "backend", "back-end", "debug", "debugger", "débugger", "débuggé",
    "workflow", "workflows", "dashboard", "dashboards", "email", "emails", "reboot", "reboots", "rebooter", "rebooté", "update", "updates",
    "ping", "pings", "pinger", "pingé", "datacenter", "datacenters", "repo", "repos", "helpdesk", "backlog", "backlogs", "scrum", "visio", "visios",
    "webhook", "webhooks", "endpoint", "endpoints", "fullstack", "devops", "bash", "crontab", "crontabs", "cron", "crons", "laptop", "laptops",
    "app", "apps", "checklist", "checklists", "roadmap", "roadmaps", "deadline", "deadlines", "template", "templates", "snapshot", "snapshots",
    "alerting", "ticketing", "check", "checks", "checker", "checké", "call", "calls", "password", "passwords", "sysadmin", "sysadmins", "homelab", "webmail", "webmails", "phishing", "null", "revert", "reverts", "commit", "commits", "build", "builds"]);

// Outils et commandes très courants, qu'on écrit en minuscules (« via certbot », « nginx refusait ») ;
// les autres sont reconnus à leur allure dans un passage technique (voir toolName).
const TOOL_NAMES = new Set(["nginx", "certbot", "systemd", "systemctl", "journalctl", "kubectl", "docker", "git", "npm", "npx", "ssh", "scp",
    "sftp", "rsync", "curl", "wget", "sudo", "apt", "pip", "nodejs", "grep", "vim", "tmux", "htop", "iptables", "nftables", "ufw", "fail2ban",
    "openssl", "openssh", "letsencrypt", "apache2", "httpd", "mysql", "mariadb", "postgres", "postgresql", "psql", "redis", "haproxy", "traefik",
    "ansible", "terraform", "kubernetes", "podman", "gitlab", "github", "jenkins", "grafana", "zabbix", "proxmox", "powershell", "winget", "chocolatey"]);

// Mots familiers d'usage courant, absents du dictionnaire : « le placo », « tu es dispo ? », « l'aprèm ».
const FAMILIAR_WORDS = new Set(["placo", "placos", "placoplâtre", "dispo", "dispos", "exam", "exams", "aprèm", "aprèms", "aprem", "aprems", "réu",
    "réus", "covoit", "brico", "dej", "déj", "rdv",
    // Campagne 11 : « la muscu », « du déo », « une douche rapidos », « Nan, merci », « Ok, ça marche », « les devs ».
    "muscu", "déo", "déos", "rapidos", "calmos", "alcolo", "alcolos", "plastoc", "nan", "ok", "dev", "devs"]);

// Passage technique : nom de machine (web-prod-03), chemin, adresse IP, option de commande, fichier de
// configuration, adresse web, code entre accents graves, version, sigle d'informatique.
const TECHNICAL_PASSAGE = new RegExp(["`[^`\\n]+`", "\\b[a-z][a-z0-9]*(?:-[a-z0-9]+)*-\\d+\\b", "(?:^|\\s)~?\\/[\\w.-]+\\/", "\\b[A-Z]:\\\\",
    "\\b\\d{1,3}(?:\\.\\d{1,3}){3}\\b", "(?:^|\\s)--?[a-z][\\w-]*", "https?:\\/\\/", "\\blocalhost\\b", "\\bv\\d+(?:\\.\\d+)+\\b",
    "\\b[\\w-]+\\.(?:conf|cfg|ini|ya?ml|json|xml|toml|log|sh|ps1|py|js|ts|php|sql|service|env|pem|crt|key|csv)\\b",
    "\\b(?:TLS|SSL|DNS|DHCP|VPN|API|SSH|HTTPS?|CPU|VLAN|LDAP|SMTP|SFTP|TCP|UDP|JSON|YAML|SQL|VPS|UEFI|RAID|GPU|NAS)\\b"].join("|"), "mu");

// Débuts et fins de mot possibles en français : « nginx » (ng-), « systemd » (-md), « kubectl » (-tl),
// « certbot » (-tb-) n'en sont pas.
const FRENCH_ONSETS = new Set("bl br cl cr dr fl fr gl gr pl pr tr vr ch ph th sh gn ps pn sc sk sl sm sn sp st kr kl".split(" "));
const FRENCH_FINALS = new Set(("ct ck ch sh th ph gh ng nc nd nt ns nk nx rc rd rf rg rk rl rm rn rp rs rt rx lc ld lf lk lm lp ls lt mb mp ms ps pt " +
    "st sk sm ts ds bs cs fs gs ks gt ft ll ff ss tt zz").split(" "));
const FIRST_CONSONANTS = /^[b-df-hj-np-tv-xz]{2}/;
const LAST_CONSONANTS = /[b-df-hj-np-tv-xz]{2}$/;
const CONSONANT_RUN = /[b-df-hj-np-tv-xz]{3,}/g;

function foreignShape(word) {
    if (!/[aeiouy]/.test(word)) {
        return true;
    }
    const start = FIRST_CONSONANTS.exec(word)?.[0];
    const end = LAST_CONSONANTS.exec(word)?.[0];
    const inner = word.slice(1, -1).match(CONSONANT_RUN) ?? [];
    return (start && !FRENCH_ONSETS.has(start)) || (end && !FRENCH_FINALS.has(end)) || inner.some((run) => !FRENCH_ONSETS.has(run.slice(-2)));
}

// Nom d'outil ou de commande dans un passage technique : un mot inconnu en minuscules sans accent, qui n'a
// pas l'allure d'un mot français et qu'aucune retouche ne rapproche d'un mot du dictionnaire (« certbot »
// → crabot, « nginx » → nains). Une faute de frappe garde une retouche proche (« srveur » → serveur).
function toolName(word, context) {
    return /^[a-z][a-z0-9]{2,}$/.test(word) && foreignShape(word) && !nearWord(word, context);
}

// Une retouche rapproche le mot d'un mot du dictionnaire : une faute de frappe plutôt qu'un nom d'outil.
const nearWord = (word, context = {}) => scoredEditCandidates(word, context).some(([, score]) => score <= 1);

// Ligne de commande écrite dans le texte sans accents graves : « systemctl restart apache2 mariadb »,
// « journalctl --vacuum-size=500M », « ipconfig /flushdns », « nslookup intranet.local 10.0.0.11 »,
// « robocopy \\FS-OLD-01\partages D:\partages /MIR », « Remove-NetFirewallRule -DisplayName "…" ».
// Elle commence par un outil connu, une commande PowerShell (Verbe-Nom) ou un mot inconnu qu'aucune
// retouche n'explique, suivi d'un argument (option, chemin, affectation, nom de machine, adresse IP) ;
// elle court tant que suivent des arguments, des mots inconnus ou des sous-commandes, jusqu'à la fin
// de la proposition. Ses mots inconnus ne sont pas des fautes.
const COMMAND_ARGUMENT = /^(?:--?[A-Za-z]|\/[A-Za-z]|\\\\|[A-Za-z]:\\|[\w.-]+=|[a-z0-9-]+(?:\.[a-z0-9-]+)+$|\d{1,3}(?:\.\d{1,3}){3}$|"[^"]*"$)/;
const POWERSHELL_COMMAND = /^[A-Z][a-z]+-[A-Z][A-Za-z]+$/;
const SUBCOMMANDS = new Set(["compose", "run", "start", "stop", "status", "list", "show", "set", "get", "add", "pull", "push", "logs", "build",
    "test", "config", "enable", "disable", "install", "remove", "apply", "delete", "create", "init", "exec", "up", "down"]);

function commandSpans(line) {
    const tokens = [...line.matchAll(/"[^"\n]*"[,;.:]?|\S+/g)].map((t) => {
        const text = t[0].replace(/[,;:.!?)»]+$/, "");
        return { text, start: t.index, end: t.index + text.length, last: text !== t[0] };
    });
    const spans = [];
    for (let i = 0; i < tokens.length - 1; i++) {
        const head = tokens[i].text.replace(/^[«(“'`]+/, "");
        const command = !tokens[i].last && (TOOL_NAMES.has(head) || POWERSHELL_COMMAND.test(head)
            || (/^[a-z][a-z0-9_-]{2,}$/.test(head) && COMMAND_ARGUMENT.test(tokens[i + 1].text) && !spellChecker.isValid(head) && !nearWord(head)));
        if (!command) {
            continue;
        }
        const start = tokens[i].start;
        for (let j = i + 1; j < tokens.length; j++) {
            const word = tokens[j].text;
            const argument = COMMAND_ARGUMENT.test(word) || /^\d+$/.test(word)
                || (/^[a-z0-9][a-z0-9_.-]*$/.test(word) && (SUBCOMMANDS.has(word) || /\d/.test(word) || !spellChecker.isValid(word)));
            if (!argument) {
                break;
            }
            i = j;
            if (tokens[j].last) {
                break;  // fin de la proposition
            }
        }
        spans.push([start, tokens[i].end]);
    }
    return spans;
}

// Identifiant écrit tel quel : « DisplayName », « displayName » (CamelCase), « Backup-Prod-Quotidien ».
const IDENTIFIER = /^(?:(?:\p{Lu}\p{Ll}+){2,}|\p{Ll}{2,}(?:\p{Lu}\p{Ll}+)+|\p{Lu}[\p{L}\d]*(?:-[\p{Lu}\d][\p{L}\d]*){2,})$/u;

// Pronoms et quantifiants qui font un sujet sans déterminant (« Elle », « Ça », « Quelqu'un »,
// « Personne »), et les mots de la famille qu'on emploie comme des prénoms (« Maman est partie »).
const STANDALONE_SUBJECTS = new Set(["tous", "toutes", "beaucoup", "peu", "maman", "papa", "mamie", "mamy", "papi", "papy", "mémé", "pépé",
    "tonton", "tata", "tatie", "grand-mère", "grand-père", "monsieur", "madame", "mademoiselle"]);
const standaloneSubject = (word) => STANDALONE_SUBJECTS.has(word.toLowerCase()) || spellChecker.getMorph(word.toLowerCase()).some((m) => /:O[sdint]/.test(m));

// Ce qui suit un sujet en tête de phrase : un verbe conjugué à la 3e personne, éventuellement après
// « ne » et des pronoms compléments (« Marika ne pourra », « Tiziri me l'a dit », « Mennad n'a rien
// dit »), ou « et » et un autre nom à majuscule (« Skura et Nuja ont parlé »). Renvoie "verbe", ou
// "nom" quand le mot qui suit peut aussi être un nom (« Excelente note », « Bonen route »), sinon null.
const AFTER_SUBJECT = /^\s+(?:ne\s+|n['’])?((?:(?:me|te|se|le|la|les|lui|leur|y|en|nous|vous)\s+|[mtsl]['’]){0,2})(\p{L}+)/iu;

function subjectPosition(after) {
    if (/^\s+et\s+\p{Lu}\p{Ll}/u.test(after)) {
        return "verbe";
    }
    // Campagne 12 (précision) : un homophone mis à la place du verbe, que le mot suivant confirme (« Ziri à
    // pris », « Ziri à l'air fatigué », « Tiziri ce souvient », « Yanni ne sans sortira pas », « Tanina peu se
    // reposer ») : le prénom reste le sujet, la faute est sur le mot d'après. Les suggestions proches restent
    // examinées par startingName ; « Domage à tous », « Bonjoir et merci » restent soulignés.
    const homophone = /^\s+(?:ne\s+|n['’])?(?:[mtl]['’])?(à|peu|ce|sans)\s+(?:(?:bien|toujours|déjà|mal|vite|encore|souvent|jamais|vraiment)\s+)?(\p{L}+)(['’]?)/iu.exec(after);
    if (homophone) {
        const [, word, next, apostrophe] = homophone;
        const morphs = spellChecker.getMorph(next.toLowerCase());
        const confirmed = /^à$/i.test(word) ? morphs.some((m) => /:Q/.test(m)) || (/^l$/i.test(next) && apostrophe && /^\s+(?:ne\s+|n['’])?(?:[mtl]['’])?à\s+l['’]air\b/iu.test(after))
            : /^peu$/i.test(word) ? /^(?:pas|plus|jamais|me|te|se|le|la|les|lui|leur|y|en|nous|vous)$/i.test(next) || morphs.some((m) => /:Y/.test(m))
                : morphs.some((m) => /:V[^/]*:(?:Ip|Iq|Is|If|K)/.test(m)) && !/^(?:est|sont|était|étaient|sera|seront|serait|fut|n|ne)$/i.test(next);
        if (confirmed) {
            return "verbe";
        }
    }
    const found = AFTER_SUBJECT.exec(after);
    if (!found) {
        return null;
    }
    const morphs = spellChecker.getMorph(found[2].toLowerCase());
    if (!morphs.some((m) => /:V[^/]*:(?:Ip|Iq|Is|If|K|Sp|Sq)/.test(m) && /:3[sp]/.test(m))) {
        return null;
    }
    // « a », « est » : verbes avant tout, malgré la lettre et le point cardinal.
    if (!morphs.some((m) => /:[NA]/.test(m)) || morphs.some((m) => /^>(?:avoir|être)\//.test(m))) {
        return "verbe";
    }
    // « Soudian la porte claque », « Ouvr la porte » : un déterminant et un nom, pas un pronom et un verbe.
    return /(?:^|\s)(?:le|la|les|leur)\s+$|l['’]$/i.test(found[1]) ? null : found[1] ? "verbe" : "nom";
}

// Un mot qui peut ouvrir une phrase devant son verbe : adverbe (« Soudain »), mot interrogatif
// (« Pourquoi »), conjonction, interjection ou infinitif (« Manger est bon ») ; devant un mot qui peut
// aussi être un nom, de plus : adjectif, déterminant, préposition ou impératif (« Bonne route »,
// « Cette porte »). Pas un nom commun seul (il lui faudrait un déterminant), ni un verbe conjugué, ni « dont ».
const OPENS_BEFORE_VERB = /:W|:G:[UCJ]|:[YJ](?=[:/]|$)/;
const OPENS_BEFORE_NOUN = /:W|:G:[UCJDR]|:[YJAE](?=[:/]|$)/;

// Prénom inconnu en tête de phrase (« Ziri a décidé », « Marika ne pourra », « Skura et Nuja ont
// parlé ») : épargné quand il est sujet et qu'aucune des premières suggestions ne tiendrait à sa
// place : le même mot aux accents, à l'apostrophe ou au trait d'union près (« Ecris l'adresse » →
// Écris), un pronom proche (« Ell a mangé » → Elle, « Quelqun a appelé » → Quelqu'un), ou un mot
// courant tout proche qui peut ouvrir la phrase (« Pouquoi est-il parti ? » → Pourquoi). Un nom
// propre proche ne compte pas : « Yanni » n'est pas une faute pour Yann, ni « Marika » pour Mariko.
// Campagne 11 : de même devant une virgule ou un deux-points (« Ziri, reste à la maison »,
// « Tatoeba : … ») ; là, n'importe quel mot courant tout proche fait soupçonner une faute, nom compris
// (« Bonjoru, … » → Bonjour, « Résolutoin : … » → Résolution). Et un prénom connu qui ne diffère que
// par les accents est une autre graphie, pas une faute (« Felix ira avec elle », « Leon était là »).
function startingName(word, context, after) {
    const position = subjectPosition(after) ?? (/^\s*[,:]/.test(after) ? "pause" : null);
    if (!position || COMMON_MISSPELLINGS[word.toLowerCase()] || barbarismSuggestions(word).confident) {
        return false;
    }
    const opens = position === "verbe" ? OPENS_BEFORE_VERB : OPENS_BEFORE_NOUN;
    const lower = word.toLowerCase();
    const plain = (text) => stripAccents(text.toLowerCase()).replace(/['’-]/g, "");
    // Pronom à une retouche, ou à deux s'il garde la première lettre (« Eel est partie » → Elle) :
    // « Kumi » n'est pas une faute pour « Quoi ».
    const near = (candidate) => {
        const distance = damerau(candidate, lower, 2);
        return distance <= (word.length >= 8 ? 2 : 1) || (distance <= 2 && stripAccents(candidate[0]) === stripAccents(lower[0]));
    };
    let scored = null;
    return !spellSuggestions(word, context).slice(0, 3).some((candidate) => {
        const low = candidate.toLowerCase();
        const morphs = spellChecker.getMorph(candidate);
        const firstName = morphs.length > 0 && morphs.every((m) => /:M1/.test(m));  // « Felix » et Félix (campagne 11)
        const variant = (morphs.some((m) => /:M/.test(m)) && nameVariant(word, candidate)) || firstName;  // « Matéo » et non Mateo
        if ((plain(candidate) === plain(word) && !variant) || (standaloneSubject(candidate) && near(low))) {
            return true;
        }
        if (position === "pause") {
            // Un mot du dictionnaire (pas un nom propre) à une faute de frappe simple, quelle que soit sa
            // fréquence (« bonjour » est rare dans la table des fréquences), ou une faute d'oreille courante
            // (« Apparament » → Apparemment) ; « Ziri » → Zizi n'en est pas une.
            // (« Appelez-moi » compte ; « Le cornu », deux mots, non : « Lecornu, c'est… » est un nom ; un passé
            // simple seul non plus : « Tanina, ta fille… » n'est pas une faute pour « Tanna ».) L'apostrophe et
            // les accents ne comptent pas : « Aujourdui » → Aujourd'hui.
            const rareTense = morphs.length > 0 && morphs.every((m) => /:V[^/]*:(?:Is|Sq)/.test(m) && !/:(?:Ip|Iq|If|K|Sp|E|Y|Q)(?=[:/]|$)/.test(m));
            if (candidate.includes(" ") || rareTense || (morphs.length > 0 && morphs.every((m) => /:M/.test(m)))) {
                return false;
            }
            scored ??= new Map(scoredEditCandidates(word, context));
            return c11prTypoCost(plain(word), plain(candidate)) <= 0.9 || (scored.get(low) ?? Infinity) <= 0.9;
        }
        if (commonness(low) < 0.6 || !spellChecker.getMorph(low).some((m) => opens.test(m))) {
            return false;
        }
        scored ??= new Map(scoredEditCandidates(word, context));
        return (scored.get(low) ?? Infinity) <= 0.8;
    });
}

// Autre graphie d'un prénom plutôt que faute : l'accent que le texte a mis exprès (« Matéo » et non
// Mateo), une consonne simple ou double (« Matéo » et non Mattéo). Campagne 11 : pas un accent déplacé,
// qui retire au nom l'un des siens (« Nöel » pour Noël).
function nameVariant(word, name) {
    if (word.length === name.length && stripAccents(word) === stripAccents(name)) {
        return [...word].some((letter, i) => letter !== stripAccent(letter) && name[i] !== letter)
            && [...name].every((letter, i) => letter === stripAccent(letter) || word[i] === letter);
    }
    const single = (text) => text.toLowerCase().replace(/(\p{L})\1/gu, "$1");
    return single(word) === single(name) && spellChecker.getMorph(name).some((m) => /:M1/.test(m));
}

// Un mot inconnu avec une majuscule au milieu d'une phrase est presque toujours un nom propre ou
// une marque (Elegoo, Captur, Proxmox). On ne le souligne que si un nom propre connu est tout
// proche (« Marseile » → Marseille), sauf autre graphie d'un prénom (Matéo), et sauf dans une suite
// de noms (« les dossiers Dumont et Vasseur ») ou juste après un nom commun (« le dossier Dumont ») :
// là, seul un nom très connu tout proche fait soupçonner une faute (« Lyon, Marseile et Toulouse »,
// « le garage Martn »). Après un nom au pluriel, c'est une marque (« les copieurs Ricoh »).
// En tête de phrase, voir startingName.
function likelyProperNoun(word, before, context, after = "") {
    if (!/^\p{Lu}\p{Ll}/u.test(word)) {
        return false;
    }
    if (/(?:^|[.!?…:;«"“(\-•*]\s*)$/u.test(before.trimEnd()) || before.trim() === "") {
        return startingName(word, context, after);
    }
    const limit = word.length >= 8 ? 2 : 1;
    const close = spellSuggestions(word, context).slice(0, 3)
        .filter((c) => spellChecker.getMorph(c).some((m) => /:M/.test(m)) && !nameVariant(word, c) && c11prNameTypo(word, c)
            // (campagne 11 : un accent déplacé compte pour une seule retouche, « Nöel » → Noël)
            && (damerau(c.toLowerCase(), word.toLowerCase(), limit) <= limit || stripAccents(c.toLowerCase()) === stripAccents(word.toLowerCase())));
    if (!close.length) {
        return true;
    }
    const previous = /(\p{Ll}[\p{L}'’-]*)\s+$/u.exec(before)?.[1];
    const morphs = previous ? spellChecker.getMorph(previous) : [];
    const afterNoun = morphs.length > 0 && morphs.every((m) => /:N/.test(m));
    if (afterNoun && morphs.every((m) => /:p(?=[:/]|$)/.test(m))) {
        return true;  // « les copieurs Ricoh », « des pneus Michelin »
    }
    const inList = afterNoun || /\p{Lu}[\p{L}'’-]*(?:\s*,|\s+(?:et|ou))\s+$/u.test(before) || /^(?:\s*,|\s+(?:et|ou))\s+\p{Lu}/u.test(after);
    return inList && !close.some((c) => self.AriaFrequences?.known(c) && commonness(c) >= 0.65);
}

// Campagne 11 (précision) : un nom propre proche ne fait soupçonner une faute que s'il s'agit d'un nom
// de lieu ou de famille (pas d'un prénom : « Layla » n'est pas une faute pour Leyla, ni « Marika » pour
// Maria, ni « Willi » pour Will ; les prénoms varient trop), et seulement à un accent près
// (« Montreal » → Montréal, « Nimes » → Nîmes) ou par une faute de frappe simple (lettre oubliée,
// doublée, inversée, voisine) sur un nom très courant (« Marseile », « Toulous », « Parris »).
// « Taza » n'est pas une faute pour Gaza, ni « Tichy » pour Vichy, ni « Hilton » pour Milton. Un prénom
// très courant compte seulement s'il est écrit comme il se prononce (« Je m'appelle Laurant » → Laurent).
function c11prNameTypo(word, name) {
    const morphs = spellChecker.getMorph(name);
    const cost = c11prTypoCost(word.toLowerCase(), name.toLowerCase());
    const famous = !!self.AriaFrequences?.known(name) && commonness(name) >= 0.6;
    if (morphs.some((m) => /:M[P2]/.test(m))) {
        return cost <= ACCENT_ONLY_COST || (cost <= 0.8 && famous);
    }
    // Un accent faux sur un nom qui est aussi un mot ordinaire reste une faute (« les marchés de Nöel » → Noël).
    if (cost <= ACCENT_ONLY_COST && morphs.some((m) => /:[NA]/.test(m) && !/:M/.test(m))) {
        return true;
    }
    return morphs.some((m) => /:M1/.test(m)) && famous && cost <= 0.5;
}

// Coût d'une faute de frappe simple qui mène de a à b (mêmes coûts que scoredEditCandidates, sans
// la fréquence des mots) ; Infinity au-delà d'une retouche.
function c11prTypoCost(a, b) {
    if (stripAccents(a) === stripAccents(b)) {
        return a === b ? 0 : ACCENT_ONLY_COST;
    }
    // Graphie d'un même son (« Laurant » → Laurent, « Apparament » → Apparemment).
    for (const [from, to] of SOUND_SWAPS) {
        for (let at = a.indexOf(from); at !== -1; at = a.indexOf(from, at + 1)) {
            if (a.slice(0, at) + to + a.slice(at + from.length) === b) {
                return at === 0 || at + from.length === a.length ? 0.8 : 0.4;
            }
        }
    }
    const first = (i) => (i === 0 ? 0.3 : 0);
    if (a.length === b.length) {
        const diff = [...a].map((letter, i) => (letter !== b[i] ? i : -1)).filter((i) => i >= 0);
        if (diff.length === 1) {
            return substitutionCost(a[diff[0]], b[diff[0]]) + first(diff[0]);
        }
        const [i, j] = diff;
        return diff.length === 2 && j === i + 1 && a[i] === b[j] && a[j] === b[i] ? 0.7 + first(i) : Infinity;
    }
    if (Math.abs(a.length - b.length) !== 1) {
        return Infinity;
    }
    const [long, short] = a.length > b.length ? [a, b] : [b, a];
    let i = 0;
    while (i < short.length && long[i] === short[i]) {
        i++;
    }
    if (long.slice(i + 1) !== short.slice(i)) {
        return Infinity;
    }
    return (long[i] === long[i - 1] || long[i] === long[i + 1] ? 0.6 : 0.75) + first(i);
}

// Campagne 11 (précision) : mots absents du dictionnaire qui ne sont pas des fautes.
// Noms de langues que le dictionnaire ignore (« Je parle le tamazight », « le toki pona », « le klingon »).
const C11PR_LANGUAGES = new Set(["tamazight", "amazigh", "amazighe", "amazighs", "amazighes", "tamajaq", "tamasheq", "tachelhit", "tarifit", "lojban",
    "klingon", "kotava", "láadan", "novial", "quenya", "sindarin", "dothraki", "kurmandji", "kurmanji", "sorani", "kannada", "bachkir",
    "tchouvache", "oudmourte", "komi", "carélien", "dari", "soundanais", "samoan", "aymara", "bélarusse", "shanghaïen"]);
// Préfixes savants qui forment des mots à la demande (« autodissolution », « métacognitif »,
// « cognitivo-sémantique », « cyber-physiques ») : du plus long au plus court.
const C11PR_PREFIXES = ["anthropo", "pseudo", "crypto", "hyper", "infra", "inter", "intra", "macro", "micro", "multi", "neuro", "proto", "psycho", "radio",
    "socio", "supra", "trans", "ultra", "contre", "extra", "super", "cyber", "pragma", "anti", "auto", "hypo", "info", "méga", "méta", "mini", "maxi", "mono",
    "nano", "para", "péri", "post", "poly", "semi", "sémio", "télé", "géo", "éco", "bio", "néo", "dés", "sur", "pré", "dé", "ré"].sort((a, b) => b.length - a.length);
// Suffixes savants qui s'échangent dans une même famille de mots (-logue, -logie ; -isme, -iste).
const C11PR_SUFFIX_FAMILIES = [["logues", ["logie", "logies"]], ["logue", ["logie", "logique"]], ["logie", ["logue", "logique"]], ["ismes", ["iste", "istes"]],
    ["isme", ["iste", "istes", "ique"]], ["istes", ["isme"]], ["iste", ["isme"]]];
// Particules des noms arabes ou berbères, liées par un trait d'union (« la mosquée al-Aqsa », « Djalâl ad-Dîn »).
const C11PR_NAME_PARTICLE = /^(?:al|el|ad|ed|ar|as|ach|ash|at|az|an|ibn|ben|bin|bou|abou|abu|ould|aït|ait|ath|beni)-\p{Lu}/u;

function c11prKnownPart(part) {
    return spellChecker.isValid(part) || spellChecker.isValid(part.toLowerCase());
}

function c11prSpared(word, line, start, end) {
    const lower = word.toLowerCase();
    const before = line.slice(0, start);
    const after = line.slice(end);
    // Faute connue (« rénumération » → rémunération, « faisez » → faites) : jamais épargnée.
    if (COMMON_MISSPELLINGS[lower] || COMMON_MISSPELLED_STEMS.some(([wrong]) => lower.startsWith(wrong)) || barbarismSuggestions(word).confident) {
        return false;
    }
    // Nom de langue (« le tamazight », « Je parle kurmandji », « Le toki pona est une langue construite »).
    if (C11PR_LANGUAGES.has(lower) || (lower === "toki" && /^\s+pona\b/iu.test(after)) || (lower === "pona" && /\btoki\s+$/iu.test(before))) {
        return true;
    }
    // Lettre seule hors du fil du texte : alphabet énuméré (« a, b, c, ç, d »), « la lettre ß ».
    // « Á l'heure » (lettre suivie d'un mot) reste une faute.
    if ([...word].length === 1 && !/^\s+\p{L}/u.test(after)) {
        return true;
    }
    // Interjection aux lettres répétées (« Ohhh ! », « Aah », « Pfff… », « Arrgghh ! ») : la même, une fois
    // les répétitions réduites, est une interjection du dictionnaire (oh, ah, pff, argh).
    if (/(\p{L})\1/u.test(lower)) {
        const forms = [lower.replace(/(\p{L})\1+/gu, "$1"), lower.replace(/(\p{L})\1{2,}/gu, "$1$1")];
        if (forms.some((form) => spellChecker.getMorph(form).some((m) => /:J/.test(m)))) {
            return true;
        }
    }
    if (word.includes("-")) {
        // « al-Aqsa », « ad-Dîn », « Aït-Ouabane ».
        if (C11PR_NAME_PARTICLE.test(word)) {
            return true;
        }
        // Composé savant : un préfixe ou un élément en -o, puis des mots du dictionnaire
        // (« cognitivo-sémantique », « socio-écologique », « intra-actif », « ischio-jambiers »).
        // « tout-à-l'heure », « porte-feuille » restent soulignés : aucun préfixe.
        const parts = word.split("-");
        const combining = (part) => C11PR_PREFIXES.includes(part.toLowerCase()) || /^\p{Ll}{3,}o$/u.test(part);
        if (parts.length >= 2 && parts.every(Boolean) && c11prKnownPart(parts.at(-1)) && parts.slice(0, -1).some(combining)
            && parts.slice(0, -1).every((part) => combining(part) || c11prKnownPart(part))) {
            return true;
        }
        return false;
    }
    // Préfixe savant soudé à un mot du dictionnaire (« autodissolution », « métamatériaux », « réanticipe »),
    // quand aucune faute de frappe simple n'explique le mot : « réprendre » (→ reprendre), « révenir » restent.
    const prefix = C11PR_PREFIXES.find((p) => lower.startsWith(p) && lower.length - p.length >= 4 && spellChecker.isValid(lower.slice(p.length)));
    if (prefix && !nearWord(word)) {
        return true;
    }
    // Dérivé savant d'un mot du dictionnaire, de la même famille (« néonatologue » ← néonatologie,
    // « apidologue » ← apidologie, « fiabilisme » ← fiabiliste), qu'aucune faute de frappe simple n'explique.
    const family = C11PR_SUFFIX_FAMILIES.find(([suffix]) => lower.endsWith(suffix) && lower.length - suffix.length >= 4);
    if (family && family[1].some((other) => spellChecker.isValid(lower.slice(0, -family[0].length) + other)) && !nearWord(word)) {
        return true;
    }
    // Mot seul entre guillemets, qu'aucune faute de frappe simple n'explique, et qu'on présente comme un mot
    // cité : nom à majuscule, lettres étrangères, ou « le mot … », « … signifie » (« le mot « sword » »,
    // « « gol » signifie “vide” », « « Sverige » »). « Il m'a répondu « dacord » » reste souligné.
    if (/[«"“]\s*$/u.test(before) && /^\s*[»"”]/u.test(after) && !nearWord(word)) {
        const named = /^\p{Lu}/u.test(word) || /[^a-zàâäçéèêëîïôöùûüÿœæ'’-]/u.test(lower);
        const cited = /(?<!\p{L})(?:mot|mots|terme|nom|expression|verbe|substantif|adjectif|préfixe|suffixe|appelle|appelons|appellent|appelait|nommé|nommée|baptisé)(?!\p{L})(?:\s+[\p{L}-]+){0,2}\s*[«"“]\s*$/iu.test(before)
            || /^\s*[»"”]\s*,?\s*(?:signifie|signifiant|veut dire|voulant dire|se dit|désigne)(?!\p{L})/iu.test(after);
        if (named || cited) {
            return true;
        }
    }
    // Citation en langue étrangère (« heute Morgen », « bobby pin ») : au moins deux mots inconnus du
    // dictionnaire, plus de la moitié de la citation. Même règle que names.js, mais comptée sur le
    // dictionnaire : les noms propres épargnés plus haut ne font plus tomber le compte sous deux.
    const open = Math.max(before.lastIndexOf("«"), before.lastIndexOf("“"), before.lastIndexOf("\""));
    const close = open >= 0 ? line.slice(open + 1).search(/[»”"]/u) : -1;
    if (open >= 0 && close >= 0 && open + 1 + close >= end) {
        const words = line.slice(open + 1, open + 1 + close).match(/\p{L}[\p{L}'’-]*/gu) ?? [];
        const unknown = words.filter((w) => !c11prKnownPart(w)).length;
        if (unknown >= 2 && unknown * 2 > words.length) {
            return true;
        }
    }
    return false;
}

// « Tu pourrai m'appeler ? », « Je serait là demain », « Je vous saurez gré » : Grammalecte corrige la
// personne mais hésite entre futur et conditionnel. On met en tête celui que la phrase appelle :
// conditionnel dans une question, dans « saurais gré » et avec les verbes de politesse (je voudrais,
// tu devrais) ; futur avec un repère de temps à venir (demain, la semaine prochaine…).
// Campagne 11 : aussi « par avance », « d'avance », « désormais », et une heure (« vers 19 h », « à 8 h 30 ») :
// « Je serait là vers 19 h, garde-moi une place » → serai ; « l'attention que vous porterais à ma demande »,
// avec « je vous remercie par avance » → porterez.
const FUTURE_MARKERS = /(?:^|[\s'’])(demain|bientôt|prochaine?s?|plus tard|tout à l'heure|ce soir|cette semaine|dans (?:une|un|deux|trois|quatre|cinq|dix|quelques|\d+)|dès que|quand|lorsque|lorsqu|par avance|d['’]avance|désormais|dorénavant|(?:à|vers|dès|avant)\s+\d{1,2}\s*h(?:\s*\d{2})?)(?=[\s,.!?;:]|$)/iu;
const PAST_THEN_QUE = /(?:^|\s)(?:pensais|pensait|pensions|pensaient|croyais|croyait|croyions|savais|savait|disais|disait|espérais|espérait|imaginais|imaginait|(?:ai|as|a|avais|avait)\s+(?:dit|pensé|cru|su|promis|annoncé|juré))\s+qu/iu;
const POLITE_VERBS = new Set(["pouvoir", "vouloir", "devoir", "aimer", "souhaiter", "préférer", "falloir", "désirer"]);
// Souhait ou désir : conditionnel même avec un repère futur (« il souhaiterait vous voir la semaine prochaine »).
const WISH_VERBS = new Set(["vouloir", "aimer", "souhaiter", "préférer", "désirer"]);

// Classement des suggestions de conjugaison (banc du 06/11/2026) : on change ce qui est faux, pas le
// reste. Une forme au même temps que le mot écrit passe devant (« Elle pris » → prit, pas prise ;
// « Trois élèves devrons » → devront, pas devraient) ; un participe écrit seul prend le temps des
// autres verbes de la phrase (« Pendant que je préparé…, les enfants faisaient » → préparais) ; un
// participe seul ne passe pas devant quand il n'y a pas d'auxiliaire.
const tensesOf = (morphs) => new Set(morphs.filter((m) => /:V/.test(m)).map((m) => /:(Ip|Iq|Is|If|K|Sp|Sq)(?=[:/]|$)/.exec(m)?.[1]).filter(Boolean));
// Règles d'Aria qui choisissent elles-mêmes le temps (campagne 10 : « quel jour vous conviendrait ? »,
// « je vous ferai parvenir dès réception ») : ni ce classement ni celui du futur et du conditionnel
// ne changent leur ordre. Campagne 11 : de même pour l'accord du verbe avec un sujet éloigné, qui ne
// change que la personne et garde le temps écrit (« Les badges d'accès devrait arriver la semaine
// prochaine » → devraient, pas « devront »). Campagne 12 (conjugaison) : toute règle dont le nom finit par
// « _temps_choisi » (« Elle m'a dit qu'elle viendrais plus tard » → viendrait, pas « viendra »).
const ARIA_TENSE_CHOSEN = /_(personne_complement|futur_repere|accord_sujet_loin|accord_sujet_verbe|temps_choisi)$/;
function orderConjugation(line, grammar) {
    return grammar.map((match) => {
        const original = line.slice(match.start, match.end);
        if (!/^\p{L}+$/u.test(original) || match.suggestions.length < 2 || !match.suggestions.every((s) => /^\p{L}+$/u.test(s)) || ARIA_TENSE_CHOSEN.test(match.rule)) {
            return match;
        }
        const own = spellChecker.getMorph(original.toLowerCase());
        if (!own.some((m) => /:V/.test(m))) {
            return match;
        }
        // Seulement là où un verbe conjugué est attendu : pas après une préposition (« de vous annoncé »
        // → annoncer), ni quand un participe accordé est proposé sans sujet pronom (« Les candidatures
        // reçus » → reçues).
        const before = line.slice(0, match.start);
        const afterPreposition = /(?:^|[\s'’])(?:de|d['’]|à|pour|sans|par|après)\s*(?:(?:me|te|se|nous|vous|le|la|les|lui|leur|y|en|m['’]|t['’]|s['’]|l['’])\s*)?$/iu.test(before);
        const firstIsParticiple = spellChecker.getMorph(match.suggestions[0].toLowerCase()).some((m) => /:Q/.test(m));
        if (afterPreposition || (!expectedPerson(before) && firstIsParticiple)) {
            return match;
        }
        const ownTenses = tensesOf(own);
        const [from, to] = sentenceBounds(line, match.start, match.end);
        const others = (line.slice(from, match.start) + " " + line.slice(match.end, to)).match(/\p{L}+/gu) ?? [];
        const contextTenses = new Map();
        for (const word of others) {
            const morphs = spellChecker.getMorph(word.toLowerCase());
            if (morphs.length && morphs.every((m) => /:V/.test(m)) && !morphs.some((m) => /:[NAQ]/.test(m))) {
                for (const tense of tensesOf(morphs)) {
                    contextTenses.set(tense, (contextTenses.get(tense) ?? 0) + 1);
                }
            }
        }
        const contextTense = [...contextTenses].sort((a, b) => b[1] - a[1])[0]?.[0];
        const afterAuxiliary = AFTER_AUXILIARY.test(line.slice(0, match.start));
        // Campagne 11 : un pronom sujet juste avant (« quand vous pensé avoir fini » → pensez, pas penser) :
        // la forme conjuguée à sa personne passe devant tout le reste.
        const person = expectedPerson(before);
        const score = (suggestion) => {
            const morphs = spellChecker.getMorph(suggestion.toLowerCase());
            const tenses = tensesOf(morphs);
            let value = 0;
            if (person && morphs.some((m) => /:V[^/]*:(Ip|Iq|Is|If|K|Sp|Sq)/.test(m) && m.includes(person))) {
                value -= 1.5;
            }
            if (ownTenses.size && [...tenses].some((t) => ownTenses.has(t))) {
                value -= 1;
            } else if (!ownTenses.size && contextTense && tenses.has(contextTense)) {
                value -= 1;
            }
            if (!afterAuxiliary && morphs.length && morphs.every((m) => /:Q/.test(m) || !/:V/.test(m)) && ownTenses.size) {
                value += 0.5;
            }
            return value;
        };
        const ranked = match.suggestions.map((s, index) => ({ s, index, value: score(s) })).sort((a, b) => a.value - b.value || a.index - b.index).map((x) => x.s);
        return ranked.join("|") === match.suggestions.join("|") ? match : { ...match, suggestions: ranked };
    });
}

// Chaque suggestion d'orthographe est essayée dans la phrase : celle que Grammalecte accepte sans
// nouvelle faute autour passe devant (« Il pleuvais » → pleuvait, pas « pleurais » ; « ils sachrnt »
// → sachent). Les quatre premières seulement, et seulement si l'essai les départage.
// Garde-fous : seule la phrase du mot est réanalysée (un texte peut tenir sur une seule ligne de 40 Ko),
// et au plus FIT_BUDGET mots par analyse (un texte anglais vérifié en français : un mot sur deux est
// « absent du dictionnaire »).
// Modèle de langue (paires de mots, Tatoeba) : il remonte la suggestion que les mots voisins rendent
// nettement plus probable (« Nous paryons à Paris » → partons) et repère les homophones (voir check()).
// Chargé à la première vérification, même sans faute (les homophones en ont besoin) : importScripts
// synchrone de ngrammes-fr.js (≈ 6 Mo), puis tables construites au premier ready(). Une seule fois
// par worker ; ce premier check() attend.
let ngramsLoaded = false;
function loadNgrams() {
    if (!ngramsLoaded) {
        ngramsLoaded = true;
        try {
            importScripts(new URL("../shared/ngrammes-fr.js", self.location).href, new URL("../shared/contextes-fr.js", self.location).href, new URL("../shared/voisinage-fr.js", self.location).href, new URL("../shared/ngrammes.js", self.location).href);
        } catch {
            // sans modèle, l'ordre reste celui des retouches et des fréquences
        }
    }
    return !!self.AriaNgrammes?.ready("fr");
}
function contextRerank(line, start, end, suggestions) {
    return loadNgrams() ? self.AriaNgrammes.rerank("fr", line, start, end, suggestions) : suggestions;
}

// --- Modèle de langue appris (campagne 15) ---
// Les règles disent pourquoi un mot est faux ; celui-ci dit quel mot va dans la phrase, d'après tous les autres. Il
// note, pour chaque mot, les formes qu'on a pu vouloir écrire (modele/candidats.js), puis modele/arbitre.js réunit
// son avis et les alertes des règles. Chargé à la première vérification, une fois par worker. Sans le fichier, ou s'il
// est illisible, les règles travaillent seules, comme avant.
const MODEL_FILES = ["traits", "candidats", "preparation", "reseau", "arbitre"];
let languageModel;
function loadModel() {
    if (languageModel === undefined) {
        languageModel = null;
        try {
            const request = new XMLHttpRequest();
            request.open("GET", new URL("../../data/modele-fr.bin", self.location).href, false);
            request.responseType = "arraybuffer";
            request.send();
            if (!request.response?.byteLength) {
                return null;
            }
            importScripts(...MODEL_FILES.map((file) => new URL(`modele/${file}.js`, self.location).href));
            const network = Reseau.create(request.response);
            const candidates = Candidats.create({
                isValid: (word) => spellChecker.isValid(word), getMorph: (word) => spellChecker.getMorph(word), conj, mfsp, phonet,
                known: (word) => self.AriaFrequences.known(word), commonness, coutDe: Proches.coutDe,
            });
            candidates.apprendreSons([...network.vocabulaires.formes.keys()]);
            const preparation = Preparation.create({
                isValid: (word) => spellChecker.isValid(word), getMorph: (word) => spellChecker.getMorph(word), commonness, candidats: candidates,
                estForme: (word) => spellChecker.oMainDic.lookup(word), proposer: (word) => modelProposals(word, candidates),
            }, network.vocabulaires);
            languageModel = Arbitre.create(preparation, network, { getMorph: (word) => spellChecker.getMorph(word) });
        } catch (error) {
            console.warn("Modèle de langue français non chargé :", error?.message ?? error);
        }
    }
    return languageModel;
}

// Corrections d'un mot absent du dictionnaire, hors de toute phrase : celles des retouches, les mots de même son, les
// mots collés, puis les autres formes des trois premières (« démménage » → déménage, déménagent). [[forme, coût], …]
const MODEL_PROPOSALS = 44;
const modelProposalCache = new Map();
function modelProposals(word, candidates) {
    const cached = modelProposalCache.get(word);
    if (cached) {
        return cached;
    }
    let costs = null;
    const list = computeSpellSuggestions(word, {}, (found) => {
        costs = found;
    });
    const all = new Map(costs ? costs.slice(0, C13_KEPT) : list.map((form, rank) => [form, 0.3 * rank - 1]));
    const add = (form, cost) => all.set(form, Math.min(all.get(form) ?? 9, cost));
    for (const [form, cost] of candidates.decoller(word)) {
        add(form, cost);
    }
    for (const form of candidates.memeSon(word)) {
        add(form, 1.1 - commonness(form));
    }
    for (const [form, cost] of [...all].slice(0, 3)) {
        for (const [other, kind] of form.includes(" ") ? [] : candidates.pour(form.toLowerCase())) {
            if (kind <= Candidats.SORTE.flexion) {
                add(other, cost + (kind === Candidats.SORTE.flexionSon ? 0.35 : 0.7));
            }
        }
    }
    const proposals = [...all].sort((a, b) => a[1] - b[1]).slice(0, MODEL_PROPOSALS);
    if (modelProposalCache.size >= SUGGESTION_CACHE_MAX) {
        modelProposalCache.clear();
    }
    modelProposalCache.set(word, proposals);
    return proposals;
}

const FIT_BUDGET = 40;
let fitBudget = FIT_BUDGET;
const fitCache = new Map();
// Fautes de grammaire d'une phrase qui comptent pour juger une suggestion (conjugaison, accords,
// confusions), pas le style (« pleut dehors » : pléonasme) ni la typographie, ni le trait d'union de
// l'impératif que le texte a oublié (« Depêche toi » → Dépêche, pas Dépêché).
function fitErrors(variant) {
    if (!fitCache.has(variant)) {
        if (fitCache.size > 500) {
            fitCache.clear();
        }
        fitCache.set(variant, gc_engine.parse(variant, "FR", false, null, false)
            .filter((e) => /conj|gn_|ppas|conf_|infi|vmode|imp_|sgpl/.test(e.sRuleId) && !/pleo|typo|esp|apos|maj|nbsp|redon|imp_union/.test(e.sRuleId))
            .map((e) => ({ rule: e.sRuleId, start: e.nStart, end: e.nEnd, suggestions: (e.aSuggestions || []).filter((sugg) => sugg !== "") })));
    }
    return fitCache.get(variant);
}
// Campagne 11 : fautes enchaînées. Le mot mal écrit en cache souvent une autre, que seule la bonne
// suggestion fait voir :
//   - sur le mot lui-même, un accord sûr (« Les dossié » → dossier, que Grammalecte met au pluriel ;
//     « j'ai commender » → commander, puis commandé) : la suggestion prend cette forme accordée ;
//   - sur un mot qui le suit, une faute nouvelle à correction sûre (« Nous avont prit » : avec « avons »,
//     « prit » → pris apparaît) : c'est une faute de plus dans le texte, pas un défaut de la suggestion,
//     qu'on ne lui compte pas (sinon « avant », qui ne fait rien voir, passait devant).
// Pas la conjugaison du mot lui-même (« Il pleuvais » : « pleurais » → pleurait ne vaut pas pleuvait).
const c11spSureList = (list) => list.length > 0 && list.every((sugg) => c11spGenderOnly(sugg, list[0]));
function fitInSentence(line, start, end, suggestions) {
    if (suggestions.length < 2 || fitBudget <= 0) {
        return suggestions;
    }
    fitBudget--;
    const [from, to] = sentenceBounds(line, start, end);
    line = line.slice(from, to);
    start -= from;
    end -= from;
    // Position d'une faute par rapport au mot : avant lui, ou après sa fin.
    const keyOf = (e, wordEnd) => (e.end <= start ? `${e.rule}|${e.start}|${e.end}` : `${e.rule}|+${e.start - wordEnd}|+${e.end - wordEnd}`);
    const written = new Set(fitErrors(line).map((e) => keyOf(e, end)));
    const top = suggestions.slice(0, 4);
    const tried = top.map((suggestion) => {
        let form = suggestion;
        let errors = fitErrors(line.slice(0, start) + suggestion + line.slice(end));
        const own = errors.find((e) => e.start === start && e.end === start + suggestion.length && /gn_|ppas|sgpl/.test(e.rule) && c11spSureList(e.suggestions) && !/\s/.test(e.suggestions[0]));
        // Seulement le nombre (« dossier » → dossiers) ou le participe d'un infinitif (« commander » →
        // commandé), et pas quand la suggestion ne fait qu'ajouter des accents au mot écrit : ses lettres
        // sont celles qu'on a tapées (« laissees » → laissées, que Grammalecte voudrait au masculin).
        const plural = (a, b) => b === `${a}s` || b === `${a}x` || a === `${b}s` || a === `${b}x`;
        const inflects = own && (plural(suggestion.toLowerCase(), own.suggestions[0].toLowerCase()) || (/ppas/.test(own.rule) && /er$/.test(suggestion) && /é$/.test(own.suggestions[0])))
            && stripAccents(suggestion.toLowerCase()) !== stripAccents(line.slice(start, end).toLowerCase());
        // Campagne 13 : la marque de genre ou de nombre que le texte a écrite reste (« les participes pasés » : passés, pas
        // « passé » ; « une version anoncée » : annoncée).
        const ending = /(?:e|s|es)$/.exec(line.slice(start, end).toLowerCase())?.[0];
        const unmarks = ending && suggestion.toLowerCase().endsWith(ending) && !own?.suggestions[0].toLowerCase().endsWith(ending);
        if (inflects && !unmarks && spellChecker.isValid(own.suggestions[0])) {
            form = own.suggestions[0];
            errors = fitErrors(line.slice(0, start) + form + line.slice(end));
        }
        const wordEnd = start + form.length;
        const count = errors.filter((e) => e.end > start - 25 && e.start < wordEnd + 25)
            .filter((e) => e.start < wordEnd || !c11spSureList(e.suggestions) || written.has(keyOf(e, wordEnd))).length;
        return { form, count };
    });
    if (new Set(tried.map((t) => t.count)).size < 2 && tried.every((t, k) => t.form === top[k])) {
        return suggestions;
    }
    const ranked = tried.map((t, index) => ({ ...t, index }))
        .sort((a, b) => a.count - b.count || a.index - b.index)
        .map((x) => x.form);
    return [...new Set([...ranked, ...suggestions.slice(4)])];
}

// Groupe « (déterminant) nom adjectif » mal accordé : Grammalecte propose parfois de changer le
// déterminant ou le nom (« une tarte délicieux » → un tarte délicieux ; « des factures complets » →
// facturés complets). Quand le genre du nom est sûr, on garde le nom et on accorde l'adjectif.
function preferNounGender(line, grammar) {
    return grammar.map((match) => {
        if (!/gn_/.test(match.rule)) {
            return match;
        }
        const original = line.slice(match.start, match.end);
        const words = original.split(/(\s+)/);
        const letters = words.filter((w, k) => k % 2 === 0);
        if (letters.length < 2 || letters.length > 3 || !letters.every((w) => /^\p{L}+$/u.test(w))) {
            return match;
        }
        const nounIndex = letters.findIndex((w) => homophones.nounGender(w));
        const adjective = letters.at(-1);
        if (nounIndex < 0 || nounIndex === letters.length - 1 || !spellChecker.getMorph(adjective.toLowerCase()).some((m) => /:[AQ]/.test(m))) {
            return match;
        }
        const noun = letters[nounIndex];
        const gender = homophones.nounGender(noun);
        const number = spellChecker.getMorph(noun.toLowerCase()).some((m) => /:N[^/]*:p/.test(m)) && !spellChecker.getMorph(noun.toLowerCase()).some((m) => /:N[^/]*:s/.test(m)) ? "p" : "s";
        const form = homophones.inflectWord(adjective, gender, number);
        if (!form || form === adjective.toLowerCase()) {
            return match;
        }
        words[words.length - 1] = form;
        const fix = words.join("");
        return { ...match, suggestions: [fix, ...match.suggestions.filter((s) => s !== fix)] };
    });
}

function orderFutureConditional(line, grammar) {
    return grammar.map((match) => {
        const original = line.slice(match.start, match.end);
        const first = match.suggestions[0];
        if (!first || !/^\p{L}+$/u.test(original) || !/r(ai|ais|ait|as|a|ions|iez|aient|ons|ez|ont)$/i.test(original) || ARIA_TENSE_CHOSEN.test(match.rule)) {
            return match;
        }
        // Verbe : celui du mot fautif ; personne : celle de la suggestion, sinon celle du sujet.
        const own = spellChecker.getMorph(original.toLowerCase()).find((m) => /:V[^/]*:(If|K)/.test(m));
        const entry = spellChecker.getMorph(first.toLowerCase()).find((m) => /:V[^/]*:(If|K)/.test(m));
        const person = (entry && /:([123][sp])/.exec(entry)?.[1]) || expectedPerson(line.slice(0, match.start))?.slice(1);
        const source = own ?? entry;
        if (!person || !source) {
            return match;
        }
        const lemma = source.slice(1, source.indexOf("/"));
        const future = conj.getConj(lemma, ":If", `:${person}`);
        const conditional = conj.getConj(lemma, ":K", `:${person}`);
        // Le mot est déjà à la bonne personne (la faute est ailleurs, « il viendra pas ») : on n'y touche pas.
        if (!future || !conditional || [future, conditional].includes(original.toLowerCase())) {
            return match;
        }
        // Phrase du mot : un point collé à la suite (« backup.log », « srv.example.fr ») ne la termine
        // pas (« Tu pourrai regarder le fichier backup.log quand tu auras deux minutes ? » est une question).
        let [from, to] = sentenceBounds(line, match.start, match.end);
        while (from > 1 && line[from - 1] === "." && /[\p{L}\p{N}]/u.test(line[from - 2]) && /[\p{L}\p{N}]/u.test(line[from] ?? "")) {
            [from] = sentenceBounds(line, from - 1, from - 1);
        }
        while (to < line.length && line[to - 1] === "." && /[\p{L}\p{N}]/u.test(line[to - 2] ?? "") && /[\p{L}\p{N}]/u.test(line[to])) {
            [, to] = sentenceBounds(line, to, to);
        }
        const sentence = line.slice(from, to);
        const after = line.slice(match.end, match.end + 8);
        let preferConditional = null;
        // Question : conditionnel de politesse (« Tu pourrai m'aider ? » → pourrais), mais pas pour un
        // futur ordinaire (« Est-ce que Léa et toi viendra ? » → viendrez).
        if ((/\?/.test(sentence) && (POLITE_VERBS.has(lemma) || !own || /:K/.test(own))) || /^\s*gré(?!\p{L})/u.test(after) || WISH_VERBS.has(lemma)) {
            preferConditional = true;
        } else if (PAST_THEN_QUE.test(line.slice(from, match.start))) {
            preferConditional = true;  // futur dans le passé : « je pensais que tu serais là »
        } else if (FUTURE_MARKERS.test(sentence)) {
            preferConditional = false;
        } else if (["devoir", "falloir"].includes(lemma) && (!own || /:K/.test(own) || ["1s", "2s", "2p"].includes(person))) {
            preferConditional = true;  // conseil : « tu devrais essayer »
        } else if (own) {
            preferConditional = /:K/.test(own);  // sinon, le temps du mot écrit (« tu pourra » → pourras)
        } else if (POLITE_VERBS.has(lemma)) {
            preferConditional = true;
        }
        if (preferConditional === null) {
            return match;
        }
        const best = followCase(original, preferConditional ? conditional : future);
        const second = followCase(original, preferConditional ? future : conditional);
        const keep = (x) => (/^\p{Lu}/u.test(original) ? x[0].toUpperCase() + x.slice(1) : x);
        return { ...match, suggestions: [...new Set([keep(best), keep(second), ...match.suggestions])].filter((x) => x.toLowerCase() !== original.toLowerCase()) };
    });
}

// « Les candidatures reçus après le 30 novembre ne seront pas étudiées » : Grammalecte lit « reçus »
// comme un verbe conjugué (je reçus) et propose « reçoivent ». Si la phrase a son verbe plus loin,
// c'est un participe à accorder avec le nom : on propose d'abord « reçues ».
function participleAfterNoun(line, grammar) {
    return grammar.map((match) => {
        const word = line.slice(match.start, match.end);
        if (!/conj/.test(match.rule) || !/^\p{L}+$/u.test(word)) {
            return match;
        }
        const entry = spellChecker.getMorph(word.toLowerCase()).find((m) => /:Q/.test(m));
        if (!entry) {
            return match;
        }
        const [, to] = sentenceBounds(line, match.start, match.end);
        const rest = homophones ? Homophones.tokenize(line.slice(match.end, to)) : [];
        const laterVerb = rest.some((t) => spellChecker.getMorph(t.text).some((m) => /:V[^/]*:(Ip|Iq|If|K|Is)/.test(m)) && !spellChecker.getMorph(t.text).some((m) => /:[NAQ]/.test(m)));
        const agreement = laterVerb && homophones.agreementBefore(line, match.start);
        if (!agreement) {
            return match;
        }
        const [gender, number] = agreement.split(":");
        const form = conj.getConj(entry.slice(1, entry.indexOf("/")), ":Q", `:${gender === "?" ? "m" : gender}:${number}`);
        if (!form || form === word.toLowerCase()) {
            return match;
        }
        return { ...match, suggestions: [form, ...match.suggestions.filter((x) => x !== form)] };
    });
}

// « Le colis a été livrer » : Grammalecte lit aussi « a été » comme « est allé » (tournure familière,
// sans suggestion) ; la vraie faute est le participe, qu'il signale aussi. On garde celle-là.
function dropFamiliarAvoirEte(errors) {
    return errors.filter((e) => !(/ppas_avoir_été__b2_a3/.test(e.sRuleId) && errors.some((o) => o !== e && /ppas_avoir_été/.test(o.sRuleId) && (o.aSuggestions || []).length)));
}

// Campagne 11 : pronom sujet de la proposition qui précède `end` (« Elle s'est », « elles sont »),
// ou null. Seulement le premier mot sujet après la dernière ponctuation, pour rester sûr.
const SUBJECT_GENDER = { elle: ["f", "s"], elles: ["f", "p"], il: ["m", "s"], ils: ["m", "p"] };
function clauseSubjectPronoun(line, end) {
    const tail = line.slice(0, end).split(/[.;:!?,«»()\n]/).at(-1);
    const word = /^\s*(?:(?:et|mais|puis|alors|donc|quand|lorsqu['’]|si|que|qu['’]|comme)\s+)?(elles?|ils?)\b/iu.exec(tail)?.[1]?.toLowerCase();
    return word ? SUBJECT_GENDER[word] : null;
}

// Campagne 11 : participe accordé avec « être » et proposé aux deux genres (« Elle s'est installer » →
// installé | installée) : le genre et le nombre du pronom sujet de la proposition passent devant. Pas
// avec « avoir » (l'accord suit alors le complément placé avant : « Elle les a vu »).
const ETRE_FORM = /(?:^|[\s'’])(?:suis|es|est|sommes|êtes|sont|étais|était|étions|étiez|étaient|serai|seras|sera|serons|serez|seront|serais|serait|seraient|fus|fut|furent|sois|soit|soient|été)\s+(?:\p{L}+\s+){0,2}$/iu;
function orderBySubjectGender(line, matches) {
    return matches.map((m) => {
        if (!/ppas|accord/.test(`${m.rule} ${m.detail}`) || m.suggestions.length < 2 || !ETRE_FORM.test(line.slice(0, m.start))
            || /(?:^|\s)(?:ai|as|a|avons|avez|ont|avais|avait|avions|aviez|avaient|aura|aurait|auraient)\s+été\s+(?:\p{L}+\s+){0,2}$/iu.test(line.slice(0, m.start))) {
            return m;
        }
        const subject = clauseSubjectPronoun(line, m.start);
        if (!subject) {
            return m;
        }
        const stem = (s) => s.toLowerCase().replace(/e?s?$/, "");
        const fits = (s) => (/es?$/i.test(s) === (subject[0] === "f")) && (/s$/i.test(s) === (subject[1] === "p"));
        const candidates = m.suggestions.slice(0, 3).filter((s) => !/\s/.test(s) && stem(s) === stem(m.suggestions[0]));
        const best = candidates.find(fits);
        if (!best || best === m.suggestions[0]) {
            return m;
        }
        return { ...m, suggestions: [best, ...m.suggestions.filter((s) => s !== best)] };
    });
}

// « Il faut que tu ais confiance » : Grammalecte propose « as » avant « aies ». Dans une proposition
// au subjonctif (il faut que, bien que, avant que, pour que…), le subjonctif passe devant.
// (Campagne 11 : aussi « il est donc impossible qu'il ai été » → ait, « je m'étonne que », « en attendant que »…)
// (« Il est temps que tu viennes », pas « le temps qu'il fait ».)
const SUBJUNCTIVE_BEFORE = /(?:^|[\s,])(?:il\s+)?(?:faut|faudrait|fallait|faudra|pour|avant|afin|sans|bien|pourvu|veux|voudrais|voulait|veut|souhaite|souhaiterais|aimerais|préfère|exige|demande|attends|doute|crains|quoique|condition|peur|crainte|important|nécessaire|possible|essentiel|dommage|normal|impossible|improbable|étonne|étonnant|surprenant|regrette|content|contente|heureux|heureuse|ravi|ravie|désolé|désolée|préférable|indispensable|souhaitable|urgent|(?<!\b(?:le|du|quel)\s)temps|attendant)\s+qu(?:e\s+|['’])\s*(?:\S+\s+){0,2}$/iu;

function orderSubjunctive(line, grammar) {
    return grammar.map((match) => {
        const word = line.slice(match.start, match.end);
        if (!/conj|_non_verbe|accord_sujet|_verbe$/.test(match.rule) || !match.suggestions.length || !/^\p{L}+$/u.test(word)) {
            return match;
        }
        const morphsOf = (w) => spellChecker.getMorph(w.toLowerCase());
        if (!SUBJUNCTIVE_BEFORE.test(line.slice(0, match.start))) {
            // Hors subjonctif : on préfère le mode du mot écrit (« on peignez » → peint, pas peigne).
            const own = morphsOf(word).filter((m) => /:V[^/]*:(Ip|Iq|If|K)/.test(m));
            if (own.length && morphsOf(match.suggestions[0]).every((m) => !/:V[^/]*:(Ip|Iq|If|K)/.test(m))) {
                const tenses = new Set(own.map((m) => /:(Ip|Iq|If|K)/.exec(m)[1]));
                const best = match.suggestions.findIndex((s) => morphsOf(s).some((m) => /:V/.test(m) && tenses.has(/:(Ip|Iq|If|K)/.exec(m)?.[1])));
                if (best > 0) {
                    return { ...match, suggestions: [match.suggestions[best], ...match.suggestions.filter((_, k) => k !== best)] };
                }
            }
            return match;
        }
        if (match.suggestions.length < 2 && morphsOf(match.suggestions[0]).some((m) => /:V[^/]*:Sp/.test(m))) {
            return match;
        }
        // Le subjonctif à la personne du sujet (« que tu ais » → aies, pas aie).
        const person = expectedPerson(line.slice(0, match.start));
        const fits = (s, withPerson) => spellChecker.getMorph(s.toLowerCase()).some((m) => /:V[^/]*:Sp/.test(m) && (!withPerson || !person || m.includes(person)));
        let best = match.suggestions.findIndex((s) => fits(s, true));
        if (best < 0) {
            best = match.suggestions.findIndex((s) => fits(s, false));
        }
        if (best < 0) {
            // Pas de subjonctif proposé (« il faut que nos joueurs montrions » → montraient) : on le
            // reconstruit à la personne de la première suggestion.
            const entry = morphsOf(match.suggestions[0]).find((m) => /:V[^/]*:[123][sp]/.test(m));
            const who = entry && /:([123][sp])/.exec(entry)?.[1];
            const form = who && conj.getConj(entry.slice(1, entry.indexOf("/")), ":Sp", `:${who}`);
            return form ? { ...match, suggestions: [followCase(word, form), ...match.suggestions.filter((x) => x !== form)] } : match;
        }
        if (best <= 0) {
            return match;
        }
        return { ...match, suggestions: [match.suggestions[best], ...match.suggestions.filter((_, k) => k !== best)] };
    });
}

// « Elle est très prête » : Grammalecte propose « près ». Après « être » (et un adverbe), en fin
// de phrase ou devant « à », « pour », c'est bien l'adjectif « prêt ».
const PRET_BEFORE = /(?:^|\s)(?:suis|es|est|sommes|êtes|sont|étais|était|étions|étiez|étaient|serai|seras|sera|serons|serez|seront|serais|serait|seraient|sois|soit|soient|fin|presque|toujours|déjà|enfin|vraiment|très|trop|assez|bien|pas|tout|toute|toutes|tous|plus)\s+$/iu;

function vetoPretPres(line, grammar) {
    return grammar.filter((m) => {
        if (!/conf_près_prêt/.test(m.rule) || !/^prête?s?$/i.test(line.slice(m.start, m.end))) {
            return true;
        }
        return !(PRET_BEFORE.test(line.slice(0, m.start)) && /^\s*(?:$|[.,;:!?)]|à\b|pour\b|au\b)/u.test(line.slice(m.end)));
    });
}

// Majuscule en début de paragraphe : « bonjours, je… », « ok, je m'en occupe ». Une ligne qui suit
// une ligne sans ponctuation finale est la suite de la même phrase (texte coupé) : on n'y touche pas.
// Les mots inconnus du dictionnaire (systemd, nginx), les noms à majuscule interne (iPhone), les
// adresses, mentions et hashtags gardent leur minuscule.
const PARAGRAPH_WORD = /^[\s"«“(\[]*(\p{Ll}[\p{L}'’-]*)/u;

function capitalAtStart(line, previous) {
    if (previous !== null && previous.trim() !== "" && !/[.!?…:,;)»”"]\s*$/.test(previous)) {
        return null;
    }
    if (self.Typographie.state.lowercase) {
        return null;  // campagne 15 : « je rentre tard, garde-moi une part », un message écrit sans majuscules
    }
    // Un élément d'énumération (« des vis et des chevilles ; »), une note entre parenthèses, une ligne de définition
    // (« date de réception → à demander ») : pas une phrase.
    if (/[;,]\s*$/.test(line) && !/[.!?]\s/.test(line) || /^\s*\(/.test(line) || /^[^.!?]*→/.test(line)) {
        return null;
    }
    const match = PARAGRAPH_WORD.exec(line);
    if (!match || /^(https?|www|ftp)\b/i.test(line.trim()) || /[@#/\\]/.test(line.slice(0, match.index + match[0].length + 1))) {
        return null;
    }
    const word = match[1].replace(/['’-].*$/, "");
    if (/\p{Lu}/u.test(word)) {
        return null;
    }
    // Campagne 13 : un identifiant en plusieurs morceaux (« aria-codage : … », « tauri-build compile ») garde sa minuscule
    // comme un mot inconnu ; un composé du dictionnaire (« après-midi ») ou un verbe et son pronom (« est-ce ») prennent la majuscule.
    if (/^\p{L}+-/u.test(match[1]) && !spellChecker.isValid(match[1]) && !/-(?:t-)?(?:je|tu|il|elle|on|nous|vous|ils|elles|ce|moi|toi|le|la|les|lui|leur|y|en|ci|là)$/.test(match[1])) {
        return null;
    }
    // Un mot ou une locution cités en tête (« « que » après l'adjectif : … ») : une mention, pas le début d'une phrase.
    // Une citation de quatre mots ou plus, qui finit par une ponctuation, ou suivie de « dit-il », en est une.
    // (Campagne 15 : aussi une citation plus longue que suit une virgule, une parenthèse, une flèche ou deux-points,
    // « « une semaine et demie », « deux heures et demie » : … » ; une réplique est suivie de son incise.)
    const cited = /^[\s(]*[«“]\s*([^«»“”]*?)\s*[»”]\s*(\S.*)/u.exec(line);
    if (cited && !/[.!?…]$/.test(cited[1]) && /^(?:[,;]\s*[«“]|[(:→=+/])/.test(cited[2])) {
        return null;
    }
    if (cited && !/[.!?…,]$/.test(cited[1]) && cited[1].split(/\s+/).length <= 3 && !/^,?\s*(?:\p{L}+\s)?\p{L}+-(?:t-)?(?:je|il|elle|on|ils|elles)(?![\p{L}-])/u.test(cited[2])) {
        return null;
    }
    let capital = word[0].toUpperCase() + word.slice(1);
    if (!spellChecker.isValid(capital) && word.length <= 3 && spellChecker.isValid(word.toUpperCase())) {
        capital = word.toUpperCase();  // « ok » → OK
    }
    if (!spellChecker.isValid(word) && !spellChecker.isValid(capital)) {
        return null;
    }
    const start = match[0].length - match[1].length;
    return {
        start,
        end: start + word.length,
        kind: "grammaire",
        detail: "majuscule",
        message: "Majuscule en début de phrase.",
        suggestions: [capital],
        rule: "aria_majuscule_debut",
    };
}

// Remarques de typographie de Grammalecte (points de suspension tapés « ... », guillemets droits,
// tiret d'incise, espaces, virgule avant « mais », « 10000 » → 10 000, « A » → À en tête de phrase) :
// des usages de mise en forme, pas des fautes. Rangées en « typographie », comme la ponctuation en
// anglais : soulignées dans la couleur du style, laissées hors de « Tout corriger » et désactivables
// à part (campagne du 14/12/2026 : elles faisaient l'essentiel des fausses alertes hors orthographe
// sur les phrases justes de Tatoeba).
// Campagne 15 : les règles d'espace et de majuscule de Grammalecte que remplace la famille typographie
// (familles/typographie.js), et ses règles sans type (sigles à points, numéros), de la mise en forme elles aussi.
const REPLACED_TYPOGRAPHY = /^(?:typo_espace_|typo_virgule_|typo_point_(?:entre|collé)|typo_parenthèse_|majuscule_)/;
// « plusieurs stacks, .NET et Python », « les autres (.ckpt, .pt) » : un point qui ouvre un nom, pas une ponctuation de trop.
const dotName = (line, err) => /^typo_ponctuation_/.test(err.sRuleId) && /\s\.$/.test(line.slice(err.nStart, err.nEnd)) && /^\p{L}/u.test(line.slice(err.nEnd));
const FORMATTING_RULES = /^(?:p_|num_|typo_)/;
const TYPOGRAPHY_TYPES = new Set(["typo", "apos", "esp", "tab", "nbsp", "virg", "poncfin", "unit", "num", "liga", "mapos"]);

function grammalecteKind(err) {
    if (/^g\d__pleo_/.test(err.sRuleId)) {
        return "style";  // pléonasmes (« reporter à une date ultérieure ») : une remarque de style
    }
    return TYPOGRAPHY_TYPES.has(err.sType) || FORMATTING_RULES.test(err.sRuleId) ? "typographie" : "grammaire";
}

// Nom en tête de phrase, sans déterminant (avis, titre, note : « Salle propre et bien équipée ») : le
// modèle de langue, tiré de phrases complètes, ne l'a presque jamais vu juste après le bord de phrase,
// et ce bord seul ne prouve rien. On ne garde l'homophone que si le mot d'après l'appuie nettement,
// fréquence des deux formes comprise (« Sang dire un mot, il partit » → Sans). Campagne 10.
const BARE_NOUN_MARGIN = 2;
function bareNounAtStart(text, c) {
    if (c.from !== c.start) {
        return false;
    }
    const morphs = spellChecker.getMorph(c.word.toLowerCase());
    if (!morphs.some((m) => /:N/.test(m)) || morphs.some((m) => /:G/.test(m))) {
        return false;
    }
    // Un mot de gauche inconnu du modèle : seuls comptent la fréquence des formes et le mot d'après.
    const after = text.slice(c.end).split(/[.!?;:\n]/)[0];
    const own = self.AriaNgrammes.score("fr", "zzqx", c.word, after);
    const other = self.AriaNgrammes.score("fr", "zzqx", c.suggestion, after);
    return own !== null && other !== null && other - own < BARE_NOUN_MARGIN;
}

// Mot employé comme verbe, juste après un pronom sujet ou un pronom complément (« je les pose
// maintenant ») : un homophone de sens, qui est un nom (« pause »), n'y a pas sa place. Campagne 10.
const SUBJECT_WORDS = new Set(["je", "j'", "tu", "il", "elle", "on", "nous", "vous", "ils", "elles"]);
const OBJECT_WORDS = new Set(["me", "m'", "te", "t'", "se", "s'", "le", "la", "les", "l'", "lui", "leur", "y", "en", "nous", "vous", "ne", "n'"]);
function verbAfterPronoun(text, c) {
    const before = (text.slice(0, c.start).toLowerCase().replace(/[’]/g, "'").match(/[\p{L}]+'?/gu) ?? []).slice(-2);
    const [second, last] = before.length === 2 ? before : [null, before[0]];
    const afterPronoun = SUBJECT_WORDS.has(last) || (OBJECT_WORDS.has(last) && (SUBJECT_WORDS.has(second) || OBJECT_WORDS.has(second)));
    return afterPronoun && spellChecker.getMorph(c.word.toLowerCase()).some((m) => /:V[^/]*:(Ip|Iq|Is|If|K|Sp)/.test(m));
}

// « Voila le travail », « Et voila ! », « Le voila » : « voila » (passé simple de voiler) ne vient
// qu'après son sujet (« Le soleil se voila ») ; en tête de phrase ou de proposition, c'est « voilà ».
const VOILA = /(?<![\p{L}\p{N}'’-])voila(?![\p{L}\p{N}'’-])/giu;
const VOILA_OPENING = /(?:^|[.!?…;:,«"“(—–]\s*|(?:^|\s)(?:et|mais|alors|donc|bon|bien|ben|eh|oh|ah)\s+)(?:(?:me|te|nous|vous|le|la|les|en)\s+|[mtl]['’])?$/iu;

function voilaWithoutAccent(line) {
    return [...line.matchAll(VOILA)].filter((found) => VOILA_OPENING.test(line.slice(0, found.index))).map((found) => ({
        start: found.index,
        end: found.index + found[0].length,
        kind: "orthographe",
        detail: "spelling",
        message: "Accent oublié : « voilà ».",
        suggestions: [matchCase(found[0], "voilà")],
        rule: "aria_voila_accent",
    }));
}
// --- Campagne 13 : trait d'union remplacé par une espace, là où Grammalecte ne le voit pas ---
// Trois cas sûrs, sans liste de mots composés : le dictionnaire dit si « A-B » existe, la place dit qu'on le voulait.
//   1. Un mot de liaison (« après », « contre », « sous », « trop »…) juste derrière un déterminant : il ne peut pas y
//      introduire un complément (« un trop perçu », « les sous titres », « leur arrière pensée »). « contre » et
//      « arrière » devant un nom sans déterminant, et « après » entre deux noms, de même (« sans contre visite »,
//      « en arrière plan », « le service après vente »). « Mettre sous tension », « après rasage » restent justes.
//   2. La belle-famille derrière un possessif (« mes beaux parents »).
//   3. Un ordre et son complément, quand la suite montre que « le », « la », « les », « leur » n'introduisent pas un
//      nom (« coupez les en rondelles », « installe le sur le poste », « raconte leur un conte ») ; en début de
//      proposition seulement, Grammalecte ne le voyant que si le verbe ouvre la phrase.
const C13_JOINING = new Set(["après", "avant", "arrière", "contre", "sous", "trop", "non", "demi", "mi", "ex", "quasi"]);
// « Laisse les partir » → laisse-les ; mais « va le voir », « viens la chercher » : le pronom appartient à l'infinitif.
const C13_ORDER_INFINITIVE = new Set(["laisser", "faire", "regarder", "écouter", "entendre", "voir", "sentir"]);
const C13_IN_LAWS = /^(?:père|mère|frère|sœur|parents?|frères|sœurs|pères|mères)$/;
const C13_NOT_A_NOUN = /^(?:en|à|au|aux|sur|sous|dans|avec|pour|par|chez|vers|sans|après|avant|jusqu|dès|bien|mal|vite|tous|toutes|ensuite|encore|d'abord|et|puis|si|quand|dehors|dedans|ici|là|demain|aujourd'hui|maintenant)$/;
function c13MissingHyphen(line) {
    const found = [];
    const words = [...line.matchAll(/\p{L}+(?:-\p{L}+)*['’]?|\d+|[^\s\p{L}\d]/gu)].map((m) => ({ text: m[0], lower: m[0].toLowerCase().replace("’", "'"), start: m.index, end: m.index + m[0].length, word: /^\p{L}/u.test(m[0]) }));
    const morphOf = (token) => (token?.word ? spellChecker.getMorph(token.lower) : []);
    const has = (token, re) => morphOf(token).some((m) => re.test(m));
    const add = (from, to, fix, message) => found.push({ start: from.start, end: to.end, kind: "orthographe", detail: "trait d'union", message, suggestions: [matchCase(line.slice(from.start, to.end), fix)], rule: "aria_trait_union" });
    for (let i = 0; i + 1 < words.length; i++) {
        const [previous, a, b] = [words[i - 1], words[i], words[i + 1]];
        if (!a.word || !b.word || a.lower.endsWith("'") || b.lower.endsWith("'") || !/^\s$/.test(line.slice(a.end, b.start))) {
            continue;
        }
        const after = words[i + 2];
        const determined = !!previous && C11CJ_DETERMINERS.has(previous.lower);
        const compound = `${a.lower}-${b.lower}`;
        // (« vérifié contre la 0.3 » : « contre-la » existe au dictionnaire, pour « contre-la-montre ».)
        if (C13_JOINING.has(a.lower) && !b.lower.includes("-") && !C11CJ_DETERMINERS.has(b.lower) && has(b, /:[NQ]/) && spellChecker.isValid(compound)) {
            // (« L'avant droit », « l'arrière gauche » d'une voiture : un nom et son adjectif.)
            const place = /^(?:avant|arrière|après)$/.test(a.lower);
            const nounOnly = has(b, /:N/) && !has(b, /:A/);
            const bare = ((a.lower === "contre" && nounOnly) || (a.lower === "arrière" && (nounOnly || previous?.lower === "en"))) && !has(after, /:N/);
            const between = a.lower === "après" && nounOnly && has(previous, /:N/) && !has(previous, /:V|:[GW]/) && (!after || !after.word || has(after, /:[AV]/));
            if ((determined && (!place || nounOnly)) || bare || between) {
                add(a, b, compound, `Mot composé : « ${compound} » s'écrit avec un trait d'union.`);
                continue;
            }
        }
        if (/^(?:beaux?|belles?)$/.test(a.lower) && C13_IN_LAWS.test(b.lower) && determined && /^(?:mon|ma|mes|ton|ta|tes|son|sa|ses|notre|nos|votre|vos|leurs?)$/.test(previous.lower)) {
            add(a, b, compound, `La famille du conjoint : « ${compound} », avec un trait d'union.`);
            continue;
        }
        if (/^(?:le|la|les|lui|leur)$/.test(b.lower) && has(a, /:V[^/]*:E/) && !/^(?:être|avoir)$/.test(a.lower)) {
            const opens = !previous || /^[,;:.!?…«"“(]$/.test(previous.text) || /^(?:et|puis|alors|donc|mais|ensuite)$/.test(previous.lower);
            // Devant « lui », « leur », un mot qui ne peut être qu'un verbe ; avec « le en », « les sur », même un nom
            // (« coupe le en deux »), mais jamais une préposition ou un adverbe (« Entre les… », « Sauf la… »).
            const verb = !has(a, /:[GW]/) && (/^l[ae]s?$/.test(b.lower) || !has(a, /:[NA]/));
            const clause = c11cjTail(line.slice(0, a.start)).split(/[,;:.!?…«»"“”()]/).at(-1);
            const subject = /(?:^|\s)(?:vous|nous|tu|qui)(?=\s)/i.test(clause);
            const free = !after || !after.word ? /^[,;.!?…)]?$/.test(after?.text ?? "") : C13_NOT_A_NOUN.test(after.lower.replaceAll("'", "")) || (has(after, /:Y/) && !has(after, /:[NA]/) && morphOf(a).some((m) => C13_ORDER_INFINITIVE.has(m.slice(1, m.indexOf("/")))));
            const object = !!after && (C11CJ_DETERMINERS.has(after.lower) || after.lower === "que" || after.lower === "qu'");
            if (opens && verb && !subject && (/^(?:lui|leur)$/.test(b.lower) ? object : free)) {
                add(a, b, compound, `Un ordre et son complément se lient par un trait d'union : « ${compound} ».`);
            }
        }
    }
    return found;
}

// --- Campagne 11 (15/12/2026) : classement des suggestions de conjugaison ---
// Grammalecte et les règles d'Aria trouvent souvent la faute mais mettent en tête un autre temps, un
// autre mode ou une autre personne que ceux que la phrase appelle. Ces retouches ne changent que
// l'ordre (et, au besoin, ajoutent la forme attendue) des alertes déjà levées.
const c11cjMorph = (word) => spellChecker.getMorph(word.toLowerCase().replace(/’/g, "'"));
const C11CJ_CIRCUMFLEX = { "â": "a", "ê": "e", "î": "i", "ô": "o", "û": "u" };
const c11cjNoCircumflex = (word) => word.toLowerCase().replace(/[âêîôû]/g, (c) => C11CJ_CIRCUMFLEX[c]);
// Passé simple sans autre lecture (« ouvrit », « resta ») ailleurs dans le paragraphe : récit littéraire.
function c11cjLiterary(line, start, end) {
    const around = `${line.slice(Math.max(0, start - 600), start)} ${line.slice(end, end + 600)}`;
    return (around.match(/\p{L}+/gu) ?? []).some((word) => {
        const verbs = c11cjMorph(word).filter((m) => /:V/.test(m));
        return verbs.length > 0 && verbs.every((m) => /:Is/.test(m) && !/:(Ip|Iq|Q|Y)/.test(m));
    });
}

// 1. La suggestion qui ne diffère du mot écrit que par un accent circonflexe passe devant : le temps et la
//    personne voulus sont là, seul l'accent manque ou est en trop (« Quand le notaire eût terminé » → eut,
//    pas a ; « dîtes-le-moi » → dites-le-moi, pas dis-le-moi ; « Bien qu'il fut âgé » → fût, pas soit).
//    L'imparfait du subjonctif seulement dans un récit au passé simple (« Il faut qu'il fut là » : soit).
function c11cjCircumflex(line, match, original) {
    const bare = c11cjNoCircumflex(original);
    const k = match.suggestions.findIndex((s) => s.toLowerCase() !== original.toLowerCase() && c11cjNoCircumflex(s) === bare);
    if (k <= 0 || !/[âêîôû]/i.test(original + match.suggestions[k])) {
        return null;
    }
    const verbs = c11cjMorph(match.suggestions[k].split("-")[0]).filter((m) => /:V/.test(m));
    if (!verbs.length || (verbs.every((m) => /:Sq/.test(m)) && !c11cjLiterary(line, match.start, match.end))) {
        return null;
    }
    return [match.suggestions[k], ...match.suggestions.filter((_, n) => n !== k)];
}

// 2. Après « si » + pronom sujet, pas de conditionnel : le temps dépend de la principale. Conditionnel
//    dans la principale → imparfait (« Si vous pourriez, ce serait gentil » → pouviez) ; présent, futur ou
//    impératif → présent (« Si vous connaîtriez quelqu'un, transmettez-lui l'annonce » → connaissez).
const C11CJ_SI_BEFORE = /(?:^|[\s,;:(«"])(?:si|s['’](?=ils?\s))\s*(je|j['’]|tu|il|elle|on|nous|vous|ils|elles)\s*(?:ne\s+|n['’])?(?:(?:me|te|se|le|la|les|lui|leur|y|en|nous|vous)\s+|[mtsl]['’])*$/iu;
function c11cjAfterSi(line, match, original) {
    const own = c11cjMorph(original).filter((m) => /:V/.test(m));
    const entry = own.find((m) => /:K/.test(m));
    const si = entry ? C11CJ_SI_BEFORE.exec(c11cjTail(line.slice(0, match.start))) : null;
    if (!si || !entry || own.some((m) => /:(Ip|Iq|If)/.test(m))) {
        return null;
    }
    const [from, to] = sentenceBounds(line, match.start, match.end);
    const after = line.slice(match.end, to);
    const comma = after.indexOf(",");
    const main = comma >= 0 ? after.slice(comma + 1) : line.slice(from, match.start - si[0].length);
    const words = main.match(/\p{L}+(?:-\p{L}+)*/gu) ?? [];
    const finite = (word, re) => {
        const morphs = c11cjMorph(word.split("-")[0]);
        return morphs.some((m) => re.test(m)) && !morphs.some((m) => /:[NAQ]/.test(m) && !/:V/.test(m));
    };
    let tense = null;
    if (words.some((w) => finite(w, /:V[^/]*:K/))) {
        tense = ":Iq";
    } else if (words.some((w) => finite(w, /:V[^/]*:(If|Ip)/)) || (words[0] && finite(words[0], /:V[^/]*:E/))) {
        tense = ":Ip";
    }
    const person = SUBJECT_PERSON[si[1].toLowerCase().replace("’", "'")];
    const form = tense && person ? conj.getConj(entry.slice(1, entry.indexOf("/")), tense, person) : null;
    if (!form || form === original.toLowerCase()) {
        return null;
    }
    const other = conj.getConj(entry.slice(1, entry.indexOf("/")), tense === ":Ip" ? ":Iq" : ":Ip", person);
    const first = followCase(original, /^\p{Lu}/u.test(original) ? form[0].toUpperCase() + form.slice(1) : form);
    return [...new Set([first, ...match.suggestions, ...(other ? [other] : [])])].filter((s) => s.toLowerCase() !== original.toLowerCase());
}

// 3. Participe en -é après un verbe conjugué suivi d'un pronom complément, ou après « pour », « sans » :
//    c'est l'infinitif (« Il nous dit s'ennuyé en classe » → s'ennuyer ; « je vais vous appelé » → appeler).
//    Un pronom placé après un verbe conjugué ne peut pas être le sien (« il se dit fatigué » : le pronom est
//    avant). Épargne les auxiliaires (« il nous a appelé ») et « le », « la », « les » devant un nom.
const C11CJ_CLITIC_CHAIN = /(?:(?:^|\s)(?:me|te|se|nous|vous|lui|leur|y|en|le|la|les)\s+|(?:^|\s)[mtsl]['’]\s*)+$/iu;
const C11CJ_AUXILIARIES = new Set(["avoir", "être"]);
function c11cjInfinitive(line, match, original) {
    const lower = original.toLowerCase();
    const entry = /(?:é|ée|és|ées)$/.test(lower) ? c11cjMorph(lower).find((m) => /:V1[^/]*:Q/.test(m)) : null;
    if (!entry) {
        return null;
    }
    const lemma = entry.slice(1, entry.indexOf("/"));
    const before = line.slice(0, match.start);
    const chain = C11CJ_CLITIC_CHAIN.exec(c11cjTail(before))?.[0] ?? "";
    const rest = before.slice(0, before.length - chain.length);
    const prev = /(\p{L}+['’]?)\s*$/u.exec(rest)?.[1]?.toLowerCase().replace("’", "'");
    if (!prev) {
        return null;
    }
    let trigger = false;
    if (chain.trim()) {
        if (/(?:^|\s)(?:le|la|les|l['’])\s*$/iu.test(chain) && c11cjMorph(lower).some((m) => /:N/.test(m))) {
            return null;
        }
        const morphs = c11cjMorph(prev);
        const verb = morphs.some((m) => /:V[^/]*:(Ip|Iq|Is|If|K|Sp)/.test(m) && !C11CJ_AUXILIARIES.has(m.slice(1, m.indexOf("/"))));
        const pronounBefore = /(?:^|[\s'’])(?:je|j'|tu|il|elle|on|nous|vous|ils|elles|me|te|se|le|la|les|lui|leur|y|en|[mtsl]')\s*\p{L}+['’]?\s*$/iu.test(rest);
        trigger = ["de", "d'", "à", "pour", "sans", "par"].includes(prev)
            || (verb && !C11CJ_AUX_FORMS.has(prev) && !morphs.some((m) => /:[GW]/.test(m)) && (pronounBefore || !morphs.some((m) => /:[NA]/.test(m))));
    } else {
        trigger = ["pour", "sans"].includes(prev);
    }
    if (!trigger) {
        return null;
    }
    const form = /^\p{Lu}/u.test(original) ? lemma[0].toUpperCase() + lemma.slice(1) : lemma;
    return match.suggestions[0]?.toLowerCase() === lemma ? null : [form, ...match.suggestions.filter((s) => s.toLowerCase() !== lemma)];
}
const C11CJ_AUX_FORMS = new Set(["ai", "as", "a", "avons", "avez", "ont", "avais", "avait", "avions", "aviez", "avaient", "aurai", "auras", "aura", "aurons", "aurez", "auront", "aurais", "aurait", "aurions", "auriez", "auraient", "aie", "aies", "ait", "ayons", "ayez", "aient", "eut", "eus", "suis", "es", "est", "sommes", "êtes", "sont", "étais", "était", "étions", "étiez", "étaient", "serai", "seras", "sera", "serons", "serez", "seront", "serais", "serait", "serions", "seriez", "seraient", "sois", "soit", "soyons", "soyez", "soient", "fut", "fus"]);

// 4. Mot précédé d'un pronom élidé (n', s', j', qu'…) et correction qui commence par une consonne : on
//    rend au pronom sa voyelle, sinon la correction est fausse (« le remboursement n'est » → « ne soit »,
//    pas « n'soit » ; « Mathilde et Bastien s'est rencontrés » → « se sont »).
const C11CJ_ELIDED = { "n'": "ne", "s'": "se", "j'": "je", "m'": "me", "t'": "te", "c'": "ce", "qu'": "que", "d'": "de", "lorsqu'": "lorsque", "puisqu'": "puisque", "quoiqu'": "quoique", "jusqu'": "jusque" };
function c11cjUnelide(line, match) {
    const elided = /(?:^|[^\p{L}])((?:lorsqu|puisqu|quoiqu|jusqu|qu|[nsjmtcd])['’])$/iu.exec(line.slice(Math.max(0, match.start - 9), match.start));
    if (!elided || !match.suggestions.some((s) => /^[bcçdfgjklmnpqrstvwxz]/i.test(s))) {
        return match;
    }
    const written = elided[1];
    const full = C11CJ_ELIDED[written.toLowerCase().replace("’", "'")];
    const capital = /^\p{Lu}/u.test(written);
    const head = capital ? full[0].toUpperCase() + full.slice(1) : full;
    const suggestions = match.suggestions.map((s) => {
        if (/^[bcçdfgjklmnpqrstvwxz]/i.test(s)) {
            return `${head} ${capital ? s : s[0].toLowerCase() + s.slice(1)}`;
        }
        return `${written}${s}`;
    });
    return { ...match, start: match.start - written.length, suggestions };
}

// Campagne 13 : à l'oreille, deux formes du même verbe se confondent (« il connais » : connaît ; « il dû » : dut ;
// « on paies » : paie ; « quand j'étai » : étais). Parmi les formes à la personne du sujet, celle qui se prononce comme
// le mot écrit passe devant : Grammalecte range les siennes par temps (« doit », « devait », puis « dut »).
const c13Sound = (word) => {
    const plain = word.toLowerCase().replace(/[îï]/g, "i").replace(/[ûù]/g, "u").replace(/â/g, "a").replace(/ê/g, "è");
    const spoken = plain.replace(/(?:aient|aies?|ais|ait|ai|êt|ès|et)$/, "è");
    if (spoken !== plain) {
        return spoken;
    }
    return plain.replace(/(?:ez|er|ée?s?)$/, "é").replace(/(?:ent|es|e)$/, "").replace(/[stdxp]+$/, "");
};
const C13_GRATEFUL = /^\s+(?:\p{L}+\s+)?(?:reconnaissante?|ravie?|heureux|heureuse|contente?|enchantée?|honorée?|curieux|curieuse|désireux|désireuse|intéressée?|obligée?|soulagée?|disposée?|tentée?)s?(?!\p{L})/iu;
function c13ByEar(line, match) {
    const original = line.slice(match.start, match.end);
    // (Pas la règle qui propose aussi de changer le pronom, « elle progresse | elles progressent ».)
    if (match.kind !== "grammaire" || !/conj|_non_verbe|gn_|ppas|homophone_(?:contexte|conj|on_verbe)/.test(match.rule) || ARIA_TENSE_CHOSEN.test(match.rule) || !/^\p{L}+$/u.test(original) || !match.suggestions.length || match.suggestions.some((s) => /\s/.test(s))) {
        return match;
    }
    const before = line.slice(0, match.start);
    const subject = Homophones.sujetAvant(line, match.start);
    const person = subject?.person;
    if (!/^[123][sp]$/.test(person ?? "") || (subject.by === "groupe" && (subject.heads !== 1 || /gn_|ppas/.test(match.rule))) || SUBJUNCTIVE_BEFORE.test(before)) {
        return match;
    }
    if (c11cjMorph(original.toLowerCase()).some((m) => /:G/.test(m)) || (/^\p{Lu}/u.test(original) && /\S/.test(before))) {
        return match;  // mot grammatical (« ou »), nom d'un onglet (« l'onglet Modèles »)
    }
    // « Il suis malade » : être, sauf devant un complément direct (« il suis le chemin » : suit).
    if (person === "3s" && original.toLowerCase() === "suis" && ["est", "suit"].every((f) => match.suggestions.includes(f))) {
        const first = /^\s+(?:le|la|les|l['’]|un|une|des|du|ce|cet|cette|ces|son|sa|ses|leurs?|nos|vos|notre|votre)(?![\p{L}])/iu.test(line.slice(match.end)) ? "suit" : "est";
        return { ...match, suggestions: [first, ...match.suggestions.filter((s) => s !== first)] };
    }
    // Un subjonctif déjà en tête (« que tu voie » : voies, « impossible qu'il ai » : ait), un conditionnel de politesse
    // déjà en tête (« je vous serait reconnaissant », « je serait ravi ») : le classement précédent a vu plus loin.
    const top = c11cjMorph(match.suggestions[0]).filter((m) => /:V/.test(m));
    const subjunctive = top.filter((m) => /:S[pq]/.test(m));
    if (subjunctive.length && top.every((m) => /:(?:S[pq]|E)(?=[:/])/.test(m)) && /(?:^|[\s,])qu(?:e\s|['’])/iu.test(before) && !subjunctive.some((m) => m.includes(`:${person}`))) {
        // « Que tu ais raison ou tort » : aie, aies ; la forme du même subjonctif à la personne du sujet.
        const own = match.suggestions.findIndex((s) => c11cjMorph(s).some((m) => /:S[pq]/.test(m) && m.includes(`:${person}`)));
        return own > 0 ? { ...match, suggestions: [match.suggestions[own], ...match.suggestions.filter((_, k) => k !== own)] } : match;
    }
    if (top.length && (top.every((m) => /:S[pq]/.test(m) && !/:(?:Ip|Iq|Is|If|K)(?=[:/])/.test(m))
        || (top.every((m) => /:K(?=[:/])/.test(m)) && C13_GRATEFUL.test(line.slice(match.end))))) {
        return match;
    }
    const lower = original.toLowerCase();
    // Un nom derrière son déterminant (« toutes les phrase ») reste un nom.
    if (c11cjMorph(lower).some((m) => /:[NA]/.test(m)) && /(?:^|[\s,])(?:les?|la|leurs?|des|un|une|ces?|cette|[mts](?:on|a|es)|nos|vos|notre|votre)\s+$/iu.test(before)) {
        return match;
    }
    // Le temps écrit reste (« elle serai » : sera, pas serait ; « je prendrait » : prendrais) : la première proposition
    // l'a déjà, seule la graphie avec circonflexe passe devant (« connaît »).
    const tensesOf = (word) => c11cjMorph(word).filter((m) => /:V/.test(m)).flatMap((m) => [...m.matchAll(/:(Ip|Iq|Is|If|K)(?=[:/])/g)].map((x) => `${m.slice(1, m.indexOf("/"))}|${x[1]}`));
    const written = new Set(tensesOf(lower));
    const topWord = match.suggestions[0].toLowerCase();
    if (tensesOf(topWord).some((t) => written.has(t)) && !/ay/.test(topWord)) {
        // (« il comparais leurs numéros » : comparait, l'imparfait de comparer, pas « comparaît ».)
        const accented = match.suggestions.find((s) => /î/.test(s) && s.toLowerCase().replace("î", "i") === topWord && (!tensesOf(topWord).some((t) => /Iq$/.test(t) && written.has(t)) || commonness(s) > commonness(topWord)));
        return accented ? { ...match, suggestions: [accented, ...match.suggestions.filter((s) => s !== accented)] } : match;
    }
    // Le verbe écrit, sinon ceux des corrections proposées (« le lion ne cour » : court, courent, courre).
    const lemmasOf = (word) => c11cjMorph(word).filter((m) => /:V/.test(m)).map((m) => m.slice(1, m.indexOf("/")));
    const own = lemmasOf(lower);
    const lemmas = [...new Set(own.length ? own : match.suggestions.flatMap(lemmasOf))].slice(0, 4);
    const sound = c13Sound(lower);
    // (« Je pourrait » : le conditionnel de politesse, et celui d'une hypothèse, avant le futur, qui sonne pareil.)
    const wish = lemmas.some((lemma) => ["pouvoir", "vouloir", "devoir", "aimer", "souhaiter", "préférer"].includes(lemma)) || /(?:^|[\s,])s(?:i|['’](?=ils?\s))/i.test(line);
    const forms = lemmas.flatMap((lemma) => [":Ip", ":Iq", ":Is", ...(wish ? [":K", ":If"] : [":If", ":K"])].map((tense) => conj.getConj(lemma, tense, `:${person}`)))
        .filter((form) => form && form !== lower && c13Sound(form) === sound);

    if (!forms.length) {
        // « on paies » : paie, comme on l'a écrit, avant paye.
        const twin = /aies?$|aient$/.test(lower) && /ayes?$|ayent$/.test(match.suggestions[0]) ? match.suggestions[0].replace(/ay(es?|ent)$/, "ai$1") : null;
        return twin && c11cjMorph(twin).some((m) => m.includes(`:${person}`)) ? { ...match, suggestions: [twin, ...match.suggestions.filter((s) => s !== twin)] } : match;
    }
    // Entre « connait » et « connaît », la graphie traditionnelle, la plus courante, d'abord.
    const known = forms.find((form) => match.suggestions.some((s) => s.toLowerCase() === form)) ?? forms[0];
    const best = [...forms, ...match.suggestions.map((s) => s.toLowerCase())].find((form) => /î/.test(form) && form.replace("î", "i") === known) ?? known;
    const first = followCase(original, /^\p{Lu}/u.test(original) ? best[0].toUpperCase() + best.slice(1) : best);
    return { ...match, suggestions: [first, ...match.suggestions.filter((s) => s.toLowerCase() !== best)] };
}

function c11cjOrder(line, grammar) {
    return grammar.map((match) => {
        const original = line.slice(match.start, match.end);
        if (match.rule === "spelling" || match.kind !== "grammaire" || !match.suggestions.length || !/^\p{L}+(?:-\p{L}+)*$/u.test(original)) {
            return match;
        }
        let suggestions = null;
        if (/^\p{L}+$/u.test(original)) {
            suggestions = c11cjInfinitive(line, match, original) ?? c11cjAfterSi(line, match, original);
        }
        // Campagne 13 : « vous interdites », « vous contredites » : seuls dire et redire font -dites ; le présent, avant
        // le passé simple « interdîtes » que l'accent rapproche.
        if (/dites$/i.test(original) && /(?:^|[\s,])vous\s+(?:(?:ne|le|la|les|lui|leur|en|y|vous|nous|me|se)\s+|[ln]['’])*$/iu.test(c11cjTail(line.slice(0, match.start)))) {
            const present = match.suggestions.find((s) => /disez$/i.test(s));
            suggestions ??= present ? [present, ...match.suggestions.filter((s) => s !== present)] : null;
        }
        suggestions ??= c11cjCircumflex(line, match, original);
        return c11cjUnelide(line, suggestions ? { ...match, suggestions } : c13ByEar(line, match));
    });
}


// Campagne 11 : phrase sans verbe conjugué, où le sujet est suivi de « à » et d'un infinitif en -er
// (« Le chien à manger tout le gâteau. », « Paul à trouver la solution hier. ») : il faut « a mangé ».
// Les deux fautes se masquent l'une l'autre : « à manger » est juste à lui seul, si bien que ni
// Grammalecte ni nos règles ne voient qu'il manque le verbe. On essaie « a » : Grammalecte doit alors
// demander le participe (une seule suggestion), la phrase ainsi corrigée ne doit avoir aucune faute de
// plus que celle d'origine, et le modèle de langue doit la préférer nettement. Seul « à » est signalé
// ici ; le participe vient de la seconde passe (chainedErrors). Ce qu'elle épargne :
//   - un verbe conjugué dans la proposition (« La salle à manger donne sur le jardin ») ;
//   - un sujet pluriel (« Des papiers à signer avant demain » : « a » ne s'accorde pas) ;
//   - les tournures figées que le modèle de langue connaît (« Une machine à laver le linge »).
const C11SP_VERBLESS = /(?:^|[\s'’])à\s+\p{L}+er(?![\p{L}'’-])/iu;
const C11SP_SUBJECT_DETS = new Set(["le", "la", "l'", "un", "une", "mon", "ton", "son", "ma", "ta", "sa", "notre", "votre", "leur", "ce", "cet", "cette"]);
const C11SP_CLAUSE_END = new Set(["que", "qu'", "quand", "lorsque", "lorsqu'", "si", "comme", "où", "qui", "dont", "parce", "puisque", "puisqu'", "car", "mais", "et", "ou", "pendant", "avant", "après"]);
const C11SP_FINITE = /:V[^/]*:(Ip|Iq|Is|If|K|Sp|Sq|E)(?=[:/]|$)/;
const C11SP_DETS = new Set([...C11SP_SUBJECT_DETS, "les", "des", "du", "mes", "tes", "ses", "nos", "vos", "leurs", "ces", "au", "aux"]);
const C11SP_VERBLESS_MARGIN = 3;
function c11spVerbless(line) {
    if (!C11SP_VERBLESS.test(line) || !loadNgrams()) {
        return [];
    }
    const found = [];
    const tokens = Homophones.tokenize(line);
    const morphs = (t) => (t && !t.punct ? spellChecker.getMorph(t.lower) : []);
    for (let i = 0; i < tokens.length; i++) {
        if (i > 0 && !(tokens[i - 1].punct && /[.!?…]/.test(tokens[i - 1].text))) {
            continue;  // début de phrase seulement
        }
        let k = i;
        const noun = morphs(tokens[k + 1]).filter((m) => /:N/.test(m));
        if (C11SP_SUBJECT_DETS.has(tokens[k].lower) && noun.length && noun.some((m) => /:[si](?=[:/]|$)/.test(m))) {
            k += 2;  // « Le chien », « Ma voisine »
        } else if (/^\p{Lu}\p{Ll}+$/u.test(tokens[k].text) && (!morphs(tokens[k]).length || morphs(tokens[k]).every((m) => /:M/.test(m)))) {
            k += 1;  // « Paul »
        } else {
            continue;
        }
        const verb = tokens[k + 1];
        if (tokens[k]?.lower !== "à" || !verb || !/er$/.test(verb.lower) || !morphs(verb).some((m) => /:Y/.test(m))) {
            continue;
        }
        let j = k + 2;
        let finite = false;
        while (j < tokens.length && !(tokens[j].punct && /[.!?…;:,]/.test(tokens[j].text)) && !C11SP_CLAUSE_END.has(tokens[j].lower)) {
            // Un nom après un déterminant n'est pas un verbe (« son sac dans le bus », « mes plantes »).
            const named = C11SP_DETS.has(tokens[j - 1].lower) && morphs(tokens[j]).some((m) => /:[NA]/.test(m));
            finite ||= !named && morphs(tokens[j]).some((m) => C11SP_FINITE.test(m));
            j++;
        }
        if (finite) {
            continue;
        }
        const [from, to] = sentenceBounds(line, tokens[k].start, tokens[k].end);
        const sentence = line.slice(from, to);
        const at = tokens[k].start - from;
        const swapped = `${sentence.slice(0, at)}a${sentence.slice(at + 1)}`;
        const errors = gc_engine.parse(swapped, "FR", false, null, false);
        const participle = errors.find((e) => e.nStart === verb.start - from && e.nEnd === verb.end - from && /ppas|infi/.test(e.sRuleId) && (e.aSuggestions || []).length === 1);
        if (!participle) {
            continue;
        }
        const corrected = swapped.slice(0, participle.nStart) + participle.aSuggestions[0] + swapped.slice(participle.nEnd);
        if (gc_engine.parse(corrected, "FR", false, null, false).length > gc_engine.parse(sentence, "FR", false, null, false).length) {
            continue;
        }
        if (self.AriaNgrammes.score("fr", "", corrected, "") - self.AriaNgrammes.score("fr", "", sentence, "") < C11SP_VERBLESS_MARGIN) {
            continue;
        }
        found.push({
            start: tokens[k].start,
            end: tokens[k].end,
            kind: "grammaire",
            detail: "homophone",
            message: "La phrase n'a pas de verbe : ici, il faut le verbe avoir, « a » (le chien a mangé), pas la préposition « à ».",
            suggestions: ["a"],
            rule: "aria_homophone_sans_verbe",
        });
    }
    return found;
}

// Campagne 15 : « Les billets pour marseille », « à séville » : derrière une préposition, le même mot avec sa
// majuscule passe devant tout autre (merveille), que le modèle de langue remontait parce qu'il est plus courant.
function placeNameFirst(word, before, suggestions) {
    const name = suggestions.find((sugg) => sugg !== word && sugg.toLowerCase() === word);
    if (!name || word.length < 4 || !/(?:^|[\s(«])(?:à|de|pour|vers|en|au|aux|chez|avec|et)\s+$/iu.test(before)) {
        return suggestions;
    }
    return [name, ...suggestions.filter((sugg) => sugg !== name)];
}

// Analyse d'une ligne (un paragraphe) : Grammalecte, règles d'Aria, majuscule, orthographe.
// Positions dans la ligne. Sans `spelling`, seulement la grammaire (seconde passe, voir plus bas).
function analyzeLine(line, previous, technical, spelling = true) {
    const matches = [];
    const grammar = dropFamiliarAvoirEte(gc_engine.parse(line, "FR", false, null, false)).filter((err) => !REPLACED_TYPOGRAPHY.test(err.sRuleId) && !dotName(line, err)).map((err) => ({
        start: err.nStart,
        end: err.nEnd,
        kind: grammalecteKind(err),
        detail: /^g\d__neg_/.test(err.sRuleId) ? "français soigné" : err.sType,
        message: err.sMessage,
        suggestions: (err.aSuggestions || []).map((sugg) => followCase(line.slice(err.nStart, err.nEnd), sugg)),
        rule: err.sRuleId,
    // Campagne 11 : une remarque dont toutes les corrections redonnent le texte tel quel (« en faire à
    // sa tête » → « à sa tête », « ne pas le vouloir » → « vouloir ») ne signale rien.
    })).filter((e) => !(e.suggestions.length && e.suggestions.every((sugg) => sugg === line.slice(e.start, e.end))));
    const { grammar: independent, extra: aria, vetoes, hints } = addHomophones(line, participleAfterNoun(line, orderParticiples(line, resolveAOrInfinitive(line, vetoPretPres(line, grammar)))));
    const extra = c11cjOrder(line, orderFutureConditional(line, orderConjugation(line, aria)));
    // Campagne 11 : un passage regroupé par Grammalecte qui chevauche une correction d'Aria
    // (« Les tarif de l'électricité augmente » : « tarif… augmente » regroupés, et « augmente » →
    // augmentent par Aria) n'était plus signalé du tout ; on garde ses fautes d'origine hors de ce chevauchement.
    const touchesExtra = (m) => extra.some((h) => m.start < h.end && m.end > h.start);
    // Seconde passe (sans `spelling`) : ni homophones voisins, ni regroupement des fautes liées, qui
    // coûtent des réanalyses et ne changent pas quelles fautes nouvelles apparaissent.
    const grouped = preferAriaAgreement(line, preferNounGender(line, c11cjOrder(line, orderSubjunctive(line, orderFutureConditional(line, orderConjugation(line, orderParticiples(line, (spelling ? groupLinkedErrors(line, dropDependents(line, swapHomophones(line, independent, vetoes))) : independent).flatMap((m) => (!touchesExtra(m) ? [m] : (C11SP_PARTS.get(m) ?? []).filter((p) => !touchesExtra(p)))))))))), hints);
    // Les suggestions suivent l'apostrophe du texte : droite ('), sauf si le texte n'emploie que la courbe (’).
    const apostrophe = line.includes("’") && !line.includes("'") ? "’" : "'";
    const withApostrophe = (list) => list.map((sugg) => sugg.replace(/['’]/g, apostrophe));
    for (const match of orderBySubjectGender(line, [...grouped, ...extra])) {
        matches.push({ ...match, suggestions: withApostrophe(match.suggestions) });
    }
    for (const verbless of c11spVerbless(line)) {
        if (!matches.some((m) => m.start < verbless.end && verbless.start < m.end)) {
            matches.push(verbless);
        }
    }
    if (!spelling) {
        return { matches, vetoes };
    }
    // Campagne 15 : espaces, majuscules et « ? » que la ligne montre (familles/typographie.js). La majuscule se pose à la
    // fin, par-dessus la correction du mot.
    const formatting = self.Typographie.line(line);
    const capitals = [capitalAtStart(line, previous), ...formatting.filter((m) => /majuscule/.test(m.rule))].filter(Boolean);
    for (const { parts, ...m } of formatting.filter((other) => !capitals.includes(other))) {
        const crossing = matches.filter((other) => other.start < m.end && m.start < other.end);
        if (!crossing.length) {
            matches.push(m);
        } else if (parts) {
            matches.push(...parts);  // « ( trés bon ) » : une remarque par parenthèse, la faute reste visible
        }
    }
    for (const capital of capitals) {
        const covering = matches.filter((m) => m.start <= capital.start && m.end > capital.start && m.rule !== "spelling");
        if (covering.length) {
            // Une autre faute sur le premier mot (« personnes ne… ») : sa correction prend la majuscule.
            for (const m of covering) {
                const at = capital.start - m.start;
                const rest = line.slice(m.start, capital.start);
                m.suggestions = m.suggestions.map((sugg) => (sugg.length > at && sugg.startsWith(rest) ? rest + sugg[at].toUpperCase() + sugg.slice(at + 1) : sugg));
            }
        } else {
            matches.push({ ...capital });
        }
    }
    const commands = commandSpans(line);
    for (const err of [...spellChecker.parseParagraph(line), ...loneGraveErrors(line)]) {
        if (capitals.some((capital) => err.nStart === capital.start && spellChecker.isValid(capital.suggestions[0]))) {
            continue;  // « ok » au début : c'est la majuscule qui manque (Ok), pas l'orthographe
        }
        const lower = err.sValue.toLowerCase();
        if (IT_WORDS.has(lower) || TOOL_NAMES.has(lower) || FAMILIAR_WORDS.has(lower)) {
            continue;  // jargon informatique courant (switch, backup, firewall…), outils, mots familiers (placo)
        }
        const before = line.slice(0, err.nStart);
        const context = c13SpellingContext(before);
        if (technical && toolName(err.sValue, context)) {
            continue;  // nom d'outil inconnu dans un passage technique (« sur web-prod-03, nginx refusait »)
        }
        if (IDENTIFIER.test(err.sValue) || commands.some(([from, to]) => from <= err.nStart && err.nEnd <= to)) {
            continue;  // identifiant (DisplayName), ligne de commande (« systemctl restart mariadb »)
        }
        if (likelyProperNoun(err.sValue, before, context, line.slice(err.nEnd))) {
            continue;  // nom propre ou marque inconnue (Elegoo, Captur), prénom sujet en tête de phrase (Ziri)
        }
        if (c11prSpared(err.sValue, line, err.nStart, err.nEnd)) {
            continue;  // campagne 11 : nom de langue, préfixe savant, interjection, lettre seule, mot cité
        }
        if (vetoes.some((v) => v.rule?.test("spelling") && v.start <= err.nStart && err.nEnd <= v.end)) {
            continue;  // campagne 12 : mot qu'une règle de précision juge juste (« le fichier .bashrc »), voir familles/precision.js
        }
        const ranked = spellSuggestions(err.sValue, context);
        // (Campagne 13 : une forme reconstruite sur le vrai radical du verbe, à la personne de son sujet, garde la tête :
        // le modèle de langue ne connaît guère les passés simples, « maintint » passerait derrière « maintenu ».)
        const rebuilt = (context.person || context.subject) && ranked[0] && c13InventedForm(err.sValue, context);
        const sure = rebuilt && rebuilt.near === 0 && ranked[0].toLowerCase() === rebuilt.form;
        // En tête de phrase, le mot proposé prend la majuscule qui manque aussi (« Le train est parti. problaime réglé »).
        const opening = err.sValue[0] === err.sValue[0].toLowerCase() && !self.Typographie.state.lowercase && (/\p{L}{3,}[.!?]\s+$/u.test(before) || (!/\p{L}/u.test(before) && ranked.length > 0 && capitalAtStart(line.slice(0, err.nStart) + ranked[0] + line.slice(err.nEnd), previous) !== null));
        const withCapital = (list) => (opening ? list.map((sugg) => sugg[0].toUpperCase() + sugg.slice(1)) : list);
        const suggestions = withCapital(withApostrophe(sure ? ranked : fitInSentence(line, err.nStart, err.nEnd, c11cjKeepPerson(context, ranked, c13RankInContext(line, err.nStart, err.nEnd, err.sValue, context) ?? contextRerank(line, err.nStart, err.nEnd, ranked)))));
        matches.push({
            start: err.nStart,
            end: err.nEnd,
            kind: "orthographe",
            detail: "spelling",
            message: "Mot absent du dictionnaire.",
            suggestions: placeNameFirst(err.sValue, before, suggestions),
            rule: "spelling",
        });
    }
    for (const joined of c13MissingHyphen(line)) {
        // (Une remarque de Grammalecte sur l'accord du groupe, « image en arrière plan », ou sur un de ses deux mots,
        // « arrière plan » → plane, vient du trait d'union oublié ; s'il propose lui-même le trait d'union, il a la main.)
        const crossing = matches.filter((m) => m.start < joined.end && joined.start < m.end);
        if (crossing.every((m) => /__gn_/.test(m.rule) || (m.start >= joined.start && m.end <= joined.end && !m.suggestions.some((s) => s.includes("-")))) && !vetoes.some((v) => v.rule?.test(joined.rule) && v.start < joined.end && joined.start < v.end)) {
            for (const m of crossing) {
                matches.splice(matches.indexOf(m), 1);
            }
            matches.push(joined);
        }
    }
    for (const voila of voilaWithoutAccent(line)) {
        if (!matches.some((m) => m.start < voila.end && voila.start < m.end)) {
            matches.push({ ...voila });
        }
    }
    return { matches, vetoes };
}

// --- Seconde passe : fautes enchaînées (campagne 11) ---
// Une faute en masque souvent une autre : Grammalecte et nos règles analysent une phrase fausse et
// ratent l'accord qui dépend du mot faux (« Les filles se son maquillé » : avec « son », pas de verbe
// être, donc pas d'accord à faire ; « Toutes les facture doit être payé » : « payé » s'accorde avec
// un sujet qu'on ne voit qu'une fois « factures doivent » corrigé). Pour chaque phrase qui a au moins
// une faute sûre, on applique la première correction de chacune, on refait analyser la phrase
// corrigée, et on ajoute les fautes NOUVELLES qui y apparaissent, ramenées aux positions du texte.
// Garde-fous :
//   - seules les fautes sûres sont appliquées (voir c11spSureFix) : une correction douteuse ferait
//     apparaître des fautes qui n'existent pas (« Ces dernier jour » → « Ce dernier jour ont » → a) ;
//   - une faute nouvelle ne doit chevaucher ni une correction appliquée ni une alerte déjà là, et doit
//     se trouver à deux mots au plus d'une correction appliquée (C11SP_NEAR : une faute en masque une
//     autre tout près d'elle) ;
//   - une phrase sans faute n'est jamais réanalysée : rien ne s'y ajoute ;
//   - au plus C11SP_BUDGET phrases réanalysées par appel (comme FIT_BUDGET), C11SP_ROUNDS fois chacune
//     (une faute trouvée à la deuxième analyse peut à son tour en révéler une autre).
// La même réanalyse départage deux corrections voisines qui se contredisent et retire la faute qui ne
// tenait qu'à sa voisine (voir plus bas, « dropped »).
// Mesuré les 14 et 15/12/2026 sur Tatoeba (73 324 phrases, pas de 10, décalages 0 et 5) : aucune
// alerte nouvelle ; coût : une analyse de plus par phrase fautive (environ +25 % de réanalyses par
// Grammalecte sur des textes fautifs, rien sur les phrases justes).
const C11SP_BUDGET = 12;
const C11SP_ROUNDS = 2;
let c11spBudget = C11SP_BUDGET;
// Passages regroupés par groupLinkedErrors → fautes d'origine (voir analyzeLine).
const C11SP_PARTS = new WeakMap();
// Fautes qu'une autre peut masquer : accords (participe, groupe nominal), confusions d'homophones,
// infinitif ou participe, et toutes les règles d'Aria (dont l'accord du verbe avec son sujet). Pas le
// mode (« aimé qu'elle veut » → veuille : Grammalecte se trompe aussi sur la phrase juste), ni l'élision
// ou les majuscules, ni la conjugaison selon Grammalecte (mesuré le 15/12/2026 : sa seule addition au
// banc était une fausse alerte, et elle n'apportait rien aux séries de travail).
const C11SP_CHAINED = /ppas|gn_|sgpl|conf_|infi|^aria_/;
const C11SP_NEAR = 2;

// Deux formes qui ne diffèrent que par le genre (« allés », « allées ») : la suite de la phrase s'analyse
// de la même façon avec l'une ou l'autre.
const c11spBareForm = (word) => word.toLowerCase().replace(/[sx]$/, "").replace(/e$/, "");
const c11spPlural = (word) => /[sx]$/i.test(word);
function c11spGenderOnly(a, b) {
    const wa = a.trim().split(/\s+/);
    const wb = b.trim().split(/\s+/);
    return wa.length === wb.length && wa.every((w, k) => w === wb[k] || (c11spBareForm(w) === c11spBareForm(wb[k]) && c11spPlural(w) === c11spPlural(wb[k])));
}

// Meilleure retouche d'un mot mal écrit, si elle devance nettement la suivante (C11SP_EDIT_GAP), sinon
// null. Notée au calcul des suggestions (computeSpellSuggestions) ; recalculée si elle a été oubliée.
const C11SP_EDIT_GAP = 0.4;
const c11spEditCache = new Map();
const c11spEditKey = (word, context) => `${word}|${context.person ?? ""}|${context.infinitive ? "Y" : ""}|${context.notFinite ? "N" : ""}|${context.gerund ? "P" : ""}|${context.number ?? ""}`;
function c11spNoteEdit(word, context, scored) {
    if (c11spEditCache.size >= SUGGESTION_CACHE_MAX) {
        c11spEditCache.delete(c11spEditCache.keys().next().value);
    }
    c11spEditCache.set(c11spEditKey(word, context), scored.length && (scored.length === 1 || scored[1][1] - scored[0][1] >= C11SP_EDIT_GAP) ? scored[0][0] : null);
}
function c11spBestEdit(word, context) {
    const key = c11spEditKey(word, context);
    if (!c11spEditCache.has(key)) {
        if (word.length > 25 || editCandidatesBudget <= 0) {
            return null;  // même garde-fou que computeSpellSuggestions (texte anglais vérifié en français…)
        }
        editCandidatesBudget--;
        c11spNoteEdit(word, context, scoredEditCandidates(word, context));
    }
    return c11spEditCache.get(key);
}

// Correction qu'on peut appliquer sans risque pour réanalyser la phrase, ou null :
//   - règles d'Aria (homophones, accords, conjugaison) : leur première suggestion ;
//   - Grammalecte : une seule suggestion, ou des suggestions qui ne diffèrent que par le genre ;
//   - orthographe : un mot proche (trois retouches au plus, pas coupé en deux), seule suggestion, seul
//     accent possible (« recu » → reçu), ou retouche nettement moins coûteuse que les autres
//     (« avont » → avons), éventuellement accordée par fitInSentence (« commender » → commandé).
// Pas la typographie ni le style, ni la majuscule de début de phrase.
function c11spSureFix(line, m) {
    const first = m.suggestions[0];
    if (!first || !["grammaire", "orthographe"].includes(m.kind) || /^aria_(?:typo_)?majuscule/.test(m.rule)) {
        return null;
    }
    const word = line.slice(m.start, m.end);
    if (m.rule === "spelling") {
        // Pas un mot coupé en deux (« hylémorphisme » → « hylé morphisme ») ni un mot lointain : le mot
        // inconnu est alors plus souvent un mot rare ou un nom propre qu'une faute.
        const accentOnly = (sugg) => stripAccents(sugg.toLowerCase()) === stripAccents(word.toLowerCase());
        const near = !/\s/.test(first) && levenshtein(stripAccents(first.toLowerCase()), stripAccents(word.toLowerCase())) <= 3;
        // Mot à majuscule (« Ahed » → Ahmed) ou suggestion de nom propre (« googlé » → Google) : un nom
        // qu'on ne connaît pas, pas une faute ; seul l'accent oublié reste sûr (« Etat » → État).
        const named = (/^\p{Lu}/u.test(word) || /^\p{Lu}/u.test(first)) && !accentOnly(first);
        if (!near || named) {
            return null;
        }
        if (m.suggestions.length === 1 || (accentOnly(first) && !m.suggestions.slice(1).some(accentOnly))) {
            return first;
        }
        // Retouche nettement moins coûteuse que toutes les autres (« avont » → avons, « recu » → reçu),
        // éventuellement accordée par fitInSentence (« commender » → commander → commandé).
        const best = c11spBestEdit(word, spellingContext(line.slice(0, m.start)));
        const lemmas = (w) => new Set(spellChecker.getMorph(w.toLowerCase()).map((morph) => morph.slice(1, morph.indexOf("/"))));
        const same = best && (best.toLowerCase() === first.toLowerCase() || [...lemmas(first)].some((lemma) => lemmas(best).has(lemma)));
        return same ? first : null;
    }
    if (m.rule.startsWith("aria_")) {
        return first;
    }
    return m.suggestions.every((sugg) => c11spGenderOnly(sugg, first)) ? first : null;
}

// Phrase corrigée, analysée une seule fois par appel : la seconde passe et la relecture du mot posé tombent souvent sur
// la même.
const analyzedAgain = new Map();
function analyzeAgain(text, technical) {
    let matches = analyzedAgain.get(text);
    if (!matches) {
        ({ matches } = analyzeLine(text, null, technical, false));
        analyzedAgain.set(text, matches);
    }
    return matches;
}

function chainedErrors(line, found, technical) {
    const added = [];
    const dropped = new Set();
    const bounds = new Map();
    for (const m of found) {
        const [from, to] = sentenceBounds(line, m.start, m.end);
        bounds.set(from, to);
    }
    const overlaps = (a, b) => a.start < b.end && b.start < a.end;
    const close = (a, b, words = 1) => {
        const gap = line.slice(Math.min(a.end, b.end), Math.max(a.start, b.start));
        return !/[,;:.!?]/.test(gap) && gap.trim().split(/\s+/).filter(Boolean).length <= words;
    };
    const ownGrammar = (m) => m.kind === "grammaire" && !m.rule.startsWith("aria_");
    for (const [from, to] of bounds) {
        const inSentence = (m) => m.start >= from && m.end <= to;
        // Phrase corrigée par une liste de corrections, et correspondance des positions (shifts).
        const apply = (list) => {
            let text = "";
            let cursor = from;
            const shifts = [];
            for (const f of list) {
                text += line.slice(cursor, f.start);
                shifts.push({ start: f.start, end: f.end, from: text.length, to: text.length + f.text.length, f });
                text += f.text;
                cursor = f.end;
            }
            return { text: text + line.slice(cursor, to), shifts };
        };
        let applied = "";
        for (let round = 0; round < C11SP_ROUNDS && c11spBudget > 0; round++) {
            const candidates = [...found, ...added].filter((m) => inSentence(m) && !dropped.has(m))
                .map((m) => ({ start: m.start, end: m.end, text: c11spSureFix(line, m), spelling: m.rule === "spelling", m })).filter((f) => f.text !== null);
            // Deux corrections sûres qui se chevauchent sans dire la même chose : aucune n'est sûre.
            const same = (f, g) => f.start === g.start && f.end === g.end && f.text === g.text;
            const fixes = candidates.filter((f, k) => !candidates.some((g) => overlaps(f, g) && !same(f, g)) && candidates.findIndex((g) => same(f, g)) === k)
                .sort((a, b) => a.start - b.start);
            const key = fixes.map((f) => `${f.start}:${f.end}:${f.text}`).join("|");
            if (!fixes.length || key === applied) {
                break;  // rien de (nouveau) à appliquer
            }
            applied = key;
            const { text: fixed, shifts } = apply(fixes);
            c11spBudget--;
            const back = (pos) => {
                let last = null;
                for (const s of shifts) {
                    if (s.to <= pos) {
                        last = s;
                    }
                }
                return last ? last.end + pos - last.to : from + pos;
            };
            const forward = (pos) => pos - from + shifts.filter((s) => s.end <= pos).reduce((sum, s) => sum + (s.to - s.from) - (s.end - s.start), 0);
            const again = analyzeAgain(fixed, technical);
            let progress = false;
            if (round === 0) {
                // Deux corrections sûres voisines qui se contredisent (« nous a envoyer » : « a » → à et
                // « envoyer » → envoyé ; « nous à envoyé » est encore faux) : le modèle de langue préfère
                // nettement la phrase avec une seule des deux à la phrase avec les deux. On garde celle-là, si
                // Grammalecte ne trouve plus rien ni autour d'elle ni à la place de l'autre (« nous a envoyé »),
                // et on retire l'autre, si elle vient de Grammalecte (pas « Mathilde et Bastien s'est
                // rencontrés » : sans « sont », « s'est » reste faux). Deux corrections qui vont ensemble (« Les enfant sont partit »)
                // donnent au contraire la phrase la plus probable une fois appliquées toutes les deux.
                const scoreOf = (list) => self.AriaNgrammes.score("fr", "", apply(list).text, "");
                // Position du texte d'origine dans une phrase corrigée (hors des morceaux remplacés).
                const inVersion = (version, pos) => pos - from + version.shifts.filter((s) => s.end <= pos).reduce((sum, s) => sum + (s.to - s.from) - (s.end - s.start), 0);
                const both = fixes.length > 1 && loadNgrams() ? scoreOf(fixes) : null;
                for (const f of both === null ? [] : fixes) {
                    for (const g of fixes) {
                        if (f.start >= g.start || !close(f, g, 2) || dropped.has(f.m) || dropped.has(g.m)) {
                            continue;
                        }
                        // « a » → à quand « a » est le seul verbe de la proposition (« la brocante a attirer un
                        // monde fou ») : c'est l'autre correction, le participe, qui est la bonne.
                        const toA = [f, g].find((x) => /^a$/i.test(line.slice(x.start, x.end)) && x.text.toLowerCase() === "à");
                        if (toA && ownGrammar(toA.m) && c11spOnlyVerb(line, toA)) {
                            dropped.add(toA.m);
                            progress = true;
                            continue;
                        }
                        const versions = [f, g].map((left) => {
                            const kept = left === f ? g : f;
                            const version = apply(fixes.filter((x) => x !== left));
                            const at = version.shifts.find((x) => x.f === kept);
                            return { left, version, at, score: scoreOf(fixes.filter((x) => x !== left)) };
                        }).sort((x, y) => y.score - x.score);
                        const [best, other] = versions;
                        if (best.score - both < C11SP_SWAP_MARGIN || best.score < other.score || !ownGrammar(best.left.m)
                            || gc_engine.parse(best.version.text, "FR", false, null, false).some((e) => (e.nStart < best.at.to && best.at.from < e.nEnd)
                                || (e.nStart < inVersion(best.version, best.left.end) && inVersion(best.version, best.left.start) < e.nEnd))) {
                            continue;
                        }
                        dropped.add(best.left.m);
                        progress = true;
                    }
                }
                // Faute qui ne tenait qu'à sa voisine (« Mes voisin on encore fait la fête » : « encore » → est
                // encore, parce que « on » serait le pronom) : sans correction sûre à elle, collée à une
                // correction sûre, et absente de la phrase corrigée. On la retire. Pas une règle d'Aria.
                for (const e of found) {
                    if (inSentence(e) && ownGrammar(e) && !dropped.has(e) && c11spSureFix(line, e) === null && !fixes.some((f) => overlaps(f, e))
                        && fixes.some((f) => close(f, e)) && !again.some((m) => m.start < forward(e.end) && forward(e.start) < m.end)) {
                        dropped.add(e);
                    }
                }
                if (progress) {
                    continue;  // corrections à revoir sans celle qu'on a retirée
                }
            }
            for (const m of again) {
                if (m.kind !== "grammaire" || !C11SP_CHAINED.test(m.rule) || shifts.some((s) => m.start < s.to && s.from < m.end)) {
                    continue;
                }
                const start = back(m.start);
                const end = back(m.end);
                const written = line.slice(start, end);
                const suggestions = m.suggestions.filter((sugg) => sugg !== "" && sugg !== written);
                // Mot à majuscule au milieu de la phrase (« des nouveau-nés Scorpion ») : un nom propre.
                const named = /^\p{Lu}/u.test(written) && /\p{L}/u.test(line.slice(from, start));
                // Accord d'un mot placé avant un mot corrigé en orthographe (« de la muscu » → musc, puis
                // « la » → le) : la retouche a pu changer le genre ou le nombre ; seule la suite compte.
                const before = fixes.some((f) => f.spelling && f.start >= end && !/[,;:.!?]/.test(line.slice(end, f.start)));
                // Une faute en masque une autre tout près d'elle : à deux mots au plus d'une correction appliquée.
                const near = fixes.some((f) => close(f, { start, end }, C11SP_NEAR));
                if (!suggestions.length || named || before || !near || [...found, ...added].some((k) => !dropped.has(k) && k.start < end && start < k.end)) {
                    continue;
                }
                const moved = { ...m, start, end, suggestions };
                added.push(moved);
                progress = true;
            }
            if (!progress) {
                break;
            }
        }
    }
    return { added, dropped };
}

// --- Le mot posé relu dans la phrase corrigée ---
// Une proposition se choisit mot par mot, puis l'utilisateur la pose dans une phrase dont les autres fautes sont
// corrigées elles aussi : « La convention a été renouvèlé » donnait « renouvelé », aussitôt souligné à son tour. On
// pose donc la première proposition de chaque alerte, comme « Tout corriger », on relit la phrase, et si une règle
// reprend un mot qu'on vient de poser, la forme qu'elle demande passe en tête. Seulement une autre forme du même mot :
// une règle qui voudrait un autre mot, ou celui que l'utilisateur avait écrit, ne prouve rien.
const SETTLE_BUDGET = 12;
const SETTLE_ROUNDS = 2;
// Les accords de Grammalecte, qui les propose sans connaître tout le sujet (« les sommes encaissé » → encaissés).
const SETTLED = /^g\w*__(?:gn_|ppas_)/;
let settleBudget = SETTLE_BUDGET;
const lemmasOf = (word) => new Set(spellChecker.getMorph(word.toLowerCase()).map((morph) => morph.slice(1, morph.indexOf("/"))));
function sameLemma(a, b) {
    const others = lemmasOf(b);
    return [...lemmasOf(a)].some((lemma) => others.has(lemma));
}

function settleSuggestions(line, found, technical) {
    const placed = found.filter((m) => (m.kind === "orthographe" || m.kind === "grammaire") && m.suggestions.length > 0)
        .sort((a, b) => a.start - b.start || b.end - a.end)
        .filter((m, k, list) => !list.slice(0, k).some((other) => other.end > m.start));
    const sentences = new Map();
    for (const m of placed) {
        const [from, to] = sentenceBounds(line, m.start, m.end);
        const known = sentences.get(from) ?? { from, to, list: [] };
        known.list.push(m);
        sentences.set(from, known);
    }
    for (const { from, to, list } of sentences.values()) {
        const mine = list.filter((m) => (m.rule === "spelling" || SETTLED.test(m.rule)) && !/[\s'’-]/.test(m.suggestions[0]));
        for (let round = 0; mine.length && round < SETTLE_ROUNDS && settleBudget > 0; round++) {
            settleBudget--;
            let text = "";
            let cursor = from;
            const spans = new Map();
            for (const m of list) {
                text += line.slice(cursor, m.start);
                spans.set(m, { start: text.length, end: text.length + m.suggestions[0].length });
                text += m.suggestions[0];
                cursor = m.end;
            }
            text += line.slice(cursor, to);
            const again = analyzeAgain(text, technical);
            let changed = false;
            for (const m of mine) {
                const span = spans.get(m);
                const wanted = again.find((e) => e.kind === "grammaire" && !/_cod_avant$/.test(e.rule) && e.start === span.start && e.end === span.end)?.suggestions[0];
                const [first] = m.suggestions;
                if (wanted && wanted !== first && wanted.toLowerCase() !== line.slice(m.start, m.end).toLowerCase() && !/\s/.test(wanted) && spellChecker.isValid(wanted) && sameLemma(first, wanted)) {
                    m.suggestions = [...new Set([wanted, ...m.suggestions])].slice(0, MAX_SUGGESTIONS);
                    changed = true;
                }
            }
            if (!changed) {
                break;
            }
        }
    }
}

// Un même mot signalé deux fois (« carnavaux » : → carnavals par la règle du pluriel, → caniveaux par l'orthographe ;
// « problaime » en tête de phrase : → Problaime par la majuscule) : une seule alerte, avec la proposition qui sait
// pourquoi en premier, et la majuscule posée sur toutes.
function mergeSpelling(matches) {
    for (const own of matches.filter((m) => m.rule === "spelling")) {
        for (const other of matches.filter((m) => m !== own && m.start === own.start && m.end === own.end && m.suggestions.length)) {
            if (/majuscule/.test(other.rule)) {
                own.suggestions = own.suggestions.map((sugg) => sugg[0].toUpperCase() + sugg.slice(1));
            } else if (other.kind === "grammaire" && /^\p{Lu}/u.test(own.suggestions[0] ?? "")) {
                // « Joyeux Noel » : la règle connaît le nom ; l'alerte d'orthographe, elle, se tait devant un nom propre.
                other.suggestions = [...new Set([...other.suggestions, ...own.suggestions])].slice(0, MAX_SUGGESTIONS);
                matches.splice(matches.indexOf(own), 1);
                break;
            } else if (other.kind === "grammaire") {
                own.suggestions = [...new Set([...other.suggestions, ...own.suggestions])].slice(0, MAX_SUGGESTIONS);
                own.message = other.message;
            } else {
                continue;
            }
            matches.splice(matches.indexOf(other), 1);
        }
    }
}

function check(text, formal = false, repetitionDistance = 0) {
    setFormal(formal);
    self.Typographie.read(text);
    fitBudget = FIT_BUDGET;
    c11spBudget = C11SP_BUDGET;
    settleBudget = SETTLE_BUDGET;
    analyzedAgain.clear();
    const start = performance.now();
    const matches = [];
    // Passages qu'une règle d'Aria juge justes (« Seul toi peux ») : le modèle de langue n'y propose rien.
    const vetoed = [];
    let offset = 0;
    editCandidatesBudget = MAX_EDIT_CANDIDATES_WORDS;
    nearBudget = MAX_EDIT_CANDIDATES_WORDS;
    const technical = TECHNICAL_PASSAGE.test(text);
    let previous = null;
    for (const line of text.split("\n")) {
        if (line.trim() !== "") {
            const { matches: found, vetoes } = analyzeLine(line, previous, technical);
            // Campagne 11 : fautes qu'on ne voit qu'une fois les autres corrigées (seconde passe).
            const { added, dropped } = chainedErrors(line, found, technical);
            vetoed.push(...vetoes.map((v) => ({ start: offset + v.start, end: offset + v.end })));
            const kept = [...found.filter((m) => !dropped.has(m)), ...added];
            settleSuggestions(line, kept, technical);
            matches.push(...kept.map((m) => ({ ...m, start: offset + m.start, end: offset + m.end })));
        }
        offset += line.length + 1;
        if (line.trim() !== "") {
            previous = line;
        }
    }
    if (repetitionDistance > 0) {
        matches.push(...findRepetitions(text, repetitionDistance, matches));
    }
    // Homophones que le contexte contredit nettement (modèle de langue) : seulement là où rien d'autre
    // n'a parlé (« Il a signé le contrat sang le lire » → sans).
    if (loadNgrams()) {
        for (const c of self.AriaNgrammes.confusions("fr", text, { natureOfWord })) {
            // Une autre faute sur l'homophone ou sur l'un de ses voisins : le contexte n'est pas fiable
            // (« il reste plein de choses à organisé » : c'est « organisé » qui est faux, pas « à »).
            // « Les dimanches on fait du vélo » : après un nom de moment, « on » est bien le sujet.
            const afterTime = /^on$/i.test(c.word) && TIME_NOUNS.test(text.slice(0, c.start));
            const orElse = /^ou$/i.test(c.word) && imperativeOpening(text.slice(0, c.start));
            const judged = vetoed.some((v) => v.start < c.end && c.start < v.end);
            if (!afterTime && !orElse && !judged && !bareNounAtStart(text, c) && !matches.some((m) => m.start < c.to && c.from < m.end)) {
                matches.push({
                    start: c.start,
                    end: c.end,
                    kind: "grammaire",
                    detail: "homophone",
                    message: `Homophone : d'après la phrase, on attend plutôt « ${c.suggestion} ».`,
                    suggestions: [c.suggestion],
                    rule: "aria_homophone_contexte",
                });
                // (« Je ne voie rien au tableau » : le modèle de langue dit « voit », la personne du sujet « vois ».)
                matches.push(c13ByEar(text, matches.pop()));
            }
        }
        // Homophones de sens que les mots de toute la phrase contredisent (« La mère était trop agitée
        // pour sortir le bateau » → mer) : là encore, seulement où rien d'autre n'a parlé.
        for (const c of self.AriaNgrammes.senseConfusions("fr", text, { natureOfWord })) {
            if (!vetoed.some((v) => v.start < c.end && c.start < v.end) && !matches.some((m) => m.start < c.end && c.start < m.end) && !verbAfterPronoun(text, c)) {
                matches.push({
                    start: c.start,
                    end: c.end,
                    kind: "grammaire",
                    detail: "homophone",
                    message: `Homophone : d'après la phrase, on attend plutôt « ${c.suggestion} ».`,
                    suggestions: [c.suggestion],
                    rule: "aria_homophone_phrase",
                });
            }
        }
    }
    mergeSpelling(matches);
    matches.sort((a, b) => a.start - b.start);
    const model = loadModel();
    if (model) {
        editCandidatesBudget = MAX_EDIT_CANDIDATES_WORDS;
        nearBudget = MAX_EDIT_CANDIDATES_WORDS;
        try {
            return { matches: model.reunir(text, matches, vetoed), ms: performance.now() - start };
        } catch (error) {
            // Un modèle en panne ne fait pas perdre les alertes des règles. (Une pile trop courte pour un texte
            // démesuré ne le met pas en cause : il ressert au texte suivant.)
            if (error?.name !== "RangeError") {
                languageModel = null;
            }
            console.warn("Modèle de langue français arrêté :", error?.message ?? error);
        }
    }
    return { matches, ms: performance.now() - start };
}

self.onmessage = (event) => {
    const { id, cmd, payload } = event.data;
    try {
        let result;
        if (cmd === "init") {
            result = init();
        } else if (cmd === "check") {
            result = check(payload.text, !!payload.formal, Number(payload.repetitions) || 0);
        } else if (cmd === "conjugate") {
            result = conjugate(payload.verb, payload.options);
        } else if (cmd === "synonyms") {
            result = synonyms(payload.word);
        } else if (cmd === "register") {
            // Traduction vers le français : tutoiement ou vouvoiement partout, masculin par défaut pour « je ».
            let text = String(payload.text ?? "");
            if (payload.masculine) {
                text = register.masculine(text);
            }
            result = { text: payload.target ? register.convert(text, payload.target) : text, counts: register.counts(text) };
        } else if (cmd === "morph") {
            // Banc et mise au point : étiquettes du dictionnaire et type de verbe.
            result = (payload.words ?? []).map((word) => ({ word, morph: spellChecker.getMorph(word), vtyp: conj.isVerb(word) ? conj.getVtyp(word) : null }));
        } else if (cmd === "rules") {
            // Banc de mesure : les règles d'Aria seules, sans Grammalecte.
            result = [...homophones.find(payload.text, { formal: !!payload.formal })];
        } else {
            throw new Error(`Commande inconnue : ${cmd}`);
        }
        self.postMessage({ id, ok: true, result });
    } catch (error) {
        self.postMessage({ id, ok: false, error: String(error?.message ?? error) });
    }
};
