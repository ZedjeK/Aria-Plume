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
        inflectAdjective,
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
        C10_MODALS,
        C10_ADVERB_WORDS,
        c10MentAdverb,
        find,
    } = outils;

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
                outils.currentResults.vetoes.push({ start: adjective.start, end: adjective.end, rule: /ppas_(?:sujet_)?être_accord|gn_/, inside: true });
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
                                outils.currentResults.hints.push({ start: verb.start, end: verb.end, suggestions: forms });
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

    return { campagne10Accords, campagne11Accords };
});
