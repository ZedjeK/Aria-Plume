// Aria Plume — règles françaises, famille précision (fausses alertes retirées sur des phrases justes).
// Une famille par fichier : chacune s'inscrit auprès de Homophones (homophones.js) au chargement par
// fr/worker.js, reçoit les outils du module (morphologie, ensembles de mots, fonctions communes) et
// rend ses règles. Chaque règle reçoit (tokens, push, line) et s'appelle dans find(), après les règles
// de homophones.js : d'abord celles des campagnes 10 et 11 dans leur ordre d'origine, puis les autres,
// famille par famille. Une nouvelle règle de cette famille s'ajoute ici et dans l'objet rendu.
"use strict";

Homophones.famille("precision", (outils) => {
    const {
        DET_SING,
        DET_PLUR,
        PREPOSITIONS,
        BE_FORMS,
        NEGATIONS,
        SUBJECTS,
        ETRE_FINITE,
        LANGUAGE_VERBS,
        A_INFINITIVE_VERBS,
        morph,
        has,
        hasPlural,
        noun,
        lemmaOf,
        subjectAgreement,
        AVOIR_FORMS,
        infinitiveOf,
        find,
        COLORS,
        isAcronym,
        C10_PRENOMINAL,
        C10_NUMERAL,
    } = outils;

    // Campagne 11 (précision) : des remarques de Grammalecte qui se trompent dans un contexte qu'on
    // reconnaît, relevées sur des phrases justes de Tatoeba. Chaque cas pose un veto : la remarque de
    // Grammalecte sur ce passage est retirée (voir addHomophones dans worker.js). Aucune alerte ajoutée.
    // Noms de langues que le dictionnaire marque comme gentilés sans les marquer comme langues (#L).
    const C11PR_LANGUAGES = new Set(["berbère", "chaoui", "rifain", "chleuh", "kabyle", "mongol", "kirghiz", "basque", "breton", "provençal", "gascon",
        "corse", "alsacien", "luxembourgeois", "islandais", "féroïen", "bosniaque", "géorgien", "azerbaïdjanais", "indonésien", "maori", "chinois",
        "biélorusse", "hollandais", "occitan", "gallois", "écossais", "frison", "picard", "javanais", "tibétain"]);

    const C11PR_LANGUAGE_VERBS = new Set([...LANGUAGE_VERBS, "connaître", "savoir", "parler", "étudier", "apprendre", "enseigner", "causer", "entendre"]);

    // Noms qui font avec « avoir » une locution sans déterminant (« le lait a mauvais goût »).
    const C11PR_AVOIR_NOUNS = new Set(["goût", "horreur", "peur", "faim", "soif", "besoin", "envie", "honte", "mal", "raison", "tort", "hâte", "confiance",
        "conscience", "droit", "accès", "lieu", "recours", "affaire", "sommeil", "chaud", "froid", "pitié", "soin", "coutume", "tendance", "trait"]);

    // Verbes d'une question indirecte : « il m'a demandé si je pourrais venir » (conditionnel juste).
    const C11PR_ASK_VERBS = new Set(["demander", "savoir", "ignorer", "vérifier", "voir", "regarder", "deviner", "chercher", "comprendre", "dire", "tester", "réfléchir", "hésiter", "interroger", "imaginer"]);

    const C11PR_AVOIR_INVERTED = /^(?:ai-je|(?:as|avais|auras|aurais|eus)-tu|(?:a|avait|aura|aurait|eut)-t-(?:il|elle|on)|(?:avons|avions|aurons|aurions)-nous|(?:avez|aviez|aurez|auriez)-vous|(?:ont|avaient|auront|auraient|eurent)-(?:ils|elles))$/;

    const C11PR_CLEFT_PREPOSITIONS = new Set(["à", "au", "aux", "dans", "avec", "pour", "par", "sur", "sous", "chez", "vers", "contre", "entre", "depuis", "pendant", "après", "avant", "en", "grâce", "parmi", "devant", "derrière", "sans", "selon", "malgré", "dès"]);

    function campagne11Precision(tokens, push, line) {
        const vetoes = outils.currentResults.vetoes ?? [];
        const veto = (token, rule, end = token.end) => vetoes.push({ start: token.start, end, rule });
        const text = (k) => tokens[k]?.lower ?? "";
        const word = (k) => !!tokens[k] && !tokens[k].punct;
        const lemmas = (token) => morph(token).filter((m) => /:V/.test(m)).map(lemmaOf);
        const isLemma = (token, set) => !!token && lemmas(token).some((l) => set.has(l));
        const transitive = (token) => has(token, /:V\d_.t/);
        const stop = (k) => tokens[k].punct && /^[.!?;…:]$/.test(tokens[k].text);
        const sentenceStart = (k) => {
            let s = k;
            while (s > 0 && !stop(s - 1)) {
                s--;
            }
            return s;
        };
        const opening = (k) => k === 0 || (tokens[k - 1].punct && /^[.!?;…:«"“(—–-]$/.test(tokens[k - 1].text));
        const finite = (token) => has(token, /:V[^/]*:(Ip|Iq|Is|If|K|Sp)[^/]*:3[sp]/);
        const isAux = (t) => !!t && (BE_FORMS.has(t.lower) || AVOIR_FORMS.has(t.lower));
        const BEFORE_ADVERBS = new Set(["pas", "bien", "surtout", "justement", "seulement", "même", "donc", "aussi", "vraiment", "précisément", "uniquement"]);
        // Genre et nombre du sujet de la phrase (« m:s », « f:p », « ?:s »…) : le premier pronom sujet,
        // sinon le groupe nominal qui ouvre la phrase ; null si on ne le trouve pas.
        const PRONOUNS = { il: "m:s", elle: "f:s", ils: "m:p", elles: "f:p", je: "?:s", "j'": "?:s", tu: "?:s", on: "?:s" };
        const c11prSubject = (s0, i) => {
            const pronoun = tokens.slice(s0, i).find((t) => PRONOUNS[t.lower]);
            if (pronoun) {
                return PRONOUNS[pronoun.lower];
            }
            if (DET_SING.has(text(s0)) || DET_PLUR.has(text(s0))) {
                const n = word(s0 + 1) && has(tokens[s0 + 1], /:A/) && !has(tokens[s0 + 1], /:N/) ? s0 + 2 : s0 + 1;
                return noun(tokens[n], null) ? subjectAgreement(tokens, n) : null;
            }
            return null;
        };

        tokens.forEach((token, i) => {
            if (token.punct) {
                return;
            }
            const lower = token.lower;
            const prev = tokens[i - 1];
            const next = tokens[i + 1];

            // A. Nom de langue (« J'apprends le chinois », « Le berbère est une langue », « Tom et moi parlons
            //    tous deux français ») : pas un nom d'habitant à majuscule. Comme Grammalecte le fait déjà
            //    pour « le français » : après « le », « l' », « du », « en », « au », ou un verbe de langue
            //    (parler, apprendre…) tout proche. « à la provençale » : une manière, pas un habitant.
            //    Restent signalés « les chinois », « un breton », « Le brésilien a gagné la course ».
            if (/^\p{Ll}/u.test(token.text) && has(token, /#G/)) {
                const language = (has(token, /#L/) || C11PR_LANGUAGES.has(lower)) && has(token, /:[NA]:[me]:[si]/);
                const article = prev && ["le", "l'", "du", "en", "au"].includes(prev.lower);
                const verb = tokens.slice(Math.max(0, i - 4), i).some((t) => !t.punct && isLemma(t, C11PR_LANGUAGE_VERBS));
                const manner = text(i - 1) === "la" && text(i - 2) === "à";
                if ((language && (article || verb)) || manner) {
                    veto(token, /maj_gentilés/);
                }
            }

            // B. Nom propre en tête de phrase qui a l'air d'une forme verbale rare (passé simple, imparfait,
            //    subjonctif) : « Tissas a aidé Mayas », « Rima a des problèmes », « Sevrais est un brillant
            //    élève », « Ait Hemmou est une commune ». Ces formes n'ouvrent jamais une phrase sans sujet :
            //    suivies d'un verbe conjugué ou d'un autre mot à majuscule, c'est un nom.
            if (opening(i) && /^\p{Lu}\p{Ll}/u.test(token.text) && morph(token).length > 0
                && morph(token).every((m) => /:V[^/]*:(Is|Iq|K|Sq|Sp)/.test(m) && !/:(Ip|E|Y|Q|N|A|W|G)(?=[:/]|$)/.test(m))
                && next && !next.punct
                && (/^\p{Lu}\p{Ll}/u.test(next.text) || finite(next) || (["t'", "m'", "l'", "lui", "leur", "nous", "vous", "me", "te", "le", "la", "les"].includes(next.lower) && finite(tokens[i + 2])))) {
                veto(token, /^g/);
                if (next.lower === "a") {
                    veto(next, /conf_à_a|conf_a_à/);
                }
            }

            // C. Participe après un auxiliaire inversé, quand le complément direct est placé avant
            //    (« Les leur avez-vous rendues ? », « Laquelle ai-je oubliée ? », « Lesquels as-tu
            //    choisis ? ») : l'accord est juste. Un participe au masculin singulier reste examiné.
            if (C11PR_AVOIR_INVERTED.test(lower) && next && has(next, /:Q/) && !has(next, /:Q[^/]*:m:s/)) {
                const s0 = sentenceStart(i);
                let k = i - 1;
                while (k >= s0 && ["lui", "leur", "ne", "n'"].includes(text(k))) {
                    k--;
                }
                const clitic = k >= s0 && ["les", "la", "l'"].includes(text(k));
                const interrogative = ["lequel", "laquelle", "lesquels", "lesquelles"].includes(text(s0));
                if (clitic || interrogative) {
                    veto(next, /ppas_avoir_interrogatif/);
                }
            }

            // D. « Vous avez l'air fatiguée » : vous de politesse, une seule personne ; l'adjectif au
            //    singulier est juste. (Grammalecte l'admet déjà avec « être ».)
            if (lower === "air" && text(i - 1) === "l'") {
                const s0 = sentenceStart(i);
                let a = i - 2;
                while (a > s0 && (NEGATIONS.has(text(a)) || ["toujours", "vraiment", "bien", "encore", "jamais"].includes(text(a)))) {
                    a--;
                }
                const aux = tokens[a];
                const vous = aux && (/-vous$/.test(aux.lower) || tokens.slice(s0, a).some((t) => t.lower === "vous"));
                let k = i + 1;
                while (word(k) && has(tokens[k], /:W/) && !has(tokens[k], /:[AQ]/)) {
                    k++;
                }
                if (vous && aux && isLemma({ ...aux, text: aux.text.split("-")[0] }, new Set(["avoir"])) && word(k) && has(tokens[k], /:[AQ]/) && !hasPlural(tokens[k])) {
                    veto(tokens[k], /ppas_avoir_l_air/);
                }
            }

            // E. « On ne s'est pas quittés », « On ne s'est pas vues depuis longtemps » : « on » mis pour
            //    « nous » ; l'accord au pluriel (ou au féminin) est admis, comme Grammalecte le fait déjà
            //    sans la négation (« On s'est quittés »).
            if (lower === "on") {
                let k = i + 1;
                while (word(k) && (["ne", "n'", "s'", "se", "y", "en"].includes(text(k)) || NEGATIONS.has(text(k)) || ["jamais", "plus", "rien", "encore", "toujours", "bien", "vraiment", "déjà"].includes(text(k)) || ETRE_FINITE.has(text(k)))) {
                    k++;
                }
                const be = tokens.slice(i + 1, k).some((t) => ETRE_FINITE.has(t.lower));
                const negated = tokens.slice(i + 1, k).some((t) => ["ne", "n'"].includes(t.lower));
                if (be && negated && word(k) && has(tokens[k], /:Q/) && morph(tokens[k]).some((m) => /:Q/.test(m) && /:(?:[mf]:p|f:s)/.test(m))) {
                    veto(tokens[k], /ppas/);
                }
            }

            // F. « fait » suivi d'un infinitif reste invariable (« Pourquoi les a-t-elle fait sortir ? ») :
            //    pas d'accord à proposer sur « fait ».
            if (lower === "fait" && next && has(next, /:Y/)) {
                veto(token, /ppas/);
            }

            // G. « avoir » + nom sans déterminant, une locution (« Ce gâteau a goût de fromage », « Le lait a
            //    mauvais goût », « Il a horreur du tonnerre ») : pas la préposition « à » (« machine à laver »).
            if (lower === "a" && next) {
                const noun = ["mauvais", "meilleur", "bon", "très", "si", "trop", "grand", "moins", "plus"].includes(next.lower) ? tokens[i + 2] : next;
                if (noun && C11PR_AVOIR_NOUNS.has(noun.lower)) {
                    veto(token, /conf_substantif_à_substantif|conf_à_a/);
                }
            }

            // H. Mise en relief par « c'est + préposition … que » (« C'est à ses cousins qu'il a écrit »,
            //    « C'est dans l'eau que la vie a commencé », « Ce n'est pas pour tes beaux yeux que j'ai fait
            //    cela ») : « que » n'y est pas un relatif complément ; pas d'accord avec ce qui le précède.
            //    « C'est la balle que le docteur a extraite » (sans préposition) reste examiné.
            if (["que", "qu'"].includes(lower)) {
                const s0 = sentenceStart(i);
                let k = tokens.slice(s0, i).findIndex((t, n) => t.lower === "c'" || (t.lower === "ce" && ["n'", "ne"].includes(text(s0 + n + 1))));
                if (k >= 0) {
                    k += s0 + 1;
                    while (k < i && (["n'", "ne"].includes(text(k)) || ETRE_FINITE.has(text(k)) || BEFORE_ADVERBS.has(text(k)))) {
                        k++;
                    }
                    if (k < i && C11PR_CLEFT_PREPOSITIONS.has(text(k)) && !tokens.slice(k, i).some((t) => t.punct || ["qui", "que", "qu'", "dont"].includes(t.lower))) {
                        for (let q = i + 1; q < Math.min(tokens.length, i + 10) && !tokens[q].punct; q++) {
                            if (has(tokens[q], /:Q/)) {
                                veto(tokens[q], /ppas_.*COD_que/);
                            }
                        }
                        // Campagne 12 : l'adjectif du groupe mis en relief n'est pas l'attribut de « c'est »
                        // (« C'est en contrepartie financière qu'il a accepté » : pas « financier »).
                        for (let q = k + 1; q < i; q++) {
                            veto(tokens[q], /^g\w*__ppas_\w*verbe_état/);
                        }
                    }
                }
            }

            // I. « Fais attention à ce que tu écris », « Ne faites pas attention à ce qu'elle dit » : « ce que »
            //    y est le relatif (ce que tu écris = ce qui est écrit), le verbe transitif n'a pas d'autre
            //    complément ; l'indicatif est juste. « Fais attention à ce qu'il vienne » reste examiné.
            if (lower === "ce" && ["que", "qu'"].includes(text(i + 1))) {
                let k = i + 2;
                while (word(k) && (SUBJECTS.has(text(k)) || ["ne", "n'", "me", "m'", "te", "t'", "se", "s'", "lui", "leur", "nous", "vous"].includes(text(k)) || (k === i + 2 && has(tokens[k], /:M/)))) {
                    k++;
                }
                const verb = tokens[k];
                let after = k + 1;
                if (verb && isAux(verb) && has(tokens[after], /:Q/)) {
                    after++;
                }
                while (word(after) && has(tokens[after], /:W/) && !has(tokens[after], /:[NAV]/)) {
                    after++;
                }
                const head = verb && isAux(verb) ? tokens[k + 1] : verb;
                const ends = !tokens[after] || tokens[after].punct || (["ou", "et"].includes(text(after)) && has(tokens[after + 1], /:V/));
                if (verb && head && transitive(head) && ends) {
                    veto(verb, /vmode_faire_attention/);
                }
            }

            // J. « si » d'une question indirecte (« Mon père m'a demandé si je pourrais venir »,
            //    « demandez-leur s'ils aimeraient partir ») : le conditionnel y est juste. « Et si vous
            //    sèmeriez de l'orge ? » (hypothèse) reste examiné.
            if (["si", "s'"].includes(lower) && !["et", "même", "comme", "que", "qu'"].includes(text(i - 1))) {
                const s0 = sentenceStart(i);
                const asks = (t) => !t.punct && (isLemma(t, C11PR_ASK_VERBS) || isLemma({ ...t, text: t.text.split("-")[0], lower: t.lower.split("-")[0] }, C11PR_ASK_VERBS));
                const a = s0 + tokens.slice(s0, i).findLastIndex(asks);
                // Entre ce verbe et « si » : rien de conjugué, ou une autre question indirecte (« demandez-leur
                // où ils aimeraient aller, s'ils… ») ; « Je me demande ce que je ferais si j'aurais… » reste.
                const between = tokens.slice(a + 1, i);
                const plain = !between.some((t) => has(t, /:V[^/]*:(Ip|Iq|Is|If|K|Sp|Sq)/) && !has(t, /:[NAQWY]/));
                const question = ["où", "quand", "comment", "pourquoi", "combien", "quel", "quelle", "quels", "quelles"].includes(between[0]?.lower);
                if (a >= s0 && (plain || question)) {
                    for (let q = i + 1; q < Math.min(tokens.length, i + 8) && !tokens[q].punct; q++) {
                        if (has(tokens[q], /:V[^/]*:K/)) {
                            veto(tokens[q], /vmode_si_sujet/);
                        }
                    }
                }
            }

            // K. « est » que Grammalecte prend pour « et » : « n'est » (jamais « n'et »), « ce qui est »,
            //    « Mon mari est un cuisinier excellent » (adjectif qui est aussi un verbe : exceller).
            if (lower === "est" && prev) {
                const attribute = ["un", "une"].includes(text(i + 1)) && noun(tokens[i + 2], "s") && word(i + 3) && has(tokens[i + 3], /:A[^/]*:[si]/);
                if (["n'", "qui"].includes(prev.lower) || attribute) {
                    veto(token, /conf_et_est/);
                }
            }

            // L. Verbe pronominal à l'infinitif : « Pour se faire plus petit », « de se la couler douce » :
            //    pas « ce » (seul « pour ce faire », suivi d'une pause, est figé).
            if (lower === "se" && next) {
                const verb = ["la", "le", "les", "l'", "y", "en"].includes(next.lower) ? tokens[i + 2] : next;
                if (verb && has(verb, /:Y/) && word(tokens.indexOf(verb) + 1)) {
                    veto(token, /conf_ce_/);
                }
            }

            // M. « Je m'y suis plu » : participe de « se plaire », pas « plus ».
            if (lower === "plu" && prev && (ETRE_FINITE.has(prev.lower) || prev.lower === "été")
                && tokens.slice(Math.max(0, i - 4), i - 1).some((t) => ["me", "m'", "te", "t'", "se", "s'", "nous", "vous"].includes(t.lower))) {
                veto(token, /conf_plus_plu/);
            }

            // N. Infinitif sujet en tête de phrase : « Construire peut être le fruit d'un long travail » ;
            //    « peut être » y est le verbe, pas l'adverbe « peut-être ».
            if (lower === "peut" && text(i + 1) === "être" && i > 0 && has(prev, /:Y/) && !has(prev, /:[NA]/) && opening(i - 1)) {
                veto(token, /conf_peut_être/, tokens[i + 1].end);
            }

            // O. « n'importe qui qui peut faire ça » : le second « qui » n'est pas un doublon.
            if (lower === "qui" && text(i + 1) === "qui" && text(i - 1) === "importe") {
                veto(token, /^doublon$/, tokens[i + 1].end);
            }

            // P. Mot cité seul ou à deux entre guillemets (« Le pluriel de « bœuf » est « bœufs » », « le verbe
            //    d'adoration est « adorer » », « Tatoeba n'a pas de bouton "Quitter" ») : on parle du mot,
            //    pas d'un accord ni d'une conjugaison.
            if (["«", "\"", "“"].includes(prev?.text)) {
                const close = tokens.findIndex((t, n) => n > i && ["»", "\"", "”"].includes(t.text));
                if (close > i && close - i <= 2 && tokens.slice(i, close).every((t) => !t.punct)) {
                    veto(token, /^g\w*__(?:gn_|ppas_|conj_|infi_|imp_|vmode_)/, tokens[close - 1].end);
                }
            }

            // Q. Nom de fonction employé au féminin (« la professeur », « cette chef », « Mon ancienne
            //    professeur », « une bonne docteur ») : un usage admis, pas une faute d'accord.
            if (C11PR_TITLES.has(lower)) {
                let k = i - 1;
                while (k >= 0 && word(k) && has(tokens[k], /:A/) && !has(tokens[k], /:D/) && i - k <= 2) {
                    k--;
                }
                const feminine = (t) => !!t && !t.punct && morph(t).some((m) => /:[DA]/.test(m) && /:f/.test(m)) && !morph(t).some((m) => /:[DA]/.test(m) && /:m/.test(m));
                const first = tokens.slice(Math.max(0, k), i).find(feminine);
                if (first) {
                    veto(first, /^g\w*__gn_/, token.end);
                    // Et l'attribut au féminin qui s'y rapporte (« La professeur est absente ») : les règles
                    // d'accord d'Aria, qui lisent un nom masculin, ne le remettent pas au masculin.
                    const end = tokens.findIndex((t, n) => n > i && stop(n));
                    for (let n = outils.currentResults.length - 1; n >= 0; n--) {
                        const r = outils.currentResults[n];
                        const at = tokens.findIndex((t) => t.start === r.start);
                        if (/_accord_attribut(?:_sujet)?$/.test(r.rule) && at > i && (end < 0 || at < end) && has(tokens[at], /:[AQ][^/]*:f/)) {
                            outils.currentResults.splice(n, 1);
                        }
                    }
                }
            }

            // R. Adjectif d'état qui se rapporte au sujet, pas au nom qui le précède (« Il a quitté la maison
            //    complètement nu », « Le coureur a terminé la course complètement essoufflé », « Ils ont quitté
            //    le pays très jeunes », « Tu aurais l'air dix ans plus jeune ») : il s'accorde avec le sujet, en
            //    genre et en nombre. Seuls les mots qui disent l'état d'une personne (nu, seul, jeune, fatigué…),
            //    après un adverbe de degré : « Elle porte un manteau très chaude », « Il a payé leur console
            //    vieux » restent signalés.
            //    Campagne 12 : de même juste après un infinitif (« Tu ne peux pas le faire seule », « Elles peuvent le
            //    faire seules ») ; « Il veut le faire seule » reste signalé.
            if (has(token, /:[AQ]/) && C11PR_STATES.has(adjectiveLemma(token)) && (C11PR_DEGREE.has(text(i - 1)) || (word(i - 1) && has(tokens[i - 1], /:Y/)))) {
                const s0 = sentenceStart(i);
                const agreement = c11prSubject(s0, i);
                const verbBetween = tokens.slice(s0, i).some((t) => isAux(t) || (has(t, /:V[^/]*:(Ip|Iq|Is|If|K)/) && !has(t, /:[NA]/)));
                const [gender, number] = agreement ? agreement.split(":") : [];
                const forms = morph(token).filter((m) => /:[AQ]/.test(m));
                const fits = forms.some((m) => (gender === "?" || new RegExp(`:[${gender}e](?=[:/]|$)`).test(m)) && new RegExp(`:[${number}i](?=[:/]|$)`).test(m));
                if (agreement && verbBetween && fits) {
                    veto(token, /^g\w*__(?:gn_|ppas_part_présent_infinitif)/);
                }
            }

            // S. « à cinq heures précises », « un délai de 48 h ouvrées » : l'adjectif s'accorde avec « heures ».
            if (has(token, /:A[^/]*:f:p/) && ["heures", "h"].includes(text(i - 1)) && (/^\d+$/.test(text(i - 2)) || has(tokens[i - 2], /:B/))) {
                veto(token, /^g\w*__(?:gn_|ppas_)/);
            }

            // T. « a » auxiliaire devant un infinitif mis pour le participe (« Mamie a adorer les photos »,
            //    « Le prestataire nous a envoyer une facture », « Le prix a un peu augmenter ») : la faute est
            //    sur l'infinitif (adoré, envoyé), pas sur « a ». On retire la correction « à » quand « a » suit
            //    son sujet (groupe nominal en tête de proposition, prénom, pronom, « qui ») et que l'infinitif a
            //    un complément ou se passe d'en avoir un. Restent « Une chambre a louer », « La maison a vendre
            //    est belle », « J'ai une maison a vendre » (à).
            if (lower === "a") {
                let k = i - 1;
                while (k >= 0 && ["nous", "vous", "lui", "leur", "me", "m'", "te", "t'", "l'", "les", "la", "le", "y", "en", "ne", "n'"].includes(text(k))) {
                    k--;
                }
                const pronoun = k >= 0 && (["il", "elle", "on", "qui", "ça", "cela"].includes(text(k))
                    || (k > 0 && /^\p{Lu}\p{Ll}/u.test(tokens[k].text) && !tokens[k - 1].punct && !DET_SING.has(text(k - 1)) && !DET_PLUR.has(text(k - 1)) && !PREPOSITIONS.has(text(k - 1))));
                let s = k;
                while (s > 0 && word(s - 1) && !["mais", "et", "car", "donc", "puis", "que", "qu'", "si"].includes(text(s - 1))
                    && (!has(tokens[s - 1], /:V[^/]*:(Ip|Iq|Is|If|K|Sp)/) || has(tokens[s - 1], /:[NAD]/) || /^d['e]?$|^du$|^des$/.test(text(s - 1)))) {
                    s--;
                }
                // (Le mot juste avant « a » est le nom du groupe, pas un verbe : « Les candidatures sont a envoyer ».)
                const head = k >= 0 && !isAux(tokens[k]) && !(has(tokens[k], /:V[^/]*:(Ip|Iq|Is|If|K|Sp|Y|Q)/) && !has(tokens[k], /:[NA]/));
                const group = head && s <= k && (DET_SING.has(text(s)) || DET_PLUR.has(text(s)) || (s === k && /^\p{Lu}\p{Ll}/u.test(tokens[s].text)))
                    && (s === 0 || tokens[s - 1].punct || ["mais", "et", "car", "donc", "puis", "combien"].includes(text(s - 1)));
                let v = i + 1;
                if (text(v) === "un" && text(v + 1) === "peu") {
                    v += 2;
                } else if (text(v) === "d'" && text(v + 1) === "ores" && text(v + 2) === "et") {
                    v += 3;
                }
                while (word(v) && has(tokens[v], /:W/) && !has(tokens[v], /:[YNA]/)) {
                    v++;
                }
                const infinitive = word(v) && has(tokens[v], /:Y/);
                let end = v + 1;
                while (end < tokens.length && !tokens[end].punct && !["mais", "et", "car", "donc"].includes(text(end))) {
                    end++;
                }
                const finiteAfter = tokens.slice(v + 1, end).some((t) => has(t, /:V[^/]*:(Ip|Iq|Is|If|K|Sp)/) && !has(t, /:[NADY]/));
                const complement = word(v + 1) && !finiteAfter;
                const intransitive = infinitive && has(tokens[v], /:V\d_i/);
                if ((pronoun || group) && infinitive && !finiteAfter && (complement || intransitive)) {
                    veto(token, /conf_à_a|ppas_avoir|_voisin$/);
                }
            }

            // U. « une teneur en alcool élevée », « les frais de remise en état évoqués » : après « en » et un
            //    nom sans déterminant (une locution), l'adjectif s'accorde avec le nom d'avant « en ».
            //    Campagne 12 : de même après « sans », « à », « par », « pour » (« des phrases sans intérêt
            //    faciles à traduire », « des médecins sans frontières venus d'Europe », « un repas sans viande
            //    copieux »). Reste signalé l'adjectif qui ne s'accorde avec aucun nom d'avant.
            if (["en", "sans", "à", "par", "pour"].includes(text(i - 2)) && noun(tokens[i - 1], null) && has(token, /:[AQ]/)) {
                const forms = morph(token).filter((m) => /:[AQ]/.test(m));
                const agrees = (t) => morph(t).filter((m) => /:N/.test(m)).some((n) => {
                    const [, g, nb] = /:([mfe]):([spi])/.exec(n) ?? [];
                    return g && forms.some((m) => (g === "e" || new RegExp(`:[${g}e](?=[:/]|$)`).test(m)) && (nb === "i" || new RegExp(`:[${nb}i](?=[:/]|$)`).test(m)));
                });
                if (tokens.slice(Math.max(0, i - 6), i - 2).some((t) => !t.punct && agrees(t))) {
                    veto(token, /^g\w*__gn_pfx_(?:en|à_par_pour_sans)/, token.end);
                    veto(tokens[i - 1], /^g\w*__gn_pfx_(?:en|à_par_pour_sans)/, token.end);
                }
            }

            // X. Nom familier pris pour un passé simple après « préposition + la/le/les » (« j'ai fini avec la
            //    compta », « le poste de la compta ») : un nom, pas le verbe « compter ».
            if (["la", "le", "les", "l'"].includes(text(i - 1)) && PREPOSITIONS.has(text(i - 2)) && morph(token).length > 0
                && morph(token).every((m) => /:V[^/]*:(?:Is|Sq)/.test(m) && !/:(?:Ip|Iq|If|K|Sp|E|Y|Q|N|A)(?=[:/]|$)/.test(m))) {
                veto(token, /^g\w*__conf_/);
            }

            // Y. Mot à majuscule après un nom, au milieu de la phrase (« la console Utilisateurs et ordinateurs
            //    Active Directory ») : un titre ou un nom propre, pas un adjectif à accorder.
            if (/^\p{Lu}\p{Ll}/u.test(token.text) && i > 1 && !opening(i) && noun(prev, null) && !/^\p{Lu}/u.test(prev.text)) {
                veto(token, /^g\w*__gn_/);
            }

            // Z. Participe attribut après un verbe de mouvement (« Les enfants peuvent venir habillés », « vous
            //    êtes venues préparées », « il est revenu sérieusement blessé ») : pas l'infinitif. Seulement
            //    s'il porte un accord (pluriel ou féminin) ou suit un adverbe : « Je viens mangé » reste signalé.
            if (has(token, /:Q/) && (morph(token).some((m) => /:Q[^/]*:(?:f|[mfe]:p)/.test(m)) || (prev && has(prev, /:W/) && !has(prev, /:[NAV]/)))) {
                let k = i - 1;
                while (k >= 0 && word(k) && has(tokens[k], /:W/) && !has(tokens[k], /:[NAV]/)) {
                    k--;
                }
                if (k >= 0 && isLemma(tokens[k], C11PR_MOTION)) {
                    veto(token, /infi_verbes/);
                }
            }

            // AA. « le code de la route », « conformément au code de la commande publique » : la majuscule de
            //     « Code » est une convention d'imprimeur que l'usage courant ne suit pas ; pas une faute.
            if (lower === "code" && token.text === "code") {
                veto(token, /maj_code/);
            }

            // V. Prénom après un nom de parenté, suivi de son verbe (« Notre fille Philippine hésite encore ») : la
            //    majuscule est juste ; pas l'adjectif « philippine ». « L'Union Européenne pense » reste signalé.
            if (/^\p{Lu}\p{Ll}/u.test(token.text) && i > 0 && C11PR_KIN.has(text(i - 1)) && next && (finite(next) || (["ne", "n'"].includes(next.lower) && finite(tokens[i + 2])))) {
                veto(token, /maj_gentilés/);
            }
        });

        // W. Corrections d'Aria qu'on retire : « Je vous remercie… et vous prie d'agréer » (le sujet est « je ») ;
        //    « au fonds de réserve » (des fonds : « de » et un nom sans déterminant, pas « au fond de la salle »).
        for (let n = outils.currentResults.length - 1; n >= 0; n--) {
            const r = outils.currentResults[n];
            const k = tokens.findIndex((t) => t.start === r.start);
            if (k < 1) {
                continue;
            }
            const s0 = sentenceStart(k);
            const politeVous = r.rule === "aria_homophone_vous_verbe" && text(k - 1) === "vous" && ["et", ","].includes(text(k - 2))
                && tokens.slice(s0, k - 2).some((t) => ["je", "j'"].includes(t.lower)) && has(tokens[k], /:V[^/]*:1s/);
            const fund = r.rule === "aria_homophone_homophone_courant" && text(k) === "fonds" && text(k + 1) === "de" && word(k + 2)
                && !DET_SING.has(text(k + 2)) && !DET_PLUR.has(text(k + 2)) && noun(tokens[k + 2], null);
            if (politeVous || fund) {
                outils.currentResults.splice(n, 1);
                veto(tokens[k], /_homophone_|^g\w*__conf_/);  // ni le modèle de langue à sa place
            }
            // « la case qui oblige l'utilisateur à changé son mot de passe » : après obliger, penser, aider…
            // « à », « à » est juste et c'est le participe qui doit être l'infinitif (changer), pas « a changé ».
            const participle = tokens[k + 1];
            if (/^aria_homophone_a_(?:a|verbe_avoir)$/.test(r.rule) && text(k) === "à" && r.end === tokens[k].end && participle && has(participle, /:Q/) && /é(?:e|s|es)?$/.test(participle.lower)
                && tokens.slice(Math.max(s0, k - 4), k).some((t) => !t.punct && isLemma(t, A_INFINITIVE_VERBS) && !isAux(t))) {
                const infinitive = infinitiveOf(participle);
                outils.currentResults.splice(n, 1);
                veto(tokens[k], /_homophone_|^g\w*__conf_/);
                if (infinitive && /er$/.test(infinitive) && !outils.currentResults.some((x) => x.start < participle.end && participle.start < x.end)) {
                    push(participle, participle.end, infinitive, `Après « à », le verbe se met à l'infinitif : « à ${infinitive} ».`, "a_infinitif_participe", "conjugaison");
                }
            }
        }
    }

    // Campagne 12 (précision) : familles de fausses alertes relevées sur les phrases justes de Tatoeba (dixième 0),
    // puis vérifiées sur des variantes écrites à part. Comme en campagne 11, chaque cas pose un veto : la
    // remarque de Grammalecte sur ce passage est retirée ; aucune alerte n'est ajoutée.

    // Noms qui forment avec « être », « devenir », « rester » une locution sans déterminant, et restent au
    // singulier : suivis de « de » ou « à » (« Les prix sont fonction de la demande »), d'un adjectif figé
    // (« Les fautes sont chose courante ») ou seuls (« Les exemples sont légion »).
    const C12PR_BEFORE_DE = new Set(["fonction", "propriété", "source", "cause", "matière", "gage", "signe", "affaire", "preuve"]);
    const C12PR_FIXED = new Map([["chose", /^(?:courante|faite|rare|acquise|aisée|facile|commune|normale|sûre|certaine|fréquente)$/], ["monnaie", /^courante$/], ["lettre", /^morte$/]]);
    const C12PR_ALONE = new Set(["légion", "réalité"]);
    const C12PR_COPULAS = new Set(["être", "devenir", "rester", "demeurer"]);

    // Noms qu'on emploie comme épithètes invariables après un autre nom (« la relation client », « une
    // version bêta », « un cadeau surprise ») et que le dictionnaire donne aussi pour des adjectifs.
    const C12PR_EPITHETS = new Set(["client", "clients", "administrateur", "utilisateur", "bêta", "alpha", "surprise", "standard", "express", "record", "limite", "type"]);
    // Fonctions suivies du domaine, sans préposition (« le responsable formation », « le vendeur animalerie ») :
    // le dictionnaire en fait aussi des adjectifs, mais ici elles ne qualifient pas le nom qui suit. Un adjectif
    // placé devant le nom (« le pauvre femme ») reste signalé.
    const C12PR_ROLES = new Set(["responsable", "responsables", "vendeur", "vendeuse", "vendeurs", "directeur", "directrice", "chargé", "chargée", "technicien",
        "technicienne", "conseiller", "conseillère", "assistant", "assistante", "gestionnaire", "animateur", "animatrice", "coordinateur", "coordinatrice",
        "consultant", "consultante", "commercial", "commerciale", "acheteur", "acheteuse", "référent", "référente", "correspondant", "correspondante",
        "administrateur", "administratrice", "développeur", "développeuse", "formateur", "formatrice", "employé", "employée", "contrôleur", "contrôleuse",
        "opérateur", "opératrice", "superviseur", "adjoint", "adjointe", "délégué", "déléguée", "chef", "agent", "ingénieur"]);
    // Extensions et fichiers cachés que le dictionnaire connaît comme mots (« .env », « .log », « .net »).
    const C12PR_EXTENSIONS = new Set(["env", "net", "log", "conf", "doc", "ini", "bat", "com", "org", "fr", "info", "profile", "git", "sh", "md", "bak", "tmp"]);
    // Moments qui peuvent ouvrir « c'est + nom pluriel » (« Ce soir, c'est pâtes ! »).
    const C12PR_MOMENTS = new Set(["ce", "cet", "cette", "soir", "midi", "matin", "demain", "aujourd'hui", "week-end", "weekend", "semaine", "dimanche", "lundi",
        "mardi", "mercredi", "jeudi", "vendredi", "samedi", "maintenant", "ensuite", "après", "hier", "et", "alors"]);
    // Éléments d'interface suivis de leur libellé (« le bouton Valider », « le menu Fichier »).
    const C12PR_UI = new Set(["bouton", "boutons", "menu", "onglet", "lien", "option", "touche", "commande", "icône", "case", "rubrique", "fenêtre", "champ", "sur"]);
    const C12PR_COLOR_NOUNS = new Set(["couleur", "couleurs", "teinte", "teintes", "nuance", "nuances", "ton", "tons"]);

    function campagne12Precision(tokens) {
        const vetoes = outils.currentResults.vetoes ?? [];
        const veto = (token, rule, end = token.end, inside = false) => vetoes.push({ start: token.start, end, rule, inside });
        const text = (k) => tokens[k]?.lower ?? "";
        const word = (k) => !!tokens[k] && !tokens[k].punct;
        const lemmas = (token) => morph(token).filter((m) => /:V/.test(m)).map(lemmaOf);
        const isLemma = (token, set) => !!token && lemmas(token).some((l) => set.has(l));
        const adverb = (k) => word(k) && has(tokens[k], /:W/) && !has(tokens[k], /:[NAV]/);
        const opening = (k) => k === 0 || (tokens[k - 1].punct && /^[.!?;…:«"“(—–-]$/.test(tokens[k - 1].text));
        const finite = (t) => has(t, /:V[^/]*:(?:Ip|Iq|Is|If|K|Sp)/);
        const nounOnly = (t) => morph(t).length > 0 && morph(t).every((m) => /:N/.test(m) && !/:A/.test(m));
        const singularOnly = (t) => noun(t, "s") && !hasPlural(t);
        // Le déterminant s'accorde avec le nom (genre et nombre) : « le responsable », « la relation », « vos nom ».
        const DET_M = new Set(["le", "un", "ce", "cet", "mon", "ton", "son"]);
        const DET_F = new Set(["la", "une", "cette", "ma", "ta", "sa"]);
        const detAgrees = (det, t) => morph(t).filter((m) => /:N/.test(m)).some((m) => {
            const number = DET_PLUR.has(det) ? /:[pi](?=[:/]|$)/ : /:[si](?=[:/]|$)/;
            const gender = DET_M.has(det) ? /:[me](?=[:/]|$)/ : DET_F.has(det) ? /:[fe](?=[:/]|$)/ : /./;
            return number.test(m) && gender.test(m);
        });

        tokens.forEach((token, i) => {
            if (token.punct) {
                return;
            }
            const lower = token.lower;
            const prev = tokens[i - 1];
            const next = tokens[i + 1];

            // A. Locution nominale attribut, sans déterminant et au singulier (« Ces terrains sont propriété de
            //    la commune », « Ces questions sont matière à débat », « Les fautes sont chose courante », « C'est un
            //    rêve devenu réalité ») : pas d'accord avec le sujet pluriel. Seulement ces noms-là, après une forme
            //    d'être, devenir, rester ou demeurer : « Ils sont professeur de maths » reste signalé.
            const fixed = C12PR_FIXED.get(lower);
            const locution = (C12PR_BEFORE_DE.has(lower) && ["de", "d'", "du", "des", "à", "au", "aux"].includes(text(i + 1)))
                || (fixed && fixed.test(text(i + 1))) || (C12PR_ALONE.has(lower) && (!word(i + 1) || PREPOSITIONS.has(text(i + 1))));
            if (locution && prev) {
                let k = i - 1;
                while (k >= 0 && adverb(k)) {
                    k--;
                }
                const copula = k >= 0 && word(k) && (ETRE_FINITE.has(text(k)) || text(k) === "été" || isLemma(tokens[k], C12PR_COPULAS));
                // « réalité » seulement après devenir (« devenu réalité ») : « Ce sont réalité… » n'existe pas.
                if (copula && (lower !== "réalité" || isLemma(tokens[k], new Set(["devenir"])))) {
                    veto(token, /^g\w*__(?:ppas_|gn_)/, fixed ? tokens[i + 1].end : token.end);
                }
            }

            // B. Noms au singulier coordonnés après un déterminant pluriel, une chose chacun (« Indiquez vos nom,
            //    prénom et adresse », « une femme qui a les mêmes nom et prénom que moi ») : l'usage des
            //    formulaires. Tous les noms au singulier, reliés par des virgules puis « et » : « les chat et
            //    chiens » reste signalé.
            if (["les", "vos", "nos", "leurs", "mes", "tes", "ses", "ces"].includes(lower)) {
                let k = text(i + 1) === "mêmes" ? i + 2 : i + 1;
                let count = 0;
                let last = -1;
                let linked = false;
                while (word(k) && singularOnly(tokens[k])) {
                    count++;
                    last = k;
                    if (text(k + 1) === "," && word(k + 2)) {
                        k += 2;
                    } else if (text(k + 1) === "et" && word(k + 2)) {
                        linked = true;
                        k += 2;
                    } else {
                        break;
                    }
                }
                if (count >= 2 && linked && text(last - 1) === "et") {
                    veto(token, /^g\w*__gn_/, tokens[last].end);
                    // Et le pluriel du nom que proposent les règles d'Aria sur ce passage (« troisième » →
                    // troisièmes) : elles se taisaient tant que Grammalecte y signalait déjà quelque chose.
                    for (let n = outils.currentResults.length - 1; n >= 0; n--) {
                        const r = outils.currentResults[n];
                        if (r.start >= token.start && r.end <= tokens[last].end && /_pluriel_nom$/.test(r.rule)) {
                            outils.currentResults.splice(n, 1);
                        }
                    }
                }
            }

            // C. Nom épithète après un nom, sans préposition (« Le responsable formation », « la relation client »,
            //    « son propre whisky maison », « un cadeau surprise », « des versions bêta », « la couleur violet ») :
            //    un nom qui qualifie l'autre, pas un adjectif à accorder. Le déterminant doit s'accorder avec le
            //    premier nom ; le second est un nom seulement (pas un adjectif possible) ou l'un des noms épithètes
            //    courants. « Une robe bleu », « un grande maison » restent signalés.
            const pureAdjective = (t) => morph(t).some((m) => /:A/.test(m) && !/:Q/.test(m));
            if (i >= 2 && has(prev, /:N/) && !isAcronym(prev) && !/^\p{Lu}/u.test(token.text) && !C10_PRENOMINAL.test(prev.lower)
                && (!pureAdjective(prev) || C12PR_ROLES.has(prev.lower)) && (nounOnly(token) || C12PR_EPITHETS.has(lower) || (C12PR_COLOR_NOUNS.has(prev.lower) && COLORS.has(lower)))) {
                let d = i - 2;
                while (d >= 0 && i - 1 - d <= 2 && word(d) && has(tokens[d], /:A/) && !DET_SING.has(text(d)) && !DET_PLUR.has(text(d))) {
                    d--;
                }
                // (Sauf la règle des moments, « tous les lundis matin », que Grammalecte garde.)
                if (d >= 0 && (DET_SING.has(text(d)) || DET_PLUR.has(text(d))) && detAgrees(text(d), prev)) {
                    veto(tokens[d], /^g\w*__gn_(?!jour_matin_soir)/, token.end);
                }
            }
            // Les noms épithètes courants restent invariables après n'importe quel nom, même sans déterminant
            // devant (« les mots de passe administrateur », « les droits administrateur ») : on n'examine pas leur
            // accord. Le reste du groupe nominal reste examiné, et « une bonne client » reste signalé.
            if (i >= 1 && C12PR_EPITHETS.has(lower) && has(prev, /:N/) && !C10_PRENOMINAL.test(prev.lower) && !DET_SING.has(prev.lower) && !DET_PLUR.has(prev.lower)) {
                veto(token, /^g\w*__gn_/);
            }
            // La langue nommée après « langue » (« la langue internationale espéranto ») : un nom en apposition.
            if (/^\p{Ll}/u.test(token.text) && nounOnly(token) && ["langue", "langues"].some((l) => text(i - 1) === l || (text(i - 2) === l && has(prev, /:A/)))) {
                veto(token, /^g\w*__gn_/);
            }

            // D. Prénom au milieu de la phrase que Grammalecte lit comme un verbe (« Elles chantent et Rose danse »,
            //    « Que deviens-tu Marie ? ») : un nom propre, pas « rosent » ni « mariée ».
            if (/^\p{Lu}\p{Ll}/u.test(token.text) && i > 0 && !opening(i) && has(token, /:M/)) {
                veto(token, /^g\w*__(?:conj|ppas|infi|imp|vmode)_/, token.end, true);
            }

            // E. « Avant nous habitions à Lyon », « Avant vous étiez plus gentils » : sans virgule après l'adverbe
            //    de tête, « nous » reste le sujet du verbe qui le suit.
            if (["nous", "vous"].includes(lower) && i >= 1 && opening(i - 1) && ["avant", "après", "depuis", "ensuite", "puis", "alors", "autrefois", "aujourd'hui"].includes(text(i - 1))
                && next && has(next, lower === "nous" ? /:V[^/]*:(?:Ip|Iq|Is|If|K)[^/]*:1p/ : /:V[^/]*:(?:Ip|Iq|Is|If|K)[^/]*:2p/)) {
                veto(next, /conj_[12]p_sans_sujet/);
            }

            // F. « une semaine et demie », « deux heures et demie » : « demie » s'accorde avec le nom féminin d'avant « et ».
            if (lower === "demie" && text(i - 1) === "et" && word(i - 2) && has(tokens[i - 2], /:N[^/]*:f/)) {
                veto(token, /^g\w*__(?:ppas_|gn_)/);
            }

            // G. Doublets au masculin et au féminin (« Les militants et militantes féministes », « les étudiants et
            //    étudiantes étrangers ») : le même nom aux deux genres, pas un désaccord.
            if (text(i + 1) === "et" && word(i + 2) && noun(token, null)) {
                const nounLemmas = (t) => morph(t).filter((m) => /:N/.test(m)).map(lemmaOf);
                const other = tokens[i + 2];
                const sameNumber = (hasPlural(token) && hasPlural(other)) || (!hasPlural(token) && !hasPlural(other));
                if (other.lower !== lower && sameNumber && nounLemmas(token).some((l) => nounLemmas(other).includes(l))) {
                    veto(token, /^g\w*__gn_/, other.end);
                }
            }

            // H. Nom qui commence par un « y » suivi d'une voyelle (« face au yen », « du yaourt ») : pas d'élision.
            if (/^y[aeiouéèêô]/.test(lower) && prev && ["au", "du", "de", "le", "la", "que", "je", "se", "ne"].includes(prev.lower)) {
                veto(prev, /^g\w*__(?:gn_(?:au|du)_|eleu_)/);
            }

            // I. Pourcentage et calcul : « Tu as cent pour cent raison », « du cent pour cent coton » (le nombre
            //    ne compte pas le nom) ; « Huit plus un font neuf » (« font » est le verbe, pas un nom après « un »).
            if (lower === "cent" && text(i - 1) === "pour" && word(i + 1)) {
                veto(tokens[i + 1], /^g\w*__gn_nombre/);
            }
            if (lower === "un" && ["plus", "moins", "fois", "et"].includes(text(i - 1)) && next && ["font", "fait", "égale", "égalent", "donne", "donnent", "valent", "vaut"].includes(next.lower)) {
                veto(next, /^g\w*__conf_déterminant/);
            }

            // I bis. « La facture n° 4512 reste impayée », « le dossier numéro 12 reste ouvert » : un numéro, pas un
            //    nombre de choses ; le mot qui suit n'est pas compté.
            if (/^\d+$/.test(lower) && (text(i - 1) === "°" && ["n", "no"].includes(text(i - 2)) || ["numéro", "no"].includes(text(i - 1))) && word(i + 1)) {
                veto(tokens[i + 1], /^g\w*__gn_nombre/, (word(i + 2) ? tokens[i + 2] : tokens[i + 1]).end);
            }

            // I ter. « un appartement trois pièces lumineux », « un costume deux pièces noir » : le nombre et son nom
            //    forment un type (« trois pièces »), l'adjectif qui suit s'accorde avec le nom d'avant. Seulement
            //    sans préposition entre les deux, et quand l'adjectif s'accorde bien avec ce nom : « une maison de
            //    trois pièces lumineuse », « un appartement trois pièces lumineuse » restent examinés.
            if (C10_NUMERAL.test(lower) && i >= 1 && word(i - 1) && noun(prev, null) && !DET_SING.has(prev.lower) && !DET_PLUR.has(prev.lower) && !PREPOSITIONS.has(prev.lower)
                && word(i + 1) && noun(tokens[i + 1], "p") && word(i + 2) && has(tokens[i + 2], /:[AQ]/) && !hasPlural(tokens[i + 2])) {
                const adjective = tokens[i + 2];
                const forms = morph(adjective).filter((m) => /:[AQ]/.test(m));
                const agrees = morph(prev).filter((m) => /:N/.test(m)).some((n) => {
                    const [, g, nb] = /:([mfe]):([spi])/.exec(n) ?? [];
                    return g && forms.some((m) => (g === "e" || new RegExp(`:[${g}e](?=[:/;]|$)`).test(m)) && (nb === "i" || new RegExp(`:[${nb}i](?=[:/;]|$)`).test(m)));
                });
                if (agrees) {
                    veto(adjective, /^g\w*__gn_nombre/);
                }
            }

            // J. « autre part » (ailleurs) après un nom : « Mets les livres autre part » ; pas « autres ».
            //    « Les autres parts du gâteau » (après un déterminant) reste examiné.
            if (lower === "autre" && text(i + 1) === "part" && prev && !prev.punct && !DET_SING.has(prev.lower) && !DET_PLUR.has(prev.lower) && !["d'", "de", "l'", "une", "quelque"].includes(prev.lower)) {
                veto(token, /^g\w*__gn_/, tokens[i + 1].end);
            }

            // K. « ne … pas pour autant que » : l'adverbe « pour autant » (cependant), puis la complétive du verbe
            //    (« Cela ne veut pas dire pour autant qu'il a tort ») ; pas la locution « pour autant que »
            //    (« pour autant que je sache »), qui demande le subjonctif.
            if (lower === "autant" && text(i - 1) === "pour" && ["que", "qu'"].includes(text(i + 1)) && tokens.slice(Math.max(0, i - 5), i - 1).some((t) => ["pas", "point", "plus", "jamais", "guère"].includes(t.lower))) {
                for (let q = i + 2; q < Math.min(tokens.length, i + 10) && !tokens[q].punct; q++) {
                    veto(tokens[q], /vmode_locution_que_subjonctif/);
                }
            }

            // L. Point en tête d'un nom de fichier ou d'une extension (« le fichier .env », « les fichiers .docx »,
            //    « le fichier .bashrc ») : pas un point de fin de phrase collé au mot suivant, et pas un mot à
            //    chercher dans le dictionnaire (voir le veto « spelling » dans worker.js). Le point suit une espace, et
            //    le mot n'est pas du dictionnaire (ou un autre point suit, « .env.production ») : « Il est parti
            //    .pourtant il revient » reste signalé.
            if (prev?.text === "." && prev.end === token.start && /^[a-z][a-z0-9_]*$/.test(token.text) && (i === 1 || tokens[i - 2].end < prev.start)
                && (morph(token).length === 0 || C12PR_EXTENSIONS.has(lower) || text(i + 1) === ".")) {
                veto(prev, /^typo_point_collé/, token.end);
                veto(token, /^spelling$/);
            }

            // M. Déterminant devant un sigle (« le TPE », terminal de paiement) : le genre d'un sigle dépend du mot
            //    développé, que le dictionnaire ne connaît pas toujours.
            if (DET_SING.has(lower) && next && isAcronym(next) && /^\p{Lu}{2,}$/u.test(next.text)) {
                veto(token, /^g\w*__gn_/);
            }

            // N. Groupe nominal sujet en tête de phrase, puis le verbe (« Un jour contient 86 400 secondes ») ou « De
            //    là vient que… » : un indicatif, pas un impératif sans « s ».
            if (has(token, /:V[^/]*:Ip[^/]*:3s/) && i >= 2) {
                const s0 = i - 2;
                const nounGroup = opening(s0) && DET_SING.has(text(s0)) && noun(tokens[s0 + 1], "s") && detAgrees(text(s0), tokens[s0 + 1]);
                const fromThere = opening(s0) && text(s0) === "de" && text(s0 + 1) === "là";
                if (nounGroup || fromThere) {
                    veto(token, /^g\w*__imp_/);
                }
            }

            // O. « À dans quelques minutes ! » : formule de congé, la préposition.
            if (lower === "à" && opening(i) && text(i + 1) === "dans") {
                veto(token, /conf_a_à_incohérences/);
            }

            // P. « Elles ont été justes avec moi » : après « été », « juste » est l'adjectif attribut (équitable),
            //    il s'accorde ; pas l'adverbe invariable. Devant un participe ou un adjectif, c'est l'adverbe :
            //    « Ils sont justes arrivés » reste signalé.
            if (/^justes?$/.test(lower) && (text(i - 1) === "été" || ETRE_FINITE.has(text(i - 1))) && !has(next, /:[QA]/)) {
                veto(token, /gn_adverbe_juste/);
            }

            // Q. « pouvoir » nom (« une source de pouvoir réservée aux dieux ») : le participe accordé qui suit se
            //    rapporte au nom d'avant, ce n'est pas un infinitif après le verbe pouvoir. Un participe au masculin
            //    singulier reste examiné (« de pouvoir réservé »).
            if (lower === "pouvoir" && ["de", "d'", "du", "le", "au"].includes(text(i - 1)) && next && has(next, /:Q/) && !has(next, /:Q[^/]*:m:s/)) {
                veto(next, /infi_pouvoir/);
            }

            // R. « Ce soir, c'est pâtes carbonara ! », « Demain c'est crêpes » : « c'est » devant un nom pluriel sans
            //    déterminant, quand rien ne suit qui en ferait le sujet d'un verbe ; en tête de phrase ou après un
            //    moment seulement. « J'adore c'est chaussures », « C'est livres sont à moi » restent signalés. (L'accord
            //    proposé sur le nom, « crêpe », reste : il signale aussi un nom mal écrit, « c'est pattes carbonara ».)
            if (lower === "c'" && text(i + 1) === "est" && word(i + 2) && noun(tokens[i + 2], "p") && !DET_SING.has(text(i + 2)) && !DET_PLUR.has(text(i + 2))) {
                let s = i;
                while (s > 0 && (C12PR_MOMENTS.has(text(s - 1)) || text(s - 1) === ",")) {
                    s--;
                }
                let end = i + 3;
                while (end < tokens.length && !(tokens[end].punct && /^[.!?;…]$/.test(tokens[end].text))) {
                    end++;
                }
                const verbAfter = tokens.slice(i + 3, end).some((t) => finite(t) && !has(t, /:[NA]/));
                if (opening(s) && !verbAfter) {
                    veto(token, /conf_ces_ses_c_est/, tokens[i + 1].end);
                }
            }

            // S. Nom d'un bouton ou d'un menu, un infinitif à majuscule au milieu de la phrase (« Cliquez sur le bouton
            //    Valider ») : un libellé, pas un participe à mettre.
            if (/^\p{Lu}\p{Ll}/u.test(token.text) && i > 0 && !opening(i) && has(token, /:Y/) && C12PR_UI.has(text(i - 1))) {
                veto(token, /^g\w*__(?:infi|ppas|conj)_/);
                for (let n = outils.currentResults.length - 1; n >= 0; n--) {
                    const r = outils.currentResults[n];
                    if (r.start === token.start && /_infinitif_participe$/.test(r.rule)) {
                        outils.currentResults.splice(n, 1);
                    }
                }
            }
        });
    }

    // Campagne 13 : fausses alertes relevées sur la documentation et les textes d'interface du dépôt, puis vérifiées
    // sur des textes courants. Un veto pour les remarques de Grammalecte ; pour celles d'Aria, on retire la remarque.
    const C13_SAY = new Set(["dire", "redire", "expliquer", "annoncer", "préciser", "indiquer", "promettre", "demander", "signaler", "prévoir", "écrire", "montrer",
        "mentionner", "souhaiter", "constater", "rappeler", "noter", "évoquer", "supposer", "craindre", "espérer", "raconter", "conseiller", "recommander"]);
    const C13_ASKING = new Set(["savoir", "ignorer", "dire", "demander", "expliquer", "décider", "comprendre", "indiquer", "montrer"]);

    function campagne13Precision(tokens, push, line) {
        const vetoes = outils.currentResults.vetoes ?? [];
        const veto = (token, rule, end = token.end) => vetoes.push({ start: token.start, end, rule });
        const text = (k) => tokens[k]?.lower ?? "";
        const word = (k) => !!tokens[k] && !tokens[k].punct;
        const finite = (t) => has(t, /:V[^/]*:(?:Ip|Iq|Is|If|K|Sp|Sq)/);
        const lemmas = (t) => morph(t).filter((m) => /:V/.test(m)).map(lemmaOf);
        const determiner = (k) => DET_SING.has(text(k)) || DET_PLUR.has(text(k));
        const clauseEdge = (k) => k < 0 || (tokens[k].punct && /^[.!?;:,…«»"“”(—–-]$/.test(tokens[k].text));
        // Retire la remarque d'Aria posée exactement sur ce mot.
        const drop = (token, rule) => {
            for (let n = outils.currentResults.length - 1; n >= 0; n--) {
                const found = outils.currentResults[n];
                if (found.start === token.start && found.end === token.end && rule.test(found.rule)) {
                    outils.currentResults.splice(n, 1);
                }
            }
        };

        // A. Code et formes doubles : « tauri::command » n'est pas une ponctuation en trop, « assis(e) », « allé(e)s » et
        //    « prénom(s) » sont l'usage des formulaires.
        for (const m of line.matchAll(/[\p{L}\d_]::(?=[\p{L}\d_])/gu)) {
            vetoes.push({ start: m.index, end: m.index + m[0].length, rule: /^typo_ponctuation/ });
        }
        for (const m of line.matchAll(/\p{L}+\((?:e|s|es|ne|le|x)\)s?/gu)) {
            vetoes.push({ start: m.index, end: m.index + m[0].length, rule: /_écriture_(?:épicène|invariable)/ });
        }

        tokens.forEach((token, i) => {
            if (token.punct) {
                return;
            }
            const lower = token.lower;
            const prev = tokens[i - 1];
            const next = tokens[i + 1];

            // B. Mot cité (« Le « ne » oublié », « le mot « vous » suivi d'un verbe ») : la citation est un nom à elle seule,
            //    le mot qui la suit ne se construit pas avec elle. Une citation d'un seul mot, ou qui finit par un mot
            //    outil (« Aller à »). De même, le mot qui ouvre une citation ne s'accorde pas avec celui d'avant (« la
            //    marque « téléchargé depuis Internet » »), ni le déterminant avec un titre (« ce « Dune » »).
            //    Pas devant un pronom sujet : « « duré » on un complément » (→ ont) garde sa remarque.
            if (prev && /^[»”]$/.test(prev.text) && !SUBJECTS.has(lower)) {
                let open = i - 2;
                while (open >= 0 && i - open <= 6 && !/^[«“»”]$/.test(tokens[open].text)) {
                    open--;
                }
                const cited = open >= 0 && /^[«“]$/.test(tokens[open].text) ? tokens.slice(open + 1, i - 1).filter((t) => !t.punct) : [];
                if (cited.length === 1 || (cited.length > 1 && !has(cited.at(-1), /:[NAVQ]/))) {
                    veto(token, /^g\w*__(?:conf|conj|infi|ppas|gn|imp|vmode)_/);
                }
            }
            if (prev && /^[«“]$/.test(prev.text) && word(i - 2) && has(tokens[i - 2], /:N/)) {
                veto(token, /^g\w*__gn_/);
            }
            if (next && /^[«“]$/.test(next.text) && determiner(i)) {
                veto(token, /^g\w*__gn_/);
            }

            // C. Numéro suivi d'un intitulé à majuscule (« 136 Cœur et interface », « Windows 11 Famille ») : le nombre ne
            //    compte pas le nom.
            if (/^\d+$/.test(lower) && word(i + 1) && /^\p{Lu}\p{Ll}/u.test(next.text)) {
                veto(next, /__gn_nombre/, (word(i + 2) ? tokens[i + 2] : next).end);
            }

            // D. « le », « la », « les » pronoms devant un verbe qui a la forme d'un nom de l'autre genre : sujet inversé
            //    après « comme » (« comme le demande sa mère », « comme les écrit Paul »), suite d'un récit après « puis »
            //    (« Il ouvre la porte, puis le montre à son père »), infinitif après « ne … que » (« Il ne fait que le
            //    lire »). « Il prend la clé, puis le porte s'ouvre » garde sa remarque : un verbe suit.
            if (["le", "la", "les"].includes(lower) && next && word(i + 1)) {
                const third = has(next, /:V[^/]*:(?:Ip|Iq|Is|If|K)[^/]*:3[sp]/);
                const object = tokens[i + 2];
                const inverted = text(i - 1) === "comme" && third && object && !object.punct && (determiner(i + 2) || /^\p{Lu}/u.test(object.text));
                const told = text(i - 1) === "puis" && third && !(object && !object.punct && (finite(object) || (has(object, /:[NA]/) && !has(object, /:[GRDW]/))))
                    && tokens.slice(0, i - 1).some((t) => has(t, /:V[^/]*:(?:Ip|Iq|Is|If|K)[^/]*:3[sp]/));
                const restricted = ["que", "qu'"].includes(text(i - 1)) && has(next, /:Y/) && tokens.slice(Math.max(0, i - 5), i - 1).some((t) => ["ne", "n'"].includes(t.lower));
                if (inverted || told || restricted) {
                    veto(token, /^g\w*__gn_l(?:e|a|es)_/, next.end);
                    drop(next, /_pluriel_nom$/);
                }
            }

            // E. « C'est toi qui choisis », « C'est moi qui paie » : le verbe s'accorde avec « toi », « moi ».
            if (lower === "qui" && next && ((text(i - 1) === "toi" && has(next, /:V[^/]*:2s/)) || (text(i - 1) === "moi" && has(next, /:V[^/]*:1s/)))) {
                veto(next, /conf_qui_/);
            }

            // F. Groupe adjectif + nom qui qualifie un nom sans préposition (« un écran haute définition », « des pages
            //    pleine hauteur », « un chargeur grande capacité ») : l'adjectif s'accorde avec le nom qui le suit, pas avec
            //    celui d'avant. Un adjectif qui se place devant le nom, au singulier comme lui et du même genre.
            if (word(i - 1) && noun(prev, null) && !determiner(i - 1) && next && word(i + 1) && has(token, /:A/) && (C10_PRENOMINAL.test(lower) || /^plein/.test(lower))
                && noun(next, "s") && !finite(next) && !hasPlural(next) && !hasPlural(token)) {
                const gender = /^\p{L}*e$/u.test(lower) ? /:N[^/]*:[fe](?=[:/])/ : /:N[^/]*:[me](?=[:/])/;
                if (has(next, gender)) {
                    veto(token, /^g\w*__gn_/, next.end);
                }
            }
            //    « Droits administrateur », « sans droits administrateur » : le nom épithète est au singulier, celui qu'il
            //    qualifie garde son pluriel, sauf derrière un déterminant singulier.
            if (prev && !determiner(i - 1) && C12PR_EPITHETS.has(lower) && !hasPlural(token) && hasPlural(prev) && has(prev, /:N/) && !DET_SING.has(text(i - 2))) {
                veto(prev, /^g\w*__gn_/);
            }

            // G. « une valeur nulle revient au départ » : l'adjectif après son nom, puis le verbe.
            if (lower === "nulle" && prev && has(prev, /:N[^/]*:f:s/) && next && finite(next)) {
                veto(token, /gn_nulle/, next.end);
            }

            // H. « cent un moutons », « mille un contes » : « un » finit le nombre.
            if (["un", "une"].includes(lower) && ["cent", "mille"].includes(text(i - 1)) && next && hasPlural(next)) {
                veto(token, /__gn_une?_/, next.end);
            }

            // I. « puis » l'adverbe (« Ouvre le menu, puis choisis », « rapatriés puis remis à zéro ») n'est le verbe pouvoir
            //    qu'après « je » ; « de plus en plus espacées » : une locution, pas « de » + infinitif.
            if ((text(i - 1) === "puis" && !["je", "ne", "n'"].includes(text(i - 2))) || (["plus", "moins"].includes(text(i - 1)) && text(i - 2) === "en" && ["plus", "moins"].includes(text(i - 3)))) {
                drop(token, /_prep_infinitif$/);
            }

            // J. « Je sais comment vous parler et quand vous laisser », « Elle voudrait savoir quand vous rappeler » : question
            //    indirecte à l'infinitif, « vous » est le complément. Le verbe demande un complément direct et rien ne le
            //    suit ; « quand vous mangez du pain » garde sa remarque.
            if (text(i - 1) === "vous" && text(i - 2) === "quand" && has(token, /:V\w*t[^/]*:Y/) && !word(i + 1)
                && tokens.slice(Math.max(0, i - 10), i - 2).some((t) => !t.punct && lemmas(t).some((l) => C13_ASKING.has(l)))) {
                drop(token, /_vous_infinitif$/);
            }

            // K. « Tu passes ton permis » : juste après un verbe et son sujet, un déterminant, pas « t'ont ».
            if (["mon", "ton"].includes(lower) && prev && finite(prev) && ["je", "j'", "tu", "il", "elle", "on"].includes(text(i - 2))) {
                drop(token, /_homophone_courant$/);
            }

            // L. « La facture, comme je vous l'ai dit, est fausse », « ainsi qu'on me l'a expliqué » : « l' » reprend toute
            //    la phrase, le participe reste au masculin.
            if (has(token, /:Q[^/]*:m:[si]/) && lemmas(token).some((l) => C13_SAY.has(l)) && AVOIR_FORMS.has(text(i - 1)) && text(i - 2) === "l'") {
                let k = i - 3;
                while (k >= 0 && i - k <= 6 && (SUBJECTS.has(text(k)) || ["me", "te", "nous", "vous"].includes(text(k)))) {
                    k--;
                }
                if (k < i - 3 && (text(k) === "comme" || (["que", "qu'"].includes(text(k)) && text(k - 1) === "ainsi"))) {
                    drop(token, /_ppas_(?:l_avant|cod_avant)$/);
                }
            }

            // N. « Sont concernés les lots 4 et 7 » : le verbe ouvre la phrase, son participe au pluriel puis le sujet ; pas
            //    « son ». « Sont chien aboie » (un nom suit) garde sa remarque.
            if (lower === "sont" && clauseEdge(i - 1) && next && has(next, /:Q[^/]*:[mfe]:[pi]/) && determiner(i + 2)) {
                drop(token, /_(?:contexte|voisin)$/);
                veto(token, /_(?:contexte|voisin)$/);
            }

            // O. « Il est difficile de se levé tôt » : entre une préposition et un participe, « se » est le pronom ; la faute
            //    est sur le participe, pas « ce ».
            if (lower === "se" && PREPOSITIONS.has(text(i - 1)) && next && has(next, /:Q/) && !DET_SING.has(text(i + 1))) {
                veto(token, /_voisin$|conf_ce_se_nom/);
            }

            // M. Deux sujets reliés par « ainsi que », « comme » ou « puis » (« Mon frère ainsi que ma cousine viennent ») : le
            //    pluriel est juste. Les deux groupes complets, déterminant et nom, en tête de proposition, puis le verbe.
            if (has(token, /:V[^/]*:3p/) && i >= 5 && noun(prev, null) && determiner(i - 2)) {
                const link = ["comme", "puis"].includes(text(i - 3)) ? i - 4 : text(i - 3) === "que" && text(i - 4) === "ainsi" ? i - 5 : -1;
                if (link >= 1 && noun(tokens[link], null) && determiner(link - 1) && clauseEdge(link - 2)) {
                    drop(token, /_accord_sujet_(?:verbe|loin)$/);
                    veto(token, /^g\w*__(?:conj_|ppas_être_accord_sing)/, (word(i + 1) ? next : token).end);
                }
            }
        });
    }

    // Tour 14 : la phrase juste qu'on obtient après avoir accepté une correction. Les séries fautives, relues une fois
    // corrigées (tests/bench/corriges.mjs), montraient des remarques qui défont la correction ou soulignent l'accord
    // qu'on vient de faire (« Celles que tu m'as prêtées » → prêtée, « Chacun a son avis » → à).
    const T14_ANTECEDENTS = { ceux: "mp", celles: "fp", celle: "fs" };
    const T14_A_LOCUTIONS = new Set(["tour", "façon", "manière", "place", "rythme", "niveau", "échelle", "goût", "idée", "heure", "aise", "mesure", "image", "tâche", "sujet"]);
    const T14_DEGREE = new Set(["bien", "beaucoup", "peu", "déjà", "vraiment", "tellement", "encore", "trop", "enfin", "complètement"]);

    function tour14Precision(tokens) {
        const vetoes = outils.currentResults.vetoes ?? [];
        const veto = (token, rule, end = token.end) => vetoes.push({ start: token.start, end, rule });
        const text = (k) => tokens[k]?.lower ?? "";
        const word = (k) => !!tokens[k] && !tokens[k].punct;
        const determiner = (k) => DET_SING.has(text(k)) || DET_PLUR.has(text(k));
        // Retire les remarques d'Aria qui commencent sur ce mot, et celles qu'une règle suivante y poserait.
        const drop = (token, rule) => {
            for (let n = outils.currentResults.length - 1; n >= 0; n--) {
                const found = outils.currentResults[n];
                if (found.start === token.start && rule.test(found.rule)) {
                    outils.currentResults.splice(n, 1);
                }
            }
        };
        // Le participe porte-t-il le genre et le nombre de ce mot ?
        const agrees = (participle, k) => {
            const named = T14_ANTECEDENTS[text(k)];
            const marks = morph(participle).filter((m) => /:Q/.test(m)).map((m) => /:Q[^/]*:([mfe]):([spi])/.exec(m)).filter(Boolean);
            if (named) {
                return marks.some(([, g, n]) => (g === "e" || g === named[0]) && (n === "i" || n === named[1]));
            }
            return morph(tokens[k]).some((m) => {
                const own = /:N[^/]*:([mfe]):([spi])/.exec(m);
                return own && marks.some(([, g, n]) => (g === "e" || own[1] === "e" || g === own[1]) && (n === "i" || own[2] === "i" || n === own[2]));
            });
        };

        tokens.forEach((token, i) => {
            if (token.punct) {
                return;
            }
            const lower = token.lower;
            const next = tokens[i + 1];

            // A. Participe accordé avec un complément direct placé avant : « les frais que vous m'avez prélevés », « celles
            //    que je t'ai prêtées », « la tarte que toi et moi avons préparée », « les robes qu'elle s'est achetées »,
            //    « Combien de messages m'as-tu envoyés ». Il porte une marque de féminin ou de pluriel, et c'est celle de
            //    l'antécédent : rien à reprendre. « Les frais que vous m'avez prélevée » garde sa remarque, « qu'ils n'ont
            //    jamais voulus vendre » aussi (l'infinitif a le complément).
            if (has(token, /:Q[^/]*:(?:f|[me]:p)/) && !has(token, /:Q[^/]*:m:s/) && !(next && has(next, /:Y/) && !has(next, /:N/))) {
                let k = i - 1;
                while (k > i - 4 && word(k) && !AVOIR_FORMS.has(text(k).replace(/-.*$/, "")) && !BE_FORMS.has(text(k)) && !/^[aeo]\p{L}*-(?:t-)?(?:je|tu|il|elle|on|nous|vous|ils|elles)$/u.test(text(k))) {
                    k--;
                }
                const auxiliary = word(k) && (AVOIR_FORMS.has(text(k).replace(/-.*$/, "")) || (BE_FORMS.has(text(k)) && ["s'", "se", "me", "m'", "te", "t'", "nous", "vous"].includes(text(k - 1))));
                if (auxiliary) {
                    let q = k - 1;
                    while (q >= 0 && k - q <= 8 && word(q) && !["que", "qu'"].includes(text(q))) {
                        q--;
                    }
                    let before = -1;
                    if (["que", "qu'"].includes(text(q)) && k - q <= 8) {
                        // L'antécédent : le mot qui précède « que », ou un nom un peu plus haut (« les frais de dossier que »).
                        for (let n = q - 1; n >= Math.max(0, q - 5) && word(n); n--) {
                            if (T14_ANTECEDENTS[text(n)] || noun(tokens[n], null)) {
                                if (agrees(token, n)) {
                                    before = n;
                                    break;
                                }
                            }
                        }
                    } else {
                        // « Combien de messages m'as-tu envoyés », « Quels fichiers t'a-t-il envoyés ».
                        for (let n = k - 1; n >= Math.max(1, k - 5) && word(n); n--) {
                            if (noun(tokens[n], null) && (/^quel(?:le)?s?$/.test(text(n - 1)) || (["de", "d'"].includes(text(n - 1)) && text(n - 2) === "combien")) && agrees(token, n)) {
                                before = n;
                                break;
                            }
                        }
                    }
                    if (before >= 0) {
                        veto(token, /ppas_/);
                        drop(token, /_ppas_(?:avoir_invariable|pronominal|cod_apres|invariable)$/);
                    }
                }
            }

            // B. « Chacun a son avis », « Chacune a ses raisons » : le verbe avoir ; « chacun à son tour », « à sa façon » restent.
            if (lower === "a" && /^chacune?$/.test(text(i - 1)) && ["son", "sa", "ses"].includes(text(i + 1)) && word(i + 2) && !T14_A_LOCUTIONS.has(text(i + 2))) {
                veto(token, /conf_à_a/);
            }

            // C. « où je suis née a bien changé », « la ville dans laquelle elle est née a changé » : « a » et son participe
            //    après la relative, pas « né à ».
            if (lower === "a" && /^née?s?$/.test(text(i - 1)) && (has(next ?? token, /:Q/) || (T14_DEGREE.has(text(i + 1)) && word(i + 2) && has(tokens[i + 2], /:Q/)))) {
                drop(token, /_a_preposition$/);
                veto(token, /conf_a_à/);
            }

            // D. « si c'est le bon jour ou si c'est demain » : « où si » n'existe pas.
            if (lower === "ou" && ["si", "s'"].includes(text(i + 1))) {
                veto(token, /conf_où_ou/);
            }

            // E. « quoique un peu lent » : l'usage laisse « quoique » entier devant « un peu ».
            if (lower === "quoique" && text(i + 1) === "un" && text(i + 2) === "peu") {
                drop(token, /_elision$/);
            }

            // F. « Les plus chères sont vendues », « Les moins grandes restent rangées » : l'adjectif substantivé donne le
            //    genre, le participe le porte déjà.
            if (lower === "les" && ["plus", "moins"].includes(text(i + 1)) && word(i + 2) && has(tokens[i + 2], /:A[^/]*:f:p/) && !has(tokens[i + 2], /:A[^/]*:[me]:[pi]/)) {
                for (let k = i + 3; k <= i + 6 && word(k); k++) {
                    if (has(tokens[k], /:Q[^/]*:f:p/)) {
                        drop(tokens[k], /_accord_attribut$/);
                    }
                }
            }

            // G. Deux sujets qui portent chacun une lettre ou un numéro (« La porte A et la porte B restent verrouillées ») :
            //    le verbe et l'attribut sont au pluriel.
            if (lower === "et" && has(tokens[i - 2] ?? token, /:N/) && determiner(i - 3) && determiner(i + 1) && has(tokens[i + 2] ?? token, /:N/)
                && [tokens[i - 1], tokens[i + 3]].every((t) => t && /^(?:\p{Lu}|\d{1,3})$/u.test(t.text))) {
                for (let k = i + 4; k <= i + 8 && word(k); k++) {
                    if (has(tokens[k], /:V[^/]*:3p|:[AQ][^/]*:[pi](?=[:/])/)) {
                        drop(tokens[k], /_accord_sujet_(?:verbe|loin)$|_attribut/);
                        veto(tokens[k], /^g\w*__(?:conj_|ppas_)/);
                    }
                }
            }

            // H. « Mon père, puis ma mère ont signé » : la virgule devant « puis » ne change pas les deux sujets.
            if (lower === "puis" && tokens[i - 1]?.text === "," && determiner(i + 1) && noun(tokens[i + 2] ?? token, null) && noun(tokens[i - 2] ?? token, null) && determiner(i - 3)
                && (i - 4 < 0 || tokens[i - 4].punct) && word(i + 3) && has(tokens[i + 3], /:V[^/]*:3p/)) {
                drop(tokens[i + 3], /_accord_sujet_(?:verbe|loin)$/);
                veto(tokens[i + 3], /^g\w*__conj_/);
            }

            // I. « les yeux vert d'eau » : une couleur précisée ; « grand ouvertes » : l'usage laisse « grand » invariable.
            if (lower === "vert" && text(i + 1) === "d'" && text(i + 2) === "eau") {
                veto(token, /conf_ver_vers/);
            }
            if (lower === "grand" && /^ouverte?s?$/.test(text(i + 1))) {
                veto(token, /ppas_|gn_/);
            }

            // J. « Ni lui ni elle ne sont venus » : deux sujets, le pluriel est juste.
            if (["il", "elle"].includes(lower) && text(i - 1) === "ni" && ["ne", "n'"].includes(text(i + 1)) && has(tokens[i + 2] ?? token, /:V[^/]*:3p/)) {
                veto(token, /conj_(?:il|elle)_/, tokens[i + 2].end);
            }

            // K. « Plus tôt tu pars, mieux c'est », « Plus tôt on part, plus vite on arrive » : une comparaison en deux temps.
            if (lower === "plus" && text(i + 1) === "tôt" && (i === 0 || tokens[i - 1].punct)) {
                const comma = tokens.findIndex((t, k) => k > i + 1 && t.text === ",");
                if (comma > 0 && comma - i <= 12 && ["mieux", "plus", "moins", "meilleur", "meilleure"].includes(text(comma + 1))) {
                    drop(token, /_plus_tot_plutot$|_homophone_courant$/);
                }
            }
        });
    }

    const C11PR_KIN = new Set(["fille", "fils", "frère", "sœur", "soeur", "mère", "père", "femme", "mari", "épouse", "époux", "ami", "amie", "cousin", "cousine",
        "oncle", "tante", "neveu", "nièce", "petite-fille", "petit-fils", "grand-mère", "grand-père", "collègue", "voisin", "voisine", "compagne", "compagnon", "fiancée", "fiancé"]);

    const C11PR_MOTION = new Set(["venir", "revenir", "partir", "repartir", "arriver", "rentrer", "sortir", "retourner", "rester", "demeurer", "tomber", "naître", "mourir"]);

    // Fonctions dont le nom masculin s'emploie aussi pour une femme (campagne 11).
    const C11PR_TITLES = new Set(["professeur", "docteur", "auteur", "ingénieur", "chef", "écrivain", "proviseur", "recteur", "procureur", "gouverneur",
        "défenseur", "successeur", "prédécesseur", "assesseur", "censeur", "sculpteur", "metteur", "imposteur", "agresseur", "possesseur"]);

    // États d'une personne, qui se disent d'un sujet détaché en fin de phrase (campagne 11) : adjectifs, ou
    // verbes dont le participe passé dit cet état.
    const C11PR_STATES = new Set(["nu", "seul", "jeune", "ivre", "malade", "enceinte", "heureux", "malheureux", "content", "soucieux", "furieux", "pensif",
        "songeur", "inquiet", "nerveux", "anxieux", "impatient", "confiant", "honteux", "fier", "affamé", "assoiffé", "essouffler", "fatiguer", "épuiser",
        "émouvoir", "ravir", "décevoir", "surprendre", "effrayer", "terrifier", "soulager", "satisfaire", "affamer", "assoiffer", "endormir", "réveiller",
        "habiller", "déshabiller", "vêtir", "blesser", "guérir", "émerveiller", "étonner", "choquer", "bouleverser", "angoisser", "gêner", "frustrer",
        "énerver", "agacer", "épouvanter", "affoler", "paniquer", "enivrer", "exténuer", "harasser"]);

    // Adverbes de degré devant l'adjectif d'état (« complètement nu », « très jeune », « plus jeune ») : sans eux,
    // l'adjectif se rapporte d'abord au nom qui le précède (« Il a payé leur console vieux » reste signalé).
    const C11PR_DEGREE = new Set(["très", "complètement", "totalement", "entièrement", "si", "trop", "assez", "bien", "plus", "moins", "encore", "déjà", "vraiment", "parfaitement", "absolument", "tellement", "fort", "peu"]);

    // Lemme d'un adjectif (« nues » → nu) ou verbe d'un participe (« essoufflée » → essouffler).
    function adjectiveLemma(token) {
        const entry = morph(token).find((m) => /:A/.test(m) && !/:V/.test(m)) ?? morph(token).find((m) => /:Q/.test(m));
        return entry ? lemmaOf(entry) : "";
    }

    return { campagne11Precision, campagne12Precision, campagne13Precision, tour14Precision };
});
