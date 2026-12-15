// Aria Plume — règles que Grammalecte laisse passer ou corrige mal : homophones (sa/ça, et/est,
// à/a, ces/ses/c'est/s'est, on/ont, quel/qu'elle, ni/n'y, prêt/près, vas-y), participe passé
// des verbes pronominaux, concordance après « si », « tout » devant un adjectif féminin.
//
// Règles volontairement prudentes : elles ne se déclenchent que quand le contexte ne
// laisse aucun doute, d'après la morphologie du dictionnaire de Grammalecte
// (:N nom, :A adjectif, :Q participe passé, :V verbe, :W adverbe, :M nom propre,
// :s/:p/:i singulier/pluriel/invariable, :f/:m/:e féminin/masculin/épicène).
// Mieux vaut rater une faute que souligner une phrase juste.
"use strict";

const Homophones = (() => {
    const TOKEN = /(?:jusqu|lorsqu|puisqu|quoiqu|qu|[cdjlmnst])['’](?=\p{L})|[\p{L}\p{N}]+(?:[-·][\p{L}\p{N}]+)*|\S/giu;
    const PUNCT = /^[^\p{L}\p{N}'’]$/u;

    const DET_SING = new Set(["le", "la", "l'", "un", "une", "ce", "cet", "cette", "mon", "ton", "son", "ma", "ta", "sa", "notre", "votre", "leur", "chaque"]);
    const DET_PLUR = new Set(["les", "des", "ces", "mes", "tes", "ses", "nos", "vos", "leurs", "plusieurs", "quelques", "certains", "certaines"]);
    const PREPOSITIONS = new Set(["à", "au", "aux", "de", "du", "d'", "dans", "avec", "pour", "par", "sur", "sous", "chez", "sans", "vers", "contre", "entre", "après", "avant", "pendant", "depuis", "selon", "malgré", "parmi", "envers", "derrière", "devant", "durant", "hors", "dès", "comme", "en"]);
    const CLAUSE_WORDS = new Set(["mais", "et", "donc", "car", "alors", "bon", "ouais", "oui", "non", "enfin", "sinon", "puis", "ben", "bah", "bref", "franchement", "honnêtement", "parce", "si", "quand"]);
    const SUBJECT_3S = new Set(["il", "elle", "on"]);

    // Ce qui suit « ça » et jamais le déterminant « sa ».
    const AFTER_CA = new Set(["on", "que", "qu'", "qui", "ne", "n'", "me", "m'", "te", "t'", "se", "s'", "lui", "leur", "y", "en", "a", "c'", "l'", "va", "fait"]);
    const NEGATION = new Set(["pas", "jamais", "rien"]);
    const SOFT_NEGATION = new Set(["plus", "bien", "mal"]);
    // « Sa plante encore ! » → Ça : un adverbe puis la fin de la phrase (« sa plante encore verte » reste).
    const CA_ADVERBS = new Set(["encore", "toujours", "souvent", "trop", "beaucoup", "vraiment", "grave", "complètement", "carrément", "aussi", "parfois"]);
    // Ce qui suit « c'est » et ne peut pas suivre le déterminant « ces » / « ses ».
    const AFTER_CEST = new Set(["moi", "toi", "lui", "eux", "ça", "cela", "le", "la", "l'", "un", "une", "mon", "ton", "son", "ma", "ta", "sa", "pour", "à", "au", "que", "qu'", "qui", "comme", "quand", "ici", "dommage", "ok", "pourquoi"]);
    // Participes rares qui sont d'abord autre chose (« lui » de luire, « été » la saison, « tu » de taire).
    const NOT_PARTICIPLE = new Set(["lui", "été", "nui", "plu", "su", "tu"]);
    const RELATIVE = new Set(["qui", "quoi", "lequel", "laquelle", "lesquels", "lesquelles", "celui", "celle", "ceux", "celles"]);
    // Ce qui suit « ont » après un groupe nominal pluriel.
    const AFTER_ONT = new Set(["raison", "tort", "faim", "soif", "peur", "froid", "chaud", "besoin", "envie", "été", "eu", "déjà", "jamais"]);

    const MESSAGES = {
        ca: "« sa » est un déterminant (sa voiture). Ici, il faut le pronom « ça » (= cela).",
        est: "« et » relie deux éléments. Ici, il faut le verbe être : « est ».",
        a: "« à » est une préposition. Ici, il faut le verbe avoir : « a ».",
        cest: "Ici, il faut « c'est » (= cela est), pas un déterminant.",
        sest: "Ici, il faut « s'est » : le verbe pronominal (il s'est trompé).",
        ont: "Avec un sujet pluriel, il faut le verbe avoir : « ont ».",
        quelle: "« quel » se place devant un nom (quel jour). Ici, il faut « qu'elle » (que + elle), sujet du verbe.",
        ny: "« ni » relie deux négations (ni l'un ni l'autre). Ici, il faut « n'y » (ne + y).",
        accord: "Verbe pronominal : le participe passé s'accorde avec le sujet quand le pronom est complément d'objet direct (elles se sont lavées).",
        invariable: "Avec ce verbe, le pronom est complément indirect (parler à quelqu'un) : le participe passé reste invariable (elles se sont parlé).",
        concordance: "Après « si » suivi de l'imparfait ou du plus-que-parfait, l'autre verbe se met au conditionnel, pas au futur (si j'avais su, je serais venu).",
        tout: "« tout » (= tout à fait) s'accorde devant un adjectif féminin qui commence par une consonne (elle est toute contente, elle est tout émue).",
        pres: "« prêt » = disposé à (prêt à partir). Pour la proximité, c'est « près de » (près de la gare).",
        vasy: "Impératif de « aller » devant « y » : on écrit « vas-y », avec un trait d'union.",
        quanta: "« Tant qu'à » + nom ou pronom est fautif : on écrit « quant à » (quant à moi).",
        quoique: "« quoique » = bien que. Pour « quelle que soit la chose que », c'est « quoi que » (quoi que tu fasses).",
        sinon: "Au sens de « autrement », on écrit « sinon » en un seul mot.",
        la: "Adverbe de lieu : « là », avec un accent (il est là). « la » est un article ou un pronom.",
        plusdun: "Après « plus d'un », le verbe se met au singulier (plus d'un technicien est venu).",
        en: "Avec le pronom « en » placé avant, le participe passé reste invariable (des pommes, j'en ai mangé).",
        combien: "Le complément « combien de… » est placé avant : le participe passé s'accorde avec lui (combien de pommes as-tu mangées ?).",
        senprendre: "« s'en prendre à » : le participe reste invariable (elle s'en est pris à moi).",
        imperatif: "À l'impératif, devant « en » ou « y », on ajoute un « s » aux verbes terminés par -e (manges-en, penses-y).",
        adjectif: "Employé comme adjectif (sans complément), le mot en -ant s'accorde avec le nom (des enfants obéissants).",
        rappeler: "En français soigné, on se rappelle quelque chose, sans « de » (je me rappelle cette journée) ; « se souvenir de » prend « de ».",
        pallier: "« pallier » se construit sans « à » : on pallie un problème (pallier ce problème).",
        chez: "On va « chez » quelqu'un (chez le coiffeur), et « à » un lieu (au salon de coiffure).",
        doubleneg: "« pas » fait double emploi avec « personne », « rien » ou « aucun » : je n'ai vu personne.",
        bonjour: "Pour saluer, « bonjour » reste au singulier (« des bonjours » seulement quand on en parle comme d'un nom).",
        nombre: "Il manque une espace entre le nombre et le mot",
        nombrePluriel: ", et le nom se met au pluriel à partir de 2",
        nombreSingulier: ", et le nom reste au singulier pour 0 ou 1",
        unite: "Il manque une espace (insécable de préférence) entre le nombre et l'unité",
        infinitif: "Après « aller », « pouvoir », « devoir » ou « vouloir », le verbe qui suit se met à l'infinitif (tu vas l'adorer).".replace(/« /g, "« ").replace(/ »/g, " »"),
        personne: "« personne ne… » (aucune personne) reste au singulier.".replace(/« /g, "« ").replace(/ »/g, " »"),
        personneVerbe: "Le verbe s'accorde avec le sujet",
        sont: "« son » est un déterminant (son livre). Avec un sujet pluriel, il faut le verbe être : « sont ».",
        se: "« ce » est un déterminant ou un pronom démonstratif. Devant un verbe pronominal, c'est « se » (il se lève).",
        ou: "« ou » marque un choix (ceci ou cela). Pour le lieu ou le moment, c'est « où » avec un accent (là où, d'où, où est…).",
        attribut: "L'adjectif ou le participe placé après « être » s'accorde avec le sujet",
        relative: "Avec « avoir », le participe passé s'accorde avec le complément d'objet direct placé avant (ici « que », mis pour",
        verbe: "Le verbe s'accorde avec son sujet",
        pluriel: "Après un déterminant pluriel, le nom se met au pluriel",
        prie: "Formule de politesse : « je vous prie », du verbe prier.",
        estceque: "« est-ce que » s'écrit avec un seul trait d'union : est-ce que.",
        toutafait: "« tout à fait » est une locution invariable.",
        coordonnees: "Les informations pour joindre quelqu'un sont ses « coordonnées » (nom féminin pluriel).",
        si: "« ci » s'emploie avec un trait d'union (ci-joint, celui-ci). Pour la condition, c'est « si ».",
        infinitifA: "Après « penser à », « commencer à », « réussir à »…, le verbe se met à l'infinitif (pensez à vérifier).",
        coordonne: "Ce verbe complète le même auxiliaire que le participe d'avant (j'ai mis à jour… et redémarré) : c'est un participe passé.",
        codApres: "Le complément d'objet direct est placé après le participe (elle s'est coupé les cheveux) : pas d'accord.",
        sujetLoin: "Le verbe s'accorde avec le sujet, même s'il est séparé du verbe",
        sujetInverse: "Le sujet est placé après le verbe : le verbe s'accorde avec lui",
        cestQui: "Après « c'est … qui », le verbe s'accorde avec le pronom",
        sen: "« s'en » = se + en (il s'en va, il s'en souvient). « sans » est une préposition (sans rien dire).",
        sans: "« sans » (préposition) devant un infinitif : partir sans prévenir. « s'en » va avec un verbe pronominal (s'en aller).",
        voirInf: "« voire » signifie « et même ». Pour le verbe, c'est l'infinitif « voir ».",
        toutVoyelle: "« tout » (= tout à fait) reste invariable devant un adjectif féminin qui commence par une voyelle (elle est tout étonnée).",
        plutot: "« plutôt » = assez, de préférence (plutôt bien). « plus tôt » = de meilleure heure.",
        plusTot: "« plus tôt » = de meilleure heure (partir plus tôt). « plutôt » = assez, de préférence.",
        quelQue: "« quel que » s'écrit en deux mots et s'accorde avec le sujet de « être » (quelle que soit ta décision).",
        ma: "Ici, « m'a » (me + a, du verbe avoir), pas le déterminant « ma ».",
        ta: "Ici, « t'a » (te + a, du verbe avoir), pas le déterminant « ta ».",
        lai: "« l'ai » = le/la + ai (je l'ai vu). « lai » est un poème du Moyen Âge.",
        mes: "« mes » est un déterminant (mes amis). Pour l'opposition, c'est « mais ».",
        mesDet: "Devant un nom, c'est le déterminant « mes » (mes amis). « mais » marque l'opposition.",
        ses: "Devant un nom, c'est le déterminant « ses » (ses clés), pas « c'est ».",
        sy: "« s'y » = se + y (il s'y attendait). « si » est une conjonction ou un adverbe.",
        imparfait: "Action habituelle dans le passé : imparfait (je jouais souvent), pas passé simple.",
        futur: "Un repère dans l'avenir (demain…) : futur, « -rai » sans s (je viendrai).",
        conditionnel: "Souhait poli : conditionnel, « -rais » avec un s (j'aimerais bien).",
        adjectifAdverbe: "L'adjectif s'accorde avec le nom, même avec un adverbe entre eux",
        memes: "« -mêmes » s'accorde avec le pronom pluriel (nous-mêmes, eux-mêmes).",
        aucun: "« aucun » ne se met au pluriel que devant un nom toujours pluriel (aucuns frais) : aucune raison.",
        langue: "Les noms de langues s'écrivent avec une minuscule (il parle anglais) ; la majuscule est pour les habitants (les Anglais).",
        quelExclamatif: "Le complément « quel… » est placé avant : le participe s'accorde avec lui (quelle chance nous avons eue).",
        lAvant: "Le pronom « l' » mis pour",
        quelleSubj: "Devant un verbe au subjonctif, c'est « qu'elle » (que + elle) : qu'elle vienne ou non.",
        promis: "« se promettre de », « se permettre de » : le pronom est complément indirect, le participe reste invariable (elle s'est promis de revenir).",
    };
    // « 21an » → 21 ans : nombre collé à un nom de durée, de mesure ou de quantité courant.
    const GLUED_NUMBER = /^(\d+)(ans?|jours?|mois|semaines?|heures?|minutes?|secondes?|euros?|fois|kilos?|mètres?|kilomètres?|personnes?|pages?|lignes?|fichiers?|serveurs?|enfants?|places?)$/iu;
    const INVARIABLE_PLURAL = /[sx]$/;
    // « 12Go », « 20min » → 12 Go, 20 min : nombre collé à une unité (qui ne prend pas de s).
    const GLUED_UNIT = /^(\d+)(Ko|Mo|Go|To|ko|mo|go|to|min|km|kg|cm|mm|ms|Mbps|Gbps)$/u;
    // « le 12novembre » → 12 novembre.
    const GLUED_MONTH = /^(\d{1,2}|1er)(janvier|février|mars|avril|mai|juin|juillet|août|septembre|octobre|novembre|décembre)$/iu;
    // Verbes qui se construisent avec un infinitif : « tu vas l'adorer », « je peux le changer ».
    const INFINITIVE_VERBS = new Set(["aller", "pouvoir", "devoir", "vouloir"]);
    const PRONOUNS_BEFORE_VERB = new Set(["le", "la", "les", "l'", "me", "m'", "te", "t'", "se", "s'", "lui", "leur", "y", "en", "nous", "vous"]);
    const VOWEL_START = /^[aeiouyhàâäéèêëîïôöùûüœæ]/;
    const BE_FORMS = new Set(["suis", "es", "est", "sommes", "êtes", "sont", "étais", "était", "étions", "étiez", "étaient", "serai", "seras", "sera", "serons", "serez", "seront", "serais", "serait", "serions", "seriez", "seraient", "sois", "soit", "soyons", "soyez", "soient", "fus", "fut", "fûmes", "fûtes", "furent", "fût"]);
    const REFLEXIVES = new Set(["se", "s'", "me", "m'", "te", "t'", "nous", "vous"]);
    const NEGATIONS = new Set(["pas", "jamais", "plus", "point", "guère"]);
    // Verbes dont le pronom est complément indirect (se parler = parler à soi / l'un à l'autre) :
    // le participe reste invariable (« elles se sont parlé », « ils se sont succédé »).
    const INDIRECT_PRONOMINAL = new Set(["parler", "téléphoner", "écrire", "succéder", "plaire", "déplaire", "complaire", "rire", "sourire", "nuire", "mentir", "ressembler", "suffire", "convenir", "survivre", "demander", "répondre"]);
    // « nous » et « vous » sont laissés de côté : ils peuvent désigner une seule personne
    // (vous de politesse : « vous vous êtes retourné »).
    const SUBJECT_AGREEMENT = { il: "m:s", elle: "f:s", ils: "m:p", elles: "f:p", nous: "?:p" };
    // Verbes souvent suivis d'un complément direct qui n'est pas le pronom (« se sont dit : … »,
    // « s'est fait mal », « se sont rendu compte ») : on ne propose pas d'accord.
    const OFTEN_INDIRECT = new Set(["dire", "donner", "faire", "laisser", "rendre", "permettre", "promettre", "offrir", "accorder", "envoyer", "acheter", "procurer", "poser", "fixer", "imposer", "partager", "échanger", "jurer", "rappeler", "imaginer", "figurer", "attribuer", "réserver", "souhaiter"]);
    const SI_WORDS = new Set(["si", "s'"]);
    const QUEL = new Set(["quel", "quelle", "quels", "quelles"]);
    const OBJECT_PRONOUNS = new Set(["me", "m'", "te", "t'", "se", "s'", "le", "la", "les", "l'", "lui", "leur", "y", "en", "ne", "n'", "nous", "vous"]);
    const ETRE = new Set(["est", "était", "sera", "serait", "soit", "fut", "sont", "étaient", "seront", "seraient", "soient"]);
    const SUBJECTS = new Set(["je", "j'", "tu", "il", "elle", "on", "nous", "vous", "ils", "elles", "ça", "cela"]);
    // Noms collectifs ou de quantité : l'accord peut se faire avec le complément (« la plupart sont
    // partis ») ; noms de temps qui ouvrent une phrase sans en être le sujet (« ce soir, venez »).
    const COLLECTIVE = new Set(["plupart", "majorité", "minorité", "moitié", "totalité", "reste", "nombre", "foule", "tas", "multitude", "ensemble", "dizaine", "douzaine", "vingtaine", "trentaine", "centaine", "millier", "quantité", "partie", "poignée", "infinité", "masse", "série", "groupe", "équipe", "peu", "personnel", "famille", "couple",
        "huitaine", "quinzaine", "quarantaine", "cinquantaine", "soixantaine", "million", "milliard", "kyrielle", "myriade", "nuée", "flopée", "quart", "tiers"]);
    const TIME_NOUNS = new Set(["matin", "soir", "midi", "minuit", "jour", "journée", "nuit", "soirée", "matinée", "semaine", "mois", "an", "année", "fois", "week-end", "weekend", "après-midi", "veille", "lendemain", "été", "hiver", "printemps", "automne", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche", "heure", "moment", "instant", "siècle", "trimestre"]);
    const TIME_WORDS = new Set(["hier", "aujourd'hui", "demain", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche", "tôt", "tard", "récemment", "longtemps", "ensemble", "plus", "maintenant", "ici", "là", "partout"]);
    const ETRE_FINITE = new Set(["suis", "es", "est", "sommes", "êtes", "sont", "étais", "était", "étions", "étiez", "étaient", "serai", "seras", "sera", "serons", "serez", "seront", "serais", "serait", "serions", "seriez", "seraient", "sois", "soit", "soyons", "soyez", "soient", "fut", "furent", "fût"]);
    const BODY_PARTS = new Set(["cheveux", "mains", "main", "dents", "pieds", "pied", "bras", "jambe", "jambes", "yeux", "visage", "doigt", "doigts", "genou", "genoux", "cou", "tête", "nez", "oreilles", "ongles", "lèvres", "dos", "figure", "barbe", "cheville", "poignet", "épaule"]);
    const S_EN_VERBS = new Set(["aller", "occuper", "souvenir", "servir", "sortir", "charger", "moquer", "plaindre", "douter", "apercevoir", "inquiéter", "méfier", "passer", "tenir", "prendre", "vouloir", "remettre", "débarrasser", "féliciter", "rendre", "faire", "aller", "tirer", "contenter", "approcher", "éloigner", "retourner", "réjouir", "excuser", "foutre", "ficher", "remettre", "mêler", "emparer", "envoler", "enfuir"]);
    // Verbes qui prennent volontiers un partitif pour complément direct (« elle s'est renversé du café
    // dessus », « il s'est versé du vin ») : « se » y est complément indirect, le participe reste invariable.
    const PARTITIVE_VERBS = new Set(["renverser", "verser", "reverser", "acheter", "racheter", "préparer", "commander", "cuisiner", "appliquer", "ajouter", "rajouter", "resservir", "étaler"]);
    const EARLY_VERBS = new Set(["partir", "arriver", "venir", "rentrer", "commencer", "finir", "lever", "coucher", "revenir", "appeler", "prévenir", "terminer", "dire", "savoir", "réveiller", "sortir", "quitter"]);
    const HABIT_WORDS = new Set(["souvent", "toujours", "autrefois", "d'habitude", "habituellement", "parfois", "régulièrement", "fréquemment"]);
    const FUTURE_WORDS = new Set(["demain", "bientôt", "prochain", "prochaine", "prochains", "prochaines", "tard"]);
    const WISH_LEMMAS = new Set(["aimer", "vouloir", "souhaiter", "préférer", "désirer", "adorer"]);
    const LANGUAGES = new Set(["anglais", "français", "japonais", "espagnol", "allemand", "italien", "chinois", "coréen", "russe", "arabe", "portugais", "néerlandais", "suédois", "polonais", "grec", "turc", "hindi", "vietnamien", "thaï", "breton", "basque", "corse", "catalan", "latin", "hébreu"]);
    const LANGUAGE_VERBS = new Set(["parler", "apprendre", "étudier", "enseigner", "comprendre", "lire", "écrire", "traduire", "maîtriser", "pratiquer", "baragouiner"]);
    const COLORS = new Set(["noir", "blanc", "bleu", "rouge", "vert", "jaune", "gris", "brun", "rose", "violet", "orange", "marron", "beige", "doré", "argenté"]);
    // Noms suivis d'une complétive (« l'impression que tu as compris ») : « que » n'y est pas un relatif.
    const COMPLETIVE_NOUNS = new Set(["impression", "idée", "sentiment", "fait", "preuve", "espoir", "certitude", "peur", "crainte", "conviction", "nouvelle", "information", "hypothèse", "assurance", "garantie", "illusion", "intuition", "soupçon", "doute", "chance", "possibilité", "probabilité", "risque", "condition", "envie", "honte", "avis", "opinion", "signe", "rumeur", "promesse", "annonce", "confirmation", "constat", "affirmation", "raison", "manière", "façon"]);
    const ATTRIBUTE_ADVERBS = new Set(["très", "trop", "assez", "vraiment", "souvent", "toujours", "si", "plus", "moins", "bien", "déjà", "encore", "pas", "jamais", "plutôt", "parfois", "aussi", "particulièrement", "complètement", "totalement", "presque", "peu", "un", "tellement", "enfin", "désormais", "maintenant", "ensuite", "point", "guère", "fort", "tous", "toutes"]);
    const A_INFINITIVE_VERBS = new Set(["penser", "commencer", "continuer", "arriver", "aider", "apprendre", "réussir", "chercher", "servir", "tenir", "hésiter", "parvenir", "renoncer", "inviter", "encourager", "obliger", "autoriser", "consister", "viser", "tendre", "habituer", "préparer", "décider", "songer", "s'amuser", "amuser", "passer", "rester", "avoir"]);
    const TAKES_INFINITIVE = new Set(["vouloir", "pouvoir", "devoir", "savoir", "aimer", "préférer", "oser", "décider", "essayer", "commencer", "finir", "oublier", "apprendre", "penser", "croire", "espérer", "souhaiter", "faillir", "laisser", "faire", "entendre", "voir", "regarder", "sentir", "envoyer", "emmener", "aller", "venir", "devoir", "réussir", "chercher", "accepter", "refuser", "promettre", "demander", "permettre", "proposer", "continuer", "arrêter", "cesser", "tenter", "prévoir", "choisir"]);
    const NO_QUE_AGREEMENT = new Set(["coûter", "valoir", "peser", "mesurer", "durer", "vivre", "courir", "régner", "dormir", "marcher", "falloir", "pouvoir", "devoir", "vouloir", "savoir", "être", "faire", "laisser", "croire", "penser", "dire", "permettre", "promettre"]);

    function tokenize(line) {
        const tokens = [];
        for (const match of line.matchAll(TOKEN)) {
            const text = match[0];
            tokens.push({
                text,
                lower: text.toLowerCase().replace("’", "'"),
                start: match.index,
                end: match.index + text.length,
                punct: PUNCT.test(text),
            });
        }
        return tokens;
    }

    function create(getMorph) {
        const cache = new Map();
        function morph(token) {
            if (!token || token.punct) {
                return [];
            }
            const word = token.text.replace("’", "'");
            if (!cache.has(word)) {
                let result = getMorph(word) ?? [];
                if (result.length === 0 && word !== word.toLowerCase()) {
                    result = getMorph(word.toLowerCase()) ?? [];
                }
                if (cache.size > 5000) {
                    cache.clear();
                }
                cache.set(word, result);
            }
            return cache.get(word);
        }
        const has = (token, re) => morph(token).some((m) => re.test(m));
        const isParticiple = (token) => !!token && !NOT_PARTICIPLE.has(token.lower) && has(token, /:Q/);
        const isFiniteVerb = (token) => has(token, /:V[^/]*:(Ip|Iq|Is|If|K)[^/]*:3s/);
        const isAdverb = (token) => has(token, /:W/);
        const isPureAdjective = (token) => has(token, /:A/) && !has(token, /:N/);
        const hasFemSingNounOrAdj = (token) => morph(token).some((m) => /:[NA]/.test(m) && /:[fe]/.test(m) && /:[si]/.test(m));
        const hasPlural = (token) => morph(token).some((m) => /:[NAQ]/.test(m) && /:p/.test(m));
        const singularAdjectiveOnly = (token) => {
            const forms = morph(token).filter((m) => /:[AQ]/.test(m));
            return forms.length > 0 && forms.every((m) => /:s/.test(m)) && !hasPlural(token);
        };
        const isAcronym = (token) => token && !token.punct && token.text.length >= 2 && token.text === token.text.toUpperCase() && /\p{Lu}/u.test(token.text);

        // Nom du nombre demandé ("s", "p", ou null pour indifférent), qui n'est pas aussi un participe
        // (« un document imprimé et signé »). Un sigle (VLAN, DNS) compte comme un nom.
        function noun(token, number) {
            if (isAcronym(token)) {
                return true;
            }
            const numberRe = number === "s" ? /:[si]/ : number === "p" ? /:[pi]/ : /./;
            return morph(token).some((m) => /:N/.test(m) && numberRe.test(m)) && !morph(token).some((m) => /:Q/.test(m) && !/:N/.test(m));
        }

        // Le mot avant un groupe nominal n'est pas une préposition (« Après les cours on… »).
        const notAfterPreposition = (tokens, j) => j < 0 || tokens[j].punct || !PREPOSITIONS.has(tokens[j].lower);

        const ALL_DETS = new Set([...DET_SING, ...DET_PLUR, "du"]);

        // Groupe « dét (adj) nom (SIGLE) » qui se termine en i - 1, du nombre demandé
        // ("s", "p" ou null pour indifférent). Renvoie l'indice de son premier mot, ou -1.
        function simpleNounPhrase(tokens, i, number, needDeterminer = true) {
            let j = i - 1;
            if (isAcronym(tokens[j]) && j > 0 && noun(tokens[j - 1], number)) {
                j--;
            }
            const head = tokens[j];
            const dets = number === "s" ? DET_SING : number === "p" ? DET_PLUR : ALL_DETS;
            // Juste après un déterminant, un mot qui peut être un nom en est un (« le bus », même si
            // « bus » est aussi un participe de boire).
            const numberRe = number === "s" ? /:[si]/ : number === "p" ? /:[pi]/ : /./;
            // Un mot inconnu du dictionnaire juste après un déterminant est un nom (« les switchs »).
            const unknownNoun = head && !head.punct && /^\p{Ll}[\p{L}-]{2,}$/u.test(head.text) && morph(head).length === 0;
            const nounAfterDet = head && !head.punct && (dets.has(tokens[j - 1]?.lower) && (morph(head).some((m) => /:N/.test(m) && numberRe.test(m)) || unknownNoun)
                || (unknownNoun && tokens[j - 1] && has(tokens[j - 1], /:A/) && dets.has(tokens[j - 2]?.lower)));
            if (!head || head.punct || !(noun(head, number) || nounAfterDet)) {
                return -1;
            }
            let k = j - 1;
            if (tokens[k] && !tokens[k].punct && (isPureAdjective(tokens[k]) || (unknownNoun && has(tokens[k], /:A/))) && dets.has(tokens[k - 1]?.lower)) {
                k--;
            }
            if (tokens[k] && dets.has(tokens[k].lower)) {
                return k;
            }
            return needDeterminer ? -1 : j;
        }

        // Groupe nominal sujet qui se termine en i - 1 : « le serveur », « le vieux serveur DNS »,
        // « les serveurs de production », « Marc ». Jamais après une préposition (« Après les cours on… »).
        function nounPhraseBefore(tokens, i, number, allowAdjective = true) {
            const head = tokens[i - 1];
            // « le technicien surpris », « les serveurs neufs » : un adjectif après le nom.
            if (allowAdjective && head && !head.punct && has(head, /:[AQ]/) && (!noun(head, null) || noun(tokens[i - 2], null)) && i >= 3) {
                const numberRe = number === "s" ? /:[AQ][^/]*:[si]/ : number === "p" ? /:[AQ][^/]*:[pi]/ : /:[AQ]/;
                const inner = simpleNounPhrase(tokens, i - 1, number);
                if (has(head, numberRe) && inner >= 0 && clauseStart(tokens, inner) && !coordinated(tokens, inner)) {
                    return true;
                }
            }
            if (number === "s" && head && !head.punct && /^\p{Lu}/u.test(head.text) && has(head, /:M/) && clauseStart(tokens, i - 1)) {
                return true;
            }
            let start = simpleNounPhrase(tokens, i, number);
            if (start < 0) {
                // Complément du nom : « [les serveurs] de production », « [la sauvegarde] de la base ».
                const complement = simpleNounPhrase(tokens, i, null, false);
                let de = -1;
                if (complement > 0 && ["du", "des"].includes(tokens[complement].lower)) {
                    de = complement;
                } else if (complement > 0 && ["de", "d'"].includes(tokens[complement - 1].lower)) {
                    de = complement - 1;
                }
                start = de > 0 ? simpleNounPhrase(tokens, de, number) : -1;
            }
            return start >= 0 && notAfterPreposition(tokens, start - 1);
        }

        const clauseStart = (tokens, i) => i === 0 || tokens[i - 1].punct || CLAUSE_WORDS.has(tokens[i - 1].lower);
        // Groupe coordonné (« le chat et le chien », « son courage, son ardeur ») : l'accord se fait
        // avec l'ensemble, pas avec le dernier groupe.
        const coordinated = (tokens, start) => start > 0 && (["et", "ou", "ni", "comme", ",", "&"].includes(tokens[start - 1].lower) || tokens[start - 1].text === ",");
        const endOrPunct = (token) => !token || token.punct;

        function ruleSa(tokens, i) {
            const next = tokens[i + 1];
            if (i > 0 && (DET_SING.has(tokens[i - 1].lower) || DET_PLUR.has(tokens[i - 1].lower))) {
                return false;  // « la SA »
            }
            if (endOrPunct(next)) {
                // « Tu as vu sa ? » ; mais « et sa « côte » signifiant… » : un guillemet ouvre le nom cité.
                const opensQuote = next && /^[«"“(]$/.test(next.text) && tokens[i + 2] && !tokens[i + 2].punct;
                return i > 0 && !tokens[i - 1].punct && !opensQuote;
            }
            if (AFTER_CA.has(next.lower)) {
                return true;
            }
            if (morph(next).length === 0) {
                return false;
            }
            if (isFiniteVerb(next) && !hasFemSingNounOrAdj(next)) {
                return true;
            }
            // « Sa marche pas » (verbe) / « Sa marche quotidienne » (nom). Juste après un verbe (« donner sa
            // confiance trop tôt »), c'est le déterminant d'un complément.
            const afterVerb = i > 0 && !tokens[i - 1].punct && !CLAUSE_WORDS.has(tokens[i - 1].lower) && has(tokens[i - 1], /:V/);
            if (isFiniteVerb(next) && !afterVerb) {
                const after = tokens[i + 2];
                if (after && NEGATION.has(after.lower)) {
                    return true;
                }
                if (after && (SOFT_NEGATION.has(after.lower) || CA_ADVERBS.has(after.lower))) {
                    const third = tokens[i + 3];
                    return endOrPunct(third) || !has(third, /:A/);
                }
            }
            return false;
        }

        function subject3s(tokens, i) {
            const prev = tokens[i - 1];
            return prev && (SUBJECT_3S.has(prev.lower) || ["ça", "cela"].includes(prev.lower));
        }

        function ruleEt(tokens, i) {
            const prev = tokens[i - 1];
            const next = tokens[i + 1];
            if (!prev || endOrPunct(next)) {
                return false;
            }
            const pronoun = subject3s(tokens, i) && clauseStart(tokens, i - 1);
            // Sans l'extension « nom + adjectif » : « un document imprimé et signé » coordonne deux participes.
            if (!pronoun && !nounPhraseBefore(tokens, i, "s", false)) {
                return false;
            }
            // Groupe nominal complément d'un verbe (« Prenez un numéro et faites la queue », « j'ai fait
            // mon lit et réparé le moulin ») : ce n'est pas le sujet d'un « est ».
            if (!pronoun) {
                let d = i - 1;
                while (d > 0 && i - d < 5 && !tokens[d].punct && !ALL_DETS.has(tokens[d].lower)) {
                    d--;
                }
                const before = ALL_DETS.has(tokens[d]?.lower) ? tokens[d - 1] : null;
                if (before && !before.punct && !PREPOSITIONS.has(before.lower) && has(before, /:V[^/]*:(Ip|Iq|Is|If|K|S|E|Q)/)) {
                    return false;
                }
            }
            // « J'ai changé le câble et remis la carte » : le groupe nominal est le complément d'un
            // participe conjugué avec avoir ou être ; « et » coordonne deux participes (campagne 10).
            if (!pronoun && objectOfCompoundVerb(tokens, i)) {
                return false;
            }
            // Avec « est », le participe s'accorde avec ce sujet singulier (« on » admet le pluriel) :
            // « faites » n'en est pas un.
            const singularParticiple = (t) => pronoun && tokens[i - 1].lower === "on" || morph(t).some((m) => /:Q/.test(m) && /:[si]/.test(m));
            if (isParticiple(next)) {
                return singularParticiple(next);
            }
            // « La troisième et plus importante idée » : l'adjectif précède un nom, il est épithète.
            if (isAdverb(next) && next.lower !== "pas" && tokens[i + 2] && (isParticiple(tokens[i + 2]) || has(tokens[i + 2], /:A/))) {
                return !noun(tokens[i + 3], null) && (!isParticiple(tokens[i + 2]) || singularParticiple(tokens[i + 2]));
            }
            // « Elle et contente » ; mais « Elle et maman », « elle et moi » restent justes.
            return pronoun && has(next, /:A/) && !has(next, /:G/);
        }

        // Dans la proposition qui finit en i - 1, un participe (ou un infinitif mis pour lui, « j'ai
        // changer ») juste après « avoir » ou « être » : le groupe nominal qui suit en est le complément.
        const CLAUSE_LINKS = new Set(["que", "qu'", "qui", "si", "quand", "lorsque", "lorsqu'", "mais", "car", "donc", "puis", "et", "ou", "dont", "où"]);
        function objectOfCompoundVerb(tokens, i) {
            const aux = (t) => !!t && (AVOIR_FORMS.has(t.lower) || ETRE_FINITE.has(t.lower));
            for (let k = i - 1; k > 0 && !tokens[k].punct && !CLAUSE_LINKS.has(tokens[k].lower); k--) {
                if (has(tokens[k], /:[QY]/) && !ALL_DETS.has(tokens[k - 1].lower) && (aux(tokens[k - 1]) || (isAdverb(tokens[k - 1]) && aux(tokens[k - 2])))) {
                    return true;
                }
            }
            return false;
        }

        function ruleA(tokens, i) {
            const prev = tokens[i - 1];
            const next = tokens[i + 1];
            if (!prev || endOrPunct(next) || RELATIVE.has(next.lower)) {
                return false;  // « elle à qui nous avons… »
            }
            if (next.lower === "point") {
                return false;  // « un steak à point », « à point nommé » (pas le participe de poindre)
            }
            if (SUBJECT_3S.has(prev.lower) && clauseStart(tokens, i - 1)) {
                return true;
            }
            if (prev.lower === "y" && SUBJECT_3S.has(tokens[i - 2]?.lower)) {
                return true;  // « il y à »
            }
            if (prev.lower === "qui" && isParticiple(next)) {
                return true;
            }
            if (!nounPhraseBefore(tokens, i, "s")) {
                return false;
            }
            // « la résine à enfin bien durci » : des adverbes peuvent séparer « a » du participe.
            let k = i + 1;
            while (k < i + 4 && tokens[k] && isAdverb(tokens[k]) && !has(tokens[k], /:Q/) && !["pas", "plus", "point"].includes(tokens[k].lower)) {
                k++;
            }
            if (tokens[k]?.lower === "été") {
                return true;  // « la base à été migrée », « la sortie à encore été repoussée »
            }
            if (!isParticiple(tokens[k]) || ["de", "d'"].includes(tokens[k + 1]?.lower)) {
                return false;
            }
            // Participe qui est aussi un nom (« rendu », « fait », « perdu ») : seulement suivi d'un
            // déterminant, d'un pronom, d'un adverbe ou de la fin (« le cousin à perdu la maison »).
            const after = tokens[k + 1];
            return !has(tokens[k], /:N/) || (after?.punct && /^[,;:)]$/.test(after.text)) || (!endOrPunct(after) && (ALL_DETS.has(after.lower) || OBJECT_PRONOUNS.has(after.lower) || isAdverb(after) || TIME_WORDS.has(after.lower)));
        }

        // Après « a » (avoir) sans complément placé avant, le participe reste au masculin singulier :
        // « la résine à durcie » → a durci. Renvoie [indice du participe, forme juste] ou null.
        function participleAfterAvoir(tokens, i) {
            let k = i + 1;
            while (tokens[k] && isAdverb(tokens[k]) && !has(tokens[k], /:Q/) && k < i + 4) {
                k++;
            }
            const entry = tokens[k] && participleEntry(tokens[k]);
            if (!entry || !hasConj || tokens.slice(0, i).some((t) => ["que", "qu'", "l'", "la", "les", "le"].includes(t.lower) && !DET_SING.has(t.lower) && !DET_PLUR.has(t.lower))) {
                return null;
            }
            const invariable = conj.getConj(lemmaOf(entry), ":Q", ":m:s");
            return invariable && invariable !== tokens[k].lower ? [k, invariable] : null;
        }

        function ruleCest(tokens, i) {
            if (!clauseStart(tokens, i)) {
                return false;
            }
            const next = tokens[i + 1];
            if (endOrPunct(next)) {
                return false;
            }
            if (AFTER_CEST.has(next.lower)) {
                return true;
            }
            const after = tokens[i + 2];
            if (next.lower === "pas" || (isAdverb(next) && !has(next, /:[NA][^/]*:[pi]/))) {
                // « Ces pas grave » oui ; « Ses pas résonnaient », « ces pas lourds », « ces très beaux » non.
                return !!after && !after.punct && !hasPlural(after) && (AFTER_CEST.has(after.lower) || has(after, /:[AQW]/));
            }
            // « Ces génial », « Ces fini » ; un mot qui peut être un nom (« ces étudiant sont… ») seulement en fin de phrase.
            return singularAdjectiveOnly(next) && (!has(next, /:N/) || endOrPunct(tokens[i + 2]));
        }

        // Adverbes qui peuvent séparer « s'est » du participe : « c'est bien passé » → s'est bien passé.
        const SEST_ADVERBS = new Set(["bien", "mal", "déjà", "vite", "encore", "toujours", "finalement", "enfin", "aussi", "très"]);
        const pronominalVerb = (token) => {
            const entry = participleEntry(token);
            return !!entry && hasConj && /^.{5}[pqr]/.test(conj.getVtyp(lemmaOf(entry)) || "");
        };

        function ruleSest(tokens, i) {
            let next = tokens[i + 1];
            if (next && SEST_ADVERBS.has(next.lower) && isParticiple(tokens[i + 2]) && pronominalVerb(tokens[i + 2])) {
                next = tokens[i + 2];
            }
            if (endOrPunct(next) || !isParticiple(next)) {
                return false;
            }
            // « … c'est bien passée » : après « c'est », un adjectif serait au masculin singulier ;
            // un participe accordé au féminin ou au pluriel d'un verbe pronominal appelle « s'est ».
            if (tokens[i].lower === "c'" && pronominalVerb(next) && morph(next).some((m) => /:Q/.test(m) && /:(f|p)/.test(m)) && !morph(next).some((m) => /:Q/.test(m) && /:m:s/.test(m))) {
                return true;
            }
            const prev = tokens[i - 1];
            if (prev && (subject3s(tokens, i) || prev.lower === "qui")) {
                return true;
            }
            return nounPhraseBefore(tokens, i, "s");
        }

        function ruleOnt(tokens, i) {
            const prev = tokens[i - 1];
            const next = tokens[i + 1];
            if (!prev || endOrPunct(next)) {
                return false;
            }
            if (["ils", "elles"].includes(prev.lower)) {
                return true;
            }
            if (!nounPhraseBefore(tokens, i, "p")) {
                return false;
            }
            return AFTER_ONT.has(next.lower) || (isParticiple(next) && !has(next, /:V[^/]*:(Ip|Iq|Is|If|K)/));
        }

        // « Je pense quel viendra » → qu'elle ; « Je sais quel temps il fait » reste juste.
        function ruleQuel(tokens, i) {
            const prev = tokens[i - 1];
            const next = tokens[i + 1];
            if (!prev || prev.punct || endOrPunct(next) || clauseStart(tokens, i)) {
                return false;
            }
            if (!has(prev, /:V[^/]*:(Ip|Iq|If|K)/) && prev.lower !== "parce") {
                return false;
            }
            // « Je sais quelle en est la cause » : « quel » interrogatif, sujet inversé après « être ».
            if (OBJECT_PRONOUNS.has(next.lower) && !(BE_FORMS.has(tokens[i + 2]?.lower ?? "") && ALL_DETS.has(tokens[i + 3]?.lower ?? ""))) {
                return true;
            }
            if (ETRE.has(next.lower)) {
                const after = tokens[i + 2];
                return !!after && !after.punct && (isParticiple(after) || has(after, /:A/)) && !has(after, /:D/);
            }
            return has(next, /:V[^/]*:(Ip|Iq|If|K|Sp)/) && !has(next, /:[NA]/);
        }

        // « Il ni a plus rien » → n'y ; « ni lui ni elle » reste juste.
        function ruleNi(tokens, i) {
            const prev = tokens[i - 1];
            const next = tokens[i + 1];
            if (endOrPunct(next)) {
                return false;
            }
            // « Ni pense plus » → N'y : en tête de phrase, devant un verbe, sans autre « ni ».
            if (clauseStart(tokens, i) && (!prev || prev.punct)) {
                let end = i + 1;
                while (end < tokens.length && !/[.!?;]/.test(tokens[end].text)) {
                    end++;
                }
                return has(next, /:V[^/]*:(Ip|Iq|If|K|Sp|E)/) && !has(next, /:[NAD]/) && !tokens.slice(i + 1, end).some((t) => t.lower === "ni");
            }
            if (!prev || !SUBJECTS.has(prev.lower)) {
                return false;
            }
            for (let k = i - 1; k >= 0 && !tokens[k].punct; k--) {
                if (tokens[k].lower === "ni") {
                    return false;  // énumération « ni il ni… »
                }
            }
            // Après un pronom sujet, un mot qui peut être un verbe conjugué en est un (« a », « pense »).
            return has(next, /:V[^/]*:(Ip|Iq|If|K|Sp)/);
        }

        // « Mes parents son arrivés », « Les supports son trop fins » → sont ; « Ce son les… » → Ce sont.
        function ruleSon(tokens, i) {
            const prev = tokens[i - 1];
            const next = tokens[i + 1];
            if (!prev || endOrPunct(next)) {
                return false;
            }
            if (prev.lower === "ce" && clauseStart(tokens, i - 1)) {
                return DET_PLUR.has(next.lower) || ["eux", "elles"].includes(next.lower);
            }
            if (["ils", "elles"].includes(prev.lower) && clauseStart(tokens, i - 1)) {
                return true;  // « ils son… » : jamais le déterminant
            }
            if (!nounPhraseBefore(tokens, i, "p")) {
                return false;
            }
            let k = i + 1;
            while (k < i + 3 && tokens[k] && isAdverb(tokens[k]) && !has(tokens[k], /:[NAQ]/)) {
                k++;
            }
            const word = tokens[k];
            if (endOrPunct(word)) {
                return false;
            }
            // Après un adverbe, un adjectif (« son trop fins ») ; sinon un adjectif ou participe au
            // pluriel, que le déterminant « son » ne peut pas précéder (« son arrivés »).
            if (k > i + 1) {
                return has(word, /:[AQ]/) && endOrPunct(tokens[k + 1]);
            }
            return hasPlural(word) && has(word, /:[AQ]/) && !morph(word).some((m) => /:N/.test(m) && /:[si]/.test(m));
        }

        // « Il ce lève », « Ma cliente ce couche » → se.
        function ruleCe(tokens, i) {
            const prev = tokens[i - 1];
            const next = tokens[i + 1];
            if (!prev || endOrPunct(next) || ETRE_FINITE.has(next.lower) || !has(next, /:V[^/]*:(Ip|Iq|Is|If|K|Sp)/)) {
                return false;
            }
            if (["il", "elle", "on", "ils", "elles"].includes(prev.lower) && clauseStart(tokens, i - 1)) {
                return true;
            }
            if (!nounPhraseBefore(tokens, i, null)) {
                return false;
            }
            // « le directeur ce soir… » : « ce » + nom ou adjectif masculin singulier est un déterminant.
            return !morph(next).some((m) => /:[NA]/.test(m) && /:[me]:[si]/.test(m));
        }

        // « Tu sais ou j'ai mis… », « d'ou vient… », « là ou tu veux », « Ou est le chargeur ? » → où.
        const OU_VERBS = new Set(["savoir", "demander", "ignorer", "deviner", "indiquer", "montrer", "expliquer", "comprendre", "oublier", "voir", "dire", "préciser", "découvrir", "regarder"]);
        const OU_NOT_AFTER = new Set(["bien", "alors", "plutôt", "non", "pas", "encore", "même", "sinon", "presque", "moins", "plus"]);
        function ruleOu(tokens, i, line) {
            const prev = tokens[i - 1];
            const next = tokens[i + 1];
            if (endOrPunct(next) || OU_NOT_AFTER.has(next.lower)) {
                return false;
            }
            const subjectNext = SUBJECTS.has(next.lower) || ["c'", "se", "s'", "ce", "les", "la", "le", "l'"].includes(next.lower) || has(next, /:V[^/]*:(Ip|Iq|If|K)/);
            if (prev && ["d'", "jusqu'"].includes(prev.lower)) {
                return true;
            }
            if (prev && prev.lower === "par") {
                return subjectNext && !ALL_DETS.has(next.lower);
            }
            // Une alternative « ou … ou … » dans la même phrase : on ne dit rien.
            let end = i + 1;
            while (end < tokens.length && !/[.!?;]/.test(tokens[end].text)) {
                end++;
            }
            const sentence = tokens.slice(i + 1, end);
            if (sentence.some((t) => t.lower === "ou")) {
                return false;
            }
            // « …, ou est-ce qu'on doit… ? » : seconde branche d'une question alternative.
            if (prev?.text === "," && /^est-ce$/.test(next.lower)) {
                return false;
            }
            if (clauseStart(tokens, i) && tokens[end]?.text === "?") {
                return (has(next, /:V[^/]*:(Ip|If|K)/) && !has(next, /:[NA]/)) || ["se", "s'"].includes(next.lower) || /^(est|sont|va|vas|vont|était|étaient)-?/.test(next.lower);
            }
            // Verbe de savoir ou de question juste avant (« sais », « ne sais pas », « dis-moi »).
            let v = i - 1;
            if (v >= 0 && ["pas", "plus", "jamais", "vraiment", "bien", "toujours", "trop"].includes(tokens[v].lower)) {
                v--;
            }
            const verbToken = tokens[v];
            if (!verbToken || verbToken.punct) {
                return false;
            }
            const base = verbToken.text.replace(/-(moi|nous|lui|leur|toi)$/i, "");
            const lemmas = morph({ text: base, punct: false }).filter((m) => /:V/.test(m)).map(lemmaOf);
            if (!lemmas.some((l) => OU_VERBS.has(l)) || !subjectNext) {
                return false;
            }
            // Deux participes (« ce qu'ils ont dit ou fait ») ou deux verbes à la même personne, autre que
            // la 3e (« si vous voyez ou entendez quelque chose ») : « ou » les coordonne. Après « où », un
            // verbe sans sujet devant lui est à la 3e personne (« sais-tu où vont les enfants »).
            if ((isParticiple(verbToken) && isParticiple(next)) || (has(next, /:V[^/]*:(Ip|Iq|If|K)[^/]*:[12][sp]/) && !has(next, /:V[^/]*:(Ip|Iq|If|K)[^/]*:3[sp]/) && !SUBJECTS.has(next.lower))) {
                return false;
            }
            // « je le dis ou je me tais » : complément avant le verbe, ou même verbe répété : alternative.
            if (["le", "la", "les", "l'"].includes(tokens[v - 1]?.lower) && base === verbToken.text) {
                return false;
            }
            return !sentence.some((t) => morph(t).some((m) => /:V/.test(m) && lemmas.includes(lemmaOf(m))));
        }

        // Adjectif ou participe à la forme demandée (« content » → contentes).
        function inflectAdjective(token, gender, number) {
            const entry = morph(token).find((m) => /:Q/.test(m)) ?? morph(token).find((m) => /:A/.test(m));
            if (!entry) {
                return null;
            }
            const lemma = lemmaOf(entry);
            if (/:Q/.test(entry) && hasConj) {
                return conj.getConj(lemma, ":Q", `:${gender}:${number}`) || null;
            }
            if (typeof suggFemSing === "undefined") {
                return null;
            }
            const first = (list) => String(list || "").split("|")[0];
            const form = gender === "f"
                ? first(number === "p" ? suggFemPlur(lemma) : suggFemSing(lemma))
                : number === "p" ? first(suggMasPlur(lemma)) || (/[sx]$/.test(lemma) ? lemma : `${lemma}s`) : lemma;
            return form && morph({ text: form, punct: false }).some((m) => /:[AQ]/.test(m) && new RegExp(`:[${gender}e]:[${number}i]`).test(m)) ? form : null;
        }

        // Sujet d'un verbe « être » placé en k : « elles », « la cliente », « les serveurs neufs ».
        // « je », « tu », « nous » : genre inconnu (« ? »). Renvoie « f:p »… ou null.
        function attributeSubject(tokens, k) {
            let s = k - 1;
            if (s >= 0 && ["m'", "t'", "lui", "leur", "y", "en"].includes(tokens[s].lower)) {
                s--;
            }
            if (s >= 0 && ["ne", "n'"].includes(tokens[s].lower)) {
                s--;
            }
            const subject = tokens[s];
            if (!subject || subject.punct || subject.text.length < 2) {
                return null;  // « la variable x est constante »
            }
            const pronoun = { il: "m:s", elle: "f:s", ils: "m:p", elles: "f:p", je: "?:s", "j'": "?:s", tu: "?:s", nous: "?:p" }[subject.lower];
            if (pronoun) {
                return clauseStart(tokens, s) && !coordinated(tokens, s) ? pronoun : null;
            }
            let head = s;
            if (has(subject, /:[AQ]/) && s > 0 && noun(tokens[s - 1], null) && simpleNounPhrase(tokens, s, null) >= 0) {
                head = s - 1;
            }
            if (COLLECTIVE.has(tokens[head].lower) || isAcronym(tokens[head])) {
                return null;
            }
            const start = simpleNounPhrase(tokens, head + 1, null);
            if (start < 0 || coordinated(tokens, start)) {
                return null;
            }
            return subjectAgreement(tokens, head);
        }

        // « Ces portes seront trop vide », « La voisine surprise est descendu » → vides, descendue.
        function ruleAttribute(tokens, i, push) {
            const token = tokens[i];
            if (NOT_PARTICIPLE.has(token.lower) || !has(token, /:[AQ]/) || /^\p{Lu}/u.test(token.text) || has(token, /:[WRGDB]/) || ["bel", "nouvel", "vieil", "fol", "mol"].includes(token.lower)) {
                return;  // « juste », « même », « sur » (adverbe, préposition) ; « bel et bien »
            }
            const following = tokens[i + 1];
            // « ils sont autre chose », « dernier cri », « bleu saphir », « noir de jais » : l'adjectif porte sur ce qui suit.
            if (following && !following.punct && (has(following, /:N/) || (COLORS.has(token.lower) && ["de", "d'"].includes(following.lower)))) {
                return;
            }
            if (["entendu", "sûr", "sûrs"].includes(token.lower) && tokens[i - 1]?.lower === "bien") {
                return;
            }
            let k = i - 1;
            while (k >= 0 && k > i - 4 && ATTRIBUTE_ADVERBS.has(tokens[k].lower)) {
                k--;
            }
            if (k < 0 || !ETRE_FINITE.has(tokens[k].lower) || ["tout", "toute", "toutes"].includes(tokens[i - 1].lower)) {
                return;
            }
            if (tokens.slice(k + 1, i).some((t, j, list) => t.lower === "un" && list[j + 1]?.lower !== "peu")) {
                return;
            }
            const agreement = attributeSubject(tokens, k);
            if (!agreement) {
                return;
            }
            const [gender, number] = agreement.split(":");
            // « elle sont parties » : le verbe ne va pas avec le sujet, l'accord est incertain.
            const plural = ["sommes", "êtes", "sont", "étions", "étiez", "étaient", "serons", "serez", "seront", "serions", "seriez", "seraient", "soyons", "soyez", "soient", "furent"].includes(tokens[k].lower);
            if (plural !== (number === "p")) {
                return;
            }
            const fits = morph(token).filter((m) => /:[AQ]/.test(m)).some((m) => {
                const genderOk = gender === "?" || new RegExp(`:[${gender}e]:`).test(m);
                return genderOk && new RegExp(`:[mfe]:[${number}i]`).test(m);
            });
            if (fits) {
                return;
            }
            const genders = gender === "?" ? ["m", "f"] : [gender];
            const forms = [...new Set(genders.map((g) => inflectAdjective(token, g, number)).filter((f) => f && f !== token.lower))];
            if (forms.length) {
                push(token, token.end, forms, `${MESSAGES.attribut} : « ${forms[0]} ».`, "accord_attribut", "accord");
            }
        }

        // « La figurine qu'ils m'ont offert » → offerte : nom + que + sujet + avoir + participe.
        function ruleRelativeParticiple(tokens, i, push, vetoes = []) {
            const entry = participleEntry(tokens[i]);
            if (!entry || !hasConj || NOT_PARTICIPLE.has(tokens[i].lower)) {
                return;
            }
            const lemma = lemmaOf(entry);
            // « Les années qu'il a vécu à Tokyo » : durée ou mesure, pas un complément direct.
            if (["vivre", "durer", "coûter", "valoir", "peser", "mesurer", "courir", "dormir", "régner", "marcher"].includes(lemma) && tokens.slice(Math.max(0, i - 6), i).some((t) => ["que", "qu'"].includes(t.lower))) {
                vetoes.push({ start: tokens[i].start, end: tokens[i].end });
            }
            if (NO_QUE_AGREEMENT.has(lemma) || !/^.{3}t/.test(conj.getVtyp(lemma) || "")) {
                return;
            }
            const next = tokens[i + 1];
            // « que » n'est complément du participe que si rien ne le remplace après : pas de complément
            // direct (« que j'ai découvert le pot »), pas de « de/à + infinitif » (« que j'ai essayé de
            // lire »), pas d'infinitif (« qu'il a fait construire »).
            const placeNext = next && ["au", "aux", "à"].includes(next.lower) && tokens[i + 2] && !has(tokens[i + 2], /:Y/) && !OBJECT_PRONOUNS.has(tokens[i + 2].lower);
            const mainResumes = next && OBJECT_PRONOUNS.has(next.lower) && tokens[i + 2] && has(tokens[i + 2], /:V[^/]*:(Ip|Iq|If|K)/) && !has(tokens[i + 2], /:N/);
            // « tu as passé beaucoup de tes vacances » : l'adverbe ouvre un complément direct.
            const quantityObject = next && isAdverb(next) && ["de", "d'"].includes(tokens[i + 2]?.lower);
            if (next && !next.punct && !ETRE_FINITE.has(next.lower) && !placeNext && !mainResumes && !["et", "mais", "ou", "hier", "aujourd'hui", "avant", "après", "pendant", "depuis", "pour", "avec", "dans", "sur", "chez", "sans", "par", "en"].includes(next.lower) && !(isAdverb(next) && !has(next, /:[NDR]/) && !quantityObject) && !isTimeComplement(tokens, i + 1)) {
                return;
            }
            let k = i - 1;
            while (k >= 0 && ["pas", "plus", "jamais", "bien", "déjà", "toujours", "souvent", "enfin", "finalement", "même", "aussi"].includes(tokens[k].lower)) {
                k--;
            }
            if (k < 0 || !AVOIR_FORMS.has(tokens[k].lower)) {
                return;
            }
            k--;
            if (k >= 0 && ["m'", "t'", "lui", "leur"].includes(tokens[k].lower)) {
                k--;
            }
            if (k >= 0 && ["ne", "n'"].includes(tokens[k].lower)) {
                k--;
            }
            if (k >= 0 && ["m'", "t'", "lui", "leur"].includes(tokens[k].lower)) {
                k--;
            }
            const subject = tokens[k];
            if (!subject || subject.punct) {
                return;
            }
            let subjectStart = -1;
            if (SUBJECTS.has(subject.lower) && !["ça", "cela"].includes(subject.lower)) {
                subjectStart = k;
            } else if (/^\p{Lu}/u.test(subject.text) && has(subject, /:M/)) {
                subjectStart = k;
            } else {
                let head = k;
                if (has(subject, /:[AQ]/) && k > 0 && noun(tokens[k - 1], null) && simpleNounPhrase(tokens, k, null) >= 0) {
                    head = k - 1;
                }
                subjectStart = simpleNounPhrase(tokens, head + 1, null);
            }
            // Campagne 10 : « la facture que l'on m'a remis » → remise (« l'on » = on).
            if (subjectStart > 1 && tokens[subjectStart].lower === "on" && tokens[subjectStart - 1].lower === "l'") {
                subjectStart--;
            }
            if (subjectStart < 1 || !["que", "qu'"].includes(tokens[subjectStart - 1].lower)) {
                return;
            }
            const nounIndex = subjectStart - 2;
            const nounToken = tokens[nounIndex];
            const start = nounToken ? simpleNounPhrase(tokens, nounIndex + 1, null) : -1;
            if (start < 0 || ["de", "d'", "du", "des"].includes(tokens[start - 1]?.lower) || COLLECTIVE.has(nounToken.lower) || isAcronym(nounToken)
                || coordinated(tokens, start) || COMPLETIVE_NOUNS.has(nounToken.lower) || TIME_NOUNS.has(nounToken.lower) || TIME_NOUNS.has(nounToken.lower.replace(/s$/, ""))) {
                return;
            }
            // « dis à ces femmes que tu m'as contacté » : complétive après un verbe + « à ».
            if (tokens[start - 1]?.lower === "à" && has(tokens[start - 2], /:V/)) {
                return;
            }
            // « C'est là-bas dans la montagne que tu as passé… » : mise en relief d'un complément, « que »
            // n'y reprend pas le nom.
            if (PREPOSITIONS.has(tokens[start - 1]?.lower ?? "") && tokens.slice(0, start).some((t, k) => ["c'", "ce"].includes(t.lower) && BE_FORMS.has(tokens[k + 1]?.lower ?? ""))) {
                return;
            }
            const det = tokens[start].lower;
            const nounMorph = morph(nounToken).filter((m) => /:N/.test(m));
            const gender = nounMorph.length && nounMorph.every((m) => /:f/.test(m)) ? "f" : nounMorph.length && nounMorph.every((m) => /:m/.test(m)) ? "m" : null;
            const number = DET_PLUR.has(det) ? "p" : DET_SING.has(det) ? "s" : null;
            if (!number || !gender) {
                return;
            }
            const [, g, n] = participleTags(tokens[i]);
            if ((g === gender || g === "e") && (n === number || n === "i")) {
                return;
            }
            const form = qForm(lemma, gender, number);
            if (form && form !== tokens[i].lower) {
                push(tokens[i], tokens[i].end, form, `${MESSAGES.relative} « ${tokens.slice(start, nounIndex + 1).map((t) => t.text).join(" ").replace(/' /g, "'")} »).`, "ppas_relative", "accord");
            }
        }

        // « Le certificat SSL expirent », « Votre infirmière contente préparerez » → expire, préparera.
        const TENSE_ORDER = ["Ip", "If", "K", "Iq", "Sp", "Is"];
        const SUBORDINATORS = new Set(["que", "qu'", "lorsque", "lorsqu'", "puisque", "puisqu'", "quand", "si", "où"]);
        function finiteEntry(token) {
            // Seulement un verbe conjugué : ni nom, ni adjectif, ni participe, ni infinitif.
            const all = morph(token);
            const entries = all.filter((m) => /:V[^/]*:(Ip|Iq|Is|If|K|Sp)/.test(m));
            if (!entries.length || all.some((m) => !/:V/.test(m) || /:(Q|Y|P)(?=[:/]|$)/.test(m))) {
                return null;
            }
            return entries.sort((a, b) => TENSE_ORDER.indexOf(/:(Ip|Iq|Is|If|K|Sp)/.exec(a)[1]) - TENSE_ORDER.indexOf(/:(Ip|Iq|Is|If|K|Sp)/.exec(b)[1]))[0];
        }

        // Verbe conjugué qui peut aussi être un nom pluriel (« chauffes ») ou singulier : toléré
        // seulement si ce nom ne s'accorderait pas avec le groupe sujet (voir plus bas).
        function finiteEntryLoose(token) {
            const all = morph(token);
            const entries = all.filter((m) => /:V[^/]*:(Ip|Iq|Is|If|K|Sp)/.test(m));
            if (!entries.length || all.some((m) => (!/:V/.test(m) && !/:N/.test(m)) || /:(Q|Y|P)(?=[:/]|$)/.test(m))) {
                return null;
            }
            return entries.sort((a, b) => TENSE_ORDER.indexOf(/:(Ip|Iq|Is|If|K|Sp)/.exec(a)[1]) - TENSE_ORDER.indexOf(/:(Ip|Iq|Is|If|K|Sp)/.exec(b)[1]))[0];
        }

        function ruleSubjectVerb(tokens, i, push) {
            const verb = tokens[i];
            const entry = finiteEntryLoose(verb);
            if (!entry || !hasConj || i < 2) {
                return;
            }
            let head = i - 1;
            if ((isParticiple(tokens[head]) || (has(tokens[head], /:A/) && !has(tokens[head], /:[GR]/))) && head > 0 && noun(tokens[head - 1], null) && simpleNounPhrase(tokens, head, null) >= 0) {
                head--;  // « le stagiaire fatigué attendez », « le joueur content nettoyez »
            }
            if (isAcronym(tokens[head]) && head > 0 && noun(tokens[head - 1], null)) {
                head--;  // « le certificat SSL »
            }
            const headToken = tokens[head];
            if (!headToken || headToken.punct || headToken.text.length < 2 || COLLECTIVE.has(headToken.lower) || TIME_NOUNS.has(headToken.lower) || isAcronym(headToken) || OBJECT_PRONOUNS.has(headToken.lower) || NOT_PARTICIPLE.has(headToken.lower)) {
                return;
            }
            let start = simpleNounPhrase(tokens, head + 1, null);
            if (start < 0 && has(headToken, /:A/) && head > 1 && noun(tokens[head - 1], null)) {
                head--;  // « la carte graphique » : « graphique » est aussi un nom
                start = simpleNounPhrase(tokens, head + 1, null);
            }
            if (start < 0 || (coordinated(tokens, start) && !afterLeadingClause(tokens, start))) {
                return;
            }
            const opener = tokens[start - 1];
            if (start > 0 && !(opener.punct && opener.text !== ",") && !(CLAUSE_WORDS.has(opener.lower) && !["et", "ou"].includes(opener.lower)) && !SUBORDINATORS.has(opener.lower) && !afterLeadingClause(tokens, start)) {
                return;
            }
            const det = tokens[start].lower;
            const number = DET_PLUR.has(det) ? "p" : DET_SING.has(det) ? "s" : null;
            if (!number || !noun(tokens[head], number)) {
                return;
            }
            const person = number === "s" ? ":3s" : ":3p";
            if (morph(verb).some((m) => m.includes(person))) {
                return;
            }
            // Un nom peut suivre le groupe (« le chef cuisinier », « des talons aiguille ») : on n'accepte
            // un mot qui est aussi un nom que s'il est au pluriel après un sujet singulier (« la carte chauffes »).
            // Après un sujet pluriel, un nom ou un adjectif (« des créatures marines », « des talons
            // aiguille ») ; après un sujet singulier, seulement un nom singulier (« le chef cuisinier »).
            // Suivi d'un déterminant (« nos techniciens lirons vos câbles ») : c'est bien un verbe.
            const objectAfter = tokens[i + 1] && ALL_DETS.has(tokens[i + 1].lower) && !["l'", "du", "des"].includes(tokens[i + 1].lower);
            if (!objectAfter && morph(verb).some((m) => /:[NA]/.test(m) && (number === "p" || /:[si]/.test(m)))) {
                return;
            }
            const forms = personForms(entry, person, verb.lower, tokens, i);
            if (forms.length) {
                push(verb, verb.end, forms, `${MESSAGES.verbe} : « ${forms[0]} ».`, "accord_sujet_verbe", "conjugaison");
            }
        }

        // « Vous réparent ces tâches », « Quand je terminerai, nous liront le badge » → réparez, lirons.
        const NOUS_OPENERS = new Set(["que", "qu'", "quand", "lorsque", "lorsqu'", "si", "comme", "où", "parce", "puisque", "puisqu'", "car", "donc"]);
        // « Quand mes directrices termineront, notre joueur choisiront… » : la virgule qui ferme une
        // subordonnée placée en tête ouvre la principale.
        function afterLeadingClause(tokens, start) {
            if (tokens[start - 1]?.text !== ",") {
                return false;
            }
            let first = start - 1;
            while (first > 0 && !/[.!?;:]/.test(tokens[first - 1].text)) {
                first--;
            }
            const commas = tokens.slice(first, start).filter((t) => t.text === ",").length;
            return commas === 1 && SUBORDINATE_STARTS.has(tokens[first]?.lower);
        }
        const SUBORDINATE_STARTS = new Set(["quand", "si", "s'", "lorsque", "lorsqu'", "comme", "puisque", "puisqu'", "dès", "après", "avant", "pendant", "bien", "même", "une"]);
        function ruleNousVous(tokens, i, push) {
            const token = tokens[i];
            const opener = tokens[i - 1];
            // Après « et », « mais » : « nous » peut être complément (« il les garde, mais nous ignore »).
            // Seulement si le verbe n'est ni à sa personne ni à la 3e (« mais nous ouvrez » → ouvrons).
            const afterConjunction = opener && ["et", "mais", "puis", "ou"].includes(opener.lower) && tokens[i + 1] && !has(tokens[i + 1], /:V[^/]*:3[sp]/);
            if (i > 0 && !opener.punct && !NOUS_OPENERS.has(opener.lower) && !afterConjunction) {
                return;
            }
            let sentenceStart = i - 1;
            while (sentenceStart >= 0 && !/[.!?;:«"“\n]/.test(tokens[sentenceStart].text)) {
                sentenceStart--;
            }
            sentenceStart++;
            // Après une virgule, seulement au sortir d'une subordonnée en tête (« Quand je finirai,
            // nous lirons… ») ; pas dans une incise ou une énumération (« L'espoir, il est vrai, nous soulage »).
            if (opener && opener.text === ",") {
                const commas = tokens.slice(sentenceStart, i).filter((t) => t.text === ",").length;
                if (commas !== 1 || !SUBORDINATE_STARTS.has(tokens[sentenceStart]?.lower)) {
                    return;
                }
            } else if (opener && opener.punct && !/[.!?;:«"“]/.test(opener.text)) {
                return;
            }
            // « Nous » avec une majuscule au milieu d'une phrase : poésie ou citation.
            if (i > 0 && /^\p{Lu}/u.test(token.text) && !/[.!?…:;«"“]/.test(opener.text)) {
                return;
            }
            // Ligne qui commence en minuscule : la suite d'un texte coupé, le sujet est avant.
            if (i === 0 && /^\p{Ll}/u.test(token.text)) {
                return;
            }
            // « Que vous semble… ? » : « que » interrogatif en tête de phrase.
            if (["que", "qu'"].includes(opener?.lower) && i - 1 === sentenceStart) {
                return;
            }
            const verb = tokens[i + 1];
            // Juste après « nous » ou « vous » sujet, un nom est impossible : « lit », « achète » sont des verbes.
            const entry = verb && !verb.punct && finiteEntryLoose(verb);
            if (!entry || !hasConj) {
                return;
            }
            const person = token.lower === "nous" ? ":1p" : ":2p";
            if (has(verb, new RegExp(person))) {
                return;
            }
            // « ce que vous dit le médecin », « nous viennent les rêves » : sujet inversé.
            const after = tokens[i + 2];
            // « que » relatif (après « ce » ou un nom) ; après un verbe (« je pense que »), c'est une conjonction.
            // Après « où », « dont », l'inversion du sujet est courante (« je me demande où nous mènera cette grève »).
            const relativeQue = (["que", "qu'"].includes(opener?.lower) && (tokens[i - 2]?.lower === "ce" || noun(tokens[i - 2], null))) || ["où", "dont"].includes(opener?.lower);
            if (after && !after.punct && (has(after, /:Y/) || ((relativeQue || !/^.{3}t/.test(conj.getVtyp(lemmaOf(entry)) || "")) && (ALL_DETS.has(after.lower) || /^\p{Lu}/u.test(after.text))))) {
                return;
            }
            // Temps composé ou passif suivi du sujet inversé : « la langue que nous ont léguée nos ancêtres »,
            // « Vous sont dus mille yens » (« nous », « vous » y sont compléments).
            let a = i + 2;
            while (tokens[a] && !tokens[a].punct && (isParticiple(tokens[a]) || (isAdverb(tokens[a]) && !has(tokens[a], /:[NV]/))) && a - i <= 4) {
                a++;
            }
            if (a > i + 2 && has(verb, /:3[sp]/) && tokens[a] && (ALL_DETS.has(tokens[a].lower) || QUANTITY_DETS.has(tokens[a].lower) || /^\d/.test(tokens[a].text))) {
                return;
            }
            const forms = personForms(entry, person, verb.lower, tokens, i + 1);
            if (forms.length) {
                push(verb, verb.end, forms, `${MESSAGES.personneVerbe} : « ${token.lower} ${forms[0]} ».`, `${token.lower}_verbe`, "conjugaison");
            }
        }

        // Formes du verbe à la personne voulue : d'abord celle qui se prononce comme le mot écrit
        // (« vous venait » → venez, « nous liront » → lirons), puis celle du même temps.
        const sound = (word) => word.replace(/(aient|ait|ais|ai|ez|er|ées|ée|és|é)$/, "É");
        // Proposition au subjonctif : « il faut que », « pour que », « avant que », « bien que »…
        const SUBJUNCTIVE_TRIGGERS = new Set(["faut", "faudrait", "fallait", "faudra", "pour", "avant", "afin", "sans", "bien", "pourvu", "veux", "voudrais", "voulait", "veut", "souhaite", "souhaiterais", "aimerais", "préfère", "exige", "demande", "attends", "doute", "crains", "quoique", "condition", "peur", "crainte", "important", "nécessaire", "possible", "temps", "essentiel", "dommage", "normal"]);
        function subjunctiveAt(tokens, i) {
            for (let k = i - 1; k >= 1 && !/[.!?;]/.test(tokens[k].text); k--) {
                if (["que", "qu'"].includes(tokens[k].lower)) {
                    return SUBJUNCTIVE_TRIGGERS.has(tokens[k - 1].lower);
                }
            }
            return false;
        }
        // Formes du verbe à la personne voulue, au même temps (au subjonctif si la proposition
        // l'exige) ; « vous venait » (imparfait) → venez d'abord, qui se prononce pareil.
        function personForms(entry, person, original, tokens = null, i = 0) {
            const lemma = lemmaOf(entry);
            let tense = /:(Ip|Iq|Is|If|K|Sp)/.exec(entry)[1];
            if (tokens && subjunctiveAt(tokens, i)) {
                tense = "Sp";
            }
            const same = conj.getConj(lemma, `:${tense}`, person);
            // Phrase au passé (un autre imparfait) : on garde l'imparfait (« parce que vous oubliait » → oubliiez).
            const pastContext = tokens && tokens.some((t, k) => k !== i && has(t, /:V[^/]*:Iq/) && !has(t, /:[NA]/));
            const present = tense === "Iq" && !pastContext ? conj.getConj(lemma, ":Ip", person) : null;
            const sounding = present && sound(present) === sound(original) ? present : null;
            return [...new Set([sounding, same].filter((f) => f && f !== original))];
        }

        // --- Sujet éloigné du verbe : « La liste des participants sont… », « Les fichiers que tu m'as
        // envoyés ce matin est… », « Chacun des candidats doivent… », « Mon frère et ma sœur habite… ».
        const CHAIN_PREPOSITIONS = new Set(["auprès", "par", "pour", "avec", "dans", "sur", "sous", "chez", "en", "à", "au", "aux", "vers", "sans", "contre", "entre", "près", "envers", "selon", "depuis", "pendant", "lors"]);
        const SINGULAR_PRONOUN_SUBJECTS = new Set(["chacun", "chacune", "aucun", "aucune"]);

        // Fin d'un groupe nominal commençant en k (dét. + adjectifs + nom + adjectifs) : indice après, ou -1.
        function nounGroupEnd(tokens, k) {
            if (!tokens[k] || !ALL_DETS.has(tokens[k].lower) && !["du", "des", "d'"].includes(tokens[k].lower)) {
                return -1;
            }
            let j = k + 1;
            // Adjectifs avant le nom (« le deuxième étage », « les anciens serveurs »).
            while (tokens[j] && ((isPureAdjective(tokens[j]) && !noun(tokens[j], null)) || (has(tokens[j], /:A/) && tokens[j + 1] && !tokens[j + 1].punct && has(tokens[j + 1], /:N/) && (!has(tokens[j + 1], /:V[^/]*:(Ip|Iq|If|K)/) || /ième$|^(premier|première|dernier|dernière|seul|seule|même)$/.test(tokens[j].lower))))) {
                j++;
            }
            if (!tokens[j] || tokens[j].punct || !(noun(tokens[j], null) || morph(tokens[j]).some((m) => /:N/.test(m)))) {
                return -1;
            }
            j++;
            // Adjectifs après le nom ; un adjectif qui est aussi un verbe (« prête », « lourdes ») compte
            // comme adjectif s'il est suivi d'un verbe conjugué (« la directrice prête a déplacé »).
            const finite = (t) => !!t && has(t, /:V[^/]*:(Ip|Iq|If|K|Is)/);
            const verbNext = (k) => (finite(tokens[k + 1]) && !has(tokens[k + 1], /:[NA]/)) || AVOIR_FORMS.has(tokens[k + 1]?.lower ?? "") || BE_FORMS.has(tokens[k + 1]?.lower ?? "");
            while (tokens[j] && !tokens[j].punct && has(tokens[j], /:[AQ]/) && ((!noun(tokens[j], null) && !finite(tokens[j])) || (has(tokens[j], /:A/) && verbNext(j)))) {
                j++;
            }
            return j;
        }

        // Saute les compléments du nom sujet : « de/des … », participe ou adjectif + complément,
        // proposition relative. Renvoie l'indice du verbe principal présumé, ou -1.
        function skipSubjectModifiers(tokens, j, end) {
            let skipped = false;
            for (let guard = 0; guard < 12 && j < end; guard++) {
                const t = tokens[j];
                if (!t || t.punct) {
                    return -1;
                }
                if (["de", "d'", "du", "des"].includes(t.lower)) {
                    const start = ["de", "d'"].includes(t.lower) ? j + 1 : j;
                    let next = nounGroupEnd(tokens, start);
                    if (next < 0 && ["de", "d'"].includes(t.lower) && tokens[j + 1] && noun(tokens[j + 1], null)) {
                        next = j + 2;  // « de tickets », « d'identité »
                        while (tokens[next] && !tokens[next].punct && has(tokens[next], /:[AQ]/) && !has(tokens[next], /:V[^/]*:(Ip|Iq|If|K|Is)/) && !noun(tokens[next], null)) {
                            next++;
                        }
                    }
                    if (next < 0) {
                        return -1;
                    }
                    j = next;
                    skipped = true;
                    continue;
                }
                if (CHAIN_PREPOSITIONS.has(t.lower) && skipped) {
                    let k = j + 1;
                    if (["de", "d'", "du", "des"].includes(tokens[k]?.lower)) {
                        k = ["du", "des"].includes(tokens[k].lower) ? k : k + 1;
                    }
                    const next = nounGroupEnd(tokens, k);
                    if (next < 0) {
                        return -1;
                    }
                    j = next;
                    continue;
                }
                if (["que", "qu'", "où", "dont", "qui"].includes(t.lower)) {
                    let k = j + 1;
                    if (t.lower !== "qui") {
                        // Sujet de la relative : pronom ou groupe nominal.
                        if (SUBJECTS.has(tokens[k]?.lower)) {
                            k++;
                        } else {
                            const next = nounGroupEnd(tokens, k);
                            if (next < 0 && !(/^\p{Lu}/u.test(tokens[k]?.text ?? "") && has(tokens[k], /:M/))) {
                                return -1;
                            }
                            k = next < 0 ? k + 1 : next;
                        }
                    }
                    while (tokens[k] && (OBJECT_PRONOUNS.has(tokens[k].lower))) {
                        k++;
                    }
                    if (!tokens[k] || !has(tokens[k], /:V[^/]*:(Ip|Iq|If|K|Is|Sp)/)) {
                        return -1;
                    }
                    k++;
                    while (tokens[k] && ["pas", "plus", "jamais", "déjà", "bien", "toujours"].includes(tokens[k].lower)) {
                        k++;
                    }
                    if (tokens[k] && isParticiple(tokens[k])) {
                        k++;
                    }
                    // Compléments de la relative : groupe nominal, complément de temps, adverbe.
                    for (let g = 0; g < 4; g++) {
                        const next = nounGroupEnd(tokens, k);
                        if (next > 0) {
                            k = next;
                        } else if (isTimeComplement(tokens, k)) {
                            k += TIME_NOUNS.has(tokens[k + 1]?.lower) ? 2 : 1;
                        } else if (tokens[k] && isAdverb(tokens[k]) && !has(tokens[k], /:V/)) {
                            k++;
                        } else {
                            break;
                        }
                    }
                    j = k;
                    skipped = true;
                    continue;
                }
                if (isParticiple(t) && !has(t, /:V[^/]*:(Ip|Iq|If|K|Is)/) && skipped !== null) {
                    j++;
                    skipped = true;
                    continue;
                }
                if (isAdverb(t) && !has(t, /:[VNA]/) && skipped) {
                    j++;
                    continue;
                }
                if (["ne", "n'"].includes(t.lower)) {
                    j++;
                    continue;
                }
                if (skipped && /\d/.test(t.text) && /[\p{L}-]/u.test(t.text) && !has(t, /:V/)) {
                    j++;
                    continue;
                }
                return skipped ? j : -1;
            }
            return -1;
        }

        function ruleDistantSubject(tokens, push) {
            let s0 = 0;
            while (s0 < tokens.length) {
                let end = s0;
                while (end < tokens.length && !/[.!?;:]/.test(tokens[end].text)) {
                    end++;
                }
                checkSentenceSubject(tokens, s0, end, push);
                s0 = end + 1;
            }
        }

        function checkSentenceSubject(tokens, s0, end, push) {
            const first = tokens[s0];
            if (!first || first.punct) {
                return;
            }
            let person = null;
            let j = -1;
            let label = "";
            // « Chacun des », « Aucun des », « L'un des » : singulier.
            if (SINGULAR_PRONOUN_SUBJECTS.has(first.lower) && ["des", "de", "d'"].includes(tokens[s0 + 1]?.lower)) {
                person = ":3s";
                j = skipSubjectModifiers(tokens, s0 + 1, end);
                label = first.text;
            } else if (first.lower === "l'" && ["un", "une"].includes(tokens[s0 + 1]?.lower) && ["des", "d'"].includes(tokens[s0 + 2]?.lower)) {
                person = ":3s";
                j = skipSubjectModifiers(tokens, s0 + 2, end);
                label = `l'${tokens[s0 + 1].text}`;
            } else if (first.lower === "la" && tokens[s0 + 1]?.lower === "plupart" && ["des", "de", "d'"].includes(tokens[s0 + 2]?.lower)) {
                // « La plupart de la nourriture… est » : avec un complément singulier, le verbe est au singulier.
                if (DET_SING.has(tokens[s0 + 3]?.lower ?? "") || noun(tokens[s0 + 3], "s") && !noun(tokens[s0 + 3], "p")) {
                    return;
                }
                person = ":3p";
                j = skipSubjectModifiers(tokens, s0 + 2, end);
                label = "la plupart";
            } else {
                const groupEnd = nounGroupEnd(tokens, s0);
                if (groupEnd < 0) {
                    return;
                }
                const det = first.lower;
                let head = groupEnd - 1;
                while (head > s0 && !has(tokens[head], /:N/) && !isAcronym(tokens[head])) {
                    head--;
                }
                const headToken = tokens[head];
                if (TIME_NOUNS.has(headToken.lower) || isAcronym(headToken)) {
                    return;
                }
                // « Mon frère et ma sœur habite » : deux groupes coordonnés.
                if (tokens[groupEnd]?.lower === "et") {
                    const secondEnd = nounGroupEnd(tokens, groupEnd + 1);
                    if (secondEnd > 0 && tokens[secondEnd] && has(tokens[secondEnd], /:V[^/]*:(Ip|Iq|If|K)/)) {
                        person = ":3p";
                        j = secondEnd;
                        label = "les deux sujets";
                    }
                }
                if (!person) {
                    if (headToken.lower === "nombre" && det === "le") {
                        person = ":3s";
                    } else if (COLLECTIVE.has(headToken.lower)) {
                        return;
                    } else {
                        person = DET_PLUR.has(det) ? ":3p" : DET_SING.has(det) ? ":3s" : null;
                    }
                    j = skipSubjectModifiers(tokens, groupEnd, end);
                    label = tokens.slice(s0, head + 1).map((t) => t.text).join(" ").replace(/' /g, "'");
                }
            }
            if (!person || j < 0 || j >= end) {
                return;
            }
            const verb = tokens[j];
            const entry = verb && finiteEntryLoose(verb);
            if (!entry || !hasConj || morph(verb).some((m) => /:V/.test(m) && m.includes(person))) {
                return;
            }
            // Un nom ou un adjectif qui pourrait s'accorder avec le sujet (« les taux domestiques »,
            // « les méthodes qui ont cours ») : ce n'est pas le verbe. « n'importe qui » non plus.
            const subjectNumber = person === ":3p" ? "p" : "s";
            const objectAfter = tokens[j + 1] && ALL_DETS.has(tokens[j + 1].lower) && !["l'", "du", "des"].includes(tokens[j + 1].lower);
            if ((!AVOIR_FORMS.has(verb.lower) && !BE_FORMS.has(verb.lower) && !objectAfter && morph(verb).some((m) => /:[NA]/.test(m) && new RegExp(`:[${subjectNumber}i]`).test(m))) || (verb.lower === "importe" && tokens[j - 1]?.lower === "n'")
                || (["ne", "n'"].includes(tokens[j - 1]?.lower) && CHAIN_PREPOSITIONS.has(tokens[j - 2]?.lower ?? ""))) {
                return;
            }
            // Nom ou adjectif pris pour le verbe : un verbe conjugué le suit (« les systèmes de propulsion
            // hybride réduisent », « des nouveaux mondes a été »), ou ses seules lectures verbales sont à la
            // 1re ou à la 2e personne et il s'accorde avec le nom d'avant (« tes lèvres roses »). « Le script
            // de sauvegarde plantes » reste : « plantes » ne va pas avec « sauvegarde ».
            const after = tokens[j + 1];
            const verbAfter = after && !after.punct && ((has(after, /:V[^/]*:(Ip|Iq|If|K|Is)/) && !has(after, /:[NA]/)) || AVOIR_FORMS.has(after.lower) || BE_FORMS.has(after.lower));
            const verbReadings = morph(verb).filter((m) => /:V[^/]*:(Ip|Iq|If|K|Is|Sp)/.test(m));
            const numberOf = (t, re) => morph(t).filter((m) => re.test(m)).map((m) => /:([spi])(?=[:/;]|$)/.exec(m.slice(m.search(re)))?.[1]).filter(Boolean);
            const agrees = numberOf(tokens[j - 1], /:N/).some((n) => numberOf(verb, /:[NA]/).some((v) => v === n || v === "i" || n === "i"));
            if (has(verb, /:[NA]/) && (verbAfter || (verbReadings.every((m) => !/:3[sp]/.test(m)) && agrees))) {
                return;
            }
            const forms = personForms(entry, person, verb.lower, tokens, j);
            if (forms.length) {
                push(verb, verb.end, forms, `${MESSAGES.sujetLoin} (${label}) : « ${forms[0]} ».`, "accord_sujet_loin", "conjugaison");
            }
        }

        // « Où sont passé le chargeur ? » : sujet inversé après le verbe.
        const QUESTION_WORDS = new Set(["où", "quand", "comment", "pourquoi", "que", "qu'", "combien"]);
        function ruleInvertedSubject(tokens, push) {
            for (let i = 0; i < tokens.length; i++) {
                if (!QUESTION_WORDS.has(tokens[i].lower) || !clauseStart(tokens, i)) {
                    continue;
                }
                const verb = tokens[i + 1];
                const entry = verb && !verb.punct && finiteEntryLoose(verb);
                if (!entry) {
                    continue;
                }
                let k = i + 2;
                if (tokens[k] && isParticiple(tokens[k])) {
                    k++;
                }
                const groupEnd = nounGroupEnd(tokens, k);
                let end = groupEnd;
                while (end > 0 && tokens[end] && !/[?]/.test(tokens[end].text) && !tokens[end].punct) {
                    end++;
                }
                if (groupEnd < 0 || tokens[end]?.text !== "?" || ["et", "ou", ","].includes(tokens[groupEnd]?.lower)) {
                    continue;  // « comment sont la petite et son frère ? » : sujet coordonné
                }
                const det = tokens[k].lower;
                const person = DET_PLUR.has(det) ? ":3p" : DET_SING.has(det) ? ":3s" : null;
                if (!person || morph(verb).some((m) => /:V/.test(m) && m.includes(person))) {
                    continue;
                }
                const forms = personForms(entry, person, verb.lower);
                if (forms.length) {
                    push(verb, verb.end, forms, `${MESSAGES.sujetInverse} : « ${forms[0]} ».`, "sujet_inverse", "conjugaison");
                }
            }
        }

        // « Il faut qu'on apportions », « on cherchent » → apporte, cherche.
        function ruleOn(tokens, i, push) {
            const opener = tokens[i - 1];
            if (i > 0 && !opener.punct && !NOUS_OPENERS.has(opener.lower) && !CLAUSE_WORDS.has(opener.lower)) {
                return;
            }
            let k = i + 1;
            if (["ne", "n'"].includes(tokens[k]?.lower)) {
                k++;
            }
            const verb = tokens[k];
            const entry = verb && !verb.punct && finiteEntry(verb);
            if (!entry || !hasConj || has(verb, /:3s/)) {
                return;
            }
            const forms = personForms(entry, ":3s", verb.lower, tokens, k);
            if (forms.length) {
                push(verb, verb.end, forms, `${MESSAGES.personneVerbe} : « on ${forms[0]} ».`, "on_verbe", "conjugaison");
            }
        }

        // « Elles ne rendent pas ces photo », « réparé les facture » → photos, factures.
        const PLURAL_DETS = new Set(["les", "des", "ces", "mes", "tes", "ses", "nos", "vos", "leurs", "plusieurs", "quelques", "certains", "certaines", "différents", "différentes", "divers", "diverses", "nombreux", "nombreuses"]);
        const PRONOUN_LES_BEFORE = new Set(["ne", "n'", "me", "m'", "te", "t'", "se", "s'", "nous", "vous", "je", "j'", "tu", "il", "elle", "on", "ils", "elles", "ça", "cela", "qui", "pour", "de", "à", "sans"]);
        function rulePluralNoun(tokens, i, push) {
            const det = tokens[i];
            const prev = tokens[i - 1];
            const nounToken = tokens[i + 1];
            if (!nounToken || nounToken.punct || /^\p{Lu}/u.test(nounToken.text) || /[sxz]$/i.test(nounToken.lower) || nounToken.start !== det.end + 1) {
                return;
            }
            const readings = morph(nounToken);
            if (!readings.some((m) => /:N/.test(m) && /:s/.test(m)) || readings.some((m) => /:N/.test(m) && /:[pi]/.test(m)) || has(nounToken, /:[BGD]/) || readings.some((m) => /:(Y|P)(?=[:/]|$)/.test(m))) {
                return;
            }
            // « vos nom et prénom », « ses père et mère », « ces don Juan », « les bac +2 ».
            const third = tokens[i + 2];
            if (third && (["et", "ou", "&"].includes(third.lower) || third.text === "," || /^[\p{Lu}\d+]/u.test(third.text))) {
                return;
            }
            // « des drag queens » : nom composé à l'anglaise, le pluriel est porté par le second nom.
            if (third && !third.punct && morph(third).some((m) => /:N[^/]*:p/.test(m)) && !has(third, /:[AVQ]/) && !noun(third, "s")) {
                return;
            }
            // « les » pronom (« il les facture », « puis les glisse »).
            if (det.lower === "les" && ((prev && PRONOUN_LES_BEFORE.has(prev.lower)) || (has(nounToken, /:V/) && !(prev && has(prev, /:Q/))))) {
                return;
            }
            const plural = typeof suggPlur === "function" ? String(suggPlur(nounToken.lower, true) || "").split("|").find((f) => f && f !== nounToken.lower && morph({ text: f, punct: false }).some((m) => /:N/.test(m))) : null;
            if (plural) {
                push(nounToken, nounToken.end, plural, `${MESSAGES.pluriel} : « ${plural} ».`, "pluriel_nom", "accord");
            }
        }

        const hasConj = typeof conj !== "undefined";
        const participleEntry = (token) => morph(token).find((m) => /:Q/.test(m));
        const lemmaOf = (entry) => entry.slice(1, entry.indexOf("/"));

        // Genre et nombre attendus du sujet d'un verbe pronominal : « elles », « les filles ».
        function subjectAgreement(tokens, k) {
            let subject = tokens[k];
            if (!subject || subject.punct) {
                return null;
            }
            if (SUBJECT_AGREEMENT[subject.lower]) {
                return SUBJECT_AGREEMENT[subject.lower];
            }
            // « la voisine surprise » : l'adjectif après le nom.
            if (has(subject, /:[AQ]/) && k > 0 && noun(tokens[k - 1], null) && simpleNounPhrase(tokens, k, null) >= 0) {
                k--;  // « la voisine surprise », « le client malade » (adjectif qui peut aussi être un nom)
                subject = tokens[k];
            }
            // Le groupe nominal doit ouvrir la proposition : dans « le bruit que Manuel avait découvert
            // une source s'était répandu », « une source » n'est pas le sujet de « s'était répandu ».
            const start = simpleNounPhrase(tokens, k + 1, null);
            if (start < 0 || !clauseStart(tokens, start) || ["que", "qu'"].includes(tokens[start - 1]?.lower)) {
                return null;
            }
            // Second d'un sujet coordonné (« le syndicat et la société », « mes amis et ma famille ») :
            // l'accord se fait avec l'ensemble.
            if (["et", "ou"].includes(tokens[start - 1]?.lower) && start > 1 && (noun(tokens[start - 2], null) || has(tokens[start - 2], /:M/))) {
                return null;
            }
            const det = tokens[start].lower;
            const nounMorph = morph(subject).filter((m) => /:N/.test(m));
            if (nounMorph.length === 0) {
                return null;  // mot inconnu : genre inconnu
            }
            const gender = nounMorph.every((m) => /:f/.test(m)) ? "f" : nounMorph.every((m) => /:m/.test(m)) ? "m" : "?";  // épicène (« stagiaire »)
            const number = DET_PLUR.has(det) ? "p" : DET_SING.has(det) ? "s" : null;
            return number ? `${gender}:${number}` : null;
        }

        // Complément de temps : « hier », « lundi », « la semaine dernière », « toute la soirée », « il y a ».
        function isTimeComplement(tokens, k) {
            const t = tokens[k];
            if (!t || t.punct) {
                return false;
            }
            if (TIME_WORDS.has(t.lower) || TIME_NOUNS.has(t.lower)) {
                return true;
            }
            // Campagne 10 : une date, « le 3 décembre », « le lundi 5 janvier », « en juillet ».
            if (c10DateEnd(tokens, k) > k) {
                return true;
            }
            if (["ce", "cet", "cette", "ces", "la", "le", "l'", "toute", "tout", "tous", "toutes", "chaque", "une", "un", "deux", "trois"].includes(t.lower)) {
                let j = k + 1;
                if (["la", "le", "les", "l'"].includes(tokens[j]?.lower)) {
                    j++;
                }
                // « ces derniers mois », « ces deux dernières années », « les premiers jours ».
                while (tokens[j] && j - k <= 3 && /^(?:dernier|dernière|prochain|prochaine|premier|première|deux|trois|quatre|cinq|six|dix|quelques)s?$/.test(tokens[j].lower)) {
                    j++;
                }
                return !!tokens[j] && (TIME_NOUNS.has(tokens[j].lower) || TIME_NOUNS.has(tokens[j].lower.replace(/s$/, "")));
            }
            return t.lower === "il" && tokens[k + 1]?.lower === "y" && ["a", "avait"].includes(tokens[k + 2]?.lower);
        }

        // Participe passé des verbes pronominaux : « Elles se sont lavé » → lavées.
        function rulePronominalParticiple(tokens, i, push, vetoes) {
            const entry = participleEntry(tokens[i]);
            if (!entry || !hasConj) {
                return;
            }
            let k = i - 1;
            while (k >= 0 && NEGATIONS.has(tokens[k].lower)) {
                k--;
            }
            if (k < 1 || !BE_FORMS.has(tokens[k].lower) || !REFLEXIVES.has(tokens[k - 1].lower)) {
                return;
            }
            let s = k - 2;
            if (s >= 0 && ["ne", "n'"].includes(tokens[s].lower)) {
                s--;
            }
            const agreement = subjectAgreement(tokens, s);
            if (!agreement) {
                return;
            }
            const lemma = lemmaOf(entry);
            const vtyp = conj.getVtyp(lemma) || "";
            const [gender, number] = agreement.split(":");
            const formTags = /:([mfe]):([spi])/.exec(entry) ?? [];
            if (INDIRECT_PRONOMINAL.has(lemma)) {
                // Sujet personnel au pluriel : réciproque (« elles se sont parlé »).
                if (["ils", "elles", "nous", "vous"].includes(tokens[s].lower)) {
                    vetoes.push({ start: tokens[i].start, end: tokens[i].end });
                    const invariable = conj.getConj(lemma, ":Q", ":m:s");
                    if (invariable && invariable !== tokens[i].lower) {
                        push(tokens[i], tokens[i].end, invariable, MESSAGES.invariable, "ppas_invariable", "accord");
                    }
                }
                return;
            }
            // « Elle s'est coupée les cheveux », « ils se sont lavés les mains » : le complément direct est
            // après, le participe reste invariable.
            const after = tokens[i + 1];
            const agreed = formTags[1] === "f" || formTags[2] === "p";
            const directDet = after && ["un", "une", "mon", "ton", "son", "ma", "ta", "sa", "mes", "tes", "ses", "notre", "votre", "nos", "vos", "leur", "leurs", "ce", "cet", "cette", "ces"].includes(after.lower)
                && tokens[i + 2] && noun(tokens[i + 2], null) && !isTimeComplement(tokens, i + 1);
            const bodyPart = after && ["les", "la", "le", "l'"].includes(after.lower) && BODY_PARTS.has(tokens[i + 2]?.lower ?? "");
            if (agreed && /^.{3}t/.test(vtyp) && (directDet || bodyPart)) {
                const invariable = conj.getConj(lemma, ":Q", ":m:s");
                vetoes.push({ start: tokens[i].start, end: tokens[i].end });
                if (invariable && invariable !== tokens[i].lower) {
                    push(tokens[i], tokens[i].end, invariable, MESSAGES.codApres, "ppas_cod_apres", "accord");
                }
                return;
            }
            // « nous nous sommes attaché à démontrer » : « nous » d'auteur, peut-être singulier.
            if (tokens[s].lower === "nous" && tokens[i + 1] && !tokens[i + 1].punct && !isTimeComplement(tokens, i + 1)) {
                return;
            }
            // « Elle s'était promise de revenir » → promis : « se » est complément indirect.
            if (["promettre", "permettre", "jurer", "imposer", "interdire"].includes(lemma) && ["de", "d'"].includes(tokens[i + 1]?.lower) && (formTags[1] === "f" || formTags[2] === "p")) {
                const invariable = conj.getConj(lemma, ":Q", ":m:s");
                vetoes.push({ start: tokens[i].start, end: tokens[i].end });
                if (invariable && invariable !== tokens[i].lower) {
                    push(tokens[i], tokens[i].end, invariable, MESSAGES.promis, "ppas_invariable", "accord");
                }
                return;
            }
            if ((vtyp[5] !== "p" && vtyp[3] !== "t") || OFTEN_INDIRECT.has(lemma)) {
                return;
            }
            if (s > 0 && ["que", "qu'"].includes(tokens[s - 1].lower)) {
                return;  // « la prise qu'il s'était faite » : accord avec « que », placé avant
            }
            // Un complément après le participe (« lavé les mains », « fait avoir », « rendu compte ») :
            // le pronom n'est peut-être pas complément direct. On ne dit rien.
            const next = tokens[i + 1];
            const quiet = !next || (next.punct && !/[:«"“]/.test(next.text)) || PREPOSITIONS.has(next.lower) || (isAdverb(next) && !has(next, /:[ND]/)) || isTimeComplement(tokens, i + 1)
                || (["tout", "toute", "tous", "toutes"].includes(next.lower) && /^seul/.test(tokens[i + 2]?.lower ?? ""));
            if (!quiet) {
                return;
            }
            // « Elle s'est renversé du café dessus » : « du café » est un complément direct (partitif), le
            // pronom est indirect. Seulement pour les verbes qui prennent un partitif : ailleurs, « du » est
            // souvent « de le » (« la pièce s'est décollée du plateau »).
            const partitive = ["du", "des"].includes(next?.lower) || (next?.lower === "de" && ["la", "l'"].includes(tokens[i + 2]?.lower));
            if (partitive && PARTITIVE_VERBS.has(lemma)) {
                return;
            }
            const wantPlural = number === "p";
            const isPlural = formTags[2] === "p";
            const isFeminine = formTags[1] === "f";
            if (isPlural === wantPlural && (gender === "?" || isFeminine === (gender === "f"))) {
                // « Ils se sont querellés toute la journée » : le complément de temps qui finit la
                // proposition n'est pas un complément direct, l'accord avec le sujet est juste ; la remarque
                // de Grammalecte (« querellé ») tombe.
                let t = i + 1;
                while (tokens[t] && !tokens[t].punct && t - i <= 5 && (TIME_NOUNS.has(tokens[t].lower) || TIME_NOUNS.has(tokens[t].lower.replace(/s$/, "")) || TIME_WORDS.has(tokens[t].lower) || ALL_DETS.has(tokens[t].lower) || /^(?:tout|toute|tous|toutes|une|un|deux|trois|dernier|dernière|derniers|dernières|entier|entière)$/.test(tokens[t].lower))) {
                    t++;
                }
                if (t > i + 1 && endOrPunct(tokens[t]) && isTimeComplement(tokens, i + 1)) {
                    vetoes.push({ start: tokens[i].start, end: tokens[i].end });
                }
                return;
            }
            const genders = gender === "?" ? ["m", "f"] : [gender];
            const forms = genders.map((g) => conj.getConj(lemma, ":Q", `:${g}:${number}`) || conj.getConj(lemma, ":Q", ":m:s")).filter(Boolean);
            if (forms.length && !forms.includes(tokens[i].lower)) {
                push(tokens[i], tokens[i].end, forms, MESSAGES.accord, "ppas_pronominal", "accord");
            }
        }

        const personOf = (entry) => /:([123][sp])/.exec(entry)?.[1];
        const futureEntry = (token) => morph(token).find((m) => /:V[^/]*:If/.test(m) && !/:K/.test(m));
        const isImperfect = (token) => has(token, /:V[^/]*:Iq/);

        // « Si j'avais su, je serai venu » → serais ; « Je viendrai si j'avais le temps » → viendrais.
        function ruleConcordance(tokens, push) {
            for (let i = 0; i < tokens.length; i++) {
                if (!SI_WORDS.has(tokens[i].lower) || (tokens[i].lower === "s'" && !["il", "ils"].includes(tokens[i + 1]?.lower))) {
                    continue;
                }
                if (i > 0 && !clauseStart(tokens, i) && !["même", "et", "mais"].includes(tokens[i - 1].lower)) {
                    // « si » au milieu d'une proposition : peut-être « je me demande si… ».
                    if (!tokens.slice(0, i).some((t) => futureEntry(t))) {
                        continue;
                    }
                }
                // L'imparfait doit suivre de près (« si j'avais », « si tu venais »).
                let end = i + 1;
                while (end < tokens.length && !(tokens[end].punct && tokens[end].text !== "'")) {
                    end++;
                }
                const clause = tokens.slice(i + 1, Math.min(end, i + 6));
                if (!clause.some(isImperfect) || clause.some((t) => futureEntry(t))) {
                    continue;
                }
                // Proposition principale : après la virgule, ou avant « si ».
                const sentenceEnd = tokens.findIndex((t, k) => k > end && /[.!?…;]/.test(t.text));
                const before = !(clauseStart(tokens, i) && tokens[end]?.text === ",");
                const candidates = before
                    ? tokens.slice(0, i).reverse().slice(0, 8)
                    : tokens.slice(end + 1, sentenceEnd < 0 ? tokens.length : sentenceEnd);
                const verb = candidates.find((t) => futureEntry(t));
                if (!verb) {
                    continue;
                }
                // Principale avant « si » : seulement le futur antérieur (« je serai venu si j'avais su »).
                // « Je te dirai si ça marchait » est une question indirecte, juste.
                if (before) {
                    const after = tokens[tokens.indexOf(verb) + 1];
                    if (!["être", "avoir"].includes(lemmaOf(futureEntry(verb))) || !after || !isParticiple(after)) {
                        continue;
                    }
                }
                const entry = futureEntry(verb);
                const lemma = lemmaOf(entry);
                const person = personOf(entry);
                const conditional = hasConj && person ? conj.getConj(lemma, ":K", `:${person}`) : null;
                if (conditional && conditional !== verb.lower) {
                    push(verb, verb.end, conditional, MESSAGES.concordance, "si_conditionnel", "concordance");
                }
            }
        }

        // « tout fières » → toutes fières ; « tout émue » reste juste (voyelle).
        function ruleTout(tokens, i, push) {
            const next = tokens[i + 1];
            if (endOrPunct(next) || VOWEL_START.test(next.lower)) {
                return;
            }
            const forms = morph(next).filter((m) => /:[AQ]/.test(m));
            if (!forms.length || !forms.every((m) => /:f:[sp]/.test(m))) {
                return;
            }
            if (i > 0 && (DET_SING.has(tokens[i - 1].lower) || DET_PLUR.has(tokens[i - 1].lower) || ["du", "rien"].includes(tokens[i - 1].lower))) {
                return;  // « le tout petit », « pas du tout claire »
            }
            const plural = forms.every((m) => /:f:p/.test(m));
            push(tokens[i], tokens[i].end, plural ? "toutes" : "toute", MESSAGES.tout, "tout_adverbe", "accord");
        }

        const AVOIR_FORMS = new Set(["ai", "as", "a", "avons", "avez", "ont", "avais", "avait", "avions", "aviez", "avaient", "aurai", "auras", "aura", "aurons", "aurez", "auront", "aurais", "aurait", "aurions", "auriez", "auraient", "aie", "aies", "ait", "ayons", "ayez", "aient", "eus", "eut", "eurent"]);
        const QUOI_QUE_VERBS = new Set(["faire", "dire", "penser", "arriver", "advenir", "décider", "choisir", "vouloir", "demander", "entreprendre", "proposer", "répondre", "raconter", "prétendre", "écrire"]);
        const PLACE_FOLLOWERS = new Set(["depuis", "dans", "sur", "avec", "en", "à", "au", "aux", "pour", "devant", "derrière", "chez", "aussi", "encore", "déjà", "toujours", "maintenant", "ce", "cette", "hier", "demain", "aujourd'hui", "tout", "non", "bas", "haut", "dedans", "dehors"]);
        const qForm = (lemma, gender, number) => (hasConj ? conj.getConj(lemma, ":Q", `:${gender}:${number}`) || conj.getConj(lemma, ":Q", ":m:s") : null);

        // Accord d'un participe placé après « avoir » ; renvoie l'entrée :Q du participe.
        const participleTags = (token) => /:([mfe]):([spi])/.exec(participleEntry(token) ?? "") ?? [];

        // « J'ai promis que je vous dirais la vérité » : dans une complétive qui dépend d'un verbe au
        // passé, le conditionnel est un futur dans le passé (concordance des temps), pas une faute.
        function futureInPast(tokens, i) {
            for (let k = i - 1; k >= 1 && !/^[.!?;:]$/.test(tokens[k].text); k--) {
                if (["que", "qu'"].includes(tokens[k].lower)) {
                    for (let j = k - 1; j >= Math.max(0, k - 4) && !tokens[j].punct; j--) {
                        const pastTense = has(tokens[j], /:V[^/]*:(Iq|Is)/) && !has(tokens[j], /:[NA]/);
                        const compound = isParticiple(tokens[j]) && j > 0 && (AVOIR_FORMS.has(tokens[j - 1].lower) || BE_FORMS.has(tokens[j - 1].lower));
                        if (pastTense || compound) {
                            return true;
                        }
                    }
                }
            }
            return false;
        }

        function moreRules(tokens, i, push, vetoes = []) {
            const token = tokens[i];
            const next = tokens[i + 1];
            const prev = tokens[i - 1];
            // 0a. « bonjours, Marc ! » → bonjour : salutation en début de phrase, suivie d'une
            // ponctuation, d'un nom propre ou de la fin. « de gros bonjours » reste.
            if ((token.lower === "bonjours" || token.lower === "bonsoirs") && (!prev || /[.!?…:;«"(]/.test(prev.text))
                && (!next || next.punct || /^\p{Lu}/u.test(next.text))) {
                push(token, token.end, token.text.slice(0, -1), MESSAGES.bonjour, "bonjour", "orthographe");
            }
            // 0c. « 12Go » → 12 Go ; « 10€ » → 10 €.
            const unit = GLUED_UNIT.exec(token.text);
            if (unit) {
                const fixed = `${unit[1]} ${unit[2]}`;
                push(token, token.end, fixed, `${MESSAGES.unite} : « ${fixed} ».`, "nombre_colle", "typographie");
            }
            const month = GLUED_MONTH.exec(token.text);
            if (month) {
                const fixed = `${month[1]} ${month[2]}`;
                push(token, token.end, fixed, `${MESSAGES.nombre} : « ${fixed} ».`, "nombre_colle", "typographie");
            }
            // « Je vous prit de… », « je te pris de » → prie.
            if (["pris", "prit", "pries", "prient"].includes(token.lower) && ["te", "vous"].includes(prev?.lower) && ["je", "j'"].includes(tokens[i - 2]?.lower) && ["de", "d'"].includes(next?.lower)) {
                push(token, token.end, "prie", MESSAGES.prie, "je_vous_prie", "conjugaison");
            }
            // « Il sans est allé », « il ne sans souvient plus » → s'en.
            if (token.lower === "sans" && prev && (["il", "elle", "on", "ils", "elles", "ne", "n'"].includes(prev.lower)) && next && has(next, /:V[^/]*:(Ip|Iq|If|K|Is|Sp)/) && (!has(next, /:[NA]/) || BE_FORMS.has(next.lower))) {
                push(token, token.end, "s'en", MESSAGES.sen, "sans_sen", "homophone");
            }
            // « parti s'en prévenir personne » → sans : « s'en » devant un infinitif qui n'est pas pronominal.
            if (token.lower === "s'" && next?.lower === "en" && tokens[i + 2] && has(tokens[i + 2], /:Y/) && !S_EN_VERBS.has(tokens[i + 2].lower)
                && prev && (isParticiple(prev) || prev.text === ",") && !morph(prev).some((m) => /:V/.test(m) && INFINITIVE_VERBS.has(lemmaOf(m)))) {
                push(token, next.end, "sans", MESSAGES.sans, "sen_sans", "homophone");
            }
            // « Tu peux venir voire le match » → voir.
            if (token.lower === "voire" && next && (ALL_DETS.has(next.lower) || /^\p{Lu}/u.test(next.text)) && prev
                && (morph(prev).some((m) => /:V/.test(m) && (INFINITIVE_VERBS.has(lemmaOf(m)) || ["venir", "aller", "falloir", "vouloir", "pouvoir", "devoir", "savoir", "faire", "laisser", "aimer", "adorer", "préférer"].includes(lemmaOf(m)))) || ["pour", "de", "d'", "à", "sans"].includes(prev.lower))) {
                push(token, token.end, "voir", MESSAGES.voirInf, "voire_voir", "homophone");
            }
            // « Elle est toute étonnée » → tout (devant une voyelle, « tout » adverbe reste invariable).
            if (token.lower === "toute" && next && VOWEL_START.test(next.lower) && !/^h/.test(next.lower) && has(next, /:[AQ]/) && !has(next, /:N/) && prev && (BE_FORMS.has(prev.lower) || ATTRIBUTE_ADVERBS.has(prev.lower))) {
                push(token, token.end, "tout", MESSAGES.toutVoyelle, "toute_tout", "accord");
            }
            // « plus tôt bien » → plutôt ; « partir plutôt pour éviter » → plus tôt.
            if (token.lower === "plus" && next?.lower === "tôt" && prev?.lower !== "le" && tokens[i + 2] && tokens[i + 2].lower !== "possible" && (["bien", "mal", "content", "contente", "contents", "contentes", "facile", "difficile", "bon", "bonne", "sympa", "rare", "rapide", "lent", "lente"].includes(tokens[i + 2].lower) || (isPureAdjective(tokens[i + 2]) && !has(tokens[i + 2], /:N/)))) {
                push(token, next.end, "plutôt", MESSAGES.plutot, "plus_tot_plutot", "homophone");
            }
            // « ce qui est dit plutôt qu'à la personne », « plutôt que de partir » : « plutôt que » + préposition
            // ou infinitif compare deux choix, ce n'est pas « plus tôt que prévu ».
            const ratherThan = ["que", "qu'"].includes(next?.lower) && tokens[i + 2] && (/^(de|d')$/.test(tokens[i + 2].lower) || PREPOSITIONS.has(tokens[i + 2].lower) || has(tokens[i + 2], /:Y/));
            if (token.lower === "plutôt" && prev && morph(prev).some((m) => /:V/.test(m) && EARLY_VERBS.has(lemmaOf(m))) && (endOrPunct(next) || ["pour", "afin", "que", "qu'", "le", "la", "ce", "cette", "demain", "ce"].includes(next.lower)) && !ratherThan) {
                push(token, token.end, "plus tôt", MESSAGES.plusTot, "plutot_plus_tot", "homophone");
            }
            // « Quelque soit ta décision » → Quelle que soit.
            if (token.lower === "quelque" && ["soit", "soient", "fût", "fussent", "puisse", "puissent", "sera", "serait"].includes(next?.lower)) {
                const group = tokens[i + 2] && ALL_DETS.has(tokens[i + 2].lower) ? tokens[i + 3] : tokens[i + 2];
                const nounMorph = group ? morph(group).filter((m) => /:N/.test(m)) : [];
                const feminine = nounMorph.length && nounMorph.every((m) => /:f/.test(m));
                const plural = /nt$/.test(next.lower);
                const form = `quel${feminine ? "le" : ""}${plural ? "s" : ""} que`;
                push(token, token.end, form, MESSAGES.quelQue, "quelque_quel_que", "homophone");
            }
            // « Elle ma appelé » → m'a ; « il ta laissé » → t'a.
            if (["ma", "ta"].includes(token.lower) && next && isParticiple(next) && !morph(next).some((m) => /:N/.test(m) && /:f/.test(m)) && prev && (SUBJECTS.has(prev.lower) || ["ne", "n'", "qui"].includes(prev.lower) || nounPhraseBefore(tokens, i, null))) {
                push(token, token.end, token.lower === "ma" ? "m'a" : "t'a", token.lower === "ma" ? MESSAGES.ma : MESSAGES.ta, "ma_ma", "homophone");
            }
            // « Je lai vu » → l'ai.
            if (token.lower === "lai" && prev && ["je", "j'"].includes(prev.lower) && next && (isParticiple(next) || has(next, /:W/))) {
                push(token, token.end, "l'ai", MESSAGES.lai, "lai_lai", "homophone");
            }
            // « Mais amis arrivent » → Mes ; « essayé, mes ça ne marche pas » → mais.
            if (token.lower === "mais" && clauseStart(tokens, i) && next && morph(next).some((m) => /:N/.test(m) && /:p/.test(m)) && !has(next, /:[VG]/) && tokens[i + 2] && has(tokens[i + 2], /:V[^/]*:(Ip|Iq|If|K)/) && !has(tokens[i + 2], /:[NA]/)) {
                push(token, token.end, "mes", MESSAGES.mesDet, "mais_mes", "homophone");
            }
            if (token.lower === "mes" && next && (SUBJECTS.has(next.lower) || ["c'", "on", "ça", "il", "pourtant", "bon", "non", "si"].includes(next.lower))) {
                push(token, token.end, "mais", MESSAGES.mes, "mes_mais", "homophone");
            }
            // « Il a perdu c'est clés » → ses.
            if (token.lower === "c'" && next?.lower === "est" && tokens[i + 2] && morph(tokens[i + 2]).some((m) => /:N/.test(m) && /:p/.test(m)) && !has(tokens[i + 2], /:[AQVW]/) && prev && has(prev, /:[QV]/) && !clauseStart(tokens, i)) {
                push(token, next.end, "ses", MESSAGES.ses, "cest_ses", "homophone");
            }
            // « Il ne si attendait pas » → s'y.
            if (token.lower === "si" && prev && ["ne", "n'", "il", "elle", "on", "ils", "elles"].includes(prev.lower) && next && has(next, /:V[^/]*:(Ip|Iq|If|K|Is)/) && !has(next, /:[NAW]/)) {
                push(token, token.end, "s'y", MESSAGES.sy, "si_sy", "homophone");
            }
            // « Quand j'étais petit, je jouai souvent » → jouais : habitude passée.
            if (prev && ["je", "j'"].includes(prev.lower) && /ai$/.test(token.lower) && hasConj) {
                const entry = morph(token).find((m) => /:V[^/]*:Is:1s/.test(m));
                // Repère d'habitude dans la même proposition (« je jouais souvent », « chaque été »),
                // ou « Quand j'étais petit, … » en tête de phrase.
                let from = i - 1;
                while (from > 0 && !tokens[from - 1].punct && from > i - 6) {
                    from--;
                }
                let to = i + 1;
                while (to < tokens.length && !tokens[to].punct && to < i + 4) {
                    to++;
                }
                const near = tokens.slice(from, to).map((t) => t.lower);
                const habit = near.some((w, k) => HABIT_WORDS.has(w) || (["chaque", "tous"].includes(w) && TIME_NOUNS.has((near[k + 1] === "les" ? near[k + 2] : near[k + 1])?.replace(/s$/, "") ?? "")))
                    || (["quand", "lorsque", "lorsqu'"].includes(tokens[0]?.lower) && tokens.slice(1, 5).some((t) => ["étais", "étions"].includes(t.lower)) && tokens.slice(2, 6).some((t) => ["petit", "petite", "petits", "jeune", "jeunes", "enfant", "enfants", "gamin", "gamine", "ado"].includes(t.lower)));
                if (entry && habit && !has(token, /:V[^/]*:(Ip|If)/)) {
                    const form = conj.getConj(lemmaOf(entry), ":Iq", ":1s");
                    if (form && form !== token.lower) {
                        push(token, token.end, form, MESSAGES.imparfait, "passe_simple_imparfait", "conjugaison");
                    }
                }
            }
            // « Demain, je viendrais » → viendrai ; « J'aimerai bien un café » → aimerais.
            if (prev && ["je", "j'"].includes(prev.lower) && /rai?s?$/.test(token.lower) && hasConj) {
                const conditional = morph(token).find((m) => /:V[^/]*:K:1s/.test(m));
                const future = morph(token).find((m) => /:V[^/]*:If:1s/.test(m));
                const words = tokens.map((t) => t.lower);
                const futureMarker = words.some((w) => FUTURE_WORDS.has(w)) && !words.some((w) => ["si", "s'"].includes(w));
                // « Je devrais être occupé la semaine prochaine », « je pourrais avoir besoin de toi demain »,
                // « je ferais mieux de… la prochaine fois » : probabilité, éventualité ou conseil, le
                // conditionnel est juste.
                const nuance = conditional && (["devoir", "pouvoir"].includes(lemmaOf(conditional)) || ["mieux", "bien"].includes(next?.lower));
                if (conditional && futureMarker && !nuance && !WISH_LEMMAS.has(lemmaOf(conditional)) && !futureInPast(tokens, i)) {
                    const form = conj.getConj(lemmaOf(conditional), ":If", ":1s");
                    if (form && form !== token.lower) {
                        push(token, token.end, form, MESSAGES.futur, "conditionnel_futur", "conjugaison");
                    }
                }
                if (future && WISH_LEMMAS.has(lemmaOf(future)) && !futureMarker && ["bien", "un", "une", "des", "du", "vous", "te", "savoir", "avoir"].concat([]).some((w) => w === next?.lower || has(next, /:Y/))) {
                    const form = conj.getConj(lemmaOf(future), ":K", ":1s");
                    if (form && form !== token.lower) {
                        push(token, token.end, form, MESSAGES.conditionnel, "futur_conditionnel", "conjugaison");
                    }
                }
            }
            // « des articles très intéressant » → intéressants : adjectif après un adverbe.
            if (prev && ["très", "trop", "assez", "vraiment", "particulièrement", "extrêmement"].includes(prev.lower) && isPureAdjective(token) && !has(token, /:[NQ]/) && i >= 3) {
                const nounToken = tokens[i - 2];
                const start = simpleNounPhrase(tokens, i - 1, null);
                // « rend la marche à ces endroits très agréable » : attribut d'un autre mot. On s'en tient
                // au pluriel oublié après un nom pluriel, sans verbe d'opinion avant, en fin de groupe.
                const opinion = tokens.slice(0, start).some((t) => morph(t).some((m) => /:V/.test(m) && ["rendre", "trouver", "juger", "estimer", "considérer", "croire", "penser", "trouver"].includes(lemmaOf(m))));
                const groupEnds = endOrPunct(next) || PREPOSITIONS.has(next.lower) || ["et", "mais", "ou", "qui", "que", "sur"].includes(next.lower);
                if (start >= 0 && noun(nounToken, null) && PLURAL_DETS.has(tokens[start].lower) && !TIME_NOUNS.has(nounToken.lower) && !TIME_NOUNS.has(nounToken.lower.replace(/s$/, "")) && !opinion && groupEnds && !morph(token).some((m) => /:A/.test(m) && /:[pi]/.test(m))) {
                    const nounMorph = morph(nounToken).filter((m) => /:N/.test(m));
                    const gender = nounMorph.every((m) => /:f/.test(m)) ? "f" : nounMorph.every((m) => /:m/.test(m)) ? "m" : null;
                    const number = DET_PLUR.has(tokens[start].lower) ? "p" : DET_SING.has(tokens[start].lower) ? "s" : null;
                    if (gender && number && !morph(token).some((m) => /:A/.test(m) && new RegExp(`:[${gender}e]:[${number}i]`).test(m))) {
                        const form = inflectAdjective(token, gender, number);
                        if (form && form !== token.lower) {
                            push(token, token.end, form, `${MESSAGES.adjectifAdverbe} : « ${form} ».`, "accord_adjectif_adverbe", "accord");
                        }
                    }
                }
            }
            // « nous-même » → nous-mêmes.
            if (["nous-même", "eux-même", "elles-même"].includes(token.lower)) {
                push(token, token.end, `${token.lower}s`, MESSAGES.memes, "memes", "accord");
            }
            // « aucunes raison » → aucune.
            if (["aucuns", "aucunes"].includes(token.lower) && next && morph(next).some((m) => /:N/.test(m) && /:s/.test(m)) && !morph(next).some((m) => /:N/.test(m) && /:p/.test(m))) {
                push(token, token.end, token.lower.slice(0, -1), MESSAGES.aucun, "aucun_pluriel", "accord");
            }
            // « Il parle Anglais » → anglais.
            if (LANGUAGES.has(token.lower) && /^\p{Lu}/u.test(token.text) && !clauseStart(tokens, i) && prev && (morph(prev).some((m) => /:V/.test(m) && LANGUAGE_VERBS.has(lemmaOf(m))) || (["le", "l'", "en"].includes(prev.lower) && morph(tokens[i - 2] ?? prev).some((m) => /:V/.test(m) && LANGUAGE_VERBS.has(lemmaOf(m)))))) {
                push(token, token.end, token.lower, MESSAGES.langue, "langue_minuscule", "majuscule");
                lastResult().suggestions = [token.lower];
            }
            // « C'est nous qui ont raison » → avons.
            if (token.lower === "qui" && ["nous", "vous", "toi", "moi"].includes(prev?.lower) && tokens[i - 2]?.lower === "est" && tokens[i - 3]?.lower === "c'" && next && hasConj) {
                const person = { nous: ":1p", vous: ":2p", toi: ":2s", moi: ":1s" }[prev.lower];
                const entry = finiteEntryLoose(next);
                if (entry && !has(next, new RegExp(`:V[^/]*${person}`))) {
                    const forms = personForms(entry, person, next.lower, tokens, i + 1);
                    if (forms.length) {
                        push(next, next.end, forms, `${MESSAGES.cestQui} (${prev.lower}) : « ${forms[0]} ».`, "cest_qui", "conjugaison");
                    }
                }
            }
            // « Quelle chance nous avons eu ! » → eue.
            if (QUEL.has(token.lower) && clauseStart(tokens, i) && next && noun(next, null) && hasConj) {
                let k = i + 2;
                // Le sujet doit aller avec l'auxiliaire (« quelle mouche nous a piqués » : « nous » est complément).
                const AVOIR_BY_SUBJECT = { je: "ai", "j'": "ai", tu: "as", il: "a", elle: "a", on: "a", nous: "avons", vous: "avez", ils: "ont", elles: "ont" };
                if (AVOIR_BY_SUBJECT[tokens[k]?.lower]) {
                    if (tokens[k + 1]?.lower !== AVOIR_BY_SUBJECT[tokens[k].lower]) {
                        return;
                    }
                    k++;
                }
                const aux = tokens[k];
                const pp = tokens[k + 1];
                const entry = pp && participleEntry(pp);
                if (aux && AVOIR_FORMS.has(aux.lower.split("-")[0]) && entry && /^.{3}t/.test(conj.getVtyp(lemmaOf(entry)) || "")) {
                    const nounMorph = morph(next).filter((m) => /:N/.test(m));
                    const gender = nounMorph.every((m) => /:f/.test(m)) ? "f" : nounMorph.every((m) => /:m/.test(m)) ? "m" : null;
                    const number = /s$/.test(token.lower) ? "p" : "s";
                    const [, g, n] = participleTags(pp);
                    if (gender && !((g === gender || g === "e") && (n === number || n === "i"))) {
                        const form = qForm(lemmaOf(entry), gender, number);
                        if (form && form !== pp.lower) {
                            push(pp, pp.end, form, MESSAGES.quelExclamatif, "ppas_quel", "accord");
                        }
                    }
                }
            }
            // « Cette erreur, je l'ai vu trop tard » → vue : « l' » reprend le nom détaché en tête.
            if (token.lower === "l'" && next && AVOIR_FORMS.has(next.lower) && tokens[i + 2] && participleEntry(tokens[i + 2]) && hasConj) {
                const comma = tokens.findIndex((t) => t.text === ",");
                const groupEnd = comma > 0 ? nounGroupEnd(tokens, 0) : -1;
                if (comma > 0 && groupEnd === comma) {
                    let head = groupEnd - 1;
                    while (head > 0 && !has(tokens[head], /:N/)) {
                        head--;
                    }
                    // « Cette fois, elle l'a blâmé » : un complément de temps en tête n'est pas repris par « l' ».
                    const timeAhead = TIME_NOUNS.has(tokens[head].lower) || isTimeComplement(tokens, 0);
                    const nounMorph = timeAhead ? [] : morph(tokens[head]).filter((m) => /:N/.test(m));
                    const gender = nounMorph.length && nounMorph.every((m) => /:f/.test(m)) ? "f" : nounMorph.length && nounMorph.every((m) => /:m/.test(m)) ? "m" : null;
                    const number = DET_SING.has(tokens[0].lower) ? "s" : null;
                    const pp = tokens[i + 2];
                    const [, g, n] = participleTags(pp);
                    if (gender && number && !((g === gender || g === "e") && (n === number || n === "i"))) {
                        const form = qForm(lemmaOf(participleEntry(pp)), gender, number);
                        if (form && form !== pp.lower) {
                            push(pp, pp.end, form, `${MESSAGES.lAvant} « ${tokens.slice(0, head + 1).map((t) => t.text).join(" ")} » est placé avant : le participe s'accorde avec lui.`, "ppas_l_avant", "accord");
                        }
                    }
                }
            }
            // « Ci tu veux » → Si.
            if (token.lower === "ci" && clauseStart(tokens, i) && next && (SUBJECTS.has(next.lower) || ["on", "c'", "ça"].includes(next.lower))) {
                push(token, token.end, "si", MESSAGES.si, "ci_si", "homophone");
            }
            // « Nous somme » → sommes.
            if (token.lower === "somme" && prev?.lower === "nous" && clauseStart(tokens, i - 1)) {
                push(token, token.end, "sommes", `${MESSAGES.personneVerbe} : « nous sommes ».`, "nous_verbe", "conjugaison");
            }
            // « Pensez à vérifié » → vérifier : « à » + infinitif après penser, commencer, réussir…
            if (token.lower === "à" && prev && next && morph(prev.text.includes("-") ? { text: prev.text.split("-")[0], punct: false } : prev).some((m) => /:V/.test(m) && A_INFINITIVE_VERBS.has(lemmaOf(m)))) {
                let k = i + 1;
                while (tokens[k] && PRONOUNS_BEFORE_VERB.has(tokens[k].lower) && k < i + 3) {
                    k++;
                }
                const verb = tokens[k];
                const entry = verb && participleEntry(verb);
                if (entry && /er$/.test(lemmaOf(entry)) && /é(e|s|es)?$/.test(verb.lower) && !has(verb, /:[YN]/)) {
                    push(verb, verb.end, lemmaOf(entry), MESSAGES.infinitifA, "infinitif_apres_a", "infinitif");
                    vetoes.push({ start: token.start, end: verb.end, rule: /conf_a_à|infi/ });
                }
            }
            // « J'ai mis à jour les règles et redémarrer le routeur » → redémarré : participe coordonné.
            if (["et", "puis"].includes(prev?.lower) && has(token, /:Y/) && /er$/.test(token.lower) && hasConj && !has(token, /:N/)) {
                let k = i - 2;
                let found = null;
                while (k >= 0 && !/[.!?;]/.test(tokens[k].text)) {
                    if (AVOIR_FORMS.has(tokens[k].lower) && has(tokens[k + 1], /:V/) && !has(tokens[k + 1], /:Y/)) {
                        found = tokens[k + 1];
                        break;
                    }
                    if ((has(tokens[k], /:Y/) && !has(tokens[k], /:N/)) || morph(tokens[k]).some((m) => /:V/.test(m) && INFINITIVE_VERBS.has(lemmaOf(m)))) {
                        break;  // un infinitif plus tôt : « pour vérifier et redémarrer » est juste
                    }
                    k--;
                }
                const foundLemma = found && lemmaOf(participleEntry(found) ?? morph(found).find((m) => /:V/.test(m)));
                if (found && !TAKES_INFINITIVE.has(foundLemma)) {
                    const pp = conj.getConj(token.lower, ":Q", ":m:s");
                    if (pp && pp !== token.lower) {
                        push(token, token.end, pp, MESSAGES.coordonne, "participe_coordonne", "infinitif");
                    }
                }
            }
            // « Est-ce-que » → Est-ce que.
            if (token.lower === "est-ce-que") {
                push(token, token.end, "est-ce que", MESSAGES.estceque, "est_ce_que", "orthographe");
            }
            // « tous à fait », « toute à fait » → tout à fait.
            if (["tous", "toute", "toutes"].includes(token.lower) && next?.lower === "à" && tokens[i + 2]?.lower === "fait") {
                push(token, token.end, "tout", MESSAGES.toutafait, "tout_a_fait", "accord");
            }
            // « mes coordonnés » → coordonnées.
            if (token.lower === "coordonnés" && prev && ["les", "mes", "tes", "ses", "nos", "vos", "leurs", "vos", "des", "ces"].includes(prev.lower) && !["par", "avec", "entre"].includes(next?.lower)) {
                push(token, token.end, "coordonnées", MESSAGES.coordonnees, "coordonnees", "orthographe");
            }
            // « Quelle vienne ou non » → Qu'elle : en tête de phrase, devant un subjonctif.
            if (QUEL.has(token.lower) && clauseStart(tokens, i) && next && has(next, /:V[^/]*:Sp/) && !has(next, /:V[^/]*:(Ip|Iq)/) && !has(next, /:[NA]/)) {
                push(token, token.end, /s$/.test(token.lower) ? "qu'elles" : "qu'elle", MESSAGES.quelleSubj, "quel_quelle");
            }
            if (/^\d+$/.test(token.text) && next?.text === "€" && next.start === token.end) {
                push(token, next.end, `${token.text} €`, `${MESSAGES.unite} : « ${token.text} € ».`, "nombre_colle", "typographie");
            }
            // 0d. « Personnes ne les réussissait » → Personne ne.
            if (token.lower === "personnes" && clauseStart(tokens, i) && ["ne", "n'"].includes(next?.lower)) {
                push(token, token.end, "personne", MESSAGES.personne, "personne_ne", "accord");
            }
            // 0e. « tu vas l'adorée », « je peux le changé » → l'adorer, le changer.
            if (hasConj && has(token, /:V[^/]*:(Ip|Iq|If|K)/) && morph(token).some((m) => INFINITIVE_VERBS.has(lemmaOf(m)) && /:V/.test(m))) {
                let k = i + 1;
                while (tokens[k] && PRONOUNS_BEFORE_VERB.has(tokens[k].lower) && k < i + 3) {
                    k++;
                }
                const verb = tokens[k];
                const entry = verb && k > i + 1 && participleEntry(verb);
                // « ils voulaient les damnés » : après vouloir, devoir ou pouvoir, « le », « la », « les »
                // suivis d'un nom sont un complément (pas de nom possible directement après « aller »).
                const isAller = morph(token).some((m) => lemmaOf(m) === "aller");
                const article = ["le", "la", "les", "l'"].includes(tokens[k - 1]?.lower) && has(verb, /:N/);
                if (entry && (isAller || !article) && /er$/.test(lemmaOf(entry)) && /é(e|s|es)?$/.test(verb.lower) && !has(verb, /:Y/)) {
                    push(verb, verb.end, lemmaOf(entry), MESSAGES.infinitif, "infinitif_apres_aller", "infinitif");
                }
            }
            // 0f. « Nous avons reçu votre demande et nous reviendront » → reviendrons : « nous » sujet
            // après « et » ou « mais », quand la phrase a déjà « nous » sujet d'un verbe à la 1re personne.
            if ((token.lower === "nous" || token.lower === "vous") && ["et", "mais", "puis"].includes(prev?.lower) && next && hasConj) {
                const person = token.lower === "nous" ? ":1p" : ":2p";
                const earlier = tokens.slice(0, i - 1).some((t, j) => t.lower === token.lower && has(tokens[j + 1], new RegExp(`:V[^/]*${person}`)));
                const verbEntry = morph(next).find((m) => /:V[^/]*:(Ip|Iq|If|K)/.test(m));
                if (earlier && verbEntry && !has(next, new RegExp(`:V[^/]*${person}`)) && !has(next, /:[NAW]/)) {
                    const tense = /:(Ip|Iq|If|K)/.exec(verbEntry)[0];
                    const form = conj.getConj(lemmaOf(verbEntry), tense, person);
                    if (form && form !== next.lower) {
                        push(next, next.end, form, `${MESSAGES.personneVerbe} : « ${token.lower} ${form} ».`, `${token.lower}_verbe`, "conjugaison");
                    }
                }
            }
            // 0b. « 21an » → 21 ans.
            const glued = GLUED_NUMBER.exec(token.text);
            if (glued) {
                const count = Number(glued[1]);
                const noun = glued[2];
                const plural = count >= 2 && !INVARIABLE_PLURAL.test(noun);
                const singular = count < 2 && /s$/i.test(noun) && !/^(mois|fois)$/i.test(noun);
                const fixed = `${glued[1]} ${plural ? `${noun}s` : singular ? noun.slice(0, -1) : noun}`;
                push(token, token.end, fixed, `${MESSAGES.nombre}${plural ? MESSAGES.nombrePluriel : singular ? MESSAGES.nombreSingulier : ""} : « ${fixed} ».`, "nombre_colle", "typographie");
            }
            // 1. « Tant qu'à moi » → Quant à moi ; « tant qu'à faire » (+ infinitif) reste.
            if (token.lower === "tant" && next?.lower === "qu'" && tokens[i + 2]?.lower === "à") {
                const after = tokens[i + 3];
                // « tant qu'à faire », « tant qu'à y être » (infinitif, éventuellement précédé d'un pronom) restent.
                if (after && !after.punct && !has(after, /:Y/) && !OBJECT_PRONOUNS.has(after.lower)) {
                    push(token, tokens[i + 2].end, "quant à", MESSAGES.quanta, "tant_qua", "homophone");
                }
            }
            // 2. « Quoique tu fasses, … » → Quoi que ; « quoiqu'il soit malade » (= bien que) reste.
            if (["quoique", "quoiqu'"].includes(token.lower)) {
                let k = i + 1;
                if (token.lower === "quoique" && SUBJECTS.has(tokens[k]?.lower)) {
                    k++;
                } else if (token.lower === "quoiqu'" && ["il", "ils", "elle", "elles", "on"].includes(tokens[k]?.lower)) {
                    k++;
                } else {
                    return;
                }
                const verb = tokens[k];
                const entry = verb && morph(verb).find((m) => /:V[^/]*:S[pq]/.test(m));
                if (entry && QUOI_QUE_VERBS.has(lemmaOf(entry)) && endOrPunct(tokens[k + 1])) {
                    push(token, token.end, token.lower === "quoique" ? "quoi que" : "quoi qu'", MESSAGES.quoique, "quoique_quoi_que", "homophone");
                }
            }
            // 3. « Si non, on reporte » → Sinon.
            if (token.lower === "si" && next?.lower === "non" && clauseStart(tokens, i) && tokens[i + 2]?.text === ",") {
                push(token, next.end, "sinon", MESSAGES.sinon, "si_non", "homophone");
            }
            // 4. « Il est la depuis ce matin » → là ; « c'est la que » → là ; « il est la meilleure » reste.
            if (token.lower === "la" && i > 0 && (BE_FORMS.has(tokens[i - 1].lower) || ["voilà", "voici"].includes(tokens[i - 1].lower))) {
                const quiet = endOrPunct(next) || PLACE_FOLLOWERS.has(next.lower)
                    || (["que", "qu'"].includes(next.lower) && tokens[i - 2]?.lower === "c'");
                if (quiet && !(next && has(next, /:[NA]/) && !PLACE_FOLLOWERS.has(next.lower) && !endOrPunct(next))) {
                    push(token, token.end, "là", MESSAGES.la, "la_adverbe", "homophone");
                }
            }
            // 5. « Plus d'un technicien sont venus » → est.
            if (token.lower === "plus" && ["d'", "de"].includes(next?.lower) && ["un", "une"].includes(tokens[i + 2]?.lower)) {
                // Avec un nom seulement (« plus d'un technicien ») : « plus d'un ont été… » est toléré.
                let k = i + 3;
                if (!tokens[k] || !noun(tokens[k], "s")) {
                    return;
                }
                k++;
                const verb = tokens[k];
                const entry = verb && morph(verb).find((m) => /:V[^/]*:(Ip|Iq|If|K|Is):[^/]*3p/.test(m));
                if (entry && !REFLEXIVES.has(tokens[k - 1].lower)) {
                    const tense = /:(Ip|Iq|If|K|Is)/.exec(entry)[1];
                    const singular = hasConj ? conj.getConj(lemmaOf(entry), `:${tense}`, ":3s") : null;
                    if (singular) {
                        push(verb, verb.end, singular, MESSAGES.plusdun, "plus_dun", "accord");
                    }
                }
            }
            // 6. « Des pommes, j'en ai mangées » → mangé (sauf « … qu'il en a tirées », accord avec que).
            if (token.lower === "en" && next && AVOIR_FORMS.has(next.lower)) {
                let k = i + 2;
                while (tokens[k] && NEGATIONS.has(tokens[k].lower)) {
                    k++;
                }
                const pp = tokens[k];
                const [, gender, number] = pp ? participleTags(pp) : [];
                let clause = i - 1;
                while (clause >= 0 && !tokens[clause].punct) {
                    clause--;
                }
                const relative = tokens.slice(clause + 1, i).some((t) => ["que", "qu'"].includes(t.lower));
                // Seulement avec une quantité après (« j'en ai mangées trois ») : sans elle, l'accord
                // est toléré par certains grammairiens (« elle en avait eus »).
                const quantity = tokens[k + 1] && (/^\d/.test(tokens[k + 1].text) || has(tokens[k + 1], /:B/) || ["un", "une", "beaucoup", "plusieurs", "trop", "assez", "peu", "tant", "autant", "moins", "plus", "quelques-uns", "quelques-unes", "certains", "certaines"].includes(tokens[k + 1].lower));
                if (pp && !relative && quantity && (gender === "f" || number === "p")) {
                    const invariable = qForm(lemmaOf(participleEntry(pp)), "m", "s");
                    if (invariable && invariable !== pp.lower) {
                        push(pp, pp.end, invariable, MESSAGES.en, "ppas_en", "accord");
                    }
                }
            }
            // 7. « Combien de pommes as-tu mangé ? » → mangées.
            if (token.lower === "combien" && ["de", "d'"].includes(next?.lower)) {
                const nounToken = tokens[i + 2];
                const nounMorph = nounToken ? morph(nounToken).filter((m) => /:N/.test(m)) : [];
                if (nounMorph.length) {
                    const gender = nounMorph.every((m) => /:f/.test(m)) ? "f" : nounMorph.every((m) => /:m/.test(m)) ? "m" : null;
                    // « combien de temps » (invariable) : sens singulier, on ne dit rien.
                    const number = nounMorph.every((m) => /:p/.test(m)) ? "p" : null;
                    // « À combien de personnes… » : complément indirect, pas d'accord.
                    const indirect = PREPOSITIONS.has(prev?.lower);
                    for (let k = i + 3; k < Math.min(tokens.length - 1, i + 8) && !tokens[k].punct; k++) {
                        const aux = tokens[k].lower.split("-")[0];
                        if (AVOIR_FORMS.has(aux) && participleEntry(tokens[k + 1]) && gender && number) {
                            const pp = tokens[k + 1];
                            const [, g, n] = participleTags(pp);
                            // « combien de… » n'est complément d'objet que si le verbe a un autre sujet : inversé
                            // (« as-tu », « a-t-il ») ou placé avant l'auxiliaire (« combien de pommes Paul a… »).
                            // Sinon c'est le sujet (« Combien de candidats ont tenu leurs promesses », « combien
                            // de personnes t'ont offert… »). Un pronom complément devant l'auxiliaire (« tu l'as
                            // dit », « en as-tu… ») prend la place du complément ; « vécu », « coûté », « duré »
                            // ont un complément de mesure, sans accord.
                            const between = tokens.slice(i + 3, k);
                            const subject = tokens[k].text.includes("-") || between.some((t) => SUBJECTS.has(t.lower) || (/^\p{Lu}/u.test(t.text) && has(t, /:M/)) || ALL_DETS.has(t.lower));
                            const objectPronoun = ["l'", "le", "la", "les", "en"].includes(tokens[k - 1]?.lower);
                            const measure = ["vivre", "coûter", "valoir", "peser", "mesurer", "durer", "courir", "régner", "dormir", "marcher", "attendre", "travailler", "rouler", "nager"].includes(lemmaOf(participleEntry(pp)));
                            if ((g !== gender || n !== number) && !indirect && subject && !objectPronoun && !measure) {
                                const form = qForm(lemmaOf(participleEntry(pp)), gender, number);
                                if (form && form !== pp.lower) {
                                    push(pp, pp.end, form, MESSAGES.combien, "ppas_combien", "accord");
                                }
                            }
                            break;
                        }
                    }
                }
            }
            // 8. « Elle s'en est prise à moi » → pris.
            if (["s'", "se", "m'", "me", "t'", "te", "nous", "vous"].includes(token.lower) && next?.lower === "en" && BE_FORMS.has(tokens[i + 2]?.lower)) {
                const pp = tokens[i + 3];
                const entry = pp && participleEntry(pp);
                if (entry && lemmaOf(entry) === "prendre" && pp.lower !== "pris" && ["à", "au", "aux"].includes(tokens[i + 4]?.lower)) {
                    push(pp, pp.end, "pris", MESSAGES.senprendre, "sen_prendre", "accord");
                }
            }
            // 9. « Mange-s-en », « Achète-en », « Pense-y » → Manges-en, Achètes-en, Penses-y.
            const imperative = /^(\p{L}+e)(-s)?-(en|y)$/iu.exec(token.text);
            if (imperative && clauseStart(tokens, i)) {
                const base = imperative[1];
                if (morph({ text: base, punct: false }).some((m) => /:V[^/]*:E:2s/.test(m))) {
                    push(token, token.end, `${base}s-${imperative[3]}`, MESSAGES.imperatif, "imperatif_s", "conjugaison");
                }
            }
            // 10. « Les enfants obéissant sont rares » → obéissants (adjectif sans complément).
            // Campagne 11 : aussi en fin de phrase, sans complément, quand le dictionnaire le connaît comme adjectif
            // et pas comme nom (« le remplacement de ces équipements vieillissant. » → vieillissants ; pas « une
            // remise étudiant ? »).
            const c11acAtEnd = (!next || /^[.!?;…]$/.test(next.text)) && has(token, /:A/) && !has(token, /:N/);
            if (/ant$/.test(token.lower) && i >= 2 && has(token, /:V[^/]*:P/) && (c11acAtEnd || (next && has(next, /:V[^/]*:(Ip|Iq|Is|If|K)/) && !has(next, /:[NA]/)))) {
                const start = simpleNounPhrase(tokens, i, null);
                const nounToken = tokens[i - 1];
                const nounMorph = morph(nounToken).filter((m) => /:N/.test(m));
                if (start >= 0 && nounMorph.length) {
                    const plural = DET_PLUR.has(tokens[start].lower);
                    const feminine = nounMorph.every((m) => /:f/.test(m));
                    const form = token.lower + (feminine ? "e" : "") + (plural ? "s" : "");
                    if (form !== token.lower && morph({ text: form, punct: false }).some((m) => /:A/.test(m))) {
                        push(token, token.end, form, MESSAGES.adjectif, "adjectif_verbal", "accord");
                    }
                }
            }
        }

        // --- Campagne du 06/11/2026 ---
        const INF_PREPS = new Set(["à", "de", "d'", "pour", "sans", "par"]);
        const A_INF_WORDS = new Set(["facile", "faciles", "difficile", "difficiles", "simple", "simples", "impossible", "impossibles", "agréable", "agréables", "dur", "dure", "durs", "dures",
            "pénible", "pénibles", "compliqué", "compliquée", "compliqués", "compliquées", "prêt", "prête", "prêts", "prêtes", "lourd", "lourde", "long", "longue", "lent", "lente",
            "délicat", "délicate", "intéressant", "intéressante", "amusant", "amusante", "drôle", "drôles", "rapide", "rapides", "machine", "machines", "salle", "fer", "chambre",
            "planche", "table", "pince", "brosse", "moulin", "pâte", "crème", "papier", "corde", "rouleau", "sac", "boîte", "verre", "fil", "chose", "choses", "rien", "beaucoup", "peu", "reste"]);
        const INF_CLITICS = new Set(["le", "la", "les", "l'", "me", "m'", "te", "t'", "se", "s'", "nous", "vous", "lui", "leur", "y", "en", "ne", "n'", "pas", "plus", "jamais", "rien"]);
        const DE_INF_LEMMAS = new Set(["oublier", "essayer", "décider", "arrêter", "cesser", "finir", "refuser", "accepter", "permettre", "demander", "choisir", "éviter", "tenter", "venir", "prier", "envisager", "rêver", "craindre", "risquer", "promettre", "proposer", "conseiller", "interdire", "empêcher", "menacer", "mériter", "négliger", "charger", "dépêcher", "souvenir", "rappeler", "penser", "permettre", "suggérer", "recommander", "ordonner", "dire", "écrire", "jurer"]);
        const DE_INF_WORDS = new Set(["merci", "besoin", "envie", "temps", "moyen", "peur", "honte", "raison", "droit", "possibilité", "occasion", "intention", "façon", "manière", "afin", "capable", "content", "contente", "ravi", "ravie", "fier", "fière", "obligé", "obligée", "libre", "sûr", "sûre", "certain", "certaine", "important", "nécessaire", "possible", "impossible", "difficile", "facile", "utile", "inutile", "prière", "avant", "plutôt"]);
        const IMPERATIVE_LINKS = new Set(["puis", "et", "ensuite", "enfin", "alors", "mais", "ou"]);
        const STATE_ADJECTIVES = new Set(["malade", "malades", "absent", "absente", "occupé", "occupée", "prêt", "prête", "fatigué", "fatiguée", "content", "contente", "fermé", "fermée", "ouvert", "ouverte", "cassé", "cassée", "parti", "partie", "enceinte", "seul", "seule", "libre", "disponible", "désolé", "désolée", "ravi", "ravie", "gentil", "gentille", "sympa", "génial", "géniale", "nul", "nulle", "fini", "finie", "complet", "complète", "vide", "plein", "pleine", "loin", "proche", "sûr", "sûre", "heureux", "heureuse", "triste", "énervé", "énervée", "inquiet", "inquiète", "furieux", "furieuse", "déçu", "déçue", "en", "là"]);
        const NATIONALITIES = new Set(["Belge", "Belges", "Français", "Française", "Françaises", "Anglais", "Anglaise", "Anglaises", "Américain", "Américaine", "Américains", "Américaines", "Allemand", "Allemande", "Allemands", "Allemandes", "Italien", "Italienne", "Italiens", "Italiennes", "Espagnol", "Espagnole", "Espagnols", "Espagnoles", "Suisse", "Suisses", "Canadien", "Canadienne", "Canadiens", "Canadiennes", "Japonais", "Japonaise", "Japonaises", "Chinois", "Chinoise", "Chinoises", "Portugais", "Portugaise", "Portugaises", "Marocain", "Marocaine", "Marocains", "Marocaines", "Algérien", "Algérienne", "Algériens", "Algériennes", "Tunisien", "Tunisienne", "Tunisiens", "Tunisiennes", "Russe", "Russes", "Grec", "Grecque", "Grecs", "Grecques", "Polonais", "Polonaise", "Polonaises", "Néerlandais", "Néerlandaise", "Néerlandaises", "Québécois", "Québécoise", "Québécoises", "Sénégalais", "Sénégalaise", "Ivoirien", "Ivoirienne", "Turc", "Turque", "Turcs", "Turques", "Brésilien", "Brésilienne", "Mexicain", "Mexicaine", "Irlandais", "Irlandaise", "Écossais", "Écossaise", "Suédois", "Suédoise", "Norvégien", "Norvégienne", "Danois", "Danoise", "Autrichien", "Autrichienne", "Roumain", "Roumaine", "Ukrainien", "Ukrainienne", "Libanais", "Libanaise", "Indien", "Indienne", "Coréen", "Coréenne", "Vietnamien", "Vietnamienne", "Breton", "Bretonne", "Corse", "Basque", "Alsacien", "Alsacienne", "Européen", "Européenne", "Européens", "Européennes", "Africain", "Africaine"]);
        const LANGUAGE_NAMES = new Set(["Anglais", "Français", "Allemand", "Italien", "Espagnol", "Portugais", "Néerlandais", "Japonais", "Chinois", "Russe", "Arabe", "Coréen", "Polonais", "Grec", "Turc", "Suédois", "Hébreu", "Latin", "Breton", "Basque", "Corse", "Catalan", "Hindi", "Vietnamien", "Ukrainien", "Roumain"]);
        const COPULA = new Set(["suis", "es", "est", "sommes", "êtes", "sont", "était", "étais", "étaient", "être", "devenu", "devenue", "reste", "semble", "paraît"]);
        const SPEAK_VERBS = /^(?:parle|parles|parlent|parlons|parlez|parler|parlé|apprend|apprends|apprennent|apprendre|étudie|étudies|étudient|étudier|enseigne|enseignes|enseigner|comprend|comprends|comprendre|traduit|traduis|traduire|maîtrise|maîtriser|écrit|écris|écrire|lit|lis|lire)$/;

        function infinitiveOf(token) {
            for (const m of morph(token)) {
                if (/:V/.test(m)) {
                    const lemma = lemmaOf(m);
                    if (lemma && lemma !== token.lower) {
                        return lemma;
                    }
                }
            }
            return null;
        }
        const verbLemmas = (token) => morph(token).filter((m) => /:V/.test(m)).map(lemmaOf);
        const hasNounReading = (token) => has(token, /:N/);

        function campaignRules(tokens, push, line) {
            const text = (k) => tokens[k]?.lower ?? "";
            const imperativeLine = tokens.some((t, k) => !t.punct && has(t, /:E:2p/) && !hasNounReading(t)
                && (k === 0 || tokens[k - 1].punct || IMPERATIVE_LINKS.has(tokens[k - 1].lower)) && tokens[k - 1]?.lower !== "vous");
            tokens.forEach((token, i) => {
                if (token.punct) {
                    return;
                }
                const prev = tokens[i - 1];
                const next = tokens[i + 1];

                // 1. Préposition (+ pronom) + participe ou 2e personne → infinitif :
                //    « pensez à vous déconnectez », « Pour le renouvelé », « N'hésitez pas à passé »,
                //    « Merci de redémarrez », « laisse à désiré », « Points à traités », « de produirent ».
                // « Il ne les leur à pas imposés » : ce « à » est le verbe avoir, pas une préposition.
                const avoirMisspelt = token.lower === "à" && prev && (OBJECT_PRONOUNS.has(prev.lower) || SUBJECTS.has(prev.lower));
                // « a pour nous cessé » : temps composé ; « de lui vous prenez » : le pronom est le
                // complément de la préposition, la suite est une autre proposition.
                // (« m'a conseillé d'arrêté » : le participe « conseillé » ferme le temps composé.)
                const COMPOUND_AUX = ["a", "ai", "as", "avons", "avez", "ont", "avait", "avaient", "est", "sont", "était", "été"];
                const compound = COMPOUND_AUX.includes(text(i - 1)) || (COMPOUND_AUX.includes(text(i - 2)) && !isParticiple(prev));
                const stressedObject = ["lui", "elle", "eux", "elles", "moi", "toi", "soi"].includes(text(i + 1));
                if (INF_PREPS.has(token.lower) && hasConj && !avoirMisspelt && !compound && !stressedObject) {
                    let j = i + 1;
                    let clitic = false;
                    let objectClitic = false;
                    while (j < tokens.length && INF_CLITICS.has(tokens[j].lower) && j - i <= 3) {
                        clitic ||= !["ne", "n'", "pas", "plus", "jamais", "rien"].includes(tokens[j].lower);
                        objectClitic ||= ["me", "m'", "te", "t'", "se", "s'", "nous", "vous", "lui", "leur", "y", "en"].includes(tokens[j].lower);
                        j++;
                    }
                    const skipped = j > i + 1;
                    const w = tokens[j];
                    // « la foire d'empoigne » : locution figée, pas un verbe.
                    if (w && !w.punct && /^\p{Ll}/u.test(w.text) && !has(w, /:Y/) && !NOT_PARTICIPLE.has(w.lower) && w.lower !== "empoigne") {
                        // « le temps de fini le rapport » : participe en -i/-u suivi de son complément.
                        const objectFollows = tokens[j + 1] && ALL_DETS.has(tokens[j + 1].lower);
                        const participle = (/(?:é|ée|és|ées)$/.test(w.lower) || (/(?:i|u)$/.test(w.lower) && objectFollows && w.lower.length > 3)) && has(w, /:Q/);
                        const second = /ez$/.test(w.lower) && has(w, /:V[^/]*:2p/);
                        // Un verbe conjugué juste après « de » (« permet aux plantes de produirent ») ; jamais
                        // après un pronom (« de lui voulait », « de vous y contribuera » : le verbe principal).
                        const finite = !participle && !second && !skipped && has(w, /:V[^/]*:(?:Ip|Iq|Is|If|K|Sp)/) && !has(w, /:[NAQWGRM]/);
                        const lemma = infinitiveOf(w);
                        if (lemma && (participle || second || finite) && /(?:er|ir|re|oir)$/.test(lemma)) {
                            const head = [...tokens.slice(0, i)].reverse().find((t) => !t.punct && !["ne", "n'", "pas", "plus", "jamais", "vous", "te", "me", "nous"].includes(t.lower));
                            const headVerb = head && verbLemmas(head).some((l) => (token.lower === "à" ? A_INFINITIVE_VERBS.has(l) || l === "laisser" || l === "arriver" : DE_INF_LEMMAS.has(l)));
                            // « difficile à expliqué », « la machine à lavé » : adjectif ou nom qui appelle « à » + infinitif.
                            const headWord = head && (token.lower !== "à" ? DE_INF_WORDS.has(head.lower) : A_INF_WORDS.has(head.lower));
                            // « tenir pour acquis », « laisser pour mort » : adjectif attendu.
                            const pourAttribute = token.lower === "pour" && head && verbLemmas(head).some((l) => ["tenir", "considérer", "compter", "laisser", "prendre", "donner", "passer", "faire"].includes(l));
                            const noun = hasNounReading(w) && !(objectFollows && (headVerb || headWord));
                            const determinerBefore = ["le", "la", "les", "l'"].includes(text(j - 1)) && !objectClitic;
                            const pluralParticipleAfterNoun = token.lower === "à" && participle && /s$/.test(w.lower) && !noun && !skipped && prev && hasNounReading(prev) && !has(prev, /:V/);
                            const ok = (objectClitic && !noun)
                                || (second && !noun && !determinerBefore)
                                || (finite && ["de", "d'", "pour"].includes(token.lower))
                                || (["pour", "sans"].includes(token.lower) && !noun && (participle || second) && !pourAttribute && !(determinerBefore && token.lower !== "pour"))
                                || (headVerb && (participle || second) && !determinerBefore)
                                || (headWord && (participle || second) && !noun && !determinerBefore)
                                || pluralParticipleAfterNoun;
                            if (ok && !(token.lower === "par" && participle)) {
                                push(w, w.end, keepCase(w.text, lemma), MESSAGES.infinitif ?? "Après une préposition, le verbe se met à l'infinitif.", "prep_infinitif", "conjugaison");
                            }
                        }
                    }
                }

                // 2. Consignes à l'impératif : « Faites fondre le beurre, puis ajouté le sucre »,
                //    « piquez-la et enfourné », « ne tarder pas ! » → ajoutez, enfournez, tardez.
                const isNe = ["ne", "n'"].includes(prev?.lower);
                if (hasConj && (imperativeLine || (isNe && /!\s*$/.test(line))) && (i === 0 || prev.punct || IMPERATIVE_LINKS.has(prev.lower) || isNe)) {
                    const w = token;
                    if ((/(?:é|er)$/.test(w.lower) && (has(w, /:Q/) || has(w, /:Y/))) && !hasNounReading(w) && (!isNe || ["pas", "plus", "jamais"].includes(next?.lower)) && next?.lower !== "par") {
                        const lemma = has(w, /:Y/) ? w.lower : infinitiveOf(w);
                        const form = lemma && /er$/.test(lemma) ? conj.getConj(lemma, ":E", ":2p") : null;
                        // « est arrêté et redémarré » : deux participes coordonnés, pas une consigne.
                        const afterLink = (i > 0 && (IMPERATIVE_LINKS.has(prev.lower) || prev.text === "," || prev.text === ";") && !(i > 1 && isParticiple(tokens[i - 2]) && !has(tokens[i - 2], /:E/))) || isNe;
                        // « veuillez raccrocher et composer le 988 » : deux infinitifs coordonnés ; « …, estimé
                        // collègue. » : participe épithète d'une apostrophe. Ni l'un ni l'autre n'est une consigne.
                        const infinitives = has(w, /:Y/) && ["et", "ou"].includes(prev?.lower) && has(tokens[i - 2], /:Y/) && !hasNounReading(tokens[i - 2]);
                        const vocative = next && !next.punct && hasNounReading(next) && !has(next, /:V/) && endOrPunct(tokens[i + 2]);
                        if (form && form !== w.lower && !infinitives && !vocative && (afterLink || (i === 0 && imperativeLine && next && !next.punct))) {
                            push(w, w.end, keepCase(w.text, form), "Consigne à l'impératif : « " + form + " ».", "imperatif_consigne", "conjugaison");
                        }
                    }
                }

                // 3. « Ma sœur et malade » → est : groupe nominal sujet + « et » + adjectif seul.
                const npStart = token.lower === "et" && i >= 2 ? simpleNounPhrase(tokens, i, null) : -1;
                if (token.lower === "et" && next && npStart >= 0 && clauseStart(tokens, npStart) && !has(prev, /:A/)
                    && has(next, /:[AQ]/) && (!hasNounReading(next) || STATE_ADJECTIVES.has(next.lower)) && !ALL_DETS.has(next.lower) && (endOrPunct(tokens[i + 2]) || ["et", "aujourd'hui", "depuis", "ce", "cette", "donc", "alors"].includes(text(i + 2)))
                    && !has(next, /:V[^/]*:(?:Ip|Iq|If|K)/) && !tokens.slice(0, i).some((t) => ["et", "ou"].includes(t.lower))) {
                    push(token, token.end, "est", MESSAGES.est, "et_est_attribut", "homophone");
                }

                // 4. « Merci a tous », « Bonjour a toi » → à.
                if (token.lower === "a" && prev && ["merci", "bonjour", "salut", "bonsoir", "bienvenue", "bravo", "félicitations", "courage", "rendez-vous"].includes(prev.lower)
                    && next && (["tous", "toutes", "toi", "vous", "tout", "demain", "bientôt", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"].includes(next.lower) || /^\p{Lu}/u.test(next.text) || ["la", "l'", "ma", "ta", "notre", "votre", "mon", "ton"].includes(next.lower))) {
                    push(token, token.end, "à", MESSAGES.aPrep ?? "Ici, il faut la préposition « à ».", "a_prep", "homophone");
                }

                // 5. « Victor Hugo à écrit », « l'avion à décollé », « Tu à pensé » → a, as.
                if (token.lower === "à" && next && isParticiple(next) && hasConj) {
                    const subjectTu = prev?.lower === "tu";
                    // Un nom propre (« Victor Hugo à écrit ») : inconnu du dictionnaire ou marqué :M, pas un verbe
                    // en tête de phrase (« Pensez à vérifié »).
                    const nameSubject = prev && /^\p{Lu}/u.test(prev.text) && !ALL_DETS.has(prev.lower) && (morph(prev).length === 0 || (has(prev, /:M/) && !has(prev, /:V/)))
                        && (i - 1 === 0 || tokens[i - 2].punct || /^\p{Lu}/u.test(tokens[i - 2].text));
                    const nounSubject = prev && nounPhraseBefore(tokens, i, "s", false);
                    const after = tokens[i + 2];
                    const strongObject = after && (ALL_DETS.has(after.lower) || /^\p{Lu}/u.test(after.text));
                    const objectFollows = !after || after.punct || strongObject || ["avec", "pendant", "hier", "depuis", "en", "à", "au", "aux", "de", "du", "des", "tout", "très", "beaucoup", "trop", "bien", "mal", "déjà", "encore"].includes(after.lower);
                    if ((subjectTu || nameSubject || nounSubject) && objectFollows && (!hasNounReading(next) || strongObject || subjectTu)) {
                        push(token, token.end, subjectTu ? "as" : "a", MESSAGES.a, "a_verbe_avoir", "homophone");
                    }
                }

                // 5b. « son mot de passe à été changé » → a été.
                if (token.lower === "à" && next?.lower === "été" && tokens[i + 2] && isParticiple(tokens[i + 2]) && prev && (nounPhraseBefore(tokens, i, null, false) || SUBJECTS.has(prev.lower) || (/^\p{Lu}/u.test(prev.text) && morph(prev).length === 0))) {
                    push(token, token.end, ["ils", "elles"].includes(prev.lower) ? "ont" : "a", MESSAGES.a, "a_ete", "homophone");
                }

                // 6. « ne veut n'y manger ni boire » → ni.
                if (token.lower === "n'" && next?.lower === "y" && tokens[i + 2] && has(tokens[i + 2], /:Y/) && tokens.slice(i + 3, i + 6).some((t) => t.lower === "ni")) {
                    push(token, next.end, "ni", MESSAGES.ni ?? "Ici, la négation « ni… ni… ».", "ny_ni", "homophone");
                }

                // 7. Homophones d'usage : tâche, plus tôt, ses propres, ou, et, qu'en, balade, voix, foie.
                const STAIN_VERBS = /^(?:effacer|enlever|nettoyer|ravoir|retirer|détacher|faire|partir|laver|cacher|masquer|traiter)$/;
                if (token.lower === "tache" && (["urgente", "importante", "quotidienne", "ménagère", "ingrate", "prioritaire", "principale"].includes(text(i + 1)) || (text(i + 1) === "à" && tokens[i + 2] && has(tokens[i + 2], /:Y/) && !STAIN_VERBS.test(text(i + 2))))) {
                    push(token, token.end, "tâche", "« tache » est une salissure ; un travail à faire est une « tâche ».", "tache_tache", "homophone");
                }
                if (token.lower === "taches" && (["urgentes", "importantes", "ménagères", "quotidiennes", "prioritaires"].includes(text(i + 1)) || (text(i + 1) === "à" && tokens[i + 2] && has(tokens[i + 2], /:Y/)))) {
                    push(token, token.end, "tâches", "Un travail à faire : « tâches ».", "tache_tache", "homophone");
                }
                if (token.lower === "plutôt" && text(i + 1) === "que" && ["d'habitude", "prévu", "d'ordinaire", "hier", "la", "les", "moi", "toi", "lui", "nous", "vous", "eux", "elle", "elles", "les autres"].includes(text(i + 2)) && verbLemmas(prev ?? {}).some((l) => EARLY_VERBS.has(l))) {
                    push(token, token.end, "plus tôt", MESSAGES.plusTot, "plutot_que_plus_tot", "homophone");
                }
                if (token.lower === "plutôt" && text(i + 1) === "que" && text(i + 2) === "d'" && text(i + 3) === "habitude") {
                    push(token, token.end, "plus tôt", MESSAGES.plusTot, "plutot_que_plus_tot", "homophone");
                }
                if (token.lower === "ces" && next?.lower === "propres" && tokens.slice(0, i).some((t) => ["chacun", "chacune", "il", "elle", "on", "personne", "quiconque"].includes(t.lower))) {
                    push(token, token.end, "ses", "Possessif : « ses propres… ».", "ces_ses_propres", "homophone");
                }
                if (token.lower === "où" && prev && i >= 2 && (hasNounReading(prev) || isAcronym(prev)) && ["du", "de", "des", "un", "une", "le", "la", "les", "d'"].includes(text(i + 1))
                    && (/\?\s*$/.test(line) || tokens.slice(0, i).some((t) => /^(?:veux|voulez|veut|préfères|préférez|préfère|choisis|choisissez|prends|prenez|aimes|aimez)$/.test(t.lower)))
                    // Un verbe conjugué dans la suite (« une route où les vitesses sont identiques », « dit où la
                    // fête a lieu ») : « où » ouvre une relative ou une interrogative, ce n'est pas une alternative.
                    && !tokens.slice(i + 1).some((t, k, rest) => !rest.slice(0, k).some((u) => u.punct) && !t.punct && ((has(t, /:V[^/]*:(Ip|Iq|Is|If|K|S)/) && !has(t, /:N/)) || AVOIR_FORMS.has(t.lower) || BE_FORMS.has(t.lower)))) {
                    push(token, token.end, "ou", "« où » indique le lieu ; pour une alternative, c'est « ou ».", "ou_alternative", "homophone");
                }
                // « le matin est le soir » → et. Pas quand le premier nom de temps est le sujet, en tête de
                // proposition (« Le lendemain est le jour préféré des fainéants »).
                if (token.lower === "est" && prev && TIME_NOUNS.has(prev.lower) && ["le", "la", "l'"].includes(text(i + 1)) && tokens[i + 2] && TIME_NOUNS.has(tokens[i + 2].lower)
                    && !clauseStart(tokens, i - 1) && !(ALL_DETS.has(text(i - 2)) && clauseStart(tokens, i - 2))) {
                    push(token, token.end, "et", "Ici, il faut la conjonction « et ».", "est_et", "homophone");
                }
                if (token.lower === "quand" && prev && tokens.slice(Math.max(0, i - 3), i).some((t) => ["ne", "n'"].includes(t.lower)) && has(prev, /:V/) && next
                    && (LANGUAGES.has(next.lower) || ["cas", "fin", "partie", "dernier", "plus", "général", "début", "semaine", "été", "hiver", "voiture", "ligne", "anglais", "français", "privé", "public"].includes(next.lower))) {
                    push(token, token.end, "qu'en", "Ne… qu'en (= seulement en).", "quand_quen", "homophone");
                }
                if (["ballade", "ballades"].includes(token.lower) && (["au", "à", "en", "dans", "le", "sur", "avec", "dans", "digestive", "en"].includes(text(i + 1)) || ["fait", "faire", "fais", "faisons", "faites", "font", "petite", "grande", "belle", "jolie"].includes(prev?.lower))) {
                    push(token, token.end, token.lower === "ballades" ? "balades" : "balade", "Une promenade est une « balade » ; une « ballade » est un poème ou une chanson.", "ballade_balade", "homophone");
                }
                if (["voie"].includes(token.lower) && (["belle", "jolie", "douce", "grave", "aiguë", "superbe", "magnifique", "forte", "faible", "rauque", "cassée", "grosse"].includes(prev?.lower) || ["haute", "basse"].includes(next?.lower) && prev?.lower === "à")) {
                    push(token, token.end, "voix", "Ici, il s'agit de la « voix » (celle qu'on entend).", "voie_voix", "homophone");
                }
                if (token.lower === "foi" && ["au", "du"].includes(prev?.lower) && ["mal", "crise", "pâté", "cancer"].some((w) => tokens.slice(Math.max(0, i - 3), i).some((t) => t.lower === w))) {
                    push(token, token.end, "foie", "L'organe est le « foie ».", "foi_foie", "homophone");
                }

                // 8. Accords divers : couleurs variables, « Tous ce que », « quatre-vingt », « bel » devant consonne.
                if (["rose", "mauve", "pourpre", "écarlate", "fauve", "violette", "violet", "verte", "vert", "bleue", "noire", "blanche", "grise", "jaune", "rouge"].includes(token.lower) && prev && noun(prev, "p") && hasPlural(prev) && !/s$/.test(token.lower)
                    && (endOrPunct(next) && next?.text !== ",") && tokens[i - 2] && (DET_PLUR.has(tokens[i - 2].lower) || (has(tokens[i - 2], /:A[^/]*:p/) && DET_PLUR.has(text(i - 3)))) && prev.lower !== "couleurs") {
                    push(token, token.end, `${token.text}s`, "La couleur s'accorde avec le nom au pluriel.", "couleur_pluriel", "accord");
                }
                // Pas après un sujet pluriel : « Ils savent tous ce qu'ils veulent » (= tous savent).
                const pluralSubject = () => {
                    let first = i;
                    while (first > 0 && !tokens[first - 1].punct) {
                        first--;
                    }
                    return tokens.slice(first, i).some((t) => ["ils", "elles", "nous", "vous"].includes(t.lower) || DET_PLUR.has(t.lower));
                };
                if (token.lower === "tous" && ["ce", "ceux", "cela"].includes(text(i + 1)) && ["que", "qu'", "qui"].includes(text(i + 2)) && text(i + 1) === "ce" && !pluralSubject()) {
                    push(token, token.end, "tout", "« Tout ce que » : « tout » est invariable ici.", "tous_ce_que", "accord");
                }
                if (token.lower === "quatre-vingt" && next && /^(?:ans|euros|personnes|kilomètres|km|mètres|pages|jours|mois|fois|élèves|invités|participants|minutes|degrés|kilos|kg|%|centimes|places|ans,)$/.test(next.lower)) {
                    push(token, token.end, "quatre-vingts", "« quatre-vingts » prend un s quand il n'est pas suivi d'un autre nombre.", "quatre_vingts", "accord");
                }
                if (["bel", "nouvel", "vieil", "fol", "mol"].includes(token.lower) && next && /^[bcdfgjklmnpqrstvwxz]/i.test(next.lower) && has(next, /:N/) && !has(next, /:N[^/]*:f/)) {
                    const fixed = { bel: "beau", nouvel: "nouveau", vieil: "vieux", fol: "fou", mol: "mou" }[token.lower];
                    push(token, token.end, fixed, `Devant une consonne : « ${fixed} ».`, "bel_beau", "accord");
                }

                // 9. Majuscules : nationalité adjectif et langue en minuscule, « noël » → Noël.
                if (NATIONALITIES.has(token.text) && prev && ["est", "suis", "es", "sont", "sommes", "êtes", "était", "étais", "étaient"].includes(prev.lower) && i > 1 && SUBJECTS.has(text(i - 2)) && (endOrPunct(next) || ["et", "mais", "depuis", "comme", "aussi", "d'origine"].includes(next.lower))) {
                    push(token, token.end, token.text.toLowerCase(), "Adjectif de nationalité : minuscule (« il est belge », un Belge).", "nationalite_minuscule", "majuscule");
                    lastResult().suggestions = [token.text.toLowerCase()];  // push recopie la majuscule du mot
                }
                // (Pas deux fois : la règle « Il parle Anglais » a pu le signaler déjà.)
                if (LANGUAGE_NAMES.has(token.text) && prev && (SPEAK_VERBS.test(prev.lower) || (prev.lower === "en" && i > 1 && SPEAK_VERBS.test(tokens[i - 2].lower)) || ["le", "l'"].includes(prev.lower) && tokens[i - 2] && SPEAK_VERBS.test(tokens[i - 2].lower))
                    && !currentResults.some((r) => r.start === token.start && r.rule === "aria_homophone_langue_minuscule")) {
                    push(token, token.end, token.text.toLowerCase(), "Les noms de langues s'écrivent en minuscule.", "langue_minuscule", "majuscule");
                    lastResult().suggestions = [token.text.toLowerCase()];
                }
                if (token.text === "noël") {
                    push(token, token.end, "Noël", "La fête s'écrit avec une majuscule : « Noël ».", "noel_majuscule", "majuscule");
                }

                // 10. « 12% » → 12 % (le signe pour cent se sépare du nombre).
                if (/^\d+(?:[.,]\d+)?$/.test(token.text) && next?.text === "%" && next.start === token.end) {
                    push(token, next.end, `${token.text} %`, "Une espace (insécable) avant « % ».", "pourcent_espace", "typographie");
                }

                // 11. « L'utilisateur signal que » : nom employé à la place du verbe (signale).
                const subjectStart = prev ? simpleNounPhrase(tokens, i, "s") : -1;
                if (subjectStart >= 0 && clauseStart(tokens, subjectStart) && hasNounReading(token) && !has(token, /:V/) && next && ["que", "qu'"].includes(next.lower)) {
                    const verb = `${token.lower}e`;
                    if (getMorph(verb).some((m) => /:V[^/]*:Ip[^/]*:3s/.test(m))) {
                        push(token, token.end, keepCase(token.text, verb), `Verbe : « ${verb} ».`, "nom_verbe", "conjugaison");
                    }
                }
            });
        }

        // --- Grand banc génératif (06/11/2026) ---
        const STRESSED = { moi: ":1p", toi: ":2p", nous: ":1p", vous: ":2p" };
        const QUI_PERSON = { moi: ":1s", toi: ":2s", lui: ":3s", elle: ":3s", nous: ":1p", vous: ":2p", eux: ":3p", elles: ":3p" };
        const FUTURE_HINT = /(?:^|[\s,'’])(?:demain|dès\s+(?:lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche|demain|ce\s+soir|que)|ce\s+soir|promis|la\s+semaine\s+prochaine|bientôt|tout\s+à\s+l['’]heure|plus\s+tard|dans\s+(?:une|deux|trois|quelques|\d+)\s+(?:minutes?|heures?|jours?|semaines?))(?=[\s,.!?]|$)/iu;
        const HYPOTHESIS = /^(?:\s*)(?:si\s|s['’]il\s|s['’]ils\s|avec\s+plus\s+d|à\s+ta\s+place|à\s+votre\s+place|sans\s+(?:toi|vous|lui|elle|ça)|au\s+cas\s+où|même\s+si)/iu;
        const POLITE = new Set(["aimer", "vouloir", "pouvoir", "devoir", "souhaiter", "préférer", "falloir", "savoir", "désirer", "adorer"]);
        const IRREGULAR_PLURALS = { festivaux: "festivals", oeils: "yeux", œils: "yeux", travails: "travaux", chevals: "chevaux", journals: "journaux", animals: "animaux", hôpitals: "hôpitaux", bijous: "bijoux", genous: "genoux", chous: "choux", caillous: "cailloux", hibous: "hiboux", joujous: "joujoux", poux: "poux", bateaus: "bateaux", gâteaus: "gâteaux", cheveus: "cheveux", jeus: "jeux", feus: "feux", pneux: "pneus", bleux: "bleus", carnavaux: "carnavals", récitaux: "récitals", chacals: "chacals" };
        const NUMBER_WORDS_FR = new Set(["deux", "trois", "quatre", "cinq", "six", "sept", "huit", "neuf", "dix", "onze", "douze", "treize", "quinze", "vingt", "trente", "quarante", "cinquante", "cent", "mille"]);

        // Fin d'un groupe nominal sujet qui commence en k : « Paul », « le directeur », « ma vieille voisine ».
        function subjectGroupEnd(tokens, k) {
            const t = tokens[k];
            if (!t || t.punct) {
                return -1;
            }
            if (STRESSED[t.lower] || ["lui", "elle", "eux", "elles"].includes(t.lower)) {
                return k;
            }
            // Un mot inconnu avec majuscule est un nom propre, mais pas un impératif (« Lève-toi et Dieu… »).
            if (/^\p{Lu}/u.test(t.text) && !ALL_DETS.has(t.lower) && (morph(t).length === 0 || has(t, /:M/)) && !/-(?:toi|moi|nous|vous|le|la|les|lui|leur|y|en)$/i.test(t.text)) {
                return /^\p{Lu}/u.test(tokens[k + 1]?.text ?? "") && morph(tokens[k + 1]).length === 0 ? k + 1 : k;
            }
            if (ALL_DETS.has(t.lower)) {
                let j = k + 1;
                if (tokens[j] && isPureAdjective(tokens[j]) && tokens[j + 1] && noun(tokens[j + 1], null)) {
                    j++;
                }
                if (tokens[j] && (noun(tokens[j], null) || (morph(tokens[j]).length === 0 && /^\p{Ll}/u.test(tokens[j].text)))) {
                    if (tokens[j + 1] && isPureAdjective(tokens[j + 1]) && !has(tokens[j + 1], /:V/)) {
                        return j + 1;
                    }
                    return j;
                }
            }
            return -1;
        }

        // « Si j'avais… » (imparfait) appelle le conditionnel ; « Si tu viens… » (présent), le futur.
        // Sans « si » (« Avec plus d'argent, », « À ta place, ») : le conditionnel.
        function hypotheticalPast(tokens, from, to, sentenceStart) {
            if (!/^\s*(?:si\s|s['’]il|s['’]ils|même\s+si)/iu.test(sentenceStart)) {
                return true;
            }
            return tokens.some((t) => t.start >= from && t.start < to && has(t, /:V[^/]*:Iq/) && !has(t, /:[NA]/));
        }

        function verbAt(tokens, j) {
            const entry = finiteEntryLoose(tokens[j]) ?? finiteEntry(tokens[j]);
            return entry ? { entry, lemma: lemmaOf(entry), tense: /:(Ip|Iq|Is|If|K|Sp)/.exec(entry)[1] } : null;
        }

        function bigBenchRules(tokens, push, line) {
            const text = (k) => tokens[k]?.lower ?? "";
            tokens.forEach((token, i) => {
                if (token.punct || !hasConj) {
                    return;
                }
                const prev = tokens[i - 1];
                const next = tokens[i + 1];

                // 12. Sujets coordonnés : « Mon frère et moi mangeons », « Paul et sa femme arrivent ».
                if (token.lower === "et" && i > 0) {
                    let s0 = i - 1;
                    while (s0 > 0 && !tokens[s0 - 1].punct && !CLAUSE_WORDS.has(tokens[s0 - 1].lower) && !["que", "qu'"].includes(tokens[s0 - 1].lower) && i - s0 < 4) {
                        s0--;
                    }
                    const firstEnd = subjectGroupEnd(tokens, s0);
                    const secondEnd = subjectGroupEnd(tokens, i + 1);
                    // « Est-ce que Léa et toi viendrez ? » : après « que », un sujet commence aussi.
                    const opens = clauseStart(tokens, s0) || ["que", "qu'"].includes(text(s0 - 1));
                    // Fin d'une énumération de compléments (« Ils vendent des sucreries, des biscuits et Dieu
                    // sait quoi ») : un nom avant la virgule, un verbe conjugué plus tôt dans la phrase.
                    let sentenceFirst = s0 - 1;
                    while (sentenceFirst > 0 && !/^[.!?;:]$/.test(tokens[sentenceFirst - 1].text)) {
                        sentenceFirst--;
                    }
                    const enumeration = text(s0 - 1) === "," && noun(tokens[s0 - 2], null)
                        && tokens.slice(Math.max(0, sentenceFirst), s0 - 2).some((t) => !t.punct && has(t, /:V[^/]*:(Ip|Iq|Is|If|K)/) && !has(t, /:[NAD]/));
                    if (firstEnd === i - 1 && secondEnd > i && opens && !enumeration && tokens[secondEnd + 1]) {
                        const verb = verbAt(tokens, secondEnd + 1);
                        const group = tokens.slice(s0, secondEnd + 1).map((t) => t.lower);
                        const person = group.some((w) => w === "moi" || w === "nous") ? ":1p" : group.some((w) => w === "toi" || w === "vous") ? ":2p" : ":3p";
                        if (verb && !morph(tokens[secondEnd + 1]).some((m) => m.includes(person)) && !has(tokens[secondEnd + 1], /:[NA]/)) {
                            const form = conj.getConj(verb.lemma, `:${verb.tense}`, person);
                            if (form) {
                                push(tokens[secondEnd + 1], tokens[secondEnd + 1].end, form, `Sujets coordonnés : « ${form} ».`, "accord_sujet_verbe", "conjugaison");
                            }
                        }
                    }
                }

                // 13. « Ce sont eux qui installent », « C'est nous qui avons ».
                if (token.lower === "qui" && i >= 2 && QUI_PERSON[text(i - 1)] && ["est", "sont", "était", "étaient", "sera", "seront"].includes(text(i - 2)) && next) {
                    const person = QUI_PERSON[text(i - 1)];
                    const verb = verbAt(tokens, i + 1);
                    if (verb && !morph(next).some((m) => m.includes(person))) {
                        const form = conj.getConj(verb.lemma, `:${verb.tense}`, person);
                        if (form && form !== next.lower) {
                            push(next, next.end, form, `Le verbe s'accorde avec « ${text(i - 1)} » : « ${form} ».`, "accord_sujet_verbe", "conjugaison");
                        }
                    }
                }

                // 14. Futur ou conditionnel avec « je » : « Demain, je mangerais » → mangerai ;
                //     « Si j'avais le temps, je mangerai » → mangerais.
                if (["je", "j'"].includes(text(i - 1)) && /(?:rai|rais)$/.test(token.lower)) {
                    const cond = morph(token).find((m) => /:V[^/]*:K[^/]*:1s/.test(m));
                    const fut = morph(token).find((m) => /:V[^/]*:If[^/]*:1s/.test(m));
                    const sentenceStart = line.slice(0, token.start).replace(/^.*[.!?]\s*/s, "");
                    if (cond && !fut && FUTURE_HINT.test(line) && !HYPOTHESIS.test(sentenceStart) && !/\bsi\b/i.test(sentenceStart) && !POLITE.has(lemmaOf(cond)) && !futureInPast(tokens, i)) {
                        const form = conj.getConj(lemmaOf(cond), ":If", ":1s");
                        if (form) {
                            push(token, token.end, form, `Un fait à venir : futur, « ${form} ».`, "futur_conditionnel", "conjugaison");
                        }
                    } else if (fut && !cond && HYPOTHESIS.test(sentenceStart) && /,/.test(sentenceStart) && hypotheticalPast(tokens, token.start - sentenceStart.length, token.start, sentenceStart)) {
                        const form = conj.getConj(lemmaOf(fut), ":K", ":1s");
                        if (form) {
                            push(token, token.end, form, `Une hypothèse : conditionnel, « ${form} ».`, "futur_conditionnel", "conjugaison");
                        }
                    }
                }

                // 15. Impératif en tête de phrase : « Achètes le pain » → Achète.
                if (clauseStart(tokens, i) && !["tu", "t'"].includes(text(i - 1)) && /es$/.test(token.lower) && line.slice(token.end, token.end + 1) !== "-" && next && (ALL_DETS.has(next.lower) || ["moi", "le", "la", "les", "lui", "leur", "un", "une", "des", "du", "ça", "cela", "tout"].includes(next.lower))) {
                    const entry = morph(token).find((m) => /:V1[^/]*:Ip[^/]*:2s/.test(m));
                    if (entry && !has(token, /:N/)) {
                        const form = conj.getConj(lemmaOf(entry), ":E", ":2s");
                        if (form && form !== token.lower && /!|s'il te plaît|stp/.test(line.slice(token.end)) ) {
                            push(token, token.end, keepCase(token.text, form), `Impératif : « ${form} » (sans s).`, "imperatif_2s", "conjugaison");
                        }
                    }
                }

                // 16. « La pomme ? Il l'a goûté » → goûtée : le pronom reprend le nom d'avant.
                if (["l'", "les"].includes(token.lower) && next && ["ai", "as", "a", "avons", "avez", "ont", "avais", "avait", "avions", "aviez", "avaient", "aurai", "aura"].includes(next.lower) && tokens[i + 2] && isParticiple(tokens[i + 2])) {
                    const before = tokens.slice(0, i);
                    const cut = before.map((t) => t.text).lastIndexOf("?") >= 0 ? before.map((t) => t.text).lastIndexOf("?") : before.map((t) => t.text).lastIndexOf(",");
                    // Le nom repris ouvre la phrase et forme tout le passage avant « ? » ou « , »
                    // (« Ta lettre, je l'ai lue », « La pomme ? Il l'a goûtée »).
                    if (cut > 0 && subjectGroupEnd(tokens, 0) === cut - 1 && ALL_DETS.has(tokens[0].lower)) {
                        const head = before.slice(0, cut).reverse().find((t) => noun(t, null) && !/^\p{Lu}/u.test(t.text));
                        // « Cette fois, elle l'a blâmé » : un complément de temps en tête n'est pas repris par « l' ».
                        const timeAhead = head && (TIME_NOUNS.has(head.lower) || isTimeComplement(tokens, 0));
                        const headMorph = head && !timeAhead ? morph(head).find((m) => /:N/.test(m)) : null;
                        if (headMorph && /:[mf]/.test(headMorph) && !/:e/.test(headMorph)) {
                            const gender = /:f/.test(headMorph) ? "f" : "m";
                            const number = token.lower === "les" ? "p" : "s";
                            const pp = tokens[i + 2];
                            const form = inflectAdjective(pp, gender, number);
                            const causative = ["fait", "laissé", "vu", "entendu"].includes(pp.lower) && tokens[i + 3] && (has(tokens[i + 3], /:Y/) || ["se", "s'"].includes(tokens[i + 3].lower));
                            if (form && form !== pp.lower && !NOT_PARTICIPLE.has(pp.lower) && !causative) {
                                push(pp, pp.end, form, `Accord avec « ${head.text} », placé avant : « ${form} ».`, "ppas_cod_avant", "accord");
                            }
                        }
                    }
                }

                // 17. « Elle a prise ce serveur » → pris : avoir + participe, complément après.
                if (["ai", "as", "a", "avons", "avez", "ont", "avait", "avaient", "avais"].includes(token.lower) && next && isParticiple(next) && tokens[i + 2] && ALL_DETS.has(tokens[i + 2].lower)
                    && !tokens.slice(Math.max(0, i - 3), i).some((t) => ["l'", "les", "la", "le", "que", "qu'", "me", "m'", "te", "t'", "nous", "vous", "se", "s'", "en"].includes(t.lower))
                    && morph(next).some((m) => /:Q[^/]*:(?:f|[mf]:p|m:p)/.test(m)) && !morph(next).some((m) => /:Q[^/]*:m:[si]/.test(m))) {
                    const form = inflectAdjective(next, "m", "s");
                    if (form && form !== next.lower) {
                        push(next, next.end, form, `Avec avoir, le participe ne s'accorde pas avec ce qui suit : « ${form} ».`, "ppas_avoir_invariable", "accord");
                    }
                }

                // 19. Pluriels irréguliers inventés : « festivaux » → festivals, « travails » → travaux.
                if (IRREGULAR_PLURALS[token.lower] && IRREGULAR_PLURALS[token.lower] !== token.lower) {
                    push(token, token.end, keepCase(token.text, IRREGULAR_PLURALS[token.lower]), `Pluriel : « ${IRREGULAR_PLURALS[token.lower]} ».`, "pluriel_irregulier", "accord");
                }

                // 20. Nombre + nom au singulier : « Trois téléphone » → téléphones.
                if (NUMBER_WORDS_FR.has(token.lower) && !["neuf", "cent", "mille"].includes(token.lower) && next && noun(next, "s") && !noun(next, "p") && !has(next, /:[VWGDROYA]/) && !["minimum", "maximum", "environ", "fois"].includes(next.lower) && !NUMBER_WORDS_FR.has(next.lower)
                    && !/[sxz]$/.test(next.lower) && !["le", "la", "les", "des", "de", "d'", "du", "au", "aux"].includes(text(i - 1)) && /^\p{Ll}/u.test(next.text)
                    // « Nous avons tous deux raison » : « tous deux » est un pronom, pas un déterminant.
                    && !["tous", "toutes"].includes(text(i - 1))) {
                    const nm = morph(next).find((m) => /:N/.test(m));
                    const plural = nm ? (/(?:au|eau|eu)$/.test(next.lower) ? `${next.lower}x` : /al$/.test(next.lower) ? `${next.lower.slice(0, -2)}aux` : `${next.lower}s`) : null;
                    if (plural && morph({ text: plural, punct: false }).some((m) => /:N[^/]*:[pi]/.test(m))) {
                        push(next, next.end, plural, `Après « ${token.text} », le nom est au pluriel : « ${plural} ».`, "pluriel_nombre", "accord");
                    }
                }
                void prev;
            });
        }

        // --- Banc réaliste à l'aveugle (06/11/2026, textes-5) ---
        // Sujets loin du verbe (« Le nombre d'accidents sur cette route ont baissé »), sujet inversé
        // (« À quelle heure arrive les invités »), concordance des temps, participes des verbes
        // pronominaux sans complément d'objet (« se sont nui »), infinitif après « à »/« de »/un modal,
        // homophones de la vie courante (la/là, mère/maire/mer, sang/sans, vers/vert…), élisions,
        // pluriels des noms composés, majuscules (Seine, Jean-Pierre).
        const QUANTITY_DETS = new Set(["deux", "trois", "quatre", "cinq", "six", "sept", "huit", "neuf", "dix", "onze", "douze", "quinze", "vingt", "trente", "cent", "mille", "plusieurs", "quelques", "certains", "certaines"]);
        const COLLECTIVE_FR = new Set(["plupart", "majorité", "minorité", "foule", "dizaine", "douzaine", "quinzaine", "vingtaine", "trentaine", "quarantaine", "cinquantaine", "centaine", "millier", "multitude", "partie", "moitié", "quart", "tiers", "totalité", "ensemble", "reste", "série", "tas", "troupe", "groupe", "bande", "masse", "infinité", "poignée", "nuée", "flopée", "kyrielle", "nombre", "huitaine", "soixantaine", "million", "milliard", "myriade"]);
        const STOP_SCAN = new Set(["qui", "que", "qu'", "dont", "où", "et", "ou", "mais", "car", "si", "quand", "lorsque", "parce", "comme"]);
        const SAY_THINK = new Set(["dire", "promettre", "jurer", "assurer", "annoncer", "écrire", "expliquer", "répéter", "affirmer", "prévenir", "confirmer", "penser", "croire", "savoir", "espérer", "imaginer", "supposer", "prévoir", "garantir", "certifier", "raconter", "prétendre", "déclarer"]);
        const CLITICS = new Set(["ne", "n'", "me", "m'", "te", "t'", "se", "s'", "le", "la", "les", "l'", "lui", "leur", "y", "en", "nous", "vous"]);
        const PRONOMINAL_INVARIABLE = { nuis: "nui", nuie: "nui", nuies: "nui", souris: "souri", sourie: "souri", souries: "souri", succédés: "succédé", succédée: "succédé", succédées: "succédé", déplus: "déplu", déplue: "déplu", déplues: "déplu", plue: "plu", plues: "plu", parlés: "parlé", parlée: "parlé", parlées: "parlé", téléphonés: "téléphoné", téléphonée: "téléphoné", téléphonées: "téléphoné", mentis: "menti", mentie: "menti", menties: "menti", ressemblés: "ressemblé", ressemblée: "ressemblé", ressemblées: "ressemblé", suffis: "suffi", suffie: "suffi", suffies: "suffi" };
        // Pas « haut-parleurs » (« haut » y est adverbe, invariable) ni « après-midis » (admis depuis 1990).
        const COMPOUND_PLURALS = { "coffre-forts": "coffres-forts", "coffres-fort": "coffres-forts", "arc-en-ciels": "arcs-en-ciel", "arcs-en-ciels": "arcs-en-ciel", "belle-sœurs": "belles-sœurs", "belle-soeurs": "belles-sœurs", "beau-frères": "beaux-frères", "beaux-frère": "beaux-frères", "beau-parents": "beaux-parents", "beau-pères": "beaux-pères", "belle-mères": "belles-mères", "belle-filles": "belles-filles", "chef-d'œuvres": "chefs-d'œuvre", "chefs-d'œuvres": "chefs-d'œuvre", "chou-fleurs": "choux-fleurs", "choux-fleur": "choux-fleurs", "petit-enfants": "petits-enfants", "petits-enfant": "petits-enfants", "basse-cours": "basses-cours", "rouge-gorges": "rouges-gorges", "chauve-souris": null, "nouveaux-nés": "nouveau-nés", "nus-pieds": "nu-pieds", "nue-pieds": "nu-pieds", "demie-heure": "demi-heure", "demis-heures": "demi-heures", "demies-heures": "demi-heures", "grand-pères": "grands-pères", "timbre-postes": "timbres-poste", "compte-rendus": "comptes rendus", "comptes-rendus": "comptes rendus", "sourd-muets": "sourds-muets", "wagon-lits": "wagons-lits", "oiseau-mouches": "oiseaux-mouches", "plate-bandes": "plates-bandes", "porte-clé": "porte-clés", "garde-robes": "garde-robes" };
        const ADJ_ANT = { fatiguant: "fatigant", fatiguante: "fatigante", fatiguants: "fatigants", fatiguantes: "fatigantes", convainquant: "convaincant", convainquante: "convaincante", convainquants: "convaincants", convainquantes: "convaincantes", provoquante: "provocante", intriguant: "intrigant", intriguante: "intrigante", suffoquant: "suffocant", suffoquante: "suffocante", zigzaguant: "zigzagant" };
        const SUBJECT_PERSON = { je: "1s", "j'": "1s", tu: "2s", il: "3s", elle: "3s", on: "3s", nous: "1p", vous: "2p", ils: "3p", elles: "3p" };
        // Personne du sujet pronom placé avant le verbe en i (en sautant les pronoms compléments).
        function subjectPerson(tokens, i) {
            let k = i - 1;
            while (k >= 0 && CLITICS.has(tokens[k].lower) && !SUBJECT_PERSON[tokens[k].lower]) {
                k--;
            }
            return SUBJECT_PERSON[tokens[k]?.lower] ?? null;
        }
        const RIVERS = { seine: "Seine", loire: "Loire", garonne: "Garonne", dordogne: "Dordogne", rhône: "Rhône", rhin: "Rhin", marne: "Marne", oise: "Oise", moselle: "Moselle", meuse: "Meuse", durance: "Durance", charente: "Charente", saône: "Saône", tamise: "Tamise", tibre: "Tibre", danube: "Danube", volga: "Volga", ardèche: "Ardèche", isère: "Isère", vilaine: "Vilaine" };
        const FIRST_NAMES_FR = new Set(["jean", "pierre", "marie", "paul", "luc", "marc", "anne", "sophie", "claire", "yves", "michel", "baptiste", "louis", "françois", "jacques", "philippe", "hélène", "christine", "laure", "charlotte", "louise", "noël", "rose", "claude", "joseph", "lou", "eve", "ève", "loup", "christophe", "charles", "élise", "alice", "andré", "antoine", "julie", "thérèse", "france", "jo", "pascal", "édouard", "eudes", "mathieu", "matthieu", "noëlle", "agnès", "odile", "laurence", "cécile", "caroline", "camille", "emmanuel", "emmanuelle", "max", "guy", "hugues", "henri", "eric", "éric", "denis", "daniel", "dominique", "sébastien", "thomas", "victor", "vincent", "yann", "alexandre", "olivier", "benoît", "bernard", "gabriel", "georges", "gilles", "jules", "lucie", "manon", "nicolas", "patrick", "raphaël", "rémi", "simon", "stéphane", "xavier"]);
        // Pas « enfants », « filles », « fils » : « les photos de ces filles », « ces enfants » désignent souvent
        // des enfants ou des jeunes filles en général, pas la famille de quelqu'un.
        const KINSHIP = new Set(["parents", "grands-parents", "frères", "sœurs", "soeurs", "cousins", "cousines", "oncles", "tantes", "neveux", "nièces", "petits-enfants", "beaux-parents", "grand-parents", "arrière-grands-parents"]);
        const ELIDE_NEXT = /^(?:il|ils|elle|elles|on|un|une|en|eux|à|au|aux|ici|alors|aujourd'hui|avec|ainsi)$/;
        // Premier verbe conjugué non ambigu à partir de k, dans la même proposition (-1 sinon).
        function nextFiniteVerb(tokens, k, limit = 9) {
            for (let j = k; j < tokens.length && j - k < limit; j++) {
                const t = tokens[j];
                if (t.punct || STOP_SCAN.has(t.lower)) {
                    return -1;
                }
                if (has(t, /:V[^/]*:(Ip|Iq|Is|If|K)/) && !has(t, /:[NAQDGRW]/)) {
                    return j;
                }
            }
            return -1;
        }
        function realRules(tokens, push, line) {
            // Seulement là où aucune autre règle d'Aria n'a déjà parlé.
            const add = (token, end, fix, message, rule, detail = "homophone") => {
                if (!currentResults.some((r) => r.start < end && token.start < r.end)) {
                    push(token, end, fix, message, rule, detail);
                }
            };
            const text = (k) => tokens[k]?.lower ?? "";
            const sentenceOf = (offset) => line.slice(0, offset).replace(/^.*[.!?]\s*/s, "");
            tokens.forEach((token, i) => {
                if (token.punct) {
                    return;
                }
                const prev = tokens[i - 1];
                const next = tokens[i + 1];
                const lower = token.lower;

                if (hasConj) {
                    // R1. « Nous ira chercher » → irons ; « vous avait tout déchiré » → avez.
                    if (["nous", "vous"].includes(lower) && (i === 0 || /^[.!?]$/.test(prev.text)) && !["le", "la", "les", "l'", "lui", "leur", "en", "y"].includes(text(i + 1))) {
                        let j = i + 1;
                        while (tokens[j] && CLITICS.has(tokens[j].lower) && j - i <= 3) {
                            j++;
                        }
                        const v = tokens[j];
                        const verb = v && !v.punct ? verbAt(tokens, j) : null;
                        const person = lower === "nous" ? ":1p" : ":2p";
                        if (verb && ["If", "Iq", "K"].includes(verb.tense) && /:3s/.test(verb.entry) && !has(v, /:[NAQWGRD]/) && !morph(v).some((m) => m.includes(person)) && /^\p{Ll}/u.test(v.text)) {
                            const form = conj.getConj(verb.lemma, `:${verb.tense}`, person);
                            if (form && form !== v.lower) {
                                add(v, v.end, form, `Avec « ${lower} », le verbe se conjugue ainsi : « ${form} ».`, "accord_sujet_verbe", "conjugaison");
                            }
                        }
                    }

                    // R3. « De nombreux parents pense », « Trois élèves devrons » → 3e personne du pluriel.
                    if (clauseStart(tokens, i) || ["que", "qu'"].includes(text(i - 1))) {
                        let n = -1;
                        if (QUANTITY_DETS.has(lower) || /^\d+$/.test(lower)) {
                            n = i + 1;
                        } else if (["de", "d'"].includes(lower) && ["nombreux", "nombreuses"].includes(text(i + 1))) {
                            n = i + 2;
                        } else if (["beaucoup", "peu", "trop", "tant", "assez"].includes(lower) && ["de", "d'"].includes(text(i + 1))) {
                            n = i + 2;
                        }
                        if (n > 0 && tokens[n] && noun(tokens[n], "p") && !noun(tokens[n], "s")) {
                            let v = n + 1;
                            if (tokens[v] && isPureAdjective(tokens[v]) && hasPlural(tokens[v])) {
                                v++;
                            }
                            while (tokens[v] && CLITICS.has(tokens[v].lower) && v - n <= 4) {
                                v++;
                            }
                            const verb = tokens[v] && !tokens[v].punct ? verbAt(tokens, v) : null;
                            if (verb && !has(tokens[v], /:[NAQWGRD]/) && !morph(tokens[v]).some((m) => /:3p/.test(m))) {
                                const form = conj.getConj(verb.lemma, `:${verb.tense}`, ":3p");
                                if (form && form !== tokens[v].lower) {
                                    add(tokens[v], tokens[v].end, form, `Le sujet est au pluriel : « ${form} ».`, "accord_sujet_verbe", "conjugaison");
                                }
                            }
                        }
                    }

                    // R4. « Le nombre d'accidents sur cette route ont baissé » → a : le sujet est « le nombre ».
                    // Pas un second sujet coordonné (« La formation et le mouvement des ouragans sont »).
                    const coordinatedSubject = ["et", "ou"].includes(text(i - 1)) && noun(tokens[i - 2], null);
                    if (["le", "la", "l'"].includes(lower) && clauseStart(tokens, i) && !coordinatedSubject && next && noun(next, "s") && !noun(next, "p") && (!COLLECTIVE_FR.has(next.lower) || next.lower === "nombre")
                        && ["de", "d'", "des", "du"].includes(text(i + 2))) {
                        let k = i + 3;
                        if (text(i + 2) === "de" && ["la", "l'", "les", "ces", "mes", "tes", "ses", "nos", "vos", "leurs"].includes(text(k))) {
                            k++;
                        }
                        if (tokens[k] && noun(tokens[k], "p") && !noun(tokens[k], "s")) {
                            const v = nextFiniteVerb(tokens, k + 1);
                            const verb = v > 0 ? verbAt(tokens, v) : null;
                            if (verb && morph(tokens[v]).filter((m) => /:V/.test(m)).every((m) => /:3p/.test(m))) {
                                const form = conj.getConj(verb.lemma, `:${verb.tense}`, ":3s");
                                if (form && form !== tokens[v].lower) {
                                    add(tokens[v], tokens[v].end, form, `Le sujet est « ${token.text} ${next.text} » (singulier) : « ${form} ».`, "accord_sujet_verbe", "conjugaison");
                                }
                            }
                        }
                    }

                    // R5. Sujet inversé au pluriel : « À quelle heure arrive les invités ? »,
                    //     « Dans la vitrine trônait deux pièces montées. »
                    if (next && (DET_PLUR.has(next.lower) || QUANTITY_DETS.has(next.lower)) && !has(token, /:[NAQWGRD]/) && morph(token).some((m) => /:V[^/]*:(Ip|Iq|Is|If)[^/]*:3s/.test(m))) {
                        let n = i + 2;
                        if (tokens[n] && isPureAdjective(tokens[n]) && tokens[n + 1] && noun(tokens[n + 1], "p")) {
                            n++;
                        }
                        let end = n + 1;
                        while (tokens[end] && !tokens[end].punct && has(tokens[end], /:[AQ]/) && !has(tokens[end], /:V[^/]*:(Ip|Iq|Is|If|K)/) && end - n <= 2) {
                            end++;
                        }
                        const closes = !tokens[end] || tokens[end].punct || ["de", "du", "des", "d'", "et"].includes(tokens[end].lower);
                        const sentence = tokens.slice(0, i).reverse();
                        const startIdx = sentence.findIndex((t) => /^[.!?]$/.test(t.text));
                        const before = startIdx >= 0 ? sentence.slice(0, startIdx).reverse() : sentence.reverse();
                        const question = ["heure", "quand", "où", "comment", "pourquoi", "combien"].includes(text(i - 1));
                        const locative = before.length >= 2 && ["dans", "sur", "sous", "devant", "derrière", "au", "aux", "parmi", "près", "entre", "contre", "là-bas", "ici"].includes(before[0].lower)
                            && !before.some((t) => SUBJECTS.has(t.lower) || (!t.punct && has(t, /:V[^/]*:(Ip|Iq|Is|If|K)/) && !has(t, /:[NAD]/)));
                        const pluralNoun = tokens[n] && morph(tokens[n]).some((m) => /:N[^/]*:p/.test(m)) && !morph(tokens[n]).some((m) => /:N[^/]*:s/.test(m));
                        // Un sujet juste avant le verbe (« Au petit matin, le soleil éblouit les conducteurs ») : le
                        // groupe pluriel est le complément. « Dans la vitrine trônait… » : ce groupe-là suit la préposition.
                        const subjectBefore = noun(tokens[i - 1], null) && ALL_DETS.has(text(i - 2)) && !PREPOSITIONS.has(text(i - 3));
                        if (pluralNoun && closes && (question || locative) && !subjectBefore) {
                            const verb = verbAt(tokens, i);
                            const form = verb ? conj.getConj(verb.lemma, `:${verb.tense}`, ":3p") : null;
                            if (form && form !== lower) {
                                add(token, token.end, keepCase(token.text, form), `Le sujet, placé après le verbe, est au pluriel : « ${form} ».`, "accord_sujet_verbe", "conjugaison");
                            }
                        }
                    }

                    // R6. Concordance : « Il m'avait promis qu'il viendra » → viendrait.
                    if (["que", "qu'"].includes(lower) && i > 0) {
                        const before = tokens.slice(Math.max(0, i - 4), i);
                        const pastSay = before.some((t) => morph(t).some((m) => /:V[^/]*:Iq/.test(m) && SAY_THINK.has(lemmaOf(m))))
                            || (before.some((t) => ["avait", "avais", "aviez", "avions", "avaient"].includes(t.lower)) && before.some((t) => morph(t).some((m) => /:Q/.test(m) && SAY_THINK.has(lemmaOf(m)))));
                        if (pastSay) {
                            let j = i + 1;
                            if (SUBJECTS.has(text(j)) || ["j'"].includes(text(j))) {
                                j++;
                            } else {
                                const endSubject = subjectGroupEnd(tokens, j);
                                j = endSubject >= 0 ? endSubject + 1 : -1;
                            }
                            while (j > 0 && tokens[j] && CLITICS.has(tokens[j].lower) && !["le", "la", "les", "l'"].includes(tokens[j].lower) && j - i <= 5) {
                                j++;
                            }
                            const v = j > 0 ? tokens[j] : null;
                            const entry = v ? morph(v).find((m) => /:V[^/]*:If/.test(m)) : null;
                            if (entry && !has(v, /:[NA]/) && !/demain|prochain|bientôt/.test(line.slice(v.end))) {
                                const person = personOf(entry);
                                const form = person ? conj.getConj(lemmaOf(entry), ":K", `:${person}`) : null;
                                if (form && form !== v.lower) {
                                    add(v, v.end, form, `Concordance des temps : après un passé, « ${form} » (futur dans le passé).`, "concordance", "conjugaison");
                                }
                            }
                        }
                    }

                    // R7. « Si tu m'appelles ce soir, je te dirais tout » → dirai (si + présent → futur).
                    const condEntry = morph(token).find((m) => /:V[^/]*:K/.test(m));
                    if (condEntry && !morph(token).some((m) => /:V[^/]*:If/.test(m)) && !POLITE.has(lemmaOf(condEntry)) && !has(token, /:[NA]/)) {
                        const sentenceStart = sentenceOf(token.start);
                        if (/^\s*(?:si\s|s['’]ils?\s)/iu.test(sentenceStart) && !/^\s*si\s+ce\s+n/iu.test(sentenceStart) && /,/.test(sentenceStart) && !hypotheticalPast(tokens, token.start - sentenceStart.length, token.start, sentenceStart)) {
                            const comma = token.start - sentenceStart.length + sentenceStart.indexOf(",");
                            const siTokens = tokens.filter((t) => t.start >= token.start - sentenceStart.length && t.start < comma);
                            const presentInSi = siTokens.some((t) => has(t, /:V[^/]*:Ip/) && !has(t, /:[NA]/));
                            // Le verbe doit ouvrir la proposition qui suit « si… , » : pas plus loin (« …, c'est
                            // parce que…, quand même les entrailles leur sortiraient »).
                            const mainClause = tokens.filter((t) => t.start > comma && t.start < token.start);
                            const direct = !mainClause.some((t) => t.punct || STOP_SCAN.has(t.lower) || (!CLITICS.has(t.lower) && !SUBJECT_PERSON[t.lower] && has(t, /:V[^/]*:(Ip|Iq|Is|If|K|S)/)));
                            // Formule de politesse (« si ça ne vous dérange pas, j'aurais une question ») ; conseil
                            // (« tu ferais mieux de… », « il serait préférable de… ») : le conditionnel est juste.
                            const politeSi = siTokens.some((t) => /^(?:dérange|déranger|ennuie|gêne|permettez|permets|plaît)$/.test(t.lower));
                            const advice = ["mieux", "bien"].includes(next?.lower)
                                || (lemmaOf(condEntry) === "être" && /^(?:préférable|mieux|bon|bien|utile|souhaitable|judicieux|prudent|sage|plus|nécessaire|important|dommage)$/.test(next?.lower ?? ""));
                            const person = subjectPerson(tokens, i) ?? personOf(condEntry);
                            const form = presentInSi && direct && !politeSi && !advice && person ? conj.getConj(lemmaOf(condEntry), ":If", `:${person}`) : null;
                            if (form && form !== lower) {
                                add(token, token.end, form, `Avec « si » + présent, la suite est au futur : « ${form} ».`, "futur_conditionnel", "conjugaison");
                            }
                        }
                    }

                    // R8. « Je te rendrais ton livre la semaine prochaine » (pronoms entre « je » et le verbe) ;
                    //     « je voudrai deux places » → voudrais (demande polie, pas de date à venir).
                    if (/(?:rai|rais)$/.test(lower) && CLITICS.has(text(i - 1)) && (["je", "j'"].includes(text(i - 2)) || (CLITICS.has(text(i - 2)) && ["je", "j'"].includes(text(i - 3))))) {
                        const cond = morph(token).find((m) => /:V[^/]*:K[^/]*:1s/.test(m));
                        const fut = morph(token).find((m) => /:V[^/]*:If[^/]*:1s/.test(m));
                        const sentenceStart = sentenceOf(token.start);
                        if (cond && !fut && FUTURE_HINT.test(line) && !HYPOTHESIS.test(sentenceStart) && !/\bsi\b/i.test(sentenceStart) && !POLITE.has(lemmaOf(cond)) && !futureInPast(tokens, i)) {
                            const form = conj.getConj(lemmaOf(cond), ":If", ":1s");
                            if (form) {
                                add(token, token.end, form, `Un fait à venir : futur, « ${form} ».`, "futur_conditionnel", "conjugaison");
                            }
                        }
                    }
                    if (["voudrai", "aimerai", "souhaiterai", "préférerai", "désirerai"].includes(lower) && (["je", "j'"].includes(text(i - 1)) || (CLITICS.has(text(i - 1)) && ["je", "j'"].includes(text(i - 2))))
                        && !FUTURE_HINT.test(line) && !/\b(?:toujours|jamais|quand|lorsque|dès)\b/i.test(line)
                        && next && (has(next, /:Y/) || ["bien", "beaucoup"].includes(next.lower) || (lower === "voudrai" && (ALL_DETS.has(next.lower) || QUANTITY_DETS.has(next.lower) || ["un", "une", "du", "de", "d'"].includes(next.lower))))) {
                        add(token, token.end, `${lower}s`, `Demande polie : conditionnel, « ${lower}s ».`, "futur_conditionnel", "conjugaison");
                    }
                }

                // R9. Pronominaux sans objet direct : « se sont nuis » → nui, « se sont rendus compte » → rendu.
                {
                    let k = i - 1;
                    while (k >= 0 && ["pas", "jamais", "plus", "guère", "point", "bien", "vraiment", "toujours", "déjà", "même"].includes(text(k))) {
                        k--;
                    }
                    const reflexive = BE_FORMS.has(text(k)) && ["se", "s'", "nous", "vous", "me", "m'", "te", "t'"].includes(text(k - 1) === "ne" || text(k - 1) === "n'" ? text(k - 2) : text(k - 1));
                    if (reflexive) {
                        const fix = PRONOMINAL_INVARIABLE[lower]
                            ?? (/^rendue?s?$/.test(lower) && lower !== "rendu" && text(i + 1) === "compte" ? "rendu" : null)
                            ?? (/^demandée?s?$/.test(lower) && lower !== "demandé" && ["si", "s'", "pourquoi", "comment", "ce", "qui", "quand", "où", "combien"].includes(text(i + 1)) ? "demandé" : null);
                        if (fix && !(lower === "souris" && !BE_FORMS.has(text(i - 1)))) {
                            add(token, token.end, fix, `« ${fix} » reste invariable : le pronom n'est pas complément d'objet direct.`, "ppas_pronominal_invariable", "accord");
                        }
                    }
                }

                // R10. « qu'elle a faits livrer » → fait (fait + infinitif reste invariable) ; « qu'il y a eue » → eu.
                if (["faits", "faite", "faites"].includes(lower) && AVOIR_FORMS.has(text(i - 1)) && next && has(next, /:Y/)) {
                    add(token, token.end, "fait", "« fait » suivi d'un infinitif reste invariable.", "fait_infinitif", "accord");
                }
                if (["eue", "eus", "eues"].includes(lower) && ["a", "avait", "aura", "aurait"].includes(text(i - 1)) && text(i - 2) === "y" && ["il", "qu'il"].includes(text(i - 3))) {
                    add(token, token.end, "eu", "« il y a eu » est impersonnel : « eu » reste invariable.", "il_y_a_eu", "accord");
                }

                // R12. « La voiture qu'il a acheté d'occasion » → achetée (le COD « que » est placé avant).
                if (["que", "qu'"].includes(lower) && hasConj && i >= 2 && noun(prev, null) && !/^\p{Lu}/u.test(prev.text)) {
                    // « la demande de fusion que… » : l'antécédent est le premier nom, son complément est au singulier sans article.
                    const complement = ["de", "d'"].includes(text(i - 2)) && i >= 4 && noun(tokens[i - 3], null) && ALL_DETS.has(text(i - 4)) && noun(prev, "s") && !noun(prev, "p");
                    const antecedentToken = complement ? tokens[i - 3] : prev;
                    const detIndex = complement ? i - 4 : ALL_DETS.has(text(i - 2)) ? i - 2 : (isPureAdjective(tokens[i - 2]) && ALL_DETS.has(text(i - 3)) ? i - 3 : -1);
                    if (detIndex >= 0 && !["ce", "cet"].includes(text(detIndex)) || (detIndex >= 0 && text(detIndex) === "cette")) {
                        let j = i + 1;
                        if (SUBJECTS.has(text(j))) {
                            j++;
                        } else {
                            const endSubject = subjectGroupEnd(tokens, j);
                            j = endSubject >= 0 ? endSubject + 1 : -1;
                        }
                        while (j > 0 && tokens[j] && ["ne", "n'", "vous", "nous", "me", "m'", "te", "t'", "lui", "leur"].includes(tokens[j].lower) && tokens[j + 1] && (AVOIR_FORMS.has(tokens[j + 1].lower) || ["ne", "n'", "vous", "nous", "me", "m'", "te", "t'", "lui", "leur"].includes(tokens[j + 1].lower))) {
                            j++;
                        }
                        const aux = j > 0 ? tokens[j] : null;
                        const cleft = /\b(?:c['’]est|c['’]était|ce\s+n['’]est|se\s+n['’]est|c['’]étaient)\b/i.test(line.slice(0, token.start));
                        const timeNoun = ["années", "ans", "mois", "jours", "semaines", "heures", "fois", "temps", "minutes", "siècles", "décennies", "moment", "instant"].includes(prev.lower);
                        let p = j + 1;
                        while (tokens[p] && ["bien", "déjà", "jamais", "pas", "toujours", "souvent", "enfin", "finalement", "vite", "même"].includes(tokens[p].lower)) {
                            p++;
                        }
                        const pp = tokens[p];
                        const after = tokens[p + 1];
                        const nounMorph = morph(antecedentToken).find((m) => /:N/.test(m)) ?? "";
                        const det = text(detIndex);
                        const gender = /:f/.test(nounMorph) ? "f" : /:m/.test(nounMorph) ? "m" : ["la", "une", "cette", "ma", "ta", "sa"].includes(det) ? "f" : ["le", "un", "mon", "ton", "son"].includes(det) ? "m" : null;
                        const number = DET_PLUR.has(det) ? "p" : "s";
                        const lemma = pp ? infinitiveOf(pp) : null;
                        const impersonalFait = pp?.lower === "fait" && text(i + 1) === "il";
                        const personClitic = tokens.slice(i + 1, j > 0 ? j : i + 1).some((t) => ["vous", "nous", "me", "m'", "te", "t'"].includes(t.lower) && !SUBJECTS.has(t.lower)) || ["vous", "nous"].includes(text(j - 1)) && j - 1 > i + 1;
                        const givingVerb = ["envoyer", "donner", "offrir", "dire", "prêter", "promettre", "montrer", "raconter", "proposer", "demander", "écrire", "apporter", "expliquer", "vendre", "rendre", "transmettre", "communiquer", "adresser", "fournir", "confier", "conseiller", "recommander", "indiquer", "remettre"].includes(lemma ?? "");
                        const completive = ["chance", "impression", "éternité", "fait", "peur", "preuve", "sensation", "sentiment", "certitude", "idée", "espoir", "crainte", "bruit", "nouvelle"].includes(antecedentToken.lower) && personClitic;
                        const objectAfter = after && !after.punct && !isTimeComplement(tokens, p + 1) && (ALL_DETS.has(after.lower) || /^\p{Lu}/u.test(after.text) || ["au", "aux", "à", "que", "qu'", "ce", "cela", "ça", "tout", "rien"].includes(after.lower) || has(after, /:Y/)
                            || (["de", "d'"].includes(after.lower) && tokens[p + 2] && (has(tokens[p + 2], /:Y/) || ALL_DETS.has(tokens[p + 2].lower))));
                        if (aux && AVOIR_FORMS.has(aux.lower) && pp && isParticiple(pp) && gender && lemma && !NO_QUE_AGREEMENT.has(lemma) && !impersonalFait && !cleft && !timeNoun && (!personClitic || givingVerb) && !completive
                            && morph(pp).some((m) => /:Q[^/]*:m:s/.test(m)) && !objectAfter
                            && !(gender === "m" && number === "s")) {
                            const form = inflectAdjective(pp, gender, number);
                            if (form && form !== pp.lower) {
                                add(pp, pp.end, form, `Le complément « que » (${antecedentToken.text}) est placé avant avoir : accord, « ${form} ».`, "ppas_relative", "accord");
                            }
                        }
                    }
                }

                // R14. Modal + participe en -i/-u : « Tu pourras sorti les poubelles », « Laisse-moi réfléchi ».
                if (hasConj && /(?:i|u|is|us)$/.test(lower) && lower.length > 2 && !SUBJECTS.has(lower) && isParticiple(token) && !has(token, /:[NY]/) && /^\p{Ll}/u.test(token.text) && !/on\s+ne\s+peut\s+(?:plus|moins|mieux)/i.test(line)) {
                    let k = i - 1;
                    while (k >= 0 && ["aussi", "bien", "pas", "plus", "jamais", "encore", "vite", "toujours", "me", "m'", "te", "t'", "se", "s'", "lui", "leur", "y", "en", "nous", "vous", "moi", "toi"].includes(text(k)) && i - k <= 3) {
                        k--;
                    }
                    const head = tokens[k];
                    const modal = head && !head.punct && morph(head).some((m) => /:V[^/]*:(Ip|Iq|If|K|E)/.test(m) && ["pouvoir", "devoir", "vouloir", "savoir", "aller", "falloir", "laisser", "oser", "préférer", "espérer", "compter"].includes(lemmaOf(m)));
                    const clitic = ["le", "la", "les", "l'"].includes(text(k - 1));
                    const objectAfter = !next || next.punct || ALL_DETS.has(next.lower) || ["un", "une", "ça", "cela", "tout", "rien", "peu", "avant", "après", "demain", "ce", "de", "d'", "à"].includes(next.lower);
                    const lemma = infinitiveOf(token);
                    if (modal && !clitic && objectAfter && lemma && /(?:ir|re|oir)$/.test(lemma) && !["être", "avoir"].includes(lemma) && (head.text.includes("-") ? /^laisse/i.test(head.text) : true)) {
                        add(token, token.end, lemma, `Après « ${head.text} », le verbe se met à l'infinitif : « ${lemma} ».`, "prep_infinitif", "conjugaison");
                    }
                }
                // « Laisse-moi réfléchi » : le verbe et le pronom ne forment qu'un mot (« Laisse-moi »).
                if (hasConj && /(?:i|u)$/.test(lower) && isParticiple(token) && prev && /^(?:laisse|laissez|laissons)-(?:moi|nous|le|la|les|lui|leur)$/i.test(prev.text)) {
                    const lemma = infinitiveOf(token);
                    if (lemma && /(?:ir|re|oir)$/.test(lemma)) {
                        add(token, token.end, lemma, `Après « ${prev.text} », le verbe se met à l'infinitif : « ${lemma} ».`, "prep_infinitif", "conjugaison");
                    }
                }

                // R15. Homophones.
                // « Ce film et beaucoup trop long » → est.
                if (lower === "et" && i >= 2 && ALL_DETS.has(text(i - 2)) && noun(prev, "s") && clauseStart(tokens, i - 2)) {
                    let k = i + 1;
                    while (tokens[k] && ["beaucoup", "trop", "très", "vraiment", "plutôt", "assez", "si", "tellement", "super", "hyper", "pas", "toujours", "déjà", "encore", "bien", "un", "peu"].includes(tokens[k].lower) && k - i <= 3) {
                        k++;
                    }
                    if (k > i + 1 && tokens[k] && has(tokens[k], /:A/) && !has(tokens[k], /:V/) && (!tokens[k + 1] || tokens[k + 1].punct || ["à", "pour", "de", "d'"].includes(tokens[k + 1].lower))) {
                        add(token, token.end, "est", "« et » relie ; ici, c'est le verbe être : « est ».", "et_est");
                    }
                }
                // « on a rien compris » → on n'a rien ; « On entend rien » → On n'entend rien.
                // Après un superlatif, « jamais » veut dire « un jour » : « le meilleur film qu'on a jamais vu »
                // reste (campagne 10).
                if (lower === "on" && next && !next.punct && VOWEL_START.test(next.lower) && tokens[i + 2] && ["rien", "jamais", "personne", "guère", "aucun", "aucune", "nulle"].includes(tokens[i + 2].lower) && morph(next).some((m) => /:V[^/]*:(Ip|Iq|If|K)[^/]*:3s/.test(m))
                    && !(tokens[i + 2].lower === "jamais" && superlativeBefore(tokens, i))) {
                    const neg = `on n'${next.text}`;
                    add(token, next.end, neg, "Négation : il manque « ne » (on n'a rien, on ne voit rien).", "on_n");
                }
                // « Ce n'est n'y le lieu ni le moment » → ni.
                if (lower === "n'" && next?.lower === "y" && tokens[i + 2] && ALL_DETS.has(tokens[i + 2].lower) && tokens.slice(i + 3, i + 9).some((t) => t.lower === "ni")) {
                    add(token, next.end, "ni", "« ni… ni » : la négation se répète, sans apostrophe.", "ny_ni");
                }
                // « ce modèle-si » → modèle-ci.
                if (/-si$/.test(lower) && tokens.slice(Math.max(0, i - 2), i).some((t) => ["ce", "cet", "cette", "ces"].includes(t.lower))) {
                    add(token, token.end, `${token.text.slice(0, -2)}ci`, "« -ci » marque ce qui est proche (ce modèle-ci).", "si_ci");
                }
                // « Il sans fiche » → s'en.
                if (lower === "sans" && prev && ["il", "elle", "on", "ils", "elles", "ne", "n'"].includes(prev.lower) && next && ["fiche", "fichent", "fout", "foutent", "moque", "moquent", "occupe", "occupent", "souvient", "souviennent", "doute", "doutent", "sort", "sortent", "rend", "rendent", "charge", "chargent", "va", "vont", "remet", "remettent", "veut", "veulent", "prend", "prennent", "sert", "servent"].includes(next.lower)) {
                    add(token, token.end, "s'en", "« s'en » (se + en) : il s'en fiche, il s'en va.", "sans_sen");
                }
                // « Les valises sont près, on peut y aller » → prêtes.
                // « Je suis près. », « Elle est près. » (= proche) : une phrase juste, on ne dit rien.
                const nearPerson = SUBJECTS.has(text(i - 2)) && (!next || next.text === ".");
                if (lower === "près" && BE_FORMS.has(text(i - 1)) && (!next || next.punct) && !["de", "d'"].includes(text(i + 1)) && !nearPerson) {
                    const agreement = attributeSubject(tokens, i - 1);
                    const [g, n] = agreement ? agreement.split(":") : ["m", "s"];
                    const form = `prêt${g === "f" ? "e" : ""}${n === "p" ? "s" : ""}`;
                    add(token, token.end, form, "« près » = proche ; pour « préparé », c'est « prêt ».", "pres_pret");
                }
                // « par ce que il a mal dormi » → parce que.
                if (lower === "par" && next?.lower === "ce" && text(i + 2) === "que" && ["il", "ils", "elle", "elles", "on"].includes(text(i + 3))) {
                    add(token, tokens[i + 2].end, "parce que", "Cause : « parce que » en un mot.", "par_ce_que");
                }
                // « Pose ton sac la, sur la chaise » → là.
                if (lower === "la" && next && /^[,.!?;]$/.test(next.text) && prev && !prev.punct && line[token.start - 1] !== "-" && noun(prev, null) && !SUBJECTS.has(prev.lower) && !has(prev, /:V/)) {
                    add(token, token.end, "là", "« là » (lieu) prend un accent.", "la_la");
                }
                // « dans la cours » → cour.
                if (lower === "cours" && ["la", "une", "cette", "ma", "ta", "sa", "notre", "votre", "leur"].includes(text(i - 1))) {
                    add(token, token.end, "cour", "« la cour » (de récréation, d'immeuble) ; « le cours » (leçon).", "cours_cour");
                }
                // « Le feu est passé au vers » → vert ; « vert 20 h » → vers.
                if (lower === "vers" && prev?.lower === "au" && (!next || next.punct)) {
                    add(token, token.end, "vert", "La couleur : « vert ».", "vers_vert");
                }
                if (lower === "vert" && next && /^\d{1,2}$/.test(next.text) && /^\s*h\b|^\s*heures?\b|^\s*:\d/u.test(line.slice(next.end))) {
                    add(token, token.end, "vers", "Pour une heure approximative : « vers ».", "vert_vers");
                }
                // « Le mère a inauguré » → maire ; « au bord de la mère » → mer.
                if (lower === "mère" && ["le", "du", "au", "un", "ce", "monsieur"].includes(text(i - 1))) {
                    add(token, token.end, "maire", "« le maire » (de la commune) ; « la mère » (maman).", "mere_maire");
                }
                if (lower === "mère" && text(i - 1) === "la" && ((["de", "à"].includes(text(i - 2)) && ["bord", "bords", "vue", "mal", "fruits", "bain", "bains", "côté"].includes(text(i - 3))) || ["sur", "en"].includes(text(i - 2)))) {
                    add(token, token.end, "mer", "« la mer » (l'océan).", "mere_mer");
                }
                // « signé le contrat sang le lire » → sans ; « coûte sans euros » → cent.
                if (lower === "sang" && !["le", "du", "de", "mon", "ton", "son", "ce", "un", "notre", "votre", "leur"].includes(text(i - 1)) && next) {
                    let k = i + 1;
                    if (["le", "la", "les", "l'", "me", "m'", "te", "t'", "se", "s'", "lui", "y", "en"].includes(text(k))) {
                        k++;
                    }
                    if (tokens[k] && has(tokens[k], /:Y/) && (k > i + 1 || !has(tokens[k], /:N/))) {
                        add(token, token.end, "sans", "« sans » (préposition) ; « le sang » (liquide).", "sang_sans");
                    }
                }
                if (lower === "sans" && next && ["euros", "euro", "dollars", "francs", "mètres", "kilomètres", "km", "grammes", "pages", "mille", "kilos"].includes(next.lower) && !["de", "d'"].includes(text(i - 1))) {
                    add(token, token.end, "cent", "Le nombre : « cent ».", "sans_cent");
                }
                // « Ce quartier est très sur » → sûr.
                if (lower === "sur" && ["très", "vraiment", "trop", "bien", "assez", "si", "tellement", "pas", "plus", "moins"].includes(text(i - 1))
                    && (!next || next.punct || (["de", "d'"].includes(next.lower) && text(i - 1) !== "pas") || ["que", "qu'"].includes(next.lower))) {
                    add(token, token.end, "sûr", "« sûr » (certain, sans danger) prend un accent.", "sur_sur");
                }
                // « un a un », « peu a peu » → à.
                if (lower === "a" && prev && next && ((prev.lower === next.lower && ["un", "une", "deux", "pas", "mot", "face", "côte", "goutte", "petit", "peu", "tête", "main", "bout", "corps", "porte", "nez", "dos", "jour"].includes(prev.lower)) || (prev.lower === "petit" && next.lower === "petit"))) {
                    add(token, token.end, "à", "« un à un », « peu à peu » : préposition, avec un accent.", "a_prep");
                }
                // « Quelqu'un à une idée ? », « mon chien, qui à des problèmes » → a. Pas « une personne à une
                // autre », « une telle personne à un poste » : « personne » y est un nom, pas le sujet.
                const personNoun = prev?.lower === "personne" && (ALL_DETS.has(text(i - 2)) || has(tokens[i - 2], /:[AD]/));
                if (lower === "à" && prev && ["quelqu'un", "qui", "personne", "chacun"].includes(prev.lower) && !personNoun && !(prev.lower === "qui" && ["à", "de", "pour", "avec", "chez"].includes(text(i - 2)))
                    && next && ["un", "une", "des", "du", "beaucoup", "peur", "faim", "soif", "froid", "chaud", "raison", "tort", "besoin", "envie", "mal", "hâte", "été", "eu", "fait", "dit", "pris", "mis", "vu", "reçu", "toujours", "déjà", "encore", "jamais", "souvent", "aussi"].includes(next.lower)) {
                    add(token, token.end, "a", "Ici, c'est le verbe avoir : « a » (sans accent).", "a_verbe_avoir");
                }
                // « chez ces grands-parents » → ses (la famille de quelqu'un).
                if (lower === "ces" && ["chez", "avec", "à", "pour", "de"].includes(text(i - 1)) && next && KINSHIP.has(next.lower) && !(tokens[i + 2] && (["qui", "que", "qu'", "dont", "-là", "là"].includes(tokens[i + 2].lower) || line[next.end] === "-"))) {
                    add(token, token.end, "ses", "« ses » (les siens) ; « ces » montre (ces gens-là).", "ces_ses");
                }

                // R16. Élisions : « jusque à » → jusqu'à, « Lorsque elle » → Lorsqu'elle, « de une » → d'une.
                if (["jusque", "lorsque", "puisque", "quoique", "presque"].includes(lower) && next && (lower === "jusque" ? /^(?:à|au|aux|ici|alors|en|où|aujourd'hui)$/.test(next.lower) : lower === "presque" ? next.lower === "île" : /^(?:il|ils|elle|elles|on|un|une|en|ainsi)$/.test(next.lower))) {
                    add(token, next.end, `${token.text.slice(0, -1)}'${next.text}`, "Élision devant une voyelle.", "elision", "orthographe");
                }
                if (lower === "de" && next && ["une", "un", "elle", "elles", "eux", "ici"].includes(next.lower) && !(next.lower === "un" && ["à", "a"].includes(text(i + 2)))) {
                    add(token, next.end, `${token.text[0]}'${next.text}`, "Élision devant une voyelle : « d' ».", "elision", "orthographe");
                }
                if (["que", "si"].includes(lower) && next && (lower === "si" ? ["il", "ils"] : ["il", "ils", "elle", "elles", "on", "un", "une"]).includes(next.lower)) {
                    add(token, next.end, `${token.text.slice(0, -1)}'${next.text}`, "Élision devant une voyelle.", "elision", "orthographe");
                }

                // R17. Pluriels des noms composés : « coffre-forts » → coffres-forts.
                if (COMPOUND_PLURALS[lower]) {
                    add(token, token.end, keepCase(token.text, COMPOUND_PLURALS[lower]), `Pluriel du nom composé : « ${COMPOUND_PLURALS[lower]} ».`, "pluriel_compose", "accord");
                }

                // R18. Majuscules : fleuves (« longé la seine »), prénoms composés (« jean-pierre »), « Mr » → M.
                if (RIVERS[lower] && token.text === lower && ["la", "le", "l'"].includes(text(i - 1)) && tokens.slice(Math.max(0, i - 4), i - 1).some((t) => /^(?:long|longé|longer|longe|longeant|longeons|traversé|traverser|traverse|bord|bords|quais|quai|rive|rives|crue|pont|sur|descendre|descendu|remonter|remonté|navigué|naviguer|baignade|berges)$/.test(t.lower))) {
                    add(token, token.end, RIVERS[lower], "Nom de fleuve : majuscule.", "majuscule", "orthographe");
                }
                if (/^\p{Ll}+-\p{Ll}+$/u.test(token.text) && token.text.split("-").every((p) => FIRST_NAMES_FR.has(p)) && ["jean", "marie", "anne", "pierre", "louis", "paul", "marc", "luc", "jo"].includes(token.text.split("-")[0])) {
                    add(token, token.end, token.text.split("-").map((p) => p[0].toUpperCase() + p.slice(1)).join("-"), "Prénom : majuscule à chaque partie.", "majuscule", "orthographe");
                }
                if (token.text === "Mr" && next && /^\p{Lu}/u.test(next.text) && !/^\s*\./.test(line.slice(token.end))) {
                    add(token, token.end, "M.", "En français, « Monsieur » s'abrège « M. ».", "monsieur_abrege", "orthographe");
                }

                // R19. « est rentrée toute essoufflée » → tout (devant une voyelle, adverbe invariable).
                if (lower === "toute" && next && VOWEL_START.test(next.lower) && !/^h/.test(next.lower) && has(next, /:[AQ]/) && !has(next, /:N/) && prev && isParticiple(prev) && !["autre", "autres"].includes(next.lower)) {
                    add(token, token.end, "tout", "Devant un adjectif qui commence par une voyelle, « tout » (= tout à fait) reste invariable.", "toute_tout", "accord");
                }

                // R20. Adjectifs en -ant / -ent : « un trajet fatiguant » → fatigant.
                if (ADJ_ANT[lower] && (BE_FORMS.has(text(i - 1)) || ATTRIBUTE_ADVERBS.has(text(i - 1)) || ["super", "hyper", "tellement"].includes(text(i - 1)) || (prev && noun(prev, null) && !has(prev, /:V/) && (!next || next.punct || ["et", "mais", "ou"].includes(next.lower))))) {
                    add(token, token.end, ADJ_ANT[lower], `L'adjectif s'écrit « ${ADJ_ANT[lower]} » (le participe : « en ${lower} »).`, "adjectif_participe", "orthographe");
                }

                // R21. « Les candidats ayants réussi » → ayant (participe présent invariable).
                if (["ayants", "étants"].includes(lower) && !["droit", "cause"].includes(text(i + 1))) {
                    add(token, token.end, lower.slice(0, -1), "Le participe présent est invariable.", "participe_present", "accord");
                }

                // R22. « L'orateur conclue » → conclut (indicatif, pas subjonctif).
                if (["conclue", "exclue", "inclue"].includes(lower) && prev && (SUBJECTS.has(prev.lower) || (noun(prev, "s") && morph(prev).some((m) => /:N[^/]*:m/.test(m)) && !morph(prev).some((m) => /:N[^/]*:f/.test(m)))) && !tokens.slice(Math.max(0, i - 4), i).some((t) => ["que", "qu'"].includes(t.lower)) && !BE_FORMS.has(prev.lower) && !AVOIR_FORMS.has(prev.lower)) {
                    const form = lower.replace(/ues?$/, lower.endsWith("s") && ["tu", "je"].includes(prev.lower) ? "us" : "ut");
                    add(token, token.end, form, `Indicatif : « ${form} ».`, "conclure", "conjugaison");
                }

                // R24. Sujet pluriel séparé du verbe par une incise : « Les membres du conseil, réunis en
                //      séance, a approuvé » → ont ; « Les voisins, que je croise tous les jours, ne me dise » → disent.
                if (hasConj && i === 0 && DET_PLUR.has(lower) && next && noun(next, "p") && !noun(next, "s")) {
                    const commas = tokens.map((t, k) => (t.text === "," ? k : -1)).filter((k) => k > i + 1);
                    if (commas.length >= 2 && !tokens.slice(0, commas[1]).some((t) => /^[.!?;:]$/.test(t.text))) {
                        let v = commas[1] + 1;
                        while (tokens[v] && CLITICS.has(tokens[v].lower) && v - commas[1] <= 4) {
                            v++;
                        }
                        const verbToken = tokens[v];
                        const verb = verbToken && !verbToken.punct ? verbAt(tokens, v) : null;
                        // Entre le nom et la 1re virgule : seulement son complément (« du conseil d'administration »).
                        const plainSubject = tokens.slice(i + 2, commas[0]).every((t) => !has(t, /:V[^/]*:(Ip|Iq|Is|If|K)/) || has(t, /:[NA]/));
                        if (verb && plainSubject && (!has(verbToken, /:[NAQWGRD]/) || ["a", "est", "avait", "était", "aura", "sera"].includes(verbToken.lower)) && morph(verbToken).filter((m) => /:V/.test(m)).every((m) => /:3s/.test(m))) {
                            const form = conj.getConj(verb.lemma, `:${verb.tense}`, ":3p");
                            if (form && form !== verbToken.lower) {
                                add(verbToken, verbToken.end, form, `Le sujet « ${token.text} ${next.text} » est au pluriel : « ${form} ».`, "accord_sujet_verbe", "conjugaison");
                            }
                        }
                    }
                }

                // R25. Couleur après un nom : « des bottes blanc » → blanches.
                if (["blanc", "noir", "vert", "bleu", "gris", "brun", "violet", "blond", "roux", "blanche", "noire", "verte", "bleue", "grise", "brune", "violette", "blonde", "rousse", "blancs", "noirs", "verts", "bleus", "bruns", "violets", "blonds"].includes(lower)
                    && prev && i >= 2 && ALL_DETS.has(text(i - 2)) && noun(prev, null) && !has(prev, /:V/)
                    // « la couleur violet » : nom de couleur en apposition, accord facultatif.
                    && !["couleur", "couleurs", "teinte", "teintes", "nuance", "nuances"].includes(prev.lower)
                    // Couleur composée ou nuancée (« bleu foncé », « vert olive », « noir et blanc ») : invariable.
                    && (!next || next.punct || (["et", "ou"].includes(next.lower) && ALL_DETS.has(text(i + 2))) || ["à", "pour", "avec", "sur", "dans", "sous", "qui", "que", "est", "sont", "était", "a", "ont"].includes(next.lower))
                    && !(/s$/.test(lower) && !DET_PLUR.has(text(i - 2)))) {
                    const nounMorph = morph(prev).filter((m) => /:N/.test(m));
                    const gender = nounMorph.length && nounMorph.every((m) => /:f/.test(m)) ? "f" : nounMorph.length && nounMorph.every((m) => /:m/.test(m)) ? "m" : null;
                    const number = DET_PLUR.has(text(i - 2)) ? "p" : "s";
                    const form = gender ? inflectAdjective(token, gender, number) : null;
                    if (form && form !== lower) {
                        add(token, token.end, form, `L'adjectif s'accorde avec « ${prev.text} » : « ${form} ».`, "couleur_accord", "accord");
                    }
                }

                // « Quelqu'un à une idée ? » (« quelqu'un » est coupé en deux mots). Pas après un verbe
                // (« mander quelqu'un à l'étage ») : « quelqu'un » y est complément, pas sujet.
                const someoneObject = () => {
                    const before = tokens[tokens.findLastIndex((t, k) => k < i && t.lower === "quelqu") - 1];
                    return before && !before.punct && !CLAUSE_WORDS.has(before.lower) && has(before, /:V/);
                };
                if (lower === "à" && /quelqu['’]un\s*$/i.test(line.slice(0, token.start)) && !someoneObject() && next && ["un", "une", "des", "du", "le", "la", "les", "l'", "mon", "ma", "mes", "ton", "ta", "tes", "votre", "vos", "déjà", "encore", "besoin", "envie", "peur", "été", "eu", "vu", "fait", "pris"].includes(next.lower)) {
                    add(token, token.end, "a", "Ici, c'est le verbe avoir : « a » (sans accent).", "a_verbe_avoir");
                }
                // « aurions dû réserver plutôt, il n'y a plus de place » → plus tôt.
                if (lower === "plutôt" && (!next || next.punct) && tokens.slice(Math.max(0, i - 3), i).some((t) => ["dû", "aurais", "aurait", "aurions", "auriez", "auraient", "fallu"].includes(t.lower)) && prev && has(prev, /:Y/)) {
                    add(token, token.end, "plus tôt", "« plus tôt » = avant (en avance) ; « plutôt » = de préférence.", "plutot_plus_tot");
                }
                // « Joyeux Noel » → Noël.
                if (token.text === "Noel" && ["joyeux", "de", "à", "pour", "le", "du", "avant", "après", "depuis", "réveillon", "sapin", "marché", "vacances", "père"].includes(text(i - 1))) {
                    add(token, token.end, "Noël", "Noël prend un tréma.", "noel", "orthographe");
                }

                // R26. Homophones courants, dans les deux sens.
                const homophone = (fix, message, rule = "homophone_courant", end = token.end) => add(token, end, keepCase(token.text, fix), message, rule);
                const nextIs = (...words) => next && words.includes(next.lower);
                const afterPunct = !next || next.punct;
                // Genre du déterminant contre genre du nom : « le foi » → foie, « la père » → paire.
                // Seulement quand une erreur de déterminant est peu probable (« un paire de » est une faute d'article).
                const MASC = ["le", "un", "ce", "du", "au"];
                const FEM = ["la", "une", "cette"];
                const GENDER_SWAP = { foi: { m: "foie" }, cour: { m: "cours" }, foie: { f: text(i - 1) === "la" ? "foi" : "fois" } };
                const swap = GENDER_SWAP[lower]?.[MASC.includes(text(i - 1)) ? "m" : FEM.includes(text(i - 1)) ? "f" : "-"];
                if (swap && line[token.end] !== "-") {
                    homophone(swap, `Avec « ${prev.text} », le mot attendu est « ${swap} ».`);
                }
                // « dans là maison » → la.
                if (lower === "là" && line[token.end] !== "-" && next && noun(next, "s") && morph(next).some((m) => /:N[^/]*:f/.test(m)) && !has(next, /:[WV]/) && prev && PREPOSITIONS.has(prev.lower)) {
                    homophone("la", "« là » indique un lieu ; l'article, c'est « la ».");
                }
                // « ma mer » → mère.
                if (["mer", "maire"].includes(lower) && ["ma", "ta", "sa"].includes(text(i - 1))) {
                    homophone("mère", "« ma mère » (maman).");
                }
                // « du sans » → sang ; « cent doute » → sans.
                if (lower === "sans" && ["du", "le", "mon", "ton", "son"].includes(text(i - 1)) && line[token.end] !== "-" && (afterPunct || nextIs("froid", "chaud", "neuf", "qui", "a", "est", "coule", "coulait", "de"))) {
                    homophone("sang", "Le liquide : « le sang ».");
                }
                if (lower === "cent" && nextIs("doute", "cesse", "problème", "souci", "hésiter", "rien", "aucun", "aucune", "toi", "moi", "lui", "eux", "arrêt", "fin", "compter", "parler", "savoir", "faute", "blague", "rire")) {
                    homophone("sans", "Préposition : « sans ».");
                }
                // « sûr la table » → sur.
                if (["sûr", "sure"].includes(lower) && next && ["la", "le", "les", "l'", "un", "une", "des", "mon", "ma", "mes", "ton", "ta", "tes", "son", "sa", "ses", "notre", "votre", "leur", "ce", "cette", "internet", "place", "twitter", "facebook"].includes(next.lower) && !BE_FORMS.has(text(i - 1)) && !["bien", "pas", "très", "tout", "assez", "coup", "pour", "plus", "moins", "si", "trop"].includes(text(i - 1))) {
                    homophone("sur", "Préposition : « sur » (sans accent).");
                }
                // « prêt de la gare » → près.
                if (lower === "prêt" && ["de", "d'"].includes(text(i + 1)) && ["la", "l'", "chez", "ici", "moi", "toi", "lui", "nous", "vous", "eux", "elle", "elles", "chez"].includes(text(i + 2)) && !["un", "le", "ce", "mon", "du"].includes(text(i - 1))) {
                    homophone("près", "« près de » = à côté de ; « prêt » = préparé.");
                }
                // « ses jours-ci », « ses gens-là » → ces.
                if (lower === "ses" && next && /-(?:là|ci)$/.test(next.lower)) {
                    homophone("ces", "Démonstratif devant « -ci / -là » : « ces ».");
                }
                // « il ni a pas » → n'y.
                if (lower === "ni" && prev && ["il", "on", "elle", "ils", "elles", "je", "j'", "tu", "ça", "ne"].includes(prev.lower) && next && ["a", "avait", "aura", "aurait", "ait", "est", "était", "vais", "va", "vont", "allait", "peut", "pense", "crois", "comprends", "comprend", "connais", "arrive", "arrivent", "suis", "es", "sont", "reviens", "retourne", "vois", "voit", "allons", "allez"].includes(next.lower)) {
                    homophone("n'y", "« n'y » (ne + y) : il n'y a pas.");
                }
                // « quant il viendra » → quand ; « quand pensez-vous ? » → qu'en.
                if (lower === "quant" && next && !["à", "au", "aux", "a"].includes(next.lower)) {
                    homophone("quand", "« quant » s'emploie seulement dans « quant à » ; pour le temps, c'est « quand ».");
                }
                // Seulement en fin de question : « Quand pensez-vous qu'il va revenir ? », « Quand penses-tu
                // faire tes achats ? » demandent bien le moment.
                if (lower === "quand" && next && /^(?:pensez|penses|pense|dites|dis|dit|savez)-(?:vous|tu|il|elle|on)$/.test(next.lower) && endOrPunct(tokens[i + 2])) {
                    homophone("qu'en", "« Qu'en pensez-vous ? » (que + en).");
                }
                // « de tant en tant » → temps ; « en même tant » → temps ; « temps pis » → tant.
                if (lower === "tant" && ((text(i - 1) === "de" && text(i + 1) === "en" && text(i + 2) === "tant") || (text(i - 1) === "en" && text(i - 2) === "tant" && text(i - 3) === "de") || (text(i - 1) === "même" && text(i - 2) === "en") || (text(i - 1) === "est" && nextIs("de", "d'") && tokens[i + 2] && has(tokens[i + 2], /:Y/)))) {
                    homophone("temps", "La durée : « temps » (de temps en temps, en même temps).");
                }
                if (lower === "temps" && (nextIs("pis", "mieux") || (text(i - 1) === "en" && text(i - 2) !== "temps" && nextIs("que", "qu'")))) {
                    homophone("tant", "« tant pis », « tant mieux », « en tant que ».");
                }
                // « en voix de disparition » → voie ; « à voie haute » → voix.
                if (lower === "voix" && text(i - 1) === "en" && nextIs("de", "d'")) {
                    homophone("voie", "« en voie de » (en train de).");
                }
                if (lower === "voie" && text(i - 1) === "à" && nextIs("haute", "basse")) {
                    homophone("voix", "« à voix haute ».");
                }
                // « il est sensé venir » → censé.
                if (/^sensée?s?$/.test(lower) && next && has(next, /:Y/) && !has(next, /:N/)) {
                    homophone(lower.replace("sensé", "censé"), "« censé » (supposé) + infinitif ; « sensé » = raisonnable.");
                }
                // « il y a d'avantage de monde » → davantage.
                if (lower === "d'" && next?.lower === "avantage" && (!tokens[i + 2] || tokens[i + 2].punct || ["de", "d'", "que", "qu'"].includes(tokens[i + 2].lower)) && !["pas", "aucun", "plus"].includes(text(i - 1))) {
                    add(token, next.end, "davantage", "« davantage » (= plus) en un mot.", "homophone_courant");
                }
                // « cette normal » → c'est normal.
                if (lower === "cette" && next && ["normal", "pas", "vrai", "bon", "dommage", "évident", "clair", "sûr", "mieux", "pareil", "ouf", "ça", "moi", "toi", "lui", "nous", "vous", "eux", "parti", "fini", "toujours", "déjà", "encore", "le", "la", "les", "un", "une", "quoi", "comme", "pour", "à", "au"].includes(next.lower)) {
                    homophone("c'est", "« cette » montre un nom ; ici, c'est « c'est » (ce + est).");
                }
                // « Mes parents son à la retraite » → sont ; « avec sont frère » → son.
                if (lower === "son" && next && (["à", "en", "là", "ici", "très", "trop", "pas", "bien", "déjà", "toujours", "encore", "tous", "toutes", "dans", "chez", "partis", "parties", "allés", "allées", "venus", "venues", "arrivés", "arrivées", "prêts", "prêtes", "contents", "contentes", "malades", "fatigués", "fatiguées", "en"].includes(next.lower) || has(next, /:Q[^/]*:p/))
                    && prev && (["ils", "elles"].includes(prev.lower) || (noun(prev, "p") && !noun(prev, "s") && DET_PLUR.has(text(i - 2))))) {
                    homophone("sont", "Verbe être : « sont » (ils sont).");
                }
                if (lower === "sont" && prev && (PREPOSITIONS.has(prev.lower) || (has(prev, /:V/) && !has(prev, /:[NA]/) && !["ils", "elles"].includes(text(i - 2)))) && next && noun(next, "s") && !noun(next, "p") && !has(next, /:[AQVW]/)) {
                    homophone("son", "Possessif : « son » (son frère).");
                }
                // « mes je ne sais pas » → mais.
                if (lower === "mes" && (i === 0 || prev.punct) && next && ["je", "j'", "tu", "il", "elle", "on", "nous", "vous", "ils", "elles", "c'", "ça", "bon", "non", "oui", "pourquoi", "comment", "quand", "si"].includes(next.lower)) {
                    homophone("mais", "Conjonction : « mais ».");
                }
                // R27. Tournures et collocations (14/11/2026) : la forme écrite ne se dit pas dans cette
                // tournure, l'autre si. Chaque règle nomme la tournure ; « autour » cherche un mot-indice
                // dans la phrase (entre deux ponctuations fortes).
                let phraseCache = null;
                const around = (re) => {
                    if (phraseCache === null) {
                        const before = line.slice(0, token.start).split(/[.!?;:\n]/).at(-1);
                        const after = line.slice(token.end).split(/[.!?;:\n]/)[0];
                        phraseCache = `${before} § ${after}`.toLowerCase();
                    }
                    return re.test(phraseCache);
                };
                const prevIn = (k, ...words) => words.includes(text(i - k));
                const nextDe = nextIs("de", "d'", "du", "des");
                const span = (lastToken, fix, message) => add(token, lastToken.end, keepCase(token.text, fix), message, "homophone_courant");

                // --- où / ou ---
                // « à la maison où au restaurant », « par oui où par non » : la même préposition des deux côtés.
                if (lower === "où" && next) {
                    const family = (w) => (["à", "au", "aux"].includes(w) ? "à" : ["de", "du", "des", "d'"].includes(w) ? "de" : w);
                    const preps = ["à", "au", "aux", "chez", "par", "en", "avec", "sans", "pour", "dans", "sur"];
                    if (preps.includes(next.lower) && tokens.slice(Math.max(0, i - 4), i).some((t) => family(t.lower) === family(next.lower)) && !["là", "endroit", "moment", "jour", "cas"].includes(text(i - 1))) {
                        homophone("ou", "Pour un choix entre deux possibilités : « ou » (sans accent).");
                    }
                }
                // « Ou as-tu rangé… ? », « Ou est la gare ? » : en tête de question.
                if (lower === "ou" && (i === 0 || /^[.!…]$/.test(prev.text)) && !/\?\s*$/.test(line.slice(0, token.start)) && next && (/^(?:as|es|est|vas|va|allez|allons|vont|habites|habitez|sont|étais|était|irons|iras|ira|aviez|avais)-(?:tu|vous|il|elle|on|je|nous|ils|elles|t-il|t-elle|t-on)$/.test(next.lower) || (["est", "sont"].includes(next.lower) && line.slice(token.end).split(/[.!\n]/)[0].includes("?")))) {
                    homophone("où", "Pour le lieu : « où » (avec accent).");
                }
                // --- là / la, ça / sa ---
                // « J'ai mis là lessive à tourner » → la.
                if (lower === "là" && line[token.end] !== "-" && prev && has(prev, /:Q/) && next && !ALL_DETS.has(next.lower) && noun(next, "s") && morph(next).some((m) => /:N[^/]*:f/.test(m)) && tokens[i + 2] && !tokens[i + 2].punct && !has(next, /:W/)) {
                    homophone("la", "« là » indique un lieu ; l'article, c'est « la ».");
                }
                // « Il a oublié ça carte de cantine » → sa.
                if (lower === "ça" && prev && (has(prev, /:Q/) || (PREPOSITIONS.has(prev.lower) && prev.lower !== "comme")) && next && !AFTER_CA.has(next.lower) && noun(next, "s") && morph(next).some((m) => /:N[^/]*:f/.test(m))
                    && !["rue", "place", "avenue", "route", "porte", "fois"].includes(next.lower) && tokens[i + 2] && (tokens[i + 2].punct || ["de", "du", "des", "d'", "à", "au", "qui", "que", "est", "était", "et"].includes(text(i + 2)))) {
                    homophone("sa", "Devant un nom : le possessif « sa ». « ça » = cela.");
                }
                // « Ses derniers temps » → Ces.
                if (lower === "ses" && nextIs("derniers", "dernières") && (text(i + 2) === "temps" || ((i === 0 || prev.punct) && ["jours", "mois", "semaines", "années"].includes(text(i + 2)) && tokens[i + 3]?.text === ","))) {
                    homophone("ces", "« ces derniers temps » : le démonstratif.");
                }
                // « Les voisins ton vu sortir » → t'ont ; « mes parents mon dit » → m'ont.
                if (["ton", "mon"].includes(lower) && prev && ((noun(prev, "p") && !noun(prev, "s") && !ALL_DETS.has(prev.lower)) || ["ils", "elles"].includes(prev.lower)) && !PREPOSITIONS.has(prev.lower) && next && ["vu", "vus", "vue", "dit", "fait", "pris", "mis", "eu", "donné", "demandé", "appelé", "envoyé", "répondu", "écrit", "laissé", "offert", "proposé", "permis", "promis", "raconté", "expliqué", "aidé", "invité", "prévenu", "trouvé", "reconnu", "conseillé", "prêté", "rendu"].includes(next.lower)) {
                    homophone(lower === "ton" ? "t'ont" : "m'ont", "Pronom + verbe avoir : « t'ont », « m'ont ».");
                }
                // « Il ne boit n'y café ni thé » → ni.
                if (lower === "n'" && next?.lower === "y" && tokens[i + 2] && !tokens[i + 2].punct && !has(tokens[i + 2], /:V/) && tokens.slice(i + 3, i + 9).some((t) => t.lower === "ni")) {
                    span(next, "ni", "« ni… ni… » : la conjonction, en un mot.");
                }
                // « si-joint », « si joint » → ci-joint.
                if (/^si-(?:joint|jointe|joints|jointes|dessous|dessus|après|contre|inclus|incluse|annexé|annexée)$/.test(lower)) {
                    homophone(`ci${lower.slice(2)}`, "« ci-joint », « ci-dessous » : avec « ci ».");
                } else if (lower === "si" && next && ["joint", "jointe", "joints", "jointes"].includes(next.lower) && (prev ? !["et", "ou", "mais"].includes(prev.lower) : true)) {
                    span(next, `ci-${next.lower}`, "« ci-joint » : avec « ci » et un trait d'union.");
                }
                // « Ça sans le brûlé » → sent ; « je sans que » → sens.
                if (lower === "sans" && prev) {
                    if (["je", "tu"].includes(prev.lower)) {
                        homophone("sens", "Verbe sentir : « je sens », « tu sens ».");
                    } else if (["ça", "cela"].includes(prev.lower) && (i === 1 || tokens[i - 2].punct) && nextIs("le", "la", "l'", "bon", "mauvais", "fort", "très") && tokens[i + 2] && !has(tokens[i + 2], /:Y/) && !["moindre", "aucun", "aucune"].includes(text(i + 2))) {
                        homophone("sent", "Verbe sentir : « ça sent ».");
                    }
                }
                // « Je viens dans parler », « il a l'air dans savoir plus » → d'en ; « une dans de sagesse » → dent.
                if (lower === "dans" && next && has(next, /:Y/) && (!has(next, /:N/) || prevIn(1, "viens", "vient", "venons", "venez", "viennent", "venait", "venais", "envie", "besoin", "air", "peur", "plaisir", "chance", "raison", "intention", "question", "train", "capable", "capables", "content", "contente", "heureux", "heureuse", "fier", "fière", "temps", "moyen", "possible", "impossible", "obligé", "obligée", "afin", "avant", "lieu"))) {
                    homophone("d'en", "« d'en » (de + en) devant un infinitif : « je viens d'en parler ».");
                } else if (lower === "dans" && (prevIn(1, "ma", "ta", "sa", "cette", "chaque") || (prevIn(1, "une", "la") && !prevIn(2, "l'") && (afterPunct || nextIs("de", "d'", "du", "qui", "cassée", "cariée", "creuse"))))) {
                    homophone("dent", "Le nom : « une dent ».");
                }
                // « Tu sais qu'elle ligne de bus… » → quelle.
                if (lower === "qu'" && next && ["elle", "elles"].includes(next.lower) && tokens[i + 2]) {
                    const plural = next.lower === "elles";
                    const QUELLE_NOUNS = ["heure", "ligne", "rue", "route", "salle", "couleur", "ville", "page", "année", "raison", "façon", "manière", "question", "réponse", "solution", "méthode", "option", "version", "personne", "école", "station", "chance", "surprise", "horreur", "idée", "histoire", "journée", "soirée", "semaine", "chanson", "émission", "série", "langue", "matière", "épreuve", "pièce", "direction", "différence", "quantité", "température", "durée", "fréquence", "catégorie", "étape", "boutique", "pharmacie", "banque"];
                    const word = text(i + 2);
                    if (QUELLE_NOUNS.includes(plural ? word.replace(/s$/, "") : word) && (!plural || /s$/.test(word))) {
                        span(next, plural ? "quelles" : "quelle", "Devant un nom : « quelle » en un mot. « qu'elle » = que + elle (sujet d'un verbe).");
                    }
                }
                // « quelques chose », « quelques part » → quelque.
                if (lower === "quelques" && nextIs("chose", "part")) {
                    homophone("quelque", "« quelque chose », « quelque part » : au singulier.");
                }
                // « Je prendrais plus tôt un thé qu'un café », « c'est plus tôt sympa » → plutôt.
                if (lower === "plus" && next?.lower === "tôt" && tokens[i + 2] && ((ALL_DETS.has(text(i + 2)) && tokens.slice(i + 3, i + 9).some((t) => ["que", "qu'"].includes(t.lower)))
                    || (BE_FORMS.has(text(i - 1)) && has(tokens[i + 2], /:A/) && !has(tokens[i + 2], /:[NW]/) && !["que", "qu'"].includes(text(i + 2))))) {
                    span(next, "plutôt", "« plutôt » = de préférence, assez ; « plus tôt » = avant.");
                }
                // « un près sur vingt ans » → prêt.
                if (lower === "près" && prevIn(1, "un", "le", "mon", "ton", "son", "ce", "notre", "votre", "leur") && !prevIn(2, "l'")) {
                    const meadow = around(/vache|paiss|brout|herbe|mouton|fleuri|faucher|clôture/);
                    homophone(meadow ? "pré" : "prêt", meadow ? "La prairie : « un pré »." : "Le nom : « un prêt » (un emprunt).");
                }
                // « Elle a mangé tous le gâteau » → tout ; « J'ai tous compris » → tout.
                if (lower === "tous" && next && ((["le", "l'", "ce", "mon", "ton", "son"].includes(next.lower) && tokens[i + 2] && noun(tokens[i + 2], "s") && has(tokens[i + 2], /:N/) && prev && ((has(prev, /:Q/) && !AVOIR_FORMS.has(prev.lower) && !BE_FORMS.has(prev.lower)) || ["pour", "avec", "dans", "sur", "pendant", "malgré", "durant"].includes(prev.lower)))
                    || (has(next, /:Q/) && prevIn(1, "ai", "as", "a", "avais", "avait", "aurai", "auras", "aura") && prevIn(2, "j'", "je", "tu", "il", "elle", "ça")))) {
                    homophone("tout", "Au singulier : « tout » (tout le gâteau, j'ai tout compris).");
                }
                // « pas davantage particulier » → d'avantage.
                if (lower === "davantage" && prevIn(1, "pas", "aucun", "plus") && nextIs("particulier", "fiscal", "financier", "réel", "majeur", "décisif", "concurrentiel", "évident", "notable", "significatif", "net", "certain", "compétitif", "substantiel", "économique", "social", "supplémentaire", "réels", "fiscaux", "financiers")) {
                    homophone("d'avantage", "Le nom « avantage » : « pas d'avantage fiscal ». « davantage » = plus.");
                }
                // --- parce que / par ce que ---
                const AFFECT = ["surpris", "surprise", "surprises", "étonné", "étonnée", "étonnés", "choqué", "choquée", "choqués", "impressionné", "impressionnée", "impressionner", "déçu", "déçue", "déçus", "touché", "touchée", "ému", "émue", "bouleversé", "bouleversée", "intrigué", "intriguée", "séduit", "séduite", "attiré", "attirée", "frappé", "frappée", "convaincu", "convaincue", "rassuré", "rassurée", "effrayé", "effrayée", "fasciné", "fascinée", "intéressé", "intéressée", "influencé", "influencée", "marqué", "marquée", "commencer", "commence", "commencé", "finir", "fini", "finit", "terminer", "juger", "jugé"];
                if (lower === "par" && next?.lower === "ce" && tokens[i + 2] && ["que", "qu'"].includes(text(i + 2)) && prev && !prev.punct && !AFFECT.includes(prev.lower)) {
                    if ((text(i + 3) === "il" && text(i + 4) === "y" && ["a", "avait", "aura", "aurait", "eut"].includes(text(i + 5))) || prevIn(2, "chez") || prevIn(1, "ici", "là", "là-bas", "dehors", "aujourd'hui", "hier", "demain", "tard", "tôt")) {
                        add(token, next.end, keepCase(token.text, "parce"), "Pour la cause : « parce que » en deux mots.", "homophone_courant");
                    }
                }
                if (lower === "parce" && next && ["que", "qu'"].includes(next.lower) && prev && AFFECT.includes(prev.lower)) {
                    let k = i + 2;
                    while (tokens[k] && !tokens[k].punct) {
                        k++;
                    }
                    const last = tokens[k - 1];
                    const SAY = ["dis", "dit", "dites", "disent", "racontes", "raconte", "racontent", "racontez", "fais", "fait", "font", "faites", "vois", "voit", "voyez", "entends", "entend", "penses", "pense", "pensent", "écris", "écrit", "lis", "lit", "montres", "montre", "proposes", "propose", "découvres", "découvre", "apprends", "apprend", "annonces", "annonce", "expliques", "explique"];
                    const inverted = tokens[i + 2] && SAY.includes(text(i + 2));
                    if (inverted || (last && k - 1 > i + 1 && SAY.includes(last.lower))) {
                        homophone("par ce", "« par ce que » = par la chose que (surpris par ce que tu dis).");
                    }
                }
                // « Quoi qu'il soit fatigué » → Quoiqu' ; « quoi que un peu bruyant » → quoique.
                if (lower === "quoi" && next && ["que", "qu'"].includes(next.lower)) {
                    if (text(i + 2) !== "ce" && ["soit", "sois", "soient", "soyons", "soyez", "fût"].includes(text(i + 3)) && tokens[i + 4] && has(tokens[i + 4], /:[AQ]/) && !["arrivé", "devenu", "advenu", "passé", "survenu", "resté", "dit", "fait", "décidé", "prévu"].includes(text(i + 4))) {
                        span(next, next.lower === "qu'" ? "quoiqu'" : "quoique", "« quoique » (= bien que) en un mot ; « quoi que » = quelle que soit la chose que.");
                    } else if (next.lower === "que" && ["un", "peu", "très", "assez", "trop", "plutôt", "parfois", "souvent", "moins", "plus", "fort", "légèrement"].includes(text(i + 2))) {
                        span(next, "quoique", "« quoique » (= bien que) en un mot.");
                    }
                }
                // « des semaines, voir des mois » → voire.
                if (lower === "voir" && prev?.text === "," && tokens[i - 2] && next && !has(tokens[i - 2], /:Y/) && !has(tokens[i - 2], /:M/)
                    && ((text(i - 3) === next.lower && ALL_DETS.has(next.lower)) || (has(tokens[i - 2], /:A/) && has(next, /:A/) && !has(next, /:N/)) || (/^\d|^(?:deux|trois|quatre|cinq|six|sept|huit|neuf|dix|vingt|trente|cent|mille)$/.test(text(i - 2)) && /^\d|^(?:deux|trois|quatre|cinq|six|sept|huit|neuf|dix|vingt|trente|cent|mille)$/.test(next.lower)))) {
                    homophone("voire", "« voire » (= et même) prend un e.");
                }
                // « une chaîne en hors » → or.
                if (lower === "hors" && prevIn(1, "en") && (afterPunct || nextIs("qui", "et", "ou", "massif", "blanc", "jaune", "rose", "pur"))) {
                    homophone("or", "Le métal : « en or ».");
                }
                // « Elle n'est pas sur de pouvoir venir » → sûre (accord avec le sujet).
                if (lower === "sur" && prevIn(1, "pas", "plus", "très", "bien", "si", "tellement", "vraiment", "trop") && nextIs("de", "d'") && tokens[i + 2] && has(tokens[i + 2], /:Y/) && tokens.slice(Math.max(0, i - 4), i).some((t) => BE_FORMS.has(t.lower))) {
                    const subject = tokens.slice(0, i).reverse().find((t) => ["je", "j'", "tu", "il", "elle", "on", "nous", "vous", "ils", "elles"].includes(t.lower));
                    homophone({ elle: "sûre", elles: "sûres", ils: "sûrs", nous: "sûrs" }[subject?.lower] ?? "sûr", "« sûr » (certain) prend un accent et s'accorde.");
                }
                // « le mûr du couloir » → mur ; « le fruit est bien mur » → mûr.
                if (lower === "mûr" && prevIn(1, "le", "un", "ce", "du", "au", "mon", "ton", "son", "chaque") && (afterPunct || nextIs("du", "de", "d'", "des", "en", "qui", "est", "était", "a", "et"))) {
                    homophone("mur", "Le nom : « un mur ». « mûr » = arrivé à maturité.");
                }
                if (lower === "mur" && (BE_FORMS.has(text(i - 1)) || (prevIn(1, "bien", "très", "trop", "assez", "pas", "plus", "encore", "presque") && BE_FORMS.has(text(i - 2)))) && (afterPunct || nextIs("et", "pour", "mais"))) {
                    homophone("mûr", "L'adjectif : « mûr » (arrivé à maturité).");
                }
                // « une tache précise à accomplir » → tâche ; « une tâche de vin » → tache.
                if (/^taches?$/.test(lower) && (nextIs("précise", "précises", "difficile", "difficiles", "ardue", "ingrate", "ingrates", "ménagère", "ménagères", "quotidienne", "quotidiennes", "administrative", "administratives", "répétitive", "répétitives", "prioritaire", "urgente", "planifiée", "planifiées")
                    || prevIn(2, "accomplir", "effectuer", "confier", "confié", "assigner", "assigné", "répartir", "déléguer", "terminer", "attribuer", "accompli", "effectué") || (prevIn(1, "de", "des") && prevIn(2, "liste", "gestionnaire", "planificateur", "barre", "répartition")) || around(/\b(?:accompli\p{L}*|effectu\p{L}*|confi\p{L}*|assign\p{L}*|déléguer|répart\p{L}*) /u) && !around(/vin|sang|café|graisse|encre|peinture|huile|nappe|chemise|tapis|lessive|détach/)) && !around(/effac|nettoy|enlev|frott|lav|détach|partir|indélébile/)) {
                    homophone(lower.replace("tache", "tâche"), "Le travail à faire : « une tâche ». « une tache » = une salissure.");
                }
                if (/^tâches?$/.test(lower) && ((nextDe && ["vin", "sang", "café", "graisse", "encre", "rousseur", "peinture", "huile", "naissance", "boue", "sauce", "rouille", "moisissure", "gras", "sueur"].includes(text(i + 2))) || (nextIs("sur") && around(/nappe|chemise|pantalon|tapis|canapé|robe|veste|mur|plafond|moquette|vêtement|tissu/)))) {
                    homophone(lower.replace("tâche", "tache"), "La salissure : « une tache ». « une tâche » = un travail.");
                }
                // « à côte de moi » → côté ; « il s'est fêlé une cote » → côte.
                if (lower === "côte" && ((prevIn(1, "à") && nextDe) || (prevIn(1, "de") && prevIn(2, "mis", "mise", "mettre", "met", "mets", "laisser", "laissé", "laisse")) || (prevIn(1, "autre") && prevIn(2, "l'")) || (prevIn(1, "du", "au", "le", "un", "ce", "chaque") && (nextDe || nextIs("droit", "gauche", "positif", "négatif", "pratique", "obscur"))))) {
                    homophone("côté", "« à côté de », « de côté » : avec un é.");
                }
                if (lower === "côtes" && prevIn(1, "mes", "tes", "ses", "nos", "vos", "leurs") && prevIn(2, "à")) {
                    homophone("côtés", "« à ses côtés » : avec un é.");
                }
                if (/^cotes?$/.test(lower) && (around(/fêl|cass|fractur|bris|froiss|thorax|radio|poumon/) || (nextDe && ["bœuf", "boeuf", "porc", "agneau", "veau", "azur", "ivoire", "or", "nacre", "opale"].includes(text(i + 2))) || nextIs("atlantique", "bretonne", "normande", "basque", "ouest", "est", "méditerranéenne", "sauvage"))) {
                    homophone(lower.replace("cote", "côte"), "L'os ou le rivage : « une côte ».");
                }
                // « Cette pièce peut-être remplacée » → peut être ; « il est peut être parti » → peut-être.
                if (lower === "peut-être" && prev && next && !BE_FORMS.has(prev.lower) && !AVOIR_FORMS.has(prev.lower) && ((noun(prev, "s") && has(prev, /:N/) && !has(prev, /:V/) && has(next, /:Q/) && !ALL_DETS.has(prev.lower)) || (["il", "elle", "on", "ça", "cela"].includes(prev.lower) && has(next, /:[AQ]/) && !has(next, /:W/))) && !tokens.slice(i + 1, i + 4).some((t) => BE_FORMS.has(t.lower) || AVOIR_FORMS.has(t.lower))) {
                    homophone("peut être", "Verbe pouvoir + être : « peut être » (sans trait d'union). « peut-être » = probablement.");
                }
                if (lower === "peut" && next?.lower === "être" && ((prev && (BE_FORMS.has(prev.lower) || AVOIR_FORMS.has(prev.lower)) && !(/^\p{Lu}$/u.test(prev.text) && i > 1)) || ((i === 0 || prev.punct) && ["que", "qu'"].includes(text(i + 2))))) {
                    span(next, "peut-être", "L'adverbe (= probablement) : « peut-être », avec un trait d'union.");
                }
                // « À bien tôt » → bientôt ; « arrivé bientôt ce matin » → bien tôt.
                if (lower === "bien" && next?.lower === "tôt" && prevIn(1, "à") && (i === 1 || tokens[i - 2].punct)) {
                    span(next, "bientôt", "« à bientôt » : en un mot.");
                }
                if (lower === "bientôt" && prevIn(1, "arrivé", "arrivée", "arrivés", "arrivées", "levé", "levée", "levés", "levées", "debout", "réveillé", "réveillée", "venu", "venue", "parti", "partie", "rentré", "rentrée", "couché", "couchée") && (nextIs("ce", "pour", "aujourd'hui", "hier") || afterPunct) && tokens.slice(Math.max(0, i - 4), i).some((t) => ["es", "est", "êtes", "suis", "sommes", "sont", "étais", "était"].includes(t.lower))) {
                    homophone("bien tôt", "« bien tôt » = très tôt ; « bientôt » = dans peu de temps.");
                }
                // « levé aussitôt que ce matin », « tombe aussitôt dans la saison » → aussi tôt.
                if (lower === "aussitôt" && ((nextIs("que", "qu'") && (["ce", "hier", "prévu", "moi", "toi", "lui", "eux"].includes(text(i + 2)) || (text(i + 2) === "d'" && text(i + 3) === "habitude"))) || (nextIs("dans") && ["saison", "année", "journée", "matinée", "soirée", "mois"].includes(text(i + 3))))) {
                    homophone("aussi tôt", "« aussi tôt » (comparaison : aussi tôt que) ; « aussitôt » = immédiatement.");
                }
                // « Aussi tôt rentrée, elle… », « prévenez-moi aussi tôt que le colis sera expédié » → aussitôt.
                if (lower === "aussi" && next?.lower === "tôt" && tokens[i + 2]) {
                    let k = i + 3;
                    while (tokens[k] && !tokens[k].punct) {
                        k++;
                    }
                    if (((i === 0 || prev.punct) && has(tokens[i + 2], /:Q/)) || (["que", "qu'"].includes(text(i + 2)) && tokens.slice(i + 3, k).some((t) => has(t, /:If/) && !has(t, /:N/)))) {
                        span(next, "aussitôt", "« aussitôt » (= dès que, immédiatement) en un mot.");
                    }
                }
                // « S'est ton tour » → C'est.
                if (lower === "s'" && next?.lower === "est" && (i === 0 || prev.punct) && ["ton", "mon", "son", "ta", "ma", "sa", "tes", "mes", "notre", "votre", "leur", "un", "une", "à", "pour", "moi", "toi", "lui", "eux", "ça", "dommage", "pourquoi", "parce", "qui", "quoi", "vrai", "génial", "super", "normal"].includes(text(i + 2))) {
                    add(token, token.end, keepCase(token.text, "c'"), "« c'est » (cela est) ; « s'est » va avec un verbe pronominal (il s'est levé).", "homophone_courant");
                }
                // « cette foi, pas d'excuse », « trois foi », « chaque foi » → fois.
                if (lower === "foi" && (prevIn(1, "deux", "trois", "quatre", "cinq", "six", "dix", "cent", "mille", "chaque", "plusieurs", "quelques", "combien", "première", "dernière", "prochaine", "énième", "des", "maintes", "parfois")
                    || (prevIn(1, "une") && nextIs("que", "qu'", "par", "de", "encore", "sur", "pour", "là", "arrivé", "arrivée", "rentré", "rentrée", "terminé", "fini")) || (prevIn(1, "cette") && !PREPOSITIONS.has(text(i - 2)) && (next?.text === "," || nextIs("encore", "ci"))))) {
                    homophone("fois", "« une fois », « cette fois » : avec un s. « la foi » = la croyance.");
                }
                // « Ne temps fais pas » → t'en.
                if (lower === "temps" && prevIn(1, "ne", "n'") && nextIs("fais", "occupe", "veux", "prie", "va", "vas", "soucie", "mêle", "moque")) {
                    homophone("t'en", "« ne t'en fais pas » : te + en.");
                }
                // « Que fond les enfants ? » → font.
                if (lower === "fond" && prevIn(1, "que", "qu'") && (i === 1 || tokens[i - 2].punct) && next && ["les", "tes", "mes", "ses", "nos", "vos", "leurs", "ces", "ils", "elles"].includes(next.lower)) {
                    homophone("font", "Verbe faire : « que font… ».");
                }
                // --- Homophones de sens : la tournure nomme le mot ---
                // « Mon équipe père tous ses matchs » → perd ; « jeune fille au père » → pair.
                if (lower === "père" && prev && has(prev, /:N/) && !has(prev, /:[MA]/) && !ALL_DETS.has(prev.lower) && ALL_DETS.has(text(i - 2)) && !["grand", "beau", "petit", "saint", "bon", "cher", "pauvre", "vieux", "jeune", "notre", "votre", "leur"].includes(prev.lower) && nextIs("tous", "toutes", "son", "sa", "ses", "le", "la", "les", "du", "un", "une", "souvent", "toujours", "jamais", "encore", "patience", "espoir", "connaissance", "pied", "courage", "confiance", "trop", "beaucoup")) {
                    homophone("perd", "Verbe perdre : « perd ».");
                } else if (lower === "père" && prevIn(1, "au") && ((prevIn(2, "fille", "filles", "garçon") && prevIn(3, "jeune", "jeunes")) || prevIn(2, "séjour", "travail", "travailler", "travaille", "partie", "parti", "placement"))) {
                    homophone("pair", "« au pair » (logé et nourri contre un service).");
                }
                // « Elle cour dix kilomètres » → court.
                if (lower === "cour" && prev && ["il", "elle", "on", "qui", "je", "tu"].includes(prev.lower)) {
                    homophone(["je", "tu"].includes(prev.lower) ? "cours" : "court", "Verbe courir : « je cours », « elle court ».");
                }
                // « la court intérieure » → cour.
                if (lower === "court" && prevIn(1, "la", "une", "cette", "sa", "leur", "notre") && (afterPunct || nextIs("intérieure", "pavée", "carrée", "arrière", "de", "d'", "du", "des"))) {
                    homophone("cour", "Le nom : « la cour ».");
                }
                // « au compte de Toulouse » (château, duc…) → comte.
                if (lower === "compte" && prevIn(1, "le", "au", "du") && nextIs("de", "d'") && tokens[i + 2] && /^\p{Lu}/u.test(tokens[i + 2].text) && around(/château|duc\b|duchesse|roi\b|reine|comtesse|seigneur|baron|marquis|noble|vassal|chevalier|fief|appartenai/)) {
                    homophone("comte", "Le titre de noblesse : « le comte ».");
                }
                // « faire le poing sur », « mettre au poing », « poing de vue » → point ; « coup de point », « lever le point » → poing.
                if (lower === "poing" && ((prevIn(1, "le") && /^(?:fai|fer|fais|fait|font)/.test(text(i - 2)) && (afterPunct || nextIs("sur", "avec", "ensemble", "lundi", "demain"))) || (prevIn(1, "au") && /^(?:mettre|mis|mise|met|mets|mettons|mettez|mettent|mise)$/.test(text(i - 2))) || (nextDe && ["vue", "départ", "rencontre", "vente", "repère", "chute", "suspension", "côté", "contrôle", "passage", "non-retour"].includes(text(i + 2))) || (prevIn(1, "à") && prevIn(2, "cuit", "cuite", "arrive", "arrivé", "tombe", "tombé", "nommé")))) {
                    homophone("point", "« faire le point », « mettre au point », « point de vue » : avec un t.");
                }
                if (/^points?$/.test(lower) && ((prevIn(1, "de") && prevIn(2, "coup", "coups")) || (prevIn(1, "le", "les", "son", "ses", "un") && /^(?:serr|lev|lèv|brand|ferm)/.test(text(i - 2))))) {
                    homophone(lower.replace("point", "poing"), "La main fermée : « le poing ».");
                }
                // « pomme de pain », « un grand pain au fond du jardin » → pin ; « du pin à la boulangerie » → pain.
                if (lower === "pain" && ((prevIn(1, "de") && prevIn(2, "pomme", "pommes", "aiguilles", "bois", "forêt", "écorce", "pignons", "résine")) || nextIs("parasol", "maritime", "sylvestre") || (prevIn(1, "grand", "vieux", "haut", "immense") && around(/jardin|forêt|tempête|couché|abattu|déracin|planté|branche|tronc|ombre/)))) {
                    homophone("pin", "L'arbre : « un pin ».");
                }
                if (lower === "pin" && (nextIs("quotidien", "complet", "perdu", "grillé", "frais", "rassis", "bio", "azyme") || (nextDe && ["mie", "épices", "campagne", "seigle"].includes(text(i + 2))) || (nextIs("au", "aux") && ["chocolat", "raisins", "lait", "noix", "céréales"].includes(text(i + 2))) || (prevIn(1, "du", "le", "un") && around(/boulanger|baguette|beurre|tartine|petit-déjeuner|fromage|confiture|sandwich|croissant|miettes/)))) {
                    homophone("pain", "L'aliment : « le pain ».");
                }
                // « Le champ des oiseaux » → chant ; « les vaches sont sorties du chant », « chant de blé » → champ.
                if (lower === "champ" && nextDe && ["oiseaux", "oiseau", "coq", "rossignol", "merle", "cigales", "grillons", "sirènes", "baleines", "cygne", "supporters", "partisans", "noël"].includes(text(i + 2))) {
                    homophone("chant", "Ce qu'on chante : « le chant ».");
                }
                if (lower === "chant" && ((nextDe && ["blé", "maïs", "bataille", "tir", "vision", "mines", "courses", "colza", "tournesols", "lavande", "pommes", "foire", "vigne", "vignes", "ruines", "action", "application", "recherche"].includes(text(i + 2))) || (prevIn(1, "du", "le", "un", "au", "ce") && around(/vaches?|moutons?|tracteur|labour|agricult|paysan|récolte|semer|cultiv|clôture|fermier/)))) {
                    homophone("champ", "Le terrain : « un champ ».");
                }
                // « mal au coup », « autour du coup » → cou ; « le coup des travaux » → coût.
                if (lower === "coup" && ((prevIn(1, "au") && prevIn(2, "mal", "sauter", "saute", "sauté", "jusqu'", "pendu", "pendue", "mordu", "mordue")) || (prevIn(1, "du") && prevIn(2, "autour")) || (prevIn(1, "le") && /^(?:tord|tordre|tordu)/.test(text(i - 2))))) {
                    homophone("cou", "La partie du corps : « le cou ».");
                } else if (lower === "coup" && prevIn(1, "le", "un", "ce", "du", "au", "son", "leur") && nextDe && ["travaux", "réparations", "réparation", "projet", "opération", "loyer", "énergie", "matériaux", "livraison", "formation", "assurance", "crédit", "essence", "électricité", "carburant", "chantier", "rénovation", "construction", "entretien", "stockage", "licence", "abonnement", "main-d'œuvre", "voyage", "billets", "billet", "logement", "études"].includes(text(i + 2) === "la" || text(i + 2) === "l'" ? text(i + 3) : text(i + 2))) {
                    homophone("coût", "Le prix : « le coût ».");
                }
                // « des dates et des noix dans le tajine » → dattes.
                if (lower === "dates" && around(/noix|amandes|figues|tajine|fruits secs|palmier|dénoyaut|farci|couscous|pruneaux|abricots secs/)) {
                    homophone("dattes", "Le fruit : « des dattes ».");
                }
                // « aux pots sensibles » → peaux ; « un peau de confiture » → pot.
                if (/^pots?$/.test(lower) && nextIs("sensible", "sensibles", "sèche", "sèches", "grasse", "grasses", "mixte", "mixtes", "morte", "mortes", "mate", "claire", "claires", "foncée", "réactive", "réactives", "mature", "matures", "douce")) {
                    homophone(lower === "pots" ? "peaux" : "peau", "L'épiderme : « la peau ».");
                }
                if (lower === "peau" && prevIn(1, "le", "un", "ce", "du", "au", "petit", "gros") && nextDe && ["confiture", "fleurs", "peinture", "yaourt", "miel", "colle", "départ", "vin", "basilic", "moutarde", "chambre", "crème", "terre", "glace", "cornichons", "nutella", "persil", "menthe"].includes(text(i + 2))) {
                    homophone("pot", "Le récipient : « un pot ».");
                }
                // « Le colle de ta chemise » → col.
                if (lower === "colle" && prevIn(1, "le", "un", "ce", "du", "au", "son", "mon", "ton") && (nextDe || nextIs("roulé", "blanc", "bleu", "ouvert", "mao", "en"))) {
                    homophone("col", "« le col » (d'une chemise, d'une montagne).");
                }
                // « le porc du casque », « au porc prendre le ferry » → port ; « rôti de port » → porc.
                if (lower === "porc" && ((nextDe && ["casque", "masque", "ceinture", "voile", "gants", "lunettes", "arme", "armes", "uniforme", "badge", "charges", "plaisance", "pêche", "commerce"].includes(text(i + 2))) || (prevIn(1, "au", "du", "le") && around(/ferry|bateau|navire|quai|pêcheurs|voilier|embarqu|marins?\b|cargo|plaisance|digue|croisière|amarr/)))) {
                    homophone("port", "« le port » (des bateaux) ; « le port du casque ».");
                }
                if (lower === "port" && prevIn(1, "de") && prevIn(2, "viande", "côte", "côtes", "rôti", "filet", "échine", "travers", "saucisse", "saucisses", "sauté", "pied", "pieds", "graisse")) {
                    homophone("porc", "L'animal : « le porc ».");
                }
                // « j'ai pris du pois » → poids ; « petits poids », « poids chiches » → pois.
                if (lower === "pois" && ((prevIn(1, "du") && prevIn(2, "pris", "prendre", "prend", "prends", "perdu", "perdre", "perd", "perds")) || (prevIn(1, "de") && prevIn(2, "prise", "perte", "surcharge", "excès", "gain", "problème", "problèmes", "kilos")) || nextIs("lourd", "lourds", "plume", "idéal"))) {
                    homophone("poids", "Ce que pèse quelque chose : « le poids ».");
                }
                if (lower === "poids" && (prevIn(1, "petits", "à") && !nextIs("lourd", "lourds") && (prevIn(1, "petits") || prevIn(2, "robe", "chemise", "jupe", "tissu", "cravate", "foulard")) || nextIs("chiches", "chiche", "cassés", "gourmands"))) {
                    homophone("pois", "Le légume ou le motif : « des pois ».");
                }
                // « planté la tante au bord du lac » → tente ; « ma tente nous invite » → tante.
                if (lower === "tante" && prevIn(1, "la", "une", "notre", "ma", "sa", "ta", "cette", "leur") && (/^(?:plant|mont|démont|pli|install|dress)/.test(text(i - 2)) || (prevIn(2, "sous") && around(/dorm|camp|nuit|pluie|bivouac/)))) {
                    homophone("tente", "L'abri de camping : « une tente ».");
                }
                if (lower === "tente" && prevIn(1, "ma", "ta", "sa", "notre", "votre", "leur") && nextIs("nous", "vous", "m'", "me", "t'", "te", "lui", "habite", "vit", "travaille", "tient", "invite", "adore", "dit", "viendra", "vient", "arrive", "s'", "cuisine", "prépare", "téléphone", "raconte") && !around(/camp|plant|install|mont|sardine|piquet|dorm|bivouac/)) {
                    homophone("tante", "La sœur du père ou de la mère : « une tante ».");
                }
                // « la rêne des abeilles » → reine ; « tient les reines de l'entreprise » → rênes ; « traîneau tiré par des reines » → rennes.
                if (/^r[êe]nes?$/.test(lower) && lower !== "rennes" && nextDe && ["abeilles", "angleterre", "neiges", "soirée", "bal", "fourmis", "cœur", "coeur", "pique", "france", "beauté", "nuit"].includes(text(i + 2))) {
                    homophone(/s$/.test(lower) ? "reines" : "reine", "La souveraine : « la reine ».");
                }
                if (lower === "reines" && prevIn(1, "les") && /^(?:tien|tenir|tenai|prend|prendre|pris|reprend|reprendre|repris|lâch|gard)/.test(text(i - 2))) {
                    homophone("rênes", "« tenir les rênes » (diriger).");
                } else if (["reines", "rênes"].includes(lower) && around(/traîneau|laponie|père noël|toundra|tiré par|troupeau de|élevage de/)) {
                    homophone("rennes", "L'animal du Grand Nord : « un renne ».");
                }
                // « une canne et ses canetons » → cane.
                if (/^cannes?$/.test(lower) && around(/canetons?|canards?|\bmare\b|étang|pond|couv|basse-cour/)) {
                    homophone(lower.replace("canne", "cane"), "La femelle du canard : « une cane ».");
                }
                // « cette grammes de sel » → sept.
                if (lower === "cette" && nextIs("grammes", "kilos", "litres", "mètres", "minutes", "heures", "jours", "ans", "euros", "personnes", "semaines", "années", "kilomètres", "centimètres", "degrés", "cuillères")) {
                    homophone("sept", "Le nombre : « sept ».");
                }
                // « le mètre-nageur », « le mètre d'hôtel » → maître ; « un maître de tissu » → mètre.
                if (/^mètres?-nageurs?$/.test(lower)) {
                    homophone(lower.replace(/^mètre/, "maître"), "« maître-nageur ».");
                }
                if (lower === "mètre" && ((nextIs("d'") && ["hôtel", "œuvre", "oeuvre", "école", "armes", "ouvrage"].includes(text(i + 2))) || nextIs("chanteur", "chien", "mot", "nageur") || (nextDe && ["conférences", "maison", "cérémonie", "stage", "jeu", "monde"].includes(text(i + 2))))) {
                    homophone("maître", "« maître d'hôtel », « maître-nageur » : celui qui dirige.");
                }
                if (/^maîtres?$/.test(lower) && (nextIs("carré", "carrés", "cube", "cubes", "linéaire", "linéaires", "ruban") || (prevIn(1, "un", "deux", "trois", "quatre", "cinq", "dix", "du", "au", "par", "chaque", "demi") && nextDe && ["tissu", "long", "large", "haut", "hauteur", "longueur", "largeur", "profondeur", "câble", "corde", "fil", "distance", "ruban", "diamètre", "neige", "eau", "terre", "moquette"].includes(text(i + 2))))) {
                    homophone(lower.replace("maître", "mètre"), "L'unité de longueur : « un mètre ».");
                }
                // « pleines de bout » → boue ; « à boue de souffle », « au boue de » → bout.
                if (lower === "bout" && ((prevIn(1, "de") && prevIn(2, "pleines", "pleine", "plein", "pleins", "couvert", "couverte", "couverts", "couvertes", "taches", "tache", "traces", "trace", "bain", "bains", "coulée", "coulées", "maculé", "crotté")) || (prevIn(1, "la") && !nextDe))) {
                    homophone("boue", "La terre mouillée : « la boue ».");
                }
                if (lower === "boue" && ((prevIn(1, "à") && nextDe) || (prevIn(1, "au", "du", "le", "un", "ce", "chaque", "bon", "petit") && (nextDe || afterPunct)))) {
                    homophone("bout", "L'extrémité : « le bout », « à bout de souffle ».");
                }
                // « le niveau de l'haut » → l'eau ; « tout en eau du placard » → haut.
                if (lower === "haut" && prev?.lower === "l'" && around(/niveau|verre|boire|bouteille|goutte|robinet|nag|rivière|pluie|chaude|froide|bouill|litre|potable|arros|inond|crue|fuite/) && !currentResults.some((r) => r.start < token.end && prev.start < r.end)) {
                    push(prev, token.end, keepCase(prev.text, "l'eau"), "« l'eau » ; « haut » se dit « le haut ».", "homophone_courant", "homophone");
                }
                if (lower === "eau" && prevIn(1, "en") && prevIn(2, "tout", "là", "jusqu'", "d'", "monter", "monte", "montez", "regarde", "vers") && nextIs("du", "de", "des", "d'", "à")) {
                    homophone("haut", "« en haut » (en hauteur).");
                }
                // « on manque d'aire », « en plein aire » → air ; « air de jeux » → aire ; « une nouvelle aire » → ère.
                if (lower === "aire" && ((prevIn(1, "d'") && prevIn(2, "manque", "manquer", "besoin", "courant", "courants", "bol", "bouffée", "coup", "trou", "prise", "bouteille", "chambre", "matelas", "poche", "filet", "changer", "changement")) || prevIn(1, "plein") || (prevIn(1, "l'") && nextIs("libre", "frais", "pur", "conditionné", "ambiant")))) {
                    homophone("air", "Ce qu'on respire : « l'air ».");
                } else if (lower === "aire" && ((prevIn(1, "nouvelle") && !nextDe && around(/entr\p{L}* dans|ouvr\p{L}*|début|marqu\p{L}*|commenc|inaugur/u)) || (prevIn(1, "l'") && nextIs("numérique", "glaciaire", "industrielle", "chrétienne", "moderne", "victorienne", "primaire", "secondaire", "tertiaire", "quaternaire")))) {
                    homophone("ère", "L'époque : « une ère ».");
                }
                if (lower === "air" && prevIn(1, "l'", "une", "cette") && nextDe && ["repos", "jeux", "jeu", "stationnement", "pique-nique", "service", "camping-car", "autoroute", "covoiturage", "lancement", "atterrissage", "répartition"].includes(text(i + 2))) {
                    homophone("aire", "La surface : « une aire de repos ».");
                }
                // « écopé d'une amande de 135 euros » → amende ; « amendes effilées » → amandes.
                if (/^amandes?$/.test(lower) && (around(/euros?\b|€|stationnement|police|radar|excès de vitesse|contravention|tribunal|gendarme|infraction|procès-verbal|flash|verbalis/) && !around(/poudre|tarte|gâteau|lait d|pâte|effilé|grillé|amère|croissant/))) {
                    homophone(lower.replace("amande", "amende"), "La sanction : « une amende ».");
                }
                if (/^amendes?$/.test(lower) && (nextIs("effilées", "effilée", "grillées", "grillée", "amères", "amère", "douces", "douce", "concassées", "entières", "mondées") || (prevIn(1, "d'", "aux", "en") && prevIn(2, "poudre", "lait", "pâte", "huile", "purée", "tarte", "croissant", "croissants", "crème", "beurre")))) {
                    homophone(lower.replace("amende", "amande"), "Le fruit : « une amande ».");
                }
                // « une balade irlandaise » (concert) → ballade ; « après la ballade » (promenade) → balade.
                const MUSIC = /concert|chanson|chant\p{L}*|guitare|piano|groupe|interprèt|compos|album|irlandaise|rock|mélodie|écout|poème|troubadour|refrain|couplet/u;
                const WALK = /forêt|vélo|promenade|randonn|march\p{L}* |campagne|bord d|\blac\b|plage|parc\b|dimanche|chien|à pied|en ville|montagne|sentier|moto|bateau|cheval/u;
                if (/^balades?$/.test(lower) && prevIn(1, "une", "la", "cette", "sa", "ma", "ta", "belle", "vieille", "jolie", "des", "les", "ces", "ses", "de", "d'") && around(MUSIC) && !around(WALK)) {
                    homophone(lower.replace("balade", "ballade"), "Le poème ou la chanson : « une ballade ».");
                }
                if (/^ballades?$/.test(lower) && ((around(WALK) && !around(MUSIC)) || prevIn(1, "en") || (/^(?:fai|fer|fais|fait|font)/.test(text(i - 2)) && prevIn(1, "une", "la")) || (prevIn(1, "la") && prevIn(2, "après", "pendant")))) {
                    homophone(lower.replace("ballade", "balade"), "La promenade : « une balade ».");
                }
                // « une remarque censée » → sensée.
                if (/^censée?s?$/.test(lower) && (afterPunct || (!has(next, /:Y/) && !["ne", "n'", "pas", "le", "la", "les", "l'", "me", "te", "se", "nous", "vous", "y", "en", "lui", "leur", "m'", "t'", "s'", "bien", "mieux", "toujours", "déjà", "être", "avoir", "de", "d'"].includes(next.lower)))) {
                    homophone(lower.replace("censé", "sensé"), "« sensé » = raisonnable ; « censé » (supposé) se construit avec un infinitif.");
                }
                // « pas fait express » → exprès ; « la voie exprès » → express.
                if (lower === "express" && (prevIn(1, "fait", "fais", "faire", "faites", "font", "faisait", "fera") || (prevIn(1, "pas") && prevIn(2, "fait", "fais", "faire", "faites", "font")))) {
                    homophone("exprès", "« faire exprès » (volontairement).");
                }
                if (lower === "exprès" && prevIn(1, "voie", "voies", "train", "trains", "café", "cafés", "livraison", "colis", "envoi", "pressing", "lavage", "service", "transport", "navette", "ligne", "formule", "version")) {
                    homophone("express", "« express » = rapide (voie express).");
                }
                // « souffrir le martyr » → martyre ; « dédiée à un martyre » → martyr.
                if (lower === "martyr" && prevIn(1, "le") && /^(?:souffr|souffert|endur|sub)/.test(text(i - 2))) {
                    homophone("martyre", "Le supplice : « souffrir le martyre ». « un martyr » = la personne.");
                }
                if (lower === "martyre" && ((prevIn(1, "un", "en") && prevIn(2, "à", "mort", "morte", "morts", "d'", "comme")) || (nextDe && /siècle|chrétien|révolution|résistance/.test(line.slice(token.end, token.end + 40).toLowerCase()) && prevIn(1, "un")))) {
                    homophone("martyr", "La personne : « un martyr ». « le martyre » = le supplice.");
                }
                // « ses pas raisonnaient dans le couloir » → résonnaient.
                if (/^raisonn(?:e|es|ent|ait|aient|a|èrent|er|é|era|eront)$/.test(lower) && nextIs("dans", "sous", "entre", "encore", "jusqu'", "contre", "partout", "à", "au", "sur") && tokens.slice(Math.max(0, i - 4), i).some((t) => /^(?:pas|voix|bruits?|cloches?|échos?|musique|rires?|cris?|coups?|tonnerre|sirènes?|sons?|talons|applaudissements|détonations?|notes?)$/.test(t.lower)) && !prevIn(1, "je", "tu", "nous", "vous", "ne")) {
                    homophone(lower.replace(/^raisonn/, "résonn"), "Faire du bruit : « résonner ». « raisonner » = réfléchir.");
                }
                // « point de repaire » → repère ; « repère de brigands » → repaire.
                if (/^repaires?$/.test(lower) && !nextDe && ((prevIn(1, "de") && prevIn(2, "point", "points")) || (prevIn(1, "ses", "mes", "tes", "nos", "vos", "leurs", "sans", "des") && /^(?:prend|pris|perd|perdu|retrouv|trouv|donn|manque)/.test(text(i - 2))))) {
                    homophone(lower.replace("repaire", "repère"), "La marque pour se situer : « un repère ».");
                }
                if (/^repères?$/.test(lower) && nextDe && ["brigands", "pirates", "voleurs", "bandits", "vampires", "malfrats", "loups", "contrebandiers"].includes(text(i + 2))) {
                    homophone(lower.replace("repère", "repaire"), "Le refuge de bandits ou de bêtes : « un repaire ».");
                }
                // « cession d'examens », « cession de formation » → session ; « acte de session », « session du fonds de commerce » → cession.
                if (/^cessions?$/.test(lower) && ((nextDe && ["examens", "examen", "formation", "rattrapage", "travail", "jeu", "tirs", "entraînement", "révision", "révisions", "questions", "printemps", "automne", "juin", "septembre", "été", "hiver", "cours", "tests", "test"].includes(text(i + 2))) || nextIs("parlementaire", "extraordinaire", "plénière", "ordinaire", "informatique", "utilisateur"))) {
                    homophone(lower.replace("cession", "session"), "La période (d'examens, de travail) : « une session ».");
                }
                if (/^sessions?$/.test(lower) && ((prevIn(1, "de") && prevIn(2, "acte", "actes", "contrat", "promesse", "prix")) || (nextDe && ["parts", "fonds", "bail", "créance", "créances", "droits", "actions", "terrain", "commerce", "entreprise", "brevet", "titres"].includes(text(i + 2))))) {
                    homophone(lower.replace("session", "cession"), "La vente, le transfert : « une cession ».");
                }
                // « joue au golfe », « parking du golfe » → golf ; « golf du Morbihan » → golfe.
                if (lower === "golfe" && ((prevIn(1, "au") && /^jou/.test(text(i - 2))) || (prevIn(1, "de") && prevIn(2, "terrain", "parcours", "club", "clubs", "balle", "balles", "partie", "joueur", "joueurs", "voiturette", "tournoi", "sac", "leçon", "leçons", "cours", "practice")) || (prevIn(1, "du", "le", "au") && around(/parking|practice|\bgreen\b|trous?\b|caddie|swing|birdie|club-house/)))) {
                    homophone("golf", "Le sport : « le golf ». « un golfe » = une baie.");
                }
                if (lower === "golf" && ((nextIs("du", "de", "d'") && ["lion", "mexique", "morbihan", "bengale", "gascogne", "guinée", "aden", "saint-tropez", "siam", "finlande", "naples", "tonkin"].includes(text(i + 2))) || nextIs("persique"))) {
                    homophone("golfe", "La baie : « un golfe ».");
                }
                // « la voix 4 », « la voix de bus », « voix ferrée » → voie ; « la chanteuse a perdu sa voie » → voix.
                if (lower === "voix" && (nextIs("ferrée", "rapide", "publique", "express", "lactée", "unique", "navigable", "piétonne", "cyclable", "romaine", "royale", "verte")
                    || (nextIs("de", "d'") && ["bus", "garage", "accès", "circulation", "communication", "gauche", "droite", "dépassement", "sortie", "secours", "recours", "fait", "conséquence", "disparition", "développement", "guérison", "extinction"].includes(text(i + 2)))
                    || (next && /^\d+$/.test(next.text) && around(/train|quai|gare|départ|\bpart\b|tgv|\bter\b|\brer\b/)) || (nextIs("sans") && text(i + 2) === "issue"))) {
                    homophone("voie", "Le chemin, la piste : « une voie ».");
                }
                if (lower === "voie" && prevIn(1, "sa", "ma", "ta", "la", "une", "leur", "votre", "notre", "belle") && around(/chanteu|chant\p{L}* |micro|aiguë?|enrou|rauque|cordes vocales|chorale|ténor|soprano|extinction|haute et|murmur|crier|criait/u) && !around(/\bvoix\b/) && !nextIs("ferrée", "rapide", "publique", "de", "d'")) {
                    homophone("voix", "Le son qu'on produit en parlant : « la voix ».");
                }
                // « sans faire une seule pose », « pose café » → pause ; « pause de carrelage » → pose.
                if (/^poses?$/.test(lower) && (nextIs("café", "déjeuner", "dej", "déj", "clope", "cigarette", "pipi", "midi", "goûter", "repas", "syndicale") || (prevIn(1, "une", "la", "petite", "courte", "longue", "seule", "bonne", "sa", "ma", "ta") && tokens.slice(Math.max(0, i - 5), i).some((t) => /^(?:fai|fer|fais|fait|font|prend|pren|pris)/.test(t.lower)) && !nextDe && !nextIs("pour", "photo")))) {
                    homophone(lower.replace("pose", "pause"), "L'arrêt momentané : « une pause ».");
                }
                if (/^pauses?$/.test(lower) && nextDe && ["carrelage", "parquet", "fenêtres", "fenêtre", "moquette", "papier", "vernis", "prothèse", "cuisine", "rideaux", "clôture", "compteur", "volets", "pierre"].includes(text(i + 2) === "la" || text(i + 2) === "l'" ? text(i + 3) : text(i + 2))) {
                    homophone(lower.replace("pause", "pose"), "L'installation : « la pose ».");
                }
                // « sept grammes de selle », « selle et poivre » → sel.
                if (lower === "selle" && ((prevIn(1, "de") && prevIn(2, "grammes", "gramme", "pincée", "pincées", "cuillère", "cuillères", "peu", "trop", "plus", "moins", "kilo", "grain", "grains", "manque", "cristaux", "pas", "beaucoup", "sachet")) || (nextIs("et") && text(i + 2) === "poivre") || (prevIn(1, "et") && prevIn(2, "poivre")) || prevIn(1, "gros") || (nextDe && ["mer", "table", "cuisine", "guérande", "céleri"].includes(text(i + 2))))) {
                    homophone("sel", "L'assaisonnement : « le sel ».");
                }
                // « j'ai trouvé un vert dans le pot » → ver ; « on a bu un vert » → verre.
                if (lower === "vert" && prevIn(1, "un", "le", "mon", "ton", "son", "ce", "dernier", "petit", "deux", "du", "gros")) {
                    if (prevIn(2, "bu", "boire", "bois", "boit", "pris", "prendre", "prend", "prends", "servi", "sers", "sert", "lève", "levé", "lever", "rempli", "vidé", "cassé", "offert", "offre", "payé", "paye") || (nextIs("d'", "de") && ["eau", "vin", "lait", "jus", "bière", "rouge", "blanc", "rosé", "champagne", "whisky", "cidre", "limonade"].includes(text(i + 2)))) {
                        homophone("verre", "Le récipient : « un verre ».");
                    } else if (nextIs("dans", "de", "sur", "sous", "qui") && around(/pomme|basilic|salade|fruit|pêche|poisson|hameçon|compost|grouill|ramp|cerise|terreau|\bpot\b/)) {
                        homophone("ver", "L'animal : « un ver ».");
                    }
                }
                // « fait un seau à la boulangerie », « seau en hauteur » → saut ; « un saut d'eau » → seau.
                if (lower === "seau" && ((prevIn(1, "un") && /^(?:fai|fer|fais|fait|font)/.test(text(i - 2)) && nextIs("à", "au", "chez", "en", "dans", "jusqu'")) || (nextIs("en") && ["hauteur", "longueur", "parachute"].includes(text(i + 2))) || nextIs("périlleux") || (nextIs("à") && ["l'", "la"].includes(text(i + 2)) && ["élastique", "perche", "corde"].includes(text(i + 3))))) {
                    homophone("saut", "L'action de sauter : « un saut ».");
                }
                if (lower === "saut" && ((nextIs("d'") && text(i + 2) === "eau") || (nextIs("à") && ["glace", "champagne"].includes(text(i + 2))) || (nextDe && ["peinture", "sable", "plâtre", "colle", "ciment"].includes(text(i + 2))) || /^(?:rempl)/.test(text(i - 2)))) {
                    homophone("seau", "Le récipient : « un seau ».");
                }
                // « levée de fond », « manque de fond pour financer » → fonds.
                if (lower === "fond" && ((prevIn(1, "de") && prevIn(2, "levée", "levées", "collecte", "collectes", "appel", "appels", "bailleur", "bailleurs", "détournement", "transfert", "apport")) || (nextDe && ["pension", "investissement", "roulement", "commerce", "garantie", "solidarité", "dotation"].includes(text(i + 2))) || nextIs("propres", "publics") || (prevIn(1, "de") && prevIn(2, "manque", "manquer", "recherche") && around(/financ|invest|subvention|associat|budget|banque|euros|argent|dons?\b/)))) {
                    homophone("fonds", "L'argent, le capital : « des fonds », « un fonds de commerce ».");
                }
                // « Le mère a rappelé que la commune… » → maire.
                if (["mère", "mer"].includes(lower) && prevIn(1, "le", "du", "au", "monsieur") && around(/commune|mairie|municipal|élu|adjoint|arrêté|inaugur|administr|conseil|village|habitants|mandat/)) {
                    homophone("maire", "L'élu de la commune : « le maire ».");
                }
                // R30. Accords (14/11/2026) : attribut après « être » quand le sujet ouvre la phrase, adjectif
                // collé à son nom, infinitif pris pour un participe et l'inverse, « leur » devant un pluriel.
                if (hasConj) {
                    const readings = (t) => morph(t).filter((m) => /:[AQ]/.test(m));
                    const agrees = (t, gender, number) => readings(t).some((m) => (!gender || new RegExp(`:[${gender}e]`).test(m)) && new RegExp(`:[${number}i]`).test(m));
                    const finite = (t) => has(t, /:V[^/]*:(Ip|Iq|Is|If|K|Sp)/);
                    const genderOf = (t) => {
                        const nouns = morph(t).filter((m) => /:N/.test(m));
                        return !nouns.length ? null : nouns.every((m) => /:f/.test(m)) ? "f" : nouns.every((m) => /:m/.test(m)) ? "m" : null;
                    };
                    const ownGender = (t) => (readings(t).every((m) => /:f/.test(m)) ? "f" : "m");
                    const pluralOnly = (t) => noun(t, "p") && !noun(t, "s") && has(t, /:N/);
                    const singularOnly = (t) => noun(t, "s") && !noun(t, "p") && has(t, /:N/);
                    // Sujet nominal qui ouvre la phrase et arrive au verbe placé en « verbIndex » : genre et nombre.
                    const leadingSubject = (verbIndex) => {
                        let s0 = verbIndex;
                        while (s0 > 0 && !/^[.!?;:]$/.test(tokens[s0 - 1].text)) {
                            s0--;
                        }
                        while (s0 < verbIndex && tokens[s0].punct) {
                            s0++;
                        }
                        let groupEnd = nounGroupEnd(tokens, s0);
                        if (groupEnd < 0 || tokens.slice(s0, verbIndex).some((t) => ["et", "ou", "ni", ","].includes(t.lower) || t.text === ",")) {
                            return null;
                        }
                        let head = s0 + 1;
                        while (head < groupEnd - 1 && (/ième$|ièmes$|^\d+$/.test(tokens[head].lower) || BEFORE_NOUN.has(tokens[head].lower) || QUANTITY_DETS.has(tokens[head].lower))) {
                            head++;
                        }
                        const headToken = tokens[head];
                        if (!headToken || !has(headToken, /:N/) || has(headToken, /:M/) || COLLECTIVE.has(headToken.lower) || COLLECTIVE.has(headToken.lower.replace(/s$/, "")) || TIME_NOUNS.has(headToken.lower) || isAcronym(headToken)
                            || /^(?:centaines?|milliers?|dizaines?|millions?|milliards?|douzaines?|vingtaines?|trentaines?|quantités?|tas|nombres?|paires?|sortes?|types?|genres?|espèces?|plupart)$/.test(headToken.lower)) {
                            return null;
                        }
                        // « Le budget 2027 », « le serveur srv-web-02 » : un nombre ou un identifiant après le nom.
                        if (tokens[groupEnd] && /\d/.test(tokens[groupEnd].text) && groupEnd < verbIndex) {
                            groupEnd++;
                        }
                        if (groupEnd < verbIndex && tokens[groupEnd] && has(tokens[groupEnd], /:N/) && !finite(tokens[groupEnd]) && !has(tokens[groupEnd], /:G/) && ["de", "d'", "du", "des"].includes(tokens[groupEnd + 1]?.lower)) {
                            groupEnd++;
                        }
                        let reached = groupEnd;
                        if (reached !== verbIndex) {
                            reached = skipSubjectModifiers(tokens, groupEnd, verbIndex + 1);
                        }
                        while (reached >= 0 && reached < verbIndex && (["ne", "n'"].includes(tokens[reached].lower) || /^\d+$/.test(tokens[reached].text))) {
                            reached++;
                        }
                        if (reached !== verbIndex) {
                            return null;
                        }
                        const det = tokens[s0].lower;
                        const number = DET_PLUR.has(det) ? "p" : DET_SING.has(det) ? "s" : null;
                        if (!number || (number === "p" ? !noun(headToken, "p") : !noun(headToken, "s"))) {
                            return null;
                        }
                        const feminineDet = ["la", "une", "cette", "ma", "ta", "sa"].includes(det);
                        const masculineDet = ["le", "un", "ce", "cet"].includes(det);
                        const dictionary = genderOf(headToken);
                        if ((feminineDet && dictionary === "m") || (masculineDet && dictionary === "f")) {
                            return { gender: null, number, label: tokens.slice(s0, head + 1).map((t) => t.text).join(" ").replace(/' /g, "'") };
                        }
                        return { gender: dictionary, number, label: tokens.slice(s0, head + 1).map((t) => t.text).join(" ").replace(/' /g, "'") };
                    };
                    const BEFORE_NOUN = new Set(["grand", "grande", "grands", "grandes", "petit", "petite", "petits", "petites", "bon", "bonne", "bons", "bonnes", "mauvais", "mauvaise", "mauvaises", "beau", "bel", "belle", "beaux", "belles", "joli", "jolie", "jolis", "jolies", "jeune", "jeunes", "vieux", "vieil", "vieille", "vieilles", "nouveau", "nouvel", "nouvelle", "nouveaux", "nouvelles", "ancien", "ancienne", "anciens", "anciennes", "premier", "première", "premiers", "premières", "dernier", "dernière", "derniers", "dernières", "seul", "seule", "seuls", "seules", "même", "mêmes", "autre", "autres", "gros", "grosse", "grosses", "long", "longue", "longs", "longues", "haut", "haute", "hauts", "hautes", "vrai", "vraie", "vrais", "vraies", "faux", "fausse", "fausses", "double", "nombreux", "nombreuses", "différents", "différentes", "divers", "diverses", "prochain", "prochaine", "prochains", "prochaines", "futur", "future", "principal", "principale", "principaux", "principales", "excellent", "excellente", "meilleur", "meilleure", "meilleurs", "meilleures", "pauvre", "pauvres", "cher", "chère", "chers", "chères", "propre", "propres", "simple", "simples", "véritable", "véritables", "énorme", "énormes", "immense", "immenses"]);
                    const ADVERBS_BEFORE = ["bien", "très", "déjà", "toujours", "mal", "encore", "pas", "plus", "jamais", "vraiment", "trop", "si", "assez", "totalement", "enfin", "aussi", "souvent", "désormais", "maintenant", "ne", "n'"];

                    // « La salle de réunion du deuxième étage est réservé » → réservée ; « Le budget 2027 a été validée » → validé.
                    if (readings(token).length && !has(token, /:[WGRD]/) && !PREPOSITIONS.has(lower) && !/^\p{Lu}/u.test(token.text) && !NOT_PARTICIPLE.has(lower) && (!finite(token) || has(token, /:Q/)) && i >= 2) {
                        let k = i - 1;
                        while (k > 0 && ADVERBS_BEFORE.includes(tokens[k].lower)) {
                            k--;
                        }
                        let verbStart = -1;
                        if (BE_FORMS.has(tokens[k].lower) && tokens[k].lower !== "es" && !["fus", "fut", "fûmes", "fûtes", "furent", "fût", "sois", "soit"].includes(tokens[k].lower)) {
                            verbStart = k;
                        } else if (tokens[k].lower === "été" && k > 0 && AVOIR_FORMS.has(tokens[k - 1].lower)) {
                            verbStart = k - 1;
                        }
                        const verbNumber = /^(?:sont|étaient|seront|seraient|soient|ont|avaient|auront|auraient)$/.test(tokens[verbStart]?.lower ?? "") ? "p" : "s";
                        const found = verbStart > 1 && !(lower === "entendu" && text(i - 1) === "bien") ? leadingSubject(verbStart) : null;
                        const subject = found && found.number === verbNumber ? found : null;
                        const colourName = /^(?:noir|blanc|rouge|bleu|vert|jaune|gris|rose|violet|brun|orange|marron)$/.test(lower) && (nextIs("de", "d'", "et") || next?.text === ",");
                        if (subject && !colourName && !agrees(token, subject.gender, subject.number) && (afterPunct || !has(next, /:N/) || PREPOSITIONS.has(next.lower) || ALL_DETS.has(next.lower))) {
                            const form = inflectAdjective(token, subject.gender ?? ownGender(token), subject.number);
                            if (form && form !== lower) {
                                add(token, token.end, form, `Accord avec le sujet « ${subject.label} » : « ${form} ».`, "accord_attribut_sujet", "accord");
                            }
                        }
                        // « Mon mari et moi sommes bien arrivé » → arrivés.
                        if (["sommes", "étions", "serons", "serions"].includes(tokens[k].lower) && /^(?:arrivé|parti|venu|allé|resté|tombé|né|mort|entré|sorti|rentré|monté|descendu|passé|retourné|devenu|revenu|reparti|intervenu|parvenu)e?$/.test(lower) && !(text(k - 1) === "nous" && text(k - 2) === "nous")) {
                            const forms = [inflectAdjective(token, "m", "p"), inflectAdjective(token, "f", "p")].filter((f, n, all) => f && f !== lower && all.indexOf(f) === n);
                            if (forms.length && tokens.slice(0, k).some((t) => ["et", "nous"].includes(t.lower))) {
                                add(token, token.end, forms, "Avec « nous », le participe se met au pluriel.", "accord_attribut_sujet", "accord");
                            }
                        }
                    }

                    // « tarifs honnête », « œufs battu », « le service interminables », « une jupe noir » : adjectif collé à son nom.
                    if (prev && i >= 1 && readings(token).length && !has(token, /:[NWGP]/) && !finite(token) && !/ent$/.test(lower) && has(prev, /:N/) && !has(prev, /:[MG]/) && prev.text.length > 2 && !["air", "mais", "fin", "autres", "uns", "tous", "deux", "brin", "peu", "tantinet", "poil", "rien", "quart", "quarts", "tiers", "moitié", "part"].includes(prev.lower) && !has(prev, /:Y/) && !BE_FORMS.has(prev.lower) && !AVOIR_FORMS.has(prev.lower) && !TIME_NOUNS.has(prev.lower) && !TIME_NOUNS.has(prev.lower.replace(/s$/, "")) && !["minutes", "heures", "secondes", "temps"].includes(prev.lower) && (!has(token, /:Q/) || afterPunct || nextIs("et", "ou")) && !isAcronym(prev) && line.slice(prev.end, token.start) === " "
                        && !["haut", "bas", "bon", "fort", "court", "cher", "juste", "net", "clair", "droit", "sec", "dur", "ferme", "plein", "seul", "même", "tout", "debout", "demi", "mi", "nu", "feu", "possible", "standard", "maximum", "minimum", "extra", "super", "top"].includes(lower)) {
                        const det = tokens[i - 2];
                        const hasDet = !!det && (ALL_DETS.has(det.lower) || QUANTITY_DETS.has(det.lower));
                        const bare = !det || det.punct || ["et", "ou", "puis"].includes(det.lower);
                        const otherDet = !!det && ["toute", "tout", "aucun", "aucune", "quelque", "nul", "nulle", "tel", "telle"].includes(det.lower);
                        const insideComplement = (hasDet && ["de", "d'"].includes(text(i - 3))) || (hasDet && ["du", "des"].includes(det.lower) && tokens[i - 3] && has(tokens[i - 3], /:N/)) || (!hasDet && !bare && !otherDet);
                        const coordinatedBefore = tokens.slice(Math.max(0, i - 7), i - 1).some((t, n, all) => ["et", "ou", "ni"].includes(t.lower) && n > 0 && has(all[n - 1], /:N/) && !isPureAdjective(all[n - 1]))
                            || (PREPOSITIONS.has(text(i - 3)) && tokens.slice(Math.max(0, i - 8), i - 3).some((t) => pluralOnly(t)))
                            || (tokens.slice(Math.max(0, i - 9), i - 2).some((t) => t.text === ",") && tokens.slice(Math.max(0, i - 12), i - 2).some((t) => pluralOnly(t)));
                        const coordinatedAfter = nextIs("et", "ou") && tokens[i + 2] && readings(tokens[i + 2]).length > 0;
                        const closes = afterPunct || nextIs("et", "ou", "mais", "pour", "par", "dans", "sur", "avec", "sans", "de", "d'", "du", "des", "à", "au", "en", "qui", "que") || (next && finite(next) && !has(next, /:[NA]/));
                        if (!insideComplement && closes) {
                            const gender = genderOf(prev);
                            if (pluralOnly(prev) && !agrees(token, null, "p") && !coordinatedAfter && (hasDet ? DET_PLUR.has(det.lower) || QUANTITY_DETS.has(det.lower) : bare)) {
                                const form = inflectAdjective(token, gender ?? ownGender(token), "p");
                                if (form && form !== lower) {
                                    add(token, token.end, form, `L'adjectif s'accorde avec « ${prev.text} » : « ${form} ».`, "accord_adjectif_nom", "accord");
                                }
                            } else if (singularOnly(prev) && det && (DET_SING.has(det.lower) || ["toute", "tout", "aucun", "aucune", "quelque", "nul", "nulle", "tel", "telle"].includes(det.lower)) && !agrees(token, null, "s") && !coordinatedBefore) {
                                const form = inflectAdjective(token, gender ?? ownGender(token), "s");
                                if (form && form !== lower) {
                                    add(token, token.end, form, `L'adjectif s'accorde avec « ${prev.text} » : « ${form} ».`, "accord_adjectif_nom", "accord");
                                }
                            }
                        }
                    }

                    // « doivent être changer », « a été fermer sans réponse » → participe passé.
                    if (has(token, /:Y/) && /er$/.test(lower) && !has(token, /:N/) && i >= 2) {
                        const afterBe = prev.lower === "être" && /^(?:doi|dev|peu|pou|va|vont|vas|vais|all|faut|fall|pourr|devr|sembl|risqu)/.test(text(i - 2));
                        const afterBeen = prev.lower === "été" && (AVOIR_FORMS.has(text(i - 2)) || text(i - 2) === "à") && (afterPunct || nextIs("par", "sans"));
                        if (afterBe || afterBeen) {
                            let verbStart = i - 2;
                            while (verbStart > 0 && ADVERBS_BEFORE.includes(tokens[verbStart - 1].lower)) {
                                verbStart--;
                            }
                            const subject = leadingSubject(verbStart);
                            const form = qForm(lower, subject?.gender ?? "m", subject?.number ?? "s");
                            if (form && form !== lower) {
                                add(token, token.end, form, `Après « être », il faut le participe passé : « ${form} ».`, "infinitif_participe", "conjugaison");
                            }
                        }
                    }
                    // « Points à traités », « C'est difficile à expliqué » → infinitif.
                    if (lower === "à" && next && has(next, /:Q/) && /(?:é|ée|és|ées)$/.test(next.lower) && (!has(next, /:N/) || (i === 1 && morph(prev).some((m) => /:N[^/]*:[pi]/.test(m)))) && prev && !prev.punct) {
                        const infinitive = infinitiveOf(next);
                        const adjective = has(prev, /:A/) && !finite(prev) && (BE_FORMS.has(text(i - 2)) || ["très", "trop", "si", "assez", "plus", "moins"].includes(text(i - 2)));
                        const easy = ["reste", "restent", "rien", "chose", "choses", "beaucoup", "prêt", "prête", "prêts", "prêtes", "facile", "difficile", "faciles", "difficiles", "impossible", "long", "longue", "simple", "simples", "agréable", "pénible"].includes(prev.lower);
                        if (infinitive && /er$/.test(infinitive) && (adjective || easy || (i === 1 && morph(prev).some((m) => /:N[^/]*:[pi]/.test(m))))) {
                            add(next, next.end, infinitive, `Après « à », le verbe est à l'infinitif : « ${infinitive} ».`, "infinitif_participe", "conjugaison");
                        }
                    }
                    // « le devis détailler pour la rénovation », « les documents demander. » → participe passé.
                    if (has(token, /:Y/) && /er$/.test(lower) && !has(token, /:N/) && prev && has(prev, /:N/) && !has(prev, /:[MVG]/) && prev.text.length > 2 && !["verbe", "verbes", "mot", "terme", "leur", "seul", "seule"].includes(prev.lower) && tokens[i - 2] && ALL_DETS.has(text(i - 2)) && !OBJECT_PRONOUNS.has(text(i - 3)) && (afterPunct || nextIs("pour", "par", "lors"))
                        && !["jouer", "travailler", "manger", "chercher", "acheter", "nager", "danser", "chanter", "marcher", "promener", "coucher", "étudier", "pêcher", "chasser", "skier", "voter", "déjeuner", "dîner", "souper", "pleurer", "crier", "parler", "passer", "tomber", "arriver", "entrer", "rentrer", "monter", "rester"].includes(lower)
                        && !tokens.slice(0, i - 2).some((t) => /^(?:voir|vois|voit|voient|voy\p{L}*|vu|vus|vue|vues|vis|vit|vîmes|virent|verr\p{L}*|regard\p{L}*|entend\p{L}*|écout\p{L}*|sens|sen[t]\p{L}*|laiss\p{L}*|faire|fais|fait|font|fera|ferai|feront|ferons|ferez|fasse|emm[eè]n\p{L}*|aid\p{L}*|invit\p{L}*|vais|va|vas|vont|aller|allé|allés|allée|allons|allez|irai|ira|iront|viens|vient|viennent|venir|venu|venus|descend\p{L}*|monte|montes|montent|cours|court|courir|pars|part|partir|sors|sort|sortir|retourn\p{L}*|faut|fallait|faudra|faudrait|dois|doit|doivent|devoir|devons|devez|devra\p{L}*|peux|peut|peuvent|pouvoir|pouvons|pouvez|pourra\p{L}*|veux|veut|veulent|vouloir|voulons|voulez|sais|sait|savoir|aime|aimes|aiment|aimer|préf[éè]r\p{L}*|penses?|pensent|pensez|comptes?|comptent|espère\p{L}*|souhait\p{L}*|oses?|osent|dis|dit|dire|dites|demand\p{L}*)$/u.test(t.lower.replace(/-.*$/, "")))) {
                        const gender = genderOf(prev) ?? "m";
                        const number = pluralOnly(prev) ? "p" : "s";
                        const form = qForm(lower, gender, number);
                        if (form && form !== lower) {
                            add(token, token.end, form, `Participe passé accordé avec « ${prev.text} » : « ${form} ».`, "infinitif_participe", "conjugaison");
                        }
                    }
                    // « les plats étais froids » → étaient ; « Les sauvegardes du serveur srv-web-02 échoue » → échouent.
                    if (i >= 2 && finite(token) && !has(token, /:Q/) && !/^\p{Lu}/u.test(token.text)) {
                        const auxiliary = BE_FORMS.has(lower) || AVOIR_FORMS.has(lower);
                        const verbReadings = morph(token).filter((m) => /:V[^/]*:(Ip|Iq|If|K)/.test(m));
                        const locution = lower === "a" && nextIs("priori", "posteriori", "fortiori", "contrario", "minima");
                        const pluralNounToo = morph(token).some((m) => /:N[^/]*:p/.test(m));
                        if (verbReadings.length && !locution && !pluralNounToo && (auxiliary || !has(token, /:[NAGWRD]/)) && !verbReadings.some((m) => /:3p/.test(m)) && !SUBJECTS.has(text(i - 1)) && !CLITICS.has(text(i - 1))) {
                            const subject = leadingSubject(i);
                            const verb = subject && subject.number === "p" ? verbAt(tokens, i) : null;
                            const form = verb ? conj.getConj(verb.lemma, `:${verb.tense}`, ":3p") : null;
                            if (form && form !== lower && !/^\p{Lu}/u.test(tokens[i - 1].text)) {
                                add(token, token.end, form, `Le sujet « ${subject.label} » est au pluriel : « ${form} ».`, "accord_sujet_verbe", "conjugaison");
                            }
                        }
                    }
                    // « leur valises » → leurs ; « aucun réponse » → aucune.
                    if (lower === "leur" && next && pluralOnly(next) && !has(next, /:G/) && (!has(next, /:V/) || (prev && (has(prev, /:Q/) || PREPOSITIONS.has(prev.lower)))) && !PREPOSITIONS.has(next.lower) && !prevIn(1, "je", "tu", "il", "elle", "on", "nous", "vous", "ils", "elles", "ne", "qui", "le", "la", "les", "quiconque")) {
                        homophone("leurs", "Devant un nom pluriel : « leurs ».");
                    }
                    if (QUANTITY_DETS.has(lower) && !["cent", "mille", "certains", "certaines"].includes(lower) && next && singularOnly(next) && !has(next, /:[GM]/) && next.text.length > 2 && !/^\p{Lu}/u.test(next.text) && !/ième$/.test(next.lower) && !prevIn(1, "le", "les", "tous", "toutes", "tout", "au", "du", "numéro", "page", "chapitre", "en")
                        && !["pour", "fois", "mille", "cent", "demi", "tiers", "janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre", "sec", "zéro", "besoin", "faim", "soif", "peur", "raison", "tort", "ensemble", "fort", "tendance", "envie", "honte", "mal", "froid", "chaud", "minimum", "maximum"].includes(next.lower)
                        && (!tokens[i + 2] || tokens[i + 2].punct || PREPOSITIONS.has(text(i + 2)) || (readings(tokens[i + 2]).length > 0 && agrees(tokens[i + 2], null, "p") && !agrees(tokens[i + 2], null, "s")))) {
                        const plural = [`${next.lower}s`, next.lower.replace(/al$/, "aux"), `${next.lower}x`].find((form) => form !== next.lower && morph({ text: form, lower: form, punct: false }).some((m) => /:N[^/]*:p/.test(m)));
                        if (plural) {
                            add(next, next.end, keepCase(next.text, plural), `Après « ${token.text} », le nom se met au pluriel : « ${plural} ».`, "accord_nombre_nom", "accord");
                        }
                    }
                    if (lower === "aucun" && next && genderOf(next) === "f" && singularOnly(next) && !has(next, /:[AV]/)) {
                        homophone("aucune", "Devant un nom féminin : « aucune ».");
                    }
                    // « Si vous auriez besoin… » → aviez (pas de conditionnel après « si » en tête de phrase).
                    if (lower === "si" && (i === 0 || /^[.!?]$/.test(prev.text)) && next && SUBJECTS.has(next.lower) && tokens[i + 2]) {
                        let v = i + 2;
                        while (tokens[v] && CLITICS.has(tokens[v].lower) && v - i <= 4) {
                            v++;
                        }
                        const entries = tokens[v] && !tokens[v].punct ? morph(tokens[v]).filter((m) => /:V/.test(m)) : [];
                        if (entries.length && entries.every((m) => /:K/.test(m))) {
                            const person = personOf(entries[0]);
                            const form = person ? conj.getConj(lemmaOf(entries[0]), ":Iq", `:${person}`) : null;
                            if (form && form !== tokens[v].lower) {
                                add(tokens[v], tokens[v].end, form, `Après « si », l'imparfait et non le conditionnel : « ${form} ».`, "concordance_si", "conjugaison");
                            }
                        }
                    }
                }
                // « monter en au » → en haut.
                if (lower === "au" && text(i - 1) === "en" && (afterPunct || nextIs("de", "du", "des"))) {
                    homophone("haut", "« en haut » (en hauteur).");
                }
                // « vin euros » → vingt ; « en vin » → en vain.
                if (["vin", "vain", "vins"].includes(lower) && next && ["euros", "euro", "ans", "minutes", "heures", "jours", "mètres", "kilos", "km", "personnes", "deux", "trois", "quatre", "cinq", "six", "sept", "huit", "neuf"].includes(next.lower) && !ALL_DETS.has(text(i - 1)) && text(i - 1) !== "de") {
                    homophone("vingt", "Le nombre : « vingt ».");
                }
                if (lower === "vin" && text(i - 1) === "en" && (afterPunct || nextIs("car", "mais", "et"))) {
                    homophone("vain", "« en vain » (inutilement).");
                }
                // « j'ai très fin » → faim ; « la faim du film » → fin.
                if (lower === "fin" && i >= 1 && (AVOIR_FORMS.has(text(i - 1)) || (["très", "trop", "tellement", "super", "vraiment"].includes(text(i - 1)) && AVOIR_FORMS.has(text(i - 2)))) && (afterPunct || nextIs("et", "mais", "donc", "alors", "maintenant", "là"))) {
                    homophone("faim", "« avoir faim » ; « la fin » = le bout.");
                }
                if (lower === "faim" && text(i - 1) === "la" && ["du", "des"].includes(text(i + 1)) || (lower === "faim" && text(i - 1) === "la" && text(i + 1) === "de" && ["la", "l'"].includes(text(i + 2)))) {
                    homophone("fin", "« la fin » (le bout) ; « la faim » = l'envie de manger.");
                }
                // « un cou de main » → coup ; « le coup de la vie » → coût.
                if (["cou", "coût", "cout"].includes(lower) && text(i + 1) === "de" && ["main", "fil", "pied", "poing", "téléphone", "foudre", "soleil", "vent", "chance", "bol", "cœur", "coeur", "tête", "feu", "pouce", "frein", "grâce", "génie", "pub", "stress", "mou", "bluff"].includes(text(i + 2))) {
                    homophone("coup", "« un coup de main », « un coup de fil ».");
                }
                if (["cou", "coût", "cout"].includes(lower) && text(i - 1) === "à" && text(i - 2) === "tout") {
                    homophone("coup", "« tout à coup » (soudain).");
                }
                if (lower === "coup" && text(i + 1) === "de" && ((text(i + 2) === "la" && text(i + 3) === "vie") || ["revient", "production", "transport", "fabrication"].includes(text(i + 2)))) {
                    homophone("coût", "Le prix : « le coût ».");
                }
                // « au fonds du couloir » → fond ; « ils fond » → font.
                if (lower === "fonds" && text(i - 1) === "au" && !["de", "monétaire", "d'"].includes(text(i + 1)) || (lower === "fonds" && text(i - 1) === "au" && text(i + 1) === "de" && !["commerce", "pension", "roulement", "garantie"].includes(text(i + 2)))) {
                    homophone("fond", "« au fond » (tout au bout) ; « les fonds » = l'argent.");
                }
                if (lower === "fond" && ["ils", "elles"].includes(text(i - 1))) {
                    homophone("font", "Verbe faire : « ils font ».");
                }
                // « avoir tord », « à tord » → tort.
                if (["tord", "tors"].includes(lower) && (AVOIR_FORMS.has(text(i - 1)) || ["à", "donner", "donne", "donné", "donnez"].includes(text(i - 1)))) {
                    homophone("tort", "« avoir tort », « à tort ».");
                }
                // « il ma dit » → m'a dit.
                if (["ma", "ta"].includes(lower) && prev && ["il", "elle", "on", "ça", "qui", "cela"].includes(prev.lower) && next && ["dit", "fait", "donné", "appelé", "répondu", "demandé", "écrit", "envoyé", "montré", "expliqué", "proposé", "aidé", "vu", "eu", "pris", "mis", "semblé", "plu", "manqué", "déçu", "surpris", "conseillé", "prévenu", "parlé", "offert", "rappelé", "laissé"].includes(next.lower)) {
                    homophone(`${lower[0]}'a`, `« ${lower[0]}'a » (me/te + a) : il ${lower[0]}'a dit.`);
                }
                // « pour quelle soit prête » → qu'elle.
                if (["quelle", "quelles"].includes(lower) && next && ["soit", "soient", "ait", "aient", "puisse", "puissent", "fasse", "fassent", "vienne", "viennent", "sache", "sachent", "veuille", "aille", "aillent", "parte", "partent", "comprenne", "prenne"].includes(next.lower)) {
                    homophone(lower === "quelle" ? "qu'elle" : "qu'elles", "« qu'elle » (que + elle) devant un verbe.");
                }
                // « il si prend mal » → s'y.
                if (lower === "si" && prev && ["il", "elle", "on", "ils", "elles", "ne"].includes(prev.lower) && next && ["prend", "prennent", "connaît", "connait", "attend", "attendait", "habitue", "met", "mettent", "trouve", "trouvent", "rend", "rendent", "plaît", "plait", "sent", "retrouve", "perd", "perdent", "intéresse", "intéressent", "oppose", "opposent"].includes(next.lower)) {
                    homophone("s'y", "« s'y » (se + y) : il s'y prend.");
                }
                // « un vers d'eau » → verre ; « un vers de terre » → ver.
                if (["vers", "vert", "ver"].includes(lower) && ["un", "le", "mon", "ce", "son", "ton", "un"].includes(text(i - 1)) && ["de", "d'"].includes(text(i + 1)) && ["eau", "vin", "lait", "jus", "bière", "cidre", "champagne", "rouge", "blanc", "rosé", "whisky", "soda"].includes(text(i + 2))) {
                    homophone("verre", "Le récipient : « un verre ».");
                }
                if (["vers", "vert", "verre"].includes(lower) && ["un", "le", "ce"].includes(text(i - 1)) && text(i + 1) === "de" && text(i + 2) === "terre") {
                    homophone("ver", "L'animal : « un ver de terre ».");
                }
                // « j'ai du partir » → dû.
                if (lower === "du" && (AVOIR_FORMS.has(text(i - 1)) || (["bien", "déjà", "pas", "vraiment", "même"].includes(text(i - 1)) && AVOIR_FORMS.has(text(i - 2)))) && next && has(next, /:Y/) && !has(next, /:N/)) {
                    homophone("dû", "Participe de devoir : « dû » (j'ai dû partir).");
                }

                // R28. Impératif avec trait d'union : « Envoyer-nous vos questions » → Envoyez-nous ;
                //      « puis faite-les revenir » → faites-les (vous si la phrase vouvoie ou emploie -ez).
                const hyphen = /^(\p{L}+)-(nous|moi|le|la|les|lui|leur|en|y|toi)$/u.exec(token.text);
                if (hasConj && hyphen && (clauseStart(tokens, i) || IMPERATIVE_LINKS.has(text(i - 1)))) {
                    const head = morph({ text: hyphen[1], lower: hyphen[1].toLowerCase(), punct: false });
                    const entry = head.find((m) => /:V/.test(m) && /:(?:Y|Q)(?=[:/]|$)/.test(m));
                    if (entry && !head.some((m) => /:E/.test(m))) {
                        const vous = hyphen[2] === "nous" || /\b\p{L}+ez\b/u.test(line.replace(token.text, "")) || /\bvous\b/i.test(line);
                        const form = conj.getConj(lemmaOf(entry), ":E", vous ? ":2p" : ":2s");
                        if (form) {
                            add(token, token.end, keepCase(token.text, `${form}-${hyphen[2]}`), `Impératif : « ${form}-${hyphen[2]} ».`, "imperatif_trait_union", "conjugaison");
                        }
                    }
                }

                // R29. Participe pris pour un verbe conjugué : « Les identifiants fournit par le prestataire
                //      ne fonctionnent pas » → fournis (le verbe de la phrase vient après).
                if (hasConj && next?.lower === "par" && prev && i >= 2 && DET_PLUR.has(text(i - 2)) && noun(prev, "p") && !has(token, /:Q/)
                    && morph(token).some((m) => /:V[^/]*:(?:Ip|Is)/.test(m)) && nextFiniteVerb(tokens, i + 2, 14) > 0) {
                    const lemma = infinitiveOf(token);
                    const gender = morph(prev).filter((m) => /:N/.test(m)).every((m) => /:f/.test(m)) ? "f" : "m";
                    const form = lemma ? conj.getConj(lemma, ":Q", `:${gender}:p`) : null;
                    if (form && form !== lower) {
                        // Une autre règle a pu y voir un verbe à accorder (« fournissent ») : celle-ci la remplace.
                        for (let k = currentResults.length - 1; k >= 0; k--) {
                            if (currentResults[k].start < token.end && token.start < currentResults[k].end) {
                                currentResults.splice(k, 1);
                            }
                        }
                        push(token, token.end, form, `Participe accordé avec « ${prev.text} » : « ${form} ».`, "participe_verbe", "accord");
                    }
                }

                // R27. « Je les ai vu hier » → vus / vues : « les » (complément placé avant) commande l'accord.
                if (lower === "les" && hasConj && next && AVOIR_FORMS.has(next.lower) && tokens[i + 2]) {
                    let p = i + 2;
                    // Campagne 10 : aussi un adverbe en -ment (« je les ai finalement retrouvé »).
                    while (tokens[p] && (["bien", "déjà", "jamais", "pas", "toujours", "souvent", "enfin", "vite", "tous", "toutes"].includes(tokens[p].lower) || c10MentAdverb(tokens[p]))) {
                        p++;
                    }
                    const pp = tokens[p];
                    const after = tokens[p + 1];
                    const lemma = pp ? infinitiveOf(pp) : null;
                    if (pp && isParticiple(pp) && lemma && !NO_QUE_AGREEMENT.has(lemma) && morph(pp).some((m) => /:Q[^/]*:m:s/.test(m)) && !morph(pp).some((m) => /:Q[^/]*:[mf]:p/.test(m))
                        && !(after && ((has(after, /:Y/) && !(["voir", "entendre", "regarder", "écouter", "sentir"].includes(lemma) && ["sortir", "partir", "arriver", "venir", "entrer", "tomber", "courir", "jouer", "danser", "pleurer", "rire", "passer", "grandir", "mourir", "naître", "travailler", "dormir", "marcher", "nager", "revenir", "rentrer", "monter", "descendre"].includes(after.lower))) || ["de", "d'", "à"].includes(after.lower)))) {
                        const masculine = inflectAdjective(pp, "m", "p");
                        const feminine = inflectAdjective(pp, "f", "p");
                        // Le nom pluriel repris par « les », s'il est juste avant : son genre passe en premier.
                        let feminineFirst = false;
                        for (let b = i - 1; b >= Math.max(1, i - 14); b--) {
                            const nouns = tokens[b].punct ? [] : morph(tokens[b]).filter((m) => /:N[^/]*:[pi]/.test(m));
                            // Campagne 10 : aussi après un nombre (« deux familles… personne ne les avait dénoncées »).
                            if (nouns.length && (DET_PLUR.has(text(b - 1)) || C10_NUMERAL.test(text(b - 1)))) {
                                feminineFirst = nouns.every((m) => /:f/.test(m));
                                break;
                            }
                        }
                        if (masculine && masculine !== pp.lower) {
                            add(pp, pp.end, (feminineFirst ? [feminine, masculine] : [masculine, feminine]).filter(Boolean), `« les », placé avant avoir, commande l'accord du participe : « ${masculine} » (ou « ${feminine} » au féminin).`, "ppas_cod_avant", "accord");
                        }
                    }
                }

                // R23. « Le cavalier fît demi-tour » → fit (passé simple, pas subjonctif imparfait).
                // Pas « nous fîmes », « nous prîmes » : le passé simple prend l'accent à la 1re personne du
                // pluriel. Pas non plus après « le premier… qui », « le seul… qui » : le subjonctif y est juste
                // (« le premier jour d'automne qui fît songer à l'hiver »).
                const superlativeRelative = prev?.lower === "qui" && tokens.slice(Math.max(0, i - 8), i).some((t) => ["premier", "première", "dernier", "dernière", "seul", "seule", "unique", "meilleur", "meilleure", "moindre", "plus", "moins"].includes(t.lower));
                if (["fît", "dît", "prît", "mît", "vît", "vînt", "tînt"].includes(lower) && !superlativeRelative && !tokens.slice(Math.max(0, i - 6), i).some((t) => ["que", "qu'", "quoique", "afin", "bien"].includes(t.lower))) {
                    add(token, token.end, lower.replace("î", "i"), "Passé simple : sans accent circonflexe (il fit, il vint).", "passe_simple", "conjugaison");
                }
            });
        }

        function grammarRules(tokens, push, vetoes) {
            tokens.forEach((token, i) => {
                if (token.punct) {
                    return;
                }
                moreRules(tokens, i, push, vetoes);
                rulePronominalParticiple(tokens, i, push, vetoes);
                ruleRelativeParticiple(tokens, i, push, vetoes);
                ruleAttribute(tokens, i, push);
                ruleSubjectVerb(tokens, i, push);
                if (token.lower === "nous" || token.lower === "vous") {
                    ruleNousVous(tokens, i, push);
                }
                if (token.lower === "on") {
                    ruleOn(tokens, i, push);
                }
                if (PLURAL_DETS.has(token.lower)) {
                    rulePluralNoun(tokens, i, push);
                }
                if (token.lower === "tout") {
                    ruleTout(tokens, i, push);
                }
                // « prêt de la gare » → près de ; « prêt à partir », « prêt de partir » restent.
                const before = tokens[i - 1];
                const nounUse = before && (DET_SING.has(before.lower) || DET_PLUR.has(before.lower) || isPureAdjective(before));
                // « On prête de l'orge », « il me prête des livres » : le verbe prêter.
                const verbUse = before && (SUBJECTS.has(before.lower) || ["me", "m'", "te", "t'", "se", "s'", "lui", "nous", "vous", "leur", "ne", "n'"].includes(before.lower));
                if (/^prête?s?$/.test(token.lower) && !nounUse && !verbUse && ["de", "d'", "du", "des"].includes(tokens[i + 1]?.lower)) {
                    // Après « de » : un déterminant, « chez » ou un nom propre (« prêt de la gare »,
                    // « prêt de chez toi », « prêt de Paris ») ; pas « prêt de partir » ni « prêt de cœur ».
                    const after = tokens[i + 1].lower === "du" || tokens[i + 1].lower === "des" ? tokens[i + 1] : tokens[i + 2];
                    const place = after && (["du", "des", "chez"].includes(after.lower) || DET_SING.has(after.lower) || DET_PLUR.has(after.lower) || (/^\p{Lu}/u.test(after.text) && has(after, /:M/)));
                    if (place) {
                        push(token, token.end, "près", MESSAGES.pres, "pret_pres", "homophone");
                    }
                }
                // « Seul toi peux transporter le sac », « moi aussi veux partir » : le sujet est le pronom
                // tonique juste avant ; la remarque « peux sans sujet » de Grammalecte tombe.
                if (["peux", "veux", "vaux"].includes(token.lower)) {
                    let k = i - 1;
                    while (k > 0 && ["seul", "seule", "aussi", "même", "seulement", "également"].includes(tokens[k].lower)) {
                        k--;
                    }
                    const stressed = ["toi", "moi"].includes(tokens[k]?.lower);
                    if (stressed && (k < i - 1 || ["seul", "seule"].includes(tokens[k - 1]?.lower))) {
                        vetoes.push({ start: token.start, end: token.end, rule: /conj_peux_veux|sans_sujet/ });
                    }
                }
                // « Va s'y » → Vas-y.
                if (["va", "vas"].includes(token.lower) && clauseStart(tokens, i) && tokens[i + 1]?.lower === "s'" && tokens[i + 2]?.lower === "y" && endOrPunct(tokens[i + 3])) {
                    push(token, tokens[i + 2].end, "vas-y", MESSAGES.vasy, "vas_y", "conjugaison");
                }
            });
            ruleConcordance(tokens, push);
            ruleDistantSubject(tokens, push);
            ruleInvertedSubject(tokens, push);
        }

        let currentResults = null;
        const lastResult = () => currentResults.at(-1);
        const keepCase = (original, replacement) => (replacement && /^\p{Lu}/u.test(original) ? replacement[0].toUpperCase() + replacement.slice(1) : replacement);

        // --- Français écrit soigné (réglage, décoché par défaut) ---
        const PROFESSIONS = new Set(["coiffeur", "coiffeuse", "médecin", "docteur", "dentiste", "boucher", "boulanger", "garagiste", "notaire", "pharmacien", "kiné", "kinésithérapeute", "opticien", "vétérinaire", "véto", "plombier", "avocat", "banquier", "épicier", "fleuriste", "libraire", "ophtalmo", "ophtalmologue", "dermato", "dermatologue", "psy", "psychologue", "psychiatre", "gynéco", "gynécologue", "ostéo", "ostéopathe", "orthodontiste", "cordonnier", "tailleur", "traiteur", "charcutier", "poissonnier", "généraliste", "pédiatre", "radiologue", "esthéticienne", "toiletteur"]);
        const NEG_WORDS = new Set(["personne", "rien", "aucun", "aucune", "nulle"]);
        const lemmaIs = (token, lemma) => !!token && morph(token).some((m) => /:V/.test(m) && lemmaOf(m) === lemma);

        // Locutions (« de temps en temps », « de moins en moins »), interrogatifs (« de quelle manière »)
        // et pronoms de personne (« se rappeler de moi », admis) : « de » n'y est pas fautif.
        const RAPPELER_DE_OK = new Set(["temps", "moins", "plus", "loin", "suite", "quelle", "quel", "quels", "quelles", "nouveau", "même", "près", "façon", "manière", "mieux", "bonne", "moi", "toi", "lui", "elle", "nous", "vous", "eux", "elles", "soi"]);

        // Vrai verbe pronominal : « je me rappelle », « tu te rappelles », « il se rappelle ».
        // « Cela me rappelle… » ou « je vais te rappeler » ne sont pas pronominaux.
        function reflexiveUse(tokens, i) {
            const window = tokens.slice(Math.max(0, i - 4), i).map((t) => t.lower);
            if (window.includes("se") || window.includes("s'")) {
                return true;
            }
            const pairs = [["me", "je"], ["m'", "je"], ["me", "j'"], ["m'", "j'"], ["te", "tu"], ["t'", "tu"]];
            if (pairs.some(([pronoun, subject]) => window.includes(pronoun) && window.includes(subject))) {
                return true;
            }
            return ["nous", "vous"].some((p) => window.filter((w) => w === p).length >= 2);
        }

        function registerRules(tokens, push, setKind) {
            tokens.forEach((token, i) => {
                const next = tokens[i + 1];
                if (token.punct || !next) {
                    return;
                }
                // « Je me rappelle de cette journée » → je me rappelle cette journée ;
                // « je me rappelle de l'avoir vu » (+ infinitif) reste.
                if (lemmaIs(token, "rappeler") && reflexiveUse(tokens, i) && ["de", "d'", "du", "des"].includes(next.lower)
                    && !RAPPELER_DE_OK.has(tokens[i + 2]?.lower)) {
                    let k = i + 2;
                    while (tokens[k] && OBJECT_PRONOUNS.has(tokens[k].lower)) {
                        k++;
                    }
                    // Infinitif juste après (« de l'avoir vu », « de tout ranger ») : construction admise.
                    const infinitive = [tokens[k], tokens[i + 2], tokens[i + 3]].some((t) => t && !t.punct && has(t, /:Y/));
                    if (tokens[i + 2] && !tokens[i + 2].punct && !infinitive) {
                        const fix = { du: "le", des: "les" }[next.lower] ?? "";
                        const end = fix ? next.end : tokens[i + 2].start;
                        push(next, end, fix, MESSAGES.rappeler, "se_rappeler_de", "français soigné");
                        setKind("style");
                    }
                }
                // « pallier à ce problème » → pallier ce problème.
                if (lemmaIs(token, "pallier") && ["à", "au", "aux"].includes(next.lower) && tokens[i + 2]) {
                    const fix = { au: "le", aux: "les" }[next.lower] ?? "";
                    push(next, fix ? next.end : tokens[i + 2].start, fix, MESSAGES.pallier, "pallier_a", "français soigné");
                    setKind("style");
                }
                // « aller au coiffeur » → chez le coiffeur.
                if (["au", "aux"].includes(token.lower) && PROFESSIONS.has(next.lower.replace(/s$/, "")) && tokens.slice(Math.max(0, i - 3), i).some((t) => lemmaIs(t, "aller"))) {
                    push(token, token.end, token.lower === "au" ? "chez le" : "chez les", MESSAGES.chez, "aller_chez", "français soigné");
                    setKind("style");
                }
                // « Je n'ai pas vu personne » → je n'ai vu personne ; « ce n'est pas rien » reste.
                if (token.lower === "pas" && next.lower !== "rien") {
                    let start = i - 1;
                    while (start >= 0 && !tokens[start].punct) {
                        start--;
                    }
                    const hasNe = tokens.slice(start + 1, i).some((t) => ["ne", "n'"].includes(t.lower));
                    const neg = tokens.slice(i + 1, i + 4).find((t) => NEG_WORDS.has(t.lower));
                    const beforeNeg = neg ? tokens[tokens.indexOf(neg) - 1] : null;
                    if (hasNe && neg && beforeNeg && !DET_SING.has(beforeNeg.lower) && !DET_PLUR.has(beforeNeg.lower) && !tokens.slice(i + 1, tokens.indexOf(neg)).some((t) => t.punct)) {
                        push(token, next.start, "", MESSAGES.doubleneg, "double_negation", "français soigné");
                    }
                }
            });
        }

        // --- Campagne 10 (14/12/2026) : homophones ---
        // « le meilleur film qu'on a jamais vu » : après un superlatif, « jamais » veut dire « un jour ».
        const SUPERLATIVES = new Set(["plus", "moins", "meilleur", "meilleure", "meilleurs", "meilleures", "pire", "pires", "seul", "seule", "seuls", "seules", "premier", "première", "premiers", "premières", "dernier", "dernière", "derniers", "dernières", "unique", "mieux"]);
        function superlativeBefore(tokens, i) {
            return ["qu'", "que"].includes(tokens[i - 1]?.lower) && tokens.slice(Math.max(0, i - 7), i - 1).some((t) => SUPERLATIVES.has(t.lower));
        }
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
                if (!currentResults.some((r) => r.start < end && token.start < r.end)) {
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

        // --- Campagne 10 (14/12/2026) : accords sujet-verbe et groupe nominal ---
        // Ponctuation qui, collée des deux côtés, fait partie d'un nom technique (intranet.example.fr,
        // support@exemple.fr, C:\Temp, 10.0.0.1/24, `utils.ts`) : ni fin de phrase ni coupure du groupe.
        const C10_INNER = /^[.@/\\:_#`~%=+]$/;
        const C10_PLURAL_DETS = new Set(["les", "ces", "mes", "tes", "ses", "nos", "vos", "leurs", "des", "plusieurs", "quelques", "certains", "certaines", "différents", "différentes", "divers", "diverses"]);
        const C10_SINGULAR_DETS = new Set([...DET_SING].filter((d) => d !== "chaque"));
        const C10_QUANTITY_ADVERBS = new Set(["beaucoup", "peu", "trop", "assez", "tant", "plein", "combien", "moins", "plus"]);
        // Verbes d'où dépend une interrogative indirecte (« nous savons qui a fait ça »).
        const C10_KNOW_VERBS = new Set(["savoir", "demander", "ignorer", "deviner", "comprendre", "découvrir"]);
        const C10_DEFINITE_PLURAL = new Set(["les", "ces", "mes", "tes", "ses", "nos", "vos", "leurs"]);
        const C10_PREPOSITIONS = new Set(["sur", "vers", "dans", "en", "à", "pour", "avec", "chez", "sous", "entre", "depuis", "contre", "par", "derrière", "devant"]);
        // Mots qui ouvrent une proposition : le groupe qui suit peut en être le sujet.
        const C10_OPENERS = new Set(["et", "ou", "mais", "car", "puis", "donc", "or", "alors", "ensuite", "que", "qu'", "quand", "lorsque", "lorsqu'", "si", "puisque", "puisqu'"]);
        const C10_COPULAS = new Set(["être", "rester", "sembler", "paraître", "devenir", "demeurer"]);
        const C10_ADVERBS = new Set(["très", "trop", "assez", "vraiment", "plutôt", "si", "bien", "plus", "moins", "encore", "toujours", "cependant", "pourtant", "toutefois", "néanmoins", "donc", "alors", "aussi", "déjà", "particulièrement", "complètement", "totalement", "franchement", "super", "peu", "un", "parfois", "souvent", "jamais", "pas"]);
        // Adjectifs qui se placent devant le nom (« la grande route », « du sixième étage ») : le mot
        // suivant est le nom, même s'il peut être un verbe (router, étager).
        const C10_PRENOMINAL = /^(?:(?:grand|petit|mauvais|joli|haut|vrai|prochain|seul|même|autre|double|principal|\p{L}+ième)e?s?|bon|bonne|bons|bonnes|beau|beaux|bel|belle|belles|jeune|jeunes|vieux|vieil|vieille|vieilles|nouveau|nouveaux|nouvel|nouvelle|nouvelles|ancien|anciens|ancienne|anciennes|premier|premiers|première|premières|dernier|derniers|dernière|dernières|gros|grosse|grosses|long|longs|longue|longues|faux|fausse|fausses|principaux)$/u;
        // Personnes et animaux : avec « avoir l'air », l'adjectif peut s'accorder avec « air »
        // (elles ont l'air gentil) ; seules les choses imposent l'accord avec le sujet.
        const C10_LIVING = new Set(["enfant", "enfants", "gens", "parent", "parents", "ami", "amie", "amis", "amies", "fille", "filles", "garçon", "garçons", "homme", "hommes", "femme", "femmes", "élève", "élèves", "collègue", "collègues", "voisin", "voisine", "voisins", "voisines", "client", "cliente", "clients", "clientes", "frère", "frères", "sœur", "sœurs", "soeur", "soeurs", "père", "pères", "mère", "mères", "cousin", "cousine", "cousins", "cousines", "oncle", "oncles", "tante", "tantes", "bébé", "bébés", "personne", "personnes", "invité", "invitée", "invités", "invitées", "touriste", "touristes", "patron", "patronne", "patrons", "patronnes", "chef", "chefs", "équipe", "équipes", "famille", "familles", "membre", "membres", "hôte", "hôtes", "propriétaire", "propriétaires", "locataire", "locataires", "habitant", "habitants", "candidat", "candidate", "candidats", "candidates", "salarié", "salariée", "salariés", "salariées", "employé", "employée", "employés", "employées", "stagiaire", "stagiaires", "étudiant", "étudiante", "étudiants", "étudiantes", "jeune", "jeunes", "adulte", "adultes", "ado", "ados", "gamin", "gamine", "gamins", "gamines", "gosse", "gosses", "copain", "copine", "copains", "copines", "mari", "maris", "épouse", "épouses", "fils", "prof", "profs", "médecin", "médecins", "public", "foule", "chat", "chats", "chatte", "chien", "chiens", "chienne", "chiot", "chiots", "chaton", "chatons", "cheval", "chevaux", "oiseau", "oiseaux", "animal", "animaux", "bête", "bêtes", "vache", "vaches", "lapin", "lapins", "type", "types", "mec", "mecs", "nana", "nanas", "dame", "dames", "monsieur", "messieurs", "madame", "mesdames", "patient", "patiente", "patients", "patientes", "victime", "victimes", "vieux", "vieille", "vieilles", "bonhomme", "gars", "fiancé", "fiancée", "pote", "potes", "maman", "papa", "grand-mère", "grand-père", "grands-parents", "petit", "petite", "petits", "petites", "compagnon", "compagnons", "compagne", "compagnes", "champion", "championne", "champions", "championnes", "espion", "espions", "piéton", "piétons", "marin", "marins", "orphelin", "orphelins", "orpheline", "orphelines", "héroïne", "héroïnes", "coquin", "coquine", "mignon", "mignonne", "poussin", "poussins", "lion", "lions", "lionne", "mouton", "moutons", "cochon", "cochons", "poisson", "poissons", "dauphin", "dauphins", "pigeon", "pigeons"]);
        const C10_LIVING_SUFFIX = /(?:eur|euse|rice|ien|ienne|iste|ier|ière|ant|ante|ent|ente|ois|oise|ais|aise|ard|arde|ain|aine|é|ée|aire|logue|naute|crate|phile|phone)s?$/;
        // Public visé, juxtaposé sans « de » ni déterminant (« le service clients entreprises », « jeu libre
        // adultes », « l'espace adhérents ») : un nom pluriel qui ne s'accorde pas avec ce qui précède.
        const C10_AUDIENCE = new Set(["clients", "usagers", "utilisateurs", "abonnés", "adhérents", "membres", "entreprises", "particuliers", "professionnels", "adultes", "enfants", "jeunes", "seniors", "juniors", "débutants", "étudiants", "salariés", "collaborateurs", "partenaires", "fournisseurs", "visiteurs", "voyageurs", "familles", "retraités", "élèves", "parents", "candidats", "patients", "locataires", "propriétaires"]);
        // Couleurs composées (« bleu marine », « vert foncé ») : invariables.
        const C10_COLORS = new Set(["bleu", "vert", "rouge", "jaune", "gris", "rose", "noir", "blanc", "violet", "orange", "marron", "brun", "beige"]);
        const C10_COLOR_NOUNS = new Set(["marine", "ciel", "nuit", "roi", "pastel", "canard", "pétrole", "turquoise", "émeraude", "sapin", "bouteille", "olive", "anthracite", "acier", "sauge", "prune", "saumon", "corail", "lavande", "menthe", "pomme", "moutarde", "chocolat", "caramel", "ardoise", "perle", "électrique", "fluo", "souris", "tendre", "glacier", "lagon", "azur"]);
        const C10_COLOR_SHADES = { foncé: "foncé", foncée: "foncé", foncés: "foncé", foncées: "foncé", clair: "clair", claire: "clair", clairs: "clair", claires: "clair", pâle: "pâle", pâles: "pâle", vif: "vif", vive: "vif", vifs: "vif", vives: "vif", sombre: "sombre", sombres: "sombre" };
        // Pronoms « lequel » : forme selon le genre et le nombre.
        const C10_LEQUEL = { lequel: ["lequel", "m", "s"], laquelle: ["laquelle", "f", "s"], lesquels: ["lesquels", "m", "p"], lesquelles: ["lesquelles", "f", "p"], auxquels: ["auxquels", "m", "p"], auxquelles: ["auxquelles", "f", "p"], desquels: ["desquels", "m", "p"], desquelles: ["desquelles", "f", "p"] };
        const C10_LEQUEL_FORMS = { lequel: { "m:s": "lequel", "f:s": "laquelle", "m:p": "lesquels", "f:p": "lesquelles" }, auxquels: { "m:p": "auxquels", "f:p": "auxquelles" }, desquels: { "m:p": "desquels", "f:p": "desquelles" } };

        // --- Campagne 11 (15/12/2026) : repérage du sujet et du nom accordé ---
        // Mots qui ouvrent une relative ou une subordonnée dont le verbe peut être encore à venir.
        const C11AC_PENDING = new Set(["qui", "que", "qu'", "dont", "où", "lequel", "laquelle", "lesquels", "lesquelles", "si", "quand", "lorsque", "lorsqu'", "comme", "puisque", "puisqu'", "celui", "celle", "ceux", "celles", "quiconque"]);
        // Mots après lesquels le groupe nominal est sujet (« dont les effets », « où les emplois du temps »).
        const C11AC_OPENERS = new Set(["dont", "où", "combien", "pourquoi", "comment"]);
        // Compléments de temps placés en tête sans virgule (« Hier soir les voisins… »).
        const C11AC_TIME_LEADS = new Set(["hier", "demain", "désormais", "dorénavant", "maintenant", "soudain", "autrefois", "jadis", "aussitôt", "bientôt", "actuellement"]);
        // Noms qui ne font pas un sujet singulier fiable : collectifs et quantités (« la moitié des salariés
        // sont »), « ce genre de choses », noms de lieu des locutions (« le long des quais s'élèvent »).
        const C11AC_LOOSE_SINGULAR = new Set(["genre", "type", "sorte", "espèce", "style", "nombre", "reste", "ensemble", "part", "proportion", "pourcentage", "fraction", "long", "côté", "bout", "fond", "milieu", "centre", "sein", "bord", "travers", "cours", "lors", "haut", "bas", "dessus", "dessous", "total", "maximum", "minimum", "moyenne", "somme", "lot", "paquet", "kilo", "litre", "mètre", "foule", "intégralité", "quasi-totalité", "totalité", "essentiel", "gros", "restant", "plupart", "majorité", "minorité", "moitié", "partie", "quart", "tiers", "troupeau", "essaim", "meute", "horde", "armée", "flot", "cohorte", "ribambelle", "tripotée", "pléiade", "foultitude", "avalanche", "déluge", "multitude", "infinité", "myriade", "kyrielle", "nuée", "flopée"]);
        // Débuts d'incise entre virgules qui contiennent leur propre verbe (relative, subordonnée).
        const C11AC_INCISE_CLAUSES = new Set(["dont", "qui", "que", "qu'", "où", "lequel", "laquelle", "lesquels", "lesquelles", "auquel", "auxquels", "auxquelles", "duquel", "desquels", "desquelles", "quoique", "quoiqu'", "lorsque", "lorsqu'", "quand", "puisque", "puisqu'", "si"]);
        // Premier mot d'une locution « … que » (« bien qu'ils soient », « parce que », « alors que »).
        const C11AC_QUE_LOCUTIONS = new Set(["bien", "parce", "alors", "tandis", "depuis", "dès", "avant", "après", "pendant", "sans", "pour", "afin", "encore", "même"]);
        // Débuts d'incise sans verbe : prépositions, « quant à eux », « en revanche », « selon la mairie ».
        const C11AC_INCISE_PREPS = new Set(["selon", "malgré", "depuis", "après", "avant", "pendant", "durant", "dès", "parmi", "pour", "sans", "en", "par", "dans", "sur", "sous", "chez", "à", "au", "aux", "d'", "de", "quant", "grâce", "faute", "outre", "comme", "avec", "contrairement", "hormis", "sauf", "excepté", "vers", "jusqu'", "ainsi", "tout", "y", "plus", "autant"]);
        // Incises qui ajoutent quelqu'un au sujet (« Le directeur, ainsi que ses adjoints, sont partis » est
        // discuté) : pas de correction vers le singulier derrière elles.
        const C11AC_ADDITIVE = new Set(["comme", "avec", "ainsi", "outre", "plus", "autant", "tout", "y", "ni", "et", "ou", "voire", "de", "à", "au", "aux", "en", "accompagné", "accompagnée", "suivi", "suivie"]);
        // Pronoms toniques mis en relief entre virgules (« Les combats, eux, devienne… »).
        const C11AC_STRESSED = new Set(["eux", "elles", "lui", "elle", "eux-mêmes", "elles-mêmes", "lui-même", "elle-même"]);
        // Comparatifs : « que » qui les suit n'ouvre pas une proposition dont le sujet commande (« des enfants
        // plus grands que le fils des voisins sont venus »).
        const C11AC_COMPARATIVES = new Set(["plus", "moins", "aussi", "autant", "mieux", "pire", "pis", "meilleur", "meilleure", "meilleurs", "meilleures", "même", "mêmes", "autre", "autres", "tel", "telle", "tels", "telles", "davantage", "plutôt", "si", "tant", "tellement", "ailleurs", "ainsi"]);
        // Verbes qui restent au singulier devant un sujet pluriel inversé, ou qui ne sont pas des verbes ici
        // (« qu'importe les difficultés », « comme suit », « soit deux options »).
        const C11AC_FROZEN = new Set(["importe", "soit", "reste", "suit", "vive", "faut", "s'agit", "voici", "voilà"]);
        // Genre et nombre des pronoms sujets, pour savoir si un adjectif peut s'y rapporter (« :s » : genre inconnu).
        const C11AC_PRONOUN_AGREEMENT = { je: ":s", "j'": ":s", tu: ":s", il: "m:s", elle: "f:s", on: ":s|:p", nous: ":p", vous: ":s|:p", ils: "m:p", elles: "f:p", moi: ":s", toi: ":s", lui: "m:s", eux: "m:p" };
        // Verbes de mouvement conjugués avec « être », suivis d'un attribut du sujet (« arrivés tordus »).
        const C11AC_MOTION = new Set(["arriver", "revenir", "rentrer", "partir", "repartir", "sortir", "ressortir", "tomber", "retomber", "retourner", "venir", "parvenir"]);
        // Locutions « faire + nom » : le nom nu montre que « fait » est le verbe (« Les comédiens, tous issus du
        // conservatoire, fait preuve d'une belle énergie »).
        const C11AC_FAIRE_NOUNS = new Set(["preuve", "partie", "face", "attention", "confiance", "peur", "mal", "semblant", "appel", "état", "office", "place", "écho", "honneur", "défaut", "foi", "fausse", "signe", "mine", "fortune", "faillite", "grève", "carrière", "surface", "irruption", "obstacle", "allusion"]);
        // Verbes de présence, qui se placent volontiers devant leur sujet (« Sur le mur sont accrochées des
        // photos », « Restent les détails »).
        const C11AC_PRESENCE = new Set(["être", "rester", "venir", "arriver", "passer", "exister", "manquer", "suivre", "figurer", "apparaître", "régner", "subsister", "demeurer", "survenir", "intervenir", "naître", "mourir", "partir", "commencer", "débuter", "pousser", "traîner", "dormir", "vivre", "habiter", "loger", "siéger", "trôner", "pendre", "flotter", "souffler", "tomber", "entrer", "sortir", "jouer"]);

        // R1. Sujet pluriel séparé de son verbe par des compléments où figurent un nom technique, un
        //     nom propre, une adresse, un sigle, un nombre ou une parenthèse : « les certificats SSL du
        //     domaine intranet.example.fr expire » → expirent ; « Les alertes de la sonde CPU sur srv-sql01
        //     se déclenche » → déclenchent ; « les deux postes (PC-SEC-01 et PC-SEC-02) tournait » →
        //     tournaient ; « Ses deux frères, venus de Bordeaux, l'attendait » → l'attendaient ; « et les
        //     données était cohérentes » → étaient. Deux sujets coordonnés valent un pluriel : « la
        //     messagerie et l'accès aux serveurs fonctionne » → fonctionnent. Avec un verbe attributif,
        //     l'adjectif suit : « Ses résultats en mathématiques reste cependant fragile » → restent,
        //     fragiles. Le groupe ouvre la proposition (début de phrase, après une locution suivie d'une
        //     virgule, après « mais », « que », « si »… ; après « et » seulement derrière une virgule ou
        //     un verbe, et jamais devant « des » ni après « dét. + nom » : « l'eau des lacs et des rivières
        //     est douce », « qui frappe sa femme et ses enfants est » restent). Groupe en tête de phrase et
        //     verbe collé (« Les serveurs était ») : c'est la règle de Grammalecte ; la nôtre ne fait que
        //     classer ses corrections (« Les horaires reste inchangés » → restent d'abord).
        //     Le verbe n'est ni un nom ou un adjectif qui prolongerait le groupe (« les taux domestiques »,
        //     « sur le bouclier arrière, visibles »), ni un participe (« dit »). Épargnés : « la plupart des
        //     gens pensent », « une dizaine de personnes est venue » (collectifs), « Les jours de pluie,
        //     Marc reste » (moment), « le serveur srv-logs », « la buse de 0,4 mm s'est usée ».
        // R2. Relatif « qui » collé à un groupe pluriel ou à un nombre : « les tests qui échouait »,
        //     « sauf deux qui était épinglé » → échouaient, étaient ; à un groupe au singulier, un verbe à
        //     la 1re ou 2e personne : « le réglage de la première couche, qui étais » → était. Le groupe
        //     est complément direct d'un verbe ou ouvre la proposition, sinon le relatif peut reprendre un
        //     nom placé plus haut : épargnés « l'un des serveurs qui tombe », « la liste des fichiers qui
        //     est jointe », « une expression utilisée dans les mathématiques qui signifie » ; mais « les
        //     poils de nos chats, qui était » (les deux noms au pluriel) → étaient. Épargnés aussi :
        //     « un sur deux qui réussit », « c'est moi qui ai », « nous savons tous les deux qui a fait
        //     ça » (interrogative), « qui sait », « Notre Père qui es aux cieux » (2e personne seule).
        // R3. « avoir l'air » + adjectif, quand le sujet est une chose : « Les loyers ont l'air très
        //     élevé » → élevés (« les enfants ont l'air fatigué » reste : accord possible avec « air »).
        // R4. Deux adjectifs coordonnés après un même nom : « Salle propre et bien équipé » → équipée.
        //     Après un verbe, l'adjectif collé à un groupe pluriel (article, pas complément d'un nom placé
        //     plus haut) : « définir des zones précise à éviter » → précises (« précise » est aussi un verbe).
        // R5. « tout » déterminant : « tout la journée », « tout modification » → toute, « tout les URL »
        //     → toutes ; « Tous prélèvement effectué… sera contesté » → Tout. « neuf heures et demi » →
        //     demie, « deux ans et demie » → demi ; « bonnes fêtes de fin d'années » → d'année.
        // R6. Couleurs composées invariables : « des chaises bleues marine » → bleu marine en tête ; « en
        //     vert sauge » est juste (Grammalecte proposait « verte »). Accords que Grammalecte fait à
        //     tort : « rentraient le soir couverts de sable », « rentrée chaque soir enchantée » (l'adjectif
        //     va avec le sujet, pas avec « soir ») ; « le service clients entreprises », « jeu libre
        //     adultes » (public juxtaposé).
        // R7. « Quels quartier de Tokyo… » : Grammalecte hésite entre « Quel quartier » et « Quels
        //     quartiers » ; sans verbe au singulier qui tranche, le nom au pluriel passe en tête.
        // R8. « ces quatre années, durant lesquels » → lesquelles : « lequel » prend le genre et le nombre
        //     du nom repris, quand aucun autre nom de la phrase ne lui convient.
        // Campagne 11 (15/12/2026) : R1 cherche aussi le sujet au singulier (« Le montant total des demandes
        //     s'élèvent » → s'élève ; jamais derrière « et », « comme », un comparatif, ni avec un collectif) et
        //     « N d'entre eux » ; il franchit les incises entre virgules (relative, subordonnée, pronom tonique,
        //     complément, participe : « Mes deux enfants, dont le plus jeune n'a que deux ans, dort »), les
        //     relatives sans virgule (« Les journaux que m'a transmis l'équipe réseau montre ») et les
        //     compléments énumérés ; le groupe sujet s'ouvre aussi après « dont », « où », « combien »,
        //     « pourquoi », « comment », un complément de temps (« Hier soir les voisins faisait ») ou une
        //     proposition complète suivie d'une virgule. L'attribut suit le sujet même quand le verbe est juste
        //     (« Les feuilles du bas sont toutes noir » → noires). R2 reprend le groupe mis en relief d'une
        //     phrase clivée (« Ce sont les règles d'Outlook qui pose » → posent) et corrige la 1re ou 2e
        //     personne après une suite de noms au singulier (« la facture du mois de novembre, qui
        //     comprends » → comprend). Voir aussi campagne11Accords.
        // Outils de la campagne 10 sur la ligne découpée en mots (bornes de phrase, groupes nominaux, sujets,
        // verbes conjugués) : partagés par campagne10Accords et campagne11Accords (campagne 11, 15/12/2026).
        function c10AccordsTools(tokens) {
            const text = (k) => tokens[k]?.lower ?? "";
            const adjacent = (a, b) => !!a && !!b && a.end === b.start;
            const finiteRe = /:V[^/]*:(Ip|Iq|Is|If|K|Sp)/;
            const pureFinite = (t) => !!t && !t.punct && has(t, finiteRe) && !has(t, /:[NAQWGRDBM]/);
            const unknownWord = (t) => !!t && !t.punct && morph(t).length === 0 && /^\p{Ll}/u.test(t.text);
            const genderOf = (t) => {
                const nouns = morph(t).filter((m) => /:N/.test(m));
                return !nouns.length ? null : nouns.every((m) => /:f/.test(m)) ? "f" : nouns.every((m) => /:m/.test(m)) ? "m" : null;
            };
            const adjReadings = (t) => morph(t).filter((m) => /:[AQ]/.test(m));
            const agrees = (t, gender, number) => adjReadings(t).some((m) => (!gender || new RegExp(`:[${gender}e]:`).test(m)) && new RegExp(`:[${number}i]`).test(m));
            const ownGender = (t) => (adjReadings(t).every((m) => /:f/.test(m)) ? "f" : "m");
            const isNumber = (t) => !!t && ((NUMBER_WORDS_FR.has(t.lower) && t.lower !== "neuf") || (/^\d+$/.test(t.text) && Number(t.text) >= 2));
            const labelOf = (from, to) => tokens.slice(from, to + 1).map((t) => t.text).join(" ").replace(/' /g, "'");
            // Fin de phrase : « . ! ? ; : … », sauf la ponctuation collée des deux côtés (nom technique).
            const boundary = (k) => {
                const t = tokens[k];
                if (!t || !t.punct) {
                    return false;
                }
                const right = tokens[k + 1];
                if (/^[.:]$/.test(t.text) && adjacent(tokens[k - 1], t) && adjacent(t, right) && !tokens[k - 1].punct && (!right.punct || C10_INNER.test(right.text))) {
                    return false;
                }
                return /^[.!?;:…«»"“”()[\]•–—*-]$/.test(t.text);
            };
            const sentenceStart = (k) => {
                let s = k;
                while (s > 0 && !boundary(s - 1)) {
                    s--;
                }
                return s;
            };
            const sentenceEnd = (k) => {
                let e = k;
                while (e < tokens.length && !boundary(e)) {
                    e++;
                }
                return e;
            };
            // Nom technique qui commence en k (srv-sql01, intranet.example.fr, @gmail.com, C:\Temp,
            // `utils.ts`, srv-logs) : indice après, ou -1.
            const techEnd = (k) => {
                let n = k;
                let inner = false;
                let mixed = false;
                let words = 0;
                while (n < tokens.length && (n === k || adjacent(tokens[n - 1], tokens[n]))) {
                    const u = tokens[n];
                    if (u.punct) {
                        if (!C10_INNER.test(u.text)) {
                            break;
                        }
                        if (u.text !== "`" && !(adjacent(u, tokens[n + 1]) && (!tokens[n + 1].punct || C10_INNER.test(tokens[n + 1].text)))) {
                            break;  // point final collé (« srv01. »)
                        }
                        inner = inner || u.text !== "`";
                    } else {
                        words++;
                        if ((/\d/.test(u.text) && /\p{L}/u.test(u.text)) || (morph(u).length === 0 && /-/.test(u.text))) {
                            mixed = true;
                        }
                    }
                    n++;
                }
                return words > 0 && (inner || mixed) ? n : -1;
            };
            const nominal = (t) => !!t && !t.punct && has(t, /:N/) && !has(t, /:[GRDWB]/) && !PREPOSITIONS.has(t.lower);
            const nounLike = (t) => !!t && !t.punct && (has(t, /:N/) || isAcronym(t) || (unknownWord(t) && t.text.length > 2));
            // Après un nom : adjectifs ou participes (qui ne sont pas des verbes conjugués), sigles, noms
            // techniques, numéros, nom juxtaposé (« la sonde CPU », « le domaine intranet.example.fr »,
            // « le bâtiment 3 », « l'équipe projet », « les appartements côté nord »).
            const nounTailEnd = (j) => {
                let appositions = 0;
                for (let g = 0; g < 4 && tokens[j]; g++) {
                    const t = tokens[j];
                    const te = techEnd(j);
                    if (te > 0) {
                        j = te;
                    } else if (t.punct) {
                        break;
                    } else if (isAcronym(t) || /^\d+$/.test(t.text)) {
                        j++;
                    } else if (appositions < 2 && has(t, /:N/) && !has(t, /:[VAQGRDWBM]/) && /^\p{Ll}/u.test(t.text) && !C10_LIVING.has(t.lower)) {
                        appositions++;
                        j++;
                    } else if (has(t, /:[AQ]/) && !has(t, finiteRe) && !has(t, /:[GRDWB]/) && !/^\p{Lu}/u.test(t.text)) {
                        j++;
                    } else if (/^\p{Lu}/u.test(t.text) && morph(t).length && morph(t).every((m) => /^>\p{Lu}/u.test(m) && /:[NA]/.test(m) && !/:M/.test(m))) {
                        j++;  // campagne 11 : nom commun qui s'écrit avec une majuscule (« des bornes Wi-Fi »)
                    } else {
                        break;
                    }
                }
                return j;
            };
            // Groupe nominal sans son déterminant, qui commence en k (« deux autres disques », « sonde
            // CPU ») : { head, end } ou null.
            const groupBody = (k) => {
                let j = k;
                for (let g = 0; g < 3 && tokens[j] && !tokens[j].punct; g++) {
                    const t = tokens[j];
                    const after = tokens[j + 1];
                    // Campagne 11 : deux mots qui sont chacun nom et adjectif (« le montant total », « la
                    // dernière réuinon » mal tapée) : le premier est le nom, sauf adjectif qui se place devant.
                    const nounThenAdjective = has(t, /:N/) && has(after, /:A/) && !C10_PRENOMINAL.test(t.lower);
                    const beforeNoun = after && !after.punct && (has(after, /:N/) || unknownWord(after)) && (!has(after, finiteRe) || C10_PRENOMINAL.test(t.lower)) && !nounThenAdjective;
                    if (isNumber(t) || ["quelque", "autre", "autres"].includes(t.lower) || (has(t, /:A/) && !has(t, finiteRe) && beforeNoun)) {
                        j++;
                    } else {
                        break;
                    }
                }
                const head = tokens[j];
                if (!head || head.punct) {
                    return null;
                }
                if (nounLike(head)) {
                    return { head: j, end: nounTailEnd(j + 1) };
                }
                const te = techEnd(j);
                return te > 0 ? { head: j, end: nounTailEnd(te) } : null;
            };
            // Un complément du nom ou un complément prépositionnel qui commence en j : indice après, ou -1.
            const complementEnd = (j) => {
                const t = tokens[j];
                if (!t || t.punct) {
                    return -1;
                }
                if (["du", "des", "au", "aux"].includes(t.lower)) {
                    return groupBody(j + 1)?.end ?? -1;
                }
                if (!["de", "d'"].includes(t.lower) && !C10_PREPOSITIONS.has(t.lower)) {
                    return -1;
                }
                const k = j + 1;
                const u = tokens[k];
                if (!u || (u.punct && techEnd(k) < 0)) {
                    return -1;
                }
                if (ALL_DETS.has(u.lower) || QUANTITY_DETS.has(u.lower)) {
                    const body = groupBody(k + 1);
                    if (body) {
                        return body.end;
                    }
                }
                const te = techEnd(k);
                if (te > 0) {
                    return nounTailEnd(te);
                }
                if (isAcronym(u) || /^\d+$/.test(u.text)) {
                    return nounTailEnd(k + 1);
                }
                if (/^\p{Lu}/u.test(u.text)) {
                    return nounTailEnd(k + 1);  // « de Marc », « chez Orange »
                }
                if (has(u, /:N/) && !has(u, /:[GRDB]/) && !["avoir", "être"].includes(u.lower)) {  // (pas « d'avoir enfreint », campagne 11)
                    return nounTailEnd(k + 1);  // « de production », « en mathématiques »
                }
                return -1;
            };
            // Noms qui ne font pas un sujet ou un antécédent fiable : collectifs (« la plupart », « une dizaine »),
            // pronoms (« les uns »), sigles, noms propres, symboles (« 4 mm »).
            const looseHead = (t) => {
                const bare = t.lower.replace(/[sx]$/, "");
                return COLLECTIVE.has(bare) || COLLECTIVE_FR.has(bare) || COLLECTIVE_FR.has(t.lower)
                    || ["un", "une", "uns", "unes", "autre", "autres", "tiers", "quarts", "dizaines", "centaines", "milliers", "millions", "milliards", "sortes", "types", "genres", "espèces"].includes(t.lower)
                    || isAcronym(t) || /^\p{Lu}/u.test(t.text) || has(t, /:M/) || has(t, /;S/) || t.text.length <= 2;
            };
            // Sujet : pas non plus un nom de moment (« Les jours de pluie, Marc reste »).
            const excludedHead = (t) => looseHead(t) || TIME_NOUNS.has(t.lower) || TIME_NOUNS.has(t.lower.replace(/[sx]$/, ""));
            // Groupe qui commence en k : { head, end, number } ou null. Un adjectif du groupe qui ne
            // s'accorde pas (« les virements instantané ne fonctionne ») : Grammalecte corrige le groupe et le
            // verbe ensemble, on le laisse faire.
            const groupAt = (k, dets) => {
                const det = tokens[k];
                if (!det || !(dets.has(det.lower) || (dets === C10_PLURAL_DETS && isNumber(det)))) {
                    return null;
                }
                const body = groupBody(k + 1);
                if (!body) {
                    return null;
                }
                const head = tokens[body.head];
                const nouns = morph(head).filter((m) => /:N/.test(m));
                const plural = C10_PLURAL_DETS.has(det.lower) || isNumber(det);
                const number = plural ? "p" : "s";
                const fits = plural ? nouns.some((m) => /:[pi]/.test(m)) && !nouns.some((m) => /:s/.test(m)) : nouns.some((m) => /:[si]/.test(m)) && !nouns.some((m) => /:p/.test(m));
                if (!nouns.length || !fits || excludedHead(head) || has(head, /:[GRDW]/)) {
                    return null;
                }
                if (tokens.slice(body.head + 1, body.end).some((t) => !t.punct && adjReadings(t).length && !agrees(t, null, number))) {
                    return null;
                }
                return { head: body.head, end: body.end, number };
            };
            // Groupe sujet qui commence en k : « les certificats SSL », « tous les postes », « la messagerie
            // et l'accès » (deux groupes coordonnés) : { head, end, label, gender } ou null.
            const pluralSubject = (k) => {
                let j = k;
                if (["tous", "toutes"].includes(text(j))) {
                    j++;
                }
                const group = groupAt(j, C10_PLURAL_DETS);
                if (group) {
                    return { head: group.head, end: group.end, label: labelOf(k, group.head), gender: genderOf(tokens[group.head]) };
                }
                // Deux groupes coordonnés, le premier collé à « et » (« la qualité de l'eau et des services »
                // reste : « et » y coordonne deux compléments).
                const first = groupAt(k, C10_SINGULAR_DETS) ?? groupAt(k, C10_DEFINITE_PLURAL);
                if (!first || text(first.end) !== "et" || ["du", "des", "de", "d'"].includes(text(first.end + 1))) {
                    return null;
                }
                const second = groupAt(first.end + 1, C10_SINGULAR_DETS) ?? groupAt(first.end + 1, C10_DEFINITE_PLURAL);
                if (!second) {
                    return null;
                }
                const genders = [genderOf(tokens[first.head]), genderOf(tokens[second.head])];
                return { head: second.head, end: second.end, label: labelOf(k, second.head), gender: genders.every((g) => g === "f") ? "f" : genders.every((g) => g) ? "m" : null, coordinated: true };
            };
            // Le groupe qui commence en k ouvre-t-il une proposition ?
            const opensClause = (k) => {
                if (k === 0 || boundary(k - 1)) {
                    return true;
                }
                const before = tokens[k - 1];
                if (["et", "ou"].includes(before.lower)) {
                    // « …, et les données était » ; « …par semaine et ces coupures me pose » (un verbe avant,
                    // un déterminant défini) ; pas « l'eau des lacs et des rivières est » (compléments coordonnés).
                    const s0 = sentenceStart(k - 1);
                    const verbBefore = tokens.slice(s0, k - 1).some((t) => pureFinite(t) || AVOIR_FORMS.has(t.lower) || BE_FORMS.has(t.lower));
                    const det = ["tous", "toutes"].includes(text(k)) ? text(k + 1) : text(k);
                    // Mais « qui frappe sa femme et ses enfants est » : « et » coordonne deux compléments.
                    const nounBefore = nominal(tokens[k - 2]) && (ALL_DETS.has(text(k - 3)) || (has(tokens[k - 3], /:A/) && ALL_DETS.has(text(k - 4))));
                    // Campagne 11 : un nom juste avant « et » n'empêche pas une nouvelle proposition quand rien,
                    // depuis le début de la phrase, n'ouvre une relative ou une subordonnée dont le verbe serait
                    // encore à venir (« Le gymnase sera fermé pendant les vacances et les entraînements reprenne
                    // le 5 janvier » → reprennent ; « Celui qui frappe sa femme et ses enfants est » reste).
                    const pendingClause = tokens.slice(s0, k - 1).some((t) => C11AC_PENDING.has(t.lower));
                    return text(k - 2) === "," || (verbBefore && C10_DEFINITE_PLURAL.has(det) && (!nounBefore || !pendingClause));
                }
                if (C10_OPENERS.has(before.lower)) {
                    return true;
                }
                // Campagne 11 : « dont », « où », « combien », « pourquoi », « comment » ouvrent une proposition
                // dont le groupe qui suit est le sujet (« une réforme dont les effets nous inquiète », « une
                // époque où les emplois du temps se faisait ») ; « comme » aussi, s'il ouvre lui-même la
                // proposition (« Comme les enfants dort… », pas « un sport comme les échecs demande »).
                if (C11AC_OPENERS.has(before.lower) || (before.lower === "comme" && (k < 2 || boundary(k - 2) || text(k - 2) === "," || C10_OPENERS.has(text(k - 2))))) {
                    return true;
                }
                // Campagne 11 : complément de temps sans virgule en tête (« et ce matin les merles avait »,
                // « Hier soir les voisins faisait »).
                if (c11acTimeLead(k)) {
                    return true;
                }
                // Virgule décimale (« 0,4 mm ») : pas une coupure.
                if (before.text !== "," || (adjacent(tokens[k - 2], before) && adjacent(before, tokens[k]) && /^\d/.test(tokens[k].text))) {
                    return false;
                }
                // Campagne 11 : groupe défini au pluriel après une virgule qui suit une proposition complète
                // (« Mes tomates ont attrapé le mildiou, les feuilles du bas sont… ») : nouvelle proposition
                // juxtaposée ; le verbe, s'il vient, est le sien.
                if (C10_DEFINITE_PLURAL.has(["tous", "toutes"].includes(text(k)) ? text(k + 1) : text(k)) && tokens.slice(sentenceStart(k - 1), k - 1).some((t) => pureFinite(t) || AVOIR_FORMS.has(t.lower) || BE_FORMS.has(t.lower))) {
                    return true;
                }
                // « Pour info, les certificats… », « Depuis ce matin, les mails… » : locution sans verbe
                // conjugué ni autre virgule ; « Quand il pleut, les rues… » : subordonnée en tête.
                const s0 = sentenceStart(k - 1);
                const lead = tokens.slice(s0, k - 1);
                if (lead.some((t) => t.text === ",")) {
                    return false;
                }
                const subordinate = ["quand", "si", "s'", "lorsque", "lorsqu'", "comme", "puisque", "puisqu'", "dès", "après", "avant", "pendant", "bien", "même"].includes(lead[0]?.lower);
                return lead.length > 0 && (subordinate || !lead.some((t) => pureFinite(t)));
            };
            // Verbe conjugué à la personne « 3s » (3e du singulier, sans forme du pluriel) ou « 12 » (1re
            // ou 2e personne seulement) : son entrée, ou null.
            const verbEntry = (t, persons) => {
                if (!t || t.punct || /^\p{Lu}/u.test(t.text)) {
                    return null;
                }
                const all = morph(t);
                const finite = all.filter((m) => finiteRe.test(m));
                const entries = persons === "3s" ? finite.filter((m) => /:3s/.test(m)) : finite.filter((m) => /:[12][sp]/.test(m));
                if (persons === "12" && !finite.some((m) => /:1[sp]/.test(m))) {
                    return null;  // « Notre Père qui es aux cieux » : on s'adresse à lui
                }
                // « soit » (aussi conjonction), « est » (aussi nom) : formes d'« être » et d'« avoir », toujours des verbes ici.
                const auxiliary = BE_FORMS.has(t.lower) || AVOIR_FORMS.has(t.lower);
                if (!entries.length || all.some((m) => /:V/.test(m) && /:3p/.test(m)) || (!auxiliary && all.some((m) => /:[GRDWBM]/.test(m.split("/")[1] ?? "")))
                    || (persons === "12" && finite.some((m) => /:3s/.test(m)))) {
                    return null;
                }
                const order = (m) => TENSE_ORDER.indexOf(/:(Ip|Iq|Is|If|K|Sp)/.exec(m)[1]);
                return entries.sort((a, b) => order(a) - order(b))[0];
            };
            const singularVerb = (t) => verbEntry(t, "3s");
            // Mot qui peut gouverner un complément direct placé juste après : verbe conjugué (pas un nom,
            // sauf après son sujet : « il reste des fichiers »), participe d'un temps composé, infinitif.
            const verbish = (b) => {
                const t = tokens[b];
                if (!t || t.punct) {
                    return false;
                }
                if (has(t, finiteRe) && (!has(t, /:N/) || SUBJECTS.has(text(b - 1)) || ["y", "en", "ne", "n'", "se", "s'", "me", "m'", "te", "t'", "lui", "leur"].includes(text(b - 1)))) {
                    return true;
                }
                // (« le support à reçu des appels » : « à » mis pour « a ».)
                const auxBefore = AVOIR_FORMS.has(text(b - 1)) || BE_FORMS.has(text(b - 1)) || (text(b - 1) === "à" && !SUBJECTS.has(text(b - 2)) && nominal(tokens[b - 2]));
                return (has(t, /:Q/) && (auxBefore || (!has(t, /:N/) && !nominal(tokens[b - 1])))) || (has(t, /:Y/) && !has(t, /:N/));
            };
            // Un groupe placé après b est-il complément direct, sujet ou attribut (et non complément d'un
            // nom placé plus haut) ?
            const opensGroup = (b) => b < 0 || boundary(b) || tokens[b].text === "," || ["et", "ou", "mais", "que", "qu'", "sauf", "excepté", "hormis", "voici", "voilà", "dont"].includes(text(b)) || verbish(b);
            // Groupe « dét. (nombre, adj.) nom (adj.) » qui finit en end : { det, head, number } ou null.
            const groupBefore = (end) => {
                let h = end;
                // (Campagne 11 : aussi un adjectif qui peut être un nom, derrière un nom qui n'est que nom :
                // « Mes missions actuelles, qui consiste » → consistent.)
                for (let g = 0; g < 2 && h > 0 && has(tokens[h], /:[AQ]/) && (!has(tokens[h], /:N/) || (has(tokens[h], /:A/) && nominal(tokens[h - 1]) && !has(tokens[h - 1], /:[AQ]/))) && !has(tokens[h], finiteRe); g++) {
                    h--;
                }
                const head = tokens[h];
                if (!head || head.punct || looseHead(head) || has(head, /:[GRDWB]/)) {
                    return null;
                }
                const nouns = morph(head).filter((m) => /:N/.test(m));
                const number = nouns.length && nouns.every((m) => /:[pi]/.test(m)) && nouns.some((m) => /:p/.test(m)) ? "p"
                    : nouns.length && nouns.every((m) => /:s/.test(m)) ? "s" : null;
                if (!number) {
                    return null;
                }
                // Adjectifs postposés accordés avec le nom (sinon : faute d'accord dans le groupe, on s'abstient).
                if (tokens.slice(h + 1, end + 1).some((t) => !agrees(t, null, number))) {
                    return null;
                }
                let s = h - 1;
                for (let g = 0; g < 3 && s > 0 && (isNumber(tokens[s]) || ["autres", "quelque", "autre"].includes(text(s)) || (has(tokens[s], /:A/) && !has(tokens[s], finiteRe) && agrees(tokens[s], null, number))); g++) {
                    s--;
                }
                const det = text(s);
                if (s >= h) {
                    return null;
                }
                const pluralDet = C10_PLURAL_DETS.has(det) || ["aux", "de", "d'"].includes(det);
                const singularDet = C10_SINGULAR_DETS.has(det) || ["du", "au"].includes(det);
                if ((number === "p" && !pluralDet) || (number === "s" && !singularDet)) {
                    return null;
                }
                if (["de", "d'"].includes(det) && s !== h - 1) {
                    return null;  // « de » nu, seulement collé au nom (« des appels de clients »)
                }
                return { det: s, head: h, number };
            };
            // --- Campagne 11 (15/12/2026) : repérage du sujet, partagé par R1 et campagne11Accords ---
            // Complément de temps en tête de proposition, sans virgule, juste avant k : « Hier soir »,
            // « ce matin », « lundi », « désormais » (« et ce matin les merles avait »).
            const c11acTimeLead = (k) => {
                let p = k - 1;
                if (p < 0 || tokens[p].punct) {
                    return false;
                }
                if (TIME_NOUNS.has(text(p)) && ["ce", "cet", "cette", "hier", "demain", "chaque"].includes(text(p - 1))) {
                    p--;
                } else if (!C11AC_TIME_LEADS.has(text(p)) && !C10_DAYS.has(text(p))) {
                    return false;
                }
                return p === 0 || boundary(p - 1) || C10_OPENERS.has(text(p - 1));
            };
            // Groupe nominal qui commence en k, avec ses compléments (« l'équipe réseau », « le technicien du
            // service », « Marie ») : indice après, ou -1.
            const c11acGroupEnd = (k) => {
                const t = tokens[k];
                if (!t || t.punct) {
                    return -1;
                }
                let e = -1;
                if (ALL_DETS.has(t.lower) || QUANTITY_DETS.has(t.lower) || isNumber(t) || ["du", "des"].includes(t.lower)) {
                    e = groupBody(k + 1)?.end ?? -1;
                } else if (/^\p{Lu}\p{Ll}/u.test(t.text) && (has(t, /:M/) || unknownWord({ ...t, text: t.lower }))) {
                    e = nounTailEnd(k + 1);
                }
                for (let g = 0; e > 0 && g < 3; g++) {
                    const c = complementEnd(e);
                    if (c < 0) {
                        break;
                    }
                    e = c;
                }
                return e;
            };
            // Ce qui peut suivre le verbe d'une relative avant le verbe principal : adverbes, participes (après
            // un auxiliaire), infinitifs, compléments de temps, groupes nominaux et prépositionnels.
            const c11acClauseTail = (k, auxiliary, objects) => {
                for (let g = 0; g < 7; g++) {
                    const t = tokens[k];
                    if (!t || t.punct) {
                        break;
                    }
                    const adverb = ((C10_ADVERBS.has(t.lower) && t.lower !== "un") || C10_ADVERB_WORDS.has(t.lower) || c10MentAdverb(t) || C11AC_TIME_LEADS.has(t.lower) || (isAdverb(t) && !has(t, /:[NVAQY]/)));
                    if (adverb || (auxiliary && has(t, /:Q/) && !BE_FORMS.has(t.lower)) || (has(t, /:Y/) && !has(t, finiteRe))) {
                        k++;
                        continue;
                    }
                    // « hier soir », « ce matin », « lundi ».
                    if (TIME_NOUNS.has(t.lower) && (["ce", "cet", "cette", "hier", "demain"].includes(text(k - 1)) || C10_DAYS.has(t.lower))) {
                        k++;
                        continue;
                    }
                    if (["ce", "cet", "cette"].includes(t.lower) && TIME_NOUNS.has(text(k + 1))) {
                        k++;
                        continue;
                    }
                    let c = complementEnd(k);
                    if (c < 0 && ["pendant", "durant", "avant", "après", "lors", "dès", "malgré", "selon", "parmi", "auprès", "jusqu'"].includes(t.lower)) {
                        c = c11acGroupEnd(["de", "d'"].includes(text(k + 1)) ? k + 2 : k + 1);
                    }
                    if (c < 0 && objects && !CLITICS.has(t.lower)) {
                        c = c11acGroupEnd(k);
                    }
                    if (c < 0 && objects && (["le", "la", "les", "l'"].includes(t.lower) || (t.lower === "leur" && has(tokens[k + 1], /:N[^/]*:[si]/))) && !has(tokens[k + 1], finiteRe)) {
                        c = c11acGroupEnd(k);
                    }
                    if (c < 0) {
                        break;
                    }
                    k = c;
                }
                return k;
            };
            // Relative sans virgule qui commence en j (« que m'a transmis l'équipe réseau », « qui m'a été
            // appliquée », « que j'ai commandés pour le réseau HO ») : indice du mot qui la suit, ou -1. Le
            // sujet de la relative est un pronom, un groupe nominal placé devant le verbe, ou inversé après lui.
            const c11acRelative = (j) => {
                const w = text(j);
                if (!["qui", "que", "qu'", "dont", "où"].includes(w)) {
                    return -1;
                }
                let k = j + 1;
                let subjectFound = w === "qui";
                if (!subjectFound && ["je", "j'", "tu", "il", "elle", "on", "nous", "vous", "ils", "elles"].includes(text(k))) {
                    k++;
                    subjectFound = true;
                } else if (!subjectFound) {
                    const g = c11acGroupEnd(k);
                    if (g > 0) {
                        k = g;
                        subjectFound = true;
                    }
                }
                for (let c = 0; c < 4 && CLITICS.has(text(k)); c++) {
                    k++;
                }
                const verb = tokens[k];
                if (!verb || verb.punct || !(has(verb, finiteRe) || AVOIR_FORMS.has(verb.lower) || BE_FORMS.has(verb.lower))) {
                    return -1;
                }
                const auxiliary = AVOIR_FORMS.has(verb.lower) || BE_FORMS.has(verb.lower) || morph(verb).some((m) => /:V/.test(m) && C10_MODALS.has(lemmaOf(m)));
                k = c11acClauseTail(k + 1, auxiliary, false);
                if (!subjectFound) {
                    const g = c11acGroupEnd(k);
                    if (g < 0) {
                        return -1;
                    }
                    k = g;
                }
                return c11acClauseTail(k, false, true);
            };
            // Incise entre virgules qui commence en j (la virgule) : relative ou subordonnée (« , dont le plus
            // jeune n'a que deux ans, », « , bien qu'ils soient corrects, », « , parmi lesquels de nombreuses
            // personnes âgées, »), pronom tonique (« , eux, »), complément ou adverbe sans verbe (« , selon la
            // mairie, », « , en revanche, »), adjectif ou participe accordé avec le sujet (« , tous issus du
            // conservatoire, »). Indice après la virgule qui la ferme, ou -1. Derrière un sujet au singulier,
            // pas d'incise qui ajoute quelqu'un (« Le directeur, ainsi que ses adjoints, sont » est discuté).
            const c11acIncise = (j, number) => {
                const first = tokens[j + 1];
                if (tokens[j]?.text !== "," || !first || first.punct) {
                    return -1;
                }
                const f = first.lower;
                if (number === "s" && (C11AC_ADDITIVE.has(f) || /^(?:accompagnée?s?|suivie?s?|entourée?s?|aidée?s?)$/.test(f))) {
                    return -1;
                }
                const clause = C11AC_INCISE_CLAUSES.has(f) || (C11AC_QUE_LOCUTIONS.has(f) && ["que", "qu'"].includes(text(j + 2))) || (f === "même" && ["si", "s'"].includes(text(j + 2)))
                    || (C11AC_INCISE_PREPS.has(f) && /^(?:lequel|laquelle|lesquels|lesquelles)$/.test(text(j + 2))) || (f === "comme" && number === "p");
                let a = j + 1;
                if (["tous", "toutes", "tout"].includes(f) && number === "p") {
                    a++;
                }
                while (tokens[a] && (C10_ADVERBS.has(text(a)) || c10MentAdverb(tokens[a])) && a - j <= 3 && has(tokens[a + 1], /:[AQ]/)) {
                    a++;
                }
                const apposition = !!tokens[a] && has(tokens[a], /:[AQ]/) && !has(tokens[a], finiteRe) && !has(tokens[a], /:[GRDWB]/) && agrees(tokens[a], null, number);
                const stressed = C11AC_STRESSED.has(f) && (number === "p") === ["eux", "elles", "eux-mêmes", "elles-mêmes"].includes(f);
                const adverbial = C11AC_INCISE_PREPS.has(f) || (isAdverb(first) && !has(first, /:[NVAQ]/)) || c10MentAdverb(first);
                if (!clause && !apposition && !stressed && !adverbial) {
                    return -1;
                }
                let c = j + 2;
                while (c < tokens.length && c - j <= 16 && tokens[c].text !== "," && !boundary(c) && tokens[c].text !== "(") {
                    // (« il y a » = depuis : « , rédigés il y a plus de cinq ans, ».)
                    const ago = text(c) === "a" && text(c - 1) === "y" && text(c - 2) === "il";
                    if (!clause && !ago && (pureFinite(tokens[c]) || AVOIR_FORMS.has(text(c)) || BE_FORMS.has(text(c)))) {
                        return -1;
                    }
                    c++;
                }
                if (tokens[c]?.text !== "," || (stressed && c - j > 4) || !tokens[c + 1] || tokens[c + 1].punct) {
                    return -1;
                }
                return c + 1;
            };
            // Sujets pluriels que Grammalecte ne voit pas : « Deux d'entre eux », « Plusieurs d'entre elles »,
            // « La plupart d'entre nous » ; nom absent du dictionnaire après un déterminant pluriel (« Les devs »).
            const c11acPluralSubject = (k) => {
                const t = tokens[k];
                const n = t.lower === "la" && text(k + 1) === "plupart" ? k + 1 : k;
                const quantity = isNumber(tokens[n]) || ["plusieurs", "certains", "certaines", "beaucoup", "plupart", "quelques-uns", "quelques-unes", "nombre"].includes(text(n));
                if (quantity && text(n + 1) === "d'" && text(n + 2) === "entre" && ["eux", "elles", "nous", "vous"].includes(text(n + 3))) {
                    const gender = text(n + 3) === "elles" ? "f" : text(n + 3) === "eux" ? "m" : null;
                    return { head: n + 3, end: n + 4, label: labelOf(k, n + 3), gender, number: "p", unseen: true, pronoun: true };
                }
                const word = tokens[k + 1];
                if (C10_DEFINITE_PLURAL.has(t.lower) && unknownWord(word) && /^\p{Ll}{2,}[sx]$/u.test(word.text)) {
                    return { head: k + 1, end: nounTailEnd(k + 2), label: labelOf(k, k + 1), gender: null, number: "p", unseen: true };
                }
                return null;
            };
            // Groupe sujet au singulier qui commence en k : « le montant total », « la suppression ». Pas un
            // collectif ni une quantité (« la moitié des salariés sont »), ni « ce genre de », ni un nom de lieu
            // des locutions (« le long des quais s'élèvent des immeubles »), ni un moment, ni un nom propre.
            const c11acSingularSubject = (k) => {
                const group = groupAt(k, C10_SINGULAR_DETS);
                if (!group || C11AC_LOOSE_SINGULAR.has(tokens[group.head].lower)) {
                    return null;
                }
                // Déterminant et nom de genres différents (« La sel de mon vélo », mis pour « selle ») : genre inconnu.
                const detGender = ["le", "un", "ce", "cet", "mon", "ton", "son"].includes(text(k)) ? "m" : ["la", "une", "cette", "ma", "ta", "sa"].includes(text(k)) ? "f" : null;
                const gender = genderOf(tokens[group.head]);
                return { head: group.head, end: group.end, label: labelOf(k, group.head), gender: detGender && gender && detGender !== gender ? null : gender, number: "s" };
            };
            // Le groupe singulier qui commence en k ouvre-t-il une proposition dont il est le sujet ? Plus strict
            // qu'au pluriel : jamais après « et », « ou », « comme » (« Le père de Julie et ses frères », « des
            // fruits comme la pomme »), ni après le « que » d'un comparatif ou de « ne… que », ni après une
            // virgule d'énumération.
            const c11acSingularOpens = (k) => {
                if (k === 0 || boundary(k - 1)) {
                    return true;
                }
                const b = text(k - 1);
                if (["que", "qu'"].includes(b)) {
                    const s0 = sentenceStart(k - 1);
                    const clause = tokens.slice(Math.max(s0, k - 8), k - 1);
                    const cut = clause.map((t) => t.text).lastIndexOf(",");
                    const own = cut >= 0 ? clause.slice(cut + 1) : clause;
                    return own.length > 0 && !own.some((t) => C11AC_COMPARATIVES.has(t.lower) || ["ne", "n'"].includes(t.lower));
                }
                if (C11AC_OPENERS.has(b) || ["si", "quand", "lorsque", "lorsqu'", "puisque", "puisqu'", "mais", "car", "donc", "or", "alors", "puis", "ensuite"].includes(b)) {
                    return true;
                }
                if (c11acTimeLead(k)) {
                    return true;
                }
                if (b !== ",") {
                    return false;
                }
                const s0 = sentenceStart(k - 1);
                const lead = tokens.slice(s0, k - 1);
                const lead0 = lead[0];
                return lead.length > 0 && !lead.some((t) => t.text === ",") && !!lead0 && !lead0.punct
                    && (["quand", "si", "s'", "lorsque", "lorsqu'", "comme", "puisque", "puisqu'", "dès", "après", "avant", "pendant", "depuis", "pour", "selon", "malgré", "en", "dans", "sur", "par", "bien", "même", "hier", "demain", "désormais", "aujourd"].includes(lead0.lower) || c10MentAdverb(lead0));
            };
            // Verbe conjugué au pluriel, sans autre lecture (ni nom, ni adjectif, ni participe, ni 3e personne du
            // singulier) : son entrée, ou null. « sont », « ont » et leurs formes passent toujours.
            const c11acPluralVerb = (t) => {
                if (!t || t.punct || /^\p{Lu}/u.test(t.text)) {
                    return null;
                }
                const all = morph(t);
                const finite = all.filter((m) => finiteRe.test(m));
                const entries = finite.filter((m) => /:3p/.test(m));
                const auxiliary = BE_FORMS.has(t.lower) || AVOIR_FORMS.has(t.lower);
                if (!entries.length || finite.some((m) => /:3s/.test(m)) || (!auxiliary && !all.every((m) => finiteRe.test(m)))) {
                    return null;
                }
                const order = (m) => TENSE_ORDER.indexOf(/:(Ip|Iq|Is|If|K|Sp)/.exec(m)[1]);
                return entries.sort((a, b) => order(a) - order(b))[0];
            };
            // Sujet inversé après un verbe de présence ou un verbe pronominal (« se trouvent les toilettes »,
            // « s'élèvent des immeubles », « sont accrochées des photos ») : le groupe d'avant n'est pas le sujet.
            const c11acInvertedAfter = (v, clitic) => {
                const presence = ["se", "s'"].includes(clitic) || morph(tokens[v]).some((m) => /:V/.test(m) && C11AC_PRESENCE.has(lemmaOf(m)));
                let k = v + 1;
                if (tokens[k] && has(tokens[k], /:Q/) && !has(tokens[k], finiteRe)) {
                    k++;
                }
                const t = tokens[k];
                return presence && !!t && !t.punct && (C10_PLURAL_DETS.has(t.lower) || isNumber(t) || QUANTITY_DETS.has(t.lower));
            };
            // Attribut du sujet après un verbe comme « être », « rester », « sembler », placé en v : il prend le
            // nombre du sujet, et son genre quand le sujet est une chose (« Les feuilles du bas sont toutes noir »
            // → noires, « La majoration qui m'a été appliquée me paraît disproportionné » → disproportionnée).
            // S'il s'accorde déjà, la remarque de Grammalecte qui l'accordait avec le nom d'à côté tombe
            // (« la rigueur et l'écoute des usagers étaient indissociables »).
            const c11acAttribute = (v, subject, entry, add) => {
                const number = subject.number ?? "p";
                let a = v + 1;
                while ((C10_ADVERBS.has(text(a)) || (number === "p" && ["tous", "toutes"].includes(text(a)))) && a - v <= 3) {
                    a++;
                }
                if (text(a) === "bel" && text(a + 1) === "et" && text(a + 2) === "bien") {
                    a += 3;  // « est donc bel et bien politique » : locution adverbiale
                }
                // « Les rails sont arrivés tordu » → tordus : après le participe accordé d'un verbe de mouvement
                // conjugué avec « être », l'adjectif qui suit est encore attribut du sujet.
                const motion = lemmaOf(entry) === "être" && !!tokens[a] && agrees(tokens[a], null, number)
                    && morph(tokens[a]).some((m) => /:Q/.test(m) && C11AC_MOTION.has(lemmaOf(m)));
                if (motion) {
                    a++;
                    while (C10_ADVERBS.has(text(a)) && a - v <= 5) {
                        a++;
                    }
                }
                const adjective = tokens[a];
                const after = tokens[a + 1];
                const adjectiveOk = !!adjective && !adjective.punct && has(adjective, /:A/) && !has(adjective, /:[GRDWB]/) && !has(adjective, finiteRe) && !/^\p{Lu}/u.test(adjective.text)
                    && (lemmaOf(entry) !== "être" || motion || !has(adjective, /:[QV]/));
                if (!adjectiveOk || (after && !after.punct && (nominal(after) || ["de", "d'", "à", "que", "qu'"].includes(after.lower)))) {
                    return;
                }
                const head = tokens[subject.head];
                const thing = !C10_LIVING.has(head.lower) && !C10_LIVING_SUFFIX.test(head.lower) && !subject.unseen;
                const gender = subject.gender ?? (text(a - 1) === "toutes" ? "f" : null);
                let form = null;
                if (!agrees(adjective, null, number)) {
                    form = inflectAdjective(adjective, gender ?? ownGender(adjective), number);
                } else if (gender && thing && !agrees(adjective, gender, number)) {
                    form = inflectAdjective(adjective, gender, number);
                }
                if (form && form !== adjective.lower) {
                    add(adjective, adjective.end, form, `${MESSAGES.attribut} « ${subject.label} » : « ${form} ».`, "attribut_sujet_loin", "accord");
                } else if (!form && (!gender || agrees(adjective, gender, number))) {
                    currentResults.vetoes.push({ start: adjective.start, end: adjective.end, rule: /ppas_(?:sujet_)?être_accord|gn_/, inside: true });
                }
            };
            return {
                text, adjacent, finiteRe, pureFinite, unknownWord, genderOf, adjReadings, agrees, ownGender, isNumber,
                labelOf, boundary, sentenceStart, sentenceEnd, techEnd, nominal, nounLike, nounTailEnd, groupBody,
                complementEnd, looseHead, excludedHead, groupAt, pluralSubject, opensClause, verbEntry, singularVerb,
                verbish, opensGroup, groupBefore,
                c11acTimeLead, c11acGroupEnd, c11acClauseTail, c11acRelative, c11acIncise, c11acPluralSubject, c11acSingularSubject, c11acSingularOpens, c11acPluralVerb, c11acInvertedAfter, c11acAttribute
            };
        }

        function campagne10Accords(tokens, push, line) {
            if (!hasConj) {
                return;
            }
            // Seulement là où aucune autre règle d'Aria n'a parlé. Quand Grammalecte signale déjà le passage,
            // nos accords lui cèdent la place mais servent à classer ses corrections (« prefer », worker.js).
            const add = (token, end, fix, message, rule, detail) => {
                if (!currentResults.some((r) => r.start < end && token.start < r.end)) {
                    push(token, end, fix, message, rule, detail);
                    currentResults.at(-1).prefer = true;
                }
            };
            const veto = (start, end) => currentResults.vetoes.push({ start, end, rule: /gn_/, inside: true });
            const {
                text, adjacent, finiteRe, pureFinite, unknownWord, genderOf, adjReadings, agrees, ownGender, isNumber,
                labelOf, boundary, sentenceStart, sentenceEnd, techEnd, nominal, nounLike, nounTailEnd, groupBody,
                complementEnd, looseHead, excludedHead, groupAt, pluralSubject, opensClause, verbEntry, singularVerb,
                verbish, opensGroup, groupBefore,
                c11acTimeLead, c11acGroupEnd, c11acClauseTail, c11acRelative, c11acIncise, c11acPluralSubject, c11acSingularSubject, c11acSingularOpens, c11acPluralVerb, c11acInvertedAfter, c11acAttribute
            } = c10AccordsTools(tokens);

            tokens.forEach((token, i) => {
                if (token.punct) {
                    return;
                }
                // R1. Sujet loin de son verbe : pluriel (campagne 10), et depuis la campagne 11 au singulier, après
                // « N d'entre eux », ou avec un nom absent du dictionnaire.
                if (opensClause(i)) {
                    const subject = pluralSubject(i) ?? c11acPluralSubject(i) ?? (c11acSingularOpens(i) ? c11acSingularSubject(i) : null);
                    if (subject) {
                        const number = subject.number ?? "p";
                        let j = subject.end;
                        let last = subject.head;
                        let incises = 0;
                        let separated = false;
                        for (let steps = 0; steps < 8; steps++) {
                            // Parenthèse (« les deux postes (PC-SEC-01 et PC-SEC-02) tournait »).
                            if (tokens[j]?.text === "(") {
                                let c = j + 1;
                                while (c < tokens.length && c - j <= 12 && tokens[c].text !== ")" && !/^[.!?;]$/.test(tokens[c].text)) {
                                    c++;
                                }
                                if (tokens[c]?.text !== ")") {
                                    break;
                                }
                                j = c + 1;
                                separated = true;
                                continue;
                            }
                            // Incise entre virgules (« Ses deux frères, venus de Bordeaux, l'attendait », campagne 11 :
                            // « Les combats, eux, devienne », « Mes deux enfants, dont le plus jeune n'a que deux ans,
                            // dort », « Les riverains, parmi lesquels de nombreuses personnes âgées, en subisse »).
                            const inc = incises < 2 ? c11acIncise(j, number) : -1;
                            if (inc > 0) {
                                incises++;
                                separated = true;
                                j = inc;
                                continue;
                            }
                            // Campagne 11 : relative sans virgule (« Les journaux que m'a transmis l'équipe réseau
                            // montre », « La majoration qui m'a été appliquée me paraît »).
                            const rel = c11acRelative(j);
                            if (rel > 0) {
                                separated = true;
                                j = rel;
                                continue;
                            }
                            // « Le directeur avec ses collaborateurs sont partis » : « avec » peut valoir « et ».
                            if (number === "s" && text(j) === "avec") {
                                break;
                            }
                            let e = complementEnd(j);
                            // Campagne 11 : compléments énumérés d'un sujet pluriel (« La fourniture et la pose de deux
                            // commutateurs, de quatre bornes et du câblage s'élève ») ; le sujet reste pluriel.
                            if (e < 0 && number === "p" && separated && [",", "et", "ou"].includes(text(j)) && ["de", "d'", "du", "des", "au", "aux"].includes(text(j + 1))) {
                                e = complementEnd(j + 1);
                            }
                            if (e < 0) {
                                break;
                            }
                            for (let n = e - 1; n >= j; n--) {
                                if (has(tokens[n], /:N/) || isAcronym(tokens[n])) {
                                    last = n;
                                    break;
                                }
                            }
                            j = e;
                            separated = true;
                        }
                        // Nom propre juxtaposé, juste avant le verbe (« les tickets des clients Premium soit »).
                        let names = 0;
                        while (number === "p" && names < 2 && tokens[j] && /^\p{Lu}/u.test(tokens[j].text) && !tokens[j].punct && j > i && !isAcronym(tokens[j]) && (has(tokens[j], /:M/) || morph(tokens[j]).length === 0 || /^\p{Lu}\p{Ll}/u.test(tokens[j].text))) {
                            j++;
                            names++;
                        }
                        if (names && !singularVerb(tokens[j])) {
                            j -= names;
                        }
                        let v = j;
                        while (["ne", "n'"].includes(text(v))) {
                            v++;
                        }
                        let clitic = null;
                        while (CLITICS.has(text(v)) && !["ne", "n'"].includes(text(v)) && v - j < 4) {
                            clitic = text(v);
                            v++;
                        }
                        const verb = tokens[v];
                        const next = tokens[v + 1];
                        // Campagne 11 : un complément d'objet juste après (« Les voisins du dessus fait encore la
                        // fête ») montre que le mot est un verbe, même s'il peut être un participe ou un nom.
                        let o = v + 1;
                        while (C10_ADVERBS.has(text(o)) && o - v <= 2) {
                            o++;
                        }
                        const objectAfter = !!tokens[o] && (C10_SINGULAR_DETS.has(text(o)) || ["les", "ces", "mes", "tes", "ses", "nos", "vos", "leurs"].includes(text(o))) && text(o) !== "l'"
                            && !!tokens[o + 1] && !tokens[o + 1].punct && !TIME_NOUNS.has(text(o + 1)) && has(tokens[o + 1], /:N/)
                            || (C11AC_FAIRE_NOUNS.has(text(o)) && !!verb && morph(verb).some((m) => /:V/.test(m) && lemmaOf(m) === "faire"));
                        const copulaOf = (entry) => !!entry && C10_COPULAS.has(lemmaOf(entry));
                        // Sujet au singulier (campagne 11) : seulement un verbe sans autre lecture, au pluriel, séparé
                        // du sujet ou derrière un mot qui ouvre la proposition (« dont la valeur sentimentale dépassent »
                        // → dépasse ; collé en tête de phrase, c'est le domaine de Grammalecte) ; pas devant un sujet
                        // inversé (« au bout du couloir se trouvent les toilettes »).
                        if (number === "s") {
                            const entry = separated || sentenceStart(i) !== i ? c11acPluralVerb(verb) : null;
                            const inverted = !!entry && c11acInvertedAfter(v, clitic);
                            if (entry && !inverted) {
                                const forms = personForms(entry, ":3s", verb.lower, tokens, v);
                                if (forms.length) {
                                    add(verb, verb.end, forms, `Le sujet « ${subject.label} » est au singulier, même séparé du verbe : « ${forms[0]} ».`, "accord_sujet_verbe", "conjugaison");
                                }
                            }
                            const own = entry ?? (separated && verb && !verb.punct ? morph(verb).find((m) => finiteRe.test(m) && /:3s/.test(m)) : null);
                            if (copulaOf(own) && !inverted) {
                                c11acAttribute(v, subject, own, add);
                            }
                        } else {
                            const entry = singularVerb(verb);
                            // (Après « ne », le mot est un verbe : « dont les contenus, rédigés il y a cinq ans, n'a ».)
                            const negated = ["ne", "n'"].includes(text(j));
                            const nounOrAdj = entry && !negated ? morph(verb).filter((m) => /:[NA]/.test(m)) : [];
                            // (Campagne 11 : « leur » devant un nom au singulier est un déterminant : « Des gens qui ont
                            // réservé leur place ne se présenteront pas ».)
                            const articleClitic = ["le", "la", "les", "l'"].includes(clitic) || (clitic === "leur" && has(verb, /:N[^/]*:[si]/));
                            // Un verbe conjugué juste après (« de la grille de correspondance type ne conviennent ») : le
                            // mot est un nom du groupe, pas le verbe.
                            let w = v + 1;
                            while (CLITICS.has(text(w)) && w - v <= 3) {
                                w++;
                            }
                            let verbNext = !!tokens[w] && !tokens[w].punct && (BE_FORMS.has(text(w)) || AVOIR_FORMS.has(text(w)) || (has(tokens[w], finiteRe) && !has(tokens[w], /:[NAQ]/)));
                            // Plus loin, dans la même proposition (« Les deux roues arrière du fauteuil roulent ») : idem.
                            for (let x = v + 1; !verbNext && x < tokens.length && x - v <= 10 && !tokens[x].punct && !["qui", "que", "qu'", "dont", "où", "et", "ou", "mais", "car", "si", "quand", "comme", "lorsque", "lorsqu'"].includes(text(x)); x++) {
                                verbNext = BE_FORMS.has(text(x)) || AVOIR_FORMS.has(text(x)) || pureFinite(tokens[x]);
                            }
                            const lastGender = genderOf(tokens[last]);
                            const lastNumber = morph(tokens[last]).some((m) => /:N[^/]*:p/.test(m)) ? "p" : "s";
                            // Un nom suivi d'une ponctuation, ou d'un adjectif quand ce n'est pas « rester », « devenir »… :
                            // le groupe se prolonge (« sur le bouclier arrière, visibles », « le bouclier arrière gauche »).
                            // Après « adjectif + déterminant », c'est le nom du groupe (« du sixième étage »).
                            const copula = copulaOf(entry);
                            const closesGroup = !next || next.punct || (!copula && has(next, /:A/) && !has(next, finiteRe))
                                || ((C10_PRENOMINAL.test(text(v - 1)) || isPureAdjective(tokens[v - 1])) && (ALL_DETS.has(text(v - 2)) || ["du", "des", "au", "aux"].includes(text(v - 2))));
                            const colorShade = !!verb && C10_COLOR_NOUNS.has(verb.lower) && morph(tokens[v - 1]).some((m) => /:A/.test(m) && C10_COLORS.has(lemmaOf(m)));
                            // Un participe homographe (« plaint », « dit ») n'est le verbe qu'après un pronom complément
                            // (« se plaint », « le dit ») ou devant son complément d'objet : jamais « en fait ».
                            const afterAuxiliary = AVOIR_FORMS.has(text(v - 1)) || BE_FORMS.has(text(v - 1)) || ["avoir", "être", "été", "eu"].includes(text(v - 1));
                            const participleOk = (clitic && !["en", "y"].includes(clitic)) || (objectAfter && !clitic && separated && !afterAuxiliary);
                            const blocked = !entry || (has(verb, /:Q/) && !participleOk) || has(verb, /:Y/) || (verb.lower === "importe" && text(v - 1) === "n'") || colorShade
                                || (nounOrAdj.length && !(objectAfter && separated && !clitic) && !subject.pronoun && (articleClitic || (!clitic && (verbNext || closesGroup || nounOrAdj.some((m) => /:[pi]/.test(m)) || agrees(verb, lastGender, lastNumber)))));
                            // « Les femmes lui avait… » : groupe en tête de phrase, verbe collé. C'est le domaine de la
                            // règle de Grammalecte (« Les serveurs était ») ; notre correction sert seulement à classer
                            // les siennes (worker.js), sans alerte propre. Sauf quand Grammalecte ne voit pas le sujet
                            // (« Deux d'entre eux maîtrise », « Les devs aurait », campagne 11).
                            const leading = !separated && !subject.coordinated && !subject.unseen && sentenceStart(i) === i;
                            if (!blocked && leading) {
                                const forms = personForms(entry, ":3p", verb.lower, tokens, v);
                                if (forms.length) {
                                    currentResults.hints.push({ start: verb.start, end: verb.end, suggestions: forms });
                                }
                            } else if (!blocked) {
                                const forms = personForms(entry, ":3p", verb.lower, tokens, v);
                                if (forms.length) {
                                    add(verb, verb.end, forms, `Le sujet « ${subject.label} » est au pluriel, même séparé du verbe : « ${forms[0]} ».`, "accord_sujet_verbe", "conjugaison");
                                    // L'attribut d'un verbe comme « être » ou « rester » suit le sujet.
                                    if (copula) {
                                        c11acAttribute(v, subject, entry, add);
                                    }
                                }
                            } else if (!entry && separated && verb && !verb.punct) {
                                // Campagne 11 : verbe déjà au pluriel, sujet séparé de lui : l'attribut suit quand même le
                                // sujet (« Les feuilles du bas sont toutes noir » → noires ; « Les rails que j'ai
                                // commandés sont tordu »), et Grammalecte, qui accordait avec le nom d'à côté, se tait.
                                const own = morph(verb).find((m) => finiteRe.test(m) && /:3p/.test(m) && !/:3s/.test(m));
                                if (copulaOf(own)) {
                                    c11acAttribute(v, subject, own, add);
                                }
                            }
                        }
                    }
                }

                // R2. « qui » repris d'un groupe pluriel ou d'un nombre ; verbe à la 1re ou 2e personne.
                if (token.lower === "qui" && i >= 2 && tokens[sentenceEnd(i)]?.text !== "?") {
                    let a = i - 1;
                    if (tokens[a].text === ",") {
                        a--;
                    }
                    let label = null;
                    let number = null;
                    const antecedent = tokens[a];
                    if (antecedent && !antecedent.punct && (isNumber(antecedent) || ["plusieurs", "certains", "certaines"].includes(antecedent.lower))) {
                        // « sauf deux qui », « il en reste trois qui », « les 3 qui » ; pas « un sur deux
                        // qui », « nous deux qui », « la règle 42 qui », « l'un des deux qui », « tous les deux qui ».
                        const p = tokens[a - 1];
                        const pronounUse = !p || p.punct || ["sauf", "dont", "que", "qu'", "seulement", "excepté", "hormis"].includes(p.lower)
                            || (C10_DEFINITE_PLURAL.has(p.lower) && !["tous", "toutes"].includes(text(a - 2)) && opensGroup(a - 2))
                            || (has(p, finiteRe) && ["en", "y"].includes(text(a - 2)));
                        if (pronounUse && (NUMBER_WORDS_FR.has(antecedent.lower) || ["plusieurs", "certains", "certaines"].includes(antecedent.lower) || (p && C10_DEFINITE_PLURAL.has(p.lower)))) {
                            label = (p && C10_DEFINITE_PLURAL.has(p.lower) ? `${p.text} ` : "") + antecedent.text;
                            number = "p";
                        }
                    } else if (antecedent && !antecedent.punct) {
                        const group = groupBefore(a);
                        if (group) {
                            const b = group.det - 1;
                            const det = text(group.det);
                            let ok;
                            if (["des", "aux", "du", "au", "de", "d'"].includes(det) && nominal(tokens[b])) {
                                // Complément d'un premier nom : le relatif peut reprendre l'un ou l'autre ; seulement
                                // s'ils ont le même nombre (« les poils de nos chats », « des appels de clients »).
                                const first = groupBefore(b);
                                ok = !!first && first.number === group.number && opensGroup(first.det - 1);
                            } else if (["de", "d'"].includes(text(b)) && (C10_DEFINITE_PLURAL.has(det) || C10_SINGULAR_DETS.has(det))) {
                                const first = groupBefore(b - 1);
                                ok = !!first && first.number === group.number && opensGroup(first.det - 1);
                            } else if (["de", "d'"].includes(det) && C10_QUANTITY_ADVERBS.has(text(b))) {
                                ok = opensGroup(b - 1);  // « beaucoup de gens qui »
                            } else {
                                ok = !["de", "d'", "du", "au"].includes(det) && opensGroup(b);
                            }
                            // « je me demande quels gens qui… », « nous savons les noms qui… » : interrogative possible.
                            const before = tokens[b];
                            if (ok && before && morph(before).some((m) => /:V/.test(m) && C10_KNOW_VERBS.has(lemmaOf(m)))) {
                                ok = false;
                            }
                            if (ok) {
                                label = labelOf(group.det, group.head);
                                number = group.number;
                            }
                        }
                    }
                    // Campagne 11 : phrase clivée « Ce sont les X (de Y) qui… » : « qui » reprend le groupe mis en
                    // relief, au pluriel (« Ce sont les règles de transfert d'Outlook qui pose » → posent). Pas
                    // « C'est la faute des gens qui… » (singulier : « qui » peut reprendre le complément).
                    if (!label && tokens[i - 1]?.text !== ",") {
                        let g = sentenceStart(i);
                        g += ["ce", "c'"].includes(text(g)) ? 1 : 99;
                        g += ["ne", "n'"].includes(text(g)) ? 1 : 0;
                        const plural = ["sont", "étaient", "seront", "seraient", "furent"].includes(text(g));
                        g++;
                        g += ["pas", "plus", "jamais", "donc", "bien", "surtout", "justement", "toujours", "aussi", "souvent", "encore"].includes(text(g)) ? 1 : 0;
                        const focus = plural && g < i ? pluralSubject(g) : null;
                        let e = focus ? focus.end : -1;
                        for (let n = 0; e > 0 && e < i && n < 4; n++) {
                            e = complementEnd(e);
                        }
                        if (focus && e === i) {
                            label = focus.label;
                            number = "p";
                        }
                    }
                    let chainLabel = false;
                    // Campagne 11 : verbe à la 1re ou 2e personne après une suite de noms tous au singulier (« la
                    // facture de restauration scolaire du mois de novembre, qui comprends » → comprend).
                    if (!label && antecedent && !antecedent.punct && (nominal(antecedent) || has(antecedent, /:M/))) {
                        const s0 = sentenceStart(i);
                        const numbers = new Set();
                        let n = a;
                        for (; n >= s0 && !tokens[n].punct && (ALL_DETS.has(text(n)) || ["de", "d'", "du", "des"].includes(text(n)) || nominal(tokens[n]) || has(tokens[n], /:M/) || (has(tokens[n], /:A/) && !has(tokens[n], finiteRe))); n--) {
                            for (const m of morph(tokens[n]).filter((x) => /:N/.test(x))) {
                                numbers.add(/:p/.test(m) ? "p" : /:s/.test(m) ? "s" : "i");
                            }
                        }
                        numbers.delete("i");
                        if (numbers.size === 1 && numbers.has("s") && a - n >= 2) {
                            label = labelOf(n + 1, a);
                            number = "s";
                            chainLabel = true;
                        }
                    }
                    if (label) {
                        let v = i + 1;
                        while (CLITICS.has(text(v)) && v - i <= 3) {
                            v++;
                        }
                        const verb = tokens[v];
                        const s0 = sentenceStart(i);
                        // 1re ou 2e personne après un nom (« la couche, qui étais ») ; pas si « je » ou « tu » précède
                        // (« je suis le seul ici qui sache », accord possible avec le pronom).
                        // (Campagne 11 : après une suite de noms trouvée plus haut, seul « être » à la 1re ou 2e personne
                        // ou « moi », « toi » rendent l'accord avec le pronom possible : « Je conteste la facture,
                        // qui comprends » → comprend.)
                        const personal = chainLabel
                            ? tokens.slice(s0, i).some((t, x) => ["moi", "toi"].includes(t.lower) || (["nous", "vous"].includes(t.lower) && text(s0 + x + 1) === ",") || ["suis", "es", "sommes", "êtes", "étais", "étions", "étiez", "serai", "seras", "serons", "serez", "serais", "serions", "seriez"].includes(t.lower))
                            : tokens.slice(s0, i).some((t) => ["je", "j'", "tu", "moi", "toi", "nous", "vous"].includes(t.lower));
                        // (Campagne 11 : juste après « qui », un verbe qui est aussi une préposition en est un : « Les
                        // nouvelles règles, qui entre en vigueur lundi » → entrent.)
                        const prepositionVerb = (t) => !!t && !t.punct && !/^\p{Lu}/u.test(t.text) && morph(t).every((m) => /:V/.test(m) || /^:G:R/.test(m.split("/")[1] ?? ""))
                            && morph(t).some((m) => finiteRe.test(m) && /:3s/.test(m)) && !morph(t).some((m) => /:V/.test(m) && /:3p/.test(m))
                            ? morph(t).filter((m) => finiteRe.test(m) && /:3s/.test(m))[0] : null;
                        const entry = (number === "p" ? singularVerb(verb) ?? (v === i + 1 && (!tokens[v + 1] || tokens[v + 1].punct || ["en", "dans", "à", "au", "aux", "chez", "par", "sur"].includes(text(v + 1))) ? prepositionVerb(verb) : null) : null) ?? (personal ? null : verbEntry(verb, "12"));
                        if (entry && !["sait", "vive", "importe"].includes(verb.lower)) {
                            const person = number === "p" ? ":3p" : ":3s";
                            const forms = personForms(entry, person, verb.lower, tokens, v);
                            if (forms.length) {
                                add(verb, verb.end, forms, `« qui » reprend « ${label} » : « ${forms[0]} ».`, "accord_sujet_verbe", "conjugaison");
                            }
                        }
                    }
                }

                // R3. « Les loyers ont l'air très élevé » → élevés (sujet : une chose).
                if (token.lower === "air" && text(i - 1) === "l'" && i >= 3) {
                    const verbWord = text(i - 2);
                    let a = i + 1;
                    while (C10_ADVERBS.has(text(a)) && a - i <= 3) {
                        a++;
                    }
                    const adjective = tokens[a];
                    const after = tokens[a + 1];
                    // Groupe sujet « dét. (adj.) nom (adj.) » qui ouvre la proposition.
                    let h = i - 3;
                    if (tokens[h] && has(tokens[h], /:[AQ]/) && !has(tokens[h], /:N/) && h > 0) {
                        h--;
                    }
                    const head = tokens[h];
                    let s = h - 1;
                    if (tokens[s] && isPureAdjective(tokens[s]) && s > 0) {
                        s--;
                    }
                    const det = tokens[s];
                    const number = det && (DET_PLUR.has(det.lower) ? "p" : DET_SING.has(det.lower) ? "s" : null);
                    const verbOk = (AVOIR_FORMS.has(verbWord) && /^(?:ont|avaient|auront|auraient|aient|eurent)$/.test(verbWord) === (number === "p")) || (verbWord === "on" && number === "p");
                    if (number && verbOk && head && !head.punct && has(head, /:N/) && !excludedHead(head) && !C10_LIVING.has(head.lower) && !C10_LIVING_SUFFIX.test(head.lower) && opensClause(s)
                        && adjective && !adjective.punct && has(adjective, /:[AQ]/) && !has(adjective, /:[GRDWB]/) && !has(adjective, finiteRe) && !/^\p{Lu}/u.test(adjective.text)
                        && (!after || after.punct || !nominal(after) || C10_ADVERBS.has(after.lower)) && !["de", "d'", "du", "des"].includes(text(a + 1))) {
                        const gender = genderOf(head);
                        if (!agrees(adjective, gender, number)) {
                            const form = inflectAdjective(adjective, gender ?? ownGender(adjective), number);
                            if (form && form !== adjective.lower) {
                                add(adjective, adjective.end, form, `Avec « avoir l'air », l'adjectif s'accorde avec le sujet quand c'est une chose (« ${labelOf(s, h)} ») : « ${form} ».`, "accord_attribut", "accord");
                            }
                        }
                    }
                }

                // R4. « Salle propre et bien équipé » → équipée : deux adjectifs coordonnés après un même nom.
                if (token.lower === "et" && i >= 2) {
                    const nounToken = tokens[i - 2];
                    const first = tokens[i - 1];
                    let a = i + 1;
                    let adverb = false;
                    while (["bien", "très", "mal", "peu", "assez", "plutôt", "trop", "si", "plus", "moins", "parfaitement", "entièrement", "vraiment", "joliment", "toujours", "déjà"].includes(text(a)) && a - i <= 2) {
                        a++;
                        adverb = true;
                    }
                    const second = tokens[a];
                    const after = tokens[a + 1];
                    const s0 = sentenceStart(i - 2);
                    const gender = genderOf(nounToken);
                    const nouns = morph(nounToken).filter((m) => /:N/.test(m));
                    const number = nouns.length && nouns.every((m) => /:p/.test(m)) ? "p" : nouns.length && nouns.every((m) => /:s/.test(m)) ? "s" : null;
                    const detBefore = i >= 3 && (ALL_DETS.has(text(i - 3)) || QUANTITY_DETS.has(text(i - 3)));
                    if (number && !nounToken.punct && !first.punct && second && !second.punct && !isAcronym(nounToken) && !has(nounToken, /:[MGRDWB]/) && (i - 2 === s0 || detBefore) && (!/^\p{Lu}/u.test(nounToken.text) || i - 2 === s0)
                        && has(first, /:A/) && !has(first, finiteRe) && agrees(first, gender, number)
                        && has(second, /:[AQ]/) && !has(second, finiteRe) && !has(second, /:[GRDWB]/) && (adverb || !has(second, /:N/)) && !/^\p{Lu}/u.test(second.text)
                        && !C10_COLORS.has(second.lower.replace(/e?s?$/, "")) && !morph(second).some((m) => /:Q/.test(m) && lemmaOf(m) === "faire")
                        && !(text(a - 1) === "bien" && /^(?:entendu|sûr)/.test(second.lower))
                        && (!after || after.punct || ["mais", "et", "ou", "car", "pour", "avec", "dans", "à", "au", "aux", "en", "de", "du", "des", "sur"].includes(after.lower))
                        && !tokens.slice(s0, i - 2).some((t) => AVOIR_FORMS.has(t.lower) || BE_FORMS.has(t.lower))
                        && !agrees(second, gender, number)) {
                        const form = inflectAdjective(second, gender ?? ownGender(second), number);
                        if (form && form !== second.lower) {
                            add(second, second.end, form, `Les deux adjectifs se rapportent au même nom « ${nounToken.text} » : « ${form} ».`, "accord_nom_adjectif", "accord");
                        }
                    }
                }

                // R5. « tout » déterminant.
                if (token.lower === "tout" && tokens[i + 1] && !tokens[i + 1].punct) {
                    const prev = text(i - 1);
                    const p = tokens[i - 1];
                    const det = text(i + 1);
                    const nounToken = tokens[i + 2];
                    const excludedPrev = BE_FORMS.has(prev) || ["du", "en", "après", "avant", "malgré", "le", "rien", "pas"].includes(prev) || (prev === "est" && text(i - 2) === "c'");
                    // « tout la journée », « tout l'année », « tout une soirée » → toute. « tout » peut être le
                    // complément d'objet d'un verbe simple, suivi d'un complément de temps (« il fera tout la
                    // semaine prochaine ») ou d'une construction absolue (« il dit tout la bouche pleine ») : on
                    // ne corrige qu'en tête de proposition, après une préposition (« pendant tout la soirée ») ou
                    // après le participe d'un temps composé (« il a plu tout la journée », où l'objet « tout » se
                    // placerait avant : « il a tout fait »). Après un verbe simple, devant un nom de moment, et si
                    // le verbe n'a pas de complément d'objet (dormir, neiger, pleuvoir…).
                    if (nounToken && !nounToken.punct) {
                        const feminine = ["la", "cette", "une", "ma", "ta", "sa"].includes(det) ? has(nounToken, /:[NA][^/]*:[fe]/)
                            : ["l'", "notre", "votre", "leur"].includes(det) ? genderOf(nounToken) === "f" && !has(nounToken, /:[AV]/) : false;
                        const verbCode = (t) => morph(t).filter((m) => /:V\d/.test(m)).map((m) => /:V\d_([^:/]*)/.exec(m)?.[1] ?? "");
                        const intransitive = (t) => verbCode(t).length > 0 && verbCode(t).every((c) => c[1] !== "t" || c[4] === "m");
                        const compound = p && has(p, /:Q/) && tokens.slice(Math.max(0, i - 4), i - 1).some((t) => AVOIR_FORMS.has(t.lower) || BE_FORMS.has(t.lower));
                        const opener = !p || p.punct || ["pendant", "durant", "pour", "avec", "dans", "de", "sur", "à", "par", "et", "mais"].includes(p.lower);
                        const time = TIME_NOUNS.has(nounToken.lower) || ["vie", "existence", "carrière", "enfance", "jeunesse", "saison", "période", "durée"].includes(nounToken.lower);
                        const placeOk = opener || compound || (time && has(p, finiteRe) && intransitive(p));
                        if (feminine && placeOk && adjacent(tokens[i + 1], nounToken) === (det === "l'") && !excludedPrev) {
                            add(token, token.end, "toute", `Devant un nom féminin, « tout » (= entier) s'accorde : « toute ${tokens[i + 1].text}${det === "l'" ? "" : " "}${nounToken.text} ».`, "tout_toute", "accord");
                        }
                        // « tout les URL » → toutes (Grammalecte proposait « tous », le masculin).
                        if (C10_DEFINITE_PLURAL.has(det) && genderOf(nounToken) === "f" && has(nounToken, /:N[^/]*:[pi]/) && !has(nounToken, /:[AVQ]/) && !excludedPrev) {
                            add(token, token.end, "toutes", `Devant un nom féminin pluriel : « toutes ${tokens[i + 1].text} ${nounToken.text} ».`, "tout_toute", "accord");
                        }
                    }
                    // « tout modification » → toute (= chaque) ; pas « tout chose », « tout ouïe », « tout femme qu'elle est ».
                    const bare = tokens[i + 1];
                    const nouns = morph(bare).filter((m) => /:N/.test(m));
                    if (nouns.length && nouns.every((m) => /:f:s/.test(m)) && !has(bare, /:[AVQWGRDBM]/) && !/^\p{Lu}/u.test(bare.text) && !["chose", "ouïe", "flamme"].includes(bare.lower)
                        && !excludedPrev && (!p || p.punct || C10_OPENERS.has(prev) || PREPOSITIONS.has(prev) || pureFinite(p)) && !["que", "qu'"].includes(text(i + 2))) {
                        add(token, token.end, "toute", `Devant un nom féminin, « tout » (= chaque) s'accorde : « toute ${bare.text} ».`, "tout_toute", "accord");
                    }
                }
                // « Tous prélèvement effectué… sera contesté » → Tout : nom au singulier, et la suite le confirme.
                if (["tous", "toutes"].includes(token.lower) && tokens[i + 1] && !tokens[i + 1].punct) {
                    const nounToken = tokens[i + 1];
                    const p = tokens[i - 1];
                    const nouns = morph(nounToken).filter((m) => /:N/.test(m));
                    const gender = genderOf(nounToken);
                    if (gender && nouns.length && nouns.every((m) => /:s/.test(m)) && !has(nounToken, /:[AVQWGRDBM]/) && !/^\p{Lu}/u.test(nounToken.text)
                        && (!p || p.punct || C10_OPENERS.has(p.lower) || PREPOSITIONS.has(p.lower))) {
                        // Le premier verbe conjugué qui suit est au singulier (un adjectif ne suffit pas : « par tous
                        // homme capable » peut aussi devenir « tous hommes capables »).
                        let singularCue = false;
                        for (let k = i + 2; !singularCue && k < tokens.length && k - i <= 8 && !tokens[k].punct && !["qui", "que", "qu'", "dont", "et", "ou"].includes(text(k)); k++) {
                            if (pureFinite(tokens[k]) || BE_FORMS.has(text(k)) || AVOIR_FORMS.has(text(k))) {
                                singularCue = morph(tokens[k]).some((m) => finiteRe.test(m) && /:3s/.test(m)) && !morph(tokens[k]).some((m) => finiteRe.test(m) && /:3p/.test(m));
                                break;
                            }
                        }
                        if (singularCue) {
                            const form = gender === "f" ? "toute" : "tout";
                            add(token, token.end, form, `Devant un nom au singulier (= chaque) : « ${form} ${nounToken.text} ».`, "tous_tout", "accord");
                        }
                    }
                }
                // « neuf heures et demi » → demie ; « deux ans et demie » → demi.
                if (/^demie?s?$/.test(token.lower) && text(i - 1) === "et" && i >= 2) {
                    const nounToken = tokens[i - 2];
                    const gender = nounToken && !nounToken.punct && has(nounToken, /:N/) && !has(nounToken, /:[MVB]/) ? genderOf(nounToken) : null;
                    const after = tokens[i + 1];
                    const expected = gender === "f" ? "demie" : gender === "m" ? "demi" : null;
                    if (expected && expected !== token.lower && (!after || after.punct || !nominal(after))) {
                        add(token, token.end, expected, `« et demi » s'accorde en genre avec le nom qui précède (« ${nounToken.text} ») et reste au singulier : « ${expected} ».`, "demi_accord", "accord");
                    }
                }
                // « bonnes fêtes de fin d'années », « en fin de semaines » → année, semaine : la fin d'une période.
                if (/^fins?$/.test(token.lower) && ["de", "d'"].includes(text(i + 1)) && tokens[i + 2]) {
                    const period = tokens[i + 2];
                    const single = { années: "année", semaines: "semaine", journées: "journée", matinées: "matinée", soirées: "soirée", trimestres: "trimestre", semestres: "semestre", saisons: "saison", siècles: "siècle" }[period.lower];
                    if (single && (!tokens[i + 3] || tokens[i + 3].punct || !nominal(tokens[i + 3]))) {
                        add(period, period.end, single, `« fin ${tokens[i + 1].text}${tokens[i + 1].text.endsWith("'") ? "" : " "}${single} » : la fin d'une seule période, au singulier.`, "fin_de_periode", "accord");
                    }
                }

                // R6. Couleurs composées : « des chaises bleues marine » → bleu marine ; « vert sauge » est juste.
                if (tokens[i + 1] && !tokens[i + 1].punct) {
                    const colorEntry = morph(token).find((m) => /:A/.test(m) && C10_COLORS.has(lemmaOf(m)));
                    const shade = tokens[i + 1].lower;
                    const nounShade = C10_COLOR_NOUNS.has(shade);
                    // « les verts clairs de la forêt » (noms de nuances) : pas une couleur composée à corriger.
                    const nounUse = i > 0 && (ALL_DETS.has(text(i - 1)) || ["du", "des", "au", "aux"].includes(text(i - 1)));
                    if (colorEntry && !nounUse && (nounShade || C10_COLOR_SHADES[shade])) {
                        const base = lemmaOf(colorEntry);
                        const shadeBase = nounShade ? shade : C10_COLOR_SHADES[shade];
                        const inflected = token.lower !== base;
                        if (!inflected && shade === shadeBase) {
                            // « repeindre en vert sauge » : couleur composée juste, Grammalecte se trompe d'accord.
                            veto(token.start, tokens[i + 1].end);
                        } else if ((inflected && shade === shadeBase && !(nounShade && agrees(tokens[i + 1], /:f/.test(colorEntry) ? "f" : "m", /:p/.test(colorEntry) ? "p" : "s"))) || (!nounShade && shade !== shadeBase)) {
                            // « bleues marine » → bleu marine ; « une tortue verte marine » (« marine » adjectif
                            // accordé) reste.
                            add(token, tokens[i + 1].end, `${base} ${shadeBase}`, `Couleur composée (« ${base} ${shadeBase} ») : elle reste invariable.`, "couleur_composee", "accord");
                        }
                    }
                }
                // R6 bis. « Les enfants rentraient le soir couverts de sable », « Elle est rentrée chaque soir
                // enchantée » : « le soir » est un complément de temps ; l'adjectif se rapporte au sujet du
                // verbe (pluriel, ou accordé comme le participe d'avant), pas à « soir ». Grammalecte
                // proposait « couvert », « enchanté » : on retire sa remarque.
                if (TIME_NOUNS.has(token.lower) && i >= 2 && ["le", "la", "ce", "cette", "chaque", "l'"].includes(text(i - 1)) && tokens[i + 1] && !tokens[i + 1].punct) {
                    const pluralFinite = (t) => !!t && !t.punct && morph(t).some((m) => finiteRe.test(m) && /:[123]p/.test(m)) && !morph(t).some((m) => finiteRe.test(m) && /:[123]s/.test(m));
                    const verb = tokens[i - 2];
                    const adjective = tokens[i + 1];
                    const participle = /:Q[^/]*:([mf]):([sp])/.exec(morph(verb).find((m) => /:Q/.test(m) && !/:N/.test(m)) ?? "");
                    const timeGender = genderOf(token) ?? "m";
                    const fitsSubject = pluralFinite(verb) || (participle && (participle[2] === "p" ? pluralFinite(tokens[i - 3]) || BE_FORMS.has(text(i - 3)) : BE_FORMS.has(text(i - 3))))
                        ? (participle ? agrees(adjective, participle[1], participle[2]) && !(participle[1] === timeGender && participle[2] === "s") : agrees(adjective, null, "p") && !agrees(adjective, null, "s"))
                        : false;
                    if (fitsSubject && adjReadings(adjective).length && !has(adjective, finiteRe)) {
                        veto(adjective.start, adjective.end);
                    }
                }
                // « le service clients entreprises », « jeu libre adultes » : public juxtaposé, sans déterminant.
                if (C10_AUDIENCE.has(token.lower) && i > 0 && !tokens[i - 1].punct && (has(tokens[i - 1], /:[NA]/) || C10_AUDIENCE.has(text(i - 1))) && !ALL_DETS.has(text(i - 1)) && !QUANTITY_DETS.has(text(i - 1))
                    && !PREPOSITIONS.has(text(i - 1)) && !has(tokens[i - 1], finiteRe) && !agrees(tokens[i - 1], null, "p")) {
                    const end = C10_AUDIENCE.has(text(i + 1)) ? tokens[i + 1].end : token.end;
                    veto(token.start, end);
                }

                // R7. « Quels quartier de Tokyo… » → Quels quartiers en tête (sauf verbe au singulier après).
                if (["quels", "quelles"].includes(token.lower) && tokens[i + 1] && !tokens[i + 1].punct) {
                    const nounToken = tokens[i + 1];
                    const nouns = morph(nounToken).filter((m) => /:N/.test(m));
                    const genderOk = nouns.some((m) => new RegExp(`:[${token.lower === "quels" ? "m" : "f"}e]`).test(m));
                    if (nouns.length && genderOk && nouns.every((m) => /:s/.test(m)) && !has(nounToken, /:[AMG]/) && !has(nounToken, /:V[^/]*:3p/) && !/^\p{Lu}/u.test(nounToken.text) && typeof suggPlur === "function") {
                        let k = i + 2;
                        const e = complementEnd(k);
                        if (e > 0) {
                            k = e;
                        }
                        // Verbe au singulier (« Quelles heure est-il ? ») ou participe au singulier juste après le
                        // verbe (« Quels film as-tu vu ? ») : le singulier était voulu, on laisse Grammalecte.
                        while (["me", "m'", "te", "t'", "nous", "vous", "lui", "leur", "se", "s'", "ne", "n'", "y", "en"].includes(text(k))) {
                            k++;
                        }
                        const verbWord = tokens[k] && !tokens[k].punct ? { ...tokens[k], text: tokens[k].text.split("-")[0], lower: tokens[k].lower.split("-")[0] } : null;
                        const verbForms = verbWord ? morph(verbWord).filter((m) => finiteRe.test(m)) : [];
                        const singularVerbNext = verbForms.length > 0 && verbForms.every((m) => /:3s/.test(m));
                        const participle = tokens[k + 1] && !tokens[k + 1].punct ? morph(tokens[k + 1]).filter((m) => /:Q/.test(m)) : [];
                        const singularParticiple = verbForms.length > 0 && participle.length > 0 && participle.every((m) => /:s/.test(m));
                        const plural = String(suggPlur(nounToken.lower, true) || "").split("|").find((f) => f && f !== nounToken.lower && morph({ text: f, punct: false }).some((m) => /:N/.test(m)));
                        if (plural && !singularVerbNext && !singularParticiple) {
                            const singular = token.lower.slice(0, -1);
                            add(token, nounToken.end, [`${token.lower} ${plural}`, `${singular} ${nounToken.lower}`], `« ${token.lower} » est au pluriel : le nom aussi (« ${plural} »), ou bien tout au singulier (« ${singular} ${nounToken.lower} »).`, "quels_nom", "accord");
                        }
                    }
                }

                // R4 bis. « définir des zones précise à éviter » → précises : après un verbe, « des », « les »… est un
                // article, le groupe n'est pas complément d'un nom placé plus haut ; l'adjectif (même s'il peut
                // être un verbe : « précise ») ne peut aller qu'avec ce nom pluriel.
                // Campagne 11 : aussi après « et » ou « ou » devant un déterminant défini (« mon attestation et mes
                // trois derniers relevés bancaire » → bancaires : l'adjectif ne peut sauter le groupe coordonné), et
                // avec des nombres ou des adjectifs placés devant le nom.
                const r4Trigger = verbish(i - 1) || (["et", "ou"].includes(text(i - 1)) && C10_DEFINITE_PLURAL.has(token.lower));
                let r4 = i + 1;
                while (r4Trigger && r4 < i + 4 && tokens[r4] && (isNumber(tokens[r4]) || (C10_PRENOMINAL.test(text(r4)) && agrees(tokens[r4], null, "p")))) {
                    r4++;
                }
                if (i >= 1 && r4Trigger && (C10_PLURAL_DETS.has(token.lower) || isNumber(token)) && tokens[r4] && tokens[r4 + 1]) {
                    const nounToken = tokens[r4];
                    const adjective = tokens[r4 + 1];
                    const after = tokens[r4 + 2];
                    const nouns = morph(nounToken).filter((m) => /:N/.test(m));
                    const readings = adjReadings(adjective);
                    if (nouns.length && nouns.every((m) => /:p/.test(m)) && !looseHead(nounToken) && !has(nounToken, /:[GRDWB]/) && !TIME_NOUNS.has(nounToken.lower.replace(/s$/, ""))
                        && !/^(?:euros|dollars|francs|kilos|grammes|mètres|kilomètres|litres|heures|minutes|secondes|ans|mois|semaines|fois|degrés|points)$/.test(nounToken.lower)
                        && readings.length && readings.every((m) => /:A/.test(m) && !/:Q/.test(m) && /:s/.test(m)) && !has(adjective, /:[NGRDWB]/) && !/^\p{Lu}/u.test(adjective.text)
                        && !morph(adjective).some((m) => C10_COLORS.has(lemmaOf(m)))
                        && !["haut", "bas", "bon", "mauvais", "fort", "court", "long", "cher", "juste", "faux", "net", "brut", "clair", "droit", "sec", "dur", "ferme", "lourd", "gros", "plein", "seul", "même", "tout", "debout", "demi", "nu", "possible", "standard", "maximum", "minimum", "extra", "super", "top", "pile", "bref"].includes(adjective.lower)
                        && (!after || after.punct || ["à", "de", "d'", "pour", "et", "ou", "mais", "dans", "sur", "en", "avec", "sans"].includes(after.lower))) {
                        const form = inflectAdjective(adjective, genderOf(nounToken) ?? ownGender(adjective), "p");
                        if (form && form !== adjective.lower) {
                            add(adjective, adjective.end, form, `L'adjectif s'accorde avec « ${nounToken.text} » : « ${form} ».`, "accord_nom_adjectif", "accord");
                        }
                    }
                }

                // R8. « ces quatre années, durant lesquels » → lesquelles.
                const lequel = C10_LEQUEL[token.lower];
                if (lequel && i >= 2) {
                    const simple = ["lequel", "laquelle", "lesquels", "lesquelles"].includes(token.lower);
                    let k = i - 1;
                    if (simple) {
                        if (!PREPOSITIONS.has(text(k)) && !["durant", "parmi", "selon", "malgré", "grâce"].includes(text(k))) {
                            k = -1;
                        }
                        k--;
                    }
                    if (k >= 0 && tokens[k].text === ",") {
                        k--;
                    }
                    const group = k >= 0 ? groupBefore(k) : null;
                    const gender = group ? genderOf(tokens[group.head]) : null;
                    const [, g, n] = lequel;
                    if (group && gender && (gender !== g || group.number !== n)) {
                        // Un autre nom de la phrase peut être repris (« la maison de mes parents, dans laquelle »).
                        const s0 = sentenceStart(k);
                        const detAt = (x) => ALL_DETS.has(text(x)) || ["du", "des", "au", "aux"].includes(text(x)) || isNumber(tokens[x]);
                        const other = tokens.slice(s0, k + 1).some((t, x) => !t.punct && (detAt(s0 + x - 1) || (has(tokens[s0 + x - 1], /:A/) && detAt(s0 + x - 2)))
                            && morph(t).some((m) => /:N/.test(m) && new RegExp(`:[${g}e]:[${n}i]`).test(m)));
                        const forms = C10_LEQUEL_FORMS[simple ? "lequel" : token.lower.startsWith("aux") ? "auxquels" : "desquels"];
                        const form = forms[`${gender}:${group.number}`];
                        if (!other && form && form !== token.lower) {
                            add(token, token.end, form, `« ${token.lower} » reprend « ${labelOf(group.det, group.head)} » : « ${form} ».`, "lequel_accord", "accord");
                        }
                    }
                }
            });
        }

        // --- Campagne 10 (14/12/2026) : participes passés ---
        // Nombre en chiffres ou en lettres devant un nom pluriel (« deux familles », « vingt-deux machines »).
        const C10_NUMERAL = /^(?:\d{1,3}|deux|trois|quatre|cinq|six|sept|huit|neuf|dix|onze|douze|treize|quatorze|quinze|seize|vingt|trente|quarante|cinquante|soixante|cent|mille)(?:-(?:et-)?(?:un|deux|trois|quatre|cinq|six|sept|huit|neuf|dix|onze|douze|treize|quatorze|quinze|seize|vingts?|cents?|mille))*$/;
        const C10_MONTHS = new Set(["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"]);
        const C10_DAYS = new Set(["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"]);
        // « être » à la 3e personne et son nombre ; « avoir » (devant « été ») de même.
        const C10_ETRE = { est: "s", était: "s", sera: "s", serait: "s", soit: "s", fut: "s", fût: "s", sont: "p", étaient: "p", seront: "p", seraient: "p", soient: "p", furent: "p" };
        const C10_AVOIR = { a: "s", avait: "s", aura: "s", aurait: "s", ait: "s", eut: "s", ont: "p", avaient: "p", auront: "p", auraient: "p", aient: "p", eurent: "p" };
        const C10_MODALS = new Set(["devoir", "pouvoir", "aller", "sembler", "paraître", "vouloir"]);
        // Verbes dont « que » n'est pas le complément direct : durée, mesure, impersonnel, infinitif sous-entendu.
        const C10_NO_QUE = new Set(["coûter", "valoir", "peser", "mesurer", "durer", "vivre", "courir", "régner", "dormir", "marcher", "falloir", "pouvoir", "devoir", "vouloir", "savoir", "être", "croire", "penser", "pleuvoir"]);
        // Mots qui ouvrent une proposition : le groupe nominal qui les suit en est le sujet.
        const C10P_OPENERS = new Set(["que", "qu'", "et", "ou", "ni", "mais", "donc", "car", "puis", "or", "dont", "où", "quand", "lorsque", "lorsqu'", "si", "puisque", "puisqu'", "alors", "ensuite", "enfin", "sinon", "bref"]);
        const C10_PREPS = new Set(["de", "d'", "du", "des", "à", "au", "aux", "en", "pour", "sur", "sous", "dans", "avec", "chez", "vers", "par", "après", "avant", "depuis", "pendant", "entre", "contre", "sans", "auprès", "selon", "dès", "jusqu'"]);
        const C10_CLITICS = new Set(["ne", "n'", "y", "en", "lui", "leur", "me", "m'", "te", "t'", "nous", "vous"]);
        const C10_ADVERB_WORDS = new Set(["bien", "déjà", "pas", "plus", "jamais", "toujours", "encore", "ensuite", "désormais", "maintenant", "enfin", "aussi", "même", "vraiment", "très", "trop", "souvent", "presque", "point", "guère", "aussitôt", "longtemps", "vite", "mal", "beaucoup", "peu", "assez", "tellement", "parfois", "rarement"]);
        const C10_PRE_ADJECTIVES = /ième$|^(?:premier|première|premiers|premières|dernier|dernière|derniers|dernières|seul|seule|seuls|seules|même|mêmes|nouveau|nouvel|nouvelle|nouveaux|nouvelles|ancien|ancienne|anciens|anciennes|petit|petite|petits|petites|grand|grande|grands|grandes|gros|grosse|grosses|bon|bonne|bons|bonnes|vieux|vieil|vieille|vieilles|jeune|jeunes|autre|autres|prochain|prochaine|prochains|prochaines|principal|principale|principaux|principales)$/;
        // Temps qu'il fait : « les chaleurs qu'il a fait » (faire impersonnel, participe invariable).
        const C10_WEATHER = new Set(["chaleur", "chaleurs", "froid", "froids", "temps", "orage", "orages", "pluie", "pluies", "tempête", "tempêtes", "canicule", "canicules", "vent", "vents", "neige", "neiges", "brouillard", "brouillards", "soleil", "gel", "gels", "gelée", "gelées", "sécheresse", "sécheresses", "averse", "averses", "températures", "grêle", "verglas"]);
        const c10MentAdverb = (t) => !!t && !t.punct && /ment$/.test(t.lower) && t.lower !== "comment" && isAdverb(t) && !has(t, /:[NVA]/);
        const c10Adverb = (t) => !!t && !t.punct && (C10_ADVERB_WORDS.has(t.lower) || c10MentAdverb(t));
        const c10FiniteOnly = (t) => has(t, /:V[^/]*:(Ip|Iq|Is|If|K|Sp)/) && !has(t, /:[NAQ]/);
        // Genre d'un nom d'après le dictionnaire : "f", "m" ou null (épicène, inconnu, les deux).
        const c10NounGender = (t) => {
            const nouns = morph(t).filter((m) => /:N/.test(m));
            return !nouns.length || nouns.some((m) => /:e/.test(m)) ? null : nouns.every((m) => /:f/.test(m)) ? "f" : nouns.every((m) => /:m/.test(m)) ? "m" : null;
        };
        // Le participe ou l'adjectif s'accorde-t-il déjà (genre ou nombre null : il ne compte pas) ?
        const c10Agrees = (t, gender, number) => morph(t).filter((m) => /:[AQ]/.test(m)).some((m) => (!gender || new RegExp(`:[${gender}e]:`).test(m)) && (!number || new RegExp(`:[mfe]:[${number}i]`).test(m)));

        // Date qui commence en k : « le 3 décembre », « du 22 au 31 décembre », « le lundi 5 janvier »,
        // « en juillet », « en 2025 ». Indice après la date, ou -1.
        function c10DateEnd(tokens, k) {
            const t = tokens[k];
            if (!t || t.punct) {
                return -1;
            }
            const year = (j) => /^\d{4}$/.test(tokens[j]?.text ?? "");
            if (t.lower === "en") {
                if (C10_MONTHS.has(tokens[k + 1]?.lower)) {
                    return year(k + 2) ? k + 3 : k + 2;
                }
                return year(k + 1) ? k + 2 : -1;
            }
            if (!["le", "du", "au"].includes(t.lower)) {
                return -1;
            }
            let j = k + 1;
            let named = false;
            if (C10_DAYS.has(tokens[j]?.lower)) {
                j++;
                named = true;
            }
            const day = (n) => /^(?:\d{1,2}|1er|premier)$/.test(tokens[n]?.lower ?? "");
            if (!day(j)) {
                return -1;
            }
            j++;
            if (tokens[j]?.lower === "au" && day(j + 1)) {
                j += 2;
            }
            if (C10_MONTHS.has(tokens[j]?.lower)) {
                j++;
                named = true;
                if (year(j)) {
                    j++;
                }
            }
            return named ? j : -1;
        }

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
                if (!currentResults.some((r) => r.start < end && token.start < r.end)) {
                    push(token, end, fix, message, rule, detail);
                }
            };
            const vetoes = currentResults.vetoes ?? [];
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
                    && (lower !== "ou" || currentResults.some((r) => r.start === token.start && /_ou_ou$/.test(r.rule)))) {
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
                if (fix && !currentResults.some((r) => r.start < end && token.start < r.end)) {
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
                                const older = currentResults.findIndex((r) => r.start === v.start && r.end === v.end && /_accord_sujet_verbe$/.test(r.rule));
                                if (older >= 0) {
                                    currentResults.splice(older, 1);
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
                        if (forms[0] && !currentResults.some((r) => r.start < v.end && v.start < r.end)) {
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
                    const existing = form ? currentResults.find((r) => r.start === token.start && r.end === token.end) : null;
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
            for (let n = currentResults.length - 1; n >= 0; n--) {
                const r = currentResults[n];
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
                    currentResults.splice(n, 1);
                }
            }
        }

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
            const vetoes = currentResults.vetoes ?? [];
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
                        for (let n = currentResults.length - 1; n >= 0; n--) {
                            const r = currentResults[n];
                            const at = tokens.findIndex((t) => t.start === r.start);
                            if (/_accord_attribut(?:_sujet)?$/.test(r.rule) && at > i && (end < 0 || at < end) && has(tokens[at], /:[AQ][^/]*:f/)) {
                                currentResults.splice(n, 1);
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
                if (has(token, /:[AQ]/) && C11PR_STATES.has(adjectiveLemma(token)) && C11PR_DEGREE.has(text(i - 1))) {
                    const s0 = sentenceStart(i);
                    const agreement = c11prSubject(s0, i);
                    const verbBetween = tokens.slice(s0, i).some((t) => isAux(t) || (has(t, /:V[^/]*:(Ip|Iq|Is|If|K)/) && !has(t, /:[NA]/)));
                    const [gender, number] = agreement ? agreement.split(":") : [];
                    const forms = morph(token).filter((m) => /:[AQ]/.test(m));
                    const fits = forms.some((m) => (gender === "?" || new RegExp(`:[${gender}e](?=[:/]|$)`).test(m)) && new RegExp(`:[${number}i](?=[:/]|$)`).test(m));
                    if (agreement && verbBetween && fits) {
                        veto(token, /^g\w*__gn_/);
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
                if (text(i - 2) === "en" && noun(tokens[i - 1], null) && has(token, /:[AQ]/)) {
                    const forms = morph(token).filter((m) => /:[AQ]/.test(m));
                    const agrees = (t) => morph(t).filter((m) => /:N/.test(m)).some((n) => {
                        const [, g, nb] = /:([mfe]):([spi])/.exec(n) ?? [];
                        return g && forms.some((m) => (g === "e" || new RegExp(`:[${g}e](?=[:/]|$)`).test(m)) && (nb === "i" || new RegExp(`:[${nb}i](?=[:/]|$)`).test(m)));
                    });
                    if (tokens.slice(Math.max(0, i - 6), i - 2).some((t) => !t.punct && agrees(t))) {
                        veto(token, /^g\w*__gn_pfx_en/, token.end);
                        veto(tokens[i - 1], /^g\w*__gn_pfx_en/, token.end);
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
            for (let n = currentResults.length - 1; n >= 0; n--) {
                const r = currentResults[n];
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
                    currentResults.splice(n, 1);
                    veto(tokens[k], /_homophone_|^g\w*__conf_/);  // ni le modèle de langue à sa place
                }
                // « la case qui oblige l'utilisateur à changé son mot de passe » : après obliger, penser, aider…
                // « à », « à » est juste et c'est le participe qui doit être l'infinitif (changer), pas « a changé ».
                const participle = tokens[k + 1];
                if (/^aria_homophone_a_(?:a|verbe_avoir)$/.test(r.rule) && text(k) === "à" && r.end === tokens[k].end && participle && has(participle, /:Q/) && /é(?:e|s|es)?$/.test(participle.lower)
                    && tokens.slice(Math.max(s0, k - 4), k).some((t) => !t.punct && isLemma(t, A_INFINITIVE_VERBS) && !isAux(t))) {
                    const infinitive = infinitiveOf(participle);
                    currentResults.splice(n, 1);
                    veto(tokens[k], /_homophone_|^g\w*__conf_/);
                    if (infinitive && /er$/.test(infinitive) && !currentResults.some((x) => x.start < participle.end && participle.start < x.end)) {
                        push(participle, participle.end, infinitive, `Après « à », le verbe se met à l'infinitif : « à ${infinitive} ».`, "a_infinitif_participe", "conjugaison");
                    }
                }
            }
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

        // --- Campagne 11 (15/12/2026) : accords, repérage du sujet et du nom accordé ---
        // Le gros du travail est dans R1 et R2 de campagne10Accords, élargis (sujet au singulier, incises,
        // relatives, « dont », « où », compléments de temps en tête, phrases clivées) et dans leurs outils
        // communs (c10AccordsTools). Ici, ce qui ne part pas d'un sujet placé devant son verbe :
        // C1. Sujet inversé derrière « que », « comme », « dont », « où », avec un adverbe, un pronom ou un
        //     infinitif entre eux (Grammalecte ne voit que le verbe collé) : « Ces ateliers, qu'anime
        //     bénévolement trois enseignantes » → animent ; « comme en témoigne les annonces » → témoignent ;
        //     « le formulaire que doit remplir les candidats » → doivent. Épargnés : « qu'importe les
        //     difficultés », « comme suit », « ne… que », un groupe suivi d'un autre groupe nominal, les durées
        //     et les mesures (« les trois heures qu'a duré le film »).
        // C2. Adjectif qui ne s'accorde avec aucun des noms d'une suite « nom de nom » : quand il a le nombre
        //     du plus proche, il en prend le genre : « un poste de coordinatrice de projets culturelles » → culturels ; « Courroie de
        //     distribution changé en mars » → changée. Épargnés : « une paire de chaussures neuf » (le nombre
        //     ne tranche pas), « Le garçon est rentré de la piscine de la ville fatigué » (un autre nom ou un
        //     pronom de la phrase s'accorde déjà avec l'adjectif).
        // C3. Remarques d'accord de Grammalecte retirées : adjectif qui s'accorde avec le premier nom d'une
        //     suite et ne peut s'accorder avec le dernier (« les frais de remise en état évoqués ») ; adjectif
        //     après une unité abrégée (« un délai de 48 h ouvrées ») ; nom avec une majuscule juxtaposé à un nom,
        //     titre ou libellé (« la console Utilisateurs et ordinateurs »).
        function campagne11Accords(tokens, push, line) {
            if (!hasConj) {
                return;
            }
            const add = (token, end, fix, message, rule, detail) => {
                if (!currentResults.some((r) => r.start < end && token.start < r.end)) {
                    push(token, end, fix, message, rule, detail);
                    currentResults.at(-1).prefer = true;
                }
            };
            const vetoAgreement = (t, from = t) => currentResults.vetoes.push({ start: from.start, end: t.end, rule: /gn_|ppas_(?:sujet_)?être_accord/, inside: true });
            const chainNoun = (t) => !!t && !t.punct && has(t, /:N/) && !has(t, /:[GRDB]/) && !PREPOSITIONS.has(t.lower);
            const {
                text, finiteRe, pureFinite, genderOf, adjReadings, agrees, isNumber, labelOf, boundary, sentenceStart, nominal,
                groupBody, complementEnd, looseHead, singularVerb
            } = c10AccordsTools(tokens);
            const numberOf = (t) => {
                const nouns = morph(t).filter((m) => /:N/.test(m));
                return !nouns.length ? null : nouns.every((m) => /:[pi]/.test(m)) && nouns.some((m) => /:p/.test(m)) ? "p" : nouns.every((m) => /:[si]/.test(m)) && nouns.some((m) => /:s/.test(m)) ? "s" : nouns.every((m) => /:i/.test(m)) ? "i" : null;
            };
            const adjNumber = (t) => {
                const readings = adjReadings(t);
                return readings.length && readings.every((m) => /:p/.test(m)) ? "p" : readings.length && readings.every((m) => /:s/.test(m)) ? "s" : null;
            };
            // Le nom en n s'accorde-t-il avec l'adjectif (genre inconnu ou épicène : oui pour le genre) ?
            const nounFits = (n, adjective) => {
                const number = numberOf(tokens[n]);
                const gender = genderOf(tokens[n]);
                return !!number && agrees(adjective, gender, number === "i" ? (adjNumber(adjective) ?? "s") : number);
            };
            const UNITS = new Set(["h", "min", "j", "km", "kg", "m", "cm", "mm", "g", "l", "ml", "s", "mn"]);

            tokens.forEach((token, i) => {
                if (token.punct) {
                    return;
                }
                // C1. Sujet inversé.
                if (["que", "qu'", "comme", "dont", "où"].includes(token.lower)) {
                    const s0 = sentenceStart(i);
                    const restrictive = ["que", "qu'"].includes(token.lower) && tokens.slice(s0, i).some((t) => ["ne", "n'"].includes(t.lower));
                    let k = i + 1;
                    let clitics = 0;
                    while (["en", "y", "le", "la", "l'", "les", "lui", "leur", "me", "m'", "te", "t'", "se", "s'", "ne", "n'"].includes(text(k)) && clitics < 3) {
                        k++;
                        clitics++;
                    }
                    const verb = tokens[k];
                    const frozen = verb && C11AC_FROZEN.has(verb.lower) && !(verb.lower === "soit" && ["que", "qu'"].includes(token.lower));
                    // (« que le nombre des accidents… » : « le » y est un déterminant, « nombre » un nom qui s'accorde
                    // avec lui ; pas « comme le montre les chiffres ».)
                    const articleRe = { le: /:N[^/]*:[me]:[si]/, la: /:N[^/]*:[fe]:[si]/, "l'": /:N[^/]*:[si]/, les: /:N[^/]*:[pi]/ }[text(k - 1)];
                    const article = !!articleRe && has(verb, articleRe);
                    const entry = !restrictive && verb && !frozen && !article && !has(verb, /:Q/) ? singularVerb(verb) : null;
                    if (entry) {
                        let a = k + 1;
                        const auxiliary = AVOIR_FORMS.has(verb.lower) || BE_FORMS.has(verb.lower);
                        if (tokens[a] && ((has(tokens[a], /:Y/) && !has(tokens[a], finiteRe)) || (auxiliary && has(tokens[a], /:Q/)))) {
                            a++;
                        }
                        let adverbs = 0;
                        // (« un » n'est pas ici l'adverbe de « un peu » : « d'où est sorti un des anciens fondateurs ».)
                        while (tokens[a] && (C10_ADVERBS.has(text(a)) || C10_ADVERB_WORDS.has(text(a)) || c10MentAdverb(tokens[a])) && !["pas", "plus", "point", "jamais", "un"].includes(text(a)) && adverbs < 3) {
                            a++;
                            adverbs++;
                        }
                        // Grammalecte voit déjà le verbe collé à son sujet, sans pronom (« les difficultés que
                        // rencontre nos adhérentes ») : seulement s'il y a quelque chose entre « que » et le sujet.
                        const between = clitics > 0 || a > k + 1 || token.lower === "comme";
                        const det = tokens[a];
                        // (Un adjectif au pluriel employé comme nom : « trois enseignantes », absent du dictionnaire comme nom.)
                        const substantive = (t) => !!t && !t.punct && has(t, /:A/) && !has(t, /:[NVGRDWB]/) && adjNumber(t) === "p" ? { head: a + 1, end: a + 2 } : null;
                        const body = between && det && (C10_PLURAL_DETS.has(det.lower) || isNumber(det)) ? groupBody(a + 1) ?? substantive(tokens[a + 1]) : null;
                        const head = body ? tokens[body.head] : null;
                        const plural = head && (numberOf(head) === "p" || (!has(head, /:N/) && adjNumber(head) === "p"));
                        const measure = head && (TIME_NOUNS.has(head.lower.replace(/s$/, "")) || /^(?:euros|dollars|francs|kilos|grammes|mètres|kilomètres|litres|heures|minutes|secondes|ans|mois|semaines|fois|degrés|points|jours|années)$/.test(head.lower));
                        if (plural && !measure && !looseHead(head) && !has(head, /:[GRDWB]/)) {
                            let e = body.end;
                            for (let n = 0; n < 3; n++) {
                                const c = complementEnd(e);
                                if (c < 0) {
                                    break;
                                }
                                e = c;
                            }
                            const end = tokens[e];
                            const closes = !end || end.punct || boundary(e) || ["et", "ou", "qui", "que", "qu'", "dont", "où", "mais", "car", "donc", "puis"].includes(end.lower) || pureFinite(end)
                                || AVOIR_FORMS.has(end.lower) || BE_FORMS.has(end.lower) || PREPOSITIONS.has(end.lower);
                            if (closes) {
                                const forms = personForms(entry, ":3p", verb.lower, tokens, k);
                                if (forms.length) {
                                    add(verb, verb.end, forms, `${MESSAGES.sujetInverse} (« ${labelOf(a, body.head)} ») : « ${forms[0]} ».`, "accord_sujet_verbe", "conjugaison");
                                }
                            }
                        }
                    }
                }

                // C2 et C3. Adjectif derrière une suite « nom de nom ».
                const adjective = token;
                const near = tokens[i - 1];
                if (i >= 2 && near && !near.punct && nominal(near) && adjReadings(adjective).length && !has(adjective, /:[NGRDWBM]/) && !has(adjective, finiteRe)
                    && !/^\p{Lu}/u.test(adjective.text) && !/^\p{Lu}/u.test(near.text)) {
                    // Noms de la suite, du plus proche au plus lointain : « projets » ← « coordinatrice » ← « poste ».
                    const chain = [i - 1];
                    let n = i - 2;
                    while (chain.length < 4 && n >= 1) {
                        let link = n;
                        if (ALL_DETS.has(text(link)) && !["du", "des"].includes(text(link))) {
                            link--;
                        }
                        if (!["de", "d'", "du", "des", "en", "à", "au", "aux"].includes(text(link))) {
                            break;
                        }
                        const previous = tokens[link - 1];
                        if (!previous || previous.punct || !chainNoun(previous) || (/^\p{Lu}/u.test(previous.text) && link - 1 !== sentenceStart(i))) {
                            break;
                        }
                        chain.push(link - 1);
                        n = link - 2;
                    }
                    const after = tokens[i + 1];
                    const closes = !after || after.punct || PREPOSITIONS.has(after.lower) || ["et", "ou", "mais", "qui", "que", "qu'", "dont"].includes(after.lower);
                    if (chain.length >= 2 && closes) {
                        const first = chain.at(-1);
                        const fits = chain.filter((c) => nounFits(c, adjective));
                        const number = adjNumber(adjective);
                        if (!fits.length && number) {
                            // C2. Aucun nom ne convient.
                            const numbers = chain.map((c) => numberOf(tokens[c]));
                            const genders = chain.map((c) => genderOf(tokens[c]));
                            const s0 = sentenceStart(i);
                            const firstStart = ALL_DETS.has(text(first - 1)) ? first - 1 : first;
                            // Un autre nom ou un pronom de la phrase peut porter l'adjectif (« Le garçon est rentré de
                            // la piscine de la ville fatigué »).
                            const pronoun = (t) => C11AC_PRONOUN_AGREEMENT[t.lower] && C11AC_PRONOUN_AGREEMENT[t.lower].split("|").some((g) => agrees(adjective, g.split(":")[0] || null, g.split(":")[1]));
                            const elsewhere = tokens.slice(s0, firstStart).some((t, x) => !t.punct && (pronoun(t)
                                || (nominal(t) && nounFits(s0 + x, adjective))));
                            const opened = firstStart === s0 || ALL_DETS.has(text(first - 1)) || QUANTITY_DETS.has(text(first - 1));
                            // Seul le genre change : l'adjectif a le nombre du nom le plus proche.
                            const gender = numbers[0] === number || (numbers[0] === "i" && numbers.slice(1).every((x) => x === number || x === "i")) ? genders[0] : null;
                            const form = gender && !elsewhere && opened ? inflectAdjective(adjective, gender, number) : null;
                            if (form && form !== adjective.lower && !C10_COLORS.has(lemmaOf(adjReadings(adjective)[0]))) {
                                add(adjective, adjective.end, form, `L'adjectif s'accorde avec « ${tokens[chain[0]].text} » : « ${form} ».`, "accord_nom_adjectif", "accord");
                            }
                        } else if (fits.length === 1 && fits[0] === first && numberOf(tokens[first]) === "p" && numberOf(near) === "s" && ALL_DETS.has(text(first - 1))) {
                            // C3. « les frais de remise en état évoqués » : l'adjectif va avec le premier nom.
                            vetoAgreement(adjective, near);
                        }
                    }
                }
                // C3. « un délai de 48 h ouvrées » : l'adjectif s'accorde avec l'unité abrégée (heures).
                if (UNITS.has(token.lower) && i >= 1 && isNumber(tokens[i - 1]) && tokens[i + 1] && !tokens[i + 1].punct && adjReadings(tokens[i + 1]).length && agrees(tokens[i + 1], null, "p")
                    && !has(tokens[i + 1], finiteRe)) {
                    vetoAgreement(tokens[i + 1]);
                }
                // C3. « la console Utilisateurs et ordinateurs » : libellé avec une majuscule juxtaposé à un nom.
                if (/^\p{Lu}\p{Ll}/u.test(token.text) && i >= 2 && !boundary(i - 1) && nominal(tokens[i - 1]) && !has(tokens[i - 1], /:A/) && /^\p{Ll}/u.test(tokens[i - 1].text) && ALL_DETS.has(text(i - 2))) {
                    vetoAgreement(token);
                }
            });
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
                if (fix && !currentResults.some((r) => r.start < end && token.start < r.end)) {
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
            const n = currentResults.findIndex((r) => r.start === token.start && r.end === token.end && rule.test(r.rule));
            if (n >= 0) {
                currentResults.splice(n, 1);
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
                if (fix && !currentResults.some((r) => r.start < end && token.start < r.end)) {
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
                        for (let n = currentResults.length - 1; n >= 0; n--) {
                            if (currentResults[n].start === next.start && /_prep_infinitif$/.test(currentResults[n].rule)) {
                                currentResults.splice(n, 1);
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
                        currentResults.vetoes?.push({ start: token.start, end: token.end, rule: /gré/ });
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
            for (let n = currentResults.length - 1; n >= 0; n--) {
                const r = currentResults[n];
                const k = tokens.findIndex((t) => t.start === r.start);
                if (k < 0) {
                    continue;
                }
                const s0 = sentenceStart(k);
                const firstPerson = /_(?:vous|nous)_verbe$/.test(r.rule) && agrees(tokens[k], "1s") && tokens.slice(s0, k - 1).some((t) => ["je", "j'"].includes(t.lower));
                const fund = /_homophone_courant$/.test(r.rule) && text(k) === "fonds" && text(k + 1) === "de"
                    && ["réserve", "solidarité", "dotation", "investissement", "placement", "secours", "prévoyance", "soutien", "compensation", "concours", "indemnisation", "péréquation", "relance", "urgence", "fonctionnement", "caisse"].includes(text(k + 2));
                if (firstPerson || fund) {
                    currentResults.splice(n, 1);
                    // Le modèle de langue ne doit pas reprendre la même alerte à cet endroit (veto qui ne
                    // retire aucune faute de Grammalecte).
                    currentResults.vetoes?.push({ start: r.start, end: r.end, rule: /^$/ });
                }
            }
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
                if (!currentResults.some((r) => r.start < end && token.start < r.end)) {
                    push(token, end, fix, message, rule, detail);
                }
            };
            const vetoes = currentResults.vetoes ?? [];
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
                        for (let n = currentResults.length - 1; n >= 0; n--) {
                            if (currentResults[n].start === pp.start && /_ppas_relative$/.test(currentResults[n].rule)) {
                                currentResults.splice(n, 1);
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

        function find(line, options = {}) {
            const tokens = tokenize(line);
            currentResults = null;
            const apostrophe = line.includes("’") ? "’" : "'";
            const results = [];
            const push = (token, end, fix, message, rule, detail = "homophone") => {
                results.push({
                    start: token.start,
                    end,
                    kind: "grammaire",
                    detail,
                    message,
                    suggestions: [fix].flat().map((f) => keepCase(token.text, f.replace("'", apostrophe))),
                    rule: `aria_homophone_${rule}`,
                });
            };
            currentResults = results;
            // Passages jugés justes par une règle d'Aria : les fautes de Grammalecte qui s'y
            // trouvent sont retirées (« elles se sont écrit » n'est pas à accorder).
            results.vetoes = [];
            // Corrections d'accord qui ne font pas d'alerte, mais servent à classer celles de Grammalecte.
            results.hints = [];
            tokens.forEach((token, i) => {
                switch (token.lower) {
                    case "sa":
                        if (ruleSa(tokens, i)) {
                            push(token, token.end, "ça", MESSAGES.ca, "sa_ca");
                        }
                        break;
                    case "et":
                        if (ruleEt(tokens, i)) {
                            push(token, token.end, "est", MESSAGES.est, "et_est");
                        }
                        break;
                    case "à":
                        if (ruleA(tokens, i)) {
                            const agreement = participleAfterAvoir(tokens, i);
                            if (agreement) {
                                const [k, form] = agreement;
                                const between = line.slice(token.end, tokens[k].start);
                                push(token, tokens[k].end, `a${between}${form}`, MESSAGES.a, "a_a");
                            } else {
                                push(token, token.end, "a", MESSAGES.a, "a_a");
                            }
                        }
                        break;
                    case "ces":
                    case "ses":
                        if (ruleSest(tokens, i) && !clauseStart(tokens, i)) {
                            push(token, token.end, "s'est", MESSAGES.sest, "ses_sest");
                        } else if (ruleCest(tokens, i)) {
                            push(token, token.end, "c'est", MESSAGES.cest, "ces_cest");
                        }
                        break;
                    case "c'":
                        if (tokens[i + 1]?.lower === "est" && ruleSest(tokens.slice(0, i).concat([token], tokens.slice(i + 2)), i)) {
                            push(token, tokens[i + 1].end, "s'est", MESSAGES.sest, "cest_sest");
                        }
                        break;
                    case "on":
                        if (ruleOnt(tokens, i)) {
                            push(token, token.end, "ont", MESSAGES.ont, "on_ont");
                        }
                        break;
                    case "quel":
                    case "quelle":
                    case "quels":
                    case "quelles":
                        if (ruleQuel(tokens, i)) {
                            const plural = /s$/.test(token.lower) || has(tokens[i + 1], /:3p/);
                            push(token, token.end, plural ? "qu'elles" : "qu'elle", MESSAGES.quelle, "quel_quelle");
                        }
                        break;
                    case "ni":
                        if (ruleNi(tokens, i)) {
                            push(token, token.end, "n'y", MESSAGES.ny, "ni_ny");
                        }
                        break;
                    case "son":
                        if (ruleSon(tokens, i)) {
                            push(token, token.end, "sont", MESSAGES.sont, "son_sont");
                        }
                        break;
                    case "ce":
                        if (ruleCe(tokens, i)) {
                            push(token, token.end, "se", MESSAGES.se, "ce_se");
                        }
                        break;
                    case "ou":
                        if (ruleOu(tokens, i, line)) {
                            push(token, token.end, "où", MESSAGES.ou, "ou_ou");
                        }
                        break;
                    default:
                        break;
                }
            });
            grammarRules(tokens, push, results.vetoes);
            campaignRules(tokens, push, line);
            bigBenchRules(tokens, push, line);
            realRules(tokens, push, line);
            campagne10Homophones(tokens, push, line);
            campagne10Accords(tokens, push, line);
            campagne10Participes(tokens, push, line);
            campagne10Conjugaison(tokens, push, line);
            campagne11Precision(tokens, push, line);
            campagne11Accords(tokens, push, line);
            campagne11Conjugaison(tokens, push, line);
            campagne11Homophones(tokens, push, line);
            campagne11Participes(tokens, push, line);
            if (options.formal) {
                registerRules(tokens, push, (kind) => {
                    results.at(-1).kind = kind;
                });
            }
            return results;
        }

        // Genre et nombre du sujet d'un participe employé avec « être » (« la tâche planifiée était
        // désactivée », « les mots de passe doivent être changés ») : « f:s », « m:p »… ou null.
        const MODALS = new Set(["pouvoir", "devoir", "aller", "sembler", "paraître", "vouloir"]);
        function agreementBefore(line, offset) {
            const tokens = tokenize(line);
            let k = tokens.findIndex((t) => t.start >= offset) - 1;
            const skippable = (t) => BE_FORMS.has(t.lower) || ["être", "été", "ne", "n'", "pas", "plus", "jamais", "toujours", "bien", "déjà", "encore"].includes(t.lower)
                || (AVOIR_FORMS.has(t.lower.replace("à", "a")) && tokens[tokens.indexOf(t) + 1]?.lower === "été")
                || morph(t).some((m) => /:V/.test(m) && MODALS.has(lemmaOf(m)));
            while (k >= 0 && !tokens[k].punct && skippable(tokens[k])) {
                k--;
            }
            if (k < 0 || tokens[k].punct) {
                return null;
            }
            if (has(tokens[k], /:[AQ]/) && !has(tokens[k], /:N/) && k > 0 && noun(tokens[k - 1], null)) {
                k--;  // « la tâche planifiée »
            }
            if (k > 1 && ["de", "d'"].includes(tokens[k - 1].lower) && noun(tokens[k - 2], null)) {
                k -= 2;  // « les mots de passe »
            }
            return subjectAgreement(tokens, k);
        }

        // Accord d'un adjectif ou d'un participe (utilisé par le worker pour classer les suggestions de
        // Grammalecte) : « délicieux » → délicieuse pour « une tarte ».
        const inflectWord = (word, gender, number) => inflectAdjective({ text: word, lower: word.toLowerCase(), punct: false }, gender, number);
        // Genre d'un nom : "f", "m" ou null (épicène, inconnu, ou à la fois nom masculin et féminin).
        const nounGender = (word) => {
            const nouns = morph({ text: word, lower: word.toLowerCase(), punct: false }).filter((m) => /:N/.test(m));
            if (!nouns.length || nouns.some((m) => /:e/.test(m))) {
                return null;
            }
            return nouns.every((m) => /:f/.test(m)) ? "f" : nouns.every((m) => /:m/.test(m)) ? "m" : null;
        };
        return { find, agreementBefore, inflectWord, nounGender };
    }

    return { create, tokenize };
})();
