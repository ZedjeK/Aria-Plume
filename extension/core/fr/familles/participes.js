// Aria Plume — règles françaises, famille participes passés (é, er, ez, ait ; accord avec être et avoir).
// Une famille par fichier : chacune s'inscrit auprès de Homophones (homophones.js) au chargement par
// fr/worker.js, reçoit les outils du module (morphologie, ensembles de mots, fonctions communes) et
// rend ses règles. Chaque règle reçoit (tokens, push, line) et s'appelle dans find(), après les règles
// de homophones.js : d'abord celles des campagnes 10 et 11 dans leur ordre d'origine, puis les autres,
// famille par famille. Une nouvelle règle de cette famille s'ajoute ici et dans l'objet rendu.
"use strict";

Homophones.famille("participes", (outils) => {
    const {
        DET_SING,
        DET_PLUR,
        PREPOSITIONS,
        MESSAGES,
        BE_FORMS,
        REFLEXIVES,
        NEGATIONS,
        INDIRECT_PRONOMINAL,
        OFTEN_INDIRECT,
        OBJECT_PRONOUNS,
        SUBJECTS,
        COLLECTIVE,
        TIME_NOUNS,
        COMPLETIVE_NOUNS,
        NO_QUE_AGREEMENT,
        morph,
        has,
        isParticiple,
        isAdverb,
        isPureAdjective,
        isAcronym,
        noun,
        ALL_DETS,
        inflectAdjective,
        hasConj,
        participleEntry,
        lemmaOf,
        isTimeComplement,
        AVOIR_FORMS,
        qForm,
        QUANTITY_DETS,
        SAY_THINK,
        C10_PRENOMINAL,
        C10_NUMERAL,
        C10_MODALS,
        C10_ADVERB_WORDS,
        c10MentAdverb,
        c10DateEnd,
        find,
        BODY_PARTS,
        PARTITIVE_VERBS,
        COLORS,
    } = outils;

    // « être » à la 3e personne et son nombre ; « avoir » (devant « été ») de même.
    const C10_ETRE = { est: "s", était: "s", sera: "s", serait: "s", soit: "s", fut: "s", fût: "s", sont: "p", étaient: "p", seront: "p", seraient: "p", soient: "p", furent: "p" };

    const C10_AVOIR = { a: "s", avait: "s", aura: "s", aurait: "s", ait: "s", eut: "s", ont: "p", avaient: "p", auront: "p", auraient: "p", aient: "p", eurent: "p" };

    // Verbes dont « que » n'est pas le complément direct : durée, mesure, impersonnel, infinitif sous-entendu.
    const C10_NO_QUE = new Set(["coûter", "valoir", "peser", "mesurer", "durer", "vivre", "courir", "régner", "dormir", "marcher", "falloir", "pouvoir", "devoir", "vouloir", "savoir", "être", "croire", "penser", "pleuvoir"]);

    // Mots qui ouvrent une proposition : le groupe nominal qui les suit en est le sujet.
    const C10P_OPENERS = new Set(["que", "qu'", "et", "ou", "ni", "mais", "donc", "car", "puis", "or", "dont", "où", "quand", "lorsque", "lorsqu'", "si", "puisque", "puisqu'", "alors", "ensuite", "enfin", "sinon", "bref"]);

    const C10_PREPS = new Set(["de", "d'", "du", "des", "à", "au", "aux", "en", "pour", "sur", "sous", "dans", "avec", "chez", "vers", "par", "après", "avant", "depuis", "pendant", "entre", "contre", "sans", "auprès", "selon", "dès", "jusqu'"]);

    const C10_CLITICS = new Set(["ne", "n'", "y", "en", "lui", "leur", "me", "m'", "te", "t'", "nous", "vous"]);

    const C10_PRE_ADJECTIVES = /ième$|^(?:premier|première|premiers|premières|dernier|dernière|derniers|dernières|seul|seule|seuls|seules|même|mêmes|nouveau|nouvel|nouvelle|nouveaux|nouvelles|ancien|ancienne|anciens|anciennes|petit|petite|petits|petites|grand|grande|grands|grandes|gros|grosse|grosses|bon|bonne|bons|bonnes|vieux|vieil|vieille|vieilles|jeune|jeunes|autre|autres|prochain|prochaine|prochains|prochaines|principal|principale|principaux|principales)$/;

    // Temps qu'il fait : « les chaleurs qu'il a fait » (faire impersonnel, participe invariable).
    const C10_WEATHER = new Set(["chaleur", "chaleurs", "froid", "froids", "temps", "orage", "orages", "pluie", "pluies", "tempête", "tempêtes", "canicule", "canicules", "vent", "vents", "neige", "neiges", "brouillard", "brouillards", "soleil", "gel", "gels", "gelée", "gelées", "sécheresse", "sécheresses", "averse", "averses", "températures", "grêle", "verglas"]);

    const c10Adverb = (t) => !!t && !t.punct && (C10_ADVERB_WORDS.has(t.lower) || c10MentAdverb(t));

    const c10FiniteOnly = (t) => has(t, /:V[^/]*:(Ip|Iq|Is|If|K|Sp)/) && !has(t, /:[NAQ]/);

    // Genre d'un nom d'après le dictionnaire : "f", "m" ou null (épicène, inconnu, les deux).
    const c10NounGender = (t) => {
        const nouns = morph(t).filter((m) => /:N/.test(m));
        return !nouns.length || nouns.some((m) => /:e/.test(m)) ? null : nouns.every((m) => /:f/.test(m)) ? "f" : nouns.every((m) => /:m/.test(m)) ? "m" : null;
    };

    // Le participe ou l'adjectif s'accorde-t-il déjà (genre ou nombre null : il ne compte pas) ?
    const c10Agrees = (t, gender, number) => morph(t).filter((m) => /:[AQ]/.test(m)).some((m) => (!gender || new RegExp(`:[${gender}e]:`).test(m)) && (!number || new RegExp(`:[mfe]:[${number}i]`).test(m)));

    // Identifiant technique collé (« /var », « /etc/nginx/site.conf », « srv-web-02.local ») qui commence
    // en k : indice après la suite de signes sans espace. Rien de collé : k.
    function c10Glued(tokens, k, end) {
        let j = k;
        while (j < end && tokens[j] && tokens[j + 1] && j + 1 < end && tokens[j + 1].start === tokens[j].end && (/^[/\\._:-]$/.test(tokens[j].text) || /^[/\\._:-]$/.test(tokens[j + 1].text))) {
            j++;
        }
        return j > k || (tokens[k] && /^[/\\]$/.test(tokens[k].text)) ? j + 1 : k;
    }

    // Groupe nominal complément qui commence en k et finit avant « end » : « le musée », « cette date »,
    // « vos meubles », « congés » (sans déterminant si « bare »), suivi d'un nom propre, d'un sigle ou
    // d'adjectifs. Indice après le groupe, ou -1.
    function c10Group(tokens, k, bare, end) {
        const date = c10DateEnd(tokens, k);
        if (date > k && date <= end) {
            return date;
        }
        const t = tokens[k];
        if (!t || t.punct || k >= end) {
            return -1;
        }
        let j = k;
        const det = ALL_DETS.has(t.lower) || QUANTITY_DETS.has(t.lower) || C10_NUMERAL.test(t.lower);
        if (det) {
            j++;
            if (tokens[j] && j < end && (C10_NUMERAL.test(tokens[j].lower) || tokens[j].lower === "quelques")) {
                j++;
            }
        } else if (!bare) {
            return -1;
        }
        while (j < end - 1 && j - k < 4 && tokens[j] && !tokens[j].punct && ((isPureAdjective(tokens[j]) && !noun(tokens[j], null)) || (C10_PRE_ADJECTIVES.test(tokens[j].lower) && has(tokens[j + 1], /:N/)))) {
            j++;
        }
        const head = tokens[j];
        // Sans déterminant, un nom propre ou un identifiant suffit (« de srv-web-02 », « de Villeurbanne »).
        const name = !det && head && !head.punct && (/^\p{Lu}/u.test(head.text) || /\d/.test(head.text)) && !has(head, /:V/);
        if (!head || head.punct || j >= end || !(has(head, /:N/) || isAcronym(head) || name || (det && /^\d+$/.test(head.text)))) {
            return -1;
        }
        j = c10Glued(tokens, j + 1, end);
        // « la salle Kilimandjaro », « le serveur srv-app02 », « la règle 42 ».
        while (j < end && tokens[j] && !tokens[j].punct && (/^\p{Lu}/u.test(tokens[j].text) || /\d/.test(tokens[j].text)) && !has(tokens[j], /:V/)) {
            j = c10Glued(tokens, j + 1, end);
        }
        while (j < end && tokens[j] && !tokens[j].punct && has(tokens[j], /:A/) && !c10FiniteOnly(tokens[j]) && !has(tokens[j], /:V[^/]*:(Ip|Iq|Is|If|K)/)) {
            j++;
        }
        return j;
    }

    // Fin d'une proposition relative qui commence en k (« qui mène à l'arrêt de bus », « qu'on m'a
    // facturées ») et s'arrête juste avant end : un seul verbe conjugué (avec son participe), puis
    // des compléments. Renvoie end, ou -1 si la relative ne s'y arrête pas exactement.
    function c10RelativeEnd(tokens, k, end) {
        const rel = tokens[k]?.lower;
        let j = k + 1;
        if (["que", "qu'", "dont", "où"].includes(rel)) {
            if (SUBJECTS.has(text10(tokens, j)) || (text10(tokens, j) === "l'" && text10(tokens, j + 1) === "on")) {
                j += text10(tokens, j) === "l'" ? 2 : 1;
            } else {
                j = c10Group(tokens, j, false, end);
                if (j < 0) {
                    return -1;
                }
            }
        } else if (rel !== "qui") {
            return -1;
        }
        while (j < end && OBJECT_PRONOUNS.has(text10(tokens, j))) {
            j++;
        }
        if (j >= end || !has(tokens[j], /:V[^/]*:(Ip|Iq|Is|If|K)/)) {
            return -1;
        }
        const aux = AVOIR_FORMS.has(text10(tokens, j)) || BE_FORMS.has(text10(tokens, j));
        j++;
        while (j < end && c10Adverb(tokens[j])) {
            j++;
        }
        if (aux && j < end && isParticiple(tokens[j])) {
            j++;
        }
        for (let guard = 0; j < end && guard < 8; guard++) {
            const t = tokens[j];
            if (t.punct) {
                return -1;
            }
            const date = c10DateEnd(tokens, j);
            const group = date > j ? date : C10_PREPS.has(t.lower) ? c10Group(tokens, j + 1, true, end) : c10Group(tokens, j, false, end);
            if (group > j && group <= end) {
                j = group;
            } else if (c10Adverb(t) || (isAdverb(t) && !has(t, /:[NVA]/)) || isTimeComplement(tokens, j) || /^\d+$/.test(t.text)) {
                j++;
            } else {
                return -1;
            }
        }
        return j === end ? end : -1;
    }

    const text10 = (tokens, k) => tokens[k]?.lower ?? "";

    // Sujet nominal du verbe placé en v : le groupe qui ouvre la proposition (début de phrase, après une
    // virgule, « que », « mais »…) et arrive au verbe en ne passant que par ses compléments (« de congés »,
    // « au musée », « du 22 au 31 décembre », « prévue le 18 décembre », « déjà effectuée », « ne »,
    // « qui mène à l'arrêt de bus », une incise entre virgules « , qu'on m'a facturées, »).
    // Rien d'incertain : ni coordination, ni nom collectif, ni relative à plusieurs verbes.
    // « anyNumber » : le nom peut ne pas s'accorder avec son déterminant (« mes responsabilité »).
    // Renvoie { gender ("m", "f" ou null), number, head, s0, opener } ou null.
    function c10Subject(tokens, v, anyNumber = false, scanFrom = v) {
        // Incise juste avant le verbe : « Les plaquettes avant, qu'on m'a facturées, avaient été changées ».
        if (scanFrom === v && tokens[v - 1]?.text === "," && v >= 3) {
            let o = v - 2;
            while (o > 0 && v - o < 16 && !tokens[o].punct) {
                o--;
            }
            const inner = tokens[o + 1];
            const participleAside = inner && isParticiple(inner) && !c10FiniteOnly(inner) && !tokens.slice(o + 2, v - 1).some((t) => c10FiniteOnly(t) || SUBJECTS.has(t.lower) || ["et", "ou", "qui", "que", "qu'"].includes(t.lower));
            if (o > 0 && tokens[o].text === "," && inner && (["qui", "que", "qu'", "dont", "où"].includes(inner.lower) ? c10RelativeEnd(tokens, o + 1, v - 1) === v - 1 : participleAside)) {
                return c10Subject(tokens, o, anyNumber);
            }
            return null;
        }
        let b = scanFrom - 1;
        // « / » et « \ » appartiennent à un identifiant (« la partition /var »), pas une limite.
        while (b >= 0 && (!tokens[b].punct || /^[/\\]$/.test(tokens[b].text)) && !C10P_OPENERS.has(tokens[b].lower)) {
            b--;
        }
        const opener = b >= 0 ? tokens[b] : null;
        // Le groupe après « que » n'est pas sujet (« La voiture que j'ai achetée est… ») : on essaie le groupe d'avant.
        const retry = () => (opener && ["que", "qu'"].includes(opener.lower) && scanFrom === v ? c10Subject(tokens, v, anyNumber, b) : null);
        // « le mur et la porte » : deux groupes coordonnés.
        if (opener && ["et", "ou", "ni"].includes(opener.lower) && b > 0 && !tokens[b - 1].punct && (has(tokens[b - 1], /:[NAQM]/) || isAcronym(tokens[b - 1]) || /^\p{Lu}|\d/u.test(tokens[b - 1].text))) {
            return null;
        }
        const s0 = b + 1;
        const first = tokens[s0];
        if (!first || s0 >= v - 1) {
            return retry();
        }
        const plural = DET_PLUR.has(first.lower) || QUANTITY_DETS.has(first.lower) || (C10_NUMERAL.test(first.lower) && first.lower !== "1");
        const number = plural ? "p" : DET_SING.has(first.lower) ? "s" : null;
        if (!number) {
            return retry();
        }
        let j = s0 + 1;
        if (number === "p" && tokens[j] && (C10_NUMERAL.test(tokens[j].lower) || tokens[j].lower === "quelques")) {
            j++;
        }
        while (j < v - 1 && j - s0 < 4 && !tokens[j].punct && ((isPureAdjective(tokens[j]) && !noun(tokens[j], null)) || (C10_PRE_ADJECTIVES.test(tokens[j].lower) && has(tokens[j + 1], /:N/)))) {
            j++;
        }
        const head = tokens[j];
        if (!head || head.punct || j >= v) {
            return retry();
        }
        const numberRe = anyNumber ? /:N/ : number === "s" ? /:N[^/]*:[si]/ : /:N[^/]*:[pi]/;
        if (!(has(head, numberRe) || isAcronym(head)) || (/^\p{Lu}/u.test(head.text) && has(head, /:M/)) || COLLECTIVE.has(head.lower) || COLLECTIVE.has(head.lower.replace(/s$/, ""))
            || TIME_NOUNS.has(head.lower) || TIME_NOUNS.has(head.lower.replace(/s$/, "")) || /^(?:plupart|sortes?|types?|genres?|espèces?|nombres?|paires?|ensemble)$/.test(head.lower)) {
            return retry();
        }
        let gender = isAcronym(head) ? null : c10NounGender(head);
        const detGender = ["la", "une", "cette", "ma", "ta", "sa"].includes(first.lower) ? "f" : ["le", "un", "ce", "cet"].includes(first.lower) ? "m" : null;
        if (gender && detGender && gender !== detGender) {
            return null;
        }
        gender = gender ?? detGender;
        const headIndex = j;
        j++;
        for (let guard = 0; j < v && guard < 16; guard++) {
            const t = tokens[j];
            // Relative qui va jusqu'au verbe : « la portion de trottoir qui mène à l'arrêt de bus est… ».
            if (["qui", "que", "qu'"].includes(t.lower) && c10RelativeEnd(tokens, j, v) === v) {
                j = v;
                break;
            }
            // « la salle Everest », « le serveur srv-app02 », « la règle 42 », « la partition /var ».
            if (j === headIndex + 1 && (/^\p{Lu}/u.test(t.text) || /\d/.test(t.text) || (/^[/\\]$/.test(t.text) && c10Glued(tokens, j, v) > j)) && !has(t, /:V/)) {
                j = Math.max(j + 1, c10Glued(tokens, j, v));
                continue;
            }
            if (t.punct || ["et", "ou", "ni", "qui", "que", "qu'", "dont", "où", "lequel", "laquelle", "lesquels", "lesquelles"].includes(t.lower)) {
                return retry();
            }
            // Pronoms entre le sujet et le verbe (« la sortie leur a été confirmée », « ne »).
            if (C10_CLITICS.has(t.lower) && tokens.slice(j, v).every((c) => C10_CLITICS.has(c.lower))) {
                j = v;
                break;
            }
            const date = c10DateEnd(tokens, j);
            if (date > j && date <= v) {
                j = date;
                continue;
            }
            if (C10_PREPS.has(t.lower)) {
                // « les plaquettes avant, » : préposition employée seule, comme adjectif.
                const end = j + 1 === v || tokens[j + 1]?.punct ? j + 1 : c10Group(tokens, j + 1, true, v);
                if (end < 0) {
                    return retry();
                }
                j = end;
                continue;
            }
            // Adjectif ou participe complément (« bloquante », « effectuée », « reçu après cette date »).
            if (has(t, /:[AQ]/) && !has(t, /:V[^/]*:(Ip|Iq|Is|If|K|Sp)/)) {
                j++;
                continue;
            }
            if (c10Adverb(t) || (isAdverb(t) && !has(t, /:[NVA]/))) {
                j++;
                continue;
            }
            return retry();
        }
        return j === v ? { gender, number, head: headIndex, s0, opener } : retry();
    }

    // Groupe « être » qui précède le participe placé en i : « est », « a bien été », « devront être »,
    // « ne pourrons pas être ». Renvoie { v (premier verbe conjugué), number } ou null.
    function c10EtreGroup(tokens, i) {
        let k = i - 1;
        while (k >= 0 && c10Adverb(tokens[k]) && i - k <= 4) {
            k--;
        }
        const t = tokens[k];
        if (!t || t.punct) {
            return null;
        }
        if (C10_ETRE[t.lower]) {
            return { v: k, number: C10_ETRE[t.lower] };
        }
        let k2 = k - 1;
        while (k2 >= 0 && c10Adverb(tokens[k2]) && k - k2 <= 3) {
            k2--;
        }
        const aux = tokens[k2];
        if (!aux || aux.punct) {
            return null;
        }
        if (t.lower === "été" && C10_AVOIR[aux.lower]) {
            return { v: k2, number: C10_AVOIR[aux.lower] };
        }
        // « n'a pas pu être terminé », « aurait dû être fait ».
        if (t.lower === "être" && ["pu", "dû", "voulu", "su"].includes(aux.lower)) {
            let k3 = k2 - 1;
            while (k3 >= 0 && c10Adverb(tokens[k3]) && k2 - k3 <= 3) {
                k3--;
            }
            return C10_AVOIR[text10(tokens, k3)] ? { v: k3, number: C10_AVOIR[text10(tokens, k3)] } : null;
        }
        if (t.lower === "être" && !has(aux, /:[NA]/)) {
            const entry = morph(aux).find((m) => /:V[^/]*:(Ip|Iq|If|K|Sp)/.test(m) && C10_MODALS.has(lemmaOf(m)));
            const person = entry ? /:([123])([sp])/.exec(entry) : null;
            if (person) {
                return { v: k2, number: person[2] === "p" ? "p" : person[1] === "3" ? "s" : null };
            }
        }
        return null;
    }

    // Pronom réfléchi juste avant le verbe placé en v (« elles se sont », « il ne s'en est pas »).
    const c10Reflexive = (tokens, v) => {
        let c = v - 1;
        while (c >= 0 && ["ne", "n'", "y", "en"].includes(tokens[c].lower)) {
            c--;
        }
        return c >= 0 && REFLEXIVES.has(tokens[c].lower);
    };

    // Pronom sujet juste avant le verbe placé en v (pronoms compléments sautés) : « elle », « ils ».
    const c10PronounSubject = (tokens, v) => {
        let c = v - 1;
        while (c >= 0 && C10_CLITICS.has(tokens[c].lower) && !["nous", "vous"].includes(tokens[c].lower)) {
            c--;
        }
        return { il: { gender: "m", number: "s" }, elle: { gender: "f", number: "s" }, ils: { gender: "m", number: "p" }, elles: { gender: "f", number: "p" } }[tokens[c]?.lower] ?? null;
    };

    // Quantité suivie de « de » en k : un complément direct (« beaucoup d'ennuis », « trop de travail »).
    const c10Quantity = (tokens, k) => ["beaucoup", "peu", "assez", "trop", "tant", "tellement", "plus", "moins", "énormément"].includes(text10(tokens, k)) && ["de", "d'"].includes(text10(tokens, k + 1));

    // Juste avant le verbe placé en v (« ne » sauté) : un nom pluriel, un nombre ou un sigle.
    const c10PluralEnd = (tokens, v) => {
        let c = v - 1;
        while (c >= 0 && ["ne", "n'"].includes(tokens[c].lower)) {
            c--;
        }
        const t = tokens[c];
        return !!t && !t.punct && ((has(t, /:N[^/]*:[pi]/) && !has(t, /:N[^/]*:s/) && !has(t, /:G:C/)) || /^\d+$/.test(t.text) || isAcronym(t));
    };

    // Formes accordées d'un participe (genre inconnu : masculin puis féminin).
    const c10Forms = (t, gender, number) => [...new Set((gender ? [gender] : ["m", "f"]).map((g) => inflectAdjective(t, g, number)).filter((f) => f && f !== t.lower))];

    // Antécédents possibles du « qui » placé en q : le nom juste avant (ou avant la virgule, l'adjectif),
    // et, dans « nom de nom », le premier nom. Chacun : { k, number, gender } (null si inconnu) ;
    // un nom propre compte comme singulier de genre inconnu.
    function c10QuiCandidates(tokens, q) {
        let a = text10(tokens, q - 1) === "," ? q - 2 : q - 1;
        if (tokens[a] && has(tokens[a], /:A/) && !has(tokens[a], /:N/) && has(tokens[a - 1], /:N/)) {
            a--;
        }
        const nounAt = (k) => {
            const t = tokens[k];
            if (!t || t.punct || /^\p{Lu}/u.test(t.text) || !has(t, /:N/) || has(t, /:G:C/)) {
                return /^\p{Lu}/u.test(t?.text ?? "") && k > 0 ? { k, number: "s", gender: null } : null;
            }
            const prev = text10(tokens, k - 1);
            const detK = ALL_DETS.has(prev) || ["aux", "au"].includes(prev) || C10_NUMERAL.test(prev) ? k - 1 : -1;
            const det = text10(tokens, detK);
            const number = DET_PLUR.has(det) || ["aux", "des"].includes(det) || C10_NUMERAL.test(det) ? "p" : DET_SING.has(det) || ["au", "du"].includes(det) ? "s"
                : has(t, /:N[^/]*:p/) && !has(t, /:N[^/]*:[si]/) ? "p" : has(t, /:N[^/]*:s/) && !has(t, /:N[^/]*:[pi]/) ? "s" : null;
            return { k, number, gender: detK >= 0 ? c10NounGender(t) : null, det: detK };
        };
        const candidates = [];
        const last = nounAt(a);
        if (!last) {
            return candidates;
        }
        candidates.push(last);
        const de = last.det >= 0 ? last.det : a;
        const link = ["de", "d'"].includes(text10(tokens, de - 1)) ? de - 1 : ["du", "des"].includes(text10(tokens, de)) ? de : -1;
        if (link > 0) {
            let h = link - 1;
            if (has(tokens[h], /:A/) && !has(tokens[h], /:N/) && has(tokens[h - 1], /:N/)) {
                h--;
            }
            candidates.push(nounAt(h) ?? { k: h, number: null, gender: null });
        }
        return candidates;
    }

    // Ce que Grammalecte laisse passer ou corrige mal sur les participes passés (série de travail 10).
    // Chaque règle ne parle que là où aucune autre règle d'Aria n'a parlé ; les vetos retirent des
    // fausses alertes de Grammalecte.
    function campagne10Participes(tokens, push, line) {
        if (!hasConj) {
            return;
        }
        const add = (token, end, fix, message, rule, detail = "accord") => {
            if (!outils.currentResults.some((r) => r.start < end && token.start < r.end)) {
                push(token, end, fix, message, rule, detail);
            }
        };
        const vetoes = outils.currentResults.vetoes ?? [];
        const text = (k) => tokens[k]?.lower ?? "";
        const sentenceStart = (k) => {
            let s = k;
            while (s > 0 && !/^[.!?]$/.test(tokens[s - 1].text)) {
                s--;
            }
            return s;
        };
        tokens.forEach((token, i) => {
            if (token.punct) {
                return;
            }
            const lower = token.lower;
            const next = tokens[i + 1];

            // P1. Participe après « être » (passif, attribut), sujet nominal éloigné : « ta demande de congés
            //     du 22 au 31 décembre a bien été validé » → validée ; « la sortie au musée prévue le
            //     18 décembre est maintenu » → maintenue ; « Les demandes reçues après cette date ne pourront
            //     pas être traité » → traitées. Épargne les pronominaux (« elles se sont parlé »), un sujet
            //     coordonné, une relative ou une incise dans le sujet, un verbe qui ne va pas avec le sujet.
            // P2. « sont », « seront », « ont été »… + participe au singulier, sujet introuvable : le participe
            //     se met au pluriel (« Les VLAN 10, 20 et 30 seront basculé » → basculés).
            // P3. Participes coordonnés qui partagent l'auxiliaire : « Elle avait été créée pour un test et
            //     jamais supprimé » → supprimée. Épargne un nouveau sujet (« et sa femme hospitalisée »), un
            //     complément direct après (« et brossé les dents »).
            // Pas une négation (« ne sont point naturelles »), « bien entendu », ni un nom suivi de son adjectif
            // (« sont partie prenante »).
            const locution = ((NEGATIONS.has(lower) || ["point", "entendu", "sûr"].includes(lower)) && (NEGATIONS.has(lower) || lower === "point" || text(i - 1) === "bien"))
                || (has(token, /:N/) && has(next, /:A/) && !has(next, /:[QW]/) && !c10Adverb(next));
            if (isParticiple(token) && /^\p{Ll}/u.test(token.text) && !has(token, /:[WD]/) && line[token.end] !== "-" && !locution) {
                const group = c10EtreGroup(tokens, i);
                if (group && group.number && !c10Reflexive(tokens, group.v)) {
                    const subject = c10Subject(tokens, group.v);
                    const pronoun = subject ? null : c10PronounSubject(tokens, group.v);
                    const agreement = subject && subject.number === group.number ? subject : pronoun && pronoun.number === group.number ? pronoun : null;
                    if (subject && agreement === subject && !c10Agrees(token, subject.gender, subject.number)) {
                        const forms = c10Forms(token, subject.gender, subject.number);
                        if (forms.length) {
                            add(token, token.end, forms, `${MESSAGES.attribut} « ${tokens.slice(subject.s0, subject.head + 1).map((t) => t.text).join(" ").replace(/' /g, "'")} » : « ${forms[0]} ».`, "accord_attribut");
                        }
                    } else if (!subject && !pronoun && group.number === "p" && !c10Agrees(token, null, "p") && morph(token).some((m) => /:Q[^/]*:[mf]:s/.test(m))
                        && c10PluralEnd(tokens, group.v)) {
                        const forms = c10Forms(token, null, "p");
                        if (forms.length) {
                            add(token, token.end, forms, `Le verbe est au pluriel : le participe aussi, « ${forms[0]} ».`, "ppas_pluriel");
                        }
                    }
                    if (agreement) {
                        let j = i + 1;
                        for (let steps = 0; tokens[j] && steps < 8 && !["et", "puis", "ou", "mais"].includes(tokens[j].lower); steps++, j++) {
                            const t = tokens[j];
                            if (t.punct || c10FiniteOnly(t) || has(t, /:Y/) || AVOIR_FORMS.has(t.lower) || BE_FORMS.has(t.lower) || SUBJECTS.has(t.lower) || ["qui", "que", "qu'", "dont", "où", "se", "s'"].includes(t.lower)) {
                                j = -1;
                                break;
                            }
                        }
                        let m = j > i && ["et", "puis", "ou", "mais"].includes(text(j)) ? j + 1 : -1;
                        while (m > 0 && c10Adverb(tokens[m])) {
                            m++;
                        }
                        const pp2 = m > 0 ? tokens[m] : null;
                        const after = pp2 ? tokens[m + 1] : null;
                        // Après le second participe : fin, préposition (pas « de », « du », qui peuvent ouvrir un
                        // complément direct : « et acheté du pain »), adverbe ou complément de temps.
                        if (pp2 && isParticiple(pp2) && /^\p{Ll}/u.test(pp2.text) && !has(pp2, /:[WGRD]/) && !c10FiniteOnly(pp2)
                            && (!after || after.punct || (PREPOSITIONS.has(after.lower) && !["de", "d'", "du", "des"].includes(after.lower)) || c10Adverb(after) || isTimeComplement(tokens, m + 1))
                            && !c10Agrees(pp2, agreement.gender, agreement.number)) {
                            const forms = c10Forms(pp2, agreement.gender, agreement.number);
                            if (forms.length) {
                                add(pp2, pp2.end, forms, `Ce participe partage l'auxiliaire et le sujet du précédent : « ${forms[0]} ».`, "ppas_coordonne");
                            }
                        }
                    }
                }
            }

            // P4. Pronominal, sujet nominal que la règle générale ne trouve pas (nombre, complément) :
            //     « Trois comptes d'utilisateurs se sont verrouillé ce matin » → verrouillés. Mêmes gardes
            //     que pour un sujet pronom : verbes à complément indirect (« se sont parlé »), complément
            //     direct après (« se sont lavé les mains »), « se sont rendu compte », « s'est fait couper ».
            if (isParticiple(token) && /^\p{Ll}/u.test(token.text)) {
                let k = i - 1;
                while (k >= 0 && (NEGATIONS.has(tokens[k].lower) || c10Adverb(tokens[k]))) {
                    k--;
                }
                const be = tokens[k];
                const number = be ? C10_ETRE[be.lower] : null;
                let r = k - 1;
                if (number && ["se", "s'"].includes(text(r))) {
                    let v = r;
                    if (["ne", "n'"].includes(text(v - 1))) {
                        v--;
                    }
                    const subject = c10Subject(tokens, v);
                    const entry = participleEntry(token);
                    const lemma = entry ? lemmaOf(entry) : "";
                    const vtyp = conj.getVtyp(lemma) || "";
                    const quiet = !next || (next.punct && !/[:«"“]/.test(next.text)) || PREPOSITIONS.has(next.lower) || (isAdverb(next) && !has(next, /:[ND]/)) || isTimeComplement(tokens, i + 1)
                        || (["tout", "toute", "tous", "toutes"].includes(next.lower) && /^seul/.test(text(i + 2)));
                    if (subject && subject.number === number && entry && quiet && (vtyp[5] === "p" || vtyp[3] === "t") && !INDIRECT_PRONOMINAL.has(lemma) && !OFTEN_INDIRECT.has(lemma)
                        && !c10Agrees(token, subject.gender, number)) {
                        const forms = c10Forms(token, subject.gender, number);
                        if (forms.length) {
                            add(token, token.end, forms, MESSAGES.accord, "ppas_pronominal");
                        }
                    }
                }
            }

            // P5. Sujet inversé après « où », « comment », « quand », « ainsi » : « Où est rangé la clé ? »
            //     → rangée. Le groupe qui suit le participe est le sujet ; il doit aller avec le verbe et ne
            //     pas être coordonné (« où sont rangés la clé et le badge ») ni un complément de temps.
            if (["où", "ou", "comment", "quand", "ainsi"].includes(lower) && next && C10_ETRE[next.lower] && tokens[i + 2] && isParticiple(tokens[i + 2]) && /^\p{Ll}/u.test(tokens[i + 2].text)
                && (lower !== "ou" || outils.currentResults.some((r) => r.start === token.start && /_ou_ou$/.test(r.rule)))) {
                const pp = tokens[i + 2];
                const det = tokens[i + 3];
                const end = det && (DET_SING.has(det.lower) || DET_PLUR.has(det.lower)) ? c10Group(tokens, i + 3, false, tokens.length) : -1;
                let head = end - 1;
                while (head > i + 3 && !has(tokens[head], /:N/)) {
                    head--;
                }
                const number = DET_PLUR.has(det?.lower) ? "p" : "s";
                if (end > 0 && head > i + 3 && number === C10_ETRE[next.lower] && !["et", "ou", "ni"].includes(text(end)) && !isTimeComplement(tokens, i + 3)
                    && !COLLECTIVE.has(tokens[head].lower) && !COLLECTIVE.has(tokens[head].lower.replace(/s$/, ""))) {
                    const gender = c10NounGender(tokens[head]) ?? (["la", "une", "cette", "ma", "ta", "sa"].includes(det.lower) ? "f" : ["le", "un", "ce", "cet"].includes(det.lower) ? "m" : null);
                    if (gender && !c10Agrees(pp, gender, number)) {
                        const forms = c10Forms(pp, gender, number);
                        if (forms.length) {
                            add(pp, pp.end, forms, `${MESSAGES.attribut} placé après lui, « ${tokens.slice(i + 3, head + 1).map((t) => t.text).join(" ").replace(/' /g, "'")} » : « ${forms[0]} ».`, "accord_attribut");
                        }
                    }
                }
            }

            // P6. « les » + avoir + participe en -is (« mis », « pris », « remis ») : il ne change qu'au
            //     féminin, Grammalecte ne dit rien. « Sur les dix imprimantes… Je les ai mis de côté » → mises.
            //     Seulement si tous les noms pluriels de la phrase et de la précédente sont féminins ;
            //     épargne « mis au courant », « mis en copie » (des personnes) et un infinitif après.
            if (lower === "les" && next && AVOIR_FORMS.has(next.lower)) {
                let p = i + 2;
                while (tokens[p] && c10Adverb(tokens[p])) {
                    p++;
                }
                const pp = tokens[p];
                const after = tokens[p + 1];
                const entry = pp ? morph(pp).find((m) => /:Q[^/]*:m:i/.test(m)) : null;
                const lemma = entry ? lemmaOf(entry) : "";
                if (entry && !morph(pp).some((m) => /:Q[^/]*:[mf]:[sp]/.test(m)) && /^.{3}t/.test(conj.getVtyp(lemma) || "") && !NO_QUE_AGREEMENT.has(lemma)
                    && !(after && (has(after, /:Y/) || (["à", "de", "d'"].includes(after.lower) && has(tokens[p + 2], /:Y/))))
                    && !(["au", "en"].includes(after?.lower) && ["courant", "garde", "relation", "contact", "copie", "cause", "examen", "demeure", "confiance", "scène"].includes(text(p + 2)))) {
                    let from = sentenceStart(i);
                    from = from > 1 ? sentenceStart(from - 1) : from;
                    const genders = new Set();
                    for (let b = from; b < i; b++) {
                        const t = tokens[b];
                        if (t.punct || (/^\p{Lu}/u.test(t.text) && b > from)) {
                            continue;
                        }
                        if (has(t, /:N[^/]*:[pi]/) && !has(t, /:N[^/]*:s/)) {
                            genders.add(c10NounGender(t) ?? "?");
                        }
                    }
                    if (genders.size === 1 && genders.has("f")) {
                        const form = inflectAdjective(pp, "f", "p");
                        if (form && form !== pp.lower) {
                            add(pp, pp.end, form, `« les », placé avant avoir, reprend un nom féminin pluriel : « ${form} ».`, "ppas_cod_avant");
                        }
                    }
                }
            }

            // P7. Avoir + participe accordé sans complément direct placé avant : « mes responsabilités ont
            //     beaucoup évoluées » → évolué. Le sujet ouvre la proposition et rien ne peut être un
            //     complément direct placé avant : ni pronom (« elles les ont vues », « il m'a invitée »),
            //     ni « que » relatif (« les photos que mes parents ont prises »), ni « quel », « combien ».
            if (!has(token, /:[NWGRD]/) && /^\p{Ll}/u.test(token.text) && line[token.end] !== "-") {
                const qEntries = morph(token).filter((m) => /:Q/.test(m));
                let base = null;
                if (qEntries.length) {
                    if (qEntries.every((m) => /:f|:[mfe]:p/.test(m)) && !qEntries.some((m) => /:m:[si]/.test(m))) {
                        base = conj.getConj(lemmaOf(qEntries[0]), ":Q", ":m:s") || null;
                    }
                } else if (has(token, /:A[^/]*:(?:f|[mfe]:p)/) && !has(token, /:A[^/]*:m:[si]/)) {
                    const candidate = lower.replace(/(?:es|e|s)$/, "");
                    if (morph({ text: candidate, lower: candidate, punct: false }).some((m) => /:Q[^/]*:(?:m:s|e:i)/.test(m))) {
                        base = candidate;
                    }
                }
                let k = i - 1;
                while (k >= 0 && i - k <= 3 && (c10Adverb(tokens[k]) || ["tous", "toutes"].includes(tokens[k].lower))) {
                    k--;
                }
                if (base && base !== lower && k > 0 && AVOIR_FORMS.has(tokens[k].lower) && tokens[k].lower !== "eut") {
                    let c = k - 1;
                    while (c >= 0 && ["ne", "n'", "y", "lui", "leur"].includes(tokens[c].lower)) {
                        c--;
                    }
                    const s = sentenceStart(i);
                    const asked = tokens.slice(s, k).some((t) => /^(?:quel|quelle|quels|quelles|combien|lequel|laquelle|lesquels|lesquelles)$/.test(t.lower)) || ["que", "qu'"].includes(text(s));
                    const relative = tokens.slice(s, c).some((t, n) => ["que", "qu'"].includes(t.lower) && !c10FiniteOnly(tokens[s + n - 1]));
                    const before = relative || c10Adverb(tokens[c]) || isAdverb(tokens[c]) ? null : tokens[c];
                    const opensClause = (b) => b < 0 || tokens[b].punct || C10P_OPENERS.has(tokens[b].lower);
                    let ok = false;
                    const PERSON = { je: ":1s", "j'": ":1s", tu: ":2s", il: ":3s", elle: ":3s", on: ":3s", nous: ":1p", vous: ":2p", ils: ":3p", elles: ":3p" };
                    if (before && PERSON[before.lower]) {
                        ok = opensClause(c - 1) && has(tokens[k], new RegExp(PERSON[before.lower])) && !(["que", "qu'"].includes(text(c - 1)) && !c10FiniteOnly(tokens[c - 2]));
                    } else if (before && !C10_CLITICS.has(before.lower) && !OBJECT_PRONOUNS.has(before.lower)) {
                        const subject = c10Subject(tokens, c + 1, true);
                        ok = !!subject && !(["que", "qu'"].includes(subject.opener?.lower) && !c10FiniteOnly(tokens[tokens.indexOf(subject.opener) - 1]));
                    }
                    if (ok && !asked) {
                        add(token, token.end, base, `Avec avoir, sans complément direct placé avant, le participe reste invariable : « ${base} ».`, "ppas_avoir_invariable");
                    }
                }
            }

            // P8. Relative « que » + avoir, antécédent que les règles d'avant ne reconnaissent pas : nombre
            //     (« Les deux commutateurs que nous avions installé » → installés), « aux », « des »,
            //     adjectif après le nom (« aux conditions générales que j'ai signé le 4 septembre » →
            //     signées). Épargne : « que » complétive (« l'idée que », « prévenu les enfants que »),
            //     complément du nom (« la liste des courses que »), durée (« les heures que j'ai dormi »),
            //     complément direct ou infinitif après le participe.
            if (["que", "qu'"].includes(lower) && i >= 2) {
                let n = i - 1;
                if (has(tokens[n], /:A/) && !has(tokens[n], /:V[^/]*:(Ip|Iq|Is|If|K)/) && has(tokens[n - 1], /:N/) && !tokens[n - 1].punct) {
                    n--;
                }
                const antecedent = tokens[n];
                let d = n - 1;
                while (d > 0 && n - d <= 3 && ((isPureAdjective(tokens[d]) && !noun(tokens[d], null)) || C10_PRE_ADJECTIVES.test(text(d)))) {
                    d--;
                }
                const numeral = C10_NUMERAL.test(text(d)) && text(d) !== "1";
                if (numeral && (DET_PLUR.has(text(d - 1)) || ["aux", "des"].includes(text(d - 1)))) {
                    d--;
                }
                const det = text(d);
                const number = DET_PLUR.has(det) || ["aux", "des"].includes(det) || numeral ? "p" : DET_SING.has(det) || ["au", "du"].includes(det) ? "s" : null;
                const gender = antecedent ? c10NounGender(antecedent) : null;
                const special = !antecedent || !number || !gender || antecedent.punct || /^\p{Lu}/u.test(antecedent.text) || isAcronym(antecedent) || COMPLETIVE_NOUNS.has(antecedent.lower)
                    || COLLECTIVE.has(antecedent.lower) || TIME_NOUNS.has(antecedent.lower) || TIME_NOUNS.has(antecedent.lower.replace(/s$/, "")) || !has(antecedent, number === "p" ? /:N[^/]*:[pi]/ : /:N[^/]*:[si]/)
                    || (["des", "du"].includes(det) && has(tokens[d - 1], /:N/)) || ["de", "d'"].includes(text(d - 1))
                    || (d > 0 && morph(tokens[d - 1]).some((m) => /:V/.test(m) && (SAY_THINK.has(lemmaOf(m)) || ["prévenir", "informer", "avertir", "convaincre", "persuader", "rappeler", "répondre", "expliquer", "montrer", "prouver", "demander", "confirmer"].includes(lemmaOf(m)))))
                    || (text(d - 1) === "à" && has(tokens[d - 2], /:V/)) || /\b(?:c['’]est|c['’]était|ce\s+sont)\b/i.test(line.slice(0, token.start));
                if (!special) {
                    let j = i + 1;
                    if (SUBJECTS.has(text(j)) && !["ça", "cela"].includes(text(j))) {
                        j++;
                    } else if (text(j) === "l'" && text(j + 1) === "on") {
                        j += 2;
                    } else {
                        j = c10Group(tokens, j, false, tokens.length);
                    }
                    while (j > 0 && ["ne", "n'", "me", "m'", "te", "t'", "nous", "vous", "lui", "leur"].includes(text(j))) {
                        j++;
                    }
                    let p = j + 1;
                    while (j > 0 && tokens[p] && c10Adverb(tokens[p])) {
                        p++;
                    }
                    const pp = j > 0 && AVOIR_FORMS.has(text(j)) ? tokens[p] : null;
                    const entry = pp && isParticiple(pp) ? participleEntry(pp) : null;
                    const lemma = entry ? lemmaOf(entry) : "";
                    const after = pp ? tokens[p + 1] : null;
                    const free = !after || after.punct || isTimeComplement(tokens, p + 1) || (c10Adverb(after) && !c10Quantity(tokens, p + 1)) || ["en", "par", "pour", "avec", "dans", "sur", "chez", "depuis", "lors", "pendant", "hier", "ensemble"].includes(after.lower);
                    if (entry && free && /^.{3}t/.test(conj.getVtyp(lemma) || "") && !NO_QUE_AGREEMENT.has(lemma) && morph(pp).every((m) => !/:Q/.test(m) || /:Q[^/]*:m:s/.test(m))
                        && !c10Agrees(pp, gender, number)) {
                        const form = qForm(lemma, gender, number);
                        if (form && form !== pp.lower) {
                            add(pp, pp.end, form, `${MESSAGES.relative} « ${tokens.slice(d, n + 1).map((t) => t.text).join(" ").replace(/' /g, "'")} »).`, "ppas_relative");
                        }
                    }
                }
            }

            // P9. Relative « qui » + être : le participe s'accorde avec l'antécédent (« Les journaux d'audit,
            //     qui n'étaient plus purgé depuis octobre » → purgés). Antécédent : le nom juste avant, ou le
            //     premier nom de « nom de nom », celui dont le nombre va avec le verbe ; un seul possible.
            // V1. « les fauteuils, qui devait être livrés » : verbe au singulier, antécédent au pluriel et
            //     participe accordé avec lui ; c'est le verbe qui est faux (Grammalecte proposait « livré »).
            if (isParticiple(token) && /^\p{Ll}/u.test(token.text) && !has(token, /:[WD]/)) {
                const group = c10EtreGroup(tokens, i);
                let q = group ? group.v - 1 : -1;
                while (q > 0 && ["ne", "n'", "y", "en", "lui", "leur"].includes(text(q))) {
                    q--;
                }
                if (group && group.number && text(q) === "qui" && q >= 2 && !c10Reflexive(tokens, group.v)) {
                    const number = group.number;
                    const candidates = c10QuiCandidates(tokens, q);
                    const matching = candidates.filter((c) => c.number === number || c.number === null);
                    const target = matching.length === 1 && candidates.every((c) => c.number !== null) ? matching[0] : null;
                    const head = target ? tokens[target.k] : null;
                    if (target && target.gender && head && !COLLECTIVE.has(head.lower) && !COLLECTIVE.has(head.lower.replace(/s$/, "")) && !isAcronym(head)
                        && !c10Agrees(token, target.gender, number)) {
                        const forms = c10Forms(token, target.gender, number);
                        if (forms.length) {
                            add(token, token.end, forms, `Le participe s'accorde avec l'antécédent de « qui », « ${head.text} » : « ${forms[0]} ».`, "accord_attribut");
                        }
                    }
                    if (number === "s" && candidates.length && candidates.every((c) => c.number === "p") && candidates.some((c) => c.gender && c10Agrees(token, c.gender, "p"))) {
                        vetoes.push({ start: token.start, end: token.end, rule: /ppas_être_accord_sing/ });
                    }
                }
            }

            // P10. Participe suivi de son complément d'agent, juste après un nom pluriel : « les petits trous
            //      laissé par mes cadres » → laissés. Seulement un groupe simple (déterminant pluriel ou nombre,
            //      adjectifs, nom) qui n'est pas lui-même complément d'un autre nom (« la liste des fichiers
            //      créé par » : le participe peut porter sur « liste »).
            if (next?.lower === "par" && isParticiple(token) && /^\p{Ll}/u.test(token.text) && !c10FiniteOnly(token) && morph(token).filter((m) => /:Q/.test(m)).every((m) => /:[mf]:s/.test(m))
                && i >= 2 && has(tokens[i - 1], /:N[^/]*:p/) && !has(tokens[i - 1], /:N[^/]*:[si]/) && !has(tokens[i - 1], /:V[^/]*:(Ip|Iq|Is|If|K)/)) {
                let d = i - 2;
                while (d > 0 && i - d <= 4 && ((isPureAdjective(tokens[d]) && !noun(tokens[d], null) && !has(tokens[d], /:Q/)) || C10_PRE_ADJECTIVES.test(text(d)))) {
                    d--;
                }
                const numeral = C10_NUMERAL.test(text(d)) && text(d) !== "1";
                if (numeral && DET_PLUR.has(text(d - 1))) {
                    d--;
                }
                const gender = c10NounGender(tokens[i - 1]);
                if ((DET_PLUR.has(text(d)) || numeral) && gender && !["de", "d'", "du", "des"].includes(text(d - 1)) && !(text(d) === "des" && has(tokens[d - 1], /:N/))) {
                    const form = inflectAdjective(token, gender, "p");
                    if (form && form !== lower) {
                        add(token, token.end, form, `Le participe se rapporte à « ${tokens[i - 1].text} » : « ${form} ».`, "ppas_pluriel");
                    }
                }
            }

            // P11. « nous » complément direct placé avant avoir : « Le bailleur nous a informé » → informés.
            //      Seulement avec un verbe qui n'a pas de complément indirect (« il nous a parlé », « il nous
            //      a dit »), « nous » non sujet (« nous avons »), et sans infinitif après (« il nous a fait venir »).
            // Le sujet est juste avant « nous » : nom, pronom (« Le bailleur nous a », « qui nous a »).
            const subjectBefore = i > 0 && !tokens[i - 1].punct && ((has(tokens[i - 1], /:N/) && !has(tokens[i - 1], /:G/)) || ["il", "elle", "on", "ils", "elles", "qui", "cela", "ça"].includes(text(i - 1)));
            if (lower === "nous" && C10_AVOIR[text(i + 1)] && subjectBefore) {
                let p = i + 2;
                while (tokens[p] && c10Adverb(tokens[p])) {
                    p++;
                }
                const pp = tokens[p];
                const entry = pp && isParticiple(pp) ? participleEntry(pp) : null;
                const lemma = entry ? lemmaOf(entry) : "";
                const vtyp = conj.getVtyp(lemma) || "";
                const after = tokens[p + 1];
                if (entry && vtyp[3] === "t" && vtyp[4] !== "n" && !NO_QUE_AGREEMENT.has(lemma) && morph(pp).every((m) => !/:Q/.test(m) || /:Q[^/]*:m:s/.test(m))
                    && (!after || after.punct || ["que", "qu'"].includes(after.lower) || (c10Adverb(after) && !c10Quantity(tokens, p + 1)) || isTimeComplement(tokens, p + 1)
                        || (PREPOSITIONS.has(after.lower) && !["de", "d'", "du", "des"].includes(after.lower) && !has(tokens[p + 2], /:Y/)))) {
                    const forms = c10Forms(pp, null, "p");
                    if (forms.length) {
                        add(pp, pp.end, forms, `« nous », complément direct placé avant avoir, commande l'accord : « ${forms[0]} ».`, "ppas_cod_avant");
                    }
                }
            }

            // Vetos sur Grammalecte.
            // V2. « Les chaleurs qu'il a fait » : « faire » impersonnel (le temps qu'il fait), invariable.
            if (["que", "qu'"].includes(lower) && C10_WEATHER.has(text(i - 1)) && text(i + 1) === "il" && AVOIR_FORMS.has(text(i + 2))) {
                let p = i + 3;
                while (tokens[p] && c10Adverb(tokens[p])) {
                    p++;
                }
                if (text(p) === "fait") {
                    vetoes.push({ start: tokens[p].start, end: tokens[p].end });
                }
            }
            // V3. « la sortie au musée prévue le 18 décembre » : le participe s'accorde avec le premier nom ;
            //     après « à », « au », « en », « pour »…, le second nom n'est qu'un complément. Grammalecte
            //     proposait « prévu » (accord avec « musée »). Pas après « de » (« un kilo de pommes pourries »).
            if (isParticiple(token) && /^\p{Ll}/u.test(token.text) && i >= 4 && has(tokens[i - 1], /:N/) && !tokens[i - 1].punct) {
                let pr = i - 2;
                if (["le", "la", "l'", "les", "un", "une"].includes(text(pr))) {
                    pr--;
                }
                const n1 = tokens[pr - 1];
                const det1 = text(pr - 2);
                const number1 = DET_PLUR.has(det1) ? "p" : DET_SING.has(det1) ? "s" : null;
                const gender1 = n1 ? c10NounGender(n1) : null;
                const gender2 = c10NounGender(tokens[i - 1]);
                if (["à", "au", "aux", "en", "pour", "sur", "chez", "contre", "sans"].includes(text(pr)) && n1 && !n1.punct && has(n1, /:N/) && number1 && gender1 && gender2
                    && c10Agrees(token, gender1, number1) && !c10Agrees(token, gender2, null)) {
                    vetoes.push({ start: token.start, end: token.end, rule: /gn_/ });
                }
            }
            // V4. « Les quelques remarques que vous m'avez faites » : le complément direct est « que »
            //     (les remarques), « m' » est indirect ; le participe accordé avec le nom est juste.
            //     Pas pour les verbes qui n'accordent pas avec « que » (« les heures que j'ai dormi »).
            //     Aussi entre virgules (« Les plaquettes, qu'on m'a facturées 95 euros, »).
            const nq = text(i - 1) === "," ? i - 2 : i - 1;
            if (["que", "qu'"].includes(lower) && nq >= 1 && has(tokens[nq], /:N/) && !COMPLETIVE_NOUNS.has(tokens[nq].lower) && !TIME_NOUNS.has(tokens[nq].lower.replace(/s$/, ""))) {
                let d = nq - 1;
                if (["quelques", "autres"].includes(text(d)) || C10_NUMERAL.test(text(d)) || (isPureAdjective(tokens[d]) && !noun(tokens[d], null))) {
                    d--;
                }
                const det = text(d);
                const number = DET_PLUR.has(det) || det === "quelques" ? "p" : DET_SING.has(det) ? "s" : null;
                // Genres possibles du nom (« livre » est masculin et féminin) : un veto ne demande qu'un accord possible.
                const gender = [...new Set(morph(tokens[nq]).filter((m) => /:N/.test(m)).map((m) => /:([mfe]):/.exec(m)?.[1]).filter(Boolean))].join("").replace("e", "mf");
                let j = i + 1;
                if (SUBJECTS.has(text(j))) {
                    j++;
                }
                let clitic = false;
                while (tokens[j] && ["me", "m'", "te", "t'", "nous", "vous", "lui", "leur", "ne", "n'"].includes(text(j))) {
                    clitic ||= !["ne", "n'"].includes(text(j));
                    j++;
                }
                let p = j + 1;
                while (tokens[p] && c10Adverb(tokens[p])) {
                    p++;
                }
                const pp = tokens[p];
                const entry = pp ? participleEntry(pp) : null;
                const sayVerb = d > 0 && morph(tokens[d - 1]).some((m) => /:V/.test(m) && SAY_THINK.has(lemmaOf(m)));
                if (number && gender && clitic && AVOIR_FORMS.has(text(j)) && entry && !C10_NO_QUE.has(lemmaOf(entry)) && !sayVerb && !has(tokens[p + 1], /:Y/) && !["que", "qu'"].includes(text(p + 1))
                    && morph(pp).some((m) => /:Q/.test(m) && new RegExp(`:[${gender}]:${number}`).test(m))) {
                    vetoes.push({ start: pp.start, end: pp.end });
                }
            }
            // V5. « les données était cohérentes » : le sujet pluriel ouvre la proposition et l'attribut
            //     s'accorde avec lui ; c'est le verbe qui est faux, pas l'attribut (Grammalecte proposait
            //     « cohérente »).
            if (C10_ETRE[lower] === "s") {
                const subject = c10Subject(tokens, i);
                let a = i + 1;
                while (tokens[a] && c10Adverb(tokens[a])) {
                    a++;
                }
                if (subject && subject.number === "p" && tokens[a] && has(tokens[a], /:[AQ]/) && c10Agrees(tokens[a], subject.gender, "p")) {
                    vetoes.push({ start: tokens[a].start, end: tokens[a].end, rule: /ppas_être_accord_sing/ });
                }
            }
        });
    }

    // --- Campagne 11 (15/12/2026) : participes passés, tour 2 ---
    // Le tour 1 reconnaissait le sujet ou l'antécédent dans des tournures précises (« nom de nom »,
    // adjectif après le nom, « que » collé au nom). Ici, un seul analyseur de groupe nominal
    // (c11ppGroup) lit n'importe quel groupe : déterminant (« aucune », « nul » compris), adjectifs
    // placés avant le nom (« la double authentification »), nom, nom propre ou numéro collé
    // (« fichiers Excel », « facture n° 2026-118 »), adjectifs et participes, compléments en chaîne
    // (« de garde de ma fille », « à musique », « en état »), dates. Il rend le nom noyau et les noms
    // compléments, avec leur genre (dictionnaire, sinon déterminant) et leur nombre. Les règles s'en
    // servent pour trouver, par la structure de la phrase et quel que soit le verbe, le sujet (incises
    // entre virgules, pronoms compléments et adverbes sautés), l'antécédent de « que » et le nom auquel
    // se rapporte un participe.
    const C11PP_DETS = {
        le: ["s", "m"], la: ["s", "f"], "l'": ["s", null], un: ["s", "m"], une: ["s", "f"], ce: ["s", "m"], cet: ["s", "m"], cette: ["s", "f"],
        mon: ["s", null], ton: ["s", null], son: ["s", null], ma: ["s", "f"], ta: ["s", "f"], sa: ["s", "f"], notre: ["s", null], votre: ["s", null],
        leur: ["s", null], chaque: ["s", null], aucun: ["s", "m"], aucune: ["s", "f"], nul: ["s", "m"], nulle: ["s", "f"], au: ["s", "m"], du: ["s", "m"],
        les: ["p", null], des: ["p", null], ces: ["p", null], mes: ["p", null], tes: ["p", null], ses: ["p", null], nos: ["p", null], vos: ["p", null],
        leurs: ["p", null], aux: ["p", null], plusieurs: ["p", null], quelques: ["p", null], certains: ["p", "m"], certaines: ["p", "f"],
        différents: ["p", "m"], différentes: ["p", "f"], divers: ["p", "m"], diverses: ["p", "f"],
    };

    // Prépositions qui rattachent un complément au nom (« les frais de garde », « la sortie au musée »).
    const C11PP_LINKS = new Set(["de", "d'", "du", "des", "à", "au", "aux", "en", "pour", "sur", "sous", "dans", "avec", "sans", "chez", "contre", "entre", "vers", "par", "après", "avant", "depuis", "pendant", "auprès", "dès"]);

    // Noms de locutions prépositives (« au sujet de », « à l'issue de », « en raison de ») : jamais l'antécédent.
    const C11PP_LOCUTION_NOUNS = new Set(["sujet", "cours", "titre", "lieu", "moyen", "niveau", "regard", "égard", "issue", "suite", "cause", "raison", "vue", "dépit", "cas", "matière", "propos", "profit", "sein", "terme", "fin", "milieu", "bout", "nom", "faveur", "début", "base", "attente", "défaut", "instar", "intention", "occasion", "place", "part", "travers", "compte", "charge", "hauteur", "lumière", "mesure", "insu", "encontre"]);

    // Noms collectifs ou de sorte : suivis d'un complément en « de », l'accord peut se faire avec lui
    // (« une partie des élèves sont partis », « la majorité du comité était opposé ») ; seuls, ou avec un
    // complément de même genre et nombre, ils sont le noyau (« L'équipe a été félicitée », « une part de
    // responsabilité me serait imputée »).
    const C11PP_COLLECTIVE = new Set([...COLLECTIVE, "part", "sorte", "type", "genre", "espèce", "paire", "lot", "nombre", "ensemble", "plupart"]);

    // Noms que le dictionnaire donne pour épicènes alors qu'un genre l'emporte de loin (« les sommes versées »).
    const C11PP_USUAL_GENDER = { somme: "f", sommes: "f" };

    // Mots qui ouvrent une proposition, en plus de C10P_OPENERS (« j'ai mesuré combien la rigueur… »).
    // Pas « comme », qui introduit aussi une comparaison (« conçu comme une prison »).
    const C11PP_OPENERS = new Set([...C10P_OPENERS, "combien", "pourquoi", "comment"]);

    const C11PP_FINITE = /:V[^/]*:(Ip|Iq|Is|If|K|Sp|Sq)/;

    // Participes qui sont aussi des noms employés sans déterminant après avoir (« avoir vue sur », « avoir
    // prise sur », « avoir partie liée ») : jamais corrigés après avoir.
    const C11PP_AVOIR_NOUNS = new Set(["vue", "vues", "prise", "prises", "partie", "parties", "mise", "mises"]);

    // Verbes à attribut du complément direct (« il nous a nommés les responsables ») : le groupe qui suit
    // n'est pas forcément leur complément direct.
    const C11PP_ATTRIBUTIVE = new Set(["nommer", "élire", "appeler", "surnommer", "baptiser", "proclamer", "désigner", "déclarer", "sacrer", "couronner", "rendre", "faire", "croire", "juger", "trouver", "considérer", "choisir", "prendre", "traiter", "laisser", "voir", "imaginer", "estimer", "reconnaître"]);

    // « se rendre », « s'imposer », « se poser » suivis d'un lieu : « se » est complément direct
    // (« elle s'est rendue à Paris », « elles se sont imposées à tous »).
    const C11PP_PLACE_REFLEXIVE = new Set(["rendre", "imposer", "poser"]);

    // Participes employés comme prépositions en tête (« Vu la situation », « Passé minuit », « Excepté
    // les enfants ») : invariables.
    const C11PP_PREPOSITION_PARTICIPLES = new Set(["vu", "passé", "excepté", "compris", "attendu", "supposé", "étant", "ôté", "approuvé", "lu", "entendu", "donné", "fait", "comparé", "rapporté"]);

    // Adverbe pur (« pourtant », « cependant », « bénévolement ») : il peut séparer l'auxiliaire du participe.
    const c11ppAdverb = (t) => c10Adverb(t) || (!!t && !t.punct && isAdverb(t) && !has(t, /:[NAVGQ]/) && !OBJECT_PRONOUNS.has(t.lower) && !/^\p{Lu}/u.test(t.text));

    const c11ppText = (tokens, k) => tokens[k]?.lower ?? "";

    // Verbe conjugué sûr : rien qu'un verbe (« doivent »), ou une forme d'avoir ou d'être (« est » est aussi un nom).
    const c11ppFiniteVerb = (t) => !!t && !t.punct && (c10FiniteOnly(t) || AVOIR_FORMS.has(t.lower) || BE_FORMS.has(t.lower));

    // Groupe nominal qui commence en k et s'arrête avant end. Sans déterminant seulement si « bare »
    // (complément : « de garde », « à musique », « en état »). Renvoie { s, head, gender, number, end,
    // nouns } ou null. « nouns » : le noyau puis les noms compléments, chacun { k, s, gender, number,
    // bare, link } (« s » : début de son groupe ; « link » : la préposition qui l'introduit).
    function c11ppGroup(tokens, k, end, bare = false, depth = 0) {
        const t = tokens[k];
        if (!t || t.punct || k >= end || depth > 4) {
            return null;
        }
        // Campagne 13 : « toutes les étiquettes », « tout le personnel » ; le genre de « toutes » vaut pour un
        // nom qui a les deux (« toutes les pages »).
        const whole = { tout: null, toute: "f", tous: null, toutes: "f" }[t.lower];
        if (whole !== undefined && C11PP_DETS[tokens[k + 1]?.lower] && !["au", "aux", "du", "des"].includes(tokens[k + 1].lower)) {
            const g = c11ppGroup(tokens, k + 1, end, false, depth + 1);
            return g ? { ...g, s: k, gender: g.gender ?? whole, nouns: [{ ...g.nouns[0], s: k, gender: g.gender ?? whole }, ...g.nouns.slice(1)] } : null;
        }
        let j = k;
        let number = null;
        let detGender = null;
        const det = C11PP_DETS[t.lower];
        const numeral = !det && C10_NUMERAL.test(t.lower) && t.lower !== "1";
        const hasDet = !!det || numeral;
        if (hasDet) {
            [number, detGender] = det ?? ["p", null];
            j++;
            if (number === "p" && tokens[j] && j < end && (C10_NUMERAL.test(tokens[j].lower) || tokens[j].lower === "quelques")) {
                j++;
            }
            // Adjectifs placés avant le nom : « la double authentification », « les jeunes infirmières ».
            for (let pre = 0; pre < 2 && j + 1 < end; pre++) {
                const a = tokens[j];
                const n = tokens[j + 1];
                if (a.punct || n.punct || !has(n, /:N/) || has(n, /:G/) || c10FiniteOnly(a)
                    || !(isPureAdjective(a) || C10_PRE_ADJECTIVES.test(a.lower) || C10_PRENOMINAL.test(a.lower))
                    || !has(a, number === "p" ? /:A[^/]*:[pi]/ : /:A[^/]*:[si]/)) {
                    break;
                }
                j++;
            }
        } else if (!bare) {
            return null;
        }
        const head = tokens[j];
        if (!head || head.punct || j >= end) {
            return null;
        }
        const capital = /^\p{Lu}/u.test(head.text);
        const unknown = /^\p{Ll}[\p{L}-]{2,}$/u.test(head.text) && morph(head).length === 0;
        const nounLike = has(head, /:N/) && !has(head, /:G/);
        if (!(nounLike || isAcronym(head) || (hasDet && unknown) || (!hasDet && capital && !has(head, /:V/)))) {
            return null;
        }
        if (!hasDet) {
            number = has(head, /:N[^/]*:p/) && !has(head, /:N[^/]*:[si]/) ? "p" : has(head, /:N[^/]*:s/) && !has(head, /:N[^/]*:[pi]/) ? "s" : null;
        } else if (nounLike && !isAcronym(head) && !has(head, number === "p" ? /:N[^/]*:[pi]/ : /:N[^/]*:[si]/)) {
            return null;  // « les dossier » : le nombre est incertain
        }
        let gender = capital || isAcronym(head) ? null : c10NounGender(head);
        if (gender && detGender && gender !== detGender) {
            return null;
        }
        gender = gender ?? detGender ?? (capital ? null : C11PP_USUAL_GENDER[head.lower] ?? null);
        const nouns = [{ k: j, s: k, gender, number, bare: !hasDet, link: null }];
        let last = j;
        j++;
        for (let guard = 0; j < end && guard < 24; guard++) {
            const u = tokens[j];
            // « facture n° 2026-118 », « fichiers Excel », « la règle 42 », « la partition /var ».
            if (u.lower === "n" && tokens[j + 1]?.text === "°" && j + 2 < end && /\d/.test(tokens[j + 2].text)) {
                j = Math.max(j + 3, c10Glued(tokens, j + 2, end));
                last = j - 1;
                continue;
            }
            if (j === last + 1 && ((!u.punct && (/^\p{Lu}/u.test(u.text) || /\d/.test(u.text)) && !has(u, /:V/) && !C11PP_DETS[u.lower])
                || (/^[/\\]$/.test(u.text) && c10Glued(tokens, j, end) > j))) {
                j = Math.min(end, Math.max(j + 1, c10Glued(tokens, j, end)));
                last = j - 1;
                continue;
            }
            const date = c10DateEnd(tokens, j);
            if (date > j && date <= end) {
                j = date;
                continue;
            }
            if (C11PP_LINKS.has(u.lower)) {
                const contracted = ["du", "des", "au", "aux"].includes(u.lower);
                // « machine à laver », « l'obligation de partir » : infinitif complément du nom.
                if (!contracted && ["à", "de", "d'"].includes(u.lower) && has(tokens[j + 1], /:Y/) && !has(tokens[j + 1], /:N/) && j + 2 <= end) {
                    j += 2;
                    last = -2;
                    continue;
                }
                const sub = contracted ? c11ppGroup(tokens, j, end, false, depth + 1) : c11ppGroup(tokens, j + 1, end, ["de", "d'", "à", "en"].includes(u.lower), depth + 1);
                if (!sub || sub.head < 0) {
                    break;
                }
                sub.nouns.forEach((n, x) => nouns.push({ ...n, link: x === 0 ? u.lower : n.link }));
                j = sub.end;
                last = -2;
                continue;
            }
            // « la salle très bien équipée ».
            if (c11ppAdverb(u) && j + 1 < end && has(tokens[j + 1], /:[AQ]/) && !has(tokens[j + 1], C11PP_FINITE) && !has(tokens[j + 1], /:G/)) {
                j++;
                continue;
            }
            // Adjectif ou participe après le nom ; un participe peut avoir un homographe conjugué (« les
            // mesures prises », priser).
            if (!u.punct && has(u, /:[AQ]/) && (!has(u, C11PP_FINITE) || has(u, /:Q/)) && !has(u, /:G/) && !C11PP_DETS[u.lower]) {
                j++;
                continue;
            }
            break;
        }
        return { s: k, head: nouns[0].k, gender, number, end: j, nouns };
    }

    // Nom d'une locution prépositive (« au sujet de la facture », « à l'issue de », « en raison de ») :
    // il n'est jamais ce que reprend un participe ou un pronom.
    const c11ppLocution = (tokens, n) => C11PP_LOCUTION_NOUNS.has(c11ppText(tokens, n.k)) && ["de", "d'", "du", "des"].includes(c11ppText(tokens, n.k + 1))
        && (["au", "aux"].includes(c11ppText(tokens, n.s)) || ["à", "en"].includes(c11ppText(tokens, n.s - 1)));

    // Incise entre virgules qui finit juste avant e (« , d'un montant de 300 euros, », « , rénovée l'an
    // dernier, », « , qu'on m'a facturées, », « , elle aussi, ») : indice de la virgule ouvrante, ou -1.
    // Une incise ne contient pas de verbe conjugué, sauf une relative entière.
    function c11ppInciseStart(tokens, e) {
        if (tokens[e - 1]?.text !== ",") {
            return -1;
        }
        let o = e - 2;
        while (o > 0 && e - o < 20 && (!tokens[o].punct || /^[°/\\-]$/.test(tokens[o].text))) {
            o--;
        }
        if (o <= 0 || tokens[o].text !== "," || o >= e - 2) {
            return -1;
        }
        const first = tokens[o + 1];
        if (["qui", "que", "qu'", "dont", "où"].includes(first.lower)) {
            return c10RelativeEnd(tokens, o + 1, e - 1) === e - 1 ? o : -1;
        }
        const inner = tokens.slice(o + 1, e - 1);
        return inner.some((t) => c10FiniteOnly(t) || AVOIR_FORMS.has(t.lower) || BE_FORMS.has(t.lower) || ["et", "ou", "mais", "car", "donc", "si", "quand", "lorsque", "comme", "que", "qu'"].includes(t.lower)) ? -1 : o;
    }

    // Fin (exclusive) du sujet du verbe placé en v : négation, pronoms compléments (« vous » et « nous »
    // devant un verbe à la 3e personne ne sont pas sujets : « Les clés vous ont été rendues ») et
    // incises sautés.
    function c11ppSubjectEnd(tokens, v) {
        let e = v;
        const third = has(tokens[v], /:V[^/]*:3[sp]/) && !has(tokens[v], /:V[^/]*:[12][sp]/);
        const clitic = (w) => ["ne", "n'", "y", "en", "me", "m'", "te", "t'", "lui", "leur"].includes(w) || (third && ["nous", "vous"].includes(w));
        for (let n = 0; n < 3; n++) {
            while (e > 0 && clitic(c11ppText(tokens, e - 1))) {
                e--;
            }
            const o = c11ppInciseStart(tokens, e);
            if (o < 0) {
                break;
            }
            e = o;
        }
        return e;
    }

    // Début de la proposition dont un mot est en e - 1 : indice du mot qui l'ouvre (ponctuation, « que »,
    // « et », « combien »…), ou -1.
    function c11ppOpener(tokens, e) {
        let b = e - 1;
        while (b >= 0 && (!tokens[b].punct || /^[°/\\]$/.test(tokens[b].text)) && !C11PP_OPENERS.has(tokens[b].lower)) {
            b--;
        }
        return b;
    }

    // Sujet nominal du verbe placé en v : le groupe qui ouvre la proposition et arrive jusqu'au verbe
    // (« La facture n° 2026-118 du 15 octobre, d'un montant de 300 euros, n'a pas été réglée »).
    // Pas de sujet coordonné, ni de collectif suivi d'un complément pluriel (« une partie des élèves »).
    // Après « et », le groupe n'ouvre une proposition que si ce qui précède en est une, avec son verbe
    // conjugué et sans relative (« Le poste a été isolé en quelques minutes et aucune donnée n'a été
    // perdue ») ; sinon « et » coordonne deux sujets (« le chat de la voisine et le chien sont… »).
    function c11ppSubject(tokens, v) {
        const e = c11ppSubjectEnd(tokens, v);
        let b = c11ppOpener(tokens, e);
        if (b >= 0 && ["et", "ou", "ni"].includes(tokens[b].lower) && b > 0 && !tokens[b - 1].punct) {
            const from = c11ppOpener(tokens, b);
            const before = tokens.slice(from + 1, b);
            if (c11ppCoordinated(tokens, e) || !before.some(c11ppFiniteVerb) || before.some((t) => ["qui", "que", "qu'", "dont", "où", "lequel", "laquelle", "lesquels", "lesquelles"].includes(t.lower))) {
                return null;
            }
        }
        let s = b + 1;
        while (s < e - 1 && c11ppAdverb(tokens[s]) && !C11PP_DETS[tokens[s].lower]) {
            s++;  // « Heureusement, … » sans virgule : « Heureusement les fichiers ont été… »
        }
        let g = c11ppGroup(tokens, s, e);
        // « Ce que l'appli fait avec les droits est durci » : « fait », « construit » ont l'air d'un participe
        // du groupe, mais c'est le verbe de la relative ; le sujet est avant « que ».
        const swallowed = b >= 0 && ["que", "qu'"].includes(tokens[b].lower) && g?.end === e && g.head >= 0
            && tokens.slice(g.head + 1, e).some((t) => has(t, /:V[^/]*:(?:Ip|Is)[^/]*:3s/) && has(t, /:Q/));
        if (swallowed && tokens[b - 1]?.lower === "ce") {
            return null;
        }
        if (!(g && g.end === e && !swallowed) && b >= 0 && ["que", "qu'"].includes(tokens[b].lower)) {
            // « La voiture que j'ai achetée est… » : la relative appartient au groupe d'avant.
            const b2 = c11ppOpener(tokens, b);
            const g2 = b2 >= 0 && ["et", "ou", "ni"].includes(tokens[b2].lower) ? null : c11ppGroup(tokens, b2 + 1, b);
            g = g2 && g2.end === b && c10RelativeEnd(tokens, b, e) === e ? { ...g2, end: e } : null;
        }
        if (!g || g.end !== e || g.head < 0) {
            return null;
        }
        const head = tokens[g.head];
        if (C11PP_COLLECTIVE.has(head.lower) || C11PP_COLLECTIVE.has(head.lower.replace(/s$/, ""))) {
            if (g.nouns.slice(1).some((n) => ["de", "d'", "des", "du"].includes(n.link) && (n.number !== g.number || n.gender !== g.gender))) {
                return null;
            }
        }
        return g;
    }

    // Sujet coordonné qui finit en e (« ma grand-mère et lui », « Paul et Marie », « la rigueur et
    // l'écoute des usagers ») : { number: "p", gender } (masculin dès qu'un membre l'est, féminin si tous
    // le sont, sinon inconnu), ou null. Chaque membre : un groupe nominal, un prénom ou « lui », « elle »,
    // « eux », « elles » ; le premier ouvre la proposition.
    function c11ppCoordinated(tokens, e) {
        let m = e - 1;
        while (m > 0 && e - m < 14 && !tokens[m].punct && tokens[m].lower !== "et") {
            m--;
        }
        if (c11ppText(tokens, m) !== "et") {
            return null;
        }
        const member = (from, to) => {
            if (to - from === 1) {
                const pronoun = { lui: "m", eux: "m", elle: "f", elles: "f" }[c11ppText(tokens, from)];
                if (pronoun) {
                    return { gender: pronoun };
                }
                // Prénom : le dictionnaire en donne souvent le genre (« Paul » :M1:m, « Marie » :M1:f).
                const t = tokens[from];
                const names = t ? morph(t).filter((m) => /:M/.test(m)) : [];
                if (t && /^\p{Lu}\p{Ll}+$/u.test(t.text) && (names.length || morph(t).length === 0)) {
                    return { gender: names.length && names.every((m) => /:f/.test(m)) ? "f" : names.length && names.every((m) => /:m/.test(m)) ? "m" : null };
                }
            }
            const g = c11ppGroup(tokens, from, to);
            return g && g.end === to ? { gender: g.gender } : null;
        };
        const right = member(m + 1, e);
        const b = c11ppOpener(tokens, m);
        const left = right && !(b >= 0 && ["et", "ou", "ni"].includes(tokens[b].lower)) ? member(b + 1, m) : null;
        if (!left) {
            return null;
        }
        const genders = [left.gender, right.gender];
        return { number: "p", gender: genders.includes("m") ? "m" : genders.every((g) => g === "f") ? "f" : null };
    }

    // Pronom réfléchi juste avant le verbe placé en v : « se », « s' » ; « me », « te », « nous », « vous »
    // seulement si le verbe est à la même personne (« je me suis », mais « Les clés m'ont été rendues »).
    function c11ppReflexive(tokens, v) {
        let c = v - 1;
        while (c >= 0 && ["ne", "n'", "y", "en"].includes(tokens[c].lower)) {
            c--;
        }
        const r = c11ppText(tokens, c);
        if (["se", "s'"].includes(r)) {
            return true;
        }
        const person = { me: "1s", "m'": "1s", te: "2s", "t'": "2s", nous: "1p", vous: "2p" }[r];
        return !!person && has(tokens[v], new RegExp(`:V[^/]*:${person}`));
    }

    // Groupe « être » avant le participe placé en i, comme c10EtreGroup, mais avec tous les adverbes
    // (« ont pourtant été », « a cependant été »).
    function c11ppEtreGroup(tokens, i) {
        let k = i - 1;
        while (k >= 0 && c11ppAdverb(tokens[k]) && i - k <= 4) {
            k--;
        }
        const t = tokens[k];
        if (!t || t.punct) {
            return null;
        }
        if (C10_ETRE[t.lower]) {
            return { v: k, number: C10_ETRE[t.lower] };
        }
        let k2 = k - 1;
        while (k2 >= 0 && c11ppAdverb(tokens[k2]) && k - k2 <= 3) {
            k2--;
        }
        if (t.lower === "été" && C10_AVOIR[c11ppText(tokens, k2)]) {
            return { v: k2, number: C10_AVOIR[c11ppText(tokens, k2)] };
        }
        return c10EtreGroup(tokens, i);
    }

    // Verbe attributif autre qu'« être » avant le participe placé en i : « restent fermés », « semble
    // truqué », « sont restées ouvertes », « est devenue inutilisable ». Renvoie { v, number } ou null.
    const C11PP_COPULAS = new Set(["rester", "demeurer", "devenir", "sembler", "paraître", "redevenir"]);

    function c11ppCopulaGroup(tokens, i) {
        let k = i - 1;
        while (k >= 0 && c11ppAdverb(tokens[k]) && i - k <= 4) {
            k--;
        }
        const t = tokens[k];
        if (!t || t.punct || !morph(t).some((m) => /:V/.test(m) && C11PP_COPULAS.has(lemmaOf(m)))) {
            return null;
        }
        const finite = morph(t).find((m) => /:V[^/]*:(Ip|Iq|If|K|Sp|Is):/.test(m) && C11PP_COPULAS.has(lemmaOf(m)) && /:3[sp]/.test(m));
        if (finite && !has(t, /:[AQ]/) && !C11PP_DETS[c11ppText(tokens, k - 1)]) {
            return { v: k, number: /:3p/.test(finite) && !/:3s/.test(finite) ? "p" : /:3s/.test(finite) && !/:3p/.test(finite) ? "s" : null };
        }
        return has(t, /:Q/) && C10_ETRE[c11ppText(tokens, k - 1)] ? { v: k - 1, number: C10_ETRE[c11ppText(tokens, k - 1)] } : null;
    }

    // Ce qui suit le participe d'une relative en k laisse-t-il « que » complément direct ? Fin, virgule,
    // complément de temps, adverbe, préposition (sauf « de » et un infinitif : « oublié de poster »,
    // « eu à traiter »), le verbe de la principale (« que tu as encadrées te doivent »), un adjectif
    // attribut (« que j'ai trouvée un peu rapide »), « et ».
    function c11ppFreeAfter(tokens, k) {
        const t = tokens[k];
        // Campagne 12 : « l'autre jour », « l'autre soir ».
        if (t?.lower === "l'" && c11ppText(tokens, k + 1) === "autre" && TIME_NOUNS.has(c11ppText(tokens, k + 2))) {
            return true;
        }
        if (!t || t.punct || isTimeComplement(tokens, k) || ["et", "ou", "mais", "puis", "comme", "ensemble", "ici", "là"].includes(t.lower) || /^\p{L}+-mêmes?$/u.test(t.lower)) {
            return true;
        }
        if (c11ppAdverb(t)) {
            return !c10Quantity(tokens, k) && !has(tokens[k + 1], /:Y/);
        }
        if (t.lower === "jusqu'" || (C10_PREPS.has(t.lower) && !["de", "d'", "du", "des"].includes(t.lower)) || ["lors", "durant", "parmi", "malgré", "grâce", "envers", "hors", "afin"].includes(t.lower)) {
            if (t.lower === "à" && c11ppText(tokens, k + 1) === "partir" && ["de", "d'", "du", "des"].includes(c11ppText(tokens, k + 2))) {
                return true;  // « à partir des sauvegardes »
            }
            let n = k + 1;
            while (tokens[n] && (C10_CLITICS.has(tokens[n].lower) || ["se", "s'", "le", "la", "les", "l'"].includes(tokens[n].lower))) {
                n++;
            }
            return !has(tokens[n], /:Y/) || has(tokens[n], /:N/);
        }
        let n = k;
        while (tokens[n] && (C10_CLITICS.has(tokens[n].lower) || ["se", "s'", "le", "la", "les", "l'"].includes(tokens[n].lower))) {
            n++;
        }
        const verb = tokens[n];
        // Pas un pronom homographe d'un verbe (campagne 12 : « j'ai fait cela », « cela » de « celer »).
        if (verb && !has(verb, /:G/) && (c10FiniteOnly(verb) || AVOIR_FORMS.has(verb.lower) || ["sont", "seront", "étaient", "était", "sera", "serait", "seraient", "soit", "soient"].includes(verb.lower))) {
            return true;
        }
        if (["un", "très", "trop", "si", "plutôt", "assez", "bien"].includes(t.lower)) {
            n = t.lower === "un" && c11ppText(tokens, k + 1) === "peu" ? k + 2 : k + 1;
            return has(tokens[n], /:A/) && !has(tokens[n], C11PP_FINITE);
        }
        return isPureAdjective(t) && !has(t, /:N/);
    }

    // Verbes suivis d'un complément direct puis d'une complétive (« prévenir les enfants que… ») ; et
    // ceux qui la font suivre d'un complément en « à » (« expliquer à ses collègues que… »).
    const C11PP_TELL_DIRECT = new Set(["prévenir", "informer", "avertir", "convaincre", "persuader", "assurer", "aviser", "menacer", "rassurer"]);

    const C11PP_TELL = new Set([...SAY_THINK, ...C11PP_TELL_DIRECT, "rappeler", "répondre", "expliquer", "exposer", "montrer", "prouver", "demander", "confirmer", "signaler", "indiquer", "préciser", "écrire", "dire", "promettre", "jurer", "garantir", "notifier", "apprendre", "enseigner", "répéter", "certifier",
        "avouer", "confier", "révéler", "raconter", "rapporter", "mentionner", "souligner", "objecter", "répliquer", "rétorquer", "suggérer", "conseiller", "recommander", "reprocher", "ordonner", "téléphoner", "crier", "murmurer", "chuchoter", "souffler", "concéder", "signifier", "communiquer", "démontrer", "affirmer", "déclarer", "annoncer"]);

    const c11ppTells = (t, set) => !!t && !t.punct && morph(t).some((m) => /:V/.test(m) && set.has(lemmaOf(m)));

    // « que » complétive après un groupe nominal qui commence en s : « il a prévenu les enfants que »,
    // « j'ai expliqué à mes collègues que », « il a dit aux élèves que », « expose à ces femmes que ».
    // Un autre verbe suivi de « à » n'en introduit pas (« aux blessures qu'il leur a infligées », « à la
    // nouvelle que je lui ai envoyée » : relatives).
    const c11ppCompletive = (tokens, s) => c11ppTells(tokens[s - 1], C11PP_TELL_DIRECT)
        || (["à", "aux", "au"].includes(c11ppText(tokens, s - 1)) && c11ppTells(tokens[s - 2], C11PP_TELL))
        || (["aux", "au"].includes(c11ppText(tokens, s)) && c11ppTells(tokens[s - 1], C11PP_TELL));

    // Plus grand groupe nominal qui finit juste avant le relatif placé en q (virgule permise) : { group,
    // comma, e } ou null, et null aussi pour un groupe coordonné (« le pantalon et la chemise que ») ou
    // introduit par une préposition composée (« un appartement près de la gare qu'il a rénové » :
    // l'antécédent est peut-être avant).
    function c11ppChainBefore(tokens, q) {
        const comma = c11ppText(tokens, q - 1) === ",";
        const e = comma ? q - 1 : q;
        let group = null;
        for (let s = e - 1; s >= 0 && e - s <= 16; s--) {
            const t = tokens[s];
            if ((t.punct && !/^[°/\\]$/.test(t.text)) || c10FiniteOnly(t) || ["que", "qu'", "qui", "et", "ou", "ni"].includes(t.lower)) {
                break;
            }
            if (C11PP_DETS[t.lower] || C10_NUMERAL.test(t.lower)) {
                const g = c11ppGroup(tokens, s, e);
                if (g && g.end === e && g.head >= 0) {
                    group = g;
                }
            }
        }
        const before = group ? tokens[group.s - 1] : null;
        if (!group || (before && (["et", "ou", "ni", ","].includes(before.lower) && !comma ? true : ["et", "ou", "ni"].includes(before.lower)))) {
            return null;
        }
        // Groupe en apposition à un autre groupe nominal (« le corps de la demoiselle, la tête en bas, qui
        // avait été introduit ») : l'antécédent est peut-être le premier. Une incise adverbiale (« En effet,
        // les frais de garde, que… ») n'en est pas une.
        if (comma && before?.text === ",") {
            for (let k = group.s - 2; k >= 0 && group.s - k <= 14 && !(tokens[k].punct && !/^[°/\\]$/.test(tokens[k].text)); k--) {
                const g = C11PP_DETS[tokens[k].lower] ? c11ppGroup(tokens, k, group.s - 1) : null;
                if (g && g.end === group.s - 1) {
                    return null;
                }
            }
        }
        // « près de », « loin des », « à côté de », « en face du » : « de » ne se rattache ni à un verbe ni à
        // un groupe nominal.
        const de = ["de", "d'"].includes(before?.lower) ? group.s - 1 : ["du", "des", "au", "aux"].includes(c11ppText(tokens, group.s)) ? group.s : -1;
        const link = de >= 0 ? tokens[de - 1] : null;
        // Campagne 12 : « un des soldats qu'on a connus » : « un » reprend le groupe, qui reste l'antécédent.
        if (link && !link.punct && !["un", "une"].includes(link.lower)
            && ((has(link, /:[WR]/) && !has(link, /:[VN]/)) || (has(link, /:N/) && !has(link, /:V/) && !C11PP_DETS[c11ppText(tokens, de - 2)] && !C10_PRE_ADJECTIVES.test(c11ppText(tokens, de - 2))))) {
            return null;
        }
        return { group, comma, e };
    }

    // Participe d'une relative « que » + avoir placée en q : sujet pronom (« que vous m'avez »), « l'on »,
    // prénom (« que Marie a lus »), groupe nominal (« que la trésorière avait »), ou sujet inversé (« qu'a
    // versé la commune ») ; pronoms compléments et adverbes sautés. Renvoie { aux, p, inverted } ou null.
    function c11ppRelativeParticiple(tokens, q) {
        let j = q + 1;
        let inverted = false;
        const t = tokens[j];
        if (!t) {
            return null;
        }
        if (SUBJECTS.has(t.lower)) {
            j++;
        } else if (t.lower === "l'" && c11ppText(tokens, j + 1) === "on") {
            j += 2;
        } else if (/^\p{Lu}\p{Ll}/u.test(t.text) && !C11PP_DETS[t.lower] && (morph(t).length === 0 || has(t, /:M/)) && !has(t, /:[GV]/)) {
            j++;
            // Campagne 12 : nom en plusieurs mots (« que Che Guevara a écrite », « que Jean Dupont avait »).
            while (j - q <= 3 && /^\p{Lu}\p{Ll}/u.test(tokens[j]?.text ?? "") && (morph(tokens[j]).length === 0 || has(tokens[j], /:M/)) && !has(tokens[j], /:[GV]/)) {
                j++;
            }
        } else if (AVOIR_FORMS.has(t.lower)) {
            inverted = true;
        } else {
            const g = c11ppGroup(tokens, j, tokens.length);
            j = g ? g.end : -1;
        }
        while (j > 0 && !inverted && ["ne", "n'", "me", "m'", "te", "t'", "nous", "vous", "lui", "leur", "y"].includes(c11ppText(tokens, j))) {
            j++;
        }
        if (j < 0 || !AVOIR_FORMS.has(c11ppText(tokens, j))) {
            return null;
        }
        let p = j + 1;
        while (tokens[p] && c11ppAdverb(tokens[p]) && p - j <= 3) {
            p++;
        }
        return isParticiple(tokens[p]) && /^\p{Ll}/u.test(tokens[p].text) ? { aux: j, p, inverted } : null;
    }

    // Antécédent de « que » placé en q : le plus grand groupe nominal qui finit juste avant (virgule
    // permise), et ses noms candidats (noyau et compléments introduits par un déterminant ; « mots de
    // passe » n'en a qu'un ; un collectif n'est pas proposé, mais le participe peut s'accorder avec lui :
    // « le nombre d'étoiles qu'ils ont éteint »). Renvoie { group, candidates, all, comma } ou null si
    // « que » n'est sans doute pas un relatif complément : nom de temps ou de mesure (« les heures que
    // j'ai dormi »), nom suivi d'une complétive (« l'idée que »), comparaison (« plus de livres que »,
    // « d'autres soucis que »), complétive d'un verbe de parole (« il a prévenu les enfants que », « il a
    // dit à sa mère que »).
    const C11PP_MEASURE = /^(?:fois|temps|ans?|années?|heures?|minutes?|secondes?|jours?|semaines?|mois|kilos?|kilomètres?|mètres?|euros?|centimes?|dollars?|francs?|grammes?|litres?|moments?|instants?)$/;

    const c11ppTimeLike = (t) => !!t && (TIME_NOUNS.has(t.lower) || TIME_NOUNS.has(t.lower.replace(/s$/, "")) || C11PP_MEASURE.test(t.lower));

    // « durations » (campagne 12) : un nom de durée peut être l'antécédent, pour « passer » (« les jours que
    // nous avons passés ensemble »).
    function c11ppAntecedent(tokens, q, line, durations = false) {
        const chain = c11ppChainBefore(tokens, q);
        if (!chain) {
            return null;
        }
        const { group, comma, e } = chain;
        const before = tokens[group.s - 1];
        const before2 = tokens[group.s - 2];
        if (before && ["de", "d'"].includes(before.lower) && before2 && ["plus", "moins", "autant", "davantage", "tant", "trop", "aussi"].includes(before2.lower)) {
            return null;
        }
        if (tokens.slice(group.s, e).some((t) => /^(?:autres?|mêmes?|tels?|telles?|plus|moins|aussi|si|tant|pareils?|pareilles?)$/.test(t.lower))) {
            return null;
        }
        if (c11ppCompletive(tokens, group.s)) {
            return null;
        }
        // Mise en relief (« c'est à ses cousins qu'il a écrit », campagne 12 : « ce n'est pas pour tes beaux
        // yeux que j'ai fait cela »).
        if (/\b(?:c['’]est|c['’]était|ce\s+sont|ce\s+fut|ce\s+n['’](?:est|était)|ce\s+ne\s+(?:sont|fut))\b/i.test(line.slice(0, tokens[q].start))) {
            return null;
        }
        const last = tokens[e - 1];
        if (!comma && (COMPLETIVE_NOUNS.has(last.lower) || COMPLETIVE_NOUNS.has(last.lower.replace(/s$/, "")))) {
            return null;
        }
        // Un nom sans déterminant forme un nom composé avec le précédent (« mots de passe », « boîte à
        // musique ») ; au pluriel, c'est un indéfini (« une boîte de chocolats ») qui peut être l'antécédent.
        const all = group.nouns.filter((n) => (!n.bare || n.number === "p") && n.number && !c11ppLocution(tokens, n));
        if (!durations && all.some((n) => c11ppTimeLike(tokens[n.k]))) {
            return null;
        }
        const candidates = all.filter((n) => !C11PP_COLLECTIVE.has(tokens[n.k].lower) && !C11PP_COLLECTIVE.has(tokens[n.k].lower.replace(/s$/, "")) && !isAcronym(tokens[n.k]));
        return candidates.length ? { group, candidates, all, comma } : null;
    }

    // Ce que Grammalecte et le tour 1 laissent passer sur les participes passés (série de travail 11).
    // Chaque règle ne parle que là où aucune autre règle d'Aria n'a parlé ; les vetos retirent des
    // fausses alertes de Grammalecte.
    function campagne11Participes(tokens, push, line) {
        if (!hasConj) {
            return;
        }
        const add = (token, end, fix, message, rule, detail = "accord") => {
            if (!outils.currentResults.some((r) => r.start < end && token.start < r.end)) {
                push(token, end, fix, message, rule, detail);
            }
        };
        const vetoes = outils.currentResults.vetoes ?? [];
        const text = (k) => tokens[k]?.lower ?? "";
        const span = (from, to) => tokens.slice(from, to).map((t) => t.text).join(" ").replace(/' /g, "'").replace(/n ° /g, "n° ");
        const sentenceStart = (k) => {
            let s = k;
            while (s > 0 && !/^[.!?;:]$/.test(tokens[s - 1].text)) {
                s--;
            }
            return s;
        };
        const lemmaOfToken = (t) => {
            const entry = t ? participleEntry(t) : null;
            return entry ? lemmaOf(entry) : "";
        };
        // Formes accordées avec une liste de noms candidats, dans l'ordre donné, sans doublon.
        const formsFor = (pp, list) => {
            const out = [];
            for (const n of list) {
                for (const f of c10Forms(pp, n.gender, n.number)) {
                    if (!out.includes(f)) {
                        out.push(f);
                    }
                }
            }
            return out;
        };
        tokens.forEach((token, i) => {
            if (token.punct) {
                return;
            }
            const lower = token.lower;
            const next = tokens[i + 1];
            const participle = isParticiple(token) && /^\p{Ll}/u.test(token.text) && !has(token, /:[WD]/) && line[token.end] !== "-";

            // R1. Participe après « être », sujet nominal que le tour 1 ne trouvait pas : déterminant
            //     « aucune », « nul » (« Aucune donnée n'a été perdu » → perdue), adjectif avant le nom
            //     (« La double authentification sera activé » → activée), numéro et incise (« La facture
            //     n° 2026-118 du 15 octobre, d'un montant de 300 euros, n'a pas été réglé » → réglée),
            //     pronom complément (« Les clés vous ont pourtant été rendu » → rendues : « vous » n'est
            //     pas réfléchi devant un verbe à la 3e personne), adverbe (« pourtant », « cependant »).
            //     Aussi après un verbe attributif (« Les portes de l'immeuble sont restées ouvert » →
            //     ouvertes, « Le magasin du coin reste fermée » → fermé) : Grammalecte y met le masculin.
            //     Épargne : sujet coordonné ou collectif (« une partie des élèves sont partis »), verbe
            //     pronominal (« elle s'est vu refuser »), nombre du sujet différent de celui du verbe.
            const locution = ((NEGATIONS.has(lower) || ["point", "entendu", "sûr"].includes(lower)) && (NEGATIONS.has(lower) || lower === "point" || text(i - 1) === "bien"))
                || (has(token, /:N/) && has(next, /:A/) && !has(next, /:[QWR]/) && !c10Adverb(next));
            if (participle && !locution) {
                const group = c11ppEtreGroup(tokens, i) ?? c11ppCopulaGroup(tokens, i);
                if (group && group.number && !c11ppReflexive(tokens, group.v)) {
                    // Sujet coordonné : pluriel, masculin dès qu'un membre l'est (« Ma fille et son amie sont
                    // arrivé » → arrivées ; « Paul et Marie sont venu » → venus). Seulement un participe resté
                    // au singulier : au pluriel, le masculin d'ensemble se lit encore (« Les boissons et la
                    // nourriture étaient servis », corpus de Grammalecte).
                    const singular = !c10Agrees(token, null, "p");
                    const subject = c11ppSubject(tokens, group.v) ?? (group.number === "p" && singular ? c11ppCoordinated(tokens, c11ppSubjectEnd(tokens, group.v)) : null);
                    if (subject && subject.number === group.number && !c10Agrees(token, subject.gender, subject.number)) {
                        const forms = c10Forms(token, subject.gender, subject.number);
                        if (forms.length) {
                            add(token, token.end, forms, subject.head === undefined ? `${MESSAGES.attribut} coordonné : « ${forms[0]} ».` : `${MESSAGES.attribut} « ${span(subject.s, subject.head + 1)} » : « ${forms[0]} ».`, "accord_attribut");
                        }
                    }
                }
            }

            // R2. Relative « que » + avoir : le participe s'accorde avec l'antécédent, trouvé par la structure
            //     du groupe nominal avant « que », virgule permise : « Cette haie, que mon voisin n'a pas
            //     taillé » → taillée ; « Les comptes de la coopérative scolaire, que la trésorière avait
            //     présenté » → présentés ; « une boîte à musique qu'il avait fabriqué » → fabriquée ; sujet
            //     inversé (« Les subventions qu'a versé la commune » → versées) ; pronoms (« que vous m'avez
            //     accordé », « que j'y ai développé ») ; suite libre après le participe (« à partir des
            //     sauvegardes », « durant ces années », « jusqu'ici », « n'ont jamais », « te doivent »,
            //     attribut « un peu rapide »). L'alerte ne vient que si le participe ne s'accorde avec aucun
            //     nom candidat (noyau et compléments) ; la correction suit le noyau après une virgule, le nom
            //     le plus proche sinon (« la liste des tâches que j'ai réalisé » → réalisées).
            //     Épargne : verbes sans complément direct ou à infinitif sous-entendu (« les heures qu'il a
            //     fallu », « les euros que ça m'a coûté », « qu'il a dû faire »), infinitif après (« que j'ai
            //     vu abattre », « que j'ai oublié de poster », « que j'ai eu à traiter »), complément direct
            //     après, « en » (« plus de livres que je n'en ai lu »), et ce que c11ppAntecedent écarte.
            if (["que", "qu'"].includes(lower) && i >= 2) {
                // Campagne 12 : « passer » prend une durée pour complément direct (« les jours que nous avons
                // passés ensemble ») ; « faire » sans infinitif après a « que » pour complément direct (« la
                // première chose que Laura a faite »), sauf le temps qu'il fait (« les chaleurs qu'il a fait »).
                const rel0 = c11ppRelativeParticiple(tokens, i);
                const ante = c11ppAntecedent(tokens, i, line, !!rel0 && lemmaOfToken(tokens[rel0.p]) === "passer");
                const rel = ante ? rel0 : null;
                if (rel) {
                    const { p, inverted } = rel;
                    const aux = tokens[rel.aux];
                    const pp = tokens[p];
                    const lemma = line[pp.end] !== "-" ? lemmaOfToken(pp) : "";
                    const made = lemma === "faire" && !has(tokens[p + 1], /:Y/) && !(C10_CLITICS.has(text(p + 1)) && has(tokens[p + 2], /:Y/))
                        && !ante.all.some((n) => C10_WEATHER.has(text(n.k))) && text(rel.aux - 1) !== "il";
                    let ok = !!lemma && (conj.getVtyp(lemma) || "")[3] === "t" && (!NO_QUE_AGREEMENT.has(lemma) || made) && !C10_NO_QUE.has(lemma);
                    if (ok && inverted) {
                        // Sujet inversé : groupe nominal après le participe, au nombre de l'auxiliaire.
                        const g = c11ppGroup(tokens, p + 1, tokens.length);
                        ok = !!g && g.number === C10_AVOIR[aux.lower];
                    } else if (ok) {
                        ok = c11ppFreeAfter(tokens, p + 1);
                    }
                    if (ok && !ante.all.some((n) => c10Agrees(pp, n.gender, n.number))) {
                        const forms = formsFor(pp, ante.comma ? ante.candidates : [...ante.candidates].reverse());
                        if (forms.length) {
                            add(pp, pp.end, forms, `${MESSAGES.relative} « ${span(ante.group.s, ante.group.end)} »).`, "ppas_relative");
                        }
                    }
                }
            }

            // R2 bis. Relative « qui » + être : le participe s'accorde avec l'antécédent, cherché dans toute la
            //     chaîne de compléments avant « qui » (P9 du tour 1 ne gardait qu'un nom possible) : « la
            //     directrice de l'école qui est arrivé hier » → arrivée (les deux noms sont féminins
            //     singuliers) ; « les dossiers de candidature des étudiants, qui ont été envoyé » → envoyés.
            //     Antécédents : les noms de la chaîne dont le nombre va avec le verbe ; l'alerte ne vient que
            //     s'ils ont tous le même genre et que le participe ne s'accorde avec aucun nom de la chaîne.
            if (participle && !locution) {
                const group = c11ppEtreGroup(tokens, i) ?? c11ppCopulaGroup(tokens, i);
                let q = group ? group.v - 1 : -1;
                while (q > 0 && ["ne", "n'", "y", "en", "lui", "leur", "me", "m'", "te", "t'"].includes(text(q))) {
                    q--;
                }
                const chain = group && group.number && text(q) === "qui" && q >= 2 && !c11ppReflexive(tokens, group.v) ? c11ppChainBefore(tokens, q) : null;
                const nouns = chain ? chain.group.nouns.filter((n) => n.number && (!n.bare || n.number === "p") && !c11ppLocution(tokens, n)) : [];
                const matching = nouns.filter((n) => n.number === group?.number && !C11PP_COLLECTIVE.has(tokens[n.k].lower) && !C11PP_COLLECTIVE.has(tokens[n.k].lower.replace(/s$/, "")) && !isAcronym(tokens[n.k]));
                const genders = new Set(matching.map((n) => n.gender));
                if (matching.length && genders.size === 1 && !nouns.some((n) => c10Agrees(token, n.gender, n.number))
                    && !(chain.group.s > 0 && ["de", "d'"].includes(text(chain.group.s - 1)))) {
                    const forms = c10Forms(token, matching[0].gender, group.number);
                    if (forms.length) {
                        add(token, token.end, forms, `Le participe s'accorde avec l'antécédent de « qui », « ${tokens[matching.at(-1).k].text} » : « ${forms[0]} ».`, "accord_attribut");
                    }
                }
            }

            // R3. Avoir + participe accordé alors que rien ne peut être un complément direct placé avant
            //     (le tour 1 couvrait le cas simple) : incise entre l'auxiliaire et le participe (« Notre
            //     école a, elle aussi, connue une belle saison » → connu), « tout » ou « rien » complément
            //     (« ils ont tout changés » → changé), participe qui est aussi un nom (« L'élue a assurée
            //     que » → assuré), pronom complément indirect : « lui », « leur », ou « me », « te », « nous »,
            //     « vous » quand le complément direct suit (« la mairie nous a concédée ce terrain » →
            //     concédé). Épargne : « le », « la », « les », « en », « que » avant (« je les ai vues »,
            //     « les lettres qu'il a écrites la semaine dernière »), complément de temps ou attribut après
            //     (« il nous a nommés responsables », « il nous a prévenus la veille »), « a vue sur », « a
            //     prise sur », question (« quelle chance nous avons eue »).
            if (participle && !has(token, /:[GRD]/) && !C11PP_AVOIR_NOUNS.has(lower)) {
                const qEntries = morph(token).filter((m) => /:Q/.test(m));
                const agreed = qEntries.length > 0 && qEntries.every((m) => /:f|:[mfe]:p/.test(m)) && !qEntries.some((m) => /:m:[si]/.test(m));
                const lemma = agreed ? lemmaOf(qEntries[0]) : "";
                const base = lemma ? conj.getConj(lemma, ":Q", ":m:s") : null;
                let k = i - 1;
                for (let guard = 0; base && k >= 0 && guard < 5; guard++) {
                    if (c11ppAdverb(tokens[k]) || ["tout", "rien", "tous", "toutes"].includes(text(k))) {
                        k--;
                    } else if (text(k) === "," && c11ppInciseStart(tokens, k + 1) > 0) {
                        k = c11ppInciseStart(tokens, k + 1) - 1;
                    } else {
                        break;
                    }
                }
                const aux = base && base !== lower ? tokens[k] : null;
                if (aux && AVOIR_FORMS.has(aux.lower) && aux.lower !== "eut") {
                    const PERSON = { je: ":1s", "j'": ":1s", tu: ":2s", il: ":3s", elle: ":3s", on: ":3s", nous: ":1p", vous: ":2p", ils: ":3p", elles: ":3p" };
                    let c = k - 1;
                    let ok = true;
                    let objectClitic = false;
                    while (c >= 0 && ok) {
                        const w = text(c);
                        if (["ne", "n'", "y", "lui", "leur"].includes(w)) {
                            c--;
                        } else if (["me", "m'", "te", "t'"].includes(w) || (["nous", "vous"].includes(w) && !has(aux, new RegExp(PERSON[w])))) {
                            objectClitic = true;
                            c--;
                        } else if (["le", "la", "les", "l'", "en", "se", "s'"].includes(w)) {
                            ok = false;
                        } else {
                            break;
                        }
                    }
                    // Un pronom complément qui peut être direct (« elle m'a invitée ») : seulement si le complément
                    // direct suit, groupe nominal qui n'est ni un complément de temps ni un superlatif.
                    if (ok && objectClitic) {
                        const after = tokens[i + 1];
                        const object = after && C11PP_DETS[after.lower] && !["au", "aux", "du", "des"].includes(after.lower) ? c11ppGroup(tokens, i + 1, tokens.length) : null;
                        ok = !!object && !isTimeComplement(tokens, i + 1) && !c11ppTimeLike(tokens[object.head])
                            && !/^(?:plus|moins|mieux|meilleure?s?|premiers?|premières?|derniers?|dernières?|seule?s?|même|mêmes)$/.test(text(i + 2))
                            && !C11PP_ATTRIBUTIVE.has(lemma);
                    }
                    const s0 = sentenceStart(i);
                    const asked = tokens.slice(s0, k).some((t) => /^(?:quel|quelle|quels|quelles|combien|lequel|laquelle|lesquels|lesquelles)$/.test(t.lower)) || ["que", "qu'"].includes(text(s0));
                    const relative = tokens.slice(s0, c + 1).some((t, n) => ["que", "qu'"].includes(t.lower) && !c10FiniteOnly(tokens[s0 + n - 1]));
                    const before = tokens[c];
                    let subject = false;
                    if (ok && before && PERSON[before.lower]) {
                        subject = (c === 0 || tokens[c - 1].punct || C11PP_OPENERS.has(text(c - 1))) && has(aux, new RegExp(PERSON[before.lower]));
                    } else if (ok && before && before.lower === "qui") {
                        subject = true;
                    } else if (ok && before && !before.punct) {
                        subject = !!c11ppSubject(tokens, k);
                    }
                    if (subject && !asked && !relative && !has(tokens[i + 1], /:Y/)) {
                        add(token, token.end, base, `Avec avoir, sans complément direct placé avant, le participe reste invariable : « ${base} ».`, "ppas_avoir_invariable");
                    }
                }
            }

            // R4. Pronominal, sujet que le tour 1 ne trouvait pas : sujet coordonné (« ma grand-mère et lui
            //     s'étaient rencontré » → rencontrés ; « Paul et Marie se sont marié » → mariés, mariées),
            //     sujet lu par c11ppSubject (incise, collectif seul : « L'équipe s'est réuni » → réunie) ;
            //     « se rendre » + lieu (« une délégation s'est rendu sur place » → rendue), où « se » est
            //     direct. Mêmes gardes que le tour 1 : verbes à complément indirect (« se sont parlé »,
            //     « succédé », « plu »), complément direct ou infinitif après (« se sont rendu compte »,
            //     « s'est fait couper », « s'est vu offrir »).
            if (participle) {
                let k = i - 1;
                while (k >= 0 && (NEGATIONS.has(text(k)) || c11ppAdverb(tokens[k]))) {
                    k--;
                }
                const number = C10_ETRE[text(k)];
                if (number && ["se", "s'"].includes(text(k - 1))) {
                    let v = k - 1;
                    if (["ne", "n'"].includes(text(v - 1))) {
                        v--;
                    }
                    // Sujet coordonné : seulement un participe resté au singulier (voir R1).
                    const subject = (number === "p" && !c10Agrees(token, null, "p") ? c11ppCoordinated(tokens, v) : null) ?? c11ppSubject(tokens, v);
                    const lemma = lemmaOfToken(token);
                    const vtyp = lemma ? conj.getVtyp(lemma) || "" : "";
                    const quiet = !next || (next.punct && !/[:«"“]/.test(next.text)) || PREPOSITIONS.has(next.lower) || (isAdverb(next) && !has(next, /:[ND]/)) || isTimeComplement(tokens, i + 1);
                    const place = C11PP_PLACE_REFLEXIVE.has(lemma) && ["à", "au", "aux", "sur", "chez", "en", "dans", "vers", "auprès"].includes(next?.lower) && !has(tokens[i + 2], /:Y/);
                    const direct = (vtyp[5] === "p" || vtyp[3] === "t") && !INDIRECT_PRONOMINAL.has(lemma) && (!OFTEN_INDIRECT.has(lemma) || place);
                    if (subject && subject.number === number && lemma && quiet && direct && !c10Agrees(token, subject.gender, number)) {
                        const forms = c10Forms(token, subject.gender, number);
                        if (forms.length) {
                            add(token, token.end, forms, MESSAGES.accord, "ppas_pronominal");
                        }
                    }
                }
            }

            // R5. Sujet inversé après « que » + être : « Ils ont demandé que soit réalisé une étude » →
            //     réalisée ; « Il faut que soient pris en compte les demandes » → prises. Le groupe qui suit
            //     le participe (après « en compte », « en charge »…) est le sujet, au nombre du verbe.
            if (["que", "qu'"].includes(lower) && C10_ETRE[text(i + 1)] && isParticiple(tokens[i + 2]) && /^\p{Ll}/u.test(tokens[i + 2].text)) {
                const pp = tokens[i + 2];
                // Compléments entre le participe et le sujet : « en compte », « au préalable », « dès lundi ».
                let s = i + 3;
                for (let guard = 0; guard < 3 && tokens[s]; guard++) {
                    if (c11ppAdverb(tokens[s])) {
                        s++;
                    } else if (C10_PREPS.has(text(s)) && !["du", "des"].includes(text(s))) {
                        const g = ["au", "aux"].includes(text(s)) ? c11ppGroup(tokens, s, tokens.length) : c11ppGroup(tokens, s + 1, tokens.length, true);
                        if (!g) {
                            break;
                        }
                        s = g.end;
                    } else {
                        break;
                    }
                }
                const g = c11ppGroup(tokens, s, tokens.length);
                const number = C10_ETRE[text(i + 1)];
                if (g && g.number === number && !["et", "ou", "ni"].includes(text(g.end)) && !isTimeComplement(tokens, s) && !C11PP_COLLECTIVE.has(tokens[g.head].lower)
                    && !c10Agrees(pp, g.gender, number)) {
                    const forms = c10Forms(pp, g.gender, number);
                    if (forms.length) {
                        add(pp, pp.end, forms, `${MESSAGES.attribut} placé après lui, « ${span(g.s, g.head + 1)} » : « ${forms[0]} ».`, "accord_attribut");
                    }
                }
            }

            // R6. Participe en incise ou en tête, qui se rapporte au sujet : « La démonstration de la nouvelle
            //     application, prévu vendredi, est reportée » → prévue ; « Arrivé en retard, la directrice
            //     s'est excusée » → arrivée. Le sujet est le groupe (ou le pronom « il », « elle »…) qui va
            //     jusqu'au verbe conjugué ; l'alerte ne vient que si le participe ne s'accorde avec aucun de
            //     ses noms. Épargne « vu », « passé », « excepté », « compris », « mis à part » prépositions
            //     (« Vu la situation, … »), une incise qui contient un verbe conjugué.
            const leading = i === sentenceStart(i) && isParticiple(token) && /^\p{Lu}\p{Ll}/u.test(token.text) && !has(token, /:[WDG]/);
            // Campagne 12 : un déterminant après le participe peut ouvrir un complément de temps (« Une règle de
            // pare-feu, poussé la veille, bloquait le port » → poussée).
            if ((participle || leading) && !C11PP_PREPOSITION_PARTICIPLES.has(lower) && (!C11PP_DETS[text(i + 1)] || isTimeComplement(tokens, i + 1)) && !(lower === "mis" && text(i + 2) === "part")) {
                // En tête, il faut un complément avant la virgule : « Désolé, ils ne viendront pas » est une
                // ellipse (je suis désolé), « Arrivé en retard, … » une apposition.
                const opening = text(i - 1) === "," ? i - 1 : (leading && text(i + 1) !== "," ? i : -1);
                let close = i + 1;
                while (opening >= 0 && tokens[close] && close - i < 15 && !tokens[close].punct && !c10FiniteOnly(tokens[close]) && !AVOIR_FORMS.has(text(close)) && !BE_FORMS.has(text(close))) {
                    close++;
                }
                if (opening >= 0 && text(close) === ",") {
                    let subject = null;
                    let v = -1;
                    if (opening === i - 1) {
                        // Incise entre le sujet et son verbe.
                        v = close + 1;
                        while (tokens[v] && ["ne", "n'", "y", "en", "me", "m'", "te", "t'", "se", "s'", "lui", "leur", "nous", "vous"].includes(text(v))) {
                            v++;
                        }
                        subject = c11ppFiniteVerb(tokens[v]) ? c11ppSubject(tokens, v) : null;
                    } else {
                        // Participe en tête : le sujet suit la virgule.
                        const pronoun = { il: { gender: "m", number: "s" }, elle: { gender: "f", number: "s" }, ils: { gender: "m", number: "p" }, elles: { gender: "f", number: "p" } }[text(close + 1)];
                        const g = pronoun ? null : c11ppGroup(tokens, close + 1, tokens.length);
                        v = pronoun ? close + 2 : g ? g.end : -1;
                        while (v > 0 && tokens[v] && ["ne", "n'", "y", "en", "me", "m'", "te", "t'", "se", "s'", "lui", "leur", "nous", "vous"].includes(text(v))) {
                            v++;
                        }
                        subject = v > 0 && c11ppFiniteVerb(tokens[v]) ? (pronoun ? { ...pronoun, nouns: [pronoun], s: close + 1, head: close + 1 } : g) : null;
                    }
                    const verbNumber = subject && v > 0 ? (has(tokens[v], /:V[^/]*:3p/) ? "p" : has(tokens[v], /:V[^/]*:3s/) ? "s" : null) : null;
                    const candidates = subject ? subject.nouns.filter((n) => n.number && (!n.bare || n.number === "p") && !c11ppLocution(tokens, n)) : [];
                    if (subject && subject.number === verbNumber && candidates.length && !candidates.some((n) => c10Agrees(token, n.gender, n.number))) {
                        const forms = formsFor(token, candidates);
                        if (forms.length) {
                            add(token, token.end, forms, `Le participe se rapporte au sujet « ${span(subject.s, subject.head + 1)} » : « ${forms[0]} ».`, "accord_attribut");
                        }
                    }
                }
            }

            // R7. « ci-joint », « ci-inclus », « ci-annexé » placés après le nom s'accordent avec lui : « Vous
            //     trouverez la copie de ma carte ci-joint » → ci-jointe. Devant le nom ou en tête (« Veuillez
            //     trouver ci-joint la facture », « Ci-joint les documents »), ils restent invariables.
            const ci = /^ci-(joint|inclus|annexé)(e?s?)$/.exec(lower.replace(/inclu(se?s?)$/, "inclus$1").replace(/^ci-incluss?$/, "ci-inclus"));
            if (ci && i >= 2 && !tokens[i - 1].punct && (!next || next.punct)) {
                let group = null;
                for (let s = i - 1; s >= 0 && i - s <= 12 && !(tokens[s].punct && !/^[°/\\]$/.test(tokens[s].text)); s--) {
                    if (C11PP_DETS[tokens[s].lower]) {
                        const g = c11ppGroup(tokens, s, i);
                        if (g && g.end === i && g.head >= 0) {
                            group = g;
                        }
                    }
                }
                const candidates = group ? group.nouns.filter((n) => n.number && (!n.bare || n.number === "p") && !c11ppLocution(tokens, n)) : [];
                const stem = ci[1];
                const formOf = (g, n) => (stem === "inclus" ? { "m:s": "ci-inclus", "m:p": "ci-inclus", "f:s": "ci-incluse", "f:p": "ci-incluses" } : { "m:s": `ci-${stem}`, "f:s": `ci-${stem}e`, "m:p": `ci-${stem}s`, "f:p": `ci-${stem}es` })[`${g}:${n}`];
                const fits = (n) => (n.gender ? [n.gender] : ["m", "f"]).some((g) => formOf(g, n.number) === lower);
                if (candidates.length && !candidates.some(fits)) {
                    const forms = [...new Set(candidates.flatMap((n) => (n.gender ? [n.gender] : ["m", "f"]).map((g) => formOf(g, n.number))))].filter((f) => f !== lower);
                    if (forms.length) {
                        add(token, token.end, forms, `Placé après le nom, « ci-joint » s'accorde avec lui : « ${forms[0]} ».`, "accord_attribut");
                    }
                }
            }

            // R8. Participe épithète séparé de son nom par un nom propre, un sigle ou un numéro : « mes
            //     fichiers Excel partagé » → partagés ; « Les serveurs Linux installé hier » → installés.
            //     Grammalecte ne relie plus le participe au nom. Seulement un groupe simple (déterminant, nom,
            //     nom propre), le participe suivi de la fin, d'une préposition, d'un adverbe ou d'un temps.
            const after = tokens[i + 1];
            if (participle && i >= 3 && /^(?:\p{Lu}|\d)/u.test(tokens[i - 1].text) && !tokens[i - 1].punct && !has(tokens[i - 1], /:[VG]/) && !C11PP_DETS[text(i - 1)]
                && (!after || after.punct || (PREPOSITIONS.has(after.lower) && !["de", "d'"].includes(after.lower)) || c11ppAdverb(after) || isTimeComplement(tokens, i + 1))) {
                for (let s = i - 2; s >= 0 && i - s <= 4; s--) {
                    if (!C11PP_DETS[text(s)] || ["au", "aux", "du"].includes(text(s))) {
                        continue;
                    }
                    if (text(s) === "une" && text(s + 1) === "fois") {
                        break;  // « Une fois Windows installé » : conjonction, le nom vient après
                    }
                    const g = c11ppGroup(tokens, s, i);
                    if (g && g.end === i && g.nouns.length === 1 && g.head === i - 2 && g.number && !c10Agrees(token, g.gender, g.number) && !(s > 0 && ["de", "d'"].includes(text(s - 1)))) {
                        const forms = c10Forms(token, g.gender, g.number);
                        if (forms.length) {
                            add(token, token.end, forms, `Le participe se rapporte à « ${tokens[g.head].text} » : « ${forms[0]} ».`, "ppas_pluriel");
                        }
                    }
                    break;
                }
            }

            // Vetos sur Grammalecte.
            // V1. Participe après une chaîne de compléments, accordé avec un nom d'avant : « les frais de remise
            //     en état évoqués » (frais), « la sortie de l'école en car prévue » (sortie). Grammalecte
            //     l'accordait avec le dernier nom. Pas quand le dernier nom suit « de » (« un kilo de pommes
            //     pourries ») : V3 du tour 1, étendu à toute la chaîne.
            if (participle && i >= 3 && has(tokens[i - 1], /:N/) && !tokens[i - 1].punct) {
                let group = null;
                for (let s = i - 2; s >= 0 && i - s <= 14 && !(tokens[s].punct && !/^[°/\\]$/.test(tokens[s].text)); s--) {
                    if (C11PP_DETS[tokens[s].lower]) {
                        const g = c11ppGroup(tokens, s, i);
                        if (g && g.end === i && g.nouns.length >= 2) {
                            group = g;
                        }
                    }
                }
                const lastNoun = group ? group.nouns.at(-1) : null;
                if (lastNoun && lastNoun.k === i - 1 && !["de", "d'", "du", "des"].includes(lastNoun.link) && !c10Agrees(token, lastNoun.gender, lastNoun.number)
                    && group.nouns.slice(0, -1).some((n) => !n.bare && n.number && c10Agrees(token, n.gender, n.number))) {
                    vetoes.push({ start: tokens[i - 1].start, end: token.end, rule: /gn_/, inside: true });
                }
            }
            // V2. Attribut pluriel d'un sujet pluriel (coordonné, ou séparé du verbe par une incise : « Les
            //     combats, eux, devienne vite répétitifs », « la rigueur et l'écoute des usagers était
            //     indissociables ») : c'est le verbe qui est faux, pas l'attribut (V5 du tour 1, étendu).
            if (C10_ETRE[lower] === "s" || (has(token, /:V[^/]*:3s/) && morph(token).some((m) => /:V/.test(m) && ["devenir", "rester", "sembler", "paraître", "demeurer"].includes(lemmaOf(m))))) {
                const e = c11ppSubjectEnd(tokens, i);
                const subject = c11ppCoordinated(tokens, e) ?? c11ppSubject(tokens, i);
                let a = i + 1;
                while (tokens[a] && c11ppAdverb(tokens[a])) {
                    a++;
                }
                if (subject && subject.number === "p" && tokens[a] && has(tokens[a], /:[AQ]/) && c10Agrees(tokens[a], subject.gender, "p")) {
                    vetoes.push({ start: tokens[a].start, end: tokens[a].end, rule: /ppas_être_accord_sing|gn_/ });
                }
            }
            // V3. « que » complétive (« Il a prévenu les enfants que nous avions gagné », « J'ai expliqué à mes
            //     collègues que j'avais terminé »), mise en relief d'un complément prépositionnel (« C'est à ses
            //     cousins qu'il a écrit »), ou participe suivi de « à », « de » + infinitif (« les dossiers que
            //     j'ai eu à traiter ») : « que » n'est pas le complément direct du participe, invariable.
            const rel = ["que", "qu'"].includes(lower) && i >= 2 ? c11ppRelativeParticiple(tokens, i) : null;
            if (rel && !rel.inverted) {
                const p = rel.p;
                const pp = tokens[p];
                // Les règles d'accord des relatives d'Aria (R12, P8) ne connaissent pas ces cas (« Il a dit à sa
                // mère qu'il avait réussi » → réussie) : leur alerte est retirée avec celle de Grammalecte.
                const drop = () => {
                    vetoes.push({ start: pp.start, end: pp.end, rule: /ppas/ });
                    for (let n = outils.currentResults.length - 1; n >= 0; n--) {
                        if (outils.currentResults[n].start === pp.start && /_ppas_relative$/.test(outils.currentResults[n].rule)) {
                            outils.currentResults.splice(n, 1);
                        }
                    }
                };
                let d = i - 1;
                while (d > 0 && i - d <= 6 && !tokens[d].punct && !C11PP_DETS[text(d)]) {
                    d--;
                }
                if (morph(pp).every((m) => !/:Q/.test(m) || /:Q[^/]*:m:[si]/.test(m))) {
                    const completive = C11PP_DETS[text(d)] && c11ppCompletive(tokens, d);
                    const infinitive = ["à", "de", "d'"].includes(text(p + 1)) && has(tokens[p + 2], /:Y/) && !(text(p + 2) === "partir" && ["de", "d'", "du", "des"].includes(text(p + 3)));
                    // Mise en relief d'un complément prépositionnel : « C'est à ses cousins qu'il a écrit ».
                    const prepositional = (PREPOSITIONS.has(text(d - 1)) ? d - 1 : ["au", "aux", "du", "des"].includes(text(d)) ? d : -1);
                    const cleft = prepositional > 1 && BE_FORMS.has(text(prepositional - 1)) && ["c'", "ce"].includes(text(prepositional - 2));
                    if (completive || infinitive || cleft) {
                        drop();
                    }
                }
                // V5. Après une préposition composée (« un appartement près de la gare qu'il a rénové », « un
                //     restaurant près des quais que mon frère a découvert »), l'antécédent peut être le nom
                //     d'avant : si le participe s'accorde avec lui et pas avec le plus proche, les alertes sont
                //     retirées.
                const de = ["de", "d'"].includes(text(d - 1)) ? d - 1 : ["du", "des"].includes(text(d)) ? d : -1;
                const link = de > 0 ? tokens[de - 1] : null;
                const compound = !!link && !link.punct && ((has(link, /:[WR]/) && !has(link, /:[VN]/)) || (has(link, /:N/) && !has(link, /:V/) && ["à", "en"].includes(text(de - 2))));
                // Campagne 13 : après toute préposition (« un gâteau à la crème que j'ai fait », « le portrait de ma mère
                // que j'ai peint ») : les deux accords se défendent, rien n'est signalé.
                const joined = PREPOSITIONS.has(text(d - 1)) || de === d - 1 ? d - 1 : ["du", "des", "au", "aux"].includes(text(d)) ? d : -1;
                const before = compound ? de - 1 - (["à", "en"].includes(text(de - 2)) && has(link, /:N/) ? 1 : 0) : joined;
                let earlier = null;
                for (let k = before - 1; before > 0 && k >= 0 && before - k <= 8 && !tokens[k].punct; k--) {
                    const g = C11PP_DETS[text(k)] ? c11ppGroup(tokens, k, before) : null;
                    if (g && g.end === before) {
                        earlier = g;
                        break;
                    }
                }
                const near = C11PP_DETS[text(d)] ? c11ppGroup(tokens, d, text(i - 1) === "," ? i - 1 : i) : null;
                if (earlier && c10Agrees(pp, earlier.gender, earlier.number) && !(near && c10Agrees(pp, near.gender, near.number))) {
                    drop();
                }
            }
            // V4. « avoir vue sur », « avoir prise sur » : noms, pas participes (« La maison a vue sur la mer »).
            if (["vue", "prise"].includes(lower) && AVOIR_FORMS.has(text(i - 1)) && text(i + 1) === "sur") {
                vetoes.push({ start: token.start, end: token.end, rule: /ppas/ });
            }
        });
    }

    // --- Campagne 12 (15/12/2026) : participes passés, tour 3 ---
    // Les tours 1 et 2 apprenaient des phrases. Ce tour vise les mécanismes, lus sur des milliers de fautes
    // injectées dans des phrases de Tatoeba :
    //   - le participe d'un verbe pronominal est accordé avec le sujet ou reste invariable (masculin
    //     singulier), jamais autre chose : il suffit de trouver le sujet, quel qu'il soit (pronom, sujet
    //     neutre « ce qui », « ça », « tout », « rien », prénom, groupe nominal, antécédent de « qui »,
    //     sujet inversé, sujet du verbe coordonné d'avant) ;
    //   - un complément direct placé après le participe pronominal le laisse invariable ;
    //   - avec « être », le sujet que le tour 2 ne lisait pas : quantité (« de nombreuses personnes »,
    //     « des milliers de personnes »), prénom, sujet neutre, sujet du verbe coordonné d'avant ;
    //   - le complément direct placé avant avoir : « quel », « lequel », « combien de » dans les tournures
    //     que homophones.js ne lit pas, « les » suivi de « lui », « leur » (Grammalecte ne le voit plus),
    //     « nous » complément direct d'un verbe qui en prend un.
    // Le tour 2 (campagne 11) est aussi retouché : antécédent de « que » après « un des », « passer » + durée,
    // « faire » sans infinitif, nom propre en plusieurs mots, participe en incise suivi d'un complément de
    // temps ; mise en relief « ce n'est … que » épargnée.

    // Sujets neutres : le participe reste au masculin singulier (« ça s'est passé », « rien ne s'est
    // produit », « tout s'est bien passé »).
    const C12PP_NEUTRAL = new Set(["ça", "cela", "ceci", "rien", "tout"]);

    const C12PP_PRONOUNS = { il: ["m", "s"], elle: ["f", "s"], ils: ["m", "p"], elles: ["f", "p"] };

    const C12PP_DEMONSTRATIVES = { celui: ["m", "s"], celle: ["f", "s"], ceux: ["m", "p"], celles: ["f", "p"] };

    const C12PP_QUEL = { quel: ["m", "s"], quelle: ["f", "s"], quels: ["m", "p"], quelles: ["f", "p"] };

    // Mots après lesquels le sujet suit le verbe (« Comment s'est passé l'examen ? », « la ville où s'est
    // produite l'explosion ») : le groupe placé après le participe est le sujet.
    const C12PP_INVERSION = new Set(["comment", "où", "quand", "pourquoi"]);

    // Verbes pronominaux suivis d'un attribut (« elle s'est montrée une hôtesse parfaite », « il s'est
    // déclaré prêt ») : le groupe qui suit n'est pas un complément direct.
    const C12PP_ATTRIBUTIVE = new Set(["montrer", "révéler", "avérer", "déclarer", "dire", "proclamer", "sentir", "croire", "trouver", "retrouver", "voir", "considérer", "estimer", "juger",
        "présenter", "classer", "placer", "affirmer", "avouer", "vouloir", "prétendre", "savoir", "constituer", "ériger", "poser", "nommer", "appeler", "surnommer", "baptiser", "sacrer",
        "couronner", "désigner", "rendre", "imaginer", "reconnaître", "faire", "laisser"]);

    // Verbes dont le pronominal prend une partie du corps pour complément direct (« il s'est cassé la
    // jambe », « elle s'est lavé les cheveux ») ; ailleurs, « la tête basse » est une apposition (« il
    // s'est éloigné la tête basse »).
    const C12PP_BODY_VERBS = new Set(["casser", "couper", "laver", "brosser", "raser", "teindre", "cogner", "fouler", "fracturer", "tordre", "blesser", "brûler", "écorcher", "gratter", "frotter",
        "essuyer", "sécher", "maquiller", "peigner", "coiffer", "limer", "ronger", "mordre", "arracher", "crever", "percer", "tatouer", "épiler", "serrer", "masser", "boucher", "démettre",
        "déboîter", "luxer", "briser", "fendre", "ouvrir", "entailler", "piquer", "pincer", "rincer", "nettoyer", "vernir", "peindre", "friser", "lisser", "tresser", "abîmer", "esquinter",
        "ruiner", "user", "mouiller", "salir", "écraser", "tailler", "faire", "remplir", "tenir", "mettre", "poser", "passer", "toucher", "caresser", "cacher", "couvrir", "enduire",
        "protéger", "bander", "panser", "soigner", "regarder", "étirer", "frictionner", "chauffer", "réchauffer", "rafraîchir", "curer", "tâter", "voiler", "fracasser", "ébouillanter",
        "égratigner", "érafler", "griffer", "taper", "heurter", "claquer", "coincer", "tirer", "plâtrer", "opérer", "examiner", "disloquer", "lécher", "sucer", "mordiller",
        "froisser", "ronger", "pourlécher"]);

    const C12PP_BODY_PARTS = new Set([...BODY_PARTS, "crâne", "coccyx", "coude", "coudes", "oreille", "ventre", "gorge", "poitrine", "front", "bouche", "joue", "joues", "langue", "pouce",
        "pouces", "orteil", "orteils", "hanche", "hanches", "côte", "côtes", "nuque", "ongle", "cils", "sourcils", "paupières", "mâchoire", "menton", "cuisse", "cuisses", "mollet",
        "talon", "talons", "poing", "poings", "peau", "estomac", "vessie", "ménisque", "tendon", "ligament", "clavicule", "colonne", "frange", "moustache", "barbe", "santé"]);

    // Déterminants d'un groupe qui peut être complément direct après le participe (« s'est acheté une
    // voiture », « s'est brûlé un doigt ») ; « le », « la », « les » ouvrent plus souvent un complément de
    // temps ou une apposition, et ne comptent que devant une partie du corps.
    const C12PP_COD_DETS = new Set(["un", "une", "mon", "ton", "son", "ma", "ta", "sa", "mes", "tes", "ses", "notre", "votre", "nos", "vos", "leur", "leurs", "ce", "cet", "cette", "ces"]);

    // « des » + nom complément direct (« il s'est attiré des ennuis ») : seulement avec ces verbes ; ailleurs,
    // « des » est souvent « de les » (« elle s'est éloignée des côtes »).
    const C12PP_DES_VERBS = new Set([...PARTITIVE_VERBS, "attirer", "donner", "offrir", "payer", "procurer", "créer", "fabriquer", "construire", "faire", "forger", "échanger", "envoyer", "écrire",
        "poser", "accorder", "réserver", "imposer", "fixer", "lancer", "tailler", "promettre", "jurer", "raconter", "souhaiter", "partager", "verser"]);

    // Verbes qui prennent leur complément direct après « nous » même si le dictionnaire leur donne aussi
    // une construction indirecte (« elle nous a entendus », « il nous a lâchés », « ils nous ont aidés »).
    const C12PP_PERSON_DIRECT = new Set(["entendre", "lâcher", "frapper", "autoriser", "aider", "appeler", "regarder", "abandonner", "amener", "obliger", "laisser", "battre", "attendre", "voir",
        "suivre", "rejoindre", "accompagner", "quitter"]);

    // Verbes dont « nous » placé avant est d'ordinaire le complément indirect (« il nous a dit », « elle
    // nous a donné », « il nous a interdit de sortir ») : jamais d'accord. Aussi « foutre », familier, dont
    // le participe sert d'adjectif figé (« c'est foutu ») et ne s'accorde guère à l'oral (corpus de
    // Grammalecte : « celle qui nous a foutu dans la merde »).
    const C12PP_PERSON_INDIRECT = new Set(["dire", "demander", "écrire", "donner", "offrir", "envoyer", "prêter", "rendre", "montrer", "expliquer", "apprendre", "enseigner", "promettre", "proposer",
        "permettre", "interdire", "défendre", "conseiller", "ordonner", "suggérer", "recommander", "reprocher", "pardonner", "confier", "annoncer", "raconter", "servir", "acheter", "vendre",
        "payer", "apporter", "rapporter", "faire", "accorder", "attribuer", "céder", "souhaiter", "transmettre", "communiquer", "adresser", "indiquer", "signaler", "rappeler", "lire", "chanter",
        "jouer", "préparer", "cuisiner", "réserver", "procurer", "fournir", "livrer", "remettre", "passer", "tendre", "lancer", "jeter", "crier", "poser", "imposer", "épargner", "éviter",
        "fixer", "cacher", "voler", "prendre", "arracher", "enlever", "retirer", "confisquer", "emprunter", "refuser", "garantir", "assurer", "jurer", "avouer", "dissimuler", "présenter",
        "soumettre", "destiner", "dédier", "consacrer", "expédier", "coûter", "valoir", "répondre", "téléphoner", "parler", "mentir", "louer", "verser", "distribuer", "laisser", "falloir", "foutre"]);

    // « nous » complément direct suivi de « à » + infinitif (« ils nous ont forcés à partir ») ou de « de »
    // + infinitif (« il nous a avertis de ne pas entrer »).
    const C12PP_A_INFINITIVE = new Set(["forcer", "obliger", "contraindre", "autoriser", "inviter", "encourager", "pousser", "aider", "habituer", "inciter", "amener", "condamner", "décider", "engager",
        "exhorter", "entraîner", "accoutumer", "astreindre", "convier", "réduire", "initier", "mobiliser", "appeler"]);

    const C12PP_DE_INFINITIVE = new Set(["avertir", "empêcher", "prier", "remercier", "accuser", "féliciter", "charger", "convaincre", "persuader", "menacer", "supplier", "excuser", "soupçonner",
        "dissuader", "prévenir", "blâmer", "dispenser", "libérer", "priver", "informer", "aviser", "implorer", "conjurer", "sommer"]);

    // Verbes qui ne s'accordent jamais avec « les » placé avant : sans complément direct (durée, prix),
    // ou modal à infinitif sous-entendu (« il les lui a donnés comme il a pu »).
    const C12PP_NO_LES = new Set(["pouvoir", "devoir", "vouloir", "falloir", "coûter", "valoir", "peser", "mesurer", "durer", "sembler", "paraître"]);

    // Prénom (« Tom », « Marie ») ou nom précédé d'un titre (« M. Sato », « Mme Lefèvre ») en k :
    // { gender, number: "s" } ou null. Le genre vient du dictionnaire (« Tom » :M1:m, « Marie » :M1:f) ou
    // du titre ; un prénom épicène (« Camille », « Dominique ») a un genre inconnu. Pas un nom en plusieurs
    // mots (« Van Gogh », « Che Guevara ») : le genre du dernier ne dit rien.
    function c12ppName(tokens, k) {
        const t = tokens[k];
        if (!t || t.punct || !/^\p{Lu}\p{Ll}+$/u.test(t.text)) {
            return null;
        }
        const names = morph(t).filter((m) => /:M[12]/.test(m));
        const prev = tokens[k - 1];
        const title = prev?.text === "." && ["M", "Mr"].includes(tokens[k - 2]?.text) ? "m"
            : ["Monsieur", "Mr"].includes(prev?.text) ? "m" : ["Mme", "Madame", "Mlle", "Mademoiselle"].includes(prev?.text) ? "f" : null;
        if (!names.length && !title) {
            return null;
        }
        if (!title && prev && !prev.punct && /^\p{Lu}/u.test(prev.text)) {
            return null;
        }
        const gender = names.length && names.every((m) => /:m/.test(m)) ? "m" : names.length && names.every((m) => /:f/.test(m)) ? "f" : null;
        return { gender: title ?? gender, number: "s" };
    }

    // Le mot en k peut-il précéder un sujet ? Début de phrase, ponctuation, mot qui ouvre une proposition,
    // titre (« M. Sato »).
    const c12ppBeforeSubject = (tokens, k) => k < 0 || tokens[k].punct || C11PP_OPENERS.has(tokens[k].lower) || ["Mme", "Madame", "Mlle", "Mademoiselle", "Monsieur", "Mr"].includes(tokens[k].text);

    // Sujet du verbe pronominal dont le pronom réfléchi est en r (« se », « s' »), le participe en p, au
    // nombre « number » de l'auxiliaire. Renvoie { gender, number, kind, s, nouns, label } ou null :
    // « nouns », les accords possibles ({ gender, number }) ; « s », le début du sujet ; « kind » :
    // "pronom", "neutre", "prénom", "groupe", "qui", "inversé", "coordonné". Le nombre du sujet doit être
    // celui de l'auxiliaire : sinon, le sujet n'est pas sûr.
    function c12ppSubject(tokens, r, p, number) {
        const text = (k) => c11ppText(tokens, k);
        const e = ["ne", "n'"].includes(text(r - 1)) ? r - 1 : r;
        const k = e - 1;
        const t = tokens[k];
        const w = text(k);
        const label = (from, to) => tokens.slice(from, to).map((u) => u.text).join(" ").replace(/' /g, "'");
        // Accords possibles : les noms du sujet (noyau, compléments) au nombre du verbe.
        const make = (gender, num, kind, s, nouns = null) => (num === number ? { gender, number: num, kind, s, nouns: (nouns ?? [{ gender, number: num }]).filter((n) => n.number === number), label: label(s, e) } : null);
        if (!t || t.punct) {
            return null;
        }
        // Second membre d'un sujet coordonné (« Mathilde et Bastien s'est rencontrés » : la faute est sur le
        // verbe) : le sujet n'est pas ce seul mot.
        if (["et", "ou", "ni"].includes(text(k - 1)) && tokens[k - 2] && !tokens[k - 2].punct && (has(tokens[k - 2], /:[NMG]/) || /^\p{Lu}/u.test(tokens[k - 2].text))) {
            return null;
        }
        // Pas un pronom tonique après une préposition (« le garçon qui jouait avec elle s'est blessé »).
        if (C12PP_PRONOUNS[w]) {
            return PREPOSITIONS.has(text(k - 1)) || C10_PREPS.has(text(k - 1)) ? null : make(...C12PP_PRONOUNS[w], "pronom", k);
        }
        // « on » : masculin singulier, ou pluriel quand il vaut « nous » (« on s'est bien amusées ») ; jamais
        // féminin singulier dans Tatoeba (aucune phrase sur 700 000).
        if (w === "on" && number === "s") {
            return { gender: "m", number: "s", kind: "on", s: k, nouns: [{ gender: "m", number: "s" }, { gender: null, number: "p" }], label: "on" };
        }
        // Le pronom neutre ouvre la proposition : pas complément d'un verbe ou d'une préposition (« La femme qui
        // faisait ça est partie », « De cela a toujours été faite notre vie »).
        const opens = (b) => c12ppBeforeSubject(tokens, b) || text(b) === "comme" || (has(tokens[b], /:W/) && !has(tokens[b], /:[VNR]/));
        if (C12PP_NEUTRAL.has(w) && (opens(k - 1) || (text(k - 1) === "le" && w === "tout" && opens(k - 2)))) {
            return make("m", "s", "neutre", text(k - 1) === "le" ? k - 1 : k);
        }
        // « quelque chose s'est produit », « quelque chose d'étrange s'est passé ».
        if (w === "chose" && text(k - 1) === "quelque" && opens(k - 2)) {
            return make("m", "s", "neutre", k - 1);
        }
        if (has(t, /:A/) && ["de", "d'"].includes(text(k - 1)) && text(k - 2) === "chose" && text(k - 3) === "quelque" && opens(k - 4)) {
            return make("m", "s", "neutre", k - 3);
        }
        if (w === "qui") {
            const before = text(k - 1);
            // « ce qui s'est passé », « qu'est-ce qui s'est passé ».
            if (["ce", "est-ce"].includes(before)) {
                return make("m", "s", "neutre", before === "est-ce" && text(k - 2) === "qu'" ? k - 2 : k - 1);
            }
            if (C12PP_DEMONSTRATIVES[before]) {
                return make(...C12PP_DEMONSTRATIVES[before], "qui", k - 1);
            }
            // Antécédent nominal : les noms de la chaîne avant « qui » dont le nombre va avec le verbe, tous de
            // même genre (« le feu qui s'est déclaré », « les garçons du quartier qui se sont moqués de moi »).
            const chain = c11ppChainBefore(tokens, k);
            const nouns = chain ? chain.group.nouns.filter((n) => n.number && (!n.bare || n.number === "p") && !c11ppLocution(tokens, n)) : [];
            const matching = nouns.filter((n) => n.number === number && !C11PP_COLLECTIVE.has(text(n.k)) && !C11PP_COLLECTIVE.has(text(n.k).replace(/s$/, "")) && !isAcronym(tokens[n.k]));
            const genders = new Set(matching.map((n) => n.gender));
            // Après « de », le groupe peut compléter un nom d'avant (« la directrice de l'école qui ») ; pas
            // après un verbe ou « rien » (« ne rien savoir de l'incident qui s'est produit »).
            const ofNoun = chain && chain.group.s > 1 && ["de", "d'"].includes(text(chain.group.s - 1)) && !has(tokens[chain.group.s - 2], /:[VG]/);
            if (matching.length && genders.size === 1 && !genders.has(null) && !ofNoun) {
                return make(matching[0].gender, number, "qui", chain.group.s, nouns);
            }
            return null;
        }
        // « Quel incident s'est produit ? », « Combien d'avions se sont écrasés ? ».
        if (has(t, /:N/) && C12PP_QUEL[text(k - 1)] && c12ppBeforeSubject(tokens, k - 2)) {
            const [g, n] = C12PP_QUEL[text(k - 1)];
            return make(c10NounGender(t) ?? g, n, "quel", k - 1);
        }
        if (has(t, /:N[^/]*:[pi]/) && ["de", "d'"].includes(text(k - 1)) && text(k - 2) === "combien") {
            return make(c10NounGender(t), "p", "quel", k - 2);
        }
        // Sujet inversé : « Comment s'est passé l'examen ? », « Où s'est produit l'accident ? ».
        if (C12PP_INVERSION.has(w)) {
            const name = c12ppName(tokens, p + 1);
            const after = name ? p + 2 : c11ppGroup(tokens, p + 1, tokens.length)?.end ?? -1;
            if (after > p + 1 && (!tokens[after] || (tokens[after].punct && tokens[after].text !== "-"))) {
                if (name) {
                    return make(name.gender, "s", "inversé", p + 1);
                }
                const g = c11ppGroup(tokens, p + 1, tokens.length);
                if (g.number && !C11PP_COLLECTIVE.has(text(g.head)) && !["et", "ou", "ni"].includes(text(g.end))) {
                    return make(g.gender, g.number, "inversé", p + 1, g.nouns.filter((n) => n.number && (!n.bare || n.number === "p")));
                }
            }
            return null;
        }
        const name = c12ppName(tokens, k);
        if (name && c12ppBeforeSubject(tokens, k - 1)) {
            return make(name.gender, "s", "prénom", k);
        }
        // Verbe coordonné au précédent, qui partage son sujet : « Il a glissé sur la neige et s'est foulé
        // le pied », « Le vieil homme a glissé, est tombé, et s'est cogné la tête ». Le sujet ouvre la phrase
        // et rien entre lui et « et » n'ouvre une autre proposition.
        if (w === "et") {
            let s0 = k;
            while (s0 > 0 && !/^[.!?;:]$/.test(tokens[s0 - 1].text)) {
                s0--;
            }
            const inner = tokens.slice(s0 + 1, k);
            if (inner.some((u) => SUBJECTS.has(u.lower) || ["que", "qu'", "qui", "dont", "où", "et", "ou", "mais", "si", "quand", "lorsque", "lorsqu'", "comme", "car"].includes(u.lower))) {
                return null;
            }
            let subject = null;
            let v = -1;
            if (C12PP_PRONOUNS[text(s0)]) {
                subject = { gender: C12PP_PRONOUNS[text(s0)][0], number: C12PP_PRONOUNS[text(s0)][1], s: s0 };
                v = s0 + 1;
            } else if (c12ppName(tokens, s0)) {
                subject = { ...c12ppName(tokens, s0), s: s0 };
                v = s0 + 1;
            } else {
                const g = c11ppGroup(tokens, s0, k);
                if (g && g.number && !C11PP_COLLECTIVE.has(text(g.head))) {
                    subject = { gender: g.gender, number: g.number, s: s0 };
                    v = g.end;
                }
            }
            while (v > 0 && ["ne", "n'", "y", "en", "me", "m'", "te", "t'", "se", "s'", "lui", "leur", "le", "la", "les", "l'"].includes(text(v))) {
                v++;
            }
            if (subject && v > 0 && c11ppFiniteVerb(tokens[v]) && has(tokens[v], new RegExp(`:V[^/]*:3${subject.number}`))) {
                // Attribut nominal du premier verbe, qui désigne la même chose que le sujet : l'accord avec lui se lit
                // aussi (« L'anglais est une langue universelle et est utilisée partout »).
                let a = v + 1;
                while (BE_FORMS.has(text(v)) && tokens[a] && c11ppAdverb(tokens[a])) {
                    a++;
                }
                const attribute = BE_FORMS.has(text(v)) && C11PP_DETS[text(a)] ? c11ppGroup(tokens, a, k) : null;
                return make(subject.gender, subject.number, "coordonné", subject.s, [{ gender: subject.gender, number: subject.number }, ...(attribute ? attribute.nouns : [])]);
            }
            return null;
        }
        const g = c11ppSubject(tokens, r);
        if (g && g.number) {
            return make(g.gender, g.number, "groupe", g.s, g.nouns.filter((n) => n.number && (!n.bare || n.number === "p")));
        }
        return null;
    }

    // Complément direct placé juste après le participe pronominal en i (« s'est brûlé un doigt », « s'est
    // cassé la jambe », « s'est attiré des ennuis ») : le pronom est alors complément indirect et le
    // participe reste invariable. Pas un complément de temps (« s'est mariée un samedi », « une nouvelle
    // fois »), « l'un l'autre », « un peu », ni l'attribut des verbes qui en prennent un (« s'est montrée
    // une hôtesse parfaite »), ni une apposition (« s'est éloignée la tête basse »).
    function c12ppDirectAfter(tokens, i, lemma) {
        const text = (k) => c11ppText(tokens, k);
        const a = tokens[i + 1];
        if (!a || a.punct || isTimeComplement(tokens, i + 1)) {
            return false;
        }
        if (["le", "la", "les", "l'"].includes(a.lower)) {
            const part = tokens[i + 2];
            const next = tokens[i + 3];
            return !!part && C12PP_BODY_PARTS.has(part.lower) && C12PP_BODY_VERBS.has(lemma)
                && !(next && !next.punct && has(next, /:[AQ]/) && !has(next, /:[NVG]/) && !/^(?:droite?s?|gauches?)$/.test(next.lower));
        }
        if (C12PP_ATTRIBUTIVE.has(lemma) && lemma !== "faire") {
            return false;
        }
        const det = lemma === "faire" ? ["un", "une", "des"].includes(a.lower) : C12PP_COD_DETS.has(a.lower) || (a.lower === "des" && C12PP_DES_VERBS.has(lemma));
        if (!det) {
            return false;
        }
        const g = c11ppGroup(tokens, i + 1, tokens.length);
        if (!g || !has(tokens[g.head], /:N/) || g.nouns.some((n) => c11ppTimeLike(tokens[n.k]) || c11ppTimeLike({ lower: text(n.k).replace(/-(?:là|ci)$/, "") }))) {
            return false;
        }
        return !/^(?:fois|peu)$/.test(text(g.head)) && !tokens.slice(i + 2, g.head).some((t) => t.lower === "fois");
    }

    // Le groupe placé après le participe pronominal en i n'est sûrement pas un complément direct :
    // complément de temps (« une bonne heure », « une nouvelle fois », « une partie de la nuit »), « un
    // peu », attribut d'un verbe qui en prend un (« s'est montrée une hôtesse parfaite »), apposition
    // (« s'est éloignée la tête basse », « s'est assise la tête entre les mains »), « un contre un ». Plus
    // étroit que l'inverse de c12ppDirectAfter : une partie du corps qui finit la phrase reste un complément
    // direct, même avec un verbe absent de la liste (« elle s'est disloqué l'épaule ») ; un attribut s'ouvre
    // par « un », « une », « des », et un possessif garde le complément direct (« ils se sont montré leurs
    // photos »).
    function c12ppNotDirect(tokens, i, lemma) {
        const a = tokens[i + 1];
        if (!a || a.punct) {
            return false;
        }
        if (isTimeComplement(tokens, i + 1)) {
            return true;
        }
        if (["le", "la", "les", "l'"].includes(a.lower)) {
            const next = tokens[i + 3];
            return C12PP_BODY_PARTS.has(c11ppText(tokens, i + 2)) && !C12PP_BODY_VERBS.has(lemma) && !!next && !next.punct;
        }
        if (!C12PP_COD_DETS.has(a.lower) && a.lower !== "des") {
            return false;
        }
        if (C12PP_ATTRIBUTIVE.has(lemma) && lemma !== "faire" && ["un", "une", "des"].includes(a.lower)) {
            return true;
        }
        const g = c11ppGroup(tokens, i + 1, tokens.length);
        return !g || /^(?:fois|peu)$/.test(c11ppText(tokens, g.head)) || tokens.slice(i + 2, g.head).some((t) => t.lower === "fois") || g.nouns.some((n) => c11ppTimeLike(tokens[n.k]));
    }

    // Sujet de quantité qui ouvre la proposition et finit en e : « de nombreuses personnes », « beaucoup
    // de touristes », « tant de personnes », « la plupart des élèves », « des milliers de personnes », « plus
    // d'un million de tonnes de charbon ». Renvoie le groupe du nom compté (au pluriel, genre connu), ou null.
    const C12PP_QUANTITY_WORDS = new Set(["beaucoup", "peu", "trop", "tant", "assez", "combien", "énormément", "tellement", "plein", "nombre", "moins", "plus"]);

    const C12PP_COUNT_NOUNS = /^(?:milliers?|centaines?|dizaines?|millions?|milliards?|douzaines?|vingtaines?|trentaines?|quarantaines?|cinquantaines?)$/;

    function c12ppCounted(tokens, e) {
        const text = (k) => c11ppText(tokens, k);
        let j = c11ppOpener(tokens, e) + 1;
        while (j < e - 1 && c11ppAdverb(tokens[j]) && !C12PP_QUANTITY_WORDS.has(text(j))) {
            j++;  // « Déjà », « Heureusement »
        }
        const de = (k) => ["de", "d'"].includes(text(k));
        // « des milliers de », « plusieurs centaines de », « plus d'un million de », « deux millions de ».
        let c = j;
        if (text(c) === "plus" && text(c + 1) === "d'" && text(c + 2) === "un") {
            c += 3;
        } else if (["des", "quelques", "plusieurs", "un", "une"].includes(text(c)) || C10_NUMERAL.test(text(c))) {
            c++;
        }
        const counted = c > j && C12PP_COUNT_NOUNS.test(text(c)) && de(c + 1);
        const q = counted ? c + 2
            : de(j) && ["nombreux", "nombreuses"].includes(text(j + 1)) ? j + 2
                : C12PP_QUANTITY_WORDS.has(text(j)) && de(j + 1) ? j + 2
                    : text(j) === "bon" && text(j + 1) === "nombre" && de(j + 2) ? j + 3
                        : text(j) === "la" && text(j + 1) === "plupart" ? (text(j + 2) === "des" ? j + 2 : de(j + 2) ? j + 3 : -1) : -1;
        if (q < 0 || q >= e) {
            return null;
        }
        const g = c11ppGroup(tokens, q, e, true);
        if (!g || g.end !== e || g.number !== "p" || !g.gender || C11PP_COLLECTIVE.has(text(g.head)) || c11ppTimeLike(tokens[g.head])) {
            return null;
        }
        return { ...g, nouns: g.nouns.filter((n) => n.number === "p") };
    }

    // Genre des noms pluriels de la phrase (et de la précédente) avant k : "f" ou "m" s'ils sont tous de ce
    // genre, null sinon. Sert à choisir la forme quand « les » reprend un nom qu'on ne voit pas.
    function c12ppPluralGender(tokens, k) {
        const start = (x) => {
            let s = x;
            while (s > 0 && !/^[.!?]$/.test(tokens[s - 1].text)) {
                s--;
            }
            return s;
        };
        let from = start(k);
        from = from > 1 ? start(from - 1) : from;
        const genders = new Set();
        for (let b = from; b < k; b++) {
            const t = tokens[b];
            if (!t.punct && !/^\p{Lu}/u.test(t.text) && has(t, /:N[^/]*:[pi]/) && !has(t, /:N[^/]*:s/)) {
                genders.add(c10NounGender(t) ?? "?");
            }
        }
        return genders.size === 1 && !genders.has("?") ? [...genders][0] : null;
    }

    // Ce que les tours 1 et 2 laissent passer sur les participes passés (banc des fautes injectées dans
    // Tatoeba, campagne 12). Chaque règle ne parle que là où aucune autre règle d'Aria n'a parlé.
    function campagne12Participes(tokens, push, line) {
        if (!hasConj) {
            return;
        }
        const add = (token, end, fix, message, rule, detail = "accord") => {
            if (!outils.currentResults.some((r) => r.start < end && token.start < r.end)) {
                push(token, end, fix, message, rule, detail);
            }
        };
        const text = (k) => tokens[k]?.lower ?? "";
        tokens.forEach((token, i) => {
            if (token.punct) {
                return;
            }
            const lower = token.lower;
            const next = tokens[i + 1];
            const participle = isParticiple(token) && /^\p{Ll}/u.test(token.text) && !has(token, /:[WD]/) && line[token.end] !== "-";

            // S1. Verbe pronominal : le participe s'accorde avec le sujet ou reste invariable, rien d'autre.
            //     « Ça s'est passée » → passé ; « ce qui s'est produite » → produit ; « Tom s'est blessée »
            //     → blessé ; « Il s'est attirée des ennuis » → attiré ; « Comment s'est passée l'examen ? »
            //     → passé ; « Le feu qui s'est déclenchée » → déclenché ; « Il a glissé et s'est foulée le
            //     pied » → foulé ; « Les hyènes se sont laissés caresser » → laissé. La correction : la forme
            //     invariable si le pronom est complément indirect (complément direct après, « parler »,
            //     « faire » ou « laisser » + infinitif), l'accord avec le sujet sinon.
            //     Épargne : un complément direct placé avant (« la robe qu'elle s'est achetée »), un sujet
            //     épicène (« l'enfant », « Camille ») pour le genre, « on » (« on s'est bien amusées »).
            // S2. Complément direct après le participe, quel que soit le sujet : « Van Gogh s'est coupée
            //     l'oreille » → coupé ; « Marie s'est teinte les cheveux » → teint. Voir c12ppDirectAfter.
            // S3. Participe resté invariable, sujet que les tours 1 et 2 ne trouvaient pas (prénom, sujet
            //     inversé, antécédent de « qui », « quel », « combien de », verbe coordonné) : « Comment se
            //     sont passé tes vacances ? » → passées ; « les garçons du quartier qui se sont moqué de moi »
            //     → moqués. Mêmes gardes que le tour 2 (R4) : rien après qui puisse être un complément direct,
            //     verbe dont le pronom est direct.
            if (participle) {
                let k = i - 1;
                while (k >= 0 && i - k <= 3 && (NEGATIONS.has(text(k)) || c11ppAdverb(tokens[k]))) {
                    k--;
                }
                const number = C10_ETRE[text(k)];
                const r = text(k - 1) === "y" ? k - 2 : k - 1;
                const entry = number && ["se", "s'"].includes(text(r)) ? participleEntry(token) : null;
                const lemma = entry ? lemmaOf(entry) : "";
                const inv = lemma ? conj.getConj(lemma, ":Q", ":m:s") : null;
                if (inv) {
                    const vtyp = conj.getVtyp(lemma) || "";
                    const subject = c12ppSubject(tokens, r, i, number);
                    // Complément direct placé avant le sujet : « la robe qu'elle s'est achetée ». Après « ce
                    // que », « qu'est-ce que », il reprend « ce » : masculin singulier.
                    const queAt = subject && ["que", "qu'"].includes(text(subject.s - 1)) ? subject.s - 1 : -1;
                    const neutralQue = queAt > 0 && ["ce", "est-ce"].includes(text(queAt - 1));
                    // « que » relatif après un nom (« la robe qu'elle ») ; pas la conjonction après un verbe (« je
                    // pense que », « qui vous dit qu'il », « il a dit qu'il » : « dit » est aussi un nom).
                    const verbBefore = queAt > 1 && has(tokens[queAt - 1], /:V/)
                        && (SUBJECTS.has(text(queAt - 2)) || OBJECT_PRONOUNS.has(text(queAt - 2)) || AVOIR_FORMS.has(text(queAt - 2)) || BE_FORMS.has(text(queAt - 2)));
                    const relativeQue = queAt >= 0 && !neutralQue && (queAt === 0 || tokens[queAt - 1].punct || (has(tokens[queAt - 1], /:[NA]/) && !c10FiniteOnly(tokens[queAt - 1]) && !verbBefore));
                    const infinitive = has(next, /:Y/) || (C10_CLITICS.has(text(i + 1)) && has(tokens[i + 2], /:Y/));
                    const indirect = INDIRECT_PRONOMINAL.has(lemma) || (["faire", "laisser"].includes(lemma) && infinitive);
                    // Un sujet trouvé avant le verbe (pas inversé) ; sinon, un nom juste avant (« Van Gogh », « Les
                    // frères et sœurs ») dans une proposition qui ne commence pas par une préposition (« Dans la
                    // salle s'est tenue une réunion » : le sujet suit).
                    const e0 = ["ne", "n'"].includes(text(r - 1)) ? r - 1 : r;
                    const last = tokens[e0 - 1];
                    const first = tokens[c11ppOpener(tokens, e0) + 1];
                    const nominalBefore = !!last && !last.punct && (last.lower === "on" || (e0 - 1 > 0 && (has(last, /:N/) || (/^\p{Lu}/u.test(last.text) && !has(last, /:[GW]/)))))
                        && !!first && !PREPOSITIONS.has(first.lower) && !C10_PREPS.has(first.lower) && !C12PP_INVERSION.has(first.lower) && !has(first, /:W/);
                    const subjectBefore = subject ? subject.kind !== "inversé" : nominalBefore;
                    // V1. Alerte « complément direct après » de la règle pronominale de homophones.js sur un groupe
                    //     qui n'en est sûrement pas un (c12ppNotDirect) : complément de temps (« s'est promenée une bonne heure »,
                    //     « s'est trompée une nouvelle fois »), attribut (« s'est montrée une hôtesse parfaite »),
                    //     apposition (« s'est éloignée la tête basse »). Elle est retirée.
                    if (c12ppNotDirect(tokens, i, lemma)) {
                        for (let n = outils.currentResults.length - 1; n >= 0; n--) {
                            if (outils.currentResults[n].start === token.start && /_ppas_cod_apres$/.test(outils.currentResults[n].rule)) {
                                outils.currentResults.splice(n, 1);
                            }
                        }
                    }
                    // V3. « Elle s'est fait mal », « elles se sont fait peur » : locution verbale, « faire » a son
                    //     complément direct après lui et reste invariable. Grammalecte proposait « faite ».
                    if (lower === inv && lemma === "faire" && ["mal", "peur", "plaisir", "honte", "confiance", "attention", "face", "semblant", "signe", "mine", "part", "grâce", "violence", "justice", "fortune"].includes(text(i + 1))) {
                        (outils.currentResults.vetoes ?? []).push({ start: token.start, end: token.end, rule: /ppas/ });
                    }
                    const directAfter = subjectBefore && !relativeQue && vtyp[3] === "t" && c12ppDirectAfter(tokens, i, lemma);
                    if (lower !== inv && subject && !relativeQue && !subject.nouns.some((n) => c10Agrees(token, n.gender, n.number))) {
                        const masculine = neutralQue || (subject.gender === "m" && subject.number === "s");
                        const forms = masculine || directAfter || indirect ? [inv] : [...c10Forms(token, subject.gender, subject.number), inv].filter((f, n, all) => f !== lower && all.indexOf(f) === n);
                        const message = directAfter ? MESSAGES.codApres : indirect ? MESSAGES.invariable
                            : masculine ? `Verbe pronominal : le participe s'accorde avec le sujet « ${subject.label} » (masculin singulier) ou reste invariable : « ${inv} ».`
                                : `Verbe pronominal : le participe s'accorde avec le sujet « ${subject.label} » ou reste invariable : « ${forms[0]} ».`;
                        if (forms.length) {
                            add(token, token.end, forms, message, "ppas_pronominal");
                        }
                    } else if (lower !== inv && directAfter) {
                        add(token, token.end, inv, MESSAGES.codApres, "ppas_cod_apres");
                    } else if (lower === inv && subject && !["pronom", "groupe", "neutre"].includes(subject.kind) && queAt < 0 && !subject.nouns.some((n) => c10Agrees(token, n.gender, n.number))) {
                        const quiet = subject.kind === "inversé" || !next || (next.punct && !/[:«"“]/.test(next.text)) || PREPOSITIONS.has(next.lower) || (isAdverb(next) && !has(next, /:[ND]/))
                            || isTimeComplement(tokens, i + 1);
                        const place = C11PP_PLACE_REFLEXIVE.has(lemma) && ["à", "au", "aux", "sur", "chez", "en", "dans", "vers", "auprès"].includes(next?.lower) && !has(tokens[i + 2], /:Y/);
                        const direct = (vtyp[5] === "p" || vtyp[3] === "t") && !INDIRECT_PRONOMINAL.has(lemma) && (!OFTEN_INDIRECT.has(lemma) || place);
                        const forms = quiet && direct ? c10Forms(token, subject.gender, subject.number) : [];
                        if (forms.length) {
                            add(token, token.end, forms, MESSAGES.accord, "ppas_pronominal");
                        }
                    }
                }
            }

            // S4. Participe après « être » (non pronominal), sujet que R1 du tour 2 ne lit pas :
            //     - quantité suivie de « de » : l'accord se fait avec le nom compté (« De nombreuses personnes
            //       sont mort » → mortes ; « Des milliers de personnes sont tué » → tuées ; « Tant de personnes
            //       étaient décédé » → décédées) ; seulement avec un verbe au pluriel (« une centaine de
            //       personnes est venue » se lit aussi) ;
            //     - prénom (« Marie est arrivé » → arrivée), sujet neutre (« ce qui est arrivée » → arrivé),
            //       « quel » + nom, sujet du verbe coordonné d'avant (« Elle est capturée et sera retiré de la
            //       table » → retirée).
            //     Épargne un participe qui s'accorde avec l'un des noms du sujet, un nom de genre inconnu, un
            //     verbe pronominal (S1), une locution (« bien entendu »).
            const locution = ((NEGATIONS.has(lower) || ["point", "entendu", "sûr"].includes(lower)) && (NEGATIONS.has(lower) || lower === "point" || text(i - 1) === "bien"))
                || (has(token, /:N/) && has(next, /:A/) && !has(next, /:[QWR]/) && !c10Adverb(next));
            if (participle && !locution) {
                const group = c11ppEtreGroup(tokens, i) ?? c11ppCopulaGroup(tokens, i);
                if (group && group.number && !c11ppReflexive(tokens, group.v)) {
                    const e = c11ppSubjectEnd(tokens, group.v);
                    const counted = group.number === "p" ? c12ppCounted(tokens, e) : null;
                    const subject = counted ? null : c12ppSubject(tokens, group.v, i, group.number);
                    if (counted && !counted.nouns.some((n) => c10Agrees(token, n.gender, n.number))) {
                        const forms = c10Forms(token, counted.gender, "p");
                        // Le pluriel sans genre de P2 (tour 1) cède la place : le genre est connu ici.
                        for (let n = outils.currentResults.length - 1; n >= 0; n--) {
                            if (outils.currentResults[n].start === token.start && /_ppas_pluriel$/.test(outils.currentResults[n].rule)) {
                                outils.currentResults.splice(n, 1);
                            }
                        }
                        if (forms.length) {
                            add(token, token.end, forms, `${MESSAGES.attribut} « ${tokens.slice(counted.s, counted.head + 1).map((t) => t.text).join(" ").replace(/' /g, "'")} » : « ${forms[0]} ».`, "accord_attribut");
                        }
                    } else if (subject && ["prénom", "neutre", "quel", "coordonné"].includes(subject.kind) && !subject.nouns.some((n) => c10Agrees(token, n.gender, n.number))) {
                        const forms = c10Forms(token, subject.gender, subject.number);
                        if (forms.length) {
                            add(token, token.end, forms, `${MESSAGES.attribut} « ${subject.label} » : « ${forms[0]} ».`, "accord_attribut");
                        }
                    }
                }
            }

            // S5. Complément direct introduit par « quel », « lequel » ou « combien de », placé avant avoir, que
            //     la règle de homophones.js ne lit pas : adjectif avant le nom (« Quelle belle maison vous avez
            //     acheté ! » → achetée), interrogation indirecte (« Je ne sais pas quelle route il a pris » →
            //     prise ; « Dis-moi quelles chansons tu as écouté » → écoutées), nom des deux genres
            //     (« Combien de livres as-tu lu ? » → lus, lues), pronom (« Laquelle as-tu choisi ? » →
            //     choisie). Le verbe doit avoir un autre sujet, inversé (« as-tu ») ou placé avant l'auxiliaire :
            //     sinon le groupe est le sujet (« Quelles personnes ont répondu ? »). Épargne un groupe après une
            //     préposition (« À quelle heure as-tu mangé ? »), une durée ou une mesure (« Combien d'heures
            //     as-tu dormi ? »), le temps qu'il fait (« Quelle chaleur il a fait ! »), un infinitif après.
            const which = C12PP_QUEL[lower] ? C12PP_QUEL[lower] : { lequel: ["m", "s"], laquelle: ["f", "s"], lesquels: ["m", "p"], lesquelles: ["f", "p"] }[lower];
            const howMany = lower === "combien" && ["de", "d'"].includes(text(i + 1));
            if ((which || howMany) && !(i > 0 && (PREPOSITIONS.has(text(i - 1)) || C10_PREPS.has(text(i - 1)) || ["à", "de", "d'"].includes(text(i - 1))))) {
                let j = i + 1;
                let gender = null;
                let number = null;
                let head = -1;
                if (C12PP_QUEL[lower] || howMany) {
                    j = howMany ? i + 2 : i + 1;
                    while (j < i + 4 && tokens[j] && !tokens[j].punct && has(tokens[j + 1], /:N/) && (C10_PRE_ADJECTIVES.test(text(j)) || C10_PRENOMINAL.test(text(j)) || (isPureAdjective(tokens[j]) && !has(tokens[j], /:V/)))) {
                        j++;
                    }
                    head = j;
                    const noun = tokens[head];
                    if (noun && !noun.punct && has(noun, /:N/) && !has(noun, /:G/)) {
                        gender = c10NounGender(noun) ?? (howMany ? null : which[0]);
                        number = howMany ? (has(noun, /:N[^/]*:[pi]/) && !has(noun, /:N[^/]*:s/) ? "p" : null) : which[1];
                        j = head + 1;
                        while (tokens[j] && !tokens[j].punct && has(tokens[j], /:A/) && !has(tokens[j], C11PP_FINITE) && !has(tokens[j], /:G/) && !SUBJECTS.has(text(j)) && !AVOIR_FORMS.has(text(j).split("-")[0])) {
                            j++;
                        }
                    } else {
                        head = -1;
                    }
                } else {
                    [gender, number] = which;
                    head = i;
                    // « Laquelle de ces robes as-tu choisie ? »
                    if (["de", "d'", "des"].includes(text(j))) {
                        const g = c11ppGroup(tokens, text(j) === "des" ? j : j + 1, tokens.length);
                        j = g ? g.end : -1;
                    }
                }
                // Sujet : inversé (« as-tu », « a-t-il »), pronom, prénom ou groupe nominal avant l'auxiliaire.
                let a = j;
                // Pronoms indirects devant l'auxiliaire inversé : « Quelle robe t'a-t-il offerte ? ».
                while (a > 0 && a < j + 3 && ["ne", "n'", "me", "m'", "te", "t'", "lui", "leur"].includes(text(a)) && /-/.test(tokens[a + 1]?.text ?? "")) {
                    a++;
                }
                let inverted = false;
                if (a > 0 && tokens[a] && /-/.test(tokens[a].text) && AVOIR_FORMS.has(text(a).split("-")[0])) {
                    inverted = true;
                }
                // Pronom sujet : l'auxiliaire est à sa personne (« Quelle mouche nous a piqués ? » : « nous » est
                // complément, « quelle mouche » est le sujet).
                const person = !inverted && a > 0 ? { je: ":1s", "j'": ":1s", tu: ":2s", il: ":3s", elle: ":3s", on: ":3s", nous: ":1p", vous: ":2p", ils: ":3p", elles: ":3p", ça: ":3s", cela: ":3s" }[text(a)] : null;
                if (person) {
                    a++;
                } else if (!inverted && a > 0 && c12ppName(tokens, a)) {
                    a++;
                } else if (!inverted && a > 0) {
                    const g = C11PP_DETS[text(a)] ? c11ppGroup(tokens, a, tokens.length) : null;
                    a = g ? g.end : -1;
                }
                while (a > 0 && !inverted && a < j + 5 && ["ne", "n'", "me", "m'", "te", "t'", "lui", "leur", "nous", "vous"].includes(text(a))) {
                    a++;
                }
                const auxOk = a > 0 && tokens[a] && AVOIR_FORMS.has(text(a).split("-")[0]) && (inverted || a > j) && (!person || has(tokens[a], new RegExp(`:V[^/]*${person}`)));
                let p = a + 1;
                while (auxOk && tokens[p] && p - a <= 3 && (NEGATIONS.has(text(p)) || c11ppAdverb(tokens[p]))) {
                    p++;
                }
                const pp = auxOk ? tokens[p] : null;
                const entry = pp && isParticiple(pp) && /^\p{Ll}/u.test(pp.text) && line[pp.end] !== "-" ? participleEntry(pp) : null;
                const lemma = entry ? lemmaOf(entry) : "";
                const measure = ["vivre", "coûter", "valoir", "peser", "mesurer", "durer", "courir", "régner", "dormir", "marcher", "attendre", "travailler", "rouler", "nager", "falloir"].includes(lemma);
                // Durée ou mesure : complément circonstanciel, pas d'accord (« Combien de temps ai-je passé chez
                // elle ? », « Combien d'heures as-tu dormi ? »). Seule exception : « passer » avec un nom de
                // durée bien au pluriel, qu'on compte (« Combien d'heures as-tu passées ici ? ») ; « temps »,
                // invariable, désigne une quantité continue et reste sans accord.
                const counted = head > i && has(tokens[head], /:N[^/]*:p/) && !has(tokens[head], /:N[^/]*:[si]/);
                const timeLike = head > i && c11ppTimeLike(tokens[head]) && !(lemma === "passer" && counted);
                const weather = lemma === "faire" && head > i && (C10_WEATHER.has(text(head)) || text(head) === "temps");
                // V2. « Quelle chaleur il a fait ! » : « faire » impersonnel, invariable ; l'accord proposé par la
                //     règle « quel » de homophones.js est retiré.
                if (weather) {
                    for (let n = outils.currentResults.length - 1; n >= 0; n--) {
                        if (outils.currentResults[n].start === pp.start && /_ppas_quel$/.test(outils.currentResults[n].rule)) {
                            outils.currentResults.splice(n, 1);
                        }
                    }
                }
                if (lemma && number && (conj.getVtyp(lemma) || "")[3] === "t" && !measure && !timeLike && !weather && !["dire", "croire", "penser", "pouvoir", "devoir", "vouloir", "savoir", "laisser"].includes(lemma)
                    && !has(tokens[p + 1], /:Y/) && c11ppFreeAfter(tokens, p + 1) && !c10Agrees(pp, gender, number)) {
                    const forms = c10Forms(pp, gender, number);
                    if (forms.length) {
                        add(pp, pp.end, forms, howMany ? MESSAGES.combien : `Le complément direct « ${tokens.slice(i, Math.max(head, i) + 1).map((t) => t.text).join(" ")} » est placé avant avoir : le participe s'accorde avec lui, « ${forms[0]} ».`, howMany ? "ppas_combien" : "ppas_quel");
                    }
                }
            }

            // S6. « les » suivi de « lui » ou « leur » est toujours le complément direct, placé avant avoir :
            //     « Elle les leur a aiguisé » → aiguisés ; « Je ne les lui ai pas imposé » → imposés.
            //     Grammalecte ne relie plus « les » au participe. Genre : celui des noms pluriels de la phrase
            //     et de la précédente s'ils l'ont tous, sinon masculin puis féminin. Épargne un infinitif après
            //     (« je les leur ai fait porter »), un participe qui ne change pas au masculin pluriel (« pris »),
            //     les verbes sans complément direct (« coûté », « dû »).
            if (lower === "les" && ["lui", "leur"].includes(text(i + 1)) && AVOIR_FORMS.has(text(i + 2)) && text(i + 2) !== "eut") {
                let p = i + 3;
                while (tokens[p] && p - i <= 6 && (NEGATIONS.has(text(p)) || c11ppAdverb(tokens[p]))) {
                    p++;
                }
                const pp = tokens[p];
                const entry = pp && isParticiple(pp) && /^\p{Ll}/u.test(pp.text) ? participleEntry(pp) : null;
                const lemma = entry ? lemmaOf(entry) : "";
                const qEntries = pp ? morph(pp).filter((m) => /:Q/.test(m)) : [];
                const after = tokens[p + 1];
                if (lemma && qEntries.every((m) => /:m:s/.test(m)) && (conj.getVtyp(lemma) || "")[3] === "t" && !C12PP_NO_LES.has(lemma) && line[pp.end] !== "-"
                    // Pas d'infinitif ni de participe après (« Il les lui a fait repoussés » : la faute est sur
                    // l'infinitif, « fait » reste invariable).
                    && !has(after, /:[YQ]/) && !(["à", "de", "d'"].includes(after?.lower) && has(tokens[p + 2], /:Y/))) {
                    const gender = c12ppPluralGender(tokens, i);
                    const forms = c10Forms(pp, gender, "p");
                    if (forms.length) {
                        add(pp, pp.end, forms, `« les », complément direct placé avant avoir, commande l'accord : « ${forms[0]} ».`, "ppas_cod_avant");
                    }
                }
            }

            // S7. « nous » complément direct placé avant avoir (P11 du tour 1 ne prenait que les verbes sans
            //     construction indirecte et un sujet juste avant) : « Elle nous a entendu » → entendus ;
            //     « Personne ne nous a vu » → vus ; « Tiziri nous a rejoint » → rejoints ; « Ils nous ont
            //     enterré vivants » → enterrés (attribut) ; « Les circonstances nous ont forcé à partir » →
            //     forcés ; « Il nous a averti de ne pas entrer » → avertis. Épargne les verbes dont « nous »
            //     est d'ordinaire complément indirect (« il nous a dit », « il nous a interdit de sortir »), un
            //     complément direct après (« il nous a envoyé une lettre »), « vous » (souvent un singulier
            //     de politesse), « nous » après une préposition (« avec nous »), « nous » sujet (« nous avons »).
            if (lower === "nous" && C10_AVOIR[text(i + 1)] && i > 0 && !tokens[i - 1].punct && !PREPOSITIONS.has(text(i - 1)) && !C10_PREPS.has(text(i - 1))
                && !["et", "ou", "ni", "que", "qu'", "entre", "comme", "nous", "vous"].includes(text(i - 1))) {
                let p = i + 2;
                while (tokens[p] && p - i <= 4 && (NEGATIONS.has(text(p)) || c11ppAdverb(tokens[p]))) {
                    p++;
                }
                const pp = tokens[p];
                const entry = pp && isParticiple(pp) && /^\p{Ll}/u.test(pp.text) ? participleEntry(pp) : null;
                const lemma = entry ? lemmaOf(entry) : "";
                const vtyp = lemma ? conj.getVtyp(lemma) || "" : "";
                const after = tokens[p + 1];
                const afterText = text(p + 1);
                const direct = vtyp[3] === "t" && (vtyp[4] !== "n" || C12PP_PERSON_DIRECT.has(lemma)) && !NO_QUE_AGREEMENT.has(lemma) && !C12PP_PERSON_INDIRECT.has(lemma);
                const free = !after || after.punct || ["et", "ou", "mais", "puis"].includes(afterText) || (c11ppAdverb(after) && !c10Quantity(tokens, p + 1) && !has(tokens[p + 2], /:Y/))
                    || isTimeComplement(tokens, p + 1)
                    || ((PREPOSITIONS.has(afterText) || afterText === "jusqu'") && !["de", "d'", "du", "des", "à", "au", "aux", "comme"].includes(afterText) && !has(tokens[p + 2], /:Y/));
                // Attribut du complément : « nous a rendus fous », « nous a laissés seuls », « nous a enterrés vivants ».
                // Pas un participe (« il nous a laissé tombés » : la faute est sur l'infinitif).
                const attribute = !!after && has(after, /:A[^/]*:[mfe]:p/) && !has(after, /:A[^/]*:[mfe]:[si]/) && !has(after, /:[GWQ]/)
                    && (!tokens[p + 2] || tokens[p + 2].punct || PREPOSITIONS.has(text(p + 2)) || ["et", "ou"].includes(text(p + 2)));
                const aInf = C12PP_A_INFINITIVE.has(lemma) && afterText === "à" && has(tokens[p + 2], /:Y/);
                const deInf = C12PP_DE_INFINITIVE.has(lemma) && ["de", "d'"].includes(afterText) && (has(tokens[p + 2], /:Y/) || (["ne", "n'"].includes(text(p + 2)) && has(tokens[p + 4], /:Y/)));
                const plainVerb = vtyp[3] === "t" && !NO_QUE_AGREEMENT.has(lemma) && !["dire", "faire", "falloir"].includes(lemma);
                if (lemma && line[pp.end] !== "-" && morph(pp).filter((m) => /:Q/.test(m)).every((m) => /:Q[^/]*:m:s/.test(m))
                    && ((direct && (free || aInf || deInf)) || (attribute && (plainVerb || ["rendre", "laisser"].includes(lemma))))) {
                    const forms = c10Forms(pp, null, "p");
                    if (forms.length) {
                        add(pp, pp.end, forms, `« nous », complément direct placé avant avoir, commande l'accord : « ${forms[0]} ».`, "ppas_cod_avant");
                    }
                }
            }
        });
    }

    // --- Campagne 13 (24/12/2026) : participes passés, tour 4 ---
    // Les règles d'accord des tours 1 à 3 partent d'un participe. Quand le mot est écrit à l'infinitif
    // (« les murs ont été terminer »), au passé simple ou au présent (« la décision fut prit »), elles se
    // taisent, et l'alerte qui voit la faute propose le masculin singulier. Ici, la phrase est relue avec
    // le participe à la place du mot, et toutes ces règles, sans en changer une, donnent le bon accord.

    // Participe masculin singulier que le mot remplace : infinitif en -er, 2e personne en -ez, ou forme
    // conjuguée qui se prononce comme le participe (« prit » → pris, « construis » → construit). null si
    // le mot peut être un participe ou un adjectif, ou un nom qui n'est pas un infinitif (« dîner »).
    const c13ppMeant = (t) => {
        if (!t || t.punct || !/^\p{Ll}/u.test(t.text) || has(t, /:[QAGW]/) || (has(t, /:N/) && !has(t, /:Y/))) {
            return null;
        }
        for (const entry of morph(t).filter((m) => /:V/.test(m))) {
            const pp = conj.getConj(lemmaOf(entry), ":Q", ":m:s");
            if (!pp || pp === t.lower) {
                continue;
            }
            const first = /:V1/.test(entry) && ((/:Y/.test(entry) && /er$/.test(t.lower)) || (/:2p/.test(entry) && /ez$/.test(t.lower)));
            const sound = (w) => w.replace(/[stx]+$/, "");
            if (first || (/:(?:Ip|Is|E)/.test(entry) && pp.length > 2 && sound(pp) === sound(t.lower))) {
                return pp;
            }
        }
        return null;
    };

    // Verbe qui se conjugue avec être (« partir », « venir ») : jamais de participe passé après avoir.
    const c13ppEtreVerb = (lemma) => /^.{7}e/.test(conj.getVtyp(lemma) || "");

    // Forme du participe : a-t-il un complément direct possible (« la porte, il l'a fermée ») ?
    const c13ppTransitive = (lemma) => (conj.getVtyp(lemma) || "")[3] === "t";

    // Verbes dont la personne est un complément indirect quand « que » suit (« il m'a dit que »), au
    // contraire d'« informer », « prévenir » ou « convaincre » (« il nous a informés que »).
    const C13PP_TELL_TO = new Set(["dire", "répondre", "écrire", "promettre", "annoncer", "confirmer", "expliquer", "affirmer", "indiquer", "signaler", "préciser", "raconter", "jurer", "avouer", "demander", "répéter", "certifier", "garantir", "apprendre", "montrer", "prouver"]);

    // Verbes dont le complément « l' » peut reprendre toute une phrase (« il l'a compris »).
    const C13PP_CLAUSAL = new Set([...SAY_THINK, "savoir", "voir", "comprendre", "faire", "vouloir", "décider", "remarquer", "constater", "oublier", "regretter", "craindre", "espérer", "prévoir", "imaginer", "apprendre", "découvrir",
        "entendre", "chercher", "mériter", "souhaiter", "accepter", "refuser", "permettre", "interdire", "demander", "exiger", "obtenir", "ignorer", "deviner", "sentir", "noter", "lire", "supposer", "démontrer", "prouver", "vérifier", "emporter", "pressentir", "avoir", "être"]);

    // Verbes de mouvement ou de fin, que suit souvent un attribut du sujet (« il est rentré épuisé »).
    const C13PP_MOVES = new Set(["quitter", "rentrer", "revenir", "partir", "repartir", "sortir", "ressortir", "arriver", "entrer", "finir", "terminer", "achever", "regagner", "rejoindre", "traverser", "tomber", "mourir", "descendre", "monter"]);

    // Verbes suivis d'un nom puis d'un infinitif (« laisser les enfants jouer », « regarder la pluie tomber »).
    const C13PP_GOVERNS = new Set(["faire", "laisser", "voir", "revoir", "regarder", "entendre", "écouter", "sentir", "apercevoir", "envoyer", "emmener", "amener", "aller", "venir", "falloir", "rester", "mener", "conduire", "partir", "courir",
        "descendre", "monter", "vouloir", "pouvoir", "devoir", "savoir", "oser", "aimer", "préférer", "compter", "espérer", "penser", "croire", "faillir", "sembler", "paraître", "souhaiter", "désirer", "détester", "daigner", "avoir"]);

    // Mots qui font de « que » une conjonction (« bien qu'elles aient augmenté »), jamais un relatif.
    const C13PP_BEFORE_QUE = new Set(["ce", "parce", "est-ce", "lors", "dès", "tant", "bien", "alors", "tandis", "pendant", "depuis", "avant", "après", "afin", "pour", "sans", "ainsi", "puis", "plutôt", "si", "encore", "quoi", "tel", "même", "aussi", "autant", "plus", "moins"]);

    // Verbes pronominaux suivis de « de » et d'un infinitif, qui est leur complément direct.
    const C13PP_SELF_TO = new Set(["proposer", "promettre", "permettre", "jurer", "interdire", "imposer", "reprocher"]);

    // Verbes qui réunissent ou séparent deux choses.
    const C13PP_TOGETHER = new Set(["réunir", "unir", "séparer", "confondre", "mélanger", "mêler", "associer", "assembler", "combiner", "cumuler", "lier", "relier", "marier", "rassembler", "regrouper", "opposer"]);

    // Noms au genre hésitant (« de l'orge perlé »), ou nés d'une correction d'orthographe (« diff » → diffa).
    const C13PP_DOUBTFUL = new Set(["orge", "diffa"]);

    // Quantités employées comme adverbes : « un poil plus compliquées », « un brin surexcités ».
    const C13PP_DEGREE_NOUNS = new Set(["poil", "brin", "peu", "minimum", "maximum", "tantinet", "chouïa", "soupçon"]);

    // Verbes toujours sans complément direct, que le dictionnaire donne pourtant comme transitifs.
    const C13PP_NEVER_DIRECT = new Set(["parler", "téléphoner", "succéder", "plaire", "déplaire", "nuire", "mentir", "ressembler", "suffire", "survivre", "sourire", "rire"]);

    // Pronoms et leur accord (null : inconnu). « on » et « vous » vont avec tout.
    const C13PP_PRONOUNS = {
        je: [null, "s"], "j'": [null, "s"], me: [null, "s"], "m'": [null, "s"], moi: [null, "s"], tu: [null, "s"], te: [null, "s"], "t'": [null, "s"], toi: [null, "s"],
        il: ["m", "s"], lui: ["m", "s"], elle: ["f", "s"], la: ["f", "s"], ils: ["m", "p"], eux: ["m", "p"], elles: ["f", "p"], les: [null, "p"], nous: [null, "p"],
        on: [null, null], vous: [null, null], celui: ["m", "s"], celle: ["f", "s"], ceux: ["m", "p"], celles: ["f", "p"],
        tous: ["m", "p"], toutes: ["f", "p"], certains: ["m", "p"], certaines: ["f", "p"], plusieurs: [null, "p"], beaucoup: [null, "p"], chacun: ["m", "s"], chacune: ["f", "s"],
        aucun: ["m", "s"], aucune: ["f", "s"], personne: ["m", "s"], rien: ["m", "s"], tout: ["m", "s"], cela: ["m", "s"], ceci: [null, null], ça: ["m", "s"], "quelqu'un": ["m", "s"], "ce": ["m", "s"], "c'": ["m", "s"],
        dont: [null, null],
    };

    // Mot placé après être ou avoir (adverbes sautés) : attribut ou participe, pas un nom de la phrase
    // (« la salle est propre », « Ma bague avait disparu »).
    const c13ppAfterVerb = (tokens, k) => {
        let v = k - 1;
        while (v > 0 && (c11ppAdverb(tokens[v]) || tokens[v].lower === "été")) {
            v--;
        }
        return v >= 0 && (BE_FORMS.has(tokens[v].lower) || (AVOIR_FORMS.has(tokens[v].lower) && isParticiple(tokens[k])));
    };

    // Tout ce que le participe pourrait qualifier entre from et to : noms (avec déterminant ou non), noms
    // propres, pronoms. Chacun : { k, gender, number } (null : inconnu, compatible avec tout). Les
    // noms de temps n'en sont pas (« Les pompiers, appelés un soir, … »), sauf avec « times ».
    function c13ppNominals(tokens, from, to, times = false) {
        const found = [];
        for (let k = from; k < to; k++) {
            const t = tokens[k];
            if (t.punct) {
                continue;
            }
            const date = c10DateEnd(tokens, k);
            if (date > k && !times) {
                k = date - 1;
                continue;
            }
            const g = C11PP_DETS[t.lower] || C10_NUMERAL.test(t.lower) ? c11ppGroup(tokens, k, to) : null;
            if (g && g.head >= 0) {
                for (const n of g.nouns) {
                    if ((times || !c11ppTimeLike(tokens[n.k])) && !c11ppLocution(tokens, n)) {
                        found.push(n);
                    }
                }
                k = g.nouns.at(-1).k;
                continue;
            }
            const pronoun = C13PP_PRONOUNS[t.lower];
            if (pronoun) {
                found.push({ k, gender: pronoun[0], number: pronoun[1], pronoun: true });
            } else if (/^\p{Lu}/u.test(t.text) && (k > from || has(t, /:M/) || !morph(t).length) && !has(t, /:[GVW]/)) {
                found.push({ k, gender: has(t, /:M/) ? c12ppName(tokens, k)?.gender ?? null : null, number: null });
            } else if (c13ppAfterVerb(tokens, k)) {
                continue;
            } else if (has(t, /:N/) && !has(t, /:[GW]/) && !c11ppFiniteVerb(t) && (times || !c11ppTimeLike(t))) {
                // Majuscule au milieu de la phrase : un nom propre, dont le genre reste inconnu (« compte Active
                // Directory »).
                found.push(k > from && /^\p{Lu}/u.test(t.text) ? { k, gender: null, number: null } : { k, gender: c10NounGender(t), number: has(t, /:N[^/]*:p/) && !has(t, /:N[^/]*:[si]/) ? "p" : has(t, /:N[^/]*:s/) && !has(t, /:N[^/]*:[pi]/) ? "s" : null });
            }
        }
        return found;
    }

    // Début et fin (exclue) de la phrase qui contient k.
    // Bornée à 60 mots de chaque côté : un long texte sans ponctuation ne se relit pas à chaque participe.
    const C13PP_REACH = 60;

    const c13ppSentence = (tokens, k) => {
        // Des points de suspension au milieu (« (réglages, icône…) versés dans ») ne ferment pas la phrase.
        // Un point collé au mot suivant (« crates.io ») non plus.
        const stop = (n) => (/^[.!?;:]$/.test(tokens[n].text) && tokens[n + 1]?.start !== tokens[n].end) || (/^(?:…|\.\.\.)$/.test(tokens[n].text) && (!tokens[n + 1] || /^\p{Lu}/u.test(tokens[n + 1].text)));
        let from = k;
        while (from > 0 && k - from < C13PP_REACH && !stop(from - 1)) {
            from--;
        }
        let to = k;
        while (to < tokens.length && to - k < C13PP_REACH && !stop(to)) {
            to++;
        }
        return [from, to];
    };

    // Adverbes qui peuvent précéder un participe épithète ou en apposition (« une pièce mal éclairée »,
    // « , toujours accompagnée de », « , tout étonnée »).
    const c13ppBefore = (t) => c11ppAdverb(t) || ["tout", "toute", "toutes", "non", "fraîchement", "si"].includes(t?.lower);

    // Le mot en k peut-il suivre un participe employé comme adjectif ? Fin, ponctuation, préposition, adverbe,
    // complément de temps, « et », relatif, verbe conjugué de la phrase (« Les offres reçues seront… »).
    const c13ppCloses = (tokens, k) => {
        const t = tokens[k];
        return !t || t.punct || PREPOSITIONS.has(t.lower) || C10_PREPS.has(t.lower) || c11ppAdverb(t) || isTimeComplement(tokens, k)
            || ["et", "ou", "mais", "puis", "qui", "que", "qu'", "dont", "où", "lors", "ne", "n'", "se", "s'", "comme", "jusqu'"].includes(t.lower) || c11ppFiniteVerb(t);
    };

    // Entre from et to, chaque « que », « qui », « dont », « où »… a-t-il déjà son verbe ? Sinon le mot placé
    // en to dépend du dernier d'entre eux (« la clé que le voisin a gardée | est » : équilibré).
    const c13ppBalanced = (tokens, from, to) => {
        let open = 0;
        for (let k = from; k < to; k++) {
            open += ["que", "qu'", "qui", "dont", "où", "lequel", "laquelle", "lesquels", "lesquelles", "quand", "si", "lorsque"].includes(tokens[k].lower) ? 1 : c11ppFiniteVerb(tokens[k]) && !has(tokens[k], /:[GM]/) ? -1 : 0;
        }
        return open;
    };

    // Fin (exclue) du sujet du verbe placé en v, « se » et « ne » sautés (« Mes oncles | ne se sont »).
    const c13ppSubjectEnd = (tokens, v) => {
        const e = c11ppSubjectEnd(tokens, v);
        return ["se", "s'"].includes(tokens[e - 1]?.lower) ? c11ppSubjectEnd(tokens, e - 1) : e;
    };

    // Genre d'un nom : le sien, sinon celui d'un adjectif de son groupe qui n'a qu'un genre (« les vingt
    // premières pages » → féminin) ou de son attribut (« Les pages étaient déchirées »), sinon l'usage.
    const C13PP_USUAL_GENDER = { page: "f", crêpe: "f", cerise: "f", orange: "f", œuvre: "f", somme: "f", rose: "f" };

    const c13ppGender = (tokens, it) => {
        if (it.gender || it.pronoun) {
            return it.gender;
        }
        const own = it.k === 0 || tokens[it.k - 1]?.punct ? c10NounGender(tokens[it.k]) : null;
        if (own) {
            return own;
        }
        let v = BE_FORMS.has(tokens[it.k + 1]?.lower) ? it.k + 2 : -1;
        while (v > 0 && c11ppAdverb(tokens[v])) {
            v++;
        }
        if (v > 0 && has(tokens[v], /:A/) && !has(tokens[v], /:A[^/]*:e/)) {
            const genders = new Set(morph(tokens[v]).filter((m) => /:A/.test(m)).map((m) => /:f:/.test(m)));
            if (genders.size === 1) {
                return genders.has(true) ? "f" : "m";
            }
        }
        for (let k = it.k + 1; k >= Math.max(it.s ?? it.k - 1, it.k - 3, 0); k--) {
            const t = tokens[k];
            if (t && k !== it.k && /^\p{Ll}/u.test(t.text) && has(t, /:A/) && !has(t, /:[GW]/)) {
                if (morph(t).filter((m) => /:[NA]/.test(m)).every((m) => /:f:/.test(m))) {
                    return "f";
                }
                if (morph(t).filter((m) => /:[NA]/.test(m)).every((m) => /:m:/.test(m))) {
                    return "m";
                }
            }
        }
        return C13PP_USUAL_GENDER[tokens[it.k].lower.replace(/s$/, "")] ?? null;
    };

    // Sujet probable du verbe placé en v, quand la faute est certaine et qu'il ne reste que l'accord à
    // choisir : le nom ou le pronom de même nombre le plus proche avant le verbe, ni complément introduit
    // par une préposition, ni pris dans une relative refermée (« Les offres reçues après la date limite ne
    // sont pas étudier » → offres). Renvoie { gender, number, k } ou null.
    function c13ppLikelySubject(tokens, v, number, from) {
        const all = c13ppNominals(tokens, from, v);
        const near = c13ppSubjectEnd(tokens, v);
        const qui = text0(tokens, near - 1) === "qui";
        for (let n = all.length - 1; n >= 0; n--) {
            const it = all[n];
            const start = it.s ?? it.k;
            const lead = text0(tokens, start - 1);
            // « votre dossier, qui sera examiné » : l'antécédent touche le relatif, même complément d'un autre nom.
            const touches = qui && tokens.slice(it.k + 1, near - 1).every((t) => t.punct || has(t, /:A/));
            if (!touches && (it.link || (start > from && (C10_PREPS.has(lead) || PREPOSITIONS.has(lead) || ["du", "des", "au", "aux"].includes(text0(tokens, start)) && all[n - 1])))) {
                continue;
            }
            // Un mot inconnu du dictionnaire entre les deux peut être le vrai sujet (« l'anballage était »).
            if (tokens.slice(it.k + 1, near).some((t) => !t.punct && /^\p{Ll}/u.test(t.text) && !morph(t).length)) {
                return null;
            }
            const relative = qui && !c13ppBalanced(tokens, it.k + 1, near - 1);
            if (it.k >= near || !(relative || !c13ppBalanced(tokens, it.k + 1, near))) {
                continue;
            }
            const other = ["et", "ou"].includes(lead) ? all[n - 1] : null;
            if (number === "p" && it.number !== "p" && other && it.number === "s") {
                return { gender: it.gender === "f" && other.gender === "f" ? "f" : "m", number, k: it.k };
            }
            if (it.number === number || (it.number === null && it.pronoun)) {
                return { gender: c13ppGender(tokens, it), number, k: it.k };
            }
        }
        return null;
    }

    const text0 = (tokens, k) => tokens[k]?.lower ?? "";

    // Sujet pronominal ou groupe repris par un pronom, qui ouvre la proposition et finit en e : « celle de
    // novembre », « ceux de derrière », « celles et ceux qui n'auront que cela », « la vôtre », « certains »,
    // « toutes », « les autres ». Renvoie { gender, number, s, head } ou null.
    const C13PP_POSSESSIVE = /^(?:mien|tien|sien|nôtre|vôtre)(?:ne)?s?$/;

    function c13ppPronounSubject(tokens, e) {
        const text = (k) => c11ppText(tokens, k);
        // « quelqu'un » : trois morceaux, l'apostrophe comprise.
        if (text(e - 1) === "un" && text(e - 3) === "quelqu") {
            return { gender: "m", number: "s", s: e - 3, head: e - 1 };
        }
        let s = c11ppOpener(tokens, e) + 1;
        const rel = (from) => from < e && ["qui", "que", "qu'", "dont"].includes(text(from)) && c10RelativeEnd(tokens, from, e) === e;
        // La relative ouvre elle-même une proposition : le pronom est avant (« celles que tu as prises »).
        if (s > 1 && ["que", "qu'", "dont", "où"].includes(text(s - 1)) && C12PP_DEMONSTRATIVES[text(s - 2)] && rel(s - 1)) {
            s -= 2;
        }
        const complement = (k) => {
            if (k === e || (["-ci", "-là"].includes(text(k)) && k + 1 === e)) {
                return true;
            }
            if (rel(k)) {
                return true;
            }
            if (!C11PP_LINKS.has(text(k))) {
                return false;
            }
            const g = ["du", "des", "au", "aux"].includes(text(k)) ? c11ppGroup(tokens, k, e) : c11ppGroup(tokens, k + 1, e, true);
            return (!!g && g.end === e) || (k + 2 === e && has(tokens[k + 1], /:[RW]/));
        };
        const w = text(s);
        const both = text(s + 1) === "et" && C12PP_DEMONSTRATIVES[w] && C12PP_DEMONSTRATIVES[text(s + 2)] ? s + 2 : -1;
        if (both > 0 && complement(both + 1)) {
            return { gender: "m", number: "p", s, head: both };
        }
        const base = w.replace(/-(?:ci|là)$/, "");
        if (C12PP_DEMONSTRATIVES[base] && complement(s + 1)) {
            const [gender, number] = C12PP_DEMONSTRATIVES[base];
            return { gender, number, s, head: s };
        }
        if (["le", "la", "les"].includes(w) && (C13PP_POSSESSIVE.test(text(s + 1)) || text(s + 1) === "autres") && s + 2 === e) {
            const owned = text(s + 1);
            return { gender: w === "la" || /nes?$/.test(owned) ? "f" : w === "le" || /ens$/.test(owned) ? "m" : null, number: w === "les" ? "p" : "s", s, head: s + 1 };
        }
        // « il », « elle »… juste avant le verbe, sauf après une préposition (« chez elle est »).
        if (["il", "elle", "ils", "elles"].includes(text(e - 1)) && !C10_PREPS.has(text(e - 2)) && !PREPOSITIONS.has(text(e - 2)) && !["et", "ou", "ni"].includes(text(e - 2))
            || (["elle", "elles", "ils"].includes(text(e - 1)) && ["et", "ou"].includes(text(e - 2)) && (tokens[e - 3]?.punct || c11ppFiniteVerb(tokens.slice(Math.max(0, e - 14), e).find(c11ppFiniteVerb))))) {
            return { gender: C13PP_PRONOUNS[text(e - 1)][0], number: C13PP_PRONOUNS[text(e - 1)][1], s: e - 1, head: e - 1 };
        }
        // Pronoms toujours au masculin singulier : « personne n'est venus » → venu ; « tout est rentrés » → rentré.
        if ((["personne", "rien", "tout", "cela", "ceci", "ça"].includes(text(e - 1)) || text(e - 1) === "quelqu'un") && (text(e - 1) === "quelqu'un" || s + 1 === e || (s < e && ["mais", "et", "car", "que", "qu'"].includes(text(e - 2))))) {
            return { gender: "m", number: "s", s: e - 1, head: e - 1 };
        }
        // « la plus récente est gardé » : un superlatif employé comme nom, au genre de son article.
        if (["le", "la", "les"].includes(text(e - 3)) && ["plus", "moins"].includes(text(e - 2)) && has(tokens[e - 1], /:A/) && !C10_PREPS.has(text(e - 4)) && !PREPOSITIONS.has(text(e - 4)) && (!has(tokens[e - 4], /:N/) || /^seule?s?$/.test(text(e - 4)))) {
            const feminine = morph(tokens[e - 1]).filter((m) => /:A/.test(m)).every((m) => /:f:/.test(m));
            return { gender: text(e - 3) === "la" || feminine ? "f" : text(e - 3) === "le" ? "m" : null, number: text(e - 3) === "les" ? "p" : "s", s: e - 3, head: e - 1 };
        }
        if (s + 1 === e && ["certains", "certaines", "toutes", "tous", "plusieurs", "chacun", "chacune", "aucun", "aucune"].includes(w)) {
            return { gender: C13PP_PRONOUNS[w][0], number: C13PP_PRONOUNS[w][1], s, head: s };
        }
        return null;
    }

    // Alerte qui met au pluriel sans connaître le genre (règle « ppas_pluriel » ou « accord_attribut » à deux
    // formes, masculin d'abord) : si l'analyse du sujet donne le genre, sa forme passe devant.
    function c13ppGenderFirst(tokens, results) {
        const places = new Map(tokens.map((t, k) => [t.start, k]));
        for (const r of results) {
            if (r.suggestions.length !== 2 || !/_(?:ppas_pluriel|accord_attribut)$/.test(r.rule)) {
                continue;
            }
            const i = places.get(r.start) ?? -1;
            const group = i > 0 && isParticiple(tokens[i]) ? c11ppEtreGroup(tokens, i) ?? c11ppCopulaGroup(tokens, i) : null;
            const e = group ? c11ppSubjectEnd(tokens, group.v) : -1;
            const read = group ? c11ppSubject(tokens, group.v) ?? c12ppCounted(tokens, e) ?? c13ppPronounSubject(tokens, e) ?? c11ppCoordinated(tokens, e) ?? (group.number === "p" ? c13ppLikelySubject(tokens, group.v, "p", c13ppSentence(tokens, i)[0]) : null) : null;
            const head = read?.head ?? read?.k ?? -1;
            const gender = read?.gender ?? (head >= 0 ? c13ppGender(tokens, { k: head, s: read.s, gender: null }) : null);
            const subject = gender ? { ...read, gender } : null;
            const form = subject?.gender ? inflectAdjective(tokens[i], subject.gender, subject.number) : null;
            if (form && r.suggestions.includes(form)) {
                r.suggestions = [form, ...r.suggestions.filter((x) => x !== form)];
                r.message = r.message.replace(/« [^»]* »\.$/, `« ${form} ».`);
                r.rule = "aria_homophone_accord_attribut";
            }
        }
    }

    // Les règles d'accord de ce tour, sur la phrase telle qu'elle est (« sure » vide) ou relue avec le
    // participe à la place d'un infinitif ou d'une forme conjuguée (« sure » : débuts de ces mots).
    function c13ppAgreement(tokens, push, line, sure) {
        const results = outils.currentResults;
        const text = (k) => tokens[k]?.lower ?? "";
        const span = (from, to) => tokens.slice(from, to).map((t) => t.text).join(" ").replace(/' /g, "'");
        const add = (token, fix, message, rule) => {
            const forms = [...new Set([fix].flat())].filter((x) => x && x !== token.lower);
            if (forms.length && !results.some((r) => r.start < token.end && token.start < r.end)) {
                push(token, token.end, forms, message.replaceAll("%", forms[0]), rule, "accord");
            }
        };
        tokens.forEach((token, i) => {
            if (token.punct || !isParticiple(token) || !/^\p{Ll}/u.test(token.text) || has(token, /:[WDG]/) || line[token.end] === "-"
                || (text(i + 1) === "par" && text(i + 2) === token.lower) || (text(i - 1) === "par" && text(i - 2) === token.lower)) {
                return;  // « partie par partie » : un nom
            }
            const lower = token.lower;
            const entry = participleEntry(token);
            const lemma = lemmaOf(entry);
            const next = tokens[i + 1];
            const [from, to] = c13ppSentence(tokens, i);
            const isSure = sure.has(token.start);
            let k = i - 1;
            while (k >= from && i - k <= 4 && !tokens[k].punct && (NEGATIONS.has(text(k)) || c13ppBefore(tokens[k])) && !AVOIR_FORMS.has(text(k))) {
                k--;
            }

            // T2. Après être (ou un verbe attributif) : sujet que les tours d'avant ne lisaient pas.
            //     - pronom : « celle de novembre demeure impayé » → impayée ; « ceux de derrière étaient fermé »
            //       → fermés ; « la vôtre a été enregistré » → enregistrée ; « certaines sont abîmé » → abîmées ;
            //     - sujet placé après, quand rien n'est sujet avant : « Sont concerné les lots 4 et 7 » →
            //       concernés ; « Dans la cour sont garé deux camions » → garés ;
            //     - genre du nom inconnu du dictionnaire mais donné par un autre mot (voir c11ppGroup).
            //     Épargne un pluriel ou un genre qui peut venir d'un autre mot du sujet.
            const group = c11ppEtreGroup(tokens, i) ?? c11ppCopulaGroup(tokens, i);
            if (group && group.number && text(group.v - 1) !== "en") {
                const reflexive = c11ppReflexive(tokens, group.v);
                const e = c13ppSubjectEnd(tokens, group.v);
                const quiet = !next || next.punct || c13ppCloses(tokens, i + 1);
                const direct = !reflexive || (quiet && !["du", "des", "de"].includes(text(i + 1)) && c13ppTransitive(lemma) && !INDIRECT_PRONOMINAL.has(lemma) && !OFTEN_INDIRECT.has(lemma));
                const pronoun = direct ? c13ppPronounSubject(tokens, e) : null;
                if (pronoun && pronoun.number === group.number && !c10Agrees(token, pronoun.gender, pronoun.number)) {
                    add(token, c10Forms(token, pronoun.gender, pronoun.number), `${MESSAGES.attribut} « ${span(pronoun.s, pronoun.head + 1)} » : « % ».`, "accord_attribut");
                }
                // Sujet d'une relative en « laquelle » (« la raison pour laquelle la porte est resté ouverte ») :
                // tout ce qui sépare la relative du verbe est un seul groupe.
                const q = tokens.findLastIndex((t, n) => n < e && n > from && ["lequel", "laquelle", "lesquels", "lesquelles", "duquel", "auquel", "auxquels", "auxquelles", "desquels", "desquelles"].includes(t.lower));
                const inner = q > 0 && !reflexive && !(has(token, /:N/) && has(next, /:A/)) ? c11ppGroup(tokens, q + 1, e) : null;
                if (inner && inner.end === e && inner.gender && inner.number === group.number && !C11PP_COLLECTIVE.has(text(inner.head)) && !c10Agrees(token, inner.gender, inner.number)) {
                    add(token, c10Forms(token, inner.gender, inner.number), `${MESSAGES.attribut} « ${span(q + 1, e)} » : « % ».`, "accord_attribut");
                }
                // Sujet après : la proposition commence par le verbe, une préposition, « où » ou un adverbe.
                const s = c11ppOpener(tokens, e) + 1;
                const lead = s === e ? "" : text(s);
                // Après « et », ce peut être la fin d'un sujet coordonné (« les pages du livre et de l'album sont »).
                const place = s < e && !["et", "ou", "ni"].includes(text(s - 1)) && (C10_PREPS.has(lead) || PREPOSITIONS.has(lead) || c11ppAdverb(tokens[s]) || lead === "autour")
                    && (() => {
                        let at = s;
                        while (at < e) {
                            const g = c11ppAdverb(tokens[at]) || text(at) === "autour" ? { end: at + 1 } : ["du", "des", "au", "aux"].includes(text(at)) ? c11ppGroup(tokens, at, e)
                                : C10_PREPS.has(text(at)) || PREPOSITIONS.has(text(at)) ? c11ppGroup(tokens, at + 1, e, true) ?? (C13PP_PRONOUNS[text(at + 1)] ? { end: at + 2 } : null) : null;
                            if (!g) {
                                return false;
                            }
                            at = g.end;
                        }
                        return at === e;
                    })();
                const opened = text(e - 1) === "où" || s === e && (e === 0 || (tokens[e - 1].punct && tokens[e - 1].text !== ",") || ["où", "comme", "tels", "telles"].includes(text(e - 1)));
                if (isSure && group.number === "s" && (place || opened)) {
                    const after = c11ppGroup(tokens, i + 1, to);
                    if (after && after.number === "s" && after.gender && !isTimeComplement(tokens, i + 1) && !c10Agrees(token, after.gender, "s")) {
                        add(token, c10Forms(token, after.gender, "s"), `${MESSAGES.attribut} placé après lui, « ${span(after.s, after.head + 1)} » : « % ».`, "accord_attribut");
                    }
                }
                if (group.number === "p" && (place || opened) && (DET_PLUR.has(text(i + 1)) || QUANTITY_DETS.has(text(i + 1)) || C10_NUMERAL.test(text(i + 1)))) {
                    const after = c11ppGroup(tokens, i + 1, to);
                    if (after && after.number === "p" && !isTimeComplement(tokens, i + 1) && !c10Agrees(token, after.gender, "p") && !(reflexive && (!c13ppTransitive(lemma) || C12PP_BODY_PARTS.has(text(after.head))))) {
                        add(token, c10Forms(token, after.gender, "p"), `${MESSAGES.attribut} placé après lui, « ${span(after.s, after.head + 1)} » : « % ».`, "accord_attribut");
                    }
                }
            }

            // T8. Faute certaine (mot qui n'est pas un participe, ou participe au singulier après « sont »,
            //     « ont été ») : il ne reste qu'à choisir l'accord, et le sujet probable suffit : « Les offres
            //     reçues après la date limite ne sont pas étudié » → étudiées. Laisse de côté les verbes
            //     pronominaux au complément incertain (« ils se sont fait mal »).
            if (group && group.number && !["c'", "ce", "en"].includes(text(group.v - 1)) && !results.some((r) => r.start < token.end && token.start < r.end)
                && (isSure || (group.number === "p" && c10Agrees(token, "m", "s") && !c10Agrees(token, null, "p")))) {
                const reflexive = c11ppReflexive(tokens, group.v);
                const subject = !reflexive || (c13ppTransitive(lemma) && !INDIRECT_PRONOMINAL.has(lemma) && !OFTEN_INDIRECT.has(lemma) && !(next && (C11PP_DETS[next.lower] || has(next, /:Y/))))
                    ? c13ppLikelySubject(tokens, group.v, group.number, from) : null;
                if (subject && (subject.gender || group.number === "p")) {
                    const forms = subject.gender ? c10Forms(token, subject.gender, group.number) : [...c10Forms(token, "m", group.number), ...c10Forms(token, "f", group.number)];
                    if (isSure || subject.gender) {
                        add(token, forms, `${MESSAGES.attribut} « ${tokens[subject.k].text} » : « % ».`, "accord_attribut");
                    }
                }
            }

            // T14. Verbe pronominal suivi d'un attribut accordé avec le sujet, ou d'un adverbe de lieu : « se »
            //      est le complément direct (« Ma sœur s'est retrouvé seule » → retrouvée ; « toute la rue
            //      s'est retrouvé dehors »). Épargne « faire » et « laisser » (« elle s'est fait belle »).
            if (group && c11ppReflexive(tokens, group.v) && next && !["faire", "laisser"].includes(lemma) && c13ppTransitive(lemma) && !INDIRECT_PRONOMINAL.has(lemma)
                && (["dehors", "dedans", "debout"].includes(next.lower) || /^seule?s?$/.test(next.lower) || (has(next, /:A/) && !has(next, /:[GW]/) && !C10_NUMERAL.test(next.lower)))) {
                const e = c13ppSubjectEnd(tokens, group.v);
                const subject = c11ppSubject(tokens, e) ?? c13ppPronounSubject(tokens, e);
                if (subject && subject.gender && subject.number === group.number && !c10Agrees(token, subject.gender, subject.number)
                    && (!has(next, /:A/) || c10Agrees(next, subject.gender, subject.number))) {
                    add(token, c10Forms(token, subject.gender, subject.number), `Verbe pronominal, « se » est le complément direct : le participe s'accorde avec le sujet, « % ».`, "ppas_pronominal");
                }
            }

            // T9. Verbe pronominal suivi de son complément direct : le participe ne s'accorde pas avec le sujet
            //     (« elle s'est achetée deux paires de bottes » → acheté ; « elles se sont serrées la main » → serré).
            //     Épargne l'attribut (« elle s'est crue la plus forte ») et l'attitude (« couchée la tête haute »).
            if (group && !isSure && c11ppReflexive(tokens, group.v) && next && !next.punct && (C11PP_DETS[next.lower] || C10_NUMERAL.test(next.lower)) && !["au", "aux", "du", "des"].includes(next.lower) && !isTimeComplement(tokens, i + 1)
                && c13ppTransitive(lemma) && (!C11PP_ATTRIBUTIVE.has(lemma) || lemma === "trouver") && !["montrer", "révéler", "avérer", "sentir", "dire", "affirmer"].includes(lemma)) {
                const object = c11ppGroup(tokens, i + 1, to);
                const plain = conj.getConj(lemma, ":Q", ":m:s");
                const after = object && tokens[object.head + 1];
                const relative = tokens.slice(from, group.v).some((t) => ["que", "qu'"].includes(t.lower)) || C12PP_QUEL[text(from)];
                const at = c13ppSubjectEnd(tokens, group.v);
                // « Il a glissé et s'est foulée le pied » : le sujet est celui du verbe d'avant.
                const shared = at > from && ["et", "puis", "mais", ","].includes(text(at - 1)) && tokens.slice(from, at - 1).some(c11ppFiniteVerb);
                const subject = shared || (/^\p{Lu}/u.test(tokens[at - 1]?.text ?? "") && (has(tokens[at - 1], /:M/) || !morph(tokens[at - 1]).length)) || c13ppPronounSubject(tokens, at) || c11ppSubject(tokens, group.v) || c11ppSubject(tokens, at) || c11ppCoordinated(tokens, at) || c12ppCounted(tokens, at);
                if (object && subject && object.head >= 0 && has(tokens[object.head], /:N/) && plain && plain !== lower && !relative && !/^(?:euros?|francs?|dollars?|cents?|millions?|milliards?|centimes?)$/.test(text(object.head)) && !c11ppTimeLike(tokens[object.head]) && !/^(?:plus|moins|mieux|seule?s?|premiers?|premières?|derniers?|dernières?|une?|deux|trois)$/.test(text(i + 2))
                    && !(C12PP_BODY_PARTS.has(text(object.head)) && after && !after.punct && has(after, /:A/) && !PREPOSITIONS.has(after.lower))) {
                    for (let n = results.length - 1; n >= 0; n--) {
                        if (results[n].start === token.start && /_ppas_pronominal$/.test(results[n].rule)) {
                            results.splice(n, 1);
                        }
                    }
                    add(token, plain, `Le complément direct, « ${span(i + 1, object.head + 1)} », est placé après : le participe reste invariable, « % ».`, "ppas_pronominal");
                }
            }

            // T11. « Elle s'est proposé d'écrire » : la chose proposée est l'infinitif, « se » est indirect ; le
            //      participe est invariable, et l'accord que d'autres règles demandaient est retiré.
            if (group && !isSure && c11ppReflexive(tokens, group.v) && C13PP_SELF_TO.has(lemma) && ["de", "d'"].includes(text(i + 1)) && (has(tokens[i + 2], /:Y/) || has(tokens[i + 3], /:Y/))) {
                for (let n = results.length - 1; n >= 0; n--) {
                    if (results[n].start === token.start && /_ppas_pronominal$/.test(results[n].rule)) {
                        results.splice(n, 1);
                    }
                }
                (results.vetoes ?? []).push({ start: token.start, end: token.end, rule: /ppas/ });
                add(token, conj.getConj(lemma, ":Q", ":m:s"), "Le complément direct est l'infinitif placé après : le participe reste invariable, « % ».", "ppas_pronominal");
            }

            // T3. Après avoir, rien avant qui puisse être complément direct : le participe reste invariable,
            //     quel que soit le sujet, même loin ou coordonné : « Trois pommes et deux oranges ont disparues »
            //     → disparu ; « La pièce, pourtant bien écrite, n'a pas trouvée son public » → trouvé ; « le
            //     garagiste m'a dite que » → dit. Il n'y a pas besoin de lire le sujet : il suffit qu'aucun mot
            //     de la proposition ne puisse être le complément. Peuvent l'être : un pronom (« le », « la »,
            //     « les », « l' », « en », « me », « nous »…), « que » relatif, « quel », « combien ».
            //     Un verbe sans complément direct (« parler », « paraître ») n'en a jamais.
            //     Épargne les verbes conjugués avec être (« ils ont partis » : la faute est sur l'auxiliaire), les
            //     noms (« avoir vue sur »).
            let a = k;
            for (let guard = 0; guard < 3 && a >= from; guard++) {
                if (["rien", "tout", "tous", "toutes"].includes(text(a)) || (a < i && NEGATIONS.has(text(a))) || (c13ppBefore(tokens[a]) && !AVOIR_FORMS.has(text(a)))) {
                    a--;
                } else if (text(a) === "," && c11ppInciseStart(tokens, a + 1) > 0) {
                    a = c11ppInciseStart(tokens, a + 1) - 1;
                } else {
                    break;
                }
            }
            const agreed = morph(token).filter((m) => /:Q/.test(m)).every((m) => /:f|:[mfe]:p/.test(m));
            const base = conj.getConj(lemma, ":Q", ":m:s");
            const hyphen = /^(?:n')?(.+?)(?:-t)?-(?:je|tu|il|elle|on|nous|vous|ils|elles)$/.exec(text(a))?.[1];
            const avoir = AVOIR_FORMS.has(hyphen ?? text(a)) || text(a) === "avoir";
            if (avoir && agreed && text(a - 1) !== "peu" && base && base !== lower && !c13ppEtreVerb(lemma) && !C11PP_AVOIR_NOUNS.has(lower) && text(a) !== "eut") {
                const infinitive = has(next, /:Y/);
                let c = a - 1;
                let clitic = "";
                while (c >= from && (C10_CLITICS.has(text(c)) || OBJECT_PRONOUNS.has(text(c)) || ["se", "s'"].includes(text(c)))) {
                    const w = text(c);
                    // « nous avons », « vous avez » : sujet.
                    if ((w === "nous" && has(tokens[a], /:1p/)) || (w === "vous" && has(tokens[a], /:2p/))) {
                        break;
                    }
                    if (!["ne", "n'", "y", "lui", "leur"].includes(w)) {
                        clitic = w;
                    }
                    c--;
                }
                // Complément direct placé après : groupe nominal qui n'est ni un temps, ni une mesure, ni un attribut.
                const object = next && !next.punct && (C11PP_DETS[next.lower] || (C10_NUMERAL.test(next.lower) && morph(tokens[i + 2]).length)) && !["au", "aux", "du", "des"].includes(next.lower) && !isTimeComplement(tokens, i + 1) ? c11ppGroup(tokens, i + 1, to) : null;
                // « m'a racontée une drôle d'histoire » : un article indéfini suffit, même si le groupe se lit mal.
                const indefinite = next && ["un", "une"].includes(next.lower) && has(tokens[i + 2], /:[NA]/) && !C11PP_ATTRIBUTIVE.has(lemma) && !isTimeComplement(tokens, i + 1);
                const direct = (indefinite && !object) || !!object && !object.nouns.some((n) => c11ppTimeLike(tokens[n.k])) && !C12PP_BODY_PARTS.has(text(object.head)) && text(object.head) !== "long"
                    && !/^(?:plus|moins|mieux|même|mêmes|seule?s?|premiers?|premières?|derniers?|dernières?)$/.test(text(i + 2))
                    && (!C11PP_ATTRIBUTIVE.has(lemma) || ["rendre", "faire", "prendre", "laisser"].includes(lemma));
                const completive = next && ["que", "qu'"].includes(next.lower);
                // « que » d'avant : relatif après un nom ou un pronom (complément possible), conjonction après un
                // verbe, un adverbe, une préposition (« depuis que », « parce que », « il dit que »).
                // Sujet réduit à un mot inconnu ou à deux lettres : la phrase a pu être coupée dans un nom de site
                // (« que crates.io a retirée »).
                const cut = a > from && tokens.slice(from, a).every((t) => t.punct || (t.text.length < 3 && !has(t, /:G/)) || !has(t, /:(?:[NAGVW]|M[12])/)) && !direct && !completive;
                const mayBeObject = cut || tokens.slice(from, a).some((t, n) => {
                    if (C12PP_QUEL[t.lower] || ["combien", "lequel", "laquelle", "lesquels", "lesquelles"].includes(t.lower)) {
                        return true;
                    }
                    if (!["que", "qu'"].includes(t.lower)) {
                        return false;
                    }
                    const q = from + n;
                    // « si nombreux qu'ils aient été, ils n'ont servi à rien » : « que » a déjà son verbe.
                    // « une chose qu'il voit, utilise ou a demandée » : verbes coordonnés, « que » les complète tous.
                    if (!["et", "ou", "puis", "mais", ","].includes(text(c)) && tokens.slice(q, a).some((t) => t.text === ",") && c13ppBalanced(tokens, q + 1, a) < 0) {
                        return false;
                    }
                    const p = text(q) && tokens[q - 1];
                    const conjunction = p && !p.punct && q > from && (C13PP_BEFORE_QUE.has(p.lower)
                        || c10FiniteOnly(p) || (/^\p{L}/u.test(p.text) && morph(p).length > 0 && !has(p, /:[NAGQM]/) && !/^\p{Lu}/u.test(p.text)) || (isParticiple(p) && !has(p, /:N/) && c11ppTells(p, C11PP_TELL)));
                    return !conjunction;
                });
                const neverDirect = !c13ppTransitive(lemma) || C13PP_NEVER_DIRECT.has(lemma);
                // « nous a rendus les copies », « m'a dite que » : la personne est le complément indirect. « en »
                // est laissé : l'usage admet les deux accords (« j'en ai mangées »).
                // « des disques qu'il n'a jamais voulus vendre » : l'infinitif qui suit est le complément.
                const modal = infinitive && ["vouloir", "pouvoir", "devoir", "savoir", "oser"].includes(lemma) && !clitic;
                // « comme je vous l'ai expliquée » : « l' » reprend toute la phrase.
                const whole = text(a - 1) === "l'" && (tokens.slice(from, c + 1).some((t, n) => (t.lower === "comme" && /^(?:je|j'|tu|il|elle|on|nous|vous|ils|elles)$/.test(text(from + n + 1))) || (t.lower === "ainsi" && text(from + n + 1) === "que")) && (C11PP_TELL.has(lemma) || C13PP_CLAUSAL.has(lemma)));
                const ok = modal || whole || !mayBeObject && (neverDirect ? !["être", "avoir"].includes(lemma)
                    : !clitic || (!["le", "la", "les", "l'", "en", "se", "s'"].includes(clitic) && (direct || (completive && C13PP_TELL_TO.has(lemma)))));
                if (ok && !(infinitive && clitic) && !(has(token, /:N/) && !direct && !neverDirect)) {
                    add(token, base, "Avec avoir, sans complément direct placé avant, le participe reste invariable : « % ».", "ppas_avoir_invariable");
                }
            }

            // T6. « l' », « les » devant avoir : le nom repris est dans ce qui précède. S'il n'y a, avant la
            //     proposition, que des noms féminins du même nombre, le pronom est féminin : « La valise est
            //     prête, je l'ai pesé » → pesée ; « Tes clés ? Je les ai retrouvé » → retrouvées. Un mot
            //     sûrement faux (« je l'ai peser ») prend l'accord du dernier de ces noms.
            //     Épargne « l' » qui reprend toute une idée (« la réunion est annulée, il l'a confirmé ») :
            //     verbes de parole, de pensée, de volonté.
            const pronounAt = a - 1;
            if (avoir && pronounAt >= 0 && ["l'", "les"].includes(text(pronounAt)) && c13ppTransitive(lemma) && !has(next, /:Y/)
                && !(next && !next.punct && (["que", "qu'"].includes(next.lower) || (C11PP_DETS[next.lower] && !isTimeComplement(tokens, i + 1) && !["au", "aux", "du", "des"].includes(next.lower))))
                && (text(pronounAt) === "les" || isSure || !(c11ppTells(token, C11PP_TELL) || C13PP_CLAUSAL.has(lemma)))) {
                const number = text(pronounAt) === "les" ? "p" : "s";
                // La proposition du pronom commence après une ponctuation ou une conjonction ; son sujet n'est pas
                // un antécédent (« Les vacances qu'ils se sont offertes les ont ruinés »).
                let opening = pronounAt;
                let open = 0;
                let subjectOf = false;
                let asked = false;
                while (opening > 0 && pronounAt - opening < C13PP_REACH && !tokens[opening - 1].punct && !["et", "mais", "car", "donc", "or", "puis", "quand", "lorsque", "lorsqu'", "si", "parce", "puisque", "puisqu'"].includes(text(opening - 1))) {
                    // Relative encore ouverte (« le cas qui l'a gêné ») : le pronom est dedans, son antécédent avant.
                    if (["qui", "que", "qu'", "où", "dont"].includes(text(opening - 1)) && !open) {
                        // Le nom repris par « qui » est le sujet (« une appli qui l'a reçu »), pas le complément.
                        subjectOf = text(opening - 1) === "qui";
                        // « pas qui l'a publié » : interrogatif, sans antécédent ; rien ne dit ce que « l' » reprend.
                        asked = subjectOf && !(tokens[opening - 2]?.text === "," || has(tokens[opening - 2], /:[NAGM]/)) || (subjectOf && text(opening - 2) === "pas");
                        break;
                    }
                    open += c11ppFiniteVerb(tokens[opening - 1]) && !has(tokens[opening - 1], /:[GM]/) ? 1 : 0;
                    opening--;
                    // « La lettre brève et le ton sec l'ont surpris » : sans verbe avant « et », deux sujets.
                    if (text(opening - 1) === "et" && !tokens.slice(from, opening - 1).some((t) => t.punct || c11ppFiniteVerb(t))) {
                        opening--;
                    }
                }
                const seen = c13ppNominals(tokens, Math.max(0, opening - 2 * C13PP_REACH), opening).map((n) => ({ ...n, gender: c13ppGender(tokens, n) }));
                // Un nom propre ou inconnu peut être le mot repris (« Kaito tel qu'on l'a laissé »).
                if (subjectOf) {
                    seen.pop();
                }
                const obscure = asked || seen.some((n) => !n.pronoun && !n.gender && !n.number);
                const before = obscure ? [] : seen.filter((n) => n.number === number && !(n.pronoun && n.gender === null)
                    && !/-(?:là|ci)$/.test(text(n.k)) && !(text(n.k) === "foi" && ["ma", "par"].includes(text(n.k - 1))));
                const genders = new Set(before.map((n) => n.gender));
                if (before.length && ((genders.size === 1 && genders.has("f")) || (isSure && number === "p" && before.at(-1).gender))) {
                    const gender = before.at(-1).gender;
                    if (!c10Agrees(token, gender, number)) {
                        const forms = number === "p" && gender === "f" ? [...c10Forms(token, "f", "p"), ...c10Forms(token, "m", "p")] : c10Forms(token, gender, number);
                        // Alerte déjà là avec les deux genres (« cueillis, cueillies ») : le bon passe devant.
                        const known = results.find((r) => r.start === token.start && r.end === token.end && r.suggestions.length === 2 && r.suggestions.includes(forms[0]));
                        if (known && gender === "f") {
                            known.suggestions = [forms[0], ...known.suggestions.filter((x) => x !== forms[0])];
                        }
                        add(token, forms, `Avec avoir, le participe s'accorde avec « ${tokens[pronounAt].text.replaceAll("'", "")} », placé avant, qui reprend « ${tokens[before.at(-1).k].text} » : « % ».`, "ppas_cod_avant");
                    }
                }
            }

            // T7. Le nom juste avant « que » donne l'accord, quel que soit le sujet de la relative : pronom, nom
            //     propre, sujet inversé (« la clé que quelqu'un a déposé » → déposée ; « les recettes que tante
            //     Berthe a écrit » → écrites ; « des projets honnêtes que tu as former » → formés).
            //     Un participe bien écrit n'est repris que s'il ne s'accorde avec aucun nom du groupe (« le prix
            //     des livres que j'ai achetés ») et que rien, après lui, ne peut être son complément. Épargne
            //     « que » qui n'est pas un relatif (« la preuve que »), la durée et la mesure.
            const governed = ["à", "de", "d'"].includes(text(i + 1)) && (has(tokens[i + 2], /:Y/) || has(tokens[i + 3], /:Y/));
            const placed = !!next && !next.punct && !!C11PP_DETS[next.lower] && !["au", "aux", "du", "des"].includes(next.lower) && !isTimeComplement(tokens, i + 1);
            const degree = ["trop", "très", "si", "plus", "assez", "bien", "moins"].includes(text(i + 1)) && (c11ppAdverb(tokens[i + 2]) || ["vite", "tôt", "tard", "souvent", "longtemps"].includes(text(i + 2)));
            // « envoyées de Venise » : « de » devant un nom de lieu n'ouvre pas un complément direct.
            const origin = ["de", "d'"].includes(text(i + 1)) && /^\p{Lu}/u.test(tokens[i + 2]?.text ?? "") && !has(tokens[i + 2], /:[GN]/);
            const relativeFree = isSure || ((degree || origin || c11ppFreeAfter(tokens, i + 1)) && c10Agrees(token, "m", "s") && !["dire", "penser", "croire", "falloir", "prévoir", "espérer", "supposer"].includes(lemma) && !C11PP_ATTRIBUTIVE.has(lemma));
            if (avoir && relativeFree && c13ppTransitive(lemma) && (!NO_QUE_AGREEMENT.has(lemma) || (lemma === "faire" && text(a - 1) !== "il")) && !C13PP_NEVER_DIRECT.has(lemma) && !has(next, /:Y/) && !governed && !placed) {
                let que = tokens.findLastIndex((t, n) => n < a && n >= from && ["que", "qu'"].includes(t.lower));
                // « la pointe, que personne n'a essayé » : la virgule sépare le nom de sa relative.
                const link = que > from + 1 && text(que - 1) === "," && !isSure ? que : -1;
                que = link > 0 ? que - 1 : que;
                if (que > from && a - que <= 7 && !tokens.slice((link > 0 ? link : que) + 1, a).some((t) => /^[«»“”"()]$/.test(t.text)) && !c13ppBalanced(tokens, (link > 0 ? link : que) + 1, a) && has(tokens[que - 1], /:[NA]/) && !c11ppFiniteVerb(tokens[que - 1]) && !COMPLETIVE_NOUNS.has(text(que - 1)) && !C13PP_BEFORE_QUE.has(text(que - 1))) {
                    const n = c13ppNominals(tokens, from, que).filter((x) => !x.link).at(-1);
                    const cleft = n && ["est", "était", "sera"].includes(text((n.s ?? n.k) - 2)) && (C10_PREPS.has(text((n.s ?? n.k) - 1)) || PREPOSITIONS.has(text((n.s ?? n.k) - 1)));
                    const bare = n && has(tokens[n.k], /:V/) && !(n.s < n.k);
                    const chain = c13ppNominals(tokens, from, que, true);
                    // « un appartement près de la gare qu'il a rénové », « un livre sur la mer que j'ai lu » : le groupe
                    // complète un nom placé avant, qui est peut-être l'antécédent.
                    const start = n?.s ?? n?.k ?? 0;
                    const completes = C10_PREPS.has(text(start - 1)) || PREPOSITIONS.has(text(start - 1)) || ["du", "des", "au", "aux"].includes(text(start));
                    const reach = (x) => x.k >= start || (completes && !tokens.slice(x.k + 1, start).some((t) => t.punct || c10FiniteOnly(t)));
                    const unsafe = !isSure && (chain.some((x) => reach(x) && c10Agrees(token, x.gender, x.number)) || chain.at(-1)?.k !== (n?.k ?? -1) && !chain.at(-1)?.link || c11ppTimeLike(tokens[n?.k])
                        || !(n?.s < n?.k) || ["un", "une", "peu", "nombre"].includes(text((n?.s ?? 1) - 1)));
                    // « c'est aux femmes que tu m'as présenté » : « m' » est le complément direct.
                    const other = ["à", "aux", "au"].includes(text((n?.s ?? n?.k) - 1)) || ["aux", "au"].includes(text(n?.s ?? n?.k));
                    if (n && !unsafe && !(other && (!isSure || C10_CLITICS.has(text(a - 1)))) && !cleft && !bare && !C11PP_COLLECTIVE.has(text(n.k)) && !n.pronoun && n.gender && n.number && !c10Agrees(token, n.gender, n.number)) {
                        add(token, c10Forms(token, n.gender, n.number), `Avec avoir, le participe s'accorde avec « ${tokens[n.k].text} », repris par « que » : « % ».`, "ppas_cod_avant");
                    }
                }
            }

            // T10. Sujets coordonnés où un masculin l'emporte : « Mon fils et ses deux sœurs ont été exposées »
            //      → exposés.
            if (group && !isSure && !c11ppReflexive(tokens, group.v)) {
                const e = c13ppSubjectEnd(tokens, group.v);

                const pair = group.number === "p" && c10Agrees(token, "f", "p") && !c10Agrees(token, "m", "p") ? c11ppCoordinated(tokens, e) : null;
                if (pair?.gender === "m") {
                    add(token, c10Forms(token, "m", "p"), `${MESSAGES.attribut} ; avec un nom masculin parmi les sujets, c'est le masculin : « % ».`, "accord_attribut");
                }
            }

            // T12. « nous », « les », « la » + avoir + participe + adjectif attribut : « ce bruit nous a rendu
            //      fous » → rendus ; « il les a laissé seules » → laissées. L'adjectif montre le genre et le nombre.
            if (avoir && c10Agrees(token, "m", "s") && ["nous", "les", "la", "l'"].includes(text(a - 1)) && ["rendre", "laisser", "trouver", "juger", "croire"].includes(lemma) && next && !next.punct && has(next, /:A/) && !has(next, lemma === "rendre" ? /:[VGW]/ : /:[NVGW]/)
                && !(text(a - 1) === "nous" && has(tokens[a], /:1p/))) {
                const shown = morph(next).filter((m) => /:A/.test(m));
                const number = shown.every((m) => /:p/.test(m)) ? "p" : shown.every((m) => /:s/.test(m)) ? "s" : null;
                const gender = shown.every((m) => /:f:/.test(m)) ? "f" : "m";
                if (number && number === (["nous", "les"].includes(text(a - 1)) ? "p" : "s") && (number === "p" || gender === "f")) {
                    add(token, c10Forms(token, gender, number), `Avec avoir, le participe s'accorde avec « ${tokens[a - 1].text.replaceAll("'", "")} », placé avant, comme « ${next.text} » : « % ».`, "ppas_cod_avant");
                }
            }

            // T4. Participe épithète, collé au nom : « une affiche déchiré par le vent » → déchirée ; « freins
            //     révisé en juin » → révisés ; « la violence des coups porté » → portés. Le groupe se lit depuis
            //     son déterminant, ou depuis le début de la proposition s'il n'en a pas (style télégraphique).
            //     Le participe ne doit s'accorder avec aucun nom du groupe. Avec « le », « ses », « cette »…,
            //     il peut aussi qualifier le sujet (« Il a quitté la réunion épuisé ») : rien si un autre mot de
            //     la phrase lui va. Un groupe indéfini (« une affiche ») ou sans verbe avant n'a pas ce doute.
            //     Épargne le participe d'un verbe composé dont un complément s'est glissé au milieu (« ces gens
            //     ont par hasard été frappés », « elle n'est de fait assumée par personne »).
            const colored = (COLORS.has(text(k)) || text(k) === "châtain") && (k === from || has(tokens[k - 1], /:N/) || COLORS.has(text(k - 1)));
            if (!group && !avoir && k >= from && !tokens[k].punct && !(isParticiple(tokens[k]) && c13ppAfterVerb(tokens, k)) && (tokens[k].text.length > 2 || isAcronym(tokens[k])) && (!has(token, /:N/) || isTimeComplement(tokens, i + 1) || ["par", "à", "en", "depuis", "hier", "dans", "le"].includes(text(i + 1)))
                && (isSure || !c11ppFiniteVerb(token)) && c13ppCloses(tokens, i + 1)
                && !colored && !C13PP_DEGREE_NOUNS.has(text(k)) && !["être", "été"].includes(text(k)) && !C13PP_DOUBTFUL.has(text(k)) && (!BE_FORMS.has(text(k)) || C11PP_DETS[text(k - 1)]) && !has(tokens[k], /:Y/)
                && !(C11PP_PREPOSITION_PARTICIPLES.has(lower) && !["par", "en", "à"].includes(text(i + 1)) && !!next && !next.punct)
                && (has(tokens[k], /:[NA]/) || isAcronym(tokens[k]) || /^\p{Lu}/u.test(tokens[k].text))) {
                const e = k + 1;
                let g = null;
                for (let s = k; s >= from && k - s <= 14 && !(tokens[s].punct && !/^[°/\\]$/.test(tokens[s].text)); s--) {
                    const lead = C11PP_DETS[text(s)] || C10_NUMERAL.test(text(s)) || ["tout", "toute", "tous", "toutes"].includes(text(s));
                    const bare = !lead && has(tokens[s], /:N/) && !has(tokens[s], s === from ? /:G/ : /:[GW]/) && (s === from || tokens[s - 1].punct || ["et", "ou"].includes(text(s - 1)));
                    const h = lead || bare ? c11ppGroup(tokens, s, e, bare) : null;
                    if (h && h.end >= e && h.head >= 0) {
                        g = h;
                    }
                }
                // Mot juste avant le groupe, préposition sautée : « de l'insécurité et de l'instabilité provoquées ».
                const lead = g ? g.s - (g.s > from && (C10_PREPS.has(text(g.s - 1)) || PREPOSITIONS.has(text(g.s - 1))) ? 2 : 1) : -1;
                const coordinated = g && lead > from && ["et", "ou", "ni", ","].includes(text(lead)) && (!morph(tokens[lead - 1]).length || !!c13ppNominals(tokens, from, lead, true).length);
                // Groupe complément d'un mot que la lecture n'a pas rattaché : « un de leurs sondages pratiqué… ».
                const attached = g && lead >= from && (tokens[lead].text === ")" || ["un", "une", "aucun", "aucune", "chacun", "chacune"].includes(text(lead)) || C10_NUMERAL.test(text(lead)));
                const complement = g && lead >= from && (["de", "d'"].includes(text(g.s - 1)) || ["des", "du"].includes(text(g.s))) && !c11ppFiniteVerb(tokens[lead])
                    && (tokens[lead].text === ")" || has(tokens[lead], /:[NOGA]/)) && !(isParticiple(tokens[lead]) && c13ppAfterVerb(tokens, lead));
                const verbs = tokens.slice(from, to).filter((t) => c11ppFiniteVerb(t) || AVOIR_FORMS.has(t.lower) || BE_FORMS.has(t.lower));
                const lastVerb = g ? tokens.slice(from, g.s).findLastIndex((t) => !t.punct && has(t, /:V/) && (!has(t, /:[GN]/) || BE_FORMS.has(t.lower) || AVOIR_FORMS.has(t.lower))) : -1;
                const compound = lastVerb >= 0 && has(tokens[from + lastVerb], />(?:être|avoir)\//);
                // « la grotte reproduit l'original », seul verbe de la phrase : ce n'est pas un participe.
                // En tête de proposition, il ne l'est que si un autre verbe conjugué vient aussitôt après, sans mot
                // qui ouvre une proposition (« Une maison construit en 1930 est à vendre », pas « chaque entrée
                // dit où elle va » ni « ce qu'une commande refait »).
                const finite = has(token, /:V[^/]*:(?:Ip|Is)[^/]*:3s/) && g && (() => {
                    if (g.s > from && !tokens[g.s - 1].punct && !["et", "ou", "mais", "que", "qu'", "où", "dont", "car", "si", "quand"].includes(text(g.s - 1)) && verbs.some((t) => t.start < tokens[g.s].start)) {
                        return false;
                    }
                    // « Ce que la mairie construit est financé » : un seul verbe suit, celui de la principale ;
                    // la relative ouverte a besoin du sien.
                    if (["que", "qu'", "où", "dont"].includes(text(g.s - 1)) && !verbs.some((t) => t.start < tokens[g.s].start)) {
                        return true;
                    }
                    for (let n = i + 1; n < to; n++) {
                        if (tokens[n].punct || ["et", "ou", "mais", "que", "qu'", "qui", "où", "dont", "car", "si", "quand", "quel", "quelle", "quels", "quelles", "laquelle", "lequel"].includes(text(n))) {
                            return true;
                        }
                        if (c11ppFiniteVerb(tokens[n])) {
                            return false;
                        }
                    }
                    return true;
                })();
                const nouns = g ? g.nouns.filter((n) => n.number && !c11ppLocution(tokens, n)).map((n) => ({ ...n, gender: c13ppGender(tokens, n) })) : [];
                const verbBefore = g && tokens.slice(from, g.s).some((t) => !t.punct && has(t, /:V/) && !has(t, /:G/));
                const indefinite = g && (["un", "une", "des", "plusieurs", "quelques", "aucun", "aucune", "chaque", "d'autres"].includes(text(g.s)) || C10_NUMERAL.test(text(g.s)) || nouns[0]?.bare);
                // « Socle 78 partagé », numéro devant un nom au singulier : pas un compte.
                const label = g && /^\d/.test(text(g.s)) && nouns[0] && /^\p{Lu}/u.test(tokens[nouns[0].k].text) || g && C10_NUMERAL.test(text(g.s)) && nouns[0] && has(tokens[nouns[0].k], /:N[^/]*:s/) && !has(tokens[nouns[0].k], /:N[^/]*:[pi]/) && !["un", "une"].includes(text(g.s));
                // « Réglages, téléchargements de modèles porté, » : dans une liste, le participe peut juger l'ensemble.
                const listed = g && nouns[0]?.bare !== false && !C11PP_DETS[text(g.s)] && g.s > from && text(g.s - 1) === "," && c10Agrees(token, "m", "s") && (!next || next.punct);
                const collective = label || listed || g && g.nouns.some((n) => C11PP_COLLECTIVE.has(text(n.k)) || C11PP_COLLECTIVE.has(text(n.k).replace(/s$/, "")) || c11ppTimeLike(tokens[n.k]));
                if (nouns.length && !attached && !(finite && !isSure) && nouns.every((n) => n.gender || n.number === "p") && !collective && !g.nouns.some((n) => c10Agrees(token, c13ppGender(tokens, n), n.number)) && !nouns.some((n) => c10Agrees(token, n.gender, n.number))
                    && !(coordinated && c10Agrees(token, null, "p"))
                    // « Des articles défini et indéfini », « des collègues déçu et amer » : un singulier chacun.
                    && !(["et", "ou"].includes(text(i + 1)) && nouns.every((n) => n.number === "p" && c10Agrees(token, n.gender, "s") && has(tokens[i + 2], /:[AQ]/) && c10Agrees(tokens[i + 2], n.gender, "s")) && !isSure)) {
                    const others = ((verbBefore && !indefinite) || compound || complement) && !isSure ? c13ppNominals(tokens, from, g.s, true) : [];
                    if (!others.some((n) => c10Agrees(token, n.gender, n.number))) {
                        // Plusieurs noms : celui du nombre écrit d'abord (« base de données redémarré » → redémarrée).
                        const plural = c10Agrees(token, null, "p") && !c10Agrees(token, null, "s");
                        const ordered = [...nouns].sort((x, y) => (isSure ? 0 : Number((x.number === "p") !== plural) - Number((y.number === "p") !== plural)));
                        // « un frère et une sœur réuni » : les deux noms d'abord quand le verbe les met ensemble ;
                        // sinon le dernier, celui du nombre écrit (« un pique-nique et une tenue adapté »).
                        const pair = coordinated && !plural && ["et", "ou"].includes(text(lead)) ? c13ppNominals(tokens, from, lead).at(-1) : null;
                        const both = pair && pair.number === "s" ? c10Forms(token, pair.gender === "f" && ordered[0].gender === "f" ? "f" : "m", "p") : [];
                        const near = ordered.flatMap((n) => c10Forms(token, n.gender, n.number));
                        const forms = C13PP_TOGETHER.has(lemma) ? [...both, ...near] : [...near, ...both];
                        add(token, forms, `Le participe se rapporte à « ${tokens[ordered[0].k].text} » : « % ».`, "accord_attribut");
                    }
                }
            }

            // V1. « Il a quitté la salle épuisé », « Ils sont rentrés de la plage bronzés » : après un verbe de
            //     mouvement, le participe qui va avec le sujet et pas avec le nom voisin est à sa place.
            if (!group && !avoir && k > from && has(tokens[k], /:N/) && ["la", "sa", "ma", "ta", "cette", "le", "son", "mon", "ton", "ce", "l'", "les", "ses", "mes", "tes", "ces"].includes(text(k - 1)) && (!next || next.punct || ["et", "mais", "par", "de"].includes(next.lower))) {
                const moved = tokens.slice(from, k).some((t) => morph(t).some((m) => /:V/.test(m) && C13PP_MOVES.has(lemmaOf(m))));
                const gender = c10NounGender(tokens[k]);
                const subject = moved ? c13ppNominals(tokens, from, k - 1)[0] : null;
                if (subject?.gender && gender && subject.number && !c10Agrees(token, gender, DET_PLUR.has(text(k - 1)) ? "p" : "s") && c10Agrees(token, subject.gender, subject.number)) {
                    (results.vetoes ?? []).push({ start: tokens[k - 1].start, end: token.end, rule: /gn_/, inside: true });
                }
            }

            // T5. Participe en apposition après une virgule : « Les invités étaient partis, déçu par le repas »
            //     → déçus ; « ma fille Inès, inscrit en cinquième » → inscrite. Il peut qualifier n'importe quel
            //     nom ou pronom de la phrase : l'alerte ne vient que s'il ne va avec aucun, et propose l'accord avec
            //     le sujet, puis avec le nom juste avant la virgule. Suivi d'un complément (« par », « de », « en »…)
            //     ou d'un temps, jamais d'un nom (« , vu la situation, »).
            // « Les plastiques, une fois fondu, deviennent… » : « une fois » compris entre la virgule et le participe.
            const once = text(k) === "fois" && text(k - 1) === "une" ? 2 : 0;
            const comma = text(k - once) === "," && !["et", "ou", "mais", "ni", "puis"].includes(text(k - once - 1)) ? k - once : -1;
            if (comma > from && !group && !avoir && (once || !has(token, /:N/) || text(i + 1) === "par") && next && (once ? text(i + 1) === "," : !next.punct) && (c13ppCloses(tokens, i + 1) || ["trop", "très", "si", "assez", "plus", "bien"].includes(next.lower)) && !c11ppFiniteVerb(next) && !["et", "ou", "mais", "que", "qu'", "qui"].includes(next.lower)
                && !C11PP_PREPOSITION_PARTICIPLES.has(lower)) {
                const all = c13ppNominals(tokens, from, to, true).filter((n) => n.k < comma || n.pronoun || (tokens[n.k - 1]?.text === "," && !has(tokens[n.k], /:V[^/]*:(?:Ip|Iq|Is|If|K)/)));
                // Le groupe qui ouvre la proposition, entre deux virgules et suivi de son verbe, est le seul nom
                // que l'incise qualifie : « mais la notice, traduite du coréen, les rend… ».
                const opening = c11ppOpener(tokens, comma) + 1;
                const alone = C11PP_DETS[text(opening)] && !["et", "ou", "ni"].includes(text(opening - 1)) ? c11ppGroup(tokens, opening, comma) : null;
                let closing = i + 1;
                while (closing < to && text(closing) !== ",") {
                    closing++;
                }
                let main = closing + 1;
                while (main < to && (C10_CLITICS.has(text(main)) || ["le", "la", "les", "l'", "se", "s'", "ne", "n'"].includes(text(main)))) {
                    main++;
                }
                const sole = alone && alone.end === comma && closing < to && c11ppFiniteVerb(tokens[main]) && !alone.nouns.some((n) => c11ppTimeLike(tokens[n.k]));
                // Plusieurs noms : un participe au pluriel peut les reprendre ensemble (« le nom et l'adresse, lus
                // dans le fichier »). Parenthèse fermée qui n'est pas ouverte ici, mots cités : lecture trop peu sûre.
                const several = !c10Agrees(token, null, "s") && (sole ? alone.nouns : all.filter((n) => n.k < comma)).length > 1;
                const cited = tokens.slice(from, i).some((t) => /^[«»“”")]$/.test(t.text));
                const before = several || cited ? [] : sole ? alone.nouns : all.filter((n) => n.k < comma);
                const imperative = has(tokens[from], /:E/) && !has(tokens[from], /:[NG]/);
                // « Trahi de toutes parts, accablé d'injustices, » : le qualifié n'est pas encore écrit.
                const fronted = isParticiple(tokens[from]) || has(tokens[from], /:A/);
                if (before.length && !imperative && !(fronted && !has(tokens[from], /:[DG]/)) && !(sole ? alone.nouns : all).some((n) => c10Agrees(token, n.gender, n.number))) {
                    const near = before.filter((n) => !c11ppTimeLike(tokens[n.k]) && n.number && (n.gender || n.number === "p"));
                    // Le groupe collé à la virgule est retenu s'il suit le verbe (« nos horaires, modifiés pour… »).
                    const subject = near[0];
                    const last = near.at(-1);
                    const forms = [subject, last].filter(Boolean).flatMap((n) => c10Forms(token, n.gender, n.number));
                    if (subject) {
                        add(token, forms, `Le participe se rapporte à « ${tokens[subject.k].text} » : « % ».`, "accord_attribut");
                    }
                }
            }
        });
    }

    function campagne13Participes(tokens, push, line) {
        if (!hasConj) {
            return;
        }
        const results = outils.currentResults;
        const vetoes = results.vetoes ?? [];
        const text = (k) => tokens[k]?.lower ?? "";

        // Le tour 1 met au pluriel sans genre (« basculé » → basculés, basculées) un participe dont le tour 2
        // sait lire le sujet : le genre trouvé passe devant.
        // V3. « résultat partie par partie », « ligne par ligne » : le nom répété n'est ni participe ni adjectif.
        tokens.forEach((t, i) => {
            if (!t.punct && text(i + 1) === "par" && text(i + 2) === t.lower && has(t, /:N/)) {
                vetoes.push({ start: t.start, end: t.end, rule: /gn_|accord_/ }, { start: tokens[i + 2].start, end: tokens[i + 2].end, rule: /gn_|accord_/ });
            }
        });
        c13ppGenderFirst(tokens, results);
        c13ppAgreement(tokens, push, line, new Set());

        // V2. « Son banc a été mesuré, et changer le joint ne sert à rien » : l'infinitif coordonné a son propre
        //     verbe conjugué, il en est le sujet ; la règle « a vérifié… et changer » n'a rien à y corriger.
        const coordinated = results.some((r) => /_participe_coordonne$/.test(r.rule)) ? new Map(tokens.map((t, i) => [t.start, i])) : null;
        for (let n = results.length - 1; coordinated && n >= 0; n--) {
            const i = /_participe_coordonne$/.test(results[n].rule) ? coordinated.get(results[n].start) ?? -1 : -1;
            for (let v = i + 1; i >= 0 && v - i < C13PP_REACH && has(tokens[i], /:Y/) && v < tokens.length && !tokens[v].punct && !["et", "ou", "mais", "qui", "que", "qu'", "dont", "où", "car", "quand", "si"].includes(text(v)) && !has(tokens[v], /:Os/); v++) {
                // « puis redémarrer les conteneurs avec docker compose » : un mot inconnu juste avant, pas un verbe.
                if (text(i - 1) === "puis" || !morph(tokens[v - 1]).length) {
                    break;
                }
                if (c11ppFiniteVerb(tokens[v]) || (["ne", "n'"].includes(text(v)) && !has(tokens[v + 1], /:Y/) && !["pas", "plus", "rien", "jamais"].includes(text(v + 1)))) {
                    results.splice(n, 1);
                    break;
                }
            }
        }

        // T13. « à », « pour », « sans » + participe en -é, sans rien qui en fasse un nom ou un attribut :
        //      l'infinitif (« (à décompressé) » → décompresser ; « sans essayé les autres » → essayer).
        //      « à » peut aussi être « a » mal écrit (« il à mangé ») : il doit ouvrir la phrase, la parenthèse ou
        //      la citation, ou suivre un nom dans une proposition qui a déjà son verbe. « pour » suit parfois un
        //      verbe d'opinion (« tenu pour réglé »).
        tokens.forEach((token, i) => {
            const lead = text(i - 1);
            if (i < 1 || !/é$/.test(token.lower) || !["à", "pour", "sans"].includes(lead) || !isParticiple(token) || has(token, /:[GW]/) || ["côté", "volonté"].includes(token.lower)) {
                return;
            }
            const infinitive = lemmaOf(participleEntry(token));
            // Un nom sans article : « pour employé modèle », « sans passé ».
            if (!/er$/.test(infinitive) || (has(token, /:N/) && !C11PP_DETS[text(i + 1)] && lead !== "à")) {
                return;
            }
            if (has(token, /:N/) && ["et", "ou"].includes(text(i + 1)) && has(tokens[i + 2], /:N/)) {
                return;   // « appel à délégué et syndicat » : deux noms sans article
            }
            const [from, to] = c13ppSentence(tokens, i);
            // Une seule virgule avant (« la liste, à envoyé au client ») : jamais entre un sujet et son verbe, alors
            // que deux ferment une incise (« le directeur, pressé, à oublié »). « ou à », « à lire et à » : parallèle.
            const opening = i - 2 < from || (tokens[i - 2].punct && ![",", ")"].includes(tokens[i - 2].text))
                || (text(i - 2) === "," && !tokens.slice(from, i - 2).some((t) => [",", ")"].includes(t.text)))
                || (["et", "ou"].includes(text(i - 2)) && (has(tokens[i - 3], /:Y/) || (text(i - 2) === "ou" && has(tokens[i - 3], /:[AQ]/))));
            // Un verbe conjugué dans la même proposition, avant (« il reste un dossier à traité ») ou après (« la clé
            // à utilisé est celle-ci ») ; une autre proposition n'y compte pas (« le moteur à lâché, j'ai tout refait »).
            const same = (step) => {
                for (let n = i + 2 * step; n >= from && n < to && n >= 0 && !tokens[n].punct; n += step) {
                    if (["et", "ou", "mais", "que", "qu'", "qui", "où", "dont", "car", "si", "quand", "comme", "donc", "je", "j'", "tu", "il", "elle", "on", "nous", "vous", "ils", "elles"].includes(text(n))) {
                        return false;
                    }
                    const spoken = has(tokens[n], /:V[^/]*:(?:Ip|Iq|Is|If|K)/) && has(tokens[n - 1], /:Os/) && !C11PP_DETS[text(n - 1)];
                    if (spoken || (c11ppFiniteVerb(tokens[n]) && !(has(tokens[n], /:[NA]/) && (C11PP_DETS[text(n - 1)] || C10_PREPS.has(text(n - 1)) || has(tokens[n - 1], /:N/))))) {
                        // Verbe d'une relative (« l'homme qui répare la voiture à appelé ») : le verbe principal manque.
                        for (let m = n - 1; step < 0 && m >= from && !tokens[m].punct; m--) {
                            if (["qui", "que", "qu'", "où", "dont", "si", "quand", "comme", "comment", "pourquoi"].includes(text(m))) {
                                return false;
                            }
                        }
                        return true;
                    }
                }
                return false;
            };
            const owned = lead === "à" && same(-1);
            const others = owned || same(1);
            const opinion = lead === "pour" && tokens.slice(from, i).some((t) => morph(t).some((m) => ["passer", "tenir", "laisser", "donner", "prendre", "compter", "avoir", "faire"].includes(lemmaOf(m)) && /:V/.test(m)));
            // Le verbe est déjà là et le nom est son complément (« j'ai une lettre à posté ») : « à » est juste.
            if (owned && has(tokens[i - 2], /:N/)) {
                for (let n = results.length - 1; n >= 0; n--) {
                    if (results[n].start === tokens[i - 1].start && results[n].end === tokens[i - 1].end) {
                        results.splice(n, 1);
                    }
                }
            }
            if (opinion || (lead === "à" && !opening && !(others && has(tokens[i - 2], /:[NA]/) && !has(tokens[i - 2], /:M/)))
                || results.some((r) => r.start < token.end && tokens[i - 1].start < r.end)) {
                return;
            }
            push(token, token.end, infinitive, `Après « ${lead} », c'est l'infinitif : « ${infinitive} ».`, "infinitif_preposition", "conjugaison");
        });

        // T1. Mot écrit à la place du participe, juste après avoir, être ou un verbe attributif (adverbes
        //     sautés) : « la lampe que mon oncle a fabriquer » → fabriquée ; « Les vélos ? Le voisin les a
        //     ranger » → rangés ; « les consignes qu'il nous a transmit » → transmises. Les règles d'accord
        //     sont rejouées sur la phrase où le participe a pris sa place ; seul compte ce qu'elles disent de
        //     lui. Si elles se taisent (masculin singulier, sujet incertain), l'alerte déjà là reste seule.
        //     Épargne l'infinitif attribut suivi de son complément direct (« l'idée est repeindre le salon »)
        //     et ce qui suit « c'est » (« c'est exagérer »).
        const meant = new Map();
        tokens.forEach((token, i) => {
            const pp = i > 0 ? c13ppMeant(token) : null;
            let k = i - 1;
            while (pp && k >= 0 && i - k <= 4 && (NEGATIONS.has(text(k)) || c11ppAdverb(tokens[k]) || ["tous", "toutes", "tout"].includes(text(k)))) {
                k--;
            }
            const aux = pp ? tokens[k] : null;
            if (!aux || (aux.punct && aux.text !== ",")) {
                return;
            }
            const inverted = /^(.+?)(?:-t)?-(?:je|tu|il|elle|on|nous|vous|ils|elles)$/.exec(aux.lower)?.[1];
            const avoir = AVOIR_FORMS.has(inverted ?? aux.lower);
            const etre = BE_FORMS.has(inverted ?? aux.lower) || ["été", "être"].includes(aux.lower) || (!!c11ppCopulaGroup(tokens, i) && !has(token, /:Y/));
            const object = text(k - 1) !== "où" && (has(token, /:Y/) || /ez$/.test(token.lower)) && !avoir && !["été", "être"].includes(aux.lower) && !!C11PP_DETS[text(i + 1)] && !isTimeComplement(tokens, i + 1);
            // « ce qu'est aimer », « soit manger, soit dormir » : l'infinitif y est à sa place.
            const bare = has(token, /:Y/) && etre && !avoir && (["que", "qu'"].includes(text(k - (["ne", "n'"].includes(text(k - 1)) ? 2 : 1)))
                || (aux.lower === "soit" && tokens.some((t, n) => n !== k && t.lower === "soit")));
            // Mot collé à un nom, ou après la virgule qui le suit : « les documents envoyer hier sont perdus » →
            // envoyés ; « une réunion organiser par le maire » → organisée. Un infinitif y est possible quand la
            // proposition a un verbe qui en demande un (« laisser les enfants jouer », « voir le temps passer ») :
            // il faut alors que rien, avant, ne soit un verbe, ou que « par » le suive.
            const from = c13ppSentence(tokens, i)[0];
            const noun = !avoir && !etre && i > from && !c11ppFiniteVerb(token) ? tokens[i - 1].text === "," ? tokens[i - 2] : has(tokens[i - 1], /:[NA]/) && !has(tokens[i - 1], /:[GWY]/) ? tokens[i - 1] : null : null;
            // « croit aimer » : un nom qui est aussi un verbe conjugué demande son déterminant.
            const at = tokens[i - 1].text === "," ? i - 2 : i - 1;
            const sureNoun = !!noun && (!has(noun, /:V[^/]*:(?:Ip|Iq|Is|E)/) || at === from || !!C11PP_DETS[text(at - 1)] || !!C11PP_DETS[text(at - 2)]);
            if (sureNoun && i - 1 > from && (has(noun, /:N/) || has(noun, /:A/)) && !c11ppFiniteVerb(noun) && c13ppCloses(tokens, i + 1)) {
                const verbs = tokens.slice(from, i).filter((t) => !t.punct && has(t, /:V/) && !has(t, /:[GN]/) || c11ppFiniteVerb(t));
                const governs = tokens.slice(from, i).some((t) => morph(t).some((m) => /:V/.test(m) && C13PP_GOVERNS.has(lemmaOf(m))));
                const passive = text(i + 1) === "par" && !["exemple", "contre", "ailleurs", "hasard", "terre", "conséquent"].includes(text(i + 2));
                const lead = [...tokens.slice(from, i)].some((t) => PREPOSITIONS.has(t.lower) && ["pour", "de", "d'", "sans", "à", "afin"].includes(t.lower));
                // « le verbe aller », « le bouton enregistrer » : l'infinitif nomme la chose.
                const named = /^(?:verbe|mot|terme|infinitif|auxiliaire|bouton|commande|touche|option|menu|onglet|fonction|lien|action|mode)s?$/.test(noun.lower);
                // Suite d'infinitifs (« déplacer les objets, soigner par la pensée ») ; « Relancer ouvre une fenêtre ».
                const series = tokens.slice(from, i).some((t) => has(t, /:Y/) && !has(t, /:[NA]/));
                if (!governs && !series && (passive || (!named && !c11ppFiniteVerb(tokens[i + 1]) && !verbs.length && !lead && tokens.slice(i + 1, c13ppSentence(tokens, i)[1]).some(c11ppFiniteVerb)))) {
                    meant.set(token.start, { ...token, text: pp, lower: pp, aux: "nom", at: i });
                }
                return;
            }
            if ((avoir || etre) && !object && !bare && !["c'", "ce"].includes(text(k - (["ne", "n'"].includes(text(k - 1)) ? 2 : 1)))) {
                meant.set(token.start, { ...token, text: pp, lower: pp, aux: avoir ? "avoir" : "être", at: i });
            }
        });
        if (meant.size) {
            const replayed = tokens.map((t) => meant.get(t.start) ?? t);
            // Les alertes déjà posées sur ces mots feraient taire les règles : mises de côté, le temps de la relecture.
            const aside = results.filter((r) => meant.has(r.start));
            const others = results.filter((r) => !meant.has(r.start));
            const judged = vetoes.length;
            results.splice(0, results.length, ...others);
            outils.grammarRules(replayed, push, vetoes);
            for (const rule of [outils.realRules, campagne10Participes, campagne11Participes, campagne12Participes]) {
                rule(replayed, push, line);
            }
            c13ppGenderFirst(replayed, results);
            c13ppAgreement(replayed, push, line, new Set(meant.keys()));
            const found = results.filter((r) => meant.has(r.start) && r.end === meant.get(r.start).end && /_(?:ppas_\w+|accord_attribut(?:_sujet)?)$/.test(r.rule) && !others.includes(r));
            vetoes.length = judged;
            results.splice(0, results.length, ...others, ...aside);
            // Sans accord trouvé, une forme conjuguée après être reste une faute : « il devait être fais » →
            // fait. « fait » devant un infinitif est invariable : « il s'est fais opérer » → fait.
            for (const [start, t] of meant) {
                const i = t.at;
                let v = i - 1;
                while (v > 0 && (NEGATIONS.has(text(v)) || c11ppAdverb(tokens[v]))) {
                    v--;
                }
                if (t.aux === "nom" && !found.some((r) => r.start === start)) {
                    const nouns = c13ppNominals(tokens, c13ppSentence(tokens, i)[0], i).filter((n) => !n.pronoun);
                    if (nouns.length && c10Agrees(t, nouns[0].gender, nouns[0].number) && nouns[0].gender && nouns[0].number) {
                        found.push({ start, end: t.end, kind: "grammaire", detail: "accord", suggestions: [t.lower], rule: "", message: `Après un nom, c'est le participe passé : « ${t.lower} ».` });
                    }
                    continue;
                }
                const infinitive = t.lower === "fait" && (has(tokens[i + 1], /:Y/) || (["se", "s'"].includes(text(i + 1)) && has(tokens[i + 2], /:Y/)));
                const heard = !has(tokens[i], /:Y/) && !/ez$/.test(tokens[i].lower);
                const alone = !found.some((r) => r.start === start);
                const silent = alone && !results.some((r) => r.start < t.end && start < r.end);
                const etre = t.aux === "être" && BE_FORMS.has(text(v)) ? v : text(v) === "été" && AVOIR_FORMS.has(text(v - 1)) ? v - 1 : -1;
                // Après être, sans article, un nom homographe n'est attribut que s'il nomme une personne : il a
                // alors un féminin en -ère (« il est boulanger », pas « chaque point est cocher ») ; un verbe sans
                // complément direct reste dans le doute (« le plus simple est dîner dehors »).
                const person = (w) => has(w, /:N/) && (!c13ppTransitive(lemmaOf(participleEntry(t))) || has({ ...w, text: w.lower.replace(/er$/, "ère"), lower: w.lower.replace(/er$/, "ère") }, /:N/)) && !(text(i + 1) === "par" && !["exemple", "ailleurs", "hasard", "contre"].includes(text(i + 2)));
                // « J'ai été chercher du pain » : « été » pour « allé ».
                const went = silent && text(v) === "été" && has(tokens[i], /:Y/);
                if (alone && !infinitive && !went && etre > 0) {
                    const finite = text(etre);
                    const number = C10_ETRE[finite] ?? C10_AVOIR[finite] ?? (has(tokens[etre], /:[123]p/) ? "p" : "s");
                    const reflexive = ["se", "s'", "me", "m'", "te", "t'"].includes(text(etre - 1)) || (["nous", "vous"].includes(text(etre - 1)) && text(etre - 1) === text(etre - 2));
                    const lemma = lemmaOf(participleEntry(t));
                    const n = tokens[i + 1];
                    const object = !!n && !n.punct && !["au", "aux", "du", "des"].includes(n.lower) && (!!C11PP_DETS[n.lower] || C10_NUMERAL.test(n.lower)) && !isTimeComplement(tokens, i + 1);
                    let forms = null;
                    if (reflexive && c13ppTransitive(lemma) && (object || INDIRECT_PRONOMINAL.has(lemma) || (lemma === "laisser" && has(n, /:Y/)))) {
                        // « elle s'est laver les mains » → lavé ; « ils se sont parler » → parlé.
                        forms = [t.lower];
                    } else if ((!reflexive || !OFTEN_INDIRECT.has(lemma)) && !(silent && person(tokens[i]))) {
                        const subject = c13ppLikelySubject(replayed, etre, number, c13ppSentence(tokens, i)[0]);
                        // Vouvoiement : le singulier d'abord, « vous » seul ne disant rien du nombre.
                        const polite = subject && text(subject.k) === "vous";
                        forms = !subject ? null : polite ? [t.lower, ...["f:s", "m:p", "f:p"].map((x) => inflectAdjective(t, ...x.split(":")))]
                            : [...new Set((subject.gender ? [subject.gender] : ["m", "f"]).map((x) => (x === "m" && number === "s" ? t.lower : inflectAdjective(t, x, number))))];
                    }
                    // « Lire, ce n'est pas épeler » : un infinitif sujet appelle un infinitif attribut.
                    if (silent && tokens.slice(c13ppSentence(tokens, i)[0], etre).some((x, n) => has(x, /:Y/) && (n === 0 || !has(x, /:N/)))) {
                        forms = null;
                    }
                    forms = forms?.filter(Boolean);
                    if (forms?.length) {
                        found.push({ start, end: t.end, kind: "grammaire", detail: "accord", suggestions: forms, rule: "", message: `Après être, c'est le participe passé : « ${forms[0]} ».` });
                        continue;
                    }
                }
                if (infinitive || (heard && silent && t.aux === "être" && (BE_FORMS.has(text(v)) || ["été", "être"].includes(text(v))) && C10_ETRE[text(v)] !== "p")) {
                    for (let n = found.length - 1; n >= 0; n--) {
                        if (found[n].start === start) {
                            found.splice(n, 1);
                        }
                    }
                    found.push({ start, end: t.end, kind: "grammaire", detail: "accord", suggestions: [t.lower], rule: "",
                        message: infinitive ? "Devant un infinitif, « fait » reste invariable." : `Après être, c'est le participe passé : « ${t.lower} ».` });
                }
            }
            for (const r of found) {
                for (let n = results.length - 1; n >= 0; n--) {
                    if (results[n].start < r.end && r.start < results[n].end) {
                        results.splice(n, 1);
                    }
                }
                results.push({ ...r, rule: "aria_homophone_participe_accorde" });
            }
        }
    }

    return { campagne10Participes, campagne11Participes, campagne12Participes, campagne13Participes };
});
