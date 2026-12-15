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
        if (!(g && g.end === e) && b >= 0 && ["que", "qu'"].includes(tokens[b].lower)) {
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
        if (verb && (c10FiniteOnly(verb) || AVOIR_FORMS.has(verb.lower) || ["sont", "seront", "étaient", "était", "sera", "serait", "seraient", "soit", "soient"].includes(verb.lower))) {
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
        if (link && !link.punct && ((has(link, /:[WR]/) && !has(link, /:[VN]/)) || (has(link, /:N/) && !has(link, /:V/) && !C11PP_DETS[c11ppText(tokens, de - 2)] && !C10_PRE_ADJECTIVES.test(c11ppText(tokens, de - 2))))) {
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

    function c11ppAntecedent(tokens, q, line) {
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
        if (/\b(?:c['’]est|c['’]était|ce\s+sont|ce\s+fut)\b/i.test(line.slice(0, tokens[q].start))) {
            return null;
        }
        const last = tokens[e - 1];
        if (!comma && (COMPLETIVE_NOUNS.has(last.lower) || COMPLETIVE_NOUNS.has(last.lower.replace(/s$/, "")))) {
            return null;
        }
        // Un nom sans déterminant forme un nom composé avec le précédent (« mots de passe », « boîte à
        // musique ») ; au pluriel, c'est un indéfini (« une boîte de chocolats ») qui peut être l'antécédent.
        const all = group.nouns.filter((n) => (!n.bare || n.number === "p") && n.number && !c11ppLocution(tokens, n));
        if (all.some((n) => c11ppTimeLike(tokens[n.k]))) {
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
                const ante = c11ppAntecedent(tokens, i, line);
                const rel = ante ? c11ppRelativeParticiple(tokens, i) : null;
                if (rel) {
                    const { p, inverted } = rel;
                    const aux = tokens[rel.aux];
                    const pp = tokens[p];
                    const lemma = line[pp.end] !== "-" ? lemmaOfToken(pp) : "";
                    let ok = !!lemma && (conj.getVtyp(lemma) || "")[3] === "t" && !NO_QUE_AGREEMENT.has(lemma) && !C10_NO_QUE.has(lemma);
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
            if ((participle || leading) && !C11PP_PREPOSITION_PARTICIPLES.has(lower) && !C11PP_DETS[text(i + 1)] && !(lower === "mis" && text(i + 2) === "part")) {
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
                const before = compound ? de - 1 - (["à", "en"].includes(text(de - 2)) && has(link, /:N/) ? 1 : 0) : -1;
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

    return { campagne10Participes, campagne11Participes };
});
