// Aria Plume — règles françaises, famille homophones (mots qui se prononcent pareil).
// Une famille par fichier : chacune s'inscrit auprès de Homophones (homophones.js) au chargement par
// fr/worker.js, reçoit les outils du module (morphologie, ensembles de mots, fonctions communes) et
// rend ses règles. Chaque règle reçoit (tokens, push, line) et s'appelle dans find(), après les règles
// de homophones.js : d'abord celles des campagnes 10 et 11 dans leur ordre d'origine, puis les autres,
// famille par famille. Une nouvelle règle de cette famille s'ajoute ici et dans l'objet rendu.
"use strict";

Homophones.famille("homophones", (outils) => {
    const {
        getMorph,
        DET_SING,
        DET_PLUR,
        PREPOSITIONS,
        CLAUSE_WORDS,
        NOT_PARTICIPLE,
        RELATIVE,
        AFTER_ONT,
        MESSAGES,
        VOWEL_START,
        REFLEXIVES,
        NEGATIONS,
        SUBJECTS,
        TIME_NOUNS,
        ETRE_FINITE,
        A_INFINITIVE_VERBS,
        tokenize,
        morph,
        has,
        isParticiple,
        isAdverb,
        isPureAdjective,
        isAcronym,
        noun,
        ALL_DETS,
        simpleNounPhrase,
        clauseStart,
        coordinated,
        endOrPunct,
        pronominalVerb,
        hasConj,
        lemmaOf,
        AVOIR_FORMS,
        verbLemmas,
        verbAt,
        CLITICS,
        superlativeBefore,
        find,
    } = outils;

    const SUBJECT_PRONOUNS = new Set(["je", "j'", "tu", "il", "elle", "on", "nous", "vous", "ils", "elles"]);

    // Mots qui ouvrent une nouvelle proposition (le verbe d'avant n'est plus celui de la suite).
    const CLAUSE_OPENERS = new Set(["et", "ou", "mais", "donc", "car", "or", "ni", "que", "qu'", "qui", "quoi", "dont", "où", "quand", "lorsque", "lorsqu'", "puisque", "puisqu'", "quoique", "quoiqu'", "si", "comme", "lequel", "laquelle", "lesquels", "lesquelles", "auquel", "auxquels", "auxquelles", "duquel", "desquels", "desquelles", "combien", "pourquoi", "comment", "quel", "quelle", "quels", "quelles", "alors", "puis", "sinon", "ensuite", "voilà", "voici", "parce", "tandis"]);

    // Verbes d'opinion ou de parole, après lesquels « que » s'omet parfois à l'oral (« je crois Paul a raison »).
    const OPINION_VERBS = new Set(["penser", "croire", "espérer", "trouver", "dire", "savoir", "imaginer", "supposer", "sembler", "paraître", "parier", "jurer", "avouer", "affirmer", "prétendre", "estimer", "constater", "remarquer", "apprendre", "lire", "entendre", "sentir", "voir"]);

    // Ce qui peut suivre une heure introduite par « à » (« à 10 h 15. », « à 22 h ce soir », « à 9 h chez moi »).
    const AFTER_HOUR = new Set(["et", "pile", "précises", "précise", "environ", "ce", "cet", "cette", "demain", "au", "chez", "dans", "sur", "puis", "ou", "avec", "le", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche", "mais", "car", "donc", "sinon", "ici", "là", "tous", "chaque"]);

    // « son » ne peut pas être le déterminant devant une préposition ou un article.
    const AFTER_SONT = new Set(["d'", "de", "du", "des", "au", "aux", "sur", "sous", "avec", "pour", "par", "entre", "contre", "sans", "vers", "le", "la", "les", "l'", "un", "une", "plus", "si", "ensemble", "partout", "ailleurs", "aussi"]);

    const OU_QUESTION_NEXT = new Set(["pour", "avec", "pendant", "après", "avant", "exactement", "précisément", "maintenant", "déjà"]);

    const COORDINATORS = new Set(["et", "ou", "mais", "donc", "car", "or", "ni", "puis", "alors", "ensuite", "sinon"]);

    const LATIN_A = new Set(["priori", "posteriori", "fortiori", "contrario", "cappella", "capella", "minima", "maxima", "giorno", "tempo", "latere"]);

    const PRES_ADVERBS = new Set(["très", "tout", "si", "plus", "assez", "trop", "aussi", "moins", "bien"]);

    function campagne10Homophones(tokens, push, line) {
        // Seulement là où aucune autre règle d'Aria n'a déjà parlé.
        const add = (token, end, fix, message, rule, detail = "homophone") => {
            if (!outils.currentResults.some((r) => r.start < end && token.start < r.end)) {
                push(token, end, fix, message, rule, detail);
            }
        };
        const text = (k) => tokens[k]?.lower ?? "";
        const sentenceEnd = (i) => {
            let e = i + 1;
            while (e < tokens.length && !/^[.!?;…]$/.test(tokens[e].text)) {
                e++;
            }
            return e;
        };
        const sentenceStart = (i) => {
            let s = i;
            while (s > 0 && !/^[.!?;…]$/.test(tokens[s - 1].text)) {
                s--;
            }
            return s;
        };
        const verbLemmas = (t) => morph(t.text.includes("-") ? { text: t.text.split("-")[0], punct: false } : t).filter((m) => /:V/.test(m)).map(lemmaOf);
        // Début de la proposition qui finit en i - 1 : indice du mot qui l'ouvre (ponctuation ou mot de liaison), ou -1.
        const clauseBoundary = (i) => {
            let b = i - 1;
            while (b >= 0 && !tokens[b].punct && !CLAUSE_OPENERS.has(tokens[b].lower) && !(tokens[b].lower === "s'" && ["il", "ils"].includes(text(b + 1)))) {
                b--;
            }
            return b;
        };
        // Dans la proposition qui finit en i - 1 : un pronom sujet suivi de son verbe conjugué
        // (« je souhaiterais », « il nous a ») ; renvoie l'indice du verbe, ou -1.
        const pronounVerbBefore = (i, b) => {
            for (let s = b + 1; s < i - 1; s++) {
                if (!SUBJECT_PRONOUNS.has(tokens[s].lower) || (s > b + 1 && PREPOSITIONS.has(tokens[s - 1].lower))) {
                    continue;
                }
                let v = s + 1;
                while (v < i && CLITICS.has(tokens[v].lower)) {
                    v++;
                }
                if (v < i && has(tokens[v], /:V[^/]*:(Ip|Iq|Is|If|K|Sp)/)) {
                    return v;
                }
            }
            return -1;
        };
        // Fin d'une heure qui commence en k (« 10 h 15 », « 22 h », « 9h30 », « 14:30 », « 10 heures »,
        // « midi », « 8 h et demie ») : indice du mot d'après, ou -1.
        const hourEnd = (k) => {
            const t = tokens[k];
            if (!t || t.punct) {
                return -1;
            }
            let e = -1;
            if (["midi", "minuit"].includes(t.lower)) {
                e = k + 1;
            } else if (/^\d{1,2}h(?:\d{2})?$/i.test(t.text)) {
                e = k + 1;
            } else if (/^\d{1,2}$/.test(t.text) && Number(t.text) <= 24) {
                if (["h", "heures", "heure"].includes(text(k + 1))) {
                    e = k + 2;
                    if (/^\d{2}$/.test(tokens[e]?.text ?? "")) {
                        e++;
                    }
                } else if (tokens[k + 1]?.text === ":" && /^\d{2}$/.test(tokens[k + 2]?.text ?? "") && line.slice(t.end, tokens[k + 2].start) === ":") {
                    e = k + 3;
                }
            }
            if (e > 0 && text(e) === "et" && ["demie", "quart"].includes(text(e + 1))) {
                e += 2;
            }
            return e;
        };

        tokens.forEach((token, i) => {
            if (token.punct) {
                return;
            }
            const prev = tokens[i - 1];
            const next = tokens[i + 1];
            const lower = token.lower;
            const atStart = i === 0 || prev.punct;

            // 1. « Ni touche pas, c'est frais » → N'y : impératif négatif « n'y + verbe + pas », même
            // quand le verbe est aussi un nom (touche, compte). « Ni plus ni moins », « ni vu ni connu » restent.
            if (lower === "ni" && atStart && next && !next.punct && ["pas", "plus", "jamais", "point", "guère"].includes(text(i + 2))
                && has(next, /:V[^/]*:(Ip|Iq|If|K|Sp|E)/) && !has(next, /:[DG]/) && !tokens.slice(i + 1, sentenceEnd(i)).some((t) => t.lower === "ni")) {
                add(token, token.end, "n'y", MESSAGES.ny, "ni_ny");
            }

            // 2. « On a plus rien », « on est plus les bienvenus », « on a plus du tout de café » → on n'a
            // plus : « plus » est sûrement la négation devant rien, jamais, personne, aucun, un article
            // (sans « que » ensuite) ou « du tout ». « On a plus de temps que prévu » (comparatif) reste :
            // seul, « on a plus de café » peut aussi être un comparatif, on n'y touche pas.
            if (lower === "on" && next && !next.punct && VOWEL_START.test(next.lower) && text(i + 2) === "plus" && tokens[i + 3]
                && morph(next).some((m) => /:V[^/]*:(Ip|Iq|If|K)[^/]*:3s/.test(m))) {
                const third = text(i + 3);
                const after = tokens.slice(i + 4, sentenceEnd(i));
                const surely = ["rien", "jamais", "personne", "aucun", "aucune", "guère"].includes(third)
                    || (third === "du" && text(i + 4) === "tout")
                    || (["le", "la", "les", "l'"].includes(third) && !after.some((t) => ["que", "qu'"].includes(t.lower)));
                if (surely) {
                    add(token, next.end, `on n'${next.text}`, "Négation : il manque « ne » (on n'a plus rien, on n'est plus là).", "on_n");
                }
            }
            // 2 bis. « on a pas résisté », « on est pas prêts » → on n'a pas : « pas » est la négation.
            // « On a pas mal bougé » (= beaucoup) reste, et « l'on », de la prose soutenue (vieux textes
            // où l'élision manque : « si l'on a pas une connaissance parfaite »), aussi.
            if (lower === "on" && next && !next.punct && VOWEL_START.test(next.lower) && ["pas", "point"].includes(text(i + 2)) && text(i + 3) !== "mal" && text(i - 1) !== "l'"
                && morph(next).some((m) => /:V[^/]*:(Ip|Iq|If|K)[^/]*:3s/.test(m))) {
                add(token, next.end, `on n'${next.text}`, "Négation : il manque « ne » (on n'a pas, on n'est pas).", "on_n");
            }

            // 3. « Qu'elle démarche me conseillez-vous ? », « Qu'elle idée ! » → Quelle : en tête de phrase,
            // « qu'elle » devant un nom féminin suivi d'un verbe au sujet inversé (« conseillez-vous »), ou
            // devant un mot qui n'est qu'un nom. « Qu'elle vienne ! », « Qu'elle démarche des clients… » restent.
            if (lower === "qu'" && ["elle", "elles"].includes(text(i + 1)) && (i === 0 || /^[.!?:;«"(…]$/.test(prev.text)) && tokens[i + 2] && !tokens[i + 2].punct) {
                const plural = text(i + 1) === "elles";
                const word = tokens[i + 2];
                const femNoun = morph(word).some((m) => /:N/.test(m) && /:[fe]/.test(m) && (plural ? /:[pi]/ : /:[si]/).test(m));
                let k = i + 3;
                while (tokens[k] && CLITICS.has(tokens[k].lower)) {
                    k++;
                }
                const v = tokens[k];
                const inverted = v && !v.punct && /^[\p{L}]+-(?:t-)?(?:je|tu|il|elle|on|nous|vous|ils|elles|ce)$/iu.test(v.text)
                    && morph({ text: v.text.split("-")[0], punct: false }).some((m) => /:V[^/]*:(Ip|Iq|If|K)/.test(m));
                // « qu'elle seule pouvait le sauver » : « seule » est aussi un adjectif.
                const nounOnly = morph(word).length > 0 && morph(word).every((m) => /:N/.test(m) && !/:[AW]/.test(m));
                if (femNoun && (inverted || nounOnly)) {
                    add(token, tokens[i + 1].end, plural ? "quelles" : "quelle", "Devant un nom : « quelle » en un mot (quelle démarche ?). « qu'elle » = que + elle, sujet d'un verbe.", "quelle_nom");
                }
            }

            // Locutions latines (« a priori », « a cappella ») et lettre « A » (« de A à Z ») : jamais « à ».
            if (lower === "a" && prev && next && !next.punct && !LATIN_A.has(next.lower) && (token.text === "a" || atStart)) {
                const notSubject = !["il", "elle", "on", "qui", "y", "ça", "cela", "ceci", "n'", "ne", "tout", "chacun", "personne", "quelqu'un", "je", "tu", "ce", "c'", "rien", "celui", "celle"].includes(prev.lower);
                // 4. « Tout est rentré dans l'ordre a 10 h 15 », « de 8 h a 10 h » → à : devant une heure, sauf
                // une durée possédée (« le vol a 1 h 30 de retard », « il a 2 h pour répondre »).
                const e = hourEnd(i + 1);
                if (e > 0 && notSubject) {
                    const follower = tokens[e];
                    const ok = !follower || follower.punct || AFTER_HOUR.has(follower.lower)
                        || (follower.lower === "du" && ["matin", "soir", "après-midi"].includes(text(e + 1)));
                    if (ok) {
                        add(token, token.end, "à", "Devant une heure : la préposition « à » (à 10 h 15).", "a_preposition");
                    }
                }
                // 5. « Je souhaiterais inscrire mes enfants a la cantine » → à : la proposition a déjà son sujet
                // et son verbe (« je souhaiterais »), et le groupe nominal d'avant est un complément ; « a »
                // ne peut pas être un second verbe. Seulement dans une proposition principale (après une
                // ponctuation ou « et », « mais »…) : « Ce que je mange a un goût de surgelé », « La femme qui
                // garde mes enfants a la grippe », « je pense que mon fils a la grippe » restent.
                if (notSubject && !has(next, /:[QY]/) && !isAdverb(next) && !NEGATIONS.has(next.lower)) {
                    const b = clauseBoundary(i);
                    const v = b < 0 || tokens[b].punct || COORDINATORS.has(tokens[b].lower) ? pronounVerbBefore(i, b) : -1;
                    if (v >= 0) {
                        let start = i - 1;
                        // « il est marié est a trois enfants » : un second verbe conjugué juste avant « a »
                        // (« est », aussi nom) n'est pas un groupe nominal ; on ne dit rien.
                        while (start > v && i - start <= 4 && !ALL_DETS.has(tokens[start].lower) && !ETRE_FINITE.has(tokens[start].lower) && !AVOIR_FORMS.has(tokens[start].lower)
                            && (has(tokens[start], /:[NB]/) || (has(tokens[start], /:A/) && !has(tokens[start], /:Q/)) || /^\d+$/.test(tokens[start].text) || isAcronym(tokens[start]))) {
                            start--;
                        }
                        const k = ALL_DETS.has(tokens[start].lower) ? start - 1 : start;
                        const before = tokens[k];
                        // Verbe juste avant « a » (« il va a la plage ») ; sinon, verbe dont le groupe nominal
                        // est le complément, mais pas un verbe d'opinion (« je crois Paul a raison »).
                        const secondVerb = k === i - 1 && k !== v && has(before, /:V[^/]*:(Ip|Iq|Is|If|K)/) && !has(before, /:[QY]/);
                        const complement = before && k >= v && !secondVerb && (PREPOSITIONS.has(before.lower) || isAdverb(before)
                            || (has(before, /:V/) && (k === i - 1 || !verbLemmas(before).some((l) => OPINION_VERBS.has(l)))));
                        if (complement) {
                            add(token, token.end, "à", "La proposition a déjà son verbe : ici, c'est la préposition « à ».", "a_preposition");
                        }
                    }
                }
                // 5 bis. « Avec quatre personnes a la maison, le plus petit… » → à : un groupe introduit par une
                // préposition en tête de proposition n'est pas le sujet de « a ». « La maison avec jardin a un
                // prix » (sujet avant la préposition) et l'inversion « Dans ce village a vécu… » (participe) restent.
                if (notSubject && !has(next, /:[QY]/) && (ALL_DETS.has(next.lower) || ["moi", "toi", "lui", "eux", "nous", "vous"].includes(next.lower)) && text(i + 2) !== "lieu") {
                    let q = i - 1;
                    while (q >= 0 && i - q <= 5 && !tokens[q].punct && !CLAUSE_OPENERS.has(tokens[q].lower) && !PREPOSITIONS.has(tokens[q].lower)
                        && (ALL_DETS.has(tokens[q].lower) || has(tokens[q], /:[NAB]/) || /^\d+$/.test(tokens[q].text)) && !has(tokens[q], /:V[^/]*:(Ip|Iq|Is|If|K)/)) {
                        q--;
                    }
                    const PP_START = ["avec", "pour", "sans", "chez", "dans", "sous", "vers", "entre", "contre", "après", "avant", "depuis", "pendant", "selon", "malgré", "parmi", "durant"];
                    if (q >= 0 && q < i - 1 && PP_START.includes(tokens[q].lower) && (q === 0 || tokens[q - 1].punct || COORDINATORS.has(tokens[q - 1].lower))) {
                        add(token, token.end, "à", "Le groupe d'avant est un complément (avec…, pour…) : ici, c'est la préposition « à ».", "a_preposition");
                    }
                }
                // 6. « Ils m'ont appris a utiliser Git », « je commence a comprendre » → à : après apprendre,
                // commencer, penser, réussir… un infinitif se construit avec « à ». « Ce qu'il a appris a
                // changé sa vie » (relative juste avant, participe après) reste.
                if (has(next, /:Y/) && verbLemmas(prev).some((l) => A_INFINITIVE_VERBS.has(l))
                    && !tokens.slice(Math.max(0, i - 5), i - 1).some((t) => ["que", "qu'", "qui", "dont"].includes(t.lower))) {
                    add(token, token.end, "à", "Après ce verbe, l'infinitif se construit avec la préposition « à » (apprendre à nager).", "a_infinitif");
                }
                // 6 bis. « le local a vélos », « une brosse a dents » → à : entre un nom et un nom pluriel sans
                // déterminant, « a » n'est pas le verbe avoir (qui ne se construit pas avec un pluriel nu).
                // « Le chat a faim », « le local a besoin de… » (singuliers) restent.
                const bareNoun = (t) => !!t && !t.punct && morph(t).length > 0 && morph(t).every((m) => /:N/.test(m) && /:p/.test(m) && !/:[si]/.test(m));
                if (notSubject && bareNoun(next) && noun(prev, null) && !isAcronym(prev) && ALL_DETS.has(text(i - 2))
                    && (endOrPunct(tokens[i + 2]) || !noun(tokens[i + 2], null) || has(tokens[i + 2], /:V[^/]*:(Ip|Iq|Is|If|K)/))) {
                    add(token, token.end, "à", "Entre deux noms (un local à vélos, une brosse à dents) : la préposition « à ».", "a_preposition");
                }
                // 6 ter. « mais pas a ce prix-là », « ce n'est pas a moi » → à : le verbe se place avant « pas »,
                // jamais après. « Le premier pas a été franchi » (« pas » nom) reste.
                if (["pas", "jamais"].includes(prev.lower) && !ALL_DETS.has(text(i - 2)) && !has(tokens[i - 2], /:A/) && !has(next, /:[QY]/)
                    && (ALL_DETS.has(next.lower) || ["moi", "toi", "lui", "elle", "nous", "vous", "eux", "elles", "tous", "toutes", "cause", "côté", "propos", "temps", "nouveau", "peine", "part"].includes(next.lower) || /^\p{Lu}/u.test(next.text) || /^\d/.test(next.text))) {
                    add(token, token.end, "à", "Le verbe avoir se placerait avant « pas » : ici, c'est la préposition « à ».", "a_preposition");
                }
            }

            // 7. « Le vaisseau c'était posé sur une planète », « Ce qui c'était passé », « Les invités
            // c'étaient installés » → s'était : sujet + « c'était » + participe d'un verbe pronominal.
            // Avec un nom masculin singulier, la phrase peut être une reprise sans virgule (« Le match
            // c'était perdu d'avance ») : il faut alors un complément de lieu ou d'objet après le
            // participe (« posé sur », « inscrit au »). « C'était posé là », « Le lendemain c'était
            // fini », « Pour moi c'était réglé » restent.
            if (lower === "c'" && ["était", "étaient"].includes(text(i + 1)) && prev && !prev.punct) {
                const plural = text(i + 1) === "étaient";
                let k = i + 2;
                if (["bien", "mal", "déjà", "vite", "encore", "toujours", "finalement", "enfin", "aussi", "très"].includes(text(k))) {
                    k++;
                }
                const part = tokens[k];
                if (part && isParticiple(part) && pronominalVerb(part) && !has(part, /:Y/)) {
                    const pronoun = (plural ? ["ils", "elles"] : ["il", "elle", "on"]).includes(prev.lower) && clauseStart(tokens, i - 1);
                    const np = simpleNounPhrase(tokens, i, plural ? "p" : "s");
                    const agreed = plural || !morph(part).some((m) => /:Q/.test(m) && /:m:[si]/.test(m));
                    const placeAfter = ["sur", "sous", "dans", "au", "aux", "à", "en", "près", "derrière", "devant", "contre", "chez", "entre", "par", "avec", "vers", "du", "des"].includes(text(k + 1));
                    const nounSubject = np >= 0 && (clauseStart(tokens, np) || ["que", "qu'"].includes(text(np - 1))) && !TIME_NOUNS.has(prev.lower) && !coordinated(tokens, np) && (agreed || placeAfter);
                    const name = !plural && /^\p{Lu}/u.test(prev.text) && has(prev, /:M/) && clauseStart(tokens, i - 1) && (agreed || placeAfter);
                    if (pronoun || prev.lower === "qui" || nounSubject || name) {
                        add(token, tokens[i + 1].end, plural ? "s'étaient" : "s'était", "Verbe pronominal : « s'était » (il s'était posé). « c'était » = cela était.", "cetait_setait");
                    }
                }
            }

            // 8. « Elle sait inscrite au cours » → s'est : « sait » suivi d'un participe de verbe pronominal.
            // « Elle sait inscrire les élèves » (infinitif), « elle se sait aimée » restent.
            if (lower === "sait" && prev && !REFLEXIVES.has(prev.lower)) {
                let k = i + 1;
                if (["bien", "mal", "déjà", "vite", "encore", "toujours", "finalement", "enfin", "aussi", "très"].includes(text(k))) {
                    k++;
                }
                const part = tokens[k];
                const subject = (["il", "elle", "on", "ça", "cela", "qui"].includes(prev.lower) && (prev.lower === "qui" || clauseStart(tokens, i - 1)))
                    || (simpleNounPhrase(tokens, i, "s") >= 0 && clauseStart(tokens, simpleNounPhrase(tokens, i, "s")))
                    || (/^\p{Lu}/u.test(prev.text) && has(prev, /:M/) && clauseStart(tokens, i - 1));
                if (part && subject && isParticiple(part) && pronominalVerb(part) && !has(part, /:Y/)) {
                    add(token, token.end, "s'est", MESSAGES.sest, "sait_sest");
                }
            }

            // 9. « Ses parents son d'accord », « Mes amis son des anges » → sont : après un groupe sujet
            // pluriel, « son » devant une préposition ou un article n'est pas le déterminant.
            // « Le son d'accordéon », « Il montre à ses enfants son dessin » restent.
            if (lower === "son" && next && AFTER_SONT.has(next.lower) && prev
                && ((["ils", "elles"].includes(prev.lower) && clauseStart(tokens, i - 1))
                    || (noun(prev, "p") && !noun(prev, "s") && DET_PLUR.has(text(i - 2)) && (i - 3 < 0 || tokens[i - 3].punct || CLAUSE_WORDS.has(text(i - 3)) || ["que", "qu'"].includes(text(i - 3)))))) {
                add(token, token.end, "sont", MESSAGES.sont, "son_sont");
            }

            // 10. « Le formulaire et à renvoyer avant le 15 » → est à : groupe sujet en tête de phrase +
            // « et à » + infinitif. « Il a appris le français et à conduire », « Bonne journée et à
            // bientôt » restent.
            if (lower === "et" && text(i + 1) === "à" && tokens[i + 2] && has(tokens[i + 2], /:Y/) && prev) {
                const np = simpleNounPhrase(tokens, i, "s");
                const pronoun = ["il", "elle", "ça", "cela", "ceci", "tout"].includes(prev.lower) && atStartOf(i - 1);
                if (pronoun || (np >= 0 && atStartOf(np))) {
                    add(token, token.end, "est", MESSAGES.est, "et_est");
                }
            }

            // 11. « J'ai cherché partout, mes impossible de le joindre » → mais : « mes » devant un adjectif
            // seulement singulier, puis « de », « à », « que » ou la fin. « Mes impossibles projets » reste.
            if (lower === "mes" && next && (atStart || ["et", "oui", "non", "bon", "ah", "oh"].includes(prev.lower))
                && morph(next).length > 0 && morph(next).every((m) => /:A/.test(m) && /:[si]/.test(m) && !/:[NVQ]/.test(m))
                && (endOrPunct(tokens[i + 2]) || ["de", "d'", "à", "que", "qu'"].includes(text(i + 2)))) {
                add(token, token.end, "mais", MESSAGES.mes, "mes_mais");
            }

            // 12. « On se retrouve ou pour le match ? », « Il est ou le chargeur ? », « Tu habites ou ? » → où :
            // dans une question, « ou » juste après le verbe conjugué, devant la fin, une préposition ou (après
            // être) un article. « Tu viens ou pas ? », « Tu l'as acheté ou loué ? », « on mange ou on sort ? »,
            // « Me préfères-tu rasé ou avec la barbe ? » restent.
            if (lower === "ou" && prev && !prev.punct && next) {
                const end = sentenceEnd(i);
                const question = tokens[end]?.text === "?";
                // Un verbe conjugué, pas un participe ni un adjectif (« Me préfères-tu rasé ou avec la barbe ? »).
                const verbBefore = (has(prev, /:V[^/]*:(Ip|Iq|If|K)/) && !has(prev, /:[NAQ]/)) || ETRE_FINITE.has(prev.lower);
                // « C'est ou ça ? » ; mais « Ça pleuviote ou ça crachine ? » (alternative).
                const nextOk = next.text === "?" || OU_QUESTION_NEXT.has(next.lower) || (["ça", "cela"].includes(next.lower) && tokens[i + 2]?.text === "?")
                    || (ETRE_FINITE.has(prev.lower) && ["le", "la", "les", "l'", "mon", "ma", "mes", "ton", "ta", "tes", "son", "sa", "ses", "notre", "votre", "nos", "vos", "leur", "leurs", "ce", "cette", "ces"].includes(next.lower));
                const alone = !tokens.slice(sentenceStart(i), end).some((t, k) => t !== token && ["ou", "où"].includes(t.lower));
                if (question && verbBefore && nextOk && alone) {
                    add(token, token.end, "où", MESSAGES.ou, "ou_ou");
                }
            }

            // 12 bis. « Nous avons dîné dans une crêperie ou la patronne nous a raconté… », « Je déménage à
            // Brest, ou votre enseigne n'est pas présente » → où : après un complément de lieu introduit par
            // une préposition, « ou » ouvre une proposition complète (sujet + verbe conjugué), dans une
            // phrase qui affirme. Restent : « ou » = sinon après un ordre ou une obligation (« Sois prudent
            // en conduisant ou tu auras des problèmes », « Il ne doit pas être lavé en machine, ou il va
            // rétrécir »), l'hypothèse (« Il est peut-être au bureau, ou il est rentré »), deux groupes
            // coordonnés (« La consommation d'alcool dans les rues ou les parcs est illégale ») et
            // l'infinitif (« dans un fauteuil ou vous promener »).
            if (lower === "ou" && prev && next && !next.punct) {
                const end = sentenceEnd(i);
                const s0 = sentenceStart(i);
                const sentence = tokens.slice(s0, end);
                let p = prev.text === "," ? i - 2 : i - 1;
                if (p > s0 && has(tokens[p], /:A/) && !has(tokens[p], /:N/)) {
                    p--;  // « dans des restaurants traditionnels, ou… »
                }
                // La préposition gouverne le groupe nominal : entre les deux, rien que des déterminants, noms,
                // adjectifs ou « de » (« grâce au blog de la classe ») ; pas « à penser que le bouddhisme ».
                let q = p - 1;
                while (q > s0 && p - q <= 6 && (ALL_DETS.has(tokens[q].lower) || ["de", "d'"].includes(tokens[q].lower) || /^\d+$/.test(tokens[q].text)
                    || ((has(tokens[q], /:[NA]/) || /^\p{Lu}/u.test(tokens[q].text)) && !has(tokens[q], /:V[^/]*:(Ip|Iq|Is|If|K)|:Y/) && !PREPOSITIONS.has(tokens[q].lower)))) {
                    q--;
                }
                const place = tokens[p] && p > s0 && !tokens[p].punct && (noun(tokens[p], null) || /^\p{Lu}/u.test(tokens[p].text))
                    && !SUBJECT_PRONOUNS.has(tokens[p].lower) && ["dans", "à", "au", "aux", "en", "chez", "vers", "sur", "sous", "depuis"].includes(tokens[q]?.lower);
                // La proposition qui suit : pronom sujet ou groupe nominal, pronoms compléments, verbe conjugué.
                let k = i + 1;
                const pronounSubject = SUBJECT_PRONOUNS.has(next.lower);
                if (pronounSubject) {
                    k++;
                } else if (ALL_DETS.has(next.lower) && noun(tokens[i + 2], null)) {
                    k += 2;
                    if (tokens[k] && has(tokens[k], /:A/) && !has(tokens[k], /:V[^/]*:(Ip|Iq|If|K)/)) {
                        k++;
                    }
                } else {
                    k = -1;
                }
                while (k > 0 && tokens[k] && CLITICS.has(tokens[k].lower)) {
                    k++;
                }
                const clause = k > 0 && tokens[k] && has(tokens[k], /:V[^/]*:(Ip|Iq|Is|If|K)/) && !has(tokens[k], /:Y/);
                // Une proposition principale déjà complète avant, si le sujet d'après est un groupe nominal.
                // Après « ou », un pronom sujet différent de celui d'avant : le même ferait une alternative
                // (« Je le rangerai dans le placard ou je le donnerai »).
                const norm = (w) => (w === "j'" ? "je" : w);
                const firstSubject = tokens.slice(s0, p).find((t, n) => SUBJECT_PRONOUNS.has(t.lower) && !PREPOSITIONS.has(tokens[s0 + n - 1]?.lower));
                const mainBefore = pronounSubject ? !!firstSubject && norm(firstSubject.lower) !== norm(next.lower) : pronounVerbBefore(p, s0 - 1) >= 0;
                const command = sentence.some((t) => /^(?:doi[st]|devons|devez|doivent|devait|devrait|faut|fallait|faudra|faudrait|soit|peut-être|sinon|probablement|sûrement|certainement|doute)$/.test(t.lower))
                    || tokens[end]?.text === "?"
                    // Un impératif en tête de proposition (« Va vite à l'eau ou nous allons nous faire mouiller »).
                    || sentence.slice(0, i - s0).some((t, n) => has(t, /:E/) && !has(t, /:[NAD]/) && (n === 0 || sentence[n - 1].punct));
                const alone = !sentence.some((t) => t !== token && ["ou", "où"].includes(t.lower));
                if (place && clause && mainBefore && !command && alone) {
                    add(token, token.end, "où", MESSAGES.ou, "ou_ou");
                }
            }

            // 13. « Il habite prés de la gare », « piégé prés d'un tiers », « tout prés » → près. Le nom (« les
            // prés de la ferme », « des prés salés », « verts prés ») suit un déterminant ou un adjectif.
            if (lower === "prés") {
                const nounUse = prev && (ALL_DETS.has(prev.lower) || ["aux", "les", "des", "nos", "vos", "leurs", "ces", "mes", "tes", "ses", "quelques", "deux", "trois"].includes(prev.lower)
                    || (has(prev, /:A/) && !has(prev, /:[VW]/)));
                if (!nounUse && ((prev && PRES_ADVERBS.has(prev.lower)) || ["de", "d'", "du", "des"].includes(text(i + 1)) || (prev?.lower === "de" && endOrPunct(next)))) {
                    add(token, token.end, "près", "Pour la proximité : « près » (près de la gare). « un pré » est un champ.", "pres_pres");
                }
            }

            // 14. « une coupure de fibre du à des travaux » → due à : « dû » s'accorde avec le nom qu'il
            // complète (le premier, devant « de … »). Grammalecte propose « dû », juste pour un nom
            // masculin singulier seulement.
            if (lower === "du" && ["à", "au", "aux"].includes(text(i + 1)) && prev && !prev.punct) {
                let k = i - 1;
                if (has(tokens[k], /:A/) && !has(tokens[k], /:N/) && k > 0) {
                    k--;  // « une panne électrique due à »
                }
                // Complément du nom : le nom complété est avant « de » (« une coupure de fibre »,
                // « une coupure de la fibre », « la panne du serveur »).
                if (noun(tokens[k], null) && k > 1) {
                    if (["de", "d'"].includes(text(k - 1))) {
                        k -= 2;
                    } else if (ALL_DETS.has(text(k - 1)) && ["de", "d'"].includes(text(k - 2))) {
                        k -= 3;
                    } else if (["du", "des"].includes(text(k - 1)) && noun(tokens[k - 2], null)) {
                        k -= 2;
                    }
                }
                const head = tokens[k];
                const det = text(k - 1);
                if (head && !head.punct && noun(head, null) && ALL_DETS.has(det)) {
                    const nouns = morph(head).filter((m) => /:N/.test(m));
                    const gender = nouns.length && nouns.every((m) => /:f/.test(m)) ? "f" : nouns.length && nouns.every((m) => /:m/.test(m)) ? "m"
                        : ["la", "une", "cette", "ma", "ta", "sa"].includes(det) ? "f" : ["le", "un", "ce", "cet", "mon", "ton", "son", "du"].includes(det) ? "m" : null;
                    const plural = DET_PLUR.has(det) || det === "des" || (nouns.length > 0 && nouns.every((m) => /:p/.test(m)));
                    const form = gender === "f" ? (plural ? "dues" : "due") : gender === "m" && plural ? "dus" : null;
                    if (form) {
                        add(token, token.end, form, `« dû à » (causé par) s'accorde avec le nom : « ${form} à ».`, "du_due");
                    }
                }
            }

            // 15. « les sauvegardes, qui ce sont terminées », « les gens qui ce plaignent » → se : après le
            // relatif sujet « qui », « ce » devant le verbe d'un verbe pronominal. « Je sais qui ce sont » reste.
            if (lower === "ce" && prev?.lower === "qui" && next && !next.punct && hasConj) {
                const reflexive = (t) => morph(t).some((m) => /:V/.test(m) && /^.{5}[pqr]/.test(conj.getVtyp(lemmaOf(m)) || ""));
                const ok = ETRE_FINITE.has(next.lower)
                    ? isParticiple(tokens[i + 2]) && pronominalVerb(tokens[i + 2]) && !has(tokens[i + 2], /:Y/)
                    : has(next, /:V[^/]*:(Ip|Iq|Is|If|K|Sp)/) && !has(next, /:[NADQ]/) && reflexive(next);
                if (ok) {
                    add(token, token.end, "se", MESSAGES.se, "ce_se");
                }
            }

            // 16. « un ballon de 200 litres plus tôt qu'un 150 litres » → plutôt : « X plutôt qu'Y » entre deux
            // groupes au même déterminant. « une heure plus tôt qu'une autre fois », « il a fini son travail
            // plus tôt que les autres » (comparatif de temps) restent.
            if (lower === "plus" && text(i + 1) === "tôt" && ["que", "qu'"].includes(text(i + 2)) && tokens[i + 3]) {
                let q = i - 1;
                while (q >= 0 && i - q <= 6 && !tokens[q].punct && !ALL_DETS.has(tokens[q].lower)
                    && (has(tokens[q], /:[NAB]/) || /^\d+$/.test(tokens[q].text) || ["de", "d'"].includes(tokens[q].lower))) {
                    q--;
                }
                const words = tokens.slice(q + 1, i);
                const timeWord = words.some((t) => TIME_NOUNS.has(t.lower.replace(/s$/, "")) || /^(?:minutes?|secondes?|heures?|jours|ans)$/.test(t.lower));
                if (q >= 0 && ALL_DETS.has(text(q)) && text(q) === text(i + 3) && words.length > 0 && noun(words[0], null) && !timeWord) {
                    add(token, tokens[i + 1].end, "plutôt", "« plutôt » = de préférence (ceci plutôt que cela) ; « plus tôt » = avant.", "plustot_plutot");
                }
            }

            // 17. « un conflit entre la mise à jour est le pilote » → et : « entre » suivi d'un seul groupe
            // au singulier, puis « est » + déterminant. « La différence entre les deux est la taille » reste.
            if (lower === "est" && next && (ALL_DETS.has(next.lower) || /^\p{Lu}/u.test(next.text))) {
                let q = i - 1;
                while (q >= 0 && i - q <= 9 && !tokens[q].punct && tokens[q].lower !== "entre" && !["et", "ou", "que", "qu'", "qui", "dont"].includes(tokens[q].lower)) {
                    q--;
                }
                const group = tokens.slice(q + 1, i);
                const singular = group.length > 0 && (DET_SING.has(group[0].lower) || (/^\p{Lu}/u.test(group[0].text) && has(group[0], /:M/)))
                    && !group.some((t) => DET_PLUR.has(t.lower) || (has(t, /:V[^/]*:(Ip|Iq|Is|If|K)/) && !has(t, /:[NA]/)));
                if (text(q) === "entre" && singular) {
                    add(token, token.end, "et", "« entre … et … » : la conjonction « et ». « est » est le verbe être.", "est_et");
                }
            }

            // 18. « même si ont leur a dit », « ont se voit demain » → on : « ont » devant un pronom complément
            // et un verbe conjugué (l'auxiliaire serait suivi d'un participe). « Ils ont leur maison » reste.
            if (lower === "ont" && next && ["leur", "lui", "me", "m'", "te", "t'", "se", "s'", "le", "la", "les", "l'", "y", "en", "ne", "n'", "nous", "vous"].includes(next.lower)) {
                let k = i + 1;
                while (tokens[k] && CLITICS.has(tokens[k].lower) && k - i <= 3) {
                    k++;
                }
                const v = tokens[k];
                if (v && !v.punct && has(v, /:V[^/]*:(Ip|Iq|If|K)[^/]*:3s/) && !has(v, /:[QY]/) && (AVOIR_FORMS.has(v.lower) || ETRE_FINITE.has(v.lower) || !has(v, /:[NA]/))) {
                    add(token, token.end, "on", "Pronom sujet : « on » (on leur a dit). « ont » est le verbe avoir.", "ont_on");
                }
            }
        });

        // Le mot en k ouvre la phrase ou suit « que » / « mais »… (et pas une préposition ou un verbe).
        function atStartOf(k) {
            return k === 0 || tokens[k - 1].punct || ["que", "qu'", "mais", "donc", "car", "alors", "si", "quand"].includes(text(k - 1));
        }
    }

    // --- Campagne 11 (15/12/2026) : homophones d'après la nature attendue à leur place ---
    // Le tour 1 a ajouté des tournures, qui se sont mal transférées. Ici, un principe : chaque place
    // de la phrase n'admet que certaines natures de mots, et le dictionnaire de Grammalecte donne
    // toutes les lectures possibles d'un mot. Après un pronom sujet vient un verbe conjugué qui
    // s'accorde avec lui (« tu sais ») ; après un déterminant, un nom ou un adjectif ; après une
    // préposition, jamais un verbe conjugué (« vers son responsable ») ; après un pronom complément
    // (« s'en »), un verbe (« s'en servir ») ; « être » n'est pas suivi d'un autre verbe conjugué.
    // Quand AUCUNE lecture du mot écrit ne tient à sa place (ni aucune lecture de son voisin), on
    // essaie les autres formes de sa famille d'homophones, et on ne signale que si UNE SEULE y tient.
    // Mot inconnu du dictionnaire, ponctuation entre les deux : on se tait.
    // Pronoms toujours sujets, avec leur personne ; « elle(s) » seulement en tête de proposition
    // (« avec elle demain » : complément) ; « nous » et « vous », aussi compléments, jamais.
    const C11HO_SUBJECTS = { je: "1s", "j'": "1s", tu: "2s", il: "3s", on: "3s", ils: "3p", elle: "3s", elles: "3p" };

    const C11HO_CLITICS = new Set(["ne", "n'", "me", "m'", "te", "t'", "se", "s'", "le", "la", "les", "l'", "lui", "leur", "y", "en", "nous", "vous"]);

    // Mot écrit à la place du verbe, après le sujet → formes de sa famille à essayer. Une forme qui
    // finit par un pronom (« s'en », « se », « s'y ») demande un verbe accordé juste après.
    const C11HO_VERB_SLOT = {
        peu: ["peux", "peut"],
        "c'est": ["sais", "sait", "s'est"],
        ces: ["sais", "sait", "s'est"],
        ses: ["sais", "sait", "s'est"],
        mes: ["mets", "met"],
        mais: ["mets", "met"],
        son: ["sont"],
        on: ["ont"],
        sans: ["s'en"],
        si: ["s'y"],
        ce: ["se"],
        ma: ["m'a"],
        ta: ["t'a"],
    };

    // Prépositions qui ne s'emploient pas seules en fin de groupe (« ceux qui sont pour sont… » :
    // « pour », « avec », « contre », « après »… peuvent être adverbes, on les laisse).
    const C11HO_STRICT_PREP = new Set(["à", "de", "d'", "vers", "dans", "chez", "par", "sous", "sur", "parmi", "envers", "dès", "au", "aux", "du"]);

    // Articles sans autre lecture devant un verbe (« le », « la », « les » sont aussi pronoms : « je le
    // peux »). Pas les possessifs ni les démonstratifs : ce sont souvent eux les fautifs (« sa peut
    // venir » → ça peut).
    const C11HO_DET_ONLY = new Set(["un", "une", "des", "du", "au", "aux"]);

    // Adverbes qui se placent entre un déterminant et son adjectif (« mes plus belles photos »).
    const C11HO_DEGREE = new Set(["très", "plus", "moins", "si", "trop", "bien", "assez", "aussi", "tout", "toute", "toutes", "tous", "fort", "peu", "mieux", "pire", "presque", "quasi", "non"]);

    // Mots qui ne sont pas des noms dans l'usage, malgré une lecture rare du dictionnaire (« un rien »).
    const C11HO_NOT_NOUN = new Set(["rien", "jamais", "personne", "aussi", "surtout", "pourtant", "toujours", "cependant"]);

    // Verbes qui vont presque toujours avec « s'en » (« sans faire de bruit », « sans passer par » : non).
    const C11HO_S_EN_ONLY = new Set(["servir", "aller", "occuper", "souvenir", "débarrasser", "charger", "moquer", "plaindre", "méfier", "douter", "inquiéter", "remettre", "contenter", "excuser", "mêler", "emparer"]);

    // Noms de lieu et de moment qui appellent une relative en « où » (« les coins où la poussière… »).
    const C11HO_WHERE_NOUNS = new Set(["lieu", "lieux", "endroit", "endroits", "coin", "coins", "place", "pièce", "pièces", "salle", "salles", "maison", "maisons", "ville", "villes", "village", "villages", "pays", "région", "régions", "quartier", "quartiers", "rue", "rues", "zone", "zones", "secteur", "secteurs", "site", "sites", "foyer", "foyers", "établissement", "établissements", "étage", "étages", "adresse", "adresses", "moment", "moments", "jour", "jours", "soir", "soirs", "nuit", "nuits", "matin", "matins", "année", "années", "époque", "époques", "période", "périodes", "instant", "instants", "semaine", "semaines", "journée", "journées", "soirée", "soirées", "heure", "heures", "cas", "commune", "communes", "magasin", "magasins", "cour", "jardin", "parc", "plage", "chambre", "cuisine", "appartement", "immeuble", "école"]);

    // « près » → « prêt » : verbes d'état (je suis prêt, je me sens prêt) ; « c'est près » (= proche) reste.
    const C11HO_STATE_VERBS = new Set(["être", "sentir", "sembler", "paraître"]);

    function campagne11Homophones(tokens, push, line) {
        // Seulement là où aucune autre règle d'Aria n'a déjà parlé.
        const add = (token, end, fix, message, rule) => {
            if (fix && !outils.currentResults.some((r) => r.start < end && token.start < r.end)) {
                push(token, end, fix, message, `c11_${rule}`);
                return true;
            }
            return false;
        };
        const text = (k) => tokens[k]?.lower ?? "";
        const word = (k) => !!tokens[k] && !tokens[k].punct;
        // Rien entre deux mots que des espaces (pas de virgule, de tiret, de guillemet).
        const tight = (a, b) => word(a) && word(b) && /^\s*$/.test(line.slice(tokens[a].end, tokens[b].start));
        // Morphologie d'un mot à trait d'union (« avez-vous ») : celle de sa première partie.
        const headMorph = (t) => (t.text.includes("-") && morph(t).length === 0 ? morph({ text: t.text.split("-")[0], punct: false }) : morph(t));
        const finite = (m) => /:V[^/]*:(Ip|Iq|Is|If|K|Sp|Sq|E)/.test(m);
        const hasFinite = (t) => headMorph(t).some(finite);
        // Verbe conjugué accordé avec la personne (« 1s », « 3p »…), impératif exclu.
        const agrees = (t, person) => headMorph(t).some((m) => /:V[^/]*:(Ip|Iq|Is|If|K|Sp|Sq)/.test(m) && m.includes(`:${person}`));
        // Mot qui n'est qu'un verbe conjugué : aucune lecture de nom, d'adjectif, de participe,
        // d'infinitif, d'adverbe, de mot grammatical ou de nombre.
        const finiteOnly = (t) => !!t && !t.punct && hasFinite(t) && !headMorph(t).some((m) => /:[NAQYPWGDBM]/.test(m) || !/:V/.test(m));
        const nounLike = (t) => !!t && !t.punct && !C11HO_NOT_NOUN.has(t.lower) && (has(t, /:[NAB]/) || /^\d/.test(t.text) || isAcronym(t));
        const nounNumber = (t, number) => !!t && !t.punct && !C11HO_NOT_NOUN.has(t.lower) && morph(t).some((m) => /:[NA]/.test(m) && new RegExp(`:[${number}i]`).test(m));
        const sentenceStart = (i) => {
            let s = i;
            while (s > 0 && !/^[.!?;…]$/.test(tokens[s - 1].text)) {
                s--;
            }
            return s;
        };
        const sentenceEnd = (i) => {
            let e = i;
            while (e < tokens.length && !/^[.!?;…]$/.test(tokens[e].text)) {
                e++;
            }
            return e;
        };
        const atClauseStart = (i) => i === 0 || tokens[i - 1].punct || CLAUSE_OPENERS.has(text(i - 1));

        // A. Place du verbe après un pronom sujet. « Est-ce que tu c'est si… » → sais, « je ces pas » →
        //    sais, « on mes la table » → met : le mot écrit n'a aucune lecture de verbe conjugué, et une
        //    seule forme de sa famille donne un verbe accordé avec le sujet. « il c'est » (s'est ? sait ?)
        //    reste muet : deux formes y tiennent. Un mot qui est déjà un verbe, même mal accordé
        //    (« je peut »), relève de la conjugaison, pas des homophones.
        const verbSlot = (i) => {
            const subject = tokens[i];
            const person = C11HO_SUBJECTS[subject.lower];
            if (["elle", "elles"].includes(subject.lower) && (!atClauseStart(i) || PREPOSITIONS.has(text(i - 1)))) {
                return;
            }
            // Verbe juste avant : inversion sans trait d'union (« as tu »), « s'est tu » (de taire).
            if (word(i - 1) && hasFinite(tokens[i - 1]) && !CLAUSE_OPENERS.has(text(i - 1)) && !has(tokens[i - 1], /:G/)) {
                return;
            }
            let k = i + 1;
            while (k < i + 4 && C11HO_CLITICS.has(text(k)) && tight(k - 1, k)) {
                k++;
            }
            if (!tight(k - 1, k) || hasFinite(tokens[k])) {
                return;
            }
            const two = /'$/.test(text(k)) && tight(k, k + 1) ? text(k) + text(k + 1) : null;
            const key = two && C11HO_VERB_SLOT[two] ? two : text(k);
            const alternatives = C11HO_VERB_SLOT[key];
            if (!alternatives || (key === "peu" && text(k + 1) === "à" && text(k + 2) === "peu") || (key === "mais" && /^elles?$/.test(subject.lower))) {
                return;
            }
            const last = key === two ? k + 1 : k;
            const after = tokens[last + 1];
            const fits = alternatives.filter((alt) => {
                const parts = tokenize(alt);
                const tail = parts.at(-1);
                if (["en", "y", "se"].includes(tail.lower)) {
                    // Pronom complément : il faut un verbe accordé juste après, et un sujet de 3e personne.
                    return person[0] === "3" && tight(last, last + 1) && agrees(after, person);
                }
                return agrees(tail, person) && !finiteOnly(after);
            });
            if (fits.length === 1) {
                add(tokens[k], tokens[last].end, fits[0], `Après le pronom sujet « ${subject.text} », il faut un verbe conjugué : « ${fits[0]} ».`, "sujet_verbe");
            }
        };

        tokens.forEach((token, i) => {
            if (token.punct) {
                return;
            }
            const lower = token.lower;
            const prev = tokens[i - 1];
            const next = tokens[i + 1];

            if (C11HO_SUBJECTS[lower]) {
                verbSlot(i);
            }

            // B. Après une préposition ou un déterminant, jamais un verbe conjugué. « redirigés vers sont
            //    responsable » → son, « à peut près » → peu, « de peut » → de peu. Il faut que le mot
            //    écrit ne soit qu'un verbe, et que la forme proposée tienne avec le mot d'après (« son »
            //    devant un nom singulier).
            // (« quelqu'un peut » : le « un » de « quelqu'un », coupé à l'apostrophe, n'est pas un article ;
            // « mes vers sont fort bons » : après un déterminant, « vers » est le nom.)
            const prepUse = prev && !(has(prev, /:N/) && ALL_DETS.has(text(i - 2)));
            if (prev && prepUse && tight(i - 1, i) && !/['’]$/.test(line.slice(0, prev.start)) && (C11HO_STRICT_PREP.has(prev.lower) || C11HO_DET_ONLY.has(prev.lower)) && finiteOnly(token)) {
                if (lower === "sont" && C11HO_STRICT_PREP.has(prev.lower) && tight(i, i + 1) && nounNumber(next, "s")) {
                    add(token, token.end, "son", "Après une préposition, pas de verbe : c'est le déterminant « son » (vers son responsable).", "prep_verbe");
                } else if (["peut", "peux"].includes(lower)) {
                    add(token, token.end, "peu", "Après une préposition ou un déterminant, pas de verbe : c'est l'adverbe « peu » (à peu près, un peu).", "prep_verbe");
                }
            }

            // C. Après un déterminant, un nom ou un adjectif. « Leurs avez-vous transmis… » → Leur (pronom
            //    devant un verbe) ; « au bout d'une heure, mes rien de gênant » → mais (un pronom ou un
            //    adverbe ne suit pas un déterminant). « Mes plus belles photos » (adverbe de degré) reste.
            // Le pronom suit un sujet, « ne » ou un verbe, ou ouvre la phrase ; après une préposition, c'est le
            // déterminant devant un nom mal écrit (« à leurs finissions ») ; « les leurs » est le possessif.
            const pronounPlace = !prev || prev.punct || SUBJECTS.has(prev.lower) || ["ne", "n'"].includes(prev.lower) || (has(prev, /:V/) && !has(prev, /:[NRDG]/));
            if (lower === "leurs" && pronounPlace && tight(i, i + 1) && headMorph(next).some((m) => finite(m) || /:Y/.test(m)) && !has(next, /:[NA]/)) {
                add(token, token.end, "leur", "Devant un verbe, « leur » est un pronom (= à eux) et ne prend jamais de « s ».", "det_verbe");
            }
            if (lower === "mes" && (!prev || prev.punct) && tight(i, i + 1)
                && ["rien", "pas", "plutôt", "surtout", "pourtant", "non", "je", "j'", "tu", "il", "elle", "on", "nous", "vous", "ils", "elles", "ça", "c'", "cela", "personne", "jamais", "sinon", "aussi", "bon", "bien", "quand", "comme", "si", "attention"].includes(next.lower)) {
                add(token, token.end, "mais", MESSAGES.mes, "det_mais");
            }
            // « par la. », « d'ici la, chaque service… » → là : « la » suivi d'une ponctuation n'est ni un
            // article (il lui faut un nom) ni un pronom (il lui faut un verbe). La note de musique (« en la »,
            // « un la ») et « oh la la » restent.
            if (lower === "la" && prev && !prev.punct && (!next || /^[.,;:!?…]$/.test(next.text))
                && !["un", "le", "du", "au", "en", "ce", "mon", "ton", "son", "la", "oh", "ah", "tra", "fa", "sol", "mi", "ré", "do", "si"].includes(prev.lower)
                && (["ici", "par", "de", "d'", "jusque", "jusqu'"].includes(prev.lower) || ETRE_FINITE.has(prev.lower))) {
                add(token, token.end, "là", MESSAGES.la, "la_la");
            }

            // D. Après un pronom complément, un verbe. « s'en local ni subvention », « elle part s'en grand
            //    enthousiasme » → sans : « s'en » suivi d'un nom ou d'un adjectif, sans verbe. Et l'inverse :
            //    « les patients aussi sans apercevront » → s'en (« sans » suivi d'un verbe conjugué).
            if (lower === "s'" && text(i + 1) === "en" && tight(i + 1, i + 2) && tokens[i + 2] && !tokens[i + 2].punct) {
                const after = tokens[i + 2];
                // « s'en va-t-en guerre » : un mot à trait d'union qui commence par un verbe conjugué
                // (va-t-en, retourne-t-il) n'est pas un nom.
                const verbHead = after.lower.includes("-") && getMorph(after.lower.split("-")[0]).some((m) => /:V/.test(m));
                if (has(after, /:[NA]/) && !has(after, /:V/) && !verbHead && !C11HO_CLITICS.has(after.lower) && !has(after, /:W/)) {
                    add(token, tokens[i + 1].end, "sans", "Devant un nom ou un adjectif, c'est la préposition « sans » (sans local) ; « s'en » (se + en) va avec un verbe (s'en aller).", "sen_sans");
                }
            }
            // Il faut un sujet juste avant (pronom, ou nom puis adverbe) et un verbe à la 3e personne : « sans
            // dérogez aux règles » (infinitif mal écrit), « un homme sans tète » (nom mal écrit) restent.
            const subjectBefore = prev && (["il", "elle", "on", "ils", "elles", "qui"].includes(prev.lower) || (isAdverb(prev) && !has(prev, /:[NA]/) && (noun(tokens[i - 2], null) || SUBJECTS.has(text(i - 2)))));
            if (lower === "sans" && subjectBefore && tight(i, i + 1) && finiteOnly(next) && (agrees(next, "3s") || agrees(next, "3p"))) {
                add(token, token.end, "s'en", MESSAGES.sen, "sans_sen");
            }

            // E. « être » n'est pas suivi d'un verbe conjugué. « jamais par mail, est notez l'intervention »
            //    → et : « notez » n'a que des lectures de verbe conjugué. « c'est », « n'est » restent, et « il est
            //    partit » (faute de conjugaison sur le participe) aussi.
            if (lower === "est" && tight(i, i + 1) && !(prev && ["c'", "n'", "ne", "qu'", "s'", "l'", "le", "de", "d'", "du", "à", "au", "vers", "nord", "sud"].includes(prev.lower))) {
                const reflexive = ["se", "s'"].includes(next.lower) && tight(i + 1, i + 2) && finiteOnly(tokens[i + 2]);
                // Un verbe à la 3e personne qui sonne comme le participe (« il est partit ») relève de la
                // conjugaison : seules les 1re et 2e personnes comptent (« est notez », « est prenez »).
                const otherPerson = finiteOnly(next) && !/-/.test(next.text) && !agrees(next, "3s") && !agrees(next, "3p");
                if (otherPerson || reflexive) {
                    add(token, token.end, "et", "« est » (verbe être) n'est pas suivi d'un autre verbe conjugué : ici, c'est « et », qui relie les deux verbes.", "est_et");
                }
            }

            // F. « avoir » n'est pas suivi d'un pronom réfléchi : « et ont se gare facilement » → on. Et un
            //    participe seul ne suit pas le sujet « on » : « plusieurs utilisateurs nous on signalé » →
            //    ont (un pronom complément ou un nom avant ; « Je soussigné… » n'est pas concerné).
            if (lower === "ont" && tight(i, i + 1) && ["se", "s'", "n'"].includes(next.lower) && tight(i + 1, i + 2) && agrees(tokens[i + 2], "3s") && text(i + 2) !== "importe" && !(prev && SUBJECTS.has(prev.lower))) {
                add(token, token.end, "on", "Ici, le sujet du verbe qui suit : le pronom « on ». « ont » est le verbe avoir.", "ont_on");
            }
            if (lower === "on" && prev && !prev.punct && tight(i - 1, i) && tight(i, i + 1) && /^\p{Ll}/u.test(next.text)
                && (["nous", "vous", "les", "leur", "lui", "me", "m'", "te", "t'", "l'", "y", "en"].includes(prev.lower) || (noun(prev, "p") && !has(prev, /:V/))
                    // Sujets coordonnés : « Le chef de projet et l'équipe on validé ».
                    || (noun(prev, null) && (!has(prev, /:V/) || ALL_DETS.has(text(i - 2))) && tokens.slice(Math.max(sentenceStart(i), i - 7), i - 1).some((t) => t.lower === "et")))
                && has(next, /:Q/) && !hasFinite(next) && (next.lower === "été" || !NOT_PARTICIPLE.has(next.lower))) {
                add(token, token.end, "ont", MESSAGES.ont, "on_ont");
            }

            // G. « peu » / « peut ». Un sujet puis « peu » devant un infinitif (« le disque local peu être
            //    perdu ») : il manque le verbe, c'est « peut ». « c'est peu dire », « pour peu », « un peu »
            //    restent (le mot d'avant n'est pas un sujet). À l'inverse, « peut » devant un participe ou un
            //    adjectif, sans sujet devant lui (« très bon état, peut servi ») ou après « avoir »/« être »
            //    (« il y a peut de chances ») : c'est l'adverbe « peu ».
            if (lower === "peu" && prev && tight(i - 1, i) && tight(i, i + 1)) {
                let k = i + 1;
                while (k < i + 3 && ["y", "en", "le", "la", "les", "l'", "lui", "leur", "se", "s'", "me", "m'", "te", "t'", "nous", "vous"].includes(text(k)) && tight(k, k + 1)) {
                    k++;
                }
                const infinitive = has(tokens[k], /:Y/);
                const subject = ["il", "elle", "on", "ça", "cela", "ceci", "qui", "tout", "rien", "personne"].includes(prev.lower)
                    || (has(prev, /:[NA]/) && !has(prev, /:[VGW]/) && !C11HO_DEGREE.has(prev.lower) && !["petit", "petite"].includes(prev.lower) && /^\p{Ll}/u.test(prev.text) && tokens.slice(Math.max(0, i - 4), i - 1).some((t) => ALL_DETS.has(t.lower)));
                if (infinitive && subject && tokens[k].lower !== "dire") {
                    add(token, token.end, "peut", "Il manque le verbe : « peut » (pouvoir). « peu » est un adverbe (peu de temps).", "peu_peut");
                }
            }
            if (lower === "peut" && next && tight(i, i + 1) && (!prev || prev.punct || (prev.lower === "a" && text(i - 2) === "y") || (ETRE_FINITE.has(prev.lower) && text(i - 2) === "c'"))) {
                // (« ont peut même dire » : c'est « ont » qui est faux ; seul « il y a peut de » compte.)
                const adjective = has(next, /:[AQ]/) && !has(next, /:[YN]/) && !hasFinite(next) && (!prev || prev.punct || prev.lower === "est");
                const de = ["de", "d'"].includes(next.lower) && prev && !prev.punct;
                if ((adjective || de) && add(token, token.end, "peu", "Sans sujet devant lui, ce n'est pas le verbe « peut » : c'est l'adverbe « peu » (peu servi, peu de chances).", "peut_peu")) {
                    // La règle du tour 1 qui voulait un infinitif après « peut » (« servi » → servir) se tait.
                    for (let n = outils.currentResults.length - 1; n >= 0; n--) {
                        if (outils.currentResults[n].start === next.start && /_prep_infinitif$/.test(outils.currentResults[n].rule)) {
                            outils.currentResults.splice(n, 1);
                        }
                    }
                }
            }

            // H. Nom employé là où l'adjectif ne va pas : « le différent qui m'oppose à mon voisin » →
            //    différend (le nom = désaccord). « un différent point de vue » (adjectif devant un nom) reste.
            // (« un ton différent », « j'en veux un différent qui marche » : adjectif, nom sous-entendu.)
            if (/^différents?$/.test(lower) && prev && ALL_DETS.has(prev.lower) && !has(prev, /:N/) && next && ["qui", "que", "qu'", "entre", "avec", "opposant", "dont"].includes(next.lower)
                && !tokens.slice(sentenceStart(i), i).some((t) => t.lower === "en")) {
                add(token, token.end, lower.replace(/t(s?)$/, "d$1"), "Le désaccord est un « différend » (avec d) ; « différent » est l'adjectif (= pas pareil).", "differend");
            }

            // I. « voire » (= et même) devant un nombre ou un adjectif, après une virgule : « sous 48 h, voir
            //    24 h », « un roman par semaine, voir deux », « voir impossible ». L'infinitif « voir » a un
            //    complément (« voir deux films ») ou un verbe qui le gouverne ; il reste.
            if (lower === "voir" && prev && prev.text === "," && next && tight(i, i + 1)) {
                const number = /^\d/.test(next.text) || has(next, /:B/);
                const unitOrStop = (k) => !tokens[k] || tokens[k].punct || ["h", "%", "€", "euros", "heures", "jours", "ans", "minutes", "mois", "semaines", "fois", "si", "pour", "pendant", "par", "selon", "en", "ou", "et", "au", "à", "de", "dans"].includes(text(k));
                const adjective = has(next, /:A/) && !has(next, /:[NVYDG]/);
                if ((number && unitOrStop(i + 2)) || adjective || next.lower === "même") {
                    add(token, token.end, "voire", "« voire » (= et même) s'écrit avec un e ; « voir » est le verbe.", "voir_voire");
                }
            }

            // J. « prêt » (= disposé, préparé) après un verbe d'état, devant « pour » ou en fin de
            //    proposition : « Tout est près pour l'arrivée », « je m'y sentais près. ». « c'est près »,
            //    « tout près », « près de » (= proche) restent.
            const stateLemma = prev && tight(i - 1, i) ? headMorph(prev).filter((m) => /:V/.test(m)).map(lemmaOf).find((l) => C11HO_STATE_VERBS.has(l)) : null;
            if (lower === "près" && stateLemma && (!next || /^[.,;!?…]$/.test(next.text) || next.lower === "pour")) {
                let s = i - 2;
                while (s >= 0 && C11HO_CLITICS.has(text(s))) {
                    s--;
                }
                const subject = text(s);
                // Avec « être », seulement un pronom personnel ou « tout » pour sujet, et devant « pour » :
                // « la gare est près » (= proche) reste.
                const personal = ["je", "j'", "tu", "il", "elle", "on", "nous", "vous", "ils", "elles", "tout"].includes(subject);
                if (stateLemma === "être" ? personal && next?.lower === "pour" : !["c'", "ce", "ça", "cela", "ceci"].includes(subject)) {
                    const form = subject === "elle" ? "prête" : subject === "elles" ? "prêtes" : ["ils", "nous", "vous"].includes(subject) ? "prêts" : "prêt";
                    add(token, token.end, form, "« prêt » = préparé, disposé (prêt pour le départ). « près » marque la proximité (près de la gare).", "pres_pret");
                }
            }

            // K. « plutôt » / « plus tôt ». « plus tôt que de » + infinitif → plutôt que de (préférence) ;
            //    « plus tôt que d'habitude » reste. « plutôt que prévu » → plus tôt que prévu (moment).
            if (lower === "plus" && text(i + 1) === "tôt" && text(i + 2) === "que" && ["de", "d'"].includes(text(i + 3))) {
                let k = i + 4;
                while (k < i + 7 && C11HO_CLITICS.has(text(k))) {
                    k++;
                }
                if (has(tokens[k], /:Y/) && !["coutume", "habitude", "ordinaire"].includes(text(i + 4))) {
                    add(token, tokens[i + 1].end, "plutôt", MESSAGES.plutot, "plus_tot_plutot");
                }
            }
            if (lower === "plutôt" && text(i + 1) === "que" && (["prévu", "prévue", "annoncé", "annoncée", "attendu", "attendue", "convenu", "planifié", "planifiée", "initialement"].includes(text(i + 2))
                || (["d'"].includes(text(i + 2)) && ["habitude", "ordinaire"].includes(text(i + 3))))) {
                add(token, token.end, "plus tôt", MESSAGES.plusTot, "plutot_plus_tot");
            }

            // L. « ne » oublié devant une voyelle, où il ne s'entend pas : « On a toujours pas de nouvelles »
            //    → On n'a toujours pas (la règle du tour 1 voulait « pas » juste après le verbe). Des adverbes
            //    peuvent s'intercaler ; « en » ou « y » aussi (« on en a pas » → on n'en a pas). « le meilleur
            //    film qu'on a jamais vu » (superlatif), « si on a jamais besoin » (jamais = un jour), « on a pas
            //    mal de travail », « rien que », « on en reparlera plus tard » restent.
            if (lower === "on" && text(i - 1) !== "l'" && next && tight(i, i + 1)) {
                let k = i + 1;
                const pronoun = ["en", "y"].includes(text(k)) ? text(k) : null;
                if (pronoun) {
                    k++;
                }
                const verb = tokens[k];
                if (verb && !verb.punct && (pronoun || VOWEL_START.test(verb.lower)) && morph(verb).some((m) => /:V[^/]*:(Ip|Iq|If|K)[^/]*:3s/.test(m))) {
                    let n = k + 1;
                    while (n < k + 3 && ["toujours", "encore", "même", "vraiment", "absolument", "franchement", "carrément", "forcément"].includes(text(n))) {
                        n++;
                    }
                    const neg = text(n);
                    const s0 = sentenceStart(i);
                    const ifBefore = tokens.slice(s0, i).some((t) => ["si", "s'"].includes(t.lower));
                    // (« on a toujours plus de travail » : comparatif ; « plus » ne compte qu'avant rien, jamais, personne.)
                    const ok = (n > k + 1 && (["pas", "jamais", "rien", "guère", "point"].includes(neg) || (neg === "plus" && ["rien", "jamais", "personne", "aucun", "aucune"].includes(text(n + 1)))))
                        || (n === k + 1 && (["jamais", "guère"].includes(neg) || (neg === "rien" && text(n + 1) !== "que") || (["aucun", "aucune", "personne"].includes(neg) && tokens[n + 1]?.lower !== "qui")))
                        || (pronoun && n === k + 1 && neg === "pas");
                    if (ok && !(neg === "jamais" && (ifBefore || superlativeBefore(tokens, i))) && !(neg === "pas" && text(n + 1) === "mal") && !tokens.slice(s0, i).some((t) => ["ne", "n'"].includes(t.lower))) {
                        const fix = pronoun ? `on n'${pronoun} ${verb.text}` : `on n'${verb.text}`;
                        add(token, verb.end, fix, "Négation : il manque « ne », qui ne s'entend pas devant une voyelle (on n'a pas, on n'en veut plus).", "on_n");
                    }
                }
            }

            // M. « savoir gré » : « Je vous serais gré » → saurais (le verbe savoir, pas être). Grammalecte
            //    propose alors « reconnaissant » sur « gré » : on retire sa remarque.
            if (lower === "gré" && prev && /^(?:serai|serais|serait|serions|seriez|seraient|suis|sommes)$/.test(prev.lower) && tight(i - 1, i)) {
                const map = { serai: "saurai", serais: "saurais", serait: "saurait", serions: "saurions", seriez: "sauriez", seraient: "sauraient", suis: "sais", sommes: "savons" };
                if (add(prev, prev.end, map[prev.lower], "On écrit « savoir gré » : je vous saurais gré de… (et non « serais »).", "savoir_gre")) {
                    outils.currentResults.vetoes?.push({ start: token.start, end: token.end, rule: /gré/ });
                }
            }

            // N. « avoir » + nom sans article, dans une locution : « La réunion à lieu mardi » → a lieu, « mon
            //    fils à besoin d'aide » → a besoin. Après un groupe nominal ou un pronom sujet ; « au lieu de »,
            //    « à raison de », « à tort » (vraies prépositions) ne sont pas concernés.
            if (lower === "à" && next && tight(i, i + 1) && ["lieu", "besoin", "peur", "faim", "soif", "envie", "honte", "hâte"].includes(next.lower)
                && prev && !prev.punct && !PREPOSITIONS.has(prev.lower) && !hasFinite(prev) && (has(prev, /:[NM]/) || ["il", "elle", "on", "qui", "ça", "cela"].includes(prev.lower) || /-/.test(prev.text))) {
                add(token, token.end, "a", MESSAGES.a, "a_locution");
            }

            // O. « tant que » : « Reviens nous voir temps que tu le voudras » → tant que. Seulement juste après
            //    un verbe ; « le temps que », « il est temps que », « en même temps que » restent.
            if (lower === "temps" && text(i + 1) === "que" && prev && tight(i - 1, i) && headMorph(prev).some((m) => /:V/.test(m) && (/:Y/.test(m) || finite(m)) && !["être", "avoir", "falloir", "prendre", "mettre", "perdre", "passer", "laisser", "donner", "trouver", "gagner", "manquer"].includes(lemmaOf(m))) && !has(prev, /:[NAD]/)) {
                add(token, token.end, "tant", "« tant que » (= aussi longtemps que) ; « temps » est le nom (le temps qui passe).", "temps_tant");
            }

            // P. « C'est deux serveurs arrivent en fin de support » → Ces : après « c'est », un groupe
            //    nominal pluriel suivi d'un verbe conjugué au pluriel sans « qui » : ce groupe est le sujet,
            //    « c'est » ne peut être que le déterminant. « C'est les vacances qui commencent » reste.
            if (lower === "c'" && text(i + 1) === "est" && atClauseStart(i)) {
                let k = i + 2;
                if (has(tokens[k], /:B/) || /^\d+$/.test(tokens[k]?.text ?? "")) {
                    k++;
                }
                if (tokens[k] && has(tokens[k], /:A/) && noun(tokens[k + 1], "p")) {
                    k++;
                }
                if (k > i + 2 && noun(tokens[k], "p") && tight(k, k + 1) && finiteOnly(tokens[k + 1]) && agrees(tokens[k + 1], "3p")) {
                    add(token, tokens[i + 1].end, ["ces", "ses"], "Le groupe nominal qui suit est le sujet du verbe : « c'est » ne peut être que le déterminant « ces » (ces deux serveurs arrivent).", "cest_ces");
                }
            }

            // Q. « Quoi que la somme soit modeste » → Quoique (= bien que) : après « quoi que », le verbe
            //    « être » a déjà son attribut, « quoi » n'a pas de place. « Quoi que ce soit », « quoi
            //    qu'il en soit », « quoi que tu fasses » restent.
            if (lower === "quoi" && ["que", "qu'"].includes(text(i + 1)) && atClauseStart(i)) {
                const e = Math.min(sentenceEnd(i), i + 8);
                const v = tokens.slice(i + 2, e).findIndex((t) => /^(?:soit|soient|fût|fussent)$/.test(t.lower));
                const at = v < 0 ? -1 : i + 2 + v;
                if (at > i + 2 && !["ce", "c'", "il"].includes(text(i + 2)) && !tokens.slice(i + 2, at).some((t) => ["en", "y"].includes(t.lower) || t.punct) && has(tokens[at + 1], /:[AQ]/) && !has(tokens[at + 1], /:[DGR]/)) {
                    add(token, tokens[i + 1].end, text(i + 1) === "qu'" ? "quoiqu'" : "quoique", MESSAGES.quoique, "quoique");
                }
            }

            // R. « où ». « Pouvez-vous me dire ou en sont les réparations ? » → où (« où en est » : l'état
            //    d'avancement). « des soirs ou les orages éclataient », « l'adresse ou envoyer les factures » :
            //    après un nom de lieu ou de moment, « ou » suivi d'une proposition (sujet et verbe) ou d'un
            //    infinitif avec son complément ; « le matin ou le soir », « un jour ou l'autre » restent.
            if (lower === "ou" && next && tight(i, i + 1) && !(prev && prev.text === ",")) {
                const etre = (t) => !!t && ETRE_FINITE.has(t.lower.split("-")[0]);
                if (["en", "y"].includes(next.lower) && etre(tokens[i + 2]) && (ALL_DETS.has(text(i + 3)) || /-/.test(tokens[i + 2].text) || SUBJECTS.has(text(i + 3)) || tokens[i + 3]?.text === "?")) {
                    add(token, token.end, "où", MESSAGES.ou, "ou_ou");
                } else if (prev && C11HO_WHERE_NOUNS.has(prev.lower) && ALL_DETS.has(text(i - 2)) && !tokens.slice(i + 1, sentenceEnd(i)).some((t) => t.lower === "ou")
                    && !tokens.slice(sentenceStart(i), i).some((t) => ["ou", "soit"].includes(t.lower)) && !has(tokens[sentenceStart(i)], /:E/)) {
                    // Proposition : déterminant + nom + verbe conjugué, ou verbe conjugué + déterminant (sujet inversé).
                    // Le groupe d'avant est un complément (après un verbe ou une préposition) : « ou » ne peut
                    // pas le coordonner au sujet du verbe qui suit (« Les villes ou les villages sont touchés »).
                    const before = tokens[i - 3];
                    const complement = !!before && !before.punct && (PREPOSITIONS.has(before.lower) || (has(before, /:V/) && !has(before, /:[NDG]/)) || (before.lower === "et" && ["des", "du", "aux", "au"].includes(text(i - 2))));
                    const clause = complement && (ALL_DETS.has(next.lower) && !["l'"].includes(next.lower) && nounLike(tokens[i + 2]) && !has(tokens[i + 2], /:V/) && tight(i + 2, i + 3) && (finiteOnly(tokens[i + 3]) || (["se", "s'"].includes(text(i + 3)) && hasFinite(tokens[i + 4]))))
                        || (finiteOnly(next) && /:3[sp]/.test(headMorph(next).join()) && ALL_DETS.has(text(i + 2)));
                    const infinitive = has(next, /:Y/) && !has(next, /:[NA]/) && ALL_DETS.has(text(i + 2)) && /^(?:adresse|endroit|lieu|coin|moment)s?$/.test(prev.lower);
                    if (clause || infinitive) {
                        add(token, token.end, "où", MESSAGES.ou, "ou_ou");
                    }
                }
            }

            // S. « où de » + infinitif → ou : « avant de partir, où de prévenir le support » coordonne deux
            //    « de » + infinitif. « là où de nombreux… » (de article) reste.
            if (lower === "où" && ["de", "d'"].includes(text(i + 1)) && tight(i, i + 1)) {
                let k = i + 2;
                while (k < i + 5 && C11HO_CLITICS.has(text(k))) {
                    k++;
                }
                if (has(tokens[k], /:Y/) && !has(tokens[k], /:[NA]/)) {
                    add(token, token.end, "ou", "« où » marque le lieu ; pour relier deux choix (de partir ou de rester), c'est « ou ».", "ou_choix");
                }
            }

            // T. « est » oublié après un sujet : « elle et en congé jusqu'à mercredi » → est (« et » ne relie
            //    pas un pronom à un complément en « en ») ; « le bruit et toujours là » → est. « elle et en
            //    plus son frère », « et en effet » restent.
            if (lower === "et" && prev && tight(i - 1, i) && tight(i, i + 1)) {
                const pronoun = ["il", "elle", "on"].includes(prev.lower) && atClauseStart(i - 1);
                if (pronoun && next.lower === "en" && noun(tokens[i + 2], "s") && !has(tokens[i + 2], /:[VW]/) && !["plus", "outre", "effet", "revanche", "fait", "particulier", "général", "somme", "réalité", "bref", "attendant", "tout", "même", "cas", "partie", "conséquence", "retour", "parallèle", "définitive", "gros"].includes(text(i + 2))) {
                    add(token, token.end, "est", MESSAGES.est, "et_est");
                }
                let k = i + 1;
                if (["toujours", "encore", "déjà", "bien", "pourtant", "désormais", "maintenant"].includes(text(k))) {
                    k++;
                }
                const np = simpleNounPhrase(tokens, i, "s");
                if (["là", "ici", "dehors", "ailleurs", "partout"].includes(text(k)) && (!tokens[k + 1] || /^[.!?…]$/.test(tokens[k + 1].text)) && (pronoun || (np >= 0 && clauseStart(tokens, np)))) {
                    add(token, token.end, "est", MESSAGES.est, "et_est");
                }
            }

            // V. « en cours » : « la mise à jour est toujours en court : … » → en cours. « court » (adjectif,
            //    verbe courir) ne se dit pas seul après la préposition « en » devant une ponctuation ou « de » ;
            //    « le bruit en court » (pronom en + verbe) reste : il faut un nom ou « être » avant.
            if (lower === "court" && text(i - 1) === "en" && tight(i - 1, i) && (!next || /^[.,;:!?…)]$/.test(next.text) || (["de", "d'", "depuis"].includes(next.lower) && tight(i, i + 1)))
                && word(i - 2) && (ETRE_FINITE.has(text(i - 2)) || ["toujours", "encore", "déjà", "actuellement", "travaux", "projet", "dossier", "commande"].includes(text(i - 2)) || (noun(tokens[i - 2], null) && !SUBJECTS.has(text(i - 2))))) {
                add(token, token.end, "cours", "« en cours » (= en train de se faire) s'écrit avec « cours », le nom.", "en_cours");
            }

            // W. « Vingt ans déjà, ces passé tellement vite » → c'est : en tête de proposition, « ces » devant
            //    un participe masculin singulier suivi d'un adverbe ou d'une ponctuation ; un déterminant
            //    pluriel n'irait qu'avec un nom pluriel. « Ces passés composés… » (pluriel) reste.
            if (["ces", "ses"].includes(lower) && (!prev || prev.punct || CLAUSE_OPENERS.has(prev.lower)) && tight(i, i + 1) && has(next, /:Q[^/]*:m:s/)
                && !morph(next).some((m) => /:[NA]/.test(m) && /:[pi]/.test(m)) && (!tokens[i + 2] || /^[.,;!?…]$/.test(tokens[i + 2].text) || (isAdverb(tokens[i + 2]) && !has(tokens[i + 2], /:[NA]/)))) {
                add(token, token.end, "c'est", MESSAGES.cest, "ces_cest");
            }

            // X. « elle veut sans servir pour un projet » → s'en : juste après un verbe qui demande un
            //    infinitif (vouloir, pouvoir, devoir, aller, savoir), « sans » devant un verbe qui se construit
            //    avec « s'en » (s'en servir, s'en aller, s'en occuper). « Il peut sans doute venir » reste.
            if (lower === "sans" && prev && tight(i - 1, i) && tight(i, i + 1) && headMorph(prev).some((m) => finite(m) && ["vouloir", "pouvoir", "devoir", "aller", "savoir", "falloir"].includes(lemmaOf(m)))
                && morph(next).some((m) => /:Y/.test(m) && C11HO_S_EN_ONLY.has(lemmaOf(m))) && !has(next, /:N/)) {
                add(token, token.end, "s'en", MESSAGES.sen, "sans_sen");
            }

            // Y. « Personne n'osa parler, temps la surprise était grande » → tant : après une virgule, « temps »
            //    sans article suivi d'une proposition (sujet puis verbe conjugué) ; le nom n'y a pas de place.
            if (lower === "temps" && prev?.text === "," && next && tight(i, i + 1) && (ALL_DETS.has(next.lower) || ["il", "elle", "ils", "elles", "on"].includes(next.lower))) {
                const verbAt = tokens.slice(i + 2, Math.min(i + 5, sentenceEnd(i))).findIndex((t) => finiteOnly(t) || ETRE_FINITE.has(t.lower) || AVOIR_FORMS.has(t.lower));
                if (verbAt >= 0 && !tokens.slice(i + 2, i + 2 + verbAt).some((t) => t.punct)) {
                    add(token, token.end, "tant", "« tant » (= tellement) : tant la surprise était grande. « temps » est le nom.", "temps_tant");
                }
            }

            // U. « qu'elle » devant un nom → quelle : « savoir qu'elles démarches je dois accomplir » →
            //    quelles. Le mot qui suit n'est pas un verbe accordé avec « elle(s) » (« démarches » : 2e
            //    personne), mais un nom du bon nombre. « qu'elle marche », « qu'elle seule… » restent.
            if (lower === "qu'" && ["elle", "elles"].includes(text(i + 1)) && tight(i + 1, i + 2)) {
                const plural = text(i + 1) === "elles";
                const w = tokens[i + 2];
                const person = plural ? "3p" : "3s";
                const femNoun = (t) => morph(t).some((m) => /:N/.test(m) && /:[fe]/.test(m) && (plural ? /:[pi]/ : /:[si]/).test(m));
                if (w && !C11HO_CLITICS.has(w.lower) && !agrees(w, person) && femNoun(w) && !has(w, /:[AWGQ]/)) {
                    add(token, tokens[i + 1].end, plural ? "quelles" : "quelle", "Devant un nom : « quelle » en un mot (quelles démarches). « qu'elle » = que + elle, sujet d'un verbe.", "quelle_nom");
                }
            }
        });

        // Z. Phrase sans verbe principal. Un sujet en tête, une relative qui a son propre verbe, puis plus
        //    aucun verbe conjugué jusqu'au point : l'homophone d'un auxiliaire, à la place du verbe
        //    principal, est ce verbe. « Le candidat qu'on a reçu mardi à un très bon profil » → a ; « Le
        //    technicien que vous avez mandaté c'est déplacé le lendemain » → s'est ; « Le livre que tu m'as
        //    prêté et passionnant » → est ; « Les clients qui ont appelé son mécontents » → sont. Une phrase
        //    sans verbe qui se tient (« Le cadeau que j'ai offert à un ami. ») reste : on écarte les
        //    verbes de la relative qui se construisent avec « à » (offrir à quelqu'un).
        const flagsOf = (entry) => /:V\d_([^:/]{7})/.exec(entry)?.[1] ?? "";
        // Un verbe conjugué dans la suite de la phrase : un mot qui a une lecture de verbe conjugué et ne
        // suit ni un déterminant ni une préposition (« la facture », « de passe » sont des noms ; « dispose »,
        // aussi adjectif, est ici le verbe).
        const verbAt = (u, idx) => AVOIR_FORMS.has(u.lower) || ETRE_FINITE.has(u.lower) || ["qui", "que", "qu'", "dont", "où"].includes(u.lower)
            || (hasFinite(u) && !has(u, /:[GDR]/) && !ALL_DETS.has(text(idx - 1)) && !PREPOSITIONS.has(text(idx - 1)) && !has(tokens[idx - 1], /:A/));
        // Fin de la proposition : une virgule suivie d'un mot de liaison (« …le lendemain, mais les pièces
        // n'étaient pas arrivées » : le second verbe est celui d'une autre proposition).
        const clauseEnd = (from, e) => {
            let c = from;
            while (c < e && !(tokens[c].text === "," && ["mais", "et", "car", "donc", "puis", "or", "ou", "ni"].includes(text(c + 1)))) {
                c++;
            }
            return c;
        };
        for (let s0 = 0; s0 < tokens.length; s0 = sentenceEnd(s0) + 1) {
            const e = sentenceEnd(s0);
            let k = s0;
            // Phrase qui finit par un point : les exclamations sans verbe sont courantes (« Chaque chose à sa
            // place ! », « Le rat qui s'attaque à un chat ! »).
            if (!ALL_DETS.has(text(k)) || tokens[e]?.text !== ".") {
                continue;
            }
            k++;
            if (isPureAdjective(tokens[k]) && noun(tokens[k + 1], null)) {
                k++;
            }
            // (« Le dire à ta mère ? » : un infinitif employé comme nom n'est pas un sujet.)
            if (!noun(tokens[k], null) || has(tokens[k], /:Y/)) {
                continue;
            }
            const head = k;
            const plural = noun(tokens[k], "p") && !noun(tokens[k], "s");
            const singular = noun(tokens[k], "s") && !noun(tokens[k], "p");
            k++;
            if (has(tokens[k], /:[AQ]/) && !has(tokens[k], /:V[^/]*:(Ip|Iq|Is|If|K)/) && !RELATIVE.has(text(k)) && !["que", "qu'"].includes(text(k))) {
                k++;
            }
            // Sans relative : l'homophone suit directement le groupe sujet. « Le serveur à un problème de
            // disque », « Ce logiciel à des défauts » → a ; « Mon ordinateur et en panne »,
            // « Le rapport et sur ton bureau » → est. Le sujet a un article défini, un possessif ou un
            // démonstratif (« Une chambre à deux lits. », « Un billet à un euro. » : titres sans verbe), et la
            // phrase n'a aucun autre verbe conjugué.
            const definite = !["un", "une", "des", "du", "de", "d'", "quelques", "plusieurs", "certains", "certaines"].includes(text(s0));
            const x = tokens[k];
            const after = tokens[k + 1];
            // L'homophone suit le nom lui-même : après un adjectif ou un participe, « à » en dépend (« La
            // personne soumise à une procédure », « prête à », « conforme à »).
            if (definite && k === head + 1 && x && after && tight(k - 1, k) && tight(k, k + 1) && !RELATIVE.has(text(k)) && !["que", "qu'", "dont"].includes(text(k))) {
                const noVerbFrom = (from) => !tokens.slice(from, clauseEnd(from, e)).some((u, n) => verbAt(u, from + n));
                // (Pas de possessif : « à sa place », « à son poste » disent souvent un lieu.)
                if (x.lower === "à" && !plural && (["un", "une", "des", "du"].includes(after.lower) || ["lieu", "besoin", "peur", "faim", "soif", "envie", "honte", "hâte"].includes(after.lower))
                    && !TIME_NOUNS.has(text(k + 2)) && !["reprise", "reprises", "point", "endroit", "prix", "moment", "cœur", "côté"].includes(text(k + 2)) && noVerbFrom(k + 1)) {
                    add(x, x.end, "a", "La phrase n'a pas d'autre verbe pour son sujet : ici, c'est le verbe avoir, « a ».", "verbe_principal");
                }
                const inPlace = (after.lower === "en" && noun(tokens[k + 2], "s") && !has(tokens[k + 2], /:W/) && !["plus", "outre", "effet", "revanche", "fait", "particulier", "général", "somme", "réalité", "bref", "attendant", "tout", "même", "cas", "partie", "conséquence", "retour", "parallèle", "définitive", "gros", "fin", "outre"].includes(text(k + 2)))
                    || (["sur", "sous", "dans", "chez"].includes(after.lower) && (ALL_DETS.has(text(k + 2)) || has(tokens[k + 2], /:M/)));
                if (x.lower === "et" && singular && inPlace && noVerbFrom(k + 1)) {
                    add(x, x.end, "est", MESSAGES.est, "verbe_principal");
                }
            }
            if (!["qui", "que", "qu'", "dont"].includes(text(k))) {
                continue;
            }
            const rel = k;
            let verb = -1;
            for (let j = rel + 1; j < e && !tokens[j].punct; j++) {
                const t = tokens[j];
                const own = AVOIR_FORMS.has(t.lower) || ETRE_FINITE.has(t.lower) || finiteOnly(t) || (hasFinite(t) && !has(t, /:[NAQ]/));
                if (verb < 0) {
                    // (Juste après « qui » ou après un pronom sujet, un verbe qui est aussi un nom compte : « qui donne ».)
                    if (own || (hasFinite(t) && ((j === rel + 1 && text(rel) === "qui") || SUBJECTS.has(text(j - 1)) || C11HO_CLITICS.has(text(j - 1))))) {
                        verb = j;
                    }
                    continue;
                }
                // Un second verbe conjugué : c'est le verbe principal (« Une trappe qui donne sur le toit était
                // condamnée et… »).
                if (own) {
                    break;
                }
                const rest = tokens.slice(j + 1, e);
                const noVerbAfter = (from) => !tokens.slice(from, clauseEnd(from, e)).some((u, n) => verbAt(u, from + n));
                if (rest.length < 1 || !tight(j - 1, j)) {
                    continue;
                }
                const next = tokens[j + 1];
                const relVerbs = tokens.slice(rel + 1, j).flatMap((u) => morph(u).filter((m) => /:V/.test(m)));
                // (Verbe pronominal dans la relative : « qui s'attaque à », « qui s'adresse à ».)
                const reflexive = tokens.slice(rel + 1, j).some((u) => ["se", "s'"].includes(u.lower));
                // (Devant un nom de locution, « à besoin », « à lieu », sans condition sur le verbe de la relative.)
                const locution = ["lieu", "besoin", "peur", "faim", "soif", "envie", "honte", "hâte"].includes(next.lower);
                if (t.lower === "à" && !plural && locution && noVerbAfter(j + 2)) {
                    add(t, t.end, "a", MESSAGES.a, "verbe_principal");
                    break;
                }
                if (t.lower === "à" && !plural && ["un", "une", "des", "du"].includes(next.lower) && !TIME_NOUNS.has(text(j + 2)) && !["reprise", "reprises", "point", "endroit", "prix", "moment"].includes(text(j + 2)) && noVerbAfter(j + 1)
                    && relVerbs.length > 0 && !reflexive && !relVerbs.some((m) => !["avoir", "être"].includes(lemmaOf(m)) && flagsOf(m)[2] === "n")) {
                    add(t, t.end, "a", "La phrase n'a pas d'autre verbe pour son sujet : ici, c'est le verbe avoir, « a ».", "verbe_principal");
                    break;
                }
                if (t.lower === "c'" && text(j + 1) === "est" && tokens[j + 2] && isParticiple(tokens[j + 2]) && morph(tokens[j + 2]).some((m) => /:Q/.test(m) && flagsOf(m)[3] === "q") && noVerbAfter(j + 3)) {
                    add(t, tokens[j + 1].end, "s'est", MESSAGES.sest, "verbe_principal");
                    break;
                }
                // (« et vraiment drôle » : un adverbe peut précéder l'attribut.)
                const attribute = isAdverb(next) && !has(next, /:[NAG]/) ? tokens[j + 2] : next;
                if (t.lower === "et" && singular && attribute && has(attribute, /:[AQ]/) && !has(attribute, attribute === next ? /:[NDG]/ : /:[DG]/) && noVerbAfter(j + 1)) {
                    add(t, t.end, "est", MESSAGES.est, "verbe_principal");
                    break;
                }
                if (t.lower === "son" && plural && has(next, /:[AQ]/) && !noun(next, null) && noVerbAfter(j + 1)) {
                    add(t, t.end, "sont", MESSAGES.sont, "verbe_principal");
                    break;
                }
                if (t.lower === "on" && plural && ((has(next, /:Q/) && !hasFinite(next)) || AFTER_ONT.has(next.lower)) && noVerbAfter(j + 2)) {
                    add(t, t.end, "ont", MESSAGES.ont, "verbe_principal");
                    break;
                }
            }
        }

        // Garde-fous sur des règles plus anciennes :
        //  - « Je vous remercie… et vous prie d'agréer » : après « et », « vous » est complément ; le verbe
        //    s'accorde avec le « je » du début (règle « vous + verbe » du tour précédent) ;
        //  - « affecter cet excédent au fonds de réserve » : « fonds » (l'argent) devant un complément
        //    financier reste (règle « au fonds » → au fond).
        for (let n = outils.currentResults.length - 1; n >= 0; n--) {
            const r = outils.currentResults[n];
            const k = tokens.findIndex((t) => t.start === r.start);
            if (k < 0) {
                continue;
            }
            const s0 = sentenceStart(k);
            const firstPerson = /_(?:vous|nous)_verbe$/.test(r.rule) && agrees(tokens[k], "1s") && tokens.slice(s0, k - 1).some((t) => ["je", "j'"].includes(t.lower));
            const fund = /_homophone_courant$/.test(r.rule) && text(k) === "fonds" && text(k + 1) === "de"
                && ["réserve", "solidarité", "dotation", "investissement", "placement", "secours", "prévoyance", "soutien", "compensation", "concours", "indemnisation", "péréquation", "relance", "urgence", "fonctionnement", "caisse"].includes(text(k + 2));
            if (firstPerson || fund) {
                outils.currentResults.splice(n, 1);
                // Le modèle de langue ne doit pas reprendre la même alerte à cet endroit (veto qui ne
                // retire aucune faute de Grammalecte).
                outils.currentResults.vetoes?.push({ start: r.start, end: r.end, rule: /^$/ });
            }
        }
    }

    return { campagne10Homophones, campagne11Homophones };
});
