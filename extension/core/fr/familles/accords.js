// Aria Plume — règles françaises, famille accords (groupe nominal, sujet et verbe, attribut).
// Une famille par fichier : chacune s'inscrit auprès de Homophones (homophones.js) au chargement par
// fr/worker.js, reçoit les outils du module (morphologie, ensembles de mots, fonctions communes) et
// rend ses règles. Chaque règle reçoit (tokens, push, line) et s'appelle dans find(), après les règles
// de homophones.js : d'abord celles des campagnes 10 et 11 dans leur ordre d'origine, puis les autres,
// famille par famille. Une nouvelle règle de cette famille s'ajoute ici et dans l'objet rendu.
"use strict";

Homophones.famille("accords", (outils) => {
    const {
        DET_SING,
        DET_PLUR,
        PREPOSITIONS,
        MESSAGES,
        BE_FORMS,
        SUBJECTS,
        COLLECTIVE,
        TIME_NOUNS,
        morph,
        has,
        isAdverb,
        isPureAdjective,
        isAcronym,
        ALL_DETS,
        coordinated,
        inflectAdjective: inflectBase,
        TENSE_ORDER,
        personForms,
        hasConj,
        lemmaOf,
        AVOIR_FORMS,
        NUMBER_WORDS_FR,
        QUANTITY_DETS,
        COLLECTIVE_FR,
        CLITICS,
        C10_PRENOMINAL,
        C10_DAYS,
        C10_MONTHS,
        C10_MODALS,
        C10_ADVERB_WORDS,
        c10MentAdverb,
        find,
    } = outils;

    // Campagne 13 : la première forme proposée pour un féminin n'est pas toujours celle de l'adjectif (« fin » → fin,
    // fine : le nom « la fin » passe devant) ; on prend alors la première qui en est une.
    const inflectAdjective = (token, gender, number) => {
        const form = inflectBase(token, gender, number);
        const entry = !form && gender === "f" && typeof suggFemSing !== "undefined" ? morph(token).find((m) => /:A/.test(m) && !/:Q/.test(m)) : null;
        if (!entry) {
            return form;
        }
        const forms = String((number === "p" ? suggFemPlur : suggFemSing)(lemmaOf(entry)) || "").split("|");
        return forms.find((f) => f && morph({ text: f, punct: false }).some((m) => /:A/.test(m) && /:[fe]:/.test(m) && new RegExp(`:[${number}i]`).test(m) && lemmaOf(m) === lemmaOf(entry))) ?? null;
    };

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

    // --- Campagne 13 (24/12/2026) : sujets au singulier ---
    // Déterminants du singulier que R1 ne lisait pas, et parts d'une chose (« une partie du jardin »).
    const C13_SINGULAR_DETS = new Set(["chaque", "tout", "toute", "aucun", "aucune", "nul", "nulle"]);
    // Verbes qui se construisent avec un adjectif employé comme adverbe derrière leur complément (« couper les
    // cheveux court », « vendre la maison cher »). Loin d'eux, l'adjectif va au nom (« montre une tache net »).
    const C13_ADVERBIAL_VERBS = new Set(["couper", "recouper", "tailler", "hacher", "trancher", "émincer", "râper", "moudre", "raser", "tondre", "coiffer", "peigner", "parler", "chanter", "jouer", "dire", "lire", "crier", "sonner", "viser", "tirer", "lancer", "jeter", "pousser", "taper", "frapper", "cogner", "serrer", "tenir", "porter", "casser", "arrêter", "stopper", "refuser", "payer", "vendre", "revendre", "acheter", "coûter", "louer", "estimer", "monter", "mettre", "faire", "voir", "garer", "poser", "planter", "creuser", "cuire", "servir", "boire", "manger", "sentir", "peser", "travailler", "écrire", "rouler", "conduire", "marcher", "laisser", "prendre", "fermer"]);
    // Les vrais adjectifs parmi ces adverbes (pas « un examen surprise », « le prix maximum », « le moins possible »).
    const C13_TRUE_ADJECTIVES = new Set(["court", "fort", "dur", "net", "faux", "cher", "bon", "mauvais", "haut", "bas", "grand", "ferme", "lourd", "gros", "fin", "menu", "clair", "profond", "large", "long", "plein", "vrai", "chaud", "froid", "doux", "frais", "droit"]);
    // Verbes sans objet qui, collés à un complément de lieu, annoncent leur sujet même quand la forme est aussi un
    // impératif ou un nom (« Entre les pavés pousse des herbes », « Parmi les invités figure trois ministres »).
    // Ailleurs, « Dans le couloir pousse les cartons » est un ordre.
    const C13_LOCATIVE = new Set(["revenir", "venir", "vivre", "figurer", "trôner", "subsister", "demeurer", "exister", "manquer", "traîner", "flotter", "résonner", "émerger", "briller", "stationner", "circuler", "défiler", "habiter", "loger", "siéger", "entrer", "tomber", "arriver", "alterner", "cohabiter", "pousser", "souffler", "reposer"]);
    // Mots qui ouvrent un complément de lieu, de temps ou de manière en tête de phrase.
    const C13_LEADS = new Set(["à", "au", "aux", "dans", "sur", "sous", "devant", "derrière", "avec", "entre", "parmi", "contre", "chez", "vers", "de", "du", "d'", "en", "par", "après", "avant", "depuis", "pendant", "dès", "autour", "près", "hors", "face", "au-dessus", "au-dessous", "au-delà", "vis-à-vis"]);
    // Noms de parents qui s'emploient sans déterminant, comme un nom propre.
    const C13_KIN = new Set(["papa", "maman", "papi", "papy", "mamie", "mamy", "tonton", "tata", "tatie", "pépé", "mémé", "pépère", "mémère"]);
    // Verbes qui donnent un attribut à leur complément (« je les veux propres »), et adjectifs qui restent alors
    // invariables (« je les ai eus bon marché »).
    const C13_OBJECT_ATTRIBUTE = new Set(["vouloir", "trouver", "rendre", "croire", "juger", "estimer", "préférer", "garder", "laisser", "imaginer", "savoir", "sentir", "supposer", "penser", "servir", "aimer"]);
    const C13_FIXED_ATTRIBUTE = new Set(["cher", "bon", "possible", "nécessaire", "utile", "fort", "haut", "bas", "clair", "ferme"]);
    // Adjectifs qui vont par paires opposées, ou qui classent : au singulier derrière un pluriel, ils peuvent désigner
    // une chose chacun (« des versions longue et courte », « des textes ancien et moderne », « des codes civil et pénal »).
    const C13_CONTRASTS = new Set(["long", "court", "grand", "petit", "gros", "haut", "bas", "large", "étroit", "chaud", "froid", "tiède", "sec", "humide", "lent", "rapide", "fort", "faible", "lourd", "léger", "simple", "double", "triple", "complexe", "composé", "public", "privé", "ouvert", "fermé", "droit", "gauche", "premier", "second", "dernier", "prochain", "plein", "creux", "vide", "direct", "indirect", "jeune", "vieux", "âgé", "riche", "pauvre", "mince", "épais", "clair", "foncé", "sombre", "doux", "amer", "salé", "sucré", "interne", "externe", "civil", "mobile", "fixe", "liquide", "gazeux", "solide", "convexe", "concave", "majeur", "mineur", "ancien", "moderne", "contemporain", "nouveau", "récent", "futur", "passé", "présent", "actuel", "classique", "bon", "mauvais", "vrai", "faux", "écrit", "oral", "nord", "sud", "est", "ouest", "pair", "impair", "religieux", "laïc", "laïque", "grec", "turc", "russe", "belge", "suisse", "corse", "arabe", "turque", "espagnol", "allemand", "dur", "mou", "cru", "cuit", "blanc", "singulier", "pluriel", "bref", "avant", "arrière", "gratuit", "payant", "vivant", "mort", "montant", "descendant", "entrant", "sortant", "gagnant", "perdant", "abstrait", "concret", "libre", "commun"]);
    const C13_RELATIONAL = /(?:al|el|ique|aire|ien|éen|ais|ois|ain|in|if|eur|ier)$/;
    const C13_STATES = (entry) => C12AC_STATES.has(lemmaOf(entry));
    // Noms qui s'emploient collés à un autre nom, et qui sont aussi des verbes (« la langue cible », « un projet pilote »).
    const C13_APPOSED = new Set(["cible", "pilote", "type", "limite", "source", "phare", "surprise", "record", "témoin", "réserve", "charge", "test", "relais", "réflexe", "cadre"]);
    // Nuances qui rendent une couleur invariable.
    const C13_SHADES = new Set(["clair", "foncé", "cassé", "vif", "pâle", "sombre", "marine", "ciel", "pomme", "bouteille", "nuit", "perle", "olive", "roi", "sapin", "anthracite", "canard", "citron", "bordeaux", "ardoise"]);
    const C13_NUMBERS = /^(?:quatorze|seize|soixante|cents|vingts|(?:dix|vingt|trente|quarante|cinquante|soixante|quatre)-\p{L}+(?:-\p{L}+)*)$/u;
    const C13_FRACTIONS = /^(?:tiers|quarts|cinquièmes|sixièmes|huitièmes|dixièmes)$/;
    const C13_PARTS = new Set(["partie", "moitié", "totalité", "quasi-totalité", "intégralité", "reste", "majorité", "ensemble", "quart", "tiers"]);

    // --- Campagne 12 (15/12/2026) : le nom auquel se rapporte l'adjectif, le déterminant ou le nom ---
    // Adjectifs qui s'emploient aussi comme adverbes après le complément d'un verbe (« couper les cheveux
    // court », « chanter la chanson faux », « hacher les oignons fin ») : pas d'accord forcé, sauf derrière
    // une préposition, « être » ou « avoir » (« avec une pointe fin », « c'est une voix fin », « il a les
    // cheveux court »).
    const C12AC_ADVERBIAL = new Set(["court", "fort", "dur", "net", "juste", "faux", "cher", "bon", "mauvais", "haut", "bas", "grand", "droit", "ferme", "lourd", "gros", "fin", "menu", "serré", "clair", "ras", "profond", "large", "long", "plein", "vrai", "chaud", "froid", "possible", "seul", "même", "tout", "debout", "demi", "mi", "nu", "feu", "standard", "maximum", "minimum", "extra", "super", "top", "pire", "bref", "pile", "fixe", "ensemble", "exprès", "double", "bio", "nature", "surprise"]);
    // Adjectifs d'état, qui se détachent volontiers pour qualifier le sujet (« Il est rentré de la piscine
    // fatigué ») : un sujet ou un autre nom qui s'accorde avec eux suffit à les laisser.
    const C12AC_STATES = new Set(["seul", "heureux", "content", "satisfait", "fier", "triste", "furieux", "malade", "ivre", "nu", "mort", "libre", "prêt", "sûr", "certain", "conscient", "jaloux", "fou", "calme", "silencieux", "inquiet", "sain", "sauf", "immobile", "pensif", "songeur", "muet", "absent", "présent", "debout", "enceinte", "joyeux", "nerveux", "anxieux", "honteux", "confiant", "méfiant", "ravi", "épuisé", "trempé", "affamé"]);
    // Liens d'un complément du nom (« le bout des doigts », « l'étude de la langue », « un livre pour les enfants »).
    const C12AC_LINKS = new Set(["de", "d'", "à", "en", "pour", "sur", "avec", "par", "sans", "sous", "dans", "chez", "entre", "contre", "vers", "envers", "selon", "parmi", "malgré", "après", "avant", "pendant", "depuis", "durant", "comme", "et", "ou", "ni"]);
    // Après l'adjectif : fin du groupe (« des choses bizarre. », « des lettres kabyle ? », « des relations
    // personnelle de confiance », « des êtres vivant qui »).
    const C12AC_CLOSERS = new Set(["et", "ou", "ni", "mais", "car", "donc", "puis", "qui", "que", "qu'", "dont", "où", "à", "au", "aux", "de", "d'", "du", "des", "pour", "dans", "sur", "avec", "sans", "en", "par", "chez", "vers", "contre", "entre", "sous", "depuis", "pendant", "comme", "après", "avant", "selon", "malgré", "parmi", "jusqu'", "lors"]);
    // Pronoms qui peuvent porter l'adjectif placé après leur complément (« l'une de mes chansons préférée »).
    const C12AC_PRONOUN_HEADS = { un: "m:s", une: "f:s", chacun: "m:s", chacune: "f:s", aucun: "m:s", aucune: "f:s", celui: "m:s", celle: "f:s", ceux: "m:p", celles: "f:p", certains: "m:p", certaines: "f:p", plusieurs: ":p", beaucoup: ":p", tous: "m:p", toutes: "f:p", "quelques-uns": "m:p", "quelques-unes": "f:p" };
    // Déterminants au singulier : genre, et forme de l'autre genre devant une consonne.
    const C12AC_DET_GENDER = { le: "m", un: "m", ce: "m", mon: "m", ton: "m", son: "m", la: "f", une: "f", cette: "f", ma: "f", ta: "f", sa: "f" };
    const C12AC_DET_SWITCH = { le: "la", la: "le", un: "une", une: "un", ce: "cette", cette: "ce", mon: "ma", ma: "mon", ton: "ta", ta: "ton", son: "sa", sa: "son" };
    // Déterminants pluriels qui ne sont jamais des pronoms compléments (« les » peut l'être : « il les carte »).
    const C12AC_PLURAL_ONLY_DETS = new Set(["des", "ces", "mes", "tes", "ses", "nos", "vos", "leurs", "plusieurs", "quelques", "certains", "certaines", "différents", "différentes", "divers", "diverses", "nombreux", "nombreuses"]);
    // Noms collectifs (« ma famille », « notre équipe ») : sans complément, le verbe reste au singulier.
    const C12AC_COLLECTIVES = new Set(["famille", "équipe", "couple", "groupe", "foule", "troupe", "bande", "armée", "police", "peuple", "public", "gouvernement", "comité", "jury", "orchestre", "classe", "assemblée", "direction", "personnel", "compagnie", "association", "société", "clientèle", "population", "génération", "jeunesse", "chorale", "patrouille", "tribu", "meute", "troupeau", "équipage", "délégation", "commission", "municipalité", "administration", "noblesse", "bourgeoisie", "opposition"]);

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
    // Campagne 12 (15/12/2026) : R1, sujet au singulier, aussi collé à son verbe en tête de phrase (« La
    //     chaussée sont verglacée » → est, où Grammalecte ne voit que l'attribut) et après une virgule qui suit
    //     une proposition complète ou une exclamation (« Sois prudent, la route sont… », « Quelle joie, ma
    //     fille ont… ») ; « étaient » y est la forme d'« être » avant celle d'« étayer ». Voir aussi
    //     campagne12Accords.
    // Outils de la campagne 10 sur la ligne découpée en mots (bornes de phrase, groupes nominaux, sujets,
    // verbes conjugués) : partagés par campagne10Accords et campagne11Accords (campagne 11, 15/12/2026).
    // Campagne 13 : retire une remarque d'accord d'une autre règle d'Aria, quand le sujet trouvé ici la
    // contredit (« Les photos que le journaliste, pressé par le temps, envoyait » : « envoyait » est juste).
    function c13Retire(token, rule) {
        const results = outils.currentResults;
        for (let r = results.length - 1; r >= 0; r--) {
            if (results[r].start < token.end && token.start < results[r].end && rule.test(results[r].rule)) {
                results.splice(r, 1);
            }
        }
    }

    function c10AccordsTools(tokens) {
        const text = (k) => tokens[k]?.lower ?? "";
        const adjacent = (a, b) => !!a && !!b && a.end === b.start;
        const finiteRe = /:V[^/]*:(Ip|Iq|Is|If|K|Sp)/;
        const pureFinite = (t) => !!t && !t.punct && has(t, finiteRe) && !has(t, /:[NAQWGRDBM]/);
        // Campagne 13 : lecture de verbe à la 3e personne, seule à pouvoir suivre un groupe nominal (« assis »,
        // « surpris », « mis » sont aussi des passés simples, mais seulement à la 1re et à la 2e personne).
        const thirdFinite = (t) => morph(t).some((m) => finiteRe.test(m) && /:3[sp]/.test(m));
        const unknownWord = (t) => !!t && !t.punct && morph(t).length === 0 && /^\p{Ll}/u.test(t.text);
        const genderOf = (t) => {
            const nouns = morph(t).filter((m) => /:N/.test(m));
            return !nouns.length ? null : nouns.every((m) => /:f/.test(m)) ? "f" : nouns.every((m) => /:m/.test(m)) ? "m" : null;
        };
        const adjReadings = (t) => morph(t).filter((m) => /:[AQ]/.test(m));
        const agrees = (t, gender, number) => adjReadings(t).some((m) => (!gender || new RegExp(`:[${gender}e]:`).test(m)) && new RegExp(`:[${number}i]`).test(m));
        const ownGender = (t) => (adjReadings(t).every((m) => /:f/.test(m)) ? "f" : "m");
        // (Campagne 13 : aussi « trois cents », « quatre-vingts », « soixante ».)
        const isNumber = (t) => !!t && ((NUMBER_WORDS_FR.has(t.lower) && t.lower !== "neuf") || C13_NUMBERS.test(t.lower) || (/^\d+$/.test(t.text) && Number(t.text) >= 2));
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
                } else if (isAcronym(t) || /^\d+$/.test(t.text) || (/^[A-Z]$/.test(t.text) && !(t.text === "A" && has(tokens[j + 1], /:Q/)))) {
                    j++;  // (campagne 13 : « le couloir A », « l'annexe B »)
                } else if (t.lower === "côté" && nominal(tokens[j + 1])) {
                    j += 2;  // campagne 13 : « Les données côté client »
                } else if (appositions < 2 && has(t, /:N/) && !has(t, /:[VAQGRDWBM]/) && /^\p{Ll}/u.test(t.text) && !C10_LIVING.has(t.lower)) {
                    appositions++;
                    j++;
                } else if (has(t, /:[AQ]/) && !thirdFinite(t) && !has(t, /:[GRDWB]/) && !/^\p{Lu}/u.test(t.text)) {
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
                // (Campagne 13 : un participe devenu nom non plus : « Les données côté client », « les employés cadres ».)
                const nounThenAdjective = has(t, /:N/) && (has(after, /:A/) || has(t, /:Q/)) && !C10_PRENOMINAL.test(t.lower);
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
        // Groupe qui commence en k : { head, end, number } ou null. Un adjectif qui ne s'accorde pas fait
        // renoncer au singulier (« la porte bleues » : le nombre est douteux). Au pluriel, le déterminant et
        // le nom suffisent (campagne 13 : « Les colis livré en point relais devra » → devront ; quand
        // Grammalecte corrige lui-même le verbe avec le groupe, sa remarque prime toujours).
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
            // (« personne » derrière un déterminant est un nom, pas le pronom : « Toute personne étrangère au service ».)
            // (Campagne 13 : « les équipes », « nos familles » : au pluriel, un collectif commande le pluriel.)
            const collective = plural && C12AC_COLLECTIVES.has(head.lower.replace(/s$/, ""));
            if (!nouns.length || !fits || (!collective && excludedHead(head)) || (has(head, /:[GRDW]/) && head.lower !== "personne")) {
                return null;
            }
            if (!plural && tokens.slice(body.head + 1, body.end).some((t) => !t.punct && adjReadings(t).length && !agrees(t, null, number))) {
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
                // (Campagne 13 : Grammalecte ne lit pas un nombre en plusieurs mots, « Trois cents coureurs prendra ».)
                const compound = isNumber(tokens[j]) && (isNumber(tokens[j + 1]) || C13_NUMBERS.test(text(j)));
                return { head: group.head, end: group.end, label: labelOf(k, group.head), gender: genderOf(tokens[group.head]), compound };
            }
            // Deux groupes coordonnés, le premier collé à « et » (« la qualité de l'eau et des services »
            // reste : « et » y coordonne deux compléments).
            // (Campagne 13 : « Un seul résultat faux et le réglage est jugé instable » : « et » y vaut « alors ».)
            if (["un", "une"].includes(text(k)) && ["seul", "seule"].includes(text(k + 1))) {
                return null;
            }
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
                let s0 = sentenceStart(k - 1);
                // (Campagne 13 : parenthèse fermée juste avant « et » : la phrase a commencé avant elle.)
                if (text(k - 2) === ")") {
                    const open = tokens.slice(0, k - 2).findLastIndex((t) => t.text === "(");
                    s0 = open > 0 ? sentenceStart(open) : s0;
                    s0 = tokens.slice(s0, open).some((t) => pureFinite(t)) ? s0 : k - 1;
                }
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
            // Campagne 13 : corrélation (« plus j'avance, plus les personnages me semble »).
            if (["plus", "moins"].includes(before.lower) && (k < 2 || boundary(k - 2) || [",", "et"].includes(text(k - 2)))) {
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
            // Campagne 13 : l'adjectif de l'incise peut lui-même être mal accordé derrière un sujet pluriel (« Les
            // volontaires, fatigué par la marche, reprenait » → reprenaient) ; « une fois lavées », « sitôt rentrés ».
            if (["une", "sitôt", "aussitôt"].includes(f)) {
                a += f === "une" && text(a + 1) === "fois" ? 2 : f === "une" ? 0 : 1;
            }
            const apposition = !!tokens[a] && has(tokens[a], /:[AQ]/) && !thirdFinite(tokens[a]) && !has(tokens[a], /:[GRDWB]/) && (number === "p" || agrees(tokens[a], null, number));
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
        // Campagne 13 : suite d'un groupe sujet pluriel derrière son nom ou son premier adjectif, même mal
        // accordée : adjectif précédé d'un adverbe (« des outils aussi lourd finira ») ou coordonné au
        // précédent (« Les routes étroite et sinueux du massif ralentissait »). Un adjectif qui peut être un
        // verbe (« sombre ») ne compte que devant un verbe conjugué. Indice après, ou -1.
        const c13Tail = (j) => {
            const adjectival = (t) => !!t && !t.punct && has(t, /:[AQ]/) && !has(t, /:[GRDB]/) && !/^\p{Lu}/u.test(t.text);
            let a = j;
            if (["et", "ou", "mais", ","].includes(text(a))) {
                if (!adjectival(tokens[a - 1])) {
                    return -1;
                }
                a++;
            }
            const start = a;
            while (tokens[a] && a - start < 3 && ((C10_ADVERBS.has(text(a)) && !["un", "pas", "jamais", "donc", "alors", "aussi"].includes(text(a))) || (["aussi", "non"].includes(text(a)) && adjectival(tokens[a + 1])) || c10MentAdverb(tokens[a]))) {
                a++;
            }
            const t = tokens[a];
            if (a === j || !adjectival(t) || (tokens[a + 1] && nominal(tokens[a + 1]) && !has(tokens[a + 1], /:[AVQ]/))) {
                return -1;
            }
            let v = a + 1;
            while (CLITICS.has(text(v)) && v - a <= 3) {
                v++;
            }
            return !thirdFinite(t) || singularVerb(tokens[v]) || pureFinite(tokens[v]) ? nounTailEnd(a + 1) : -1;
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
            // Campagne 13 : « Les deux tiers des salariés », « Les trois quarts de nos clients », « La plupart des
            // exposants » : le nom compté commande le pluriel (pas « Les deux tiers du terrain »).
            const m = isNumber(tokens[k + 1]) ? k + 2 : k + 1;
            if ((t.lower === "la" && text(k + 1) === "plupart") || (C10_DEFINITE_PLURAL.has(t.lower) && C13_FRACTIONS.test(text(m)))) {
                const of = t.lower === "la" ? k + 2 : m + 1;
                const counted = groupAt(["de", "d'"].includes(text(of)) ? of + 1 : of, C10_PLURAL_DETS);
                return counted ? { head: counted.head, end: counted.end, label: labelOf(k, counted.head), gender: genderOf(tokens[counted.head]), number: "p", unseen: true } : null;
            }
            // Campagne 13 : « Celles du premier rang », « Ceux que tu vois ».
            if (["ceux", "celles"].includes(t.lower) && ["de", "d'", "du", "des", "que", "qu'", "qui", "dont"].includes(text(k + 1))) {
                return { head: k, end: k + 1, label: t.text, gender: t.lower === "ceux" ? "m" : "f", number: "p", unseen: true, sure: true };
            }
            // (Campagne 13 : aussi derrière un adjectif, « Les nouvelles fenètres isole ».)
            const w = C10_PRENOMINAL.test(text(k + 1)) && agrees(tokens[k + 1], null, "p") ? k + 2 : k + 1;
            const word = tokens[w];
            if (C10_DEFINITE_PLURAL.has(t.lower) && unknownWord(word) && /^\p{Ll}{2,}[sx]$/u.test(word.text)) {
                return { head: w, end: nounTailEnd(w + 1), label: labelOf(k, w), gender: null, number: "p", unseen: true };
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
        // (Campagne 12 : `wide` à faux, sans les ouvertures après une virgule ajoutées à la campagne 12.)
        const c11acSingularOpens = (k, wide = true) => {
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
            if (lead.length === 0 || lead.some((t) => t.text === ",") || !lead0 || lead0.punct) {
                return false;
            }
            // Campagne 12 : aussi après une proposition complète, qui ne commence pas par un groupe nominal
            // (« Vous vous trompez, ma femme sont… », « Sois prudent, la route sont… ») ; après une
            // exclamation ou un complément court (« Quelle joie, ma fille ont… », « Au printemps, le ciel
            // sont… »). Pas après une énumération (« Le pain, la viande sont chers »).
            const clause = !ALL_DETS.has(lead0.lower) && lead.some((t) => pureFinite(t) || AVOIR_FORMS.has(t.lower) || BE_FORMS.has(t.lower) || has(t, /:E:/));
            const short = lead.length <= 3 && ["quel", "quelle", "attention", "bref", "hélas", "oui", "non", "bon", "ah", "oh", "eh", "tiens", "voilà", "voici", "merci", "enfin", "ainsi", "alors", "au", "aux", "à", "chez", "avec", "sans", "sous", "vers", "durant", "lors", "parfois", "souvent", "toujours", "maintenant", "ensuite", "puis", "heureusement", "malheureusement"].includes(lead0.lower);
            return (wide && (clause || short))
                || ["quand", "si", "s'", "lorsque", "lorsqu'", "comme", "puisque", "puisqu'", "dès", "après", "avant", "pendant", "depuis", "pour", "selon", "malgré", "en", "dans", "sur", "par", "bien", "même", "hier", "demain", "désormais", "aujourd"].includes(lead0.lower) || c10MentAdverb(lead0);
        };
        // Campagne 13 : autres sujets au singulier, dont le verbe ne peut être au pluriel. « Toute rature »,
        // « Chaque participant », « Aucun colis » ; la partie d'une chose (« Une partie de la toiture », « La
        // moitié du gâteau », pas « du groupe », collectif) ; « Chacun d'eux », « Aucune d'entre elles ».
        const c13SingularSubject = (k) => {
            const det = text(k);
            if (C13_SINGULAR_DETS.has(det)) {
                const group = groupAt(k, C13_SINGULAR_DETS);
                if (group && !C11AC_LOOSE_SINGULAR.has(tokens[group.head].lower)) {
                    return { head: group.head, end: group.end, label: labelOf(k, group.head), gender: genderOf(tokens[group.head]), number: "s" };
                }
            }
            if (["chacun", "chacune", "aucun", "aucune"].includes(det) && text(k + 1) === "d'") {
                const p = text(k + 2) === "entre" ? k + 3 : k + 2;
                if (["eux", "elles", "nous", "vous"].includes(text(p))) {
                    return { head: p, end: p + 1, label: labelOf(k, p), gender: det.endsWith("e") ? "f" : "m", number: "s", unseen: true };
                }
            }
            const part = ["la", "le", "une", "l'"].includes(det) ? k + (["bonne", "grande", "petite", "grosse", "majeure"].includes(text(k + 1)) ? 2 : 1) : -1;
            if (part > 0 && C13_PARTS.has(text(part))) {
                const contracted = text(part + 1) === "du";
                const whole = contracted ? groupBody(part + 2) : ["de", "d'"].includes(text(part + 1)) ? groupAt(part + 2, C10_SINGULAR_DETS) : null;
                const noun = whole ? tokens[whole.head] : null;
                if (noun && morph(noun).some((m) => /:N/.test(m)) && morph(noun).filter((m) => /:N/.test(m)).every((m) => /:s/.test(m)) && !looseHead(noun) && !C12AC_COLLECTIVES.has(noun.lower) && !C11AC_LOOSE_SINGULAR.has(noun.lower)) {
                    return { head: whole.head, end: whole.end, label: labelOf(k, whole.head), gender: null, number: "s" };
                }
            }
            return null;
        };
        // Campagne 13 : groupe au singulier derrière « et » qui ouvre une nouvelle proposition (« Le magasin est
        // fermé et la caissière sont partie »). Il faut une proposition déjà complète depuis la dernière
        // coupure : un verbe conjugué de plus que de relatives et de subordonnées ouvertes (pas « que le maire
        // et la secrétaire sont », « L'homme que j'ai vu et la femme étaient »).
        const c13AfterEt = (k) => {
            if (text(k - 1) !== "et") {
                return false;
            }
            const s0 = sentenceStart(k - 1);
            let clauses = 0;
            for (let p = k - 2; p >= s0 && tokens[p].text !== "," && !["mais", "car", "donc"].includes(text(p)); p--) {
                if (pureFinite(tokens[p]) || AVOIR_FORMS.has(text(p)) || BE_FORMS.has(text(p))) {
                    clauses++;
                } else if ((C11AC_PENDING.has(text(p)) || C11AC_OPENERS.has(text(p))) && !["celui", "celle", "ceux", "celles"].includes(text(p))) {
                    if (clauses-- === 0) {
                        return false;  // « combien l'écoute et la patience étaient » : deux sujets coordonnés
                    }
                }
            }
            return clauses > 0;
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
            // Campagne 12 : d'abord le verbe dont c'est la forme régulière (« étaient » : être, pas la variante
            // rare d'« étayer », qui faisait proposer « étaye »).
            const regular = (m) => (conj.getConj(lemmaOf(m), `:${/:(Ip|Iq|Is|If|K|Sp)/.exec(m)[1]}`, ":3p") === t.lower ? 0 : 1);
            return entries.sort((a, b) => regular(a) - regular(b) || order(a) - order(b))[0];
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
        // Campagne 13 : aussi derrière l'infinitif d'un verbe comme « être » (« Ces falaises peuvent être
        // dangereux », « Ils ont beau être riche ») ; et les adjectifs coordonnés qui suivent le premier
        // (« Ces melons deviennent mous et fade »). `weak` : la remarque cède la place à celle de Grammalecte.
        const c13Coordinated = (a, subject, number, gender, thing, add, rule) => {
            let previous = a;
            for (let steps = 0; steps < 3; steps++) {
                let k = previous + 1;
                if (!["et", "ou", "mais", "ni", ","].includes(text(k))) {
                    return;
                }
                const comma = text(k) === ",";
                k += comma && ["et", "ou", "mais"].includes(text(k + 1)) ? 2 : 1;
                while ((C10_ADVERBS.has(text(k)) && text(k) !== "un") || ["même", "non", "fort", "presque", "tout", "parfois"].includes(text(k)) && has(tokens[k + 1], /:[AQ]/) || c10MentAdverb(tokens[k])) {
                    k++;
                }
                const t = tokens[k];
                const after = tokens[k + 1];
                const closes = !after || after.punct || C12AC_CLOSERS.has(after.lower) || C10_ADVERB_WORDS.has(after.lower);
                const color = (x) => morph(x).some((m) => /:A/.test(m) && C10_COLORS.has(lemmaOf(m)));
                if (!t || t.punct || !adjReadings(t).length || has(t, /:[GRDB]/) || /^\p{Lu}/u.test(t.text) || !closes || ["de", "d'"].includes(after?.lower) && has(t, /:N/)
                    || color(t) || (comma && !["et", "ou", "mais", ",", ".", "!", "?", ";"].includes(after?.lower ?? "."))) {
                    return;
                }
                if (!agrees(t, null, number) || (gender && thing && !agrees(t, gender, number))) {
                    const form = inflectAdjective(t, gender ?? (adjReadings(tokens[a]).every((m) => /:f/.test(m)) ? "f" : ownGender(t)), number);
                    if (form && form !== t.lower) {
                        add(t, t.end, form, `${MESSAGES.attribut} « ${subject.label} », comme l'adjectif placé avant : « ${form} ».`, rule, "accord");
                    }
                }
                previous = k;
            }
        };
        // Campagne 13 : adjectif détaché vers le sujet, « Elle quitta les lieux fière et droite », « Il regardait ses
        // sœurs inquiet » : il a le genre du pronom sujet et pas celui du nom pluriel d'à côté. Au masculin, qui est
        // aussi la forme qu'on laisse par oubli (« Il peint des maisons blanc »), seulement un adjectif d'état.
        const c13Detached = (i) => {
            let n = i - 1;
            while (n > 0 && (["et", "mais"].includes(text(n)) || (adjReadings(tokens[n]).length > 0 && !has(tokens[n], /:N[^/]*:p/) && agrees(tokens[n], null, "s")))) {
                n--;
            }
            const gender = genderOf(tokens[n]);
            const lead = text(sentenceStart(i));
            const own = lead === "elle" ? "f" : lead === "il" ? "m" : null;
            return !!own && !!gender && own !== gender && has(tokens[n], /:N[^/]*:p/) && agrees(tokens[i], own, "s") && !agrees(tokens[i], gender, "s")
                && (own === "f" || C12AC_STATES.has(text(i)) || adjReadings(tokens[i]).some((m) => C12AC_STATES.has(lemmaOf(m))));
        };
        const c13PastCopula = (v) => {
            let k = v + 1;
            while (C10_ADVERBS.has(text(k)) && text(k) !== "un") {
                k++;
            }
            return AVOIR_FORMS.has(text(v)) && morph(tokens[k]).some((m) => /:Q/.test(m) && ["paraître", "sembler", "demeurer"].includes(lemmaOf(m))) ? k : -1;
        };
        const c11acAttribute = (v, subject, entry, add, weak = false) => {
            const number = subject.number ?? "p";
            const rule = weak ? "accord_attribut" : "attribut_sujet_loin";
            let a = v + 1;
            // Campagne 13 : temps composé de « paraître », « sembler », « rester » (« m'ont paru injuste » → injustes).
            const past = c13PastCopula(v);
            if (past > 0) {
                return c11acAttribute(past, subject, morph(tokens[past]).find((m) => /:Q/.test(m)), add, weak);
            }
            const modal = C10_MODALS.has(lemmaOf(entry)) || text(a) === "beau";
            if (modal) {
                let k = a;
                while (text(k) === "beau" || C10_ADVERB_WORDS.has(text(k)) || c10MentAdverb(tokens[k])) {
                    k++;
                }
                const infinitive = morph(tokens[k]).find((m) => /:Y/.test(m) && C10_COPULAS.has(lemmaOf(m)));
                if (infinitive) {
                    return c11acAttribute(k, subject, infinitive, add, weak);
                }
                if (!C10_COPULAS.has(lemmaOf(entry))) {
                    return;
                }
            }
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
            // (Campagne 13 : « me semblent juste et utile » : « juste » n'est pas un adverbe devant une coupure.)
            const bare = !after || after.punct || ["et", "ou", "mais"].includes(after.lower);
            // (« neuf » est un nombre, sauf coordonné à un adjectif : « neuf ou ancien » ; un verbe homographe, « légitime »,
            // « content », ne peut pas suivre le verbe de si près.)
            const ninth = adjective?.lower === "neuf" && ["et", "ou", "mais"].includes(after?.lower) && has(tokens[a + 2], /:A/) && !has(tokens[a + 2], /:[BG]/);
            const adjectiveOk = !!adjective && !adjective.punct && has(adjective, /:A/) && (ninth || !has(adjective, bare ? /:[GRDB]/ : /:[GRDWB]/)) && (bare || ["de", "d'", "du", "des", "pour", "à"].includes(after.lower) || !has(adjective, finiteRe)) && !/^\p{Lu}/u.test(adjective.text)
                && (lemmaOf(entry) !== "être" || motion || !has(adjective, /:Q/));
            // (« Ses cheveux étaient noir de jais », « Ils sont bien sûr ressortis », « Elle est un petit peu fatiguée ».)
            // (« n'est pas un prompt », « elle est un correctif de Windows » : un nom derrière « un ».)
            if (adjective && (text(a - 1) === "un" || (["de", "d'"].includes(after?.lower) && C10_COLORS.has(lemmaOf(adjReadings(adjective)[0] ?? ""))) || (adjective.lower === "sûr" && text(a - 1) === "bien") || after?.lower === "peu")) {
                return;
            }
            const head = tokens[subject.head];
            const thing = !!subject.sure || (!C10_LIVING.has(head.lower) && !C10_LIVING_SUFFIX.test(head.lower) && !subject.unseen);
            const gender = subject.gender ?? (text(a - 1) === "toutes" ? "f" : null);
            // Campagne 13 : les adjectifs coordonnés, même quand le premier est un participe déjà accordé.
            if (adjReadings(adjective).length && (ninth || !has(adjective, /:[GRDB]/))) {
                c13Coordinated(a, subject, number, gender, thing, add, rule);
            }
            if (!adjectiveOk || (after && !after.punct && (nominal(after) || (["de", "d'", "à", "que", "qu'"].includes(after.lower) && !weak)))) {
                return;
            }
            let form = null;
            if (!agrees(adjective, null, number)) {
                form = inflectAdjective(adjective, gender ?? ownGender(adjective), number);
            } else if (gender && thing && !agrees(adjective, gender, number)) {
                form = inflectAdjective(adjective, gender, number);
            }
            if (form && form !== adjective.lower) {
                add(adjective, adjective.end, form, `${MESSAGES.attribut} « ${subject.label} » : « ${form} ».`, rule, "accord");
            } else if (!form && (!gender || agrees(adjective, gender, number))) {
                c13Retire(adjective, /_accord_attribut$/);
                outils.currentResults.vetoes.push({ start: adjective.start, end: adjective.end, rule: /ppas_(?:sujet_)?être_accord|gn_/, inside: true });
            }
        };
        return {
            text, adjacent, finiteRe, pureFinite, unknownWord, genderOf, adjReadings, agrees, ownGender, isNumber,
            labelOf, boundary, sentenceStart, sentenceEnd, techEnd, nominal, nounLike, nounTailEnd, groupBody,
            complementEnd, looseHead, excludedHead, groupAt, pluralSubject, opensClause, verbEntry, singularVerb,
            verbish, opensGroup, groupBefore,
            c11acTimeLead, c11acGroupEnd, c11acClauseTail, c11acRelative, c11acIncise, c11acPluralSubject, c11acSingularSubject, c11acSingularOpens, c11acPluralVerb, c11acInvertedAfter, c11acAttribute,
            thirdFinite, c13Tail, c13SingularSubject, c13AfterEt, c13PastCopula, c13Detached
        };
    }

    function campagne10Accords(tokens, push, line) {
        if (!hasConj) {
            return;
        }
        // Seulement là où aucune autre règle d'Aria n'a parlé. Quand Grammalecte signale déjà le passage,
        // nos accords lui cèdent la place mais servent à classer ses corrections (« prefer », worker.js).
        const add = (token, end, fix, message, rule, detail) => {
            if (!outils.currentResults.some((r) => r.start < end && token.start < r.end)) {
                push(token, end, fix, message, rule, detail);
                outils.currentResults.at(-1).prefer = true;
            }
        };
        const veto = (start, end) => outils.currentResults.vetoes.push({ start, end, rule: /gn_/, inside: true });
        const {
            text, adjacent, finiteRe, pureFinite, unknownWord, genderOf, adjReadings, agrees, ownGender, isNumber,
            labelOf, boundary, sentenceStart, sentenceEnd, techEnd, nominal, nounLike, nounTailEnd, groupBody,
            complementEnd, looseHead, excludedHead, groupAt, pluralSubject, opensClause, verbEntry, singularVerb,
            verbish, opensGroup, groupBefore,
            c11acTimeLead, c11acGroupEnd, c11acClauseTail, c11acRelative, c11acIncise, c11acPluralSubject, c11acSingularSubject, c11acSingularOpens, c11acPluralVerb, c11acInvertedAfter, c11acAttribute,
            thirdFinite, c13Tail, c13SingularSubject, c13AfterEt, c13PastCopula, c13Detached
        } = c10AccordsTools(tokens);

        tokens.forEach((token, i) => {
            if (token.punct) {
                return;
            }
            // R1. Sujet loin de son verbe : pluriel (campagne 10), et depuis la campagne 11 au singulier, après
            // « N d'entre eux », ou avec un nom absent du dictionnaire.
            // (Campagne 12 : le groupe au singulier n'attend plus que le groupe au pluriel ouvre aussi la
            // proposition ; il a ses propres conditions, c11acSingularOpens.)
            const pluralOpens = opensClause(i);
            // (Campagne 13 : aussi derrière « et » après une proposition complète, et avec « toute », « chaque »…)
            const singularOpens = (C10_SINGULAR_DETS.has(token.lower) || C13_SINGULAR_DETS.has(token.lower) || ["chacun", "chacune"].includes(token.lower)) && (c11acSingularOpens(i) || c13AfterEt(i) || (["tout", "toute"].includes(text(i - 1)) && C10_SINGULAR_DETS.has(token.lower) && (c11acSingularOpens(i - 1) || c13AfterEt(i - 1))));
            // (Ouvertures nouvelles de la campagne 12 : seulement pour corriger un verbe au pluriel ; l'attribut d'un
            // verbe déjà au singulier garde les conditions de la campagne 11, le groupe pouvant être une apposition,
            // « Tatoeba est une bibliothèque, une immense salle… ».)
            const strictSingularOpens = pluralOpens && singularOpens && c11acSingularOpens(i, false);
            if (pluralOpens || singularOpens) {
                const subject = (pluralOpens ? pluralSubject(i) ?? c11acPluralSubject(i) : null) ?? (singularOpens ? c11acSingularSubject(i) ?? c13SingularSubject(i) : null);
                // (Campagne 13 : « Le check « CodeQL » des résultats finit » : « des » y ouvre un complément.)
                if (subject && !(token.lower === "des" && ["»", "”", ")"].includes(tokens[i - 1]?.text))) {
                    // (« plus les critiques et les réussites sont fréquents » : genre du seul second nom, incertain.)
                    if (["et", "ou"].includes(text(i - 1)) && nominal(tokens[i - 2]) && !subject.coordinated) {
                        subject.gender = subject.gender === "f" ? null : subject.gender;
                    }
                    const number = subject.number ?? "p";
                    let j = subject.end;
                    let last = subject.head;
                    let incises = 0;
                    let separated = false;
                    // Campagne 13 : adjectifs et participes du groupe sujet et de ses incises, tant qu'aucun
                    // complément ne s'est glissé entre eux et le nom : ils prendront l'accord avec le verbe.
                    const modifiers = [];
                    let complements = 0;
                    // (Dans une incise, l'adjectif va au sujet même derrière un complément : « Les ruelles du port,
                    // étroite et humide, sentait ».)
                    const modifiersIn = (from, to, incise = false) => {
                        for (let m = from; (incise || !complements) && m < to && tokens[m] && (tokens[m].text === "," || !tokens[m].punct); m++) {
                            if (C10_PRENOMINAL.test(text(m)) && has(tokens[m + 1], /:N/)) {
                                break;  // « Les tests grand public » : locution nominale invariable
                            }
                            if (adjReadings(tokens[m]).length && !has(tokens[m], /:[GRDWB]/)) {
                                modifiers.push(tokens[m]);
                            } else if (![",", "et", "ou", "une", "fois", "sitôt", "aussitôt"].includes(text(m)) && !C10_ADVERBS.has(text(m)) && !c10MentAdverb(tokens[m])) {
                                break;
                            }
                        }
                    };
                    modifiersIn(subject.head + 1, subject.end);
                    for (let steps = 0; steps < 10; steps++) {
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
                            modifiersIn(j, inc, true);
                            j = inc;
                            continue;
                        }
                        // (Au singulier, seulement un adjectif déjà accordé : « Toute absence non justifiée ».)
                        const reach = c13Tail(j);
                        const tail = number === "p" || (reach > 0 && text(j) !== "," && tokens.slice(j, reach).every((t) => !adjReadings(t).length || agrees(t, subject.gender, "s"))) ? reach : -1;
                        if (tail > 0) {
                            separated = true;
                            modifiersIn(j, tail);
                            j = tail;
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
                        // Campagne 13 : « Deux candidats sur cinq échoue », « Les piles vendues avec ne tient pas ».
                        const past = number !== "p" ? 0 : text(j) === "sur" && isNumber(tokens[j + 1]) && !nominal(tokens[j + 2]) ? 2
                            : text(j) === "avec" && has(tokens[j - 1], /:Q/) && (["ne", "n'"].includes(text(j + 1)) || singularVerb(tokens[j + 1])) ? 1 : 0;
                        if (past) {
                            separated = true;
                            j += past;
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
                        complements++;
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
                        || (["assez", "trop", "beaucoup", "peu", "tant", "plus", "moins", "autant"].includes(text(v + 1)) && ["de", "d'"].includes(text(v + 2)))
                        || (C11AC_FAIRE_NOUNS.has(text(o)) && !!verb && morph(verb).some((m) => /:V/.test(m) && lemmaOf(m) === "faire"));
                    const copulaOf = (entry) => !!entry && C10_COPULAS.has(lemmaOf(entry));
                    // Sujet au singulier (campagne 11) : seulement un verbe sans autre lecture, au pluriel, séparé
                    // du sujet ou derrière un mot qui ouvre la proposition (« dont la valeur sentimentale dépassent »
                    // → dépasse ; collé en tête de phrase, c'est le domaine de Grammalecte) ; pas devant un sujet
                    // inversé (« au bout du couloir se trouvent les toilettes »).
                    if (number === "s") {
                        // (Campagne 12 : aussi collé en tête de phrase, où Grammalecte laisse passer « sont », « ont »,
                        // « étaient » : « La chaussée sont verglacée » → est ; s'il signale le verbe, sa remarque prime et
                        // la nôtre classe ses corrections, « Le concert étaient » → était avant « étaye ».)
                        const entry = c11acPluralVerb(verb);
                        const inverted = !!entry && c11acInvertedAfter(v, clitic);
                        if (!entry && separated && singularVerb(verb)) {
                            c13Retire(verb, /_accord_sujet_verbe$/);
                        }
                        if (entry && !inverted) {
                            const forms = personForms(entry, ":3s", verb.lower, tokens, v);
                            if (forms.length) {
                                add(verb, verb.end, forms, `Le sujet « ${subject.label} » est au singulier, même séparé du verbe : « ${forms[0]} ».`, "accord_sujet_verbe", "conjugaison");
                                // Campagne 12 : « Le produit sont garanti » : un attribut suit, ce n'est pas « son » (Grammalecte).
                                if (verb.lower === "sont" && next && !next.punct && (has(next, /:[AQW]/) || C10_ADVERBS.has(next.lower)) && !(has(next, /:N/) && !has(next, /:[AQ]/))) {
                                    outils.currentResults.vetoes.push({ start: verb.start, end: verb.end, rule: /conf_son_sont/, inside: true });
                                }
                            }
                        }
                        const own = entry ?? (separated && strictSingularOpens && verb && !verb.punct ? morph(verb).find((m) => finiteRe.test(m) && /:3s/.test(m)) : null);
                        if (copulaOf(own) && !inverted) {
                            c11acAttribute(v, subject, own, add);
                        }
                    } else {
                        const entry = singularVerb(verb);
                        // (Après « ne », le mot est un verbe : « dont les contenus, rédigés il y a cinq ans, n'a ».)
                        const negated = ["ne", "n'"].includes(text(j));
                        // (Campagne 13 : « a », « est », aussi des noms, suivis d'un participe, d'un adverbe ou d'un déterminant.)
                        const auxiliaryHere = !!verb && ["a", "est"].includes(verb.lower) && !!next && !next.punct && (has(next, /:Q/) || C10_ADVERB_WORDS.has(next.lower) || c10MentAdverb(next) || ALL_DETS.has(next.lower));
                        const nounOrAdj = entry && !negated && !auxiliaryHere ? morph(verb).filter((m) => /:[NA]/.test(m)) : [];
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
                        // (Campagne 13 : « la plupart des noms soit ne disposent pas…, soit ont » : conjonction.)
                        const alternative = !!verb && verb.lower === "soit" && (["ne", "n'"].includes(text(v + 1)) || tokens.slice(v + 1).some((t) => t.lower === "soit"));
                        // (« Ceux qui ont envie de voir », « ceux qui font face » : nom d'une locution, derrière un verbe conjugué.)
                        const nounOfVerb = !!verb && has(verb, /:N/) && !!tokens[v - 1] && has(tokens[v - 1], /:3p/) && !has(tokens[v - 1], /:[NA]/);
                        const blocked = !entry || alternative || nounOfVerb || (has(verb, /:Q/) && !participleOk) || has(verb, /:Y/) || (verb.lower === "importe" && text(v - 1) === "n'") || colorShade
                            || (nounOrAdj.length && !(objectAfter && separated && !clitic) && !subject.pronoun && (articleClitic || (!clitic && (verbNext || closesGroup || nounOrAdj.some((m) => /:[pi]/.test(m)) || agrees(verb, lastGender, lastNumber)))));
                        // « Les femmes lui avait… » : groupe en tête de phrase, verbe collé. C'est le domaine de la
                        // règle de Grammalecte (« Les serveurs était ») ; notre correction sert seulement à classer
                        // les siennes (worker.js), sans alerte propre. Sauf quand Grammalecte ne voit pas le sujet
                        // (« Deux d'entre eux maîtrise », « Les devs aurait », campagne 11).
                        // (Campagne 13 : ni « Les données côté client », où il ne voit pas le nom.)
                        const apposed = tokens.slice(subject.head + 1, subject.end).some((t) => !adjReadings(t).length);
                        const leading = !separated && !apposed && !subject.coordinated && !subject.unseen && !subject.compound && sentenceStart(i) === i;
                        if (!blocked && leading) {
                            const forms = personForms(entry, ":3p", verb.lower, tokens, v);
                            if (forms.length) {
                                outils.currentResults.hints.push({ start: verb.start, end: verb.end, suggestions: forms });
                                if (copula) {
                                    c11acAttribute(v, subject, entry, add, true);  // (campagne 13)
                                }
                            }
                        } else if (!blocked) {
                            const forms = personForms(entry, ":3p", verb.lower, tokens, v);
                            if (forms.length) {
                                add(verb, verb.end, forms, `Le sujet « ${subject.label} » est au pluriel, même séparé du verbe : « ${forms[0]} ».`, "accord_sujet_verbe", "conjugaison");
                                // Campagne 13 : l'adjectif fautif du même groupe suit (« les favoris enregistré sur le
                                // téléphone apparaisse » → enregistrés, apparaissent) : le verbe corrigé, Grammalecte
                                // ne le verrait plus.
                                for (const m of subject.coordinated ? [] : modifiers) {
                                    const form = agrees(m, subject.gender, "p") ? null : inflectAdjective(m, subject.gender ?? ownGender(m), "p");
                                    if (form && form !== m.lower) {
                                        add(m, m.end, form, `Accord avec « ${subject.label} », sujet du même verbe : « ${form} ».`, "accord_groupe_sujet", "accord");
                                    }
                                }
                                // L'attribut d'un verbe comme « être » ou « rester » suit le sujet.
                                if (copula) {
                                    c11acAttribute(v, subject, entry, add);
                                }
                            }
                        } else if (!entry && verb && !verb.punct) {
                            // Campagne 11 : verbe déjà au pluriel, sujet séparé de lui : l'attribut suit quand même le
                            // sujet (« Les feuilles du bas sont toutes noir » → noires ; « Les rails que j'ai
                            // commandés sont tordu »), et Grammalecte, qui accordait avec le nom d'à côté, se tait.
                            // (« étaient » est aussi une forme d'« étayer » : « être » passe devant.)
                            const plurals = morph(verb).filter((m) => finiteRe.test(m) && /:3p/.test(m) && !/:3s/.test(m));
                            const own = plurals.find(copulaOf) ?? plurals[0];
                            // (Campagne 13 : aussi collé au sujet, « Ces melons deviennent mous et fade », et derrière
                            // « pouvoir », « devoir »… + « être », « avoir beau être ».)
                            if (copulaOf(own) || (own && c13PastCopula(v) > 0) || (own && (C10_MODALS.has(lemmaOf(own)) || (next?.lower === "beau" && AVOIR_FORMS.has(verb.lower))))) {
                                c11acAttribute(v, subject, own, add, !separated);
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
                    // (Campagne 13 : aussi « C'est les pompiers qui a ouvert », tour familier ; le groupe est au pluriel.)
                    const plural = ["sont", "étaient", "seront", "seraient", "furent", "est", "était"].includes(text(g));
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

            // Campagne 13 : « Un élève sur trois participe » : derrière « sur trois », le verbe, pas un nom à accorder.
            if (isNumber(token) && text(i - 1) === "sur" && nominal(tokens[i - 2]) && (isNumber(tokens[i - 3]) || ["un", "une"].includes(text(i - 3))) && thirdFinite(tokens[i + 1])) {
                c13Retire(tokens[i + 1], /_accord_nombre_nom$/);
            }
            // « La porte A reste verrouillée » : « A » est un nom de lieu ou de version, pas le verbe « avoir ».
            if (token.text === "A" && i >= 2 && nominal(tokens[i - 1]) && ALL_DETS.has(text(i - 2)) && tokens[i + 1]) {
                outils.currentResults.vetoes.push({ start: tokens[i + 1].start, end: tokens[i + 1].end, rule: /ppas_det_nom_avoir/, inside: true });
            }

            // Campagne 13 : « Cent un moutons », « trente et un jours » : « un » y finit un nombre au pluriel.
            if (["un", "une"].includes(token.lower) && (/^(?:cents?|mille)$/.test(text(i - 1)) || (text(i - 1) === "et" && /^(?:vingt|trente|quarante|cinquante|soixante)$/.test(text(i - 2)))) && tokens[i + 1]) {
                veto(token.start, tokens[i + 1].end);
            }

            // Campagne 13 : « Le reste de mes amis viennent en voiture » : derrière une part d'un ensemble au pluriel,
            // le verbe au pluriel est juste (Grammalecte l'accordait avec « reste »).
            if (["la", "le", "une", "l'"].includes(token.lower) && (C13_PARTS.has(text(i + 1)) || COLLECTIVE_FR.has(text(i + 1)))) {
                const whole = groupAt(["de", "d'"].includes(text(i + 2)) ? i + 3 : i + 2, C10_PLURAL_DETS);
                let v = whole ? whole.end : -1;
                while (whole && CLITICS.has(text(v)) && v - whole.end <= 3) {
                    v++;
                }
                if (whole && morph(tokens[v]).some((m) => finiteRe.test(m) && /:3p/.test(m))) {
                    outils.currentResults.vetoes.push({ start: tokens[v].start, end: tokens[v].end, rule: /gv2__conj/, inside: true });
                }
            }

            // Campagne 13 : « C'est mon oncle qui conduisaient » → conduisait : le groupe mis en relief par « c'est »
            // est seul et au singulier, collé à « qui » (pas « C'est la faute des voisins qui ont », ni « C'est un des
            // rares films qui m'ont », ni un collectif).
            if (["c'", "ce"].includes(token.lower)) {
                let b = i + 1;
                b += ["ne", "n'"].includes(text(b)) ? 1 : 0;
                if (["est", "était", "sera", "serait", "fut"].includes(text(b))) {
                    b++;
                    b += ["pas", "plus", "jamais", "donc", "bien", "surtout", "toujours", "encore", "aussi"].includes(text(b)) ? 1 : 0;
                    const group = groupAt(b, C10_SINGULAR_DETS);
                    let e = -1;
                    if (group && !C11AC_LOOSE_SINGULAR.has(tokens[group.head].lower) && !C12AC_COLLECTIVES.has(tokens[group.head].lower)) {
                        e = group.end;
                    } else if (["lui", "elle"].includes(text(b))) {
                        e = b + 1;
                    } else if (/^\p{Lu}\p{Ll}/u.test(tokens[b]?.text ?? "") && (has(tokens[b], /:M/) || unknownWord({ ...tokens[b], text: text(b) }))) {
                        e = b + 1;
                        while (/^\p{Lu}\p{Ll}/u.test(tokens[e]?.text ?? "") && e - b < 3) {
                            e++;
                        }
                    }
                    if (e > 0 && text(e) === "qui") {
                        let v = e + 1;
                        while (CLITICS.has(text(v)) && v - e <= 3) {
                            v++;
                        }
                        const entry = c11acPluralVerb(tokens[v]);
                        const forms = entry ? personForms(entry, ":3s", text(v), tokens, v) : [];
                        if (forms.length) {
                            add(tokens[v], tokens[v].end, forms, `« qui » reprend « ${labelOf(b, e - 1)} », au singulier : « ${forms[0]} ».`, "accord_sujet_verbe", "conjugaison");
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

    // --- Campagne 13 (24/12/2026) : ce qui ne part pas d'un sujet placé juste devant son verbe ---
    // E1. Deuxième verbe coordonné, sans sujet à lui : « elle dort mieux, mange mieux et râlent moins » →
    //     râle ; « Les joueurs se sont battus comme des lions et mérite leur place » → méritent. Il faut un
    //     premier verbe dont le sujet est sûr (pronom, groupe qui ouvre sa proposition) et aucun verbe de la
    //     phrase au nombre du deuxième : « Les voisins dont le fils travaille arrivent et déballent » reste.
    //     Épargnés : le sujet inversé (« Le vent se lève et tombent les premières gouttes »), les quantités
    //     (« La moitié des coureurs abandonne et rentrent »), un nom coordonné (« Ils aiment chant et danse »).
    // Dernière relecture (R13) : remarques d'accord déjà posées, par ce fichier ou par homophones.js, que le reste de la
    // phrase dément. Chaque garde dit pourquoi le mot est déjà accordé, ou pourquoi ce n'est pas un verbe.
    function c13Review(tokens) {
        const results = outils.currentResults;
        const { text, finiteRe, pureFinite, boundary, sentenceStart, groupBody, complementEnd, adjReadings, agrees, genderOf } = c10AccordsTools(tokens);
        const singularDet = (t) => !!t && (C10_SINGULAR_DETS.has(t.lower) || ["chaque", "aucun", "aucune", "l'"].includes(t.lower));
        // Le verbe en v a-t-il, juste devant lui, un sujet au singulier ouvert par « que », « si », « dont »…
        // (« les règles qui disent si un palier tient », « les fichiers que Claude Code lit »).
        const ownSubject = (v) => {
            let end = v;
            while (end > 0 && CLITICS.has(text(end - 1))) {
                end--;
            }
            for (let k = end - 1; k >= 0 && end - k <= 10 && !boundary(k); k--) {
                if (["que", "qu'", "si", "s'", "quand", "dont", "où", "lorsque", "lorsqu'", "puisque", "puisqu'", "comme"].includes(text(k))) {
                    const names = tokens.slice(k + 1, end);
                    if (names.length && names.every((t) => /^\p{Lu}/u.test(t.text))) {
                        return true;
                    }
                    const body = singularDet(tokens[k + 1]) ? groupBody(k + 2) : null;
                    let e = body ? body.end : -1;
                    for (let n = 0; e > 0 && e < end && n < 4; n++) {
                        e = C13_APPOSED.has(text(e)) ? e + 1 : complementEnd(e);
                    }
                    return e === end;
                }
                if (pureFinite(tokens[k])) {
                    return false;
                }
            }
            return false;
        };
        const verbGuard = (v, r) => {
            const verb = tokens[v];
            const before = tokens[v - 1];
            const plural = morph({ text: r.suggestions[0], punct: false }).some((m) => /:3p/.test(m)) && morph(verb).some((m) => finiteRe.test(m) && /:3s/.test(m));
            if (!before) {
                return false;
            }
            if (!plural) {
                // « le modèle des notes auquel renvoyaient ceci et cela » : sujet inversé.
                if (/^(?:auquel|duquel|lequel|laquelle|auxquels|auxquelles|desquels|desquelles|lesquels|lesquelles)$/.test(before.lower)) {
                    return true;
                }
                // « Les dossiers que mon collègue traite avancent » : le singulier d'à côté est le sujet de la relative.
                if (morph(before).some((m) => finiteRe.test(m) && /:3s/.test(m)) && ownSubject(v - 1) && tokens.slice(sentenceStart(v), v).some((t) => C10_PLURAL_DETS.has(t.lower))) {
                    return true;
                }
                // « Les règles, le banc et le format des campagnes sont » : énumération de sujets, sans verbe avant.
                let s = v;
                while (s > 0 && !boundary(s - 1) && !["(", "["].includes(tokens[s - 1].text)) {
                    s--;
                }
                const lead = tokens.slice(s, v);
                return r.suggestions.length > 0 && /:3p/.test(morph(verb).join(" ")) && lead.some((t) => t.lower === "et") && ALL_DETS.has(text(s)) && !lead.some((t, x) => pureFinite(t) || AVOIR_FORMS.has(t.lower) || BE_FORMS.has(t.lower) || ["qui", "que", "qu'", "dont", "où"].includes(t.lower))
                    && lead.some((t, x) => ["et", ","].includes(t.lower) && ALL_DETS.has(lead[x + 1]?.lower) && !["des", "du"].includes(lead[x + 1]?.lower));
            }
            const noun = has(verb, /:N[^/]*:[si]/);
            // « des contrôles d'avant mesure », « sans cesse » : un nom derrière sa préposition.
            if (noun && ["sans", "avant", "après", "par", "pour", "de", "d'", "à", "sur", "avec", "sous", "contre", "entre"].includes(before.lower)) {
                return true;
            }
            // « les lieux du petit monde », « des quartiers en petit cercle » : adjectif placé devant son nom.
            if (noun && C10_PRENOMINAL.test(before.lower) && !(/ième$/.test(before.lower) && text(v - 2) === "de") && agrees(before, genderOf(verb), "s") && (ALL_DETS.has(text(v - 2)) || PREPOSITIONS.has(text(v - 2)) || ["du", "au", "en", "de"].includes(text(v - 2)))) {
                return true;
            }
            // « les règles du modèle cible » : nom en apposition.
            if (C13_APPOSED.has(verb.lower) && has(before, /:N/) && !ALL_DETS.has(text(v + 1))) {
                return true;
            }
            // « ceux du jeu générique » : adjectif du nom d'à côté, sans complément d'objet derrière.
            if (morph(verb).some((m) => /:A/.test(m) && !/:Q/.test(m)) && has(before, /:N/) && agrees(verb, genderOf(before), "s") && !has(before, /:N[^/]*:p/) && (!tokens[v + 1] || tokens[v + 1].punct || ["si", "et", "ou", "mais", "qui", "que", "qu'", "dont", "où", "quand"].includes(text(v + 1)))) {
                return true;
            }
            // « c'est le code qui choisit les actions » : le sujet est « qui ».
            if (before.lower === "qui" && /placé après/.test(r.message)) {
                return true;
            }
            const s0 = sentenceStart(v);
            const lead = tokens.slice(s0, v);
            // « Chaque lecture et chaque commande prend » : deux singuliers distributifs.
            if (lead.filter((t) => ["chaque", "aucun", "aucune", "nul", "nulle", "tout", "toute"].includes(t.lower)).length > 1 && lead.some((t, x) => ["et", ","].includes(t.lower) && ["chaque", "aucun", "aucune", "nul", "nulle", "tout", "toute"].includes(lead[x + 1]?.lower))) {
                return true;
            }
            // « Le check « CodeQL » des résultats finit » : « des » derrière un guillemet ouvre un complément du nom.
            if (/^Le verbe s'accorde avec son sujet/.test(r.message) && (lead.some((t, x) => ["»", "”", ")"].includes(t.text) && lead[x + 1]?.lower === "des") || (text(s0) === "des" && ["»", "”", ")"].includes(tokens[s0 - 1]?.text)))) {
                return true;
            }
            return ownSubject(v);
        };
        const adjectiveGuard = (a, r) => {
            const w = tokens[a];
            const s0 = sentenceStart(a);
            // « Ce que l'appli fait avec ces droits est durci » : le sujet est « ce que… ».
            if (/accord_attribut$/.test(r.rule) && text(s0) === "ce" && ["que", "qu'", "qui", "dont"].includes(text(s0 + 1)) && agrees(w, "m", "s")) {
                return true;
            }
            // « la CI verte » : le genre du sigle est celui de son déterminant.
            if (/couleur_accord$/.test(r.rule) && a >= 2 && /^\p{Lu}{2,}$/u.test(tokens[a - 1].text) && ["la", "une", "cette", "ma", "ta", "sa"].includes(text(a - 2)) && agrees(w, "f", "s")) {
                return true;
            }
            // « un agent neuf juge » : « neuf » est l'adjectif, pas le nombre.
            if (/accord_nombre_nom$/.test(r.rule) && text(a - 1) === "neuf" && a >= 3 && ["un", "le", "ce", "mon", "ton", "son"].includes(text(a - 3)) && has(tokens[a - 2], /:N[^/]*:m:[si]/)) {
                return true;
            }
            // « le plan du dossier et des règles montré », « fréquence des deux formes comprise » : participe ou adjectif
            // accordé avec le premier nom, quand deux compléments se suivent ou qu'un nombre écarte l'oubli.
            if (/accord_adjectif_nom$/.test(r.rule) && a >= 4) {
                let d = a - 2;
                const counted = outils.NUMBER_WORDS_FR?.has(text(d));
                d -= counted ? 1 : 0;
                const h = ["des", "de"].includes(text(d)) && counted ? d - 1 : text(d) === "des" && text(d - 1) === "et" && ["du", "des", "de"].includes(text(d - 3)) ? d - 4 : -1;
                if (h >= 0 && has(tokens[h], /:N/) && agrees(w, genderOf(tokens[h]), "s") && !has(tokens[h], /:N[^/]*:p/)) {
                    return true;
                }
            }
            return false;
        };
        const nounGuard = (n) => {
            const w = tokens[n];
            const lead = tokens[n - 2];
            if (text(n - 1) !== "les" && text(n - 2) !== "les") {
                return false;
            }
            // « les autres servant de contexte » : participe présent.
            if (has(w, /:P/) && ["de", "d'", "à", "au"].includes(text(n + 1))) {
                return true;
            }
            // « La copie élevée les traite comme… », « l'écran « Accueil » les montre. » : « les » est un pronom, derrière
            // un sujet au singulier.
            // (« réparé les facture » : derrière un participe qui n'est pas l'adjectif d'un nom, c'est un article.)
            if (lead && has(lead, /:Q/) && !(has(tokens[n - 3], /:N/) && agrees(lead, genderOf(tokens[n - 3]), "s"))) {
                return false;
            }
            return text(n - 1) === "les" && morph(w).some((m) => finiteRe.test(m) && /:3s/.test(m)) && !!lead && (["»", ")", "”"].includes(lead.text) || (!lead.punct && has(lead, /:[NAQ][^/]*:[si]/) && !has(lead, finiteRe) && !has(lead, /:[GY]/) && !has(lead, /:[NAQ][^/]*:p/)))
                && (!tokens[n + 1] || tokens[n + 1].punct || ["comme", "ensemble", "tous", "toutes", "pas", "plus", "à", "en", "dans", "avec", "par", "et", "ou"].includes(text(n + 1)) || C10_ADVERBS.has(text(n + 1)));
        };
        for (let r = results.length - 1; r >= 0; r--) {
            const result = results[r];
            const kind = /_(accord_sujet_verbe|accord_sujet_loin|accord_attribut|couleur_accord|accord_nombre_nom|accord_adjectif_nom|pluriel_nom)$/.exec(result.rule)?.[1];
            if (!kind) {
                continue;
            }
            const at = tokens.findIndex((t) => t.start === result.start);
            if (at <= 0 || !result.suggestions?.length) {
                continue;
            }
            if (/^accord_sujet/.test(kind) ? verbGuard(at, result) : kind === "pluriel_nom" ? nounGuard(at) : adjectiveGuard(at, result)) {
                results.splice(r, 1);
            }
        }
    }

    function campagne13Accords(tokens, push, line) {
        if (!hasConj) {
            return;
        }
        c13Review(tokens);
        const add = (token, end, fix, message, rule, detail) => {
            if (!outils.currentResults.some((r) => r.start < end && token.start < r.end)) {
                push(token, end, fix, message, rule, detail);
                outils.currentResults.at(-1).prefer = true;
            }
        };
        const {
            text, finiteRe, sentenceStart, sentenceEnd, isNumber, verbEntry, c11acPluralVerb, c11acAttribute, c13PastCopula, c13Detached, groupBody, complementEnd, adjReadings, agrees, genderOf, ownGender
        } = c10AccordsTools(tokens);
        const isDet = (t) => !!t && !t.punct && (ALL_DETS.has(t.lower) || ["des", "au", "aux"].includes(t.lower) || C13_SINGULAR_DETS.has(t.lower) || isNumber(t));
        const third = (t, number) => !!t && !t.punct && morph(t).some((m) => finiteRe.test(m) && new RegExp(`:3${number}`).test(m));
        // Nombre du sujet du verbe placé en v : pronom collé, ou groupe qui ouvre la proposition. Null dans le doute.
        const subjectNumber = (v, s0) => {
            let p = v - 1;
            while (p >= s0 && CLITICS.has(text(p)) && !["nous", "vous"].includes(text(p))) {
                p--;
            }
            if (p < s0) {
                return null;
            }
            if (["il", "elle", "on", "ça", "cela"].includes(text(p))) {
                return "s";
            }
            if (["ils", "elles"].includes(text(p))) {
                return "p";
            }
            let r = p;
            while (r > s0 && tokens[r - 1].text !== "," && !C10_OPENERS.has(text(r - 1)) && !C11AC_PENDING.has(text(r - 1))) {
                r--;
            }
            const first = tokens[r];
            const own = tokens.slice(r, p + 1);
            if (!isDet(first) || (r > s0 && ["et", "ou"].includes(text(r - 1))) || own.some((t) => COLLECTIVE.has(t.lower) || COLLECTIVE_FR.has(t.lower) || C13_PARTS.has(t.lower) || (t !== first && third(t, "p")))) {
                return null;
            }
            return C10_PLURAL_DETS.has(first.lower) || isNumber(first) ? "p" : C10_SINGULAR_DETS.has(first.lower) || C13_SINGULAR_DETS.has(first.lower) ? "s" : null;
        };

        const pluralNoun = (t) => {
            // (« les vieux du village » : derrière un déterminant pluriel, un nom invariable est au pluriel.)
            const nouns = morph(t).filter((m) => /:N/.test(m));
            return nouns.length ? nouns.every((m) => /:[pi]/.test(m)) : adjReadings(t).length > 0 && adjReadings(t).every((m) => /:p/.test(m));
        };
        const invertedAfterLead = (start, s0 = start) => {
            // Le complément de tête : préposition, déterminant, nom, compléments du nom. Rien d'autre : un nom de
            // plus serait le sujet (« Au bord du canal Marc attendait ses amis »).
            let e = s0 + 1;
            if (!["là", "ici", "là-bas"].includes(text(s0))) {
                let k = s0;
                while (["près", "autour", "hors", "face", "au-dessus", "au-dessous", "au-delà", "vis-à-vis"].includes(text(k)) || (C13_LEADS.has(text(k)) && ["de", "d'", "du", "des", "à", "au", "aux", "sous", "chez", "derrière"].includes(text(k + 1)) && k === s0 && text(k + 1) !== "des")) {
                    k++;
                }
                k += !["au", "aux", "du"].includes(text(k)) && isDet(tokens[k + 1]) ? 2 : 1;
                const lead = ["loin", "fond", "dehors", "dedans", "dessus", "dessous", "cela", "ceci"].includes(text(k)) ? { head: k, end: k + 1 } : groupBody(k);
                if (!lead) {
                    return;
                }
                e = lead.end;
                for (let n = 0; n < 3; n++) {
                    const c = complementEnd(e);
                    if (c < 0) {
                        break;
                    }
                    e = c;
                }
                // (« Parmi les invités figure trois ministres » : le verbe, homographe d'un nom, était pris dans le groupe.)
                if (e - 1 > lead.head && !PREPOSITIONS.has(text(e - 2)) && !isDet(tokens[e - 2]) && morph(tokens[e - 1]).some((m) => finiteRe.test(m) && /:3s/.test(m) && C13_LOCATIVE.has(lemmaOf(m)))) {
                    e--;
                }
            }
            // (Deux compléments de suite : « Au fond de la cour, derrière les poubelles, dort deux vélos ».)
            if (text(e) === "," && C13_LEADS.has(text(e + 1)) && start === s0) {
                invertedAfterLead(s0, e + 1);
                return;
            }
            const comma = text(e) === ",";
            let v = e + (comma ? 1 : 0);
            const reflexive = ["se", "s'"].includes(text(v));
            v += reflexive || ["y", "en"].includes(text(v)) ? 1 : 0;
            const verb = tokens[v];
            if (!verb || verb.punct || C11AC_FROZEN.has(verb.lower) || has(verb, /:3p/) || /^\p{Lu}/u.test(verb.text)) {
                return;
            }
            const entry = morph(verb).find((m) => finiteRe.test(m) && /:3s/.test(m));
            const passive = !!entry && lemmaOf(entry) === "être" && !!tokens[v + 1] && has(tokens[v + 1], /:Q/);
            if (!entry || lemmaOf(entry) === "avoir" || (lemmaOf(entry) === "être" && !passive)) {
                return;
            }
            const plain = !has(verb, /:E/) && !has(verb, /:[NAGRDW]/);
            if (!plain && !reflexive && !passive && !(C13_LOCATIVE.has(lemmaOf(entry)) && !comma)) {
                return;
            }
            let d = v + (passive ? 2 : 1);
            while (d - v <= 3 && tokens[d] && text(d) !== "un" && !["pas", "plus", "jamais"].includes(text(d)) && (C10_ADVERBS.has(text(d)) || C10_ADVERB_WORDS.has(text(d)) || ["aujourd'hui", "désormais", "soudain"].includes(text(d)) || c10MentAdverb(tokens[d]))) {
                d++;
            }
            if (text(d) === "chaque" && TIME_NOUNS.has(text(d + 1))) {
                d += 2;
            }
            // (« poussait de vieux saules » : « de » devant un adjectif au pluriel vaut « des ».)
            const det = tokens[d];
            const partitive = text(d) === "de" && adjReadings(tokens[d + 1] ?? {}).length > 0 && !has(tokens[d + 1], /:G/) && !!tokens[d + 2] && pluralNoun(tokens[d + 2]);
            // (« Au loin retentit un coup de fusil » : le sujet suit, ce n'est pas un impératif mal écrit.)
            if (!comma && ["un", "une", "le", "la", "l'"].includes(text(d))) {
                outils.currentResults.vetoes.push({ start: verb.start, end: verb.end, rule: /imp_/, inside: true });
            }
            if (!det || !(C10_PLURAL_DETS.has(det.lower) || QUANTITY_DETS.has(det.lower) || isNumber(det) || partitive) || (["pousser", "souffler"].includes(lemmaOf(entry)) && !plain && !partitive && text(d) !== "des")) {
                return;
            }
            const body = groupBody(partitive ? d + 2 : d + 1);
            const head = body && tokens[body.head];
            if (!head || !pluralNoun(head) || (TIME_NOUNS.has(head.lower.replace(/s$/, "")) && !reflexive)) {
                return;
            }
            let end = body.end;
            for (let n = 0; n < 3; n++) {
                const c = complementEnd(end);
                if (c < 0) {
                    break;
                }
                end = c;
            }
            const next = tokens[end];
            if (next && !next.punct && !C12AC_CLOSERS.has(next.lower) && !PREPOSITIONS.has(next.lower) && !["et", "ou", "qui", "que", "qu'", "dont", "où", "mais", "car", "de", "d'", "du", "des"].includes(next.lower) && !has(next, /:[AQ]/)) {
                return;
            }
            const forms = personForms(entry, ":3p", verb.lower, tokens, v);
            if (!forms.length) {
                return;
            }
            const label = tokens.slice(d, body.head + 1).map((t) => t.text).join(" ");
            outils.currentResults.vetoes.push({ start: verb.start, end: verb.end, rule: /imp_/, inside: true });
            add(verb, verb.end, forms, `${MESSAGES.sujetInverse} (« ${label} ») : « ${forms[0]} ».`, "accord_sujet_verbe", "conjugaison");
            if (passive && !agrees(tokens[v + 1], genderOf(head), "p")) {
                const form = inflectAdjective(tokens[v + 1], genderOf(head) ?? ownGender(tokens[v + 1]), "p");
                if (form && form !== text(v + 1)) {
                    add(tokens[v + 1], tokens[v + 1].end, form, `${MESSAGES.sujetInverse} (« ${label} ») : « ${form} ».`, "accord_groupe_sujet", "accord");
                }
            }
        };

        // E12. Deux adjectifs ou plus, coordonnés, restés tous au singulier derrière un nom au pluriel : « des histoires
        //      drôle et émouvante » → drôles, émouvantes. Grammalecte et D1 s'abstiennent, à cause des adjectifs
        //      distribués (« des versions longue et courte », « les langues française et anglaise ») : ceux-là
        //      opposent ou classent, et on les épargne.
        const contrasts = (t) => adjReadings(t).some((m) => C10_COLORS.has(lemmaOf(m)) || C13_CONTRASTS.has(lemmaOf(m)) || C13_RELATIONAL.test(lemmaOf(m)));
        // « des articles défini et indéfini » : l'un est le contraire de l'autre.
        const opposed = (list) => list.some((a) => list.some((b) => a !== b && /^(?:i[nmlr]|non-?|mal|dé|dis|anti|sur|sous)$/.test(b.lower.endsWith(a.lower) ? b.lower.slice(0, -a.lower.length) : "")));
        // Adjectif qui juge ou décrit (« agréable », « émouvant », « tortueux ») : il ne distribue guère.
        const descriptive = (t) => /(?:able|ible|eux|ant)$/.exec(lemmaOf(adjReadings(t)[0]))?.[0] ?? null;
        const twoAdjectives = (token, i) => {
            // (Derrière « les », « ses »…, l'adjectif se détache trop souvent vers le sujet ou distribue : « Il quitta
            // ses amis déçu et amer », « les marchés immobilier et financier ».)
            if (!["des", "quelques", "plusieurs"].includes(token.lower)) {
                return;
            }
            let h = i + 1;
            while (h - i <= 2 && tokens[h] && C10_PRENOMINAL.test(text(h)) && agrees(tokens[h], null, "p")) {
                h++;
            }
            const head = tokens[h];
            if (!head || head.punct || !has(head, /:N[^/]*:p/) || !pluralNoun(head) || has(head, /:[GRDMB]/)) {
                return;
            }
            const adverb = (k) => (C10_ADVERBS.has(text(k)) && text(k) !== "un") || c10MentAdverb(tokens[k]);
            const single = (t) => !!t && !t.punct && adjReadings(t).length > 0 && !has(t, /:[GRDB]/) && !agrees(t, null, "p") && !/^\p{Lu}/u.test(t.text);
            const list = [];
            let k = h + 1;
            let joined = false;
            let certain = false;
            for (let n = 0; n < 4; n++) {
                while (adverb(k)) {
                    k++;
                    certain = true;
                }
                if (!single(tokens[k])) {
                    return;
                }
                list.push(tokens[k]);
                k++;
                if (joined || !["et", "mais", ","].includes(text(k))) {
                    break;
                }
                joined = text(k) !== ",";
                certain ||= text(k) === "mais";
                k++;
            }
            const next = tokens[k];
            if (list.length < 2 || !joined || list.every(contrasts) || opposed(list)
                // Un « mais » ou un adverbe de degré (« fade et trop salé ») exclut deux choses distinctes ; sinon il
                // faut un adjectif qui décrit et aucun qui oppose (« des traductions littérale et libre » reste).
                || (!certain && (list.some(contrasts) || !list.some(descriptive) || (list.every(descriptive) && new Set(list.map(descriptive)).size === 1))) || list.every((t) => adjReadings(t).some((m) => C13_STATES(m)))) {
                return;
            }
            if (next && !next.punct && !C12AC_CLOSERS.has(next.lower) && !PREPOSITIONS.has(next.lower) && !CLITICS.has(next.lower) && (!has(next, finiteRe) || has(next, /:[NA]/))) {
                return;
            }
            // Un nom ou un pronom placé avant peut porter les adjectifs (« la maison des voisins, calme et discret »,
            // « un homme avec des lunettes, grand et maigre »), sauf si le groupe est le complément du verbe.
            const before = tokens[i - 1];
            const direct = !before || before.punct || ["et", "ou", "mais", "que", "qu'", "avec"].includes(before.lower) || has(before, finiteRe) || has(before, /:[QY]/);
            const carried = tokens.slice(sentenceStart(i), i).some((t) => has(t, /:N[^/]*:[si]/) && !has(t, /:[GRDV]/) && list.every((a) => agrees(a, genderOf(t), "s")));
            if (!direct || (carried && !(before && has(before, finiteRe)))) {
                return;
            }
            const gender = genderOf(head);
            for (const t of list) {
                const form = inflectAdjective(t, gender ?? ownGender(t), "p");
                if (form && form !== t.lower) {
                    add(t, t.end, form, `L'adjectif se rapporte à « ${token.text} ${head.text} », au pluriel : « ${form} ».`, "accord_groupe_sujet", "accord");
                }
            }
        };
        // Pluriel régulier d'un nom, vérifié dans le dictionnaire.
        const nounPlural = (t) => [`${t.lower}s`, `${t.lower}x`, t.lower.replace(/al$/, "aux")].find((f) => f !== t.lower && morph({ text: f, punct: false }).some((m) => /:N[^/]*:p/.test(m)));
        // E5. Groupe nominal : ce que ni Grammalecte ni les règles D ne voient.
        const nounGroup = (token, i) => {
            const next = tokens[i + 1];
            // « Certain clients réclame » → Certains, réclament ; « dont certain ont » → certains.
            if (/^certaine?$/.test(token.lower) && next && !next.punct) {
                const feminine = token.lower === "certaine";
                const free = i === 0 || tokens[i - 1].punct || C10_OPENERS.has(text(i - 1)) || PREPOSITIONS.has(text(i - 1)) || ["dont", "que", "qu'", "où", "si"].includes(text(i - 1));
                const group = free && has(next, /:N/) && pluralNoun(next) && !has(next, /:[GRD]/) && (morph(next).some((m) => /:N[^/]*:p/.test(m))) && [null, feminine ? "f" : "m"].includes(genderOf(next));
                const alone = free && has(next, /:3p/) && !has(next, /:[NA]/) && !has(next, /:3s/);
                if (group || alone) {
                    const form = `${token.lower}s`;
                    add(token, token.end, /^\p{Lu}/u.test(token.text) ? form[0].toUpperCase() + form.slice(1) : form, `Devant un pluriel (« ${next.text} ») : « ${form} ».`, "accord_groupe_sujet", "accord");
                    const v = i + 2;
                    const entry = group && !tokens[v]?.punct && !has(tokens[v], /:[AGRD]/) ? verbEntry(tokens[v], "3s") : null;
                    const forms = entry && !has(tokens[v], /:3p/) ? personForms(entry, ":3p", text(v), tokens, v) : [];
                    if (forms.length) {
                        add(tokens[v], tokens[v].end, forms, `Le sujet « ${form} ${next.text} » est au pluriel : « ${forms[0]} ».`, "accord_sujet_verbe", "conjugaison");
                    }
                }
            }
            // « Divers raisons » → Diverses ; « Tel sont les faits » → Tels.
            if (token.lower === "divers" && next && !next.punct && has(next, /:N[^/]*:p/) && !has(next, /:[AGRD]/) && genderOf(next) === "f") {
                add(token, token.end, token.text === "divers" ? "diverses" : "Diverses", `Devant « ${next.text} », féminin : « diverses ».`, "accord_groupe_sujet", "accord");
            }
            if (/^tel(?:le)?s?$/.test(token.lower) && sentenceStart(i) === i && ["sont", "étaient", "furent", "seront", "seraient"].includes(text(i + 1)) && C10_PLURAL_DETS.has(text(i + 2))) {
                const body = groupBody(i + 3);
                const gender = body && genderOf(tokens[body.head]);
                const form = gender === "f" || (!gender && /^telle/.test(token.lower)) ? "telles" : "tels";
                if (body && form !== token.lower) {
                    add(token, token.end, /^\p{Lu}/u.test(token.text) ? form[0].toUpperCase() + form.slice(1) : form, `« ${form} » s'accorde avec le sujet placé après le verbe, « ${tokens[body.head].text} ».`, "accord_groupe_sujet", "accord");
                }
            }
            // « libérée de tous véhicule » → tout : derrière une préposition, sans article, au singulier.
            if (/^tou(?:s|tes)$/.test(token.lower) && (PREPOSITIONS.has(text(i - 1)) || ["de", "à", "pour", "en", "contre"].includes(text(i - 1))) && next && !next.punct && has(next, /:N[^/]*:s/) && !has(next, /:N[^/]*:[pi]/) && !has(next, /:[GRDB]/) && (!has(next, /:A/) || !tokens[i + 2] || tokens[i + 2].punct) && !BE_FORMS.has(next.lower) && !AVOIR_FORMS.has(next.lower) && /^\p{Ll}/u.test(next.text)) {
                const form = token.lower === "tous" ? "tout" : "toute";
                if ([null, form === "tout" ? "m" : "f"].includes(genderOf(next))) {
                    const plural = nounPlural(next);
                    add(token, next.end, [`${form} ${next.text}`, ...(plural ? [`${token.text} ${plural}`] : [])], `Tout au singulier, au sens de « n'importe quel » (« ${form} ${next.text} »), ou tout au pluriel.`, "accord_nom_adjectif", "accord");
                }
            }
            // « Quel drôle d'idée » → Quelle, « un drôle d'odeur » → une : « drôle de » laisse le déterminant au nom.
            const swapped = { quel: "quelle", un: "une", ce: "cette", quelle: "quel", une: "un", cette: "ce" }[token.lower];
            if (swapped && text(i + 1) === "drôle" && ["de", "d'"].includes(text(i + 2)) && has(tokens[i + 3], /:N[^/]*:s/) && !has(tokens[i + 3], /:[GRDA]/) && genderOf(tokens[i + 3]) === (/e$/.test(swapped) && swapped !== "ce" ? "f" : "m")) {
                add(token, token.end, /^\p{Lu}/u.test(token.text) ? swapped[0].toUpperCase() + swapped.slice(1) : swapped, `Devant « drôle de », le déterminant s'accorde avec « ${tokens[i + 3].text} » : « ${swapped} ».`, "accord_groupe_sujet", "accord");
            }
            // « les accords passés entre elle » → elles : « entre » relie plusieurs personnes.
            if (token.lower === "entre" && ["elle", "lui"].includes(text(i + 1)) && (!tokens[i + 2] || /^[.!?;:)…]$/.test(tokens[i + 2].text))) {
                const form = text(i + 1) === "elle" ? "elles" : "eux";
                add(next, next.end, form, `« entre » relie plusieurs personnes ou plusieurs choses : « entre ${form} ».`, "accord_groupe_sujet", "accord");
            }
            // « Les soirées d'été, longue et tiède, lui rappelaient » → longues, tièdes : incise de deux adjectifs
            // derrière le sujet, qu'aucun complément du groupe ne peut porter.
            if (["les", "ces", "mes", "tes", "ses", "nos", "vos", "leurs", "des"].includes(token.lower) && sentenceStart(i) === i) {
                const body = groupBody(i + 1);
                let e = body ? body.end : -1;
                const heads = [];
                for (let n = 0; body && n < 3; n++) {
                    const c = complementEnd(e);
                    if (c < 0) {
                        break;
                    }
                    heads.push(...tokens.slice(e, c).filter((t) => has(t, /:N/) && !has(t, /:[GRD]/)));
                    e = c;
                }
                // (Complément dont le nom est aussi un adjectif : « Les vagues du large ».)
                if (body && ["du", "des", "de", "d'"].includes(text(e)) && [e + 2, e + 3].some((k) => text(k) === ",")) {
                    const stop = text(e + 2) === "," ? e + 2 : e + 3;
                    heads.push(...tokens.slice(e + 1, stop));
                    e = stop;
                }
                const pair = body && text(e) === "," && text(e + 2) === "et" && text(e + 4) === "," ? [tokens[e + 1], tokens[e + 3]] : [];
                const head = body && tokens[body.head];
                const gender = head && genderOf(head);
                const single = (t) => adjReadings(t).length > 0 && !has(t, /:[GRDW]/) && !agrees(t, null, "p");
                // (Adjectifs distribués entre deux choses : « les deux camps, italien et allemand ».)
                const shared = tokens.slice(i + 1, i + 3).some(isNumber) || pair.every((t) => has(t, /:N/)) || pair.some((t) => C10_COLORS.has(t.lower));
                if (pair.length && !shared && gender && pluralNoun(head) && pair.every(single) && !heads.some((h) => pair.every((t) => agrees(t, genderOf(h), "s")) && !has(h, /:N[^/]*:p/))) {
                    for (const t of pair) {
                        const form = inflectAdjective(t, gender, "p");
                        if (form && form !== t.lower) {
                            add(t, t.end, form, `L'adjectif se rapporte à « ${token.text} ${head.text} » : « ${form} ».`, "accord_groupe_sujet", "accord");
                        }
                    }
                }
            }
        };

        tokens.forEach((token, i) => {
            // E2. Attribut d'un pronom sujet : adjectif coordonné (« Elles semblent calmes mais méfiant »), infinitif
            // (« Ils ont beau être riche »), « On est tous fier de toi » → fiers.
            const pronoun = { il: ["m", "s"], elle: ["f", "s"], ils: ["m", "p"], elles: ["f", "p"], on: [null, null], nous: [null, "p"] }[token.lower];
            if (pronoun && !(token.lower === "nous" && i > 0 && !tokens[i - 1].punct && !C10_OPENERS.has(text(i - 1)))) {
                let v = i + 1;
                while (CLITICS.has(text(v)) && v - i <= 4) {
                    v++;
                }
                let [gender, number] = pronoun;
                const all = [v + 1, v + 2, v + 3].map(text).find((w) => w === "tous" || w === "toutes");
                if (all && !number) {
                    number = "p";
                }
                gender ??= all === "toutes" ? "f" : all === "tous" ? "m" : null;
                const own = number && tokens[v] && morph(tokens[v]).find((m) => finiteRe.test(m) && /:(?:3[sp]|1p)/.test(m) && (C10_COPULAS.has(lemmaOf(m)) || C10_MODALS.has(lemmaOf(m)) || (lemmaOf(m) === "avoir" && (text(v + 1) === "beau" || c13PastCopula(v) > 0))));
                if (own && (["on", "nous"].includes(token.lower) || third(tokens[v], number))) {
                    c11acAttribute(v, { head: i, label: token.text, gender, number, sure: true }, own, add, true);
                }
            }
            // Couleur suivie de sa nuance : invariable, une autre règle l'accordait (« Les murs sont blanc cassé »).
            if (C10_COLORS.has(token.lower) && C13_SHADES.has(text(i + 1)) && i > 0 && has(tokens[i - 1], /:V/)) {
                c13Retire(token, /_accord_attribut$/);
                outils.currentResults.vetoes.push({ start: token.start, end: token.end, rule: /être_accord|gn_/, inside: true });
            }
            // E4. Sujet placé derrière son verbe, quand la phrase s'ouvre par un complément : « Au bord du canal
            //     poussait de vieux saules » → poussaient, « Sous le pont s'abritait chaque nuit les pigeons ».
            if (C13_LEADS.has(token.lower) && sentenceStart(i) === i && (i === 0 || /^\p{Lu}/u.test(token.text) || /^[:;«]$/.test(tokens[i - 1].text)) || (["là", "ici", "là-bas"].includes(token.lower) && sentenceStart(i) === i)) {
                invertedAfterLead(i);
            } else if (token.lower === "le" && text(i + 1) === "long" && sentenceStart(i) === i) {
                invertedAfterLead(i, i + 2);  // « Le long du quai s'aligne les bateaux »
            }
            // (Un nom propre seul devant le verbe en est le sujet : « Sur la place, Paul attendait les autres ».)
            // (De même un parent sans déterminant : « Au restaurant mamie prend des frites ».)
            if (i > 1 && has(token, finiteRe) && (C10_PLURAL_DETS.has(text(i + 1)) || isNumber(tokens[i + 1])) && (/^\p{Lu}\p{L}/u.test(tokens[i - 1].text) || C13_KIN.has(text(i - 1))) && !PREPOSITIONS.has(text(i - 2)) && !isDet(tokens[i - 2]) && !["et", "ou"].includes(text(i - 2))) {
                c13Retire(token, /_accord_sujet_verbe$/);
            }
            nounGroup(token, i);
            twoAdjectives(token, i);
            // (Grammalecte et les autres règles accordaient l'adjectif détaché avec le nom voisin.)
            if (adjReadings(token).length && c13Detached(i)) {
                c13Retire(token, /_accord_(?:nom_adjectif|adjectif_nom)$/);
                // (Le nom d'à côté aussi : « Elle retrouva ses parents émue » → « parentes ».)
                outils.currentResults.vetoes.push({ start: tokens[i - 1].start, end: token.end, rule: /gn_/, inside: true });
            }
            // E7. « Trop de voiture circulent » → voitures : le verbe au pluriel dit que le nom se compte ;
            //     Grammalecte corrigeait le verbe. Pas « monde » (« Beaucoup de monde sont venus » → est).
            if (C10_QUANTITY_ADVERBS.has(token.lower) && ["de", "d'"].includes(text(i + 1)) && (i === 0 || tokens[i - 1].punct || C10_OPENERS.has(text(i - 1)))) {
                const n = i + 2;
                const noun = tokens[n];
                let v = n + 1;
                while (["ne", "n'", "se", "s'", "y", "en"].includes(text(v)) && v - n <= 3) {
                    v++;
                }
                const plural = noun && !noun.punct && has(noun, /:N[^/]*:s/) && !has(noun, /:N[^/]*:[pi]/) && !has(noun, /:[GRDM]/) && noun.lower !== "monde" ? nounPlural(noun) : null;
                const verb = tokens[v];
                // (« Beaucoup de blé avaient été vendu » : le participe au singulier dit que c'est le verbe qui est fautif.)
                const mass = [v + 1, v + 2, v + 3].some((k) => tokens[k] && has(tokens[k], /:Q[^/]*:s/) && !agrees(tokens[k], null, "p") && (text(k - 1) === "été" || (BE_FORMS.has(text(k - 1)) && text(k) !== "été")));
                if (plural && verb && !mass && !verb.punct && has(verb, /:3p/) && !has(verb, /:3s/) && !has(verb, /:[NAG]/)) {
                    add(noun, noun.end, plural, `Le verbe « ${verb.text} » est au pluriel : on compte plusieurs choses, « ${token.text} ${tokens[i + 1].text}${/'$/.test(tokens[i + 1].text) ? "" : " "}${plural} ».`, "accord_groupe_sujet", "accord");
                    outils.currentResults.vetoes.push({ start: verb.start, end: verb.end, rule: /conj_/, inside: true });
                }
            }
            // E8. Attribut du pronom « les » : « Ces outils, je les veux propre » → propres.
            if (token.lower === "les" && tokens[i + 1] && !tokens[i + 1].punct && morph(tokens[i + 1]).some((m) => finiteRe.test(m) && C13_OBJECT_ATTRIBUTE.has(lemmaOf(m))) && !has(tokens[i + 1], /:[NA]/)) {
                let a = i + 2;
                while (((C10_ADVERBS.has(text(a)) && text(a) !== "un") || c10MentAdverb(tokens[a]) || ["tous", "toutes"].includes(text(a))) && a - i <= 5) {
                    a++;
                }
                const adjective = tokens[a];
                const after = tokens[a + 1];
                if (adjective && !adjective.punct && adjReadings(adjective).length && !has(adjective, /:[GRDW]/) && !agrees(adjective, null, "p") && !C13_FIXED_ATTRIBUTE.has(adjective.lower)
                    && (!after || after.punct || ["et", "ou", "mais", "pour", "quand", "avec", "depuis", "dans", "ce", "aujourd'hui"].includes(after.lower))) {
                    const form = inflectAdjective(adjective, text(a - 1) === "toutes" ? "f" : ownGender(adjective), "p");
                    if (form && form !== adjective.lower) {
                        add(adjective, adjective.end, form, `L'adjectif se rapporte à « les », au pluriel : « ${form} ».`, "accord_attribut", "accord");
                    }
                }
            }
            // E9. « La couleur des rideaux envahis la pièce » → envahit : un complément d'objet suit et la phrase n'a pas
            //     d'autre verbe, ce n'est donc pas un participe accordé avec « rideaux ».
            if (["le", "la", "l'", "mon", "ma", "ton", "ta", "son", "sa", "notre", "votre", "leur", "ce", "cet", "cette", "un", "une"].includes(token.lower) && sentenceStart(i) === i) {
                const body = groupBody(i + 1);
                let e = body ? body.end : -1;
                for (let n = 0; e > 0 && n < 3; n++) {
                    const c = complementEnd(e);
                    if (c < 0) {
                        break;
                    }
                    e = c;
                }
                // (Le participe a pu être pris dans le groupe du complément.)
                const at = e > 0 && has(tokens[e - 1], /:Q/) && has(tokens[e - 1], /:[12]s/) ? e - 1 : e;
                const verb = tokens[at];
                const compound = e > 0 && tokens.slice(i, at).some((t) => AVOIR_FORMS.has(t.lower) || BE_FORMS.has(t.lower));  // « le moral en a pris un coup »
                const finite = body && verb && !compound && at > body.head + 1 && !verb.punct ? morph(verb).filter((m) => finiteRe.test(m)) : [];
                const object = tokens[at + 1];
                if (finite.length && has(verb, /:Q/) && finite.every((m) => /:[12]s/.test(m) && !/:3[sp]/.test(m)) && !has(verb, /:[NG]/) && !COLLECTIVE_FR.has(text(body.head))
                    && object && ["le", "la", "l'", "les", "son", "sa", "ses", "leur", "leurs", "un", "une", "nos", "notre", "vos", "votre", "mon", "ma", "mes"].includes(object.lower) && !TIME_NOUNS.has(text(at + 2)) && has(tokens[at + 2], /:[NA]/)
                    && !tokens.slice(at + 2, sentenceEnd(i)).some((t) => !t.punct && has(t, finiteRe) && !has(t, /:[NA]/))) {
                    const forms = personForms(finite[0], ":3s", verb.lower, tokens, at);
                    if (forms.length) {
                        add(verb, verb.end, forms, `Le sujet « ${token.text} ${tokens[body.head].text} » est au singulier, 3e personne : « ${forms[0]} ».`, "accord_sujet_loin", "conjugaison");
                    }
                }
            }
            // E10. « Chacun ont son avis » → a : « chacun », seul sujet, est au singulier.
            if (["chacun", "chacune"].includes(token.lower) && sentenceStart(i) === i) {
                const verb = tokens[i + 1];
                const entry = c11acPluralVerb(verb);
                const forms = entry ? personForms(entry, ":3s", verb.lower, tokens, i + 1) : [];
                if (forms.length) {
                    add(verb, verb.end, forms, `« ${token.text} » est au singulier : « ${forms[0]} ».`, "accord_sujet_verbe", "conjugaison");
                }
            }
            // E11. « Joyeuse fêtes à tous » → Joyeuses : adjectif en tête d'une formule, collé à un nom au pluriel.
            const wish = tokens[i + 1];
            if (sentenceStart(i) === i && wish && token.lower !== "autre" && !wish.punct && adjReadings(token).length && morph(token).every((m) => /:A/.test(m)) && !agrees(token, null, "p") && !has(wish, /:[AGQ]|:3[sp]/) && has(wish, /:N[^/]*:p/) && !has(wish, /:N[^/]*:[si]/)
                && (C10_PRENOMINAL.test(token.lower) || /eu(?:x|se)$/.test(token.lower))) {
                const form = inflectAdjective(token, genderOf(wish) ?? ownGender(token), "p");
                if (form && form !== token.lower) {
                    add(token, token.end, /^\p{Lu}/u.test(token.text) ? form[0].toUpperCase() + form.slice(1) : form, `L'adjectif s'accorde avec « ${wish.text} » : « ${form} ».`, "accord_nom_adjectif", "accord");
                }
            }
            // E6. « Une dizaine de minutes suffis » → suffisent : derrière un nom de quantité, le pluriel et le
            //     singulier se disent, pas la 1re ni la 2e personne.
            if (["un", "une", "la", "le"].includes(token.lower) && COLLECTIVE_FR.has(text(i + 1)) && ["de", "d'", "des"].includes(text(i + 2)) && sentenceStart(i) === i) {
                const body = groupBody(i + 3);
                const verb = body && pluralNoun(tokens[body.head]) ? tokens[body.end] : null;
                const finite = verb && !verb.punct ? morph(verb).filter((m) => finiteRe.test(m)) : [];
                if (finite.length && finite.every((m) => /:[12]s/.test(m) && !/:3[sp]/.test(m)) && !has(verb, /:[AQGRDWY]/)
                    // (Un nom homographe, « participes », seulement si la phrase n'a pas d'autre verbe conjugué.)
                    && (!has(verb, /:N/) || !tokens.slice(body.end + 1, sentenceEnd(i)).some((t) => !t.punct && has(t, finiteRe)))) {
                    const forms = [":3p", ":3s"].flatMap((p) => personForms(finite[0], p, verb.lower, tokens, body.end).slice(0, 1));
                    if (forms.length) {
                        add(verb, verb.end, forms, `Le sujet « ${token.text} ${tokens[i + 1].text} ${tokens[i + 2].text} ${tokens[body.head].text} » est à la 3e personne : « ${forms[0]} ».`, "accord_sujet_verbe", "conjugaison");
                    }
                }
            }
            // E3. « sains et sauf » → saufs : les deux adjectifs de la locution s'accordent ensemble.
            const safe = { sains: "saufs", saine: "sauve", saines: "sauves", sain: "sauf" }[token.lower];
            if (safe && text(i + 1) === "et" && /^sau(?:f|ve)s?$/.test(text(i + 2)) && text(i + 2) !== safe && (!tokens[i + 3] || tokens[i + 3].punct || !isDet(tokens[i + 3]))) {
                add(tokens[i + 2], tokens[i + 2].end, safe, `« ${token.text} et ${safe} » : les deux adjectifs s'accordent.`, "accord_groupe_sujet", "accord");
            }

            // E1. Deuxième verbe coordonné.
            if (["et", "ou", "puis", "mais"].includes(token.lower) && i >= 2) {
                let v = i + 1;
                while ((CLITICS.has(text(v)) || C10_ADVERB_WORDS.has(text(v)) || c10MentAdverb(tokens[v]) || text(v) === "puis") && v - i <= 4) {
                    v++;
                }
                const verb = tokens[v];
                const s0 = sentenceStart(i);
                const known = (number) => {
                    let sure = false;
                    for (let k = s0; k < i; k++) {
                        if (third(tokens[k], number === "s" ? "p" : "s") && !isDet(tokens[k - 1]) && !third(tokens[k], number)) {
                            return false;
                        }
                        if (third(tokens[k], number) && !isDet(tokens[k - 1]) && subjectNumber(k, s0) === number) {
                            sure = true;
                        }
                    }
                    return sure;
                };
                const plural = c11acPluralVerb(verb);
                // Mot qui est aussi un nom, un adjectif ou un participe : un complément d'objet (« et mérite leur
                // place ») montre un verbe ; pour le participe, si le premier verbe n'est pas un temps composé (« ils
                // ont vu et construit leur maison »). Sinon, un nom ou un adjectif nu ne se coordonne qu'à un autre :
                // « consomment peu et dure », « grimpent mais reste » ; après un nom, il faut un adverbe (« ont vendu
                // l'appartement et vit maintenant », mais « la vente et pose de cuisines »).
                const verbHere = () => {
                    if (AVOIR_FORMS.has(verb.lower) || BE_FORMS.has(verb.lower)) {
                        return true;
                    }
                    if (["le", "la", "les", "l'", "leur"].includes(text(v - 1)) && has(verb, /:N/)) {
                        return false;  // « elles sont dehors et la peinture s'écaille » : un article, pas un pronom
                    }
                    if (has(verb, /:[GWRY]/)) {
                        return false;
                    }
                    const object = !!tokens[v + 1] && (C10_SINGULAR_DETS.has(text(v + 1)) || C10_DEFINITE_PLURAL.has(text(v + 1))) && has(tokens[v + 2], /:[NA]/);
                    if (has(verb, /:Q/)) {
                        return object && !tokens.slice(s0, i).some((t) => AVOIR_FORMS.has(t.lower) || BE_FORMS.has(t.lower));
                    }
                    const before = tokens[i - 1];
                    const adverb = isAdverb(tokens[v + 1]) && !has(tokens[v + 1], /:[NA]/);
                    return !has(verb, /:[NA]/) || object || CLITICS.has(text(v - 1)) || adverb || (!has(before, /:[NAQ]/) && !BE_FORMS.has(before.lower));
                };
                const singular = plural || !verb || verb.punct || !verbHere() ? null : verbEntry(verb, "3s");
                // (« et ont perd l'historique » : sans participe ni complément derrière, « ont » est mis pour « on ».)
                const next = tokens[v + 1];
                const homophone = !!verb && ["ont", "a", "est", "sont"].includes(verb.lower) && (!next || next.punct || has(next, finiteRe) && !has(next, /:[NAQ]/));
                // (« ma grand-mère et lui s'étaient rencontrés » : « lui », « nous », « vous » sont ici des sujets.)
                // (« … et beaucoup n'en donnent pas » : de même « beaucoup », « peu », « certains ».)
                const entry = homophone || ["lui", "nous", "vous", "beaucoup", "peu", "trop", "tous", "toutes", "certains", "certaines", "plusieurs", "autant", "davantage", "tant"].includes(text(i + 1)) ? null : plural ?? singular;
                if (entry && !C11AC_FROZEN.has(verb.lower) && !(/:Sp/.test(entry) && !/:Ip/.test(entry)) && known(plural ? "s" : "p")) {
                    const presence = morph(verb).some((m) => /:V/.test(m) && C11AC_PRESENCE.has(lemmaOf(m))) || ["se", "s'"].includes(text(v - 1));
                    let o = v + 1;
                    while (C10_ADVERBS.has(text(o)) || C10_ADVERB_WORDS.has(text(o)) || c10MentAdverb(tokens[o])) {
                        o++;
                    }
                    const forms = presence && isDet(tokens[o]) ? [] : personForms(entry, plural ? ":3s" : ":3p", verb.lower, tokens, v);
                    if (forms.length) {
                        add(verb, verb.end, forms, `Ce verbe a le même sujet que le verbe placé avant « ${token.text} » : « ${forms[0]} ».`, "accord_sujet_verbe", "conjugaison");
                    }
                }
            }
        });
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
            if (!outils.currentResults.some((r) => r.start < end && token.start < r.end)) {
                push(token, end, fix, message, rule, detail);
                outils.currentResults.at(-1).prefer = true;
            }
        };
        const vetoAgreement = (t, from = t) => outils.currentResults.vetoes.push({ start: from.start, end: t.end, rule: /gn_|ppas_(?:sujet_)?être_accord/, inside: true });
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
                    // (Campagne 13 : collé, « C'est là que vit mes grands-parents » : on classe seulement ses corrections.)
                    const body = det && (C10_PLURAL_DETS.has(det.lower) || isNumber(det)) ? groupBody(a + 1) ?? substantive(tokens[a + 1]) : null;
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
                            if (forms.length && !between) {
                                outils.currentResults.hints.push({ start: verb.start, end: verb.end, suggestions: forms });
                            } else if (forms.length) {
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

    // --- Campagne 12 (15/12/2026) : le nom de l'adjectif, le déterminant ou le nom, le sujet collectif ---
    // Travaillé sur des fautes injectées dans des phrases réelles (Tatoeba) : là où Grammalecte se tait
    // parce que le mot a plusieurs lectures (nom et adjectif, adjectif et verbe), ou parce que le groupe
    // suit « de » et que l'adjectif pourrait aller avec un nom placé plus haut.
    // D1. Adjectif placé après le nom : il se rapporte au nom d'à côté, sauf si un autre nom de la chaîne
    //     (« le bout des doigts gelé » : « bout » ; « la liste des fichiers complète ») ou, pour un
    //     adjectif d'état ou un participe, le sujet (« Il est rentré de la piscine fatigué ») peut le
    //     porter. « Bouteflika interdit les rassemblements politique à Alger » → politiques ; « Ta femme
    //     dit des choses bizarre » → bizarres ; « Je suis amoureux d'une fille génial » → géniale ; « des
    //     fleurs blanche et jaunes » → blanches ; « une chaleur tel que » → telle ; « une voiture rapide et
    //     silencieux » → silencieuse (coordonné à un adjectif accordé). Épargnés : les adjectifs qui servent
    //     d'adverbes (« couper les cheveux court », « des examens juste après », « des amis haut placés »), les
    //     adjectifs distributifs (« les langues française et anglaise »), les noms invariables (« les jeux
    //     vidéo »), les noms de personne juxtaposés (« une remise étudiant »), un adjectif qui peut être le
    //     verbe de la phrase (« Les enfants sale », « Le nombre de personnes infectées continue
    //     d'augmenter »), un participe présent ailleurs qu'en fin de phrase (« Les vacances approchant, »),
    //     l'attribut d'« être » séparé par un complément (« Il est d'une certaine manière représentatif »),
    //     les dates (« le 4 mars prochain »), les locutions (« haut de gamme », « avoir l'air », « petit à
    //     petit », « la plupart du temps »), « tel que » au sens de « comme » (« tel que je la connais »).
    //     Second correctif : plus d'exception pour les adjectifs de relation derrière un complément du nom (« la
    //     langue des signes espagnole », « le service des postes étasunien » : le nom placé plus haut les porte).
    // D2. Groupe « déterminant adjectif nom » dont un mot n'a pas le genre des deux autres : c'est lui qui a
    //     tort. « une tel chose », « la seul femme » → telle, seule ; « une nouveau saxophone », « un grosse
    //     berline » → un, une (le genre du nom est sûr). La remarque de Grammalecte sur l'autre mot tombe.
    //     Épargnés : « demi », « mi », « la grand-place », « mon ancienne professeur », « La mort est » ;
    //     seulement un adjectif qui se place devant le nom (« La paysan tape » : « paysan » est le nom).
    // D3. Déterminant collé à un nom d'un seul genre, qui n'est pas lu comme adjectif ici : c'est le
    //     déterminant qui a tort (« Veux-tu aller dans une café ? » → un ; « Un personne en chaise
    //     roulante » → Une ; « livré la dimanche » → le). Quand Grammalecte propose aussi le nom de l'autre
    //     genre (« Une chien » : « Une chienne » d'abord), le déterminant passe devant ; pas quand les deux
    //     genres se prononcent pareil (« une ami » : « une amie » reste possible), ni pour un nom de personne
    //     avec un déterminant féminin (« la professeur », « une chef ») ni pour un adjectif épicène qui peut
    //     servir de nom (« le devanagari ») : rien n'est signalé de plus. Épargnés aussi « une drôle de
    //     voix », « un putain de génie », « à la con », « la pire des choses », « l'un », « quelqu'un ».
    // D4. Nom au singulier après un déterminant pluriel, quand ce nom est aussi un verbe et que « les » ne
    //     peut pas être un pronom complément : « Tom aime les carte routières », « dormir bien les nuit
    //     d'été », « sur plusieurs point » → cartes, nuits, points (« Tom les carte » reste) ; aussi derrière
    //     un adjectif placé devant (« des grandes entreprise japonaises »). Épargnés : « ses frère et sœur »,
    //     « des drag queens » ; « les » qui peut être un pronom (« Un rien les fatigue », « que quelqu'un les
    //     aide », « …, les coupe et les vend », « les tournant ») : seulement derrière une préposition, un verbe
    //     conjugué ou un infinitif, ou en tête de phrase.
    // D5. Nom collectif au singulier, sans complément, sujet d'un verbe au pluriel : « Notre famille ont
    //     de la dinde pour Noël » → a ; « Mon équipe joueront demain » → jouera (« une foule de gens sont
    //     venus » est épargné).
    function campagne12Accords(tokens, push, line) {
        if (!hasConj) {
            return;
        }
        const add = (token, end, fix, message, rule, detail) => {
            if (!outils.currentResults.some((r) => r.start < end && token.start < r.end)) {
                push(token, end, fix, message, rule, detail);
                outils.currentResults.at(-1).prefer = true;
            }
        };
        const hint = (token, form) => outils.currentResults.hints.push({ start: token.start, end: token.end, suggestions: [form] });
        const {
            text, finiteRe, pureFinite, genderOf, adjReadings, agrees, ownGender, isNumber, labelOf, boundary, sentenceStart, sentenceEnd, nominal,
            looseHead, c11acSingularOpens, c11acPluralVerb, c11acInvertedAfter, c13Detached
        } = c10AccordsTools(tokens);
        const lowerWord = (t) => !!t && !t.punct && /^\p{Ll}/u.test(t.text);
        const startsSoft = (t) => /^[aeiouyhâàäéèêëîïôöûüœæ]/i.test(t.text);
        const CONTRACTED = ["du", "des", "au", "aux"];
        const isDet = (t) => !!t && !t.punct && (ALL_DETS.has(t.lower) || QUANTITY_DETS.has(t.lower) || CONTRACTED.includes(t.lower) || isNumber(t));
        const detNumber = (t) => (C10_PLURAL_DETS.has(t.lower) || isNumber(t) || ["aux", "quelques"].includes(t.lower) ? "p"
            : C10_SINGULAR_DETS.has(t.lower) || ["du", "au", "chaque"].includes(t.lower) ? "s" : null);
        const DET_GENDER = { ...C12AC_DET_GENDER, cet: "m", du: "m", au: "m", mon: null, ton: null, son: null };
        // (Une lecture invariable l'emporte : « sens » est aussi le pluriel de « sen ».)
        const numberOf = (t) => {
            const nouns = morph(t).filter((m) => /:N/.test(m));
            return !nouns.length ? null : nouns.some((m) => /:i/.test(m)) ? "i" : nouns.every((m) => /:p/.test(m)) ? "p" : nouns.every((m) => /:s/.test(m)) ? "s" : null;
        };
        const adjNumber = (t) => {
            const readings = adjReadings(t);
            return readings.length && readings.every((m) => /:p/.test(m)) ? "p" : readings.length && readings.every((m) => /:s/.test(m)) ? "s" : null;
        };
        const finiteNext = (t) => !!t && !t.punct && (pureFinite(t) || BE_FORMS.has(t.lower) || AVOIR_FORMS.has(t.lower));

        // Groupe « dét. (adjectifs, nombre) nom » qui finit sur le nom en n : { det, gender, number } ou null.
        const groupEndingAt = (n) => {
            const noun = tokens[n];
            if (!lowerWord(noun) || !nominal(noun) || isAcronym(noun) || noun.text.length < 2 || has(noun, /:[MY]/) || BE_FORMS.has(noun.lower) || AVOIR_FORMS.has(noun.lower)) {
                return null;  // (« l'avoir offensée », « L'entrevue est prévue »)
            }
            let d = n - 1;
            while (d > n - 3 && d > 0 && tokens[d] && !tokens[d].punct && !isDet(tokens[d]) && has(tokens[d], /:A/) && !has(tokens[d], finiteRe)) {
                d--;
            }
            // (Second correctif : de même quand le « nom » est aussi un adjectif : « les composants électroniques
            // miniaturisés ».)
            if (d < n - 1 && (has(noun, finiteRe) || has(noun, /:A/)) && tokens.slice(d + 1, n).some((t) => has(t, /:N/) && !C10_PRENOMINAL.test(t.lower))) {
                return null;  // « Le russe fait partie » : « russe » est le nom, « fait » le verbe (pas « un autre débat »)
            }
            const det = tokens[d];
            const number = isDet(det) ? detNumber(det) : null;
            if (!number || (isNumber(det) && isDet(tokens[d - 1]))) {
                return null;  // (« un huit clos » : le nombre n'est pas le déterminant)
            }
            const nouns = morph(noun).filter((m) => /:N/.test(m));
            if (!nouns.every((m) => new RegExp(`:[${number}i]`).test(m))) {
                return null;
            }
            const own = genderOf(noun);
            const fromDet = number === "s" ? DET_GENDER[det.lower] ?? null : null;
            if (own && fromDet && own !== fromDet) {
                return null;  // « la réfrigérateur » : l'accord à faire est celui du déterminant (D3)
            }
            // Adjectif placé devant, d'un autre genre que le déterminant (« la premier peintre ») : genre incertain.
            if (!own && fromDet && tokens.slice(d + 1, n).some((t) => adjReadings(t).length > 0 && !agrees(t, fromDet, number))) {
                return null;
            }
            return { det: d, gender: own ?? fromDet, number };
        };

        // D1. Adjectif placé après son nom.
        const adjectiveAfterNoun = (i) => {
            const w = tokens[i];
            if (!lowerWord(w) || i < 2 || w.text.includes("-") || !adjReadings(w).length || c13Detached(i)) {
                return;
            }
            // Campagne 13 : « La ville où les touristes affluent est petite », « les idées que les élèves content » : le verbe
            // de la relative, dont le groupe d'avant est le sujet.
            if (morph(w).some((m) => finiteRe.test(m) && /:3p/.test(m)) && [i - 3, i - 4].some((k) => isDet(tokens[k + 1]) && (["où", "que", "qu'", "dont", "quand", "lorsque", "si", "comme"].includes(text(k))
                || (text(k) === "," && [2, 3, 4, 5].some((n) => text(k - n) === "," && ["où", "que", "dont", "quand", "lorsque"].includes(text(k - n - 1))))))) {
                return;
            }
            const telQue = /^tel(?:le)?s?$/.test(w.lower) && ["que", "qu'"].includes(text(i + 1));
            // Campagne 12 (correctif) : mot qui est aussi un nom, suivi de « de » et d'un nom sans déterminant : locution
            // nominale invariable (« des produits haut de gamme », « bas de gamme », « milieu de gamme »).
            if (has(w, /:N/) && ["de", "d'"].includes(text(i + 1)) && !!tokens[i + 2] && !tokens[i + 2].punct && has(tokens[i + 2], /:N/) && !isDet(tokens[i + 2])) {
                return;
            }
            // (Campagne 13 : « deux étages plus bas », « les rayons plus haut » : adverbe de lieu.)
            if (["haut", "bas"].includes(w.lower) && ["plus", "moins", "très", "tout", "assez", "trop", "si", "aussi"].includes(text(i - 1))) {
                return;
            }
            if (/^(?:autres?|mêmes?)$/.test(w.lower)) {
                return;  // « des critères autre que la captation » : comparaison
            }
            // Couleurs associées (« la coupole bleu et or », « des plumes noir de jais ») : invariables ; mais
            // « des fleurs blanche et jaunes » → blanches.
            // (Campagne 13 : après « et », « ou », seulement si une autre couleur ou un nom suit : « la chapelle blanc où
            // vous… », mal écrit « ou », reste à accorder.)
            if (adjReadings(w).some((m) => C10_COLORS.has(lemmaOf(m))) && ([",", "de", "d'"].includes(text(i + 1)) || (["et", "ou"].includes(text(i + 1)) && adjNumber(tokens[i + 2] ?? {}) !== "p" && has(tokens[i + 2], /:[NA]/)))) {
                return;
            }
            if (["à", "en", "par"].includes(text(i + 1)) && text(i + 2) === w.lower) {
                return;  // locution : « petit à petit », « seul à seul »
            }
            const pronounAfter = telQue && ["il", "elle", "ils", "elles"].includes(text(i + 2)) ? C11AC_PRONOUN_AGREEMENT[text(i + 2)] : null;
            if (pronounAfter && pronounAfter.split("|").some((g) => agrees(w, g.split(":")[0] || null, g.split(":")[1]))) {
                return;  // « chaque chose apparaîtrait à l'homme telle qu'elle est »
            }
            // Campagne 12 (correctif) : « tel que » suivi d'une proposition qui reprend l'action par « le », ou d'un
            // participe seul, vaut « comme » et ne se rapporte pas au nom d'avant (« jouer de la guitare tel que
            // vous le faites », « tel que prévu ») ; « les sports tel que le tennis » reste à accorder.
            if (telQue) {
                let c = i + 2;
                if (SUBJECTS.has(text(c))) {
                    c++;
                }
                while (["ne", "n'"].includes(text(c))) {
                    c++;
                }
                // (Second correctif : aussi tout sujet « je », « tu », « on », « nous », « vous » : « conter l'histoire
                // tel que je la connais ».)
                if ((c > i + 2 && ["le", "l'"].includes(text(c))) || (c === i + 2 && has(tokens[c], /:Q/) && !has(tokens[c], /:N/))
                    || ["je", "j'", "tu", "on", "nous", "vous"].includes(text(i + 2))) {
                    return;
                }
            }
            // Nom de personne ou d'agent juxtaposé, sans « de » : « une remise étudiant », « un tarif senior », « la
            // convention récepteur ».
            if (has(w, /:N/) && (C10_LIVING.has(w.lower) || C10_AUDIENCE.has(w.lower) || C10_AUDIENCE.has(`${w.lower}s`) || /eur$/.test(w.lower))) {
                return;
            }
            // (Campagne 13 : « à la recherche suivant. » en fin de phrase, « la matrice nul si » : pas la préposition ni le pronom.)
            const plainWord = (w.lower === "suivant" && (!tokens[i + 1] || /^[.!?…;:)]$/.test(tokens[i + 1].text))) || w.lower === "nul";
            if ((has(w, /:[GRDM]/) && !telQue && !plainWord) || (has(w, /:B/) && w.lower !== "neuf")) {
                return;
            }
            let n = i - 1;
            // Deuxième adjectif coordonné (« une lettre anonyme et menaçant », « une voiture électrique très
            // rapide et silencieux ») : le nom est avant le premier, qui s'accorde avec lui.
            // (Campagne 13 : aussi « mais » ; le premier adjectif peut avoir un verbe homographe, « compacte ».)
            if (["et", "ou", "mais"].includes(text(i - 1))) {
                // « Une veste rouge et noir » : couleurs associées, invariables.
                if ([w, tokens[i - 2]].every((t) => adjReadings(t).some((m) => C10_COLORS.has(lemmaOf(m)))) && agrees(w, "m", "s")) {
                    return;
                }
                n = -1;
                const between = (k) => tokens.slice(k + 1, i - 1).every((t) => !t.punct && (C10_ADVERBS.has(t.lower) || c10MentAdverb(t) || adjReadings(t).length > 0));
                for (let k = i - 3; k >= Math.max(1, i - 6); k--) {
                    const candidate = groupEndingAt(k);
                    if (candidate && between(k) && adjReadings(tokens[i - 2]).length > 0) {
                        const first = tokens[i - 2];
                        if (tokens.slice(k + 1, i - 1).every((t) => !adjReadings(t).length || agrees(t, candidate.gender, candidate.number)) && (candidate.number === "s" || adjNumber(first) === "p")) {
                            n = k;
                        }
                        break;
                    }
                }
                if (n < 0) {
                    return;
                }
            }
            const coordinated = n !== i - 1;
            // Campagne 13 : verbe et non participe : « elle tranche les choix déjà connus et dit jusqu'où aller ».
            if (coordinated && has(w, finiteRe) && has(w, /:Q/)) {
                return;
            }
            // Campagne 13 : adverbe entre le nom et l'adjectif (« des nuits plus calme », « une texture assez doux »).
            while (!coordinated && i - n <= 3 && (["très", "trop", "assez", "plutôt", "plus", "moins", "aussi", "bien", "vraiment"].includes(text(n)) || (text(n) === "peu" && !["petit", "un"].includes(text(n - 1)))
                || (text(n) === "si" && ["que", "qu'"].includes(text(i + 1))) || c10MentAdverb(tokens[n]))) {
                n--;
            }
            const group = groupEndingAt(n);
            if (!group) {
                return;
            }
            const noun = tokens[n];
            const { gender, number } = group;
            // (Campagne 13 : « Tout ce que l'appli écrit va là » : le groupe est le sujet d'une relative, le mot son verbe.)
            if (n === i - 1 && number === "s" && morph(w).some((m) => finiteRe.test(m) && /:3s/.test(m)) && ["que", "qu'", "dont", "où", "si", "quand"].includes(text(group.det - 1))) {
                return;
            }
            // (« avoir l'air » : l'adjectif peut aller avec le sujet, « Marie voulait avoir l'air forte ».)
            // (Unités et durées comptées : « trois heures passé » est discuté.)
            const counted = isNumber(tokens[group.det]) || ["quelques", "plusieurs"].includes(text(group.det));
            // (« au pire », « un soupçon », « tout le temps » : locutions ; « de l'orge perlé » : masculin d'usage.)
            // (Campagne 13 : « Le chat a dormi toute la nuit roulé en boule » : une durée ne porte pas le participe.)
            if (["tout", "toute"].includes(text(group.det - 1)) && TIME_NOUNS.has(noun.lower) && has(w, /:Q/)) {
                outils.currentResults.vetoes.push({ start: w.start, end: w.end, rule: /gn_/, inside: true });
                return;
            }
            if (["tout", "tous"].includes(text(group.det - 1))) {
                return;
            }
            // (Campagne 12, correctif : un mois derrière son quantième est une date, invariable ; l'adjectif va avec
            // la date entière : « le mardi 4 mars prochain ».)
            if (C10_MONTHS.has(noun.lower) || C10_DAYS.has(noun.lower)) {
                return;
            }
            if (noun.lower === "air" || (text(group.det) === "au" && /^(?:pire|mieux|moins|plus|fond|final|total|contraire|besoin|hasard|juste|minimum|maximum|départ|début|passage|moment)$/.test(noun.lower))
                || /^(?:soupçon|peu|brin|poil|tantinet|rien|chouïa|zeste|orge|temps)$/.test(noun.lower) || TIME_NOUNS.has(noun.lower) || (TIME_NOUNS.has(noun.lower.replace(/[sx]$/, "")) && !(n < i - 1 && number === "p")) || (looseHead(noun) && !C12AC_COLLECTIVES.has(noun.lower) && noun.lower !== "gens")
                || (counted && /^(?:euros?|dollars?|francs?|kilos?|grammes?|mètres?|kilomètres?|litres?|heures?|minutes?|secondes?|ans|mois|semaines?|fois|degrés?|points?|jours?|années?|centimes?|pour-cent)$/.test(noun.lower))) {
                return;
            }
            if (agrees(w, null, number) && (!gender || agrees(w, gender, number))) {
                return;
            }
            // « le prochain bus » : le mot d'avant est un adjectif placé devant ce nom, qui est le noyau du groupe.
            if (has(noun, /:A/) && morph(w).some((m) => /:N/.test(m) && new RegExp(`:[${number}i]`).test(m)) && agrees(noun, genderOf(w), number)) {
                return;
            }
            const det = tokens[group.det];
            if (has(w, /:B/) && !["un", "une", "des"].includes(det.lower)) {
                return;  // « la chambre neuf » : le numéro
            }
            const lemma = lemmaOf(adjReadings(w)[0]);
            const state = C12AC_STATES.has(lemma) || (has(w, /:Q/) && C12AC_STATES.has(inflectAdjective(w, "m", "s") ?? w.lower));
            const before = tokens[group.det - 1];
            const afterPreposition = !!before && !before.punct && (PREPOSITIONS.has(before.lower) || C12AC_LINKS.has(before.lower)) && !["et", "ou", "ni", "comme"].includes(before.lower);
            // (Après « être », pas d'emploi adverbial : « c'est une voix fin ».)
            const afterBe = !!before && !before.punct && BE_FORMS.has(before.lower);
            // Forme de base qui sert aussi d'adverbe (« fort », « pareil », « fin ») ; « forte », « fine » n'en sont pas.
            const adverbial = C12AC_ADVERBIAL.has(w.lower) || morph(w).some((m) => /:W/.test(m) && adjReadings(w).some((a) => lemmaOf(a) === lemmaOf(m)));
            // (Sauf coordonné à un adjectif accordé avec le nom : « des cheveux long et noirs ».)
            const partnerOf = ["et", "ou"].includes(text(i + 1)) ? tokens[i + 2] : null;
            const agreeingPartner = !!partnerOf && !partnerOf.punct && adjReadings(partnerOf).length > 0 && !has(partnerOf, /:W/) && !has(partnerOf, /:[AQ][^/]*:[ei]/) && agrees(partnerOf, gender, number);
            // Campagne 13 : derrière un adverbe, l'adjectif peut se rapporter plus haut que le complément : « C'est à mes
            // yeux totalement secondaire », « À l'origine spécifiquement américain, le mouvement… ».
            if (!coordinated && n < i - 1 && afterPreposition && (group.det - 1 === sentenceStart(i) || tokens.slice(sentenceStart(i), group.det).some((t) => BE_FORMS.has(t.lower)))) {
                return;
            }
            // Campagne 13 : l'emploi adverbial suppose un verbe qui l'admet, juste avant le groupe (« coupe les
            // légumes fin », « a vendu la maison cher »). Ailleurs, « Le scanner montre une tache net » → nette.
            let governor = null;
            for (let k = group.det - 1; k >= 0 && !boundary(k) && !governor; k--) {
                governor = has(tokens[k], /:V/) && !has(tokens[k], /:[GRD]/) && !isDet(tokens[k - 1]) ? tokens[k] : null;
            }
            // (Sans verbe reconnu devant le groupe, « Il lancait la balle trop fort », on s'abstient aussi.)
            const takesAdverb = governor ? morph(governor).some((m) => /:V/.test(m) && C13_ADVERBIAL_VERBS.has(lemmaOf(m))) : !!before && !before.punct;
            if (adverbial && !afterPreposition && !afterBe && !agreeingPartner && (takesAdverb || (C12AC_ADVERBIAL.has(w.lower) && !C13_TRUE_ADJECTIVES.has(lemma)))) {
                if (takesAdverb && n < i - 1 && C13_TRUE_ADJECTIVES.has(lemma)) {
                    outils.currentResults.vetoes.push({ start: w.start, end: w.end, rule: /gn_/, inside: true });
                }
                return;
            }
            // (Second correctif : devant une préposition, un adverbe ou un participe, la forme de base modifie ce qui
            // suit : « des examens juste après », « des amis haut placés », « la mise bas de ma chèvre ».)
            const following = tokens[i + 1];
            // (Campagne 13 : « net sur », « fort dans » n'ont pas cet emploi.)
            const modifiesNext = ["juste", "droit", "haut", "bas", "pile", "plein", "tout", "seul", "même", "loin", "court", "debout", "possible"].includes(w.lower)
                // (« la liste court de ce qui reste » : devant « de », ce n'est pas un adverbe.)
                && !(w.lower === "court" && ["de", "d'", "du", "des"].includes(text(i + 1)));
            if (adverbial && following && !following.punct && (modifiesNext && PREPOSITIONS.has(following.lower) || modifiesNext && C12AC_CLOSERS.has(following.lower) && !["et", "ou", "ni", "mais", "car", "donc", "puis", "qui", "que", "qu'", "dont", "où"].includes(following.lower)
                || isAdverb(following) || has(following, /:Q/))) {
                return;
            }
            // Ce qui suit ferme le groupe. Après un participe présent, seulement une fin de groupe nette :
            // « des gens connaissant la ville », « des êtres vivant dans l'eau » sont justes.
            const next = tokens[i + 1];
            // (Campagne 13 : derrière un adjectif coordonné, devant le verbe : « Une salade tiède et croquant ouvrait ».)
            const present = has(w, /:P/) && !(coordinated && pureFinite(next));
            const agreeingNext = !!next && !next.punct && adjReadings(next).length > 0 && !has(next, /:[NGRDW]/) && !has(next, finiteRe) && agrees(next, gender, number);
            // (Second correctif : un participe présent n'est pris pour un adjectif qu'en fin de phrase : « Les vacances
            // approchant, nous… », « leurs chevaux attaquant et créant des menaces ».)
            if (present && next && !plainWord && !/^[.!?…:;)»→]$/.test(next.text)) {
                return;
            }
            const closes = !next || next.punct || ["et", "ou", "ni", "mais", "car", "donc", "qui", "que", "qu'", "dont"].includes(next.lower)
                // (Campagne 13 : aussi devant le complément du nom, « les compétences thématique du genre ».)
                || (!present && !adverbial && ["du", "des", "de", "d'"].includes(next.lower) && has(w, /:A/) && !has(w, /:Q/))
                || (!present && (C12AC_CLOSERS.has(next.lower) || finiteNext(next) || agreeingNext || ["se", "s'", "ne", "n'", "y", "me", "m'", "te", "t'"].includes(next.lower)
                    || (coordinated && ["l'", "le", "la", "les", "lui", "leur"].includes(next.lower) && has(tokens[i + 2], finiteRe))));
            if (!closes) {
                return;
            }
            // Adjectifs distributifs : « les langues française et anglaise », « les drapeaux bleu et blanc ».
            const partner = ["et", "ou", ","].includes(next?.text.toLowerCase()) ? tokens[i + 2] : null;
            // (Campagne 13 : « les gouvernements belge et néerlandais », dont le second a la même forme au pluriel.)
            const sameForm = (t) => adjReadings(t).some((m) => /:i/.test(m) && C13_RELATIONAL.test(lemmaOf(m)));
            if (partner && !partner.punct && adjReadings(partner).length && (adjNumber(partner) === "s" || sameForm(partner)) && number === "p") {
                return;
            }
            // Adjectif au pluriel après des noms coordonnés (« l'expérience et la connaissance inhérentes »).
            if (number === "s" && adjNumber(w) === "p" && tokens.slice(Math.max(0, group.det - 6), group.det).some((t) => ["et", "ou", "ni", ","].includes(t.lower))) {
                return;
            }
            // Un adjectif qui est aussi un verbe peut être celui d'un groupe sujet (« Les enfants sale la soupe »).
            // (Second correctif : ni quand la phrase n'a pas d'autre verbe conjugué : « Le nombre de personnes infectées
            // par le coronavirus continue d'augmenter », « Chacun de ses enfants dispose de sa chambre ».)
            // (Campagne 13 : derrière « plus », « très »… ce n'est pas un verbe : « des nuits plus calme ».)
            // (Campagne 13 : « la literie excellent » : derrière un nom au singulier, ce n'est pas un verbe au pluriel ;
            // Grammalecte proposait « excelle ».)
            const falsePlural = number === "s" && /ent$/.test(w.lower) && !coordinated && morph(w).every((m) => !finiteRe.test(m) || (/:3p/.test(m) && !/:3s/.test(m)))
                && !tokens.slice(Math.max(sentenceStart(i), tokens.slice(0, group.det).findLastIndex((t) => ["et", "mais", ","].includes(t.lower))), group.det).some((t) => !t.punct && has(t, /:N[^/]*:[pi]/)) && has(w, finiteRe);
            if (falsePlural) {
                outils.currentResults.vetoes.push({ start: w.start, end: w.end, rule: /conj_det_sing/, inside: true });
            }
            if (has(w, finiteRe) && !falsePlural && !(n < i - 1 && ["très", "trop", "assez", "plutôt", "si", "plus", "moins", "aussi"].includes(text(i - 1)))) {
                const s0 = sentenceStart(i);
                const s1 = sentenceEnd(i);
                const otherVerb = tokens.slice(s0, s1).some((t, x) => s0 + x !== i && !t.punct && (pureFinite(t) || BE_FORMS.has(t.lower) || AVOIR_FORMS.has(t.lower)
                    || (has(t, finiteRe) && !isDet(tokens[s0 + x - 1]) && !PREPOSITIONS.has(text(s0 + x - 1)) && s0 + x < i) || /-(?:t-)?(?:je|tu|il|elle|on|nous|vous|ils|elles)$/.test(t.lower)));
                if (!otherVerb) {
                    return;
                }
                const subjectPlace = !before || boundary(group.det - 1) || before.text === "," || C10_OPENERS.has(before.lower) || ["qui", "dont", "où", "comme"].includes(before.lower);
                if (subjectPlace && !finiteNext(next)) {
                    return;
                }
            }
            // Un autre nom de la chaîne, ou un pronom (« l'une de mes chansons »), peut-il porter l'adjectif ?
            const carries = (k) => {
                const t = tokens[k];
                const pronoun = C12AC_PRONOUN_HEADS[t.lower];
                if (pronoun) {
                    const [g, nb] = pronoun.split(":");
                    return agrees(w, g || null, nb);
                }
                let nb = numberOf(t);
                // (Campagne 13 : un nom invariable prend le nombre de son déterminant, « des repas ».)
                if (nb === "i") {
                    const own = [k - 1, k - 2].find((x) => x >= 0 && isDet(tokens[x]));
                    nb = own === undefined ? nb : detNumber(tokens[own]) ?? nb;
                }
                return !nb || agrees(w, genderOf(t), nb === "i" ? adjNumber(w) ?? "s" : nb);
            };
            // Pris entre le nom et un autre adjectif accordé avec lui seul (« des économies alternative basées
            // sur… »), l'adjectif va avec ce nom : les noms placés plus haut ne comptent plus.
            // Coordonné à un adjectif accordé avec ce nom (« une voiture rapide et silencieux »), de même.
            // (Dernier correctif : nom mis en apposition derrière un autre nom du même groupe, « leurs empreintes
            // carbones respectives » : quand le premier nom peut porter l'adjectif, on s'abstient.)
            for (let k = group.det + 1; k < n; k++) {
                if (has(tokens[k], /:N/) && !C10_PRENOMINAL.test(text(k)) && carries(k)) {
                    return;
                }
            }
            if (coordinated && number === "s" && adjNumber(w) === "p") {
                return;  // « les crimes de ce régime raciste et colonialistes »
            }
            let d = coordinated || (agreeingNext && !has(next, /:[AQ][^/]*:[ei]/) && !agrees(next, null, number === "p" ? "s" : "p")) ? -1 : group.det;
            for (let level = 0; d >= 0 && level < 3; level++) {
                let h;
                if (CONTRACTED.includes(text(d)) && !C12AC_LINKS.has(text(d - 1))) {
                    h = d - 1;
                } else if (C12AC_LINKS.has(text(d - 1))) {
                    h = d - 2;
                } else {
                    break;
                }
                while (h > 0 && tokens[h] && !tokens[h].punct && ((has(tokens[h], /:A/) && !has(tokens[h], /:N/) && !has(tokens[h], finiteRe)) || (has(tokens[h], /:Q/) && !has(tokens[h], /:N/)))) {
                    h--;  // « la démocratie directe dans la gestion », « les matériels mis à votre disposition »
                }
                const t = tokens[h];
                if (!t || t.punct || h < 0) {
                    break;
                }
                // Nom sans déterminant en tête de phrase (titre, annonce : « Boîte aux lettres intérieure »).
                if (h === sentenceStart(h) && has(t, /:N/) && !isDet(t)) {
                    if (carries(h)) {
                        return;
                    }
                    break;
                }
                if (C12AC_PRONOUN_HEADS[t.lower]) {
                    if (carries(h)) {
                        return;
                    }
                    break;
                }
                if (!has(t, /:N/) || has(t, /:[GRD]/)) {
                    break;
                }
                let e = h - 1;
                while (e > h - 3 && e >= 0 && tokens[e] && !tokens[e].punct && !isDet(tokens[e]) && has(tokens[e], /:A/) && !has(tokens[e], finiteRe)) {
                    e--;
                }
                const ownDet = isDet(tokens[e]);
                // Sans déterminant, le mot n'est un nom que derrière une préposition (« des stratégies de lecture
                // efficace ») : « Ta femme fait des choses », « Je suis amoureux d'une fille » (verbe, attribut).
                if (!ownDet && (!C12AC_LINKS.has(text(e)) || has(t, /:[VY]/))) {
                    break;  // (ni un infinitif : « en train de manger des raisins sec »)
                }
                if (carries(h)) {
                    return;
                }
                if (!ownDet) {
                    break;
                }
                d = e;
            }
            // Adjectif d'état ou participe : il peut aussi se rapporter au sujet, placé plus haut.
            // (Aussi pour un adjectif coordonné : « ceux qui viennent au monde pauvres et nus ».)
            // (Second correctif : tout adjectif quand un verbe comme « être » précède, l'adjectif pouvant être son
            // attribut séparé par un complément : « Il est d'une certaine manière représentatif » ; un adjectif
            // d'état ou un participe se rapporte aussi à un pronom complément : « Son père ne l'autorise pas à aller
            // au cinéma seule ».)
            const s0 = sentenceStart(i);
            const copulaAt = tokens.slice(s0, group.det).findIndex((t) => BE_FORMS.has(t.lower) || morph(t).some((m) => /:V/.test(m) && C10_COPULAS.has(lemmaOf(m)) && finiteRe.test(m)));
            const objectPronoun = tokens.slice(s0, group.det).some((t, x) => {
                const after = tokens[s0 + x + 1];
                return ["me", "m'", "te", "t'", "nous", "vous", "se", "s'"].includes(t.lower)
                    || (["l'", "la", "les"].includes(t.lower) && !!after && !after.punct && (has(after, finiteRe) || has(after, /:Y/) || CLITICS.has(after.lower)));
            });
            // Campagne 13 : complément d'objet indéfini (« Il gardait des boutons doré ») : un participe qui n'est pas
            // un état va avec lui ; il ne se détache vers le sujet que derrière un nom déterminé (« quitta la salle vexé »).
            // (Un adjectif d'état aussi, derrière « plus », « très »… : « Il recommande des chambres plus calme ».)
            // (De même un adjectif coordonné dans un groupe qui ouvre la phrase : « Des nuits courtes et agité l'ont épuisé ».)
            const attached = (coordinated && group.det === s0) || (!state || (!coordinated && n < i - 1)) && ["des", "un", "une"].includes(text(group.det)) && !!governor && governor === before;
            if ((has(w, /:Q/) || state) && objectPronoun && !attached) {
                return;
            }
            const pronoun = (t) => (C11AC_PRONOUN_AGREEMENT[t.lower] ?? C12AC_PRONOUN_HEADS[t.lower] ?? C11AC_PRONOUN_AGREEMENT[/-(?:t-)?(je|tu|il|elle|on|nous|vous|ils|elles)$/.exec(t.lower)?.[1]] ?? "").split("|").some((g) => g && agrees(w, g.split(":")[0] || null, g.split(":")[1]));
            if ((has(w, /:Q/) || state) && !attached) {
                if (tokens.slice(s0, group.det).some((t, x) => !t.punct && (pronoun(t) || (nominal(t) && carries(s0 + x))))) {
                    // Campagne 13 : « Il a terminé la course épuisé », « Marc est sorti de la salle furieux » : l'état est
                    // celui du sujet, Grammalecte l'accordait avec la chose.
                    const lead = tokens[s0];
                    if (state && !C10_LIVING.has(noun.lower) && (pronoun(lead) || (/^\p{Lu}/u.test(lead.text) && has(lead, /:M/)))) {
                        outils.currentResults.vetoes.push({ start: w.start, end: w.end, rule: /gn_/, inside: true });
                    }
                    return;
                }
            } else if (copulaAt >= 0 && tokens.slice(s0 + copulaAt + 1, group.det).every((t) => !t.punct && (isAdverb(t) && !has(t, /:[NA]/) || PREPOSITIONS.has(t.lower) || C12AC_LINKS.has(t.lower) || ["ne", "n'", "pas", "plus", "jamais"].includes(t.lower)))) {
                // Sujet du verbe « être », quand seul un complément sépare le verbe du groupe (la place de l'attribut
                // est libre) : pronom, ou nom précédé de son déterminant.
                if (tokens.slice(s0, s0 + copulaAt).some((t, x) => !t.punct && (pronoun(t) || (nominal(t) && isDet(tokens[s0 + x - 1]) && carries(s0 + x))))) {
                    return;
                }
            }
            const form = inflectAdjective(w, gender ?? ownGender(w), number);
            if (form && form !== w.lower) {
                add(w, w.end, form, `L'adjectif se rapporte à « ${labelOf(group.det, n)} » : « ${form} ».`, "accord_nom_adjectif", "accord");
            }
        };

        // D2 et D3. Genre du déterminant, de l'adjectif ou du nom.
        const determinerGender = (i) => {
            const det = tokens[i];
            const a = tokens[i + 1];
            // (« mon », « ton », « son » se mettent aussi devant un mot féminin qui commence par une voyelle :
            // « mon ancienne professeur ».)
            const dg = ["mon", "ton", "son"].includes(det.lower) && a && startsSoft(a) ? null : C12AC_DET_GENDER[det.lower];
            // (Dernier correctif : un adverbe entre le déterminant et l'adjectif, « Une pas assez constante pensée »,
            // « une très belle maison » : on s'abstient.)
            if (a && !a.punct && ((C10_ADVERBS.has(a.lower) && a.lower !== "un") || has(a, /:G:X/) || (isAdverb(a) && !has(a, /:[NA]/)) || c10MentAdverb(a))) {
                return;
            }
            // (« l'un », « quelqu'un » : un seul mot.)
            // (Campagne 13 : « à activer un par un dépendance git », « … discrète Le biotech » : locution, titres collés.)
            if (text(i - 1) === "par" && text(i - 2) === det.lower || (/^\p{Lu}/u.test(det.text) && i > 0 && !tokens[i - 1].punct
                // (… sauf quand un adjectif confirme le genre du nom : « La taxi intelligent ».)
                && !(tokens[i + 2] && adjReadings(tokens[i + 2]).length && !agrees(tokens[i + 2], C12AC_DET_GENDER[det.lower], "s")))) {
                return;
            }
            const glued = i > 0 && tokens[i - 1].end === det.start && !["d'", "qu'", "jusqu'", "lorsqu'", "puisqu'"].includes(text(i - 1));
            if (!dg || !lowerWord(a) || glued || text(i - 1) === "l'" || /^quelqu/.test(text(i - 1)) || isAcronym(det) || /['’]/.test(a.text) || /^['’]/.test(line.slice(a.end, a.end + 1))
                || BE_FORMS.has(a.lower) || AVOIR_FORMS.has(a.lower)) {
                return;
            }
            // « le », « la » pronoms compléments (« Je ne le croix pas », « la tenant prêt à bondir ») ; « un ou une ».
            const prev = tokens[i - 1];
            if ((["le", "la"].includes(det.lower) && (has(a, /:V/) || (!!prev && (SUBJECTS.has(prev.lower) || ["ne", "n'", "me", "m'", "te", "t'", "se", "s'", "nous", "vous"].includes(prev.lower)))))
                || (["ou", "et"].includes(text(i - 1)) && C12AC_DET_GENDER[text(i - 2)])) {
                return;
            }
            const n = tokens[i + 2];
            // Déterminant de l'autre genre ; devant une voyelle ou un « h », seulement s'il ne s'élide pas
            // (« une ancien ami » → un ; pas « la ancien »).
            const soft = startsSoft(a);
            const swap = !soft ? C12AC_DET_SWITCH[det.lower] : { un: "un", une: "une", ce: "cet", cette: "cette", mon: "mon", ton: "ton", son: "son" }[C12AC_DET_SWITCH[det.lower]] ?? null;
            const vetoGrammalecte = (t) => outils.currentResults.vetoes.push({ start: t.start, end: t.end, rule: /gn_/, inside: true });
            // D2. « dét. adjectif nom ».
            const nounGender = lowerWord(n) && has(n, /:N/) && !has(n, /:[RDM]|:G:C/) && !BE_FORMS.has(n.lower) && !AVOIR_FORMS.has(n.lower)
                && morph(n).filter((m) => /:N/.test(m)).some((m) => /:[si]/.test(m)) ? genderOf(n) : null;
            // (Second correctif : un adjectif qui se place devant le nom, ou qui n'est pas aussi un nom ; « La paysan
            // tape » : « paysan » est le nom et « tape » le verbe.)
            const prenominal = C10_PRENOMINAL.test(a.lower) || !has(a, /:N/) || /^(?:meilleure?s?|majeure?s?|mineure?s?|moindres?|pires?|sacrée?s?|véritables?|simples?|futur|future?s?|pleine?s?|dure?s?)$/.test(a.lower);
            const adjective = has(a, /:A/) && !has(a, finiteRe) && prenominal && (!has(a, /:[GRDB]/) || /^(?:tel|telle|certain|certaine|plein|pleine)$/.test(a.lower))
                && !/^(?:demi|mi|semi|nu|feu|ex)$/.test(a.lower);
            if (nounGender && adjective) {
                // (Pas un nom qui s'accorde avec le déterminant : « une nécessité face aux défis ».)
                const ownNoun = morph(a).some((m) => /:N/.test(m) && new RegExp(`:[${dg}e]:[si]`).test(m));
                if (dg === nounGender && !ownNoun && !agrees(a, nounGender, "s") && !(nounGender === "f" && a.lower === "grand")) {
                    const form = inflectAdjective(a, nounGender, "s");
                    if (form && form !== a.lower) {
                        add(a, a.end, form, `L'adjectif s'accorde avec « ${n.text} », ${nounGender === "f" ? "féminin" : "masculin"} : « ${form} ».`, "accord_nom_adjectif", "accord");
                        vetoGrammalecte(det);  // Grammalecte proposait aussi de changer le déterminant (« le seul femme »)
                    }
                    return;
                }
                // (« La mort est », « la cité voisin », « la fin septembre » : le premier mot peut être le nom, le
                // second le verbe, l'adjectif ou un nom juxtaposé.)
                const headNoun = morph(a).some((m) => /:N/.test(m) && new RegExp(`:[${dg}e]`).test(m));
                if (swap && !headNoun && dg !== nounGender && agrees(a, nounGender, "s") && !agrees(a, dg, "s")) {
                    add(det, det.end, swap, `« ${a.text} ${n.text} » est au ${nounGender === "f" ? "féminin" : "masculin"} : « ${swap} ${a.text} ${n.text} ».`, "accord_nom_adjectif", "accord");
                    vetoGrammalecte(a);  // Grammalecte proposait aussi de changer l'adjectif (« une nouvelle saxophone »)
                    return;
                }
            }
            // D3. « dét. nom » : le nom est le noyau du groupe (pas un adjectif devant un autre nom).
            if (!swap || !has(a, /:N/) || has(a, /:[MRDV]|:G:C/) || a.text.includes("-") || ["plus", "moins", "très", "trop", "si", "aussi", "bien", "assez", "non"].includes(a.lower)) {
                return;  // (un verbe : « Une fut soumise », « un brise glace »)
            }
            // Le mot suivant est le nom du groupe (« la pseudo taxe », « le moto club ») ; un numéro (« la numéro
            // 1 ») ; une locution (« le face à face »).
            if (n && !n.punct && ((has(n, /:N/) && genderOf(n) === dg) || /^\d/.test(n.text) || isNumber(n) || (n.lower === "à" && text(i + 3) === a.lower))) {
                return;
            }
            if (["un", "une"].includes(det.lower) && tokens.slice(Math.max(0, i - 4), i).some((t) => t.lower === "en")) {
                return;  // « J'en préférerais une marron » : « une » pronom
            }
            const g = genderOf(a);
            if (!g || g === dg || numberOf(a) === "p") {
                return;
            }
            if (has(a, /:A/) && n && !n.punct && has(n, /:N/) && (!has(n, /:A/) || (genderOf(n) === dg && agrees(a, dg, "s")))) {
                return;  // « une grosse berline » : adjectif devant le nom (D2)
            }
            if (has(a, /:W/) && n && !n.punct && has(n, /:A/)) {
                return;  // « ma plus jeune fille »
            }
            if (/^(?:pire|moindre|meilleure?|premi(?:er|ère)|derni(?:er|ère)|seule?|même|autre|prochaine?|suivante?|précédente?|principale?)$/.test(a.lower)
                && ["de", "d'", "des", "du", "qui", "que", "qu'", "dont", "à"].includes(text(i + 2))) {
                return;  // adjectif employé comme nom : « la pire des choses », « la seule qui »
            }
            if (["le", "la", "ce", "mon", "ton", "son"].includes(det.lower) && has(a, /:V/)) {
                return;  // « je la ferme », « ce fut »
            }
            if (morph(a).some((m) => /:A[^/]*:e/.test(m)) && ["de", "d'"].includes(text(i + 2))) {
                return;  // « une drôle de voix », « cette drôle d'odeur »
            }
            if (det.lower === "la" && text(i - 1) === "à") {
                return;  // « à la con », « à la papa » : à la manière de
            }
            if (["putain", "bordel", "merde", "enfer", "chienne", "salaud"].includes(a.lower) && ["de", "d'"].includes(text(i + 2))) {
                return;  // « un putain de génie »
            }
            // Nom qui se prononce comme un nom de l'autre genre (« La sel de mon vélo » : selle ; « Le balle du 14
            // Juillet » : bal) : c'est peut-être le nom qui a tort, rien ne départage.
            if (typeof phonet !== "undefined" && [...phonet.selectSimil(a.lower, new RegExp(`:N[^/]*:[${dg}e]:[si]`))].some((x) => x !== a.lower)) {
                return;
            }
            // Féminin qui se prononce comme le masculin (« une ami », « un amie ») : le nom peut avoir tort.
            const counterpart = has(a, /:A/) ? inflectAdjective(a, dg, "s") : null;
            const homophonous = !!counterpart && (dg === "f" ? counterpart === `${a.lower}e` && /[aeiouéèêyrlkh]$/.test(a.lower) : a.lower === `${counterpart}e` && /[aeiouéèêyrlkh]$/.test(counterpart));
            if (homophonous) {
                return;
            }
            const person = C10_LIVING.has(a.lower) || (/(?:eur|ien|iste|ier|ant|ent|ais|ois|aire|logue|crate|phile|naute|tre)$/.test(a.lower) && !/ment$/.test(a.lower)) || has(a, /:N:T/);
            // Nom de personne avec un déterminant féminin (« une chien » : « un chien » avant « une chienne »), ou
            // adjectif épicène qui peut s'employer comme nom (« le devanagari ») : seulement un indice pour classer
            // les corrections de Grammalecte, s'il signale le passage. Les couleurs (« la café ») restent au masculin.
            // (Suivi d'un complément, « la champ de l'heur », le nom peut aussi être un autre mot mal tapé.)
            // (« la », « sa » devant un mot qui sert aussi d'adverbe peuvent être « là », « ça » : « nous serons tous
            // les trois la demain », « faire sa lundi ».)
            if ((dg === "f" && person) || (has(a, /:A/) && agrees(a, dg, "s") && !has(a, /;C/)) || ["de", "d'"].includes(text(i + 2))
                || (["la", "sa"].includes(det.lower) && has(a, /:W/))) {
                hint(det, swap);
                return;
            }
            add(det, det.end, swap, `« ${a.text} » est ${g === "f" ? "féminin" : "masculin"} : « ${swap} ${a.text} ».`, "accord_nom_adjectif", "accord");
        };

        // D4. Nom au singulier après un déterminant pluriel (et ses adjectifs : « des grandes entreprise
        // japonaises », « les autres étudiant »).
        const pluralNoun = (i) => {
            const det = tokens[i];
            if (!(det.lower === "les" || C12AC_PLURAL_ONLY_DETS.has(det.lower)) || typeof suggPlur !== "function") {
                return;
            }
            let k = i + 1;
            while (k < i + 3 && lowerWord(tokens[k]) && adjReadings(tokens[k]).length > 0 && adjNumber(tokens[k]) === "p" && !has(tokens[k], finiteRe) && C10_PRENOMINAL.test(text(k))) {
                k++;
            }
            const w = tokens[k];
            if (!lowerWord(w)) {
                return;
            }
            const nouns = morph(w).filter((m) => /:N/.test(m));
            if (!nouns.length || !nouns.every((m) => /:s/.test(m)) || has(w, /:[MRDYBW]/) || (has(w, /:G/) && !["personne", "point"].includes(w.lower)) || isAcronym(w) || w.text.includes("-")) {
                return;
            }
            // « certains restant debout » : « certains », « plusieurs » pronoms ; « les bac +2 », « Ces don Juan ».
            const following = tokens[k + 1];
            if ((["certains", "certaines", "plusieurs"].includes(det.lower) && has(w, /:P/)) || (following && (/^[+\d]/.test(following.text) || /^\p{Lu}/u.test(following.text)))) {
                return;
            }
            const next = tokens[k + 1];
            if (k === i + 1 && has(w, /:A/) && next && !next.punct && has(next, /:N[^/]*:[pi]/)) {
                return;  // « les petit chats » : adjectif devant un nom
            }
            if (k > i + 1 && has(w, finiteRe)) {
                return;  // « Le langage des jeunes change vite » : l'adjectif était le nom, et le mot suivant le verbe
            }
            if ((["et", "ou"].includes(text(k + 1)) && numberOf(tokens[k + 2]) === "s") || (next && !next.punct && (!morph(next).length || (has(next, /:N[^/]*:p/) && !has(next, /:A/))))) {
                return;  // « ses frère et sœur » (un de chaque), « des drag queens » (mot étranger)
            }
            if (["tout", "tous"].includes(text(i - 1)) && det.lower === "les") {
                return;  // « Tout les monde » : c'est « tout le monde »
            }
            if (det.lower === "les" && k === i + 1) {
                // « les » pronom complément suit son sujet, « ne », un autre pronom, ou « et » (« il les prend
                // et les range ») ; « en les étudiant » : ailleurs, c'est un déterminant (« Faire les chose »,
                // « aime les carte », « connaître les fait »).
                const prev = tokens[i - 1];
                const s0 = sentenceStart(i);
                // (Campagne 12, correctif : devant un participe présent, en tête de proposition, « les » est un pronom :
                // « Candide, levant les yeux au ciel, les tournant souvent vers… ».)
                const participleClause = has(w, /:P/) && (i === s0 || !prev || prev.punct || ["en", "tout", "et", "ou", "mais", "puis"].includes(prev.lower));
                const pronounPlace = participleClause || i > s0 && !!prev && !prev.punct && (SUBJECTS.has(prev.lower) || CLITICS.has(prev.lower) || ["qui", "et", "ou", "mais", "puis"].includes(prev.lower)
                    || (nominal(prev) && !has(prev, /:Y/)) || (/^\p{Lu}/u.test(prev.text) && (i - 1 > s0 || has(prev, /:M/) || !morph(prev).length)) || (prev.lower === "en" && has(w, /:P/)));
                if (pronounPlace) {
                    return;
                }
                // (Second correctif : quand le nom est aussi un verbe conjugué, « les » n'est sûrement un déterminant
                // qu'en tête de phrase, derrière une préposition, un verbe conjugué ou un infinitif (et ses adverbes),
                // ou derrière « pourquoi », « comment » ; ailleurs il peut être un pronom : « Un rien les fatigue »,
                // « que quelqu'un les aide », « …, les coupe et les vend ».)
                if (has(w, finiteRe)) {
                    let p = i - 1;
                    while (p > s0 && (C10_ADVERBS.has(text(p)) || ["pas", "plus", "jamais", "point", "guère", "rien"].includes(text(p)) && has(tokens[p - 1], finiteRe))) {
                        p--;
                    }
                    const q = tokens[p];
                    const determinerPlace = i === s0 || (!!q && !q.punct && (PREPOSITIONS.has(q.lower) || ["pourquoi", "comment"].includes(q.lower)
                        || pureFinite(q) || BE_FORMS.has(q.lower) || AVOIR_FORMS.has(q.lower) || (has(q, /:Y/) && !has(q, /:N/)) || (has(q, /:Y/) && p === s0)));
                    if (!determinerPlace) {
                        return;
                    }
                }
            }
            const plural = String(suggPlur(w.lower, true) || "").split("|").find((f) => f && f !== w.lower && morph({ text: f, punct: false }).some((m) => /:N[^/]*:[pi]/.test(m)));
            if (plural) {
                add(w, w.end, plural, `Après « ${labelOf(i, k - 1)} », le nom se met au pluriel : « ${plural} ».`, "pluriel_nom", "accord");
            }
        };

        // D5. Nom collectif au singulier, sujet d'un verbe au pluriel.
        const collectiveSubject = (i) => {
            const n = tokens[i + 1];
            if (!C10_SINGULAR_DETS.has(tokens[i].lower) || !lowerWord(n) || !C12AC_COLLECTIVES.has(n.lower) || !c11acSingularOpens(i)) {
                return;
            }
            let v = i + 2;
            while (v < i + 4 && tokens[v] && !tokens[v].punct && has(tokens[v], /:A/) && agrees(tokens[v], genderOf(n), "s") && !has(tokens[v], finiteRe)) {
                v++;  // « notre équipe nationale »
            }
            if (["de", "d'", "du", "des", "et", "ou"].includes(text(v))) {
                return;  // « une foule de gens sont venus », « ma famille et moi »
            }
            let clitic = null;
            while (CLITICS.has(text(v)) && v - i < 6) {
                clitic = text(v);
                v++;
            }
            const verb = tokens[v];
            const entry = c11acPluralVerb(verb);
            if (!entry || c11acInvertedAfter(v, clitic)) {
                return;
            }
            const forms = personForms(entry, ":3s", verb.lower, tokens, v);
            if (forms.length) {
                add(verb, verb.end, forms, `Le sujet « ${labelOf(i, i + 1)} » est un nom collectif au singulier : « ${forms[0]} ».`, "accord_sujet_verbe", "conjugaison");
            }
        };

        tokens.forEach((token, i) => {
            if (token.punct) {
                return;
            }
            adjectiveAfterNoun(i);
            if (C12AC_DET_GENDER[token.lower]) {
                determinerGender(i);
            }
            if (token.lower === "les" || C12AC_PLURAL_ONLY_DETS.has(token.lower)) {
                pluralNoun(i);
            }
            if (C10_SINGULAR_DETS.has(token.lower)) {
                collectiveSubject(i);
            }
        });
    }

    return { campagne10Accords, campagne11Accords, campagne12Accords, campagne13Accords };
});
