// Aria Plume — règles françaises, famille typographie (campagne 15) : espaces autour des signes, majuscule en
// tête de phrase, noms de lieu sans majuscule, majuscule de trop, « ? » oublié, mots coupés par une espace.
// Une famille par fichier : voir l'en-tête de precision.js. Celle-ci lit surtout la ligne, signe par signe,
// et non les mots : une remarque ne souligne que le signe et ses espaces, jamais le mot voisin, pour ne pas
// cacher la faute de ce mot (« aussitôt.Je vous joint » : le point d'un côté, « joint » de l'autre). Elle
// remplace les règles d'espace de Grammalecte, qui soulignent le mot d'après (voir REPLACED_TYPOGRAPHY dans
// worker.js). Genre « typographie » (bleu, hors de « Tout corriger »), sauf la majuscule après un point et les
// noms propres, que le moteur range déjà en grammaire et en orthographe.
"use strict";

// Le texte entier, lu une fois par vérification : une ligne seule ne dit pas si son auteur met des majuscules.
self.Typographie = (() => {
    const OPENINGS = /(?:^|\n|[.!?…]["»”)]?[ \u00a0\u202f\n])[\s"«“(–—-]{0,20}(\p{L})/gu;
    let state = { lowercase: false, careful: true };

    // lowercase : message écrit sans aucune majuscule, « salut ça va ? moi oui. on se voit ce soir ? » (trois
    // débuts de phrase, tous en minuscule) ou « je rentre tard, garde-moi une part » (rien qui termine une phrase).
    // careful : une phrase au moins commence par une majuscule, l'auteur les met donc d'habitude.
    function read(text) {
        let upper = 0;
        let lower = 0;
        for (const [, first] of text.matchAll(OPENINGS)) {
            if (/\p{Lu}/u.test(first)) {
                upper++;
            } else {
                lower++;
            }
        }
        const named = /(?<!\p{L})\p{Lu}\p{Ll}/u.test(text);
        state = { lowercase: !upper && !named && (lower >= 3 || !/[.!?…:;](?=[\s"»”)]|$)/.test(text)), careful: upper > 0 };
        return state;
    }

    // line(ligne) : posée par la famille ci-dessous, qui a la morphologie ; appelée par analyzeLine (worker.js).
    return { read, line: () => [], get state() { return state; } };
})();

// Deux sortes de règles. Celles qui lisent la ligne (Typographie.line) passent à part, comme capitalAtStart : elles
// n'ont pas à faire réanalyser la phrase ni à écarter une faute de Grammalecte. Celles qui lisent les mots
// (tour15Typographie : mots coupés, noms de lieu, adjectifs de peuple) passent par find(), comme les autres familles.
Homophones.famille("typographie", (outils) => {
    const { getMorph, morph, has, lemmaOf, DET_SING, DET_PLUR, BE_FORMS, C10_PRENOMINAL } = outils;

    const known = (word) => getMorph(word).length > 0;
    const wordAfter = (line, k) => /^[\p{L}\p{N}]+(?:-\p{L}+)*/u.exec(line.slice(k, k + 40))?.[0] ?? "";
    const wordBefore = (line, k) => /[\p{L}\p{N}]+(?:-\p{L}+)*$/u.exec(line.slice(Math.max(0, k - 40), k))?.[0] ?? "";
    // Morceau sans espace autour d'une position : « System.Windows.Forms », « jpg,png,webp ».
    const chunkAt = (line, k) => (/\S*$/.exec(line.slice(Math.max(0, k - 60), k))?.[0] ?? "") + (/^\S*/.exec(line.slice(k, k + 60))?.[0] ?? "");
    const count = (chunk, sign) => chunk.split(sign).length - 1;
    // Ligne de code : un « ; » ou un « ! » collé y est à sa place.
    const CODE = /[{}<>=|$\\]|::|\w\(\)|&\w+;|\/\/|^\s*[#@]/;

    const SPACE = {
        comma: "Pas d'espace avant une virgule, une espace après.",
        point: "Pas d'espace avant un point, une espace après.",
        high: "En français, une espace (insécable) avant « ? », « ! », « ; » et « : », et une espace après.",
        paren: "L'espace se met à l'extérieur des parenthèses, pas à l'intérieur.",
        quote: "En français, une espace (insécable) à l'intérieur des guillemets « … ».",
        cut: "Pas d'espace autour du trait d'union.",
    };

    // --- Espaces ---
    // Mots qui ouvrent une phrase et ne finissent pas un nom de fichier ou de classe (« bout.Le », pas « Math.Max »).
    const FUNCTION_WORDS = new Set(["le", "la", "les", "l", "un", "une", "des", "du", "de", "d", "je", "j", "tu", "il", "elle", "on", "nous", "vous", "ils", "elles", "ce", "c", "cela", "ça", "ces", "cet",
        "cette", "mon", "ma", "mes", "ton", "ta", "tes", "son", "sa", "ses", "notre", "nos", "votre", "vos", "leur", "leurs", "et", "mais", "ou", "donc", "or", "ni", "car", "si", "s", "n", "ne", "à", "a", "y",
        "en", "dans", "pour", "par", "sur", "avec", "sans", "sous", "chez", "vers", "depuis", "après", "avant", "pendant", "quand", "lorsque", "comme", "puis", "ensuite", "enfin", "alors", "aussi", "bref", "bon",
        "merci", "bonjour", "bonsoir", "salut", "pas", "plus", "tout", "tous", "toute", "toutes", "rien", "qui", "que", "qu", "quel", "quelle", "où", "comment", "pourquoi", "est", "ici", "là", "voici", "voilà"]);

    function spaces(line, add) {
        const code = CODE.test(line);
        const settings = /^\s*\p{Ll}[\p{Ll}\d_-]*: /u.test(line);  // « nom: valeur » : une ligne de réglages
        const at = (k) => line[k] ?? "";
        const letter = (c) => /\p{L}/u.test(c);
        const blank = (c) => c === "" || /\s/.test(c);
        for (const found of line.matchAll(/([ \u00a0\u202f]{0,3})([,.]|[?!]+|[;:])/g)) {
            const sign = found[2];
            const gap = found[1].length;
            const start = found.index;
            const from = start + gap;
            const end = from + sign.length;
            const prev = at(start - 1);
            const next = at(end);
            if (start === 0 || /[.,;:!?…«“([{]/.test(prev) || /\s/.test(prev)) {
                continue;  // tête de ligne, « ?! », « ... », « (!) », « le signe « . » »
            }
            const chunk = chunkAt(line, from);
            if (/^(?:https?|ftp|mailto|file):|^www\.|@|\/\/|[\\_=#&*`]/i.test(chunk)) {
                continue;  // adresse, chemin, code
            }
            if (sign === ",") {
                const digits = /\d/.test(next) && /\d/.test(prev);
                if (/[,.]/.test(next)) {
                    continue;
                }
                if (digits) {
                    if (gap) {
                        add(start, end, ",", SPACE.comma, "espace");  // « 12 ,50 € »
                    }
                    continue;
                }
                const after = wordAfter(line, end);
                const glued = letter(next) || next === "«" || (/\d/.test(next) && /\p{L}{3}$/u.test(line.slice(0, start)));
                if (gap) {
                    add(start, end, glued ? ", " : ",", SPACE.comma, "espace");
                } else if (glued && /[\p{L}\p{N})»%€"”]/u.test(prev) && count(chunk, ",") <= 2 && !code
                    && (after.length > 1 || wordBefore(line, from).length > 1) && !(count(chunk, ",") === 2 && !/\s/.test(line.trim()))) {
                    add(from, end, ", ", SPACE.comma, "espace");
                }
                continue;
            }
            if (sign === ".") {
                const after = wordAfter(line, end);
                const starts = /^\p{Lu}(?!\p{Lu})/u.test(after) && (after.length > 1 ? known(after.toLowerCase()) : FUNCTION_WORDS.has(after.toLowerCase()));
                if (gap) {
                    if (blank(next) && !/^\s*\./.test(line.slice(end))) {
                        add(start, end, ".", SPACE.point, "espace");
                    } else if (starts) {
                        add(start, end, ". ", SPACE.point, "espace");
                    }
                    continue;
                }
                const before = wordBefore(line, from);
                const closed = /[)»%€"”]/.test(prev);
                if (count(chunk, ".") - (chunk.endsWith(".") ? 1 : 0) !== 1 || code || (before.length < 2 && !closed)) {
                    continue;  // « System.Windows.Forms », « S.N.C.F. », « J.Martin »
                }
                const function_ = FUNCTION_WORDS.has(after.toLowerCase());
                if (starts && (function_ || (!/^\p{Lu}/u.test(before) && known(before)))) {
                    add(from, end, ". ", SPACE.point, "espace");
                } else if (GLUED_LOWER.has(after) && known(before) && blank(at(end + after.length))) {
                    // « au bout.il a couru » : la majuscule manque aussi.
                    add(from, end + after.length, `. ${after[0].toUpperCase()}${after.slice(1)}`, SPACE.point, "espace");
                }
                continue;
            }
            // Signes hauts : une espace avant, une après.
            if (code || /[()/'’*]/.test(next)) {
                continue;  // émoticônes « ;) »
            }
            const after = wordAfter(line, end);
            const touching = letter(next) || next === "«";
            const beforeOk = /[\p{L}\p{N})»%€"”]/u.test(prev);
            if (sign === ":") {
                const before = wordBefore(line, from);
                if (count(chunk, ":") > 1 || /^\d+$/.test(before) || (!gap && /^(?:https?|ftp|c|d|localhost)$/i.test(before)) || (!blank(next) && !touching)) {
                    continue;  // « 14:30 », « :tada: », « 3:1 »
                }
                if (touching && next !== "«" && (after.length < 2 || !known(after) || (!gap && !known(before.toLowerCase()) && !/^\d+h\d*$/.test(before)))) {
                    continue;  // « :p », « localhost:port »
                }
                // « NieR: Automata » : un titre étranger garde sa ponctuation.
                if (!beforeOk || (!gap && (settings || (before && !/^\d+h\d*$/.test(before) && !known(before.toLowerCase()) && !known(before))))) {
                    continue;
                }
                if (gap && touching) {
                    add(from, end, ": ", SPACE.high, "espace");
                } else if (!gap) {
                    add(from, end, touching ? " : " : " :", SPACE.high, "espace");
                }
                continue;
            }
            if (sign === ";" && ((touching && after.length < 2) || next === "-" || count(chunk, ";") > 1)) {
                continue;  // « ;p », « ;-) », « 1;absent;0 »
            }
            const glued = touching && (next === "«" || after.length > 1 || FUNCTION_WORDS.has(after.toLowerCase()));
            if ((touching && !glued) || !beforeOk || /[-=:.,\d]/.test(next) || (glued && next !== "«" && !known(after) && !known(after.toLowerCase()))) {
                continue;
            }
            if (!gap && sign !== ";" && /^\p{Lu}\p{L}+$/u.test(wordBefore(line, from)) && !known(wordBefore(line, from).toLowerCase()) && !known(wordBefore(line, from))) {
                continue;  // marque : « Yahoo! »
            }
            if (!gap) {
                add(from, end, ` ${sign}${glued ? " " : ""}`, SPACE.high, "espace");
            } else if (glued && !/^(?:important)$/.test(after)) {
                add(from, end, `${sign} `, SPACE.high, "espace");
            }
        }
        parentheses(line, add, code);
        for (const found of line.matchAll(/«(?=[^\s«»])|(?<=[^\s«»])»/g)) {
            add(found.index, found.index + 1, found[0] === "«" ? "« " : " »", SPACE.quote, "espace");
        }
    }
    const GLUED_LOWER = new Set(["il", "elle", "ils", "elles", "je", "tu", "nous", "vous", "les", "mais", "donc", "alors", "merci"]);  // les mêmes que GLUED_SENTENCES (protect.js)

    // « ( excellentes ) » : une seule remarque quand le contenu tient en quelques mots du dictionnaire (rien
    // d'autre à y souligner), sinon une par parenthèse.
    function parentheses(line, add, code) {
        for (const found of line.matchAll(/\([ \u00a0\u202f]+(?=[^\s)])/g)) {
            const close = line.indexOf(")", found.index);
            const inside = close < 0 ? "" : line.slice(found.index + 1, close);
            const words = inside.trim().split(/\s+/);
            if (/\s$/.test(inside) && inside.length <= 40 && words.length <= 4 && !inside.includes("(") && words.every((w) => known(w) || known(w.toLowerCase()))) {
                add(found.index, close + 1, `(${inside.trim()})`, SPACE.paren, "espace", undefined, [
                    [found.index, found.index + found[0].length, "("],
                    [close - (inside.length - inside.trimEnd().length), close + 1, ")"],
                ]);
            } else {
                add(found.index, found.index + found[0].length, "(", SPACE.paren, "espace");
            }
        }
        for (const found of line.matchAll(/(?<=[^\s(:;])[ \u00a0\u202f]+\)/g)) {
            add(found.index, found.index + found[0].length, ")", SPACE.paren, "espace");
        }
        if (code) {
            return;
        }
        // « la salle(au premier étage) », « (au premier)est » : pas « prénom(s) », « (re)faire », « appel(argument) ».
        for (const found of line.matchAll(/(?<=\p{L}{3})\((?=\p{L}{1,40} \p{L}[^()]{0,200}\))/gu)) {
            if (known(wordBefore(line, found.index).toLowerCase())) {
                add(found.index, found.index + 1, " (", SPACE.paren, "espace");
            }
        }
        for (const found of line.matchAll(/(?<=\([^()]{0,100} [^()]{0,100})\)(?=\p{L}{2})/gu)) {
            add(found.index, found.index + 1, ") ", SPACE.paren, "espace");
        }
    }

    // « rendez -vous », « peut- être », « Pourriez -vous » : le mot entier existe, ou c'est un verbe et son pronom.
    const HYPHEN_PRONOUN = /^(?:t-)?(?:je|tu|il|elle|on|nous|vous|ils|elles|ce|moi|toi|le|la|les|lui|leur|y|en)$/;
    function cutWords(line, add) {
        for (const found of line.matchAll(/(?<![\p{L}\p{N}-])(\p{L}+)(?: -|- )(\p{L}+)(?![\p{L}-])/gu)) {
            const [whole, left, right] = found;
            const joined = `${left}-${right}`;
            const pronoun = whole.includes(" -") && HYPHEN_PRONOUN.test(right) && getMorph(left.toLowerCase()).some((m) => /:V/.test(m)) && !/-/.test(line.slice(found.index + whole.length));
            if (known(joined) || known(joined.toLowerCase()) || pronoun) {
                add(found.index, found.index + whole.length, joined, SPACE.cut, "coupe");
            }
        }
    }

    // --- Majuscule en tête de phrase ---
    // Abréviations : le point n'y finit pas la phrase.
    const ABBREVIATIONS = new Set(["etc", "ch", "chap", "cf", "ex", "fig", "hab", "litt", "circ", "coll", "parag", "ref", "réf", "étym", "suppl", "bibl", "bibliogr", "cit", "op", "vol", "déc", "nov", "oct", "janv", "févr", "fév",
        "juil", "avr", "sept", "sg", "pl", "pers", "env", "appt", "app", "av", "bd", "boul", "tél", "min", "max", "mr", "mme", "dr", "pr", "st", "ste", "no", "art", "ed", "éd", "trad", "p", "pp", "approx", "resp", "dir",
        "dép", "adj", "sing", "masc", "fém", "inf", "sup", "ext", "int", "impr", "rép", "cad", "incl", "excl", "jr", "sr", "vs", "ap", "qq", "qqn", "tj", "qté", "nb", "num", "rdv", "all", "angl", "lat", "syn", "sec", "maj"]);
    const INTERJECTION = /^[^\p{L}]*(?:(?:ah|oh|eh|hé|ho|ha|hélas|bah|ben|quoi|comment|oui|non|si|bon|bien|tiens|tenez|allons|voyons|allez|chut|ouf|aïe|zut|hein|hum|euh|pff|mince|diable|dieu|ciel|mon|grands?|dieux|là|et|alors|vite|gare|attention)[ ,-]*)*$/iu;
    const GREETING = /^(?:merci|bonjour|bonsoir|salut|coucou|bravo|super|parfait|génial|félicitations|bienvenue|désolée?|pardon|excellent|formidable)$/iu;
    const SAYING = /^(?:dit|dis|dirent|fit|fis|demand|répond|s$|cri|lanc|murmur|ajout|repri|pens|song|souffl|hurl|exclam|étonn|interrog|répliqu|insist|chuchot|soupir|lâch|gémi|grogn)/;

    // Un mot qui ouvre une phrase : mot-outil, nombre, impératif, infinitif, adverbe ; pas un nom nu (« … (désactivé). test »).
    const opens = (word) => FUNCTION_WORDS.has(word) || ["chacun", "chacune", "aucun", "aucune", "certains", "certaines", "plusieurs", "personne", "beaucoup"].includes(word)
        || getMorph(word).some((m) => /:B(?=[:/])/.test(m))
        || (getMorph(word).some((m) => /:(?:E|Y|W|K|Ip)(?=[:/])/.test(m)) && !getMorph(word).some((m) => /:N/.test(m)));

    function capitals(line, add) {
        const { lowercase, careful } = self.Typographie.state;
        if (lowercase) {
            return;
        }
        for (const found of line.matchAll(/(?<![.!?…])([.]|[!?]+)[ \u00a0\u202f]+(\p{Ll}[\p{L}\p{N}]*)(?![\p{L}\p{N}_/\\@]|\.(?=[\p{L}\p{N}])|-(?=[\p{L}\p{N}])(?!(?:t-)?(?:moi|toi|je|tu|il|elle|on|nous|vous|ils|elles|ce|le|la|les|lui|leur|y|en)(?![\p{L}-])))/gu)) {
            const [whole, sign, word] = found;
            const before = line.slice(0, found.index);
            const start = found.index + whole.length - word.length;
            const last = wordBefore(line, found.index);
            const plain = known(word) || (["c", "j", "l", "d", "n", "s", "m", "t", "qu"].includes(word) && /^['’]/.test(line.slice(start + word.length)));
            if (!plain || !before || (word.length < 2 && !["à", "y", "a"].includes(word) && !/^['’]/.test(line.slice(start + word.length)))) {
                continue;
            }
            if (sign === ".") {
                const abbreviated = ABBREVIATIONS.has(last.toLowerCase()) || (last.length === 1 && !(/^[hmgl]$/.test(last) && /\d\s?$/.test(before.slice(0, -1)) && careful));
                const sure = last.length > 1 && !/^\d+$/.test(last) && known(last);
                // Après un mot inconnu (« devant l'acenseur. merci »), un nombre, une unité ou une parenthèse, il
                // faut que l'auteur mette ses majuscules ailleurs et que le mot soit de ceux qui ouvrent une phrase.
                const closed = last.length === 1 || /[)»%€"”]\s?$/.test(before);
                const opening = careful && opens(word) && (closed || (FUNCTION_WORDS.has(word) && (last.length > 4 || /^\d{2,}$/.test(last))));
                if ((last && abbreviated) || !(sure || opening) || /^\s*[\d.)]+$/.test(before)) {
                    continue;
                }
                add(start, start + word.length, word[0].toUpperCase() + word.slice(1), "Après un point, une majuscule.", "majuscule", "grammaire");
                continue;
            }
            // Après « ? » ou « ! » : la minuscule suit une interjection (« Ah ! quel malheur ») ou une incise
            // (« Tu viens ? demanda-t-il »), et relie des questions en série (« Pourquoi lui ? pourquoi moi ? »).
            const said = before.slice(Math.max(before.lastIndexOf(". "), before.lastIndexOf("! "), before.lastIndexOf("? ")) + 1);
            const rest = line.slice(start);
            const segment = /^[^.!?…]*[.!?…]?/.exec(rest)[0];
            // « Et les hommes, morbleu ! sont faits de cette sorte » : un seul mot avant le signe, sauf un salut.
            const cry = said.split(/[,;:…]/).at(-1).trim();
            const alone = !/\s/.test(cry) && !GREETING.test(cry);
            const again = said.trim().split(/[\s'’]/)[0].toLowerCase() === word;  // « Son corps ? son corps que… »
            const series = /[?!]$/.test(segment) && segment.split(/\s+/).length <= 5;
            if (!careful || INTERJECTION.test(cry) || alone || again || /[(«“][^)»”]*$/.test(before) || SAYING.test(word) || /^\p{L}+-(?:t-)?(?:je|il|elle|on|ils|elles)\b/u.test(rest) || ["et", "ou", "ni", "mais", "puis", "puisque", "car", "que", "qu", "donc", "etc", "s"].includes(word) || !(opens(word) || /^\p{L}+-(?:moi|toi|nous|vous|le|la|les|lui|leur)(?![\p{L}-])/u.test(rest)) || series) {
                continue;
            }
            add(start, start + word.length, word[0].toUpperCase() + word.slice(1), `Après « ${sign[0]} » qui finit la phrase, une majuscule.`, "majuscule_signe");
        }
    }

    // --- « ? » oublié ---
    const PRONOUN_TAIL = "(?:t-)?(je|tu|il|elle|on|nous|vous|ils|elles)(?![\\p{L}-])";
    const INVERTED_FIRST = new RegExp(`^((?:(?:ne|me|te|se|le|la|les|lui|leur|nous|vous|y|en) |[nmtsl]')*)(\\p{L}+)-${PRONOUN_TAIL}`, "u");
    const INVERTED = new RegExp(`(?<![\\p{L}-])(\\p{L}+)-${PRONOUN_TAIL}`, "gu");
    const ASKING = /^(?:(?:à|de|pour|avec|dans|sur|depuis|chez|en|par|vers|jusqu'à|jusqu'|d') ?)?(?:qu'|(?:où|quand|comment|combien|pourquoi|que|qui|quoi|lequel|laquelle|lesquels|lesquelles|quel|quelle|quels|quelles)(?![\p{L}]))/u;
    const NOT_ASKING = /^(?:où que|quoi que|qui que|quel(?:le)?s? que|quand bien|que? n'|que ne )/;
    // L'impératif a la même forme (« Rappelez-vous ») : seulement les verbes qu'on n'emploie guère ainsi.
    const ASKED_VERBS = new Set(["devez", "connaissez", "aimez", "pensez", "préférez", "voulez", "croyez", "acceptez", "vendez", "livrez", "disposez", "possédez", "cherchez"]);
    const SAYING_VERBS = new Set(["dire", "répondre", "demander", "penser", "songer", "ajouter", "crier", "murmurer", "lancer", "reprendre", "faire", "expliquer", "conclure", "poursuivre", "soupirer"]);
    const WANTED = /^(?:tu|vous|on|je|nous|il|elle|ils|elles) (?:(?:en|y|me|te|lui|leur|nous|vous) )?(?:fai|vou|veu|pens|propos|attend|cherch|di[st]|pren|mang|appor|regard|lis|préfér|choisi|peu|pou|doi|dev|conseill)/;

    function asks(verb, pronoun, free) {
        const morphs = getMorph(verb).filter((m) => /:V/.test(m));
        if (!morphs.some((m) => /:(?:Ip|If|Iq|K)(?=[:/])/.test(m))) {
            return false;  // « Puissiez-vous », « Fût-il », « Peut-être » : souhait, supposition
        }
        const imperative = (pronoun === "vous" || pronoun === "nous") && morphs.some((m) => /:E:/.test(m)) && !free;
        return !imperative || ASKED_VERBS.has(verb);
    }

    function isQuestion(sentence) {
        const plain = sentence.toLowerCase().replace(/’/g, "'").trim().replace(/^(?:et|mais|alors|donc|sinon|dis|dites) (?=\p{L})/u, "");
        if (/(?:^|[ ,])n'est-ce pas$/.test(plain)) {
            return true;
        }
        if (NOT_ASKING.test(plain)) {
            return false;
        }
        const whether = /^(?:(.{0,40}) )?(qu')?est-ce (que |qu'|qui )(.*)$/.exec(plain);
        if (whether) {
            const [, lead, what, link, rest] = whether;
            // « Qu'est-ce que c'est beau » s'exclame ; « Qu'est-ce que tu fais » demande.
            return (!lead || ASKING.test(lead)) && (!what || link === "qui " || WANTED.test(rest));
        }
        const first = INVERTED_FIRST.exec(plain);
        if (first) {
            const [, clitics, verb, pronoun] = first;
            const lemmas = getMorph(verb).filter((m) => /:V/.test(m)).map(lemmaOf);
            const supposed = plain.includes(",") && !lemmas.some((l) => ["pouvoir", "vouloir"].includes(l)) && !getMorph(verb).some((m) => /:(?:Ip|If)(?=[:/])/.test(m));
            const told = (!["vous", "nous", "tu"].includes(pronoun) && (!clitics || pronoun === "je") && lemmas.some((l) => SAYING_VERBS.has(l))) || lemmas.includes("sembler");
            return !supposed && !told && !(verb === "rendez" && clitics !== "vous ") && asks(verb, pronoun, /(?:nous|vous|le|la|les|en|y|l'|ne|n') ?$/.test(clitics));
        }
        // « Le magasin est-il ouvert », « Tes parents viennent-ils » ; pas « Le chien semble-t-il fatigué ».
        const subject = /^(?:(?:le|la|les|un|une|des|mon|ma|mes|ton|ta|tes|son|sa|ses|notre|nos|votre|vos|leurs?|ce|cet|cette|ces) |l')\p{L}+(?: \p{L}+){0,4}? (?:(?:ne|se|me|te|y|en|le|la|les) |[nst]')*(\p{L}+)-(?:t-)?(il|elle|ils|elles)(?![\p{L}-])/u.exec(plain);
        if (subject) {
            const lemmas = getMorph(subject[1]).filter((m) => /:V/.test(m)).map(lemmaOf);
            return !plain.includes(",") && !lemmas.some((l) => SAYING_VERBS.has(l) || ["sembler", "paraître"].includes(l)) && asks(subject[1], subject[2], true);
        }
        if (ASKING.test(plain)) {
            const clause = plain.split(",")[0];
            return [...clause.matchAll(INVERTED)].some(([, verb, pronoun]) => asks(verb, pronoun, true))
                || (clause === plain && plain.split(" ").length <= 7 && /^(?:où|comment) (?:est|sont|va|vont) (?:le |la |les |l'|mon |ma |mes |ton |ta |tes |votre |vos |ce |cette |ces )/.test(plain))
                || /^combien (?:coûte|coûtent|vaut|valent|pèse|mesure|dure)(?:nt)? /.test(plain)
                || /^quel(?:le)?s? (?:est|sont) (?:le |la |les |l'|mon |ma |mes |ton |ta |tes |votre |vos )/.test(plain);
        }
        return false;
    }

    function questions(line, add) {
        let from = 0;
        for (const found of line.matchAll(/(?<![.!?…])[.!?…]+(?=[\s»"”)]|$)/g)) {
            const sentence = line.slice(from, found.index);
            from = found.index + found[0].length;
            if (found[0] !== "." || !/\S/.test(sentence) || /["«“`]/.test(sentence)) {
                continue;
            }
            const text = sentence.replace(/^[\s»"”)—–-]+/, "");
            // (Pas une incise : « L'entrée, nous a-t-on dit, est gratuite ».)
            // Une apostrophe, un salut ou un titre avant la question : « Bonjour, avez-vous… », « Au fait : as-tu… ».
            const lead = /^[^,:]{1,30}[,:]\s+/.exec(text)?.[0] ?? "";
            const after = text.slice(lead.length);
            const second = lead && lead.trim().split(/\s+/).length <= 4 && !/-(?:t-)?(?:je|tu|il|elle|on|nous|vous|ils|elles)\b/.test(lead) && !/^(?:si|quand|aussi|ainsi|peut-être|sans|à peine)(?![\p{L}])/iu.test(lead);
            if (isQuestion(text) || (second && (!after.includes(",") || /, s'il (?:te|vous) pla[iî]t$/.test(after.replace(/’/g, "'"))) && isQuestion(after))) {
                add(found.index, found.index + 1, " ?", "Une question se termine par un point d'interrogation.", "question");
            }
        }
    }

    // --- Noms de lieu sans majuscule que le dictionnaire connaît aussi comme mots ordinaires ---
    // « vivre au japon », « habiter à tours » : la préposition de lieu, et avant elle un verbe, un adverbe ou un nom
    // de voyage ou d'endroit. Pas « un verre à porto », « de l'encre de chine », « une veste en suède ».
    const PLACE_NOUNS = new Set(["séjour", "voyage", "week-end", "vacances", "appartement", "maison", "hôtel", "réunion", "salon", "gare", "train", "vol", "avion", "bus", "car", "bureau", "bureaux", "agence", "usine", "siège",
        "mission", "étape", "arrivée", "départ", "retour", "concert", "match", "congrès", "stage", "escale", "billet", "billets", "route", "ville", "mairie", "aéroport", "port", "région", "centre", "université", "tribunal",
        "habitants", "correspondance", "trajet", "déplacement", "expatriation", "semaine", "semaines", "jour", "jours", "mois", "an", "ans", "année", "années", "famille", "lieu", "travail", "amis", "amie", "ami", "cousin", "cousine"]);
    const FROM_VERBS = new Set(["venir", "revenir", "arriver", "partir", "repartir", "rentrer", "sortir", "décoller", "déménager", "provenir", "livrer", "expédier"]);
    const REGIONS = new Set(["corse", "bourgogne", "champagne"]);
    const DRINKS = new Set(["porto", "bordeaux", "cognac", "champagne", "bourgogne"]);
    const COUNTRY_ARTICLE = { m: ["au"], f: ["en"], p: ["aux"] };

    function places(tokens, add) {
        const text = (k) => tokens[k]?.lower ?? "";
        // (« Sa sœur enseigne à valence » : une forme qui est aussi un nom compte comme verbe derrière un nom ou un pronom.)
        const verb = (token, k) => !!token && !token.punct && has(token, /:(?:V|Q|Y)/) && (!has(token, /:N/) || has(token, /:V[^/]*:(?:Q|Y)/)
            || (k > 0 && !tokens[k - 1].punct && has(tokens[k - 1], /:(?:N|M|Os)/) && !has(tokens[k - 1], /:(?:A|D|R)/)));
        tokens.forEach((token, i) => {
            if (i < 1 || !/^\p{Ll}{4,}$/u.test(token.text) || !getMorph(token.text).length) {
                return;
            }
            const capital = token.text[0].toUpperCase() + token.text.slice(1);
            const morphs = getMorph(capital);
            const city = morphs.some((m) => /#C/.test(m));
            const country = morphs.find((m) => /#P/.test(m));
            if (!city && !country && !REGIONS.has(token.lower)) {
                return;
            }
            const preposition = text(i - 1);
            const next = tokens[i + 1];
            const wanted = !country ? ["en"] : /:MP:/.test(country) ? ["à"] : /:p/.test(country) ? COUNTRY_ARTICLE.p : /:f/.test(country) ? COUNTRY_ARTICLE.f : COUNTRY_ARTICLE.m;
            const located = city ? ["à", "pour", "vers", "de"].includes(preposition) : wanted.includes(preposition);
            // « à tours de bras », « à cannes blanches », « à cannes et à bâtons » : le mot ordinaire garde sa suite.
            if (!located || (next && !next.punct && (["de", "d'", "du", "des", "con"].includes(next.lower) || (has(next, /:A/) && !has(next, /:[VWGD]/)) || (["et", "ou"].includes(next.lower) && text(i + 2) === preposition && /^\p{Ll}/u.test(tokens[i + 3]?.text ?? ""))))) {
                return;
            }
            const before = tokens[i - 2];
            const opening = !before || (before.punct && /^[.!?;:«(—–-]$/.test(before.text));
            if (opening ? !(next?.text === ",") : before.punct) {
                return;
            }
            const lemmas = opening ? [] : morph(before).filter((m) => /:V/.test(m)).map(lemmaOf);
            const from = ["de", "pour", "vers"].includes(preposition);
            const moves = lemmas.some((l) => FROM_VERBS.has(l)) && !DET_SING.has(text(i - 3)) && text(i - 3) !== "de";
            // « a lieu à limoges » : une forme de verbe ne suit pas une préposition, il n'y a que la ville.
            const plural = morph(token).some((m) => /:N[^/]*:p/.test(m));  // « ville de tours aux fenêtres éclairées »
            const placed = opening || !getMorph(token.text).some((m) => /:[NA]/.test(m)) || (PLACE_NOUNS.has(before.lower) && !(plural && preposition === "de")) || (from ? moves : verb(before, i - 2) || (has(before, /:W/) && !has(before, /:[NA]/)));
            if (!placed || (DRINKS.has(token.lower) && lemmas.some((l) => ["servir", "boire", "convertir", "goûter", "mariner", "cuire"].includes(l))) || (token.lower === "suisse" && lemmas.includes("boire"))) {
                return;
            }
            add(token.start, token.end, capital, "Nom de lieu : majuscule.", "nom_propre", "orthographe");
        });
    }

    // --- Majuscule de trop ---
    // Peuples qui sont aussi des noms de famille ou des prénoms : « le professeur Breton », « mon cousin Romain ».
    const SURNAMES = new Set(["breton", "picard", "normand", "lombard", "langlois", "allemand", "flamand", "bourguignon", "gallois", "catalan", "romain", "romaine", "germain", "germaine", "provençal", "basque", "gascon", "lorrain",
        "auvergnat", "savoyard", "limousin", "champenois", "toscan", "florentin", "martin", "genevois", "comtois", "poitevin", "angevin", "philippine", "florentine", "tourangeau", "vendéen", "corse", "navarro", "français", "suisse"]);
    const TITLES = new Set(["monsieur", "madame", "mademoiselle", "m", "mme", "professeur", "professeure", "docteur", "docteure", "maître", "commissaire", "famille", "inspecteur", "inspectrice", "agent", "juge", "capitaine", "lieutenant",
        "colonel", "général", "président", "présidente", "ministre", "maire", "député", "sénateur", "coach", "consorts", "frères", "oncle", "tante", "cousin", "frère", "soeur", "sœur", "ami", "petit", "père", "mère", "fille", "fils", "cousine", "nièce", "neveu"]);
    const PLACED_DATES = new Set(["rue", "place", "avenue", "boulevard", "square", "quai", "école", "collège", "lycée", "pont", "stade", "métro", "station", "arrêt"]);
    const GEOGRAPHY = new Set(["océan", "mer", "golfe", "île", "îles", "archipel", "détroit", "république", "union", "empire", "monts", "péninsule", "plateau", "bouclier"]);
    const PERIODICALS = new Set(["revue", "journal", "magazine", "hebdomadaire", "planète"]);
    const TITLED = new Set(["film", "groupe", "album", "chanson", "roman", "série"]);

    // Ce que Grammalecte ne voit pas : « le 1er Janvier », « début Mars », « mi-Juin », « tous les Mardis ».
    const MONTH = /^(?:Janvier|Février|Mars|Avril|Mai|Juin|Juillet|Août|Septembre|Octobre|Novembre|Décembre)$/;
    const DAYS = /^(?:Lundi|Mardi|Mercredi|Jeudi|Vendredi|Samedi|Dimanche)s$/;
    const MONTH_BEFORE = new Set(["1er", "début", "fin", "mi", "courant", "jusqu'en"]);

    function lowercaseWords(tokens, add) {
        const vetoes = outils.currentResults.vetoes ?? [];
        const text = (k) => tokens[k]?.lower ?? "";
        tokens.forEach((token, i) => {
            const half = /^mi-(\p{Lu}\p{Ll}+)$/u.exec(token.text);
            const placed = tokens.slice(Math.max(0, i - 5), i).some((t) => PLACED_DATES.has(t.lower));
            if ((half && MONTH.test(half[1])) || (i > 0 && !placed && ((MONTH.test(token.text) && MONTH_BEFORE.has(text(i - 1))) || (DAYS.test(token.text) && !tokens[i - 1].punct)))) {
                add(token.start, token.end, token.lower, "Les jours et les mois s'écrivent avec une minuscule.", "minuscule_date", "grammaire");
                return;
            }
            if (i < 1 || !/^\p{Lu}\p{Ll}+$/u.test(token.text)) {
                return;
            }
            const prev = tokens[i - 1];
            const veto = (rule) => vetoes.push({ start: token.start, end: token.end, rule });
            if (SURNAMES.has(token.lower) && TITLES.has(prev.lower)) {
                veto(/maj_gentilés/);
                return;
            }
            // « la rue du 8 Mai », « la revue Mardi », « Le film Dimanche m'a plu » : des noms propres ; pas « On regarde
            // le film Dimanche soir ».
            if (/^\d+$/.test(prev.text) && placed) {
                veto(/maj_mois/);
            }
            if (PERIODICALS.has(prev.lower) || (i === 2 && TITLED.has(prev.lower) && tokens[3] && (has(tokens[3], /:V/) || /['’]$/.test(tokens[3].text))) || (prev.lower === "et" && /^\p{Lu}\p{Ll}/u.test(tokens[i - 2]?.text ?? "") && !has({ ...tokens[i - 2], text: text(i - 2) }, /:[NM]/))) {
                veto(/maj_jours|maj_mois/);
            }
            // (« le jeune Grec » : le nom, juste ; « l'océan Indien », « les îles Malouines » : des noms propres.)
            // « une amie Espagnole », « sa voisine Marocaine » : l'adjectif, que Grammalecte n'ose pas mettre en
            // minuscule derrière un nom de personne. Le déterminant ouvre le groupe.
            const adjective = getMorph(token.lower).some((m) => /:A/.test(m) && /#G/.test(m));
            const noun = /^\p{Ll}/u.test(prev.text) && has(prev, /:N/) && !has(prev, /:[GD]/) && !BE_FORMS.has(prev.lower)
                && !C10_PRENOMINAL.test(prev.lower) && !/^(?:noble|brave|riche|pauvre|célèbre|illustre|fameu|même|seul)/.test(prev.lower) && !GEOGRAPHY.has(prev.lower);
            const determined = [i - 2, i - 3].some((k) => DET_SING.has(text(k)) || DET_PLUR.has(text(k)) || ["un", "une", "des", "de", "d'", "deux", "trois"].includes(text(k)));
            if (adjective && noun && determined && !SURNAMES.has(token.lower) && !/^\p{Lu}/u.test(tokens[i + 1]?.text ?? "")) {
                add(token.start, token.end, token.lower, "Adjectif de peuple : minuscule (« un ami belge ») ; la majuscule est pour le nom (« un Belge »).", "minuscule_peuple", "grammaire");
            }
        });
    }

    const remark = (start, end, fix, message, name, kind = "typographie") => ({
        start, end, kind, detail: kind === "typographie" ? "ponctuation" : "majuscule", message, suggestions: [fix], rule: `aria_typo_${name}`,
    });

    self.Typographie.line = (line) => {
        const found = [];
        const add = (start, end, fix, message, name, kind, parts) => {
            if (line.slice(start, end) !== fix && !found.some((m) => m.start < end && start < m.end)) {
                found.push({ ...remark(start, end, fix, message, name, kind), ...(parts ? { parts: parts.map(([from, to, text]) => remark(from, to, text, message, name, kind)) } : {}) });
            }
        };
        spaces(line, add);
        capitals(line, add);
        questions(line, add);
        return found;
    };

    function tour15Typographie(tokens, push, line) {
        const results = outils.currentResults;
        const add = (start, end, fix, message, name, kind) => {
            if (!name.startsWith("minuscule")) {
                // « peut- être » : ce qu'une autre règle dit d'une moitié (peut → peu) ne tient plus ; « part de
                // calais » : ni ce qu'elle dit du verbe caler.
                for (const other of results.filter((r) => r.start < end && start < r.end)) {
                    results.splice(results.indexOf(other), 1);
                }
            }
            if (!results.some((r) => r.start < end && start < r.end)) {
                results.push(remark(start, end, fix, message, name, kind));
            }
        };
        cutWords(line, add);
        places(tokens, add);
        lowercaseWords(tokens, add);
    }

    return { tour15Typographie };
});
