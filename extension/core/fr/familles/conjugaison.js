// Aria Plume — règles françaises, famille conjugaison (personne, temps, mode).
// Une famille par fichier : chacune s'inscrit auprès de Homophones (homophones.js) au chargement par
// fr/worker.js, reçoit les outils du module (morphologie, ensembles de mots, fonctions communes) et
// rend ses règles. Chaque règle reçoit (tokens, push, line) et s'appelle dans find(), après les règles
// de homophones.js : d'abord celles des campagnes 10 et 11 dans leur ordre d'origine, puis les autres,
// famille par famille. Une nouvelle règle de cette famille s'ajoute ici et dans l'objet rendu.
"use strict";

Homophones.famille("conjugaison", (outils) => {
    const {
        getMorph,
        DET_SING,
        DET_PLUR,
        PREPOSITIONS,
        CLAUSE_WORDS,
        NOT_PARTICIPLE,
        BE_FORMS,
        QUEL,
        OBJECT_PRONOUNS,
        SUBJECTS,
        TIME_WORDS,
        ETRE_FINITE,
        A_INFINITIVE_VERBS,
        morph,
        has,
        isParticiple,
        isPureAdjective,
        noun,
        ALL_DETS,
        simpleNounPhrase,
        nounPhraseBefore,
        clauseStart,
        coordinated,
        hasConj,
        participleEntry,
        lemmaOf,
        isTimeComplement,
        personOf,
        AVOIR_FORMS,
        qForm,
        INF_CLITICS,
        DE_INF_LEMMAS,
        IMPERATIVE_LINKS,
        STOP_SCAN,
        CLITICS,
        SUBJECT_PERSON,
        nextFiniteVerb,
        keepCase,
        c10DateEnd,
        find,
        agreementBefore,
        isAdverb,
        TIME_NOUNS,
        QUANTITY_DETS,
        subjunctiveAt,
        SUBORDINATE_STARTS,
        COLLECTIVE,
    } = outils;

    // --- Campagne 10 (14/12/2026) : conjugaison — formes, temps, modes, é/er, et « a » / « à »
    // devant un infinitif ou un participe. Chaque règle part d'un motif général, se tait dès qu'une
    // autre règle d'Aria a parlé au même endroit et cède sur tout cas douteux.
    // Adverbes qui peuvent séparer l'auxiliaire du participe (« a déjà envoyé »).
    const C10_AUX_ADVERBS = new Set(["déjà", "bien", "enfin", "encore", "aussi", "tout", "toujours", "finalement", "également", "vite", "pas", "jamais", "plus", "rien", "beaucoup", "vraiment", "même", "trop", "mal", "presque", "souvent", "longtemps"]);

    // Verbes de durée ou qui appellent « à » (« il a passé la journée, à chercher ») : après eux, la
    // virgule peut introduire « à » + infinitif.
    const C10_A_GOVERNORS = new Set([...A_INFINITIVE_VERBS, "mettre", "perdre", "consacrer", "occuper", "employer", "prendre", "rester", "être"]);

    // Adverbes de degré devant un adjectif ou un participe (« très bien situé »).
    const C10_DEGREE = new Set(["très", "trop", "assez", "si", "super", "hyper", "fort", "tellement", "plutôt", "bien", "mal", "mieux", "parfaitement", "entièrement", "complètement", "totalement", "peu", "moins", "plus", "particulièrement", "idéalement"]);

    // Adverbes entre « être » et un participe (« serait alors effectué », « très bien situé »).
    const C10_BE_ADVERBS = new Set([...C10_DEGREE, "alors", "déjà", "ensuite", "aussi", "toujours", "encore", "rapidement", "automatiquement", "normalement", "probablement", "certainement", "sûrement", "également", "immédiatement", "directement", "enfin", "bientôt", "donc", "vite", "correctement", "entièrement"]);

    // Noms qui annoncent une définition (« mon but est aider ») : l'infinitif y est attribut, pas un participe.
    const C10_DEFINITIONAL = new Set(["urgence", "question", "difficulté", "chose", "but", "objectif", "idée", "rêve", "principe", "règle", "secret", "priorité", "mission", "rôle", "tâche", "travail", "métier", "devoir", "problème", "solution", "souci", "astuce", "défi", "enjeu", "intérêt", "avantage", "inconvénient", "important", "essentiel", "mieux", "pire", "seul", "seule", "premier", "première", "dernier", "dernière", "étape", "méthode", "technique", "consigne", "idéal", "envie", "plaisir", "passion", "occupation", "habitude", "réflexe", "conseil", "option", "choix", "risque", "danger", "erreur", "faute", "vrai", "difficile", "simple", "facile", "suivant", "suite", "programme", "plan", "projet", "job", "boulot"]);

    // Infinitifs laissés après « avoir » : « il a faire » est peut-être « il a à faire ».
    const C10_AMBIGUOUS_INFINITIVES = new Set(["faire", "dire", "voir", "savoir", "être", "avoir", "pouvoir", "devoir", "vouloir", "falloir", "aller", "venir", "lire", "boire", "rire"]);

    // Adverbes entre un verbe modal et son infinitif (« il faut tout changer »).
    const C10_MODAL_ADVERBS = new Set(["tout", "rien", "bien", "mieux", "vite", "encore", "toujours", "jamais", "pas", "plus", "même", "aussi", "beaucoup", "trop", "déjà", "absolument", "vraiment", "forcément", "sûrement", "enfin", "juste", "seulement", "simplement"]);

    // Une action faite par erreur ne peut être qu'un participe (« une ligne ajoutée par erreur »).
    const C10_BY_MISTAKE = new Set(["erreur", "mégarde", "inadvertance", "accident", "inattention", "négligence", "maladresse"]);

    // Mots qui ouvrent une proposition au subjonctif (« pour que », « avant que »…), et verbes qui
    // l'appellent (« il faut que », « je veux que »). « bien que » seulement en tête de proposition
    // (« il sait bien que tu viens » est à l'indicatif).
    const C10_SUBJ_CONJ = new Set(["pour", "afin", "avant", "sans", "pourvu", "moins", "quoique", "quoiqu'", "condition", "peur", "crainte"]);

    const C10_SUBJ_VERBS = new Set(["falloir", "vouloir", "souhaiter", "exiger", "désirer", "attendre", "préférer", "demander", "ordonner", "interdire", "craindre", "regretter", "proposer", "recommander", "éviter", "refuser"]);

    // Adverbes entre le verbe et « que » (« j'aimerais beaucoup que », « je voudrais bien que »).
    const C10_QUE_ADVERBS = new Set(["bien", "beaucoup", "vraiment", "tellement", "mieux", "simplement", "juste", "surtout", "absolument", "vivement", "donc", "aussi", "plutôt"]);

    // « veiller à ce que », « s'attendre à ce que » : subjonctif (« à ce que je vois » reste à l'indicatif ;
    // « son succès tient à ce qu'elle devient plus forte » aussi).
    const C10_A_CE_QUE = new Set(["veiller", "attendre", "opposer", "consentir", "habituer", "résigner"]);

    // « il est important que », « c'est dommage que » : subjonctif.
    const C10_SUBJ_ADJ = new Set(["important", "nécessaire", "essentiel", "indispensable", "urgent", "temps", "préférable", "possible", "impossible", "souhaitable", "normal", "dommage", "primordial", "impératif", "vital"]);

    // Futur de la 1re personne : repères qui imposent le futur (« dès réception », « lundi »,
    // « conformément à… »), et verbes dont le conditionnel est une politesse ou un avis (je voudrais,
    // je dirais, je vous serais reconnaissant) : jamais touchés.
    const C10_FUTURE_WORDS = new Set(["demain", "après-demain", "bientôt", "prochainement", "prochain", "prochaine", "prochains", "prochaines", "dès"]);

    const C10_WEEKDAYS = new Set(["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"]);

    const C10_AGREED = new Set(["convenu", "prévu", "promis", "demandé", "indiqué", "annoncé", "entendu", "souhaité"]);

    const C10_POLITE_LEMMAS = new Set(["être", "avoir", "vouloir", "aimer", "souhaiter", "pouvoir", "devoir", "préférer", "désirer", "adorer", "savoir", "falloir", "dire", "penser", "croire", "proposer", "suggérer", "conseiller", "recommander", "parier", "miser", "opter", "estimer", "imaginer", "ajouter", "apprécier", "remercier", "permettre", "tenir", "accepter", "choisir", "trouver", "valoir", "réjouir", "ravir", "enchanter", "plaire", "honorer", "contenter", "intéresser", "régaler"]);

    // Mots d'hypothèse, d'avis ou de préférence : avec eux, le conditionnel peut être voulu.
    const C10_HYPOTHESIS = new Set(["mais", "sinon", "autrement", "cas", "place", "personnellement", "perso", "normalement", "théoriquement", "principe", "idéalement", "idéal", "volontiers", "selon", "après", "sans", "avec", "pourtant", "moi", "ou", "même", "peut-être", "probablement", "sûrement", "plutôt", "bien", "mieux"]);

    // Verbes dont « vous » ou « nous » est le complément (« quel jour vous conviendrait ? »).
    const C10_OBJECT_PERSON_VERBS = new Set(["convenir", "arranger", "plaire", "agréer"]);

    function campagne10Conjugaison(tokens, push, line) {
        if (!hasConj) {
            return;
        }
        const add = (token, end, fix, message, rule) => {
            if (fix && !outils.currentResults.some((r) => r.start < end && token.start < r.end)) {
                push(token, end, keepCase(token.text, fix), message, rule, "conjugaison");
            }
        };
        const text = (k) => tokens[k]?.lower ?? "";
        const word = (k) => !!tokens[k] && !tokens[k].punct;
        // Fin de phrase : . ! ? ; … suivis d'une espace ou de la fin (pas « backup.log », « 7.40 »).
        const stop = (k) => tokens[k].punct && /^[.!?;…]$/.test(tokens[k].text) && (k + 1 >= tokens.length || tokens[k + 1].start > tokens[k].end);
        const sentenceStart = (k) => {
            let s = k;
            while (s > 0 && !stop(s - 1)) {
                s--;
            }
            return s;
        };
        const sentenceEnd = (k) => {
            let e = k;
            while (e < tokens.length && !stop(e)) {
                e++;
            }
            return e;
        };
        // Morphologie d'un mot à trait d'union (« Faut-il », « voulez-vous ») : celle de sa première partie.
        const headMorph = (t) => (t.text.includes("-") && morph(t).length === 0 ? morph({ text: t.text.split("-")[0], punct: false }) : morph(t));
        // Drapeaux du verbe dans le dictionnaire : « V1_it_q__a » → i intransitif, t transitif direct,
        // e/a auxiliaire être/avoir.
        const flagsOf = (entry) => /:V\d_([^:/]{7})/.exec(entry)?.[1] ?? "";
        const etreOnly = (entry) => {
            const flags = flagsOf(entry);
            return flags[5] === "e" && flags[6] !== "a";
        };
        const finiteOnly = (t) => !!t && !t.punct && has(t, /:V[^/]*:(Ip|Iq|Is|If|K|Sp)/) && !has(t, /:[NAQGRWDY]/);
        const isAux = (t) => !!t && (BE_FORMS.has(t.lower) || AVOIR_FORMS.has(t.lower));
        // Infinitif en -er ; un mot qui est aussi un nom (« placer », « dîner ») seulement si allowNoun.
        const infinitiveEr = (t, allowNoun = false) => !!t && !t.punct && /^\p{Ll}/u.test(t.text) && /er$/.test(t.lower) && has(t, /:Y/) && !has(t, allowNoun ? /:A/ : /:[NA]/);
        // Participe en -é d'un verbe en -er ; un mot qui est aussi un nom (« appelé », « reçu ») seulement
        // si allowNoun.
        const participleEr = (t, allowNoun = false) => {
            const entry = t && !t.punct && /^\p{Ll}/u.test(t.text) && /(?:é|ée|és|ées)$/.test(t.lower) && !has(t, allowNoun ? /:Y/ : /:[NY]/) && !NOT_PARTICIPLE.has(t.lower) ? participleEntry(t) : null;
            return entry && /er$/.test(lemmaOf(entry)) ? entry : null;
        };
        // Forme du participe qu'on a écrite comme un temps simple : « subit » (subi), « prit » (pris),
        // « partit » (parti) ; null si le mot n'est pas de cette sorte.
        // (Campagne 12 : allowNoun pour un mot qui est aussi un nom, quand le contexte exclut le nom : « se sont
        // plains ».)
        const participleOfFinite = (t, allowNoun = false) => {
            if (!t || t.punct || has(t, allowNoun ? /:[QY]/ : /:[QNY]/) || !/^\p{Ll}/u.test(t.text)) {
                return null;
            }
            for (const entry of morph(t).filter((m) => /:V[^/]*:(Ip|Is)/.test(m))) {
                const pp = conj.getConj(lemmaOf(entry), ":Q", ":m:s");
                // (Campagne 12 : aussi le participe en -t écrit avec la terminaison d'une autre personne, qui se prononce
                // pareil : « se sont plains » → plaints, « j'ai fais » → fait, « il a ris » → ri.)
                const sameSound = /[st]$/.test(pp) && pp.length > 2 && t.lower.replace(/[stxd]$/, "") === pp.slice(0, -1);
                if (pp && !NOT_PARTICIPLE.has(pp) && (t.lower === `${pp}t` || (t.lower === `${pp}s` && !has(t, /:Q/)) || (/s$/.test(pp) && t.lower === `${pp.slice(0, -1)}t`) || (sameSound && t.lower !== pp))) {
                    return { entry, lemma: lemmaOf(entry), pp };
                }
            }
            return null;
        };
        // Genre et nombre du groupe nominal start…k (déterminant en start, nom en k).
        const groupAgreement = (start, k) => {
            const nounMorph = morph(tokens[k]).filter((m) => /:N/.test(m));
            const gender = nounMorph.length && nounMorph.every((m) => /:f/.test(m)) ? "f" : nounMorph.length && nounMorph.every((m) => /:m/.test(m)) ? "m" : null;
            const number = DET_PLUR.has(tokens[start].lower) ? "p" : DET_SING.has(tokens[start].lower) ? "s" : null;
            return gender && number ? { gender, number } : null;
        };
        // Genre et nombre d'un groupe nominal qui se termine en k (« une accolade »).
        const nounAgreement = (k) => {
            const start = simpleNounPhrase(tokens, k + 1, null);
            return start < 0 ? null : groupAgreement(start, k);
        };
        // Date juste après : « le 2 décembre », « en janvier », « d'ici vendredi », « dès lundi ».
        const MONTHS = /^(?:janvier|février|mars|avril|mai|juin|juillet|août|septembre|octobre|novembre|décembre)$/;
        const dateAt = (k) => (["le", "au", "du"].includes(text(k)) && /^(?:\d{1,2}|1er)$/.test(text(k + 1)))
            || (text(k) === "en" && (MONTHS.test(text(k + 1)) || /^\d{4}$/.test(text(k + 1))))
            || (text(k) === "d'" && text(k + 1) === "ici") || text(k) === "dès";
        // Sujet à la 3e personne du singulier qui ouvre la phrase s0 et dont le verbe est un temps
        // composé (« Le plombier est arrivé », « Il a vérifié ») ; renvoie l'indice du participe.
        const compoundSubjectAt = (s0) => {
            let b = -1;
            if (["il", "elle", "on"].includes(text(s0))) {
                b = s0 + 1;
            } else if (word(s0) && /^\p{Lu}/u.test(tokens[s0].text) && (morph(tokens[s0]).length === 0 || has(tokens[s0], /:M/)) && !ALL_DETS.has(text(s0))) {
                b = s0 + 1;
            } else {
                for (let j = s0 + 2; j <= s0 + 4; j++) {
                    if (["a", "est"].includes(text(j)) && simpleNounPhrase(tokens, j, "s") === s0) {
                        b = j;
                        break;
                    }
                }
            }
            if (["ne", "n'"].includes(text(b))) {
                b++;
            }
            if (!["a", "est"].includes(text(b))) {
                return -1;
            }
            let p = b + 1;
            while (word(p) && C10_AUX_ADVERBS.has(text(p)) && p < b + 3) {
                p++;
            }
            return isParticiple(tokens[p]) ? p : -1;
        };

        tokens.forEach((token, i) => {
            if (token.punct) {
                return;
            }
            const lower = token.lower;
            const prev = tokens[i - 1];
            const next = tokens[i + 1];

            // A. « L'opérateur a identifier une coupure », « Ma sœur a acheter une voiture » → a identifié,
            //    a acheté : après un sujet, « a » est l'auxiliaire et le verbe en -er est son participe.
            //    Aussi dans une suite d'actions au passé composé : « Le plombier est arrivé à l'heure,
            //    a trouver la fuite » → a trouvé. Épargne « Le document a signer est sur ton bureau »
            //    (un verbe suit : c'est « à signer »), « J'ai une maison a vendre » (pas de sujet devant),
            //    « Il a passé la journée, a chercher ses clés » (verbe qui appelle « à »).
            if (lower === "a" && word(i + 1) && prev) {
                let k = i + 1;
                while (word(k) && C10_AUX_ADVERBS.has(text(k)) && k < i + 3) {
                    k++;
                }
                const w = tokens[k];
                const entry = infinitiveEr(w) ? morph(w).find((m) => /:Y/.test(m)) : null;
                if (entry && !etreOnly(entry)) {
                    const s0 = sentenceStart(i);
                    const pronoun = ["il", "elle", "on", "ça", "cela", "qui"].includes(prev.lower) && (prev.lower === "qui" || clauseStart(tokens, i - 1));
                    const name = /^\p{Lu}/u.test(prev.text) && !ALL_DETS.has(prev.lower) && (morph(prev).length === 0 || (has(prev, /:M/) && !has(prev, /:V/))) && clauseStart(tokens, i - 1);
                    // Le groupe nominal ouvre la phrase (« J'ai vu le technicien a changer… » : complément).
                    const verbish = (t) => finiteOnly(t) || isAux(t) || (!!participleEntry(t) && !morph(t).some((m) => /:N/.test(m) && !/:V/.test(m)));
                    // (Aussi avec un adjectif qui peut être un nom : « mon ancien opérateur ».)
                    let d = i - 2;
                    while (d > s0 && word(d) && has(tokens[d], /:A/) && !ALL_DETS.has(text(d)) && i - d < 4) {
                        d--;
                    }
                    const adjectiveGroup = word(i - 1) && has(prev, /:N/) && DET_SING.has(text(d)) && d < i - 1 && (d === s0 || tokens[d - 1].punct || CLAUSE_WORDS.has(text(d - 1)));
                    const nounSubject = !prev.punct && (nounPhraseBefore(tokens, i, "s") || adjectiveGroup) && !tokens.slice(s0, i - 1).some(verbish);
                    const indefinite = ["un", "une"].includes([...tokens.slice(s0, i)].reverse().find((t) => ALL_DETS.has(t.lower))?.lower);
                    // Un complément d'objet (ou de temps) suit : « a changer la pièce », « a planter cette nuit ».
                    // Sans lui, c'est souvent « à » (« Un appartement à louer dans le centre ») ; après « un »,
                    // l'objet est exigé (« Un problème à régler la semaine prochaine »).
                    const after = tokens[k + 1];
                    const timeAfter = isTimeComplement(tokens, k + 1);
                    const superlative = ["le", "la", "les"].includes(text(k + 1)) && ["plus", "moins", "mieux"].includes(text(k + 2));
                    const objectAfter = !!after && !after.punct && !timeAfter && !superlative && (ALL_DETS.has(after.lower) || /^\p{Lu}/u.test(after.text) || ["tout", "rien", "ça", "cela"].includes(after.lower));
                    const complement = objectAfter || (timeAfter && !(nounSubject && indefinite));
                    let series = false;
                    if (prev.text === "," || ["et", "puis"].includes(prev.lower)) {
                        const p = compoundSubjectAt(s0);
                        const governor = p >= 0 ? lemmaOf(participleEntry(tokens[p])) : null;
                        // Le verbe d'avant n'attend pas « à » + infinitif (« il a passé la journée, à chercher »,
                        // mais « il est passé ce matin » : avec « être », « passer » n'appelle rien), ou il a déjà
                        // son complément en « à » (« arrivé à l'heure »).
                        const withEtre = p >= 0 && tokens.slice(s0, p).some((t) => t.lower === "est");
                        const callsA = C10_A_GOVERNORS.has(governor) && (!withEtre || ["arriver", "rester", "parvenir"].includes(governor));
                        const between = p >= 0 ? tokens.slice(p + 1, i - 1) : [];
                        series = p >= 0 && p < i - 1 && (!callsA || between.some((t) => ["à", "au", "aux"].includes(t.lower)))
                            && !between.some((t) => STOP_SCAN.has(t.lower) && t.lower !== "et" || finiteOnly(t) || isAux(t) || (has(t, /:Y/) && !has(t, /:N/)) || ["pour", "afin", "sans", "de", "d'"].includes(t.lower));
                    }
                    // Complément placé avant (« la lettre qu'il a envoyée ») : accord à faire, on laisse.
                    const objectBefore = prev.lower !== "qui" && tokens.slice(s0, i).some((t) => ["que", "qu'"].includes(t.lower));
                    // Un verbe conjugué dans la suite de la proposition : « à » + infinitif complète le nom.
                    let laterVerb = false;
                    for (let j = k + 1; j < tokens.length && !stop(j) && !STOP_SCAN.has(text(j)) && !["puis", ","].includes(tokens[j].text.toLowerCase()); j++) {
                        if (finiteOnly(tokens[j]) || isAux(tokens[j])) {
                            laterVerb = true;
                            break;
                        }
                    }
                    if ((pronoun || name || nounSubject || series) && complement && !objectBefore && !laterVerb && !(nounSubject && indefinite && !objectAfter)) {
                        const form = conj.getConj(lemmaOf(entry), ":Q", ":m:s");
                        add(w, w.end, form, `Après le sujet, « a » est l'auxiliaire avoir : participe passé, « a ${form} ».`, "a_infinitif_participe");
                    }
                }
                // A'. Inversement, « m'ont appris a utiliser », « consiste a remettre » → à : « a » + infinitif
                //     juste après un verbe qui appelle « à » (apprendre, penser, consister…). Épargne « ce qu'il
                //     a appris a changé sa vie » (participe) et « ce qu'il a appris a changer… », où « ce qu'il
                //     a appris » peut être le sujet de « a ».
                const governed = !prev.punct && morph(prev).some((m) => /:V/.test(m) && A_INFINITIVE_VERBS.has(lemmaOf(m)) && lemmaOf(m) !== "avoir") && !morph(prev).some((m) => !/:V/.test(m) && /:[NA]/.test(m));
                let aux = i - 2;
                while (aux > 0 && CLITICS.has(text(aux)) && !["ne", "n'"].includes(text(aux))) {
                    aux--;
                }
                const relative = isAux(tokens[aux]) && SUBJECT_PERSON[text(aux - 1)] && ["que", "qu'"].includes(text(aux - 2));
                if (governed && word(k) && has(w, /:Y/) && !has(w, /:N/) && k === i + 1 && !relative) {
                    add(token, token.end, "à", `Après « ${prev.text} », la préposition « à » introduit l'infinitif : « à ${w.text} ».`, "a_devant_infinitif");
                }
                // A''. « les documents a fournir », « rien a dire » → à : « a » suivi d'un infinitif qui n'est pas
                //      en -er (son participe s'écrit autrement : fourni, dit) n'est jamais l'auxiliaire. Épargne
                //      un sujet juste avant (« il a finir », « Le chat a dormir » : participe mal écrit ?) et
                //      « avoir pouvoir de ».
                const ambiguousSubject = ["il", "elle", "on", "ça", "cela", "qui", "y", "je", "j'", "tu"].includes(prev.lower)
                    || (simpleNounPhrase(tokens, i, "s") >= 0 && clauseStart(tokens, simpleNounPhrase(tokens, i, "s")))
                    || (/^\p{Lu}/u.test(prev.text) && clauseStart(tokens, i - 1));
                const nonEr = word(i + 1) && /^\p{Ll}/u.test(next.text) && has(next, /:Y/) && !/er$/.test(next.lower) && next.lower !== "pouvoir";
                // (Pas après un pronom complément : « nous l'a faire », c'est « la faire ».)
                if (token.text === "a" && nonEr && !prev.punct && !ambiguousSubject && !isAux(prev) && !SUBJECTS.has(prev.lower) && !OBJECT_PRONOUNS.has(prev.lower)) {
                    add(token, token.end, "à", `« a » (avoir) n'est jamais suivi d'un infinitif : préposition, « à ${next.text} ».`, "a_devant_infinitif");
                }
            }

            // B. « Pense à mettre ton message et à transféré tes dossiers » → à transférer : « à » + infinitif
            //    coordonné à un premier « à » + infinitif. Seulement si « a » (avoir) est exclu : pas de
            //    sujet à la 3e personne du singulier (impératif, « ils m'ont appris à… »). Épargne
            //    « Il a hésité à partir et a accepté » (le sujet « il » peut porter « a accepté »).
            if (lower === "à" && ["et", "ou", "puis"].includes(text(i - 1))) {
                let k = i + 1;
                while (word(k) && CLITICS.has(text(k)) && k < i + 3) {
                    k++;
                }
                const w = tokens[k];
                const entry = participleEr(w);
                const s0 = sentenceStart(i);
                let coordinated = false;
                for (let j = i - 2; entry && j > s0 && !coordinated; j--) {
                    if (!["à", "a"].includes(text(j))) {
                        continue;
                    }
                    let m = j + 1;
                    while (word(m) && CLITICS.has(text(m)) && m < j + 3) {
                        m++;
                    }
                    const governor = tokens[j - 1];
                    if (!word(m) || !has(tokens[m], /:Y/) || !governor || governor.punct || !morph(governor).some((x) => /:V/.test(x) && A_INFINITIVE_VERBS.has(lemmaOf(x)) && lemmaOf(x) !== "avoir")) {
                        continue;
                    }
                    // Le verbe qui appelle « à » n'a pas de sujet qui pourrait aussi porter « a ».
                    let subjectOk = false;
                    if (has(governor, /:Y/)) {
                        subjectOk = true;
                    } else if (has(governor, /:Q/)) {
                        let a = j - 2;
                        while (a > s0 && C10_AUX_ADVERBS.has(text(a))) {
                            a--;
                        }
                        subjectOk = isAux(tokens[a]) && !["a", "est", "avait", "était", "aura", "sera", "aurait", "serait", "ait", "soit", "eut", "fut"].includes(text(a));
                    } else {
                        let a = j - 2;
                        while (a >= s0 && CLITICS.has(text(a)) && !["nous", "vous"].includes(text(a))) {
                            a--;
                        }
                        subjectOk = a < s0 || tokens[a].punct || ["je", "j'", "tu", "nous", "vous", "ils", "elles"].includes(text(a));
                    }
                    coordinated = subjectOk;
                }
                if (coordinated) {
                    const lemma = lemmaOf(entry);
                    add(w, w.end, lemma, `Deux verbes coordonnés après « à » : infinitif, « à ${lemma} ».`, "a_infinitif_coordonne");
                }
            }

            // C. « Serait-il possible de le visité ? » → visiter ; « pensez à les appelé » → appeler.
            //    « de le », « de les », « à le », « à les » ne s'emploient que devant un infinitif (sinon :
            //    du, des, au, aux). Pas « de la » ni « de l' » (« le dossier de l'incarcéré » : nom).
            if (["de", "à"].includes(lower) && ["le", "les"].includes(text(i + 1)) && /^\p{Ll}/u.test(tokens[i + 1].text)) {
                const w = tokens[i + 2];
                const article = text(i + 1);
                // Après « de le » ou « à les », un nom est impossible (du, aux) : « appelé » est le participe.
                const entry = participleEr(w, ["le", "les"].includes(article));
                if (entry) {
                    const lemma = lemmaOf(entry);
                    add(w, w.end, lemma, `Après « ${token.text} ${tokens[i + 1].text} », le verbe se met à l'infinitif : « ${lemma} ».`, "pronom_infinitif");
                }
            }

            // D. « Est-ce qu'il faut tout changé ? », « on peut plus bougé » → changer, bouger : après
            //    falloir, pouvoir ou devoir (et « aller tout »), même séparé par un adverbe, l'infinitif.
            //    « vouloir » est laissé (« je veux tout rangé », attribut), et « aller » seulement devant
            //    « tout » ou « rien » (« il va bien habillé » est juste).
            if (word(i + 1) && C10_MODAL_ADVERBS.has(text(i + 1))) {
                const modal = headMorph(token).filter((m) => /:V[^/]*:(Ip|Iq|If|K|Sp)/.test(m)).map(lemmaOf);
                const strong = modal.some((l) => ["falloir", "pouvoir", "devoir"].includes(l)) || lower === "fallu";
                const aller = modal.includes("aller") && ["tout", "rien"].includes(text(i + 1));
                if ((strong || aller) && !has(token, /:N/)) {
                    let k = i + 1;
                    while (word(k) && C10_MODAL_ADVERBS.has(text(k)) && k < i + 4) {
                        k++;
                    }
                    const w = tokens[k];
                    const entry = participleEr(w);
                    if (entry && !(aller && k !== i + 2)) {
                        const lemma = lemmaOf(entry);
                        add(w, w.end, lemma, `Après « ${token.text} », le verbe se met à l'infinitif : « ${lemma} ».`, "modal_infinitif");
                    }
                }
            }

            // E. « L'appartement était propre et très bien situer », « Un devis sera envoyer au client », « Le
            //    remboursement serait alors effectuer », « L'appartement sera vide et nettoyer » → situé, envoyé,
            //    effectué, nettoyé : infinitif en -er d'un verbe transitif après « être » (et un attribut
            //    coordonné ou des adverbes), attribut ou passif : participe accordé avec le sujet. Épargne
            //    « c'est bien manger » (infinitif sujet), « le plus dur est de bien négocier » (« de »), « mon
            //    but est aider les autres » (nom qui annonce une définition, objet après l'infinitif) et « il sait
            //    très bien situer » (pas de « être »).
            if (infinitiveEr(token, true) && i > 0) {
                let k = i;
                while (k > 0 && C10_BE_ADVERBS.has(text(k - 1)) && i - k < 3) {
                    k--;
                }
                let be = k - 1;
                const adverbs = k < i;
                if (text(be) === "et") {
                    be--;
                    while (be > 0 && word(be) && !isAux(tokens[be]) && (has(tokens[be], /:[AQ]/) || C10_BE_ADVERBS.has(text(be))) && k - be < 6) {
                        be--;
                    }
                }
                const entry = morph(token).find((m) => /:Y/.test(m));
                const coordinated = be < k - 1;
                // Sans adverbe ni attribut coordonné, l'infinitif suit « être » : passif seulement s'il n'a pas
                // d'objet (« sera envoyer au client », pas « est manger une pomme », « serait accorder que… »).
                const objectAfter = word(i + 1) && (ALL_DETS.has(text(i + 1)) || ["que", "qu'"].includes(text(i + 1)) || /^\p{Lu}/u.test(tokens[i + 1].text));
                // (Juste après « être », un mot qui est aussi un nom est ce nom : « il est reporter ».)
                // (Campagne 12 : aussi après « a été », « avait été » : « dont la carte a été présenter » → présentée.)
                const afterEte = text(be) === "été" && AVOIR_FORMS.has(text(be - 1));
                const beOk = be > 0 && (ETRE_FINITE.has(text(be)) || text(be) === "être" || afterEte) && !["c'", "ce", "ça", "cela"].includes(text(afterEte ? be - 2 : be - 1))
                    && flagsOf(entry)[1] === "t" && (adverbs || coordinated || (!objectAfter && !has(token, /:N/))) && !(text(i - 1) === "de" || text(i - 1) === "d'");
                let head = afterEte ? be - 2 : be - 1;
                while (head > 0 && ["ne", "n'"].includes(text(head))) {
                    head--;
                }
                const definitional = word(head) && (C10_DEFINITIONAL.has(text(head)) || ["plus", "moins", "mieux"].includes(text(head - 1)));
                // Sujet qui ouvre la phrase, suivi de compléments du nom (« Les postes de la comptabilité seront
                // migrer ») : accord avec son nom à lui, pas avec le dernier nom.
                const s0 = sentenceStart(i);
                let leading = null;
                let complemented = false;
                if (beOk && ALL_DETS.has(text(s0)) && text(s0) !== "du") {
                    let n = s0 + 1;
                    while (n < be && word(n) && !noun(tokens[n], null) && has(tokens[n], /:A/)) {
                        n++;
                    }
                    const between = tokens.slice(n + 1, be);
                    const complements = between.some((t) => ["de", "d'", "du", "des"].includes(t.lower))
                        && between.every((t) => !t.punct && !finiteOnly(t) && (["de", "d'", "du", "des", "la", "le", "l'", "les", "ne", "n'"].includes(t.lower) || noun(t, null) || has(t, /:[AQ]/)));
                    complemented = n < be && noun(tokens[n], null) && complements;
                    const found = complemented ? groupAgreement(s0, n) : null;
                    leading = found ? `${found.gender}:${found.number}` : null;
                }
                // (Genre incertain du nom sujet, « les postes » : on se tait plutôt que d'accorder avec le complément.)
                let agreement = beOk && !definitional && (leading || !complemented) ? leading ?? agreementBefore(line, tokens[be].start) : null;
                // Sujet que l'accord du worker ne voit pas (« aucun technicien n'est envoyer ») : le nom juste avant.
                if (beOk && !definitional && !agreement && !complemented && word(head) && has(tokens[head], /:N/) && !has(tokens[head], /:[AVW]/)) {
                    const nounMorph = morph(tokens[head]).filter((m) => /:N/.test(m));
                    const gender = nounMorph.every((m) => /:f/.test(m)) ? "f" : nounMorph.every((m) => /:m/.test(m)) ? "m" : null;
                    const number = nounMorph.every((m) => /:s/.test(m)) ? "s" : nounMorph.every((m) => /:p/.test(m)) ? "p" : null;
                    agreement = gender && number ? `${gender}:${number}` : null;
                }
                // Campagne 12 : groupe nominal qui ouvre une relative ou une proposition (« dont la carte a été
                // présenter » → présentée), que l'accord du worker ne voit pas ; pas un complément du nom (« dont
                // la lettre du directeur… » : on se tait).
                if (beOk && !definitional && !agreement && !complemented && word(head) && noun(tokens[head], null)) {
                    const start = simpleNounPhrase(tokens, head + 1, null);
                    const found = start > s0 && ["dont", "que", "qu'", "où", "et", "mais", ","].includes(text(start - 1)) ? groupAgreement(start, head) : null;
                    agreement = found ? `${found.gender}:${found.number}` : null;
                }
                if (agreement) {
                    const [gender, number] = agreement.split(":");
                    const form = gender === "?" ? null : qForm(lower, gender, number);
                    // Nom de règle « faible » (worker.js) : si Grammalecte signale déjà ce mot (« La base à été
                    // migrer » → « a été migrée », d'un bloc), sa correction prime.
                    add(token, token.end, form, `Après « ${tokens[be].text} », c'est le participe passé : « ${form} ».`, "participe_accord_attribut");
                }
            }

            // F. Participe en apposition écrit comme un infinitif :
            //    « une accolade en trop, ajouter par erreur » → ajoutée (une action faite par erreur ne peut
            //    être qu'un participe) ; « Un faux mail envoyer la semaine précédente avait piégé… » → envoyé
            //    (groupe nominal qui ouvre la phrase, complément de temps, puis le verbe de la phrase).
            //    Épargne « Attention à ne pas supprimer par erreur » (pas de nom avant) et « je vois les
            //    enfants jouer le soir » (le groupe nominal n'ouvre pas la phrase).
            if (infinitiveEr(token) && i > 0) {
                const entry = morph(token).find((m) => /:Y/.test(m));
                const transitive = flagsOf(entry)[1] === "t";
                let agreement = null;
                if (transitive && text(i + 1) === "par" && C10_BY_MISTAKE.has(text(i + 2))) {
                    let k = i - 1;
                    if (text(k) === ",") {
                        k--;
                    }
                    if (text(k) === "trop" && text(k - 1) === "en") {
                        k -= 2;
                    }
                    while (k > 0 && word(k) && has(tokens[k], /:A/) && !has(tokens[k], /:N/)) {
                        k--;
                    }
                    agreement = word(k) && noun(tokens[k], null) ? nounAgreement(k) : null;
                } else if (transitive && (isTimeComplement(tokens, i + 1) || dateAt(i + 1) || (text(i + 1) === "par" && ALL_DETS.has(text(i + 2))))) {
                    // « Un faux mail » : déterminant qui ouvre la phrase, adjectifs, nom juste avant l'infinitif.
                    const s0 = sentenceStart(i);
                    let m = s0 + 1;
                    while (m < i - 1 && word(m) && has(tokens[m], /:A/)) {
                        m++;
                    }
                    const group = m === i - 1 && i - 1 > s0 && ALL_DETS.has(text(s0)) && text(s0) !== "du" && noun(tokens[i - 1], null) && !has(tokens[i - 1], /:V/);
                    const end = sentenceEnd(i);
                    // (« a » seulement suivi d'un participe : sinon, ce peut être « à » mal écrit.)
                    const mainVerb = tokens.slice(i + 2, end).some((t, n) => finiteOnly(t) || ETRE_FINITE.has(t.lower)
                        || (AVOIR_FORMS.has(t.lower) && (t.lower !== "a" || isParticiple(tokens[i + 3 + n]) || text(i + 3 + n) === "été")));
                    agreement = group && mainVerb ? groupAgreement(s0, i - 1) : null;
                    // Style télégraphique, sans déterminant : « Contrôle technique effectuer le 2 décembre » → effectué.
                    const bare = i - s0 <= 3 && i > s0 && tokens.slice(s0 + 1, i).every((x) => !x.punct && has(x, /:A/)) && /^\p{Lu}/u.test(tokens[s0].text) && has(tokens[s0], /:N/) && !ALL_DETS.has(text(s0)) && (isTimeComplement(tokens, i + 1) || dateAt(i + 1));
                    if (!agreement && bare) {
                        const nounMorph = morph(tokens[s0]).filter((x) => /:N/.test(x));
                        const gender = nounMorph.length && nounMorph.every((x) => /:f/.test(x)) ? "f" : nounMorph.length && nounMorph.every((x) => /:m/.test(x)) ? "m" : null;
                        const number = nounMorph.length && nounMorph.every((x) => /:s/.test(x)) ? "s" : nounMorph.length && nounMorph.every((x) => /:p/.test(x)) ? "p" : null;
                        agreement = gender && number ? { gender, number } : null;
                    }
                }
                if (agreement) {
                    const form = qForm(lower, agreement.gender, agreement.number);
                    add(token, token.end, form, `Participe passé qui se rapporte au nom : « ${form} ».`, "participe_apposition");
                }
            }

            // G. « mon train a subit un retard », « il a prit froid », « elle a finit » → subi, pris, fini :
            //    après « avoir », le participe, pas le passé simple ou le présent qui lui ressemble.
            //    Épargne les participes accordés (« je les ai finis ») et « il a mis » (déjà un participe).
            if (i > 0) {
                let a = i - 1;
                while (a > 0 && C10_AUX_ADVERBS.has(text(a)) && i - a < 3) {
                    a--;
                }
                const avoir = AVOIR_FORMS.has(text(a)) && !(text(a) === "a" && text(a - 1) === "y") && !["peut", "soit"].includes(lower);
                const found = avoir ? participleOfFinite(token) : null;
                const s0 = sentenceStart(i);
                const objectBefore = tokens.slice(s0, a).some((t) => ["que", "qu'"].includes(t.lower)) || ["l'", "la", "les"].includes(text(a - 1));
                if (found && !etreOnly(found.entry) && !objectBefore) {
                    add(token, token.end, found.pp, `Après « ${tokens[a].text} », il faut le participe passé : « ${found.pp} ».`, "participe_forme");
                }
            }

            // H. « sa femme était partit », « il est sortit » → partie, sorti : après « être », le participe
            //    accordé avec le sujet, pas le passé simple qui lui ressemble.
            if (prev) {
                let b = i - 1;
                while (b > 0 && C10_AUX_ADVERBS.has(text(b)) && i - b < 3) {
                    b--;
                }
                // Un adjectif qui a la même forme reste (« le départ est subit »).
                // (Campagne 12 : après un pronom réfléchi, ni nom ni adjectif possibles : « ils se sont plains » → plaints.)
                const reflexive = ["se", "s'", "me", "m'", "te", "t'", "nous", "vous"].includes(text(b - 1));
                const adjective = morph(token).some((m) => /:A/.test(m) && !/:V/.test(m)) && !reflexive;
                const found = (ETRE_FINITE.has(text(b)) || ["être", "été"].includes(text(b))) && !adjective ? participleOfFinite(token, reflexive) : null;
                if (found) {
                    let agreement = agreementBefore(line, reflexive ? tokens[b - 1].start : token.start);
                    if (!agreement && ["il", "on", "c'", "ce", "ça", "cela"].includes(text(reflexive ? b - 2 : b - 1))) {
                        agreement = "m:s";
                    }
                    const [gender, number] = (agreement ?? "").split(":");
                    const form = agreement && gender !== "?" ? qForm(found.lemma, gender, number) : null;
                    add(token, token.end, form, `Après « ${tokens[b].text} », il faut le participe passé : « ${form} ».`, "participe_forme");
                }
            }

            // I. « Est-ce qu'un traitement suffit ? » écrit « suffi » : participe d'un verbe sans
            //    complément direct (suffire, sourire, réagir…), qui ne s'emploie jamais comme adjectif,
            //    juste après le sujet et sans auxiliaire → présent, homophone en -t.
            if (/[iu]$/.test(lower) && has(token, /:Q/) && !has(token, /:[ANYW]/) && !has(token, /:V[^/]*:(Ip|Iq|Is|If|K|Sp|E)/) && !NOT_PARTICIPLE.has(lower) && prev) {
                const entry = participleEntry(token);
                const flags = flagsOf(entry);
                const present = flags[1] !== "t" && flags[6] === "a" ? conj.getConj(lemmaOf(entry), ":Ip", ":3s") : null;
                // (« Sadako leur a souri », « le remords d'avoir agi » : un auxiliaire n'est pas un nom.)
                const subject = !isAux(prev) && !has(prev, /:V[^/]*:(Y|Q)/) && ((["il", "elle", "on", "ça", "cela", "qui"].includes(prev.lower) && (prev.lower === "qui" || clauseStart(tokens, i - 1))) || nounPhraseBefore(tokens, i, "s"));
                if (present === `${lower}t` && subject) {
                    add(token, token.end, present, `Il manque le verbe conjugué : présent, « ${present} ».`, "participe_present_t");
                }
            }

            // J. « L'expert conseil de la mettre à la casse » → conseille : nom employé à la place du verbe
            //    qui lui ressemble, entre le sujet et « de » + infinitif.
            const subjectStart = prev && has(token, /:N/) && !has(token, /:V/) && ["de", "d'"].includes(text(i + 1)) ? simpleNounPhrase(tokens, i, "s") : -1;
            if (subjectStart >= 0 && clauseStart(tokens, subjectStart)) {
                let k = i + 2;
                while (word(k) && (INF_CLITICS.has(text(k))) && k < i + 6) {
                    k++;
                }
                // (Un verbe qui se construit avec « de » + infinitif : « Le meilleur aspect de jouer » reste.)
                const verb = [`${lower}e`, `${lower}le`, `${lower}te`].find((v) => getMorph(v)?.some((m) => /:V[^/]*:Ip[^/]*:3s/.test(m) && DE_INF_LEMMAS.has(lemmaOf(m))));
                if (verb && word(k) && has(tokens[k], /:Y/)) {
                    add(token, token.end, verb, `Verbe : « ${verb} ».`, "nom_verbe_de");
                }
            }

            // K. « il faudrait que quelqu'un fait de la place », « Faut-il que je prend… ? » → fasse, prenne :
            //    après « il faut que », « pour que », « avant que », « je veux que »…, le subjonctif, à la
            //    personne du sujet. Seulement le premier verbe, juste après le sujet.
            if (["que", "qu'"].includes(lower) && prev && !prev.punct) {
                let trigger = C10_SUBJ_CONJ.has(prev.lower) && !(prev.lower === "moins" && text(i - 2) !== "à") && !(prev.lower === "condition" && text(i - 2) !== "à")
                    && !(["peur", "crainte"].includes(prev.lower) && text(i - 2) !== "de");
                let t = i - 1;
                while (t > 0 && C10_QUE_ADVERBS.has(text(t)) && i - t <= 2) {
                    t--;
                }
                // Pas un nom (« cette faille que », « la crainte que », « cet interdit que ») ; un participe
                // seulement après son auxiliaire (« j'ai demandé que ») ; pas « ne… que » (« il n'attend que
                // ça ») ; pas « attendu que » (= puisque : indicatif).
                const nounTrigger = has(tokens[t], /:N/) && (ALL_DETS.has(text(t - 1)) || (word(t - 1) && has(tokens[t - 1], /:A/) && !has(tokens[t - 1], /:V/)));
                const restrictive = ["ne", "n'"].includes(text(t - 1)) || ["ne", "n'"].includes(text(t - 2));
                const verbMorph = /^attendue?s?$/.test(text(t)) || nounTrigger || restrictive ? []
                    : headMorph(tokens[t]).filter((m) => /:V[^/]*:(Ip|Iq|If|K|Sp|Y)/.test(m) || (/:V[^/]*:Q/.test(m) && isAux(tokens[t - 1])));
                trigger ||= prev.lower === "fallu" || verbMorph.some((m) => C10_SUBJ_VERBS.has(lemmaOf(m)));
                // « aimer » au conditionnel seulement (« j'aimerais que tu viennes » ; « ceux qu'on aime qu'on… »).
                trigger ||= verbMorph.some((m) => lemmaOf(m) === "aimer" && /:K/.test(m));
                // « il semble que » admet l'indicatif quand le fait est sûr (« il semble que j'ai perdu ma clé ») :
                // seulement quand le verbe n'est même pas à la personne du sujet (« qu'une erreur ai été commise »).
                const weakTrigger = !trigger && verbMorph.some((m) => lemmaOf(m) === "sembler") && text(t - 1) === "il";
                trigger ||= weakTrigger;
                // « bien que » en tête de proposition seulement (« si bien que », « il sait bien que » : indicatif).
                // (« C'est un joli bien. Bien qu'il a hérité de son oncle » : le nom repris, suivi d'une relative.)
                trigger ||= prev.lower === "bien" && (i < 2 || tokens[i - 2].punct || ["et", "mais", "or", "car"].includes(text(i - 2))) && text(i - 3) !== "bien";
                trigger ||= prev.lower === "ce" && text(i - 2) === "à" && !!tokens[i - 3] && morph(tokens[i - 3]).some((m) => /:V/.test(m) && C10_A_CE_QUE.has(lemmaOf(m)));
                trigger ||= prev.lower === "ce" && text(i - 2) === "à" && text(i - 3) === "jusqu'";
                // (« il est temps que », « il est très important que » ; pas « c'est ce temps qu'on croit avoir ».)
                trigger ||= C10_SUBJ_ADJ.has(prev.lower) && (ETRE_FINITE.has(text(i - 2))
                    || (ETRE_FINITE.has(text(i - 3)) && ["très", "vraiment", "plus", "si", "bien", "grand", "absolument", "pas", "trop", "assez", "particulièrement", "tout"].includes(text(i - 2))));
                // Campagne 12 : sentiment ou jugement sur un fait, qui appelle aussi le subjonctif : « il suffit que tu
                // viennes », « je m'étonne qu'il soit », « qu'importe que vous le croyiez », « je suis content que tu
                // sois venu », « en attendant qu'il revienne ». Pas après une comparaison (« plus heureux que tu ne
                // crois »). (« douter » est retiré au correctif d'intégration : l'indicatif y reste admis quand le fait est
                // tenu pour réel, « qui doute que l'Amérique est un lieu où tout est possible ».)
                trigger ||= verbMorph.some((m) => C12CJ_SUBJ_VERBS.has(lemmaOf(m))) && !PREPOSITIONS.has(text(t - 1)) && !["d'", "du"].includes(text(t - 1)) && !ALL_DETS.has(text(t - 1));
                trigger ||= prev.lower === "attendant" && text(i - 2) === "en";
                trigger ||= C12CJ_EMOTION_ADJ.has(prev.lower) && !restrictive && (ETRE_FINITE.has(text(i - 2)) || ["être", "été"].includes(text(i - 2))
                    || ((ETRE_FINITE.has(text(i - 3)) || ["être", "été"].includes(text(i - 3))) && ["très", "vraiment", "bien", "pas", "assez", "tout", "sincèrement", "profondément"].includes(text(i - 2))));
                // (Pas « tellement surpris que », « si content que » : une conséquence, à l'indicatif.)
                // Une comparaison (« plus que tu ne crois ») ou « je sais bien que » ne déclenchent rien.
                if (trigger) {
                    let k = i + 1;
                    let person = null;
                    if (lower === "qu'" && ["il", "elle", "on", "ils", "elles"].includes(text(k))) {
                        person = SUBJECT_PERSON[text(k)];
                        k++;
                    } else if (SUBJECT_PERSON[text(k)]) {
                        person = SUBJECT_PERSON[text(k)];
                        k++;
                    } else if (text(k) === "quelqu" && text(k + 2) === "un") {
                        person = "3s";
                        k += 3;
                    } else if (["chacun", "chacune", "personne", "ça", "cela", "rien"].includes(text(k))) {
                        person = "3s";
                        k++;
                    } else if (text(k) === "tout" && text(k + 1) === "le" && text(k + 2) === "monde") {
                        person = "3s";
                        k += 3;
                    } else if (ALL_DETS.has(text(k)) && text(k) !== "du") {
                        let end = k + 1;
                        while (end < k + 4 && word(end) && !noun(tokens[end], null)) {
                            end++;
                        }
                        if (word(end) && noun(tokens[end], null) && simpleNounPhrase(tokens, end + 1, null) === k) {
                            if (word(end + 1) && isPureAdjective(tokens[end + 1]) && !SUBJECT_PERSON[text(end + 1)]) {
                                end++;
                            }
                            // Un pronom sujet après le groupe (« que certains jours tu es ») : ce groupe n'est pas le sujet.
                            person = SUBJECT_PERSON[text(end + 1)] ? null : DET_PLUR.has(text(k)) ? "3p" : DET_SING.has(text(k)) ? "3s" : null;
                            k = end + 1;
                            // Compléments du nom : « un service de portage des courses ».
                            for (let n = 0; n < 2 && ["de", "d'", "du", "des"].includes(text(k)); n++) {
                                let c = k + 1;
                                if (["le", "la", "l'", "les", "un", "une"].includes(text(c)) && !["du", "des"].includes(text(k))) {
                                    c++;
                                }
                                if (!word(c) || !noun(tokens[c], null) || finiteOnly(tokens[c])) {
                                    break;
                                }
                                k = word(c + 1) && isPureAdjective(tokens[c + 1]) ? c + 2 : c + 1;
                            }
                        }
                    }
                    while (person && word(k) && CLITICS.has(text(k)) && !["nous", "vous"].includes(text(k)) && k < i + 8) {
                        k++;
                    }
                    const v = tokens[k];
                    // Le présent à la personne du sujet ; à défaut (« que je prend »), un présent sans autre lecture.
                    // (Campagne 12 : « être » et « avoir » d'abord, « que je suis » est « être », pas « suivre » → suive.)
                    const atPerson = person && word(k) ? [...morph(v)].sort((a, b) => /:V0/.test(b) - /:V0/.test(a)).find((m) => new RegExp(`:V[^/]*:Ip[^/]*:${person}`).test(m)) : null;
                    const entry = person && word(k) && !has(v, /:V[^/]*:Sp/) && !(weakTrigger && atPerson)
                        ? atPerson ?? (has(v, /:[NAQ]/) && !isAux(v) ? null : morph(v).find((m) => /:V[^/]*:Ip/.test(m)))
                        : null;
                    // « pour que le travail fait soit validé » : « fait » est ici un participe.
                    const otherReading = entry && has(v, /:[NAQ]/) && (finiteOnly(tokens[k + 1]) || isAux(tokens[k + 1]) || ["qui", "que", "qu'"].includes(text(k + 1)));
                    if (entry && !otherReading && /^\p{Ll}/u.test(v.text)) {
                        const form = conj.getConj(lemmaOf(entry), ":Sp", `:${person}`);
                        if (form && form !== v.lower) {
                            // Une règle plus ancienne a proposé l'indicatif (« une erreur ai » → a) : on la remplace.
                            const older = outils.currentResults.findIndex((r) => r.start === v.start && r.end === v.end && /_accord_sujet_verbe$/.test(r.rule));
                            if (older >= 0) {
                                outils.currentResults.splice(older, 1);
                            }
                            add(v, v.end, form, `Après « ${prev.text} ${token.text} », le verbe se met au subjonctif : « ${form} ».`, "subjonctif");
                        }
                    }
                }
            }

            // L. « que je vous ferais parvenir dès réception », « Je les renouvellerais lundi », « Conformément à
            //    l'article 5, je respecterais le préavis » → ferai, renouvellerai, respecterai : avec un repère
            //    qui impose l'avenir (dès, demain, un jour de la semaine, « conformément à », « comme
            //    convenu »), la 1re personne est au futur. Épargne les conditionnels de politesse ou d'avis
            //    (je voudrais, je vous serais reconnaissant, je dirais lundi), les hypothèses (si + imparfait,
            //    mais, à ta place), les questions, la négation et le futur dans le passé (il m'a dit que…).
            if (has(token, /:V[^/]*:K[^/]*:1s/) && /rais$/.test(lower)) {
                const entry = morph(token).find((m) => /:V[^/]*:K[^/]*:1s/.test(m));
                const lemma = lemmaOf(entry);
                let j = i - 1;
                while (j >= 0 && CLITICS.has(text(j)) && !["ne", "n'"].includes(text(j))) {
                    j--;
                }
                const s0 = sentenceStart(i);
                const s1 = sentenceEnd(i);
                const sentence = tokens.slice(s0, s1 + 1);
                const words = sentence.map((t) => t.lower);
                const subjectJe = ["je", "j'"].includes(text(j));
                const negated = words.some((w) => ["ne", "n'"].includes(w)) || ["pas", "jamais", "plus", "rien"].includes(text(i + 1));
                const question = sentence.some((t) => t.text === "?");
                const hypothesis = words.some((w) => C10_HYPOTHESIS.has(w));
                // « si » + présent (« sauf si quelqu'un s'en occupe ») appelle le futur ; tout autre « si » se tait.
                let siOk = true;
                sentence.forEach((t, n) => {
                    if (["si", "s'"].includes(t.lower) && (t.lower === "si" || ["il", "ils"].includes(words[n + 1]))) {
                        const v = nextFiniteVerb(tokens, s0 + n + 1);
                        siOk &&= v >= 0 && has(tokens[v], /:V[^/]*:Ip/) && !has(tokens[v], /:V[^/]*:(Iq|K)/);
                    }
                });
                // Un autre verbe à l'imparfait ou au conditionnel, ou un passé avant « que » : concordance.
                const otherPast = sentence.some((t) => t !== token && has(t, /:V[^/]*:(Iq|K|Is)/) && !has(t, /:V[^/]*:(Ip|If)/));
                const pastThenQue = sentence.some((t, n) => ["que", "qu'"].includes(t.lower) && s0 + n < i && sentence.slice(0, n).some((u, m) => isAux(u) && isParticiple(sentence[m + 1])));
                let marker = false;
                sentence.forEach((t, n) => {
                    const w = t.lower;
                    const before = words[n - 1];
                    if (C10_FUTURE_WORDS.has(w) || w === "conformément" || (w === "comme" && C10_AGREED.has(words[n + 1]))
                        || (C10_WEEKDAYS.has(w) && !["le", "les", "chaque", "tous", "ce", "un", "du"].includes(before) && !["dernier", "passé", "matin"].includes(words[n + 1]))
                        || (w === "ici" && before === "d'")
                        || (w === "tard" && ["plus", "au"].includes(before))
                        || (w === "soir" && before === "ce")
                        || (w === "dans" && /^(?:\d+|un|une|deux|trois|quatre|cinq|six|huit|dix|quinze|quelques)$/.test(words[n + 1] ?? "") && /^(?:minutes?|heures?|jours?|semaines?|mois|ans?|min|h)$/.test(words[n + 2] ?? ""))) {
                        marker = true;
                    }
                });
                if (subjectJe && !C10_POLITE_LEMMAS.has(lemma) && !negated && !question && !hypothesis && siOk && !otherPast && !pastThenQue && marker) {
                    const form = conj.getConj(lemma, ":If", ":1s");
                    add(token, token.end, form, `Un fait à venir, annoncé ou promis : futur, « ${form} » (sans s).`, "futur_repere");
                }
            }

            // M. « Les demandes reçues après cette date ne pourrons pas être traitées » → pourront : verbe
            //    à la 1re ou 2e personne du pluriel sans « nous » ni « vous », après un sujet pluriel qui ouvre
            //    la phrase. Seulement aux temps sans impératif (futur, conditionnel, imparfait, passé simple).
            if (word(i) && has(token, /:V[^/]*:(If|K|Iq|Is)[^/]*:[12]p/) && !has(token, /:V[^/]*:3p/) && !has(token, /:[NAQ]/)) {
                const s0 = sentenceStart(i);
                const before = tokens.slice(s0, i).map((t) => t.lower);
                const entry = morph(token).find((m) => /:V[^/]*:(If|K|Iq|Is)[^/]*:[12]p/.test(m));
                let end = s0 + 1;
                while (end < s0 + 4 && word(end) && !noun(tokens[end], "p")) {
                    end++;
                }
                const pluralSubject = DET_PLUR.has(text(s0)) && word(end) && noun(tokens[end], "p") && simpleNounPhrase(tokens, end + 1, "p") === s0;
                const free = !before.some((w) => ["nous", "vous", "moi", "toi", "je", "j'", "tu", "on", "et", "ou", "qui", "que", "qu'", ",", ":"].includes(w));
                if (pluralSubject && free && entry) {
                    const tense = /:(If|K|Iq|Is)/.exec(entry)[1];
                    const form = conj.getConj(lemmaOf(entry), `:${tense}`, ":3p");
                    add(token, token.end, form, `Le sujet « ${tokens.slice(s0, end + 1).map((t) => t.text).join(" ")} » est à la 3e personne du pluriel : « ${form} ».`, "personne_sujet_pluriel");
                }
            }

            // N. « Pourriez-vous nous dire quel jour vous conviendrez ? » → conviendrait : avec convenir,
            //    arranger, plaire, le sujet est « quel jour » et « vous » le complément.
            if (["vous", "nous"].includes(lower) && QUEL.has(text(i - 2)) && noun(prev, null) && word(i + 1)) {
                const v = tokens[i + 1];
                const person = lower === "vous" ? "2p" : "1p";
                const entry = morph(v).find((m) => new RegExp(`:V[^/]*:(Ip|If|K)[^/]*:${person}`).test(m) && C10_OBJECT_PERSON_VERBS.has(lemmaOf(m)));
                const s1 = sentenceEnd(i);
                if (entry && text(s1) === "?" && !["que", "qu'", "de", "d'"].includes(text(i + 2))) {
                    const tense = /:(Ip|If|K)/.exec(entry)[1];
                    const plural = /s$/.test(text(i - 2)) ? ":3p" : ":3s";
                    const forms = tense === "Ip" ? [conj.getConj(lemmaOf(entry), ":Ip", plural)] : [conj.getConj(lemmaOf(entry), ":K", plural), conj.getConj(lemmaOf(entry), ":If", plural)];
                    if (forms[0] && !outils.currentResults.some((r) => r.start < v.end && v.start < r.end)) {
                        push(v, v.end, forms.filter(Boolean), `Le sujet est « ${tokens[i - 2].text} ${prev.text} » (« ${token.text} » est complément) : 3e personne, « ${forms[0]} ».`, "personne_complement", "conjugaison");
                    }
                }
            }

            // P. « Nous avions déjà louer la salle », « il a suspendre son approbation » → loué, suspendu : après
            //    une forme d'« avoir » (et des adverbes), jamais d'infinitif. « a » + infinitif en -er est vu en
            //    A (sujet nécessaire) ; ici, les autres formes d'« avoir », et « il a » + infinitif d'un autre
            //    groupe. Épargne « avoir à faire » (« à »), les compléments placés avant (accord à faire) et
            //    faire, dire, voir… (« il a faire » est peut-être « il a à faire »).
            if (has(token, /:Y/) && /^\p{Ll}/u.test(token.text) && i > 0 && !C10_AMBIGUOUS_INFINITIVES.has(lower)) {
                let a = i - 1;
                while (a > 0 && C10_AUX_ADVERBS.has(text(a)) && i - a < 3) {
                    a--;
                }
                const aux = text(a);
                const s0 = sentenceStart(i);
                const entry = morph(token).find((m) => /:Y/.test(m));
                const er = /er$/.test(lower) && !has(token, /:[NA]/);
                const pronounA = aux === "a" && ["il", "elle", "on", "qui"].includes(text(a - 1)) && (text(a - 1) === "qui" || clauseStart(tokens, a - 1));
                // (« des avions voler » : une forme qui est aussi un nom doit suivre un pronom.)
                const nounToo = has(tokens[a], /:N/) && !SUBJECT_PERSON[text(a - 1)] && !CLITICS.has(text(a - 1));
                const otherAvoir = AVOIR_FORMS.has(aux) && !["a", "as", "eus", "eut", "eurent"].includes(aux) && !nounToo
                    && (aux !== "ai" || tokens.slice(Math.max(s0, a - 4), a).some((t) => ["j'", "je"].includes(t.lower)));
                const objectBefore = tokens.slice(s0, a).some((t) => ["que", "qu'"].includes(t.lower)) || ["l'", "la", "les"].includes(text(a - 1));
                const nonEr = !/er$/.test(lower) && !has(token, /:N/);
                if (((otherAvoir && (er || nonEr)) || (pronounA && nonEr)) && !objectBefore && !etreOnly(entry)) {
                    const form = conj.getConj(lemmaOf(entry), ":Q", ":m:s");
                    add(token, token.end, form, `Après « ${tokens[a].text} », il faut le participe passé : « ${form} ».`, "avoir_infinitif");
                }
            }

            // Q. « Si des documents complémentaires seraient nécessaires, je vous les ferai parvenir » → sont :
            //    après « si » (condition, en tête de proposition), jamais de conditionnel : présent quand la
            //    suite est au futur, au présent ou à l'impératif (suite au conditionnel : on laisse). Le cas
            //    « si » + pronom est déjà vu par une autre règle ; ici, un groupe nominal sujet.
            if (lower === "si" && (i === 0 || tokens[i - 1].punct || ["et", "mais", "ou", "car", "or"].includes(text(i - 1))) && ALL_DETS.has(text(i + 1))) {
                let end = i + 2;
                while (end < i + 5 && word(end) && !noun(tokens[end], null)) {
                    end++;
                }
                let v = word(end) && noun(tokens[end], null) ? end + 1 : -1;
                while (v > 0 && word(v) && has(tokens[v], /:A/) && !has(tokens[v], /:V[^/]*:K/) && v < end + 3) {
                    v++;
                }
                while (v > 0 && word(v) && CLITICS.has(text(v)) && v < end + 5) {
                    v++;
                }
                const verb = v > 0 && word(v) ? tokens[v] : null;
                const entry = verb && has(verb, /:V[^/]*:K/) && !has(verb, /:V[^/]*:(Ip|If|Iq)/) && !has(verb, /:[NA]/) ? morph(verb).find((m) => /:V[^/]*:K/.test(m)) : null;
                if (entry) {
                    const s1 = sentenceEnd(i);
                    const comma = tokens.slice(v + 1, s1).findIndex((t) => t.text === ",");
                    const rest = comma >= 0 ? tokens.slice(v + 2 + comma, s1) : [];
                    const tenseOf = (re) => rest.some((t) => has(t, re) && finiteOnly(t));
                    const tense = tenseOf(/:V[^/]*:K/) ? null : tenseOf(/:V[^/]*:(If|Ip)/) || rest.some((t) => has(t, /:V[^/]*:E/) && !has(t, /:[NA]/)) ? "Ip" : null;
                    const person = /:([123][sp])/.exec(entry)?.[1];
                    const form = tense && person ? conj.getConj(lemmaOf(entry), `:${tense}`, `:${person}`) : null;
                    add(verb, verb.end, form, `Après « si », pas de conditionnel : « ${form} ».`, "si_sans_conditionnel");
                }
            }

            // R. « Mais si vous chercher une machine fiable » → cherchez : « vous » sujet (après si, quand,
            //    lorsque, puisque, « est-ce que », « parce que ») suivi d'un infinitif en -er, homophone du
            //    présent en -ez. Épargne « pour vous chercher », « Que vous dire ? » (« vous » complément).
            if (lower === "vous" && word(i + 1) && infinitiveEr(tokens[i + 1])) {
                const opener = ["si", "quand", "lorsque", "lorsqu'", "puisque", "puisqu'"].includes(text(i - 1))
                    || (["que", "qu'"].includes(text(i - 1)) && ["est-ce", "parce", "pendant", "alors", "dès", "tant", "maintenant"].includes(text(i - 2)));
                const form = opener ? conj.getConj(tokens[i + 1].lower, ":Ip", ":2p") : null;
                if (form) {
                    add(tokens[i + 1], tokens[i + 1].end, form, `Avec le sujet « vous » : « vous ${form} ».`, "vous_infinitif");
                }
            }

            // S. « Je vous saurai gré de… » → saurais : la formule de politesse est au conditionnel.
            if (lower === "saurai" && text(i + 1) === "gré") {
                add(token, token.end, "saurais", "Formule de politesse : « je vous saurais gré » (conditionnel).", "saurais_gre");
            }

            // T. « Si le devis vous convient, renvoyer-le-moi signé » → renvoyez-le-moi : infinitif suivi de deux
            //    pronoms liés par des traits d'union, c'est un impératif ; avec « vous » dans la phrase, celui
            //    de « vous » (homophone de -er). (Un seul pronom : vu par une autre règle.)
            const imperative = /^(\p{L}+er)((?:-(?:le|la|les|moi|toi|nous|vous|lui|leur|en|y)){2,})$/u.exec(token.text);
            if (imperative && (clauseStart(tokens, i) || IMPERATIVE_LINKS.has(text(i - 1)))) {
                const head = morph({ text: imperative[1], punct: false }).find((m) => /:V[^/]*:Y/.test(m));
                const sentence = tokens.slice(sentenceStart(i), sentenceEnd(i)).map((t) => t.lower);
                const vous = sentence.some((w) => ["vous", "votre", "vos"].includes(w)) && !sentence.some((w) => ["tu", "te", "t'", "ton", "ta", "tes", "toi"].includes(w));
                const form = head && vous ? conj.getConj(lemmaOf(head), ":E", ":2p") : null;
                const existing = form ? outils.currentResults.find((r) => r.start === token.start && r.end === token.end) : null;
                if (form && !existing) {
                    add(token, token.end, `${form}${imperative[2]}`, `Impératif (vous) : « ${form}${imperative[2]} ».`, "imperatif_pronoms");
                }
            }

            // U. « nous avons loué des vélos et fais le tour du lac » → fait : après un temps composé, « et »
            //    suivi d'une forme conjuguée sans sujet qui sonne comme le participe (fais/fait, dis/dit,
            //    écris/écrit) : c'est le participe, coordonné au premier. Épargne « Prends ton sac et fais
            //    le tour » (impératif : pas de temps composé avant).
            if (["et", "puis"].includes(text(i - 1)) && /[sx]$/.test(lower) && !has(token, /:[QNA]/) && has(token, /:V[^/]*:Ip/)) {
                const entry = morph(token).find((m) => /:V[^/]*:Ip/.test(m));
                const pp = conj.getConj(lemmaOf(entry), ":Q", ":m:s");
                const s0 = sentenceStart(i);
                let auxAt = -1;
                for (let j = i - 2; j >= s0; j--) {
                    if (tokens[j].punct && tokens[j].text !== "," || STOP_SCAN.has(text(j)) && text(j) !== "et" || SUBJECTS.has(text(j)) && j > s0 && !isAux(tokens[j + 1]) && !CLITICS.has(text(j + 1))) {
                        break;
                    }
                    if (AVOIR_FORMS.has(text(j)) && isParticiple(tokens[j + 1])) {
                        auxAt = j;
                        break;
                    }
                }
                if (pp && auxAt >= 0 && pp !== lower && pp.replace(/[stxd]$/, "") === lower.replace(/[stxd]$/, "")) {
                    add(token, token.end, pp, `Participe coordonné au temps composé (« ${tokens[auxAt].text} ${tokens[auxAt + 1].text} ») : « ${pp} ».`, "participe_coordonne_forme");
                }
            }

            // V. « me tenir informer des suites » → informé : « tenir » + pronom + infinitif en -er (tenir
            //    quelqu'un informé, au courant) : c'est le participe, attribut du pronom.
            //    (« me tenir informer », « tiens-moi informer »).
            const cliticOfTenir = prev && !prev.punct && headMorph(prev).some((m) => /:V/.test(m) && lemmaOf(m) === "tenir")
                ? (/-(moi|nous|le|la|les)$/.exec(prev.lower)?.[1] ?? (["me", "m'", "te", "t'", "le", "la", "les", "l'", "nous", "vous"].includes(text(i - 2)) ? text(i - 2) : null))
                : null;
            if (infinitiveEr(token) && cliticOfTenir) {
                const clitic = cliticOfTenir;
                const form = qForm(lower, clitic === "la" ? "f" : "m", clitic === "les" ? "p" : "s");
                add(token, token.end, form, `« tenir quelqu'un ${form} » : participe passé.`, "tenir_participe");
            }
        });

        // O. Garde-fou des règles plus anciennes du futur (« Demain, je viendrais » → viendrai) : le
        //    conditionnel reste juste dans « je ferais mieux de partir demain », « je mangerais bien une
        //    glace demain » (souhait) et après un passé suivi de « que » (« il m'a dit que je passerais
        //    demain » : futur dans le passé). On retire alors leur correction vers le futur.
        for (let n = outils.currentResults.length - 1; n >= 0; n--) {
            const r = outils.currentResults[n];
            const k = /_(conditionnel_futur|futur_conditionnel)$/.test(r.rule) ? tokens.findIndex((t) => t.start === r.start && t.end === r.end) : -1;
            if (k < 0 || !has(tokens[k], /:V[^/]*:K/) || has(tokens[k], /:V[^/]*:If/)) {
                continue;
            }
            const s0 = sentenceStart(k);
            // (« faire mieux de » seulement : « si on le retrouve, ça serait mieux » appelle bien « sera ».)
            const wish = ["bien", "volontiers"].includes(text(k + 1)) || (text(k + 1) === "mieux" && morph(tokens[k]).some((m) => /:V/.test(m) && lemmaOf(m) === "faire"));
            const pastThenQue = tokens.slice(s0, k).some((t, q) => ["que", "qu'"].includes(t.lower)
                && tokens.slice(s0, s0 + q).some((u, m) => (isAux(u) && isParticiple(tokens[s0 + m + 1])) || (has(u, /:V[^/]*:(Iq|Is)/) && !has(u, /:[NAQ]/))));
            if (wish || pastThenQue) {
                outils.currentResults.splice(n, 1);
            }
        }
    }

    // --- Campagne 11 (15/12/2026) : conjugaison — personne, temps et mode que la phrase appelle, et
    // « a » / « à » devant un infinitif ou un participe. Des mécanismes communs plutôt que des
    // tournures : trouver le sujet d'un verbe par-dessus une incise ou un complément du nom, voir à
    // quel verbe se rattache un pronom ou un « que », savoir si la proposition a déjà son verbe.
    // Chaque règle se tait dès qu'une autre règle d'Aria a parlé au même endroit.
    // Adverbes entre l'auxiliaire et le participe qui ne suivent jamais « à » devant un infinitif :
    // « il a un peu augmenté », « elle a beaucoup aimé » (« à un peu augmenter » est impossible).
    const C11CJ_STRONG_ADVERBS = new Set(["beaucoup", "déjà", "longtemps", "souvent", "finalement", "également", "presque", "tellement", "énormément", "rarement", "récemment", "aussitôt", "enfin"]);

    // Verbes qui prennent un infinitif sans préposition (« elle a aimé être », « il a osé dire »).
    const C11CJ_BARE_INFINITIVE = new Set(["aimer", "adorer", "détester", "préférer", "oser", "souhaiter", "espérer", "désirer", "compter", "sembler", "laisser", "écouter", "regarder", "envoyer", "mener", "emmener", "affirmer", "déclarer", "avouer", "nier", "penser", "imaginer", "estimer"]);

    // Mots qui ouvrent une proposition : son sujet vient juste après.
    const C11CJ_OPENERS = new Set(["que", "qu'", "qui", "dont", "où", "combien", "si", "s'", "quand", "lorsque", "lorsqu'", "puisque", "puisqu'", "comme", "car", "mais", "puis", "et", "ou", "parce", "pourquoi", "comment", "alors", "donc", "or"]);

    // Verbes de parole ou de pensée qui annoncent un fait (indicatif) : « j'espère que ce sera », « je
    // pense qu'il est ». Au futur dans le passé, le conditionnel (« il avait assuré que la commune étudierait »).
    // (Pas « s'assurer que », qui appelle le subjonctif : « elle s'assure que sa famille ait… ».)
    // Campagne 12 : aussi les verbes qui constatent ou apprennent un fait (« je sais qu'il peut », « je vois que tu
    // es là », « cela montre qu'il a raison »).
    const C11CJ_INDICATIVE_GOVERNORS = new Set(["espérer", "penser", "croire", "affirmer", "constater", "garantir", "certifier", "savoir", "voir", "remarquer", "apprendre", "trouver", "montrer", "prouver", "deviner"]);

    const C11CJ_SAY = new Set(["dire", "promettre", "jurer", "assurer", "annoncer", "écrire", "expliquer", "affirmer", "prévenir", "confirmer", "penser", "croire", "savoir", "espérer", "imaginer", "garantir", "certifier", "déclarer", "indiquer", "préciser", "répondre", "répéter", "estimer", "juger", "prévoir"]);

    // Opinions qui, à la forme négative, appellent le subjonctif (« je ne pense pas qu'il faille »).
    const C11CJ_OPINION = new Set(["penser", "croire", "trouver", "estimer", "imaginer", "sembler"]);

    // Annonce d'un fait à venir, au présent : « je vous confirme que je quitterai ».
    const C11CJ_ANNOUNCE = new Set(["confirmer", "informer", "prévenir", "garantir", "assurer", "promettre", "certifier", "annoncer", "signaler", "préciser", "indiquer"]);

    // Verbes (et leur complément) qui appellent « à » + infinitif (« oblige l'utilisateur à changer »).
    const C11CJ_A_GOVERNORS = new Set([...A_INFINITIVE_VERBS, "forcer", "contraindre", "pousser", "inciter", "exhorter", "condamner", "enseigner", "destiner", "consacrer", "employer", "passer", "perdre", "occuper", "aimer", "former", "appeler", "convier", "engager", "astreindre", "accoutumer", "entraîner"].filter((v) => v !== "avoir"));

    const C11CJ_DETS_AFTER = new Set([...ALL_DETS, "l'", "tout", "toute", "tous", "toutes", "quelques"]);

    function campagne11Conjugaison(tokens, push, line) {
        if (!hasConj) {
            return;
        }
        const add = (token, end, fix, message, rule) => {
            if (fix && !outils.currentResults.some((r) => r.start < end && token.start < r.end)) {
                push(token, end, [fix].flat().map((f) => keepCase(token.text, f)), message, rule, "conjugaison");
                return true;
            }
            return false;
        };
        const text = (k) => tokens[k]?.lower ?? "";
        const word = (k) => !!tokens[k] && !tokens[k].punct;
        const stop = (k) => tokens[k].punct && /^[.!?;…]$/.test(tokens[k].text) && (k + 1 >= tokens.length || tokens[k + 1].start > tokens[k].end);
        const sentenceStart = (k) => {
            let s = k;
            while (s > 0 && !stop(s - 1)) {
                s--;
            }
            return s;
        };
        const sentenceEnd = (k) => {
            let e = k;
            while (e < tokens.length && !stop(e)) {
                e++;
            }
            return e;
        };
        const lemma = (entry) => entry.slice(1, entry.indexOf("/"));
        const finiteOnly = (t) => !!t && !t.punct && has(t, /:V[^/]*:(Ip|Iq|Is|If|K|Sp|Sq)/) && !has(t, /:[NAQGRWDY]/);
        const isAux = (t) => !!t && (BE_FORMS.has(t.lower) || AVOIR_FORMS.has(t.lower));
        const flagsOf = (entry) => /:V\d_([^:/]{7})/.exec(entry)?.[1] ?? "";
        const etreOnly = (entry) => flagsOf(entry)[5] === "e" && flagsOf(entry)[6] !== "a";
        const personOf = (entry) => /:([123][sp])/.exec(entry)?.[1] ?? null;
        // Participe en -é d'un verbe en -er, qui n'est pas aussi un nom (sauf allowNoun).
        const participleEr = (t, allowNoun = false) => {
            const entry = word(tokens.indexOf(t)) && /^\p{Ll}/u.test(t.text) && /(?:é|ée|és|ées)$/.test(t.lower) && !has(t, allowNoun ? /:Y/ : /:[NY]/) && !NOT_PARTICIPLE.has(t.lower) ? participleEntry(t) : null;
            return entry && /er$/.test(lemma(entry)) ? entry : null;
        };
        const infinitiveEr = (t) => !!t && !t.punct && /^\p{Ll}/u.test(t.text) && /er$/.test(t.lower) && has(t, /:Y/) && !has(t, /:[NA]/);
        // Début de la proposition qui contient k : après une ponctuation ou un mot qui l'ouvre.
        const clauseHead = (k) => {
            let h = k;
            while (h > 0 && !tokens[h - 1].punct && !C11CJ_OPENERS.has(text(h - 1))) {
                h--;
            }
            return h;
        };
        // Groupe nominal sujet qui va de h à e - 1 : « la brocante de l'école », « Le prix du menu du
        // midi », « Joséphine ». Renvoie son nombre ("s", "p") ou null.
        const nounSubject = (h, e) => {
            if (h >= e) {
                return null;
            }
            if (e - h === 1 && /^\p{Lu}/u.test(tokens[h].text) && !ALL_DETS.has(text(h)) && (morph(tokens[h]).length === 0 || (has(tokens[h], /:M/) && !has(tokens[h], /:[VGW]/)))) {
                return "s";
            }
            if (!ALL_DETS.has(text(h)) || text(h) === "du") {
                return null;
            }
            const number = DET_PLUR.has(text(h)) ? "p" : "s";
            let k = h + 1;
            const nounAt = (n) => word(n) && /^\p{Ll}/u.test(tokens[n].text) && !finiteOnly(tokens[n]) && (has(tokens[n], /:N/) || morph(tokens[n]).length === 0);
            const group = () => {
                while (k < e && word(k) && isPureAdjective(tokens[k]) && !nounAt(k)) {
                    k++;
                }
                if (k >= e || !nounAt(k)) {
                    return false;
                }
                k++;
                while (k < e && word(k) && has(tokens[k], /:[AQ]/) && !has(tokens[k], /:V[^/]*:(Ip|Iq|Is|If|K)/)) {
                    k++;
                }
                return true;
            };
            if (!group()) {
                return null;
            }
            while (k < e && ["de", "d'", "du", "des"].includes(text(k))) {
                k++;
                if (["la", "l'", "le", "les", "un", "une"].includes(text(k)) && ["de", "d'"].includes(text(k - 1))) {
                    k++;
                }
                if (!group()) {
                    return null;
                }
            }
            return k === e ? number : null;
        };

        tokens.forEach((token, i) => {
            if (token.punct) {
                return;
            }
            const lower = token.lower;
            const s0 = sentenceStart(i);

            // A. « la brocante de l'école a attirer un monde fou », « Le prix du menu a un peu augmenter »,
            //    « combien Joséphine a aimer être » → attiré, augmenté, aimé : « a » + infinitif en -er, quand
            //    un groupe nominal (avec ses compléments) ou un prénom ouvre la proposition et que rien d'autre
            //    n'y est conjugué, est l'auxiliaire. Il faut une preuve que ce n'est pas « à » : un complément
            //    d'objet après l'infinitif (pas après « un », « une » : « Un problème a régler ce soir »), un
            //    adverbe qui ne suit jamais « à » (« a un peu augmenter »), ou un infinitif complément
            //    (« a aimer être »). Épargne « Le document a signer est sur ton bureau » (un verbe suit) et
            //    « la lettre qu'il a envoyer » (accord à faire).
            if (lower === "a" && i > 0) {
                let k = i + 1;
                let strong = false;
                while (word(k) && k < i + 4) {
                    if (text(k) === "un" && text(k + 1) === "peu") {
                        strong = true;
                        k += 2;
                    } else if (C11CJ_STRONG_ADVERBS.has(text(k))) {
                        strong = true;
                        k++;
                    } else if (C10_AUX_ADVERBS.has(text(k))) {
                        k++;
                    } else {
                        break;
                    }
                }
                const w = tokens[k];
                const entry = infinitiveEr(w) ? morph(w).find((m) => /:Y/.test(m)) : null;
                const h = clauseHead(i);
                const number = entry && !etreOnly(entry) ? nounSubject(h, i) : null;
                if (number === "s") {
                    const after = tokens[k + 1];
                    const indefinite = ["un", "une"].includes(text(h));
                    const superlative = ["le", "la", "les"].includes(text(k + 1)) && ["plus", "moins", "mieux"].includes(text(k + 2));
                    const objectAfter = word(k + 1) && !isTimeComplement(tokens, k + 1) && !superlative && (C11CJ_DETS_AFTER.has(after.lower) || /^\p{Lu}/u.test(after.text) || ["rien", "ça", "cela"].includes(after.lower));
                    const infinitiveAfter = word(k + 1) && has(after, /:Y/) && (!has(after, /:N/) || ["être", "avoir"].includes(after.lower)) && C11CJ_BARE_INFINITIVE.has(lemma(entry));
                    let laterVerb = false;
                    for (let j = k + 1; j < tokens.length && !stop(j) && !tokens[j].punct && !STOP_SCAN.has(text(j)); j++) {
                        laterVerb ||= finiteOnly(tokens[j]) || isAux(tokens[j]);
                    }
                    const objectBefore = tokens.slice(s0, i).some((t) => ["que", "qu'"].includes(t.lower)) && text(h - 1) !== "que" && text(h - 1) !== "qu'";
                    if ((strong || (objectAfter && !indefinite) || infinitiveAfter) && !laterVerb && !objectBefore) {
                        const form = conj.getConj(lemma(entry), ":Q", ":m:s");
                        add(w, w.end, form, `« a » est ici l'auxiliaire avoir (son sujet ouvre la proposition) : participe passé, « a ${form} ».`, "c11_a_participe");
                    }
                }
            }

            // B. « puis se tût », « il me prit par la main et m'emmenât » → tut, emmena : imparfait du
            //    subjonctif hors de toute proposition en « que » (aucun « que » avant lui dans la phrase) :
            //    c'est le passé simple, sans accent. Épargne « avoir » et « être » (« il eût fallu », « on eût
            //    dit » : conditionnel passé), « plût au ciel », et les inversions (« dût-il », un seul mot).
            const subjunctive = morph(token).filter((m) => /:V/.test(m));
            if (subjunctive.length && subjunctive.every((m) => /:Sq/.test(m)) && !has(token, /:[NAQ]/) && /(?:[âîû]t|înt)$/.test(lower) && i > s0) {
                const entry = subjunctive.find((m) => /:3[sp]/.test(m));
                const verb = entry ? lemma(entry) : null;
                // (« Quelle allât… » : « qu'elle » mal écrit ; « un ami qui pût m'aider » : relative au subjonctif.)
                const que = tokens.slice(s0, i).some((t) => /^(?:que|qu'|quoique|quoiqu'|quel|quelle|quels|quelles|qui|dont|où|lequel|laquelle|lesquels|lesquelles)$/.test(t.lower));
                // (« Une charge vous pût frapper les yeux » : pouvoir, devoir… au subjonctif imparfait valent un conditionnel.)
                if (verb && !["être", "avoir", "plaire", "pouvoir", "devoir", "vouloir", "savoir", "falloir", "valoir"].includes(verb) && !que) {
                    const form = conj.getConj(verb, ":Is", `:${personOf(entry)}`);
                    if (form && form !== lower) {
                        add(token, token.end, form, `Pas de « que » qui appelle le subjonctif : passé simple, « ${form} » (sans accent circonflexe).`, "c11_passe_simple");
                    }
                }
            }

            // C. « et dîtes à Léon que… », « Fîtes attention » → dites, faites : passé simple de « vous »
            //    sans « vous » devant ; c'est l'impératif ou le présent (même son, sans accent).
            const pastVous = morph(token).filter((m) => /:V/.test(m));
            if (pastVous.length && pastVous.every((m) => /:Is[^/]*:2p/.test(m)) && /[âîû]tes$/.test(lower)) {
                let j = i - 1;
                while (j >= s0 && CLITICS.has(text(j))) {
                    j--;
                }
                const verb = lemma(pastVous[0]);
                const form = tokens.slice(j + 1, i).some((t) => t.lower === "vous") ? null : conj.getConj(verb, ":Ip", ":2p");
                const bare = (w) => w.normalize("NFD").replace(/̂/g, "").normalize("NFC");
                if (form && (bare(form) === bare(lower) || verb === "faire")) {
                    add(token, token.end, form, `Sans « vous » devant, ce n'est pas le passé simple : « ${form} ».`, "c11_dites");
                }
            }

            // D. « à la date qui vous conviendrez », « les personnes qui nous aiderons » → conviendra,
            //    aideront : après « qui » repris d'un nom, « vous » et « nous » sont compléments ; le verbe
            //    s'accorde avec le nom (3e personne). Épargne « c'est vous qui vous trompez », « je sais qui
            //    vous êtes » (« qui » ne reprend pas un nom précédé de son déterminant).
            if (lower === "qui" && i > 1) {
                const start = simpleNounPhrase(tokens, i, null);
                const name = /^\p{Lu}/u.test(tokens[i - 1].text) && has(tokens[i - 1], /:M/) && !has(tokens[i - 1], /:[VGW]/);
                let k = i + 1;
                if (["ne", "n'"].includes(text(k))) {
                    k++;
                }
                const pronoun = text(k);
                if ((start >= 0 || name) && ["vous", "nous"].includes(pronoun)) {
                    k++;
                    while (word(k) && ["y", "en", "le", "la", "les", "l'"].includes(text(k)) && k < i + 5) {
                        k++;
                    }
                    const v = tokens[k];
                    const person = pronoun === "vous" ? "2p" : "1p";
                    const entry = word(k) && finiteOnly(v) && !has(v, /:V[^/]*:3[sp]/) ? morph(v).find((m) => new RegExp(`:V[^/]*:(Ip|Iq|If|K|Is)[^/]*:${person}`).test(m)) : null;
                    if (entry) {
                        const tense = /:(Ip|Iq|If|K|Is)/.exec(entry)[1];
                        const number = name || DET_SING.has(text(start)) ? "s" : DET_PLUR.has(text(start)) ? "p" : null;
                        const form = number ? conj.getConj(lemma(entry), `:${tense}`, `:3${number}`) : null;
                        add(v, v.end, form, `Le sujet est « qui », mis pour « ${tokens[i - 1].text} » (« ${tokens[i + 1].text} » est complément) : « ${form} ».`, "c11_qui_complement");
                    }
                }
            }

            // E. « Ma sœur, plus âgée que moi de trois ans, feignais de s'ennuyer », « Les ateliers, que nous
            //    avions dû suspendre, reprendrons en octobre » → feignait, reprendront : un groupe nominal
            //    ouvre la phrase, une incise entre virgules le sépare du verbe, et ce verbe n'est qu'à la 1re
            //    ou 2e personne. Le sujet est le groupe nominal. Épargne les impératifs (« Mes amis, venez »),
            //    un pronom sujet après la virgule (« Les enfants, nous les emmènerons ») et les apostrophes
            //    (« Chers collègues, … »).
            if (finiteOnly(token) && !has(token, /:V[^/]*:(3[sp]|E)/) && has(token, /:V[^/]*:[12][sp]/)) {
                let c = i - 1;
                while (c > s0 && CLITICS.has(text(c)) && !["nous", "vous"].includes(text(c))) {
                    c--;
                }
                let open = -1;
                if (text(c) === ",") {
                    for (let j = c - 1; j > s0; j--) {
                        if (tokens[j].text === ",") {
                            open = j;
                            break;
                        }
                        if (tokens[j].punct && !["(", ")", "-", "–"].includes(tokens[j].text)) {
                            break;
                        }
                    }
                }
                const number = open > s0 + 1 && !["cher", "chère", "chers", "chères"].includes(text(s0 + 1)) ? nounSubject(s0, open) : null;
                const entry = number ? morph(token).find((m) => /:V[^/]*:(Ip|Iq|If|K|Is)/.test(m)) : null;
                if (entry) {
                    const tense = /:(Ip|Iq|If|K|Is)/.exec(entry)[1];
                    const form = conj.getConj(lemma(entry), `:${tense}`, `:3${number}`);
                    const subject = tokens.slice(s0, open).map((t) => t.text).join(" ").replace(/' /g, "'");
                    add(token, token.end, form, `Le sujet est « ${subject} », malgré l'incise : 3e personne, « ${form} ».`, "c11_sujet_incise");
                }
            }

            // F, G. Mode après « que », d'après le verbe dont il dépend (et pas d'après la tournure) :
            //    F. « Nous espérons que cette retraite soit longue », « je pense qu'il soit parti » → sera, est :
            //       espérer, penser, croire, affirmer, « être sûr que »… à la forme affirmative annoncent un
            //       fait : indicatif (le futur d'abord après « espérer »). Seulement un subjonctif sans autre
            //       lecture (soit, ait, puisse, fasse…). Épargne la négation et la question (« Je ne pense
            //       pas qu'il soit là », « Crois-tu qu'il vienne ? »).
            //    G. « Je ne pense pas qu'il faut tout réinstaller » → faille : à la forme négative, penser,
            //       croire, trouver… appellent le subjonctif. Seulement pour « il faut » : avec un autre verbe,
            //       l'indicatif reste admis quand le fait est tenu pour réel (« je ne crois pas que tu es fou »,
            //       « je ne pense pas qu'il viendra », « … que ça va marcher » : relevés dans Tatoeba).
            if (["que", "qu'"].includes(lower) && i > s0 && !tokens.slice(s0, sentenceEnd(i) + 1).some((t) => t.text === "?")) {
                const after = c11cjSubjectAfter(tokens, i + 1);
                const v = after ? tokens[after.verb] : null;
                let g = i - 1;
                while (g > s0 && ["bien", "vraiment", "sincèrement", "fortement", "donc", "aussi", "toujours", "tous", "pas", "plus", "jamais", "guère", "absolument"].includes(text(g))) {
                    g--;
                }
                const negation = tokens.slice(g + 1, i).some((t) => ["pas", "plus", "jamais", "guère"].includes(t.lower));
                let n = g - 1;
                while (n > s0 && CLITICS.has(text(n)) && !["ne", "n'"].includes(text(n))) {
                    n--;
                }
                const ne = ["ne", "n'"].includes(text(n));
                // (Un verbe à l'impératif, en tête de phrase, exprime un souhait : « Espérons que ce soit temporaire ».)
                // (Campagne 12, correctif d'intégration : un verbe qui a déjà son complément direct, « Celui qui l'aperçoit,
                // qu'il nous le dise », ne gouverne pas le « que » qui suit.)
                const governor = word(g) && !has(tokens[g], /:N/) && g > s0 && !["le", "la", "les", "l'"].includes(text(g - 1)) ? morph(tokens[g]).filter((m) => /:V[^/]*:(Ip|Iq|If|K|Is)/.test(m)).map(lemma) : [];
                // (Campagne 12 : aussi « il est clair, évident, vrai que ».)
                const sure = /^(?:sûre?s?|certaine?s?|convaincue?s?|persuadée?s?|clair|vrai|manifeste|indéniable|incontestable)$/.test(text(g)) && ETRE_FINITE.has(text(g - 1)) && !["ne", "n'"].includes(text(g - 2));
                if (v && !v.punct && /^\p{Ll}/u.test(v.text)) {
                    // (« ailles » : aussi « ailler », verbe rare, au présent ; on garde la lecture d'« aller ».)
                    const sp = morph(v).find((m) => /:V[^/]*:Sp/.test(m) && !/:(Ip|Iq|If|K|Is)/.test(m)) ?? morph(v).find((m) => /:V[^/]*:Sp/.test(m));
                    const indicativeToo = sp && morph(v).some((m) => /:V[^/]*:(Ip|Iq|If|K|Is)/.test(m) && lemma(m) === lemma(sp));
                    if (sp && !indicativeToo && !has(v, /:[NAQ]/) && !negation && !ne && (sure || governor.some((l) => C11CJ_INDICATIVE_GOVERNORS.has(l)))) {
                        const person = sp.includes(after.person) ? after.person : personOf(sp);
                        // Verbe principal au passé (« j'espérais que ce soit ») : conditionnel et imparfait.
                        const past = morph(tokens[g]).some((m) => /:V[^/]*:(Iq|Is)/.test(m)) && !morph(tokens[g]).some((m) => /:V[^/]*:Ip/.test(m));
                        const future = conj.getConj(lemma(sp), past ? ":K" : ":If", `:${person}`);
                        const present = conj.getConj(lemma(sp), past ? ":Iq" : ":Ip", `:${person}`);
                        // (Campagne 12 : un repère d'avenir dans la suite l'emporte, « j'espère que tu ailles mieux demain » → iras.)
                        const ahead = tokens.slice(after.verb + 1, sentenceEnd(i)).some((t) => C10_FUTURE_WORDS.has(t.lower));
                        const hope = governor.includes("espérer") && (!["bien", "mieux"].includes(text(after.verb + 1)) || ahead);
                        const forms = (hope ? [future, present] : [present, future]).filter(Boolean);
                        if (forms.length && !after.elided) {
                            add(v, v.end, forms, `Après « ${tokens[g].text} que », le fait est présenté comme réel : indicatif, « ${forms[0]} ».`, "c11_indicatif");
                        }
                    }
                    const ip = morph(v).find((m) => /:V[^/]*:Ip/.test(m) && lemma(m) === "falloir");
                    // (Seulement « il faut » : ailleurs, l'indicatif reste admis quand le fait est tenu pour réel, « je ne
                    // crois pas que tu es fou », et le futur proche, « je ne pense pas que ça va marcher ».)
                    if (ip && negation && ne && governor.some((l) => C11CJ_OPINION.has(l)) && !has(v, /:V[^/]*:(Sp|If|K)/)) {
                        const form = conj.getConj(lemma(ip), ":Sp", `:${after.person}`);
                        if (form && form !== v.lower && after.person && ip.includes(after.person)) {
                            if (after.elided) {
                                add(tokens[after.verb - 1], v.end, `ce ${form}`, `Après « ne… pas ${tokens[g].text} que », le subjonctif : « ce ${form} ».`, "c11_subjonctif_negation");
                            } else {
                                add(v, v.end, form, `Après « ne… pas ${tokens[g].text} que », le subjonctif : « ${form} ».`, "c11_subjonctif_negation");
                            }
                        }
                    }
                }
            }

            // L. « L'adjointe avait pourtant assuré, lors du conseil, que la commune étudiera la question » →
            //    étudierait : futur dans le passé. Le verbe de parole est à l'imparfait, au plus-que-parfait
            //    ou au passé simple (« il avait promis », « elle disait », « il assura ») : le futur devient
            //    conditionnel. Épargne le passé composé (« Il a annoncé que l'usine fermera en mars » : un
            //    fait encore à venir) et le présent.
            if (["que", "qu'"].includes(lower) && i > s0 + 1) {
                const after = c11cjSubjectAfter(tokens, i + 1);
                const v = after ? tokens[after.verb] : null;
                const future = v && !v.punct && !has(v, /:[NAQ]/) ? morph(v).find((m) => /:V[^/]*:If/.test(m)) : null;
                let g = i - 1;
                // Une incise entre le verbe et « que » (« avait assuré, lors du précédent conseil, que »).
                if (text(g) === ",") {
                    let j = g - 1;
                    while (j > s0 && !tokens[j].punct) {
                        j--;
                    }
                    g = text(j) === "," ? j - 1 : -1;
                }
                const governor = g > s0 ? tokens[g] : null;
                let a = g - 1;
                while (a > s0 && (["pourtant", "bien", "déjà", "toujours", "aussi", "alors", "même", "souvent", "clairement"].includes(text(a)) || CLITICS.has(text(a)))) {
                    a--;
                }
                const pastAux = /^(?:avais|avait|avions|aviez|avaient|eut|eurent|étais|était|étions|étiez|étaient|fut|furent)$/.test(text(a));
                const said = governor && (morph(governor).some((m) => /:V[^/]*:Q/.test(m) && C11CJ_SAY.has(lemma(m))) && pastAux
                    || morph(governor).some((m) => /:V[^/]*:(Iq|Is)/.test(m) && !/:Ip/.test(m) && C11CJ_SAY.has(lemma(m))) && !has(governor, /:[NA]/));
                if (future && said && !has(v, /:V[^/]*:K/)) {
                    const form = conj.getConj(lemma(future), ":K", `:${personOf(future)}`);
                    if (form && form !== v.lower) {
                        add(v, v.end, form, `Futur vu depuis le passé (« ${governor.text} que… ») : conditionnel, « ${form} ».`, "c11_futur_passe");
                    }
                }
            }

            // H. « Tu devras choisir un mot de passe et configuré la double authentification » → configurer :
            //    après « et », un participe en -é suivi de son complément d'objet, quand le dernier verbe
            //    avant « et » est un infinitif (après devoir, pouvoir, falloir…, ou « de », « pour ») : les deux
            //    infinitifs sont coordonnés. Épargne « J'ai nettoyé le filtre et vidé le bac » (le dernier
            //    verbe est un participe) et « Il a décidé de rester et accepté le poste » (un auxiliaire dans la
            //    phrase peut porter le participe).
            const coordinatedEntry = ["et", "ou", "puis"].includes(text(i - 1)) ? participleEr(token, true) : null;
            if (coordinatedEntry && word(i + 1) && C11CJ_DETS_AFTER.has(text(i + 1)) && !isTimeComplement(tokens, i + 1)) {
                let j = i - 2;
                // (Un mot qui est aussi un nom après un déterminant est ce nom : « le filtre », « mot de passe ».)
                const verbLike = (k) => isAux(tokens[k]) || finiteOnly(tokens[k]) || (has(tokens[k], /:Y/) && (!has(tokens[k], /:N/) || !ALL_DETS.has(text(k - 1)))) || (has(tokens[k], /:Q/) && !has(tokens[k], /:[NA]/));
                while (j > s0 && !tokens[j].punct && !verbLike(j)) {
                    j--;
                }
                const infinitive = word(j) && has(tokens[j], /:Y/) && !isAux(tokens[j]);
                let m = j - 1;
                while (m > s0 && (CLITICS.has(text(m)) || ["pas", "plus", "jamais", "bien", "tout", "rien", "vite"].includes(text(m)))) {
                    m--;
                }
                const modal = word(m) && morph(tokens[m]).some((x) => /:V[^/]*:(Ip|Iq|If|K|Sp)/.test(x) && ["devoir", "pouvoir", "vouloir", "falloir", "aller", "savoir"].includes(lemma(x)));
                const preposition = ["de", "d'", "à", "pour", "sans"].includes(text(m));
                const auxiliary = tokens.slice(s0, i).some((t) => isAux(t) && !["être", "avoir"].includes(t.lower));
                if (infinitive && (modal || preposition) && !auxiliary) {
                    const verb = lemma(coordinatedEntry);
                    if (add(token, token.end, verb, `Coordonné à l'infinitif « ${tokens[j].text} » : infinitif, « ${verb} ».`, "c11_infinitif_coordonne")) {
                        c11cjDrop(tokens[i - 1], /_et_est$/);
                    }
                }
            }

            // I. « Cochez la case qui oblige l'utilisateur à changé son mot de passe », « ce guide vous apprend
            //    à configuré le routeur » → changer, configurer : « à » + participe en -é suivi d'un complément
            //    d'objet, après un verbe qui appelle « à » + infinitif (obliger, apprendre, inviter, aider…),
            //    éventuellement suivi de son propre complément. Ce « à » n'est pas « a » : la proposition a
            //    déjà son verbe.
            const governedEntry = text(i - 1) === "à" ? participleEr(token, true) : null;
            if (governedEntry && word(i + 1) && C11CJ_DETS_AFTER.has(text(i + 1)) && !isTimeComplement(tokens, i + 1)) {
                let j = i - 2;
                // Le complément du verbe : « l'utilisateur », « les participants », « Paul ».
                const object = simpleNounPhrase(tokens, i - 1, null);
                if (object >= 0) {
                    j = object - 1;
                } else if (word(j) && /^\p{Lu}/u.test(tokens[j].text) && has(tokens[j], /:M/)) {
                    j--;
                }
                // (Un verbe qui est aussi un nom, « invite », seulement après un pronom : « J'invite les participants ».)
                const governor = word(j) && morph(tokens[j]).some((m) => /:V/.test(m) && C11CJ_A_GOVERNORS.has(lemma(m))) && (!has(tokens[j], /:N/) || SUBJECTS.has(text(j - 1)) || CLITICS.has(text(j - 1)) || text(j - 1) === "j'");
                if (governor) {
                    const verb = lemma(governedEntry);
                    if (add(token, token.end, verb, `Après « ${tokens[j].text} … à », le verbe se met à l'infinitif : « à ${verb} ».`, "c11_a_infinitif")) {
                        c11cjDrop(tokens[i - 1], /_a_a$|_voisin$/);
                    }
                }
            }

            // J. « J'aurais besoin d'aide pour déplacé l'armoire », « pour tout redémarré », « sans rien
            //    demandé » → déplacer, redémarrer, demander : après « pour » ou « sans », un participe en -é
            //    suivi de son complément d'objet, ou précédé de « tout », « rien », « bien » : l'infinitif.
            //    Épargne « il passe pour fatigué » (ni complément ni adverbe : attribut).
            // Un participe qui est aussi un nom (« un déplacé ») seulement avec son complément d'objet, et pas
            // après « avoir pour », « prendre pour » (« elle a pour associé son frère »).
            const afterPrep = participleEr(token, true);
            if (afterPrep) {
                let p = i - 1;
                while (p > s0 && ["tout", "rien", "bien", "mieux", "vite", "ne", "pas", "plus", "jamais", "trop", "encore", "enfin"].includes(text(p))) {
                    p--;
                }
                const objectAfter = word(i + 1) && C11CJ_DETS_AFTER.has(text(i + 1)) && !isTimeComplement(tokens, i + 1);
                const attribute = text(p - 1) && morph(tokens[p - 1] ?? {}).some((m) => /:V/.test(m) && ["avoir", "prendre", "choisir", "désigner", "garder", "vouloir", "donner", "passer", "tenir", "compter", "laisser", "considérer"].includes(lemma(m)));
                // (Un mot qui est aussi un nom, seulement après « pour » : « sans nécessité les fautes », « sans regret ».)
                if (["pour", "sans"].includes(text(p)) && !(has(token, /:N/) && (text(p) === "sans" || p < i - 1)) && (p < i - 1 || objectAfter) && !attribute) {
                    const verb = lemma(afterPrep);
                    add(token, token.end, verb, `Après « ${tokens[p].text} », le verbe se met à l'infinitif : « ${verb} ».`, "c11_preposition_infinitif");
                }
            }

            // N. « Je vous confirme que je quitterais le logement le 31 mars », « Je déposerais la voiture vers
            //    8 h » → quitterai, déposerai : 1re personne avec une date, une heure, ou après « je vous
            //    confirme que », « je vous informe que » : un fait à venir, futur. Mêmes garde-fous que la règle
            //    du futur de la campagne 10 : ni politesse (je voudrais, je serais ravi), ni hypothèse (si, mais,
            //    bien), ni négation, ni question, ni autre verbe au passé.
            if (has(token, /:V[^/]*:K[^/]*:1s/) && /rais$/.test(lower)) {
                const entry = morph(token).find((m) => /:V[^/]*:K[^/]*:1s/.test(m));
                let j = i - 1;
                while (j >= s0 && CLITICS.has(text(j)) && !["ne", "n'"].includes(text(j))) {
                    j--;
                }
                const s1 = sentenceEnd(i);
                const sentence = tokens.slice(s0, s1 + 1);
                const words = sentence.map((t) => t.lower);
                const calm = ["je", "j'"].includes(text(j)) && !C10_POLITE_LEMMAS.has(lemma(entry)) && !words.some((w) => ["ne", "n'", "si", "s'"].includes(w) || C10_HYPOTHESIS.has(w))
                    && !sentence.some((t) => t.text === "?") && !sentence.some((t) => t !== token && has(t, /:V[^/]*:(Iq|K|Is)/) && !has(t, /:V[^/]*:(Ip|If)/) && !has(t, /:[NAQ]/));
                let marker = false;
                for (let k = s0; k <= s1 && calm && !marker; k++) {
                    marker = c10DateEnd(tokens, k) > k && k > i
                        || (["à", "vers", "dès", "avant"].includes(text(k)) && ((/^\d{1,2}$/.test(text(k + 1)) && /^h(?:\d{2})?$/.test(text(k + 2))) || /^\d{1,2}h(?:\d{2})?$/.test(text(k + 1))))
                        || (k < i && morph(tokens[k]).some((m) => /:V[^/]*:Ip[^/]*:1s/.test(m) && C11CJ_ANNOUNCE.has(lemma(m))) && tokens.slice(k + 1, i).some((t) => ["que", "qu'"].includes(t.lower)));
                }
                if (calm && marker) {
                    const form = conj.getConj(lemma(entry), ":If", ":1s");
                    add(token, token.end, form, `Un fait à venir, annoncé ou daté : futur, « ${form} » (sans s).`, "c11_futur_annonce");
                }
            }

            // M. « Pourriez-vous, si cela ne vous dérange pas, lui préparé les exercices ? », « Il faut, avant
            //    tout, vérifié les câbles » → préparer, vérifier : après pouvoir, devoir, vouloir, falloir…,
            //    l'infinitif, même quand une incise entre virgules les sépare. (Sans incise : vu par
            //    Grammalecte et la campagne 10.)
            const modalEntry = participleEr(token, true);
            if (modalEntry && (C11CJ_DETS_AFTER.has(text(i + 1)) || ["me", "m'", "te", "t'", "lui", "leur", "nous", "vous", "se", "s'", "le", "la", "les", "l'", "y", "en"].includes(text(i - 1)))) {
                let c = i - 1;
                while (c > s0 && CLITICS.has(text(c)) && !["ne", "n'"].includes(text(c))) {
                    c--;
                }
                let g = -1;
                if (text(c) === ",") {
                    for (let j = c - 1; j > s0; j--) {
                        if (tokens[j].text === ",") {
                            g = j - 1;
                            break;
                        }
                        if (tokens[j].punct) {
                            break;
                        }
                    }
                }
                while (g > s0 && C10_MODAL_ADVERBS.has(text(g))) {
                    g--;
                }
                const head = g >= s0 && word(g) ? { text: tokens[g].text.split("-")[0], punct: false } : null;
                const modal = head && morph(head).some((m) => /:V[^/]*:(Ip|Iq|If|K|Sp)/.test(m) && ["pouvoir", "devoir", "vouloir", "falloir", "aller", "savoir"].includes(lemma(m)));
                if (modal) {
                    const verb = lemma(modalEntry);
                    add(token, token.end, verb, `Après « ${tokens[g].text} », même séparé par une incise, l'infinitif : « ${verb} ».`, "c11_modal_incise");
                }
            }

            // P. « Que l'année qui vient nous permet de poursuivre notre action » → permette : « Que » en tête
            //    de phrase, suivi de son sujet, exprime un souhait ou un ordre : subjonctif. Épargne les
            //    exclamations (« Que la vie est belle ! », « Qu'il fait beau ! », « Que tu cours vite ! ») et
            //    les questions, et « Que » en début de ligne (dans un poème, la ligne continue souvent la phrase
            //    d'avant : « …je vous dis / Qu'on peut, par tout pays, être content de soi »).
            if (["que", "qu'"].includes(lower) && i === s0 && s0 > 0 && /^\p{Lu}/u.test(token.text)) {
                const after = c11cjSubjectAfter(tokens, i + 1);
                let k = after ? after.verb : -1;
                // Une relative juste après le sujet : « l'année qui vient ».
                if (k > 0 && text(k) === "qui") {
                    k++;
                    while (word(k) && CLITICS.has(text(k))) {
                        k++;
                    }
                    k = word(k) && finiteOnly(tokens[k]) ? k + 1 : -1;
                    while (k > 0 && word(k) && CLITICS.has(text(k))) {
                        k++;
                    }
                }
                const v = k > 0 && word(k) ? tokens[k] : null;
                const s1 = sentenceEnd(i);
                const ip = v && !has(v, /:[NAQ]/) && !has(v, /:V[^/]*:Sp/) ? morph(v).find((m) => /:V[^/]*:Ip/.test(m)) : null;
                const exclamative = !ip || ["être", "avoir", "faire", "aller", "sembler", "paraître", "sentir", "coûter", "valoir", "aimer", "falloir", "devenir", "rester", "pouvoir", "devoir", "vouloir", "savoir", "plaire"].includes(lemma(ip))
                    || tokens.slice(i + 1, k).some((t) => ["ne", "n'"].includes(t.lower))
                    || (word(k + 1) && (has(tokens[k + 1], /:W/) || isPureAdjective(tokens[k + 1])) && !["ne", "pas"].includes(text(k + 1)));
                // (Pas de phrase exclamative : « Que je suis heureuse aujourd'hui ! », « Qu'il faut donc détester sa langue… ! ».)
                if (ip && !exclamative && !["?", "!"].includes(tokens[s1]?.text) && after.person && ip.includes(after.person) && !morph(v).some((m) => /:V/.test(m) && lemma(m) !== lemma(ip))) {
                    const form = conj.getConj(lemma(ip), ":Sp", `:${after.person}`);
                    if (form && form !== v.lower) {
                        add(v, v.end, form, `« Que » en tête de phrase exprime un souhait : subjonctif, « ${form} ».`, "c11_que_souhait");
                    }
                }
            }

            // Q. « Pour les fraisiers, coupes les stolons au fur et à mesure » → coupe : un verbe en -er à la
            //    2e personne du singulier, sans sujet, en tête de proposition et suivi de son complément, est un
            //    impératif : pas de s (sauf devant « en », « y »). Épargne « tu coupes les stolons » et un nom
            //    suivi d'un superlatif (« Fraises, coupes les plus belles »).
            // (Toutes les lectures verbales du mot sont ce verbe à la 2e personne : pas « sommes », de « sommer » et
            // d'« être » : « Nous, les Berbères, sommes les meilleurs ».)
            const verbReadings = morph(token).filter((m) => /:V/.test(m));
            const present2s = /es$/.test(lower) && /^\p{Ll}/u.test(token.text) && verbReadings.every((m) => /:V1[^/]*:(Ip|Sp|E)[^/]*:2s/.test(m)) ? verbReadings.find((m) => /:Ip[^/]*:2s/.test(m)) : null;
            // (Un mot qui est aussi un nom : seulement en tête de phrase ou après une virgule, et pas devant « des », « du » :
            // « Comptes et légendes des Terres du Milieu ».)
            const nounToo = has(token, /:N/);
            if (present2s && (i === s0 || tokens[i - 1].text === "," || (!nounToo && ["et", "puis", "ensuite", "alors", "enfin", "mais"].includes(text(i - 1))))
                && ["le", "la", "les", "l'", "un", "une", "des", "du", "ton", "ta", "tes", "ce", "cet", "cette", "ces", "votre", "vos"].includes(text(i + 1)) && !(nounToo && ["des", "du"].includes(text(i + 1)))
                && !["plus", "moins", "mieux"].includes(text(i + 2)) && !tokens.slice(s0, i).some((t) => ["tu", "t'", "toi"].includes(t.lower))) {
                const form = conj.getConj(lemma(present2s), ":E", ":2s");
                if (form && form !== lower) {
                    add(token, token.end, form, `Impératif sans sujet : « ${form} », sans s.`, "c11_imperatif");
                }
            }

            // R. « Le conseil municipal, réunit en session ordinaire, a examiné douze délibérations » → réuni :
            //    entre virgules, juste après le groupe nominal qui ouvre la phrase et avant son verbe, un mot
            //    qui sonne comme le participe (réunit/réuni, inscrit, prit/pris) est ce participe, accordé avec
            //    le nom. Il faut un complément après lui (« en session », « hier ») et le verbe de la phrase
            //    après la seconde virgule.
            if (text(i - 1) === "," && i - 1 > s0 + 1 && /^\p{Ll}/u.test(token.text) && !has(token, /:[QNA]/)) {
                let found = null;
                for (const entry of morph(token).filter((m) => /:V[^/]*:(Ip|Is)[^/]*:3s/.test(m))) {
                    const pp = conj.getConj(lemma(entry), ":Q", ":m:s");
                    if (pp && !NOT_PARTICIPLE.has(pp) && (lower === `${pp}t` || (/s$/.test(pp) && lower === `${pp.slice(0, -1)}t`))) {
                        found = entry;
                    }
                }
                const number = found ? nounSubject(s0, i - 1) : null;
                const next = tokens[i + 1];
                const complement = word(i + 1) && (PREPOSITIONS.has(next.lower) || TIME_WORDS.has(next.lower) || isTimeComplement(tokens, i + 1));
                let close = -1;
                for (let j = i + 1; number && j < tokens.length && !stop(j); j++) {
                    if (tokens[j].text === ",") {
                        close = j;
                        break;
                    }
                }
                let v = close + 1;
                while (close > 0 && word(v) && CLITICS.has(text(v))) {
                    v++;
                }
                if (number && complement && close > 0 && word(v) && (finiteOnly(tokens[v]) || isAux(tokens[v]))) {
                    let head = s0 + 1;
                    while (head < i - 1 && isPureAdjective(tokens[head])) {
                        head++;
                    }
                    const nouns = morph(tokens[head]).filter((m) => /:N/.test(m));
                    const gender = nouns.length && nouns.every((m) => /:f/.test(m)) ? "f" : nouns.length && nouns.every((m) => /:m/.test(m)) ? "m" : null;
                    const form = gender ? qForm(lemma(found), gender, number) : null;
                    add(token, token.end, form, `Participe passé qui se rapporte au nom, entre virgules : « ${form} ».`, "c11_participe_apposition");
                }
            }

            // S. « la brume se dissipa et la vallée nous apparue dans toute sa splendeur » → apparut : dans un
            //    récit au passé simple, un participe seul (sans auxiliaire) juste après son sujet et un pronom
            //    complément tient la place du verbe conjugué : passé simple. Épargne « se » (« elle s'est
            //    retrouvée », auxiliaire oublié : autre faute) et les récits qui ne sont pas au passé simple.
            const bareParticiple = participleEntry(token) && !has(token, /:V[^/]*:(Ip|Iq|Is|If|K|Sp|Sq|E)/) && !has(token, /:N/) && !NOT_PARTICIPLE.has(lower)
                ? participleEntry(token) : null;
            if (bareParticiple && ["me", "m'", "te", "t'", "nous", "vous", "lui", "leur"].includes(text(i - 1)) && i > 1) {
                const h = clauseHead(i - 1);
                const pronoun = h === i - 2 && ["il", "elle", "on", "ils", "elles"].includes(text(i - 2)) ? (/s$/.test(text(i - 2)) ? "p" : "s") : null;
                const number = pronoun ?? nounSubject(h, i - 1);
                const literary = number && tokens.some((t) => t !== token && !t.punct && morph(t).some((m) => /:V/.test(m)) && morph(t).filter((m) => /:V/.test(m)).every((m) => /:Is/.test(m) && !/:(Ip|Iq|Q|Y)/.test(m)) && !has(t, /:[NA]/));
                if (literary) {
                    const form = conj.getConj(lemma(bareParticiple), ":Is", `:3${number}`);
                    add(token, token.end, form, `Il manque le verbe conjugué : dans ce récit au passé simple, « ${form} ».`, "c11_participe_seul");
                }
            }
        });
    }

    // --- Campagne 12 (15/12/2026) : conjugaison — mécanismes relevés sur des fautes injectées dans des
    // phrases réelles (Tatoeba) et sur des variantes écrites à la main : la personne d'un sujet qui n'est
    // pas juste avant le verbe, le mode qu'appelle la conjonction, les terminaisons qui se prononcent
    // pareil (é, er, ez, ait). Chaque règle se tait dès qu'une autre règle d'Aria a parlé au même endroit
    // et cède sur tout cas douteux.
    // Mots après lesquels « nous » ou « vous » ouvre une proposition (et en est le sujet).
    const C12CJ_OPENERS = new Set(["que", "quand", "lorsque", "puisque", "si", "comme", "car", "donc", "alors", "où", "dont", "ensuite", "enfin"]);
    const C12CJ_COORD = new Set(["et", "mais", "puis", "ou", "ni"]);
    // Mots avant « que » qui en font une conjonction (« dès que », « parce que ») : pas de sujet inversé après.
    const C12CJ_QUE_CONJ = new Set(["dès", "parce", "pendant", "alors", "tandis", "bien", "pour", "afin", "avant", "sans", "après", "depuis", "maintenant", "tant", "ainsi", "sorte", "façon", "manière", "moins", "condition", "peur", "crainte", "lors", "sitôt", "aussitôt", "vu", "pourvu", "encore"]);
    // Verbes dont l'infinitif peut avoir son propre sujet, inversé (« ce que nous fait faire le guide »).
    const C12CJ_CAUSATIVE = new Set(["faire", "laisser", "voir", "entendre", "regarder", "écouter", "sentir", "envoyer", "mener", "emmener", "apercevoir"]);
    // Pronoms compléments possibles entre « nous » ou « vous » sujet et son verbe.
    const C12CJ_OBJECT_CLITICS = new Set(["me", "m'", "te", "t'", "le", "la", "les", "l'", "lui", "leur", "y", "en"]);
    // Pronoms et mots qui peuvent être le sujet d'une proposition en tête de segment.
    const C12CJ_SUBJECT_WORDS = new Set(["il", "elle", "ils", "elles", "on", "ce", "c'", "cela", "ça", "ceci", "celui", "celle", "ceux", "celles", "chacun", "chacune", "personne", "tout", "rien", "je", "j'", "tu"]);
    // Verbes de parole d'une incise (« nous rappelle le président ») et adverbes qui appellent l'inversion
    // du sujet (« Ainsi nous parle la sagesse ») : le groupe nominal qui suit le verbe peut en être le sujet.
    const C12CJ_INCISE_VERBS = new Set(["dire", "rappeler", "expliquer", "préciser", "souligner", "ajouter", "répondre", "indiquer", "affirmer", "assurer", "confier", "répéter", "écrire", "annoncer", "raconter", "apprendre", "conseiller", "recommander", "signaler", "confirmer"]);
    // Autres verbes d'une incise de récit (« fit simplement René », « continua Dupin »).
    const C12CJ_SPEECH_VERBS = new Set(["faire", "continuer", "reprendre", "poursuivre", "demander", "murmurer", "crier", "lancer", "soupirer", "conclure", "écrier", "interrompre", "observer", "remarquer", "répliquer", "rétorquer", "insister", "penser", "songer", "avouer"]);
    const C12CJ_INVERSION_ADVERBS = new Set(["ainsi", "aussi", "peut-être", "encore", "rarement", "toujours", "là", "ici"]);
    // Verbes suivis d'un infinitif sans préposition (« vous voulez manger », « faites entrer »).
    const C12CJ_INF_GOVERNORS = new Set(["vouloir", "pouvoir", "devoir", "savoir", "aller", "falloir", "faire", "laisser", "aimer", "adorer", "détester", "préférer", "souhaiter", "désirer", "oser", "compter", "espérer", "sembler", "venir", "daigner"]);
    // Verbes en -ez qui ouvrent souvent une proposition après « vous » (« je ne sais pas vous savez »).
    const C12CJ_CLAUSE_VERBS = new Set(["savez", "voyez", "pouvez", "voulez", "devez", "avez", "êtes", "allez", "faites", "dites", "pensez", "croyez", "comprenez", "imaginez", "connaissez", "trouvez", "verrez", "aurez", "serez", "ferez", "irez"]);
    // Conjonctions qui posent un fait : l'indicatif après elles (« parce qu'il est malade »).
    const C12CJ_FACT_CONJ = new Set(["puisque", "puisqu'", "lorsque", "lorsqu'", "quand", "si", "s'"]);
    const C12CJ_FACT_BEFORE_QUE = new Set(["parce", "pendant", "tandis", "alors", "depuis", "maintenant", "sitôt", "aussitôt", "dès"]);
    // Les mêmes quand la proposition n'a pas de verbe conjugué (« alors que le devis indiquer… ») : pas « dès que »,
    // « depuis que » ni « maintenant que », où un futur ou un présent peut être voulu.
    const C12CJ_FACT_BEFORE_QUE_VERBLESS = new Set(["parce", "pendant", "tandis", "alors"]);
    // Mots qui ouvrent une proposition (son sujet vient juste après).
    const C12CJ_HEADS = new Set(["que", "qu'", "qui", "dont", "où", "si", "s'", "quand", "lorsque", "lorsqu'", "puisque", "puisqu'", "comme", "car", "mais", "puis", "et", "ou", "donc", "or", "ni"]);
    // Verbes de sentiment ou de jugement qui appellent le subjonctif (« il suffit que tu viennes »), en plus de ceux
    // de la campagne 10 ; et adjectifs de sentiment après « être » (« je suis content que tu sois venu »).
    const C12CJ_SUBJ_VERBS = new Set(["suffire", "mériter", "tolérer", "supporter", "apprécier", "réjouir", "étonner", "importer"]);
    const C12CJ_EMOTION_ADJ = new Set(["content", "contente", "contents", "contentes", "heureux", "heureuse", "heureuses", "ravi", "ravie", "ravis", "ravies", "désolé", "désolée", "désolés", "désolées", "triste", "tristes", "fier", "fière", "fiers", "fières", "surpris", "surprise", "surprises", "étonné", "étonnée", "étonnés", "étonnées", "déçu", "déçue", "déçus", "déçues", "fâché", "fâchée", "fâchés", "fâchées", "navré", "navrée", "navrés", "navrées", "soulagé", "soulagée", "soulagés", "soulagées", "furieux", "furieuse", "furieuses", "choqué", "choquée", "choqués", "choquées", "enchanté", "enchantée", "enchantés", "enchantées", "honteux", "honteuse", "honteuses"]);
    // Mots de comparaison avant « que » (« Personne d'autre que vous », « plus grand que nous »).
    const C12CJ_COMPARATIVES = new Set(["autre", "autres", "plus", "moins", "aussi", "autant", "mieux", "pire", "même", "mêmes", "tel", "telle", "tels", "telles", "davantage", "plutôt", "meilleur", "meilleure", "meilleurs", "meilleures", "moindre", "si", "tant"]);
    // Verbes de mouvement suivis d'un infinitif de but (« il est venu enchanter », « elle part chercher »).
    const C12CJ_MOTION = new Set(["aller", "venir", "partir", "courir", "monter", "descendre", "rentrer", "sortir", "passer", "retourner", "revenir", "accourir", "filer", "envoyer"]);
    const C12CJ_TENSES = ["Ip", "If", "K", "Iq", "Is", "Sp"];

    function campagne12Conjugaison(tokens, push, line) {
        if (!hasConj) {
            return;
        }
        const results = outils.currentResults;
        const add = (token, end, fix, message, rule) => {
            const fixes = [fix].flat().filter(Boolean);
            if (fixes.length && !results.some((r) => r.start < end && token.start < r.end)) {
                push(token, end, fixes.map((f) => keepCase(token.text, f)), message, rule, "conjugaison");
                return true;
            }
            return false;
        };
        const text = (k) => tokens[k]?.lower ?? "";
        const word = (k) => !!tokens[k] && !tokens[k].punct;
        const stop = (k) => tokens[k].punct && /^[.!?;…]$/.test(tokens[k].text) && (k + 1 >= tokens.length || tokens[k + 1].start > tokens[k].end);
        const sentenceStart = (k) => {
            let s = k;
            while (s > 0 && !stop(s - 1)) {
                s--;
            }
            return s;
        };
        const sentenceEnd = (k) => {
            let e = k;
            while (e < tokens.length && !stop(e)) {
                e++;
            }
            return e;
        };
        const lemma = (entry) => entry.slice(1, entry.indexOf("/"));
        const flagsOf = (entry) => /:V\d_([^:/]{7})/.exec(entry)?.[1] ?? "";
        const personsIn = (entry) => [...entry.matchAll(/:([123][sp])/g)].map((m) => m[1]);
        const tenseIn = (entry) => /:(Ip|Iq|Is|If|K|Sp)(?=[:/]|$)/.exec(entry)?.[1] ?? null;
        const finiteReadings = (t) => (t && !t.punct ? morph(t).filter((m) => /:V[^/]*:(Ip|Iq|Is|If|K|Sp)(?=[:/]|$)/.test(m)) : []);
        // (Ni interjection : « hélas » est aussi le passé simple de « héler ».)
        const finiteOnly = (t) => !!t && !t.punct && finiteReadings(t).length > 0 && !has(t, /:[NAQGRWDYJ]/);
        const isAux = (t) => !!t && (BE_FORMS.has(t.lower) || AVOIR_FORMS.has(t.lower));
        const finiteHere = (t) => finiteOnly(t) || isAux(t);

        tokens.forEach((token, i) => {
            if (token.punct) {
                return;
            }
            const lower = token.lower;
            const s0 = sentenceStart(i);

            // A. « Bonjour à tous, nous organiseront une réunion jeudi », « Je vous confirme que nous passeront
            //    récupérer le matériel », « Depuis lundi, l'imprimante ne répond plus, vous avait le même souci ? »,
            //    « Vous devraient être fiers » → organiserons, passerons, avez, devriez : « nous » ou « vous » qui
            //    ouvre la proposition (en tête de phrase, après une virgule, une conjonction ou « que ») en est le
            //    sujet ; le verbe se met à sa personne, au même temps. Une terminaison en /ɛ/ au singulier
            //    (« vous avait », « vous porterais ») est souvent celle de « vous » mal entendue : avez, porterez.
            //    Ce qu'elle épargne, où « nous » ou « vous » est complément :
            //    - un sujet inversé après le verbe (« Les documents que nous a transmis le notaire », « comme nous
            //      l'a expliqué le technicien », « ce que vous ont dit vos collègues ») ;
            //    - un verbe coordonné au précédent, qui a le même sujet (« Il entre, nous salue et s'assoit »,
            //      « Il vous regarde et vous sourit ») ;
            //    - un sujet placé avant une incise (« Le médecin, après examen, vous prescrira ») ;
            //    - « Que vous en semble ? », « Ces fleurs vous sont destinées ».
            if (lower === "nous" || lower === "vous") {
                c12NousVous(i, s0);
            }

            // B. « Il est temps de commencez les travaux », « Vous voulez mangez avec nous ? », « Je vais, dès que
            //    possible, vous envoyez la liste » → commencer, manger, envoyer : une forme en -ez qui suit « de »,
            //    « à », « pour », « sans » ou un verbe qui appelle l'infinitif (vouloir, pouvoir, devoir, aller,
            //    falloir, savoir, faire, laisser, aimer…), par-dessus des pronoms, des adverbes ou une incise entre
            //    virgules, est l'infinitif mal écrit. Ce qu'elle épargne :
            //    - « vous » sujet d'une nouvelle proposition, sans virgule (« Si vous voulez vous pouvez venir »,
            //      « je ne sais pas vous savez ») : après « vous », il faut un complément, et pas un verbe qui ouvre
            //      souvent une proposition (savez, voyez, pouvez…) ;
            //    - « Si vous voulez venez demain » (une virgule oubliée : sans autre proposition après, « venez » est
            //      l'impératif) et « Allez venez ! » (« allez » interjection en tête de phrase).
            if (/(?:ez|faites|dites)$/.test(lower) && /^\p{Ll}/u.test(token.text) && i > s0) {
                c12EzInfinitive(i, s0);
            }

            // C. « Je me lève à six heures, prends une douche et part au travail », « Tu ouvres la boîte, retires le
            //    carton et branche le câble » → pars, branches : des verbes coordonnés (virgule, « et », « puis »)
            //    ont le même sujet « je » ou « tu », dit une seule fois en tête ; le dernier se met à sa personne, au
            //    même temps. Tous les verbes d'avant doivent être à cette personne, sans autre sujet ni subordonnée
            //    entre eux (« Je sais que la porte est ouverte et laisse passer le vent », « Je regarde la télé, mon
            //    frère lit et… »). Un mot qui est aussi un nom (« part », « branche ») doit être suivi d'un
            //    complément (« Je prends le pain et beurre » : deux noms coordonnés). Épargne aussi « mais » (souvent
            //    un autre sujet ou une tournure figée), les incises (« Je le sais, fit simplement René », « le diable,
            //    je crois, n'y verrait goutte »), le passage à l'impératif (« Tu as réfléchi, prends une pause et va
            //    déjeuner ! »), « lui » sujet (« Moi je suis sorti et lui est resté »), « jour et nuit » et les tournures
            //    figées (« n'importe où », « coûte que coûte »).
            if (i > s0 + 2 && /^\p{Ll}/u.test(token.text)) {
                c12SharedSubject(i, s0);
            }

            // D. « Parce qu'il soit malade, il ne viendra pas », « pendant que tu sois là », « lorsqu'elle ait fini »
            //    → est, es, a : après une conjonction qui pose un fait (parce que, puisque, pendant que, alors que,
            //    tandis que, depuis que, lorsque, quand, maintenant que, si), l'indicatif. Seulement un subjonctif
            //    sans autre lecture (soit, ait, puisse, fasse…) juste après son sujet ; au présent, ou aussi à
            //    l'imparfait quand la phrase est au passé. Épargne « après que » (le subjonctif y est courant),
            //    « quand bien même », « soit… soit », le verbe d'une autre proposition (« parce qu'il faut que tu
            //    sois là ») et les questions.
            if (C12CJ_FACT_CONJ.has(lower) || (["que", "qu'"].includes(lower) && C12CJ_FACT_BEFORE_QUE.has(text(i - 1)) && !c12AdverbAfterVerb(i - 1))) {
                c12FactIndicative(i, s0);
            }

            // E. « Charles a reçoit le cadeau », « Tom a disparaît il y a trois mois », « mon vélo avait disparaît »
            //    → reçu, disparu : après l'auxiliaire avoir, jamais un verbe conjugué ; c'est le participe. Seulement
            //    un mot qui n'est rien d'autre qu'un verbe conjugué (pas « but », « court », « combat », aussi noms
            //    ou adjectifs), d'un verbe qui se conjugue avec avoir, et après un sujet (« a » seul peut être « à »
            //    mal écrit). Épargne « il a peut être raison » (« peut-être » sans trait d'union), « il y a soit…
            //    soit », et un complément placé avant (« la lettre qu'il a… », « il l'a… » : accord à faire).
            if (i > s0 && finiteOnly(token) && /^\p{Ll}/u.test(token.text)) {
                c12AvoirFinite(i, s0);
            }

            // F. « La formation est facturée 1 200 euros, alors que le devis indiquer 950 euros » → indiquait : un
            //    infinitif en -er juste après le groupe nominal sujet de sa proposition, quand rien d'autre n'y est
            //    conjugué, tient la place du verbe : l'imparfait, qui se prononce comme lui. Seulement après « alors
            //    que », « tandis que », « pendant que », « parce que », « puisque », « comme », « car », « mais », « que »
            //    après un verbe de parole (« il m'a dit que le colis arriver… ») ou une virgule, dans une phrase qui a
            //    un autre verbe conjugué ou un complément en tête (« D'après lui, l'appareil fonctionner mal ») ; en
            //    tête de phrase, quand une subordonnée suit (« Les enfants jouer dehors pendant que nous… »). Épargne
            //    les notes sans verbe (« Le client rappeler lundi, il est absent » : une consigne), « j'entends les
            //    enfants jouer » (le groupe nominal est complément), « Le bien manger est essentiel » (un verbe suit),
            //    « Le fait de pouvoir regarder… » et « quand le colis arriver » (futur possible).
            if (/er$/.test(lower) && /^\p{Ll}/u.test(token.text) && has(token, /:Y/) && !has(token, /:[NA]/) && i > s0 + 1) {
                c12VerblessInfinitive(i, s0);
            }

            // G. « Merci pour ton aide hier, sans toi je n'aurai jamais fini à temps », « Si j'avais su, je serai venu »
            //    → aurais, serais : un futur antérieur à la 1re personne (aurai, serai + participe) dans une phrase
            //    qui pose une condition irréelle (« sans toi », « sans ton aide », « si » + imparfait ou
            //    plus-que-parfait) et parle du passé (hier, un autre verbe au passé) : c'est le conditionnel passé,
            //    qui se prononce presque pareil. Épargne « Sans toi, je n'aurai pas fini demain » (un repère
            //    d'avenir) et une phrase sans rien de passé (« Sans ton aide, je n'aurai jamais fini » : peut-être
            //    un fait à venir).
            if (["aurai", "serai"].includes(lower) && i > s0) {
                c12Counterfactual(i, s0);
            }

            // H. « Je pensais bien que tu dirait ça », « Elle m'a dit qu'elle viendrais plus tard », « je pourrait »,
            //    « tu pourra » → dirais, viendrait, pourrais, pourras : juste après son pronom sujet, un verbe dont la
            //    terminaison est celle d'une autre personne mais se prononce pareil (-ais, -ait, -aient à
            //    l'imparfait et au conditionnel ; -ras, -ra au futur) : on garde le temps écrit, on change la
            //    personne, et rien d'autre (une seule suggestion, que le classement par le contexte ne déplace
            //    pas : « tu dirait » n'est pas « tu dises », ni « elle viendrais plus tard », « elle viendra »).
            //    Épargne « nous » et « vous » (règle A), les inversions (« viendrait-elle ») et tout verbe qui a
            //    aussi une lecture à la bonne personne.
            if (SUBJECT_PERSON[lower] && !["nous", "vous"].includes(lower)) {
                c12SamePersonSound(i, s0);
            }

            // I. « Hier soir, mes voisins faisais tellement de bruit », « le colis arrivais toujours le mardi » →
            //    faisaient, arrivait : juste après un groupe nominal sujet, un verbe à la 1re ou 2e personne de
            //    l'imparfait ou du conditionnel, dont la terminaison se prononce comme celle de la 3e : même temps,
            //    3e personne, au nombre du groupe. (Un groupe nominal n'est jamais à la 1re ou 2e personne ; entre
            //    la 3e du singulier et celle du pluriel, l'accord est vu ailleurs.)
            if (i > s0 && /(?:ais)$/.test(lower) && /^\p{Ll}/u.test(token.text)) {
                c12GroupPersonSound(i, s0);
            }

            // J. « Il a vérifié la chaudière et changer le joint », « Il a vérifier la chaudière et changer le joint »
            //    → changé : après un temps composé avec avoir, « et » ou « puis » suivi d'un infinitif en -er et de son
            //    complément : c'est le participe, sous le même auxiliaire. Le dernier verbe avant « et » doit suivre
            //    l'auxiliaire (« Il a voulu partir et changer de vie », « J'ai réussi à ouvrir la porte et sortir » :
            //    infinitifs coordonnés), et pas de complément placé avant (accord à faire).
            if (["et", "puis"].includes(text(i - 1)) && /er$/.test(lower) && /^\p{Ll}/u.test(token.text) && has(token, /:Y/) && !has(token, /:[NA]/)) {
                c12CoordinatedParticiple(i, s0);
            }

            // K. « Vous savez chanté ? », « Qu'est-ce que vous voulez mangé ? », « elle sait parlé l'anglais » →
            //    chanter, manger, parler : un participe en -é juste après vouloir, pouvoir, devoir, savoir ou falloir
            //    conjugués (des adverbes entre eux, mais pas de complément) est l'infinitif. Épargne « je veux tout
            //    rangé » (« tout » est le complément, le participe son attribut), « je me sais observé », « il vous
            //    sait fatigué » (un pronom complément avant le verbe : attribut), « il va bien habillé » (aller) et
            //    « elle semble fatiguée ».
            if (i > s0 + 1 && /(?:é|ée|és|ées)$/.test(lower) && /^\p{Ll}/u.test(token.text)) {
                c12ModalParticiple(i, s0);
            }
        });

        // Règle K (voir plus haut).
        function c12ModalParticiple(i, s0) {
            const token = tokens[i];
            const entry = !has(token, /:[NY]/) && !NOT_PARTICIPLE.has(token.lower) ? participleEntry(token) : null;
            if (!entry || !/er$/.test(lemma(entry))) {
                return;
            }
            let g = i - 1;
            while (g > s0 && C10_MODAL_ADVERBS.has(text(g)) && !["tout", "rien"].includes(text(g)) && i - g <= 2) {
                g--;
            }
            const gov = tokens[g];
            const modal = word(g) && !has(gov, /:[NA]/) && finiteReadings(gov).some((m) => ["vouloir", "pouvoir", "devoir", "savoir", "falloir"].includes(lemma(m)));
            // Le sujet juste avant le verbe (« vous voulez », « elle sait ») ; pas un pronom complément (« il vous sait »).
            const before = text(g - 1);
            const subject = SUBJECT_PERSON[before] && (!["nous", "vous"].includes(before) || g - 1 === s0 || tokens[g - 2].punct || C12CJ_HEADS.has(text(g - 2)) || C12CJ_OPENERS.has(text(g - 2)));
            if (!modal || !(subject || ["il", "on"].includes(before) || text(g - 1) === "ne" && SUBJECT_PERSON[text(g - 2)])) {
                return;
            }
            const verb = lemma(entry);
            add(token, token.end, verb, `Après « ${gov.text} », le verbe se met à l'infinitif : « ${verb} ».`, "c12_modal_infinitif");
        }

        // Règle I (voir plus haut).
        function c12GroupPersonSound(i, s0) {
            const verb = tokens[i];
            const readings = finiteReadings(verb);
            if (!readings.length || has(verb, /:[NAQYWGRDJ]/) || readings.some((m) => !/:(Iq|K)(?=[:/]|$)/.test(m) || personsIn(m).some((x) => !["1s", "2s"].includes(x)))) {
                return;
            }
            // (« C'est moi qui les leur avais… » : après « qui », et des pronoms compléments, ce n'est pas un groupe nominal.)
            const h = clauseHeadAt(i);
            // (Correctif d'intégration : « Si un jour tu partais » : « un jour » est un complément de temps, et le sujet
            // est le pronom juste avant le verbe.)
            const number = CLITICS.has(text(i - 1)) || SUBJECT_PERSON[text(i - 1)] || text(h - 1) === "qui" || isTimeComplement(tokens, h) ? null : nounGroup(h, i);
            if (!number || new Set(readings.map(lemma)).size !== 1 || new Set(readings.map(tenseIn)).size !== 1) {
                return;
            }
            const form = conj.getConj(lemma(readings[0]), `:${tenseIn(readings[0])}`, `:3${number}`);
            if (form && form !== verb.lower) {
                add(verb, verb.end, form, `Le sujet « ${tokens.slice(h, i).map((t) => t.text).join(" ").replace(/' /g, "'")} » est à la 3e personne : « ${form} ».`, "c12_groupe_temps_choisi");
            }
        }

        // Règle J (voir plus haut).
        function c12CoordinatedParticiple(i, s0) {
            const token = tokens[i];
            if (!word(i + 1) || !ALL_DETS.has(text(i + 1))) {
                return;
            }
            let x = -1;
            for (let j = i - 2; j > s0; j--) {
                const t = tokens[j];
                if ((t.punct && t.text !== ",") || (STOP_SCAN.has(t.lower) && t.lower !== "et") || finiteOnly(t)) {
                    return;
                }
                if (t.punct || (has(t, /:N/) && ALL_DETS.has(text(j - 1)))) {
                    continue;
                }
                // Un infinitif d'abord : coordonné à lui (« Jim a pu retenir sa colère et éviter », « pour perdre du temps
                // et repousser »), sauf l'infinitif en -er mis pour le participe juste après l'auxiliaire (« a vérifier »).
                if (has(t, /:Y/)) {
                    if (!/er$/.test(t.lower) || has(t, /:N/)) {
                        return;
                    }
                    x = j;
                    break;
                }
                if (isParticiple(t)) {
                    x = j;
                    break;
                }
            }
            let a = x - 1;
            while (a > s0 && C10_AUX_ADVERBS.has(text(a))) {
                a--;
            }
            const objectBefore = tokens.slice(s0, a).some((t) => ["que", "qu'"].includes(t.lower)) || ["l'", "la", "les"].includes(text(a - 1));
            if (x < 0 || !AVOIR_FORMS.has(text(a)) || objectBefore) {
                return;
            }
            const entry = morph(token).find((m) => /:Y/.test(m));
            const pp = entry && flagsOf(entry)[5] !== "e" ? conj.getConj(lemma(entry), ":Q", ":m:s") : null;
            if (pp) {
                add(token, token.end, pp, `Coordonné au temps composé (« ${tokens[a].text} ${tokens[x].text} ») : participe passé, « ${pp} ».`, "c12_participe_coordonne");
            }
        }

        // Règle H (voir plus haut).
        function c12SamePersonSound(i, s0) {
            const person = SUBJECT_PERSON[tokens[i].lower];
            // « elle » complément d'une préposition (« avec elle ») n'est pas sujet.
            if (["elle", "elles"].includes(tokens[i].lower) && i > s0 && PREPOSITIONS.has(text(i - 1))) {
                return;
            }
            let v = i + 1;
            if (["ne", "n'"].includes(text(v))) {
                v++;
            }
            while (word(v) && v < i + 5 && (C12CJ_OBJECT_CLITICS.has(text(v)) || ["se", "s'", "nous", "vous"].includes(text(v)))) {
                v++;
            }
            const verb = tokens[v];
            if (!word(v) || verb.text.includes("-") || !/^\p{Ll}/u.test(verb.text) || text(v + 1).startsWith("-")) {
                return;
            }
            const readings = finiteReadings(verb);
            if (!readings.length || has(verb, /:[NAQYWGRDJ]/) || morph(verb).some((m) => personsIn(m).includes(person))) {
                return;
            }
            const pool = readings.some((m) => /:V0/.test(m)) ? readings.filter((m) => /:V0/.test(m)) : readings;
            if (new Set(pool.map(lemma)).size !== 1 || new Set(pool.map(tenseIn)).size !== 1) {
                return;
            }
            // « Il étaient », « Ils avait » : il, ils (elle, elles) se prononcent pareil, la faute peut être sur le pronom ;
            // on laisse Grammalecte proposer les deux.
            if (["3s", "3p"].includes(person) && pool.some((m) => personsIn(m).some((x) => ["3s", "3p"].includes(x)))) {
                return;
            }
            const tense = tenseIn(pool[0]);
            // (« je » au conditionnel : « je serait là demain » est peut-être un futur, -rai et -rais se prononcent presque
            // pareil ; le classement du worker en décide.)
            const sameSound = ((tense === "Iq" || (tense === "K" && person !== "1s")) && /(?:ais|ait|aient)$/.test(verb.lower) && ["1s", "2s", "3s", "3p"].includes(person))
                || (tense === "If" && /ra$/.test(verb.lower) && person === "2s") || (tense === "If" && /ras$/.test(verb.lower) && person === "3s");
            const form = sameSound ? conj.getConj(lemma(pool[0]), `:${tense}`, `:${person}`) : null;
            if (form && form !== verb.lower) {
                add(verb, verb.end, form, `Avec « ${tokens[i].text} », même temps, autre terminaison : « ${form} ».`, "c12_personne_temps_choisi");
            }
        }

        // Règle G (voir plus haut).
        function c12Counterfactual(i, s0) {
            const token = tokens[i];
            let j = i - 1;
            while (j > s0 && ["ne", "n'", "me", "m'", "te", "t'", "le", "la", "les", "l'", "lui", "leur", "y", "en", "nous", "vous"].includes(text(j))) {
                j--;
            }
            let p = i + 1;
            while (word(p) && p < i + 4 && (["pas", "jamais", "plus", "rien", "guère", "point"].includes(text(p)) || C10_AUX_ADVERBS.has(text(p)))) {
                p++;
            }
            if (!["je", "j'"].includes(text(j)) || !isParticiple(tokens[p])) {
                return;
            }
            const end = sentenceEnd(i);
            const sentence = tokens.slice(s0, end);
            // Condition irréelle avant le verbe : « sans » + pronom ou groupe nominal, « si » + imparfait ou plus-que-parfait.
            const unreal = tokens.slice(s0, j).some((t, n) => {
                const k = s0 + n;
                if (t.lower === "sans") {
                    return ["toi", "lui", "elle", "vous", "eux", "elles", "cela", "ça"].includes(text(k + 1)) || ALL_DETS.has(text(k + 1));
                }
                if (["si", "s'"].includes(t.lower)) {
                    const v = nextFiniteVerb(tokens, k + 1);
                    return v > k && v < j && has(tokens[v], /:V[^/]*:Iq/) && !has(tokens[v], /:V[^/]*:Ip/);
                }
                return false;
            });
            // Du passé dans la phrase : « hier », « l'an dernier », un autre verbe à l'imparfait, au passé simple ou au passé composé.
            const pastWord = sentence.some((t, n) => ["hier", "avant-hier", "veille"].includes(t.lower) || (/^derni(?:er|ère)s?$/.test(t.lower) && TIME_NOUNS.has(text(s0 + n - 1))));
            const pastVerb = sentence.some((t, n) => t !== token && ((finiteOnly(t) && has(t, /:V[^/]*:(Iq|Is)/) && !has(t, /:V[^/]*:Ip/)) || (AVOIR_FORMS.has(t.lower) && /^(?:ai|as|a|avons|avez|ont|avais|avait|avions|aviez|avaient)$/.test(t.lower) && isParticiple(tokens[s0 + n + 1]))));
            const ahead = sentence.some((t) => C10_FUTURE_WORDS.has(t.lower) || C10_WEEKDAYS.has(t.lower));
            if (unreal && (pastWord || pastVerb) && !ahead) {
                const form = `${token.lower}s`;
                add(token, token.end, form, `Condition qui ne s'est pas réalisée, dans le passé : conditionnel passé, « ${form} ».`, "c12_conditionnel_passe");
            }
        }

        // Groupe nominal sujet qui va de h à e - 1 (« le devis », « les radiateurs côté nord », « la brocante de
        // l'école », « Joséphine ») : son nombre, "s" ou "p", ou null.
        function nounGroup(h, e) {
            if (h >= e) {
                return null;
            }
            if (e - h === 1 && /^\p{Lu}/u.test(tokens[h].text) && !ALL_DETS.has(text(h)) && !morph({ text: tokens[h].text.split("-")[0], punct: false }).some((m) => /:V/.test(m)) && (morph(tokens[h]).length === 0 || (has(tokens[h], /:M/) && !has(tokens[h], /:[VGW]/)))) {
                return "s";
            }
            if (!ALL_DETS.has(text(h)) || text(h) === "du") {
                return null;
            }
            const number = DET_PLUR.has(text(h)) ? "p" : DET_SING.has(text(h)) ? "s" : null;
            let k = h + 1;
            const nounAt = (n) => word(n) && /^\p{Ll}/u.test(tokens[n].text) && !finiteOnly(tokens[n]) && has(tokens[n], /:N/);
            const group = () => {
                while (k < e && word(k) && isPureAdjective(tokens[k]) && !nounAt(k)) {
                    k++;
                }
                if (k >= e || !nounAt(k)) {
                    return false;
                }
                k++;
                while (k < e && word(k) && !SUBJECT_PERSON[text(k)] && has(tokens[k], /:[AQ]/) && !has(tokens[k], /:V[^/]*:(Ip|Iq|Is|If|K)/)) {
                    k++;
                }
                return true;
            };
            if (!group()) {
                return null;
            }
            while (k < e && ["de", "d'", "du", "des"].includes(text(k))) {
                k++;
                if (["la", "l'", "le", "les", "un", "une"].includes(text(k)) && ["de", "d'"].includes(text(k - 1))) {
                    k++;
                }
                if (!group()) {
                    return null;
                }
            }
            return k === e ? number : null;
        }

        // Règle C (voir plus haut).
        function c12SharedSubject(i, s0) {
            const token = tokens[i];
            const readings = finiteReadings(token);
            // (Un verbe ou un nom, rien d'autre : « cela » est aussi le passé simple de « celer ».)
            if (!readings.length || has(token, /:[QYW]/) || token.text.includes("-") || morph(token).some((m) => !/:[VN]/.test(m))) {
                return;
            }
            // Tournures figées, sans sujet à reprendre : « n'importe où », « peu importe », « coûte que coûte », « advienne
            // que pourra », « n'en déplaise » (un subjonctif seul ne continue pas une suite de verbes à l'indicatif).
            // Et les tournures impersonnelles sans « il » de la langue parlée : « mais n'empêche », « mais faut voir »,
            // « mais va savoir », « mais vaut mieux pas ».
            const impersonal = readings.some((m) => ["falloir", "paraître", "suffire", "importer", "sembler", "agir"].includes(lemma(m)) || (lemma(m) === "empêcher" && ["n'", "ne"].includes(text(i - 1))))
                || (token.lower === "va" && text(i + 1) === "savoir") || (token.lower === "vaut" && text(i + 1) === "mieux");
            if (impersonal || ["que", "qu'"].includes(text(i + 1)) || readings.every((m) => /:Sp/.test(m) && !/:(Ip|Iq|Is|If|K)(?=[:/]|$)/.test(m))) {
                return;
            }
            let k = i - 1;
            while (k > s0 && word(k) && i - k <= 3 && (["ne", "n'"].includes(text(k)) || C12CJ_OBJECT_CLITICS.has(text(k)))) {
                k--;
            }
            // (Pas après « mais », qui oppose souvent deux sujets ou une tournure figée : « Je veux bien, mais… ».)
            if (!["et", "puis", ","].includes(text(k))) {
                return;
            }
            // « mais lui boit », « et lui est resté » : « lui » seul devant le verbe peut en être le sujet ; « jour et
            // nuit » : deux noms coordonnés.
            if ((k === i - 2 && ["lui", "elle", "eux"].includes(text(i - 1))) || (has(token, /:N/) && word(k - 1) && has(tokens[k - 1], /:N/) && !ALL_DETS.has(text(k - 2)) && k === i - 1)) {
                return;
            }
            // Le sujet en tête, et rien entre lui et ce verbe qu'une suite de verbes à sa personne.
            let subject = -1;
            const verbs = [];
            for (let j = k - 1; j >= s0; j--) {
                const t = tokens[j];
                if (t.punct) {
                    if (t.text !== ",") {
                        return;
                    }
                    continue;
                }
                if (["je", "j'", "tu"].includes(t.lower)) {
                    subject = j;
                    break;
                }
                if ((STOP_SCAN.has(t.lower) && t.lower !== "et") || SUBJECT_PERSON[t.lower] && !["nous", "vous"].includes(t.lower) || ["ce", "c'", "cela", "ça"].includes(t.lower)) {
                    return;
                }
                // Un groupe nominal qui ouvre un segment peut être un autre sujet (« Je le touchai, et la tête… me resta
                // dans les doigts »).
                // (Un déterminant suivi d'un nom de même nombre : « le signes » est un pronom et un verbe.)
                const nounNext = morph(tokens[j + 1]).some((m) => /:N/.test(m) && (DET_PLUR.has(t.lower) ? /:[pi](?=[:/]|$)/ : /:[si](?=[:/]|$)/).test(m));
                if (ALL_DETS.has(t.lower) && nounNext && [",", "et", "mais", "puis", "ou"].includes(text(j - 1)) && !isTimeComplement(tokens, j)) {
                    return;
                }
                // (Un mot qui est aussi un nom compte comme verbe, sauf après un déterminant : « je bois un café, lis le
                // journal » ; « le journal » n'en est pas un.)
                if ((finiteHere(t) || finiteReadings(t).length) && !(has(t, /:N/) && (ALL_DETS.has(text(j - 1)) || PREPOSITIONS.has(text(j - 1)) || ["d'", "au", "aux"].includes(text(j - 1))))) {
                    verbs.push(t);
                }
            }
            // « a », « est », « ont », « sont » : homophones de « à », « et », « on », « son » ; seulement en auxiliaire
            // (« je ne vous dois rien, a ma connaissance » : c'est « à »).
            let p = i + 1;
            while (word(p) && C10_AUX_ADVERBS.has(text(p)) && p < i + 3) {
                p++;
            }
            if (subject < 0 || !verbs.length || (isAux(token) && !isParticiple(tokens[p]))) {
                return;
            }
            // « Mais le diable d'enfer, je crois, n'y verrait goutte » : « je crois » est une incise, le sujet est avant ;
            // « Je le sais, fit simplement René » : après une virgule, un verbe de parole ouvre une incise.
            const groupBefore = tokens.slice(s0, subject).some((t, n) => (ALL_DETS.has(t.lower) && !isTimeComplement(tokens, s0 + n) && !PREPOSITIONS.has(text(s0 + n - 1)) && !["d'", "au", "aux"].includes(text(s0 + n - 1)))
                || (/^\p{Lu}/u.test(t.text) && (morph(t).length === 0 || has(t, /:M/)) && !SUBJECT_PERSON[t.lower]));
            // (Aussi « J'arrive, a dit Paul », « Je le savais, a répondu ma mère » : le participe d'un verbe de parole,
            // ou un sujet inversé juste après le verbe et en fin de proposition.)
            const said = isAux(token) && isParticiple(tokens[p]) ? participleEntry(tokens[p]) : null;
            const speech = readings.concat(said ? [said] : []).some((m) => C12CJ_INCISE_VERBS.has(lemma(m)) || C12CJ_SPEECH_VERBS.has(lemma(m)));
            let q = said ? p + 1 : i + 1;
            while (word(q) && isAdverb(tokens[q]) && !has(tokens[q], /:[NV]/) && q < i + 4) {
                q++;
            }
            const named = word(q) && /^\p{Lu}/u.test(tokens[q].text) && !SUBJECT_PERSON[text(q)];
            const group = word(q) && ALL_DETS.has(text(q)) && word(q + 1) && (!tokens[q + 2] || tokens[q + 2].punct);
            if (groupBefore || (text(k) === "," && (speech || named || group))) {
                return;
            }
            // Après une simple virgule, la suite peut être une autre proposition : celle qui suit une subordonnée
            // (« La prochaine fois que tu vas au marché, achète du pain »), ou un impératif (« Je suis coincé, va
            // pousser ! »).
            // (Le sujet dans une subordonnée que ferme une virgule : « Juste quand tu es occupé, quelqu'un arrive et
            // t'interrompt ».)
            // (De même un sujet dans une complétive, après le verbe principal : « Il m'a dit que j'étais pâle et m'a
            // demandé… » : « m'a demandé » continue la principale.)
            if (C12CJ_HEADS.has(text(subject - 1)) && (tokens.slice(subject, k).some((t) => t.text === ",") || tokens.slice(s0, subject - 1).some((t) => finiteHere(t)))) {
                return;
            }
            if ((text(k) === "," && (C12CJ_HEADS.has(text(subject - 1)) || has(token, /:E/))) || (has(token, /:E/) && C12CJ_HEADS.has(text(subject - 1)))) {
                return;
            }
            const person = SUBJECT_PERSON[text(subject)];
            // Avec « tu », la suite peut passer à l'impératif : « Tu as réfléchi toute la matinée, prends une pause et va
            // déjeuner ! » (un verbe d'avant qui peut être un impératif, ou une phrase exclamative).
            const exclaimed = tokens[sentenceEnd(i)]?.text === "!";
            if (person === "2s" && has(token, /:E[^/]*:2s/) && (exclaimed || has(verbs[0], /:E[^/]*:2s/))) {
                return;
            }
            const atPerson = (t) => morph(t).some((m) => /:V[^/]*:(Ip|Iq|Is|If|K|Sp)(?=[:/]|$)/.test(m) && personsIn(m).includes(person));
            if (!verbs.every(atPerson) || readings.some((m) => personsIn(m).includes(person)) || !readings.some((m) => personsIn(m).includes("3s"))) {
                return;
            }
            // Un mot qui est aussi un nom : un complément doit suivre (« et part au travail », « et branche le câble »).
            if (has(token, /:[NA]/) && !isAux(token) && !(word(i + 1) && (ALL_DETS.has(text(i + 1)) || PREPOSITIONS.has(text(i + 1)) || ["au", "aux", "chez"].includes(text(i + 1))))) {
                return;
            }
            const pool = readings.filter((m) => personsIn(m).includes("3s"));
            if (new Set(pool.map(lemma)).size !== 1) {
                return;
            }
            // (Le temps des verbes d'avant d'abord : « Je lui tendis la main et la sortit » → sortis, pas sors.)
            const tenses = new Set(pool.map(tenseIn));
            const chain = new Set(verbs.flatMap((t) => morph(t).filter((m) => personsIn(m).includes(person)).map(tenseIn)));
            const tense = C12CJ_TENSES.find((t) => tenses.has(t) && chain.has(t)) ?? C12CJ_TENSES.find((t) => tenses.has(t));
            const form = conj.getConj(lemma(pool[0]), `:${tense}`, `:${person}`);
            if (form && form !== token.lower) {
                add(token, token.end, form, `Même sujet que les verbes d'avant, « ${tokens[subject].text} » : « ${form} ».`, "c12_sujet_coordonne");
            }
        }

        // Règle D (voir plus haut).
        function c12FactIndicative(i, s0) {
            const lower = tokens[i].lower;
            // « quand bien même », « si bien que »… : « bien » suit ; « après que », « avant que » ne sont pas ici.
            if (text(i + 1) === "bien" || tokens.slice(s0, sentenceEnd(i) + 1).some((t) => t.text === "?")) {
                return;
            }
            const after = c11cjSubjectAfter(tokens, i + 1);
            if (!after || after.elided || !after.person) {
                return;
            }
            const v = tokens[after.verb];
            if (!word(after.verb) || !/^\p{Ll}/u.test(v.text) || has(v, /:[NAQY]/)) {
                return;
            }
            const sp = morph(v).filter((m) => /:V[^/]*:Sp/.test(m));
            if (!sp.length || morph(v).some((m) => /:V[^/]*:(Ip|Iq|Is|If|K)(?=[:/]|$)/.test(m)) || !sp.some((m) => personsIn(m).includes(after.person)) || new Set(sp.map(lemma)).size !== 1) {
                return;
            }
            // (Correctif d'intégration : en tête de phrase, une subordonnée a besoin d'une principale après elle ; sans
            // elle, « que » + subjonctif est un souhait, « Alors qu'il en soit ainsi ! », où « alors » est une interjection.)
            const head = ["que", "qu'"].includes(lower) ? i - 1 : i;
            if (head === s0 || (head - 1 === s0 && tokens[s0].punct)) {
                const end = sentenceEnd(i);
                // (Un verbe de la principale : conjugué ou à l'impératif, même s'il est aussi un nom, hors d'un déterminant :
                // « Alors que je traie, le chat baratte », « Pendant que tu sois là, aide-moi ».)
                const verbal = (u, k) => !u.punct && morph({ text: u.text.split("-")[0], punct: false }).some((m) => /:V[^/]*:(Ip|Iq|Is|If|K|Sp|E)(?=[:/]|$)/.test(m)) && !ALL_DETS.has(text(k - 1));
                const main = tokens.slice(after.verb + 1, end).some((t, n) => t.text === "," && tokens.slice(after.verb + 2 + n, end).some((u, m) => verbal(u, after.verb + 2 + n + m)));
                if (!main) {
                    return;
                }
            }
            const verbLemma = lemma(sp[0]);
            const present = conj.getConj(verbLemma, ":Ip", `:${after.person}`);
            const past = tokens.slice(s0, sentenceEnd(i)).some((t, n) => s0 + n !== after.verb && finiteOnly(t) && has(t, /:V[^/]*:(Iq|Is)/) && !has(t, /:V[^/]*:Ip/));
            const forms = [present, past ? conj.getConj(verbLemma, ":Iq", `:${after.person}`) : null].filter(Boolean);
            const conjunction = ["que", "qu'"].includes(lower) ? `${tokens[i - 1].text} ${tokens[i].text}` : tokens[i].text;
            if (forms.length && forms[0] !== v.lower) {
                add(v, v.end, forms, `Après « ${conjunction} », un fait : indicatif, « ${forms[0]} ».`, "c12_indicatif_conjonction");
            }
        }

        // Règle E (voir plus haut).
        function c12AvoirFinite(i, s0) {
            const token = tokens[i];
            const lower = token.lower;
            // (Correctif d'intégration : « Je n'ai hélas trouvé que ceci » : un mot qui a aussi une autre lecture que
            // verbale, interjection ou adverbe, ou que suit un participe, sépare l'auxiliaire de son participe ; ce
            // n'est pas un verbe conjugué.)
            if (morph(token).some((m) => !/:V/.test(m)) || isParticiple(tokens[i + 1])) {
                return;
            }
            if (["peut", "doit", "soit", "faut", "veut"].includes(lower) || text(i + 1) === "être" || token.text.includes("-")) {
                return;
            }
            // (« Des gens qui n'ont rien prennent… » : « rien », « tout » sont le complément d'avoir, la suite est
            // une autre proposition.)
            let a = i - 1;
            while (a > s0 && C10_AUX_ADVERBS.has(text(a)) && !["rien", "tout"].includes(text(a)) && i - a < 3) {
                a--;
            }
            const aux = text(a);
            if (!AVOIR_FORMS.has(aux) || text(a - 1) === "y") {
                return;
            }
            // Un sujet juste avant l'auxiliaire, après ses pronoms compléments : sinon l'auxiliaire est peut-être
            // l'homophone mal écrit (« Ont dirait que… » : on ; « a » : à ; « un as »).
            let sb = a - 1;
            while (sb > s0 && ["ne", "n'", "me", "m'", "te", "t'", "se", "s'", "lui", "leur", "y", "en", "nous", "vous"].includes(text(sb)) && a - sb < 4) {
                sb--;
            }
            const before = tokens[sb];
            const pronoun = !!before && !before.punct && (SUBJECT_PERSON[before.lower] || ["qui", "ça", "cela", "personne", "chacun", "chacune"].includes(before.lower)) && (sb === a - 1 || !["nous", "vous"].includes(before.lower) || !["nous", "vous"].includes(text(sb + 1)));
            const name = !!before && /^\p{Lu}/u.test(before.text) && !ALL_DETS.has(before.lower) && (morph(before).length === 0 || (has(before, /:M/) && !has(before, /:[VW]/)));
            const group = sb >= s0 && nounGroup(clauseHeadAt(sb + 1), sb + 1) !== null;
            // (Un auxiliaire qui est aussi un nom, « as », « avions » : seulement après son pronom, « Les gros avions
            // causent… ».)
            if (aux === "as" ? before?.lower !== "tu" : aux !== "a" && has(tokens[a], /:N/) ? !(pronoun && SUBJECT_PERSON[before.lower]) : !(pronoun || name || group)) {
                return;
            }
            // (« que » relatif seulement : après un nom ou un pronom ; « J'ai vu que mon vélo avait… » est une complétive.)
            const objectBefore = tokens.slice(s0, a).some((t, n) => ["que", "qu'"].includes(t.lower) && s0 + n > 0 && !has(tokens[s0 + n - 1], /:V/) && !C12CJ_QUE_CONJ.has(text(s0 + n - 1))) || ["l'", "la", "les"].includes(text(a - 1));
            // Présent ou passé simple seulement, qui sonnent comme le participe (« a reçoit », « a disparaît ») : pas
            // « ont pourrait », « a dira », où la faute est plutôt sur l'auxiliaire.
            const readings = finiteReadings(token);
            const pool = readings.some((m) => /:V0/.test(m)) ? readings.filter((m) => /:V0/.test(m)) : readings;
            if (readings.some((m) => !/:(Ip|Is)(?=[:/]|$)/.test(m)) || objectBefore || new Set(pool.map(lemma)).size !== 1 || pool.some((m) => flagsOf(m)[5] === "e" && flagsOf(m)[6] !== "a")) {
                return;
            }
            const verbLemma = lemma(pool[0]);
            const pp = conj.getConj(verbLemma, ":Q", ":m:s");
            if (pp && pp !== lower && !NOT_PARTICIPLE.has(pp) && !["être", "avoir"].includes(verbLemma)) {
                add(token, token.end, pp, `Après « ${tokens[a].text} », pas de verbe conjugué : le participe passé, « ${pp} ».`, "c12_avoir_participe");
            }
        }

        // Début de la proposition qui contient k (après une ponctuation ou un mot qui l'ouvre).
        function clauseHeadAt(k) {
            let h = k;
            while (h > 0 && !tokens[h - 1].punct && !C12CJ_HEADS.has(text(h - 1))) {
                h--;
            }
            return h;
        }

        // Règle F (voir plus haut).
        function c12VerblessInfinitive(i, s0) {
            const token = tokens[i];
            let e = i;
            while (e > s0 && word(e - 1) && i - e < 3 && (["ne", "n'"].includes(text(e - 1)) || C12CJ_OBJECT_CLITICS.has(text(e - 1)) || ["nous", "vous", "se", "s'"].includes(text(e - 1)))) {
                e--;
            }
            const h = clauseHeadAt(e);
            const opener = h === s0 ? null : tokens[h - 1];
            // En tête de phrase, seulement quand une subordonnée suit (« Les enfants jouer dans le jardin pendant que
            // nous discutions ») : pas « Le client rappeler lundi, il est absent » (une note).
            // (« si tard », « si vite » : « si » adverbe, suivi d'un adjectif ou d'un adverbe, n'ouvre pas de subordonnée.)
            const subordinateAfter = tokens.slice(i + 1, sentenceEnd(i)).some((t, n) => ["que", "qu'", "quand", "lorsque", "lorsqu'", "parce", "pendant", "tandis", "comme", "si", "s'", "où", "qui", "dont", "puisque", "puisqu'"].includes(t.lower)
                && !(t.lower === "si" && word(i + 2 + n) && (has(tokens[i + 2 + n], /:W/) || isPureAdjective(tokens[i + 2 + n])) && !SUBJECT_PERSON[text(i + 2 + n)] && !ALL_DETS.has(text(i + 2 + n))));
            const allowed = (!opener && subordinateAfter) || opener && ((opener.text === ",") || ["car", "mais"].includes(opener.lower) || (["que", "qu'"].includes(opener.lower) && ((C12CJ_FACT_BEFORE_QUE_VERBLESS.has(text(h - 2)) && !c12AdverbAfterVerb(h - 2)) || (word(h - 2) && morph(tokens[h - 2]).some((m) => /:V[^/]*:(Ip|Iq|Is|Q)/.test(m) && C11CJ_SAY.has(lemma(m)))))) || ["puisque", "puisqu'"].includes(opener.lower));
            // (« Le fait de pouvoir regarder » : le dernier mot du groupe est un infinitif qui appelle le suivant.)
            // (Un verbe qui appelle l'infinitif plus tôt dans la phrase peut le gouverner par-dessus une ellipse : « quand
            // pourra ton fils te presser sur son sein, mes yeux fixer tes yeux, ma main serrer ta main ».)
            // (Correctif d'intégration : aussi un participe ou un infinitif de ces verbes, et les verbes de mouvement qui
            // annoncent un but, « est venu comme une fée magique enchanter mon univers ».)
            const governed = tokens.slice(s0, h).some((t) => !t.punct && morph({ text: t.text.split("-")[0], punct: false }).some((m) => /:V[^/]*:(Ip|Iq|Is|If|K|Sp|Q|Y)/.test(m) && (C12CJ_INF_GOVERNORS.has(lemma(m)) || C12CJ_CAUSATIVE.has(lemma(m)) || C12CJ_MOTION.has(lemma(m)))));
            // (Correctif d'intégration : « Le voyant rentrer si tard, je le dis… » : un participe présent juste avant,
            // voyant, entendant, regardant…, gouverne l'infinitif ; la proposition a son verbe.)
            const presentParticiple = has(tokens[e - 1], /:V[^/]*:P(?=[:/]|$)/);
            const number = allowed && !governed && !presentParticiple && !has(tokens[e - 1], /:Y/) ? nounGroup(h, e) : null;
            if (!number) {
                return;
            }
            // Rien d'autre de conjugué dans la proposition ; un autre verbe conjugué ailleurs dans la phrase.
            const end = sentenceEnd(i);
            let close = i + 1;
            while (close < end && !tokens[close].punct && !STOP_SCAN.has(text(close))) {
                if (finiteHere(tokens[close])) {
                    return;
                }
                close++;
            }
            const elsewhere = tokens.slice(s0, h).concat(tokens.slice(close, end)).some((t) => finiteHere(t));
            // (Ou un complément en tête, avant la virgule : « D'après lui, l'appareil fonctionner déjà mal ».)
            const fronted = opener?.text === "," && (PREPOSITIONS.has(text(s0)) || ["d'", "au", "aux", "selon", "depuis", "hier", "aujourd'hui", "demain", "ensuite", "puis", "enfin"].includes(text(s0)) || isTimeComplement(tokens, s0)) && !tokens.slice(s0, h).some((t) => finiteHere(t));
            const entry = morph(token).find((m) => /:Y/.test(m));
            if (!(elsewhere || fronted) || !entry) {
                return;
            }
            const form = conj.getConj(lemma(entry), ":Iq", `:3${number}`);
            if (form) {
                add(token, token.end, form, `Le verbe de « ${tokens.slice(h, e).map((t) => t.text).join(" ").replace(/' /g, "'")} » manque : « ${form} ».`, "c12_infinitif_verbe");
            }
        }

        // Règle B (voir plus haut).
        function c12EzInfinitive(i, s0) {
            const token = tokens[i];
            // (« faites », « dites » sont aussi des participes, « des choses faites » : seulement après un pronom complément.)
            const participleToo = /(?:faites|dites)$/.test(token.lower) && [...C12CJ_OBJECT_CLITICS, "nous", "vous", "se", "s'"].includes(text(i - 1));
            const readings = morph(token).filter((m) => !(participleToo && /:Q/.test(m)));
            if (!readings.length || readings.some((m) => !/:V[^/]*:(Ip|E)[^/]*:2p/.test(m)) || new Set(readings.map(lemma)).size !== 1) {
                return;
            }
            const verbLemma = lemma(readings[0]);
            let k = i - 1;
            while (k > s0 && word(k) && i - k <= 4 && (C12CJ_OBJECT_CLITICS.has(text(k)) || ["nous", "vous", "se", "s'", "ne", "n'"].includes(text(k)) || C10_MODAL_ADVERBS.has(text(k)))) {
                k--;
            }
            // « Peut-être vous ne pouvez pas » : « vous » suivi de « ne » est sujet.
            if (tokens.slice(k + 1, i).some((t, n) => ["vous", "nous"].includes(t.lower) && ["ne", "n'"].includes(text(k + 2 + n)))) {
                return;
            }
            let g = k;
            let incise = false;
            if (text(g) === ",") {
                let j = g - 1;
                while (j > s0 && !tokens[j].punct) {
                    j--;
                }
                if (text(j) !== "," || j === g - 1) {
                    return;
                }
                // (Correctif d'intégration : une incise qui a son verbe doit s'ouvrir sur une conjonction, « lorsque vous
                // aurez un moment » ; sinon c'est une autre proposition : « Vous savez, vous ne recevez pas votre salaire de
                // moi, vous le recevez du client ».)
                if (tokens.slice(j + 1, g).some((t) => finiteHere(t)) && !C12CJ_HEADS.has(text(j + 1)) && !SUBORDINATE_STARTS.has(text(j + 1)) && !["lorsque", "lorsqu'", "dès", "pendant", "tant", "avant", "après"].includes(text(j + 1))) {
                    return;
                }
                g = j - 1;
                incise = true;
                while (g > s0 && C10_MODAL_ADVERBS.has(text(g))) {
                    g--;
                }
            }
            if (!word(g)) {
                return;
            }
            const gov = tokens[g];
            const head = { text: gov.text.split("-")[0], punct: false };
            const govReadings = morph(head).filter((m) => /:V[^/]*:(Ip|Iq|If|K|Sp|E|Y)(?=[:/]|$)/.test(m));
            const preposition = !incise && ["de", "d'", "à", "pour", "sans"].includes(gov.lower);
            const modal = govReadings.some((m) => C12CJ_INF_GOVERNORS.has(lemma(m))) && !morph(head).some((m) => /:[NA]/.test(m) && !/:V/.test(m));
            // (« puis » est d'abord la conjonction : « connectez-vous puis lancez la commande ».)
            if ((!preposition && !modal) || gov.lower === "puis" || (gov.text.includes("-") && morph(gov).length > 0 && !has(gov, /:V/))) {
                return;
            }
            // « Allez mangez ! » : « allez » peut être l'interjection.
            if (modal && g === s0 && /^(?:allez|allons|va|venez|viens)$/.test(head.text.toLowerCase())) {
                return;
            }
            const govSecond = govReadings.some((m) => /:2p/.test(m));
            // (« de lui vous prenez ombrage » : « lui » est ici le complément de « de », pas un pronom devant
            // l'infinitif, qui aurait l'ordre « vous lui ».)
            if (text(i - 1) === "vous" && tokens.slice(g + 1, i - 1).some((t) => ["lui", "leur", "elle", "eux", "elles"].includes(t.lower))) {
                return;
            }
            // (« vous » en tête des pronoms, « vous le recevez », est peut-être le sujet : mêmes garde-fous.)
            const vousFirst = tokens.slice(k + 1, i).find((t) => !["ne", "n'"].includes(t.lower))?.lower === "vous";
            if (text(i - 1) === "vous" || vousFirst) {
                const complement = word(i + 1) && (ALL_DETS.has(text(i + 1)) || PREPOSITIONS.has(text(i + 1)) || /^\p{Lu}/u.test(tokens[i + 1].text));
                if (govSecond || C12CJ_CLAUSE_VERBS.has(token.lower) || !complement) {
                    return;
                }
            }
            // « Si vous voulez venez demain » : sans autre proposition après, « venez » est l'impératif.
            if (modal && govSecond && SUBORDINATE_STARTS.has(text(s0)) && !tokens.slice(i + 1, sentenceEnd(i)).some((t) => t.text === ",")) {
                return;
            }
            // Règle plus ancienne et plus faible sur ce mot (« de commencez » → commencer, qui cède à Grammalecte) :
            // remplacée.
            const older = results.findIndex((r) => r.start === token.start && r.end === token.end && /_prep_infinitif$/.test(r.rule) && r.suggestions[0]?.toLowerCase() === verbLemma);
            if (older >= 0) {
                results.splice(older, 1);
            }
            const where = preposition ? `« ${gov.text} »` : `« ${gov.text} »${incise ? ", même séparé par une incise," : ""}`;
            add(token, token.end, verbLemma, `Après ${where} le verbe se met à l'infinitif : « ${verbLemma} ».`, "c12_ez_infinitif");
        }

        // « maintenant », « alors », « depuis » juste après un verbe sont des adverbes (« Imaginons maintenant que vous
        // soyez… », « il a dit alors que… ») : le « que » qui suit n'en fait pas une conjonction.
        function c12AdverbAfterVerb(k) {
            return ["maintenant", "alors", "depuis", "aussitôt", "sitôt"].includes(text(k)) && word(k - 1) && morph(tokens[k - 1]).some((m) => /:V/.test(m)) && !ALL_DETS.has(text(k - 2));
        }

        // Règle A (voir plus haut).
        function c12NousVous(i, s0) {
            const token = tokens[i];
            const person = token.lower === "nous" ? "1p" : "2p";
            const prev = tokens[i - 1];
            let kind = null;
            if (i === s0) {
                // Ligne qui commence en minuscule : la suite d'un texte coupé, le sujet est avant.
                kind = i === 0 && /^\p{Ll}/u.test(token.text) ? null : "start";
            } else if (prev.punct) {
                kind = [",", ":", "(", "—", "–"].includes(prev.text) ? "comma" : /^[«"“]$/.test(prev.text) ? "start" : null;
            } else if (C12CJ_OPENERS.has(prev.lower)) {
                kind = "opener";
            } else if (C12CJ_COORD.has(prev.lower) && i - 1 > s0) {
                // (« Et vous fasse de vous un éloge » : en tête de phrase, la conjonction reprend une phrase d'avant, dont
                // le sujet peut être celui du verbe.)
                kind = "coord";
            } else if (isAdverb(prev) && !has(prev, /:[NVAQ]/) && (i - 1 === s0 || tokens[i - 2].punct)) {
                kind = "comma";  // « Demain nous partirons »
            }
            // « Que vous en semble ? » : « que » interrogatif en tête de phrase. « Nous » avec une majuscule au
            // milieu d'une phrase : poésie ou citation.
            if (!kind || (prev?.lower === "que" && i - 1 === s0) || (i > s0 && /^\p{Lu}/u.test(token.text) && !/^[«"“]$/.test(prev.text))) {
                return;
            }
            // Comparaison (correctif d'intégration) : « Les gens comme vous ne devraient pas », « Quelqu'un comme vous
            // peut », « Personne d'autre que vous ne sait » : « comme » après un nom ou un pronom, « que » après autre,
            // plus, moins, aussi… comparent ; le sujet est avant. « comme » ne garde son sens de conjonction qu'en tête
            // de proposition ou après un verbe (« comme vous le savez », « faites comme vous voulez »).
            const twoBefore = tokens[i - 2];
            const comparison = (prev?.lower === "comme" && !!twoBefore && !twoBefore.punct && !has(twoBefore, /:V/) && !C12CJ_HEADS.has(twoBefore.lower) && !C12CJ_COORD.has(twoBefore.lower))
                || (prev?.lower === "que" && tokens.slice(Math.max(s0, i - 5), i - 1).some((t) => C12CJ_COMPARATIVES.has(t.lower)));
            if (comparison) {
                return;
            }
            // (Correctif d'intégration : « Toi qui, suscitant en nous le pouvoir créateur, nous met… » : un « qui » sujet
            // dont le verbe n'est pas encore venu, même par-delà une incise, fait de « nous » ou « vous » son complément.)
            const qui = tokens.slice(s0, i).map((t) => t.lower).lastIndexOf("qui");
            if (qui >= 0 && !tokens.slice(s0 + qui + 1, i).some((t) => finiteHere(t))) {
                return;
            }
            // « que » relatif (après un nom, « ce », un pronom), « où », « dont », « comme » : le sujet peut
            // suivre le verbe. Après un verbe ou une conjonction (« je confirme que », « dès que »), non.
            const before = tokens[i - 2];
            // (Un nom après son déterminant n'est pas un verbe : « la liste que nous ont envoyée… ».)
            const nounBefore = !!before && has(before, /:N/) && (ALL_DETS.has(text(i - 3)) || (word(i - 3) && has(tokens[i - 3], /:A/) && ALL_DETS.has(text(i - 4))));
            const completive = prev?.lower === "que" && !!before && !before.punct && !nounBefore && (has(before, /:V/) || C12CJ_QUE_CONJ.has(before.lower) || (has(before, /:A/) && !has(before, /:N/)));
            const relative = ["où", "dont", "comme"].includes(prev?.lower) || (prev?.lower === "que" && !completive);
            // Apposition : « Nous, les parents d'élèves, demandent… ».
            let start = i + 1;
            if (text(start) === "," && kind === "start") {
                let close = start + 1;
                while (close < i + 12 && word(close) && !finiteHere(tokens[close])) {
                    close++;
                }
                if (text(close) !== "," || close === start + 1 || !(ALL_DETS.has(text(start + 1)) || (has(tokens[start + 1], /:N/) && /^\p{Ll}/u.test(tokens[start + 1].text)))) {
                    return;
                }
                start = close + 1;
            }
            let v = start;
            if (["ne", "n'"].includes(text(v))) {
                v++;
            }
            while (word(v) && v < start + 4 && (C12CJ_OBJECT_CLITICS.has(text(v)) || (["nous", "vous"].includes(text(v)) && text(v) !== token.lower))) {
                v++;
            }
            const verb = tokens[v];
            if (!word(v) || verb.text.includes("-") || !/^\p{Ll}/u.test(verb.text) || text(v + 1).startsWith("-")) {
                return;
            }
            const readings = finiteReadings(verb);
            if (!readings.length || has(verb, /:[NAQYWGRDJ]/) || morph(verb).some((m) => m.includes(`:${person}`))) {
                return;
            }
            // « Vous les ont rendues ? » : « vous » devant « le », « la », « les » et un verbe au pluriel est complément,
            // le sujet « ils » sous-entendu.
            if (tokens.slice(start, v).some((t) => ["le", "la", "les", "l'"].includes(t.lower)) && readings.some((m) => personsIn(m).includes("3p"))) {
                return;
            }
            // Une seule lecture : celle d'« être » ou d'« avoir » d'abord (« étaient » est aussi « étayer »).
            const pool = readings.some((m) => /:V0/.test(m)) ? readings.filter((m) => /:V0/.test(m)) : readings;
            const lemmas = new Set(pool.map(lemma));
            if (lemmas.size !== 1) {
                return;
            }
            const verbLemma = [...lemmas][0];
            // Avoir employé seul (« vous avait le même souci ») : « vous » ne peut pas en être le complément.
            let after = v + 1;
            while (word(after) && after < v + 3 && isAdverb(tokens[after]) && !has(tokens[after], /:[NVAQ]/)) {
                after++;
            }
            const avoirAlone = verbLemma === "avoir" && !isParticiple(tokens[after]) && text(after) !== "été";
            if (kind === "comma" || kind === "coord") {
                // Un verbe avant, à la même personne, peut avoir le même sujet (« Il entre, nous salue ») ; un sujet
                // sans verbe encore peut être celui de la suite (« Le médecin, après examen, vous prescrira »).
                const own = new Set(readings.flatMap(personsIn));
                // (Seuls les verbes d'une subordonnée en tête, avant sa virgule, sont mis à part : « Quand notre repas fut
                // terminé, les Mégalocéphales nous poussèrent… et nous conduisirent » garde « poussèrent ».)
                const leading = SUBORDINATE_STARTS.has(text(s0)) && tokens.slice(s0, i).filter((t) => t.text === ",").length === 1;
                const leadingEnd = leading ? tokens.findIndex((t, n) => n >= s0 && t.text === ",") : -1;
                let anyVerb = false;
                let segment = s0;
                let pending = false;
                let shared = false;
                for (let j = s0; j < i; j++) {
                    const t = tokens[j];
                    if (t.punct) {
                        segment = t.text === "," ? j + 1 : segment;
                        continue;
                    }
                    const opensSegment = j === segment || C12CJ_COORD.has(text(j - 1));
                    if (opensSegment && !isTimeComplement(tokens, j) && (ALL_DETS.has(t.lower) || C12CJ_SUBJECT_WORDS.has(t.lower) || (/^\p{Lu}/u.test(t.text) && j > s0 && (morph(t).length === 0 || has(t, /:M/))) || (j === s0 && /^\p{Lu}/u.test(t.text) && has(t, /:M/) && !has(t, /:[NVW]/)))) {
                        pending = true;
                    }
                    // (« Les jardins de la villa, vaste et sombre, nous effrayaient » : adjectif d'une incise, pas un verbe.)
                    if (has(t, /:A/) && segment > s0 && opensSegment) {
                        continue;
                    }
                    // (Aussi un verbe qui est un nom ailleurs, hors d'un déterminant : « le temps qui brise vos épaules et
                    // vous penche ».)
                    if (finiteHere(t) || (finiteReadings(t).length && !(has(t, /:N/) && (ALL_DETS.has(text(j - 1)) || PREPOSITIONS.has(text(j - 1)) || ["d'", "au", "aux"].includes(text(j - 1)))))) {
                        pending = false;
                        anyVerb ||= j > leadingEnd;
                        shared ||= j > leadingEnd && finiteReadings(t).concat(isAux(t) ? morph(t) : []).some((m) => personsIn(m).some((x) => own.has(x)));
                    }
                }
                if (pending || (shared && !avoirAlone)) {
                    return;
                }
                // Après « et », « mais », « ou » : avec un verbe avant, « nous » ou « vous » est le plus souvent le
                // complément du verbe coordonné, qui a le même sujet (correctif d'intégration).
                if (kind === "coord" && anyVerb) {
                    return;
                }
            }
            // Sujet inversé : un groupe nominal juste après le verbe (ou après son participe), quand le verbe n'a
            // pas d'objet à attendre là (relative, verbe sans complément direct, temps composé).
            let a = v + 1;
            while (word(a) && a < v + 5 && (isParticiple(tokens[a]) || (isAdverb(tokens[a]) && !has(tokens[a], /:[NV]/)) || text(a) === "été")) {
                a++;
            }
            const nounAfter = word(a) && (ALL_DETS.has(text(a)) || QUANTITY_DETS.has(text(a)) || /^\d/.test(tokens[a].text) || (/^\p{Lu}/u.test(tokens[a].text) && !SUBJECT_PERSON[text(a)]));
            // (Au temps composé, c'est le participe qui dit si un complément direct est attendu : « vous avait reçu un
            // message » ; au passif, non : « Vous ont été envoyés les documents ».)
            const participle = tokens.slice(v + 1, a).find((t) => isParticiple(t));
            const passive = tokens.slice(v + 1, a).some((t) => t.lower === "été") || (participle && verbLemma === "être");
            const transitive = participle ? !passive && !!participleEntry(participle) && flagsOf(participleEntry(participle))[1] === "t" : verbLemma === "avoir" || pool.some((m) => flagsOf(m)[1] === "t");
            if (nounAfter && (relative || !transitive || !transitive || C12CJ_INCISE_VERBS.has(verbLemma) || C12CJ_INVERSION_ADVERBS.has(prev?.lower))) {
                return;
            }
            if (word(v + 1) && has(tokens[v + 1], /:Y/) && C12CJ_CAUSATIVE.has(verbLemma)) {
                return;
            }
            // Temps : celui du verbe écrit (au subjonctif si la proposition l'appelle).
            const tenses = new Set(pool.map(tenseIn));
            const tense = tenses.has("Sp") && subjunctiveAt(tokens, v) ? "Sp" : C12CJ_TENSES.find((t) => tenses.has(t));
            const same = conj.getConj(verbLemma, `:${tense}`, `:${person}`);
            if (!same) {
                return;
            }
            let forms = [same];
            if (person === "2p" && /(?:ais|ait)$/.test(verb.lower) && ["Iq", "K"].includes(tense)) {
                const alike = conj.getConj(verbLemma, tense === "Iq" ? ":Ip" : ":If", ":2p");
                const past = tokens.slice(s0, sentenceEnd(i)).some((t) => t !== verb && finiteOnly(t) && has(t, /:V[^/]*:(Iq|Is)/) && !has(t, /:V[^/]*:Ip/));
                // (L'imparfait mal entendu, sans autre passé dans la phrase : le présent seul, que le classement
                // du worker ne ramène pas derrière l'imparfait.)
                forms = tense === "K" || past ? [same, alike] : [alike];
            }
            forms = [...new Set(forms.filter(Boolean))].filter((f) => f !== verb.lower);
            if (!forms.length) {
                return;
            }
            // Règle plus ancienne sur ce mot (« vous étaient » → « étayez ») : remplacée.
            const older = results.findIndex((r) => r.start === verb.start && r.end === verb.end && /_(nous|vous)_verbe$/.test(r.rule));
            if (older >= 0 && results[older].suggestions.map((s) => s.toLowerCase()).join("|") !== forms.join("|")) {
                results.splice(older, 1);
            }
            const label = person === "1p" ? "1re" : "2e";
            add(verb, verb.end, forms, `« ${token.text} » est le sujet : ${label} personne du pluriel, « ${forms[0]} ».`, "c12_nous_vous_sujet");
        }
    }

    // Retire une alerte plus ancienne d'Aria sur ce mot, qu'une règle de la campagne 11 contredit
    // (« et » → « est » devant deux infinitifs coordonnés, « à » → « a » après un verbe qui appelle « à »).
    function c11cjDrop(token, rule) {
        const n = outils.currentResults.findIndex((r) => r.start === token.start && r.end === token.end && rule.test(r.rule));
        if (n >= 0) {
            outils.currentResults.splice(n, 1);
        }
    }

    // Sujet d'une proposition qui commence en k (après « que ») : pronom (« qu'il »), « c' » (« que c'est »),
    // groupe nominal (« que la commune », « que cette retraite »), prénom. Renvoie l'indice du verbe (après
    // « ne » et les pronoms compléments), la personne, et si le sujet est « c' » élidé.
    function c11cjSubjectAfter(tokens, k) {
        const t = tokens[k];
        if (!t || t.punct) {
            return null;
        }
        let person = null;
        let v = k + 1;
        let elided = false;
        if (SUBJECT_PERSON[t.lower]) {
            person = SUBJECT_PERSON[t.lower];
        } else if (t.lower === "c'" || (t.lower === "ce" && tokens[k + 1] && !has(tokens[k + 1], /:N/))) {
            person = "3s";
            elided = t.lower === "c'";
        } else if (["ça", "cela", "personne", "chacun", "chacune", "rien"].includes(t.lower)) {
            person = "3s";
        } else if (ALL_DETS.has(t.lower) && t.lower !== "du") {
            let end = k + 1;
            while (end < k + 4 && tokens[end] && !tokens[end].punct && !has(tokens[end], /:N/)) {
                end++;
            }
            if (!tokens[end] || tokens[end].punct || simpleNounPhrase(tokens, end + 1, null) !== k) {
                return null;
            }
            v = end + 1;
            if (tokens[v] && !tokens[v].punct && isPureAdjective(tokens[v])) {
                v++;
            }
            person = DET_PLUR.has(t.lower) ? "3p" : DET_SING.has(t.lower) ? "3s" : null;
        } else if (/^\p{Lu}/u.test(t.text) && has(t, /:M/)) {
            person = "3s";
        } else {
            return null;
        }
        while (tokens[v] && CLITICS.has(tokens[v].lower) && v < k + 7) {
            v++;
        }
        return person && tokens[v] ? { verb: v, person, elided } : null;
    }

    // --- Campagne 13 (24/12/2026) : conjugaison — un seul outil retrouve le sujet d'un verbe, où qu'il soit
    // avant lui, et les règles s'en servent toutes : la personne d'un verbe écrit à la 1re ou à la 2e
    // personne du singulier sans « je » ni « tu », l'impératif et le « vous » écrits en -é ou en -er, le
    // subjonctif, le participe seul à la place du verbe. Le worker s'en sert aussi pour classer ses suggestions.
    // Mots qui bornent une proposition : son sujet vient juste après.
    const C13_OPENERS = new Set(["que", "qu'", "qui", "dont", "où", "si", "s'", "quand", "lorsque", "lorsqu'", "puisque", "puisqu'", "quoique", "quoiqu'", "comme", "car", "mais", "puis", "donc", "or", "alors", "sinon"]);
    const C13_RELATIVES = new Set(["que", "qu'", "qui", "dont", "où"]);
    const C13_COORD = new Set(["et", "ou", "ni"]);
    const C13_OBJECTS = new Set(["me", "m'", "te", "t'", "se", "s'", "le", "la", "les", "l'", "lui", "leur", "y", "en"]);
    const C13_PRONOUNS_3S = new Set(["ça", "cela", "ceci", "ce", "c'", "celui-ci", "celui-là", "celle-ci", "celle-là", "chacun", "chacune", "quiconque", "personne", "rien", "tout", "aucun", "aucune", "quelqu'un", "lequel", "laquelle"]);
    const C13_PRONOUNS_3P = new Set(["ceux-ci", "ceux-là", "celles-ci", "celles-là", "certains", "certaines", "plusieurs", "beaucoup", "lesquels", "lesquelles", "tous", "toutes"]);
    const C13_PREPOSITIONS = new Set([...PREPOSITIONS, "à", "auprès", "près", "lors", "jusqu'", "via", "outre", "travers", "sauf", "hormis", "excepté", "des"]);
    const C13_LINKS = new Set(["pourtant", "puis", "donc", "ensuite", "alors", "cependant", "enfin", "néanmoins", "toutefois", "sinon", "désormais", "aussitôt"]);
    const C13_NUMBERS = new Set(["deux", "trois", "quatre", "cinq", "six", "sept", "huit", "neuf", "dix", "onze", "douze", "treize", "quinze", "vingt", "trente", "quarante", "cinquante", "soixante", "cent", "mille"]);
    // Noms de quantité : le verbe suit eux ou leur complément (« la plupart des gens », « une dizaine de cas »).
    const C13_QUANTITIES = new Set(["plupart", "majorité", "minorité", "moitié", "totalité", "nombre", "foule", "tas", "multitude", "dizaine", "douzaine", "quinzaine", "vingtaine", "trentaine", "cinquantaine", "centaine", "millier", "quantité", "partie", "poignée", "infinité", "masse", "série", "ensemble", "tiers", "quart", "reste", "million", "milliers", "centaines", "dizaines", "bande", "groupe", "troupe"]);

    const c13Finite = (t) => morph(t).filter((m) => /:V[^/]*:(Ip|Iq|Is|If|K|Sp|Sq)(?=[:/]|$)/.test(m));
    const c13FiniteOnly = (t) => !!t && !t.punct && (BE_FORMS.has(t.lower) || AVOIR_FORMS.has(t.lower) || (c13Finite(t).length > 0 && !has(t, /:[NAQGRWDYJ]/)));
    const c13Persons = (entry) => [...entry.matchAll(/:([123][sp])/g)].map((m) => m[1]);
    const c13Stop = (tokens, k) => tokens[k].punct && /^[.!?;:…]$/.test(tokens[k].text) && (k + 1 >= tokens.length || tokens[k + 1].start > tokens[k].end);
    const c13SentenceStart = (tokens, k) => {
        let s = k;
        while (s > 0 && !c13Stop(tokens, s - 1)) {
            s--;
        }
        return s;
    };

    // Groupe nominal qui finit en e - 1 et ouvre sa proposition : on remonte ses mots (compléments du nom,
    // adjectifs, relatives entières) jusqu'à une ponctuation, un mot qui ouvre une proposition ou un verbe
    // conjugué. Son noyau est le premier déterminant (ou nom propre) qu'aucune préposition ne précède : « dans
    // le désert la température », « la cabane qu'on avait construite l'été dernier ». Rend { number: "s", "p"
    // ou null (incertain), head, start } ou null.
    function c13Group(tokens, e, s0) {
        const last = tokens[e - 1];
        if (!last || last.punct || ALL_DETS.has(last.lower) || C13_PREPOSITIONS.has(last.lower) || ["de", "d'"].includes(last.lower)) {
            return null;  // « dans ces lignes » : le mot qui suit est un nom
        }
        let heads = [];
        let verb = false;       // un verbe conjugué traversé, qui doit appartenir à une relative
        let coordinated = false;
        let start = e;
        let opener = null;
        for (let j = e - 1; j >= s0; j--) {
            const t = tokens[j];
            const before = tokens[j - 1];
            if (t.punct) {
                opener = t;
                break;
            }
            if (C13_OPENERS.has(t.lower)) {
                const antecedent = !!before && !before.punct && (has(before, /:[NAM]/) || morph(before).length === 0 || ["celui", "celle", "ceux", "celles", "ce"].includes(before.lower));
                if (verb && C13_RELATIVES.has(t.lower) && antecedent && !c13FiniteOnly(before)) {
                    heads = [];
                    verb = false;
                    continue;
                }
                opener = t;
                break;
            }
            if (C13_COORD.has(t.lower)) {
                // « le pain et le vin » : un groupe avant la conjonction, sans verbe, donne un sujet multiple.
                const group = !verb && heads.length ? c13Group(tokens, j, s0) : null;
                if (group && !group.opener?.punct) {
                    return { ...group, number: t.lower === "et" && group.number ? "p" : null, multiple: true };
                }
                if (group && !heads.some((h) => h.at === j + 1)) {
                    coordinated = true;
                    continue;  // « le dossier et ses annexes de couleur » : la conjonction est dans le groupe
                }
                opener = t;
                break;
            }
            // Pronom sujet au milieu : le groupe est le complément d'un autre verbe, ou l'on est dans une relative.
            if (SUBJECT_PERSON[t.lower] && !["nous", "vous"].includes(t.lower) && !C13_PREPOSITIONS.has(before?.lower)) {
                if (!verb) {
                    return null;
                }
                continue;
            }
            // « J'ai suivi le tutoriel et pourtant le service ne démarrent pas » : l'adverbe de liaison ouvre une proposition.
            if (C13_LINKS.has(t.lower) && heads[0]?.at === j + 1) {
                opener = t;
                break;
            }
            const afterDet = !!before && !before.punct && (ALL_DETS.has(before.lower) || C13_NUMBERS.has(before.lower) || has(before, /:A/) || C13_PREPOSITIONS.has(before.lower));
            if (c13FiniteOnly(t) || (c13Finite(t).length && !afterDet && !has(t, /:[AQ]/) && !has(before, /:N/))) {
                if (verb && !(BE_FORMS.has(t.lower) || AVOIR_FORMS.has(t.lower))) {
                    return null;  // deux verbes : phrase trop chargée
                }
                verb = true;
                heads = [];
                continue;
            }
            start = j;
            const next = tokens[j + 1];
            const det = (ALL_DETS.has(t.lower) && t.lower !== "du") || C13_NUMBERS.has(t.lower) || ["aucun", "aucune"].includes(t.lower);
            if (det) {
                const governed = !!before && !before.punct && (C13_PREPOSITIONS.has(before.lower) || before.lower === "de" || before.lower === "d'");
                const inner = !!before && !before.punct && (ALL_DETS.has(before.lower) || C13_NUMBERS.has(before.lower) || ["tout", "tous", "toute", "toutes"].includes(before.lower));
                // « des » après un nom : complément (« la porte des voisins »).
                const complement = t.lower === "des" && !!before && !before.punct && (has(before, /:[NA]/) || morph(before).length === 0);
                // Un petit mot inconnu juste avant (« J'ai lu qeu la bibliothèque organisais ») : une conjonction mal écrite.
                if (!governed && before && !before.punct && /^\p{Ll}{2,4}$/u.test(before.text) && morph(before).length === 0) {
                    heads = heads.filter((h) => h.at !== j + 1);
                    heads.unshift({ at: j, number: DET_PLUR.has(t.lower) ? "p" : "s", time: false });
                    opener = before;
                    break;
                }
                if (governed || complement || (t.lower === "l'" && next?.lower === "on")) {
                    if (inner || governed) {
                        heads = heads.filter((h) => h.at !== j + 1);
                    }
                    continue;
                }
                const quantity = !!next && C13_QUANTITIES.has(next.lower) && ["de", "d'", "des", "du"].includes(tokens[j + 2]?.lower);
                const number = quantity ? null : DET_PLUR.has(t.lower) || C13_NUMBERS.has(t.lower) ? "p" : "s";
                heads = heads.filter((h) => h.at !== j + 1);
                heads.unshift({ at: j, number, time: isTimeComplement(tokens, j) });
                continue;
            }
            const proper = /^\p{Lu}/u.test(t.text) && !/-(?:je|tu|ils?|elles?|on|nous|vous|ce|le|la|les|moi|toi|l[aà]|y|en)$/iu.test(t.text) && (j > s0 || has(t, /:M/) || morph(t).length === 0) && (morph(t).length === 0 || has(t, /:M/)) && !has(t, /:G/);
            if (proper && !(before && !before.punct && (C13_PREPOSITIONS.has(before.lower) || ["de", "d'"].includes(before.lower) || ALL_DETS.has(before.lower) || /^\p{Lu}/u.test(before.text) || has(before, /:N/)))) {
                heads.unshift({ at: j, number: "s", time: false });
            }
        }
        if (verb) {
            return null;
        }
        const solid = heads.filter((h) => !h.time);
        const kept = solid.length ? solid : [];
        if (!kept.length) {
            return null;
        }
        const numbers = new Set(kept.map((h) => h.number));
        return { head: kept[0].at, number: coordinated ? null : kept.length === 1 ? kept[0].number : numbers.size === 1 && kept.every((h, n) => n === 0 || h.at > kept[0].at) ? kept[0].number : null, heads: kept.length, start, opener };
    }

    // Le groupe est bien seul sujet : pas le dernier terme d'une énumération (« Jean, Paul »), ni ajouté à un autre
    // (« mon père ainsi que ma mère viennent », « Léa comme Hugo »).
    function c13Clean(tokens, group, s0) {
        const o = group.opener;
        if (!o) {
            return true;
        }
        const k = tokens.indexOf(o);
        if (["que", "qu'"].includes(o.lower)) {
            return !["ainsi", "même", "bien", "autant"].includes(tokens[k - 1]?.lower);
        }
        if (o.lower === "comme" || C13_COORD.has(o.lower)) {
            return false;
        }
        return o.text !== "," || isTimeComplement(tokens, s0) || tokens.slice(s0, k).some((t) => /^\p{Ll}/u.test(t.text) && c13FiniteOnly(t)) || C13_PREPOSITIONS.has(tokens[s0].lower) || isAdverb(tokens[s0]);
    }

    // « Pierre et Aurélie », « l'ONU, l'OMS et l'UNESCO » : un groupe ajouté par « et » à un autre, sans verbe avant lui,
    // est au pluriel ; après « ou », « ni », le nombre reste incertain.
    function c13Number(tokens, group, s0) {
        const o = group.opener;
        if (!o || o.punct || !C13_COORD.has(o.lower) || tokens.slice(s0, tokens.indexOf(o)).some((t) => c13FiniteOnly(t))) {
            return group.number ?? "";
        }
        // (« Deux points de suture, et le réveillon continue » : après une virgule, « et » ouvre une proposition.)
        const k = tokens.indexOf(o);
        return k === s0 || tokens[k - 1].punct ? group.number ?? "" : o.lower === "et" ? "p" : "";
    }

    // Sujet du verbe tokens[v] : { person: "1s"…"3p", ou "3" quand le nombre est incertain, by } où by dit
    // comment il a été trouvé (pronom, groupe, relative, incise, coordination), ou null.
    function c13Subject(tokens, v, depth = 0) {
        const s0 = c13SentenceStart(tokens, v);
        let k = v - 1;
        while (k >= s0 && !tokens[k].punct && (["ne", "n'"].includes(tokens[k].lower) || C13_OBJECTS.has(tokens[k].lower))) {
            k--;
        }
        const clitics = v - 1 - k;
        if (k >= s0 && ["nous", "vous"].includes(tokens[k].lower)) {
            const before = tokens[k - 1];
            const subject = k === s0 || before.punct || (C13_OPENERS.has(before.lower) && before.lower !== "qui") || C13_COORD.has(before.lower);
            if (subject) {
                return { person: SUBJECT_PERSON[tokens[k].lower], by: "pronom", at: k, clitics };
            }
            k--;
            while (k >= s0 && ["ne", "n'"].includes(tokens[k].lower)) {
                k--;
            }
        }
        if (k < s0) {
            return null;
        }
        const t = tokens[k];
        const before = tokens[k - 1];
        if (t.punct) {
            // « La notice, traduite du coréen, les rend… » : le sujet est avant l'incise.
            if (t.text !== "," || depth > 1) {
                return null;
            }
            let c = k - 1;
            while (c > s0 && !tokens[c].punct) {
                c--;
            }
            const group = c > s0 && tokens[c].text === "," && c < k - 1 ? c13Group(tokens, c, s0) : null;
            // (« Le père, et donc ses fils, refusent » : une incise qui ajoute quelqu'un.)
            const added = C13_COORD.has(tokens[c + 1]?.lower) || ["puis", "ainsi", "avec", "comme"].includes(tokens[c + 1]?.lower);
            if (group && !added && group.opener?.text !== ",") {
                return { person: `3${c13Number(tokens, group, s0)}`, by: "incise", at: group.head, clitics, open: c, clean: c13Clean(tokens, group, s0) };
            }
        }
        const governed = !!before && !before.punct && (C13_PREPOSITIONS.has(before.lower) || ["de", "d'"].includes(before.lower));
        if (SUBJECT_PERSON[t.lower]) {
            return governed && !["je", "j'", "tu", "il", "on", "ils"].includes(t.lower) ? null : { person: SUBJECT_PERSON[t.lower], by: "pronom", at: k, clitics };
        }
        if (t.lower === "qui") {
            if (!before || k - 1 < s0 || before.punct) {
                return null;
            }
            const toned = { moi: "1s", toi: "2s", nous: "1p", vous: "2p", lui: "3s", elle: "3s", eux: "3p", elles: "3p", celui: "3s", celle: "3s", ceux: "3p", celles: "3p", ce: "3s", personne: "3s", rien: "3s" }[before.lower];
            if (toned) {
                return { person: toned, by: "relative", at: k - 1, clitics };
            }
            // L'antécédent est le noyau du groupe ou son complément (« le fils de mes voisins qui ») : le nombre
            // n'est sûr que s'il n'y a pas de complément.
            const bare = simpleNounPhrase(tokens, k, null);
            const outer = bare > s0 && !tokens[bare - 1].punct ? tokens[bare - 1] : null;
            // (« un des hommes qui », « le pain et le vin qui », « avec une audace de tous les diables qui ».)
            const complemented = !!outer && (["de", "d'", "tous", "toutes"].includes(outer.lower) || C13_COORD.has(outer.lower) || (tokens[bare].lower === "des" && (has(outer, /:[NAD]/) || ALL_DETS.has(outer.lower) || C13_PRONOUNS_3S.has(outer.lower))));
            const number = bare >= 0 && !complemented ? DET_PLUR.has(tokens[bare].lower) ? "p" : DET_SING.has(tokens[bare].lower) ? "s" : "" : "";
            return has(before, /:[NAMQ]/) || morph(before).length === 0 ? { person: `3${number}`, by: "relative", at: k - 1, clitics } : null;
        }
        if (t.punct || C13_COORD.has(t.lower) || t.lower === "puis" || (t.lower === "mais" && clitics)) {
            // Verbe coordonné : le sujet du verbe d'avant dans la même proposition, s'il n'y en a pas d'autre entre eux.
            if (depth > 1) {
                return null;
            }
            for (let j = k - 1; j > s0; j--) {
                const u = tokens[j];
                if (SUBJECT_PERSON[u.lower] && !["nous", "vous"].includes(u.lower)) {
                    return null;
                }
                // (« La batterie tient ses promesses, mais les coussinets chauffe et finissent » : un autre sujet.)
                if (["mais", "car", "donc", "or"].includes(u.lower) || (u.text === "," && j < k - 2 && ALL_DETS.has(tokens[j + 1].lower) && t.text !== ",")) {
                    return null;
                }
                const nominal = has(u, /:[NA]/) && (ALL_DETS.has(tokens[j - 1].lower) || C13_PREPOSITIONS.has(tokens[j - 1].lower) || ["de", "d'"].includes(tokens[j - 1].lower) || has(tokens[j - 1], /:[NA]/));
                // (Un verbe mal écrit, inconnu du dictionnaire, compte aussi : « Les frères s'asseyèrent et attendire ».)
                const misspelled = !u.punct && !nominal && /^\p{Ll}{4,}$/u.test(u.text) && morph(u).length === 0 && /(?:e|s|t|a|ez|ons)$/.test(u.lower) && !ALL_DETS.has(tokens[j - 1].lower) && !C13_PREPOSITIONS.has(tokens[j - 1].lower);
                if (misspelled || (!u.punct && !nominal && c13Finite(u).length)) {
                    const subject = c13Subject(tokens, j, depth + 1);
                    // (Le verbe d'avant doit être à la personne de ce sujet, sauf si sa propre terminaison est fausse.)
                    return subject ? { ...subject, by: t.punct ? "suite" : "coordination", verb: j, clitics } : null;
                }
            }
            return null;
        }
        if (C13_PRONOUNS_3S.has(t.lower) && !governed && !(before && ALL_DETS.has(before.lower)) && !(t.lower === "tout" && clitics === 0 && k > s0 && !before.punct)) {
            return { person: "3s", by: "pronom", at: k, clitics };
        }
        if (C13_PRONOUNS_3P.has(t.lower) && !governed && (k === s0 || before.punct || C13_OPENERS.has(before.lower))) {
            return { person: "3p", by: "pronom", at: k, clitics };
        }
        // « deux habitent Toulouse », « dont deux habitent… ».
        if (C13_NUMBERS.has(t.lower) && (k === s0 || before.punct || C13_OPENERS.has(before.lower))) {
            return { person: "3p", by: "pronom", at: k, clitics };
        }
        const group = c13Group(tokens, k + 1, s0);
        return group ? { person: `3${c13Number(tokens, group, s0)}`, by: "groupe", at: group.head, clitics, heads: group.heads, multiple: !!group.multiple, clean: c13Clean(tokens, group, s0) } : null;
    }
    // Pour le worker : le sujet du verbe qui commence à offset dans la ligne.
    Homophones.sujetAvant = (line, offset) => {
        const tokens = Homophones.tokenize(line);
        const v = tokens.findIndex((t) => t.end > offset);
        return v > 0 ? c13Subject(tokens, v) : null;
    };

    const C13_TONED = new Set(["moi", "toi"]);
    // Mots qui montrent qu'on parle à « tu » : un verbe sans sujet peut alors être un impératif.
    const C13_SECOND = new Set(["tu", "te", "t'", "toi", "ton", "ta", "tes"]);
    // Verbes qui ouvrent une question indirecte (« savoir si », « se demander si ») : « si » y admet le conditionnel.
    const C13_ASKING = new Set(["savoir", "demander", "dire", "ignorer", "voir", "vérifier", "décider", "déterminer", "comprendre", "douter", "chercher", "deviner",
        "regarder", "préciser", "indiquer", "expliquer", "confirmer", "imaginer", "prévoir", "interroger", "hésiter", "étudier", "examiner", "évaluer", "calculer", "tester", "apprendre"]);
    const C13_POSSESSIVE_1S = new Set(["mon", "ma", "mes"]);

    function campagne13Conjugaison(tokens, push, line) {
        if (!hasConj) {
            return;
        }
        const results = outils.currentResults;
        const add = (token, fix, message, rule) => {
            const fixes = [...new Set([fix].flat().filter((f) => f && f !== token.lower))];
            if (fixes.length && !results.some((r) => r.start < token.end && token.start < r.end)) {
                push(token, token.end, fixes.map((f) => keepCase(token.text, f)), message, rule, "conjugaison");
            }
        };
        const text = (k) => tokens[k]?.lower ?? "";
        const word = (k) => !!tokens[k] && !tokens[k].punct;
        const lemma = (entry) => entry.slice(1, entry.indexOf("/"));
        const tenseIn = (entry) => /:(Ip|Iq|Is|If|K|Sp|Sq)(?=[:/]|$)/.exec(entry)?.[1] ?? null;
        const sentenceEnd = (k) => {
            let e = k;
            while (e < tokens.length && !c13Stop(tokens, e)) {
                e++;
            }
            return e;
        };

        tokens.forEach((token, i) => {
            if (token.punct || token.text.includes("-")) {
                return;
            }
            // A. « Le module de paie prends du retard », « Ton scepticisme n'y changeras rien », « Il promet toujours et
            //    ne tiens jamais », « La notice, traduite du coréen, les rends illisibles » → prend, changera, tient,
            //    rend : un verbe à la 1re ou à la 2e personne du singulier dont le sujet, retrouvé par c13Subject, est à
            //    la 3e. Même temps, personne du sujet.
            if (i > 0 && /^\p{Ll}/u.test(token.text) && /(?:s|x|ai)$/.test(token.lower)) {
                orphanPerson(i);
            }
            // H. « Le journal n'affichent rien », « l'eau de pluie s'infiltrent dessous », « dont deux habite Toulouse » →
            //    affiche, s'infiltre, habitent : le nombre, quand le sujet retrouvé est sûr (un seul groupe, sans
            //    coordination, énumération, quantité ni nom collectif).
            if (i > 0 && /^\p{Ll}/u.test(token.text) && /[et]$/.test(token.lower)) {
                wrongNumber(i);
            }
            // B. « les délais que vous demander », « c'est vous qui récolter les compliments », « si vous préféré » →
            //    demandez, récoltez, préférez : après « vous » sujet d'une subordonnée, un infinitif ou un participe en
            //    -é est la 2e personne du pluriel, qui se prononce pareil.
            if (/(?:er|é|és|ée|ées)$/.test(token.lower) && i > 1) {
                vousSound(i);
            }
            // C. « Avant que vous partiez, pensé à couper l'eau », « Raccrochés si vous préférez », « Emportés un vrai
            //    duvet » → pensez, raccrochez, emportez : un participe en -é qui ouvre sa phrase (ou suit « donc », « puis »,
            //    une subordonnée) et a un complément direct, « à » + infinitif ou « si vous », est l'impératif.
            if (/(?:é|és|ée|ées)$/.test(token.lower)) {
                imperativeSound(i);
            }
            // D. « Achètes des œufs », « Met un pansement » → achète, mets : impératif singulier en tête de phrase.
            if (/(?:es|[td])$/.test(token.lower)) {
                singularImperative(i);
            }
            // E. « Que tu le veux ou non », « Il ne faut pas que ça devient une habitude », « Quoi que tu fais », « Il vaut
            //    mieux que tu sais » → veuilles, devienne, fasses, saches : le subjonctif, là où la règle K de la campagne 10
            //    ne le voit pas.
            if (["que", "qu'"].includes(token.lower) && word(i + 1)) {
                missingSubjunctive(i);
            }
            // F. « Avec de la patience, on fini par comprendre », « Le garde accouru, mais il était trop tard », « elle
            //    vécu trente ans à Québec » → finit, accourut, vécut : un participe en -i ou -u, sans auxiliaire, là où il
            //    manque le verbe : le temps simple qui se prononce pareil.
            if (/(?:[iu]e?|ert|is)$/.test(token.lower) && i > 0) {
                bareParticiple(i);
            }
            // G. « Si le propriétaire refuserait, vous pourriez… » → refusait : pas de conditionnel après « si » de
            //    condition (la même faute après un pronom, « si vous pourriez », est vue par le worker).
            if (["si", "s'"].includes(token.lower)) {
                conditionalAfterSi(i);
            }
        });

        // Règle A. Ce qu'elle épargne :
        //  - un verbe qui peut être un impératif, quand le groupe d'avant peut être un nom qu'on interpelle (« Mon
        //    chéri prends ton manteau », « Paul, si tu veux, prends un café ») ou que la phrase s'adresse à « tu » ;
        //  - un mot qui est aussi un nom (« le service achats », « la page contacts ») : il faut un pronom
        //    complément ou « ne » avant lui, ou, après un sujet singulier, une suite que ce nom n'aurait pas ;
        //  - une forme de deux verbes (« suis » : être, suivre).
        function orphanPerson(i) {
            const token = tokens[i];
            const readings = c13Finite(token);
            if (!readings.length || has(token, /:[GWJYPM]/) || readings.some((m) => c13Persons(m).some((x) => !["1s", "2s"].includes(x))) || new Set(readings.map(lemma)).size !== 1) {
                return;
            }
            const subject = c13Subject(tokens, i);
            if (!subject || !subject.person.startsWith("3")) {
                return;
            }
            if (token.lower === "es" && subject.by === "relative") {
                return;  // « Notre Père qui es aux cieux »
            }
            const s0 = c13SentenceStart(tokens, i);
            const before = text(i - 1);
            const clitic = subject.clitics > 0 && !["le", "la", "les", "l'", "leur"].includes(before);
            if (/^\d/.test(before)) {
                return;  // « 1 à 4 lignes »
            }
            // (« où t'as la flemme » : « t' » y est « tu », élidé dans la langue parlée.)
            if (tokens.slice(Math.max(0, i - 3), i).some((t) => t.lower === "t'") && subject.by !== "pronom") {
                return;
            }
            const nominal = has(token, /:[NAQ]/);
            // (« y compris », « tout émus », « des formes plus précises ».)
            if (nominal && ["y", "tout", "toute", "tous", "toutes", "plus", "moins", "très", "trop", "assez", "aussi", "si", "peu", "bien"].includes(before)) {
                return;
            }
            // (« dix timbres toujours imprimés », « discutés et éclaircis ».)
            if (nominal && !clitic && (C13_NUMBERS.has(before) || (C13_COORD.has(before) && has(tokens[i - 2], /:[AQ][^/]*:[pi]/)))) {
                return;
            }
            // (Après « en », un mot qui est aussi un nom est ce nom : « vos dossiers en cours », « achetées en soldes ».)
            if (nominal && before === "en") {
                return;
            }
            // (« Ferme le jeu, lance son exe et choisis… », « propose-la et attends son go » : une suite
            // d'ordres. Un mot qui peut être un impératif ouvre la phrase, ou suit une ponctuation.)
            if (!clitic && has(token, /:E/) && subject.by !== "relative" && subject.by !== "pronom"
                && tokens.slice(0, i).some((t, k) => !t.punct && (k === 0 || tokens[k - 1].punct || C13_LINKS.has(text(k - 1))) && has({ text: t.text.split("-")[0], punct: false }, /:E(?=[:/])/))) {
                return;
            }
            // (Adjectif ou participe au pluriel, sans être un nom, après un singulier : il ne peut pas s'y rapporter, si la
            // subordonnée n'a pas d'autre verbe : « quand le gâteau refroidis, … ». Ailleurs, « l'anatomie explicites »,
            // « les malus subis » : un accord à faire, ou un nom invariable.)
            const subordinate = subject.by === "groupe" && subject.clean && ["quand", "lorsque", "lorsqu'", "que", "si", "dès", "comme", "puisque"].includes(text(subject.at - 1)) && (!word(i + 1) || isAdverb(tokens[i + 1]));
            const misfit = nominal && subordinate && !has(token, /:N/) && subject.person === "3s" && ["groupe", "coordination"].includes(subject.by) && !morph(token).some((m) => /:[AQ]/.test(m) && /:[si](?=[:/]|$)/.test(m)) && !has(tokens[i - 1], /:[NA][^/]*:p/);
            if (nominal && !clitic && !misfit) {
                // « La cabane tiens toujours debout », « le toit fuis un peu » : un déterminant ou un adverbe suit.
                const verbal = subject.person === "3s" && (["groupe", "coordination", "pronom"].includes(subject.by) || (subject.by === "incise" && ALL_DETS.has(text(i + 1)))) && word(i + 1) && ((ALL_DETS.has(text(i + 1)) && !["des", "du"].includes(text(i + 1))) || (isAdverb(tokens[i + 1]) && !has(tokens[i + 1], /:[NAV]/)));
                const singularNoun = morph(token).some((m) => /:[NAQ]/.test(m) && /:[si](?=[:/]|$)/.test(m)) || has(tokens[i - 1], /:[NA][^/]*:p/);
                if (!verbal || singularNoun) {
                    return;
                }
            }
            if (has(token, /:E/)) {
                const head = tokens[subject.at];
                const addressed = tokens.slice(s0, sentenceEnd(i) + 1).some((t) => C13_SECOND.has(t.lower) || t.text === "!");
                const called = subject.by === "groupe" && !subject.clitics && (C13_POSSESSIVE_1S.has(head.lower) || !ALL_DETS.has(head.lower));
                const objectClitic = subject.clitics > 0 && !["ne", "n'"].includes(before);
                if (called || (["incise", "coordination", "suite"].includes(subject.by) && !objectClitic && (addressed || subject.by === "suite" || (subject.by === "incise" && !(text(subject.open + 1) === "qui" || isParticiple(tokens[subject.open + 1])))))) {
                    return;
                }
            }
            const tense = C12CJ_TENSES.find((x) => readings.some((m) => tenseIn(m) === x));
            const numbers = subject.person.length === 2 ? [subject.person[1]] : ["s", "p"];
            // (« on essaies » : essaie, comme on l'a écrit, avant essaye.)
            const forms = numbers.map((n) => conj.getConj(lemma(readings[0]), `:${tense}`, `:3${n}`)).map((form) => (/aies$/.test(token.lower) ? form?.replace(/ay(e|ent)$/, "ai$1") : form));
            add(token, forms, `Le sujet de ce verbe est à la 3e personne : « ${forms[0]} ».`, "c13_personne_temps_choisi");
        }

        // Règle H.
        function wrongNumber(i) {
            const token = tokens[i];
            const readings = c13Finite(token);
            const plural = /nt$/.test(token.lower);
            if (!readings.length || has(token, /:[GWJYPM]/) || results.some((r) => r.start < token.end && token.start < r.end)
                || !readings.every((m) => (plural ? c13Persons(m).every((x) => x === "3p") : c13Persons(m).includes("3s")))) {
                return;
            }
            const subject = c13Subject(tokens, i);
            if (!subject || subject.person !== (plural ? "3s" : "3p") || subject.multiple || subject.clean === false) {
                return;
            }
            const nominal = has(token, /:[NAQ]/);
            const head = tokens[subject.at];
            if (plural) {
                // (« Leur enfants sont », « leur équipes trouvent » : c'est le déterminant qui est faux, pas le verbe ; « les
                // foyers ou vivent des familles » : « où ».)
                const mixed = tokens.slice(subject.at + 1, subject.at + 3).some((t) => !t.punct && has(t, /:[NA][^/]*:p/) && !morph(t).some((m) => /:[si](?=[:/]|$)/.test(m)));
                if (mixed || text(i - 1) === "ou") {
                    return;
                }
                // Le nombre se lit dans le déterminant : « un paquet de gens ont », « le quels sont », « ceux ne sachant
                // pas peuvent », « le directeur avec ses adjoints sont », « le plus souvent », « l'aveuglément persistent est » et le sujet qui suit le verbe
                // (« ce soir-là se présentèrent deux hommes ») n'en disent rien.
                const span = tokens.slice(subject.at, i);
                const quantity = ["un", "une"].includes(head.lower) && subject.by === "groupe" && span.some((t, k) => k > 1 && k < 4 && ["de", "d'"].includes(t.lower) && !DET_SING.has(span[k + 1]?.lower) && has(span[k + 1] ?? { punct: true }, /:[NA][^/]*:[pi]/));
                const odd = span.some((t) => /^(?:quel(?:le)?s|ceux|celles|plus|moins|mieux|ainsi|avec)$/.test(t.lower)) || /-l[aà]$/.test(text(subject.at + 1)) || (head.lower === "ce" && ["qui", "que", "qu'", "dont"].includes(text(subject.at + 1))) || isTimeComplement(tokens, subject.at);
                // (Un autre verbe possible entre le sujet et celui-ci, « les fichiers que le programme charge ensuite viennent » ;
                // une comparaison, « plus grands que le fils des voisins sont venus » ; « le long des quais s'élèvent ».)
                const other = span.some((t, k) => k > 1 && !t.punct && !ALL_DETS.has(span[k - 1].lower) && !["de", "d'", "à", "en"].includes(span[k - 1].lower) && c13Finite(t).some((m) => c13Persons(m).includes("3s")) && (!has(t, /:A/) || !has(t, /:N/)));
                const compared = ["que", "qu'"].includes(text(subject.at - 1)) && tokens.slice(Math.max(0, subject.at - 6), subject.at - 1).some((t) => ["plus", "moins", "aussi", "autant", "même", "mêmes", "tel", "tels", "telle", "telles", "autre", "autres"].includes(t.lower));
                // (« Les dossiers que mon collègue traite avancent » : le verbe de la relative peut aussi être un nom ou un adjectif.)
                const related = ["que", "qu'", "dont", "où"].includes(text(subject.at - 1)) && has(tokens[subject.at - 2] ?? { punct: true }, /:N[^/]*:[pi]/)
                    && span.some((t, k) => k > 1 && !t.punct && c13Finite(t).some((m) => c13Persons(m).includes("3s")));
                if (other || related || compared || ["long", "peu", "reste"].includes(text(subject.at + 1)) || (["sont", "ont"].includes(token.lower) && c13Finite(tokens[i - 1]).length)) {
                    return;
                }
                const inverted = word(i + 1) && (DET_PLUR.has(text(i + 1)) || C13_NUMBERS.has(text(i + 1))) && ["se", "s'"].includes(text(i - 1));
                const previous = tokens[subject.at - 1];
                const joined = subject.by === "groupe" && !DET_SING.has(head.lower) || (!!previous && !previous.punct && (has(previous, /:N/) || ["plus", "moins", "autant", "ainsi"].includes(text(subject.at - 2))));
                // (Une initiale ou une abréviation : « George W. Bush », « M. Dupont » coupe mal la phrase.)
                const s0 = c13SentenceStart(tokens, i);
                const abbreviated = s0 > 1 && tokens[s0 - 1].text === "." && /^(?:\p{Lu}|Mme|Mlle|Dr|Me|St|Ste)$/u.test(tokens[s0 - 2].text);
                if (quantity || odd || inverted || joined || abbreviated || (word(i + 1) && c13FiniteOnly(tokens[i + 1]))) {
                    return;
                }
                const named = tokens.slice(subject.at, subject.at + 4).some((t) => COLLECTIVE.has(t.lower) || C13_QUANTITIES.has(t.lower));
                // (Un verbe coordonné, « Elles meurent si…, et expirent » : trop de sujets possibles.)
                // Seulement « et », derrière un sujet sûr, sans autre verbe ni pronom au pluriel dans la phrase, et pas devant
                // un sujet inversé : « Elle est alto dans un chœur et répètent tous les mardis ».
                const second = subject.by === "coordination" && text(i - 1) === "et" && subject.multiple !== true && word(i + 1) && !(ALL_DETS.has(text(i + 1)) && !/:V\d__?i?t/.test(readings[0]))
                    && !tokens.slice(0, i).some((t) => !t.punct && (["ils", "elles", "ceux", "celles", "qui", "que", "qu'", "dont", "où"].includes(t.lower) || c13Finite(t).some((m) => c13Persons(m).includes("3p"))));
                if (nominal || named || !(subject.by === "groupe" ? subject.heads === 1 && subject.clean : second)) {
                    return;
                }
            } else {
                // Au pluriel, l'accord avec un groupe nominal est vu ailleurs, sauf quand son nom est mal écrit (« Les
                // stagières », inconnu du dictionnaire) ; « deux », « certains », « ceux-ci » et « qui » restent.
                const unknown = subject.by === "groupe" && subject.clean && (subject.at === 0 || tokens[subject.at - 1].punct || SUBORDINATE_STARTS.has(text(subject.at - 1))) && subject.heads === 1 && word(subject.at + 1) && morph(tokens[subject.at + 1]).length === 0 && /^\p{Ll}/u.test(tokens[subject.at + 1].text);
                // (« leurs contenu qui tranche » : le déterminant est faux ; « utilisée dans les mathématiques qui signifie » :
                // l'antécédent peut être plus haut.)
                if (subject.by === "relative") {
                    const bare = simpleNounPhrase(tokens, subject.at + 1, null);
                    if (bare > 0 && ((!tokens[bare - 1].punct && (C13_PREPOSITIONS.has(text(bare - 1)) || has(tokens[bare - 1], /:[NQ]/))) || tokens.slice(bare + 1, subject.at + 1).some((t) => has(t, /:N[^/]*:s/)))) {
                        return;
                    }
                }
                const count = subject.by === "pronom" && !["ils", "elles", "beaucoup", "tous", "toutes"].includes(head.lower);
                if (!(unknown || count || subject.by === "relative") || (nominal && subject.by !== "relative" && (!subject.clitics || ["le", "la", "les", "l'"].includes(text(i - 1))))) {
                    return;
                }
            }
            const tense = C12CJ_TENSES.find((x) => readings.some((m) => tenseIn(m) === x));
            const lemmas = new Set(readings.map(lemma));
            const form = lemmas.size === 1 ? conj.getConj([...lemmas][0], `:${tense}`, plural ? ":3s" : ":3p") : null;
            add(token, form, `Le sujet de ce verbe est au ${plural ? "singulier" : "pluriel"} : « ${form} ».`, "c13_nombre_temps_choisi");
        }

        // Un « vous » ou un verbe en -ez ailleurs dans la ligne : le texte s'adresse à « vous ».
        function speaksToVous(i) {
            return tokens.some((t, k) => k !== i && !t.punct && (["vous", "votre", "vos"].includes(t.lower) || /(?:ez|ez-\p{L}+|^faites|^dites)$/u.test(t.lower) && has({ text: t.text.split("-")[0], punct: false }, /:V[^/]*:(?:Ip|E)[^/]*:2p/)));
        }

        // Règle B. Ce qu'elle épargne : « je ne peux que vous remercier », « plutôt que vous demander » (restriction,
        // comparaison : « vous » y est complément) et « comment vous aider », « où vous garer ».
        function vousSound(i) {
            const token = tokens[i];
            const entry = morph(token).find((m) => /:V1[^/]*:[YQ]/.test(m));
            if (!entry || results.some((r) => r.start < token.end && token.start < r.end)) {
                return;
            }
            const s0 = c13SentenceStart(tokens, i);
            let k = i - 1;
            while (k > s0 && (["ne", "n'"].includes(text(k)) || C12CJ_OBJECT_CLITICS.has(text(k)))) {
                k--;
            }
            const relative = text(k) === "qui" && text(k - 1) === "vous";
            const opener = text(k - 1);
            const reflexive = text(k) === "vous" && opener === "vous";
            const at = reflexive ? k - 1 : k;
            if (!relative && !(text(at) === "vous" && at > s0 && ["que", "si", "quand", "lorsque", "puisque", "comme", "dont"].includes(text(at - 1)))) {
                return;
            }
            if (!relative && text(at - 1) === "que") {
                let h = at - 1;
                while (h > s0 && !tokens[h - 1].punct && !C13_OPENERS.has(text(h - 1))) {
                    h--;
                }
                const head = tokens.slice(h, at - 1).map((t) => t.lower);
                // (Après un nom et son déterminant, « que » est un relatif, même dans une phrase négative : « nous ne
                // pouvons pas tenir les délais que vous demander ».)
                const antecedent = has(tokens[at - 2], /:N/) && ALL_DETS.has(text(at - 3));
                if (head.some((t) => [...(antecedent ? [] : ["ne", "n'"]), "autre", "autres", "plutôt", "rien", "mieux", "moins", "plus", "sinon", "seulement", "faire", "préfère", "préférer"].includes(t)) || at - 1 === s0) {
                    return;
                }
            }
            // (Un verbe conjugué juste après : « ce que vous laisser faire coûterait » reste ; un participe après son auxiliaire
            // n'arrive pas ici, « vous » précède directement le mot.)
            const form = conj.getConj(lemma(entry), ":Ip", ":2p");
            add(token, form, `« vous » est le sujet : 2e personne du pluriel, « ${form} ».`, "c13_vous_temps_choisi");
        }

        // Règle C. Ce qu'elle épargne : le participe apposé (« Arrivé le premier, il attendit », « Publié à Paris, ce
        // livre… », « Né un lundi ») et les notes sans sujet (« Vérifié les serveurs ce matin ») : sauf au pluriel, il
        // faut que le texte s'adresse à « vous » et que la suite n'ait pas son propre sujet.
        function imperativeSound(i) {
            const token = tokens[i];
            const entry = morph(token).find((m) => /:V1[^/]*:Q/.test(m));
            if (!entry || has(token, /:[WG]/)) {
                return;
            }
            const s0 = c13SentenceStart(tokens, i);
            const previous = text(i - 1);
            // En tête de phrase, après « donc », « puis », « ensuite », ou après la virgule qui ferme une subordonnée.
            const opens = i === s0 || (["donc", "puis", "ensuite", "alors", "sinon"].includes(previous) && (i - 1 === s0 || tokens[i - 2].punct))
                || (previous === "," && (SUBORDINATE_STARTS.has(text(s0)) || ["avant", "pendant", "dès", "tant", "une"].includes(text(s0)) || (text(s0) === "pour" && tokens.slice(s0 + 1, s0 + 4).some((t) => has(t, /:Y/)))) && !tokens.slice(s0, i - 1).some((t) => t.punct));
            if (!opens) {
                return;
            }
            let k = i + 1;
            while (word(k) && k < i + 3 && (isAdverb(tokens[k]) || ["ensuite", "bien"].includes(text(k))) && !ALL_DETS.has(text(k)) && text(k) !== "si") {
                k++;
            }
            const transitive = /:V1_.t/.test(entry);
            const object = transitive && ALL_DETS.has(text(k)) && !["du", "des"].includes(text(k)) && !isTimeComplement(tokens, k) && c10DateEnd(tokens, k) <= k && !/^(?:\d|premier|première|dernier|dernière|seul|seule|plus|moins|mieux)/.test(text(k + 1));
            const toInfinitive = text(k) === "à" && word(k + 1) && [1, 2].some((n) => has(tokens[k + n], /:Y/) && (n === 1 || INF_CLITICS.has(text(k + 1))));
            const thatClause = k === i + 1 && ["que", "qu'"].includes(text(k)) && !/s$/.test(token.lower);
            const ifYou = text(k) === "si" && text(k + 1) === "vous" && tokens.slice(k + 2, k + 6).some((t) => c13Finite(t).some((m) => /:Ip[^/]*:2p/.test(m)));
            if (!object && !toInfinitive && !ifYou && !thatClause) {
                return;
            }
            // Un autre sujet après une virgule : « Nommé le mois dernier, le directeur vous recevra ».
            const end = sentenceEnd(i);
            for (let j = k; j < end; j++) {
                if (tokens[j].text === "," && tokens.slice(j + 1, end).some((t, n) => c13FiniteOnly(t) && c13Subject(tokens, j + 1 + n)?.at > j)) {
                    return;
                }
            }
            // Sans virgule, un verbe conjugué hors d'une subordonnée : ce participe est le sujet ou l'attribut.
            for (let j = k; j < end && !tokens[j].punct && !STOP_SCAN.has(text(j)); j++) {
                if (c13FiniteOnly(tokens[j])) {
                    return;
                }
            }
            const plural = /és$/.test(token.lower) && object && DET_SING.has(text(k));
            if (!plural && !speaksToVous(i)) {
                return;
            }
            // (« Envoyé le dossier à votre collègue hier », « Corrigé le lien que vous signaliez » : une note qui raconte ce
            // qui est fait. En tête de phrase, il faut un ordre avant celui-ci : « Faites revenir les oignons. Ajouté… ».)
            const ordered = tokens.slice(0, i).some((t, n) => !t.punct && (n === 0 || tokens[n - 1].punct || C13_LINKS.has(text(n - 1))) && has({ text: t.text.split("-")[0], punct: false }, /:E(?=[:/])[^/]*:2p/));
            if ((i === s0 && !plural && (object || thatClause) && !ordered) || tokens.slice(i, end).some((t) => ["hier", "avant-hier", "dernier", "dernière", "déjà", "matin"].includes(t.lower))) {
                return;
            }
            const form = conj.getConj(lemma(entry), ":E", ":2p");
            add(token, form, `Ordre ou conseil donné à « vous » : impératif, « ${form} ».`, "c13_imperatif_temps_choisi");
        }

        // Règle D. Seulement en tête de phrase, devant un complément direct, hors question (« Manges du pain ? »), sans
        // pronom sujet dans la proposition ; le verbe en -t ou -d seulement si la phrase s'adresse à « tu » par ce complément.
        function singularImperative(i) {
            const token = tokens[i];
            const s0 = c13SentenceStart(tokens, i);
            const first = i === s0 || (i === s0 + 1 && ["donc", "puis", "alors", "ensuite", "et"].includes(text(s0)));
            const next = tokens[i + 1];
            if (!first || !word(i + 1) || text(sentenceEnd(i)) === "?" || has(token, /:[GWMJQ]/)) {
                return;
            }
            const object = (ALL_DETS.has(next.lower) || C13_NUMBERS.has(next.lower)) && word(i + 2) && has(tokens[i + 2], /:[NA]/) && !isTimeComplement(tokens, i + 1);
            const readings = c13Finite(token);
            if (!object || !readings.length || new Set(readings.map(lemma)).size !== 1) {
                return;
            }
            const verb = lemma(readings[0]);
            if (/es$/.test(token.lower)) {
                const first = readings.every((m) => /:V1/.test(m) && c13Persons(m).every((x) => x === "2s"));
                // (« Marches des Alpes », « Notes de cours » : un mot qui est aussi un nom, devant « des » ou « de ».)
                if (!first || (has(token, /:[NA]/) && ["des", "du"].includes(next.lower)) || (has(token, /:A/) && !["la", "le", "l'", "ton", "ta", "tes"].includes(next.lower))) {
                    return;
                }
            } else {
                // « Met la version à jour », « Suit l'onglet que tu regardes » : aussi la 3e personne sans sujet d'une note
                // ou d'une description. Il faut un complément qui est à « tu » (« Met ton casque ») ou un ordre crié.
                const alone = readings.every((m) => /:Ip[^/]*:3s/.test(m));
                const yours = ["ton", "ta", "tes"].includes(next.lower) || text(sentenceEnd(i)) === "!";
                if (!alone || has(token, /:N/) || !yours) {
                    return;
                }
            }
            const form = conj.getConj(verb, ":E", ":2s");
            add(token, form, `Ordre ou conseil donné à « tu » : impératif, « ${form} ».`, "c13_imperatif_temps_choisi");
        }

        // Règle E.
        function missingSubjunctive(i) {
            const s0 = c13SentenceStart(tokens, i);
            const after = c11cjSubjectAfter(tokens, i + 1);
            if (!after || !after.person || after.elided || !word(after.verb)) {
                return;
            }
            const v = tokens[after.verb];
            const end = sentenceEnd(i);
            const previous = text(i - 1);
            // « Que tu le veuilles ou non », « Que ce soit utile ou pas » : « que » ouvre la phrase, « ou » en ferme le choix.
            const choice = i === s0 && tokens.slice(after.verb + 1, Math.min(end, after.verb + 7)).some((t, n) => t.lower === "ou" && (["non", "pas"].includes(text(after.verb + 2 + n)) || tokens.slice(after.verb + 2 + n, end).some((u) => u.text === ",")));
            // « Quoi que tu fasses », « où que tu ailles », « qui que tu sois ».
            const whatever = ["quoi", "où", "qui"].includes(previous) && (i - 1 === s0 || tokens[i - 2].punct || ["mais", "et", "car"].includes(text(i - 2)));
            // « Il vaut mieux que », « il se peut que », « il ne faut pas que », « je ne veux plus que ».
            let g = i - 1;
            let negated = false;
            while (g > s0 && ["pas", "plus", "jamais", "surtout", "même", "mieux", "bien", "donc"].includes(text(g))) {
                negated ||= ["pas", "plus", "jamais"].includes(text(g));
                g--;
            }
            const governor = word(g) ? morph({ text: tokens[g].text.split("-")[0], punct: false }).filter((m) => /:V[^/]*:(?:Ip|Iq|If|K|Sp|Is)/.test(m)).map(lemma) : [];
            const better = text(g + 1) === "mieux" && governor.includes("valoir");
            const maybe = g === i - 1 && governor.includes("pouvoir") && text(g - 1) === "se";
            const forbidden = negated && governor.some((l) => C10_SUBJ_VERBS.has(l)) && !ALL_DETS.has(text(g - 1));
            if (!choice && !whatever && !better && !maybe && !forbidden) {
                return;
            }
            const readings = c13Finite(v);
            if (!readings.length || (has(v, /:[AQGWY]/) && !SUBJECT_PERSON[text(after.verb - 1)]) || v.text.includes("-")) {
                return;
            }
            // Une forme qui est déjà un subjonctif, à une autre personne près (accord : autre règle), ou un passé.
            const pool = readings.some((m) => /:V0/.test(m)) ? readings.filter((m) => /:V0/.test(m)) : readings;
            if (readings.some((m) => /:S[pq]/.test(m) && c13Persons(m).includes(after.person)) || !pool.every((m) => /:(?:Ip|If|Sp)(?=[:/])/.test(m))) {
                return;
            }
            // « suis » : être, ou suivre ; être d'abord.
            const verb = lemma(pool.find((m) => /:V0/.test(m)) ?? pool[0]);
            const form = conj.getConj(verb, ":Sp", `:${after.person}`);
            add(v, form, `Ici, « ${tokens[i - 1] && !tokens[i - 1].punct ? `${tokens[i - 1].text} ` : ""}${tokens[i].text} » appelle le subjonctif : « ${form} ».`, "c13_subjonctif_temps_choisi");
        }

        // Règle F. Après un pronom sujet, ou après un groupe nominal quand sa phrase n'a aucun autre verbe avant une
        // virgule suivie de « mais », « car », « et » (« Le garde accouru sur les lieux a appelé » : participe apposé).
        function bareParticiple(i) {
            const token = tokens[i];
            const entry = participleEntry(token);
            // (« Le chat sauta, mordu le jambon et fila » : après une virgule et devant un déterminant, ni nom ni préposition.)
            const chained = text(i - 1) === "," && ALL_DETS.has(text(i + 1));
            if (!entry || (!chained && (has(token, /:[NGWY]/) || !/[iu]e?$/.test(token.lower))) || c13Finite(token).some((m) => c13Persons(m).some((x) => !chained || x[0] === "3")) || NOT_PARTICIPLE.has(token.lower)) {
                return;
            }
            const base = token.lower.replace(/e$/, "");
            const subject = c13Subject(tokens, i);
            if (!subject || !/^3[sp]$/.test(subject.person)) {
                return;
            }
            const s0 = c13SentenceStart(tokens, i);
            const pronoun = subject.by === "pronom" && ["il", "elle", "on", "ils", "elles", "ça", "cela", "celui-ci", "celle-ci"].includes(text(subject.at));
            // (« Ils on fini », « mes parents on vendu » : « on » y est « ont » mal écrit.)
            if (pronoun && !(subject.at === s0 || tokens[subject.at - 1].punct || C13_OPENERS.has(text(subject.at - 1)) || C13_COORD.has(text(subject.at - 1)))) {
                return;
            }
            // Le passé simple seulement dans un récit (un autre verbe au passé simple), ou pour un groupe nominal ; sinon le présent.
            const story = tokens.some((t, k) => k !== i && !t.punct && c13Finite(t).length > 0 && c13Finite(t).every((m) => /:Is(?=[:/])/.test(m)) && !has(t, /:[NAQY]/));
            const past = conj.getConj(lemma(entry), ":Is", `:${subject.person}`);
            const present = conj.getConj(lemma(entry), ":Ip", `:${subject.person}`);
            const alike = (form) => !!form && form.replace(/(?:t|rent)$/, "") === base;
            let form = null;
            if (pronoun || ["coordination", "suite"].includes(subject.by)) {
                // (Dans une suite de passés simples, avec son complément, le temps est sûr même si la forme sonne autrement :
                // « il s'arrêta, attendu les retardataires et repartit » : attendit.)
                form = story && (alike(past) || subject.by === "suite") ? past : alike(present) ? present : story || subject.by === "pronom" ? (alike(past) ? past : null) : null;
                // (« chaque changement appliqué par le script et relu » : le verbe d'avant doit être lui-même au passé simple.)
                const told = subject.by === "pronom" || (!!tokens[subject.verb] && c13Finite(tokens[subject.verb]).length > 0 && c13Finite(tokens[subject.verb]).every((m) => /:Is(?=[:/])/.test(m)));
                if (subject.by !== "pronom" && !(story && told)) {
                    return;
                }
                // (« Elle retrouva ses parents émue et ravie » : deux adjectifs accordés avec le sujet.)
                if (text(i - 1) === "et" && has(token, /:Q[^/]*:f/) && has(tokens[i - 2] ?? { punct: true }, /:[AQ][^/]*:f/)) {
                    return;
                }
                // (« Elle entra, suivie de ses filles, et salua », « Il prit le livre, relu cent fois, et le rangea » : un
                // participe apposé. Le verbe d'une suite a son complément direct, ou la suite s'enchaîne aussitôt par « et »,
                // ou ce verbe ne peut pas être apposé : intransitif conjugué avec « avoir », « atterri dans un buisson ».)
                if (subject.by === "suite") {
                    const next = tokens[i + 1];
                    const object = word(i + 1) && ALL_DETS.has(next.lower) && !["des", "du"].includes(next.lower) && !isTimeComplement(tokens, i + 1);
                    const intransitive = /:V\d_i[^t/]*_a/.test(entry);
                    let c = i + 1;
                    while (word(c)) {
                        c++;
                    }
                    if (!(object || intransitive || ["et", "puis"].includes(text(i + 1))) || (tokens[c]?.text === "," && ["et", "puis"].includes(text(c + 1)))) {
                        return;
                    }
                }
            } else if (subject.by === "groupe" && !subject.clitics && /:V\d_i[^t]/.test(entry)) {
                const next = tokens[i + 1];
                const closes = !!next && next.text === "," && ["mais", "car", "et", "puis"].includes(text(i + 2));
                form = closes && alike(past) ? past : null;
            }
            if (form) {
                add(token, form, `Il manque le verbe conjugué : « ${form} », pas le participe passé.`, "c13_participe_temps_choisi");
            }
        }

        // Règle G. Ce qu'elle épargne : l'interrogation indirecte (« je me demande si le propriétaire refuserait »).
        function conditionalAfterSi(i) {
            const s0 = c13SentenceStart(tokens, i);
            // « On signerait si le notaire aurait le dossier » : une principale au conditionnel, sans verbe ni nom qui
            // introduise une question (« je voudrais savoir si… », « reste à voir si… »).
            const front = tokens.slice(s0, i).filter((t) => !t.punct);
            const wished = front.some((t) => c13Finite(t).some((m) => /:K(?=[:/])/.test(m))) && !front.some((t) => t.lower === "question" || morph(t).some((m) => /:V/.test(m) && C13_ASKING.has(lemma(m))))
                && (ALL_DETS.has(text(i + 1)) || /^\p{Lu}/u.test(tokens[i + 1]?.text ?? ""));
            if (i !== s0 && !wished && !(tokens[i - 1].punct && tokens[i - 1].text === ",") && !["et", "mais", "car", "même", "que", "or"].includes(text(i - 1))) {
                return;
            }
            const end = sentenceEnd(i);
            let v = i + 1;
            while (v < end && !tokens[v].punct && !(c13Finite(tokens[v]).length && !has(tokens[v], /:[NA]/)) && !STOP_SCAN.has(text(v))) {
                v++;
            }
            const verb = tokens[v];
            const readings = v < end && !verb.punct ? c13Finite(verb) : [];
            if (!readings.length || !readings.every((m) => /:K(?=[:/])/.test(m)) || verb.text.includes("-") || SUBJECT_PERSON[text(i + 1)]) {
                return;
            }
            const subject = c13Subject(tokens, v);
            // Une principale : après une virgule (« Si…, vous pourriez »), ou avant « si ».
            const comma = tokens.findIndex((t, k) => k > v && k < end && t.text === ",");
            const verbal = (t) => (!t.punct && morph(t).length === 0 && /r(?:ais|ait|ions|iez|ier|aient)$/.test(t.lower)) || c13Finite(t).some((m) => /:(?:K|If|Ip)(?=[:/])/.test(m)) && !has(t, /:N/);
            const main = i === s0 || tokens[i - 1].punct && SUBORDINATE_STARTS.has(text(s0)) ? comma > 0 && tokens.slice(comma, end).some(verbal) : tokens.slice(s0, i).some(verbal);
            if (!subject || subject.by !== "groupe" || subject.at <= i || !main) {
                return;
            }
            const number = subject.person[1] ?? c13Persons(readings[0])[0]?.[1];
            const form = conj.getConj(lemma(readings[0]), ":Iq", `:3${number ?? "s"}`);
            add(verb, form, `Après « si » qui pose une condition, l'imparfait, pas le conditionnel : « ${form} ».`, "c13_si_temps_choisi");
        }
    }

    return { campagne10Conjugaison, campagne11Conjugaison, campagne12Conjugaison, campagne13Conjugaison };
});
