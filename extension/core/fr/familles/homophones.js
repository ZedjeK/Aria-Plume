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
        cutLine,
        pronominalVerb,
        hasConj,
        lemmaOf,
        AVOIR_FORMS,
        verbLemmas,
        verbAt,
        CLITICS,
        superlativeBefore,
        find,
        OU_VERBS,
        nounGender,
        TIME_WORDS,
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
            // (« Les bandes son des films » : le son, nom.)
            if (lower === "son" && next && AFTER_SONT.has(next.lower) && prev && !/^(?:bandes|pistes|cartes|effets|prises)$/.test(prev.lower)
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
            // (Campagne 12 : « Mes pas résonnent », « mes pas lourds » : le nom « pas », suivi de son verbe ou d'un
            // adjectif pluriel, reste.)
            const stepsNoun = next?.lower === "pas" && !!tokens[i + 2] && !tokens[i + 2].punct
                && (hasFinite(tokens[i + 2]) || C11HO_CLITICS.has(text(i + 2)) || morph(tokens[i + 2]).some((m) => /:[AQ]/.test(m) && /:[pi]/.test(m)));
            if (lower === "mes" && (!prev || prev.punct) && tight(i, i + 1) && !stepsNoun
                && ["rien", "pas", "plutôt", "surtout", "pourtant", "non", "je", "j'", "tu", "il", "elle", "on", "nous", "vous", "ils", "elles", "ça", "c'", "cela", "personne", "jamais", "sinon", "aussi", "bon", "bien", "quand", "comme", "si", "attention"].includes(next.lower)) {
                add(token, token.end, "mais", MESSAGES.mes, "det_mais");
            }
            // « par la. », « d'ici la, chaque service… » → là : « la » suivi d'une ponctuation n'est ni un
            // article (il lui faut un nom) ni un pronom (il lui faut un verbe). La note de musique (« en la »,
            // « un la ») et « oh la la » restent.
            if (lower === "la" && prev && !prev.punct && (next ? /^[.,;:!?…]$/.test(next.text) : !cutLine(line))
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
                // (« voir 13). » en fin de parenthèse renvoie à un chapitre.)
                if ((number && unitOrStop(i + 2) && text(i + 2) !== ")") || adjective || next.lower === "même") {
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

    // --- Campagne 12 (15/12/2026) : homophones d'après la place du mot dans la proposition ---
    // Mesuré sur des milliers de fautes injectées dans des phrases de Tatoeba. Les tours 1 et 2 ont
    // appris des tournures ; ici, chaque règle part d'une contrainte de la langue :
    //  - un verbe conjugué a un sujet : « s'était » sans sujet devant lui (en tête de phrase, après la
    //    conjonction « que ») ne peut être que « c'était » ;
    //  - une proposition n'a qu'un verbe conjugué : quand le sujet et son verbe sont déjà là (« Il vend
    //    du sucre est du sel »), « est » ne peut être que « et » ;
    //  - « et » ne relie que deux mots de même nature : entre un groupe nominal sujet et un adjectif, une
    //    préposition ou un adverbe, dans une phrase sans verbe (« La porte de notre maison et rouge »),
    //    c'est le verbe « est » ;
    //  - un déterminant (« mes », « la », « tous » devant « le ») annonce un nom qui s'accorde avec lui ;
    //  - « où » ouvre une proposition (ou se suffit dans une question) : suivi d'un groupe sans verbe
    //    jusqu'à la ponctuation (« du café où du lait, »), c'est « ou ».
    // Tout mot inconnu, toute tournure douteuse : on se tait.
    // Noms de lieu ou d'orientation après lesquels « est » peut être le point cardinal (« la côte est »).
    const C12HO_ORIENTATION = new Set(["côte", "côtes", "rive", "rives", "façade", "façades", "versant", "versants", "mur", "murs", "banlieue", "banlieues", "frontière", "frontières", "flanc", "flancs", "aile", "ailes", "côté", "côtés", "partie", "parties", "région", "régions", "zone", "zones", "quartier", "quartiers", "secteur", "secteurs", "littoral", "berge", "berges", "pente", "pentes", "face", "faces", "bord", "bords", "entrée", "entrées", "porte", "portes", "extrémité", "pointe", "rivage", "rivages", "vent", "vents", "direction", "cap", "nord", "sud", "europe", "asie", "afrique", "amérique", "allemagne", "jérusalem", "berlin", "timor"]);
    // Verbes qui se construisent avec « s'en » (s'en aller, s'en souvenir, s'en prendre à…).
    const C12HO_SEN_VERBS = new Set(["aller", "sortir", "tirer", "occuper", "servir", "souvenir", "apercevoir", "moquer", "prendre", "faire", "vouloir", "remettre", "plaindre", "rendre", "douter", "méfier", "inquiéter", "soucier", "ficher", "foutre", "contenter", "charger", "emparer", "débarrasser", "passer", "retourner", "venir", "mêler", "tenir", "féliciter", "réjouir", "vanter", "éloigner", "approcher", "enfuir", "envoler", "échapper", "rappeler", "défendre", "sauver", "remettre", "accommoder", "retirer", "repentir", "nourrir", "inspirer", "aviser", "lasser", "prévaloir", "désintéresser", "étonner", "offusquer", "excuser", "trouver", "porter", "sentir", "empêcher", "assurer", "taper", "griser", "lécher", "payer"]);
    const C12HO_PERSON = { je: "1s", "j'": "1s", tu: "2s", il: "3s", elle: "3s", on: "3s", nous: "1p", vous: "2p", ils: "3p", elles: "3p" };
    // Pronoms toniques qui se coordonnent (« Tom et moi sommes… »).
    const C12HO_STRESSED = new Set(["moi", "toi", "lui", "eux"]);
    // Pronoms compléments placés entre le sujet et le verbe.
    const C12HO_OBJECTS = new Set(["me", "m'", "te", "t'", "se", "s'", "le", "la", "les", "l'", "lui", "leur", "en", "y"]);
    // Verbes après lesquels « que » se tait parfois (« je trouve ce film est… ») ou qui ouvrent une
    // question indirecte : la suite peut être une autre proposition.
    const C12HO_SAY = new Set(["penser", "croire", "espérer", "trouver", "dire", "savoir", "imaginer", "supposer", "sembler", "paraître", "parier", "jurer", "avouer", "affirmer", "prétendre", "estimer", "constater", "remarquer", "admettre", "reconnaître", "voir", "entendre", "sentir", "apprendre", "lire", "deviner", "douter", "craindre", "comprendre", "oublier", "rappeler", "ignorer", "promettre", "répéter", "expliquer", "raconter", "écrire", "annoncer", "garantir", "assurer"]);
    // Verbes de savoir et de recherche, suivis d'une question indirecte en « où ».
    const C12HO_KNOW = new Set([...OU_VERBS, "souvenir", "rappeler", "trouver", "chercher", "imaginer", "raconter", "noter", "vérifier", "apprendre", "décider", "choisir", "retrouver", "connaître", "demander", "écrire", "signaler", "repérer", "localiser"]);
    // Locutions en « en » qui se glissent dans une coordination (« le chat et en particulier le chien »).
    const C12HO_EN_LOCUTIONS = new Set(["particulier", "plus", "outre", "effet", "même", "revanche", "fait", "général", "somme", "bref", "tout", "attendant", "définitive", "conséquence", "parallèle", "partie", "réalité", "gros", "retour", "cas", "fin", "premier", "second", "dernier", "face", "sus", "prime", "passant", "principe", "théorie", "pratique", "moyenne", "priorité", "échange", "contrepartie", "vrac", "public", "privé", "silence", "souvenir", "mémoire", "dessous", "dessus", "bas", "haut", "avant", "arrière"]);
    // « de » + mot qui fait un attribut (« Le tableau et de travers », « Paul et d'accord »).
    const C12HO_DE_ATTRIBUTES = new Set(["travers", "retour", "accord", "garde", "service", "passage", "trop", "rigueur", "mise", "bonne", "mauvaise", "taille", "loin", "nouveau"]);
    // Superlatif ou partitif après le déterminant : « la plus haute montagne », « l'un des… ».
    const C12HO_SUPERLATIVE = new Set(["plus", "moins", "meilleur", "meilleure", "meilleurs", "meilleures", "pire", "pires", "premier", "première", "dernier", "dernière", "seul", "seule"]);
    // Ce qui suit « où » dans une question sans verbe (« Où ça ? », « Tu vas où ce soir ? »).
    const C12HO_OU_FOLLOW = new Set(["donc", "exactement", "précisément", "maintenant", "alors", "déjà", "que", "qu'", "en", "y", "ce", "est-ce", "aller", "diable", "dois-je", "aujourd'hui", "demain", "hier", "ensuite", "encore", "vraiment", "au", "à", "chez", "dans", "par", "sur", "vers", "sous", "pour", "partout", "ailleurs", "ici"]);

    function campagne12Homophones(tokens, push, line) {
        // Seulement là où aucune autre règle d'Aria n'a déjà parlé.
        const add = (token, end, fix, message, rule) => {
            if (fix && !outils.currentResults.some((r) => r.start < end && token.start < r.end)) {
                push(token, end, fix, message, `c12_${rule}`);
                return true;
            }
            return false;
        };
        const text = (k) => tokens[k]?.lower ?? "";
        const word = (k) => !!tokens[k] && !tokens[k].punct;
        const tight = (a, b) => word(a) && word(b) && /^\s*$/.test(line.slice(tokens[a].end, tokens[b].start));
        const headMorph = (t) => (!t || t.punct ? [] : t.text.includes("-") && morph(t).length === 0 ? morph({ text: t.text.split("-")[0], punct: false }) : morph(t));
        const finite = (m) => /:V[^/]*:(Ip|Iq|Is|If|K|Sp|Sq)/.test(m);
        const hasFinite = (t) => headMorph(t).some(finite);
        const agrees = (t, person) => headMorph(t).some((m) => finite(m) && m.includes(`:${person}`));
        // Mot qui n'est qu'un verbe conjugué (ni nom, ni adjectif, ni participe, ni infinitif…).
        const finiteOnly = (t) => !!t && !t.punct && hasFinite(t) && !headMorph(t).some((m) => /:[NAQYPWGDBM]/.test(m) || !/:V/.test(m));
        const auxiliary = (t) => !!t && (AVOIR_FORMS.has(t.lower) || ETRE_FINITE.has(t.lower));
        // Verbe sûr : auxiliaire, ou verbe sans autre lecture.
        const sureVerb = (t) => auxiliary(t) || finiteOnly(t);
        // Verbe inversé avec son sujet (« avez-vous », « a-t-il », « est-elle »).
        const inverted = (t) => !!t && !t.punct && /^[\p{L}]+-(?:t-)?(?:je|tu|il|elle|on|nous|vous|ils|elles|ce)$/iu.test(t.text) && headMorph(t).some(finite);
        // Impératif avec son pronom (« colle-le », « présente-toi », « essuyez-les »).
        const imperativePronoun = (t) => !!t && !t.punct && /^[\p{L}]+-(?:le|la|les|moi|toi|lui|nous|vous|leur|en|y|m'en|t'en|nous-en|vous-en|l'y)$/iu.test(t.text) && morph({ text: t.text.split("-")[0], punct: false }).some((m) => /:E/.test(m));
        // Prénom ou nom propre : majuscule, nom propre du dictionnaire ou mot inconnu (pas « Attends-moi », verbe et pronom).
        const name = (t) => !!t && !t.punct && /^\p{Lu}/u.test(t.text) && !isAcronym(t) && (has(t, /:M/) || (morph(t).length === 0 && !(t.text.includes("-") && morph({ text: t.text.split("-")[0], punct: false }).length > 0)));
        const infinitiveOnly = (t) => !!t && !t.punct && has(t, /:Y/) && !has(t, /:[NAQ]/);
        const pureAdverb = (t) => !!t && !t.punct && isAdverb(t) && !has(t, /:[NAQ]/) && !has(t, /:V[^/]*:(Ip|Iq|Is|If|K|Sp|Sq|E|Y)/);
        const strong = (t) => !!t && /^[.!?…;:]$/.test(t.text);
        const sentenceStart = (i) => {
            let s = i;
            while (s > 0 && !strong(tokens[s - 1])) {
                s--;
            }
            return s;
        };
        const sentenceEnd = (i) => {
            let e = i;
            while (e < tokens.length && !strong(tokens[e])) {
                e++;
            }
            return e;
        };
        // Début de phrase (ou de citation) : rien avant, ou une ponctuation forte, un guillemet, une parenthèse.
        const opening = (i) => i === 0 || /^[.!?…;:«"“(—–]$/.test(tokens[i - 1].text);
        // Un verbe conjugué, au sens prudent : tout mot qui peut l'être, sauf après un déterminant ou une
        // préposition (« la porte », « de passe »), ou après un adjectif qui suit un déterminant.
        const verbHere = (k) => {
            const t = tokens[k];
            if (!t || t.punct) {
                return false;
            }
            if (auxiliary(t) || inverted(t)) {
                return true;
            }
            if (!hasFinite(t)) {
                return false;
            }
            const p = text(k - 1);
            // Un prénom (« Marie », « Pierre ») ; un mot qui n'a de verbe qu'aux 1re et 2e personnes (« internes »,
            // « égales », « les organes internes ») : pas un verbe ici. Un mot qui peut être verbe à la 3e personne
            // en est un, même après un nom (« les parallèles divergent ») : la prudence est de ne rien dire.
            if (C12HO_PERSON[p] || ["me", "m'", "te", "t'", "se", "s'", "ne", "n'", "y", "lui"].includes(p)) {
                return true;
            }
            // (Un pronom sujet juste avant, pronoms compléments compris : « nous les voulons », « il en manquait ».)
            let q = k - 1;
            while (q > k - 4 && q >= 0 && CLITICS.has(text(q))) {
                q--;
            }
            if ((q < k - 1 && C12HO_PERSON[text(q)]) || tokens.slice(q + 1, k).some((u) => ["ne", "n'"].includes(u.lower))) {
                return true;
            }
            const firstSecond = headMorph(t).some((m) => finite(m) && /:[12][sp]/.test(m));
            if (firstSecond && tokens.slice(Math.max(0, k - 4), k).some((u) => ["je", "j'", "tu", "nous", "vous"].includes(u.lower))) {
                return true;
            }
            // (Après « l' », un mot sans lecture de nom est le verbe : « où l'abandonnerais ce salopard ».)
            if (p === "l'" && !has(t, /:[NA]/)) {
                return true;
            }
            // (Un mot grammatical, « cela », « entre », « plus », n'est pas pris pour un verbe sans sujet devant lui.)
            if ((name(t) && has(t, /:M/)) || has(t, /:G/) || !headMorph(t).some((m) => finite(m) && /:3[sp]/.test(m))) {
                return false;
            }
            // Après un déterminant ou une préposition, un mot qui peut être un nom en est un (« la porte ») ;
            // sans lecture de nom, c'est le verbe après un pronom (« ses pas la mèneront »).
            if ((ALL_DETS.has(p) || p === "l'") && !has(t, /:[NA]/)) {
                return true;
            }
            return !(ALL_DETS.has(p) || PREPOSITIONS.has(p) || ["de", "d'", "l'", "quelques", "plusieurs", "chaque"].includes(p) || (has(tokens[k - 1], /:A/) && ALL_DETS.has(text(k - 2)) && has(t, /:N/)) || /^\d/.test(p));
        };
        const noVerb = (from, to) => {
            for (let k = from; k < to; k++) {
                if (verbHere(k)) {
                    return false;
                }
            }
            return true;
        };
        // Lemmes des verbes d'un mot (première partie pour « sais-tu »).
        const lemmas = (t) => headMorph(t).filter((m) => /:V/.test(m)).map(lemmaOf);

        // Proposition qui finit en i - 1 : indice du mot qui l'ouvre (ponctuation, mot de liaison) ou -1.
        const clauseBoundary = (i) => {
            let b = i - 1;
            while (b >= 0 && !tokens[b].punct && !CLAUSE_OPENERS.has(tokens[b].lower)) {
                b--;
            }
            return b;
        };
        // Dans [from, to[ : un sujet suivi de son verbe conjugué ; renvoie l'indice du verbe, ou -1.
        // Sujet : pronom (« il nous faut »), verbe inversé (« Avez-vous »), groupe nominal ou prénom en
        // tête (« Les arbres rejettent », « Tom a »).
        const subjectVerb = (from, to) => {
            for (let s = from; s < to; s++) {
                if (inverted(tokens[s])) {
                    return s;
                }
                if (["je", "j'", "tu", "il", "elle", "on", "nous", "vous", "ils", "elles", "c'", "ça", "cela", "ceci", "tout", "rien"].includes(text(s)) && !(s > from && PREPOSITIONS.has(text(s - 1)))) {
                    // (« tout », « rien » : seulement « ne » avant le verbe ; « tout le monde » n'est pas « tout » + verbe.)
                    const skip = ["tout", "rien"].includes(text(s)) ? new Set(["ne", "n'"]) : CLITICS;
                    let v = s + 1;
                    while (v < to && skip.has(text(v))) {
                        v++;
                    }
                    if (v < to && (auxiliary(tokens[v]) || (hasFinite(tokens[v]) && !has(tokens[v], /:Y/) && (v > s + 1 || !has(tokens[v], /:[NA]/) || C12HO_PERSON[text(s)])))) {
                        return v;
                    }
                }
            }
            let k = from;
            if (name(tokens[k])) {
                while (k < to && name(tokens[k])) {
                    k++;
                }
            } else if (ALL_DETS.has(text(k)) || ["chaque", "aucun", "aucune"].includes(text(k))) {
                k++;
                let sawNoun = false;
                while (k < to && k - from <= 7) {
                    const t = tokens[k];
                    const p = text(k - 1);
                    const afterLink = ALL_DETS.has(p) || ["de", "d'", "du", "des", "en", "à", "au", "aux"].includes(p);
                    if (sawNoun && !afterLink && sureVerb(t)) {
                        break;
                    }
                    if (t.punct || !(ALL_DETS.has(t.lower) || ["de", "d'", "du", "des", "en", "à", "au", "aux"].includes(t.lower) || /^\d+$/.test(t.text) || noun(t, null) || has(t, /:A/) || name(t))) {
                        return -1;
                    }
                    // (Juste après un déterminant, un adjectif tient lieu de nom : « Les enseignants doivent ».)
                    sawNoun ||= noun(t, null) || name(t) || (has(t, /:[AN]/) && ALL_DETS.has(p));
                    k++;
                }
                if (!sawNoun) {
                    return -1;
                }
            } else {
                return -1;
            }
            while (k < to && CLITICS.has(text(k))) {
                k++;
            }
            // (Le verbe s'accorde avec ce sujet de 3e personne : « le business as usual est » n'a pas de verbe « as ». Un mot
            // en majuscule fait encore partie du nom : « Ighil Nait Khedda est une commune ».)
            return k < to && sureVerb(tokens[k]) && !/^\p{Lu}/u.test(tokens[k].text) && (agrees(tokens[k], "3s") || agrees(tokens[k], "3p")) ? k : -1;
        };
        // Mot qui, juste avant « est », en serait le sujet (« il est », « qui est », « ce qui est »).
        const SUBJECTISH = new Set(["je", "j'", "tu", "il", "elle", "on", "nous", "vous", "ils", "elles", "ce", "c'", "ça", "cela", "ceci", "qui", "que", "qu'", "tout", "rien", "personne", "chacun", "quelqu'un", "quiconque", "lequel", "laquelle", "celui", "celle", "où", "quoi", "quel", "quelle", "dont", "combien", "comment", "pourquoi", "quand"]);

        tokens.forEach((token, i) => {
            if (token.punct) {
                return;
            }
            const lower = token.lower;
            const prev = tokens[i - 1];
            const next = tokens[i + 1];

            // 1. « est » écrit pour « et ».
            // (Pas après un pronom complément : « il lui est arrivé » ; « Lui est moi… » en tête : pronom tonique.)
            // (« Est » en majuscule au milieu de la phrase : le point cardinal, « Jérusalem Est ».)
            if (lower === "est" && next && !next.punct && tight(i, i + 1) && !(token.text === "Est" && !opening(i)) && !(prev && ["c'", "n'", "qu'", "s'", "l'", "d'", "y", "en", "ne", "me", "m'", "te", "t'", "se", "lui", "leur", "le", "la", "les", "du", "de", "vers", "à", "au", "nord", "sud", "plein", "l'", "ç'"].includes(prev.lower) && !(prev.lower === "lui" && opening(i - 1)))) {
                estEt(i);
            }
            // 2. « et » écrit pour « est ».
            if (lower === "et" && prev) {
                etEst(i);
            }
            // 3. « s'était », « s'est » écrits pour « c'était », « c'est ».
            if (lower === "s'" && ["est", "était", "étaient"].includes(text(i + 1)) && tight(i, i + 1)) {
                setaitCetait(i);
            }
            // « ne c'est pas loupée » → ne s'est : « ce » ne suit jamais « ne » (on dit « ce n'est »).
            if (lower === "c'" && ["est", "était", "étaient"].includes(text(i + 1)) && prev && ["ne"].includes(prev.lower) && tight(i - 1, i)) {
                add(token, tokens[i + 1].end, `s'${tokens[i + 1].text}`, "Après « ne », ce n'est pas « c'est » (qui donnerait « ce n'est ») : c'est le verbe pronominal « s'est ».", "ne_cest");
            }
            // 3 bis. « Elle c'est beaucoup amusée », « la nourriture c'était avariée », « qu'on c'était bien trouvés »
            //    → s'est, s'était : après « c'est », l'attribut reste au masculin singulier (« c'est fini ») ; un
            //    participe au féminin ou au pluriel d'un verbe pronominal, même après des adverbes, veut « s'est ».
            //    Il faut un sujet juste avant (« C'est finie » en tête : c'est l'accord qui manque).
            if (lower === "c'" && ["est", "était"].includes(text(i + 1)) && prev && !prev.punct && tight(i, i + 1)) {
                cestSest(i);
            }
            // 4. « où » écrit pour « ou », et l'inverse.
            if (lower === "où" && next && !next.punct) {
                ouOu(i);
            }
            if (lower === "ou") {
                ouOuAccent(i);
            }
            // 5. « sans » écrit pour « s'en », et l'inverse.
            if (lower === "sans" && next && !next.punct && tight(i, i + 1)) {
                sansSen(i);
            }
            if (lower === "s'" && text(i + 1) === "en" && tight(i, i + 1) && word(i + 2) && tight(i + 1, i + 2)) {
                senSans(i);
            }
            // 6. « la » écrit pour « là », et l'inverse.
            if (lower === "la") {
                laLa(i);
            }
            if (lower === "là" && next && !next.punct && tight(i, i + 1)) {
                laArticle(i);
            }
            // 6 ter. « à » écrit pour « a ».
            if (lower === "à" && prev && next && !next.punct && tight(i - 1, i) && tight(i, i + 1)) {
                aVerbe(i);
            }
            // 7. « tous » écrit pour « tout ».
            if (lower === "tous" && next && !next.punct && tight(i, i + 1)) {
                tousTout(i);
            }
            // 8. « mes » écrit pour « mais », et l'inverse.
            if (lower === "mes" && next && !next.punct && tight(i, i + 1)) {
                mesMais(i);
            }
            if (lower === "mais" && next && !next.punct && tight(i, i + 1)) {
                maisMes(i);
            }
        });

        // Règle 3 bis : voir l'appel plus haut.
        function cestSest(i) {
            const prev = tokens[i - 1];
            const subject = ["il", "elle", "on", "ils", "elles", "qui", "tout", "rien", "personne", "chacun", "cela", "ça"].includes(prev.lower) || name(prev) || (noun(prev, null) && !has(prev, /:[VW]/))
                || (has(prev, /:A/) && noun(tokens[i - 2], null));
            if (!subject || ["que", "qu'", "ce"].includes(prev.lower)) {
                return;
            }
            let k = i + 2;
            const LOCUTIONS = [["tout", "à", "coup"], ["peu", "à", "peu"], ["un", "peu"], ["de", "nouveau"], ["à", "nouveau"], ["à", "peine"], ["tout", "de", "suite"]];
            for (let guard = 0; guard < 5; guard++) {
                const loc = LOCUTIONS.find((l) => l.every((w, n) => text(k + n) === w));
                if (loc) {
                    k += loc.length;
                } else if ((pureAdverb(tokens[k]) || ["pas", "plus", "jamais", "beaucoup", "bien", "déjà", "très", "si", "trop", "vite", "juste", "toujours", "encore", "même"].includes(text(k))) && !has(tokens[k], /:Q/)) {
                    k++;
                } else {
                    break;
                }
            }
            const part = tokens[k];
            if (!part || part.punct || !isParticiple(part) || !pronominalVerb(part) || has(part, /:Y/)) {
                return;
            }
            const agreed = morph(part).some((m) => /:Q/.test(m) && /:(?:f|p)/.test(m)) && !morph(part).some((m) => /:Q/.test(m) && /:m:s/.test(m));
            if (agreed) {
                add(tokens[i], tokens[i + 1].end, `s'${tokens[i + 1].text}`, MESSAGES.sest, "cest_sest");
            }
        }

        // Règle 4 : « où » à la place de « ou ». « où » ouvre une proposition (« la ville où il vit »), un
        // infinitif (« un endroit où dormir ») ou se suffit dans une question (« Tu vas où ? ») ; « ou »
        // relie deux éléments de même nature.
        function ouOu(i) {
            const prev = tokens[i - 1];
            const next = tokens[i + 1];
            const flag = (rule) => add(tokens[i], tokens[i].end, "ou", "« où » marque le lieu ou le moment ; pour relier deux choix (oui ou non, l'un ou l'autre), c'est « ou », sans accent.", rule);
            if (!prev) {
                // « Où bien tu es un génie, ou bien… » : en tête de texte.
                if (next.lower === "bien" && word(i + 2)) {
                    flag("ou_bien");
                }
                return;
            }
            // (« parce qu'où il n'y a plus de patrie… » : « où » ouvre la subordonnée de lieu.)
            if (["d'", "par", "jusqu'", "là", "la", "partout", "importe", "et", "ou", "que", "qu'"].includes(prev.lower)) {
                return;
            }
            const end = (k) => !tokens[k] || tokens[k].punct;
            // a. « où non », « où pas ? », « où pas encore », « où quoi ? », « où jamais », « où même… » : rien
            //    de cela n'ouvre une proposition. « Là où pas un chat ne passe » reste.
            if (next.lower === "non" || (["pas", "quoi", "rien", "jamais", "plus", "moins"].includes(next.lower) && (end(i + 2) || (next.lower === "pas" && text(i + 2) === "encore" && end(i + 3))))
                || (["toujours"].includes(next.lower) && text(i + 2) === "pas" && end(i + 3))) {
                flag("ou_non");
                return;
            }
            // b. Locutions : « un jour où l'autre », « l'un où l'autre », « tôt où tard », « peu où prou »,
            //    « à un moment où à un autre », « une raison où une autre », « maintenant où jamais ».
            const pair = `${prev.lower} ${next.lower}`;
            const following = tokens.slice(i + 1, i + 4).map((t) => t.lower).join(" ").replace(/' /g, "'");
            const other = /^(?:l'autre|un autre|une autre|à un autre|à une autre|d'une autre|d'un autre)\b/.test(following)
                && ["jour", "un", "une", "moment", "raison", "manière", "façon", "fois", "côté", "part", "sens", "autre"].includes(prev.lower);
            if (["tôt tard", "peu prou", "plus moins", "bon mal", "maintenant jamais"].includes(pair) || other) {
                flag("ou_locution");
                return;
            }
            // c. Deux questions coordonnées par l'inversion : « Sont-ils amis où sortent-ils ensemble ? »,
            //    « Est-ce que je rêve où suis-je éveillé ? ». Pas après un verbe de savoir (« Sais-tu où est-ce
            //    qu'il habite ? »).
            const s0 = sentenceStart(i);
            const before = tokens.slice(s0, i);
            // Verbe de savoir juste avant (adverbes et pronoms compléments sautés).
            let kv = i - 1;
            while (kv > s0 && (pureAdverb(tokens[kv]) || C12HO_OBJECTS.has(text(kv)) || ["pas", "plus", "jamais", "me", "m'", "nous", "vous"].includes(text(kv)))) {
                kv--;
            }
            const knowing = lemmas(tokens[kv]).some((l) => C12HO_KNOW.has(l));
            // (Le verbe de savoir ou de parole peut être plus loin : « Savez-vous par hasard où habite-t-elle ? »,
            // « Est-ce que vous pouvez me dire, où puis-je trouver Tom ? ».)
            const askingBefore = before.some((t) => lemmas(t).some((l) => C12HO_KNOW.has(l) || C12HO_SAY.has(l)));
            if ((inverted(next) || /^est-ce$/.test(next.lower)) && before.some((t) => inverted(t) || /^est-ce$/.test(t.lower)) && !knowing && !askingBefore) {
                flag("ou_question");
                return;
            }
            // « Où bien… » en tête de phrase : « Ou bien tu es un génie, ou bien… ».
            if (opening(i) && next.lower === "bien" && word(i + 2)) {
                flag("ou_bien");
                return;
            }
            // « si … où si … », « de … où de … » : deux subordonnées ou deux infinitifs en parallèle (« savoir si tu
            // es en vie où si tu es mort », « c'est d'avoir ce qu'on veut, où de vouloir ce qu'on a »).
            if (((next.lower === "si" || (next.lower === "s'" && ["il", "ils"].includes(text(i + 2)))) && before.some((t) => ["si", "s'"].includes(t.lower)))
                || (["de", "d'"].includes(next.lower) && has(tokens[i + 2], /:Y/) && !ALL_DETS.has(text(i + 2)) && before.some((t, n) => ["de", "d'"].includes(t.lower) && has(before[n + 1], /:Y/)))) {
                flag("ou_parallele");
                return;
            }
            // d. « où que » qui reprend un « que » de concession : « Que je dorme où que je sois réveillé »,
            //    « qu'il neige où qu'il fasse froid ». « Je te suivrai où que tu ailles » (sans « que » avant) reste.
            // (« Que Dieu fasse la lumière où qu'elles soient. » : « où que » + être ou aller puis la ponctuation, c'est
            // « partout où ».)
            let w = i + 2;
            while (w < i + 6 && (C11HO_CLITICS.has(text(w)) || C12HO_PERSON[text(w)] || ["il", "elle", "on"].includes(text(w)))) {
                w++;
            }
            const wherever = lemmas(tokens[w]).some((l) => ["être", "aller", "trouver", "vivre", "habiter"].includes(l)) && (!tokens[w + 1] || tokens[w + 1].punct);
            if (["que", "qu'"].includes(next.lower) && !prev.punct && !wherever && (["que", "qu'"].includes(text(s0)) || before.some((t, n) => ["que", "qu'"].includes(t.lower) && n > 0 && (before[n - 1].punct || before[n - 1].lower === "importe")))) {
                flag("ou_que");
                return;
            }
            // e. Deux infinitifs ou deux impératifs : « y aller où rester », « gagner où perdre », « Signez où
            //    tamponnez ». Pas après un verbe de savoir (« savoir où aller », « chercher où dormir »).
            let k = i + 1;
            while (k < i + 5 && (C12HO_OBJECTS.has(text(k)) || ["ne", "n'", "pas"].includes(text(k)))) {
                k++;
            }
            // (« être où ne pas être », « y aller où rester » ; l'infinitif d'avant peut aussi être un nom, « aller ».)
            if (has(tokens[k], /:Y/) && !has(tokens[k], /:[AQ]/) && has(prev, /:Y/) && !lemmas(prev).some((l) => C12HO_KNOW.has(l)) && (!has(prev, /:N/) || !ALL_DETS.has(text(i - 2)))) {
                flag("ou_infinitifs");
                return;
            }
            const imperativeHead = (t) => imperativePronoun(t) || (!!t && has(t, /:E/) && !has(t, /:[NAMDGQ]/) && !name(t));
            // (Après « ne », seulement si « ne » ouvre lui-même la proposition : « L'institution publique n'existe plus »
            // n'est pas un ordre.)
            const clauseHead = (n) => n === 0 || before[n - 1].punct || ["alors", "et"].includes(before[n - 1].lower);
            const imperativeBefore = before.some((t, n) => imperativePronoun(t) || (imperativeHead(t) && (clauseHead(n) || (["ne", "n'"].includes(before[n - 1].lower) && clauseHead(n - 1)))));
            if ((imperativeHead(next) && !has(next, /:V[^/]*:(Ip|Iq|K):3/)) && imperativeBefore && !lemmas(tokens[s0]).some((l) => C12HO_KNOW.has(l))) {
                flag("ou_imperatifs");
                return;
            }
            // Après un ordre, « où » + une proposition au futur ou au futur proche, sinon au présent d'un autre verbe
            // que vouloir, pouvoir, être… : la menace (« Dépêchez-vous, où vous manquerez le train », « Pousse-toi
            // où je tire », « Conduis prudemment où tu vas t'attirer des ennuis »). « Va où tu veux », « Reste où
            // tu es », « Mets-le où tu l'as trouvé », « Regarde où tu marches » restent.
            // (« où » sans antécédent : pas après un nom, « au cas où il pleuvrait », « la porte où… ».)
            // (Antécédent possible juste avant, virgule comprise : « quelque part, où nous ne serons pas dérangés ».)
            const ante = prev.text === "," ? tokens[i - 2] : prev;
            const antecedent = !!ante && !ante.punct && (((noun(ante, null) || has(ante, /:N/)) && !pureAdverb(ante) && !["pas", "plus", "jamais", "point"].includes(ante.lower)) || ["là", "ici", "ailleurs", "partout", "part"].includes(ante.lower));
            // (Un ordre de déplacement juste avant « où », même suivi du futur : « va où tu réussiras », « Allons où je
            // n'aurai que vous… » ; « où » y est la destination.)
            const destination = imperativeHead(prev) && lemmas(prev).some((l) => ["aller", "venir", "partir", "retourner", "revenir", "rentrer", "courir", "fuir", "entrer", "monter", "descendre", "passer", "suivre", "conduire", "mener", "emmener", "porter", "envoyer", "rester", "habiter", "vivre", "travailler", "dormir"].includes(l));
            if (C12HO_PERSON[next.lower] && imperativeBefore && !destination && !knowing && !antecedent && !before.some((t) => lemmas(t).some((l) => C12HO_KNOW.has(l) || C12HO_SAY.has(l))) && !before.some((t) => C12HO_PERSON[t.lower] && !["nous", "vous"].includes(t.lower))) {
                let v = i + 2;
                while (v < i + 6 && C11HO_CLITICS.has(text(v))) {
                    v++;
                }
                const verb = tokens[v];
                const vl = lemmas(verb);
                const future = headMorph(verb).some((m) => /:If/.test(m)) || (vl.includes("aller") && has(tokens[v + 1 + (C11HO_CLITICS.has(text(v + 1)) ? 1 : 0)], /:Y/));
                const placement = lemmas(tokens[s0]).concat(lemmas(before.find((t) => imperativeHead(t)))).some((l) => ["aller", "mettre", "remettre", "replacer", "reposer", "rapporter", "ramener", "poser", "ranger", "rester", "asseoir", "chercher", "regarder", "garer", "cacher", "placer", "laisser", "retourner", "revenir", "venir", "suivre", "emmener", "porter", "déposer", "installer", "courir", "fuir", "envoyer", "mener", "amener", "accrocher", "jeter", "lancer", "tourner", "entrer", "monter", "descendre", "dormir", "vivre", "habiter", "travailler", "garder", "trouver", "voir", "écrire", "signer", "noter", "marquer", "conduire", "partir"].includes(l));
                const free = vl.some((l) => ["vouloir", "pouvoir", "être", "trouver", "habiter", "vivre", "devoir", "falloir", "préférer", "aimer", "dire", "voir", "marcher", "aller", "mettre", "ranger", "poser", "garer", "cacher", "laisser", "savoir", "travailler", "dormir"].includes(l));
                // (Un passé composé, « où tu l'as trouvé », ne menace pas.)
                // (Au présent, après un adjectif, « où » est « là où » : « Sois vigilant où tu passes ».)
                if (hasFinite(verb) && !has(verb, /:Y/) && !(auxiliary(verb) && has(tokens[v + 1], /:Q/)) && ((future && !vl.some((l) => ["vouloir", "pouvoir"].includes(l))) || (!free && !placement && !has(prev, /:[AQ]/)))) {
                    flag("ou_menace");
                    return;
                }
            }
            // Deux adjectifs ou participes : « blessé où mort », « satisfait où mécontent ».
            const adjectiveWord = (t) => !!t && !t.punct && has(t, /:[AQ]/) && !has(t, /:[DGR]/) && !headMorph(t).some((m) => finite(m) && !/:Q/.test(m)) && (!noun(t, null) || has(t, /:[AQ]/));
            if (adjectiveWord(prev) && adjectiveWord(next) && !(noun(tokens[i + 2], null) && !sureVerb(tokens[i + 2])) && !ALL_DETS.has(text(i - 2))) {
                flag("ou_groupe");
                return;
            }
            // Deux compléments introduits par une préposition : « Sur place où à emporter ? », « à sa femme de ménage
            // où à son concierge », « en ligne où sur place ». Pas après un verbe (« Tu vas où à Paris ? »).
            const PP = ["à", "au", "aux", "en", "sur", "dans", "pour", "par", "chez", "avec", "sans", "sous", "vers", "de", "d'", "du", "des", "entre", "contre"];
            const ppBefore = PP.includes(next.lower) && (() => {
                for (let p = i - 1; p >= Math.max(s0, i - 7); p--) {
                    if (tokens[p].punct || verbHere(p) || has(tokens[p], /:Y/)) {
                        return false;
                    }
                    if (PP.includes(text(p)) && p < i - 1) {
                        return true;
                    }
                }
                return false;
            })();
            // f. Un groupe sans verbe jusqu'à la ponctuation : « du café où du lait, », « compétent où non »,
            //    « cinq où six mètres », « Russes où Allemands ? », « au poids où à la pièce ? ». La relative en
            //    « où » a toujours son verbe (« la ville où il vit », « où vivent les gens ») ; la question se
            //    suffit (« Tu vas où ? », « Tu vas où ce soir ? » : après un verbe, on ne dit rien).
            // (« Il est où ton garage ? », « C'est où ? » : « est » est aussi un nom pour le dictionnaire.)
            const verbBefore = (headMorph(prev).some((m) => finite(m) || /:Y/.test(m)) && !has(prev, /:[NAM]/) && !name(prev)) || auxiliary(prev);
            // (Après un verbe de savoir, la question indirecte : « Je ne sais pas où la chercher ». Un autre « où » avant :
            // relatives en série, « partout où la vengeance, où mon aveugle rage… ».)
            if (opening(i) || (C12HO_OU_FOLLOW.has(next.lower) && !ppBefore) || (prev.text !== "," && verbBefore) || isParticipleOnly(prev) || (has(prev, /:Q/) && !has(prev, /:G:O/)) || knowing || before.some((t) => t.lower === "où")) {
                return;
            }
            let stop = i + 1;
            while (stop < tokens.length && !tokens[stop].punct && !["qui", "que", "qu'", "dont", "où", "lequel", "laquelle", "lorsque", "quand", "si", "comme"].includes(text(stop))) {
                stop++;
            }
            // Que des mots connus (« où x = 3 » : on ne sait pas lire), aucun verbe ; un infinitif seulement après un
            // article ou une préposition (« à emporter »), pas après un pronom (« où la chercher »).
            // (Un verbe sans autre lecture compte, même sans sujet devant lui : « où vas tu ? », trait d'union oublié.)
            const plain = (t, k) => !verbHere(k) && !finiteOnly(t) && (morph(t).length > 0 || /^\d/.test(t.text) || name(t)) && (!has(t, /:Y/) || ((ALL_DETS.has(text(k - 1)) && has(t, /:N/)) || ["à", "de", "d'", "pour", "sans", "par"].includes(text(k - 1))));
            // (Le groupe finit sur une ponctuation : un fragment sans fin, « des endroits où la pleine franchise », se tait.)
            // (Une barre oblique coupe un vers ou une ligne, pas la proposition : « lieux charmants où sans cesse / l'encens… ».)
            if (stop === i + 1 || stop >= tokens.length || ["/", "|"].includes(tokens[stop].text) || !tokens.slice(i + 1, stop).every((t, n) => plain(t, i + 1 + n))) {
                return;
            }
            // Une incise peut suivre (« la ville où, l'été, les touristes… », « au temps où Énée, chef des Troyens, … ») :
            // si le groupe finit sur une virgule, il faut une énumération avant « où » (« du charbon, du pétrole où du
            // gaz, »), et jamais après un nom de lieu ou de moment.
            if (tokens[stop] && !strong(tokens[stop])) {
                let c = i - 1;
                while (c > s0 && i - c <= 6 && !tokens[c].punct && !verbHere(c)) {
                    c--;
                }
                const enumeration = tokens[c]?.text === "," && c < i - 1;
                if (C11HO_WHERE_NOUNS.has(prev.lower) || TIME_NOUNS.has(prev.lower) || ["temps", "époque", "période", "siècle", "cas", "mesure"].includes(prev.lower) || name(prev) || (tokens[stop].text !== ")" && !enumeration)) {
                    return;
                }
            }
            if (tokens[stop] && ["qui", "que", "qu'", "dont", "où", "lequel", "laquelle"].includes(text(stop))) {
                return;
            }
            // (« l'ordre où l'œil le lit » : pronom puis verbe, même si « lit » est aussi un nom ; « quoi, où et le
            // résultat » : « où » lui-même est énuméré.)
            if (["et", "ou"].includes(next.lower) || tokens.slice(i + 1, stop).some((t, n) => n > 0 && n <= 2 && ["le", "la", "les", "l'"].includes(t.lower) && noun(tokens[i + n], null) && hasFinite(tokens[i + 2 + n]))) {
                return;
            }
            flag("ou_groupe");
        }
        function isParticipleOnly(t) {
            return !!t && !t.punct && has(t, /:Q/) && !has(t, /:[NAG]/);
        }

        // Règle 4 bis : « ou » à la place de « où ».
        function ouOuAccent(i) {
            const prev = tokens[i - 1];
            const next = tokens[i + 1];
            // (Une virgule peut suivre : « C'est ou, l'Espérantie ? ».)
            if (!next || (next.punct && next.text !== ",")) {
                return;
            }
            const flag = (rule) => add(tokens[i], tokens[i].end, "où", MESSAGES.ou, rule);
            const s0 = sentenceStart(i);
            const sentence = tokens.slice(s0, sentenceEnd(i));
            const alone = !sentence.some((t) => t !== tokens[i] && ["ou", "où", "soit"].includes(t.lower));
            if (!alone) {
                return;
            }
            // Ce qui suit « ou » : une question à l'inversion (« habites-tu », « les ont-ils », « y a-t-il »,
            // « ta langue est-elle »).
            let k = i + 1;
            while (k < i + 4 && C11HO_CLITICS.has(text(k)) && text(k) !== "en") {
                k++;
            }
            const invertedNext = inverted(tokens[k]) || (text(i + 1) === "d'" && text(i + 2) === "autre" && inverted(tokens[i + 3]));
            // (« Ou ta langue est-elle parlée ? », « Ou tout le monde est-il parti ? » : sujet puis verbe inversé.)
            let g = i + 1;
            if (ALL_DETS.has(text(g)) || text(g) === "tout") {
                g++;
                while (g < i + 5 && word(g) && !inverted(tokens[g]) && (noun(tokens[g], null) || has(tokens[g], /:A/) || ALL_DETS.has(text(g)))) {
                    g++;
                }
            }
            const invertedLater = g > i + 1 && inverted(tokens[g]);
            // a. En tête de phrase (ou après une incise sans verbe : « Au fait, ou vis-tu ? », « Ma mère, ou es-tu
            //    passée ? »), devant une question à l'inversion. Pas après une autre question (« Viens-tu ? Ou
            //    restes-tu ? », alternative), ni après une proposition (« Tu viens, ou restes-tu ? »).
            const lastStrong = s0 > 0 ? tokens[s0 - 1].text : "";
            const head = opening(i) || (prev.text === "," && noVerb(s0, i - 1) && !tokens.slice(s0, i - 1).some((t) => inverted(t)));
            // (« Ou ne veux-tu pas ? » : la négation reprend une alternative, « ou bien ne veux-tu pas ? ».)
            if (head && lastStrong !== "?" && (invertedNext || invertedLater) && !/^est-ce$/.test(text(k)) && !["ne", "n'"].includes(text(i + 1))) {
                flag("ou_tete");
                return;
            }
            if (!prev || prev.punct) {
                return;
            }
            // b. Après un verbe de savoir ou de recherche, une question indirecte : « Tom ne se souvient plus ou
            //    il a mis sa clé », « Sais-tu ou c'est ? », « Veuillez trouver ou il est ». Pas une alternative entre
            //    deux propositions qui ont le même verbe (« je sais ou je ne sais pas »).
            let v = i - 1;
            while (v > s0 && ["pas", "plus", "jamais", "vraiment", "bien", "toujours", "trop", "très", "précisément", "exactement", "encore", "même", "guère", "point"].includes(text(v))) {
                v--;
            }
            const verbLemmas = lemmas(tokens[v]);
            const knowing = verbLemmas.some((l) => C12HO_KNOW.has(l)) && !has(tokens[v], /:[NA]/) && !ALL_DETS.has(text(v - 1));
            // La proposition qui suit : pronom sujet (ou « c' », « l'on ») et verbe, ou groupe nominal et verbe.
            let c = i + 1;
            if (["l'"].includes(text(c)) && text(c + 1) === "on") {
                c++;
            }
            let subject = null;
            if (C12HO_PERSON[text(c)] || ["c'", "ce", "chacun"].includes(text(c))) {
                subject = text(c);
                c++;
            } else if (ALL_DETS.has(text(c)) && noun(tokens[c + 1], null)) {
                subject = "groupe";
                c += 2;
                if (has(tokens[c], /:A/) && !sureVerb(tokens[c])) {
                    c++;
                }
            }
            while (subject && c < i + 8 && C11HO_CLITICS.has(text(c))) {
                c++;
            }
            // (Le pronom doit être le sujet du verbe : dans « Je vous écrirai ou vous téléphonerai », « vous » est complément.)
            const person = C12HO_PERSON[subject];
            const agreeing = !person || agrees(tokens[c], person);
            const clause = !!subject && word(c) && agreeing && (sureVerb(tokens[c]) || (hasFinite(tokens[c]) && !has(tokens[c], /:[NAY]/)) || (subject !== "groupe" && hasFinite(tokens[c])));
            const sameVerb = sentence.slice(i - s0 + 1).some((t) => lemmas(t).some((l) => verbLemmas.includes(l)));
            if (knowing && (clause || invertedNext) && !sameVerb && !imperativeClause(s0)) {
                flag("ou_savoir");
                return;
            }
            // c. Après un nom de lieu ou de moment précédé d'un déterminant, une proposition (pronom sujet et
            //    verbe) : « Il y a des jours ou je ne prends que… », « Je me souviens du temps ou j'étais
            //    écolier », « dans un pays ou elle est parlée ». Pas une alternative entre deux propositions au
            //    même sujet (« Je reste à la maison ou je vais au cinéma ») ni après un ordre ou une obligation.
            const placeNoun = C11HO_WHERE_NOUNS.has(prev.lower) || TIME_NOUNS.has(prev.lower) || ["temps", "mesure", "cas", "minute", "minutes", "hôtel", "hôtels", "pays", "monde", "période", "époque", "jours", "soirs", "matins", "moments", "nuits", "années"].includes(prev.lower);
            const determined = ALL_DETS.has(text(i - 2)) || (has(tokens[i - 2], /:A/) && ALL_DETS.has(text(i - 3)));
            if (placeNoun && determined && clause && subject !== "groupe") {
                const norm = (w) => (w === "j'" ? "je" : w);
                const firstSubject = sentence.slice(0, i - s0).find((t) => C12HO_PERSON[t.lower]);
                const sameSubject = !!firstSubject && norm(firstSubject.lower) === norm(subject);
                const strongTime = ["moment", "jour", "temps", "mesure", "cas", "instant", "époque", "période", "fois", "minute"].includes(prev.lower);
                if ((!sameSubject || strongTime) && !imperativeClause(s0) && !sentence.some((t) => /^(?:doi[st]|devons|devez|doivent|faut|fallait|faudra|faudrait|peut-être|sinon|probablement)$/.test(t.lower))
                    && tokens[sentenceEnd(i)]?.text !== "?") {
                    flag("ou_lieu");
                    return;
                }
            }
            // d. Nom de lieu + infinitif : « Je n'ai nulle part ou passer la nuit », « une place ou me garer ».
            let f = i + 1;
            while (f < i + 4 && C12HO_OBJECTS.has(text(f))) {
                f++;
            }
            // (Un infinitif plus haut dans la phrase peut être coordonné au second : « Je vais regarder la télé à la
            // maison ou faire autre chose ».)
            const infinitiveBefore = sentence.slice(0, i - s0).some((t) => has(t, /:Y/) && !has(t, /:[NAQ]/));
            if (infinitiveOnly(tokens[f]) && !infinitiveBefore && (["part", "place", "endroit", "endroits", "lieu", "coin", "chambre", "maison", "pièce", "adresse"].includes(prev.lower)) && (ALL_DETS.has(text(i - 2)) || ["nulle", "quelque"].includes(text(i - 2)))) {
                flag("ou_lieu");
                return;
            }
            // e. Question sans verbe après « ou » : « On va manger ou ce soir ? », « C'est ou, l'Espérantie ? ».
            if ((has(prev, /:Y/) && !has(prev, /:N/)) || (prev.lower === "est" && text(i - 2) === "c'")) {
                const follow = next.text === "," || (["ce"].includes(next.lower) && ["soir", "matin", "week-end"].includes(text(i + 2)) && tokens[i + 3]?.text === "?")
                    || (["demain", "aujourd'hui", "maintenant", "exactement", "ça", "cela", "donc"].includes(next.lower) && tokens[i + 2]?.text === "?");
                if (follow && tokens[sentenceEnd(i)]?.text === "?") {
                    flag("ou_question");
                }
            }
        }
        // Proposition à l'impératif en tête de phrase (« Sortez ou j'appelle… ») : « ou » y veut dire « sinon ».
        function imperativeClause(s0) {
            const t = tokens[s0];
            return !!t && (imperativePronoun(t) || (has(t, /:E/) && !has(t, /:[NAMDGQ]/) && !name(t)) || (["ne", "n'"].includes(t.lower) && has(tokens[s0 + 1], /:E/)));
        }

        // Règle 5 : « sans » à la place de « s'en » (« Tom sans alla », « Il faut sans aller »).
        function sansSen(i) {
            const prev = tokens[i - 1];
            const next = tokens[i + 1];
            const flag = (rule) => add(tokens[i], tokens[i].end, "s'en", MESSAGES.sen, rule);
            // a. « sans » devant un verbe conjugué, qui ne peut être que celui de « s'en » : « Tom sans alla »,
            //    « Quelque chose sans vient », « le client sans va », « sans est allé ». Pas « sans a priori ».
            const third = (t) => agrees(t, "3s") || agrees(t, "3p");
            // (Le verbe doit pouvoir se construire avec « s'en » : « un homme sans tète » (tête mal écrit) reste.)
            const pronominalForm = (t) => ETRE_FINITE.has(t.lower) || headMorph(t).some((m) => finite(m) && /[pqre]/.test((/:V\d_([^:/]{7})/.exec(m)?.[1] ?? "")[3] ?? ""));
            if ((sureVerb(next) && third(next) && pronominalForm(next) && !(next.lower === "a" && text(i + 2) === "priori")) || (inverted(next) && /-(?:t-)?(?:il|elle|on|ils|elles)$/i.test(next.text))) {
                flag("sans_verbe");
                return;
            }
            // b. « sans » + infinitif d'un verbe qui peut être pronominal, là où il faut l'infinitif lui-même :
            //    après « pour », « de », « à » (« pour sans aller », « de sans souvenir »), après « ne pas »
            //    (« de ne pas sans mêler »), après un verbe qui se construit avec l'infinitif seul (« Il faut sans
            //    aller », « elle veut sans assurer »). « partir sans payer », « Cela va sans dire », « J'aime sans
            //    compter », « Il faut sans attendre agir » (autre infinitif ensuite) restent.
            let k = i + 1;
            while (k < i + 3 && ["le", "la", "les", "l'", "y", "lui", "leur"].includes(text(k))) {
                k++;
            }
            const inf = tokens[k];
            // Seulement un verbe qui se construit vraiment avec « s'en » (s'en aller, s'en souvenir, s'en servir…) :
            // « sans imposer », « sans se plaindre » restent. Et pas devant son complément direct : « Vous pouvez aller
            // où vous voulez sans imposer votre choix aux autres ».
            const enVerb = !!inf && lemmas(inf).some((l) => C12HO_SEN_VERBS.has(l));
            const directObject = !!tokens[k + 1] && (ALL_DETS.has(text(k + 1)) || ["quelque", "quelques", "plusieurs", "chaque", "tout", "toute", "tous", "toutes"].includes(text(k + 1)));
            const pronominal = enVerb && !directObject && morph(inf).some((m) => /:Y/.test(m) && /[pqre]/.test((/:V\d_([^:/]{7})/.exec(m)?.[1] ?? "")[3] ?? ""));
            // (L'infinitif peut aussi être un nom, « aller », « souvenir » : après « sans », c'est le verbe.)
            if (!pronominal || !has(inf, /:Y/) || has(inf, /:[AQ]/) || !prev || prev.punct) {
                return;
            }
            const e = sentenceEnd(i);
            const otherInfinitive = tokens.slice(k + 1, e).some((t, n) => infinitiveOnly(t) && !["de", "d'", "à", "pour", "sans", "par"].includes(text(k + n)));
            let m = i - 1;
            while (m > 0 && ["pas", "plus", "jamais", "mieux", "bien", "vraiment", "toujours", "point", "guère", "donc"].includes(text(m))) {
                m--;
            }
            const modal = lemmas(tokens[m]).some((l) => ["vouloir", "pouvoir", "devoir", "falloir", "savoir", "laisser", "valoir", "oser", "sembler", "paraître"].includes(l))
                && !has(tokens[m], /:[NA]/) && !ALL_DETS.has(text(m - 1));
            const preposition = ["pour", "de", "d'", "à", "par"].includes(prev.lower);
            const negation = prev.lower === "pas" && ["ne", "n'"].includes(text(i - 2));
            if ((preposition || negation || modal) && !otherInfinitive) {
                flag("sans_infinitif");
            }
        }

        // Règle 5 bis : « s'en » à la place de « sans » : après « s'en » vient un verbe (s'en aller, il s'en
        // va, s'en étant…) ; devant un déterminant, un nom, un pronom tonique ou une préposition, c'est
        // « sans » (« s'en le consulter », « S'en tes conseils », « s'en fin », « s'en eux »).
        function senSans(i) {
            const after = tokens[i + 2];
            const prev = tokens[i - 1];
            const verbHead = after.lower.includes("-") && getMorph(after.lower.split("-")[0]).some((m) => /:V/.test(m));
            // (Un verbe mal accordé, « lui s'en veux », ou un participe pour l'infinitif, « s'en approché », reste un
            // verbe : la faute est ailleurs. « s'en plaques » : nom.)
            const verbal = headMorph(after).some((m) => (finite(m) && /:3[sp]/.test(m)) || /:[YP]/.test(m)) || verbHead || auxiliary(after)
                || (hasFinite(after) && !has(after, /:N/)) || (has(after, /:Q/) && !has(after, /:N/) && pronominalVerb(after));
            const message = "Devant un nom, un déterminant ou un pronom, c'est la préposition « sans » ; « s'en » (se + en) va avec un verbe (il s'en va).";
            if (verbal && prev && !prev.punct && !verbHead) {
                // « s'en » + verbe conjugué demande un sujet juste avant : après un autre verbe conjugué (« Vous me
                // critiquez s'en cesse », « Mary est s'en doute… »), c'est « sans » (« sans cesse », « sans doute »).
                if (!has(after, /:[YP]/) && !auxiliary(after) && has(after, /:N/) && sureVerb(prev) && !C12HO_PERSON[prev.lower] && !CLITICS.has(prev.lower)) {
                    add(tokens[i], tokens[i + 1].end, "sans", message, "sen_sans");
                    return;
                }
                // « s'en » + infinitif juste après un nom, sans verbe ni préposition qui l'appelle plus haut, c'est
                // « sans » (« Il a pris mon parapluie s'en demander », « avancer avec son temps s'en renier son
                // passé »). Après un verbe (« Il témoigne s'en vouloir aller », « je la vois s'en aller »), une
                // préposition, une négation (« ne plus guère s'en soucier ») : l'infinitif a sa place.
                if (has(after, /:Y/) && !has(after, /:P/)) {
                    const m = i - 1;
                    const window = tokens.slice(Math.max(sentenceStart(i), m - 6), m);
                    const governing = window.some((t) => ["pour", "de", "d'", "à", "par", "sans", "en", "afin", "ne", "n'", "pas", "plus", "jamais"].includes(t.lower)
                        || lemmas(t).some((l) => ["vouloir", "pouvoir", "devoir", "aller", "falloir", "savoir", "laisser", "faire", "voir", "entendre", "regarder", "sentir", "écouter", "envoyer", "emmener", "aider", "inviter", "obliger", "pousser", "forcer", "autoriser", "permettre", "sembler", "paraître", "oser", "venir", "partir", "finir"].includes(l)));
                    if (!governing && !opening(m) && noun(tokens[m], null) && !has(tokens[m], /:[VA]/) && !name(tokens[m])) {
                        add(tokens[i], tokens[i + 1].end, "sans", message, "sen_sans");
                    }
                }
                return;
            }
            if (verbal || C12HO_OBJECTS.has(after.lower) && !["le", "la", "les", "l'"].includes(after.lower)) {
                return;
            }
            // (« s'en le consulter » : un pronom complément avant l'infinitif, ordre impossible après « s'en ».)
            const known = morph(after).length > 0 || ALL_DETS.has(after.lower) || PREPOSITIONS.has(after.lower);
            if (known && !name(after)) {
                add(tokens[i], tokens[i + 1].end, "sans", message, "sen_sans");
            }
        }

        // Règle 6 : « la » à la place de « là ». L'article est suivi d'un nom ; le pronom, d'un verbe : devant
        // une ponctuation (« Je devrais être la. », « La, je dois… »), un déterminant (« Il y a la un arbre »,
        // « Est-ce la votre mère ? ») ou un adverbe (« Est-ce la réellement… »), c'est l'adverbe « là ».
        function laLa(i) {
            const prev = tokens[i - 1];
            const next = tokens[i + 1];
            const flag = (rule) => add(tokens[i], tokens[i].end, "là", MESSAGES.la, rule);
            // Note de musique (« en la », « le la »), « oh la la », mot cité (« le mot « la » »).
            if (prev && ["un", "le", "du", "au", "en", "ce", "mon", "ton", "son", "la", "oh", "ah", "tra", "fa", "sol", "mi", "ré", "do", "si", "ut", "l'", "-", "«", "\"", "“"].includes(prev.lower)) {
                return;
            }
            // (« Regarde la ! », « Prends la. » : le trait d'union manque peut-être, « regarde-la » ; on ne dit rien.)
            const imperativeBefore = prev && !prev.punct && has(prev, /:E/) && (opening(i - 1) || text(i - 2) === ",");
            // « La, la, la, je t'entends pas » : « la » répété, séparé par des virgules, est une onomatopée.
            const repeated = (prev?.text === "," && text(i - 2) === "la") || (next?.text === "," && text(i + 2) === "la");
            if (repeated) {
                return;
            }
            if ((next ? /^[.,;:!?)]$/.test(next.text) : !cutLine(line)) && !imperativeBefore) {
                // (« ici et la », « çà et la » sont aussi pris là.)
                if (prev && !/^[«"“]$/.test(prev.text)) {
                    flag("la_ponctuation");
                } else if (!prev && next?.text === ",") {
                    flag("la_ponctuation");
                }
                return;
            }
            if (!prev || prev.punct || !next) {
                return;
            }
            // Déterminant après « la » : jamais l'article ni le pronom. « la leur » (possessif), « à la une » restent ;
            // « la votre », « la notre » seulement devant un nom (« là votre problème » ; sinon « la vôtre » mal écrit).
            // (Pas « une » : « faire la une », « à la une ».)
            const det = next.text === next.lower && ["un", "des", "le", "les", "l'", "mon", "ma", "mes", "ton", "ta", "tes", "son", "sa", "ses", "nos", "vos", "ce", "cet", "cette", "ces", "quelques", "plusieurs", "notre", "votre"].includes(next.lower);
            // (« la votre est bonne » : « est » est un nom pour le dictionnaire, mais ici le verbe, et « la votre »
            // le pronom possessif sans accent.)
            if (det && !(["un", "une"].includes(next.lower) && PREPOSITIONS.has(prev.lower)) && (!["notre", "votre"].includes(next.lower) || (noun(tokens[i + 2], null) && !auxiliary(tokens[i + 2]) && !finiteOnly(tokens[i + 2]))) && !(["le", "les", "l'"].includes(next.lower) && has(tokens[i + 2], /:V/) && !has(tokens[i + 2], /:N/))) {
                flag("la_determinant");
                return;
            }
            // Adverbe après « la », sans adjectif ou nom ensuite (« la vraiment belle maison » reste).
            if (pureAdverb(next) && (/ment$/.test(next.lower) || ["aujourd'hui", "maintenant", "demain", "hier", "aussi", "encore", "toujours", "souvent", "déjà", "désormais", "ensuite", "enfin", "parfois"].includes(next.lower)) && tokens[i + 2] && (tokens[i + 2].punct || morph(tokens[i + 2]).length > 0) && !has(tokens[i + 2], /:[NAQ]/) && !pureAdverb(tokens[i + 2])) {
                flag("la_adverbe");
            }
        }

        // Règle 6 bis : « là » à la place de « la ». L'adverbe ne se place pas devant un nom féminin sans
        // déterminant (« Là plaie suinte », « Il ignore encore là vérité ») ni entre un pronom ou un verbe qui
        // attend l'infinitif et cet infinitif (« Vous devez là remplacer », « J'me là taperais »). « Il y a là
        // matière à… », « C'est là chose faite », « Reste là cinq minutes » restent.
        function laArticle(i) {
            const prev = tokens[i - 1];
            const next = tokens[i + 1];
            const feminineNoun = morph(next).some((m) => /:N/.test(m) && /:[fe]:[si]/.test(m)) && !has(next, /:[WGBDMA]/) && !hasFinite(next) && !has(next, /:[YQ]/) && !name(next)
                && !(has(next, /:A/) && !noun(tokens[i + 2], null) && !strong(tokens[i + 2]) && !hasFinite(tokens[i + 2]));
            const copula = prev && (ETRE_FINITE.has(prev.lower) || AVOIR_FORMS.has(prev.lower) || ["c'", "y", "de", "d'", "par", "ici", "et", "çà", "est-ce", "voilà", "voici"].includes(prev.lower) || /-(?:ce|il|elle)$/.test(prev.lower));
            // (« Alors là merci », « Et là silence » : après un adverbe ou un mot de liaison qui ouvre la phrase,
            // « là » est l'adverbe du moment.)
            const discourse = prev && !prev.punct && opening(i - 1) && (pureAdverb(prev) || COORDINATORS.has(prev.lower) || has(prev, /:[WJ]/));
            if (feminineNoun && !copula && !discourse && !(prev && prev.text === ",") && !["à", "au", "aux"].includes(text(i + 2))) {
                add(tokens[i], tokens[i].end, "la", "Devant un nom, c'est l'article « la », sans accent ; « là » est l'adverbe de lieu (il est là).", "la_article");
                return;
            }
            // Pronom complément devant l'infinitif ou le verbe : après « me », « je », un verbe qui appelle l'infinitif.
            const verbAfter = has(next, /:Y/) && !has(next, /:N/) || (finiteOnly(next) && prev && (C12HO_PERSON[prev.lower] || ["me", "m'", "te", "t'", "ne", "n'", "se", "s'", "nous", "vous"].includes(prev.lower)));
            const governing = prev && (["me", "m'", "te", "t'", "ne", "n'", "nous", "vous"].includes(prev.lower) || C12HO_PERSON[prev.lower]
                || lemmas(prev).some((l) => ["vouloir", "pouvoir", "devoir", "falloir", "savoir", "faire", "laisser", "oser"].includes(l)) && !has(prev, /:[NA]/));
            if (verbAfter && governing && !["où"].includes(text(i + 2))) {
                add(tokens[i], tokens[i].end, "la", "Devant un verbe, c'est le pronom « la » (je la vois) ; « là » est l'adverbe de lieu.", "la_pronom");
            }
        }

        // Règle 6 ter : « à » à la place de « a ». La préposition ne suit pas un pronom complément (« Elle lui à
        // fait un sourire », « Il n'y à jamais eu ») ; après un prénom sujet, devant un participe, un
        // déterminant indéfini ou un nom de locution (« Tom à dit », « Tom à une otite », « Marie à mal aux
        // dents »), dans une proposition sans autre verbe, c'est le verbe avoir. « Tom à la plage », « de
        // lui à moi », « Tout à 1 euro » restent.
        function aVerbe(i) {
            const prev = tokens[i - 1];
            const next = tokens[i + 1];
            const flag = (rule) => add(tokens[i], tokens[i].end, "a", MESSAGES.a, rule);
            // Pronom complément après son sujet (ou après « ne »).
            if (["lui", "leur", "nous", "vous", "y", "me", "m'", "te", "t'", "l'"].includes(prev.lower) && i >= 2) {
                const before = tokens[i - 2];
                const subject = ["n'", "ne", "il", "elle", "on", "ça", "cela", "qui", "tout", "rien", "personne"].includes(before.lower) || (name(before) && opening(i - 2)) || (noun(before, null) && ALL_DETS.has(text(i - 3)) && opening(i - 3));
                if (subject && !(prev.lower === "y" && ["il", "elle", "on"].includes(before.lower))) {
                    flag("a_pronom");
                }
                return;
            }
            // Prénom sujet en tête de proposition (après la ponctuation, « que », « si »), ou après un groupe
            // nominal qu'il précise (« Mon frère Jacques »).
            const s = sentenceStart(i);
            let h = i - 1;
            while (h > s && name(tokens[h - 1])) {
                h--;
            }
            const clauseOpen = (k) => opening(k) || ["que", "qu'", "si", "quand", "comme", "car", "mais", "et"].includes(text(k - 1));
            const nameSubject = name(prev) && (has(prev, /:M/) || !has(prev, /:[NV]/)) && (clauseOpen(h) || (ALL_DETS.has(text(h - 2)) && noun(tokens[h - 1], null) && clauseOpen(h - 2)));
            if (!nameSubject) {
                return;
            }
            let k = i + 1;
            while (k < i + 4 && pureAdverb(tokens[k]) && !has(tokens[k], /:Q/)) {
                k++;
            }
            const participle = has(tokens[k], /:Q/) && !has(tokens[k], /:[NA]/) || ["dit", "fait", "écrit", "pris", "mis", "eu", "été", "vu", "su", "dû", "pu", "voulu"].includes(text(k));
            const LOCUTION = ["raison", "tort", "faim", "soif", "peur", "besoin", "envie", "honte", "mal", "beaucoup", "plus", "moins", "trop", "tellement", "toujours", "déjà", "jamais", "souvent", "encore", "un", "une", "des", "deux", "trois", "quatre", "cinq", "six", "sept", "huit", "neuf", "dix", "onze", "douze", "treize", "quatorze", "quinze", "seize", "vingt", "trente", "quarante", "cinquante", "cent", "mauvaise", "mauvais", "bon", "bonne", "tout", "assez", "rendez-vous"];
            const lAir = next.lower === "l'" && ["air", "habitude", "intention", "impression", "âge", "occasion", "honneur"].includes(text(i + 2));
            // (« Tom à cinq heures » : une heure, la préposition.)
            const hour = /^(?:h|heures?|minutes?|h\d+)$/.test(text(i + 2));
            const object = (LOCUTION.includes(next.lower) && !hour) || lAir || (next.lower === "de" && ["la", "l'"].includes(text(i + 2)) && ["chance", "fièvre", "peine"].includes(text(i + 3)));
            const rest = sentenceEnd(i);
            let stop = i + 1;
            while (stop < rest && !["qui", "que", "qu'", "dont", "où", "si", "quand", "lorsque", "parce", "comme", "mais", "et"].includes(text(stop))) {
                stop++;
            }
            if ((participle && k > i) || (object && noVerb(i + 1, stop))) {
                flag("a_prenom");
            }
        }

        // Règle 7 : « tous » à la place de « tout ». « tous » est un déterminant pluriel (« tous les jours ») ou un
        // pronom qui reprend un pluriel (« ils ont tous le même âge ») : devant un déterminant singulier, sans
        // pluriel qu'il puisse reprendre, c'est « tout » (« tous le monde », « du tous », « tous ce que je demande »).
        function tousTout(i) {
            const prev = tokens[i - 1];
            const next = tokens[i + 1];
            const message = "Devant un nom au singulier (tout le monde, tout ce que…), c'est « tout » ; « tous » va avec un pluriel.";
            const fix = (form) => add(tokens[i], tokens[i].end, form, message, "tous_tout");
            if (prev?.lower === "du") {
                fix("tout");
                return;
            }
            const singular = ["le", "la", "l'", "ce", "cet", "cette", "mon", "ton", "son", "ma", "ta", "sa", "notre", "votre", "leur", "un", "une"].includes(next.lower);
            if (!singular || (["le", "la", "l'", "leur"].includes(next.lower) && has(tokens[i + 2], /:V/) && !has(tokens[i + 2], /:[NA]/))) {
                return;
            }
            // Le nom qui suit : singulier (« tous ce ciment »), ou « ce que / ce qui / ce dont ».
            const nounAfter = tokens[i + 2];
            const ceQue = next.lower === "ce" && ["que", "qu'", "qui", "dont"].includes(text(i + 2));
            if (!ceQue && !(nounAfter && (noun(nounAfter, "s") || has(nounAfter, /:A/)) && !(noun(nounAfter, "p") && !noun(nounAfter, "s")))) {
                return;
            }
            const feminine = ["la", "cette", "ma", "ta", "sa", "une"].includes(next.lower) || (["l'", "notre", "votre", "leur"].includes(next.lower) && nounGender(nounAfter.text) === "f");
            const form = feminine ? "toute" : "tout";
            // Place du déterminant : en tête de phrase, après « que », « comme »… : « tous » n'y reprend rien. Après
            // une virgule, il peut reprendre un pluriel (« ils avaient tous le même bagage, tous le dessein de
            // vaincre »). Après une préposition, « tous » est le plus souvent le pronom (« Nous offrons à tous la
            // possibilité de… », « pour tous une carte ») : seulement « tous le monde », « tous ce que… ».
            const s0 = sentenceStart(i);
            if (prev && PREPOSITIONS.has(prev.lower) && !(next.lower === "le" && text(i + 2) === "monde") && !ceQue) {
                return;
            }
            const determinerPlace = opening(i) || PREPOSITIONS.has(prev.lower) || ["que", "qu'", "comme", "et", "ou", "mais", "si"].includes(prev.lower);
            // Sinon, après un verbe : « tous » reprendrait un pluriel de la proposition (sujet, pronom complément).
            const pluralBefore = tokens.slice(s0, i).some((t) => ["nous", "vous", "ils", "elles", "les", "leur", "eux", "on"].includes(t.lower) || DET_PLUR.has(t.lower) || ["et"].includes(t.lower)
                || (word(tokens.indexOf(t)) && headMorph(t).some((m) => finite(m) && /:[123]p/.test(m)) && !headMorph(t).some((m) => finite(m) && /:[123]s/.test(m))) || (noun(t, "p") && !noun(t, "s")) || inverted(t) && /-(?:nous|vous|ils|elles)$/i.test(t.text));
            // « tous le monde » (sauf « vous ruinez tous le monde », où « tous » reprend « vous »), « tous le temps »
            // (sauf avoir, prendre… le temps : « ils ont tous le temps »).
            const world = next.lower === "le" && text(i + 2) === "monde";
            const timeIdiom = next.lower === "le" && text(i + 2) === "temps" && !tokens.slice(Math.max(s0, i - 3), i).some((t) => lemmas(t).some((l) => ["avoir", "prendre", "perdre", "passer", "trouver", "gagner", "laisser", "donner", "consacrer", "falloir"].includes(l)));
            if (determinerPlace || !pluralBefore || timeIdiom || (world && !tokens.slice(s0, i).some((t) => ["nous", "vous", "ils", "elles"].includes(t.lower)))) {
                fix(form);
            }
        }

        // Règle 8 : « mes » à la place de « mais ». Le déterminant « mes » annonce un nom (ou un adjectif) qui
        // peut être au pluriel : devant un adverbe, une préposition, un pronom, un autre déterminant, un verbe ou
        // un adjectif singulier sans nom, c'est « mais » (« Il est petit mes fort », « mes pas beaucoup »).
        // Devant un nom singulier (« mes ami »), c'est l'accord du nom qui manque : on n'en dit rien.
        function mesMais(i) {
            // (« mes plus belles photos » : l'adverbe de degré annonce un adjectif ; « mes plus maintenant » non.)
            let k = i + 1;
            while (k < i + 4 && C11HO_DEGREE.has(text(k)) && !["tout", "toute", "tous", "toutes"].includes(text(k)) && word(k + 1) && (has(tokens[k + 1], /:[AW]/) || C11HO_DEGREE.has(text(k + 1)))) {
                k++;
            }
            const x = tokens[k];
            // (Fragment qui commence par « mes » en minuscule ; « mes dès. » : une préposition ne finit pas un groupe,
            // c'est le nom mal écrit, « dés ».)
            if (!x || x.punct || /^\p{Lu}/u.test(x.text) || (i === 0 && tokens[i].text === "mes") || (PREPOSITIONS.has(x.lower) && (!tokens[k + 1] || tokens[k + 1].punct))) {
                return;
            }
            const prev = tokens[i - 1];
            const y = tokens[k + 1];
            const flag = () => {
                if (add(tokens[i], tokens[i].end, "mais", MESSAGES.mes, "mes_mais")) {
                    // Les accords que « mes » faisait demander au mot suivant (« mes fort » → forts) se taisent.
                    for (let n = outils.currentResults.length - 1; n >= 0; n--) {
                        const r = outils.currentResults[n];
                        if (r.start >= tokens[i + 1].start && r.start <= x.start && /_(pluriel_nom|accord_\w+|adjectif_verbal|attribut\w*)$/.test(r.rule)) {
                            outils.currentResults.splice(n, 1);
                        }
                    }
                }
            };
            // Déterminant après « mes » (« mes une fois », « Mes ma pauvre ») : jamais.
            if (ALL_DETS.has(x.lower) && k === i + 1) {
                flag();
                return;
            }
            // « mes pas » : le nom (« mes pas résonnent », « mes pas lourds ») ou la négation (« mes pas
            // beaucoup », « mes pas sa sœur »).
            if (x.lower === "pas" && k === i + 1) {
                if (y && !y.punct && (pureAdverb(y) || ALL_DETS.has(y.lower) || name(y) || (has(y, /:A/) && !has(y, /:N/) && !morph(y).some((m) => /:A/.test(m) && /:[pi]/.test(m))))) {
                    flag();
                }
                return;
            }
            const plural = morph(x).some((m) => /:[NAQB]/.test(m) && /:[pi]/.test(m)) || /^\d/.test(x.text) || isAcronym(x) || has(x, /:B/) || ["quelques", "deux", "trois", "quatre", "cinq", "six", "sept", "huit", "neuf", "dix", "cent", "mille", "propres", "seuls", "seules", "autres", "nombreux", "nombreuses", "différents", "différentes", "chers", "chères"].includes(x.lower);
            if (plural || morph(x).length === 0 && !name(x)) {
                return;
            }
            // Entre deux adjectifs (« Il est petit mes fort ») : la conjonction, même si l'adjectif est aussi un nom.
            if (k === i + 1 && prev && !prev.punct && has(prev, /:[AQ]/) && !ALL_DETS.has(text(i - 2)) && has(x, /:A/) && !noun(y, null)) {
                flag();
                return;
            }
            // Un verbe aux seules 1re ou 2e personnes, sans le pronom sujet qui irait avec lui dans la phrase : c'est un
            // nom mal écrit (« Sami n'a pas suivi mes conseilles »), pas un verbe après « mais ».
            const verbPersons = headMorph(x).filter(finite).map((m) => (/:([123][sp])/.exec(m) || [])[1]).filter(Boolean);
            const SUBJECT_OF = { "1s": ["je", "j'"], "2s": ["tu"], "1p": ["nous"], "2p": ["vous"] };
            const sentence = tokens.slice(sentenceStart(i), sentenceEnd(i));
            // (Un impératif n'a pas de sujet : « Évolue avec ton temps, mes reviens de temps en temps » reste.)
            if (verbPersons.length > 0 && verbPersons.every((p) => SUBJECT_OF[p]) && !has(x, /:E/) && !verbPersons.some((p) => sentence.some((t) => SUBJECT_OF[p].includes(t.lower)))) {
                return;
            }
            const nounReading = has(x, /:N/) && !["personne", "rien"].includes(x.lower);
            const adjectiveAlone = has(x, /:A/) && !has(x, /:N/) && !noun(y, null);
            const notNoun = !has(x, /:[NA]/) || adjectiveAlone || (["personne", "rien"].includes(x.lower) && ["ne", "n'"].includes(text(k + 1)));
            if (!nounReading && notNoun) {
                flag();
            }
        }

        // Règle 8 bis : « mais » à la place de « mes ». La conjonction ne précède pas un nom pluriel sans
        // déterminant là où il en faut un : après une préposition (« de mais deux »), après un verbe qui attend
        // son complément (« Je fais mais valises »), ou devant le verbe dont il est le sujet (« Mais yeux ne
        // voient que toi », « Constamment, mais parents m'ont inculqué… »).
        function maisMes(i) {
            const prev = tokens[i - 1];
            let k = i + 1;
            // (Pas d'adverbe : « mais très indifférents avec celles… », deux attributs coordonnés.)
            while (k < i + 4 && (has(tokens[k], /:A/) && /:p/.test(morph(tokens[k]).join()) && !has(tokens[k], /:N/) || ["deux", "trois", "quatre", "cinq"].includes(text(k)))) {
                k++;
            }
            const x = tokens[k];
            // (Un verbe aux seules 1re et 2e personnes ne compte pas : « valises » de valiser.)
            const pluralNoun = !!x && !x.punct && morph(x).some((m) => /:N/.test(m) && /:[pi]/.test(m)) && !morph(x).some((m) => /:N/.test(m) && /:s/.test(m)) && !has(x, /:[WGM]/)
                && !headMorph(x).some((m) => /:Y/.test(m) || (finite(m) && /:3[sp]/.test(m))) && !(has(x, /:A/) && !has(x, /:N/));
            if (!pluralNoun && !(k > i + 1 && (!x || x.punct) && ["deux", "trois", "quatre", "cinq"].includes(text(k - 1)))) {
                return;
            }
            const fix = () => add(tokens[i], tokens[i].end, "mes", MESSAGES.mesDet, "mais_mes");
            const afterPreposition = prev && (PREPOSITIONS.has(prev.lower) && !["comme", "en"].includes(prev.lower) || ["à", "de", "d'", "en"].includes(prev.lower));
            // Un déterminant ou un nombre déjà là (« mais certaines étapes », « mais deux chaises ») : le groupe
            // nominal n'a pas besoin de « mes » ; seulement après une préposition (« de mais deux »).
            if (tokens.slice(i + 1, k).some((t) => has(t, /:G:D/) || ["deux", "trois", "quatre", "cinq"].includes(t.lower)) && !(afterPreposition && tokens.slice(i + 1, k).every((t) => ["deux", "trois", "quatre", "cinq"].includes(t.lower)))) {
                return;
            }
            if (afterPreposition) {
                fix();
                return;
            }
            if (prev && !prev.punct && (sureVerb(prev) || (has(prev, /:[QY]/) && !has(prev, /:[NA]/)) || inverted(prev) || imperativePronoun(prev)) && !ETRE_FINITE.has(prev.lower)) {
                fix();
                return;
            }
            // Sujet sans déterminant : le nom pluriel est suivi de son verbe.
            let v = k + 1;
            while (v < k + 4 && C11HO_CLITICS.has(text(v))) {
                v++;
            }
            if (pluralNoun && word(v) && agrees(tokens[v], "3p") && !agrees(tokens[v], "3s") && (sureVerb(tokens[v]) || !has(tokens[v], /:[NA]/))) {
                fix();
            }
        }

        // Règle 1 : « est » à la place de « et ».
        function estEt(i) {
            const prev = tokens[i - 1];
            const next = tokens[i + 1];
            const message = "Ici, « est » (verbe être) ne peut pas tenir : c'est la conjonction « et », qui relie deux éléments.";
            const flag = (rule) => add(tokens[i], tokens[i].end, "et", message, rule);
            // a. En tête de phrase, « Est » devant ce qui ne peut pas suivre le verbe être inversé : « Est voilà ! »,
            //    « Est si nous rentrions ? », « Est maintenant qu'est-ce qu'elle va faire ? », « Est toi, qui as-tu
            //    choisi ? ». En tête, « Est » est souvent le verbe, sujet rejeté plus loin (« Est artiste l'ouvrier
            //    qui… », « Est un homme riche celui qui… », « Est puni quiconque… »), ou « Est-ce que » mal écrit
            //    (« Est que tu es tombé ? ») : seulement devant un mot qui ouvre une proposition ou s'en détache.
            //    Il faut la majuscule (« C.V. est » : abréviation).
            if (opening(i) && tokens[i].text === "Est") {
                const subjectAfter = (k) => C12HO_PERSON[text(k)] || ALL_DETS.has(text(k)) || ["t'", "s'", "on", "ce", "c'", "ça", "tout"].includes(text(k)) || name(tokens[k]);
                const opener = ["voilà", "voici", "maintenant", "puis", "alors", "ensuite", "pourtant", "pourquoi", "comment", "sinon", "lorsque", "lorsqu'", "quand", "toi", "moi", "lui", "eux"].includes(next.lower)
                    || (next.lower === "si" && subjectAfter(i + 2)) || (next.lower === "qui" && tokens[sentenceEnd(i)]?.text === "?");
                if ((opener && (word(i + 2) || tokens[i + 2]?.text === ",")) || ["voilà", "voici"].includes(next.lower)) {
                    flag("est_et_tete");
                    return;
                }
            }
            // « est » point cardinal, nom ou adjectif après un nom de lieu ou d'orientation, devant « de », un nom
            // propre ou la ponctuation : « la côte est des États-Unis », « la rive est du fleuve », « l'Europe de
            // l'est. » ; ce n'est ni le verbe ni « et ».
            const cardinal = (k) => tokens[k]?.lower === "est" && C12HO_ORIENTATION.has(text(k - 1)) && (!tokens[k + 1] || tokens[k + 1].punct || ["de", "d'", "des", "du"].includes(text(k + 1)) || name(tokens[k + 1]));
            if (cardinal(i)) {
                return;
            }
            // Après un pronom sujet (« telle qu'elle est lui semble… »), « est » est son verbe.
            if (prev && SUBJECTISH.has(prev.lower)) {
                return;
            }
            // b. « est » suivi d'un pronom sujet et de son verbe : « J'ai mangé est je suis repu ». Pas après
            //    un interrogatif (« Où est il allé ? », trait d'union oublié).
            //    (Pas « il », « elle », « on » : « est il » est souvent l'inversion sans trait d'union.)
            if (C12HO_PERSON[next.lower] && !["il", "elle", "on"].includes(next.lower) && !(prev && ["où", "comment", "quand", "pourquoi", "combien", "quel", "quelle", "quels", "quelles", "que", "qu'", "qui", "d'où", "lequel", "laquelle"].includes(prev.lower))) {
                let k = i + 2;
                while (k < i + 5 && C11HO_CLITICS.has(text(k)) && tight(k - 1, k)) {
                    k++;
                }
                if (tight(k - 1, k) && agrees(tokens[k], C12HO_PERSON[next.lower]) && !has(tokens[k], /:Y/) && (sureVerb(tokens[k]) || !has(tokens[k], /:[NA]/))) {
                    flag("est_et_sujet");
                    return;
                }
            }
            // c. « est » + « ne » + verbe conjugué : « Tom a peur de l'eau est n'aime pas nager ».
            //    « c'est n'importe quoi » reste.
            if (["ne", "n'"].includes(next.lower) && text(i + 2) !== "importe") {
                let k = i + 2;
                while (k < i + 5 && C12HO_OBJECTS.has(text(k))) {
                    k++;
                }
                if (hasFinite(tokens[k]) && !has(tokens[k], /:Y/) && !has(tokens[k], /:[NA]/)) {
                    flag("est_et_ne");
                    return;
                }
            }
            // d. « est » + pronom complément + verbe : « Il ferme la porte est la verrouille », « est lui
            //    donna ». Le verbe n'a pas d'autre lecture (« est la porte » : nom).
            //    « le », « la », « les », « l' » sont aussi des déterminants, devant un nom rare que le dictionnaire ne
            //    connaît que comme verbe (« la femelle est la fauconne ») : il faut alors que la proposition ait déjà
            //    son sujet et son verbe (« Il ferme la porte est la verrouille »).
            const article = ["le", "la", "les", "l'"].includes(next.lower) && (() => {
                const b = clauseBoundary(i);
                return !((b < 0 || tokens[b].punct || COORDINATORS.has(tokens[b].lower)) && subjectVerb(b + 1, i) >= 0);
            })();
            if (C12HO_OBJECTS.has(next.lower) && !article) {
                let k = i + 2;
                while (k < i + 5 && C12HO_OBJECTS.has(text(k))) {
                    k++;
                }
                if (tight(k - 1, k) && sureVerb(tokens[k])) {
                    flag("est_et_pronom");
                    return;
                }
            }
            // e. « est » + verbe qui ne peut pas suivre « être » : 3e personne du pluriel (« est absorbent »),
            //    passé simple en -a (« est demanda »), impératif avec son pronom (« est colle-le »). Les
            //    formes qui sonnent comme le participe (« il est partit ») relèvent de la conjugaison.
            // (« est sont », « est ont » : c'est plutôt le second mot qui est fautif, « est son nom ».)
            if ((finiteOnly(next) && !auxiliary(next) && ((agrees(next, "3p") && !agrees(next, "3s")) || (/a$/.test(next.lower) && headMorph(next).some((m) => /:Is:3s/.test(m))))) || imperativePronoun(next)) {
                flag("est_et_verbe");
                return;
            }
            // f. Sujets coordonnés : « Tom est moi sommes amis », « Ziri est Rima manquent d'intimité »,
            //    « toi est ton amie êtes » : après « est », un pronom tonique, un prénom ou un groupe
            //    nominal, puis un verbe au pluriel qui ne peut pas s'accorder avec « est ».
            if (prev && !prev.punct && (C12HO_STRESSED.has(prev.lower) || name(prev) || noun(prev, null)) && !SUBJECTISH.has(prev.lower)) {
                let k = i + 1;
                if (C12HO_STRESSED.has(text(k)) || (name(tokens[k]) && !has(tokens[k], /:V/))) {
                    k++;
                } else if (DET_SING.has(text(k)) && noun(tokens[k + 1], null)) {
                    k += 2;
                } else {
                    k = -1;
                }
                if (k > 0) {
                    while (k < i + 6 && C11HO_CLITICS.has(text(k)) && text(k) !== "en") {
                        k++;
                    }
                    const plural = (t) => ["1p", "2p", "3p"].some((p) => agrees(t, p)) && !agrees(t, "3s");
                    // (Après un pronom tonique, un nom ne peut pas venir : « moi partons » est le verbe.)
                    if (word(k) && plural(tokens[k]) && (sureVerb(tokens[k]) || C12HO_STRESSED.has(text(i + 1))) && !inverted(tokens[k])) {
                        flag("est_et_sujets");
                        return;
                    }
                }
            }
            // g. « est » + pronom tonique + ponctuation, sans sujet possible : « Je ne prends pas d'entrée, est
            //    toi ? », « pourquoi l'oiseau vole est moi pas ? ».
            if (["moi", "toi"].includes(next.lower) && (prev?.text === "," || hasFinite(prev)) && (!tokens[i + 2] || tokens[i + 2].punct || ["pas", "non", "aussi", "non plus"].includes(text(i + 2)))) {
                if (prev.text === "," || (hasFinite(prev) && !SUBJECTISH.has(text(i - 2)) && !auxiliary(prev))) {
                    flag("est_et_tonique");
                    return;
                }
            }
            // (« est est » : c'est le premier qui est en trop ou fautif, pas le second.)
            if (!prev || (prev.punct && prev.text !== ",") || SUBJECTISH.has(prev.lower) || CLITICS.has(prev.lower) || prev.lower === "est") {
                return;
            }
            // h. La proposition a déjà son sujet et son verbe : « Il vend du sucre est du sel », « Le ciel
            //    nocturne est magnifique est imposant », « Tom lut la lettre est la jeta au feu ». Seulement
            //    dans une proposition ouverte par la ponctuation ou un mot de liaison (« Ce que je dis est
            //    vrai », « Celui qui a gagné est… » restent), et pas après un verbe de parole ou d'opinion,
            //    après lequel « que » se tait parfois (« je trouve ce film est nul »).
            let b = clauseBoundary(i);
            // Verbe de parole ou d'opinion suivi d'un début de groupe nominal (« je trouve ce film… ») : la
            // suite peut être une autre proposition. « Tom sait parler français », « il dit à Paul » non.
            const sayVerb = (v) => {
                let m = v;
                if (auxiliary(tokens[v])) {
                    m = v + 1;
                    while (m < i && pureAdverb(tokens[m])) {
                        m++;
                    }
                    if (!has(tokens[m], /:Q/)) {
                        m = v;
                    }
                }
                const after = tokens[m + 1];
                return lemmas(tokens[m]).some((l) => C12HO_SAY.has(l)) && !!after && (ALL_DETS.has(after.lower) || name(after) || C12HO_PERSON[after.lower] || ["ce", "ça", "cela", "tout", "quelqu'un", "quelqu'", "quelqu", "personne", "chacun", "rien", "nul", "aucun", "aucune"].includes(after.lower));
            };
            const usable = (v) => {
                // Le verbe trouvé est lui-même un « est » entre deux mots de même nature (« en noir est blanc du
                // cahier… est indémodable », « des enclos est des abris est cruciale ») : c'est peut-être lui
                // qui est fautif ; on ne dit rien du second.
                const parallel = tokens[v].lower === "est" && ((has(tokens[v - 1], /:A/) && has(tokens[v + 1], /:A/) && !ALL_DETS.has(text(v + 1)))
                    || (ALL_DETS.has(text(v - 2)) && text(v - 2) === text(v + 1)) || (DET_PLUR.has(text(v - 2)) && DET_PLUR.has(text(v + 1))));
                // « a » douteux, qui est peut-être la préposition (« a propos des objets… est ») : il faut derrière
                // lui ce qui suit le verbe avoir (déterminant, participe, nom de locution).
                const doubtfulA = tokens[v].lower === "a" && !(["un", "une", "des", "du"].includes(text(v + 1)) || has(tokens[v + 1], /:Q/) || pureAdverb(tokens[v + 1]) || ["raison", "tort", "faim", "soif", "peur", "besoin", "envie", "honte", "mal", "été", "lieu", "un", "une", "deux", "trois", "beaucoup", "plus", "rien", "tout", "toujours"].includes(text(v + 1)));
                // Une faute déjà signalée entre le verbe et « est » (« espérer mes la vérité est… ») : la proposition est mal lue.
                const flagged = outils.currentResults.some((r) => r.start >= tokens[v].start && r.start < tokens[i].start);
                // (« Ça y est la fête est finie » : « ça y est » est une locution, pas le verbe d'une proposition.)
                const locution = tokens[v].lower === "est" && text(v - 1) === "y" && ["ça", "ca", "cela"].includes(text(v - 2));
                // (« Est-ce Tiboulamin est un village ? » : la question a perdu son « que », le second verbe est le bon.)
                const question = /^est-ce$/.test(tokens[v].lower);
                // Un mot qui ouvre une nouvelle proposition sans ponctuation, entre le verbe et « est » : « tu ne t'en
                // sortirais pas tellement la liste est longue », « Notre langue est mauvaise par contre la vôtre est
                // bonne », « Je veux parler à quiconque est ici ».
                const opener = tokens.slice(v + 1, i).some((t, n) => ["tellement", "tant", "quiconque", "cependant", "pourtant", "toutefois", "néanmoins", "sinon"].includes(t.lower)
                    || (t.lower === "contre" && text(v + n) === "par") || (t.lower === "revanche" && text(v + n) === "en"));
                // (« La rive est du fleuve est inondée » : le premier « est » est le point cardinal, pas un verbe.)
                return v < i - 1 && !parallel && !doubtfulA && !flagged && !locution && !question && !opener && !cardinal(v) && !tokens.slice(v + 1, i).some((t) => t.lower === "est") && !sayVerb(v);
            };
            // (Un pronom démonstratif en tête, « celle don il est question est… », appelle une relative, même mal écrite.)
            // (Un mot de liaison dans une relative ou une subordonnée, « l'erreur à laquelle l'homme et des peuples
            // entiers peuvent succomber est… » : il relie deux sujets de la relative, « est » est le verbe principal.)
            const nested = b >= 0 && COORDINATORS.has(tokens[b].lower) && (() => {
                const b2 = clauseBoundary(b);
                return b2 >= 0 && !tokens[b2].punct && !COORDINATORS.has(tokens[b2].lower);
            })();
            if ((b < 0 || tokens[b].punct || COORDINATORS.has(tokens[b].lower)) && !nested && !["celui", "celle", "ceux", "celles"].includes(text(b + 1)) && !(text(b + 1) === "ce" && !noun(tokens[b + 2], null))) {
                let v = subjectVerb(b + 1, i);
                // Après « et », « donc »… sans sujet (« il quitta donc le travail est partit », « Il mange et
                // boit du vin est du coca ») : le sujet est avant le mot de liaison.
                // « donc », « alors » adverbes juste après le verbe ; « et », « ou », « mais » devant un second
                // verbe sans sujet. « Il pleut et pourtant le ciel est bleu » (nouveau sujet) reste.
                if (v < 0 && b > 0 && COORDINATORS.has(tokens[b].lower)
                    && ((["donc", "alors", "puis", "ensuite"].includes(text(b)) && sureVerb(tokens[b - 1])) || (["et", "ou", "mais", "puis"].includes(text(b)) && sureVerb(tokens[b + 1]) && !ETRE_FINITE.has(text(b + 1)) && i - b > 2))) {
                    const b2 = clauseBoundary(b);
                    if (b2 < 0 || tokens[b2].punct) {
                        v = subjectVerb(b2 + 1, b);
                    }
                }
                if (v >= 0 && usable(v)) {
                    flag("est_et_proposition");
                    return;
                }
                // i. Proposition à l'impératif en tête de phrase : « Prends ce texte est colle-le », « Lavez les
                //    assiettes est essuyez-les », « Mélangez le riz est la sauce ». Pas après un verbe qui annonce une
                //    autre proposition (« Regarde, … ») ; pas un verbe qui n'ouvre pas la phrase (« Celui qui marmonne,
                //    zézaye ou bégaye est… ») ; pas de nom propre ni de mot inconnu entre les deux, qui ferait du tout
                //    un titre ou un nom (« Occupons Wall Street est en train… », « Aie wassif est une commune »).
                let s = b + 1;
                if (["ne", "n'"].includes(text(s))) {
                    s++;
                    while (s < i && C12HO_OBJECTS.has(text(s))) {
                        s++;
                    }
                }
                const head = tokens[s];
                const imperative = head && s < i && (imperativePronoun(head) || (has(head, /:E/) && !has(head, /:[NAMDGQ]/) && !name(head)))
                    && !lemmas(head).some((l) => C12HO_SAY.has(l) || ["regarder", "écouter", "imaginer"].includes(l));
                if (imperative && (b < 0 || strong(tokens[b]) || /^[«"“(—–]$/.test(tokens[b].text)) && !tokens.slice(s + 1, i).some((t) => (C12HO_PERSON[t.lower] && !["nous", "vous"].includes(t.lower)) || t.lower === "est" || /^\p{Lu}/u.test(t.text) || (!t.punct && morph(t).length === 0 && !imperativePronoun(t)))) {
                    flag("est_et_imperatif");
                    return;
                }
            }
            // j. Juste après une virgule, quand la proposition d'avant est complète, sans subordonnée qui pourrait
            //    être le sujet (« Je n'ai pas de vélo, est encore moins de voiture », « Tout est relatif, est cela
            //    seul est absolu ») ; ou, dans une énumération, après un nom seul (« Il parle anglais, français
            //    est grec »). « Mon frère, qui vit à Paris, est venu », « Le fait qu'il parte, est… » restent.
            //    (Pas devant un déterminant : « douce est sa récompense », « …, est un livre dont… » : attribut ou sujet inversé ;
            //    ni, juste après la virgule, devant un participe ou un adjectif : « Il a glissé, est tombé » partage le sujet.)
            if (!ALL_DETS.has(next.lower) && ((prev.text === "," && !has(next, /:[QA]/)) || (b >= 0 && tokens[b].text === "," && i - b <= 2 && !ALL_DETS.has(text(b + 1)) && !name(tokens[b + 1]) && has(tokens[b + 1], /:[NA]/) && !hasFinite(tokens[b + 1])))) {
                const comma = prev.text === "," ? i - 1 : b;
                const s0 = sentenceStart(i);
                const before = tokens.slice(s0, comma);
                const v = subjectVerb(s0, comma);
                // Une seule virgule depuis le début de la phrase, et pas d'incise de parole : le sujet peut être avant
                // une incise ou une énumération (« L'homme, s'il n'est pas le plus grand, est… », « Cette fleur, me
                // hasardai-je à lui dire, est… », « Écoute, me dit-il, ta femme, ma sœur, est en sûreté »).
                const single = !before.some((t, n) => t.text === "," || inverted(t) || (t.lower === "s'" && ["il", "ils"].includes(text(s0 + n + 1))));
                if (v >= 0 && !cardinal(v) && single && !outils.currentResults.some((r) => r.start >= tokens[s0].start && r.start < tokens[i].start) && !before.some((t, n) => n > 0 && (CLAUSE_OPENERS.has(t.lower) && !COORDINATORS.has(t.lower)) || t.text === "«") && !CLAUSE_OPENERS.has(tokens[s0].lower) && !sayVerb(v)
                    && (prev.text !== "," || !next.punct)) {
                    flag("est_et_virgule");
                    return;
                }
            }
            // k. « est que » qui reprend une subordonnée complète : « si la bourse ne s'effondrait pas est que je
            //    pouvais… », « Je veux que tu viennes est que tu restes ». « Ce que je veux est que… » (relatif) reste.
            if (["que", "qu'"].includes(next.lower) && b >= 0 && ["que", "qu'", "si", "quand", "lorsque", "lorsqu'", "puisque", "puisqu'"].includes(tokens[b].lower)) {
                const conj = !["que", "qu'"].includes(tokens[b].lower) || (b > 0 && (sureVerb(tokens[b - 1]) || ["parce", "pour", "afin", "bien", "avant", "après", "sans"].includes(text(b - 1))));
                const v = subjectVerb(b + 1, i);
                if (conj && v >= 0 && v < i - 1 && !outils.currentResults.some((r) => r.start > tokens[b].start && r.start < tokens[i].start)) {
                    flag("est_et_que");
                    return;
                }
            }
        }

        // Règle 2 : « et » à la place de « est ».
        function etEst(i) {
            const prev = tokens[i - 1];
            const next = tokens[i + 1];
            // (« deux heures et demie », « un an et demi » : jamais « est ».)
            if (!next || next.punct || !tight(i - 1, i) || !tight(i, i + 1) || ["demi", "demie"].includes(next.lower)) {
                return;
            }
            const flag = (rule, fix = "est") => add(tokens[i], tokens[i].end, fix, MESSAGES.est, rule);
            // a. Après un pronom élidé, seul un verbe peut venir : « n'et » → n'est, « c'et », « l'et », « s'et ».
            if (["n'", "c'", "ç'", "s'", "l'", "m'", "t'"].includes(prev.lower)) {
                let s = i - 2;
                while (s >= 0 && C11HO_CLITICS.has(text(s))) {
                    s--;
                }
                const subject = text(s);
                if (prev.lower === "n'" && ["je", "j'", "nous", "vous", "ils", "elles"].includes(subject)) {
                    return;
                }
                flag("et_est_pronom", prev.lower === "n'" && subject === "tu" ? "es" : "est");
                return;
            }
            // b. Pronom sujet + pronom complément + « et » : « Je pense qu'il nous et impossible de… ».
            if (["nous", "vous", "lui", "leur", "y", "en"].includes(prev.lower) && ["il", "elle", "on", "ce", "ça", "cela"].includes(text(i - 2))) {
                flag("et_est_pronom");
                return;
            }
            // c. Question : « Quel et le degré… ? », « Qui et le fondateur… ? », « À quelle heure et notre
            //    rendez-vous ? ». « Où et quand ? », « Quel homme et quelle femme ! » restent.
            const q = [i - 1, i - 2, i - 3, i - 4].find((k) => k >= 0 && ["quel", "quelle", "quels", "quelles"].includes(text(k)));
            const between = q === undefined ? [] : tokens.slice(q + 1, i);
            if (q !== undefined && between.every((t) => !t.punct && (noun(t, null) || ["de", "d'"].includes(t.lower))) && ALL_DETS.has(next.lower) && !["quel", "quelle"].includes(next.lower)
                && noVerb(i + 1, sentenceEnd(i))) {
                flag("et_est_question");
                return;
            }
            if (["qui", "où", "quand", "comment"].includes(prev.lower) && opening(i - 1) && ["le", "la", "l'", "les", "mon", "ma", "ton", "ta", "son", "sa", "notre", "votre", "leur", "ce", "cet", "cette"].includes(next.lower) && noVerb(i + 1, sentenceEnd(i))) {
                flag("et_est_question");
                return;
            }
            // d. Phrase (ou proposition après « que », « si », « comme ») sans verbe : un sujet, « et », puis
            //    ce qui ne se coordonne pas à un groupe nominal : un adjectif (« La porte de notre maison et
            //    rouge »), un adverbe (« Tom et toujours très agressif »), une préposition (« Le printemps et
            //    dans l'air »), un groupe nominal attribut (« L'Everest et la plus haute montagne du monde »,
            //    « Paris et un piège à touristes »). « Le vieil homme et la mer », « Du pain et du vin »,
            //    « simple et heureuse » restent.
            let s = i - 1;
            while (s >= 0 && !/^[.!?…;:«»"“”()]$/.test(tokens[s].text) && !["que", "qu'", "si", "comme", "quand", "lorsque", "lorsqu'", "puisque", "puisqu'", "point", "voilà", "voici"].includes(tokens[s].lower)) {
                s--;
            }
            s++;
            const e = sentenceEnd(i);
            if (s >= i || tokens.slice(s, i).some((t) => t.punct || ["et", "ou", "ni"].includes(t.lower)) || !noVerb(s, i)) {
                return;
            }
            // Le sujet : pronom seul, prénom(s), groupe nominal défini (déterminant en tête) ou infinitif.
            const first = tokens[s];
            const pronoun = s === i - 1 && ["il", "elle", "on", "tout", "ceci", "cela", "ça"].includes(first.lower);
            const names = tokens.slice(s, i).every((t) => name(t) || isAcronym(t)) && i - s <= 3;
            // Groupe nominal : le mot juste avant « et » en est le noyau (un nom, un prénom), pas un adjectif
            // épithète (« une vie simple et heureuse ») : il suit un déterminant, « de », ou n'est qu'un nom.
            const head = (noun(prev, null) || name(prev) || (has(prev, /:N/) && ALL_DETS.has(text(i - 2))))
                && (!has(prev, /:[AV]/) || name(prev) || ALL_DETS.has(text(i - 2)) || ["de", "d'", "du", "des", "en"].includes(text(i - 2)) || (has(prev, /:Y/) && !has(prev, /:A/)));
            // (Un sujet au pluriel, « Les sept heures et demie… », appellerait « sont » : seulement le singulier.)
            const group = (DET_SING.has(first.lower) || first.lower === "l'") && i - s >= 2 && head && !["demi", "demie"].includes(next.lower);
            // (L'infinitif sujet ouvre la phrase ou suit « que » : « Je trouve que regarder la télé et… ».)
            const infinitive = infinitiveOnly(first) && (s === sentenceStart(i) || ["que", "qu'"].includes(text(s - 1)));
            if (!(pronoun || names || group || infinitive)) {
                return;
            }
            // Après « comme », seulement le pronom de l'exclamation (« Comme elle et belle ! ») : « jolie comme
            // un cœur et sage » est une comparaison. Après « que », il faut la conjonction (après un verbe),
            // pas la comparaison (« plus grand que Paul et… »).
            const opener = text(s - 1);
            // (« nous ne verrons qu'une partie de la vérité et sous des angles différents » : « ne … que », pas la conjonction.)
            if ((opener === "comme" && !pronoun) || (["que", "qu'"].includes(opener) && s >= 2 && ((!hasFinite(tokens[s - 2]) && !has(tokens[s - 2], /:Q/) && !/est-ce$/.test(text(s - 2))) || tokens.slice(Math.max(0, s - 5), s - 1).some((t) => ["aussi", "plus", "moins", "autant", "tel", "telle", "même", "ne", "n'"].includes(t.lower))))) {
                return;
            }
            // La suite jusqu'au point : pas de verbe avant une relative ou une comparaison.
            let stop = i + 1;
            while (stop < e && !["qui", "que", "qu'", "dont", "où", "lequel", "laquelle"].includes(text(stop))) {
                stop++;
            }
            if (!noVerb(i + 1, stop)) {
                return;
            }
            // Adjectif ou participe, sans nom après lui.
            const adjective = (k) => word(k) && has(tokens[k], /:[AQ]/) && !ALL_DETS.has(text(k)) && !name(tokens[k]) && !has(tokens[k], /:[DGR]/) && !(noun(tokens[k], null) && noun(tokens[k + 1], null));
            const prepositional = (k) => {
                const p = text(k);
                if (["dans", "sur", "sous", "chez"].includes(p)) {
                    return word(k + 1) && (ALL_DETS.has(text(k + 1)) || name(tokens[k + 1]) || C12HO_STRESSED.has(text(k + 1)) || text(k + 1) === "elle");
                }
                if (p === "en") {
                    // « en vente », « en excellente condition » ; pas « en particulier », « en plus ».
                    let n = k + 1;
                    while (n < k + 3 && has(tokens[n], /:A/) && noun(tokens[n + 1], null)) {
                        n++;
                    }
                    return word(k + 1) && noun(tokens[n], null) && !ALL_DETS.has(text(k + 1)) && !C12HO_EN_LOCUTIONS.has(text(k + 1));
                }
                if (["de", "d'"].includes(p)) {
                    return C12HO_DE_ATTRIBUTES.has(text(k + 1)) && !(text(k + 1) === "nouveau" && !adjective(k + 2));
                }
                if (p === "à") {
                    return ["nouveau", "demi", "jour", "l'heure", "l'abri", "l'aise", "court", "bout", "point", "peine", "vendre", "louer", "prendre", "faire", "refaire"].includes(text(k + 1));
                }
                return false;
            };
            // (Adjectif suivi d'une préposition, d'un adverbe puis de la fin : « John et disponible maintenant ? ».)
            // (Un mot qui est aussi un nom du même genre et du même nombre que le nom d'avant peut lui être coordonné,
            // le déterminant valant pour les deux : « Mon seigneur et maître. » ; il ne compte comme attribut qu'avec
            // un complément, « Tom et porteur du virus ». « La porte et rouge » : « rouge » est épicène.)
            const sameNoun = (k) => morph(tokens[k]).some((m) => /:N/.test(m) && morph(prev).some((p) => /:N/.test(p) && ["m:s", "f:s", "m:p", "f:p"].some((g) => m.includes(`:${g}`) && p.includes(`:${g}`))));
            // (« que » après l'adjectif : la comparaison, « plus grand que… » ; sans adverbe de comparaison, c'est un
            // relatif dont l'antécédent est le groupe entier, « cet échec et mat que je t'ai offert ».)
            const comparative = (k) => ["plus", "moins", "aussi", "autant", "si", "tellement", "tant"].includes(text(k - 1));
            const endsAdjective = (k) => adjective(k) && ((!sameNoun(k) && (!tokens[k + 1] || tokens[k + 1].punct)) || ["de", "d'", "du", "des", "à", "pour", "comme", "en", "avec", "dans", "sur", "chez", "par", "envers", "aux", "au"].includes(text(k + 1))
                || (["que", "qu'"].includes(text(k + 1)) && comparative(k))
                || (pureAdverb(tokens[k + 1]) && (!tokens[k + 2] || strong(tokens[k + 2]))));
            // (Deux adjectifs coordonnés : « un endroit frais et sec », « jolie comme un cœur et sage ».)
            const adjectiveBefore = has(prev, /:A/);
            // (« une maison en pierre et couverte de lierre », « la bibliothèque embarquée dans l'exe et écrite au
            // lancement » : la suite qualifie le nom comme le complément ou le participe d'avant.)
            const paired = (["un", "une"].includes(first.lower) && text(i - 2) === "en") || (has(next, /:Q/) && tokens.slice(s + 2, i).some((t, n) => has(t, /:Q/) && !ALL_DETS.has(text(s + 1 + n))));
            if (endsAdjective(i + 1) && !adjectiveBefore && !paired) {
                flag("et_est_attribut");
                return;
            }
            // Adverbes (« toujours très », « beaucoup plus », « déjà si ») puis un adjectif, une préposition, ou la
            // fin après un adverbe de lieu ou de manière (« Le livre en espéranto et bien. », « Tout et déjà si
            // loin. »). « Le chat et puis le chien », « et pas gentil » restent.
            if (pureAdverb(next) || C11HO_DEGREE.has(next.lower)) {
                let k = i + 1;
                while (k < i + 5 && (pureAdverb(tokens[k]) || C11HO_DEGREE.has(text(k))) && !adjective(k)) {
                    k++;
                }
                const lastAdverb = text(k - 1);
                const final = (!tokens[k] || strong(tokens[k]) || text(k) === "que" || text(k) === "qu'") && ["bien", "mal", "loin", "près", "là", "ici", "ailleurs", "partout", "dehors", "dedans", "ensemble", "pareil", "debout", "ainsi", "parfait", "tard", "tôt"].includes(lastAdverb);
                if (!["pas", "non", "puis", "ensuite", "surtout", "notamment"].includes(next.lower) && ((!adjectiveBefore && (endsAdjective(k) || adjective(k) && !noun(tokens[k + 1], null))) || prepositional(k) || final)) {
                    flag("et_est_attribut");
                    return;
                }
            }
            if (prepositional(i + 1)) {
                flag("et_est_attribut");
                return;
            }
            // Groupe nominal attribut : superlatif ou « l'un des » ; avec un sujet défini, un prénom ou un
            // infinitif, aussi un groupe au singulier qui a un complément (« Pierre et le mari de Marie »).
            if (DET_SING.has(next.lower) || ["l'", "un", "une"].includes(next.lower)) {
                const superlative = C12HO_SUPERLATIVE.has(text(i + 2)) || (["un", "une"].includes(text(i + 2)) && ["des", "de", "d'"].includes(text(i + 3)))
                    || (["un", "une"].includes(next.lower) && ["des", "de", "d'"].includes(text(i + 2)) && noun(tokens[i + 3], "p"))
                    || tokens.slice(i + 2, Math.min(stop, i + 6)).some((t, n) => C12HO_SUPERLATIVE.has(t.lower) && ["le", "la", "les", "l'"].includes(text(i + 1 + n)));
                let k = i + 2;
                while (k < stop && has(tokens[k], /:A/) && (!noun(tokens[k], null) || noun(tokens[k + 1], null))) {
                    k++;
                }
                const complement = noun(tokens[k], "s") && (["qui", "que", "qu'", "dont"].includes(text(k + 1)) || (k + 1 < stop && word(k + 1)
                    && (has(tokens[k + 1], /:A/) || ["de", "d'", "du", "des", "à", "au", "aux", "en", "contre", "pour", "dans", "sur"].includes(text(k + 1)) || (pureAdverb(tokens[k + 1]) && has(tokens[k + 2], /:A/)))));
                // Deux groupes coordonnés se lisent aussi bien, même longs (« Le pain et un verre de vin », « Paul et
                // une amie de Marie ») : seulement le superlatif. Un infinitif ou « ceci », « cela » ne se coordonnent
                // pas à un groupe nominal : alors tout groupe qui a un adjectif ou un complément (« Courir et un bon
                // exercice », « Ceci et un quiz qui… »).
                const longGroup = (complement || k > i + 2) && ((infinitive && ["un", "une"].includes(next.lower)) || (pronoun && ["ceci", "cela", "tout"].includes(first.lower)));
                // (Deux épithètes coordonnées devant leur nom : « La première et la plus simple émotion que… est ».)
                // (« un seul script et un seul passage », « dans l'objet et la première phrase, ce que… » : deux noms qui
                // se répondent, ou deux compléments de la même préposition.)
                const mirrored = tokens.slice(s, i).some((t) => t.lower === text(i + 2)) || (group && ["dans", "sur", "sous", "par", "pour", "avec", "sans", "entre"].includes(text(i - 2 - (ALL_DETS.has(text(i - 2)) ? 1 : 0))));
                if ((superlative || longGroup) && !mirrored && !(adjectiveBefore && !name(prev))) {
                    flag("et_est_attribut");
                }
            }
        }

        // Règle 3 : « s'était » / « s'est » sans sujet possible → « c'était » / « c'est ».
        // Là où aucun sujet n'a de place : en tête de phrase, après une conjonction de subordination (« si »,
        // « comme », « que » après un verbe), après un adverbe qui ouvre la phrase (« Hier s'était… »). Le
        // sujet d'un verbe pronominal peut être loin, au-delà d'une incise, d'une énumération ou d'une
        // proposition coordonnée (« Le directeur, furieux, s'était levé », « Il a essayé mais s'était
        // trompé ») : après une virgule ou un mot de liaison, seulement si la phrase n'a aucun participe.
        function setaitCetait(i) {
            const prev = tokens[i - 1];
            const verb = tokens[i + 1];
            const fix = `c'${verb.text}`;
            const message = "Un verbe pronominal a un sujet devant lui (il s'était trompé) ; ici, il n'y en a pas : c'est « c'est », « c'était » (= cela est, cela était).";
            // Ce qui suit, après les adverbes (« s'était bien passé », « s'est vite levé ») : un participe rend
            // « s'était » possible.
            let k = i + 2;
            while (k < i + 6 && (pureAdverb(tokens[k]) || ["pas", "plus", "jamais", "point", "guère", "tout", "même", "bien", "mal", "vite", "déjà", "toujours", "encore", "très", "beaucoup", "juste"].includes(text(k))) && !has(tokens[k], /:Q/)) {
                k++;
            }
            const following = tokens[k];
            const participle = !!following && !following.punct && has(following, /:Q/);
            // Rien qui puisse suivre un verbe pronominal : ponctuation, déterminant, pronom tonique, infinitif
            // (« Voyager, s'est découvrir »), adjectif qui n'est pas un participe.
            const notPronominal = !participle && (!following || following.punct || ALL_DETS.has(following.lower) || ["moi", "toi", "lui", "elle", "nous", "vous", "eux", "elles", "ça", "cela", "ceci", "ce", "ici", "là", "hier", "que", "qu'", "comme", "pour", "quoi", "ainsi", "dommage", "mieux", "pire"].includes(following.lower)
                || infinitiveOnly(following) || /^\d/.test(following.text) || (has(following, /:A/) && !has(following, /:[QV]/)));
            // Participe suivi d'un groupe nominal : le sujet peut être inversé (« Quand s'est terminée la
            // guerre », « Hier s'était tenue la réunion ») ; sinon, sans sujet, c'est « c'était fini ».
            let a = k + 1;
            while (a < k + 3 && pureAdverb(tokens[a])) {
                a++;
            }
            const invertedSubject = participle && (ALL_DETS.has(text(a)) || name(tokens[a]) || C12HO_PERSON[text(a)]);
            // (« S'est abstenue : Mme Roche. » : sujet rejeté après deux-points, dans un procès-verbal.)
            if (opening(i) && /^S/.test(tokens[i].text) && !(participle && tokens[k + 1]?.text === ":")) {
                add(tokens[i], verb.end, fix, message, "cetait");
                return;
            }
            if (!prev || (prev.punct && prev.text !== ",") || invertedSubject) {
                return;
            }
            // Conjonction de subordination, qui demande un sujet après elle (« car » nom après un déterminant :
            // « Le car s'est précipité » ; « si » note de musique, de même).
            const conjunction = ["si", "comme", "quand", "lorsque", "lorsqu'", "puisque", "puisqu'", "quoique", "car"].includes(prev.lower) && !ALL_DETS.has(text(i - 2));
            let noSubject = conjunction;
            if (!noSubject && ["que", "qu'"].includes(prev.lower)) {
                const before = tokens[i - 2];
                // « que » conjonction : après un verbe, « parce », « bien »… ; après « ce » ou un nom, c'est un
                // relatif, qui admet le sujet inversé (« ce que s'était promis Paul ») : il faut alors que rien de
                // pronominal ne suive.
                noSubject = !!before && !before.punct && (has(before, /:V/) || /est-ce$/.test(before.lower) || ["parce", "bien", "alors", "sûr", "sûre", "certain", "certaine", "vrai", "dommage", "pendant", "après", "avant", "fait", "tellement", "si", "aussi", "plus", "moins", "tel", "telle", "puisque", "car", "certainement", "peut-être", "heureusement"].includes(before.lower)) && !noun(before, null) && before.lower !== "ce";
                if (!noSubject && notPronominal && (before?.lower === "ce" || noun(before, null))) {
                    noSubject = true;
                }
            }
            if (!noSubject && pureAdverb(prev) && opening(i - 1) && !["ainsi", "aussi", "alors", "puis", "ensuite", "enfin", "là"].includes(prev.lower)) {
                noSubject = true;
            }
            // Après une virgule ou un mot de liaison, le sujet peut être plus haut, au-delà d'une incise, d'une
            // énumération ou d'une proposition coordonnée (« Le stage, malgré tout, s'est bien passé », « Il a
            // crié et s'est de nouveau enfui »). Or un verbe pronominal à un temps composé a toujours son
            // participe : on ne parle que si la suite de la phrase n'en a aucun, que rien de verbal ne suit, et
            // qu'aucun mot n'y est inconnu (« Le problème, s'est que personne ne répond », « Bref, s'était une
            // super fête »). Un infinitif juste après est un participe mal écrit (« Mon fils, qui vivait chez
            // nous, s'est installer »), sauf si la phrase s'ouvre sur un infinitif seul (« Voyager, s'est
            // découvrir le monde »).
            if (!noSubject && verb.lower !== "étaient" && (prev.text === "," || ["mais", "et", "ou", "donc", "puis"].includes(prev.lower)) && following && !following.punct) {
                // Le participe est cherché jusqu'à la fin de la phrase (« s'est à nouveau, et pour de bon, retiré ») ;
                // un verbe, jusqu'à la fin de la proposition ou au premier mot qui en ouvre une autre.
                const end = sentenceEnd(i);
                let r = i + 2;
                while (r < end && !tokens[r].punct && !["que", "qu'", "qui", "dont", "où", "comme", "quand", "si", "lorsque", "lorsqu'"].includes(text(r))) {
                    r++;
                }
                const participleLater = tokens.slice(i + 2, end).some((t) => !t.punct && (has(t, /:Q/) || morph(t).length === 0));
                const verbLater = tokens.slice(i + 2, r).some((t, n) => verbHere(i + 2 + n));
                const topicInfinitive = prev.text === "," && i - 2 === sentenceStart(i) && infinitiveOnly(tokens[i - 2]);
                const verbal = has(following, /:V/) && !(topicInfinitive && infinitiveOnly(following));
                noSubject = !participleLater && !verbLater && !verbal;
            }
            if (noSubject) {
                add(tokens[i], verb.end, fix, message, "cetait");
            }
        }
    }

    // --- Campagne 13 (24/12/2026) : homophones dans leur proposition, malgré les fautes voisines ---
    // Les règles d'avant lisent souvent la phrase entière : une virgule, un second verbe plus loin ou une
    // autre faute à côté suffisait à les faire taire (« Le robinet de la cuisine et cassé, mais le
    // propriétaire ne répond pas »). Ici, tout se décide dans la proposition : de la ponctuation ou du mot de
    // liaison qui l'ouvre jusqu'à ceux qui la ferment.
    // Mots de liaison qui ouvrent une proposition avec son propre sujet.
    // Mots lus au plus de part et d'autre : au-delà, ce n'est plus une proposition (et un texte piégé reste rapide).
    const C13HO_REACH = 40;
    const C13HO_OPENERS = new Set(["mais", "donc", "car", "que", "qu'", "si", "quand", "lorsque", "lorsqu'", "puisque", "puisqu'", "comme", "et", "alors", "puis", "sinon", "parce", "où"]);

    // Adverbes qui se glissent entre l'auxiliaire et le participe ou l'attribut.
    const C13HO_ADVERBS = new Set(["toujours", "déjà", "encore", "très", "trop", "bien", "mal", "vraiment", "aussi", "donc", "enfin", "maintenant", "presque", "tout", "assez", "plutôt", "jamais", "souvent", "beaucoup", "même", "tellement", "désormais", "bientôt", "pas", "plus", "rien", "tous", "toutes", "vite", "aussitôt"]);

    // Ce qui ouvre une incise entre le sujet et son verbe (« La directrice, d'après sa secrétaire, … »).
    const C13HO_INCISE = new Set(["d'", "selon", "malgré", "après", "avec", "sans", "comme", "lui", "elle", "eux", "elles", "hélas", "pourtant", "cependant", "heureusement", "malheureusement", "bien", "dans", "à", "en", "depuis", "pendant", "par", "pour", "qui", "dit-on", "paraît-il", "finalement", "évidemment", "apparemment", "semble-t-il", "quant", "aussi", "enfin", "m'", "nous", "vous"]);

    // Déterminants d'un groupe nominal défini, qui peut être sujet.
    const C13HO_DEFINITE = new Set(["le", "la", "l'", "ce", "cet", "cette", "mon", "ton", "son", "ma", "ta", "sa", "notre", "votre", "leur"]);

    // Adjectifs d'état qui sont aussi des noms (« un complet », « le vide ») : après « et », on lit l'adjectif.
    const C13HO_STATES = /^(?:absente?|malade|(?:in)?compl(?:et|ète)|prête?|claire?|présente?|contente?|disponible|introuvable|allergique|asthmatique|lourde?|légère?|rapide|publi(?:c|que)|inconnue?|vide|pleine?|froide?|chaude?|calme|gratuite?|libre|faux|fausse|vraie?|morte?|sale|neuf|neuve|grave|humide|sec|sèche|urgente?|payante?|fixe|dure?|noire?|blanche?|rouge|verte?|grise?|obligatoire|muette?|sourde?|seule?|triste|fragile|électrique|identique|parfaite?)$/;

    // Noms d'objets qu'un complément en « à » précise (« boîte à outils », « tasse à café »).
    const C13HO_A_COMPOUNDS = new Set(["tasse", "tasses", "verre", "verres", "cuillère", "cuillères", "brosse", "brosses", "machine", "machines", "salle", "salles", "sac", "sacs", "moulin", "fer", "four", "pinceau", "planche", "planches", "stylo", "stylos", "boîte", "boîtes", "caisse", "caisses", "trousse", "couteau", "couteaux", "chambre", "chambres", "moteur", "moteurs", "bateau", "bateaux", "poêle", "pince", "pinces", "scie", "local", "aire", "panier", "paniers", "corbeille", "pot", "pots", "plat", "plats", "terrain", "vernis", "rouge", "fard", "crème", "pistolet", "clé", "clés", "vis", "roue", "roues", "patin", "patins", "arme", "armes", "canne", "cannes", "coffre", "maillot", "papier", "pâte", "ver", "vers", "lampe", "réchaud", "cage"]);

    // Noms qui font avec « à la » une locution, jamais un complément de « avoir » (« une cuisson à la vapeur »).
    const C13HO_A_LA = new Set(["vapeur", "retraite", "mode", "bourre", "rescousse", "traîne", "demande", "dérive", "une", "louche", "hâte", "légère", "légere", "ronde", "volée", "place", "fois", "suite"]);

    // Locutions en « à » (« à cause de », « à gauche ») ; « a » n'y est jamais le verbe, sauf après son pronom.
    const C13HO_A_LOCUTIONS = new Set(["cause", "partir", "travers", "propos", "nouveau", "côté", "gauche", "droite", "domicile", "peine", "moitié", "condition", "défaut", "l'instant", "l'avance", "l'aide", "proximité", "volonté", "présent", "bientôt", "jamais", "compter", "pied", "vélo", "genoux", "distance", "tort", "midi", "minuit"]);

    // Noms de lieu qui appellent une relative en « où » (« la chapelle où vous vous êtes mariés »).
    const C13HO_PLACES = new Set([...C11HO_WHERE_NOUNS, "gîte", "hôtel", "auberge", "banc", "bancs", "église", "chapelle", "gare", "port", "forêt", "bois", "champ", "champs", "crique", "île", "restaurant", "café", "bar", "boulangerie", "bureau", "bureaux", "usine", "atelier", "hangar", "grenier", "cave", "garage", "camping", "hôpital", "clinique", "musée", "bibliothèque", "stade", "piscine", "gymnase", "théâtre", "cinéma", "colline", "montagne", "vallée", "rivière", "lac", "étang", "sentier", "chemin", "route", "carrefour", "pont", "bâtiment", "ferme", "grange", "château", "tiroir", "armoire", "dossier", "page", "canapé", "lit", "fauteuil", "trottoir", "couloir", "escalier", "terrasse", "balcon", "hameau", "bourg", "entreprise", "boutique", "marché", "cimetière", "refuge", "cabane"]);

    // Adverbes et formules qui ouvrent une phrase sans en être le sujet (« Bon, c'est décidé », « et en plus c'est… »).
    const C13HO_LEAD = new Set(["bon", "voilà", "bref", "oui", "non", "ok", "mais", "et", "puis", "alors", "donc", "car", "là", "après", "enfin", "franchement", "honnêtement", "sinon", "en", "plus", "du", "coup", "fait", "tout", "cas", "au", "moins", "pour", "moi", "finalement", "sérieusement", "bah", "ben", "que", "qu'", "si", "parce", "comme", "puisque", "ah", "oh", "hier", "demain", "quand", "même", "désolé", "vraiment", "surtout", "souvent", "parfois", "ici", "maintenant", "aujourd", "'", "hui"]);

    // Noms qui font une locution avec « avoir » : « il à raison » → a.
    const C13HO_AVOIR_NOUNS = new Set(["raison", "tort", "faim", "soif", "froid", "chaud", "peur", "envie", "besoin", "hâte", "honte", "mal", "sommeil", "l'air", "l'habitude", "l'intention", "horreur", "confiance", "rendez-vous"]);

    // Ce qui annonce un subjonctif après « que » : conjonctions, puis adjectifs et verbes.
    const C13HO_SUBJ_WORDS = new Set(["bien", "pour", "avant", "sans", "afin", "pourvu", "condition", "moins", "dommage", "peur", "crainte", "ce", "non"]);
    const C13HO_SUBJ_ADJECTIVES = new Set(["rare", "dommage", "possible", "impossible", "normal", "étonnant", "bizarre", "bien", "mieux", "important", "regrettable", "heureux", "heureuse", "triste", "étrange", "logique", "surprenant", "incroyable", "bon", "nécessaire", "content", "contente", "contents", "contentes", "ravi", "ravie", "ravis", "ravies", "désolé", "désolée", "désolés", "surpris", "surprise", "étonné", "étonnée", "étonnés", "déçu", "déçue", "déçus", "fier", "fière", "fiers", "furieux", "furieuse", "navré", "navrée", "soulagé", "soulagée", "inadmissible", "scandaleux", "peu probable", "honteux", "fâcheux", "inquiet", "inquiète"]);
    const C13HO_SUBJ_VERBS = new Set(["douter", "craindre", "vouloir", "souhaiter", "falloir", "regretter", "préférer", "exiger", "attendre", "refuser", "accepter", "déplorer", "apprécier", "redouter", "étonner", "surprendre", "arranger", "aimer"]);
    // Verbes d'opinion : subjonctif seulement s'ils sont niés ou en question (« je ne crois pas que »).
    const C13HO_OPINION = new Set(["croire", "penser", "trouver", "estimer", "imaginer", "supposer"]);
    const C13HO_AVOIR_SUBJ = { est: "ait", es: "aies", sont: "aient", suis: "aie", sommes: "ayons", "êtes": "ayez" };

    // Homophones de sens : la tournure ne laisse de place qu'à l'un des deux mots (« prise de sang », « voie
    // ferrée », « hôtel de ville »). Chaque ligne : formes écrites, forme juste, ce qui précède, ce qui suit
    // (null : indifférent). Une ligne n'entre que si la forme écrite y est fausse à coup sûr : pas de mot isolé, une
    // locution, un déterminant du mauvais genre ou un complément qui ne va qu'avec l'autre mot. Lu en minuscules,
    // au plus à 70 caractères de part et d'autre ; les motifs sont ancrés sur le mot, sans répétition libre.
    const C13HO_MASC = "(?:^|[\\s(«\"'’])(?:le|un|du|au|ce|mon|ton|son|aucun|quel)";
    const C13HO_NUM = "(?:\\d+|deux|trois|quatre|cinq|six|sept|huit|neuf|dix|vingt|cent|mille|quelques|plusieurs)";
    const C13HO_SENS = [
        // compte, conte, comte
        ["conte", "compte", /(?:bout du|en fin de|rend[a-zé]*(?: pas| plus| bien| enfin)?|prises? en|prend(?:re|s|ait|ra)? en|pris en|ten(?:ir|u|ait|ant)|tien(?:t|s|nent)|mise en|numéro de|relevé de|solde d[eu]|mot de passe d[eu]|laissée?s? pour|ouvr[a-z]+ un|ouvert un|ferm[a-zé]+ (?:mon|ton|son|le|un)|travaille[a-z]* à son|à bon) $/, /^(?! (?:de (?:fées?|noël|perrault|grimm|andersen)|pour enfants|merveilleux|populaire))/],
        ["conte", "compte", /(?:^| )tout $/, /^ fait\b/],
        ["contes", "comptes", /(?:^| )tous $/, /^ faits\b/],
        ["conte", "compte", null, /^ (?:bancaire|courant|épargne|joint|en banque|client|utilisateur|administrateur|de résultat|de dépôt|à rebours|à découvert|est (?:à découvert|bloqué|vide|créditeur|débiteur)|tenu de|rendu)\b/],
        ["contes", "comptes", /(?:cour des|règl[a-zé]+ (?:ses|leurs|nos|mes|les|des)|règlement de|rend[a-zé]+ des|expert en|vérifi[a-zé]+ (?:les|ses|nos)|fai[a-z]+ (?:les|ses|nos|mes)|arrêt[a-zé]* des|approuv[a-zé]+ les|en fin de|au bout de nos) $/, null],
        ["contes", "comptes", null, /^ (?:annuels|bancaires|publics|en banque|courants|rendus|sont (?:à jour|justes|bons|faux|certifiés|approuvés|équilibrés)|de (?:résultat|campagne|gestion|(?:l'|la )(?:association|société|entreprise|copropriété|mairie|commune|coopérative))|du (?:syndicat|club|foyer|ménage))\b/],
        ["compte", "conte", /racont[a-zé]*(?:-(?:moi|leur|lui|nous|toi))?(?: encore| souvent| toujours)? (?:un|le|ce) (?:petit |vieux |beau |joli )?$/, null],
        ["compte", "conte", /(?:lis(?:ait|ent|ez)?|lire|lit|lu|inventer?) (?:un|le|ce) (?:petit |vieux |beau |joli )?$/, /^ (?:avant (?:la sieste|de (?:dormir|se coucher)|le coucher)|pour (?:enfants|les enfants|s'endormir)|aux enfants)\b/],
        ["compte", "conte", null, /^ (?:de fées?|de (?:perrault|grimm|andersen)|pour enfants|merveilleux|philosophique|populaire)\b/],
        ["comptes", "contes", null, /^ (?:de fées?|de (?:perrault|grimm|andersen|noël)|pour enfants|merveilleux|philosophiques|populaires|et légendes)\b/],
        ["compte", "comte", null, /^ (?:de monte-cristo|de paris|et la comtesse|dracula|orlof|palatin)\b/],
        ["conte", "comte", null, /^ (?:de monte-cristo|et la comtesse|dracula|palatin)\b/],
        // voie, voix
        ["voix", "voie", null, /^ (?:\d+|[b-d]\b(?!')|ferrée|publique|lactée|express|verte|navigable|hiérarchique|sans issue|d'(?:eau|accès|urgence)|de (?:bus|garage|circulation|dépassement|secours|recours|disparition|guérison|développement|construction|chemin|tram(?:way)?)|du (?:milieu|tram|métro|train))/],
        ["voix", "voie", /(?:sur la bonne|en bonne|ouv(?:re|rir|ert|rent) la) $/, /^ (?:pour|à|aux?|vers)\b/],
        ["voix", "voie", /sur la bonne $/, /^[.,;!?]/],
        ["voie", "voix", null, /^ (?:grave|rauque|cassée|douce|off|aigu[eë]|tremblante|éraillée|enrouée|mélodieuse|chevrotante|nasillarde|de (?:fausset|stentor|ténor|soprano|velours|crécelle))\b/],
        ["voie", "voix", /(?:à haute|de vive|extinction de|perdu (?:la|sa|ma|ta)|perdre (?:la|sa|ma|ta)|à mi-|élev[a-zé]+ la|hauss[a-zé]+ la|baiss[a-zé]+ la|son de (?:sa|ta|la|votre)|timbre de|ton de|écouter la|le son de|d'une seule) ?$/, null],
        ["voies", "voix", /(?:majorité des|(?:%|pour cent) des|recueilli \S+|obtenu \S+) $/, null],
        // cœur, chœur
        ["cœur", "chœur", /(?:enfants? de|chef de) $/, null],
        ["cœur", "chœur", /(?:chant[a-zé]+|répond[a-z]+|repris|reprennent|reprirent|cri[a-zé]+|exclam[a-zé]+|ri[a-z]+|entonn[a-zé]+|protest[a-zé]+|récit[a-zé]+)(?: tous| toutes)? en $/, null],
        ["cœur", "chœur", null, /^ (?:d'(?:hommes|enfants)|de (?:femmes|gospel|chambre)|mixte|amateur|paroissial|gospel|de l'(?:église|abbaye|abbatiale|opéra)|de la cathédrale)\b/],
        ["chœur", "cœur", /(?:par|mal au|de bon|de tout|coup de|crise de|battements? de|opér[a-zé]+ du|problèmes? de|au plus profond de (?:son|mon)|bien à|cur) $/, null],
        ["chœur", "cœur", null, /^ (?:bat|battait|battant|brisé|net|de (?:pierre|cible|métier))\b/],
        ["chœur", "cœur", /(?:^| )(?:au|le) $/, /^ (?:du (?:problème|sujet|débat|réacteur|métier|projet)|de (?:métier|la (?:question|discussion|polémique|cible)|l'(?:affaire|intrigue|action)))\b/],
        // ancre, encre
        ["encre", "ancre", /(?:jet(?:er|é|te|tent|ait|èrent|a|ons|tez|ez) l'|lev(?:er|é|ait|èrent|a|ons|ez) l'|lève(?:nt)? l'|bateau à l'|mouillé à l'|voilier à l')$/, null],
        ["ancre", "encre", null, /^ (?:de chine|sympathique|violette|indélébile|de seiche|d'imprimerie|de l'imprimante|du stylo)\b/],
        ["ancre", "encre", /(?:cartouches? d'|taches? d'|bouteilles? d'|flacons? d'|jet d'|écri[a-zè]+ à l'|niveaux? d'|flaques? d'|fait couler (?:beaucoup |tant )?d')$/, null],
        ["ancre", "encre", /(?:plus|pas|manque|reste|assez|trop) d'$/, /^ (?:dans|pour)(?: \S+){0,2} (?:imprimantes?|stylos?|photocopieuse|cartouches?|plume)\b/],
        // foi, fois, foie
        ["fois", "foi", /(?:de bonne|de mauvaise|sa bonne|sa mauvaise|votre bonne|perd(?:re|u|ait)? la|gard(?:er|é|e|ait|ent) la|avoir la|digne de|dignes de|profession de|acte de|homme de|femme de|par ma) $/, /^(?!(?: (?:où|que|qu'|de|d'|prochaine|suivante|dernière|par|sur|en trop)\b|-))/],
        ["fois", "foi", null, /^ (?:chrétienne|catholique|religieuse|protestante|inébranlable|en (?:dieu|lui|elle|toi|moi|l'avenir|l'homme|la (?:justice|vie|science)))\b/],
        ["foi", "fois", new RegExp(`(?:${C13HO_NUM}|chaque|encore une|plus d'une|première|dernière|prochaine|maintes|combien de|autres?) $`), /^(?! (?:en|chrétienne|catholique|religieuse|gras))/],
        ["foi", "fois", /(?:^|[ '’])(?:une|cette) $/, /^(?:[.,;!?]|$| (?:de plus|par|encore|que|où|sur|pour toutes|et demie|l'an|à|dans|je|tu|il|elle|on|nous|vous|c'est|arrivé|rentré|le|les)\b)/],
        ["foi", "fois", /à la $/, /^ (?!en\b|chrétienne\b|catholique\b)(?:[^ .,;!?]+ ){1,4}et\b/],
        ["fois", "foi", /sans $/, /^ ni loi\b/],
        ["foi", "fois", /il était une $/, null],
        ["fois", "foie", null, /^ (?:gras|de (?:veau|volailles?|génisse|morue|canard))\b/],
        ["foi", "foie", null, /^ (?:gras|de (?:veau|volailles?|génisse|morue|canard))\b/],
        ["fois", "foie", /(?:crises? de|cancer du|greffe d[eu]|maladies? du|mal au|cirrhose du|le) $/, null],
        // faim, fin
        ["fin", "faim", /(?:(?:^|[ '’])(?:ai|as|a|ont|avons|avez|avait|avais|avaient|aurai|auras|aura|aurais|aurait|avoir|ayant|eu)(?: très| trop| encore| si| tellement| plus| pas| toujours| vraiment| déjà| super| aussi)?|mort[es]* de|meur(?:s|t|ent) de|mourir de|mourait de|crèv[a-z]+ de|crever de|grève de la|laiss[a-zé]+ sur (?:ma|ta|sa|notre|votre|leur)|rest[a-zé]+ sur (?:ma|ta|sa|notre|votre|leur)|demeur[a-zé]+ sur (?:ma|ta|sa|notre|votre|leur)|tromp[a-zé]+ (?:sa|ma|leur|la)|mang[a-zé]+ à sa|calm[a-zé]+ (?:ma|sa|la)) $/, /^(?!(?: (?:de|du|des|d'|prêt|août|juin|juillet|mai|mars|avril|janvier|février|septembre|octobre|novembre|décembre|heureuse|tragique|cuisinier|connaisseur|gourmet|nez|palais|et (?:mince|élancé))\b))/],
        ["fin", "faim", null, /^ de loup\b/],
        ["faim", "fin", /(?:(?:^| )à la|(?:^| )en|vers la|depuis la|avant la|jusqu'à la|touch[a-zé]+ à sa) $/, /^ (?:du|de (?!loup|la terre)|des|août|juin|juillet)\b/],
        ["faim", "fin", /(?:^| )la $/, /^ (?:du (?:monde|mois|film|match|jour|trimestre|siècle|livre|roman|repas|concert|projet|chantier|spectacle)|de (?:l'(?:année|été|hiver|histoire)|la (?:semaine|journée|saison|guerre|soirée|séance|réunion|partie)))\b/],
        ["faim", "fin", /(?:prend(?:re)?|pris|mettre|mis|mettra) $/, /^(?:[.,!?;]| (?:à|aux?|le|la|hier|demain)\b)/],
        // cour, cours, court
        ["court", "cours", /(?:^|[ ])en $/, /^(?!(?:[- ](?:circuit|métrage|bouillon|terme)))/],
        ["court", "cours", /(?:^|[ ])au $/, /^ (?:de|du|des|d')\b/],
        ["cour", "cours", /(?:^|[ ])(?:en|au) $/, /^(?: (?:de (?!cassation|justice)|du|des|d'(?!appel|assises|honneur))|[.,;!?]|$)/],
        ["court", "cour", /côté $/, /^(?: (?:ou|et|avec|donne|est)\b|[.,;!?]|$)/],
        ["court", "cour", null, /^ (?:de récréation|de récré|d'(?:appel|assises|honneur)|de cassation|des (?:comptes|miracles)|intérieure|pavée|suprême)\b/],
        ["cours", "cour", /(?:^| )(?:la|une|cette|sa|ma|leur basse-|basse-) ?$/, null],
        ["cour", "court", null, /^ (?:de tennis|de terre battue|métrage|terme)\b/],
        ["cour", "court", /(?:^| )(?:plus|très|trop|si|assez|aussi|tout|un peu) $/, /^(?! (?:de|d')\b)/],
        ["cour", "cours", /(?:^| )(?:le|un|ce|mon|ton|son|du|au|aucun|dernier|prochain|premier) $/, /^(?! (?:de tennis|central)\b)/],
        ["cour", "court", /(?:coup[a-zé]+|(?:^| )tout) $/, /^(?: (?:à|aux?)\b|[.,;!?]|$)/],
        ["cour", "court", /(?:^| )(?:à|pris[es]* de|prendre de) $/, /^ (?:de|d')/],
        [["court", "cour"], "cours", /(?<!à )$/, /^ (?:de (?:maths|mathématiques|français|anglais|espagnol|allemand|piano|guitare|danse|natation|yoga|soutien|physique|chimie|musique|cuisine|dessin|judo|sport|conduite|rattrapage|la bourse)|particuliers?|magistral|du (?:dollar|blé|pétrole)|d'(?:histoire|anglais|eau(?! chaude)|allemand|espagnol|informatique))\b/],
        // tâche, tache
        ["tache", "tâche", /(?:rude|lourde|noble|cha[cq]un[a-z]* (?:à|a) sa|facilit[a-zé]+ (?:la|sa|ma)|compliqu[a-zé]+ (?:la|sa|ma)|accompli[a-z]* (?:sa|la|une|cette)|se tuer à la|mourir à la|à la hauteur de la|achev[a-zé]+ (?:sa|la|cette)) $/, /^(?! (?:de|d'|sur)\b)/],
        ["tâche", "tache", /(?:enlev[a-zé]+|nettoy[a-zé]+|frott[a-zé]+|ôt[a-zé]+|détach[a-zé]+) (?:la|une|cette|ma) $/, null],
        ["tache", "tâche", null, /^ (?:ménagère|planifiée|répétitive|quotidienne|administrative|difficile(?! à (?:enlever|nettoyer|ravoir|faire partir|effacer|ôter|détacher|frotter|laver))|ardue|ingrate|urgente|prioritaire|suivante|à (?:faire|accomplir|effectuer|finir|réaliser|venir)|de fond|terminée|accomplie|en (?:cours|retard|attente))\b/],
        ["taches", "tâches", /(?:barre des|listes? (?:des|de)|gestionnaire (?:des|de)|partag[a-zé]+ (?:les|des)|réparti[a-z]* (?:les|des)|répartition des|planificateur de|planning des) $/, null],
        ["taches", "tâches", null, /^ (?:ménagères|planifiées|répétitives|quotidiennes|administratives|urgentes|prioritaires|suivantes|à (?:faire|accomplir|effectuer|finir|réaliser|venir)|en (?:cours|retard|attente))\b/],
        ["tâche", "tache", null, /^ (?:de (?:vin|café|gras|sang|naissance|peinture|graisse|sauce|tomate|chocolat|moisissure|boue|rouille|thé|confiture)|d'(?:encre|huile|humidité)|indélébile|brune|sur (?:ma|sa|la|ta|mon|son|le) (?:chemise|robe|nappe|cravate|veste|pull|tapis|moquette|mur|pantalon|canapé|plafond|jupe|manteau))\b/],
        ["tâches", "taches", null, /^ (?:de (?:vin|café|gras|sang|naissance|rousseur|peinture|graisse|sauce|moisissure|boue|rouille)|d'(?:encre|huile|humidité)|solaires|brunes)\b/],
        // pâte, patte
        ["patte", "pâte", null, /^ (?:feuilletée?|brisée?|sablée?|levée?|à (?:pizza|pain|tarte|crêpes?|choux|tartiner|modeler|beignets?|gâteau|sel|dentifrice)|d'amandes?|de (?:fruits?|coings?))\b/],
        ["patte", "pâte", /(?:étal[a-zé]+ la|pétri[a-z]* la|repos[a-zé]+ la|rouleau à|main à la|boule de|fouett[a-zé]+ la) $/, null],
        ["pattes", "pâtes", null, /^ (?:à la (?:carbonara|bolognaise|crème|tomate|sauce)|fraîches|carbonara|bolognaise|complètes|al dente|bolo|au (?:pesto|beurre|saumon|fromage|gorgonzola))\b/],
        ["pattes", "pâtes", /(?:plats? de|assiette de|paquets? de|salade de|cuisson des|eau des|mang[a-zé]+ des|fai(?:re|t) (?:cuire )?des|cuire (?:les|des)) $/, /^(?! (?:de|d')\b)/],
        [["pâte", "pâtes"], (word) => word.replace("pâte", "patte"), null, /^ (?:arrière|avant (?:gauche|droite)|cassée|du (?:chien|chat|cheval|lapin)|de velours|d'(?:éléphant|ours|oie|araignée|eph))\b/],
        [["pâte", "pâtes"], (word) => word.replace("pâte", "patte"), /(?:graiss[a-zé]+ la|coups? de|à quatre|traîn[a-zé]+ la|montr[a-zé]+ |bas les) ?$/, null],
        // parti, partie
        ["partie", "parti", new RegExp(`${C13HO_MASC} $`), null],
        ["partie", "parti", /(?:pren(?:dre|d|ds|nent)|pris|tir(?:er|é|e|ent|ait)) $/, /^ (?:pour|contre|de|du|des|d')/],
        ["partie", "parti", /(?:^| )(?:de|sans|aucun) $/, /^ pris\b/],
        ["parti", "partie", /(?:^|[ '’])(?:une|la|cette|ma|ta|sa|en|fai(?:re|t|s|sait|sais|saient|sons)|font|fera|ferait|grande|majeure|première|deuxième|seconde|dernière|bonne) $/, /^ (?:de|du|des|d'|intégrante|remise|gratuite|du)/],
        ["parti", "partie", /(?:en|fai(?:t|s|sait|re)|font) (?:grande |bonne )?$/, /^[.,;]/],
        ["parti", "partie", /(?:prise?s? à|prendre à) $/, null],
        // sang, sans
        ["sans", "sang", /(?:prises? de|dons? (?:de|du)|transfusions? de|gouttes? de|taches? de|mare de|flaque de|donn(?:eurs?|euses?|er|é) (?:de|du|son|mon)|banque de|bain de|analyses? de|litres? de|perd(?:re|u|ait)? (?:du|beaucoup de)|à feu et à|couvert[es]* de|crach[a-zé]+ du) $/, /^(?!(?:[- ](?:plomb|gluten|fil|faute|abri|papiers|sucre|contact|alcool|emploi|domicile|lui|elle|eux|moi|toi|nous|vous|un|une|le|la|les|aucun[e]?|\S+(?:er|ir|re)\b)))/],
        [["cent", "sang"], "sans", null, /^ (?:doute|cesse|arrêt|exception|faute|hésiter|rien dire|le savoir|le vouloir|importance|intérêt|abri|issue|blague|domicile|plomb|gluten|sucre)\b/],
        // rênes, rennes, reines
        [["rennes", "reines"], "rênes", /(?:ten(?:ir|ait|ant|u|aient)|tien(?:s|t|nent|dra)|prendre|prend|prit|pris|reprise?s?|reprendre|reprend|lâch[a-zé]+|tir[a-zé]+ sur)(?: [a-zé]+ment)? les $/, null],
        ["rennes", "rênes", /(?:^| )(?:les|des) $/, /^ (?:du (?:pouvoir|pays|club|service)|de (?:l'(?:entreprise|attelage|équipe)|la (?:société|maison|mairie|boutique|boîte|ville)))\b/],
        // session, cession
        [["cession", "cessions"], (word) => word.replace("cession", "session"), null, /^ (?:a expiré|expirée?s?|ouvertes?|de (?:formation|rattrapage|juin|septembre|printemps|travail|jeu|yoga|questions)|utilisateur|d'(?:examens?|entraînement|enregistrement)|extraordinaire|du (?:conseil|parlement|matin|soir)|est (?:ouverte|fermée|expirée|terminée|verrouillée)|parlementaire|windows)\b/],
        ["cession", "session", /(?:ouvr[a-z]+ (?:une|ta|sa|votre|la|ma)|ferm[a-zé]+ (?:la|ta|sa|votre|ma)|verrouill[a-zé]+ (?:la|ta|sa|votre|ma)|mot de passe de|nouvelle|prochaine) $/, /^(?! (?:de|des|du|d')\b)/],
        ["session", "cession", null, /^ (?:de (?:bail|parts|créances?|droits?|fonds|véhicule|actions|titres|licence)|du (?:bail|véhicule|fonds|terrain|local)|d'(?:actifs|un (?:véhicule|bien)))\b/],
        ["session", "cession", /(?:certificat|acte|prix) de $/, null],
        // fond, fonds, font
        ["font", "fond", /(?:^|[ '’])(?:au|à|dans le|sur le|du|(?<!(?:plus|et|moins|fois) )un) $/, null],
        ["fonds", "fond", /(?:^|[ '’])à $/, null],
        ["fonds", "fond", /(?:^|[.,;] ?|mais |et )(?:au|dans le) $/, /^,/],
        ["fonds", "fond", null, /^ (?:en comble|d'écran|de teint|sonore)\b/],
        [["font", "fonds"], "fond", /(?:bruits? de|musique de|ski de|course de|coureurs? de|article de|toile de|lame de|double) $/, null],
        ["fond", "fonds", /(?:^| )(?:des|les|nos|leurs|ses|aux|vos) $/, null],
        ["fond", "fonds", null, /^ (?:de (?:commerce|pension|roulement|garantie|solidarité|investissement|placement|tiroirs?|dotation)|d'(?:investissement|urgence)|européens?|publics|monétaire|propres|spéculatifs?)\b/],
        ["fond", "fonds", /(?:lev(?:er|é|ée|ées) (?:des|de)|appels? de|débloqu[a-zé]+ (?:des|les)|transferts? de|collectes? de|collect[a-zé]+ des|vers[a-zé]+ des|récolt[a-zé]+ des|réuni[a-z]* (?:les|des)|dans (?:ses|leurs|nos|mes)|détournements? de|mises? de) $/, /^(?! (?:de|du|en)\b)/],
        // hôtel, autel
        ["autel", "hôtel", null, /^ (?:de (?:ville|police|luxe|la (?:gare|plage|poste))|des (?:ventes|impôts|finances|voyageurs)|restaurant|particulier|(?:trois|quatre|cinq|deux|\d) étoiles|du (?:centre|port|lac))\b/],
        ["autel", "hôtel", /(?:chambres? d'|réserv[a-zé]+ (?:un |l')|maîtres? d'|nuits? (?:d'|à l')|nuitées? d'|dorm[a-z]+ à l')$/, null],
        ["hôtel", "autel", /(?:condui[a-z]+ (?:sa fille|sa sœur|la mariée) (?:devant|à) l'|men[a-zé]+ (?:sa fille|sa sœur|la mariée) à l'|sacrifi[a-zé]+ sur l')$/, null],
        // statue, statut : le genre du déterminant
        ["statue", "statut", new RegExp(`${C13HO_MASC} (?:nouveau |bon |seul )?$`), null],
        ["statut", "statue", /(?:^| )(?:la|une|cette|petite|grande|belle) $/, null],
        // père, paire, pair
        ["père", "paire", /(?:^| )(?:une|la|cette|ma|sa|ta|bonne|nouvelle|deuxième|autre) $/, /^ (?:de|d')/],
        [["paire", "père"], "pair", /(?:^| )(?:hors|(?:va|vont|allant|aller|allait|allaient) de|nombre) $/, null],
        // foret, forêt ; tôle, taule
        ["forêt", "foret", /(?:^| )(?:un|le|ce|mon|du|au) (?:nouveau |petit |gros )?$/, null],
        ["foret", "forêt", /(?:^| )(?:la|une|cette|en|pleine) (?:belle |vieille |grande )?$/, null],
        ["taule", "tôle", null, /^ (?:ondulée|galvanisée|froissée|rouillée|d'acier|d'aluminium)\b/],
        ["taule", "tôle", /(?:perc[a-zé]+ (?:la|une|cette)|pli[a-zé]+ (?:la|une)|découp[a-zé]+ (?:la|une)|plaques? de|toits? (?:de|en)|toiture (?:de|en)|hangar en|abri en|cabane en|froiss[a-zé]+ (?:de |d'un peu de )?(?:la )?|feuille de|vis à) $/, null],
        // mètre, mettre, maître
        ["mettre", "mètre", new RegExp(`(?:${C13HO_NUM}|un|demi|chaque|dernier|premier|centième de|au) $`), null],
        ["mettres", "mètres", null, null],
        ["mettre", "mètre", /(?:^|[.!?] )le $/i, /^ (?:ruban|carré|cube|étalon|de (?:tissu|couturière)|est\b|laser)/],
        ["mètre", "mettre", /(?:^|[ '’])(?:faut|fallait|faudra|jamais|pas|à|de|pour|sans|v[ao][a-z]*|peu[a-z]*|pouvoir|veu[a-z]*|voul[a-z]*|doi[a-z]*|devr[a-z]+|devez|devons|rien|bien|aller|les|se|me|te|y|en|nous|vous) $/, /^ (?:le|la|les|l'|un|une|des|du|de la|son|sa|ses|mon|ma|mes|ton|ta|tes|ce|cette|ces|leur|en (?:place|route|marche|ordre|vente|ligne)|à (?:jour|table|l'abri|part)|fin|au|dans|sur|de côté|d'accord)\b/],
        ["maître", "mettre", /(?:^|[ '’])(?:faut|fallait|faudra|jamais|va|vais|vas|allons|allez|vont|peux|peut|veux|veut|doit|dois|pouvoir|vouloir|y|se) $/, /^ (?:le|la|les|l'|un|une|des|du|son|sa|ses|mon|ma|mes|ton|ta|tes|ce|cette|ces|leur|en (?:place|route|marche|ordre|vente|ligne)|à (?:jour|table|l'abri|part)|fin)\b/],
        // pêcheur, pécheur
        [["pécheur", "pécheurs"], (word) => word.replace("éch", "êch"), null, /^ (?:de (?:truites?|saumons?|thons?|moules|coquilles|homards?|perles|l'île|la côte)|à (?:la ligne|pied)|en (?:mer|rivière)|du (?:port|village|dimanche)|bretons?|professionnels?|amateurs?|rest(?:e|ent|eront|era|aient) (?:au port|à quai)|rentr[a-zé]+|ramèn[a-z]+|jet[a-z]+|répar[a-z]+)\b/],
        ["pécher", "pêcher", /(?:aller|allait|allé|allés|va|vais|vont|allons|partir|part|parti|partis|apprend[a-z]* à|canne à|adore|aime|interdit de|permis de) $/, null],
        // vers, vert, ver, verre
        [["vert", "ver", "verre"], "vers", /(?:march[a-z]+|dirig[a-zé]+|all[a-z]+|va|vont|vais|tourn[a-zé]+|arriv[a-zé]+|part[a-z]*|roul[a-zé]+|ven[a-z]+|vien[a-z]+|regard[a-z]+|cour[a-z]+|avanc[a-zé]+|pench[a-zé]+|descend[a-z]*|mont[a-zé]+|rentr[a-zé]+|finir[a-z]*|fini|commenc[a-zé]+|pass[a-zé]+|appel[a-z]+|appelle) $/, /^ (?:le|la|les|l'|un|une|toi|moi|lui|eux|nous|vous|mon|ton|son|sa|ma|cette|ce|midi|minuit|\d|onze|dix|neuf|huit|sept|six|cinq|quatre|trois|deux)\b/],
        [["vers", "ver"], "verre", null, /^ (?:à (?:pied|vin|eau|dents|moitié (?:vide|plein))|d'(?:eau|alcool)|de (?:vin|lait|jus|bière|limonade|champagne|contact|lunettes?|montre|sirop|rosé|rouge)|brisé|trempé|cassé|dépoli)\b/],
        ["vert", "verre", null, /^ (?:à (?:pied|vin|dents|moitié (?:vide|plein))|de (?:vin|lait|jus|bière|champagne|contact|lunettes?|montre))\b/],
        ["verre", "ver", null, /^ (?:de terre|solitaire|luisant|à soie)\b/],
        // cuir, cuire
        ["cuir", "cuire", /(?:laiss[a-zé]+|fai(?:re|t|tes|s|sons|sant)|(?:mets|mettre|mettez|mis|met) à)(?:[- ](?:le|la|les))? $/, /^(?!(?: (?:de|du|et|noir|souple|véritable|marron)\b))/],
        // nom, non
        ["non", "nom", /(?:^|[ '’])(?:au|le|un|mon|ton|son|votre|notre|leur|du) $/, /^(?: (?:de (?:famille|jeune fille|domaine|code|scène|la (?:rue|société|loi|liberté)|l'(?:auteur|entreprise|école|équipe))|et (?:prénom|adresse|votre)|complet|commun|propre)\b)/],
        ["non", "nom", /(?:^| )au $/, /^ (?:de|du|des|d')/],
        ["non", "nom", /(?:quel est|c'est quoi|connais|connaît|oublié|donne[a-z-]*|écri[a-z]+|cherche|changé|retenir|retenu) (?:le|son|leur|votre|ton) $/, null],
        ["nom", "non", /(?:^|[ '’])(?:mais|moi|toi|lui|bien sûr que|(?<!autre )que|dit|répondu|ça) $/, /^(?: plus\b|[.,;!?]|$)/],
        ["nom", "non", /(?:^| )ou $/, /^ \?/],
        ["nom", "non", /(?:^|[^a-zà-ÿ\s] )$/, /^ (?:plus[.,;!?]|merci\b|seulement\b)/],
        // toi, toit
        ["toi", "toit", /(?:^| )(?:le|un|du|au|sous le|ton|mon|son|notre|leur|ce|sur le) $/, null],
        ["toit", "toi", /(?:^| )(?:avec|chez|pour|à|comme|c'est|que|contre|vers|derrière|devant) $/, /^(?:[.,;!?]|$| (?:aussi|qui|non)\b)/],
        // fait, fête ; en fait, au fait
        ["faite", "fête", /(?:organis[a-zé]+|prépar[a-zé]+|invit[a-zé]+ à|gâch[a-zé]+|vien[a-z]* à) (?:une|la|ma|ta|sa|notre|votre|leur|cette)(?: petite| grande| belle)? $/, null],
        ["faite", "fête", /(?:^| )(?:une|cette|bonne|belle|ma|ta|sa|petite|grande|jour de|salle de) $/, /^(?: (?:de|du|des|d'|foraine|nationale|surprise|était|sera|est|chez|samedi|demain)\b|[.,;!?]|$)/],
        ["faite", "fête", /(?:^| )la $/, /^ (?:de (?:noël|la musique|famille|fin|l'école|village)|du (?:village|travail|sport|club)|des (?:mères|pères|voisins|morts|rois)|d'anniversaire|foraine|nationale)\b/],
        ["faite", "fait", /(?:^| )en $/, null],
        ["faite", "fait", /(?:^| )au $/, /^(?:[.,;]| (?:je|tu|il|elle|on|nous|vous|ils|elles|c'est|j'|as-tu|avez-vous|quand|pourquoi|comment)\b)/],
        [["faites", "faits"], "fait", /(?:^|[.,;] ?|mais |et )(?:en|au) $/, /^(?:[.,;]| (?:je|tu|il|elle|on|c'est|j'|ça|cela)\b)/],
        // temps, tant
        ["tant", "temps", /(?:^| )(?:le|du|ce|mon|ton|son|notre|votre|leur|au même|quel|beau|mauvais|peu de|combien de|perte de|manque de|gagner du|plein|dans le|de tout) $/, /^(?:[.,;!?]|$| (?:de|d'|que|qu'|sur|passe|passait|est|était|s'|où|pour|libre|avec|en|au|dans)\b)/],
        ["tant", "temps", /de temps en $/, null],
        ["tant", "temps", /(?:^| )à $/, /^(?: (?:pour|et|partiel|plein)\b|[.,;!?]|$)/],
        ["temps", "tant", /(?<!de temps )en $/, /^ (?:que|qu')/],
        ["temps", "tant", null, /^ (?:mieux|pis|bien que mal|qu'à)\b/],
        // maux, mots
        ["maux", "mot", /(?:^| )(?:le|un|du|ce|mon|ton|son|votre|notre|quel|aucun) $/, /^ (?:de passe|clé|doux|d'(?:excuse|ordre))\b/],
        ["maux", "mal", /(?:^| )(?:le|un|du|ce|mon|ton|son|quel|aucun) $/, null],
        ["maux", "mots", null, /^ (?:de passe|clés?|croisés|doux|fléchés|d'(?:excuse|ordre))\b/],
        ["mots", "maux", null, /^ de (?:tête|ventre|gorge|dents?|dos|crâne|estomac)\b/],
        // plein, plaine ; sain, saint, sein
        ["plain", "plein", null, /^(?![- ](?:pied|chant))/],
        ["plaine", "pleine", null, /^ (?:lune|forme|nuit|mer|rue|face|santé|figure|ville|croissance|page|charge|saison|conscience|nature|campagne|à craquer|de (?:monde|vie|bonne volonté|courage))\b/],
        [["sain", "saint"], "sein", /(?:^| )au $/, /^ (?:de|du|des (?!saints)|d')/],
        ["saint", "sain", null, /^ (?:et sauf|d'esprit)\b/],
        [["saint", "sain"], "sein", /(?:cancer du|donn[a-zé]+ le) $/, null],
        // salle, sale
        ["sale", "salle", null, /^ (?:de (?:bains?|réunions?|classe|sport|concerts?|cinéma|séjour|spectacles?|jeux?|restaurant|conférences?|repos|musculation|douche|crise)|d'(?:attente|eau|opération|audience|étude|armes)|des (?:fêtes|profs|professeurs|machines)|à manger|polyvalente)\b/],
        ["maire", "maître", null, /^ (?:nageur|d'(?:école|hôtel|œuvre|ouvrage|armes)|chien|chanteur|de (?:conférences|maison|cérémonie))\b/],
        ["salle", "sale", null, /^ (?:temps|gosse|type|gamin|caractère|bête|boulot|quart d'heure)\b/],
        ["salle", "sale", /(?:^| )(?:est|était|trop|très|si|tout|un peu|plus|toute) $/, /^(?:[.,;!?]|$)/],
        // plan, plant ; palier, pallier ; flanc, flan ; fil, file
        ["plan", "plant", null, /^ de (?:tomates?|salades?|fraisiers?|courgettes?|vigne|lavande|basilic|menthe|poivrons?|aubergines?|choux?)\b/],
        ["plant", "plan", null, /^ (?:de (?:table|travail|métro|secours|sauvetage|carrière|(?:la|cette) (?:ville|maison|salle|rue|cuisine|gare)|l'(?:appartement|immeuble|étage|usine)|vol|paris|lyon)|du (?:métro|quartier|site|bâtiment)|b\b|d'(?:action|épargne|accès|urgence|occupation))/],
        ["pallier", "palier", /(?:^| )(?:du|au|un|ce|mon|notre|sur le|dernier|même|voisins? de|chaque|premier) $/, /^(?:[.,;!?]|$| (?:de|du|des|est|et)\b)/],
        ["flan", "flanc", null, /^ (?:gauche|droit|ouest|nord|sud|de (?:la (?:montagne|colline|falaise)|coteau)|du (?:volcan|cheval|navire))\b/],
        ["flanc", "flan", null, /^ (?:au (?:caramel|chocolat)|aux (?:œufs|légumes|poireaux)|à la vanille|pâtissier|parisien)\b/],
        ["fil", "file", null, /^ (?:d'attente|indienne)\b/],
        ["file", "fil", null, /^ (?:de (?:fer|soie|pêche|laine|l'eau|nylon)|à (?:coudre|linge|plomb|couper le beurre)|dentaire|conducteur|barbelé)\b/],
        // auteur, hauteur ; quart, car
        ["hauteur", "auteur", /(?:droits? d'|l')$/, /^ (?:du (?:livre|roman|texte|message|crime|meurtre|poème|film|vol|courrier)|de (?:l'(?:article|ouvrage|attentat|agression)|ce (?:livre|roman|texte|message|film)|cette (?:lettre|chanson|blague)|la (?:lettre|chanson|pièce|bande dessinée)|bd|romans|polars))\b/],
        ["auteur", "hauteur", /(?:^| )(?:à la|de la|saut en) $/, null],
        ["car", "quart", null, /^ (?:d'heure(?! en heure)|de (?:finale|siècle))\b/],
        // soi, sois, soit, soie ; vœux, veux
        [["sois", "soit", "soie"], "soi", /(?:^| )(?:chez|confiance en|maîtrise de|estime de|hors de|autour de|repli sur) $/, null],
        [["soi", "sois", "soit"], "soie", /(?:foulards?|robes?|écharpes?|cravates?|chemisiers?|chemises?|draps?|pyjama|papier|rideaux|tissu|route|vers?) (?:de la|de|en|à) $/, null],
        ["veux", "vœux", /(?:^| )(?:meilleurs|mes|nos|vos|tes|ses|leurs|carte de|cartes de|des|tous (?:mes|nos)|cérémonie des|présent[a-zé]+ (?:ses|mes|nos|leurs)) $/, null],
        ["veux", "vœu", /(?:^| )(?:un|pieux|mon|son|ton) $/, null],
        // poing, point ; bond, bon ; trot, trop
        ["point", "poing", /(?:coups? de|dormir à|serr[a-zé]+ (?:le|les|des)|le revolver au|tap[a-zé]+ du) $/, null],
        ["poing", "point", /fai[a-z]+ (?:un|le)(?: petit| dernier)? $/, /^ (?:sur|avec)\b/],
        ["poing", "point", null, /^ (?:de (?:vue|départ|côté|suture|repère|chute|rencontre|vente)|du jour|commun|faible|fort|final|virgule|d'(?:interrogation|exclamation|eau|appui))\b/],
        ["bon", "bond", null, /^ en (?:avant|arrière)\b/],
        ["bon", "bond", /faux $/, /^(?:[.,;!?]|$| (?:au|à)\b)/],
        // cap, divers : une seule tournure possible
        ["port", "porc", /(?:rôtis?|côtes?|côtelettes?|échine|filets? mignons?|filet mignon|épaule|graisse|langue|viande|oreilles?|jarret|travers) de $/, null],
        [["maire", "mère"], "mer", /(?:^| )(?:bord de|bord de la|en haute|fruits? de|bains? de|en pleine|niveau de la|vue sur la) $/, null],
        ["tante", "tente", /(?:sous|mont[a-zé]+|plant[a-zé]+|démont[a-zé]+|pli[a-zé]+) (?:la|une|notre|cette|sa|ma|leur) $/, null],
        ["golf", "golfe", null, /^ (?:de gascogne|de guinée|persique|du mexique|stream)\b/],
        ["tord", "tort", /(?:à|(?:ai|as|a|avez|avons|ont|avait|avais|eu|avoir)(?: pas| jamais| bien| toujours| souvent| tout à fait| complètement| peut-être)?|donn[a-zé]+|fai[a-z]+ (?:du|le plus grand)) $/, null],
        ["sceptique", "septique", /fosses? $/, null],
        ["acquis", "acquit", /par $/, /^ de conscience\b/],
        ["fort", "for", /(?:^| )(?:mon|son|ton|leur|notre) $/, /^ intérieur\b/],
        ["éminent", "imminent", /(?:danger|départ|orage|risque) $/, null],
        ["emprunt", "empreint", /(?:est|était|regard|sourire|texte|visage) $/, /^ de\b/],
        ["dessin", "dessein", /(?:fait|faire|agi|agir|laissé|venu|choisi|dit|mis|oublié|exprès,) à $/, /^(?:[.,;!?]|$)/],
        ["dessein", "dessin", null, /^ (?:animé|au (?:crayon|fusain|feutre)|technique|d'enfant|humoristique|de presse)\b/],
        ["seaux", "sceaux", /garde des $/, null],
        [["saut", "sceau", "sot"], "seau", null, /^ (?:d'eau|à (?:champagne|glace|glaçons)|de (?:sable|peinture|plage|pop-corn))\b/],
        ["seau", "saut", null, /^ (?:en (?:hauteur|longueur|parachute)|à (?:la (?:perche|corde|élastique)|l'élastique|ski)|périlleux)\b/],
        ["côte", "cote", null, /^ (?:de popularité|d'(?:alerte|amour)|argus|en bourse|boursière)\b/],
        ["cote", "côte", null, /^ (?:d'azur|de (?:bœuf|porc|veau|granit)|bretonne|atlantique|à côte|normande|sauvage|fêlée|cassée|ouest)\b/],
        ["cotes", "côtes", null, /^ (?:de (?:porc|veau|bœuf|bretagne)|bretonnes|fêlées|cassées|d'agneau|du rhône)\b/],
        ["jeûne", "jeune", null, /^ (?:homme|femme|fille|couple|garçon|public|diplômée?|conducteur|parent|maman|retraitée?)\b/],
        ["jeûnes", "jeunes", null, null],
        ["jeune", "jeûne", null, /^ (?:intermittent|du ramadan|thérapeutique|de (?:\d+|trois|deux|quelques) jours)\b/],
        ["hôte", "hotte", null, /^ (?:aspirante|du père noël|de cuisine)\b/],
        ["fard", "phare", null, /^ (?:avant|arrière|breton|d'(?:ouessant|une voiture)|de la (?:voiture|moto|pointe|jument))\b/],
        ["fards", "phares", null, /^ (?:avant|arrière|antibrouillard|allumés|éteints|de (?:la (?:voiture|moto)|ma voiture|voiture)|du (?:camion|car|bus))\b/],
        ["phare", "fard", null, /^ à (?:paupières|joues)\b/],
        ["thym", "teint", null, /^ (?:pâle|frais|hâlé|clair|bronzé|mat)\b/],
        ["teint", "thym", /(?:branches? de|brins? de|bouquet de|feuilles? de) $/, null],
        ["puis", "puits", /(?:^| )(?:le|un|au|du|vieux|ce) $/, /^(?: (?:de|du|des|est|était|à|au|artésien|sec|profond|et|qui|pour|sans)\b|[.,;!?]|$)/],
        [["puit", "puits"], "puis", /(?:^| )(?:et|,) $/, /^ (?:je|tu|il|elle|on|nous|vous|ils|elles|le|la|les|un|une|des|j'|c'est|ce|plus|quoi|rien)\b/],
        [["puit", "puits"], "puis", /, $/, /^ (?:je|tu|il|elle|on|nous|vous|ils|elles|le|la|les|un|une|des|j'|c'est|ce|plus)\b/],
        ["trop", "trot", /(?:^| )au (?:petit )?$/, /^(?:[.,;!?]|$| (?:enlevé|dans|sur)\b)/],
        ["butte", "but", /(?:^| )(?:le|mon|son|ton|un|notre|leur|dans le|marqu[a-zé]+ (?:un|le)) $/, null],
        ["but", "butte", /(?:^| )en $/, /^ (?:à|aux?)\b/],
        ["serre", "sert", /(?:^| )(?:ça|cela|ne|qui|me|te|lui|ce qui|y) $/, /^ (?:à (?:rien|quoi|quelque chose|tout)|de (?:bureau|chambre|table|prétexte)|plus à|pas à)\b/],
        ["panser", "penser", null, /^ (?:à|que|qu')/],
        ["penser", "panser", null, /^ (?:une|la|les|ses|mes|leurs) (?:plaies?|blessures?)\b/],
        ["père", "perd", /(?:^| )(?:il|elle|on|qui|se) $/, null],
        ["près", "prêts", /(?:sont|étaient|sommes|étions|seront|êtes tous|semblent)(?: pas| tous| toujours| enfin| fin| presque| déjà)? $/, /^ à\b/],
        ["prêt", "près", /(?:[a-zà-ÿ]*(?:é|ée|és|ées)|est|sont|était|étaient|habit[a-z]+|gar[a-z]+|pass[a-z]+|tout|très|trop|plus|assez|viv[a-z]+|si|rest[a-z]+|viens?|assise?s?|là) $/, /^ (?:du|des|de (?:la|l'|chez|mon|ma|son|sa|notre|vous|nous|moi|toi|lui)\b)/],
    ];
    // Par forme écrite : les lignes qui la concernent. Ce qui précède doit commencer au début d'un mot (« seule
    // fois » n'est pas « le fois »).
    const C13HO_SENS_INDEX = new Map();
    // \b ignore les lettres accentuées (« d » de « dénuée » lui paraît un mot) : fin de mot, ou élision.
    const wordEnd = (source) => source.replaceAll("\\b", "(?:(?<=')|(?!\\p{L}))");
    const wordStart = (regex) => regex && new RegExp(`(?<!\\p{L}(?=\\p{L}))(?:${wordEnd(regex.source)})`, "u");
    for (const [forms, fix, before, after] of C13HO_SENS) {
        for (const form of [forms].flat()) {
            C13HO_SENS_INDEX.set(form, [...(C13HO_SENS_INDEX.get(form) ?? []), { fix, before: wordStart(before), after: after && new RegExp(wordEnd(after.source), "u") }]);
        }
    }

    // Homophones de sens que le genre départage : « la pot » n'est pas « le pot » mal écrit, c'est « la peau ». Le
    // déterminant se trompe rarement, il s'entend. [masculin, féminin] ; « * » : la forme est aussi un verbe, et
    // « le », « la » peuvent y être des pronoms (« il le grille ») : seuls « un », « ma », « cette »… comptent alors.
    const C13HO_GENDER_PAIRS = ["pot peau", "sel selle*", "sol sole", "col colle*", "bal balle*", "chêne chaîne*", "tribut tribu", "foret forêt", "moral morale", "fil file*", "gril grille*",
        "bout boue", "renne reine", "foie foi", "statut statue", "père paire", "maire mère", "gaz gaze", "capital capitale", "tic tique", "vice* vis*"];
    const C13HO_GENDER_SWAP = new Map();
    for (const pair of C13HO_GENDER_PAIRS) {
        const [masculine, feminine] = pair.split(" ");
        const forms = [masculine, feminine].map((form) => form.replaceAll("*", ""));
        C13HO_GENDER_SWAP.set(forms[1], { det: feminine.endsWith("*") ? /^(?:un|du|au|ce|mon|ton)$/ : /^(?:le|un|du|au|ce)$/, fix: forms[0] });
        // (« la maire » se dit d'une femme : le masculin n'y est pas une faute.)
        if (forms[0] !== "maire") {
            C13HO_GENDER_SWAP.set(forms[0], { det: masculine.endsWith("*") ? /^(?:une|cette|ma|ta)$/ : /^(?:la|une|cette|ma|ta|sa)$/, fix: forms[1] });
        }
    }

    // Homophones de sens : à défaut de tournure, le champ lexical de la phrase tranche. « Il n'y a plus d'ancre
    // dans l'imprimante » : une imprimante va avec l'encre, jamais avec l'ancre. Chaque ligne : formes écrites,
    // forme juste, ce qui précède (null : indifférent), débuts de mots propres à la forme juste, débuts de mots
    // propres à la forme écrite. Un seul mot du second champ dans la phrase, et la règle se tait.
    const C13HO_FIELDS = [
        ["ancre", "encre", /(?:d'|l'|une )$/, "imprim|styl(?:o|et)|plume|cartouche|papier|toner|photocop|buvard|calligraph|encrier", "bateau|navire|voilier|mouill|marin|quai|port\\b|chaîne|mer\\b|capitaine|tatou|barque|jet(?:er|é)|lev"],
        ["encre", "ancre", /(?:d'|l'|une )$/, "bateau|navire|voilier|mouillage|capitaine|matelot|barque|catamaran|équipage|skipper", "imprim|styl|papier|écri|dessin|tatou|poulpe|seiche|calmar|pieuvre|plume|journal|carte|lettre"],
        ["conte", "compte", /(?:le|un|mon|ton|son|notre|votre|leur|ce|du|au|de) $/, "loyer|virement|banqu|bancaire|solde|euros?\\b|débit|crédit|factur|identifiant|connexion|connect|mots? de passe|abonnement|utilisateur", "fées?\\b|histoire|li[rst]|lu\\b|enfant|racont|loup|roi|princ|noël|livre|film|auteur|écri"],
        ["compte", "conte", /(?:un|ce|vieux|joli|beau|petit|célèbre) $/, "fées?\\b|loups?\\b|princesse|sorcière|ogre|dragon|conteu|il était une", "banqu|euro|argent|solde|virement|ligne|jeu|joueur|personnage|utilisateur|connect|crée|mot de passe"],
        ["voie", "voix", /(?:ma|ta|sa|leur|votre|notre|plus de) $/, "chant|cri(?:er|é|ait|e)\\b|choral|micro\\b|enrou|murmur|chuchot|aphone|gorge", "trouv|cherch|choisi|trac|sui[tv]|trains?\\b|rout|voitur|quai|gare|circul|march|rail|tram|tranch|carrière|travaux|camion|vélo|libre"],
        ["voix", "voie", /(?:deux|trois|quatre|sur la|sur une) $/, "circul|autoroute|gendarme|camion|bretelle|chaussée|rails?\\b|voitures?\\b|roul|embouteill|bouchon|dépanneu", "chant|parl|entend|écout|radio|annonc|gps|haut-parleur|cri|dit|dis|téléph|enregistr|élect|vot|micro|personnage"],
        ["chœur", "cœur", /(?:mon|ton|son) $/, "médecin|cardiolog|infarctus|bat(?:tre|tement)|palpit|poumon|artère|stéthoscope|opér(?:er|é|ation)", "chant|répét|concert|sopran|ténor|chorist|église|abb|cathédral|orchestr|musi|chef|voix"],
        ["pâte", "patte", /(?<!dans (?:la|une) )(?:la|une|sa|leur) $/, "chiens?\\b|chats?\\b|chienne|chatte|chaton|chiot|vétérinaire|boit(?:e|ait|er)\\b|griffe|oiseau|araignée|lapin", "farine|four|gâteau|pizza|tarte|levure|crêpe|pain|manger|mang|vol|léch|renvers|cuisin|beurre|croquette|dentifrice"],
        ["patte", "pâte", /(?:la|une|cette|sa) $/, "farine|four\\b|levure|pizza|gâteau|tarte|crêpe|boulang|pétri|frigo|rouleau|au frais|lever", "chien|chat|animal|vétérin|griffe|oiseau|poule|canard|cheval|os\\b|poulet|lapin"],
        ["rennes", "rênes", /(?:les|des|sur les) $/, "cavali|galop|jument|poney|cheval|attelage|cocher|au trot", "noël|traîneau|laponi|troupeau|bretagne|neige|ville|train|élan|forêt|parc|nourri|élev"],
        [["cession", "cessions"], (word) => word.replace("cession", "session"), null, "inactivité|connexion|reconnect|navigateur|onglet|ordinateur|rattrapage|stagiaire|mot de passe", "bail|vente|vend|parts?\\b|contrat|notaire|fonds|achet|acquér|propriét|actif|entreprise|droit"],
        ["autel", "hôtel", /(?:un|l'|d'|cet|petit|notre|bon) ?$/, "dorm|chambre|réserv|réception|séjour|vacances|piscine|nuits?\\b|touris|ascenseur|petit-déjeuner|bagage|valise|aéroport", "prêtre|curé|mari|église|sacri|messe|dieu|temple|cierge|bougie|chapelle|pri|statue|fleur|dress|pierre|offrande"],
        ["hôtel", "autel", /(?:vers|sur|derrière|pied de) l'$/, "prêtre|curé|cierge|bénédiction|messe|sacrifi|communion|enfants? de chœur", "chambre|réserv|dorm|nuit|séjour|ville|gare|restaurant|vacances|loge|tourist|arriv|rentr"],
        [["pécheur", "pécheurs"], (word) => word.replace("éch", "êch"), null, "poissons?\\b|filets?\\b|port\\b|bateau|barque|rivière|étang|lac\\b|truite|hameçon|marée|chalut|casier|la ligne|thon|cannes?\\b", "dieu|confess|péché|prêtre|pardon|église|christ|jésus|repent|âme|évangile|apôtre|seigneur"],
        ["tache", "tâche", /(?:une|cette|sa|ma|ta|la|leur|votre|notre) $/, "planning|délégu|déléguer|assign|échéance|logiciel|répart|confi(?:er|é|ée|ait)\\b", "chemis|nappe|lav|savon|encre|vin\\b|sang|huile|graiss|gras|nettoy|frott|rob|tapis|pantalon|peau|peinture|mur|canapé|part|naissance|visage|main|sol\\b|table|café|sauce|écran"],
        ["tâche", "tache", /(?:une|cette|la|petite|grosse) $/, "chemis|nappe|pressing|cravate|détach|pantalon|bicarbonate|moquette", "travail|équipe|chef|projet|confi|difficile|fin|accompli|mission|ménag|achev|liste|repass|lav|rang|suivant|prochain"],
        ["tâches", "taches", /(?:des|les|ces) $/, "chemis|nappe|pressing|cravate|détach|pantalon|bicarbonate|moquette|lessive", "travail|équipe|chef|projet|confi|difficile|fin|accompli|mission|ménag|achev|liste|repass|lav|rang|suivant|prochain|répart|partag"],
        ["poing", "point", /(?:un|le|ce|dernier|premier|au) $/, "ordre du jour|réunion|discu|abord|match|score|dossier|statistique", "serr|frapp|coup|main|lev|tap|visage|fig|table|boxe"],
        ["dessein", "dessin", /(?:un|le|ce|son|mon|du|en|au|cours de) $/, "crayon|feutre|croquis|gomme|coloria?|aquarelle|encadr|esquiss", "roi|divin|dieu|secret|noir|projet|politique|funeste"],
        ["cygne", "signe", /(?:un|bon|mauvais|aucun|ce|faire|fait|le|en) $/, "de la main|sourd|langue|zodiaque|astrolog|de vie|chance|fatigue|malentendant", "lac|étang|plum|oiseau|canard|nag|blanc|aile|ballet"],
        ["signe", "cygne", /(?:un|le|ce|deux) $/, "étang|lac\\b|canard|plumage|plumes\\b|nid\\b|ailes?\\b|nénuphar", "contrat|papier|document|zodiaque|main|vie|annonc|présag"],
        [["dates", "date"], (word) => word.replace("date", "datte"), /(?:des|les|une|de|aux) $/, "figues?\\b|abricots?\\b|palmier|noyaux?\\b|confites?|fourrées?|fruits? secs?", "calendrier|rendez-vous|naissance|réunion|limite|mariage|anniversaire|jour|mois|année"],
        [["amande", "amandes"], (word) => word.replace("amande", "amende"), /(?:une|l'|d'|des|son|mon|cette|payer l') ?$/, "gendarme|polici|police|stationn|contravention|excès|radar|contrôleur|tribunal|pv\\b|verbali", "gâteau|lait|tarte|huile|pâte|noi|recette|chocolat|sucre|kilo|sachet|marché|poudre|croissant|frangipane"],
        [["amende", "amendes"], (word) => word.replace("amende", "amande"), /(?:aux|des|en|l'|d'|une) ?$/, "gâteau|tarte|chocolat|noisettes?\\b|poudre|croissants?\\b|grillées?|frangipane|biscuit|effilées?|pâtissi", "polic|gendarm|payer|euro|stationn|radar|tribunal|infraction|écop|vol"],
        ["porc", "port", /(?:le|au|du|un|ce) $/, "bateaux?\\b|navire|voilier|pêcheur|amarr|quais?\\b|ferry|digue|marina|cargo|docker", "viande|côte|rôti|élev|cochon|bœuf|mang|assiett|ferme|filet|boucher|cui"],
        ["vain", "vin", /(?:du|le|un|de|verre de|ce) $/, "bouteille|verre|rouge|blanc|rosé|cave|vigne|bouchon|sommelier|vendange|tonneau|bordeaux|bourgogne", "effort|espoir|tent|combat|en vain"],
        ["poids", "pois", /(?:petits|à|des) $/, "carottes?\\b|chiches?|cassés?|gourmands?|robe|légumes?\\b|foulard|jardinière|cravate|haricot", "lourd|mesure|kilo|deux|balance|muscul|haltère|perd|pes|lever|soulev"],
        ["pois", "poids", /(?:du|le|son|mon|en|ton|de) $/, "kilos?\\b|balance|régime|maigri|grossi|mincir|haltères?|pes(?:er|é|ait|ée)\\b|grammes?\\b|poids", "petit|chiche|carott|légum|robe|purée|soupe|cassé"],
        ["chant", "champ", /(?:le|un|du|au|ce|son) $/, "tracteur|blé\\b|maïs|labour|vaches?\\b|semé|clôture|colza|tournesol", "chor|oiseau|coq|musi|voix|chœur|chanteu|mélod|entend|écout|cigale|note"],
        ["champ", "chant", /(?:le|du|au|de|un|cours de) $/, "choral|chanteu|mélodi|vocalis|grégorien|karaoké|soprano|rossignol|partition|gospel", "blé|tracteur|vache|maïs|agricult|vision|bataille|ferme|course|herbe|magnét|libre"],
        ["tente", "tante", /(?:ma|ta|sa|notre|votre|leur) $/, "oncle|neveu|nièce|marraine|veuve", "camp|piquet|mont|toile|plant|dorm|sac|pli|sardine|festival|prêt|achet|offert"],
        ["balai", "ballet", /(?:un|le|du|ce|de) $/, "danseu|opéra|chorégraph|tutu|étoile|tchaïkovski|spectacle", "balay|pouss|sorcière|placard|ménage|serpill|poil|pelle|sol\\b"],
        ["ballet", "balai", /(?:un|le|coup de|du|manche à) $/, "poussière|serpillière|ménage|pelle|placard|balay|sorcière|carrelage|miettes?\\b", "dans(?:e|eu)|opéra|chorégr|scène|spectacle|musi"],
        ["laid", "lait", /(?:du|le|de|au) $/, "vache|céréales|bouteille|frigo|biberon|café|crème|fromage|litres?\\b|chocolat|boi(?:t|re|s)\\b|yaourt|traire", "beau|moche|visage|immeuble|batiment|plus laid|chien"],
        ["mur", "mûr", /(?:est|trop|pas|plus|assez|bien|avocat|melon|fruit|encore) $/, "avocat|melon|abricot|cueill|fruit|bananes?\\b|raisin|tomate|mangue|pêche\\b", "peint|briques?|papier|grimp|maison|jardin|colle"],
        ["maire", "mère", /(?:ma|ta|sa) $/, "père|enfants?\\b|bébé|accouch|grand-mère|fils|fille|sœur|frère|maman", "commune|mairie|élu|municip|conseil|ville|village|adjoint|vot|écharpe|maire de"],
        ["pain", "pin", /(?:un|le|vieux|grand|de|du|en) $/, "aiguilles?\\b|sapin|résine|landes|cônes?\\b|écorce|parasol|maritime", "boulang|mang|beurre|farine|four|tranche|baguette|mie|miette|confiture|sésame"],
        ["pin", "pain", /(?:du|le|un|de) $/, "boulang|beurre|farine|tranches?\\b|baguette|miettes?\\b|confiture|grille-pain|croûte|levain|fromage|tartin", "arbre|forêt|aiguille|sapin|résine|bois|planch|parquet|meuble"],
    ].map(([forms, fix, before, other, own]) => ({ forms: [forms].flat(), fix, before: wordStart(before), other: new RegExp(`(?<!\\p{L})(?:${wordEnd(other)})`, "u"), own: new RegExp(`(?<!\\p{L})(?:${wordEnd(own)})`, "u") }));
    const C13HO_FIELD_INDEX = new Map();
    for (const row of C13HO_FIELDS) {
        for (const form of row.forms) {
            C13HO_FIELD_INDEX.set(form, [...(C13HO_FIELD_INDEX.get(form) ?? []), row]);
        }
    }

    // Verbes suivis de « que » et jamais d'une question indirecte.
    const C13HO_QUI_VERBS = new Set(["croire", "penser", "falloir", "paraître", "sembler", "prétendre", "espérer", "supposer"]);

    // Mots qui ouvrent une proposition avec son propre verbe.
    const C13HO_SUBORDINATORS = new Set(["que", "qu'", "qui", "dont", "où", "si", "quand", "lorsque", "lorsqu'", "comme", "puisque", "puisqu'", "quoique", "quoiqu'", "lequel", "laquelle", "lesquels", "lesquelles", "auquel", "auxquels", "duquel", "desquels", "combien", "comment", "pourquoi", "quel", "quelle", "quels", "quelles"]);
    // Verbes après lesquels « que » s'omet à l'oral (« je crois Paul a raison », « regarde la porte est ouverte »).
    const C13HO_LOOSE_VERBS = new Set([...OPINION_VERBS, "regarder", "écouter", "attendre", "falloir", "vouloir", "tenir", "aller"]);
    const C13HO_PRONOUNS = new Set(["je", "j'", "tu", "il", "elle", "on", "nous", "vous", "ils", "elles", "ce", "c'", "ça", "cela", "ceci", "qui", "y", "en", "ne", "n'", "l'", "le", "la", "les", "lui", "leur", "me", "m'", "te", "t'", "se", "s'", "celui", "celle", "ceux", "celles", "tout", "rien", "personne", "chacun"]);
    // Prépositions, déterminants et adverbes que « son » ne peut pas précéder.
    const C13HO_AFTER_SONT = new Set(["des", "dans", "en", "les", "de", "du", "d'", "à", "au", "aux", "sur", "sous", "par", "pour", "alors", "aussi", "donc", "chez", "entre", "avec", "sans", "leurs", "leur", "mes", "ses", "nos", "vos", "ces", "tous", "toutes", "plusieurs", "là", "ici", "souvent", "parfois", "désormais"]);

    function campagne13Homophones(tokens, push, line) {
        const text = (k) => tokens[k]?.lower ?? "";
        const word = (k) => !!tokens[k] && !tokens[k].punct;
        const tight = (a, b) => word(a) && word(b) && /^\s*$/.test(line.slice(tokens[a].end, tokens[b].start));
        // Seulement là où aucune autre règle d'Aria n'a déjà parlé ; « over » remplace ce qu'elle a dit, quand la
        // proposition donne une meilleure forme.
        const add = (token, end, fix, message, rule, over = false) => {
            const results = outils.currentResults;
            if (results.some((r) => r.start < end && token.start < r.end)) {
                if (!over) {
                    return false;
                }
                for (let n = results.length - 1; n >= 0; n--) {
                    if (results[n].start < end && token.start < results[n].end) {
                        results.splice(n, 1);
                    }
                }
            }
            push(token, end, fix, message, `c13_${rule}`);
            return true;
        };
        // Un voisin que Grammalecte accorde ou conjugue à cause de l'homophone : sa remarque tombe avec lui.
        // Celle d'une règle d'Aria déjà passée, de même.
        const quiet = (token, rule) => {
            if (!token) {
                return;
            }
            const results = outils.currentResults;
            results.vetoes.push({ start: token.start, end: token.end, rule });
            for (let n = results.length - 1; n >= 0; n--) {
                if (results[n].start < token.end && token.start < results[n].end && /accord|prep_infinitif|pluriel_nom|sans_verbe|subjonctif$|consigne/.test(results[n].rule) && !/c13_/.test(results[n].rule)) {
                    results.splice(n, 1);
                }
            }
        };
        const headMorph = (t) => (!t || t.punct ? [] : t.text.includes("-") && morph(t).length === 0 ? morph({ text: t.text.split("-")[0], punct: false }) : morph(t));
        const finite = (m) => /:V[^/]*:(Ip|Iq|Is|If|K|Sp|Sq)/.test(m);
        const hasFinite = (t) => headMorph(t).some(finite);
        const agrees = (t, person) => headMorph(t).some((m) => finite(m) && m.includes(`:${person}`));
        const auxiliary = (t) => !!t && (AVOIR_FORMS.has(t.lower) || ETRE_FINITE.has(t.lower));
        const finiteOnly = (t) => !!t && !t.punct && hasFinite(t) && !headMorph(t).some((m) => /:[NAQYPWGDBM]/.test(m) || !/:V/.test(m));
        const sureVerb = (t) => auxiliary(t) || finiteOnly(t);
        const name = (t) => !!t && !t.punct && /^\p{Lu}/u.test(t.text) && !/['’]$/.test(t.text) && (has(t, /:M/) || morph(t).length === 0 || isAcronym(t));
        // Participe qui n'est ni un nom, ni un verbe conjugué, ni un infinitif (« soufflé » est aussi un nom).
        const participle = (t, allowNoun = false) => !!t && !t.punct && !NOT_PARTICIPLE.has(t.lower) && has(t, /:Q/) && !hasFinite(t) && !has(t, /:Y/) && (allowNoun || !has(t, /:N/));
        const strong = (t) => !!t && /^[.!?…;:«»"“”()—–]$/.test(t.text);
        const clauseStartAt = (i) => {
            let s = i;
            while (s > 0 && i - s < C13HO_REACH && !tokens[s - 1].punct && !C13HO_OPENERS.has(text(s - 1))) {
                s--;
            }
            return s;
        };
        const clauseEndAt = (i) => {
            let e = i;
            while (e < tokens.length && e - i < C13HO_REACH && !tokens[e].punct && !["mais", "donc", "car", "que", "qu'", "qui", "dont", "où", "si", "quand", "lorsque", "lorsqu'", "puisque", "puisqu'", "et", "ou", "alors", "puis"].includes(text(e))) {
                e++;
            }
            return e;
        };
        const noSureVerb = (from, to) => {
            for (let k = Math.max(from, to - C13HO_REACH); k < to; k++) {
                if (sureVerb(tokens[k]) && !(k > 0 && ALL_DETS.has(text(k - 1)))) {
                    return false;
                }
            }
            return true;
        };
        // Le groupe [s, e[ est-il un sujet entier ? Déterminant, nom, puis adjectifs et compléments ; prénoms ; ou
        // pronom seul. Rend { pronoun, gender, number, head, bare } ou null. Un mot inconnu passe pour un nom.
        const subjectGroup = (s, e) => {
            if (s >= e || e - s > 9) {
                return null;
            }
            const first = text(s);
            if (e - s === 1 && ["il", "elle", "on", "ça", "cela", "tout", "chacun", "chacune", "personne", "quelqu'un", "ils", "elles"].includes(first)) {
                return { pronoun: first, gender: first === "elle" || first === "elles" ? "f" : "m", number: /^(?:ils|elles)$/.test(first) ? "p" : "s", head: s };
            }
            if (name(tokens[s])) {
                return tokens.slice(s, e).every((t) => name(t)) && e - s <= 3 ? { gender: null, number: "s", head: s } : null;
            }
            if (first === "tout" && ["le", "la", "l'", "mon", "notre", "votre"].includes(text(s + 1))) {
                return subjectGroup(s + 1, e);
            }
            if (!ALL_DETS.has(first) && !/^(?:deux|trois|quatre|cinq|six|sept|huit|dix|chaque|aucun|aucune)$/.test(first)) {
                return null;
            }
            let head = -1;
            for (let k = s + 1; k < e; k++) {
                const t = tokens[k];
                if (t.punct || (sureVerb(t) && !has(t, /:Y/)) || (has(t, /:Y/) && !has(t, /:[NA]/) && text(k - 1) !== "de") || CLITICS.has(t.lower) && !ALL_DETS.has(t.lower) && t.lower !== "en") {
                    return null;
                }
                const nounLike = has(t, /:N/) || name(t) || (morph(t).length === 0 && /^\p{L}/u.test(t.text));
                if (head < 0 && nounLike && !(has(t, /:A/) && word(k + 1) && k + 1 < e && has(tokens[k + 1], /:N/) && !PREPOSITIONS.has(text(k + 1)) && !["petit", "petite"].includes(text(k - 1)))) {
                    head = k;
                } else if (!nounLike && !has(t, /:[AQ]/) && !(has(t, /:Y/) && text(k - 1) === "de") && !ALL_DETS.has(t.lower) && !PREPOSITIONS.has(t.lower) && !/^\d/.test(t.text) && !["et", "ou", "h"].includes(t.lower)) {
                    return null;
                }
            }
            if (head < 0 || PREPOSITIONS.has(text(e - 1)) || ALL_DETS.has(text(e - 1))) {
                return null;
            }
            const number = DET_SING.has(first) || ["chaque", "aucun", "aucune"].includes(first) ? "s" : "p";
            const gender = nounGender(tokens[head].text) ?? (["la", "une", "cette", "ma", "ta", "sa", "aucune"].includes(first) ? "f" : ["le", "un", "ce", "cet", "du", "aucun"].includes(first) ? "m" : null);
            return { gender, number, head, definite: C13HO_DEFINITE.has(first) || !ALL_DETS.has(first), start: s, end: e };
        };
        // Sujet de la forme écrite en i : juste avant elle, ou avant une incise entre deux virgules.
        // (« mais aujourd'hui la ligne… » : un adverbe ou un moment avant le sujet ne le cache pas.)
        const groupAt = (i) => {
            let s = clauseStartAt(i);
            while (s < i - 1 && !subjectGroup(s, i) && (isAdverb(tokens[s]) || ["hier", "aujourd", "'", "hui", "demain", "soir", "matin"].includes(text(s)) || (text(s) === "ce" && ["soir", "matin", "midi"].includes(text(s + 1))))) {
                s++;
            }
            return subjectGroup(s, i);
        };
        const subjectOf = (i) => {
            if (text(i - 1) === ",") {
                let c = i - 2;
                while (c > 0 && i - c <= 10 && tokens[c].text !== "," && !strong(tokens[c])) {
                    c--;
                }
                if (c <= 0 || tokens[c].text !== "," || c === i - 2) {
                    return null;
                }
                const group = groupAt(c);
                return group && { ...group, incise: [c + 1, i - 1] };
            }
            return groupAt(i);
        };
        const skipAdverbs = (k) => {
            let n = k;
            while (n < k + 4 && word(n) && (C13HO_ADVERBS.has(text(n)) || (/ment$/.test(text(n)) && isAdverb(tokens[n]) && !has(tokens[n], /:[NA]/)))) {
                n++;
            }
            return n;
        };
        // L'incise parle d'autre chose que d'une qualité du sujet (« La table, vieille, et bancale »).
        const plainIncise = ([a, b]) => C13HO_INCISE.has(text(a)) || /^\p{L}+-(?:t-)?(?:il|elle|on)$/u.test(text(a));

        // 1. « et » → « est » : la proposition a un sujet, « et », puis un participe ou un adjectif accordé avec
        //    ce sujet, et aucun verbe jusqu'à sa fin. « La table en bois et cirée », « La maison ancienne et
        //    rénovée » (deux qualités) restent : le mot avant « et » doit être un nom, pas une matière.
        const etEst = (i) => {
            const subject = subjectOf(i);
            if (!subject || subject.number !== "s" || !(subject.pronoun || subject.gender || name(tokens[subject.head])) || (subject.start !== undefined && !subject.definite) || (subject.incise && !plainIncise(subject.incise))) {
                return;
            }
            if (["on", "chacun", "chacune", "personne", "quelqu'un"].includes(subject.pronoun)) {
                return;
            }
            const last = subject.incise ? subject.incise[0] - 2 : i - 1;
            // (« son cristallin et aigu », « l'un passif et ténébreux », « Martial et inflexible » : deux adjectifs.)
            const qualifier = has(tokens[last], /:A/) && !(last !== subject.head && ALL_DETS.has(text(last - 1)));
            if (!subject.pronoun && !subject.incise && qualifier && has(tokens[i + 1], /:A/) || text(i + 1) === "lui") {
                return;
            }
            if (!subject.pronoun && !subject.incise && has(tokens[last], /:[AQ]/) && !ALL_DETS.has(text(last - 1)) && !["de", "d'"].includes(text(last - 1)) && !name(tokens[last]) && last !== subject.head) {
                return;
            }
            // (Une matière, ou une qualité du sujet déjà donnée : « La boîte embarquée dans l'appareil et scellée ».)
            if (text(last - 1) === "en" || (!subject.pronoun && !subject.incise && tokens.slice(subject.head + 1, i).some((u) => has(u, /:Q/) && !has(u, /:N/)))) {
                return;
            }
            // (Un prénom après une virgule termine une énumération : « de Paul, Marie et Clément ».)
            if (name(tokens[subject.head]) && subject.start === undefined && !subject.pronoun && !(subject.head === 0 || strong(tokens[subject.head - 1]) || C13HO_OPENERS.has(text(subject.head - 1)))) {
                return;
            }
            const k = skipAdverbs(i + 1);
            const t = tokens[k];
            if (!t || t.punct || (text(i + 1) === "pas" || text(i + 1) === "même")) {
                return;
            }
            const agreed = morph(t).some((m) => /:[AQ]/.test(m) && /:[si]/.test(m) && (subject.gender === null || new RegExp(`:[${subject.gender}e]`).test(m)));
            const located = ["en", "au", "aux", "dans", "chez", "sous", "sur"].includes(t.lower) && k > i + 1;
            const inState = t.lower === "en" && ["panne", "retard", "travaux", "vacances", "congé", "réunion", "cours", "vente", "ligne", "ruine", "ruines", "feu", "colère", "danger", "service", "grève", "rupture", "forme", "fleurs", "fleur", "déplacement", "arrêt", "bois", "pierre", "métal", "plastique", "désordre", "règle", "train", "charge", "place", "attente", "route", "chemin"].includes(text(k + 1));
            if (inState || located) {
                if (noSureVerb(k, clauseEndAt(k))) {
                    add(tokens[i], tokens[i].end, "est", MESSAGES.est, "et_est");
                }
                return;
            }
            if (!agreed || /^\p{Lu}/u.test(t.text) || ALL_DETS.has(t.lower) || PREPOSITIONS.has(t.lower) || (hasFinite(t) && !has(t, /:Q/) && !endOrPunct(tokens[k + 1])) || (has(t, /:N/) && k === i + 1 && !subject.pronoun && !has(t, /:Q/) && !C13HO_STATES.test(t.lower))) {
                return;
            }
            const after = tokens[k + 1];
            const closes = endOrPunct(after) || PREPOSITIONS.has(after.lower) || isAdverb(after) || ["et", "ou", "mais", "donc", "car", "que", "qu'", "quand", "depuis", "jusqu'", "jusque", "le", "la", "ce", "cette", "hier", "demain", "aujourd'hui", "se", "s'", "me", "par", "parce"].includes(after.lower) || TIME_WORDS.has(after.lower) || (has(t, /:Q/) && has(after, /:Y/));
            if (!closes || (["le", "la"].includes(after?.lower) && !/^\d/.test(text(k + 2)) && !TIME_NOUNS.has(text(k + 2)) && !["premier", "dernier", "prochain"].includes(text(k + 2)))) {
                return;
            }
            const end = clauseEndAt(k + 1);
            // Le verbe vient après la virgule (« La façade du port et repeinte, brille ») : « et » reste possible.
            const late = tokens[end]?.text === "," && ((sureVerb(tokens[end + 1]) && agrees(tokens[end + 1], "3s")) || (CLITICS.has(text(end + 1)) && sureVerb(tokens[end + 2])));
            if (noSureVerb(k + 1, end) && !late && !(text(end) === "et" && sureVerb(tokens[end + 1]))) {
                add(tokens[i], tokens[i].end, "est", MESSAGES.est, "et_est");
            }
        };

        // 2. « à » → « a » : un sujet, « à », puis un participe (jamais bon après la préposition), ou un nom de
        //    locution après « il », « elle », « on » (« il à raison »). La proposition n'a pas d'autre verbe avant.
        const aAvoir = (i) => {
            const subject = subjectOf(i);
            // (« l'insonorisation laisse à désiré » : « laisse » est le verbe, la faute est sur l'infinitif.)
            if (!subject || subject.number !== "s" || (!subject.pronoun && !subject.incise && hasFinite(tokens[i - 1]) && !ALL_DETS.has(text(i - 2)))) {
                return;
            }
            const k = skipAdverbs(i + 1);
            const t = tokens[k];
            // (« en fuite, à couvert ».)
            if (t?.lower === "couvert") {
                return;
            }
            // (« Le rapport, à collé dans un courriel », « une question à cliqué » : l'infinitif est aussi possible.)
            if (/é$/.test(t?.text ?? "") && !ALL_DETS.has(text(k + 1)) && (subject.incise || ["ou", "et"].includes(text(i - 1)) || tokens.slice(clauseStartAt(i), i).some((u) => u.lower === "à"))) {
                return;
            }
            const sure = participle(t) || (participle(t, true) && !subject.pronoun === false) || (participle(t, true) && (endOrPunct(tokens[k + 1]) || ALL_DETS.has(text(k + 1)) || PREPOSITIONS.has(text(k + 1))) && !["passé", "fond"].includes(t.lower));
            const idiom = ["il", "elle", "on"].includes(subject.pronoun) && k === i + 1 && (C13HO_AVOIR_NOUNS.has(text(k)) || C13HO_AVOIR_NOUNS.has(text(k) + text(k + 1)));
            if ((sure && !has(tokens[i - 1], /:[AQ]/)) || (sure && subject.incise) || idiom) {
                add(tokens[i], tokens[i].end, "a", MESSAGES.a, "a_avoir");
                quiet(t, /ppas|infi|conf_à_a/);
            }
        };

        // 3. « on » → « ont » : « on » n'est jamais suivi d'un participe seul ; avec un nom pluriel avant lui dans
        //    la proposition, même mal accordé avec son déterminant (« Leur valises on été perdues »), c'est « ont ».
        const onOnt = (i) => {
            const k = skipAdverbs(i + 1);
            if (k > i + 1 && ["pas", "plus", "jamais", "rien"].includes(text(k - 1)) && !tight(i, i + 1)) {
                return;
            }
            const t = tokens[k];
            const sure = (t?.lower === "été" && has(tokens[k + 1], /:[AQ]/)) || participle(t) || (participle(t, true) && ALL_DETS.has(text(k + 1)));
            if (!sure) {
                return;
            }
            const from = text(i - 1) === "," ? (subjectOf(i)?.incise?.[0] ?? 0) - 1 : i;
            if (from <= 0) {
                return;
            }
            const s = clauseStartAt(from);
            const plural = tokens.slice(s, from).some((u, n) => noun(u, "p") && !noun(u, "s") && !(n > 0 && PREPOSITIONS.has(text(s + n - 1)) && n > 1) && !TIME_NOUNS.has(u.lower.replace(/s$/, "")));
            if (plural && !PREPOSITIONS.has(text(s)) && noSureVerb(s, from)) {
                add(tokens[i], tokens[i].end, "ont", MESSAGES.ont, "on_ont");
                quiet(t, /conj_on|ppas/);
            }
        };

        // 4. Déterminant écrit « t'es », « c'est », « s'est », « m'est » : ces formes demandent un attribut au
        //    singulier. Devant un nom qui n'est qu'au pluriel (au besoin après un adjectif ou un nombre) : « tes »,
        //    « ces », « ses ». « T'es amis avec lui ? », « C'est vacances ! » (en tête, sans verbe après) restent.
        const pluralNoun = (t) => !!t && !t.punct && !PREPOSITIONS.has(t.lower) && morph(t).some((m) => /:N/.test(m) && /:p(?=[:/]|$)/.test(m)) && !morph(t).some((m) => /:N/.test(m) && /:[si](?=[:/]|$)/.test(m));
        const pluralNounAfter = (k) => {
            let n = k;
            while (n < k + 3 && word(n) && !pluralNoun(tokens[n]) && ((has(tokens[n], /:A/) && has(tokens[n], /:[pi]/)) || /^(?:\d+|deux|trois|quatre|cinq|six|dix|vingt)$/.test(text(n)))) {
                n++;
            }
            // (« nouvelles coordonnées » : l'adjectif qui est aussi un nom, suivi du vrai nom.)
            if (word(n + 1) && has(tokens[n], /:A/) && pluralNoun(tokens[n + 1]) && !hasFinite(tokens[n + 1])) {
                n++;
            }
            const t = tokens[n];
            // (Un nom qui est aussi un adjectif ou un participe, « parents » : il faut un verbe au pluriel après lui, ou
            // la fin du groupe après un verbe : « embrasse tes parents ».)
            const alone = n === k && has(t, /:[AWQ]/);
            const follower = tokens[n + 1];
            const proven = !alone || agrees(follower, "3p") || (CLITICS.has(text(n + 1)) && agrees(tokens[n + 2], "3p")) || (word(k - 3) && !C13HO_OPENERS.has(text(k - 3)) && has(tokens[k - 3], /:V/));
            return pluralNoun(t) && /^\p{Ll}/u.test(t.text) && proven ? n : -1;
        };
        const determinerFor = (i) => {
            const letter = text(i);
            const verb = tokens[i + 1];
            if (verb?.lower !== (letter === "t'" ? "es" : "est") || !tight(i, i + 1)) {
                return;
            }
            const prev = tokens[i - 1];
            const opening = i === 0 || prev.punct || C13HO_OPENERS.has(prev.lower);
            const flag = (fix, message) => {
                add(tokens[i], verb.end, fix, message, "determinant", true);
                quiet(tokens[i + 2], /ppas|conj|gn_/);
            };
            if (letter === "m'") {
                // « m'est » demande un participe ou un adjectif : devant un déterminant, c'est le verbe mettre.
                const subject = text(i - 1);
                if (word(i + 2) && (ALL_DETS.has(text(i + 2)) || (subject === "je" && !participle(tokens[i + 2], true))) && prev && !prev.punct && subject !== "il" && !["ce", "qui"].includes(subject)) {
                    flag(["je", "tu"].includes(subject) ? "mets" : "met", "Ici, c'est le verbe mettre (je mets, il met). « m'est » = me + est (l'idée m'est venue).");
                }
                return;
            }
            // (« L'assemblée s'est tenue » : un nom puis un participe, c'est bien le verbe pronominal.)
            if (letter === "s'" && has(prev, /:N/) && has(tokens[i + 2], /:Q/)) {
                return;
            }
            const n = pluralNounAfter(i + 2);
            const governed = prev && !prev.punct && (["avec", "dans", "de", "chez", "sur", "sous", "pour", "sans", "par", "à", "contre", "vers", "tous", "toutes"].includes(prev.lower));
            if (n < 0 && !(letter === "t'" && governed && word(i + 2) && noun(tokens[i + 2], null) && !has(tokens[i + 2], /:[AQ]/))) {
                return;
            }
            const later = n >= 0 && (sureVerb(tokens[n + 1]) || agrees(tokens[n + 1], "3p") || (CLITICS.has(text(n + 1)) && agrees(tokens[n + 2], "3p")));
            if (letter === "t'") {
                if (!(n === i + 2 && ["avec", "depuis", "?", "ou"].includes(tokens[n + 1]?.lower ?? "") && opening)) {
                    flag("tes", "Devant un nom, c'est le déterminant « tes » (tes clés). « t'es » = tu es.");
                }
                return;
            }
            // (« c'est » en tête : « C'est frites ce soir » ; il faut alors un verbe après le nom.)
            const verbBefore = prev && !prev.punct && (hasFinite(prev) || has(prev, /:[QYP]/)) && !C13HO_OPENERS.has(prev.lower);
            if (letter === "c'" ? !(governed || verbBefore || (opening && later)) : !(governed || (verbBefore && !["qui", "il", "elle", "on"].includes(prev.lower)))) {
                return;
            }
            // Le possesseur est là (« elle a perdu… ») : « ses » ; sinon « ces » d'abord.
            const s = clauseStartAt(i);
            const owner = tokens.slice(Math.max(0, s - 1), i).some((t) => ["elle", "on"].includes(t.lower) || (t.lower === "il" && !tokens.some((u) => /^(?:manquer|falloir|rester)$/.test(verbLemmas(u)[0] ?? "")))) || name(tokens[s]) || C13HO_DEFINITE.has(text(s));
            const liked = prev && verbLemmas(prev).some((l) => ["adorer", "aimer", "détester", "connaître", "voir", "regarder", "manquer", "apprécier"].includes(l));
            const own = letter === "s'" || (owner && !liked && !["pour", "dans"].includes(prev?.lower));
            flag(own ? ["ses", "ces"] : ["ces", "ses"], "Devant un nom au pluriel, c'est un déterminant (ces livres, ses livres). « c'est » = cela est.");
        };

        // 5. Subjonctif de l'auxiliaire avoir : « Je doute qu'il est reçu ta lettre » → ait. L'indicatif ne va pas
        //    après ces mots ; le verbe a son complément d'objet après lui, ou ne se conjugue pas avec « être ».
        const flags = (t) => morph(t).filter((m) => /:Q/.test(m)).map((m) => /:V\d_([^:/]{7})/.exec(m)?.[1] ?? "");
        const subjunctive = (i) => {
            let q = i - 1;
            while (q >= 0 && i - q <= 7 && !tokens[q].punct && !["que", "qu'", "quoique", "quoiqu'"].includes(text(q))) {
                q--;
            }
            if (q < 0 || !["que", "qu'", "quoique", "quoiqu'"].includes(text(q))) {
                return;
            }
            const subject = subjectGroup(q + 1, i);
            const person = q === i - 2 && ["je", "j'", "tu", "nous", "vous"].includes(text(i - 1));
            if (!subject && !person) {
                return;
            }
            const before = tokens[q - 1];
            const conj = /^quoiqu/.test(text(q));
            // (Verbe d'avant, au besoin derrière « pas », « bien » : « je ne crois pas que ».)
            let v = q - 1;
            while (v > q - 4 && v > 0 && ["pas", "plus", "bien", "vraiment", "guère", "du", "tout", "beaucoup"].includes(text(v)) && !(v === q - 1 && text(v) === "bien" && !hasFinite(tokens[v - 1]))) {
                v--;
            }
            const lemmas = headMorph(tokens[v]).filter((m) => /:V/.test(m)).map(lemmaOf);
            const negated = tokens.slice(Math.max(0, v - 4), v).some((t) => ["ne", "n'"].includes(t.lower));
            const asked = /-(?:tu|vous|il|elle|on)$/.test(text(v));
            const states = C13HO_SUBJ_ADJECTIVES.has(before?.lower) && tokens.slice(Math.max(0, q - 5), q).some((t) => ETRE_FINITE.has(t.lower) || /^trouv/.test(t.lower) || t.lower === "suis" || t.lower === "dommage");
            const trigger = conj || (C13HO_SUBJ_WORDS.has(before?.lower) && !(before.lower === "ce" && text(q - 2) !== "jusqu'à") && !(before.lower === "bien" && (sureVerb(tokens[q - 2]) || hasFinite(tokens[q - 2]))) && !(["moins", "non"].includes(before.lower) && text(q - 2) !== "à" && before.lower === "moins"))
                || states || lemmas.some((l) => C13HO_SUBJ_VERBS.has(l)) || (text(v) === "peut" && text(v - 1) === "se")
                || (lemmas.some((l) => C13HO_OPINION.has(l)) && (negated || asked));
            if (!trigger) {
                return;
            }
            const k = skipAdverbs(i + 1);
            const t = tokens[k];
            // (« qu'il est raison », « qu'il est les moyens » : un nom que seul « avoir » régit, ou un pluriel après un
            // sujet singulier.)
            const owned = t && !t.punct && (C13HO_AVOIR_NOUNS.has(text(k)) || C13HO_AVOIR_NOUNS.has(text(k) + text(k + 1)) || (["est", "es", "suis"].includes(text(i)) && ["les", "des", "mes", "tes", "ses"].includes(t.lower) && noun(tokens[k + 1], "p") && !noun(tokens[k + 1], "s")));
            if (owned) {
                add(tokens[i], tokens[i].end, C13HO_AVOIR_SUBJ[text(i)], "Subjonctif du verbe avoir après « que » ici (bien qu'il ait raison) ; « est » est l'indicatif du verbe être.", "subjonctif_ait", true);
                return;
            }
            if (!t || t.punct || !has(t, /:Q/)) {
                return;
            }
            const kinds = flags(t);
            if (!kinds.length || kinds.every((f) => f[5] === "e") || verbLemmas(t).some((l) => ["passer", "monter", "descendre", "sortir", "rentrer", "retourner"].includes(l) && !ALL_DETS.has(text(k + 1)))) {
                return;
            }
            const object = ALL_DETS.has(text(k + 1)) || ["l'", "un", "une", "des", "deux", "trois", "quatre", "que", "qu'"].includes(text(k + 1)) || (["de", "d'", "à"].includes(text(k + 1)) && has(tokens[k + 2], /:Y/));
            const intransitive = kinds.every((f) => f[1] !== "t") || ["plu", "été", "eu", "travaillé", "dormi", "marché"].includes(t.lower);
            const mismatch = subject && (subject.gender === "f" || subject.number === "p") && morph(t).filter((m) => /:Q/.test(m)).every((m) => /:m:s/.test(m));
            if (!object && !intransitive && !mismatch) {
                return;
            }
            add(tokens[i], tokens[i].end, C13HO_AVOIR_SUBJ[text(i)], "Subjonctif du verbe avoir après « que » ici (bien qu'il ait plu) ; « est » est l'indicatif du verbe être.", "subjonctif_ait", true);
            quiet(t, /ppas|plus_plu/);
        };

        // 6. « s'est », « ses », « ces », « sait » → « c'est », là où rien ne peut être leur sujet ni leur nom : au
        //    début d'une proposition, au besoin après une formule (« et en plus », « Bon, »), devant un attribut.
        //    « Marie est entrée, puis s'est assise », « ses bons souvenirs », « Dieu sait » restent.
        const cEst = (i) => {
            const pronominal = text(i) === "s'";
            const width = pronominal ? 2 : 1;
            if (!word(i + width) || !tight(i + width - 1, i + width)) {
                return;
            }
            let s = i;
            while (s > 0 && !tokens[s - 1].punct && C13HO_LEAD.has(text(s - 1))) {
                s--;
            }
            if (s > 0 && !tokens[s - 1].punct) {
                return;
            }
            if (["de", "d'", "du", "au", "pour", "en"].includes(text(i - 1)) || (text(i - 1) === "fait" && text(i - 2) !== "en") || (["que", "qu'"].includes(text(i - 1)) && pronominal && s > 0)) {
                return;
            }
            const k = skipAdverbs(i + width);
            const t = tokens[k];
            const end = clauseEndAt(i + width);
            const flag = () => {
                const last = pronominal ? tokens[i + 1] : tokens[i];
                add(tokens[i], last.end, "c'est", MESSAGES.cest, "cest", true);
                quiet(t, /infi|ppas|conj/);
            };
            const fixed = ["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche", "moi", "toi", "lui", "pourquoi", "parce", "comme", "dommage", "ça", "là", "ici", "demain", "aujourd'hui"].includes(text(i + width));
            const allDone = text(i + width) === "tout" && (endOrPunct(tokens[i + width + 1]) || ["pour", "ce", "bon", "simple", "neuf"].includes(text(i + width + 1)));
            if (pronominal) {
                // Un verbe pronominal a son participe : aucun jusqu'à la fin de la phrase, ni mot inconnu.
                let stop = i + 2;
                while (stop < tokens.length && stop - i < C13HO_REACH && !/^[.!?…;:]$/.test(tokens[stop].text)) {
                    stop++;
                }
                const silent = tokens.slice(i + 2, stop).every((u) => u.punct || (!has(u, /:[QY]/) && morph(u).length > 0));
                const attribute = t && !t.punct && has(t, /:A/) && !has(t, /:Q/) && morph(t).some((m) => /:A/.test(m) && /:[me]/.test(m) && /:[si]/.test(m));
                if ((silent && (fixed || allDone || (attribute && noSureVerb(k + 1, end)))) || (allDone && s === 0) || (allDone && endOrPunct(tokens[i + 3]))) {
                    flag();
                }
                return;
            }
            const masculine = (u) => morph(u).some((m) => /:[AQ]/.test(m) && /:[me]/.test(m) && /:[si]/.test(m)) && !hasFinite(u);
            if (text(i) === "sait") {
                if (tokens[i - 1]?.text === "»") {
                    return;
                }
                if (s === i && i > 0 && tokens[i - 1].text === "," && !(fixed || allDone) && !(masculine(t) && has(t, /:Q/))) {
                    return;
                }
                if (fixed || allDone || (masculine(t) && !has(t, /:Y/)) || (["le", "la", "l'", "un", "une", "mon", "ma"].includes(text(i + 1)) && s === i && i === 0 && noSureVerb(i + 2, end))) {
                    flag();
                }
                return;
            }
            // « ces », « ses » : aucun nom après l'adjectif, qui ne peut pas être lui-même un nom au pluriel.
            const plural = t && !t.punct && (morph(t).some((m) => /:N/.test(m) && /:[pi]/.test(m)) || noun(tokens[k + 1], "p"));
            const alone = endOrPunct(tokens[k + 1]) || PREPOSITIONS.has(text(k + 1)) || ["que", "qu'", "et", "mais", "quand", "pour"].includes(text(k + 1)) || isAdverb(tokens[k + 1]);
            const singular = t && !t.punct && masculine(t) && !morph(t).some((m) => /:[NAQ]/.test(m) && /:p/.test(m));
            if (fixed || allDone || (!plural && masculine(t) && (alone || singular) && noSureVerb(k + 1, end))) {
                flag();
            }
        };

        // 7. « a » → « à ». Après « a », ni « qui » ni « quoi » sans sujet pronom, ni infinitif ; après un nom au
        //    pluriel, « a » ne s'accorde pas ; un objet et son usage (« caisse à outils ») ; les locutions en « à ».
        const aPreposition = (i) => {
            const prev = tokens[i - 1];
            const next = tokens[i + 1];
            if (tokens[i].text !== "a" || !word(i + 1) || LATIN_A.has(next.lower)) {
                return;
            }
            const subject = prev && !prev.punct && (["il", "elle", "on", "qui", "y", "ça", "cela", "ceci", "n'", "ne", "l'", "m'", "t'", "lui", "leur", "en", "nous", "vous", "les", "la", "le", "tout", "chacun", "personne", "quelqu'un", "je", "tu", "celui", "celle", "que", "qu'", "ce", "c'"].includes(prev.lower));
            const flag = (message = "Ici, « a » n'a pas de sujet ou ne peut pas être le verbe avoir : c'est la préposition « à ».") => {
                add(tokens[i], tokens[i].end, "à", message, "a_preposition", false);
                quiet(next, /ppas|conf_à_a/);
            };
            if (subject || i === 0) {
                return;
            }
            const pureInfinitive = has(next, /:Y/) && !has(next, /:[NAQ]/);
            const plural = noun(prev, "p") && !noun(prev, "s") && !hasFinite(prev);
            const s = clauseStartAt(i);
            const relative = tokens.slice(Math.max(0, i - 8), i).some((t) => ["que", "qu'", "qui", "dont", "où", "celui", "celle", "lequel"].includes(t.lower));
            if (["qui", "quoi", "laquelle", "lequel", "lesquels", "lesquelles"].includes(next.lower)) {
                flag();
            } else if (pureInfinitive && (plural || (text(i - 1) === "rien" && !tokens.slice(s, i).some((t) => t.lower === "ne")) || (noun(prev, null) && !noSureVerb(s, i - 1)) || (endOrPunct(prev) && !relative && !(prev.text === "," && !noSureVerb(tokens.findLastIndex((t, n) => n < i - 1 && strong(t)) + 1, i - 1))))) {
                flag("Devant un infinitif, c'est la préposition « à » (rien à signaler, une porte à peindre).");
            } else if (C13HO_A_COMPOUNDS.has(prev.lower) && has(next, /:N/) && !has(next, /:[GQ]/) && !C13HO_AVOIR_NOUNS.has(next.lower) && !["lieu", "droit", "accès", "pour"].includes(next.lower) && !ALL_DETS.has(next.lower) && !relative) {
                flag("Entre deux noms (une caisse à outils, une tasse à café) : la préposition « à ».");
            } else if (next.lower === "la" && ((C13HO_A_LA.has(text(i + 2)) && !["place", "fois", "suite"].includes(text(i + 2))) || (text(i + 2) === "main" && has(prev, /:[AQ]/) && endOrPunct(tokens[i + 3]))) && !relative) {
                flag();
            } else if ((C13HO_A_LOCUTIONS.has(next.lower) || C13HO_A_LOCUTIONS.has(next.lower + text(i + 2))) && !relative && !(next.lower === "partir" && !["de", "d'", "du", "des"].includes(text(i + 2))) && !(next.lower === "peine" && !prev.punct) && !(next.lower === "tort" && !prev.punct) && !(next.lower === "jamais")) {
                flag();
            } else if (!relative && has(prev, /:Q/) && !has(prev, /:N/) && tokens.slice(s, i - 1).some((t) => auxiliary(t)) && !has(next, /:Q/)) {
                flag("Le verbe est déjà là (est passé, a réduit) : ici, c'est la préposition « à ».");
            }
        };

        // 8. « qu'elle » → « quelle » : en tête d'une question, devant « être » et un groupe nominal (« Qu'elle est la
        //    date limite ? »), ou après « se demander ». L'inverse après « ce » (« ce quelle était »).
        const quelle = (i) => {
            if (text(i) === "qu'") {
                const plural = text(i + 1) === "elles";
                let e = i;
                while (e < tokens.length && e - i < C13HO_REACH && !/^[.!?…;]$/.test(tokens[e].text)) {
                    e++;
                }
                const question = tokens[e]?.text === "?" && !tokens.slice(i, e).some((t) => t.text === ",");
                const asks = i > 0 && verbLemmas(tokens[i - 1]).some((l) => ["demander", "ignorer", "préciser"].includes(l));
                if (["est", "sont", "était", "étaient", "sera", "seront", "serait"].includes(text(i + 2)) && ALL_DETS.has(text(i + 3)) && !C12HO_SUPERLATIVE.has(text(i + 4))
                    && (((i === 0 || strong(tokens[i - 1])) && question) || asks)) {
                    add(tokens[i], tokens[i + 1].end, plural ? "quelles" : "quelle", "« quelle est la date ? » : « quelle » interroge sur le nom. « qu'elle » = que + elle, sujet d'un verbe.", "quelle_nom", true);
                    quiet(tokens[i + 2], /conj|S[pq]/);
                }
                // « je ne sais pas qu'elle robe choisir » : un nom, puis un infinitif ou un sujet, et « elle » n'a pas de verbe.
                const named = tokens[i + 2];
                if (i > 0 && (!hasFinite(named) || text(i - 1) === "pas" || sureVerb(tokens[i - 1])) && noun(named, plural ? "p" : "s") && !has(named, /:[GW]/) && (nounGender(named.text) ?? "f") === "f" && ((has(tokens[i + 3], /:Y/) && !has(tokens[i + 3], /:[NA]/)) || ["je", "j'", "tu", "nous", "vous", "ils"].includes(text(i + 3)))) {
                    add(tokens[i], tokens[i + 1].end, plural ? "quelles" : "quelle", "Devant un nom, « quelle » en un mot (quelle robe choisir ?). « qu'elle » = que + elle, sujet d'un verbe.", "quelle_nom", true);
                }
            } else if (i > 1 && noun(tokens[i - 1], null) && !tokens[i - 1].punct && (!hasFinite(tokens[i - 1]) || ALL_DETS.has(text(i - 2))) && agrees(tokens[i + 1], /s$/.test(text(i)) ? "3p" : "3s") && sureVerb(tokens[i + 2]) && !CLITICS.has(text(i + 1))) {
                // « la bague quelle porte vient de sa grand-mère » : deux verbes, le premier dans une relative.
                add(tokens[i], tokens[i].end, /s$/.test(text(i)) ? "qu'elles" : "qu'elle", MESSAGES.quelle, "quel_quelle", true);
                quiet(tokens[i + 1], /gn_|conf/);
            } else if (i > 2 && endOrPunct(tokens[i + 1]) && !tokens[i - 1].punct && (has(tokens[i - 1], /:A/) || isAdverb(tokens[i - 1])) && tokens.slice(Math.max(0, i - 4), i).some((t) => ["plus", "moins", "aussi", "mieux"].includes(t.lower)) && tokens[i + 1]?.text !== "?") {
                // « il est plus patient quelle. » : le second terme de la comparaison.
                add(tokens[i], tokens[i].end, /s$/.test(text(i)) ? "qu'elles" : "qu'elle", MESSAGES.quelle, "quel_quelle", true);
            } else if (text(i - 1) === "ce" && word(i + 1) && (hasFinite(tokens[i + 1]) || CLITICS.has(text(i + 1)))) {
                add(tokens[i], tokens[i].end, /s$/.test(text(i)) ? "qu'elles" : "qu'elle", MESSAGES.quelle, "quel_quelle");
            }
        };

        const nounOnly = (t, number) => !!t && !t.punct && noun(t, number) && !has(t, /:[AQGW]/);

        // 9. « tous » → « tout » : sujet d'un verbe au singulier (« où tous va de travers »), ou locution figée.
        const tousTout = (i) => {
            let k = i + 1;
            while (k < i + 4 && CLITICS.has(text(k))) {
                k++;
            }
            const verb = tokens[k];
            const place = i === 0 || tokens[i - 1].punct || C13HO_OPENERS.has(text(i - 1));
            // (« Tous venait » : « venaient » se prononce pareil, la faute est plutôt sur le verbe.)
            const singular = verb && !verb.punct && (!/(?:ait|e)$/.test(verb.lower) || (/ait$/.test(verb.lower) && i > 0 && !tokens[i - 1].punct) || ["se", "s'"].includes(text(k - 1))) && agrees(verb, "3s") && !agrees(verb, "3p") && (k > i + 1 || sureVerb(verb) || !has(verb, /:[NAQ]/)) && !["l'", "le", "la", "les"].includes(text(i + 1));
            const plural = tokens.slice(Math.max(0, i - 8), i).some((t) => ["nous", "vous", "ils", "elles", "les", "leur", "eux", "ces", "on"].includes(t.lower) || DET_PLUR.has(t.lower));
            const two = `${text(i + 1)} ${text(i + 2)}`;
            // (« tous de même genre » : la locution finit là.)
            const idiom = !(two === "de même" && noun(tokens[i + 3], null)) && ["à fait", "à coup", "de suite", "de même", "à l'heure", "au plus", "au moins", "d' abord", "en bas"].includes(two) || (["simplement", "compris"].includes(text(i + 1))) || (text(i + 1) === "droit" && endOrPunct(tokens[i + 2]));
            // (« tous l'été » : l'article puis un nom, pas un pronom, « tous l'ont vu ».)
            const local = tokens.slice(clauseStartAt(i), i).some((t) => ["nous", "vous", "ils", "elles", "les", "leur", "eux", "ces", "on"].includes(t.lower) || DET_PLUR.has(t.lower));
            const whole = !local && text(i + 1) === "l'" && noun(tokens[i + 2], "s") && (!hasFinite(tokens[i + 2]) || text(i + 2) === "été") && !(text(i + 2) === "été" && has(tokens[i + 3], /:Q/));
            // (« je t'expliquerai tous demain », « le bébé met tous à la bouche » : complément d'un verbe au singulier,
            // sans rien de pluriel avant ; « on a tous mangé » reste.)
            const governor = tokens[i - 1];
            const object = !!governor && !governor.punct && !plural && hasFinite(governor) && !has(governor, /:[NAG]/) && !auxiliary(governor) && ["1s", "2s", "3s"].some((p) => agrees(governor, p)) && !agrees(governor, "3p") && !["1p", "2p"].some((p) => agrees(governor, p))
                && (endOrPunct(tokens[i + 1]) || ["à", "au", "dans", "sur", "pour", "avant", "après", "en", "sans"].includes(text(i + 1)) || TIME_WORDS.has(text(i + 1))) && !tokens.slice(clauseStartAt(i), i).some((t) => ["et", "nous", "vous"].includes(t.lower));
            // « tous seul », « elle est tous étonnée », « c'est tous. », « pas du tous », « il faut tous réinstaller ».
            const nextTok = text(i + 1) === "aussi" ? tokens[i + 2] : tokens[i + 1];
            const loneAdjective = !plural && (i === 0 || strong(tokens[i - 1]) ? morph(nextTok).some((m) => /:[AQ].*:f:s/.test(m)) : !tokens[i - 1].punct) && !tokens.slice(Math.max(0, i - 3), i).some((t) => AVOIR_FORMS.has(t.lower)) && !!nextTok && !nextTok.punct && has(nextTok, /:[AQ]/) && !has(nextTok, /:[pi](?=[:/])/) && !hasFinite(nextTok) && !has(nextTok, /:G/) && /:s/.test(morph(nextTok).join());
            const closing = endOrPunct(tokens[i + 1]) && (["malgré", "du"].includes(text(i - 1)) || (text(i - 1) === "est" && ["c'", "s'"].includes(text(i - 2))));
            const task = !local && has(tokens[i + 1], /:Y/) && !has(tokens[i + 1], /:[NA]/) && ["pour", "faut", "faille", "faudra", "faudrait", "fallait", "fallu", "sans", "va", "vais", "vas", "peut", "peux", "veux", "veut", "doit", "dois", "de"].includes(text(i - 1));
            if ((place && singular) || (idiom && !plural) || whole || object || loneAdjective || closing || task) {
                add(tokens[i], tokens[i].end, "tout", "Au singulier, « tout » (tout va bien, tout au plus) ; « tous » = tous les…, au pluriel.", "tous_tout", true);
                quiet(verb, /conj_tous/);
                quiet(tokens[i], /conj_tous/);
                quiet(tokens[i + 1], /conj_tous/);
            }
        };

        // 9 bis. « Merci à tout », « Bonjour à tout » → tous ; « Merci pour tous. » → tout. 9 ter. « leur trois enfants ».
        const thanks = (i) => {
            const opener = tokens[i - 2];
            const greeting = !!opener && /^(?:merci|bonjour|bonsoir|salut|bravo|félicitations|année|noël|fêtes|journée|soirée|nuit|bienvenue|vacances|week-end|courage|bisous?|bises?|coucou|gg|santé)$/.test(opener.lower);
            if (text(i) === "tout" && text(i - 1) === "à" && greeting && (endOrPunct(tokens[i + 1]) || ["pour", "et", "de", "d'"].includes(text(i + 1)))) {
                add(tokens[i], tokens[i].end, "tous", "On s'adresse à toutes les personnes : « à tous ».", "tous_tout", true);
            } else if (text(i) === "tous" && text(i - 1) === "pour" && opener?.lower === "merci" && endOrPunct(tokens[i + 1])) {
                add(tokens[i], tokens[i].end, "tout", "« merci pour tout » : pour toutes ces choses, au singulier.", "tous_tout", true);
            }
        };
        const leurNumber = (i) => {
            const count = tokens[i + 1];
            if (count && !count.punct && (/^\d+$/.test(count.text) ? Number(count.text) > 1 : ["deux", "trois", "quatre", "cinq", "six", "sept", "huit", "neuf", "dix", "douze", "quinze", "vingt"].includes(count.lower)) && noun(tokens[i + 2], "p") && i > 0 && !tokens[i - 1].punct && PREPOSITIONS.has(text(i - 1))) {
                add(tokens[i], tokens[i].end, "leurs", "Devant un nom au pluriel, « leurs » prend un s (leurs trois enfants).", "leur_leurs", true);
            }
        };

        // 10. L'auxiliaire « avoir » caché dans un autre mot : « na » → n'a, « as » → a (sans « tu »), « Ta » → T'as,
        //     « ma » après « tu » → m'as, « la » → l'a, « met » → m'est.
        const hiddenAuxiliary = (i) => {
            const lower = text(i);
            const prev = tokens[i - 1];
            const k = skipAdverbs(i + 1);
            const t = tokens[k];
            const negation = ["pas", "plus", "rien", "jamais", "aucun", "aucune", "guère", "que", "qu'"].includes(text(i + 1));
            if (lower === "na" && prev && !prev.punct && (negation || (t && has(t, /:Q/)))) {
                add(tokens[i], tokens[i].end, "n'a", "« n'a » = ne + a (il n'a pas répondu).", "na_na", true);
            } else if (lower === "as" && t && has(t, /:Q/) && !hasFinite(t) && prev && !prev.punct && !tokens.slice(Math.max(0, i - 9), i).some((u) => ["tu", "t'", "toi", "te"].includes(u.lower))) {
                const subject = subjectOf(i);
                if (subject && !(tokens[i - 1].lower === "l'")) {
                    add(tokens[i], tokens[i].end, subject.number === "p" ? "ont" : "a", "Sans « tu », le verbe avoir s'écrit « a » (il a) ; « as » va avec « tu ».", "as_a", true);
                }
            } else if (lower === "ta" && (i === 0 || prev.punct || C13HO_OPENERS.has(prev.lower))
                && (["pas", "déjà", "jamais", "rien", "toujours", "encore", "bien"].includes(text(i + 1)) || k === i + 1) && t && !t.punct
                && ((has(t, /:Q/) && !morph(t).some((m) => /:[NAQ]/.test(m) && /:[fe]/.test(m)) && !hasFinite(t)) || (k > i + 1 && has(t, /:Q/)))) {
                add(tokens[i], tokens[i].end, "t'as", "« t'as » = tu as (langage familier). « ta » est un déterminant (ta voiture).", "ta_tas", true);
            } else if (["ma", "ta", "la"].includes(lower) && prev?.lower === "tu" && t && has(t, /:Q/) && (!hasFinite(t) || (lower !== "la" && k === i + 1 && ["fait", "dit", "mis", "pris", "écrit", "promis"].includes(t.lower)))) {
                add(tokens[i], tokens[i].end, lower === "la" ? "l'as" : "m'as", "Après « tu », l'auxiliaire avoir s'écrit « as » (tu m'as vu, tu l'as vu).", "tu_as", true);
                quiet(t, /conj_tu/);
            } else if (lower === "la" && prev && !prev.punct && text(i + 1) !== "plus" && t && (participle(t) || (has(t, /:Q/) && !hasFinite(t) && has(tokens[k + 1], /:Y/) && !has(tokens[k + 1], /:[NA]/)))) {
                // (Le sujet est un groupe nominal ou un prénom ; un participe après « la » ne peut pas être un nom.)
                const subject = subjectOf(i);
                if (subject && subject.number === "s" && !(k === i + 1 && noun(tokens[k + 1], "s"))) {
                    add(tokens[i], tokens[i].end, "l'a", "« l'a » = le ou la + a (il l'a vue). « la » est un article ou un pronom.", "la_la");
                }
            } else if (["met", "mets", "mais", "mes"].includes(lower) && k === i + 1 && t && has(t, /:Q/) && flags(t).length && flags(t).every((f) => f[5] === "e")) {
                const subject = subjectOf(i);
                if (subject) {
                    add(tokens[i], tokens[i].end, subject.number === "p" ? "me sont" : "m'est", "« m'est » = me + est (l'idée m'est venue).", "met_mest", true);
                }
            }
        };

        // 11. « leurs » devant un verbe → « leur » (pronom, invariable), même si le verbe a son participe plus loin.
        const leurs = (i) => {
            let k = i + 1;
            while (k < i + 3 && ["en", "y"].includes(text(k))) {
                k++;
            }
            if (i > 0 && !tokens[i - 1].punct && word(k) && sureVerb(tokens[k]) && !PREPOSITIONS.has(text(i - 1)) && !["les", "des", "aux"].includes(text(i - 1))) {
                add(tokens[i], tokens[i].end, "leur", "Devant un verbe, « leur » (= à eux, à elles) est un pronom, sans s : je leur parle.", "leurs_leur", true);
                quiet(tokens[k], /gn_|conj/);
                quiet(tokens[k + 1], /gn_/);
                quiet(tokens[i], /gn_/);
            }
        };

        // 12. « où » / « ou ». « où alors » ne pose une question que seul (« Où alors ? ») ; entre deux moments
        //     (« ce soir où demain ») ; après un ordre ou une question déjà posée (« Tu les veux, où je les
        //     donne ? »). L'inverse : un lieu, puis « ou » et une proposition au passé.
        const ouAccent = (i) => {
            const fix = () => add(tokens[i], tokens[i].end, "ou", "Un choix entre deux possibilités : « ou » sans accent (= ou bien).", "ou_sans_accent");
            const prev = tokens[i - 1];
            if (text(i + 1) === "alors" && word(i + 2) && !(prev && !prev.punct && (headMorph(prev).some((m) => /:V/.test(m) && C12HO_KNOW.has(lemmaOf(m))) || prev.text.includes("-")))) {
                fix();
                return;
            }
            if (prev && ["maintenant", "demain", "tard", "tôt", "aujourd'hui"].includes(prev.lower) && PREPOSITIONS.has(text(i + 1)) && noSureVerb(i + 1, clauseEndAt(i + 1))) {
                fix();
                return;
            }
            const moment = (k) => TIME_NOUNS.has(text(k)) || ["demain", "hier", "maintenant", "plus", "après-demain", "ce", "cet", "cette"].includes(text(k));
            if (prev && !prev.punct && (TIME_NOUNS.has(prev.lower) || ["demain", "maintenant", "aujourd'hui", "tard"].includes(prev.lower)) && moment(i + 1) && !["ce", "cet", "cette", "plus"].includes(text(i + 1)) && noSureVerb(i + 1, clauseEndAt(i + 1))) {
                fix();
                return;
            }
            let e = i;
            while (e < tokens.length && e - i < C13HO_REACH && !/^[.!?…;:]$/.test(tokens[e].text)) {
                e++;
            }
            const person = (k) => C12HO_PERSON[text(k)] && !PREPOSITIONS.has(text(k - 1));
            const c = prev?.text === "," ? i - 1 : i;
            let s = c;
            while (s > 0 && i - s < C13HO_REACH && !strong(tokens[s - 1]) && tokens[s - 1].text !== ",") {
                s--;
            }
            if (tokens[e]?.text === "?" && person(i + 1) && person(s) && s < i - 1) {
                let v = s + 1;
                while (CLITICS.has(text(v))) {
                    v++;
                }
                const known = verbLemmas(tokens[v] ?? { punct: true, text: "" }).some((l) => C12HO_KNOW.has(l) || ["dire", "voir", "comprendre", "aller"].includes(l));
                const detached = prev.text === "," || ["moi", "toi", "nous", "vous", "lui", "eux", "ici", "maintenant", "demain", "encore", "ça"].includes(prev.lower);
                if (!known && detached && hasFinite(tokens[v])) {
                    fix();
                }
            }
        };
        const ouRelative = (i) => {
            let p = text(i - 1) === "," ? i - 2 : i - 1;
            if (p > 0 && has(tokens[p], /:A/) && !C13HO_PLACES.has(text(p))) {
                p--;
            }
            if (p < 1 || !C13HO_PLACES.has(text(p)) || !(ALL_DETS.has(text(p - 1)) || ["au", "aux", "un", "une"].includes(text(p - 1)) || has(tokens[p - 1], /:A/))) {
                return;
            }
            // (« Il voulait un café ou il allait dormir » : un objet, pas un lieu.)
            let d = p - 1;
            while (d > 0 && has(tokens[d], /:A/) && !ALL_DETS.has(text(d))) {
                d--;
            }
            const located = d > 0 && (["dans", "à", "vers", "sur", "devant", "jusqu'à", "de", "par", "derrière", "voilà", "voici", "est"].includes(text(d - 1)) || ["au", "aux", "du"].includes(text(d)));
            const defined = C13HO_DEFINITE.has(text(d)) || ["les", "ces", "mes", "tes", "ses", "nos", "vos"].includes(text(d));
            if (!located && !defined && text(i + 1) !== "l'") {
                return;
            }
            // Sujet (pronom, « personne » ou groupe nominal), pronoms, puis un verbe au passé.
            const lOn = text(i + 1) === "l'" && text(i + 2) === "on";
            let k = lOn ? i + 2 : i + 1;
            if (C12HO_PERSON[text(k)] || text(k) === "personne") {
                k++;
            } else if (ALL_DETS.has(text(k)) && noun(tokens[k + 1], null)) {
                k += 2;
            } else {
                return;
            }
            while (word(k) && CLITICS.has(text(k))) {
                k++;
            }
            const verb = tokens[k];
            const past = (lOn && hasFinite(verb)) || verb && (morph(verb).some((m) => /:V[^/]*:I[qs]/.test(m) && !/:Ip/.test(m)) || (auxiliary(verb) && has(tokens[skipAdverbs(k + 1)], /:Q/)));
            // (« Les villes ou les villages sont touchés » : deux sujets au choix, si aucun autre verbe ne suit.)
            if ((d === 0 || strong(tokens[d - 1])) && ALL_DETS.has(text(i + 1)) && noSureVerb(k + 1, segmentEnd(k + 1))) {
                return;
            }
            const choice = tokens.slice(Math.max(0, i - 12), i).some((t) => ["soit", "ou", "peut-être"].includes(t.lower));
            if (past && !choice) {
                add(tokens[i], tokens[i].end, "où", MESSAGES.ou, "ou_lieu");
            }
        };

        // 13. « on a relevé aucune fuite » → « on n'a » : « aucun » demande « ne », que la liaison cache.
        const onNegation = (i) => {
            const next = tokens[i + 1];
            if (!word(i + 1) || !VOWEL_START.test(next.lower) || !agrees(next, "3s") || text(i - 1) === "l'") {
                return;
            }
            const k = has(tokens[i + 2], /:Q/) ? i + 3 : i + 2;
            if (["aucun", "aucune"].includes(text(k)) || (k === i + 3 && ["personne", "rien"].includes(text(k)) && endOrPunct(tokens[k + 1]))) {
                add(tokens[i], next.end, `on n'${next.text}`, "Négation : il manque « ne », qu'on n'entend pas après « on » (on n'a vu aucun client).", "on_n");
            }
        };

        // 14. Mots de liaison : « Temps que » → Tant que, « Tant veux » → T'en veux, « part contre » → par contre,
        //     « Dont, » → Donc, « Soi prudente » → Sois, « si prend » → s'y prend, « parti … n'y » → ni.
        const linkers = (i) => {
            const lower = text(i);
            const opening = i === 0 || strong(tokens[i - 1]);
            const next = tokens[i + 1];
            if (!next) {
                return;
            }
            // « Le village où il est né a changé » : le verbe du nom d'avant la relative, pas « né à » (Grammalecte).
            const back = Math.max(1, i - 7);
            if (lower === "a" && /^née?s?$/.test(text(i - 1)) && has(next, /:Q/) && tokens.slice(back, i - 1).some((t, k) => t.lower === "où" && has(tokens[back + k - 1], /:N/))) {
                outils.currentResults.vetoes.push({ start: tokens[i].start, end: next.end, rule: /conf_à_a/ });
            }
            // (« Temps qu'il fait : ensoleillé » est un titre.)
            if (lower === "temps" && ["que", "qu'"].includes(next.lower) && !(text(i + 2) === "il" && ["fait", "faisait", "fera", "faut", "reste"].includes(text(i + 3))) && ((opening && (i > 0 || /^\p{Lu}/u.test(tokens[i].text))) || text(i - 1) === ",")) {
                add(tokens[i], tokens[i].end, "tant", "« tant que » = aussi longtemps que.", "tant_que", true);
            } else if (lower === "tant" && opening && agrees(next, "2s") && !agrees(next, "3s") && !has(next, /:[NA]/)) {
                add(tokens[i], tokens[i].end, "t'en", "« t'en » = tu + en (tu en veux). « tant » = tellement.", "tant_ten", true);
                quiet(next, /conj/);
            } else if (lower === "part" && next.lower === "contre" && (i === 0 || !["de", "d'", "à", "sa", "une", "la", "il", "elle", "on", "qui", "autre"].includes(text(i - 1)))) {
                add(tokens[i], tokens[i].end, "par", "« par contre » = en revanche.", "part_contre", true);
            } else if (lower === "dont" && opening && next.text === ",") {
                add(tokens[i], tokens[i].end, "donc", "En tête de phrase, la conclusion : « donc ». « dont » reprend un nom (le livre dont je parle).", "dont_donc", true);
            } else if (lower === "soi" && opening && (has(next, /:A/) || ["pas", "plus", "bien", "gentil", "très"].includes(next.lower)) && !has(next, /:G/)) {
                add(tokens[i], tokens[i].end, "sois", "Impératif du verbe être : « sois » (sois prudent).", "soi_sois", true);
            }
        };

        // 15. « la fuite est du au gel » → dû : « du au », et « du » juste avant une préposition ou la ponctuation.
        const duAccent = (i) => {
            const next = tokens[i + 1];
            if (["montant", "solde", "somme", "reste", "loyer"].includes(text(i - 1)) && next && (["avant", "au", "pour", "par", "après", "à"].includes(next.lower) || strong(next))) {
                add(tokens[i], tokens[i].end, "dû", "Participe passé de devoir : « dû », avec un accent (le montant dû).", "du_du", true);
            }
        };

        // 16. Homophones de sens d'après leur tournure (C13HO_SENS).
        const senseWord = (i) => {
            const token = tokens[i];
            const swap = C13HO_GENDER_SWAP.get(token.lower);
            if (swap && swap.det.test(text(i - 1)) && token.text === token.lower && line[token.end] !== "-") {
                add(token, token.end, swap.fix, `Homophones : après « ${tokens[i - 1].text} », c'est « ${swap.fix} » ; « ${token.lower} » n'a pas ce genre.`, "genre", true);
                quiet(tokens[i - 1], /gn_/);
                quiet(token, /gn_|conf/);
                return;
            }
            const rows = C13HO_SENS_INDEX.get(token.lower);
            const fields = C13HO_FIELD_INDEX.get(token.lower);
            if ((!rows && !fields) || (/^\p{Lu}/u.test(token.text) && i > 0 && !tokens[i - 1].punct)) {
                return;
            }
            const before = line.slice(Math.max(0, token.start - 70), token.start).toLowerCase().replace(/’/g, "'");
            const after = line.slice(token.end, token.end + 70).toLowerCase().replace(/’/g, "'");
            const row = rows?.find((r) => (!r.before || r.before.test(before)) && (!r.after || r.after.test(after)));
            if (row) {
                const fix = typeof row.fix === "function" ? row.fix(token.lower) : row.fix;
                add(token, token.end, fix, `Homophones : dans cette tournure, c'est « ${fix} », pas « ${token.lower} ».`, "sens", true);
                quiet(token, /gn_|ppas|conj|conf/);
                quiet(tokens[i + 1], /gn_/);
                return;
            }
            if (!fields) {
                return;
            }
            // La phrase, sans le mot lui-même ; au-delà d'un point, le champ ne compte plus.
            const sentence = `${line.slice(Math.max(0, token.start - 400), token.start).split(/[.!?;]/).at(-1)} ${line.slice(token.end, token.end + 400).split(/[.!?;]/)[0]}`.toLowerCase().replace(/’/g, "'");
            const field = fields.find((f) => (!f.before || f.before.test(before)) && f.other.test(sentence) && !f.own.test(sentence));
            const fix = typeof field?.fix === "function" ? field.fix(token.lower) : field?.fix;
            // Les deux formes dans la même phrase : l'auteur les distingue.
            if (field && !sentence.split(/[^\p{L}]+/u).includes(fix)) {
                add(token, token.end, fix, `Homophones : le reste de la phrase parle de « ${fix} », pas de « ${token.lower} ».`, "champ", true);
                quiet(token, /gn_|conf/);
            }
        };

        // 17. Petits mots collés ou coupés à l'oreille : « Par ce que » → Parce que, « appart ça » → à part, « Qu'en à
        //     moi » → Quant, « Tes fou ? » → T'es… Chacun a un emploi juste : la règle attend le mot qui l'exclut.
        const smallWords = (i) => {
            const lower = text(i);
            const opening = i === 0 || strong(tokens[i - 1]);
            const detached = opening || text(i - 1) === ",";
            const next = tokens[i + 1];
            if (!next) {
                return;
            }
            const determiner = (k) => ALL_DETS.has(text(k)) && !["du", "des", "de", "d'"].includes(text(k));
            switch (lower) {
                case "par": {
                    // « Par ce que tu dis » : « que » est le complément du verbe. Avec « être » ou un autre complément, il
                    // ne peut plus l'être (« par ce que le bus était en grève ») : c'est la cause.
                    if (next.lower !== "ce" || !["que", "qu'"].includes(text(i + 2))) {
                        return;
                    }
                    let v = i + 4;
                    while (word(v) && v < i + 9 && !sureVerb(tokens[v])) {
                        v++;
                    }
                    if (!word(v) || !sureVerb(tokens[v])) {
                        return;
                    }
                    let after = v + 1;
                    while (["pas", "plus", "jamais"].includes(text(after))) {
                        after++;
                    }
                    const object = determiner(after) && !tokens.slice(after, after + 3).some((t) => TIME_NOUNS.has(t.lower)) && noun(tokens[after + 1], null);
                    if ((ETRE_FINITE.has(text(v)) && word(after) && !has(tokens[after], /:Q/)) || (object && !hasFinite(tokens[after + 2]))) {
                        add(tokens[i], tokens[i + 2].end, `parce ${tokens[i + 2].text}`, "La cause : « parce que », en deux mots. « par ce que » = par la chose que (par ce que tu dis).", "parce_que", true);
                    }
                    return;
                }
                case "aussi": {
                    // « Aussi tôt la porte ouverte, » : la comparaison (« aussi tôt que lui ») n'ouvre pas la phrase ainsi.
                    if (next.lower !== "tôt" || !opening) {
                        return;
                    }
                    const that = ["que", "qu'"].includes(text(i + 2)) && (determiner(i + 3) || SUBJECTS.has(text(i + 3)));
                    const absolute = determiner(i + 2) && !TIME_NOUNS.has(text(i + 3)) && has(tokens[i + 4], /:Q/);
                    if (that || absolute) {
                        add(tokens[i], next.end, "aussitôt", "« aussitôt » = dès que, tout de suite après. « aussi tôt » compare deux heures (aussi tôt que lui).", "aussitot", true);
                    }
                    return;
                }
                case "appart":
                    // « Appart à louer », « son appart » : le logement n'est pas suivi d'un groupe nominal.
                    if (detached && (determiner(i + 1) || ["ça", "cela", "moi", "toi", "lui", "elle", "nous", "vous", "eux"].includes(next.lower)) && !(next.lower === "un" && text(i + 2) === "peu")) {
                        add(tokens[i], tokens[i].end, "à part", "« à part » = sauf. « appart » abrège appartement.", "a_part", true);
                    }
                    return;
                case "qu'":
                    // (« qu'en à peine une heure », « qu'en au moins deux jours ».)
                    if (detached && next.lower === "en" && ["à", "a", "au", "aux"].includes(text(i + 2)) && !["peine", "moins", "plus"].includes(text(i + 3))) {
                        add(tokens[i], next.end, "quant", "« quant à » = en ce qui concerne. « qu'en » = que + en (qu'en penses-tu ?).", "quant_a", true);
                        quiet(tokens[i + 2], /./);
                    }
                    return;
                case "rien":
                    if (next.lower === "avoir" && text(i + 2) === "avec" && AVOIR_FORMS.has(text(i - 1))) {
                        add(next, next.end, "à voir", "« n'avoir rien à voir avec » = n'avoir aucun rapport : « à » puis le verbe voir.", "a_voir", true);
                    }
                    return;
                case "quoi": {
                    // « quoi que » demande un verbe (« quoi que tu fasses ») ; devant un simple adjectif, « quoique ».
                    const n = ["un", "trop", "très", "assez", "plutôt"].includes(text(i + 2)) ? i + (text(i + 2) === "un" && text(i + 3) === "peu" ? 4 : 3) : i + 2;
                    if (["que", "qu'"].includes(next.lower) && i > 0 && has(tokens[n], /:A/) && !hasFinite(tokens[n]) && !has(tokens[n], /:G/) && endOrPunct(tokens[n + 1])) {
                        add(tokens[i], next.end, next.lower === "que" ? "quoique" : "quoiqu'", "« quoique » = bien que. « quoi que » = quelle que soit la chose que (quoi que tu fasses).", "quoique", true);
                    }
                    return;
                }
                case "tes":
                    // « Tes fou ? » : un adjectif au singulier, seul jusqu'à la ponctuation.
                    if (opening && endOrPunct(tokens[i + 2]) && (next.lower === "sérieux" || (has(next, /:A/) && !has(next, /:[pi](?=[:/])/)))) {
                        add(tokens[i], tokens[i].end, "t'es", "« t'es » = tu es (t'es fou ?). « tes » est le possessif (tes clés).", "tes_tu_es", true);
                        quiet(next, /./);
                    }
                    return;
                case "fait":
                    if (opening && ["attention", "gaffe", "semblant", "demi-tour"].includes(next.lower) && noSureVerb(i + 2, clauseEndAt(i + 2))) {
                        add(tokens[i], tokens[i].end, "fais", "Un ordre donné à « tu » : « fais », avec un s.", "fais_imperatif", true);
                    }
                    return;
                case "l'":
                    // (« L'as, » peut être la carte : il faut un lieu après la virgule.)
                    if (opening && text(i + 2) === "," && (next.lower === "a" || (next.lower === "as" && ["sur", "sous", "dans", "derrière", "devant", "près"].includes(text(i + 3))))) {
                        add(tokens[i], next.end, "là", "« là », adverbe de lieu ou de moment, avec un accent.", "l_a_la", true);
                    }
                    return;
                case "si":
                    // « tout le monde si perd » : « si » n'ouvre pas une condition entre un sujet et son verbe.
                    if ((["ne", "on", "il", "elle", "personne"].includes(text(i - 1)) || (text(i - 1) === "monde" && text(i - 3) === "tout")) && agrees(next, "3s") && !has(next, /:[NAGW]/)) {
                        add(tokens[i], tokens[i].end, "s'y", "« s'y » = se + y, devant un verbe (on s'y perd).", "s_y", true);
                    }
                    return;
                case "n'":
                    if (next.lower === "y" && word(i + 2) && !hasFinite(tokens[i + 2]) && !has(tokens[i + 2], /:[YP]/) && text(i + 2) !== "en"
                        && ((text(i + 2) === "même" && (detached || noun(tokens[i - 1], null))) || (tokens.slice(Math.max(0, i - 6), i).some((t) => t.lower === "ni") && has(tokens[i + 2], /:[NA]|:G:D/)))) {
                        add(tokens[i], next.end, "ni", "« ni » relie deux négations (ni faim ni soif). « n'y » = ne + y, devant un verbe.", "ni_ny", true);
                    }
                    return;
                case "hors": {
                    // « hors sa voiture a été flashée » : une proposition entière suit ; « hors taxe », « hors les murs » restent.
                    const clause = ["il", "je", "j'", "on", "ils", "tu"].includes(next.lower) || (determiner(i + 1) && noun(tokens[i + 2], null) && (auxiliary(tokens[i + 3]) || finiteOnly(tokens[i + 3])));
                    if (detached && clause) {
                        add(tokens[i], tokens[i].end, "or", "« or » amène un fait qui change tout. « hors » = en dehors de.", "or_hors", true);
                    }
                    return;
                }
                case "sinon":
                    // « sinon sa coule » : un verbe après un ordre ; un vrai nom demande un autre début (« ta clé, sinon sa cloque »).
                    if (next.lower === "sa" && agrees(tokens[i + 2], "3s") && endOrPunct(tokens[i + 3]) && (!has(tokens[i + 2], /:N/) || has(tokens[0], /:E/) || (text(0) === "il" && text(1) === "faut"))) {
                        add(next, next.end, "ça", MESSAGES.ca, "sinon_ca", true);
                    }
                    return;
                case "s'":
                    // « Elle est, s'en doute, la plus rapide » : la proposition a déjà son verbe.
                    if (next.lower === "en" && text(i + 2) === "doute" && ((!detached && sureVerb(tokens[i - 1])) || (text(i - 1) === "," && (sureVerb(tokens[i - 2]) || (["trop", "très", "plus"].includes(text(i + 3)) && has(tokens[i + 4], /:A/)))))) {
                        add(tokens[i], next.end, "sans", "« sans doute » = probablement. « s'en doute » = le devine.", "sans_doute", true);
                    }
                    return;
                case "pendent":
                    if (tokens.slice(i + 1, i + 4).some((t) => TIME_NOUNS.has(t.lower) || TIME_NOUNS.has(t.lower.replace(/s$/, ""))) && !PREPOSITIONS.has(next.lower)) {
                        add(tokens[i], tokens[i].end, "pendant", "« pendant » dit la durée. « pendent » est le verbe pendre.", "pendant", true);
                    }
                    return;
                case "ce":
                case "ceux": {
                    // « Ce qui ont un badge passent » : deux verbes au pluriel. « Ceux qui m'inquiète, c'est » : verbe au
                    // singulier repris par « c'est ».
                    if (next.lower !== "qui") {
                        return;
                    }
                    let v = i + 2;
                    while (CLITICS.has(text(v))) {
                        v++;
                    }
                    const only = (t, yes, no) => sureVerb(t) && agrees(t, yes) && !agrees(t, no);
                    const rest = tokens.slice(v + 1, v + 14);
                    if (lower === "ce" && only(tokens[v], "3p", "3s") && rest.some((t, n) => only(t, "3p", "3s") && text(v + n) !== "ce" && t.lower !== "sont")) {
                        add(tokens[i], tokens[i].end, "ceux", "Des personnes ou des choses au pluriel : « ceux qui ».", "ceux_qui", true);
                        quiet(tokens[v], /./);
                    } else if (lower === "ceux" && only(tokens[v], "3s", "3p") && rest.some((t, n) => t.lower === "c'" && text(v + 2 + n) === "est")) {
                        add(tokens[i], tokens[i].end, "ce", "« ce qui » = la chose qui, avec un verbe au singulier.", "ce_qui", true);
                        quiet(tokens[v], /./);
                    }
                    return;
                }
                case "qui": {
                    // « Je crois qui dort » : croire, falloir, paraître n'ont pas de question indirecte (« je sais qui dort »).
                    const verb = tokens[i - 1];
                    if (verb && !verb.punct && hasFinite(verb) && verbLemmas(verb).some((l) => C13HO_QUI_VERBS.has(l)) && agrees(next, "3s") && !has(next, /:[NAG]/) && !["veut", "peut"].includes(next.lower)) {
                        add(tokens[i], tokens[i].end, "qu'il", "« qu'il » = que + il : le verbe d'après a besoin d'un sujet (je crois qu'il dort).", "qui_quil", true);
                        quiet(next, /./);
                    }
                    return;
                }
                default:
            }
        };

        // « Bien sûr, le dossier et sur ton bureau. », « la question et des plus simples », « le projet et en bonne voie » :
        // un sujet au singulier, « et », puis un lieu ou un état que rien n'annonçait, et aucun verbe dans la phrase.
        const placed = (i) => {
            const subject = groupAt(i);
            const n = i + 1;
            const superlative = text(n) === "des" && ["plus", "moins"].includes(text(n + 1)) && has(tokens[n + 2], /:A/);
            const state = text(n) === "en" && (["bonne", "pleine", "parfait", "très", "mauvais", "bon"].includes(text(n + 1)));
            const place = ["sur", "dans", "sous", "chez", "devant", "derrière"].includes(text(n)) && (ALL_DETS.has(text(n + 1)) || SUBJECTS.has(text(n + 1)));
            if (!subject || subject.number !== "s" || !subject.definite || subject.pronoun || !(superlative || state || place) || tokens.slice(subject.start ?? subject.head, i).some((t) => PREPOSITIONS.has(t.lower) && !["de", "du", "d'"].includes(t.lower))) {
                return false;
            }
            let e = i;
            while (e < tokens.length && e - i < C13HO_REACH && !tokens[e].punct) {
                e++;
            }
            const s = clauseStartAt(i);
            return (s === 0 || strong(tokens[s - 1]) || tokens[s - 1].text === ",") && noSureVerb(0, i) && !tokens.slice(i, e).some((t) => hasFinite(t) && !has(t, /:[NAG]/)) && (superlative || !tokens[e] || tokens[e].text !== ",");
        };

        // 18. Mots-outils que la proposition refuse. Le compte des verbes en est la preuve : chaque proposition n'a
        //     qu'un verbe conjugué, plus un par « que », « qui », « si »… Un « est » ou un « a » de trop est « et »
        //     ou « à » (« Il range le vélo est la pompe ») ; un « si » sans verbe cache le sien (« si le vélo à un frein »).
        const conjugated = (k) => {
            const t = tokens[k];
            if (!word(k) || t.text.includes("-") || ["soit", "importe", "sommes", "avions"].includes(t.lower) || ALL_DETS.has(text(k - 1)) && !CLITICS.has(text(k - 1)) || (["le", "la", "les", "l'"].includes(text(k - 1)) && has(t, /:N/))) {
                return false;
            }
            // (« ne ferme plus », « il range » : le pronom fait du mot un verbe, même s'il est aussi un nom.)
            if (["ne", "n'", "se", "s'", "je", "j'", "tu", "il", "on", "ils"].includes(text(k - 1)) && hasFinite(t)) {
                return true;
            }
            return auxiliary(t) ? !has(t, /:N/) || CLITICS.has(text(k - 1)) || SUBJECTS.has(text(k - 1)) || !/^as$/.test(t.lower) : finiteOnly(t);
        };
        // Verbes en trop avant le mot i, dans son morceau de phrase (sans ponctuation ni conjonction de coordination).
        const surplus = (i) => {
            let verbs = 0;
            let openers = 0;
            let k = i - 1;
            for (; k >= 0 && i - k <= C13HO_REACH && !tokens[k].punct && !["et", "ou", "mais", "car", "donc", "puis", "sinon", "alors", "parce"].includes(text(k)); k--) {
                if (C13HO_SUBORDINATORS.has(text(k))) {
                    // (« ne fournit que le format » : la restriction n'ouvre rien.)
                    const only = ["que", "qu'"].includes(text(k)) && tokens.slice(Math.max(0, k - 4), k).some((t) => ["ne", "n'"].includes(t.lower)) && !SUBJECTS.has(text(k + 1));
                    openers += only ? 0 : 1;
                } else if (conjugated(k)) {
                    // (Un auxiliaire en tête est lui-même un homophone : « Sont chien est le plus vieux ».)
                    // (« la lettre a est », « le vol a l'étalage est » : ce « a » est une lettre, ou « à ».)
                    if (k === i - 1 || (text(k) === "a" && !C13HO_PRONOUNS.has(text(k - 1)) && !has(tokens[k + 1], /:Q/))) {
                        return 0;
                    }
                    if (auxiliary(tokens[k]) && (k === 0 || (tokens[k - 1].punct && tokens[k - 1].text !== ","))) {
                        return 0;
                    }
                    // (Un titre dans la phrase, « Le film Tu ne tueras point est… », et « que » omis à l'oral.)
                    if ((k > 0 && !tokens[k - 1].punct && /^\p{Lu}/u.test(tokens[k].text)) || verbLemmas(tokens[k]).some((l) => C13HO_LOOSE_VERBS.has(l))) {
                        return 0;
                    }
                    verbs++;
                } else if (k > 0 && !tokens[k - 1].punct && /^\p{Lu}/u.test(tokens[k].text) && (SUBJECTS.has(text(k)) || ALL_DETS.has(text(k)))) {
                    return 0;
                }
            }
            // (Ligne coupée : son début, en minuscule, appartient à la phrase de la ligne d'avant.)
            return k < 0 && line.length >= 60 && /^\p{Ll}/u.test(tokens[0].text) ? 0 : verbs - openers;
        };
        const segmentStart = (i) => {
            let s = i;
            while (s > 0 && i - s < C13HO_REACH && !tokens[s - 1].punct && text(s - 1) !== "et") {
                s--;
            }
            return s;
        };
        // (Les guillemets et le point d'un numéro ou d'un fichier, « la 2.17 venait », ne coupent pas la proposition.)
        const segmentEnd = (i) => {
            let e = i;
            while (e < tokens.length && e - i < C13HO_REACH && (!tokens[e].punct || /^[«»"“”]$/.test(tokens[e].text) || (/^[.\\/]$/.test(tokens[e].text) && tokens[e].end === tokens[e + 1]?.start))) {
                e++;
            }
            return e;
        };
        // Le mot i est-il là où un « si », un « quand » attend son verbe ? Rend le groupe sujet, si aucun autre mot de la
        // proposition ne peut être ce verbe.
        const missingVerb = (i) => {
            let s = i - 1;
            while (s >= 0 && i - s < C13HO_REACH && !tokens[s].punct && !C13HO_SUBORDINATORS.has(text(s))) {
                s--;
            }
            const opener = text(s);
            const clause = ["si", "quand", "lorsque", "lorsqu'", "puisque", "puisqu'"].includes(opener) || (["que", "qu'"].includes(opener) && ["parce", "avant", "dès", "sachant", "pour", "afin", "alors", "tandis"].includes(text(s - 1)));
            if (!clause || tokens.slice(s + 1, segmentEnd(i)).some((t, n) => s + 1 + n !== i && (hasFinite(t) && !ALL_DETS.has(text(s + n)))) ) {
                return null;
            }
            // (« si votre enfant à répondu oui à l'une des questions » : le verbe caché est le premier « à ».)
            return tokens.slice(s + 1, i).some((t) => ["à", "et", "on", "son"].includes(t.lower)) ? null : subjectGroup(s + 1, i);
        };
        const femNoun = (t) => !!t && !t.punct && morph(t).some((m) => /:N/.test(m) && /:[fe]/.test(m) && /:[si]/.test(m)) && !has(t, /:[GWQ]/);
        const swap = (i, fix, message, rule, neighbour = null) => {
            if (add(tokens[i], tokens[i].end, fix, message, rule, true) && neighbour) {
                quiet(neighbour, /ppas|gn_|conj|infi|conf|accord/);
            }
        };
        const functionWord = (i) => {
            const prev = tokens[i - 1];
            const next = tokens[i + 1];
            if (!next) {
                return;
            }
            const opening = i === 0 || strong(prev);
            const afterWord = !!prev && !prev.punct && !C13HO_PRONOUNS.has(prev.lower) && !C13HO_SUBORDINATORS.has(prev.lower);
            const following = text(i + 1);
            switch (text(i)) {
                case "est": {
                    if (!prev || (prev.punct && prev.text !== ",") || (!prev.punct && !afterWord)) {
                        return;
                    }
                    const flag = () => swap(i, "et", "Ici, « est » n'a pas de sujet à lui, ou la proposition a déjà son verbe : c'est la conjonction « et ».", "est_et", next);
                    if (["ne", "n'"].includes(following) && !["pas", "rien", "plus", "jamais", "importe"].includes(text(i + 2))) {
                        flag();
                        return;
                    }
                    if (following === "non" && (PREPOSITIONS.has(text(i + 2)) || ALL_DETS.has(text(i + 2)) || text(i + 2) === "«")) {
                        flag();
                        return;
                    }
                    // (« Le maire est contre la fermeture », « La vérité est entre les deux » : une préposition, pas un verbe.)
                    if (!PREPOSITIONS.has(following) && ((finiteOnly(next) && following !== "peut") || (agrees(next, "3s") && !has(next, /:[AQ]/) && ALL_DETS.has(text(i + 2)) && !["de", "du", "des", "d'"].includes(text(i + 2)))) && !next.text.includes("-") && !auxiliary(next) && !/^\p{Lu}/u.test(next.text) && afterWord) {
                        flag();
                        return;
                    }
                    // « entre 8 h est 10 h », « deux heures est demie », « bonjour à toutes est à tous ».
                    const start = segmentStart(i);
                    const hours = (/^(?:h|heures?|midi|minuit|\d+)$/.test(prev.lower) && /^(?:\d+|demie?|quart|une|deux|trois|quatre|cinq|six|midi|minuit)$/.test(following)) && (/^demie?$|^quart$/.test(following) || tokens.slice(start, i).some((t) => t.lower === "entre"));
                    const mirrored = ["à", "sans", "avec", "par", "pour", "chez", "dans", "sur"].includes(following) && text(i - 2) === following && (surplus(i) >= 1 || !tokens.slice(start, i).some((t) => ALL_DETS.has(t.lower)));
                    const subjectNext = (["c'", "on", "je", "j'", "tu"].includes(following) && text(i + 2) !== "ne") || (following === "tout" && ((text(i + 2) === "le" && text(i + 3) === "monde") || conjugated(i + 2)));
                    // « une salade, des frites est un café » : fin d'une liste, après un nom au pluriel.
                    const listed = tokens[start - 1]?.text === "," && (ALL_DETS.has(following) || /^(?:deux|trois|quatre|cinq|six|dix)$/.test(following)) && subjectGroup(start, i)?.number === "p" && !noSureVerb(0, start - 1);
                    // « est elle s'est plu », « signer, dater est renvoyer », « mousseux est pâles ».
                    const inverted = ["il", "elle"].includes(following) && (["s'", "se", "ne", "n'"].includes(text(i + 2)) || (hasFinite(tokens[i + 2]) && !has(tokens[i + 2], /:[QNA]/)));
                    const chained = tokens[start - 1]?.text === "," && tokens.slice(start, i).some((t) => has(t, /:Y/) && !has(t, /:[NA]/)) && has(next, /:Y/) && !has(next, /:[NA]/);
                    const pluralPair = [prev, next].every((t) => morph(t).length > 0 && morph(t).every((m) => /:A/.test(m) && /:p(?=[:/])/.test(m)));
                    if (inverted || chained || pluralPair || hours || mirrored || subjectNext || listed) {
                        flag();
                        return;
                    }
                    const attribute = (has(next, /:[AQW]/) && !ALL_DETS.has(following)) || (following === "un" && text(i + 2) === "peu");
                    if (afterWord && !attribute && surplus(i) >= 1 && (ALL_DETS.has(following) || /^(?:deux|trois|quatre|cinq|six|dix)$/.test(following) || has(next, /:N/) || (has(next, /:Y/) && !has(next, /:[NA]/)))) {
                        flag();
                        return;
                    }
                    // « Le pare-feu est le routage relèvent d'une autre équipe » : le vrai verbe vient après, au pluriel.
                    if (!attribute && surplus(i) <= 0) {
                        const end = segmentEnd(i + 1);
                        const main = !tokens.slice(start, i + 2).some((t) => C13HO_SUBORDINATORS.has(t.lower));
                        for (let k = i + 2; main && k < end && !C13HO_SUBORDINATORS.has(text(k)) && !["et", "ou", "mais", "car", "donc"].includes(text(k)); k++) {
                            if (conjugated(k) && ((agrees(tokens[k], "3p") && !agrees(tokens[k], "3s") && !noun(tokens[i + 2], "p")) || (prev.text === "," && ALL_DETS.has(following) && agrees(tokens[k], "3s")))) {
                                flag();
                                return;
                            }
                        }
                    }
                    // « Identifiant est libellé », « Insultes est grossièretés » : deux noms sans déterminant.
                    if (afterWord && nounOnly(next, null) && nounOnly(prev, null) && !has(next, /:Y/) && !name(prev) && i - segmentStart(i) <= 3 && !tokens.slice(segmentStart(i), i).some((t) => ALL_DETS.has(t.lower) || PREPOSITIONS.has(t.lower)) && !/^(?:maman|papa|mamie|papi|papy|tata|tonton)$/.test(prev.lower) && noSureVerb(segmentStart(i), i)) {
                        flag();
                    }
                    return;
                }
                case "a": {
                    if (tokens[i].text !== "a" || !prev || prev.punct || auxiliary(prev) || tokens.slice(Math.max(0, i - 3), i).some((t) => !t.punct && /^\p{Ll}/u.test(t.text) && morph(t).length === 0) || participle(next, true) || has(next, /:Q/) || LATIN_A.has(following)) {
                        return;
                    }
                    const flag = () => swap(i, "à", "La proposition a déjà son verbe : ici, c'est la préposition « à ».", "a_surplus", next);
                    const object = ALL_DETS.has(following) || name(next) || has(next, /:[NY]/);
                    if (prev.lower === "ni" && ALL_DETS.has(following)) {
                        flag();
                    } else if (["le", "la", "les"].includes(following) && text(i + 2) === "plus" && ["le", "la", "les", "du", "des"].includes(text(i - 3)) && text(i - 2) === "plus") {
                        flag();
                    } else if ((prev.lower === "prix" && following === "débattre") || (C13HO_A_COMPOUNDS.has(prev.lower) && has(next, /:Y/) && !has(next, /:[NA]/) && /^(?:frire|coudre|repasser|découper|manger|laver|sécher|dormir|coucher|peindre|écrire)$/.test(following))) {
                        flag();
                    } else if (afterWord && object && surplus(i) >= 1) {
                        flag();
                    }
                    return;
                }
                case "à":
                    if (following === "fait" && prev && !prev.punct && prev.lower !== "tout" && !has(prev, /:[AQG]/)) {
                        swap(i, "a", MESSAGES.a, "a_manquant", next);
                    } else if (afterWord && (ALL_DETS.has(following) || /^(?:deux|trois|quatre|cinq|six|dix|assez|trop|beaucoup|peu)$/.test(following)) && missingVerb(i)?.number === "s") {
                        swap(i, "a", MESSAGES.a, "a_manquant", next);
                    }
                    return;
                case "et":
                    if (following === "l'" && text(i + 2) === "autre") {
                        return;
                    }
                    if ((prev?.lower === "qui" && !["quand", "où", "comment", "quoi", "pourquoi", "à", "avec", "de", "que", "qu'", "par", "en", "dans", "combien", "sur", "pour", "chez"].includes(following) && !next.punct)
                        || (afterWord && placed(i))
                        || (prev?.lower === "y" && i > 1 && !tokens[i - 2].text.endsWith("-") && !hasFinite(tokens[i - 2]) && !next.punct && word(i - 2))
                        || (afterWord && (/^(?:découvert|jour|vendre|louer|refaire|revoir)$/.test(text(i + 2)) && following === "à" || (following === "hors" && /^(?:service|ligne|sujet|jeu|stock|usage)$/.test(text(i + 2) === "d'" ? text(i + 3) : text(i + 2)))) && (endOrPunct(tokens[i + 3]) || TIME_WORDS.has(text(i + 3)) || text(i + 3) === "depuis") && groupAt(i)?.number === "s" && noSureVerb(i + 1, segmentEnd(i + 1)))
                        || (prev?.lower === "ou" && has(next, /:[AQ]/) && !has(next, /:N/))
                        || (afterWord && (ALL_DETS.has(following) || has(next, /:[AN]/)) && missingVerb(i)?.number === "s")) {
                        swap(i, "est", MESSAGES.est, "est_manquant", next);
                    }
                    return;
                case "ont": {
                    // « si ont la recharge », « ici, ont choisit » : un verbe au singulier attend « on ».
                    let k = i + 1;
                    while (k < i + 4 && CLITICS.has(text(k))) {
                        k++;
                    }
                    const verb = tokens[k];
                    const place = opening || prev.punct || C13HO_SUBORDINATORS.has(prev.lower) || ["et", "car", "mais", "donc", "ou"].includes(prev.lower);
                    if (!place || prev?.lower === "qui" || !verb || verb.punct || !agrees(verb, "3s") || has(verb, /:Q/)) {
                        return;
                    }
                    if (!has(verb, /:[NA]/) || (k > i + 1 && ["si", "quand", "lorsque", "lorsqu'", "puisque", "puisqu'"].includes(prev?.lower)) || (["comment", "pourquoi", "quand", "si", "comme"].includes(prev?.lower) && ALL_DETS.has(text(k + 1)))) {
                        swap(i, "on", "« on » (= quelqu'un, nous) est le sujet du verbe au singulier. « ont » est le verbe avoir.", "on_sujet", verb);
                    }
                    return;
                }
                case "on": {
                    // « Les deux règles on été lues », « ceux-ci on le même format » : après « on », aucun verbe.
                    if (!prev || (prev.punct && prev.text !== ")") || (!prev.punct && !has(prev, /:[NAQ]/) && morph(prev).length > 0)) {
                        return;
                    }
                    let k = i + 1;
                    while (k < i + 3 && ["le", "la", "les", "l'", "leur", "un", "une", "des"].includes(text(k))) {
                        k++;
                    }
                    const t = tokens[k];
                    const verbless = t && !t.punct && morph(t).length > 0 && !agrees(t, "3s") && !CLITICS.has(t.lower) && k <= i + 2;
                    const group = verbless && (k > i + 1 ? has(t, /:[NA]/) : has(t, /:Q/));
                    const s = clauseStartAt(prev.punct ? i - 1 : i);
                    const before = tokens.slice(prev.punct ? 0 : s, i);
                    const many = before.some((u, n) => (noun(u, "p") && !noun(u, "s") && !(n > 0 && PREPOSITIONS.has(before[n - 1].lower)))) || (text(s - 1) === "et" && noun(prev, null) && ALL_DETS.has(text(s)));
                    if (group && many && noSureVerb(s, i)) {
                        swap(i, "ont", MESSAGES.ont, "ont_manquant", t);
                    }
                    return;
                }
                case "son": {
                    if (!prev || prev.punct && prev.text !== ")" || ALL_DETS.has(prev.lower) || /^(?:bandes?|pistes?|cartes?|effets?|prises?|niveaux?|fichiers?|mur|gros|bon|beau)$/.test(prev.lower) || !(has(prev, /:[NAQ]/) || morph(prev).length === 0 || (has(prev, /:Y/) && ["dans", "en", "des"].includes(following)))) {
                        return;
                    }
                    const s = clauseStartAt(i);
                    const many = tokens.slice(s, i).some((u) => (has(u, /:[NAQ]/) && has(u, /:p(?=[:/])/))) || text(s - 1) === "et";
                    const pluralWord = has(next, /:[AQ]/) && !next.punct && morph(next).some((m) => /:[AQ]/.test(m) && /:[pi](?=[:/])/.test(m)) && !agrees(next, "3s") && !agrees(next, "3p") && (endOrPunct(tokens[i + 2]) || has(next, /:p(?=[:/])/)) && !noun(tokens[i + 2], "s");
                    if (many && noSureVerb(s, i) && (C13HO_AFTER_SONT.has(following) || pluralWord)) {
                        swap(i, "sont", "Avec un sujet au pluriel, il faut le verbe être : « sont ». « son » est le possessif (son vélo).", "sont_manquant", next);
                    }
                    return;
                }
                case "sont":
                    // « sans sont accord », « le pilote et sont véhicule » : un nom au singulier, sans sujet pluriel.
                    if (prev && !prev.punct && nounOnly(next, "s") && !noun(next, "p") && !next.text.includes("-") && (["sans", "avec", "dans", "pour", "par", "sur", "de", "à", "sous", "chez", "contre", "selon", "après", "avant"].includes(prev.lower) || (conjugated(i - 1) && !auxiliary(prev)))) {
                        quiet(prev, /conf/);
                        swap(i, "son", "Devant un nom au singulier, le possessif « son » (son vélo). « sont » est le verbe être.", "son_possessif", next);
                    }
                    return;
                case "tout": {
                    // « Bonjour à toutes et à tout », « nous avons tout été reçus », « les voir tout réunis ».
                    const both = prev?.lower === "à" && text(i - 2) === "et" && text(i - 3) === "toutes";
                    const people = tokens.slice(Math.max(0, i - 6), i).some((t) => ["nous", "vous", "ils", "elles", "les", "on"].includes(t.lower) || DET_PLUR.has(t.lower));
                    const gathered = people && ((AVOIR_FORMS.has(prev?.lower) && text(i - 2) === "les" && has(next, /:Q/) && !has(next, /:s(?=[:/])/) && has(next, /:p(?=[:/])/)) || (following === "été" && AVOIR_FORMS.has(prev?.lower) && has(tokens[i + 2], /:[QA].*:p/)) || ["réunis", "issus", "devenus", "venus", "partis", "arrivés", "présents", "invités", "membres"].includes(following) || (following === "d'" && text(i + 2) === "accord"));
                    if (both || gathered) {
                        swap(i, "tous", "« tous » = chacun d'eux, au pluriel (ils sont tous venus). « tout » = la chose entière.", "tous_pluriel", next);
                        return;
                    }
                    // (« malgré tout, ces hommes », « pas du tout les pieds », « avant tout les erreurs ».)
                    if (["les", "ses", "ces", "mes", "tes", "nos", "vos"].includes(following) && !["malgré", "du", "avant", "après", "surtout"].includes(prev?.lower) && !(prev?.lower === "de" && following === "vos") && word(i + 2) && !agrees(tokens[i + 2], "3s") && !CLITICS.has(text(i + 2)) && (morph(tokens[i + 2]).length > 0 ? has(tokens[i + 2], /:[NA]/) : /s$/.test(text(i + 2)))) {
                        const noun1 = [tokens[i + 2], tokens[i + 3]].find((t) => t && !t.punct && has(t, /:N/));
                        const female = !!noun1 && nounGender(noun1.text) === "f";
                        swap(i, female ? "toutes" : "tous", "Devant un groupe au pluriel, « tous » ou « toutes » (tous les jours, toutes ses affaires).", "tous_pluriel", next);
                    }
                    return;
                }
                case "ça": {
                    // « Elle ouvre ça fenêtre », « sur ça page » : un nom féminin au singulier suit.
                    const n = has(next, /:A/) && femNoun(tokens[i + 2]) && !hasFinite(next) ? i + 2 : i + 1;
                    const governed = !!prev && !prev.punct && ((PREPOSITIONS.has(prev.lower) && !["comme", "avec", "après"].includes(prev.lower)) || (conjugated(i - 1) && !verbLemmas(prev).some((l) => C13HO_LOOSE_VERBS.has(l))));
                    // (« Ils appellent ça routine » : attribut du complément.)
                    if (!(prev && verbLemmas(prev).includes("appeler")) && femNoun(tokens[n]) && !has(tokens[n], /:A/) && (!hasFinite(tokens[n]) || (governed && !["pas", "bien", "mal", "le", "la", "les", "de", "du", "des", "d'"].includes(text(n + 1))))) {
                        swap(i, "sa", "Devant un nom féminin, le possessif « sa » (sa page). « ça » = cela.", "sa_possessif", next);
                    }
                    return;
                }
                case "là": {
                    const pronoun = ["sienne", "mienne", "tienne", "vôtre", "nôtre", "plupart"].includes(following) || (["meilleure", "première", "dernière", "pire"].includes(following) && endOrPunct(tokens[i + 2]));
                    // « j'ai dû là réinstaller » : un pronom entre le verbe et son infinitif.
                    const object = has(next, /:Y/) && !has(next, /:[NA]/) && ["dû", "pu", "voulu", "fallu", "dois", "doit", "peux", "peut", "veux", "veut", "vais", "va", "vas", "faut", "devez", "pouvez", "devons", "pouvons", "pour", "faudra", "faudrait"].includes(prev?.lower);
                    const same = following === "même" && femNoun(tokens[i + 2]) && !hasFinite(tokens[i + 2]) && ["de", "d'", "à", "dans", "sur"].includes(prev?.lower);
                    const article = following !== "côte" && !ETRE_FINITE.has(prev?.lower) && femNoun(next) && !has(next, /:A/) && !name(next) && (!hasFinite(next) || (opening && !ALL_DETS.has(text(i + 2)) && word(i + 2)));
                    if (!prev?.text.endsWith("-") && (pronoun || object || same || article)) {
                        swap(i, "la", "Devant un nom féminin, l'article « la », sans accent. « là » indique un lieu ou un moment.", "la_article", next);
                    }
                    return;
                }
                case "ce": {
                    if (["faire", "que", "qu'", "qui", "dont", "à"].includes(following) || next.text.includes("-")) {
                        return;
                    }
                    // « Les enfants ce sont couchés » : le sujet est là, un participe suit (« ces gens ce sont des amis » reste).
                    if (["sont", "est", "étaient", "était", "seront", "sera", "seraient", "serait"].includes(following) && prev && !prev.punct && (has(prev, /:[NAQ]/) || name(prev)) && !has(prev, /:G/)) {
                        const n = skipAdverbs(i + 2);
                        const pronominal = has(tokens[n], /:Q/) && !has(tokens[n], /:[GY]/) && flags(tokens[n]).some((f) => /[pqx]/.test(f));
                        if (pronominal && surplus(i) <= 0) {
                            swap(i, following === "sont" || following.startsWith("ser") ? "se" : "s'", "Verbe pronominal après son sujet : « se » (ils se sont levés). « ce » montre (ce sont eux).", "se_verbe", tokens[n]);
                            return;
                        }
                    }
                    const infinitive = has(next, /:Y/) && !has(next, /:[NA]/) && ["pour", "de", "à", "sans"].includes(prev?.lower);
                    const clitic = ["les", "la", "lui", "y", "en"].includes(following) && conjugated(i + 2);
                    const masculine = morph(next).some((m) => /:N/.test(m) && /:[me]/.test(m) && /:[si]/.test(m)) && !(following === "fait" && has(prev, /:N/) && PREPOSITIONS.has(text(i + 2)) && surplus(i) <= 0)
                        || (has(next, /:[AQ]/) && has(tokens[i + 2], /:N/));
                    const reflexive = agrees(next, "3s") && !masculine && !auxiliary(next) && !["peut", "doit", "va", "semble", "devait", "pourrait", "devrait", "pouvait", "peuvent", "doivent", "devra", "pourra"].includes(following);
                    if (infinitive || ((afterWord || ["qui", "tout", "ne", "ça"].includes(prev?.lower)) && (clitic || reflexive))) {
                        swap(i, "se", "Devant un verbe, le pronom « se » (il se ferme). « ce » montre (ce bac).", "se_verbe", next);
                    }
                    return;
                }
                case "peu": {
                    let k = i + 1;
                    while (k < i + 4 && (CLITICS.has(text(k)) || ["toujours", "aussi", "encore", "pas", "donc", "très", "déjà"].includes(text(k)))) {
                        k++;
                    }
                    const t = tokens[k];
                    if (afterWord && prev.lower !== "petit" && has(prev, /:[NAQ]/) && !has(prev, /:[VGW]/) && t && !t.punct && has(t, /:Y/) && (!has(t, /:[NA]/) || ["être", "avoir"].includes(t.lower)) && surplus(i) <= 0) {
                        swap(i, "peut", "Devant un infinitif, le verbe pouvoir : « peut ». « peu » = pas beaucoup.", "peut_infinitif", t);
                    }
                    return;
                }
                case "peut":
                    if (afterWord && (endOrPunct(next) || ["à", "de", "d'"].includes(following)) && ((has(prev, /:Y/) && !has(prev, /:[NA]/)) || conjugated(i - 1))) {
                        swap(i, "peu", "« peu » = pas beaucoup (il coûte peu). « peut » est le verbe pouvoir.", "peu_adverbe", next);
                    }
                    return;
                case "leur":
                    // (« Tu leur donnes un verre » : un verbe derrière son sujet ; « Il range leur donnes » garde sa remarque.)
                    if (["tu", "ne", "n'"].includes(prev?.lower) && agrees(next, "2s")) {
                        return;
                    }
                    if (nounOnly(next, "p") && !noun(next, "s") && !["1s", "3s", "1p", "2p", "3p"].some((p) => agrees(next, p))) {
                        swap(i, "leurs", "Devant un nom au pluriel, « leurs » (leurs règles).", "leurs_pluriel", next);
                    }
                    return;
                case "leurs":
                    // « leurs badge » : deux fautes possibles ; le possessif seul en trop est la plus courante.
                    if (nounOnly(next, "s") && !noun(next, "p") && !/[szx]$/.test(following) && !next.text.includes("-") && !(word(i + 2) && (has(tokens[i + 2], /:[AQ]/) && /[sx]$/.test(text(i + 2)) || agrees(tokens[i + 2], "3p")))) {
                        const singular = `leur ${next.text}`;
                        const plural = `leurs ${next.text}s`;
                        add(tokens[i], next.end, (getMorph(`${next.text}s`) ?? []).length > 0 ? [singular, plural] : singular, "Un seul objet par personne : « leur badge » ; plusieurs : « leurs badges ».", "leur_leurs_nom", true);
                        quiet(next, /./);
                    }
                    return;
                case "mes": {
                    let k = i + 1;
                    let plural = false;
                    if (["pas", "plus", "aussi", "surtout"].includes(following)) {
                        k++;
                    }
                    for (; k < i + 5 && word(k) && !plural; k++) {
                        plural = has(tokens[k], /:[NAQ]/) && has(tokens[k], /:[pi](?=[:/])/) || (morph(tokens[k]).length === 0 && /[sxz]$/i.test(tokens[k].text)) || /^\d|^(?:deux|trois|quatre|cinq|six|dix)$/.test(text(k));
                    }
                    const impossible = !next.punct && (i > 0 || C13HO_PRONOUNS.has(following)) && (C13HO_PRONOUNS.has(following) || ["plus", "quand", "si", "sans", "pour", "avec", "dans", "aussi", "surtout", "toujours", "aucun", "aucune", "chaque"].includes(following) || ALL_DETS.has(following) || finiteOnly(next) || (prev?.text === "," && (isAdverb(next) || /^\p{Lu}/u.test(next.text))) || following === "absent" || /-(?:moi|toi|le|la|les|lui|nous|leur|vous)$/.test(following));
                    if ((following === "pas" && prev?.text === "," && PREPOSITIONS.has(text(i + 2))) || impossible && (!plural || C13HO_PRONOUNS.has(following) || ALL_DETS.has(following))) {
                        swap(i, "mais", "« mais » oppose deux idées. « mes » est le possessif (mes clés).", "mais_oppose", next);
                    }
                    return;
                }
                case "mais":
                    // « Mais chers collègues, », « inscrire mais deux enfants à la cantine ».
                    if ((opening && ["chers", "chères"].includes(following)) || ["salutations", "excuses", "condoléances", "hommages", "coordonnées"].includes(following) || (!!prev && !prev.punct && ((has(prev, /:[YQ]/) && !has(prev, /:[NA]/)) || (has(prev, /:Q/) && AVOIR_FORMS.has(text(i - 2))))
                        && (() => {
                            let n = i + 1;
                            while (n < i + 4 && (/^(?:deux|trois|quatre|cinq|six|dix)$/.test(text(n)) || (has(tokens[n], /:A/) && has(tokens[n], /:[pi](?=[:/])/) && noun(tokens[n + 1], "p")))) {
                                n++;
                            }
                            return nounOnly(tokens[n], "p") && !noun(tokens[n], "s") && !tokens.slice(n + 1, segmentEnd(n + 1)).some((t) => agrees(t, "3p") || ["et", "ou"].includes(t.lower));
                        })())) {
                        swap(i, "mes", "Devant un nom au pluriel, le possessif « mes » (mes données). « mais » oppose deux idées.", "mes_possessif", next);
                        return;
                    }
                    if ((nounOnly(next, "p") || (["aussi", "tous", "toutes"].includes(prev?.lower) && noun(next, "p"))) && !noun(next, "s") && !hasFinite(next)
                        && ((opening && (endOrPunct(tokens[i + 2]) ? text(i + 2) !== "," : agrees(tokens[i + 2], "3p") && !has(tokens[i + 2], /:N/)))
                            || ["aussi", "de", "dans", "sur", "pour", "à", "avec", "tous", "toutes", "chez"].includes(prev?.lower) || (!!prev && !prev.punct && conjugated(i - 1)))) {
                        swap(i, "mes", "Devant un nom au pluriel, le possessif « mes » (mes données). « mais » oppose deux idées.", "mes_possessif", next);
                    }
                    return;
                case "où": {
                    // (« quoi, où et le résultat » : Grammalecte y voit « où est ».)
                    if (following === "et" && prev?.text === ",") {
                        quiet(tokens[i + 1], /conf_où_est/);
                        return;
                    }
                    // « où par la poste », « numéro où identifiant » : « où » ouvre une proposition avec son verbe.
                    if (!prev || next.punct && !["«", "“"].includes(next.text) || (prev.punct && prev.text !== "," && prev.text !== "»")) {
                        return;
                    }
                    const end = next.punct ? segmentEnd(i + 2) : segmentEnd(i + 1);
                    const verbless = !tokens.slice(i + 1, end).some((t) => hasFinite(t) || has(t, /:Y/) || ["on", "son"].includes(t.lower)) && !["là", "importe", "jusqu'", "jusque", "d'", "par", "partout"].includes(prev.lower) && tokens[end]?.text !== "…" && !(end === tokens.length && cutLine(line)) && !(name(next) && tokens[end]?.text === ",");
                    const bareNoun = nounOnly(next, null) && !(tokens[i + 2]?.punct && /^[\\/._]$/.test(tokens[i + 2].text)) && !hasFinite(next) && !has(next, /:Y/) && !["importe", "jusqu'", "d'", "partout"].includes(prev.lower) && !/^\p{Lu}/u.test(next.text) && afterWord;
                    // « où bien », « où celle-ci », « à support@… où consultez l'aide » : ni sujet ni verbe à soi.
                    const order = agrees(next, "2p") && !has(next, /:[NA]/) && !next.text.includes("-") && !SUBJECTS.has(text(i + 2));
                    const both = (following === "bien" && !["des", "du", "de"].includes(text(i + 2))) || (["celui", "celle", "ceux", "celles"].includes(following) && afterWord);
                    const asked = prev.text === "," && /-(?:il|elle|on|je|tu|ils|elles|nous|vous)$/.test(following) && tokens.slice(Math.max(0, i - 20), i).some((t) => t.lower === "est-ce" || t.lower === "faut-il" || t.lower === "vaut-il");
                    if (order || both || asked) {
                        swap(i, "ou", "« ou » = ou bien. « où » ouvre une proposition de lieu ou de temps, avec son verbe.", "ou_choix", next);
                        return;
                    }
                    if ((verbless && !["ça", "donc", "encore", "alors", "que", "qu'", "exactement", "et", "ou", "non", "pas", "jamais", "même", "quoi", "là", "ce", "cette"].includes(following) && !SUBJECTS.has(following) && text(end) !== "?") || bareNoun) {
                        swap(i, "ou", "« ou » = ou bien. « où » ouvre une proposition de lieu ou de temps, avec son verbe.", "ou_choix", next);
                    }
                    return;
                }
                case "ou": {
                    // « le dossier ou ranger les photos » : un nom, « ou », un infinitif, sans infinitif avant.
                    const s = clauseStartAt(i);
                    const infinitive = has(next, /:Y/) && !has(next, /:[NA]/) && afterWord && noun(prev, null) && !has(prev, /:Y/) && !tokens.slice(Math.max(0, i - C13HO_REACH), i).some((t) => has(t, /:Y/)) && !/^\p{Lu}/u.test(next.text);
                    // « on reprend ou il en était », « les lieux ou est le chef ».
                    const inPlace = SUBJECTS.has(following) && text(i + 2) === "en" && ["est", "était", "étais", "sont", "étaient", "suis", "sommes", "êtes"].includes(text(i + 3)) && endOrPunct(tokens[i + 4]);
                    const located = afterWord && noun(prev, null) && ["est", "sont", "était", "étaient"].includes(following) && ["le", "la", "l'", "les"].includes(text(i + 2)) && noSureVerb(s, i) && !["seul", "seule", "même", "plus", "premier", "première"].includes(text(i + 3));
                    // « là ou tu les as mis », « dis-moi ou tu dors », « ou que tu ailles », « on se retrouve ou ? ».
                    const clauseNext = SUBJECTS.has(following) || ["l'", "les", "le", "la"].includes(following) || ETRE_FINITE.has(following);
                    const there = prev?.lower === "là" && text(i - 2) !== "ça" && (SUBJECTS.has(following) || (ALL_DETS.has(following) && noun(tokens[i + 2], null)));
                    const before = ["pas", "plus", "juste", "bien"].includes(prev?.lower) ? i - 2 : i - 1;
                    const wondered = clauseNext && (/^(?:dis|dites|montre|montrez|rappelle|explique)-(?:moi|lui|nous|leur)$/.test(text(before)) || (["sais", "sait", "savez", "savoir", "ignore", "demande", "devine", "devinez"].includes(text(before)) && SUBJECTS.has(following) && (before !== i - 1 || !["le", "la"].includes(text(before - 1)))));
                    const wherever = (i === 0 || /^[.!?…]$/.test(prev.text)) && ["que", "qu'"].includes(following) && (SUBJECTS.has(text(i + 2)) || ALL_DETS.has(text(i + 2))) && tokens.slice(i + 3, i + 6).some((t) => has(t, /:S[pq]/) && !has(t, /:I[pq]/));
                    const asked = next.text === "?" && !!prev && !prev.punct;
                    // « une épicerie ou l'on vendait », « il y a des jours ou tout va mal ».
                    const oneSold = afterWord && noun(prev, null) && following === "l'" && text(i + 2) === "on" && !tokens.slice(s, i).some((t) => ["on", "nous"].includes(t.lower));
                    const existing = afterWord && noun(prev, null) && ["des", "un", "une"].includes(text(i - 2)) && text(i - 3) === "a" && text(i - 4) === "y" && (SUBJECTS.has(following) || (following === "tout" && conjugated(i + 2)) || ["personne", "rien"].includes(following));
                    if (oneSold || existing || infinitive || inPlace || located || there || wondered || wherever || asked) {
                        swap(i, "où", "« où », avec un accent, dit le lieu ou le moment (le dossier où ranger). « ou » = ou bien.", "ou_place", next);
                    }
                    return;
                }
                case "sa": {
                    // « la preuve que sa marche » : après « que », « si », « dès que », le mot suivant est le seul verbe.
                    const opener = ["que", "si", "quand", "lorsque", "puisque"].includes(prev?.lower) && !tokens.slice(Math.max(0, i - 5), i).some((t) => ["ne", "n'"].includes(t.lower)) && (prev.lower !== "que" || ["dès", "avant", "preuve", "parce", "pour", "afin"].includes(text(i - 2)) || hasFinite(tokens[i - 2]) || has(tokens[i - 2], /:Y/));
                    if ((opener || prev?.text === "(") && agrees(next, "3s") && !name(next) && (endOrPunct(tokens[i + 2]) || ["pas", "bien", "mal", "mieux"].includes(text(i + 2)))) {
                        swap(i, "ça", MESSAGES.ca, "ca_sujet", next);
                    }
                    return;
                }
                case "s'": {
                    // « Il a accepté s'en hésiter », « on y retourne s'en protester » : rien n'appelle un infinitif avant.
                    if (following === "en" && has(tokens[i + 2], /:Y/) && !has(tokens[i + 2], /:[NA]/) && prev && !prev.punct && !PREPOSITIONS.has(prev.lower) && !has(prev, /:Y/) && !hasFinite(prev) && !C13HO_SUBORDINATORS.has(prev.lower)
                        && !verbLemmas(tokens[i + 2]).some((l) => /^(?:prendre|tenir|sortir|aller|occuper|servir|souvenir|charger|moquer|passer|remettre|vouloir|débarrasser|apercevoir|contenter|approcher|éloigner|retourner|réjouir|inspirer|assurer|plaindre|méfier|mêler|emparer|tirer|rendre|lasser|soucier|lever|foutre|ficher|balancer|accommoder|amuser|étonner|échapper|écarter|détacher)$/.test(l))
                        && !["fallu", "pu", "dû", "voulu", "su", "osé", "laissé", "fait", "préféré", "failli", "pas", "plus", "jamais", "rien", "que", "et", "ou", "mieux", "bien"].includes(prev.lower)) {
                        add(tokens[i], next.end, "sans", "« sans » + infinitif : sans le faire (sans hésiter). « s'en » appartient au verbe (il s'en va).", "sans_infinitif", true);
                        return;
                    }
                    // « Le plan se cite, s'en brouillon » : « s'en » demande un verbe.
                    if (following === "en" && word(i + 2) && nounOnly(tokens[i + 2], null) && !hasFinite(tokens[i + 2]) && !has(tokens[i + 2], /:[YV]/)) {
                        add(tokens[i], next.end, "sans", "Devant un nom, la préposition « sans ». « s'en » se place devant un verbe (il s'en va).", "sans_nom", true);
                        return;
                    }
                    // « Rien ne sort : s'est l'usage », « s'est elle qui décide » : un groupe nominal suit, sans participe.
                    if (following !== "est" || (prev && !prev.punct && !["et", "mais", "car", "donc", "que", "si", "quand", "ici", "alors", "puis"].includes(prev.lower))) {
                        return;
                    }
                    const k = i + 2;
                    const stop = segmentEnd(k);
                    const participleAfter = tokens.slice(k, stop).some((t, n) => has(t, /:Q/) && !ALL_DETS.has(text(k + n - 1)) && !["qui", "que", "qu'"].some((q) => tokens.slice(k, k + n).some((u) => u.lower === q)));
                    const group = ALL_DETS.has(text(k)) && !TIME_NOUNS.has(text(k + 1)) && !["peu", "espace", "plupart", "temps"].includes(text(k + 1)) || (["au", "aux", "du"].includes(text(k)) && !["contraire", "moins", "plus", "début", "départ"].includes(text(k + 1)));
                    const presented = (["moi", "toi", "lui", "elle", "nous", "vous", "eux", "elles"].includes(text(k)) || name(tokens[k]) || morph(tokens[k]).length === 0) && ["qui", "que", "qu'"].includes(text(k + 1));
                    if (tokens[k] && (presented || (group && !participleAfter))) {
                        add(tokens[i], next.end, "c'est", MESSAGES.cest, "cest_groupe", true);
                        quiet(tokens[k], /./);
                    }
                    return;
                }
                default:
            }
        };

        // Dernier mot d'une ligne coupée (« …la fusion d'une PR à sa ») : la suite est à la ligne d'après, rien n'est
        // sûr de ce mot-outil.
        const lastWord = tokens.at(-1);
        if (lastWord && cutLine(line) && ["la", "sa", "ce", "se", "on", "son", "et", "ou", "a", "à", "dans", "sur"].includes(lastWord.lower)) {
            outils.currentResults.vetoes.push({ start: lastWord.start, end: lastWord.end, rule: /./ });
        }

        tokens.forEach((token, i) => {
            // (Un mot cité seul entre guillemets, « ou », n'a pas de rôle dans la phrase.)
            if (token.punct || (/^[«"“]$/.test(tokens[i - 1]?.text) && /^[»"”]$/.test(tokens[i + 1]?.text))) {
                return;
            }
            linkers(i);
            senseWord(i);
            smallWords(i);
            functionWord(i);
            switch (token.lower) {
                case "ses":
                case "ces":
                case "sait":
                    cEst(i);
                    break;
                case "a":
                    aPreposition(i);
                    break;
                case "qu'":
                    if (["elle", "elles"].includes(text(i + 1))) {
                        quelle(i);
                    }
                    break;
                case "quelle":
                case "quelles":
                    quelle(i);
                    break;
                case "tous":
                    tousTout(i);
                    thanks(i);
                    break;
                case "tout":
                    thanks(i);
                    break;
                case "leur":
                    leurNumber(i);
                    break;
                case "na":
                case "as":
                case "ta":
                case "ma":
                case "la":
                case "met":
                case "mets":
                case "mais":
                case "mes":
                    hiddenAuxiliary(i);
                    break;
                case "leurs":
                    leurs(i);
                    break;
                case "où":
                    if (i > 0 || text(i + 1) === "alors") {
                        ouAccent(i);
                    }
                    break;
                case "ou":
                    ouRelative(i);
                    break;
                case "du":
                    duAccent(i);
                    break;
                case "et":
                    if (i > 0 && word(i + 1)) {
                        etEst(i);
                    }
                    break;
                case "à":
                    if (i > 0 && tight(i, i + 1)) {
                        aAvoir(i);
                    }
                    break;
                case "on":
                    if (i > 0 && tight(i, i + 1)) {
                        onOnt(i);
                    }
                    onNegation(i);
                    break;
                case "t'":
                case "c'":
                case "s'":
                case "m'":
                    determinerFor(i);
                    if (token.lower === "s'" && text(i + 1) === "est") {
                        cEst(i);
                    }
                    break;
                case "est":
                case "es":
                case "sont":
                case "sommes":
                case "êtes":
                case "suis":
                    if (i > 1 && word(i + 1)) {
                        subjunctive(i);
                    }
                    break;
                default:
                    break;
            }
        });
    }

    return { campagne10Homophones, campagne11Homophones, campagne12Homophones, campagne13Homophones };
});
