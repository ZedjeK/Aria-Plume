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
        const participleOfFinite = (t) => {
            if (!t || t.punct || has(t, /:[QNY]/) || !/^\p{Ll}/u.test(t.text)) {
                return null;
            }
            for (const entry of morph(t).filter((m) => /:V[^/]*:(Ip|Is)/.test(m))) {
                const pp = conj.getConj(lemmaOf(entry), ":Q", ":m:s");
                if (pp && !NOT_PARTICIPLE.has(pp) && (t.lower === `${pp}t` || (t.lower === `${pp}s` && !has(t, /:Q/)) || (/s$/.test(pp) && t.lower === `${pp.slice(0, -1)}t`))) {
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
                const beOk = be > 0 && (ETRE_FINITE.has(text(be)) || text(be) === "être") && !["c'", "ce", "ça", "cela"].includes(text(be - 1))
                    && flagsOf(entry)[1] === "t" && (adverbs || coordinated || (!objectAfter && !has(token, /:N/))) && !(text(i - 1) === "de" || text(i - 1) === "d'");
                let head = be - 1;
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
                const adjective = morph(token).some((m) => /:A/.test(m) && !/:V/.test(m));
                const found = (ETRE_FINITE.has(text(b)) || ["être", "été"].includes(text(b))) && !adjective ? participleOfFinite(token) : null;
                if (found) {
                    let agreement = agreementBefore(line, token.start);
                    if (!agreement && ["il", "on", "c'", "ce", "ça", "cela"].includes(text(b - 1))) {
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
                    const atPerson = person && word(k) ? morph(v).find((m) => new RegExp(`:V[^/]*:Ip[^/]*:${person}`).test(m)) : null;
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
    const C11CJ_INDICATIVE_GOVERNORS = new Set(["espérer", "penser", "croire", "affirmer", "constater", "garantir", "certifier"]);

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
                const governor = word(g) && !has(tokens[g], /:N/) && g > s0 ? morph(tokens[g]).filter((m) => /:V[^/]*:(Ip|Iq|If|K|Is)/.test(m)).map(lemma) : [];
                const sure = /^(?:sûre?s?|certaine?s?|convaincue?s?|persuadée?s?)$/.test(text(g)) && ETRE_FINITE.has(text(g - 1)) && !["ne", "n'"].includes(text(g - 2));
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
                        const hope = governor.includes("espérer") && !["bien", "mieux"].includes(text(after.verb + 1));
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
                const attribute = text(p - 1) && morph(tokens[p - 1] ?? {}).some((m) => /:V/.test(m) && ["avoir", "prendre", "choisir", "désigner", "garder", "vouloir", "donner", "passer", "tenir"].includes(lemma(m)));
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

    return { campagne10Conjugaison, campagne11Conjugaison };
});
