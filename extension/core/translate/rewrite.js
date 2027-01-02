// Aria Plume — réécritures autour de la traduction (texte brut seulement, jamais en HTML).
//
// Le modèle de traduction (Bergamot, modèles de Mozilla) a appris sur des textes soignés : il bute
// sur le langage SMS (« slt cv »), l'oral (« t'inquiète », « chui »), l'argot (« crevé », « ça rame »)
// et les expressions figées (« il pleut des cordes », « piece of cake »), qu'il traduit mot à mot.
//
//   1. rewriteSource(text, from) : AVANT la traduction, dans la langue d'origine, ces formes sont
//      remplacées par un équivalent standard que le modèle connaît (« je suis crevé » → « je suis
//      épuisé », « That's a piece of cake » → « That's very easy »). Le sens ne change pas.
//   2. fixTarget(text, to, { source }) : APRÈS la traduction, les calques connus du modèle sont
//      corrigés (« Ça a du sens » → « C'est logique », « Good day to you » → « Have a nice day »),
//      ainsi que le jargon informatique (« demande de tirage » → « pull request ») et la typographie
//      (espace insécable avant ? ! : ; en français).
//
// Code, adresses, chemins, mentions et identifiants techniques ne sont jamais touchés (zones
// protégées du correcteur). Chaque réécriture garde la majuscule du texte d'origine. Les règles
// sont prudentes : dans le doute (« le pneu est crevé », « un bras cassé »), rien ne change.

import { protectedSpans } from "../protect.js";

// Mot entier : ni lettre, ni chiffre, ni apostrophe, ni trait d'union collés avant ou après.
const B = (source) => `(?<![\\p{L}\\p{N}_'’-])(?:${source})(?![\\p{L}\\p{N}_'’-])`;
// Fin de mot (le début peut suivre une apostrophe : « j'suis »).
const E = "(?![\\p{L}\\p{N}_-])";
// Début de mot.
const S = "(?<![\\p{L}\\p{N}_'’-])";
const APOS = "['’]";
const escape = (text) => text.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");

// La majuscule du texte remplacé passe au remplacement.
function keepCase(replacement, original) {
    if (!replacement || !original) {
        return replacement;
    }
    const letters = original.replace(/[^\p{L}]/gu, "");
    if (letters.length > 1 && letters === letters.toUpperCase() && /\p{Ll}/u.test(replacement)) {
        return replacement.toUpperCase();  // « SLT » → « SALUT »
    }
    if (/^\p{Lu}/u.test(original) && /^\p{Ll}/u.test(replacement)) {
        return replacement[0].toUpperCase() + replacement.slice(1);
    }
    return replacement;
}

// Règle : [motif, remplacement, condition facultative sur le texte d'origine]. Le motif se compile à son premier usage :
// tous d'un coup, ils retarderaient d'une demi-seconde le lancement d'un moteur qui ne fait que corriger.
function compile(rules) {
    return rules.map(([source, replacement, when]) => {
        let re = null;
        return { get re() { return (re ??= new RegExp(source, "giu")); }, replacement, when };
    });
}

function applyRules(text, rules, context = {}) {
    let out = text;
    for (const { re, replacement, when } of rules) {
        if (when && !(typeof when === "function" ? when(context.source ?? "") : when.test(context.source ?? ""))) {
            continue;
        }
        out = out.replace(re, (...args) => {
            const match = args[0];
            const named = typeof args[args.length - 1] === "object" ? 1 : 0;
            const groups = args.slice(1, args.length - 2 - named);
            const value = typeof replacement === "function"
                ? replacement(match, ...groups)
                : replacement.replace(/\$(\d)/g, (_, n) => groups[Number(n) - 1] ?? "");
            return keepCase(value, match);
        });
    }
    return out;
}

// Les règles ne s'appliquent qu'en dehors des zones protégées (code, adresses, identifiants…).
function outsideProtected(text, transform) {
    const spans = protectedSpans(text).sort((a, b) => a.start - b.start);
    if (!spans.length) {
        return transform(text);
    }
    let out = "";
    let last = 0;
    for (const span of spans) {
        if (span.end <= last) {
            continue;
        }
        const start = Math.max(span.start, last);
        out += transform(text.slice(last, start)) + text.slice(start, span.end);
        last = span.end;
    }
    return out + transform(text.slice(last));
}

// Remplace des mots entiers d'après une table (clé en minuscules).
function replaceWords(text, table, { skipUpper = new Set(), acronyms = new Set() } = {}) {
    const words = Object.keys(table).sort((a, b) => b.length - a.length);
    if (!words.length) {
        return text;
    }
    const re = new RegExp(B(words.map((w) => escape(w).replace(/'/g, APOS).replace(/ /g, "\\s+")).join("|")), "giu");
    return text.replace(re, (match) => {
        if (skipUpper.has(match)) {
            return match;
        }
        const value = table[match.toLowerCase().replace(/’/g, "'").replace(/\s+/g, " ")];
        if (value === undefined) {
            return match;
        }
        if (acronyms.has(match) || /^I\b/.test(value)) {
            return value;
        }
        return keepCase(value, match);
    });
}

// ===================================================================================
// Français, avant traduction vers l'anglais
// ===================================================================================

// Abréviations de SMS et de messagerie, sans ambiguïté (mot entier, toute casse).
const FR_SMS = {
    slt: "salut", bjr: "bonjour", bsr: "bonsoir", wsh: "salut", wesh: "salut",
    tkt: "ne t'inquiète pas", tqt: "ne t'inquiète pas", jsp: "je ne sais pas", jpp: "je n'en peux plus",
    mdr: "lol", ptdr: "lol", xptdr: "lol", pk: "pourquoi", pq: "pourquoi", pkoi: "pourquoi", pourkoi: "pourquoi",
    bcp: "beaucoup", stp: "s'il te plaît", svp: "s'il vous plaît", dsl: "désolé", rdv: "rendez-vous",
    auj: "aujourd'hui", ajd: "aujourd'hui", aujd: "aujourd'hui", tjr: "toujours", tjrs: "toujours",
    qqn: "quelqu'un", qqun: "quelqu'un", qqch: "quelque chose", qqc: "quelque chose",
    mtn: "maintenant", mnt: "maintenant", jtm: "je t'aime", tlm: "tout le monde", pcq: "parce que",
    pck: "parce que", psk: "parce que", paske: "parce que", càd: "c'est-à-dire",
    tps: "temps", msg: "message", msgs: "messages", pb: "problème", pbs: "problèmes", pbm: "problème",
    koi: "quoi", kwa: "quoi", qd: "quand", keske: "qu'est-ce que", kesk: "qu'est-ce que", ske: "ce que",
    dac: "d'accord", "d'ac": "d'accord", osef: "on s'en fiche",
    chui: "je suis", chuis: "je suis", jsuis: "je suis", "j'suis": "je suis", jvais: "je vais", "j'vais": "je vais",
    jsais: "je sais", "j'sais": "je sais", "j'peux": "je peux", jpeux: "je peux", "j'fais": "je fais",
    "j'te": "je te", "j'me": "je me", "j'le": "je le", "j'la": "je la", "j'les": "je les", "j'crois": "je crois",
    "j'pense": "je pense", "j'veux": "je veux", jveux: "je veux", "j'sors": "je sors", "j'arrive": "j'arrive",
    ptit: "petit", ptite: "petite", ptits: "petits", ptites: "petites",
    "p'tit": "petit", "p'tite": "petite", "p'tits": "petits", "p'tites": "petites",
    ordi: "ordinateur", ordis: "ordinateurs", appart: "appartement", apparts: "appartements",
    resto: "restaurant", restos: "restaurants", aprèm: "après-midi", aprem: "après-midi",
    ciné: "cinéma", taf: "travail", exo: "exercice", exos: "exercices",
    ouais: "oui", ouep: "oui", ouaip: "oui", "a+": "à plus", "@+": "à plus",
    biz: "bisous", bizz: "bisous", fastoche: "facile", vrmt: "vraiment",
    ptn: "putain", ptain: "putain", fdp: "fils de pute", ntm: "nique ta mère", vtff: "va te faire foutre", nrv: "énervé",
    ctb: "c'est trop bien", stv: "si tu veux", mdrr: "lol", mdrrr: "lol", ptdrr: "lol", bdm: "bordel de merde",
    jai: "j'ai", jarrive: "j'arrive", japprends: "j'apprends", jattends: "j'attends", jaime: "j'aime", jadore: "j'adore", cé: "c'est", "y'a": "il y a", "t'as": "tu as", "t'es": "tu es", "t'étais": "tu étais",
    "t'avais": "tu avais", "t'auras": "tu auras", "t'aurais": "tu aurais", "t'vas": "tu vas", "t'sais": "tu sais",
    dispo: "disponible", dispos: "disponibles", déj: "déjeuner",
    "petit déj": "petit-déjeuner", "petit dej": "petit-déjeuner", "pause déj": "pause déjeuner", "pause dej": "pause déjeuner",
    "bon aprem": "bon après-midi", "bon aprèm": "bon après-midi", "bon app": "bon appétit",
    oké: "OK", okai: "OK", vazy: "vas-y", "vas y": "vas-y",
    // Ajouts du 06/11/2026.
    "2m1": "demain", "2main": "demain", dem1: "demain", dmain: "demain", a2m1: "à demain", "@2m1": "à demain",
    jte: "je te", jme: "je me", jle: "je le", jla: "je la", jles: "je les", jcrois: "je crois", jpense: "je pense",
    jfais: "je fais", jsui: "je suis", jss: "je suis", jvx: "je veux", jpe: "je peux", jtd: "je t'adore",
    "j'm'en": "je m'en", jmen: "je m'en", "j'men": "je m'en",
    askip: "apparemment", asquip: "apparemment", rapel: "rappelle", rapl: "rappelle",
    pa: "pas", ke: "que", tro: "trop", bi1: "bien", ri1: "rien", koa: "quoi", jamé: "jamais", cmt: "comment",
    cmb: "combien", vla: "voilà", ui: "oui", nn: "non", ouai: "oui", wai: "oui", dacc: "d'accord", dak: "d'accord",
    "d'acc": "d'accord", tfk: "tu fais quoi", tfq: "tu fais quoi", kestu: "qu'est-ce que tu", keskon: "qu'est-ce qu'on",
    bsx: "bisous", tmtc: "toi-même tu sais", oklm: "tranquille", ct: "c'était", gt: "j'étais", ojd: "aujourd'hui",
    num: "numéro", chépa: "je ne sais pas", "chais pas": "je ne sais pas", cad: "c'est-à-dire", pti: "petit",
    reveillé: "réveillé", reveillée: "réveillée", pr: "pour",
    mrc: "merci", mrci: "merci", bne: "bonne", jcp: "je ne sais pas", frr: "frère", dc: "donc", srx: "sérieux",
    jgère: "je gère", jgere: "je gère", jkiffe: "j'adore", jdois: "je dois", jpars: "je pars", jsors: "je sors",
    jregarde: "je regarde", jtrouve: "je trouve", jcomprends: "je comprends", jattend: "j'attends",
    grv: "grave", vrm: "vraiment", tte: "toute", ttes: "toutes", ac: "avec",
};
// Ces formes en capitales sont des sigles (« PR », « UI », « CT », « Pr Dupont ») : elles restent.
const FR_SKIP_UPPER = new Set(["PR", "Pr", "UI", "CT", "GT", "NN", "PA", "Pa", "NUM", "Num", "KE", "CAD", "Cad", "TPS", "AC", "DC", "TTE"]);

// Argot et verlan → mot courant (« reup » → « père », « keufs » → « flics », « chanmé » → « incroyable »).
const FR_ARGOT = {
    reup: "père", daron: "père", daronne: "mère", darons: "parents", daronnes: "mères", reum: "mère", reuf: "frère",
    reus: "sœur", keuf: "flic", keufs: "flics", meuf: "fille", meufs: "filles", keum: "mec", keums: "mecs",
    vénère: "furieux", vénères: "furieux", vener: "furieux", venere: "furieux", chanmé: "incroyable", chanmée: "incroyable",
    chanmés: "incroyables", teuf: "fête", teufs: "fêtes", chelou: "bizarre", chelous: "bizarres", zarbi: "bizarre",
    teubé: "débile", teubée: "débile", teubés: "débiles", céfran: "français", bouquin: "livre", bouquins: "livres",
    fringues: "vêtements", clope: "cigarette", clopes: "cigarettes", toubib: "médecin", toubibs: "médecins",
    frangin: "frère", frangine: "sœur", frangins: "frères", frangines: "sœurs", bagnole: "voiture", bagnoles: "voitures",
    zonzon: "prison", taule: "prison", piaule: "chambre", gosse: "enfant", gosses: "enfants", môme: "enfant", mômes: "enfants",
    pote: "ami", potes: "amis", bolos: "loser", boloss: "loser", tocard: "loser", tocarde: "loser", tocards: "losers",
    flemmard: "paresseux", flemmarde: "paresseuse", flemmards: "paresseux", pompette: "un peu ivre",
    fric: "argent", pognon: "argent", flouze: "argent", bosser: "travailler",
    barjot: "fou", barjo: "fou", maboul: "fou", zinzin: "fou", fayot: "flatteur", fayote: "flatteuse", fayots: "flatteurs",
    baltringue: "loser", baltringues: "losers", pouffiasse: "pétasse", glandeur: "fainéant", glandeuse: "fainéante",
    dar: "génial", magouille: "manœuvre malhonnête", magouilles: "manœuvres malhonnêtes", bosse: "travaille", bosses: "travailles", bossé: "travaillé", bossent: "travaillent",
    bossait: "travaillait", bossais: "travaillais", bossez: "travaillez", bossons: "travaillons",
};

function frSms(text) {
    const sms = replaceWords(text, FR_SMS, { skipUpper: FR_SKIP_UPPER })
        // « ma meuf » : ma copine (pas « ma fille ») ; « le fric » : l'argent.
        .replace(/(?<![\p{L}])(ma|ta|sa|leur|notre|votre)\s+meuf(?![\p{L}])/giu, "$1 copine")
        .replace(/(?<![\p{L}])(le|du)\s+(?:fric|pognon|flouze)(?![\p{L}])/giu, (m, det) => (det.toLowerCase() === "le" ? keepCase("l'argent", m) : keepCase("de l'argent", m)))
        .replace(/(?<![\p{L}])(de|pas\s+de|plus\s+de|beaucoup\s+de|trop\s+de|plein\s+de|assez\s+de|un\s+max\s+de|des\s+tas\s+de)\s+(?:fric|pognon|flouze|thunes?)(?![\p{L}])/giu, (m, det) => `${det.replace(/de$/i, "")}d'argent`)
        .replace(/(?<![\p{L}])(pas|plus|jamais)\s+(?:une|un)\s+(?:thune|rond|radis|kopeck|balle)(?![\p{L}])/giu, (m, neg) => (/^plus$/i.test(neg) ? keepCase("plus d'argent", m) : `${neg} un centime`))
        .replace(/(?<![\p{L}])(?:la|de\s+la|des)\s+thunes?(?![\p{L}])/giu, (m) => keepCase(/^d/i.test(m) ? "de l'argent" : "l'argent", m));
    return replaceWords(sms, FR_ARGOT)
        // « une bosse », « la bosse » : le nom reste (seul le verbe « bosser » est de l'argot).
        .replace(/(?<![\p{L}])(une|la|ma|sa|ta|des|les|grosse|petite)\s+travaille(s?)(?![\p{L}])/giu, (m, det, s) => `${det} bosse${s}`)
        // « dans » : « ds le train » (pas le « DS » de maths, en capitales, ni « le ds de »).
        .replace(new RegExp(`${S}ds(?=\\s+(?:le|la|les|l['’]|un|une|des|mon|ma|mes|ton|ta|tes|son|sa|ses|ce|cette|ces|notre|votre|leur|\\d+|deux|trois|cinq|dix|quelques)${E})`, "gu"), "dans")
        // « o courant », « o ciné » : au.
        .replace(new RegExp(`${S}o(?=\\s+(?:courant|ciné|cinéma|resto|restaurant|lit|boulot|travail|bureau|parc|téléphone|tel)${E})`, "giu"), (m) => keepCase("au", m))
        // « + tard » : plus tard.
        .replace(/(?<![\p{L}\p{N}])\+\s*(?=tard(?![\p{L}]))/gu, "plus ")
        // « 14,40 € TTC » : toutes taxes comprises (le modèle laisse « TTC »).
        .replace(/(?<=\d[\s  ]?(?:€|euros?)?[\s  ]?)TTC(?![\p{L}])/gu, "toutes taxes comprises")
        .replace(/(?<=\d[\s  ]?(?:€|euros?)?[\s  ]?)HT(?![\p{L}])/gu, "hors taxes")
        // « 3 000 milliards » : « 3 billions » (le modèle s'embrouille dans les milliers de milliards).
        .replace(/(?<![\p{N}.,]|\p{N}[\s  ])(\d{1,3})[\s  ]000[\s  ]+milliards(?![\p{L}])/gu, "$1 billions")
        // « t réveillé ? », « t où ? » : tu es.
        .replace(new RegExp(`${S}t\\s+(?=(?:réveillée?|levée?|couchée?|là|où|ou|sûre?|sur|chaude?|dispo|prête?|occupée?|malade|fatiguée?|sérieuse?|serieuse?|fou|folle|nul|nulle|grave|en\\s+retard|chez|rentrée?|partie?|arrivée?|libre|seule?|contente?|sortie?|dehors|debout|vivante?|morte?|énervée?|fâchée?)${E})`, "giu"), (m) => keepCase("tu es ", m))
        // « la semaine pro » : prochaine.
        .replace(new RegExp(`${S}(semaine|fois|année|session|saison|rentrée|réunion|mois|week-end|weekend)\\s+pro(?=\\s*(?:[,.!?;]|$)|\\s+(?:on|je|j['’]|tu|il|elle|ça|ca|nous|vous)${E})`, "giu"), (m, noun) => `${noun} ${/^(?:mois|week-?end)$/i.test(noun) ? "prochain" : "prochaine"}`)
        // « il y'a » (faute courante) : il y a, sans doubler le « il ».
        .replace(/(?<![\p{L}])il\s+il\s+y\s+a(?![\p{L}])/giu, (m) => keepCase("il y a", m))
        // « cc » de salutation, en tête de message (le « cc » d'un courriel reste).
        .replace(/^(\s*)cc(?=\s*[,!]|\s+(?:toi|vous|tout|ça|ca|cv|les|à|a)\b)/giu, (m, space) => `${space}${keepCase("coucou", m.trim())}`)
        // « c bon », « c pas grave » : c'est.
        .replace(new RegExp(`${S}c(?=\\s+(?:pas|bon|bien|nul|cool|top|super|grave|vrai|faux|sûr|moi|toi|lui|elle|nous|vous|eux|ça|ca|la|le|les|un|une|trop|vraiment|juste|fini|mort|ouf|quoi|qui|quand|comment|pour|parce|normal|génial|dommage|chiant|marrant|possible|réglé|prêt|parti|ok|clair|pareil|chaud|cher|loin|tard|tôt|nickel|mieux|pire|sympa|relou|chelou|bizarre|énorme|incroyable|magnifique|horrible|dur|facile|simple|compliqué)${E})`, "giu"), (m) => keepCase("c'est", m))
        // « g faim », « g pas le temps » : j'ai.
        .replace(new RegExp(`${S}g(?=\\s+(?:faim|soif|froid|chaud|peur|mal|envie|besoin|pas|plus|rien|fini|vu|eu|fait|dit|pris|mis|oublié|reçu|compris|trouvé|perdu|raté|regardé|essayé|acheté|trop|vraiment|déjà|encore|jamais|toujours|hâte)${E})`, "giu"), (m) => keepCase("j'ai", m))
        // « sa va », « sa marche » : ça (« sa » possessif est suivi d'un nom).
        .replace(new RegExp(`${S}sa(?=\\s+(?:(?:va|vas|marche|roule|me|te|nous|vous|fait|dépend|suffit|sert|y|craint|passe|arrive|change|commence|continue|existe)(?![\\p{L}])|[mtn]['’]))`, "giu"), (m) => keepCase("ça", m))
        // « tu fé », « il fé ».
        .replace(new RegExp(`(?<=${S}(?:je|tu)\\s+)fé${E}`, "giu"), "fais")
        .replace(new RegExp(`(?<=${S}(?:il|elle|on|ça|ca)\\s+)fé${E}`, "giu"), "fait")
        // « il fo », « fo que » : faut.
        .replace(new RegExp(`(?<=${S}il\\s+)fo${E}|${S}fo(?=\\s+(?:que|qu['’]|pas|le|la|les|y|en|bien)${E})`, "giu"), "faut")
        // « ya un problème », « ya pas » : il y a.
        .replace(new RegExp(`${S}ya(?=\\s+(?:un|une|des|du|de|d['’]|pas|plus|rien|personne|trop|beaucoup|encore|toujours|jamais|quelqu['’]un|quelque|eu|le|la|les|moyen)${E})`, "giu"), (m) => keepCase("il y a", m))
        // « cv ? », « slt cv » : ça va (le « CV » d'un candidat est en capitales).
        .replace(new RegExp(`${S}cv(?=\\s*(?:\\?|$|,|!|\\.|et\\s+toi|et\\s+vous))`, "gu"), "ça va")
        .replace(new RegExp(`${S}ki(?=\\s+(?:est|a|va|vient|veut|peut|fait|sait|connaît|t['’]|m['’]))`, "giu"), (m) => keepCase("qui", m))
        .replace(new RegExp(`${S}kan(?=\\s+(?:tu|je|j['’]|il|elle|on|nous|vous|ils|elles|est|c['’]est)${E})`, "giu"), (m) => keepCase("quand", m))
        .replace(new RegExp(`${S}tt(?=\\s+(?:le|la|les|de|ça|va|est|ce|seul|seule|à|a)${E})`, "giu"), (m) => keepCase("tout", m))
        .replace(new RegExp(`${S}ns(?=\\s+(?:sommes|avons|allons|pouvons|voulons|devons|faisons|serons|aurons|étions|avions|ne|n['’]|les|le|la|y|en)${E})`, "giu"), (m) => keepCase("nous", m));
}

const ETRE = "suis|es|est|sommes|êtes|sont|étais|était|étions|étiez|étaient|serai|seras|sera|serons|serez|seront|serais|serait|serions|seriez|seraient|être|été|sois|soit|soyons|soyez|soient";
const SENS = "sens|sent|sentons|sentez|sentent|sentais|sentait|sentaient";
// Sujet personne + être (ou se sentir) + adverbes : « je suis », « tu te sens », « j'étais vraiment ».
const PERSON_ETRE = `(?:${S}(?:je|tu|il|elle|on|nous|vous|ils|elles)\\s+(?:ne\\s+|n['’])?(?:${ETRE}|(?:me|te|se|nous|vous)\\s+(?:${SENS}))|${S}j['’](?:étais|étai)|${S}(?:je|tu|il|elle|on|nous|vous|ils|elles)\\s+(?:ne\\s+|n['’])?(?:me|m['’]|te|t['’]|se|s['’]|nous|vous)\\s*(?:${SENS}))`;
const ADVERBS = "(?:\\s+(?:pas|vraiment|trop|complètement|super|hyper|tellement|un\\s+peu|grave|carrément|totalement|déjà|encore|toujours))*";
const DEVICE = "serveur|serveurs|PC|ordinateur|ordinateurs|ordi|portable|téléphone|smartphone|tablette|appli|application|applis|applications|logiciel|logiciels|programme|jeu|jeux|site|navigateur|système|machine|machines|VM|connexion|wifi|wi-fi|réseau|internet|Windows|Linux|Mac|Excel|Word|Outlook|Teams|Chrome|Firefox|imprimante|box|routeur|disque|script|base de données";
const DET = "(?:(?:le|la|les|mon|ma|mes|ton|ta|tes|son|sa|ses|notre|nos|votre|vos|leur|leurs|ce|cet|cette|ces)\\s+|l['’])";
const AVOIR_ETRE = { ai: "suis", as: "es", a: "est", avons: "sommes", avez: "êtes", ont: "sont", avais: "étais", avait: "était", avions: "étions", aviez: "étiez", avaient: "étaient", aurai: "serai", auras: "seras", aura: "sera", aurons: "serons", aurez: "serez", auront: "seront" };
const AVOIR = Object.keys(AVOIR_ETRE).join("|");
const SUBJECT = `(j['’]|(?:tu|il|elle|on|nous|vous|ils|elles|qui)\\s+)`;
// « j'ai le cafard » → « je suis déprimé » : avoir + expression → être + adjectif.
const avoirToEtre = (adjective) => (match, subject, verb) => {
    const etre = AVOIR_ETRE[verb.toLowerCase()];
    const who = /^j/i.test(subject) ? "je " : subject;
    return `${who}${etre} ${adjective}`;
};
const NE_ETRE = { a: "est", as: "es", ont: "sont", avez: "êtes", avait: "était", avaient: "étaient", avons: "sommes", ai: "suis" };
const ETRE_AVOIR = { suis: "ai", es: "as", est: "a", sommes: "avons", êtes: "avez", sont: "ont", étais: "avais", était: "avait", étions: "avions", étiez: "aviez", étaient: "avaient", serai: "aurai", seras: "auras", sera: "aura", serons: "aurons", serez: "aurez", seront: "auront", serais: "aurais", serait: "aurait", être: "avoir", été: "eu" };
// Début de mot, ou juste après « j' » (« j'ai le trac »).
const SJ = "(?:(?<![\\p{L}\\p{N}_'’-])|(?<=(?<![\\p{L}\\p{N}_])j['’]))";
// « (j')ai / a / ont… » et « (j')étais / est… » devant une expression ; le « j' » est capturé à part.
const AVOIR_J = `(?:${S}(j)['’]\\s*|${S})(${AVOIR})`;
const ETRE_J = `(?:${S}(j)['’]\\s*|${S})(${ETRE})`;
// Adverbe facultatif entre le verbe et l'expression (« il a toujours le trac »).
const ADV = "(\\s+(?:toujours|souvent|parfois|encore|déjà|vraiment|carrément|complètement|totalement|un\\s+peu|tellement|trop|grave))?";
// « il a toujours le trac » → « il est toujours très nerveux » (avoir + expression → être + adjectif).
const asEtre = (adjective) => (match, j, verb, adverb) => `${j ? "je " : ""}${AVOIR_ETRE[verb.toLowerCase()] ?? verb}${adverb ?? ""} ${adjective}`;
// « il était dans la lune » → « il avait la tête dans les nuages » (être + expression → avoir + nom).
const asAvoir = (object, { keepAdverb = true } = {}) => (match, j, verb, adverb) => `${j ? "j'" : ""}${ETRE_AVOIR[verb.toLowerCase()] ?? verb}${keepAdverb && /toujours|souvent|parfois|encore|déjà/i.test(adverb ?? "") ? adverb : ""} ${object}`;
// Conjugaison d'après le sujet : forms = [je, tu, il, nous, vous, ils].
const PERSON = { je: 0, j: 0, tu: 1, il: 2, elle: 2, on: 2, nous: 3, vous: 4, ils: 5, elles: 5 };
const bySubject = (subject, forms) => forms[PERSON[String(subject).toLowerCase().replace(/['’]$/, "")] ?? 2];
// Pronom complément avant « a », « ont » : « lui a » → « l'a », « leur a » → « les a ».
const objectPronoun = (who) => ({ lui: "l'", leur: "les " })[who.toLowerCase()] ?? (/['’]$/.test(who) ? who : `${who} `);
const FR_HOURS = { une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8, neuf: 9, dix: 10, onze: 11, douze: 12, treize: 13, quatorze: 14, quinze: 15, seize: 16, "dix-sept": 17, "dix-huit": 18, "dix-neuf": 19, vingt: 20, "vingt-deux": 22, "vingt-trois": 23, midi: 12, minuit: 0 };
const FR_HOUR_WORDS = "midi|minuit|\\d{1,2}|une|deux|trois|quatre|cinq|six|sept|huit|neuf|dix-sept|dix-huit|dix-neuf|dix|onze|douze|treize|quatorze|quinze|seize|vingt-deux|vingt-trois|vingt";
const FR_MINUTES = { "et quart": 15, "et demie": 30, "et demi": 30, "moins le quart": -15, "moins cinq": -5, "moins dix": -10, "moins vingt": -20, "moins vingt-cinq": -25 };
// « six heures moins dix » → « 5:50 », « midi et demi » → « 12:30 ».
function frenchClock(match, h, minutes) {
    const word = h.toLowerCase();
    const base = FR_HOURS[word] ?? Number(word);
    const delta = FR_MINUTES[minutes.toLowerCase().replace(/\s+/g, " ")];
    if (!Number.isFinite(base) || base > 23 || delta === undefined) {
        return match;
    }
    let hourValue = delta < 0 ? base - 1 : base;
    if (hourValue < 0) {
        hourValue = 23;
    }
    if (hourValue === 0 && word !== "minuit") {
        hourValue = 12;
    }
    const minute = delta < 0 ? 60 + delta : delta;
    return `${hourValue}:${String(minute).padStart(2, "0")}`;
}

// Aides du lot 4. Clé de table : minuscules, apostrophe droite, une seule espace.
const norm = (text) => String(text).toLowerCase().replace(/’/g, "'").replace(/\s+/g, " ").trim();
// « (j')ai / a / ont… + expression » → même auxiliaire + paraphrase (« a rendu son tablier » → « a démissionné »).
const withAvoir = (rest) => (m, j, aux) => `${j ? "j'" : ""}${aux} ${rest}`;
// … → « être » + paraphrase (« a un petit vélo dans la tête » → « est un peu fou »).
const toEtre = (rest) => (m, j, aux) => `${j ? "je suis" : AVOIR_ETRE[aux.toLowerCase()] ?? aux} ${rest}`;
// … → passé pronominal (« a pris la mouche » → « s'est fâché »).
const REFLEXIVE_PAST = { ai: "me suis", as: "t'es", a: "s'est", avons: "nous sommes", avez: "vous êtes", ont: "se sont", avait: "s'était", avaient: "s'étaient" };
const toReflexive = (participle) => (m, j, aux) => {
    const verb = j ? "je me suis" : REFLEXIVE_PAST[aux.toLowerCase()];
    return verb ? `${verb} ${participle}` : m;
};
// Verbe conjugué → son équivalent d'après une table (« retourne » → « change »), suivi d'un complément.
const byVerb = (table, suffix = "") => (m, verb) => `${table[norm(verb)] ?? verb}${suffix}`;
// « me suis / t'es / s'est / se sont… » → auxiliaire avoir (« s'est serré la ceinture » → « a réduit… »).
const REFLEXIVE_AVOIR = { "me suis": "ai", "t'es": "as", "s'est": "a", "se sont": "ont", "nous sommes": "avons", "vous êtes": "avez", "on s'est": "on a", "s'était": "avait" };
const INFINITIVE_AHEAD = "[\\p{L}-]+(?:er|ir|re|oir)(?![\\p{L}\\p{N}_-])";

const FR_RULES = compile([
    // --- Lot traduction 4 (14/11/2026) : expressions figées et registre familier, d'après mes propres
    // batteries (environ 700 phrases françaises). Chaque paraphrase a été essayée dans le traducteur
    // avant d'être retenue : le modèle a ses surprises (« paresseux » → « stingy », « de justesse »
    // en fin de phrase → « of accuracy », « à plus » → « to more »).
    [`${S}(mets|mettez|mettons|mettre|met|mettent)\\s+pas\\s+la\\s+charrue\\s+avant\\s+les\\s+b(?:œ|oe)ufs${E}`, "$1 pas la charrette avant le cheval"],
    [`${AVOIR_J}\\s+donné\\s+(?:ma|ta|sa|notre|votre|leur)\\s+langue\\s+au\\s+chat${E}`, withAvoir("abandonné")],
    [`${AVOIR_J}${ADV}\\s+un\\s+(?:sacré\\s+|gros\\s+)?poil\\s+dans\\s+la\\s+main${E}`, (m, j, aux, adv) => `${j ? "je suis" : AVOIR_ETRE[aux.toLowerCase()] ?? aux}${adv ?? ""} très fainéant`],
    [`${S}(retourné|retourner|retourne|retournes|retournent|retournait|retournaient|retournera)\\s+(?:sa|ma|ta|leur|notre|votre)\\s+veste${E}(?!\\s+(?:pour|sur|à\\s+l['’]envers))`, byVerb({ retourné: "changé", retourner: "changer", retourne: "change", retournes: "changes", retournent: "changent", retournait: "changeait", retournaient: "changeaient", retournera: "changera" }, " de camp")],
    [`${AVOIR_J}\\s+pris\\s+la\\s+mouche${E}`, toReflexive("fâché")],
    [`${S}(?:ça|ca|cela)\\s+ne\\s+court\\s+pas\\s+les\\s+rues${E}`, "c'est rare"],
    [`${S}ne\\s+(court|courent)\\s+pas\\s+les\\s+rues${E}`, (m, v) => (/ent$/i.test(v) ? "sont rares" : "est rare")],
    [`${S}(m['’]|t['’]|lui\\s+|nous\\s+|vous\\s+|leur\\s+)(a|as|ai|ont|avez|avons|avait|avaient)\\s+mis\\s+des\\s+bâtons\\s+dans\\s+les\\s+roues${E}`, "$1$2 fait obstacle"],
    [`${S}(me|te|lui|nous|vous|leur)\\s+(met|mets|mettent|mettait|mettaient|mettre)\\s+des\\s+bâtons\\s+dans\\s+les\\s+roues${E}`, (m, who, v) => `${who} ${({ met: "fait", mets: "fais", mettent: "font", mettait: "faisait", mettaient: "faisaient", mettre: "faire" })[v.toLowerCase()]} obstacle`],
    [`${S}(mettre|met|mettent|mis)\\s+des\\s+bâtons\\s+dans\\s+les\\s+roues${E}`, byVerb({ mettre: "faire", met: "fait", mettent: "font", mis: "fait" }, " obstacle")],
    [`${S}(me|te|se)\\s+(mets|met|mettent)\\s+(toujours|encore|souvent|vraiment)\\s+le\\s+doigt\\s+dans\\s+l['’](?:œ|oe)il(?:\\s+jusqu['’]au\\s+coude)?${E}`, (m, who, v, adv) => `${who} ${/ent$/i.test(v) ? "trompent" : /^te$/i.test(who) ? "trompes" : "trompe"} ${adv}`],
    [`${S}(me\\s+suis|t['’]es|s['’]est|se\\s+sont|nous\\s+sommes|vous\\s+êtes|s['’]était)\\s+(?:complètement\\s+|vraiment\\s+|bien\\s+)?mise?s?\\s+le\\s+doigt\\s+dans\\s+l['’](?:œ|oe)il(?:\\s+jusqu['’]au\\s+coude)?${E}`, "$1 complètement trompé"],
    [`${S}une\\s+mémoire\\s+d['’]éléphant${E}`, "une excellente mémoire"],
    [`${S}une\\s+mémoire\\s+de\\s+poisson\\s+rouge${E}`, "une très mauvaise mémoire"],
    [`${AVOIR_J}\\s+(?:bien\\s+)?tiré\\s+(?:son|mon|ton|notre|votre|leur)\\s+épingle\\s+du\\s+jeu${E}`, (m, j, aux) => (j ? "je m'en suis bien sorti" : ({ a: "s'en est bien sorti", as: "t'en es bien sorti", ont: "s'en sont bien sortis", avons: "nous en sommes bien sortis", avez: "vous en êtes bien sortis", avait: "s'en était bien sorti" })[aux.toLowerCase()] ?? m)],
    [`${S}(?:tire|tires|tirent|tirer)\\s+(?:bien\\s+)?(son|mon|ton|leur)\\s+épingle\\s+du\\s+jeu${E}`, (m, pos) => (/^tirer/i.test(m) ? "s'en sortir bien" : ({ son: "s'en sort bien", mon: "m'en sors bien", ton: "t'en sors bien", leur: "s'en sortent bien" })[pos.toLowerCase()])],
    [`${S}une\\s+(?:tout\\s+)?autre\\s+paire\\s+de\\s+manches${E}`, "une tout autre histoire"],
    [`${S}(bu|boire|bois|boit|boivent|buvait)\\s+la\\s+tasse${E}(?!\\s+d[e'’])`, byVerb({ bu: "avalé", boire: "avaler", bois: "avale", boit: "avale", boivent: "avalent", buvait: "avalait" }, " de l'eau")],
    [`${S}(perdu|perdre|perd|perds|perdent|perdait)\\s+les\\s+pédales${E}`, "$1 le contrôle"],
    [`${AVOIR_J}${ADV}\\s+le\\s+pied\\s+marin${E}`, (m, j, aux) => (j ? "je ne suis jamais malade en bateau" : (() => { const be = AVOIR_ETRE[aux.toLowerCase()] ?? "est"; return `${/^[eéê]/i.test(be) ? "n'" : "ne "}${be} jamais malade en bateau`; })())],
    [`${AVOIR_J}\\s+pris\\s+un\\s+(?:sacré\\s+|sérieux\\s+|gros\\s+|petit\\s+)?coup\\s+de\\s+vieux${E}`, withAvoir("beaucoup vieilli")],
    [`${S}(l['’]ai|l['’]a|l['’]as|l['’]ont|l['’]avons|l['’]avez|les\\s+ai|les\\s+a|les\\s+ont)\\s+(?:payée?s?|achetée?s?|eue?s?)\\s+(?:pour\\s+)?une\\s+bouchée\\s+de\\s+pain${E}`, "$1 eu pour presque rien"],
    [`${S}(?:pour\\s+)?une\\s+bouchée\\s+de\\s+pain${E}`, "pour presque rien"],
    [`${S}(?:ça|ca|cela)\\s+ne\\s+(me|nous)\\s+dit\\s+rien\\s+qui\\s+vaille${E}`, (m, who) => (/^me$/i.test(who) ? "j'ai un mauvais pressentiment" : "nous avons un mauvais pressentiment")],
    [`${S}il\\s+(tombe|tombait|tombera|va\\s+tomber|est\\s+tombé)\\s+des\\s+(?:cordes|hallebardes|trombes(?:\\s+d['’]eau)?)${E}`, (m, v) => `il ${({ tombe: "pleut", tombait: "pleuvait", tombera: "pleuvra", "va tomber": "va pleuvoir", "est tombé": "a plu" })[norm(v)]} très fort`],
    [`${S}(me\\s+suis|t['’]es|s['’]est|se\\s+sont|nous\\s+sommes|vous\\s+êtes)\\s+serrée?s?\\s+la\\s+ceinture${E}`, (m, v) => `${REFLEXIVE_AVOIR[norm(v)]} réduit les dépenses`],
    [`${S}(?:se|me|te|nous|vous)\\s+serrer\\s+la\\s+ceinture${E}`, "réduire les dépenses"],
    [`${S}(faire|fait|faite|faits)\\s+taper\\s+sur\\s+les\\s+doigts${E}`, "$1 réprimander"],
    [`${AVOIR_J}\\s+passé\\s+l['’]éponge\\s+sur${E}`, withAvoir("oublié")],
    [`${AVOIR_J}\\s+passé\\s+l['’]éponge${E}`, withAvoir("pardonné")],
    [`${S}(passer|passe|passons|passez)\\s+l['’]éponge(\\s+sur)?${E}`, (m, v, sur) => (sur ? { passer: "oublier", passe: "oublie", passons: "oublions", passez: "oubliez" } : { passer: "pardonner", passe: "pardonne", passons: "pardonnons", passez: "pardonnez" })[v.toLowerCase()]],
    [`${S}(monté|monter|monte|montent|montait)\\s+((?:[\\p{L}'’-]+\\s+){1,4}?)en\\s+épingle${E}`, (m, v, what) => `${({ monté: "exagéré", monter: "exagérer", monte: "exagère", montent: "exagèrent", montait: "exagérait" })[v.toLowerCase()]} ${what.trim()}`],
    [`${AVOIR_J}\\s+broyé\\s+du\\s+noir${E}`, withAvoir("déprimé")],
    [`${S}(je|tu|il|elle|on|nous|vous|ils|elles)\\s+(?:broie|broies|broyons|broyez|broient)\\s+du\\s+noir${E}`, (m, who) => `${who} ${bySubject(who, ["suis déprimé", "es déprimé", "est déprimé", "sommes déprimés", "êtes déprimés", "sont déprimés"]).replace(/déprimé/, /^elles?$/i.test(who) ? "déprimée" : "déprimé")}`],
    [`${AVOIR_J}\\s+eu\\s+(?:un|le)\\s+coup\\s+de\\s+foudre\\s+pour\\s+(elle|lui|eux|elles|toi|moi|vous)${E}`, (m, j, aux, who) => `${j ? "je suis" : AVOIR_ETRE[aux.toLowerCase()] ?? aux} tombé amoureux ${/^e/i.test(who) ? "d'" : "de "}${who} au premier regard`],
    [`(?<=${S}(?:fais|fait|font|faisait|faisais|faisaient|faire|faisons|faisant)\\s+)les\\s+cent\\s+pas${E}`, "des allers-retours"],
    [`${AVOIR_J}\\s+mis\\s+(?:ma|sa|ta|notre|votre|leur)\\s+main\\s+(?:au\\s+feu|à\\s+couper)(?=\\s+qu)`, (m, j, aux) => `${j ? "j'étais" : ({ a: "était", as: "étais", ont: "étaient", avons: "étions", avez: "étiez" })[aux.toLowerCase()] ?? AVOIR_ETRE[aux.toLowerCase()] ?? aux} absolument certain`],
    [`${S}(j['’]aurais|aurais|aurait|auraient|aurions)\\s+mis\\s+(?:ma|sa|ta|notre|leur)\\s+main\\s+(?:au\\s+feu|à\\s+couper)(?=\\s+qu)`, (m, v) => `${({ "j'aurais": "j'étais", aurais: "étais", aurait: "était", auraient: "étaient", aurions: "étions" })[norm(v)]} absolument certain`],
    [`${AVOIR_J}\\s+pris\\s+(?:ses|mes|tes|nos|vos|leurs)\\s+cliques\\s+et\\s+(?:ses|mes|tes|nos|vos|leurs)\\s+claques${E}`, (m, j, aux) => (j ? "j'ai fait mes valises et je suis parti" : ({ a: "a fait ses valises et est parti", as: "as fait tes valises et es parti", ont: "ont fait leurs valises et sont partis", avons: "avons fait nos valises et sommes partis", avait: "avait fait ses valises et était parti" })[aux.toLowerCase()] ?? m)],
    [`${ETRE_J}\\s+dans\\s+de\\s+beaux\\s+draps${E}`, asAvoir("de gros ennuis")],
    [`${S}dans\\s+de\\s+beaux\\s+draps${E}`, "dans une situation très difficile"],
    [`${S}(serai|seras|sera|serons|serez|seront|suis|es|est|reste|resterai|restera)\\s+muet(?:te)?s?\\s+comme\\s+une\\s+(?:tombe|carpe)${E}`, (m, v) => `${({ serai: "ne dirai", resterai: "ne dirai", seras: "ne diras", sera: "ne dira", restera: "ne dira", serons: "ne dirons", serez: "ne direz", seront: "ne diront", suis: "ne dis", es: "ne dis", est: "ne dit", reste: "ne dit" })[v.toLowerCase()]} rien à personne`],
    [`${S}(mène|mènes|mènent|menait|menaient|mener)\\s+((?:[\\p{L}'’-]+\\s+){1,4}?)par\\s+le\\s+bout\\s+du\\s+nez${E}`, (m, v, what) => `${({ mène: "contrôle", mènes: "contrôles", mènent: "contrôlent", menait: "contrôlait", menaient: "contrôlaient", mener: "contrôler" })[v.toLowerCase()]} complètement ${what.trim()}`],
    [`${S}(le|la|les|me|te|nous|vous)\\s+(mène|mènes|mènent|menait|menaient|mener)\\s+par\\s+le\\s+bout\\s+du\\s+nez${E}`, (m, who, v) => `${who} ${({ mène: "contrôle", mènes: "contrôles", mènent: "contrôlent", menait: "contrôlait", menaient: "contrôlaient", mener: "contrôler" })[v.toLowerCase()]} complètement`],
    [`(?<=${S}(?:mis|mise|mettre|met|mets|mettent|mettons|mettez|reste|resté|restée|restent)\\s+(?:[\\p{L}'’-]+\\s+){0,4})en\\s+veilleuse${E}`, "en attente"],
    [`${S}haut\\s+la\\s+main${E}`, "très facilement"],
    [`${S}atout(s?)\\s+dans\\s+(sa|ma|ta|leur|notre|votre|la)\\s+manche${E}`, "as dans $2 manche"],
    [`${S}(joué|jouer|joue|joues|jouons|jouez|jouent|jouait)\\s+cartes\\s+sur\\s+table${E}`, byVerb({ joué: "mis", jouer: "mettre", joue: "met", joues: "mets", jouons: "mettons", jouez: "mettez", jouent: "mettent", jouait: "mettait" }, " cartes sur table")],
    [`${AVOIR_J}\\s+(?:trop|grave|vraiment|tellement|carrément|une\\s+grosse)\\s+la\\s+flemme\\s+d(?:e\\s+|['’])`, toEtre("trop fainéant pour ")],
    [`${S}j['’]ai\\s+(?:trop|grave|vraiment|tellement|carrément)\\s+la\\s+flemme${E}`, "je n'ai envie de rien faire"],
    [`${S}(m['’]|t['’]|nous\\s+|vous\\s+)(a|as|ont|avez)\\s+(encore\\s+|vraiment\\s+|trop\\s+|bien\\s+)?(?:saoulée?s?|soûlée?s?|soulée?s?|gavée?s?)(?=\\s+avec${E}|\\s*[.,!?]|\\s*$)`, (m, who, aux, adv) => `${who}${aux} ${adv ?? ""}agacé`],
    [`${S}(c['’]est|ça\\s+va\\s+être|c['’]était|ça\\s+risque\\s+d['’]être)\\s+(trop\\s+|vraiment\\s+|super\\s+)?chaud\\s+(?=(?:de\\s+|d['’]|pour\\s+)${INFINITIVE_AHEAD})`, (m, be, adv) => `${be} ${adv ?? ""}difficile `],
    [`(?<=${S}(?:${DEVICE})\\s+(?:a|ont|avait)\\s+(?:encore\\s+|de\\s+nouveau\\s+)?)planté${E}`, "crashé"],
    [`${S}(me\\s+suis|t['’]es|s['’]est|se\\s+sont)\\s+plantée?s?\\s+(?:à|dans|pour)\\s+(mon|ton|son|leur|mes|ses|un|une|l['’]|le|la|les)\\s*(examens?|exam|partiels?|concours|bac|permis|contrôle|oral|entretien|interro|test|épreuve)${E}`, (m, v, det, what) => `${REFLEXIVE_AVOIR[norm(v)]} échoué ${({ le: "au ", les: "aux ", "l'": "à l'" })[norm(det)] ?? `à ${det} `}${what}`],
    [`${S}(me|te|se)\\s+la\\s+(pète|pètes|pètent|péter|pétait)${E}`, (m, who, v) => `${who} ${({ pète: "vante", pètes: "vantes", pètent: "vantent", péter: "vanter", pétait: "vantait" })[v.toLowerCase()]}`],
    [`${S}(ce|un|le|du|quel|sale)\\s+temps\\s+(?:pourri|de\\s+merde|dégueulasse|pourave)${E}`, "$1 mauvais temps"],
    [`${S}(est|était|sont|étaient|c['’]est|c['’]était)\\s+une\\s+(?:vraie\\s+|véritable\\s+|pure\\s+)?tuerie${E}`, "$1 incroyable", (src) => !/attentat|\bmorts?\b|victime|police|tireur|massacre|guerre|\barmé|fusillade/i.test(src)],
    [`${S}(me\\s+suis|t['’]es|s['’]est|se\\s+sont)\\s+tapée?s?\\s+((?:tout\\s+le|toute\\s+la|tous\\s+les|toutes\\s+les|le|la|les)\\s+(?:ménage|vaisselle|boulot|travail|rangement|courses|corvées?|paperasse|trajet|route|repassage|lessive|cuisine|nettoyage|sale\\s+boulot|déménagement))${E}`, (m, v, what) => `${REFLEXIVE_AVOIR[norm(v)]} dû faire ${what}`],
    [`${S}(me\\s+suis|t['’]es|s['’]est|se\\s+sont)\\s+tapée?s?\\s+(un|des)\\s+(fou\\s+rire|fous\\s+rires)${E}`, (m, v, det, what) => `${REFLEXIVE_AVOIR[norm(v)]} eu ${det} ${what}`],
    [`${S}(es|est|suis|êtes|sont|c['’]est)\\s+((?:trop|complètement|vraiment|un\\s+peu|grave)\\s+)?ouf(s?)(?=\\s+(?:de\\s|d['’]|ou\\s+quoi)|\\s*[,.!?]|\\s*$)`, (m, be, adv, s) => `${be} ${adv ?? ""}fou${s}`],
    [`(${SJ}(?:${AVOIR})\\s+(?:vraiment\\s+|trop\\s+|encore\\s+)?)la\\s+poisse${E}`, "$1de la malchance"],
    [`${S}quelle\\s+poisse${E}`, "quelle malchance"],
    [`${S}(porte|portes|portent|porter|porté|portait)\\s+la\\s+poisse${E}`, "$1 malheur"],
    [`${AVOIR_J}\\s+(?:trop\\s+|grave\\s+|vraiment\\s+|tellement\\s+)?le\\s+seum${E}`, toEtre("vraiment déçu")],
    [`${S}(je|j['’]y|tu|il|elle|on)\\s+(?:ne\\s+)?(?:capte|captes|pige|piges)\\s+rien${E}`, (m, who) => ({ je: "je ne comprends rien", "j'y": "je n'y comprends rien", tu: "tu ne comprends rien" })[norm(who)] ?? `${who} ne comprend rien`],
    [`${S}(m['’]|t['’]|lui\\s+|nous\\s+|vous\\s+|leur\\s+)(a|as|ai|ont|avez)\\s+(?:tapé|taxé)\\s+(\\d+|un|deux|trois|quatre|cinq|six|sept|huit|neuf|dix|vingt|trente|cinquante|cent|mille|quelques)\\s+(?:balles|euros)${E}`, "$1$2 emprunté $3 euros"],
    [`(?<=[,;]\\s*)à\\s+plus(?=\\s*[.!]|\\s*$)`, "à bientôt"],
    [`${S}(raconté|raconte|racontes|racontent|raconter|racontait|racontez)\\s+(des|que\\s+des)\\s+conneries${E}`, (m, v, det) => `${({ raconté: "dit", raconte: "dit", racontes: "dis", racontent: "disent", raconter: "dire", racontait: "disait", racontez: "dites" })[v.toLowerCase()]} ${det} conneries`],
    [`${S}(est|c['’]est|était)\\s+une\\s+(?:vraie\\s+|véritable\\s+)?poubelle${E}`, "$1 une vraie épave", /voiture|bagnole|caisse|\bauto\b|camion|moto|scooter|vélo|bécane/i],
    [`${AVOIR_J}\\s+avalé\\s+des\\s+couleuvres${E}`, withAvoir("tout supporté sans rien dire")],
    [`${S}(avaler|avale|avalent|avalait)\\s+des\\s+couleuvres${E}`, byVerb({ avaler: "tout supporter", avale: "supporte tout", avalent: "supportent tout", avalait: "supportait tout" }, " sans rien dire")],
    [`${S}(tiré|tirer|tire|tirons|tirez|tirent)\\s+((?:[\\p{L}'’-]+\\s+){1,4}?)au\\s+clair${E}`, (m, v, what) => `${({ tiré: "clarifié", tirer: "clarifier", tire: "clarifie", tirons: "clarifions", tirez: "clarifiez", tirent: "clarifient" })[v.toLowerCase()]} ${what.trim()}`],
    [`${AVOIR_J}\\s+pris\\s+la\\s+grosse\\s+tête${E}`, withAvoir("la grosse tête")],
    [`(?<=${S}(?:mis|mettre|met|mets|mettent|mettons|mettez|mettait)\\s+)les\\s+points\\s+sur\\s+les\\s+i${E}`, "les choses au clair"],
    [`${AVOIR_J}\\s+fait\\s+contre\\s+mauvaise\\s+fortune\\s+bon\\s+c(?:œ|oe)ur${E}`, withAvoir("accepté la situation avec le sourire")],
    [`${S}(faire|fais|fait|faisons|faites|font)\\s+contre\\s+mauvaise\\s+fortune\\s+bon\\s+c(?:œ|oe)ur${E}`, byVerb({ faire: "accepter", fais: "accepte", fait: "accepte", faisons: "acceptons", faites: "acceptez", font: "acceptent" }, " la situation avec le sourire")],
    [`${S}le\\s+pot\\s+aux\\s+roses${E}`, "la vérité"],
    [`${AVOIR_J}\\s+rendu\\s+(?:son|mon|ton|leur|notre|votre)\\s+tablier${E}`, withAvoir("démissionné")],
    [`${S}(rendre|rend|rends|rendent)\\s+(?:son|mon|ton|leur)\\s+tablier${E}`, byVerb({ rendre: "démissionner", rend: "démissionne", rends: "démissionne", rendent: "démissionnent" })],
    // « de justesse » en fin de phrase devient « of accuracy » ; devant le complément, « narrowly ».
    [`${S}(évité|raté|manqué|loupé)\\s+((?:le|la|les|un|une|mon|ton|son|ma|ta|sa|notre|votre|leur|ce|cette)\\s+[\\p{L}-]+|l['’][\\p{L}-]+)\\s+de\\s+(?:justesse|peu)${E}`, "$1 de justesse $2"],
    [`${S}pris\\s+(mon|ton|son|notre|votre|leur)\\s+courage\\s+à\\s+deux\\s+mains${E}`, "rassemblé $1 courage"],
    [`${S}(prendre|prends|prend|prenez|prenons|prennent)\\s+(mon|ton|son|notre|votre|leur)\\s+courage\\s+à\\s+deux\\s+mains${E}`, (m, v, pos) => `${({ prendre: "rassembler", prends: "rassemble", prend: "rassemble", prenez: "rassemblez", prenons: "rassemblons", prennent: "rassemblent" })[v.toLowerCase()]} ${pos} courage`],
    [`${AVOIR_J}\\s+(toujours\\s+)?fait\\s+bande\\s+à\\s+part${E}`, (m, j, aux, adv) => `${j ? "je suis" : AVOIR_ETRE[aux.toLowerCase()] ?? aux} ${adv ?? ""}resté à l'écart`],
    [`${S}(fait|fais|font|faire|faisait)\\s+bande\\s+à\\s+part${E}`, byVerb({ fait: "reste", fais: "reste", font: "restent", faire: "rester", faisait: "restait" }, " à l'écart")],
    [`${AVOIR_J}\\s+mis\\s+du\\s+beurre\\s+dans\\s+les\\s+épinards${E}`, withAvoir("gagné un peu plus d'argent")],
    [`${S}(mettre|met|mettent|mettra|mettrait)\\s+du\\s+beurre\\s+dans\\s+les\\s+épinards${E}`, byVerb({ mettre: "gagner", met: "rapporte", mettent: "rapportent", mettra: "rapportera", mettrait: "rapporterait" }, " un peu plus d'argent")],
    [`${S}(?:logée?s?\\s+)?à\\s+la\\s+même\\s+enseigne${E}`, "dans la même situation"],
    [`${AVOIR_J}\\s+(?:tapé|mis|visé)\\s+(?:en\\s+plein\\s+)?dans\\s+le\\s+mille${E}`, withAvoir("eu tout à fait raison")],
    [`${S}(m['’]en\\s+suis|t['’]en\\s+es|s['’]en\\s+est|s['’]en\\s+sont|nous\\s+en\\s+sommes|vous\\s+en\\s+êtes)\\s+mordue?s?\\s+les\\s+doigts${E}`, (m, v) => `${({ "m'en suis": "l'ai", "t'en es": "l'as", "s'en est": "l'a", "s'en sont": "l'ont", "nous en sommes": "l'avons", "vous en êtes": "l'avez" })[norm(v)]} amèrement regretté`],
    [`${S}(?:m['’]|t['’]|s['’]|nous\\s+|vous\\s+)en\\s+mordre\\s+les\\s+doigts${E}`, "le regretter amèrement"],
    [`(?<=${S}(?:mis|mise|mettre|met|mets|mettent|mettons)\\s+(?:sa|ma|ta|notre|votre|leur|ses|mes|tes|la|le|les|cette|ce)\\s+(?:carrière|vie|études|projets?|activité|travail|relation|couple|passion|rêves?)\\s+(?:[\\p{L}-]+\\s+)?)entre\\s+parenthèses${E}`, "en pause"],
    [`${S}(montré|montrer|montre|montres|montrent|montrez)\\s+patte\\s+blanche${E}`, byVerb({ montré: "prouvé", montrer: "prouver", montre: "prouve", montres: "prouves", montrent: "prouvent", montrez: "prouvez" }, " son identité")],
    [`${S}(repris|reprendre|reprend|reprends|reprennent|reprenait)\\s+du\\s+poil\\s+de\\s+la\\s+bête${E}`, "$1 des forces"],
    [`${AVOIR_J}\\s+un\\s+petit\\s+vélo\\s+dans\\s+la\\s+tête${E}`, toEtre("un peu fou")],
    [`${S}(suis|es|est|sommes|êtes|sont|étais|était)\\s+tombée?s?\\s+de\\s+haut(?=\\s*[,.!?;]|\\s+(?:quand|en\\s+apprenant|en\\s+voyant|en\\s+découvrant|lorsqu|après|avec)|\\s*$)`, (m, v) => `${ETRE_AVOIR[v.toLowerCase()]} été amèrement déçu`, (src) => !/échelle|toit|arbre|mètres|étage|falaise|bless|fractur|chute|escalad|\bmur\b|balcon/i.test(src)],
    [`${AVOIR_J}\\s+pris\\s+(?:son|mon|ton|notre|votre|leur)\\s+mal\\s+en\\s+patience${E}`, withAvoir("attendu patiemment")],
    [`${S}(prendre|prends|prend|prenez|prenons|prennent)\\s+(?:son|mon|ton|notre|votre|leur)\\s+mal\\s+en\\s+patience${E}`, byVerb({ prendre: "attendre", prends: "attends", prend: "attend", prenez: "attendez", prenons: "attendons", prennent: "attendent" }, " patiemment")],
    [`${S}(bu|buvait|buvais|buvaient|boit|boivent|bois|boire)\\s+(?:ses|mes|tes|leurs|nos|vos)\\s+paroles${E}`, byVerb({ bu: "écouté", buvait: "écoutait", buvais: "écoutais", buvaient: "écoutaient", boit: "écoute", boivent: "écoutent", bois: "écoute", boire: "écouter" }, " chaque mot avec admiration")],
    [`${S}(rendre|rend|rends|rendent|rendu|rendait|devenir|deviens|devient|devenu|devenue)\\s+chèvre${E}`, "$1 fou"],
    [`${S}(?:un\\s+)?(?:sale|mauvais)\\s+quart\\s+d['’]heure${E}`, "un très mauvais moment"],
    [`${AVOIR_J}\\s+ri\\s+aux\\s+éclats${E}`, withAvoir("éclaté de rire")],
    [`${S}(rire|rit|ris|rient|riait|riaient|riant)\\s+aux\\s+éclats${E}`, "$1 très fort"],
    [`${AVOIR_J}${ADV}\\s+les\\s+nerfs\\s+(?:à\\s+vif|à\\s+fleur\\s+de\\s+peau|en\\s+pelote|en\\s+boule)${E}`, (m, j, aux, adv) => `${j ? "je suis" : AVOIR_ETRE[aux.toLowerCase()] ?? aux}${adv ?? ""} à cran`],
    [`${S}(j['’]ai|on\\s+a|nous\\s+avons|tu\\s+as|il\\s+a|elle\\s+a|ils\\s+ont|vous\\s+avez)\\s+eu\\s+chaud(?=\\s*[,.!;]|\\s*$)`, "$1 eu très peur", /juste\s+à\s+temps|de\s+justesse|failli|frein|évité|esquiv|\bouf\b|à\s+un\s+cheveu|s['’]en\s+est\s+fallu|rattrap|in\s+extremis|accident|percut|renvers/i],
    [`${AVOIR_J}\\s+levé\\s+le\\s+pied${E}(?!\\s+(?:de\\s|du\\s|droit|gauche))`, withAvoir("ralenti le rythme")],
    [`${S}(lever|lève|lèves|levons|levez|lèvent)\\s+le\\s+pied${E}(?!\\s+(?:de\\s|du\\s|droit|gauche))`, byVerb({ lever: "ralentir", lève: "ralentis", lèves: "ralentis", levons: "ralentissons", levez: "ralentissez", lèvent: "ralentissent" }, " le rythme")],
    [`${AVOIR_J}\\s+fait\\s+le\\s+pont${E}(?!\\s+entre)`, withAvoir("pris un long week-end")],
    [`${S}(faire|fais|fait|faisons|faites|font|ferai|fera|ferons)\\s+le\\s+pont(?=\\s*[,.!?]|\\s+(?:la\\s+semaine|ce\\s+week|vendredi|lundi|jeudi|demain|pour\\s+l|de\\s+l['’]Ascension|du\\s+\\d|en\\s+mai|cette)|\\s*$)`, byVerb({ faire: "prendre", fais: "prends", fait: "prend", faisons: "prenons", faites: "prenez", font: "prennent", ferai: "prendrai", fera: "prendra", ferons: "prendrons" }, " un long week-end")],
    [`(${SJ}(?:ai|as|a|avons|avez|ont|aurai|auras|aura|aurons|aurez|auront)|${S}il\\s+y\\s+a|${S}y\\s+a)\\s+du\\s+nouveau(?=\\s*[,.!?;:]|\\s+(?:sur|concernant|à\\s+propos|pour|dans|au\\s+sujet)${E}|\\s*$)`, "$1 de nouvelles informations"],
    [`${S}je\\s+fais\\s+suite\\s+à${E}`, "je vous écris au sujet de"],
    [`${S}je\\s+vous\\s+(?:en\\s+)?souhaite\\s+(?:une\\s+)?bonne\\s+réception\\s+de${E}`, "j'espère que vous recevrez bien"],
    [`(?<=${SJ}(?:${AVOIR})\\s+)une\\s+(?:très\\s+)?(?:bonne|belle|excellente)\\s+situation(?=\\s+(?:dans|chez|à|au|en|comme)${E}|\\s*[,.!?]|\\s*$)`, "un bon emploi"],
    [`${S}tu\\s+m['’]étonnes\\s+qu(e\\s+|['’])`, "pas étonnant qu$1"],
    [`${S}tu\\s+m['’]étonnes(?=\\s*[!.]|\\s*$)`, "évidemment"],
    [`${S}(?:ça|ca|cela)\\s+ne\\s+(me|nous|te)\\s+dit\\s+(?:trop\\s+)?rien\\s+d(e\\s+|['’])(?=${INFINITIVE_AHEAD})`, (m, who, de) => `${({ me: "je n'ai", nous: "nous n'avons", te: "tu n'as" })[who.toLowerCase()]} pas envie d${de}`],
    [`${S}j['’]y\\s+suis\\s+pour\\s+rien${E}`, "je n'y suis pour rien"],
    [`(?<=${S}(?:il|elle|on|tu|ils|elles|vous|nous)\\s+)y\\s+(est|es|sont|êtes|sommes|était)\\s+pour\\s+rien${E}`, "n'y $1 pour rien"],
    [`${S}je\\s+(?:ne\\s+)?m['’]en\\s+sors\\s+(?:pas|plus)\\s+avec${E}`, "j'ai du mal avec"],
    [`${S}(il|elle|on)\\s+(?:ne\\s+)?s['’]en\\s+sort\\s+(?:pas|plus)\\s+avec${E}`, "$1 a du mal avec"],
    [`${S}je\\s+(?:ne\\s+)?m['’]en\\s+sors\\s+(pas|plus)(?=\\s*[,.!?]|\\s*$)`, "je n'y arrive $1"],
    [`${S}(j['’]ai|tu\\s+as|il\\s+a|elle\\s+a|on\\s+a|ils\\s+ont|elles\\s+ont|nous\\s+avons|vous\\s+avez)\\s+beau\\s+(essayer|chercher)\\s*,\\s*`, (m, who, verb) => {
        const subject = /^j/i.test(who) ? "je" : norm(who).split(" ")[0];
        const person = PERSON[subject] ?? 2;
        return /^essayer$/i.test(verb)
            ? `${subject === "je" ? "j'" : `${subject} `}${["essaie", "essaies", "essaie", "essayons", "essayez", "essaient"][person]}, mais `
            : `${subject} ${["cherche", "cherches", "cherche", "cherchons", "cherchez", "cherchent"][person]} partout, mais `;
    }],
    [`${S}(suis|es|est|sommes|êtes|sont|serai|sera|serons|seront|étais|était)\\s+(actuellement\\s+)?en\\s+déplacement(?:\\s+professionnel)?${E}`, (m, be, adv) => `${be} ${adv ?? ""}en voyage d'affaires`],
    [`${S}(?:un|le|ce)\\s+(?:petit\\s+|gros\\s+|sacré\\s+)?coup\\s+de\\s+(?:mou|bambou|pompe)${E}`, "une baisse d'énergie"],
    [`${AVOIR_J}\\s+pris\\s+(?:très\\s+)?cher(?=\\s*[,.!?]|\\s+(?:au|à|pour|lors|devant|hier)${E}|\\s*$)`, withAvoir("été lourdement puni")],
    [`${S}(suis|es|est|sommes|êtes|sont)\\s+calée?s?(?=\\s*[,.!?]|\\s*$)`, "$1 rassasié", /mang|repas|dessert|\bplats?\b|faim|bouff|dîn|déjeun|assiette|resto|gâteau|fromage/i],
    [`${S}(?:un|son|quel)\\s+sacré\\s+caractère${E}`, "une forte personnalité"],
    [`${S}(fait|faire|fais|faites|font|ferai)\\s+une\\s+(grosse\\s+|petite\\s+|belle\\s+|énorme\\s+)?boulette${E}(?!\\s+d[e'’])`, (m, v, adj) => `${v} une ${adj ?? ""}gaffe`],
    [`${S}(je\\s+suis|on\\s+est|tu\\s+es|nous\\s+sommes|vous\\s+êtes|j['’]étais)\\s+(complètement\\s+|totalement\\s+)?à\\s+sec${E}`, (m, be, adv) => `${be} ${adv ?? ""}fauché`],
    [`${S}(?:ce\\s+n['’]est|c['’]est)\\s+pas\\s+(?:trop\\s+|vraiment\\s+)?la\\s+joie${E}`, "ce n'est pas très joyeux"],
    [`${S}(?:ce\\s+n['’]était|c['’]était)\\s+pas\\s+(?:trop\\s+|vraiment\\s+)?la\\s+joie${E}`, "ce n'était pas très joyeux"],
    [`${S}(me\\s+suis|t['’]es|s['’]est|se\\s+sont|nous\\s+sommes)\\s+(encore\\s+)?prise?s?\\s+la\\s+tête\\s+avec${E}`, (m, v, adv) => `${v} ${adv ?? ""}disputé avec`],
    [`${S}(se\\s+sont|s['’]est|nous\\s+sommes)\\s+(encore\\s+)?prise?s?\\s+la\\s+tête(?=\\s*[,.!?]|\\s+(?:pour|à\\s+cause|hier|ce|toute)${E}|\\s*$)`, (m, v, adv) => `${v} ${adv ?? ""}disputés`],
    [`${S}un\\s+fier\\s+service${E}`, "un grand service"],
    [`${S}(me\\s+suis|t['’]es|s['’]est|se\\s+sont|nous\\s+sommes|vous\\s+êtes)\\s+faite?s?\\s+un\\s+sang\\s+d['’]encre${E}`, "$1 énormément inquiété"],
    [`${S}(me|te|se|nous|vous)\\s+(fais|fait|font|faisons|faites|faisait|faire)\\s+un\\s+sang\\s+d['’]encre${E}`, (m, who, v) => `${({ fais: /^me$/i.test(who) ? "m'inquiète" : "t'inquiètes", fait: "s'inquiète", font: "s'inquiètent", faisons: "nous inquiétons", faites: "vous inquiétez", faisait: "s'inquiétait", faire: ({ me: "m'inquiéter", te: "t'inquiéter", se: "s'inquiéter", nous: "nous inquiéter", vous: "vous inquiéter" })[who.toLowerCase()] })[v.toLowerCase()]} énormément`],
    [`${S}(es|est|êtes|sont|suis)\\s+(vraiment\\s+|quand\\s+même\\s+|sacrément\\s+)?gonflée?s?(?=\\s+d(?:e\\s+|['’])${INFINITIVE_AHEAD}|\\s*!)`, (m, be, adv) => `${ETRE_AVOIR[be.toLowerCase()]} ${adv ?? ""}du culot`],
    [`(?<!${S}y\\s+)${AVOIR_J}\\s+un\\s+(?:petit\\s+|sacré\\s+)?grain(?=\\s*[,.!?;]|\\s*$)`, toEtre("un peu fou")],
    [`${S}(me\\s+suis|t['’]es|s['’]est|se\\s+sont)\\s+faite?s?\\s+plumer${E}`, (m, v) => `${REFLEXIVE_AVOIR[norm(v)]} perdu tout ${({ "me suis": "mon", "t'es": "ton", "s'est": "son", "se sont": "leur" })[norm(v)]} argent`],
    [`${S}(fait|faire|fais|faisons|faites|font|faisait)\\s+la\\s+(?:bringue|nouba|java|bamboula|teuf|fiesta)${E}`, "$1 la fête"],
    [`${SJ}en\\s+(ai|as|a|avons|avez|ont|avait|avais)\\s+gros\\s+sur\\s+(?:le\\s+c(?:œ|oe)ur|la\\s+patate)${E}`, "$1 le cœur lourd"],
    [`${S}(?:un|le|ce)\\s+(?:vrai\\s+|véritable\\s+)?panier\\s+de\\s+crabes${E}`, "un vrai nid de vipères"],
    [`${AVOIR_J}\\s+eu\\s+la\\s+(?:trouille|peur|frousse|frayeur)\\s+de\\s+(?:sa|ma|ta|notre|votre|leur)\\s+vie${E}`, withAvoir("eu extrêmement peur")],
    [`${AVOIR_J}\\s+pris\\s+une\\s+(?:veste|déculottée)${E}`, withAvoir("subi une lourde défaite"), /élection|\bvote|scrutin|municipales|législatives|présidentielle|\bmatch|contre|finale|tournoi|championnat|score|candidat|\bparti\b/i],
    [`${S}(me\\s+suis|t['’]es|s['’]est|se\\s+sont)\\s+(?:trop\\s+|grave\\s+|bien\\s+)?faite?s?\\s+chier(?=\\s+(?:à\\s+la|à\\s+l['’]|au|aux|pendant|hier|toute|tout|ce|cette|chez|en\\s+cours|en\\s+réunion|dans)${E}|\\s*[,.!?]|\\s*$)`, "$1 vraiment ennuyé"],
    [`${S}(je\\s+me|tu\\s+te|il\\s+se|elle\\s+se|on\\s+se)\\s+(?:fais|fait)\\s+(?:trop\\s+|grave\\s+)?chier(?=\\s+(?:à\\s+la|à\\s+l['’]|au|aux|pendant|ici|chez|en\\s+cours|en\\s+réunion|dans)${E}|\\s*[,.!?]|\\s*$)`, (m, who) => `${({ "je me": "je m'ennuie", "tu te": "tu t'ennuies", "il se": "il s'ennuie", "elle se": "elle s'ennuie", "on se": "on s'ennuie" })[norm(who)]} vraiment`],
    [`${S}(?:ce\\s+n['’]est|c['’]est)\\s+pas\\s+de\\s+la\\s+tarte${E}`, "ce n'est pas facile"],
    [`${S}(?:ce\\s+n['’]était|c['’]était)\\s+pas\\s+de\\s+la\\s+tarte${E}`, "ce n'était pas facile"],
    [`${S}pas\\s+être\\s+de\\s+la\\s+tarte${E}`, "pas être facile"],
    [`${S}(fait|faire|fais|font|fera)\\s+une\\s+peur\\s+bleue${E}`, "$1 très peur"],
    [`${AVOIR_J}\\s+mis\\s+les\\s+gaz${E}`, withAvoir("accéléré")],
    [`${S}(mettre|mets|met|mettent|mettez)\\s+les\\s+gaz${E}`, byVerb({ mettre: "accélérer", mets: "accélère", met: "accélère", mettent: "accélèrent", mettez: "accélérez" })],
    [`${S}(tapé|taper|tape|tapent|tapait|tapons)\\s+la\\s+(?:discute|causette)${E}`, byVerb({ tapé: "discuté", taper: "discuter", tape: "discute", tapent: "discutent", tapait: "discutait", tapons: "discutons" })],
    [`${S}j['’]ai\\s+pris\\s+un\\s+(?:gros\\s+|énorme\\s+|sacré\\s+)?râteau\\s+(?:avec|auprès\\s+de)${E}`, "je me suis fait rejeter par"],
    [`${S}(il|elle|on|tu)\\s+(?:a|as)\\s+pris\\s+un\\s+(?:gros\\s+|énorme\\s+|sacré\\s+)?râteau(\\s+(?:avec|auprès\\s+de))?${E}`, (m, who, by) => `${who} ${/^tu$/i.test(who) ? "t'es" : "s'est"} fait rejeter${by ? " par" : ""}`],
    [`${AVOIR_J}\\s+eu\\s+les\\s+(?:jetons|chocottes|foies|pétoches)${E}`, withAvoir("eu très peur")],
    [`${AVOIR_J}${ADV}\\s+les\\s+(?:jetons|chocottes|foies|pétoches)${E}`, (m, j, aux, adv) => `${j ? "j'" : ""}${aux}${adv ?? ""} très peur`],
    [`${S}(fout|foutent|file|filent|donne|donnent|foutu|filé|donné)\\s+les\\s+(?:jetons|chocottes|pétoches)${E}`, (m, v) => `${/ent$/i.test(v) ? "font" : "fait"} très peur`],
    [`${AVOIR_J}\\s+(?:un|le)\\s+QI\\s+(?:de\\s+(?:poulpe|moule|bulot|poule|chaussette|pétoncle)|d['’](?:huître|une\\s+huître))${E}`, toEtre("très bête")],
    [`${AVOIR_J}\\s+fait\\s+une\\s+croix\\s+sur\\s+(le\\s+|les\\s+)?`, (m, j, aux, det) => `${j ? "j'" : ""}${aux} renoncé ${det ? (/^les/i.test(det) ? "aux " : "au ") : "à "}`],
    [`${S}(faire|fais|fait|faites|faisons)\\s+une\\s+croix\\s+sur\\s+(?!(?:toutes|tous|chaque|chacune|chacun)${E})(?!(?:\\p{L}+\\s+){0,3}(?:réponses?|cases?|lignes?|dates?|cartes?|noms?|mots?|questions?|jours?|calendrier|plan|liste|feuille|photo)${E})(le\\s+|les\\s+)?`, (m, v, det) => `${({ faire: "renoncer", fais: "renonce", fait: "renonce", faites: "renoncez", faisons: "renonçons" })[v.toLowerCase()]} ${det ? (/^les/i.test(det) ? "aux " : "au ") : "à "}`],
    [`${S}elle\\s+s['’]est\\s+faite?\\s+(?:larguer|plaquer|jeter)(\\s+par\\s+(?:SMS|message|textos?))?${E}`, (m, how) => `elle a été larguée${how ? " par texto" : ""}`],
    [`(?<=${S}(?:larguée?s?|plaquée?s?|quittée?s?|larguer|plaquer)\\s+)par\\s+(?:SMS|message)${E}`, "par texto"],
    [`${S}(est|es|suis|sont|était|étaient)\\s+(?:toujours|tout\\s+le\\s+temps|sans\\s+arrêt|encore)\\s+fourrée?s?\\s+(chez|dans|au|à)${E}`, "$1 tout le temps $2"],
    [`${S}(clashé|clasher|clashe|clashent|clashait)(?=\\s)`, byVerb({ clashé: "violemment critiqué", clasher: "violemment critiquer", clashe: "critique violemment", clashent: "critiquent violemment", clashait: "critiquait violemment" })],
    [`${AVOIR_J}\\s+bâclé\\s+(?:son|mon|ton|leur|notre|votre|le|ce)\\s+(travail|boulot|devoir|rapport|dossier|exposé|projet|mémoire)${E}`, (m, j, aux, what) => `${j ? "j'" : ""}${aux} fait un ${what} bâclé`],
    [`(${SJ}(?:${AVOIR})\\s+(?:eu\\s+)?)un\\s+mal\\s+(?:de\\s+chien|fou)\\s+(?=à${E}|pour${E})`, "$1énormément de mal "],
    [`${S}une\\s+fièvre\\s+de\\s+cheval${E}`, "une très forte fièvre"],
    [`${S}un\\s+(?:vrai\\s+|véritable\\s+)?travail\\s+de\\s+fourmi${E}`, "un travail très minutieux"],
    [`${AVOIR_J}\\s+un\\s+appétit\\s+d['’](?:oiseau|moineau)${E}`, (m, j, aux) => (j ? "je mange très peu" : `${({ a: "mange", as: "manges", ont: "mangent", avons: "mangeons", avez: "mangez", avait: "mangeait", avaient: "mangeaient", avais: "mangeais" })[aux.toLowerCase()] ?? "mange"} très peu`)],
    // Comparaisons figées sans équivalent mot à mot.
    [`${S}sale(s?)\\s+comme\\s+(?:un\\s+cochon|un\\s+porc|un\\s+peigne|des\\s+cochons)${E}`, "très sale$1"],
    [`${S}bavard(e?s?)\\s+comme\\s+(?:une\\s+pie|des\\s+pies)${E}`, "très bavard$1"],
    [`${S}myope(s?)\\s+comme\\s+(?:une\\s+taupe|des\\s+taupes)${E}`, "très myope$1"],
    [`${S}gai(e?)(s?)\\s+comme\\s+(?:un\\s+pinson|des\\s+pinsons)${E}`, (m, e, s) => (e ? `très joyeuse${s}` : "très joyeux")],
    [`${S}connu(e?s?)\\s+comme\\s+le\\s+loup\\s+blanc${E}`, "connu$1 de tout le monde"],
    [`${S}aimable(s?)\\s+comme\\s+une\\s+porte\\s+de\\s+prison${E}`, "très désagréable$1"],
    [`${S}bronzée?s?\\s+comme\\s+un\\s+cachet\\s+d['’]aspirine${E}`, "très pâle"],
    [`${S}trempé(e?s?)\\s+comme\\s+une\\s+soupe${E}`, "trempé$1 jusqu'aux os"],
    [`${S}plein(e?s?)\\s+comme\\s+un\\s+(?:œ|oe)uf${E}`, "complètement plein$1"],
    [`${S}(heureux|heureuse|heureuses)\\s+comme\\s+un\\s+poisson\\s+dans\\s+l['’]eau${E}`, "parfaitement $1"],
    [`${S}(chante|chantes|chantent|chantait|chanter)\\s+comme\\s+une\\s+casserole${E}`, "$1 très mal"],
    [`${S}(parle|parles|parlent|parlait|parler)\\s+(français|anglais|espagnol|allemand|italien)\\s+comme\\s+une\\s+vache\\s+espagnole${E}`, "$1 très mal $2"],
    [`${S}(ment|mens|mentent|mentait|mentir)\\s+comme\\s+(?:un\\s+arracheur\\s+de\\s+dents|il\\s+respire|elle\\s+respire)${E}`, "$1 sans arrêt"],
    [`${S}(pleure|pleures|pleurent|pleurait|pleurer|pleuré)\\s+comme\\s+une\\s+madeleine${E}`, "$1 énormément"],
    // « boîte » au sens d'entreprise : le modèle dit « box ».
    [`${S}(ma|sa|ta|notre|leur|votre|cette|une|la)\\s+((?:petite|grosse|grande|nouvelle|ancienne)\\s+)?boîte${E}(?!\\s+(?:de|d['’]|à|aux|en|mail|noire|vocale|postale)${E})`, (m, det, adj) => (!adj && det.toLowerCase() === "la" ? "l'entreprise" : `${adj ? det : ({ ma: "mon", sa: "son", ta: "ton" })[det.toLowerCase()] ?? det} ${adj ?? ""}entreprise`), /\b(?:boss\p{L}*|travaill\p{L}*|embauch\p{L}*|licenci\p{L}*|recrut\p{L}*|patron\p{L}*|salari\p{L}*|collègues?|faillite|stagiaire|CDI|CDD|démission\p{L}*)\b|panier\s+de\s+crabes|chiffre\s+d['’]affaires/iu],
    [`${S}(s['’]entend|s['’]entendent|s['’]entendait|s['’]entendaient|nous\\s+entendons|vous\\s+entendez|s['’]entendre)\\s+comme\\s+chiens?\\s+et\\s+chats?${E}`, (m, v) => `${({ "s'entend": "se dispute", "s'entendent": "se disputent", "s'entendait": "se disputait", "s'entendaient": "se disputaient", "nous entendons": "nous disputons", "vous entendez": "vous disputez", "s'entendre": "se disputer" })[norm(v)]} sans arrêt`],
    [`${S}comme\\s+un\\s+cheveu\\s+sur\\s+la\\s+soupe${E}`, "au pire moment"],
    // Suite du lot 4 : deuxième série de batteries (corps, locutions adverbiales, argot récent).
    [`${S}(?:n['’]|ne\\s+)en\\s+(fais|faites)\\s+pas\\s+tout\\s+un\\s+fromage${E}`, (m, v) => (/^fais$/i.test(v) ? "n'exagère pas" : "n'exagérez pas")],
    [`${S}(cherche|cherches|cherchent|chercher|cherchez)\\s+midi\\s+à\\s+(?:quatorze|14)\\s+heures${E}`, byVerb({ cherche: "complique", cherches: "compliques", cherchent: "compliquent", chercher: "compliquer", cherchez: "compliquez" }, " les choses")],
    [`${AVOIR_J}\\s+du\\s+plomb\\s+dans\\s+l['’]aile${E}`, toEtre("en difficulté")],
    [`${S}un\\s+nom\\s+à\\s+coucher\\s+dehors${E}`, "un nom imprononçable"],
    [`${S}(coûte|coûtent|coûtait|coûté|coûter|coûtera)\\s+bonbon${E}`, "$1 très cher"],
    [`${S}pleine?s?\\s+aux\\s+as${E}`, "très riche"],
    [`${S}n['’]y\\s+(est|suis|es|sont)\\s+pas\\s+allée?s?\\s+de\\s+main\\s+morte${E}`, (m, v) => `${ETRE_AVOIR[v.toLowerCase()]} été très dur`],
    [`${S}(vas-y|allez-y|y\\s+aller)\\s+mollo${E}`, "$1 doucement"],
    [`${S}(je|tu|il|elle|on|ils|elles)\\s+(?:voit|vois|voient)\\s+tout\\s+en\\s+noir${E}`, (m, who) => `${who} ${bySubject(who, ["suis", "es", "est", "sommes", "êtes", "sont"])} très pessimiste${/^(?:ils|elles)$/i.test(who) ? "s" : ""}`],
    [`${AVOIR_J}\\s+des\\s+atomes\\s+crochus${E}`, (m, j, aux) => (j ? "je m'entends très bien" : ({ a: "s'entend très bien", ont: "s'entendent très bien", avons: "nous entendons très bien", avez: "vous entendez très bien" })[aux.toLowerCase()] ?? m)],
    [`${S}(?:ne\\s+)?(peux|peut|peuvent|pouvais|pouvait)\\s+(?:pas|plus)\\s+(le|la|les|me|te|nous|vous)\\s+voir\\s+en\\s+peinture${E}`, (m, v, who) => `ne ${who} ${({ peux: "supporte", peut: "supporte", peuvent: "supportent", pouvais: "supportais", pouvait: "supportait" })[v.toLowerCase()]} pas`],
    [`${S}(me|te|lui|nous|vous|leur)\\s+(cherche|cherches|cherchent|cherchait)\\s+des\\s+noises${E}`, (m, who, v) => `${v} la bagarre avec ${({ me: "moi", te: "toi", lui: "lui", nous: "nous", vous: "vous", leur: "eux" })[who.toLowerCase()]}`],
    [`${S}(me\\s+suis|t['’]es|s['’]est|se\\s+sont)\\s+mise?s?\\s+tout\\s+le\\s+monde\\s+à\\s+dos${E}`, "$1 fâché avec tout le monde"],
    [`${S}(mêle-toi|mêlez-vous|occupe-toi|occupez-vous)\\s+de\\s+(?:tes|vos)\\s+(?:oignons|affaires|fesses)${E}`, (m, v) => (/vous/i.test(v) ? "occupez-vous de vos affaires" : "occupe-toi de tes affaires")],
    [`${S}(remonte|remontes|remontent|remonter|remonté|remontait)\\s+la\\s+pente${E}`, byVerb({ remonte: "va de mieux en mieux", remontes: "vas de mieux en mieux", remontent: "vont de mieux en mieux", remonter: "aller mieux", remonté: "repris des forces", remontait: "allait de mieux en mieux" })],
    [`${S}(m['’]|t['’]|lui\\s+|nous\\s+|vous\\s+|leur\\s+)(a|as|ai|ont|avez)\\s+cloué\\s+le\\s+bec${E}`, (m, who, aux) => `${objectPronoun(who.trim())}${aux} fait taire`],
    [`${SJ}(?:en\\s+)?(suis|es|est|sommes|sont|étais|était)\\s+restée?s?\\s+baba${E}`, (m, v) => `${ETRE_AVOIR[v.toLowerCase()]} été stupéfait`],
    [`${S}de\\s+fil\\s+en\\s+aiguille${E}`, "petit à petit"],
    [`${S}de\\s+but\\s+en\\s+blanc${E}`, "sans prévenir"],
    [`${S}à\\s+tout\\s+bout\\s+de\\s+champ${E}`, "tout le temps"],
    [`${S}en\\s+moins\\s+de\\s+deux${E}(?!\\s+(?:heures|minutes|jours|semaines|mois|ans|secondes))`, "très vite"],
    [`${S}au\\s+pif${E}`, "au hasard"],
    [`${S}(m['’]en\\s+suis|t['’]en\\s+es|s['’]en\\s+est|s['’]en\\s+sont|nous\\s+en\\s+sommes)\\s+donnée?s?\\s+à\\s+c(?:œ|oe)ur\\s+joie${E}`, (m, v) => ({ "m'en suis": "me suis beaucoup amusé", "t'en es": "t'es beaucoup amusé", "s'en est": "s'est beaucoup amusé", "s'en sont": "se sont beaucoup amusés", "nous en sommes": "nous sommes beaucoup amusés" })[norm(v)]],
    [`${S}à\\s+bout\\s+de\\s+nerfs${E}`, "à cran"],
    [`(?<=${S}(?:${ETRE})\\s+(?:très\\s+|vraiment\\s+)?)à\\s+fleur\\s+de\\s+peau${E}`, "très sensible"],
    [`${AVOIR_J}\\s+le\\s+cul\\s+entre\\s+deux\\s+chaises${E}`, (m, j, aux) => (j ? "je n'arrive pas à choisir" : ({ a: "n'arrive pas à choisir", as: "n'arrives pas à choisir", ont: "n'arrivent pas à choisir", avons: "n'arrivons pas à choisir" })[aux.toLowerCase()] ?? m)],
    [`${S}au\\s+pied\\s+levé${E}`, "à la dernière minute"],
    [`${S}à\\s+couteaux\\s+tirés${E}`, "en conflit ouvert"],
    [`${S}à\\s+bâtons\\s+rompus${E}`, "de tout et de rien"],
    [`(?<=${S}(?:retrouvée?s?|mise?s?|finie?s?|est|sont|suis|es|était|finir|mettre|retrouver)\\s+)sur\\s+la\\s+paille${E}`, "ruiné", (src) => !/\bdor[mt]|couch|animaux|grange|étable|cheval|vache/i.test(src)],
    [`${S}(est|sont|était|étaient|suis|es)\\s+de\\s+mèche\\s+avec${E}`, (m, v) => `${({ est: "collabore", sont: "collaborent", était: "collaborait", étaient: "collaboraient", suis: "collabore", es: "collabores" })[v.toLowerCase()]} secrètement avec`],
    [`(?<=${S}(?:suis|es|est|sommes|êtes|sont|était|mis|mettre|mets|met|tenu|tenir)\\s+(?:déjà\\s+)?)au\\s+parfum${E}`, "au courant"],
    [`${S}(suis|es|est|sont|était)\\s+tombée?s?\\s+dans\\s+les\\s+vapes${E}`, (m, v) => ({ suis: "me suis évanoui", es: "t'es évanoui", est: "s'est évanoui", sont: "se sont évanouis", était: "s'était évanoui" })[v.toLowerCase()]],
    [`${AVOIR_J}\\s+pris\\s+la\\s+tangente${E}`, toEtre("parti discrètement")],
    [`${AVOIR_J}\\s+fait\\s+faux\\s+bond\\s+(à|aux)\\s+`, (m, j, aux, prep) => `${j ? "j'" : ""}${aux} laissé tomber ${/^aux$/i.test(prep) ? "les " : ""}`],
    [`${AVOIR_J}\\s+mis\\s+le\\s+holà\\s+(à|aux|au)\\s+`, (m, j, aux, prep) => `${j ? "j'" : ""}${aux} mis fin ${prep} `],
    [`${S}(m['’]|t['’]|l['’]|nous\\s+|vous\\s+|les\\s+)(a|as|ont|avez|ai)\\s+mise?s?\\s+au\\s+pied\\s+du\\s+mur${E}`, "$1$2 acculé"],
    [`${AVOIR_J}\\s+mis\\s+le\\s+couteau\\s+sous\\s+la\\s+gorge\\s+(de\\s+|d['’]|du\\s+|des\\s+)`, (m, j, aux, de) => `${j ? "j'" : ""}${aux} mis une énorme pression sur ${/^du/i.test(de) ? "le " : /^des/i.test(de) ? "les " : ""}`],
    [`${AVOIR_J}\\s+le\\s+couteau\\s+sous\\s+la\\s+gorge${E}`, toEtre("sous une énorme pression")],
    [`${AVOIR_J}\\s+eu\\s+la\\s+main\\s+lourde\\s+sur\\s+(?:le|la|les)\\s+`, withAvoir("mis trop de ")],
    [`${S}(fend|fendait|fendu|fendre)\\s+le\\s+c(?:œ|oe)ur${E}`, byVerb({ fend: "brise", fendait: "brisait", fendu: "brisé", fendre: "briser" }, " le cœur")],
    [`${S}de\\s+bon\\s+c(?:œ|oe)ur${E}`, "avec plaisir"],
    [`${S}n['’](a|ai|as|ont|avons|avez|avait)\\s+pas\\s+le\\s+c(?:œ|oe)ur\\s+à\\s+(rire|plaisanter|faire\\s+la\\s+fête)${E}`, "n'$1 pas envie de $2"],
    [`${S}si\\s+le\\s+c(?:œ|oe)ur\\s+(vous|t['’]|te)\\s*en\\s+dit${E}`, (m, who) => (/^vous$/i.test(who) ? "si vous en avez envie" : "si tu en as envie")],
    [`${S}n['’]en\\s+(fait|fais|font|faisait)\\s+qu['’]à\\s+(sa|ma|ta|leur)\\s+tête${E}`, (m, v, pos) => `${v} toujours ce qui ${({ sa: "lui", ma: "me", ta: "te", leur: "leur" })[pos.toLowerCase()]} plaît`],
    [`${S}(me\\s+suis|t['’]es|s['’]est|se\\s+sont)\\s+mise?s?\\s+en\\s+tête\\s+d(e\\s+|['’])`, (m, v, de) => `${REFLEXIVE_AVOIR[norm(v)]} décidé d${de}`],
    [`${AVOIR_J}\\s+une\\s+(?:vraie\\s+)?tête\\s+de\\s+mule${E}`, toEtre("très têtu")],
    [`${S}une\\s+idée\\s+derrière\\s+la\\s+tête${E}`, "une idée en tête"],
    [`${S}(dort|dors|dorment|dormir|dormait)\\s+sur\\s+(?:ses|mes|tes|leurs|nos|vos)\\s+deux\\s+oreilles${E}`, "$1 tranquillement"],
    [`${S}(?:ça|ca|cela)\\s+crève\\s+les\\s+yeux${E}`, "c'est évident"],
    [`${S}(l['’]ai|l['’]a|l['’]as|l['’]ont|l['’]avons|les\\s+ai|les\\s+a)\\s+eue?s?\\s+à\\s+l['’](?:œ|oe)il${E}`, "$1 eu gratuitement"],
    [`${S}(m['’]|t['’]|lui\\s+|nous\\s+|vous\\s+|leur\\s+)(a|as|ai|ont|avez)\\s+tapé\\s+dans\\s+l['’](?:œ|oe)il${E}`, "$1$2 beaucoup plu"],
    [`${S}(?:ça|ca|cela)\\s+(me|te|lui|nous|vous|leur)\\s+pend\\s+au\\s+nez${E}`, (m, who) => `ça risque de ${({ me: "m'", te: "t'" })[who.toLowerCase()] ?? `${who} `}arriver`],
    [`${AVOIR_J}\\s+eu\\s+chaud\\s+aux\\s+fesses${E}`, withAvoir("eu très peur")],
    [`${S}(?:j['’]ai\\s+les\\s+bras\\s+qui\\s+m['’]en\\s+tombent|les\\s+bras\\s+m['’]en\\s+tombent)${E}`, "je suis stupéfait"],
    [`${SJ}en\\s+(ai|as|a|avons|avez|ont|avait|avais)\\s+plein\\s+le\\s+(?:dos|cul)${E}`, "en $1 marre"],
    [`${AVOIR_J}\\s+l['’]estomac\\s+dans\\s+les\\s+talons${E}`, withAvoir("très faim")],
    [`${AVOIR_J}\\s+bon\\s+pied\\s*,?\\s+bon\\s+(?:œ|oe)il${E}`, toEtre("en pleine forme")],
    [`${AVOIR_J}\\s+pris\\s+(?:son|mon|ton|notre|votre|leur)\\s+pied${E}`, toReflexive("vraiment amusé")],
    [`${S}(vit|vis|vivent|vivait|vivre)\\s+sur\\s+un\\s+grand\\s+pied${E}`, "$1 dans le luxe"],
    [`(?<=(?<![\\p{L}\\p{N}_-])(?:a|ont|ai|as|avons|avez|été|est|sont|être)\\s+)mise?s?\\s+à\\s+pied${E}`, "suspendu"],
    [`${S}(me\\s+suis|t['’]es|s['’]est|se\\s+sont)\\s+faite?s?\\s+du\\s+mauvais\\s+sang${E}`, "$1 beaucoup inquiété"],
    [`${S}(risqué|risquer|risque|risquent)\\s+(sa|ma|ta|leur|notre)\\s+peau${E}`, "$1 $2 vie"],
    [`(?<=${S}(?:suis|es|est|sommes|êtes|sont|c['’]est|était)\\s+)grave\\s+(?=(?:à\\s+l['’]ouest|relou|chiant|bien|beau|belle|cool|nul|nulle|fort|forte|con|conne|chaud|bon|bonne|mignon|mignonne|stylé|fatigué|en\\s+retard|perdu|amoureux|drôle|marrant|sympa|énervé|content|contente|loin|cher|dur|long|moche)${E})`, "vraiment "],
    [`${S}(me\\s+suis|t['’]es|s['’]est|se\\s+sont|nous\\s+sommes)\\s+tapée?s?\\s+des\\s+barres${E}`, (m, v) => `${REFLEXIVE_AVOIR[norm(v)]} beaucoup ri`],
    [`${S}(?:ça|ca)\\s+passe\\s+crème${E}`, "ça se passe très bien"],
    [`${S}on\\s+s['’]enjaille${E}`, "on fait la fête"],
    [`(?<=${S}(?:je|tu)\\s+)(suis|es)\\s+(?:trop\\s+)?refaite?${E}`, "$1 ravi"],
    // « gosse » est déjà devenu « enfant » (argot remplacé avant les règles) : « beau enfant » ne vient que de là.
    [`${S}(un\\s+)?(?:(?:trop|très|vraiment|super)\\s+)?beau\\s+(?:gosse|enfant)${E}`, (m, un) => (un ? "un bel homme" : "très beau")],
    [`${AVOIR_J}\\s+(?:trop\\s+|grave\\s+)?la\\s+haine(\\s+contre)?${E}`, (m, j, aux, contre) => `${j ? "je suis" : AVOIR_ETRE[aux.toLowerCase()] ?? aux} furieux${contre ?? ""}`],
    [`${S}(m['’]|t['’]|lui\\s+|nous\\s+|vous\\s+|leur\\s+)(a|as|ai|ont|avez)\\s+carotté${E}`, "$1$2 volé"],
    [`${AVOIR_J}\\s+flippé\\s+(?:ma|sa|ta|notre|leur)\\s+(?:race|mère)${E}`, withAvoir("eu extrêmement peur")],
    [`${S}(?:ce\\s+n['’]est|c['’]est)\\s+pas\\s+ouf${E}`, "ce n'est pas génial"],
    [`${S}(me|te|se)\\s+la\\s+(raconte|racontes|racontent|raconter|racontait)(?:\\s+grave)?${E}`, (m, who, v) => `${who} ${({ raconte: "vante", racontes: "vantes", racontent: "vantent", raconter: "vanter", racontait: "vantait" })[v.toLowerCase()]}`],
    [`${S}(?:ça|ca)\\s+va\\s+le\\s+faire${E}`, "ça va aller"],
    [`${S}(?:ça|ca)\\s+(?:ne\\s+)?le\\s+fait\\s+pas${E}`, "ça ne va pas"],
    [`${SJ}(ai|as|a|ont|avons|avez)\\s+(?:complètement\\s+)?zappé\\s+(?=d(?:e\\s|['’])|notre\\s|mon\\s|ton\\s|son\\s|le\\s+rendez|la\\s+réunion|l['’]anniversaire|que\\s)`, "$1 oublié "],
    [`${S}(m['’]|t['’]|l['’]|nous\\s+|vous\\s+)(a|as|ont|avez)\\s+zappée?s?${E}`, "$1$2 oublié"],
    [`${S}j['’]ai\\s+craqué(?=\\s*,\\s*j['’]ai\\s+(?:acheté|pris|commandé|mangé|réservé)${E})`, "je n'ai pas pu résister"],
    [`${S}(?:je\\s+n['’]ai|j['’]ai)\\s+plus\\s+de\\s+batterie${E}`, "ma batterie est vide"],
    [`${S}en\\s+(?:galère|peine)\\s+d(?:e\\s+|['’])(?:thunes?|tunes?|fric|sous|argent|blé)${E}`, "à court d'argent"],
    [`${S}tu\\s+me\\s+(?:saoules|soûles|soules|gaves|gonfles)${E}`, "tu m'agaces"],
    [`${S}(me\\s+suis|t['’]es|s['’]est|se\\s+sont)\\s+tirée?s?(?=\\s+(?:sans|en\\s+douce|avec|hier|vite)${E}|\\s*[,.!?]|\\s*$)`, (m, v) => ({ "me suis": "suis parti", "t'es": "es parti", "s'est": "est parti", "se sont": "sont partis" })[norm(v)]],
    [`${S}je\\s+me\\s+tire(?=\\s*[,.!?]|\\s*$)`, "je m'en vais"],
    [`${S}on\\s+se\\s+tire(?=\\s*[,.!?]|\\s*$)`, "on s'en va"],
    [`(?<=${S}(?:était|est|étais|suis|es|étaient|sont|étions)\\s+)((?:complètement|totalement|déjà|bien)\\s+)?(?:pétée?s?|torchée?s?|déchirée?s?|rétamée?s?|murgée?s?)${E}`, (m, adv) => `${adv ?? ""}ivre`, /soirée|minuit|\bbar\b|boîte|\bbu\b|verres?|alcool|fête|bière|\bvin\b|vodka|apéro|whisky|cuite/i],
    [`${S}(me\\s+suis|t['’]es|s['’]est|se\\s+sont)\\s+prise?s?\\s+une\\s+(?:biture|murge)${E}`, "$1 saoulé"],
    // --- Lot traduction 3 (14/11/2026) : tournures figées, argot, heures et unités. Même méthode :
    // la tournure devient une phrase simple, dont le modèle donne une traduction juste.
    [`${S}(coupé|couper|coupe|coupes|coupent|coupait|coupaient|coupera|couperont)\\s+l['’]herbe\\s+sous\\s+(?:le|les)\\s+pieds?${E}`, (m, v) => `${({ coupé: "tiré", couper: "tirer", coupe: "tire", coupes: "tires", coupent: "tirent", coupait: "tirait", coupaient: "tiraient", coupera: "tirera", couperont: "tireront" })[v.toLowerCase()]} le tapis de sous les pieds`],
    [`${SJ}(avoir|ai|as|a|avons|avez|ont|avait|avais|avions|aviez|avaient|aurait|aurais)((?:\\s+(?:toujours|souvent|parfois|encore|vraiment|un\\s+peu))?)\\s+le\\s+cafard${E}`, "$1$2 le blues"],
    [`${S}(est|es|suis|sont|devenu|devenue)\\s+(un|une)\\s+(?:vrai\\s+|vraie\\s+|véritable\\s+)?cordon[\\s-]bleu${E}`, (m, v, art) => `${v} ${art.toLowerCase() === "une" ? "une excellente cuisinière" : "un excellent cuisinier"}`],
    [`${S}(il\\s+y\\s+a|il\\s+y\\s+avait|y\\s+a|il\\s+y\\s+aura)\\s+un\\s+os(?!\\s+dans\\s+(?:la|le|l['’]|les|mon|ton|son)\\s*(?:soupe|viande|poulet|gigot|assiette|poisson|plat|steak|côtelette|sauce|jambon))${E}`, "$1 un problème"],
    [`${S}aiguilles?\\s+dans\\s+(une|la)\\s+botte\\s+de\\s+foin${E}`, (m) => m.replace(/botte/i, "meule")],
    [`${S}(mets|mettez)-y\\s+du\\s+(?:tien|vôtre)${E}`, (m, v) => (v.toLowerCase() === "mets" ? "fais ta part" : "faites votre part")],
    [`${S}(dit|dire|dis|dites|disent|disait|dirai|dira|disais)\\s+(?:ses|mes|tes|leurs|vos|nos)\\s+quatre\\s+vérités${E}`, "$1 crûment la vérité"],
    [`${S}ne\\s+casse\\s+pas\\s+(?:trois|3)\\s+pattes\\s+à\\s+un\\s+canard${E}`, "n'est pas génial"],
    [`${S}(copains|copines|amis|amies|potes)\\s+comme\\s+cochons${E}`, (m, who) => `très ${/^(?:copines|amies)$/i.test(who) ? "bonnes" : "bons"} ${who}`],
    [`${S}(tire|tires|tirent|tirait|tirais|tirer|tirons|tirez|tiraient)\\s+le\\s+diable\\s+par\\s+la\\s+queue${E}`, (m, v) => `${({ tire: "a du mal", tires: "as du mal", tirent: "ont du mal", tirait: "avait du mal", tirais: "avais du mal", tirer: "avoir du mal", tirons: "avons du mal", tirez: "avez du mal", tiraient: "avaient du mal" })[v.toLowerCase()]} à joindre les deux bouts`],
    [`${S}au\\s+pied\\s+du\\s+mur(?=\\s*,\\s*(il|elle|on|je|nous|ils|elles|tu|vous)${E})`, (m, who) => `acculé${({ elle: "e", ils: "s", elles: "es", nous: "s", vous: "s" })[who.toLowerCase()] ?? ""}`],
    [`${S}(est|était|sera|suis|es|sommes|êtes|sont|étaient)\\s+au\\s+pied\\s+du\\s+mur${E}`, "$1 acculé"],
    [`${S}(fait|font|faisait|faisaient|fera|faire|faisons)\\s+la\\s+pluie\\s+et\\s+le\\s+beau\\s+temps${E}`, (m, v) => `${({ fait: "est", font: "sont", faisait: "était", faisaient: "étaient", fera: "sera", faire: "être", faisons: "sommes" })[v.toLowerCase()]} aux commandes`],
    [`${S}(a|ai|as|ont|avait|avaient|avons|avez|avais)\\s+enterré\\s+la\\s+hache\\s+de\\s+guerre${E}`, "$1 fait la paix"],
    [`${S}(enterrer|enterrons|enterrez|enterrent|enterre|enterrait)\\s+la\\s+hache\\s+de\\s+guerre${E}`, (m, v) => `${({ enterrer: "faire", enterrons: "faisons", enterrez: "faites", enterrent: "font", enterre: "fait", enterrait: "faisait" })[v.toLowerCase()]} la paix`],
    [`${S}brouille(s?)${E}`, "dispute$1", /brouill/i],
    [`${S}(a|ont|avait|avaient|ai|as|avons|avez)\\s+fait\\s+un\\s+(?:vrai\\s+|véritable\\s+)?tabac${E}`, "$1 eu un énorme succès"],
    [`${S}(fait|fais|font|faisait|faisaient|fera|ferait|faire)\\s+un\\s+(?:vrai\\s+|véritable\\s+)?tabac${E}`, (m, v) => `${({ fait: "a", fais: "as", font: "ont", faisait: "avait", faisaient: "avaient", fera: "aura", ferait: "aurait", faire: "avoir" })[v.toLowerCase()]} un énorme succès`],
    [`${SJ}(a|ai|as|ont|avait|avaient|avons|avez|avais)\\s+levé\\s+le\\s+lièvre${E}`, "$1 découvert le problème"],
    [`${S}de\\s+suite${E}`, "d'affilée", /\b(?:deux|trois|quatre|cinq|six|sept|huit|neuf|dix|\d+)\s+(?:\p{L}+\s+){1,2}de\s+suite/iu],
    [`${S}putain(?=\\s*[,!.])`, "merde"],
    [`${S}(suis|es|est|sommes|êtes|sont)\\s+((?:vraiment|trop|grave|super)\\s+)?dégoût(é|ée|és|ées)(?=\\s*[.!?]|$)`, "$1 $2dévast$3", /largu|plaqu|quitt|vir[ée]|rat[ée]|loup[ée]|refus|échou|recal|licenci|cass[ée]|\bmeuf\b|\bmec\b|\bex\b/i],
    [`${S}c['’]est\\s+(moi|toi|lui|elle|nous|vous|eux)\\s+qui\\s+régal(e|ent)${E}`, "c'est $1 qui paie"],
    [`${S}(me|te|nous|vous|lui|leur)\\s+(prend|prennent|prenait|prenaient)\\s+la\\s+tête${E}`, (m, who, v) => `${({ me: "m'", te: "t'" })[who.toLowerCase()] ?? `${who} `}${({ prend: "agace", prennent: "agacent", prenait: "agaçait", prenaient: "agaçaient" })[v.toLowerCase()]}`],
    [`${S}(me\\s+suis|m['’]est|s['’]est|t['’]es)\\s+pris\\s+un\\s+râteau(?:\\s+(?:grave|monumental|énorme))?${E}`, (m, v) => `${/^me\s+suis/i.test(v) ? "me suis" : v} fait rejeter`],
    [`${S}j['’]ai\\s+pris\\s+un\\s+râteau${E}`, "je me suis fait rejeter"],
    [`${S}(il|elle)\\s+s['’]est\\s+pris\\s+un\\s+râteau${E}`, "$1 s'est fait rejeter"],
    // Au passé composé seulement : « flippe » au présent devient « is scared » pour le modèle.
    [`(?<=${S}(?:a|ai|as|ont|avons|avez|avait|avaient)\\s+(?:\\p{L}+\\s+)?)pété\\s+(?:un\\s+câble|les\\s+plombs)${E}`, "flippé"],
    [`${S}(m['’]|t['’]|l['’]|nous\\s+|vous\\s+)(as|a|ont|avez|avons|ai)\\s+(?:foutu|fichu)\\s+la\\s+honte${E}`, (m, who, aux) => `${who}${aux} humilié`],
    [`${S}(lui|leur)\\s+(as|a|ont|avez|avons|ai)\\s+(?:foutu|fichu)\\s+la\\s+honte${E}`, (m, who, aux) => `${objectPronoun(who)}${aux} humilié`],
    [`${S}j['’]ai\\s+(?:pigé|capté)\\s+que\\s+dalle${E}`, "je n'ai rien compris"],
    [`${S}(a|as|ont|avons|avez)\\s+(?:pigé|capté)\\s+que\\s+dalle${E}`, "n'$1 rien compris"],
    [`${S}(m['’]|t['’]|nous\\s+|vous\\s+|l['’])(as|a|ont|avez|avons|ai)\\s+laissé\\s+un\\s+vent${E}`, (m, who, aux) => `${who}${aux} ignoré`],
    [`${S}(roule|roulent|roulait|roulais|conduit|conduisent|conduisait|conduisais)\\s+comme\\s+(?:un|une)\\s+(?:fou|folle|dingue|malade|forcené|forcenée|cinglé|cinglée|taré|tarée)${E}`, (m, v) => `${({ roule: "conduit", roulent: "conduisent", roulait: "conduisait", roulais: "conduisais" })[v.toLowerCase()] ?? v} comme un maniaque`],
    [`${S}(passions|passait|passaient|passais|passiez)\\s+(tous\\s+les\\s+(?:étés|hivers|week-ends|samedis|dimanches|ans)|chaque\\s+(?:été|hiver|week-end|samedi|dimanche|année))\\s+(chez|à|au|aux|en)${E}`, (m, v, when, prep) => `${({ passions: "allions", passait: "allait", passaient: "allaient", passais: "allais", passiez: "alliez" })[v.toLowerCase()]} ${when} ${prep}`],
    [`${S}(si\\s+(?:j['’]|(?:il|elle|on|je|tu|nous|vous|ils|elles)\\s+))(avait|avais|avions|aviez|avaient)\\s+plus\\s+de${E}`, "$1$2 davantage de"],
    [`${S}dépêch(é|ée|és|ées)${E}`, "précipit$1"],
    [`${S}en\\s+vitesse${E}`, "rapidement"],
    [`${S}(as|a|avez|ai)\\s+une\\s+mine\\s+(affreuse|horrible|terrible|épouvantable|catastrophique)${E}`, (m, v, adj) => `${v} l'air ${({ affreuse: "affreux", horrible: "horrible", terrible: "terrible", épouvantable: "épouvantable", catastrophique: "catastrophique" })[adj.toLowerCase()]}`],
    [`${S}ça\\s+ne\\s+se\\s+fait\\s+pas\\s+de\\s+`, "il est impoli de "],
    [`${S}(couper|coupe|coupes|coupent|coupé|coupait|coupaient)\\s+la\\s+parole\\s+(à|aux)\\s+(?!lui${E}|elle${E}|eux${E}|moi${E}|toi${E}|nous${E}|vous${E})`, (m, v, prep) => `${({ couper: "interrompre", coupe: "interrompt", coupes: "interromps", coupent: "interrompent", coupé: "interrompu", coupait: "interrompait", coupaient: "interrompaient" })[v.toLowerCase()]} ${prep.toLowerCase() === "aux" ? "les " : ""}`],
    [`${S}impoli\\s+de\\s+(?=interrompre${E})`, "impoli d'"],
    [`${S}(?:très\\s+|vraiment\\s+)?mal\\s+élevé(e?)(s?)${E}`, (m, f, p) => `très impoli${f}${p}`],
    [`${S}manque\\s+d['’]éducation${E}`, "manque de politesse", /mal\s+élev|impoli|malpoli|grossier|insolen|arrogan|vulgaire|irrespect/i],
    [`(?<=${S}(?:à|vers|dès|avant|après|jusqu['’]à|il\\s+est(?:\\s+(?:pourtant|déjà|presque|bientôt|encore|seulement))?|il\\s+était(?:\\s+(?:pourtant|déjà|presque|bientôt|encore|seulement))?)\\s+)(dix-sept|dix-huit|dix-neuf|vingt\\s+et\\s+une|vingt-et-une|vingt-deux|vingt-trois|vingt)\\s+heures?(?!\\s+(?:cinq|dix|quinze|vingt|trente|quarante|cinquante|et|moins|\\d))${E}`, (m, h) => `${({ "dix-sept": 17, "dix-huit": 18, "dix-neuf": 19, "vingt et une": 21, "vingt-et-une": 21, "vingt-deux": 22, "vingt-trois": 23, vingt: 20 })[h.toLowerCase().replace(/\s+/g, " ")]}:00`],
    [`${S}moins\\s+(\\d+(?:[.,]\\d+)?)\\s*(°\\s*[CF]?|degrés?)`, "-$1 $2"],
    [`${S}(sa|ma|ta|leur|votre|notre)\\s+température(?=\\s+(?:était|est|a|sera|monte|montait|atteint|atteignait|dépasse|dépassait|de|à)\\s)`, "$1 température corporelle"],
    [`${S}(\\d+(?:[.,]\\d+)?)\\s+degrés?(?!\\s+(?:Fahrenheit|Kelvin|d['’]|de\\s+(?:liberté|latitude|longitude)))`, "$1 °C", /température|fièvre|thermomètre|celsius|météo|\bchaud\b|\bfroid\b|il\s+fait/i],
    // Expressions courantes que le modèle rend mot à mot (essai du 14/11/2026 sur mes propres phrases).
    [`${S}(?:n['’]|ne\\s+)(a|ai|as|avons|avez|ont)\\s+pas\\s+(?:le\\s+)?trac${E}`, (m, v) => `${({ a: "n'est", ai: "ne suis", as: "n'es", avons: "ne sommes", avez: "n'êtes", ont: "ne sont" })[v.toLowerCase()]} pas nerveux`],
    [`${S}(cass(?:é|e|es|ent|ait|aient|er))\\s+les\\s+pieds${E}`, (m, v) => `${({ cassé: "agacé", casse: "agace", casses: "agaces", cassent: "agacent", cassait: "agaçait", cassaient: "agaçaient", casser: "agacer" })[v.toLowerCase()]}`],
    [`${S}poireaut(é|er|e|es|ent|ons|ez|ait|ais|aient)${E}`, (m, v) => ({ é: "attendu", er: "attendre", e: "attend", es: "attends", ent: "attendent", ons: "attendons", ez: "attendez", ait: "attendait", ais: "attendais", aient: "attendaient" })[v.toLowerCase()]],
    [`${S}(dor(?:t|s|ment|mait|mais|maient|mir|mions|miez|mons|mez))\\s+comme\\s+(?:un|une)\\s+(?:loir|marmotte|souche)${E}`, "$1 très profondément"],
    [`${S}(ri|rit|rient|riait|riaient|ris|rions|riez|rire)\\s+jaune${E}`, "$1 nerveusement"],
    [`${SJ}(${AVOIR}|avoir)\\s+un\\s+chat\\s+dans\\s+la\\s+gorge${E}`, "$1 la voix enrouée"],
    [`${S}(n['’]a|n['’]avait|n['’]ont)\\s+ni\\s+queue\\s+ni\\s+tête${E}`, "$1 aucun sens"],
    [`${S}sans\\s+queue\\s+ni\\s+tête${E}`, "absurde"],
    [`${S}(arrive|arrivé|arrivée|arrivait|arrivent|arriver|tombe|tombé|tombée|tombait|tombent|tomber)\\s+à\\s+pic${E}`, "$1 au bon moment"],
    [`${S}(mis|met|mettre|mettent|mettait|mettra|mettons)\\s+la\\s+clé\\s+sous\\s+la\\s+porte${E}`, (m, v) => `${({ mis: "fermé", met: "ferme", mettre: "fermer", mettent: "ferment", mettait: "fermait", mettra: "fermera", mettons: "fermons" })[v.toLowerCase()]} définitivement`],
    [`${S}(est|es|suis|sont|était|étais|étaient|sommes|êtes)\\s+(?:complètement\\s+|totalement\\s+|vraiment\\s+)?à\\s+côté\\s+de\\s+la\\s+plaque${E}`, "$1 complètement dans l'erreur"],
    [`${S}(?:ne\\s+)?(fais|faites)\\s+pas\\s+tout\\s+un\\s+plat${E}`, (m, v) => (v.toLowerCase() === "fais" ? "n'exagère pas" : "n'exagérez pas")],
    [`${S}(faire|fait|font|faisait|faisons)\\s+tout\\s+un\\s+plat${E}`, (m, v) => ({ faire: "exagérer", fait: "exagère", font: "exagèrent", faisait: "exagérait", faisons: "exagérons" })[v.toLowerCase()]],
    [`${S}(suis|es|est|sommes|êtes|sont|étais|était|étaient)\\s+dans\\s+le\\s+jus${E}`, (m, v) => `${({ suis: "ai", es: "as", est: "a", sommes: "avons", êtes: "avez", sont: "ont", étais: "avais", était: "avait", étaient: "avaient" })[v.toLowerCase()]} beaucoup trop de travail`],
    [`${S}(?:un|le)\\s+fou\\s+rire${E}`, "un énorme éclat de rire"],
    [`${S}(me|te|se|nous|vous)\\s+la\\s+(coule|coulent|couler|coulait|coulaient|coulons|coulez|coules)\\s+douce${E}`, (m, who, v) => `${who} ${({ coule: "détend", coules: "détends", coulent: "détendent", couler: "détendre", coulait: "détendait", coulaient: "détendaient", coulons: "détendons", coulez: "détendez" })[v.toLowerCase()]}`],
    [`${S}(mis|mettre|met|mets|mettent|mettons|mettez|mettait)\\s+au\\s+vert${E}`, (m, v) => ({ mis: "reposé", mettre: "reposer", met: "repose", mets: "reposes", mettent: "reposent", mettons: "reposons", mettez: "reposez", mettait: "reposait" })[v.toLowerCase()]],
    [`${SJ}(${AVOIR})\\s+un\\s+c(?:œ|oe)ur\\s+d['’]artichaut${E}`, (m, verb) => `${({ ai: "tombe", as: "tombes", a: "tombe", avons: "tombons", avez: "tombez", ont: "tombent", avait: "tombait", avais: "tombais", avaient: "tombaient" })[verb.toLowerCase()] ?? "tombe"} facilement amoureux`],
    [`${S}pomme\\s+de\\s+discorde${E}`, "source de conflit"],
    [`${S}(train|trains|vol|vols|avion|bus|tram|métro|RER|TGV|cours|réunion|rendez-vous|concert|match|spectacle|séance|liaison|liaisons)\\s+(est|sont|était|étaient|a\\s+été|ont\\s+été|a|ont)\\s+supprimé(e?s?)${E}`, "$1 $2 annulé$3"],
    [`${S}(?:a|ont|avait|avaient)\\s+rendu\\s+l['’]âme${E}`, (m) => (/^(?:ont|avaient)/i.test(m) ? "sont morts" : "est mort")],
    [`${S}pilote${E}`, "driver", /imprimante|ordinateur|windows|mise\s+à\s+jour|logiciel|périphérique|installe|installation|bluetooth|wifi|carte\s+graphique|\bpc\b|clavier|souris|écran|scanner|usb|système/i],
    // --- Expressions figées et proverbes (06/11/2026). Chaque expression devient une tournure
    // simple, ou l'expression anglaise équivalente mot à mot, que le modèle traduit alors bien
    // (« quand les poules auront des dents » → « quand les cochons voleront » → « when pigs fly »).
    [`${S}quand\\s+les\\s+poules\\s+auront\\s+des\\s+dents${E}`, "quand les cochons voleront"],
    [`${S}(revenons|revenir|reviens|revenez|retournons|on\\s+revient|je\\s+reviens|j['’]en\\s+reviens)\\s+à\\s+nos\\s+moutons${E}`, "$1 au sujet"],
    [`${S}(mettre|mette|mettes|mettent|met|mets|mettez|mis|mise|mettait|mettais|mettaient)\\s+(son|ton|mon|leur|votre|notre)\\s+grain\\s+de\\s+sel${E}`, (m, verb, pos) => `${verb} ${({ son: "ses", ton: "tes", mon: "mes", leur: "leurs", votre: "vos", notre: "nos" })[pos.toLowerCase()]} deux centimes`],
    [`${AVOIR_J}${ADV}\\s+le\\s+c(?:œ|oe)ur\\s+sur\\s+la\\s+main${E}`, asEtre("très généreux")],
    [`${AVOIR_J}${ADV}\\s+le\\s+c(?:œ|oe)ur\\s+gros${E}`, asEtre("très triste")],
    [`${S}(me|te|se|nous|vous)\\s+(mets|met|mettent|mettez|mettons|mettre|mettais|mettait|suis\\s+mis|es\\s+mis|est\\s+mis|sont\\s+mis)\\s+(?:complètement\\s+)?le\\s+doigt\\s+dans\\s+l['’](?:œ|oe)il(?:\\s+jusqu['’]au\\s+coude)?${E}`, (m, pronoun, verb) => `${pronoun} ${({ mets: "fais", met: "fait", mettent: "font", mettez: "faites", mettons: "faisons", mettre: "faire", mettais: "faisais", mettait: "faisait" })[verb.toLowerCase()] ?? verb.replace(/mis$/i, "fait")} des illusions`],
    [`${SJ}(a|ai|as|avons|avez|ont|avait|avais|avaient|avoir)\\s+((?:vraiment|carrément|complètement|un\\s+peu)\\s+)?(?:pris|attrapé|chopé)\\s+le\\s+melon${E}`, "$1 $2la grosse tête"],
    [`${SJ}(${AVOIR}|avoir)\\s+((?:vraiment|carrément|un\\s+peu)\\s+)?(?:le\\s+melon|les\\s+chevilles\\s+qui\\s+enflent|la\\s+tête\\s+qui\\s+enfle)${E}`, "$1 $2la grosse tête"],
    // Seulement en attribut (« il est un peu soupe au lait ») : « faire de la soupe au lait » est un plat.
    [`(?<=(?:est|es|suis|sont|était|étais|sera|devient|reste)\\s+(?:un\\s+peu\\s+|très\\s+|assez\\s+|vraiment\\s+|super\\s+|trop\\s+|plutôt\\s+)?)soupe\\s+au\\s+lait${E}`, "irritable"],
    [`${S}(?:il\\s+)?(?:n['’])?y\\s+a\\s+pas\\s+de\\s+quoi\\s+fouetter\\s+un\\s+chat${E}`, "il n'y a pas de quoi s'inquiéter"],
    [`${S}pas\\s+de\\s+quoi\\s+fouetter\\s+un\\s+chat${E}`, "pas de quoi s'inquiéter"],
    [`(?<=${S}(?:une|la|des|les|cette|ma|ta|sa|petite|grosse|légère|simple)\\s+(?:petite\\s+|grosse\\s+|légère\\s+|simple\\s+)?)rayure(s?)(?=\\s*(?:[,.!?]|$)|\\s+(?:sur|à|au|aux|dans)${E})`, "égratignure$1"],
    [`${S}ray(é|ée|és|ées|er|e|es|ent|ait|aient)\\s+(?=(?:ma|ta|sa|la|notre|votre|leur|mon|ton|son|le|les|mes|tes|ses)\\s+(?:voiture|caisse|portière|carrosserie|écran|téléphone|portable|lunettes|disque|parquet|table|capot|peinture|vélo|moto|smartphone)|l['’](?:écran|ordinateur|iPhone))`, "égratign$1 "],
    [`${S}(coupons|coupez|couper|coupe|coupes|coupent|coupé)\\s+la\\s+poire\\s+en\\s+deux${E}`, (m, verb) => `${verb.toLowerCase().replace(/^coup/, "partag").replace(/^partago/, "partageo")} la différence`],
    [`${S}(m['’]|t['’]|lui|nous|vous|leur)\\s*(a|as|ont|avait|avaient|avez|ai)\\s+passé\\s+un\\s+(?:sacré\\s+|bon\\s+|de\\s+ces\\s+|gros\\s+|vrai\\s+)?savon${E}`, (m, who, aux) => `${objectPronoun(who)}${aux} engueulé`],
    [`${S}(me|m['’]|te|t['’]|se|s['’])\\s*(suis|es|est|sommes|êtes|sont)\\s+fait\\s+passer\\s+un\\s+(?:sacré\\s+|bon\\s+|gros\\s+)?savon${E}`, (m, who, aux) => `${who}${/['’]$/.test(who) ? "" : " "}${aux} fait engueuler`],
    [`${S}(se\\s+)?faire\\s+passer\\s+un\\s+(?:sacré\\s+|bon\\s+|gros\\s+)?savon${E}`, "$1faire engueuler"],
    [`${S}(lui|leur)\\s+tirer\\s+les\\s+vers\\s+du\\s+nez${E}`, (m, who) => (who.toLowerCase() === "lui" ? "le faire parler" : "les faire parler")],
    [`${S}(lui|leur)\\s+(ai|as|a|avons|avez|ont)\\s+tiré\\s+les\\s+vers\\s+du\\s+nez${E}`, (m, who, aux) => `${objectPronoun(who)}${aux} fait parler`],
    [`${S}(?:ne\\s+)?(te|vous)\\s+(?:fais|faites|fait)\\s+pas\\s+(?:de\\s+|trop\\s+de\\s+)?(?:mouron|bile)${E}`, (m, who) => (who.toLowerCase() === "te" ? "ne t'inquiète pas" : "ne vous inquiétez pas")],
    [`${S}(je|tu|il|elle|on|nous|vous|ils|elles)\\s+(?:me|te|se|nous|vous)\\s+(?:fais|fait|faisons|faites|font)\\s+du\\s+(?:mouron|bile|souci)${E}`, (m, who) => `${who} ${bySubject(who, ["m'inquiète", "t'inquiètes", "s'inquiète", "nous inquiétons", "vous inquiétez", "s'inquiètent"])}`],
    [`${S}(cherch\\p{L}*)((?:\\s+(?:toujours|sans\\s+arrêt|encore|tout\\s+le\\s+temps))?)\\s+la\\s+petite\\s+bête${E}`, "$1$2 des défauts"],
    [`${S}(je|tu|il|elle|on|nous|vous|ils|elles)\\s+(?:prends|prend|prenons|prenez|prennent)((?:\\s+(?:toujours|souvent|vite|facilement|tout\\s+de\\s+suite))?)\\s+la\\s+mouche${E}`, (m, who, adv) => `${who} ${bySubject(who, ["m'énerve", "t'énerves", "s'énerve", "nous énervons", "vous énervez", "s'énervent"])}${adv}`],
    [`(?<=${SJ}(?:ai|as|a|avons|avez|ont|avait|avais|aura|aurai)\\s+)fait\\s+d['’]une\\s+pierre\\s+deux\\s+coups${E}`, "tué deux oiseaux avec une pierre"],
    [`${S}(faire|fais|fait|faites|faisons|font)\\s+d['’]une\\s+pierre\\s+deux\\s+coups${E}`, (m, verb) => `${({ faire: "tuer", fais: "tue", fait: "tue", faites: "tuez", faisons: "tuons", font: "tuent" })[verb.toLowerCase()]} deux oiseaux avec une pierre`],
    [`${S}les\\s+doigts\\s+dans\\s+le\\s+nez${E}`, "très facilement"],
    [`${S}fauch(é|ée|és|ées)\\s+comme\\s+(?:les\\s+blés|un\\s+rat|les\\s+blé)${E}`, "complètement fauch$1"],
    [`${S}(m['’]|t['’]|lui|nous|vous|leur)\\s*(a|ont|avait|avaient|as|ai)\\s+mis\\s+la\\s+puce\\s+à\\s+l['’]oreille${E}`, (m, who, aux) => `${objectPronoun(who)}${aux} rendu méfiant`],
    [`${S}mettre\\s+la\\s+puce\\s+à\\s+l['’]oreille${E}`, "rendre méfiant"],
    [`${S}les\\s+carottes\\s+sont\\s+cuites${E}`, "c'est terminé"],
    [`${S}(?:le|ce)\\s+délai\\s+(?:est|a\\s+été)\\s+dépassé${E}`, "la date limite est passée"],
    [`${S}(?:ça|ca|cela)\\s+ne\\s+mange\\s+pas\\s+de\\s+pain${E}`, "ça ne fait pas de mal"],
    [`${S}(saut\\p{L}*)\\s+du\\s+coq\\s+à\\s+l['’]âne${E}`, (m, verb) => `${verb.toLowerCase().replace(/^saut/, "chang").replace(/^chang(?=[aoâ])/, "change")} de sujet sans arrêt`],
    [`${S}je\\s+ne\\s+(te|vous)\\s+suis\\s+(?:plus|pas)(?=\\s*(?:[,.!?]|$)|\\s+(?:du\\s+tout|là)${E})`, (m, who) => (who.toLowerCase() === "te" ? "tu m'as perdu" : "vous m'avez perdu")],
    [`${S}(m['’]|t['’]|lui|nous|vous|leur)\\s*(a|ont|avait|avaient|as|ai)\\s+tenu\\s+la\\s+jambe${E}`, (m, who, aux) => `${objectPronoun(who)}${aux} retenu à bavarder`],
    [`${S}(me|te|lui|nous|vous|leur)\\s+(tient|tiens|tiennent|tenait|tenaient)\\s+la\\s+jambe${E}`, (m, who, verb) => `${({ lui: "le", leur: "les" })[who.toLowerCase()] ?? who} re${verb.toLowerCase()} à bavarder`],
    [`${AVOIR_J}\\s+pété\\s+(?:un\\s+câble|les\\s+plombs|une\\s+durite|un\\s+boulon|un\\s+plomb|une\\s+pile)${E}`, (m, j, aux) => `${j ? "je " : ""}${AVOIR_ETRE[aux.toLowerCase()]} devenu fou`],
    [`${S}(pète|pètes|pètent|péter|pétait|pétais|pétaient|pétera)\\s+(?:un\\s+câble|les\\s+plombs|une\\s+durite|un\\s+boulon|un\\s+plomb|une\\s+pile)${E}`, (m, verb) => ({ pète: "devient fou", pètes: "deviens fou", pètent: "deviennent fous", péter: "devenir fou", pétait: "devenait fou", pétais: "devenais fou", pétaient: "devenaient fous", pétera: "deviendra fou" })[verb.toLowerCase()]],
    [`${S}(je|tu|il|elle|on|nous|vous|ils|elles)\\s+((?:me|m['’]|te|t['’]|lui|nous|vous|leur)\\s*)?(?:fais|fait|faisons|faites|font)\\s+la\\s+(?:tête|gueule)(?!\\s+(?:de|d['’]|du|des|à)${E})${E}`, (m, who, obj) => `${who} ${obj ? `${({ lui: "le", leur: "les" })[obj.trim().toLowerCase()] ?? obj.trim()} ` : ""}${bySubject(who, ["boude", "boudes", "boude", "boudons", "boudez", "boudent"])}`],
    [`${S}(?:faisais|faisait|faisions|faisiez|faisaient)\\s+la\\s+(?:tête|gueule)(?!\\s+(?:de|d['’]|du|des|à)${E})${E}`, (m) => m.toLowerCase().replace(/^fais/, "boud").replace(/\s+la\s+(?:tête|gueule)$/, "")],
    [`${S}(faire|a\\s+fait|ai\\s+fait|as\\s+fait|ont\\s+fait)\\s+la\\s+(?:tête|gueule)(?!\\s+(?:de|d['’]|du|des|à)${E})${E}`, (m, verb) => (/^faire$/i.test(verb) ? "bouder" : `${verb.split(/\s+/)[0]} boudé`)],
    [`${AVOIR_J}${ADV}\\s+le\\s+trac${E}`, asEtre("très nerveux")],
    [`${S}avoir\\s+le\\s+trac${E}`, "être très nerveux"],
    [`${S}(?:(je)\\s+)?(tire|tires|tirent|tirez|tirons|tirer|tirait|tirais|tiraient|tiré)\\s+le\\s+diable\\s+par\\s+la\\s+queue${E}`, (m, je, verb) => `${je ? "j'ai" : ({ tire: "a", tires: "as", tirent: "ont", tirez: "avez", tirons: "avons", tirer: "avoir", tirait: "avait", tirais: "avais", tiraient: "avaient", tiré: "eu" })[verb.toLowerCase()]} du mal à joindre les deux bouts`],
    [`${S}(?:(je)\\s+)?(roule|roules|roulent|roulez|roulons|rouler|roulait|roulais|roulaient)\\s+sur\\s+l['’]or${E}`, (m, je, verb) => `${je ? "je suis" : ({ roule: "est", roules: "es", roulent: "sont", roulez: "êtes", roulons: "sommes", rouler: "être", roulait: "était", roulais: "étais", roulaient: "étaient" })[verb.toLowerCase()]} très riche`],
    [`${S}(?:je\\s+)?n['’]en\\s+(?:mettrais|mettrai|mets|mettrait|mettrions)\\s+pas\\s+(?:ma|la)\\s+main\\s+(?:au\\s+feu|à\\s+couper)${E}`, "je ne le jurerais pas"],
    [`${S}(?:j['’])?en\\s+(?:mettrais|mettrai|mets|mettrait)\\s+(?:ma|la)\\s+main\\s+(?:au\\s+feu|à\\s+couper)${E}`, "j'en suis absolument certain"],
    [`${AVOIR_J}${ADV}\\s+(?:un\\s+)?(?:petit\\s+|bon\\s+|sacré\\s+)?(?:verre|coup)\\s+dans\\s+le\\s+nez${E}`, asEtre("un peu ivre")],
    [`${S}(me|te|se|nous|vous)\\s+(noyer|noie|noies|noient|noyez|noyons|noyait|noyais)\\s+dans\\s+un\\s+verre\\s+d['’]eau${E}`, (m, who, verb) => `${({ me: "m'", te: "t'", se: "s'" })[who.toLowerCase()] ?? `${who} `}${({ noyer: "affoler", noie: "affole", noies: "affoles", noient: "affolent", noyez: "affolez", noyons: "affolons", noyait: "affolait", noyais: "affolais" })[verb.toLowerCase()]} pour un rien`],
    [`${S}(levée?s?|lever|lève|lèves|lèvent|levait|levais)\\s+du\\s+pied\\s+gauche${E}`, "$1 du mauvais pied"],
    [`${S}n['’]y\\s+(suis|es|est|sommes|êtes|sont|était|étais|étaient)\\s+pas\\s+all(é|ée|és|ées)\\s+par\\s+quatre\\s+chemins${E}`, "$1 all$2 droit au but"],
    [`${S}n['’]y\\s+(va|vais|vas|vont|allons|allez|allait|allais|allaient|ira|irai)\\s+pas\\s+par\\s+quatre\\s+chemins${E}`, "$1 droit au but"],
    [`${S}sans\\s+(?:y\\s+)?aller\\s+par\\s+quatre\\s+chemins${E}`, "sans détour"],
    [`${ETRE_J}${ADV}\\s+dans\\s+la\\s+lune${E}`, asAvoir("la tête dans les nuages")],
    [`(?<=${SJ}(?:ai|as|a|avons|avez|ont|avait|avais|avaient|aura|aurai|aurons)\\s+)fait\\s+(?:la\\s+)?grasse\\s+mat(?:inée)?${E}`, "dormi tard"],
    [`${S}(faire|fais|fait|faites|faisons|font|faisait|faisais|faisaient|ferai|fera|ferons)\\s+(?:la\\s+)?grasse\\s+mat(?:inée)?${E}`, (m, verb) => `${({ faire: "dormir", fais: "dors", fait: "dort", faites: "dormez", faisons: "dormons", font: "dorment", faisait: "dormait", faisais: "dormais", faisaient: "dormaient", ferai: "dormirai", fera: "dormira", ferons: "dormirons" })[verb.toLowerCase()]} tard`],
    [`${S}(je|tu|il|elle|on|nous|vous|ils|elles)\\s+(?:ne\\s+|n['’])?(suis|es|est|sommes|êtes|sont|étais|était|étions|étiez|étaient)\\s+pas\\s+(?:très\\s+|vraiment\\s+|trop\\s+)?dans\\s+(?:mon|ton|son|notre|votre|leur|leurs|mes|tes|ses|nos|vos)\\s+assiettes?${E}`, (m, who, verb) => `${who} ${/^ét/i.test(verb) ? bySubject(who, ["ne me sentais", "ne te sentais", "ne se sentait", "ne nous sentions", "ne vous sentiez", "ne se sentaient"]) : bySubject(who, ["ne me sens", "ne te sens", "ne se sent", "ne nous sentons", "ne vous sentez", "ne se sentent"])} pas bien`],
    [`${S}j['’](?:étais|étai)\\s+pas\\s+dans\\s+mon\\s+assiette${E}`, "je ne me sentais pas bien"],
    [`${S}(racont\\p{L}*)\\s+(?:des|de\\s+ces)\\s+(?:salades|bobards|craques|histoires\\s+à\\s+dormir\\s+debout)${E}`, "$1 des mensonges"],
    [`${AVOIR_J}${ADV}\\s+un\\s+(?:sacré\\s+|gros\\s+)?poil\\s+dans\\s+la\\s+main${E}`, asEtre("très paresseux")],
    [`${S}(fait|fais|faites|font|faire|faisait|faisais)\\s+la\\s+sourde\\s+oreille${E}`, "$1 semblant de ne pas entendre"],
    [`${AVOIR_J}${ADV}\\s+la\\s+tête\\s+dans\\s+le\\s+guidon${E}`, asEtre("débordé de travail")],
    [`${S}(mettre|mets|met|mettez|mettons|mettent|mis)\\s+la\\s+charrue\\s+avant\\s+les\\s+b(?:œ|oe)ufs${E}`, "$1 la charrette avant le cheval"],
    [`${S}(mis|mise|mises|mettre|met|mets)\\s+sur\\s+(?:son|mon|ton|leur|notre|votre)\\s+trente(?:-|\\s+)et(?:-|\\s+)un${E}`, (m, verb) => `${({ mis: "habillé", mise: "habillée", mises: "habillées", mettre: "habiller", met: "habille", mets: "habille" })[verb.toLowerCase()]} très élégamment`],
    [`${S}sur\\s+(?:son|mon|ton|leur|notre|votre)\\s+trente(?:-|\\s+)et(?:-|\\s+)un${E}`, "très bien habillé"],
    [`${S}(mettre|mets|met|mettez|mettons|mettent|mis)\\s+de\\s+l['’]eau\\s+dans\\s+(?:son|mon|ton|notre|votre|leur)\\s+vin${E}`, (m, verb) => `${({ mettre: "faire", mets: "fais", met: "fait", mettez: "faites", mettons: "faisons", mettent: "font", mis: "fait" })[verb.toLowerCase()]} des compromis`],
    [`${S}(?:ça|ca|cela)\\s+(?:coule\\s+de\\s+source|saute\\s+aux\\s+yeux|tombe\\s+sous\\s+le\\s+sens)${E}`, "c'est évident"],
    [`${S}(?:une\\s+)?(?:vraie\\s+|sacrée\\s+)?langue\\s+de\\s+vipère${E}`, "une vraie commère"],
    [`${AVOIR_J}${ADV}\\s+la\\s+langue\\s+bien\\s+pendue${E}`, asEtre("très bavard")],
    [`${S}n['’](a|ai|as|ont|avait|avez|avons)\\s+pas\\s+froid\\s+aux\\s+yeux${E}`, (m, aux) => `${AVOIR_ETRE[aux.toLowerCase()]} très audacieux`],
    [`${S}(?:ça|ca|cela)\\s+(me|m['’]|te|t['’]|nous|vous)\\s*(?:donne|a\\s+donné|fait|a\\s+fait)\\s+froid\\s+dans\\s+le\\s+dos${E}`, (m, who) => `ça ${({ "m'": "me", "m’": "me", "t'": "te", "t’": "te" })[who.toLowerCase()] ?? who} donne des frissons`],
    [`${S}(fait|fais|faites|font|faire|faisait)(\\s+(?:pas|plus|jamais))?\\s+la\\s+fine\\s+bouche${E}`, "$1$2 le difficile"],
    [`${S}(?:ne\\s+)?(fais|faites)\\s+pas\\s+la\\s+(?:tête|gueule)${E}`, (m, verb) => (/ites$/i.test(verb) ? "ne boudez pas" : "ne boude pas")],
    [`${S}(vendu|vendre|vend|vends|vendent|vendez)\\s+la\\s+mèche${E}`, (m, verb) => `${({ vendu: "révélé", vendre: "révéler", vend: "révèle", vends: "révèles", vendent: "révèlent", vendez: "révélez" })[verb.toLowerCase()]} le secret`],
    [`${S}(?:se\\s+)?(fait|font|fais|faire|faisons)\\s+la\\s+bise${E}`, (m, verb) => `${/^se/i.test(m) ? "s'" : ""}${({ fait: "embrasse", font: "embrassent", fais: "embrasse", faire: "embrasser", faisons: "embrassons" })[verb.toLowerCase()]} sur la joue`],
    [`(?<=${S}(?:on|nous|je|tu|vous|ils|elles|il|elle)\\s+(?:se\\s+|nous\\s+|vous\\s+)?)(fait|fais|faisons|faites|font|ferai|fera|ferons|ferez|feront)\\s+le\\s+pont(?=\\s+(?:en|ce|du|de|pour|le|à)${E}|\\s*[,.!?]|\\s*$)`, (m, verb) => `${({ fait: "prend", fais: "prends", faisons: "prenons", faites: "prenez", font: "prennent", ferai: "prendrai", fera: "prendra", ferons: "prendrons", ferez: "prendrez", feront: "prendront" })[verb.toLowerCase()]} un long week-end`],
    [`(${PERSON_ETRE}${ADVERBS}\\s+)à\\s+l['’]ouest(?!\\s+(?:de|du|des|d['’])${E})${E}`, (m, before) => `${before}${/complètement|totalement/i.test(before) ? "" : "complètement "}perdu`],
    [`${S}à\\s+la\\s+bonne\\s+franquette${E}`, "sans chichis"],
    [`${S}sur\\s+les\\s+chapeaux\\s+de\\s+roues?${E}`, "à toute vitesse"],
    [`${S}de\\s+(?:mauvais|sale)\\s+poil${E}`, "de mauvaise humeur"],
    [`${S}de\\s+bon\\s+poil${E}`, "de bonne humeur"],
    [`${S}(?:ça|ca)\\s+va\\s+pas\\s+la\\s+tête(?:\\s*,?\\s*non)?(?=\\s*[?!])`, "tu es fou"],
    [`${S}(c['’]est|c['’]était|ce\\s+sera)\\s+(?:vraiment\\s+|trop\\s+|carrément\\s+)?le\\s+pied${E}`, "$1 génial"],
    [`${S}(?:c['’]est|ce\\s+n['’]est)\\s+pas\\s+(?:très\\s+)?terrible${E}`, "ce n'est pas très bien"],
    [`${S}(?:c['’]était|ce\\s+n['’]était)\\s+pas\\s+(?:très\\s+)?terrible${E}`, "ce n'était pas très bien"],
    [`(${S}(?:est|sont|était|étaient|n['’]est|n['’]était|ne\\s+sont)\\s+)pas\\s+(?:très\\s+)?terribles?${E}`, (m, before) => `${before}pas très bien`],
    [`${S}(tu|vous)\\s+(me|m['’]|nous)\\s*(?:fais|faites)\\s+marcher${E}`, (m, who, obj) => `${who} ${who.toLowerCase() === "tu" ? "te moques" : "vous moquez"} de ${/^n/i.test(obj) ? "nous" : "moi"}`],
    [`${S}(m['’]|t['’]|nous|vous|l['’]|les)\\s*(a|as|ont|avez|avait)\\s+mené(e?s?)\\s+en\\s+bateau${E}`, (m, who, aux, end) => `${objectPronoun(who)}${aux} trompé${end}`],
    [`${S}(a|ont)\\s+(?:cassé\\s+sa\\s+pipe|passé\\s+l['’]arme\\s+à\\s+gauche)${E}`, (m, aux) => (aux.toLowerCase() === "a" ? "est mort" : "sont morts")],
    [`${S}(?:casser\\s+sa\\s+pipe|passer\\s+l['’]arme\\s+à\\s+gauche)${E}`, "mourir"],
    [`${S}(jette|jettes|jettent|jeter|jeté|jetez|jetait|jetais)\\s+l['’]argent\\s+par\\s+les\\s+fenêtres${E}`, (m, verb) => `${verb.toLowerCase().replace(/^jett?/, "gaspill")} l'argent`],
    [`${AVOIR_J}\\s+la\\s+main\\s+verte${E}`, (m, j, verb) => `${j ? "j'" : ""}${verb} le pouce vert`],
    [`${S}comme\\s+(?:chien\\s+et\\s+chat|chat\\s+et\\s+chien)${E}`, "comme des chats et des chiens"],
    [`${S}(?:il\\s+)?(?:n['’])?y\\s+a\\s+pas\\s+le\\s+feu(?:\\s+au\\s+lac)?${E}`, "on n'est pas pressés"],
    [`(?<=${SJ}(?:ai|as|a|avons|avez|ont|avait)\\s+)fait\\s+l['’]école\\s+buissonnière${E}`, "manqué l'école volontairement"],
    [`${S}(faire|fais|fait|faites|font)\\s+l['’]école\\s+buissonnière${E}`, (m, verb) => `${({ faire: "manquer", fais: "manques", fait: "manque", faites: "manquez", font: "manquent" })[verb.toLowerCase()]} l'école volontairement`],
    [`${S}bête\\s+comme\\s+(?:ses|ses\\s+deux|mes|tes|leurs)\\s+pieds${E}`, "vraiment très bête"],
    [`${S}haut(e?s?)\\s+comme\\s+trois\\s+pommes${E}`, "tout petit"],
    [`${S}(mettre|mets|met|mettez|mettons|mettent|mis)\\s+les\\s+bouchées\\s+doubles${E}`, (m, verb) => `${({ mettre: "redoubler", mets: "redouble", met: "redouble", mettez: "redoublez", mettons: "redoublons", mettent: "redoublent", mis: "redoublé" })[verb.toLowerCase()]} d'efforts`],
    [`${S}(me|te|se|nous|vous|m['’]|t['’]|s['’])\\s*(?:suis\\s+|es\\s+|est\\s+|sommes\\s+|êtes\\s+|sont\\s+)?(cass\\p{L}*)(\\s+(?:pas|plus|jamais))?\\s+la\\s+tête${E}`, (m) => m.replace(/cass/i, "compliqu").replace(/la\s+tête$/i, "la vie")],
    [`${S}(mettre|mets|met|mettez|mettons|mettent|mis)\\s+le\\s+paquet${E}`, (m, verb) => `${({ mettre: "faire", mets: "fais", met: "fait", mettez: "faites", mettons: "faisons", mettent: "font", mis: "fait" })[verb.toLowerCase()]} un énorme effort`],
    [`${S}pris(e?s?)\\s+la\\s+main\\s+dans\\s+le\\s+sac${E}`, "pris$1 en flagrant délit"],
    [`${S}en\\s+(fait|fais|faire|faites|font|faisait|faisais)\\s+(?:tout\\s+)?(?:un\\s+fromage|un\\s+plat|une\\s+montagne|des\\s+tonnes|des\\s+caisses|des\\s+kilos)${E}`, (m, verb) => ({ fait: "exagère", fais: "exagères", faire: "exagérer", faites: "exagérez", font: "exagèrent", faisait: "exagérait", faisais: "exagérais" })[verb.toLowerCase()]],
    [`${S}(je|tu|il|elle|on)\\s+(mets|met)\\s+les\\s+voiles${E}`, (m, who) => `${who} ${bySubject(who, ["pars", "pars", "part"])}`],
    [`${AVOIR_J}\\s+mis\\s+les\\s+voiles${E}`, (m, j, aux) => `${j ? "je " : ""}${AVOIR_ETRE[aux.toLowerCase()]} parti`],
    [`${S}(s['’]est|se\\s+sont|me\\s+suis|t['’]es)\\s+fait\\s+la\\s+malle${E}`, (m, aux) => `${({ "s'est": "est", "s’est": "est", "se sont": "sont", "me suis": "suis", "t'es": "es", "t’es": "es" })[aux.toLowerCase().replace(/\s+/g, " ")] ?? "est"} parti`],
    [`${S}(lève|lèves|lèvent|lever|levé|levait|levais)\\s+(?:un\\s+peu\\s+trop\\s+|trop\\s+|souvent\\s+|beaucoup\\s+)?le\\s+coude${E}`, (m, verb) => `${({ lève: "boit", lèves: "bois", lèvent: "boivent", lever: "boire", levé: "bu", levait: "buvait", levais: "buvais" })[verb.toLowerCase()]} beaucoup trop d'alcool`],
    [`${AVOIR_J}\\s+une\\s+dent\\s+contre${E}`, (m, j, verb) => `${j ? "j'" : ""}${verb} de la rancune contre`],
    [`${S}tirée?s?\\s+à\\s+quatre\\s+épingles${E}`, "habillé très élégamment"],
    [`${S}qui\\s+vivra\\s+verra${E}`, "on verra bien avec le temps"],
    [`${S}petit\\s+à\\s+petit\\s*,?\\s+l['’]oiseau\\s+fait\\s+son\\s+nid${E}`, "petit à petit, on avance"],
    [`${S}l['’]habit\\s+ne\\s+fait\\s+pas\\s+le\\s+moine${E}`, "il ne faut pas juger les gens sur leur apparence"],
    [`${S}après\\s+la\\s+pluie\\s*,?\\s+(?:vient\\s+)?le\\s+beau\\s+temps${E}`, "les choses finissent toujours par s'arranger"],
    [`${S}qui\\s+se\\s+ressemble\\s+s['’]assemble${E}`, "les oiseaux du même plumage volent ensemble"],
    [`${S}chat\\s+échaudé\\s+craint\\s+l['’]eau\\s+froide${E}`, "après une mauvaise expérience, on devient prudent"],
    [`${S}c['’]est\\s+en\\s+forgeant\\s+qu['’]on\\s+devient\\s+forgeron${E}`, "c'est la pratique qui rend parfait"],
    [`${S}(veut|veux|voulez|veulent|vouloir|voulait)\\s+le\\s+beurre\\s+et\\s+l['’]argent\\s+du\\s+beurre${E}`, "$1 tout avoir"],
    [`${S}(tombé|tombée|tombés|tombées|tomber|tombe|tombons|tombent)\\s+sur\\s+un\\s+os${E}`, (m, verb) => `${({ tomber: "rencontrer", tombe: "rencontre", tombons: "rencontrons", tombent: "rencontrent" })[verb.toLowerCase()] ?? "rencontré"} un problème`],
    [`(?<=${S}(?:on|nous|je|il|elle|ils|elles|tu|vous)\\s+(?:est|sommes|suis|es|êtes|sont)\\s+)rencontré\\s+un\\s+problème`, "tombé sur un problème"],
    [`${S}(?:ça|ca|cela)\\s+me\\s+botte${E}`, "ça me plaît"],
    [`${S}malin(?:e?s?)\\s+comme\\s+un\\s+singe${E}`, "très malin"],
    [`${S}comme\\s+un\\s+poisson\\s+dans\\s+l['’]eau${E}`, "parfaitement à l'aise"],
    [`${S}dormi(?:r|s|t)?\\s+comme\\s+(?:un\\s+loir|une\\s+souche|une\\s+marmotte|un\\s+bébé)${E}`, (m) => m.replace(/comme\s+.+$/i, "comme une bûche")],
    [`${AVOIR_J}${ADV}\\s+les\\s+nerfs${E}`, asEtre("furieux")],
    [`${AVOIR_J}${ADV}\\s+les\\s+boules${E}`, asEtre("très déçu")],
    [`${S}(?:c['’]est|ça\\s+c['’]est)\\s+(?:vraiment\\s+)?le\\s+(?:bouquet|comble|pompon)${E}`, "c'est la goutte de trop"],
    [`${S}il\\s+ne\\s+(?:manquait|manquerait)\\s+plus\\s+que\\s+ça${E}`, "c'était vraiment la dernière chose dont j'avais besoin"],
    [`${AVOIR_J}${ADV}(\\s+eu)?\\s+du\\s+(?:bol|pot|cul)${E}`, (m, j, verb, adv, eu) => `${j ? "j'" : ""}${verb}${adv ?? ""}${eu ?? ""} de la chance`],
    [`${S}pas\\s+de\\s+(?:bol|pot|chance)(?=\\s*[!.,]|\\s*$)`, "quelle malchance"],
    [`${S}(c['’]est|c['’]était|quelle)\\s+(?:la\\s+|une\\s+|vraiment\\s+la\\s+)?galère${E}`, (m, what) => (/^quelle/i.test(what) ? "quel cauchemar" : `${what} très compliqué`)],
    [`${S}(je|j['’]|tu|il|elle|on|nous|vous|ils|elles)\\s*(galère|galères|galèrent|galérons|galérez|galérais|galérait|galérions|galériez|galéraient)${E}`, (m, who, verb) => {
        const past = /ai|ion|iez/i.test(verb.slice(5));
        const forms = past ? ["avais", "avais", "avait", "avions", "aviez", "avaient"] : ["ai", "as", "a", "avons", "avez", "ont"];
        const avoir = bySubject(who, forms);
        return `${/^j/i.test(who) ? "j'" : `${who} `}${avoir} du mal`;
    }],
    [`${SJ}(ai|as|a|avons|avez|ont|avait|avais)\\s+galéré${E}`, "$1 eu du mal"],
    [`${S}(galère|galères|galèrent|galérer|galéré|galérais|galérait|galérons|galérez)${E}`, (m) => ({ galère: "peine", galères: "peines", galèrent: "peinent", galérer: "peiner", galéré: "peiné", galérais: "peinais", galérait: "peinait", galérons: "peinons", galérez: "peinez" })[m.toLowerCase()]],
    [`${S}(je|tu|il|elle|on|nous|vous|ils|elles)\\s+(flippe|flippes|flippent|flippez|flippons)${E}`, (m, who) => `${who.toLowerCase() === "je" ? "j'ai" : `${who} ${bySubject(who, ["ai", "as", "a", "avons", "avez", "ont"])}`} peur`],
    [`${S}(?:ça|ca|cela)\\s+(me|te|nous|vous)\\s+(?:fait|fout)\\s+flipper${E}`, "ça $1 fait peur"],
    [`${S}(flippante?s?)${E}`, (m) => m.toLowerCase().replace(/^flipp/, "effray")],
    [`${S}(je|tu|il|elle|on)\\s+(?:me|m['’]|te|t['’]|se|s['’])\\s*(?:suis|es|est)\\s+fait(e?)\\s+(?:larguer|plaquer|jeter)${E}`, (m, who, e) => `${/^je$/i.test(who) ? "j'ai" : `${who} ${bySubject(who, ["ai", "as", "a"])}`} été largué${e}`],
    [`${S}(m['’]|t['’]|l['’]|nous|vous|les)\\s*(a|as|ont|avez)\\s+largué(e?s?)${E}`, "$1$2 quitté$3"],
    [`${S}(se\\s+faire|me\\s+suis\\s+fait|t['’]es\\s+fait|s['’]est\\s+fait|se\\s+sont\\s+fait|nous\\s+sommes\\s+fait|vous\\s+êtes\\s+fait)\\s+(?:gauler|pécho|choper|serrer)${E}`, "$1 attraper"],
    [`${S}(pécho|péchô|chopé)\\s+(?=(?:une|un|la|le|cette|ce)\\s+(?:meuf|fille|nana|mec|gars|keum|fille|femme|copine|blonde|brune))`, "ramassé "],
    [`${S}(j['’]ai|il\\s+a|elle\\s+a|on\\s+a|tu\\s+as|ils\\s+ont)\\s+pécho${E}`, "$1 séduit quelqu'un"],
    [`${S}(m['’]|t['’]|l['’]|nous|vous|les)\\s*(a|as|ont|avez|avait)\\s+balancée?s?\\s+(?=(?:aux?|à\\s+la|à\\s+l['’])\\s+(?:flics?|keufs?|police|prof|profs|patron|chef|direction|surveillant|parents|gendarmes|douane))`, "$1$2 dénoncé "],
    [`${S}(m['’]|t['’]|l['’]|nous|vous|les|lui|leur)\\s*(a|as|ont|avez|avait)\\s+mis\\s+un\\s+(?:gros\\s+|sacré\\s+|de\\s+ces\\s+)?vent${E}`, (m, who, aux) => `${({ lui: "l'", leur: "les " })[who.toLowerCase()] ?? (/['’]$/.test(who) ? who : `${who} `)}${aux} ignoré`],
    [`${S}(?:me|m['’])\\s*(?:suis|étais)\\s+pris\\s+un\\s+(?:gros\\s+|sacré\\s+|de\\s+ces\\s+)?vent${E}`, "j'ai été ignoré"],
    [`${S}(s['’]est|se\\s+sont|me\\s+suis|t['’]es|nous\\s+sommes|vous\\s+êtes)\\s+(?:pris|mis|pris\\s+une|mis\\s+une)\\s+(?:une\\s+)?(?:de\\s+ces\\s+|grosse\\s+|sacrée\\s+|bonne\\s+|belle\\s+)?(?:cuites?|murges?|caisses?)${E}`, (m, aux) => `${aux} complètement saoulé`],
    [`${S}(prendre|prend|prends|prennent|pris)\\s+une\\s+(?:de\\s+ces\\s+|grosse\\s+|sacrée\\s+|bonne\\s+|belle\\s+)?(?:cuite|murge)${E}`, (m, verb) => ({ prendre: "se saouler", prend: "se saoule", prends: "me saoule", prennent: "se saoulent", pris: "saoulé" })[verb.toLowerCase()]],
    [`${S}(?:se\\s+)?bourrer\\s+la\\s+gueule${E}`, "se saouler"],
    [`(${PERSON_ETRE}${ADVERBS}\\s+)bourrée?s?(?!\\s+(?:de|d['’]|à|aux))${E}`, "$1ivre"],
    [`${S}(?:boulot|job|travail|poste|taf|vie)\\s+pépère${E}`, (m) => m.replace(/\s+pépère$/i, " facile et tranquille")],
    [`${S}(je|tu|il|elle|on)\\s+(?:sature|satures)(?=\\s*(?:[,.!?]|$)|\\s+(?:là|complètement|grave|en\\s+ce\\s+moment)${E})`, (m, who) => `${who} ${bySubject(who, ["suis débordé", "es débordé", "est débordé"])}`],
    [`${S}(?:bande|tas|équipe|paquet)\\s+de\\s+bras\\s+cassés${E}`, (m) => m.replace(/de\s+bras\s+cassés/i, "d'incompétents")],
    [`${S}(?:un|une|des|les|ces|ce|cette)\\s+bras\\s+cassés?${E}`, (m) => (/s$/i.test(m) ? "des nuls" : "un nul")],
    // « une balance » (mouchard) seulement en insulte : « t'es qu'une balance », « sale balance ».
    [`${S}(?:sale|espèce\\s+de)\\s+balance${E}`, (m) => m.replace(/balance$/i, "mouchard")],
    [`(?<=${S}(?:es|est|êtes|sont|était)\\s+(?:qu['’]|vraiment\\s+|juste\\s+)?)une\\s+(?:vraie\\s+|sale\\s+)?balance(?=\\s*[!.,]|\\s*$)`, "un mouchard"],
    [`(?<=qu['’])une\\s+balance(?=\\s*[!.,]|\\s*$)`, "un mouchard"],
    [`${S}pauvre\\s+(con|conne|cons|connes|type|tache|naze|nul)${E}`, (m, word) => `espèce de ${/^conne/i.test(word) ? "connasse" : /^cons$/i.test(word) ? "connards" : "connard"}`],
    [`${S}(?:gros|sale|petit|tête\\s+de)\\s+con${E}`, "connard"],
    [`${S}va\\s+chier${E}`, "va te faire voir"],
    [`${S}lèche-(?:cul|culs|bottes)${E}`, (m) => (/s$/i.test(m) ? "flatteurs" : "flatteur")],
    [`${S}(faire|fais|fait|faites|faisait)\\s+(?:l['’]andouille|le\\s+zouave|le\\s+guignol|le\\s+clown|le\\s+pitre|l['’]imbécile|le\\s+mariole)${E}`, "$1 l'idiot"],
    [`${S}(fais|faites|faire)\\s+gaffe${E}`, (m, verb) => `${verb} attention`],
    [`${S}j['’]en\\s+reviens\\s+pas${E}`, "je n'y crois pas"],
    [`${S}laisse\\s+béton${E}`, "laisse tomber"],
    [`${S}(tomb\\p{L}*)\\s+dans\\s+le\\s+panneau${E}`, "$1 dans le piège"],
    [`${S}(?:il\\s+)?y\\s+a\\s+un\\s+hic${E}`, "il y a un problème"],
    [`${AVOIR_J}${ADV}(\\s+eu)?\\s+une\\s+peur\\s+bleue${E}`, (m, j, verb, adv, eu) => `${j ? "j'" : ""}${verb}${adv ?? ""}${eu ?? ""} terriblement peur`],
    [`${S}(?:ça|ca|cela)\\s+(?:ne\\s+)?(?:me|m['’])\\s*fait\\s+ni\\s+chaud\\s+ni\\s+froid${E}`, "ça m'est complètement indifférent"],
    [`${S}appeler\\s+un\\s+chat\\s+un\\s+chat${E}`, "appeler les choses par leur nom"],
    [`${S}(?:rentré|rentrée|rentrés|revenu|revenue|revenus)\\s+bredouilles?${E}`, (m) => m.replace(/\s+bredouilles?$/i, " les mains vides")],
    [`${S}(?:se\\s+)?tourn(?:er|e|es|ent|ait|ais|ez|ons)\\s+les\\s+pouces${E}`, (m) => m.replace(/(?:se\s+)?tourn\p{L}*\s+les\s+pouces/iu, (v) => (/^se/i.test(v) ? "ne rien faire" : "ne fait rien"))],
    [`(${PERSON_ETRE}${ADVERBS}\\s+)chaud(e?s?)\\s+(?=pour\\s+(?:un|une|aller|faire|venir|sortir|ce|cette)${E})`, "$1partant$2 "],
    [`(?<=^\\s*|[.!?]\\s+)n['’]importe\\s+quoi(?=\\s*[!.]|\\s*$)`, "c'est absurde"],
    [`${S}(?:c['’]est|c['’]était)\\s+(?:vraiment\\s+|complètement\\s+)?n['’]importe\\s+quoi${E}`, (m) => (/était/i.test(m) ? "c'était absurde" : "c'est absurde")],
    [`${S}(${ETRE})\\s+(?:complètement\\s+|vraiment\\s+)?sur\\s+la\\s+paille${E}`, "$1 complètement fauché"],
    [`${S}(travaill\\p{L}*|bûch\\p{L}*|bosse|bossent|bosses|bossait)\\s+comme\\s+(?:un|une|des)\\s+(?:dingues?|fous|fou|folles?|malades?|tarés?|acharnée?s?|brutes?|damnée?s?)${E}`, "$1 extrêmement dur"],
    [`${S}(boi\\p{L}*|bu|buvait|buvais|fume|fumes|fument|fumer|fumait|fumé)\\s+comme\\s+(?:un\\s+trou|une\\s+éponge|un\\s+pompier|une\\s+cheminée|un\\s+sapeur)${E}`, "$1 énormément"],
    [`${S}(tenu|tenir|tiens|tient|tenais|tenait)\\s+la\\s+chandelle${E}`, (m, verb) => `${({ tenu: "été", tenir: "être", tiens: "suis", tient: "est", tenais: "étais", tenait: "était" })[verb.toLowerCase()]} la troisième roue`],
    [`(?<=${SJ}(?:ai|as|a|avons|avez|ont|avait|avais)\\s+)fait\\s+le\\s+pied\\s+de\\s+grue(?=\\s+(?:pendant|depuis|une|deux|trois|\\d)${E})`, "attendu debout"],
    [`(?<=${SJ}(?:ai|as|a|avons|avez|ont|avait|avais)\\s+)fait\\s+le\\s+pied\\s+de\\s+grue${E}`, "attendu très longtemps"],
    [`${S}(fais|fait|faire|faisons|faites|font)\\s+le\\s+pied\\s+de\\s+grue${E}`, (m, verb) => `${({ fais: "attends", fait: "attend", faire: "attendre", faisons: "attendons", faites: "attendez", font: "attendent" })[verb.toLowerCase()]} très longtemps`],
    [`${S}(cass\\p{L}*)\\s+du\\s+sucre\\s+sur\\s+le\\s+dos(?=\\s+(?:de|d['’]|des|du)${E})`, (m, verb) => ({ casse: "dit du mal", casses: "dis du mal", cassent: "disent du mal", casser: "dire du mal", cassé: "dit du mal", cassait: "disait du mal", cassez: "dites du mal" })[verb.toLowerCase()] ?? "dit du mal"],
    [`${AVOIR_J}${ADV}\\s+la\\s+tête\\s+(?:bien\\s+)?sur\\s+les\\s+épaules${E}`, asEtre("très raisonnable")],
    [`${S}n['’](a|ai|as|ont|avait|avez)\\s+pas\\s+(?:sa|ma|ta|leur|la|votre)\\s+langue\\s+dans\\s+(?:sa|ma|ta|leur|la|votre)\\s+poche${E}`, (m, aux) => `${AVOIR_ETRE[aux.toLowerCase()]} très franc`],
    [`${AVOIR_J}\\s+des\\s+fourmis\\s+dans\\s+les\\s+(jambes|pieds|mains|bras|doigts)${E}`, (m, j, verb, part) => `${j ? "j'" : ""}${verb} des picotements dans les ${part}`],
    [`${S}(je|tu|il|elle|on|nous|vous|ils|elles)\\s+(?:me|te|se|nous|vous)\\s+(?:fais|fait|faisons|faites|font)\\s+des\\s+cheveux\\s+blancs${E}`, (m, who) => `${who} ${bySubject(who, ["m'inquiète", "t'inquiètes", "s'inquiète", "nous inquiétons", "vous inquiétez", "s'inquiètent"])} beaucoup`],
    [`${AVOIR_J}${ADV}\\s+une\\s+araignée\\s+au\\s+plafond${E}`, asEtre("un peu fou")],
    [`${S}(?:il\\s+)?y\\s+a\\s+de\\s+l['’]eau\\s+dans\\s+le\\s+gaz${E}`, "il y a des tensions"],
    [`${S}(${ETRE})\\s+aux\\s+petits\\s+soins\\s+(?:pour|avec)${E}`, "$1 très attentionné avec"],
    [`${S}(mis|mettre|met|mets|mettent|mettez)\\s+les\\s+petits\\s+plats\\s+dans\\s+les\\s+grands${E}`, (m, verb) => `${({ mis: "préparé", mettre: "préparer", met: "prépare", mets: "prépare", mettent: "préparent", mettez: "préparez" })[verb.toLowerCase()]} un repas exceptionnel`],
    [`${S}(m['’]|t['’]|lui|nous|vous|leur)\\s*(a|as|ont|avez|ai|avait)\\s+fait\\s+une\\s+(?:fleur|faveur)${E}`, (m, who, aux) => `${/['’]$/.test(who) ? who : `${who} `}${aux} rendu un service`],
    [`${S}(me\\s+suis|t['’]es|s['’]est|nous\\s+sommes|vous\\s+êtes|se\\s+sont)\\s+fait\\s+(?:rouler\\s+dans\\s+la\\s+farine|mener\\s+en\\s+bateau|berner)${E}`, "$1 fait duper"],
    [`${S}(noy\\p{L}*|noie|noies|noient)\\s+le\\s+poisson${E}`, (m, verb) => `${({ noyer: "changer", noie: "change", noies: "changes", noient: "changent", noyé: "changé", noyez: "changez", noyait: "changeait", noyons: "changeons" })[verb.toLowerCase()] ?? "changer"} de sujet`],
    [`${S}(a|ont|ai|as)\\s+pris\\s+la\\s+poudre\\s+d['’]escampette${E}`, (m, aux) => ({ a: "s'est enfui", ont: "se sont enfuis", ai: "me suis enfui", as: "t'es enfui" })[aux.toLowerCase()]],
    [`${S}prendre\\s+la\\s+poudre\\s+d['’]escampette${E}`, "s'enfuir"],
    [`${S}(nous|vous|lui|leur|me|te)\\s+en\\s+(mettre|met|mets|mettent|mis)\\s+plein\\s+la\\s+vue${E}`, (m, who, verb) => `${({ lui: "l'", leur: "les ", me: "m'", te: "t'" })[who.toLowerCase()] ?? `${who} `}${({ mettre: "impressionner", met: "impressionne", mets: "impressionne", mettent: "impressionnent", mis: "impressionné" })[verb.toLowerCase()]}`],
    [`${S}(${ETRE})\\s+(?:tous\\s+)?sur\\s+les\\s+dents${E}`, "$1 très tendu"],
    [`${S}(né|née|nés|nées)\\s+de\\s+la\\s+dernière\\s+pluie${E}`, "$1 d'hier"],
    [`${S}(?:ça|ce|cela)\\s+n['’](?:est|a)\\s+pas\\s+tombé\\s+dans\\s+l['’]oreille\\s+d['’]un\\s+sourd${E}`, "je l'ai bien noté"],
    [`${S}(me|te|lui|nous|vous|leur)\\s+(met|mets|mettent|mettait|mettre|a\\s+mis|ont\\s+mis)\\s+des\\s+bâtons\\s+dans\\s+les\\s+roues${E}`, (m, who, verb) => `${who} ${({ met: "complique", mets: "compliques", mettent: "compliquent", mettait: "compliquait", mettre: "compliquer", "a mis": "a compliqué", "ont mis": "ont compliqué" })[verb.toLowerCase().replace(/\s+/g, " ")]} la tâche`],
    [`${S}(porter|porte|portes|portent|porté|portera|porterai)\\s+le\\s+chapeau${E}`, (m, verb) => `${verb.toLowerCase().replace(/^port/, "endoss")} la responsabilité`],
    [`${S}(${ETRE})\\s+(?:très\\s+|super\\s+|assez\\s+|vraiment\\s+)?à\\s+cheval\\s+sur${E}`, "$1 très strict sur"],
    [`${S}les\\s+bras\\s+m['’]en\\s+tombent${E}`, "je suis stupéfait"],
    [`${S}(perdu|perdre|perd|perds)\\s+le\\s+nord${E}`, "$1 la tête"],
    [`${S}à\\s+côté\\s+de\\s+(?:mes|tes|ses|nos|vos|leurs)\\s+pompes${E}`, "complètement distrait"],
    [`${S}(pète|pètes|pètent|péter)\\s+plus\\s+haut\\s+que\\s+(?:son|ton|mon|leur)\\s+cul${E}`, (m, verb) => ({ pète: "se croit supérieur", pètes: "te crois supérieur", pètent: "se croient supérieurs", péter: "se croire supérieur" })[verb.toLowerCase()]],
    [`${S}(fait|fais|faire|faisait|faisons)\\s+du\\s+stop${E}`, "$1 de l'auto-stop"],
    [`${S}(on\\s+est|je\\s+suis|nous\\s+sommes|ils\\s+sont|elle\\s+est|il\\s+est|tu\\s+es|vous\\s+êtes)\\s+(?:complètement\\s+|vraiment\\s+|un\\s+peu\\s+)?charrette${E}`, "$1 débordé"],
    [`${S}(connais|connaît|connaissent|connaître|connaissez|connaissons)\\s+([^,.!?\\n]{1,40}?)\\s+comme\\s+(?:ma|ta|sa|notre|votre|leur)\\s+poche${E}`, "$1 $2 par cœur"],
    [`${S}(?:(je)\\s+)?(t['’]en\\s+es|s['’]en\\s+est|m['’]en\\s+suis|vous\\s+en\\s+êtes|nous\\s+en\\s+sommes|s['’]en\\s+sont)\\s+(?:tiré|tirée|tirés|sorti|sortie|sortis)\\s+à\\s+bon\\s+compte${E}`, (m, je, who) => `${je ? "j'ai" : ({ "t'en es": "as", "t’en es": "as", "s'en est": "a", "s’en est": "a", "m'en suis": "ai", "m’en suis": "ai", "vous en êtes": "avez", "nous en sommes": "avons", "s'en sont": "ont", "s’en sont": "ont" })[who.toLowerCase().replace(/\s+/g, " ")]} évité le pire`],
    [`${S}(a|ai|as|ont|avait|avez)\\s+eu\\s+la\\s+main\\s+(?:un\\s+peu\\s+|très\\s+|trop\\s+)?lourde\\s+(?:sur|avec)\\s+(?:le|la|les|l['’])\\s*(?=(\\p{L}))`, (m, aux, letter) => `${aux} mis trop ${/[aeéèêiouyh]/i.test(letter) ? "d'" : "de "}`],
    [`${S}grave\\s+(?=(?:fatiguée?s?|contente?s?|bien|cool|stylée?s?|beaux?|belles?|bons?|bonnes?|chaude?s?|déçue?s?|relous?|chiante?s?|drôles?|marrante?s?|faim|soif|envie|peur|mal|énervée?s?|occupée?s?|malades?|en\\s+retard|stressée?s?|heureux|heureuses?|tristes?|nuls?|nulles?|chaud|bizarres?|dégoûtée?s?|saoulée?s?)${E})`, "vraiment "],
    [`${S}trop\\s+(pénibles?|relous?|chiante?s?|nuls?|nulles?|bizarres?|débiles?|top|classe|chelous?|stylée?s?|canons?|chou|choux|adorables?)${E}`, "vraiment $1"],
    [`(?<=${S}tu\\s+es\\s+)sur(?=\\s*[?!.]|\\s*$)`, "sûr"],
    [`${S}(?:un\\s+)?échange\\s+téléphonique${E}`, (m) => (/^un/i.test(m) ? "une conversation téléphonique" : "conversation téléphonique")],
    [`${S}de\\s+Charybde\\s+en\\s+Scylla${E}`, "de mal en pis"],
    [`${S}(payé|payer|paie|paies|paient|payait)\\s+(?:ça\\s+|cela\\s+)?(?:la\\s+peau\\s+(?:du\\s+dos|des\\s+fesses)|les\\s+yeux\\s+de\\s+la\\s+tête|un\\s+bras|une\\s+blinde)${E}`, "$1 une fortune"],
    [`(?<=${SJ}(?:ai|as|a|avons|avez|ont|avait)\\s+)fait\\s+jouer\\s+(ses|mes|tes|leurs|nos|vos)\\s+(?:relations|contacts|connaissances|réseaux?)${E}`, "utilisé $1 contacts"],
    [`${S}faute\\s+de\\s+grives\\s*,?\\s+on\\s+mange\\s+des\\s+merles${E}`, "il faut se contenter de ce qu'on a"],
    [`${S}un\\s+(?:«\\s*)?tiens(?:\\s*»)?\\s+vaut\\s+mieux\\s+que\\s+deux\\s+(?:«\\s*)?tu\\s+l['’]auras(?:\\s*»)?${E}`, "mieux vaut un oiseau dans la main que deux dans les buissons"],
    [`${S}(un|le|son|mon|ton|notre|votre|leur)\\s+pot\\s+de\\s+départ${E}`, (m, det) => `${({ un: "une", le: "la", son: "sa", mon: "ma", ton: "ta" })[det.toLowerCase()] ?? det} fête d'adieu`],
    [`${S}en\\s+PJ${E}`, "en pièce jointe"],
    [`(?<=^\\s*|[.!?]\\s+)bonne\\s+réception(?=\\s*[.!]?\\s*$)`, "bien cordialement"],
    [`${S}(?:ça|ca|il|elle|l['’]appli|le\\s+site|mon\\s+ordi|le\\s+jeu)\\s+(?:bugu?e|buggu?e|bugge|beugue)(?:nt)?${E}`, (m) => m.replace(/\s+\S+$/, " a des bugs")],
    [`${S}(?:la\\s+)?mise\\s+en\\s+prod(?:uction)?${E}`, (m) => (/^la/i.test(m) ? "le déploiement en production" : "déploiement en production")],
    [`${S}en\\s+(?:pleine\\s+)?(?:phase\\s+de\\s+)?recette(?=\\s*[,.!?]|\\s*$|\\s+(?:sur|cette|pour|jusqu)${E})`, "en pleine phase de tests d'acceptation"],
    [`${S}(du|le|au)\\s+front(?=[^.!?\\n]*\\bback\\b)`, "$1 front-end"],
    [`(?<=\\bfront(?:-end)?\\b[^.!?\\n]*)\\b(du|le|au)\\s+back(?![\\p{L}-])`, "$1 back-end"],
    [`${S}(dépassé|dépasser|dépasse|dépassez)\\s+(mon|ton|son|votre|leur|notre|le)\\s+forfait(?:\\s+(?:mobile|internet|data))?${E}`, (m, verb, det) => `${({ dépassé: "utilisé", dépasser: "utiliser", dépasse: "utilise", dépassez: "utilisez" })[verb.toLowerCase()]} tout ${det} forfait de données mobiles`],
    [`${S}en\\s+(me|te|se|nous|vous)\\s+garant${E}`, (m, who) => `en garant ${({ me: "ma", te: "ta", se: "sa", nous: "notre", vous: "votre" })[who.toLowerCase()]} voiture`],
    [`${S}(pris|prendre|prends|prend|eu|récolté|chopé|reçu)\\s+(?:une\\s+prune|un\\s+PV|une\\s+contredanse|un\\s+procès-verbal)${E}`, (m, verb) => `${({ pris: "eu", chopé: "eu", récolté: "eu", prendre: "avoir", prends: "ai", prend: "a" })[verb.toLowerCase()] ?? verb} une amende`],
    [`${S}(des|les|de|gros|plein\\s+de)\\s+bouchons(?=\\s+(?:sur|à|dans|au|entre|ce|depuis|partout)${E}|\\s*[,.!?]|\\s*$)`, "$1 embouteillages"],
    [`${S}(?:le|du|au|sur\\s+le)\\s+périph${E}`, (m) => m.replace(/périph$/i, "périphérique")],
    [`${S}(il\\s+y\\s+a|dans|depuis|d['’]ici|en|pendant)\\s+huit\\s+jours${E}`, "$1 une semaine"],
    [`${S}(il\\s+y\\s+a|depuis|d['’]ici|en|pendant)\\s+quinze\\s+jours${E}`, "$1 deux semaines"],
    [`${S}(s['’]est|se\\s+sont|me\\s+suis|t['’]es|nous\\s+sommes|vous\\s+êtes|on\\s+s['’]est)\\s+tapé(?:e?s?)\\s+(?:un|une)\\s+(?:bon\\s+|gros\\s+|sacré\\s+)?(?:fou\\s+rire|crise\\s+de\\s+rire|barre\\s+de\\s+rire|délire)${E}`, (m, aux) => `${({ "s'est": "a", "s’est": "a", "se sont": "ont", "me suis": "ai", "t'es": "as", "t’es": "as", "nous sommes": "avons", "vous êtes": "avez", "on s'est": "on a", "on s’est": "on a" })[aux.toLowerCase().replace(/\s+/g, " ")]} eu un fou rire`],
    [`${S}(m['’]|t['’]|l['’]|nous|vous|les)\\s*(a|as|ont|avait|avez)\\s+(?:saoulée?s?|soûlée?s?|gonflée?s?|gavée?s?)(?!\\s+(?:de|d['’]|à|au)${E})${E}`, (m, who, aux) => `${objectPronoun(who)}${aux} agacé`],
    [`${S}(?:n['’])?(a|ont|as|avait|ai)\\s+pas\\s+inventé\\s+(?:l['’]eau\\s+chaude|la\\s+poudre|le\\s+fil\\s+à\\s+couper\\s+le\\s+beurre)${E}`, (m, aux) => `${({ a: "n'est", ont: "ne sont", as: "n'es", avait: "n'était", ai: "ne suis" })[aux.toLowerCase()]} pas très malin`],
    [`${S}(un|une|gros|grosse|espèce\\s+de|quel|quelle|sale|des|ces|vrai|vraie)\\s+(?:gros\\s+|vrai\\s+)?nazes?${E}`, (m, det) => `${/^(?:des|ces)$/i.test(det) ? det : /^(?:quel|quelle)$/i.test(det) ? "quel" : "un vrai"} ${/s$/i.test(m) && /^(?:des|ces)$/i.test(det) ? "losers" : "loser"}`],
    [`${S}va\\s+te\\s+faire\\s+voir${E}`, "dégage"],
    [`${S}comme\\s+(?:un|une|des)\\s+malpropres?${E}`, "brutalement"],
    [`${S}koi\\s+(?:de\\s+|2\\s+)?9${E}`, "quoi de neuf"],
    [`${S}quoi\\s+de\\s+9${E}`, "quoi de neuf"],
    [`(?<=${S}tu\\s+es\\s+)ou(?=\\s*\\?)`, "où"],
    [`${S}t\\s+(?:ki|qui)(?=\\s*\\?)`, "tu es qui"],
    [`${S}(qu['’]il|qu['’]elle|qu['’]ils|qu['’]elles|qu['’]on|que\\s+tu|que\\s+vous|que\\s+je|que\\s+nous)\\s+(soit|soient|sois|soyez|soyons)\\s+d['’]accord${E}`, (m, who, verb) => `${who} ${({ soit: "accepte", soient: "acceptent", sois: "acceptes", soyez: "acceptiez", soyons: "acceptions" })[verb.toLowerCase()]}`],
    [`(?<=^\\s*|[.!?—–-]\\s*|[«"“]\\s*)volontiers(?=\\s*[.!]|\\s*$)`, "avec plaisir"],
    [`${S}c['’]est\\s+à\\s+qui\\s+de\\s+(?:jouer|parler|commencer|passer|choisir)(?=\\s*\\?)`, "c'est au tour de qui"],
    [`(?<=(?:cassé|cassée|blessé|blessée|tordu|tordue|foulé|foulée|fait\\s+mal|fracturé|fracturée|luxé|luxée)\\s+[^.!?\\n]{0,30}?)au\\s+(ski|snowboard|surf|judo|patinage|vélo)${E}`, (m, sport) => `en faisant du ${sport}`],
    [`(?<=(?:cassé|cassée|blessé|blessée|tordu|tordue|foulé|foulée|fait\\s+mal|fracturé|fracturée|luxé|luxée)\\s+[^.!?\\n]{0,30}?)au\\s+(foot|football|rugby|tennis|basket|hand|hockey|volley|golf)${E}`, (m, sport) => `en jouant au ${sport}`],
    [`${S}faute\\s+de\\s+(temps|moyens|argent|place|preuves|budget|personnel)${E}`, "par manque de $1"],
    [`${S}(se\\s+prend|se\\s+prenait|te\\s+prends|se\\s+prennent)\\s+pour\\s+le\\s+nombril\\s+du\\s+monde${E}`, (m, verb) => `${({ "se prend": "se croit", "se prenait": "se croyait", "te prends": "te crois", "se prennent": "se croient" })[verb.toLowerCase().replace(/\s+/g, " ")]} le centre du monde`],
    [`${S}(je|tu|il|elle|ils|elles)\\s+(?:ne\\s+|n['’])?(suis|es|est|sont)\\s+pas\\s+(?:encore\\s+)?sortie?s?\\s+de\\s+l['’]auberge${E}`, (m, who) => `ce n'est pas encore fini pour ${({ je: "moi", tu: "toi", il: "lui", elle: "elle", ils: "eux", elles: "elles" })[who.toLowerCase()]}`],
    [`${S}blanc(?:he)?s?\\s+comme\\s+(?:un\\s+linge|un\\s+cachet\\s+d['’]aspirine|neige)${E}`, "très pâle"],
    [`${S}rouges?\\s+comme\\s+(?:une\\s+tomate|une\\s+pivoine|une\\s+écrevisse|un\\s+coquelicot)${E}`, "tout rouge"],
    [`${S}(fait|fais|font|faire|faisait|faisons|faites)\\s+des\\s+pieds\\s+et\\s+des\\s+mains${E}`, "$1 tout son possible"],
    [`${S}comme\\s+sur\\s+des\\s+roulettes${E}`, "parfaitement bien"],
    [`${S}comme\\s+(?:des\\s+)?larrons\\s+en\\s+foire${E}`, "à merveille"],
    [`${S}(?:il\\s+)?fait\\s+un\\s+temps\\s+à\\s+ne\\s+pas\\s+mettre\\s+un\\s+chien\\s+dehors${E}`, "la météo est horrible"],
    [`${S}(?:le\\s+)?ciel\\s+(est|était|sera)\\s+(?:très\\s+)?couvert${E}`, "le ciel $1 très nuageux"],
    [`${S}(?:ça|ca|cela|il|elle)\\s+m['’](?:est|a)\\s+passée?\\s+sous\\s+le\\s+nez${E}`, "ça m'a échappé de justesse"],
    [`${S}le\\s+cadet\\s+de\\s+(mes|tes|ses|nos|vos|leurs)\\s+soucis${E}`, "le moindre de $1 soucis"],
    [`${S}un\\s+(?:sale\\s+)?caractère\\s+de\\s+(?:cochon|chien)${E}`, "un très mauvais caractère"],
    [`${S}(faire|fais|fait|faisons|faites|font)\\s+un\\s+(?:petit\\s+)?somme${E}`, "$1 une sieste"],
    [`${S}(trouvé|trouver|trouve|trouvera)\\s+chaussure\\s+à\\s+(?:son|mon|ton|leur)\\s+pied${E}`, "$1 l'âme sœur"],
    [`${S}(?:j['’])?en\\s+mettrais\\s+ma\\s+main\\s+à\\s+couper${E}`, "j'en suis absolument certain"],
    [`${S}(lâche|lâchent|lâcher|lâchait)\\s+(jamais|pas|plus)\\s+le\\s+morceau${E}`, (m, verb, neg) => `${({ lâche: "abandonne", lâchent: "abandonnent", lâcher: "abandonner", lâchait: "abandonnait" })[verb.toLowerCase()]} ${neg}`],
    [`${AVOIR_J}${ADV}\\s+la\\s+tête\\s+dure${E}`, asEtre("très têtu")],
    [`${S}(?:un|une|vrai|vraie)\\s+(?:vrai\\s+)?dure?\\s+à\\s+cuire${E}`, "une personne très coriace"],
    [`${S}(?:ça|ca|cela|ton\\s+histoire|son\\s+histoire|cette\\s+histoire)\\s+ne\\s+tient\\s+pas\\s+debout${E}`, (m) => m.replace(/\s*ne\s+tient\s+pas\s+debout$/i, " n'a aucun sens")],
    [`${S}(je|on|il|elle|tu)\\s+ne\\s+(?:sais|sait)\\s+plus\\s+où\\s+donner\\s+de\\s+la\\s+tête${E}`, (m, who) => `${who} ${bySubject(who, ["suis", "es", "est"])} complètement débordé`],
    [`${S}(a|ont|ai|as|avait)\\s+filé\\s+à\\s+l['’]anglaise${E}`, (m, aux) => `${({ a: "est", ont: "sont", ai: "suis", as: "es", avait: "était" })[aux.toLowerCase()]} parti sans dire au revoir`],
    [`${S}(c['’]est|c['’]était)\\s+la\\s+croix\\s+et\\s+la\\s+bannière${E}`, "$1 très compliqué"],
    [`${S}(roule|roules|roulent|roulait)\\s+des\\s+mécaniques${E}`, (m, verb) => ({ roule: "se vante", roules: "te vantes", roulent: "se vantent", roulait: "se vantait" })[verb.toLowerCase()]],
    [`${AVOIR_J}${ADV}\\s+(?:une\\s+|la\\s+)?langue\\s+de\\s+bois${E}`, (m, j, verb) => `${j ? "je " : ""}${({ a: "parle", ai: "parle", as: "parles", avons: "parlons", avez: "parlez", ont: "parlent", avait: "parlait", avais: "parlais", avaient: "parlaient" })[verb.toLowerCase()] ?? "parle"} pour ne rien dire`],
    [`${S}(pionc|roupill)(er|e|es|ent|é|ais|ait|ons|ez)${E}`, (m, stem, ending) => ({ er: "dormir", e: "dort", es: "dors", ent: "dorment", é: "dormi", ais: "dormais", ait: "dormait", ons: "dormons", ez: "dormez" })[ending.toLowerCase()]],
    [`${S}(me|te|se|nous|vous)\\s+pieut(er|e|es|ent|ons|ez)${E}`, (m, who, ending) => `${who} couch${ending}`],
    [`${S}(je|tu|il|elle|on|nous|vous|ils|elles)\\s+(?:glande|glandes|glandent|glandons|glandez|glandais|glandait)${E}`, (m, who) => `${who} ${bySubject(who, ["ne fais rien", "ne fais rien", "ne fait rien", "ne faisons rien", "ne faites rien", "ne font rien"])}`],
    [`${S}glander${E}`, "ne rien faire"],
    [`${S}(me|m['’]|te|lui|nous|vous|leur)\\s*taxer\\s+(?=(?:une|un|des|deux|trois|quelques|\\d)${E})`, (m, who) => `${({ "m'": "me", "m’": "me" })[who.toLowerCase()] ?? who} donner `],
    [`${S}(squatte|squattes|squattent|squatter|squatté|squattons|squattez)\\s+chez${E}`, (m, verb) => `${({ squatte: "loge", squattes: "loges", squattent: "logent", squatter: "loger", squatté: "logé", squattons: "logeons", squattez: "logez" })[verb.toLowerCase()]} chez`],
    [`${S}(a|ai|as|ont|avait|avez)\\s+été\\s+pistonnée?s?${E}`, "$1 utilisé ses contacts"],
    [`${S}(?:grâce\\s+au|par)\\s+piston${E}`, "grâce à ses contacts"],
    [`${S}(c['’]est|c['’]était)\\s+(?:trop\\s+|vraiment\\s+)?le\\s+feu(?=\\s*[,.!?]|\\s*$)`, "$1 génial"],
    [`${S}(?:ça|ca)\\s+(?:déchire|claque|envoie\\s+du\\s+lourd|envoie\\s+du\\s+pâté)(?:\\s+grave)?(?=\\s*[,.!?]|\\s*$)`, "c'est génial"],
    [`${S}(c['’]est|c['’]était)\\s+(?:trop\\s+|vraiment\\s+)?mortel(?:le)?(?=\\s*[,.!?]|\\s*$)`, "$1 génial"],
    [`${S}j['’]hallucine(?:\\s+complètement)?${E}`, "je n'arrive pas à y croire"],
    [`${S}(?:t['’]|tu\\s+)abuses${E}`, "tu exagères"],
    [`${S}vous\\s+abusez(?!\\s+(?:de|d['’]))${E}`, "vous exagérez"],
    [`${S}(tu\\s+déconnes|vous\\s+déconnez|je\\s+déconne|il\\s+déconne|elle\\s+déconne)(?=\\s*[,.!?]|\\s*$)`, (m) => ({ "tu déconnes": "tu plaisantes", "vous déconnez": "vous plaisantez", "je déconne": "je plaisante", "il déconne": "il plaisante", "elle déconne": "elle plaisante" })[m.toLowerCase().replace(/\s+/g, " ")]],
    [`${S}(l['’]imprimante|le\\s+PC|l['’]ordi|l['’]ordinateur|le\\s+wifi|le\\s+wi-fi|la\\s+box|internet|mon\\s+téléphone|le\\s+site|l['’]appli|ça|ca)\\s+déconne${E}`, "$1 ne marche pas bien"],
    [`${S}sans\\s+(?:déc|dec|déconner|déconner|blague|rire)(?=\\s*[,.!?]|\\s*$)`, "sérieusement"],
    [`${S}(?:on\\s+)?(m['’]|t['’]|lui|nous|vous|leur)\\s*(a|ont|as)\\s+(?:piqué|chipé|tiré|fauché)\\s+(?=(?:mon|ma|mes|ton|ta|tes|son|sa|ses|notre|nos|votre|vos|leur|leurs)${E})`, (m, who, aux) => `${/^on/i.test(m) ? "on " : ""}${/['’]$/.test(who) ? who : `${who} `}${aux} volé `],
    [`${S}(une|quelle|sale|vraie|cette|espèce\\s+d['’])\\s*ordure${E}`, (m, det) => `${({ une: "un", quelle: "quel", sale: "sale", vraie: "vrai", cette: "ce" })[det.toLowerCase()] ?? "espèce de"} salaud`],
    [`${S}(?:gros|grosse)\\s+(?:lard|vache|tas)${E}`, "gros porc"],
    [`${S}(un|une|qu['’]un|qu['’]une|espèce\\s+de|bande\\s+de|pauvre|sale|des|ces)\\s*minables?(?=\\s*[,.!?]|\\s*$)`, (m, det) => `${/^qu/i.test(det) ? "qu'un" : /^(?:des|ces|bande\s+de)$/i.test(det) ? det : /^une$/i.test(det) ? "un" : det} ${/^(?:des|ces|bande\s+de)$/i.test(det) ? "losers" : "loser"}`],
    [`${S}(?:un|une|vraiment|trop|complètement|super|vieux)\\s+ringarde?s?${E}`, (m) => (/^une?\s/i.test(m) ? "quelqu'un de démodé" : "complètement démodé")],
    [`${S}(?:un|une|vrai|vraie|sacré|gros)\\s+(?:vrai\\s+)?beauf${E}`, "un type vraiment vulgaire"],
    [`${S}(un|le|des|les|ce|mon|ton)\\s+(?:super\\s+|vrai\\s+|très\\s+)?bons?\\s+plans?${E}`, (m, det) => `${({ un: "une", le: "la", des: "des", les: "les", ce: "cette", mon: "ma", ton: "ta" })[det.toLowerCase()]} ${/^(?:des|les)$/i.test(det) ? "bonnes affaires" : "bonne affaire"}`],
    [`${S}(est|sont|était|étaient|suis|es|sommes|êtes)\\s+(?:complètement\\s+)?dans\\s+les\\s+choux${E}`, (m, verb) => `${({ est: "n'a", sont: "n'ont", était: "n'avait", étaient: "n'avaient", suis: "n'ai", es: "n'as", sommes: "n'avons", êtes: "n'avez" })[verb.toLowerCase()]} plus aucune chance`],
    [`${S}(?:une\\s+)?(?:vraie\\s+)?bonne\\s+pâte${E}`, "une personne très gentille"],
    [`${S}(?:la|cette)\\s+note\\s+(?=(?:du|de\\s+l['’]|au)\\s+(?:restaurant|resto|hôtel|bar|café)${E}|(?:était|est|a\\s+été|sera)\\s+(?:très\\s+|un\\s+peu\\s+|vraiment\\s+)?(?:salée|élevée|chère|corsée)${E})`, "la facture "],
    [`(?<=(?:addition|facture|note|douloureuse)[^.!?\\n]{0,30}(?:était|est|a\\s+été|sera)\\s+)(?:très\\s+|un\\s+peu\\s+|vraiment\\s+)?salée${E}`, "très chère"],
    [`${S}d['’]astreinte${E}`, "de garde"],
    [`${S}heures?\\s+sup(?![\\p{L}])`, (m) => (/^heures/i.test(m) ? "heures supplémentaires" : "heure supplémentaire")],
    [`${S}(?:une|la|votre|deuxième|troisième|dernière)?\\s*relances?\\s+de\\s+paiement${E}`, (m) => m.replace(/relances?\s+de\s+paiement/i, (r) => (/^relances/i.test(r) ? "rappels de paiement" : "rappel de paiement"))],
    [`(?<=(?:pleut|pluie|pleuvoir|averse|pleuvait)[^.!?\\n]{0,40})un\\s+pépin${E}`, "un parapluie"],
    [`${S}une\\s+(?:petite\\s+|grosse\\s+|bonne\\s+)?bouffe${E}`, "un repas"],
    [`${S}(on\\s+s['’]est|nous\\s+nous\\s+sommes|je\\s+me\\s+suis|ils\\s+se\\s+sont|elles\\s+se\\s+sont|tu\\s+t['’]es)\\s+fait\\s+un\\s+(ciné|cinéma|resto|restaurant|bowling|karaoké|concert|musée)${E}`, (m, who, what) => `${({ "on s'est": "on est allés", "on s’est": "on est allés", "nous nous sommes": "nous sommes allés", "je me suis": "je suis allé", "ils se sont": "ils sont allés", "elles se sont": "elles sont allées", "tu t'es": "tu es allé", "tu t’es": "tu es allé" })[who.toLowerCase().replace(/\s+/g, " ")]} ${({ ciné: "au cinéma", cinéma: "au cinéma", resto: "au restaurant", restaurant: "au restaurant", bowling: "au bowling", karaoké: "au karaoké", concert: "à un concert", musée: "au musée" })[what.toLowerCase()]}`],
    [`(?<=(?:coûte|coûtait|coûté|coûter|coûtent|prêter|prête|filer|file|payé|payer|paie|vaut|valait|gagné|gagne|donne|donné|rends|rendre|dois|doit|demande|pour|à)[^.!?\\n]{0,20}?)(\\d+|un|deux|trois|quatre|cinq|six|sept|huit|neuf|dix|vingt|trente|cinquante|cent|mille|quelques)\\s+balles${E}`, "$1 euros"],
    [`${S}(\\d+|un|deux|trois|quatre|cinq|six|sept|huit|neuf|dix|vingt|trente|cinquante|cent|mille|quelques)\\s+balles(?=\\s+(?:à\\s+me\\s+prêter|à\\s+prêter|à\\s+me\\s+filer|pour\\s+(?:le|la|un|une|manger|boire)|chacun|par\\s+mois|par\\s+jour|par\\s+personne|de\\s+l['’]heure|l['’]heure)${E})`, "$1 euros"],
    [`${S}magne-toi${E}`, "dépêche-toi"],
    [`${S}magnez-vous${E}`, "dépêchez-vous"],
    [`${S}(je|j['’]|tu|il|elle|on|nous|vous|ils|elles)\\s*(ai|as|a|avons|avez|ont|avais|avait)\\s+plus\\s+(un|une|aucun|aucune|rien|personne|le\\s+temps|envie|faim|soif|peur|le\\s+choix|la\\s+force|d['’]idée)${E}`, (m, who, aux, what) => `${/^j/i.test(who) ? "je" : who} n'${aux} plus ${what}`],
    [`${S}on\\s+se\\s+voit\\s+toujours\\s+(?=(?:samedi|dimanche|lundi|mardi|mercredi|jeudi|vendredi|demain|ce\\s+soir|ce\\s+week-end|cet\\s+après-midi)${E})`, "c'est toujours prévu "],
    [`${S}(m['’]|t['’]|l['’]|nous|vous|les)\\s*(a|as|ont|avez|avait)\\s+grillée?s?${E}`, (m, who, aux) => `${objectPronoun(who)}${aux} surpris`],
    [`${S}(?:c['’]est|quelle|c['’]était)\\s+la\\s+(?:hess|dèche|misère)${E}`, (m) => (/était/i.test(m) ? "j'étais fauché" : "je suis fauché")],
    [`${S}(s['’]est|se\\s+sont|me\\s+suis|t['’]es|nous\\s+sommes|vous\\s+êtes|on\\s+s['’]est)\\s+embrouillée?s?(?=\\s+(?:pour|avec|à\\s+cause)${E})`, (m, aux) => `${aux} disputés`],
    [`(?<=${S}pour\\s+)une\\s+connerie${E}`, "une bêtise"],
    [`${S}(faire|fais|fait|faites|faisait)\\s+le\\s+malin${E}`, (m, verb) => `${({ faire: "jouer", fais: "joues", fait: "joue", faites: "jouez", faisait: "jouait" })[verb.toLowerCase()]} au plus malin`],
    [`${S}(tu\\s+es|vous\\s+êtes|t['’]es)(${ADVERBS})\\s+lourde?s?(?=\\s*(?:[,.!?]|$)|\\s+(?:là|avec|quand)${E})`, "$1$2 pénible"],
    [`${S}(?:un|une|vrai|vraie|quel|sacré|gros)\\s+(?:vrai\\s+|gros\\s+)?boulet${E}`, "un vrai poids mort"],
    [`${AVOIR_J}${ADV}\\s+(?:la|une)\\s+(?:sacrée\\s+|bonne\\s+|grosse\\s+)?crève${E}`, (m, j, verb, adv) => `${j ? "j'" : ""}${verb}${adv ?? ""} un gros rhume`],
    [`${S}(?:ça|ca|sa)\\s+(?:me|m['’])\\s*(?:saoule|soûle|gave|gonfle|énerve|agace)\\s+de\\s+`, "je déteste "],
    [`${S}(s['’]est|se\\s+sont|me\\s+suis|t['’]es)\\s+pris\\s+une\\s+(?:sacrée\\s+|belle\\s+|grosse\\s+)?veste${E}`, (m, aux) => `${({ "s'est": "a", "s’est": "a", "se sont": "ont", "me suis": "ai", "t'es": "as", "t’es": "as" })[aux.toLowerCase().replace(/\s+/g, " ")]} été rejeté`],
    [`${S}(?:une\\s+)?bande\\s+de\\s+nazes${E}`, "bande de losers"],
    [`${S}(me|m['’]|te|lui|nous|vous|leur)\\s*faire\\s+suivre${E}`, (m, who) => `${({ "m'": "me", "m’": "me" })[who.toLowerCase()] ?? who} transférer`],
    [`${S}(mon|ton|son|votre|leur|un|en|l['’]|cet)\\s*arrêt\\s+de\\s+travail${E}`, (m, det) => `${/['’]$/.test(det) ? det : `${det} `}arrêt maladie`],
    [`(?<=${S}(?:colis|paquet|commande|livraison|lettre|courrier|meuble|article|recommandé)\\s+)(devait|devrait|doit|aurait\\s+dû|va)\\s+arriver${E}`, "$1 être livré"],
    [`${S}(mon|le|un|ton|votre|ce|du)\\s+prélèvement(?!\\s+(?:sanguin|de\\s+sang|d['’]échantillon|à\\s+la\\s+source|de\\s+salive))${E}`, "$1 prélèvement automatique"],
    [`${S}(fait|faire|faites|fais)\\s+opposition\\s+(?:sur|à)\\s+(ma|ta|sa|votre|notre|leur|la|cette|mon|ton|son)\\s+(carte|chèque|carte\\s+bancaire|carte\\s+bleue)${E}`, "$1 bloquer $2 $3"],
    [`(?<=${S}(?:à|vers|il\\s+est|il\\s+était|dès|avant|après|jusqu['’]à|entre)\\s+)(${FR_HOUR_WORDS}|vingt\\s+et\\s+une|vingt-et-une)\\s+heures?\\s+(cinquante-cinq|cinquante|quarante-cinq|quarante|trente-cinq|trente|vingt-cinq|vingt|quinze|dix|cinq)${E}`, (m, h, minutes) => {
        const word = h.toLowerCase().replace(/\s+/g, "-");
        const value = word === "vingt-et-une" ? 21 : FR_HOURS[word] ?? Number(word);
        const mm = { cinq: 5, dix: 10, quinze: 15, vingt: 20, "vingt-cinq": 25, trente: 30, "trente-cinq": 35, quarante: 40, "quarante-cinq": 45, cinquante: 50, "cinquante-cinq": 55 }[minutes.toLowerCase()];
        return Number.isFinite(value) && value <= 23 ? `${value}:${String(mm).padStart(2, "0")}` : m;
    }],
    // --- Argot et familier (verbes) ---
    [`${S}(bousill\\p{L}*)${E}`, (m) => m.toLowerCase().replace(/^bousill/, "abîm")],
    [`(?<=${S}(?:ma|ta|sa|leur|notre|votre|nouvelle|vieille|grosse|belle)\\s+)caisse(?=\\s*(?:[,.!?]|$)|\\s+(?:neuve|garée|rayée|toute\\s+neuve|devant\\s+chez|de\\s+sport)${E})`, "voiture"],
    [`(?<=${S}(?:on\\s+se\\s+fait|on\\s+se\\s+mange|se\\s+faire|manger|mange|prendre|prend|on\\s+prend|je\\s+prends|un\\s+petit)\\s+)un\\s+grec${E}`, "un kebab"],
    [`${S}piger${E}`, "comprendre"],
    [`${S}(pigé|pige|piges|pigez|pigent)${E}`, (m) => ({ pigé: "compris", pige: "comprends", piges: "comprends", pigez: "comprenez", pigent: "comprennent" })[m.toLowerCase()]],
    [`${S}(mat(?:er|e|es|ent|é|ais|ait))\\s+(?=(?:un|une|le|la|les|des|ce|cette|mon|ton|son)\\s+(?:film|série|séries|match|télé|vidéo|vidéos|épisode|émission|filles|mecs|meufs)${E})`, (m, verb) => `${verb.toLowerCase().replace(/^mat/, "regard")} `],
    // --- Langage SMS et oral ---
    [`${S}(le\\s+temps|tps)\\s+(?:la|là)(?=\\s*[,.!?]|\\s*$)`, "le temps maintenant"],
    [`${S}(?:ça|ca|sa)\\s+(?:ne\\s+)?capte\\s+(?:pas|plus|rien|mal)${E}`, "je n'ai pas de signal"],
    [`${S}bien\\s+ou\\s+quoi(?=\\s*\\?)`, "comment ça va"],
    [`${S}(?:ça|ca|sa)\\s+va\\s+ou\\s+quoi(?=\\s*\\?)`, "comment ça va"],
    [`${S}(viens|venez|passe|passez)\\s+à\\s+la\\s+maison(?=\\s*[!.,]|\\s*$|\\s+(?:ce|demain|samedi|dimanche|si|quand|après)${E})`, "$1 chez moi"],
    [`(?<=^\\s*|[.!?]\\s+)petite\\s+question(?=\\s*[:,!?.])`, "une question rapide"],
    [`${S}trop\\s+(fier|fière|fiers|fières|heureux|heureuse|heureuses|triste|tristes|déçu|déçue|fatigué|fatiguée|content|contente|pressé|pressée|impatient|impatiente)\\s+(?=de|d['’]|que|qu['’])`, "tellement $1 "],
    [`${S}(?:la\\s+)?double\\s+authentification${E}`, "l'authentification à deux facteurs"],
    [`${S}(?:la\\s+)?double\\s+(?:facteur|vérification)${E}`, "l'authentification à deux facteurs"],
    // --- Faux amis et vie courante ---
    [`${S}éventuellement${E}`, "peut-être"],
    [`${S}de\\s+la\\s+monnaie\\s+sur\\s+(?=\\d)`, "de la monnaie pour "],
    [`${S}(passé|passer|passe|passes|passera|passerai|repasser|repasse)\\s+(mon|ton|son|le|notre|votre|leur)\\s+permis(?:\\s+de\\s+conduire)?${E}`, (m, verb, det) => `${({ passé: "fait", passer: "faire", passe: "fais", passes: "fais", passera: "fera", passerai: "ferai", repasser: "refaire", repasse: "refais" })[verb.toLowerCase()]} ${det.toLowerCase() === "le" ? "l'" : `${det} `}examen de conduite`],
    [`${S}(\\d+|un|deux|trois|quatre|cinq|six|sept|huit|neuf|dix|quelques|plusieurs)\\s+kilos${E}`, "$1 kilogrammes"],
    [`${S}un\\s+kilo(?=\\s+(?:de|d['’])|\\s*[,.!?]|\\s*$)`, "un kilogramme"],
    [`(?<=^\\s*|[.!?,;]\\s+)on\\s+sonne(?:\\s+à\\s+la\\s+porte)?(?=\\s*[,.!?;]|\\s+[-—])`, "quelqu'un sonne à la porte"],
    [`${S}se\\s+boi(t|vent)\\s+(?:bien\\s+|très\\s+)?(?:frais|fraîche|fraîches|froid|froids)${E}`, (m, ending) => (ending === "t" ? "doit être servi bien froid" : "doivent être servis bien froids")],
    [`${S}(vous\\s+êtes|vous\\s+serez|vous\\s+étiez|on\\s+est|on\\s+sera|on\\s+était|nous\\s+sommes|nous\\s+serons|ils\\s+sont|elles\\s+sont|ils\\s+seront)\\s+combien(?=\\s*\\?)`, (m, who) => `combien de personnes ${({ "vous êtes": "êtes-vous", "vous serez": "serez-vous", "vous étiez": "étiez-vous", "on est": "sommes-nous", "on sera": "serons-nous", "on était": "étions-nous", "nous sommes": "sommes-nous", "nous serons": "serons-nous", "ils sont": "sont-ils", "elles sont": "sont-elles", "ils seront": "seront-ils" })[who.toLowerCase().replace(/\s+/g, " ")]}`],
    [`${S}(le|un|mon|faire\\s+le|fait\\s+le|fais\\s+le|refaire\\s+le)\\s+plein(?=\\s+(?:chez|à|au|ce|hier|aujourd|avant)${E}|\\s*[,.!?]|\\s*$)`, "$1 plein d'essence"],
    [`${S}(range|rangez|ranger|rangeons|rangé|ranges)\\s+(?=(?:ta|votre|sa|ma|leur|notre|la|tes|vos|ses|mes|leurs|les)\\s+(?:chambres?|bureau|pièce|maison|appartement|salle\\s+de\\s+jeux|placard)${E})`, (m, verb) => `${({ range: "nettoie", rangez: "nettoyez", ranger: "nettoyer", rangeons: "nettoyons", rangé: "nettoyé", ranges: "nettoies" })[verb.toLowerCase()]} `],
    [`${SJ}(ai|as|a|avons|avez|ont)\\s+pris\\s+froid${E}`, "$1 attrapé un rhume"],
    [`${S}prendre\\s+froid${E}`, "attraper un rhume"],
    [`${S}(batt\\p{L}*|mont\\p{L}*|fouett\\p{L}*)\\s+(les|des|deux|trois|quatre|\\d+)\\s+blancs(?:\\s+d['’](?:œ|oe)ufs?)?\\s+en\\s+neige(?:\\s+(?:bien\\s+|très\\s+)?ferme)?${E}`, "$1 $2 blancs d'œufs jusqu'à ce qu'ils soient fermes"],
    [`${S}(raté|manqué|loupé|perdu|gagné|évité|échappé|réussi)([^.!?,\\n]{0,40}?)\\s+de\\s+peu(?=\\s*[,.!?;]|\\s*$)`, "$1$2 de justesse"],
    [`${S}(le|un|du|au|en|ce|mon|notre|leur|les|des|ces)\\s+car(s?)(?![\\p{L}\\p{N}'’-])(?!\\s+(?:je|tu|il|elle|on|nous|vous|ils|elles|c['’]|ça|j['’]|la|le|les)${E})`, (m, det, s) => `${({ le: "l'", du: "de l'", au: "à l'", ce: "cet" })[det.toLowerCase()] ?? `${det} `}autocar${s}`],
    // --- Bureau, banque, informatique ---
    [`${S}(mon|ma|ton|ta|son|sa|notre|votre|leur|le|la|du|au|un|une|mes|tes|ses|nos|vos|leurs|les|des)\\s+N\\s*\\+\\s*1(?![\\p{N}])`, (m, det) => `${det} ${/s$/i.test(det) ? "responsables" : "responsable"}`],
    [`${S}visio(s?)${E}`, "visioconférence$1"],
    [`${S}(mes|tes|ses|nos|vos|leurs|les|des|en|de|mes\\s+premiers|mes\\s+prochains)\\s+congés(?!\\s+(?:payés|maladie|maternité|paternité|parental|sans\\s+solde|sabbatiques?))${E}`, "$1 vacances"],
    [`${S}(un|une|des|mes|deux|trois|\\d+)\\s+RTT${E}`, (m, det) => `${det} ${/^(un|une)$/i.test(det) ? "jour" : "jours"} de congé`],
    [`${S}(boucl\\p{L}*)\\s+(?=(?:ce|le|un|mon|ton|son|notre|votre|leur|les|mes|ces|cette|la)\\s+(?:dossiers?|projets?|rapport|budget|travail|chantier|affaire|mission|présentation)${E})`, (m, verb) => `${verb.toLowerCase().replace(/^boucl/, "termin")} `],
    [`${S}(?:un|l['’]|cet|son|mon|votre|d['’])\\s*avis\\s+de\\s+passage${E}`, (m) => m.replace(/avis\s+de\s+passage/i, "avis de livraison")],
    [`${S}(est|suis|es|sont|était|sera|être|soit|reste|restera)\\s+(?:à|a|en)\\s+découvert${E}`, "$1 dans le rouge"],
    [`${S}compost(er|ez|e|es|é|ée|és|ées|ons|ent)\\s+(?=(?:votre|ton|son|le|mon|leur|vos|tes|les|ses|mes|leurs|un|son)\\s+(?:billets?|tickets?|titres?\\s+de\\s+transport)${E})`, "valid$1 "],
    [`(?<=(?:mise\\s+à\\s+jour|mises\\s+à\\s+jour|modifications?|changements?|paramètres?|réglages?)[^.!?\\n]{0,30}?)(soit|soient|est|sont|sera|seront)\\s+pris(e?s?)\\s+en\\s+compte${E}`, "$1 appliqué$2"],
    [`${S}je\\s+vous\\s+saurais\\s+gré\\s+de\\s+(?:bien\\s+vouloir\\s+)?`, "je vous serais reconnaissant de "],
    [`${S}(contacter|contacte|écrire|écris|appeler|appelle|joindre|écrivons|contactons)\\s+de\\s+la\\s+part\\s+de${E}`, "$1 au nom de"],
    [`(?<![\\p{L}\\p{N}_'’]|(?:la|le|les|une|un|en|de|sur|à|au|des|ma|ta|sa|cette|du)\\s)(lun|mar|mer|jeu|ven|sam|dim)\\.(?=\\s*(?:[-–—/]|au\\s|à\\s|\\d))`, (m, day) => ({ lun: "lundi", mar: "mardi", mer: "mercredi", jeu: "jeudi", ven: "vendredi", sam: "samedi", dim: "dimanche" })[day.toLowerCase()]],
    [`(?<=^\\s*(?:coucou|salut|bonjour|bonsoir|hello|hey|yo|wesh))\\s*,?\\s*(?:ça|ca|sa)\\s+va(?=\\s*\\?)`, ", comment ça va"],
    [`(?<=^\\s*|[.!?]\\s+)rendez-vous\\s+(?=\\d{1,2}\\s?h(?![\\p{L}]))`, "on se retrouve à "],
    [`(?<=^\\s*|[.!?]\\s+)(on\\s+se\\s+retrouve|on\\s+se\\s+voit|retrouve-moi|retrouvez-moi)\\s+(?=\\d{1,2}\\s?h(?![\\p{L}]))`, "$1 à "],
    // « Ce dernier retard » : le modèle comprend « le dernier » (« the last one ») et perd le nom.
    [`(?<=^\\s*|[.!?]\\s+)(ce|cette)\\s+(dernier|dernière)\\s+(?=(?:retard|incident|problème|bug|oubli|erreur|panne|mensonge|coup|rebondissement|échec|refus|message|mail|courriel|appel|épisode)${E})`, (m, det) => `${det} nouve${/^cette$/i.test(det) ? "lle" : "au"} `],
    [`${S}(il|elle|tu|vous|ils|elles|ce\\s+mec|cette\\s+meuf|ce\\s+type)\\s+(?:me|m['’])\\s*(soule|saoule|soûle|gave|gonfle|saoulent|soûlent|soulent|gavent|gonflent)${E}`, (m, who, verb) => `${who} ${/nt$/i.test(verb) ? "me tapent" : /^vous$/i.test(who) ? "me tapez" : /^tu$/i.test(who) ? "me tapes" : "me tape"} sur les nerfs`],
    // --- Heures à la française ---
    // Midi et minuit sont toujours des heures ; « deux heures et demie » seulement après « à », « il
    // est », « vers »… (« pendant deux heures et demie » est une durée).
    [`${S}(midi|minuit)\\s+(et\\s+quart|et\\s+demie?|moins\\s+le\\s+quart|moins\\s+vingt-cinq|moins\\s+vingt|moins\\s+dix|moins\\s+cinq)${E}`, frenchClock],
    [`(?<=${S}(?:à|il\\s+est|il\\s+était|il\\s+sera|vers|dès|avant|après|jusqu['’]à|entre)\\s+)(${FR_HOUR_WORDS})\\s+heures?\\s+(et\\s+quart|et\\s+demie?|moins\\s+le\\s+quart|moins\\s+vingt-cinq|moins\\s+vingt|moins\\s+dix|moins\\s+cinq)${E}`, frenchClock],
    [`${S}(?:à\\s+)?(\\d{1,2})\\s?h(?:eures?)?(?:\\s?(\\d\\d))?\\s+(?:précises|pile|tapantes|pétantes|précise)${E}`, (m, h, mm) => `${/^à/i.test(m) ? "à " : ""}exactement ${h} h${mm ? ` ${mm}` : ""}`],
    [`${S}(?:à\\s+)?midi\\s+(?:pile|précis|tapant)${E}`, (m) => `${/^à/i.test(m) ? "à " : ""}exactement midi`],
    [`${S}(lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)\\s+en\\s+huit${E}`, "$1 de la semaine prochaine"],
    [`${S}(lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)\\s+en\\s+quinze${E}`, "$1 dans deux semaines"],
    [`(?<![\\p{N}:,.])([01]?\\d|2[0-3])h(?![\\p{L}\\p{N}])`, "$1 h"],
    // Expressions figées et familières.
    [`${S}(rat[ée]s?|rater|rate|rates|ratent|manqu[ée]s?|manquer|loup[ée]s?|louper)\\s+le\\s+coche${E}`, "$1 l'occasion"],
    [`${S}(?:il\\s+ne\\s+faut\\s+pas|faut\\s+pas)\\s+vendre\\s+la\\s+peau\\s+de\\s+l['’]ours\\s+avant\\s+de\\s+l['’]avoir\\s+tué${E}`, "il ne faut pas se réjouir trop tôt"],
    [`${S}(je|tu|il|elle|on|nous|vous|ils|elles)\\s+(suis|es|est|sommes|êtes|sont)\\s+tombé(e?s?)\\s+dans\\s+les\\s+pommes${E}`, (m, who, aux, end) => `${who} ${({ je: "me suis", tu: "t'es", il: "s'est", elle: "s'est", on: "s'est", nous: "nous sommes", vous: "vous êtes", ils: "se sont", elles: "se sont" })[who.toLowerCase()]} évanoui${end}`],
    [`${S}tomber\\s+dans\\s+les\\s+pommes${E}`, "s'évanouir"],
    [`${S}tourn(e|es|ez|ons|ent|er|é|ais|ait|aient)\\s+autour\\s+du\\s+pot${E}`, "évit$1 le sujet"],
    [`${S}(?:un|le)\\s+chat\\s+dans\\s+la\\s+gorge${E}`, "la voix enrouée"],
    [`${S}(pète|pètes|pètent|péter|pétait|pétaient)\\s+(?:la\\s+forme|le\\s+feu|la\\s+pêche)${E}`, (m, verb) => `${({ pète: "est", pètes: "es", pètent: "sont", péter: "être", pétait: "était", pétaient: "étaient" })[verb.toLowerCase()]} en pleine forme`],
    [`${S}mon\\s+petit\\s+doigt\\s+m['’]a\\s+dit${E}`, "j'ai entendu dire"],
    [`${S}(?:on|nous)\\s+(?:n['’]est|ne\\s+sommes|est)\\s+pas\\s+(?:encore\\s+)?sortis\\s+de\\s+l['’]auberge${E}`, "ce n'est pas encore fini"],
    [`${S}(?:c['’]est|ce\\s+n['’]est|ce\\s+sont|ce\\s+ne\\s+sont)\\s+pas\\s+(tes|vos|mes|ses|nos|leurs)\\s+oignons${E}`, "ce ne sont pas $1 affaires"],
    [`${S}(occupe|occupez|mêle|mêlez)-(toi|vous)\\s+de\\s+(tes|vos)\\s+oignons${E}`, "$1-$2 de $3 affaires"],
    [`${S}relous?${E}`, (m) => (/s$/i.test(m) ? "agaçants" : "agaçant")],
    [`${S}(s['’]est|se\\s+sont|me\\s+suis|t['’]es|nous\\s+sommes|vous\\s+êtes)\\s+barré(e?s?)${E}`, (m, aux, end) => `${({ "s'est": "est", "se sont": "sont", "me suis": "suis", "t'es": "es", "nous sommes": "sommes", "vous êtes": "êtes" })[aux.toLowerCase().replace(/’/g, "'").replace(/\s+/g, " ")] ?? "est"} parti${end}`],
    [`(?<=${S}que\\s+)(je\\s+me|tu\\s+te|il\\s+se|elle\\s+se|on\\s+se)\\s+(?:barre|barres|casse|casses)(?=\\s*(?:[,.!?]|$))`, (m, who) => ({ je: "je m'en aille", tu: "tu t'en ailles", il: "il s'en aille", elle: "elle s'en aille", on: "on s'en aille" })[who.split(/\s+/)[0].toLowerCase()]],
    [`${S}(je\\s+me|tu\\s+te|il\\s+se|elle\\s+se|on\\s+se|nous\\s+nous|vous\\s+vous|ils\\s+se|elles\\s+se)\\s+(?:barre|barres|barrons|barrez|barrent|casse|casses|cassons|cassez|cassent)(?=\\s*(?:[,.!?]|$)|\\s+(?:d['’]ici|maintenant|là|tout\\s+de\\s+suite|vite|direct)${E})`, (m, who) => ({ je: "je m'en vais", tu: "tu t'en vas", il: "il s'en va", elle: "elle s'en va", on: "on s'en va", nous: "nous nous en allons", vous: "vous vous en allez", ils: "ils s'en vont", elles: "elles s'en vont" })[who.split(/\s+/)[0].toLowerCase()]],
    [`(?<=^\\s*|[.!?]\\s+)faut\\s+(?=que|qu['’]|pas|le|la|les|y|en|bien|vraiment|absolument)`, "il faut "],
    [`${S}((?:la\\s+|ma\\s+|ta\\s+|sa\\s+|notre\\s+|votre\\s+|leur\\s+)?(?:connexion|wifi|wi-fi|réseau|internet|électricité|courant|ligne|4G|5G|box)(?:\\s+(?:wi-?fi|internet))?)\\s+(saute|sautent|sautait|a\\s+sauté)${E}`, (m, subject, verb) => `${subject} ${({ saute: "se coupe", sautent: "se coupent", sautait: "se coupait", "a sauté": "s'est coupée" })[verb.toLowerCase().replace(/\s+/g, " ")]}`],
    [`${S}(préparer|installer|configurer|réserver|attribuer|monter)\\s+(un|son|le|ton|mon|leur|ce|votre|notre)\\s+poste(?!\\s+de)${E}`, "$1 $2 poste de travail"],
    [`${S}(remerci\\p{L}*|merci)([^.!?\\n]{0,40}?)\\s(pour|de)\\s+(votre|ton|vos|tes|leur|leurs)\\s+retours?${E}`, "$1$2 $3 $4 réponse"],
    [`${S}dans\\s+l['’]attente\\s+de\\s+(votre|ton|vos|tes)\\s+(?:retour|retours|réponse)${E}`, "en attendant $1 réponse"],
    [`${S}je\\s+me\\s+permets\\s+de\\s+(vous|te)\\s+relancer${E}`, "je reviens vers $1"],
    [`,?\\s*(?:je\\s+vous\\s+prie|nous\\s+vous\\s+prions|veuillez)\\s+(?:d['’]agréer|de\\s+recevoir|d['’]accepter)(?:\\s*,\\s*(?:madame|monsieur|madame,\\s*monsieur|messieurs|chère\\s+madame|cher\\s+monsieur)\\s*,)?\\s+(?:l['’]expression\\s+de\\s+)?(?:mes|nos)\\s+(?:salutations|sentiments)\\s+(?:distinguées|distingués|les\\s+meilleurs|respectueuses|cordiales)${E}`, ". Cordialement"],
    [`${S}(arrivée?s?|livrée?s?|reçue?s?)\\s+(?:complètement\\s+|tout\\s+)?cassée?s?${E}`, "$1 endommagé"],
    [`${S}validation\\s+de\\s+(la|ma|votre|ta|sa|notre|leur|cette)\\s+commande${E}`, "confirmation de $1 commande"],
    [`${S}on\\s+est\\s+le\\s+combien(?:\\s+aujourd['’]hui)?${E}`, "quelle est la date aujourd'hui"],
    [`${S}(rater|raté|rate|manquer|manqué|louper|loupé)\\s+(ma|ta|sa|notre|votre|leur|la)\\s+correspondance${E}`, "$1 $2 correspondance de train"],
    [`${S}on\\s+remet\\s+ça${E}`, "on recommence"],
    [`${S}à\\s+toute(?=\\s*(?:[!.,]|$))`, "à tout à l'heure"],
    [`${S}(je|j['’]|tu|il|elle|on|nous|vous|ils|elles)\\s*(ai|avais|aurai|as|avait|a|avons|avions|avez|aviez|ont|avaient)\\s+plus\\s+(de|d['’])`, (m, who, aux, de) => `${/^j/i.test(who) ? "je" : who} n'${aux} plus ${de}`],
    [`${S}(?:il\\s+)?y\\s+a\\s+plus\\s+(de|d['’])`, "il n'y a plus $1"],
    [`${S}(?:t['’]es|tu\\s+es)\\s+grave(?:\\s+toi)?(?=\\s*(?:[,.!?]|$))`, "tu es complètement fou"],
    [`${S}(?:ok|okay|oké|OK)\\s*,?\\s+(?:ça|ca|sa)\\s+(?:marche|roule)${E}`, "ça me va"],
    [`${S}j['’]arrive\\s+dans\\s+(\\d+|deux|cinq|dix|quinze|vingt|trente)`, "je serai là dans $1"],
    [`${S}(s['’]est|se\\s+sont|me\\s+suis|t['’]es|nous\\s+sommes|vous\\s+êtes)\\s+fait\\s+avoir${E}`, "$1 fait arnaquer"],
    [`${S}(?:ça|ca|sa)\\s+me\\s+prend\\s+la\\s+tête${E}`, "ça m'agace"],
    [`${S}(?:c['’]est|c['’]était)\\s+la\\s+goutte\\s+d['’]eau\\s+qui\\s+(?:fait|a\\s+fait)\\s+déborder\\s+le\\s+vase${E}`, "c'est la goutte de trop"],
    [`${SJ}(avoir|ai|as|a|avons|avez|ont|avais|avait)\\s+d['’]autres\\s+chats\\s+à\\s+fouetter${E}`, "$1 des choses plus importantes à faire"],
    [`${S}(?:il\\s+y\\s+a\\s+|y\\s+a\\s+)anguille\\s+sous\\s+roche${E}`, "il y a quelque chose de louche"],
    [`${S}(poser|pose|poses|posez|posé)\\s+une\\s+colle${E}`, "$1 une question difficile"],
    [`${S}(?:en\\s+)?un\\s+clin\\s+d['’]œil${E}`, "très vite"],
    [`${S}(?:c['’]est|ce\\s+n['’]est)\\s+pas\\s+(?:ma|ta|sa)\\s+tasse\\s+de\\s+thé${E}`, "ce n'est pas mon truc"],
    [`${S}(?:il\\s+(?:n['’])?y\\s+a\\s+|y\\s+a\\s+)pas\\s+photo${E}`, "c'est évident"],
    [`${S}(?:ça|ca)\\s+(?:caille|pèle)${E}`, "il fait très froid"],
    [`${S}(?:il\\s+)?(fait|faisait|fera)\\s+un\\s+(?:temps\\s+de\\s+chien|temps\\s+de\\s+cochon|temps\\s+pourri|sale\\s+temps|temps\\s+de\\s+merde)${E}`, (m, verb) => ({ fait: "la météo est horrible", faisait: "la météo était horrible", fera: "la météo sera horrible" })[verb.toLowerCase()]],
    [`${S}(?:un\\s+)?temps\\s+de\\s+chien${E}`, "un très mauvais temps"],
    [`${S}au\\s+bout\\s+du\\s+rouleau${E}`, "à bout de forces"],
    [`${S}(prendre|pris|prends|prend|prenez)\\s+un\\s+râteau${E}`, "$1 un refus"],
    [`${S}(?:la\\s+)?grasse\\s+mat${E}`, "la grasse matinée"],
    [`${S}(?:je|j['’])\\s*(?:suis|étais)\\s+(?:trop\\s+)?(?:deg|dég|dèg)${E}`, "je suis très déçu"],
    [`${S}trop\\s+(bien|cool|beau|belle|beaux|belles|mignon|mignonne|drôle|drôles|marrant|marrante|content|contente|contents|heureux|heureuse|bon|bonne|stylé|stylée|génial|géniale|sympa|gentil|gentille|fort|forte)${E}`, "vraiment $1"],
    [`${S}(adore|adores|adorent|aime|aimes|aiment|kiffe|kiffes)\\s+trop${E}`, "$1 vraiment"],
    // Expressions courantes (liste générale, au-delà des bancs).
    [`${S}(est|suis|es|sommes|êtes|sont|était|étais)\\s+tombé(e?s?)\\s+des\\s+nues${E}`, (m, aux, end) => `${({ est: "a été", suis: "ai été", es: "as été", sommes: "avons été", êtes: "avez été", sont: "ont été", était: "avait été", étais: "avais été" })[aux.toLowerCase()]} très surpris${end}`],
    [`${S}(?:${AVOIR})\\s+les\\s+dents\\s+longues${E}`, (m) => m.replace(/les\s+dents\s+longues/i, "beaucoup d'ambition")],
    [`${S}(il|elle|on|je|j['’]|tu|ils|elles)\\s*(a|ai|as|ont)\\s+un\\s+cœur\\s+d['’]artichaut${E}`, (m, who, aux) => `${/^j/i.test(who) ? "je" : who} ${({ a: "tombe", ai: "tombe", as: "tombes", ont: "tombent" })[aux.toLowerCase()]} très facilement amoureux`],
    [`${S}(?:pas|jamais)\\s+fermé\\s+l['’]œil${E}`, (m) => m.replace(/fermé\s+l['’]œil/i, "dormi")],
    [`${S}(a|ai|as|avons|avez|ont|avait)\\s+mis\\s+les\\s+pieds\\s+dans\\s+le\\s+plat${E}`, "$1 fait une gaffe"],
    [`${S}(cass\\p{L}*)\\s+les\\s+oreilles${E}`, (m, verb) => verb.toLowerCase().replace(/^cass/, "assourd").replace(/assourde$/, "assourdit").replace(/assourdé$/, "assourdi").replace(/assourder$/, "assourdir").replace(/assourdes$/, "assourdis").replace(/assourdent$/, "assourdissent").replace(/assourdez$/, "assourdissez")],
    [`${S}(?:c['’]est|c['’]était|ce\\s+serait)\\s+la\\s+fin\\s+des\\s+haricots${E}`, (m) => (/était/i.test(m) ? "c'était une catastrophe" : /serait/i.test(m) ? "ce serait une catastrophe" : "c'est une catastrophe")],
    [`${S}(?:il\\s+ne\\s+faut\\s+pas|faut\\s+pas)\\s+pousser\\s+mémé\\s+dans\\s+les\\s+orties${E}`, "il ne faut pas aller trop loin"],
    [`${S}(me|m['’]|te|t['’]|lui|nous|vous|leur)\\s*(cass\\p{L}*)\\s+les\\s+pieds${E}`, (m, who, verb) => {
        const form = verb.toLowerCase().replace(/^cass/, "embêt");
        const pronoun = who.toLowerCase().replace(/['’]$/, "e");
        return `${/^(me|te)$/.test(pronoun) ? `${pronoun[0]}'` : `${pronoun} `}${form}`;
    }],
    [`${S}(a|as|ai|ont|avoir)\\s+le\\s+bras\\s+long${E}`, "$1 beaucoup d'influence"],
    [`${S}(?:ça|ca)\\s+me\\s+fait\\s+une\\s+belle\\s+jambe${E}`, "ça ne m'aide pas du tout"],
    [`${S}(a|ai|as|avons|avez|ont|avait)\\s+fait\\s+chou\\s+blanc${E}`, "$1 échoué"],
    [`${S}(a|ont|ai|as)\\s+pris\\s+(?:ses|leurs|mes|tes)\\s+jambes\\s+à\\s+(?:son|leur|mon|ton)\\s+cou${E}`, (m, aux) => ({ a: "s'est enfui", ont: "se sont enfuis", ai: "me suis enfui", as: "t'es enfui" })[aux.toLowerCase()]],
    [`${S}(me|m['’]|te|t['’]|lui|nous|vous|leur)\\s*(court|courent)\\s+sur\\s+le\\s+(?:haricot|système|ciboulot)${E}`, (m, who, verb) => `${/^(m|t)/i.test(who) && who.length <= 2 ? `${who[0]}'` : `${who} `}${verb.toLowerCase() === "courent" ? "énervent" : "énerve"}`],
    [`${S}(je|tu|on)\\s+(donne|donnes)\\s+(?:ma|ta|sa|notre|votre)\\s+langue\\s+au\\s+chat${E}`, (m, who) => ({ je: "j'abandonne", tu: "tu abandonnes", on: "on abandonne" })[who.toLowerCase()]],
    [`${S}(c['’]est|c['’]était|ce\\s+film\\s+est)\\s+un\\s+(?:vrai\\s+)?navet${E}`, "$1 très mauvais"],
    [`${S}(?:se\\s+faire|s['’]est\\s+fait|me\\s+suis\\s+fait|t['’]es\\s+fait|se\\s+sont\\s+fait)\\s+remonter\\s+les\\s+bretelles${E}`, (m) => m.replace(/remonter\s+les\s+bretelles/i, "réprimander")],
    [`${S}(c['’]est|c['’]était)\\s+du\\s+(?:pipeau|vent)${E}`, "$1 des mensonges"],
    [`${S}(c['’]est|c['’]était)\\s+du\\s+(?:flan|bidon)${E}`, "$1 faux"],
    [`${S}à\\s+la\\s+ramasse${E}`, "complètement dépassé"],
    [`(?<=\\p{L}\\s)comme\\s+un\\s+(?:malade|fou|dingue|taré|forcené)${E}`, "énormément"],
    [`${S}(suis|es|est|sommes|êtes|sont|étais|était)\\s+enrhumée?s?${E}`, (m, etre) => `${({ suis: "ai", es: "as", est: "a", sommes: "avons", êtes: "avez", sont: "ont", étais: "avais", était: "avait" })[etre.toLowerCase()]} un rhume`],
    [`${S}on\\s+se\\s+tient\\s+au\\s+courant${E}`, "tenons-nous au courant"],
    [`${S}(?:ça|ca)\\s+(te|vous)\\s+dit\\s+(?:de|d['’])\\s*`, (m, who) => (who.toLowerCase() === "te" ? "tu veux " : "vous voulez ")],
    [`${S}au\\s+taquet${E}`, "très motivé"],
    [`${S}(prend|prends|prennent|prenez|pris)\\s+pour\\s+un\\s+pigeon${E}`, "$1 pour un idiot"],
    [`${S}(?:ça|cela)\\s+m['’]a\\s+fait\\s+chaud\\s+au\\s+cœur${E}`, "ça m'a beaucoup touché"],
    [`${S}(?:c['’]est|ce\\s+n['’]est)\\s+pas\\s+demain\\s+la\\s+veille${E}`, "ce n'est pas près d'arriver"],
    [`${SUBJECT}(${AVOIR})\\s+un\\s+poil\\s+dans\\s+la\\s+main${E}`, avoirToEtre("très paresseux")],
    [`(?<=^\\s*|[.!?]\\s+)sans\\s+rire(?=\\s*[?!.])`, "sérieusement"],
    [`${S}(je|on)\\s+gère(?=\\s*(?:[,.!]|$))`, "$1 m'en occupe"],
    [`(?<=^\\s*|[.!?,]\\s+)c['’]est\\s+mort(?=\\s*[,.!])`, "c'est fichu"],
    [`${S}(?:ça|ca|cela)\\s+(me|m['’]|te|t['’]|nous|vous)\\s*a\\s+(?:donné|fait)\\s+froid\\s+dans\\s+le\\s+dos${E}`, (m, who) => `ça ${({ "m'": "m'", "m’": "m'", me: "m'", "t'": "t'", "t’": "t'", te: "t'" })[who.toLowerCase()] ?? `${who} `}a donné des frissons`],
    [`${S}(vas-y|allez-y|allez),\\s+fonce(z)?${E}`, (m, go, z) => (z ? "allez-y, lancez-vous" : "vas-y, lance-toi")],
    [`${S}fonce(?=\\s*!)`, "lance-toi"],
    [`${S}(a|ai|as|avons|avez|ont)\\s+séché\\s+(les\\s+cours|le\\s+cours|l['’]école|la\\s+réunion)${E}`, "$1 manqué volontairement $2"],
    [`${S}(?:se|me|te|s['’]|m['’]|t['’])\\s*(?:suis|est|es)?\\s*planté(e?)\\s+(à|au|en)\\s+(l['’]examen|l['’]exam|examen|partiel|contrôle|oral|entretien)${E}`, (m) => m],
    // Insultes et grossièretés : le registre reste le même, seul le mot à mot change.
    [`(?<=^\\s*|[.!?,]\\s+)tg(?=\\s*[!.,]|\\s*$)`, "ta gueule"],
    [`(?<![\\p{L}'’]|ferme\\s|fermez\\s)ta\\s+gueule(?=\\s*[!.,]|\\s*$)`, "ferme ta gueule"],
    [`(?<=^\\s*|[.!?]\\s+)(?:fait|fais)\\s+chier${E}`, "ça me fait chier"],
    [`(?<=^\\s*|[.!?]\\s+)(putain|merde|bordel|mince|zut)\\s+(?=(?:j['’]|je|tu|t['’]|il|elle|on|ça|c['’]|y|ils|elles|nous|vous|mon|ma|mes|le|la|les)${E})`, "$1, "],
    [`${S}(je|tu|il|elle|on)\\s+(m['’]en|t['’]en|s['’]en)\\s+(?:bats|bat|tape|tapes|branle|branles|carre|carres)\\s+(?:les\\s+couilles|le\\s+coquillard|les\\s+steaks|l['’]œil|complètement)${E}`, "$1 $2 fous"],
    [`(?<=^\\s*|[.!?,]\\s+|espèce\\s+d['’]|sale\\s+|gros\\s+|bande\\s+d['’])enculés?(?=\\s*[!.,]|\\s*$|\\s+(?:de|va))`, (m) => (/s$/i.test(m) ? "connards" : "connard")],
    [`${S}(faire|fais|fait|faites|faisait)\\s+le\\s+con${E}`, "$1 l'idiot"],
    [`${S}(t['’]es|tu\\s+es|il\\s+est|elle\\s+est|c['’]est|vous\\s+êtes|t['’]étais|il\\s+était|ils\\s+sont|elles\\s+sont)\\s+((?:vraiment|trop|complètement|super|un\\s+peu|tellement|carrément|grave)\\s+)?(con|conne|cons|connes)(?=\\s*(?:[!.,?]|$)|\\s+(?:ou|quand|de|comme|parfois)${E})`, (m, subj, adv, con) => `${subj} ${adv ?? ""}stupide${/s$/i.test(con) ? "s" : ""}`],
    // Vie de bureau et tournures du quotidien.
    [`${S}on\\s+se\\s+capte${E}`, "on se voit"],
    [`(?<=^\\s*|[.!?,]\\s+)tant\\s+pis(?=\\s*[,.!]|\\s*$)`, "dommage"],
    [`(?<=^\\s*|[.!?,]\\s+)tant\\s+mieux(?=\\s*[,.!]|\\s*$)`, "c'est une bonne chose"],
    [`${S}(?:ça|ca|cela)\\s+m['’]est\\s+(?:complètement\\s+|totalement\\s+|bien\\s+)?égal${E}`, "ça ne me dérange pas"],
    [`${S}(il\\s+)?(fait|faisait|fera)\\s+lourd${E}`, (m, il, verb) => `${il ?? "il "}${verb} chaud et humide`],
    [`${S}(il\\s+)?(fait|faisait|fera)\\s+un\\s+soleil\\s+de\\s+plomb${E}`, (m, il, verb) => `${il ?? "il "}${verb} très chaud et très ensoleillé`],
    [`${S}(?:un|le)\\s+soleil\\s+de\\s+plomb${E}`, "un soleil brûlant"],
    [`${S}(?:ça|ca|sa)\\s+me\\s+(?:gave|gonfle|soûle|saoule)${E}`, "ça m'énerve"],
    [`(${PERSON_ETRE}${ADVERBS}\\s+)(?:à\\s+plat|sur\\s+les\\s+rotules|sur\\s+les\\s+genoux|lessivé|K\\.?O\\.?)(?=\\s*(?:[,.!?]|$)|\\s+(?:aujourd|ce|depuis|après)${E})`, "$1épuisé"],
    [`${S}une\\s+faim\\s+de\\s+loup${E}`, "très faim"],
    [`${S}un\\s+appétit\\s+d['’]ogre${E}`, "un énorme appétit"],
    [`(?<=^\\s*|[.!?]\\s+)(?:ça|ca)\\s+tombe\\s+mal${E}`, "c'est un mauvais moment"],
    [`(?<=^\\s*|[.!?]\\s+)(?:ça|ca)\\s+tombe\\s+(?:bien|à\\s+pic)(?=\\s*[,.!]|\\s*$)`, "c'est parfait"],
    [`${S}(a|ai|as|avons|avez|ont)\\s+cartonné${E}`, "$1 brillamment réussi"],
    [`${S}(chiant|chiante|chiants|chiantes)${E}`, (m) => m.toLowerCase().replace(/^chiant/, "énervant")],
    [`${S}(?:je\\s+te|je\\s+vous)\\s+dois\\s+une\\s+fière\\s+chandelle${E}`, (m) => (/vous/i.test(m) ? "je vous dois beaucoup" : "je te dois beaucoup")],
    [`${S}(\\d+|deux|trois|quatre|cinq|dix|des)\\s+plombes${E}`, "$1 heures"],
    [`(?<=^\\s*|[.!?]\\s+)(pense|pensez)\\s+à\\s+(?=(\\p{L})\\p{L}*(?:er|ir|re|oir)${E})`, (m, verb, letter) => `${/ez$/i.test(verb) ? "n'oubliez pas" : "n'oublie pas"} ${/[aeéèêiouyh]/i.test(letter) ? "d'" : "de "}`],
    [`${S}(?:t['’]as|tu\\s+as)\\s+pas\\s+vu${E}`, "as-tu vu"],
    // Civilités : « M. Dupont » (le modèle laisse « M. »).
    [`${S}M\\.\\s+(?=\\p{Lu})`, "Monsieur "],
    // Fatigue : crevé, claqué, lessivé, vanné, naze, HS → épuisé (seulement pour une personne).
    [`(${PERSON_ETRE}${ADVERBS}\\s+)(?:crevé|claqué|lessivé|vanné|rincé|mort\\s+de\\s+fatigue)(e?s?)${E}`, "$1épuisé$2"],
    [`(${PERSON_ETRE}${ADVERBS}\\s+)(?:naze|nase|HS)(s?)${E}`, "$1épuisé$2"],
    // Météo.
    [`${S}(il\\s+)?(pleut|pleuvait|pleuvra|a\\s+plu)\\s+(?:des\\s+cordes|à\\s+verse|des\\s+hallebardes|comme\\s+vache\\s+qui\\s+pisse)${E}`, (m, il, verb) => `${il ?? ""}${verb} très fort`],
    [`${S}(il\\s+)?(fait|faisait|fera)\\s+un\\s+froid\\s+de\\s+canard${E}`, (m, il, verb) => `${il ?? ""}${verb} très froid`],
    [`${S}(il\\s+)?(fait|faisait|fera)\\s+une\\s+chaleur\\s+(?:à\\s+crever|de\\s+four|d['’]enfer)${E}`, (m, il, verb) => `${il ?? ""}${verb} très chaud`],
    [`${S}un\\s+froid\\s+de\\s+canard${E}`, "un froid glacial"],
    // T'inquiète (pas) → ne t'inquiète pas (mais pas « qu'il t'inquiète »).
    [`(?<![\\p{L}'’]|(?:il|elle|ça|cela|qui|que|qu['’])\\s+)(?:ne\\s+)?t['’]inquiète(?:\\s+pas)?(?![\\p{L}])`, "ne t'inquiète pas"],
    // « Ça marche » / « ça roule » en réponse → d'accord.
    [`(?<=^\\s*|[.!?]\\s+|(?:ok|oui|super|parfait|top|génial|nickel|yes)\\s*,?\\s+)(?:ça|ca|sa)\\s+(?:marche|roule)(?=\\s*(?:[,.!]|$|\\s+(?:je|on|merci|à|pour|alors|on)${E}))`, "d'accord"],
    [`(?<=^\\s*|[.!?]\\s+)nickel(?=\\s*(?:[,.!]|$))`, "parfait"],
    [`(${S}(?:c['’]est|c['’]était|ce\\s+sera)\\s+)nickel${E}`, "$1parfait"],
    // Ramer (être lent) : seulement pour une machine ou « ça ».
    [`(${DET})?${S}(${DEVICE})\\s+(rame|rament|ramait|ramaient)(\\s+(?:trop|grave|à\\s+mort|énormément))?${E}`, (m, det, subject, verb) => {
        const plural = /nt$/.test(verb);
        const past = /ai/.test(verb);
        const etre = past ? (plural ? "étaient" : "était") : (plural ? "sont" : "est");
        return `${det ?? ""}${subject} ${etre} très lent${plural ? "s" : ""}`;
    }],
    [`${S}(?:ça|ca|sa)\\s+(rame|ramait)(?:\\s+(?:trop|grave|à\\s+mort))?${E}`, (m, verb) => (/ai/.test(verb) ? "c'était très lent" : "c'est très lent")],
    [`(${DET}serveurs?)\\s+(est|sont|était|étaient)\\s+(?:tombés?|planté|plantés|HS|down|out)(?=\\s*(?:[,.!?]|$|\\s+(?:depuis|ce|cette|hier|cet|à|encore|à\\s+nouveau|de\\s+nouveau)${E}))`, (m, subject, verb) => `${subject} ${verb} en panne`],
    // Avoir + expression → être + adjectif.
    [`${SUBJECT}(${AVOIR})\\s+le\\s+(?:cafard|blues|bourdon|moral\\s+à\\s+zéro|moral\\s+dans\\s+les\\s+chaussettes)${E}`, avoirToEtre("déprimé")],
    [`${SUBJECT}(${AVOIR})\\s+(?:la\\s+pêche|la\\s+patate|la\\s+frite)${E}`, avoirToEtre("en pleine forme")],
    [`${SUBJECT}(${AVOIR})\\s+un\\s+(?:gros\\s+)?coup\\s+de\\s+(?:barre|mou|pompe)${E}`, avoirToEtre("soudain très fatigué")],
    [`${AVOIR_J}${ADV}\\s+(?:un\\s+)?(?:gros\\s+|sacré\\s+|petit\\s+|bon\\s+|vrai\\s+)?coup\\s+de\\s+(?:barre|mou|pompe)${E}`, asEtre("très fatigué")],
    [`${SUBJECT}(${AVOIR})\\s+le\\s+seum${E}`, avoirToEtre("très déçu")],
    [`(${SJ}(?:${AVOIR})\\s+)(?:trop\\s+|grave\\s+|vraiment\\s+|carrément\\s+)?(?:la\\s+dalle|les\\s+crocs)${E}`, "$1très faim"],
    [`(${SJ}(?:${AVOIR})\\s+)la\\s+flemme${E}`, "$1aucune envie"],
    [`${S}quelle\\s+flemme${E}`, "je n'ai aucune envie"],
    [`${S}(co[uû]te|co[uû]tent|co[uû]tait|co[uû]taient|co[uû]té|co[uû]tés|co[uû]tée|co[uû]tées|va\\s+co[uû]ter|co[uû]ter)\\s+(?:un\\s+bras|une\\s+blinde|la\\s+peau\\s+des\\s+fesses|un\\s+rein|les\\s+yeux\\s+de\\s+la\\s+tête|une\\s+couille)${E}`, "$1 une fortune"],
    // Facile, difficile.
    [`${S}(c['’]est|c['’]était|ce\\s+n['’]est|ce\\s+n['’]était|ce\\s+sera)\\s+(?:pas\\s+)?(?:la\\s+mer\\s+à\\s+boire)${E}`, (m, cest) => (/ét/.test(cest) ? "ce n'était pas si difficile" : /sera/.test(cest) ? "ce ne sera pas si difficile" : "ce n'est pas si difficile")],
    [`${S}(?:c['’]est|ce\\s+n['’]est)\\s+pas\\s+(?:sorcier|bien\\s+sorcier)${E}`, "ce n'est pas compliqué"],
    [`${S}(c['’]est|c['’]était|ce\\s+sera)\\s+(?:du\\s+gâteau|du\\s+tout\\s+cuit|simple\\s+comme\\s+bonjour|un\\s+jeu\\s+d['’]enfant|fastoche)${E}`, "$1 très facile"],
    // Retard, envie, nourriture.
    [`${S}à\\s+la\\s+bourre${E}`, "en retard"],
    [`${S}(kiffe|kiffes|kiffent|kiffons|kiffez|kiffer|kiffé|kiffée|kiffés|kiffées|kiffais|kiffait|kiffaient)${E}`, (m) => m.toLowerCase().replace(/^kiff/, "ador")],
    [`${S}(je)\\s+(?=ador)`, "j'"],
    [`${S}(la|de\\s+la|ta|ma|sa)\\s+bouffe${E}`, "$1 nourriture"],
    [`${S}(bouffer|bouffe|bouffes|bouffent|bouffé|bouffait|bouffais)${E}`, (m) => ({ bouffer: "manger", bouffe: "mange", bouffes: "manges", bouffent: "mangent", bouffé: "mangé", bouffait: "mangeait", bouffais: "mangeais" })[m.toLowerCase()]],
    [`${S}(?:ça|ca|sa)\\s+(?:me|m['’])\\s*(?:saoule|soûle|soule|gonfle|prend\\s+la\\s+tête|casse\\s+les\\s+pieds|tape\\s+sur\\s+les\\s+nerfs|fout\\s+les\\s+boules)${E}`, "ça m'énerve"],
    [`${S}(?:ça|ca|sa)\\s+(?:me|m['’])\\s*(?:saoulait|soûlait|gonflait|prenait\\s+la\\s+tête)${E}`, "ça m'énervait"],
    [`${S}(me|te|se|nous|vous)\\s+prendre\\s+la\\s+tête${E}`, "$1 compliquer la vie"],
    // Ouf (fou), de ouf (incroyable).
    [`${S}(c['’]est|c['’]était)\\s+(?:trop\\s+|vraiment\\s+|complètement\\s+)?ouf${E}`, "$1 fou"],
    [`${S}(?:trop|vraiment|complètement|carrément)\\s+ouf${E}`, "vraiment fou"],
    [`${S}de\\s+ouf${E}`, "incroyable"],
    [`${S}comme\\s+un\\s+bleu${E}`, "comme un débutant"],
    // Poser un lapin, faire faux bond.
    [`${S}(m|t)['’](a|as|ont|avez|avait|avaient)\\s+(?:posé\\s+un\\s+lapin|fait\\s+faux\\s+bond)${E}`, (m, who, aux) => `n'${NE_ETRE[aux.toLowerCase()]} pas venu au rendez-vous avec ${who.toLowerCase() === "m" ? "moi" : "toi"}`],
    // « Je suis dégoûté » sans complément : déçu (le dégoût suit « de »).
    [`(${PERSON_ETRE}${ADVERBS}\\s+)dégoûté(e?s?)(?=\\s*(?:[,.!]|$|\\s+(?:parce|car|que|qu['’]|mais|là)${E}))`, "$1très déçu$2"],
    // Souhaits : « Bonne journée à toi » → « Passe une bonne journée ».
    [`${S}bonne\\s+(journée|soirée|nuit|semaine|fin\\s+de\\s+journée|soirée)\\s+à\\s+(toi|vous)${E}`, (m, when, who) => `${who.toLowerCase() === "toi" ? "passe" : "passez"} une bonne ${when}`],
    [`(?<=^\\s*|[.!?]\\s+)bonne\\s+soirée(?=\\s*(?:[!.]|$))`, "passe une bonne soirée"],
    // Négation orale.
    [`${S}c['’]est\\s+pas${E}`, "ce n'est pas"],
    [`${S}c['’]était\\s+pas${E}`, "ce n'était pas"],
    // Heures : « 8h15 », « 8 h 15 » → « 8:15 » (sinon : « the train by 8h15 »). « 14 h » reste.
    [`(?<![\\p{N}:,.])([01]?\\d|2[0-3])\\s?h\\s?([0-5]\\d)(?![\\p{N}])`, "$1:$2"],
    // La branche « main » (le modèle traduit « hand »).
    [`${S}(branche|sur|dans|vers|depuis|merger|merge|pusher|pousser|poussé|rebase|rebaser|checkout)\\s+(?:la\\s+branche\\s+)?(?:["«“]\\s*)?main(?:\\s*["»”])?${E}`, (m, before) => (/^branche$/i.test(before) ? "branche principale" : `${before} la branche principale`)],
    // Élision après les paraphrases (« de éviter » → « d'éviter »).
    [`${S}(de|que|ne|je|me|te|se|le|la)\\s+(?=(?:éviter|exagér\\p{L}*|abîm\\p{L}*|ignor\\p{L}*|attrap\\p{L}*|impressionn\\p{L}*|endoss\\p{L}*|utilis\\p{L}*|inquiét\\p{L}*|inquièt\\p{L}*|énerv\\p{L}*|embrass\\p{L}*|affol\\p{L}*|amus\\p{L}*|habill\\p{L}*|étal\\p{L}*|abandonn\\p{L}*|activer|accéder|aller)${E})`, (m, word) => `${word.slice(0, -1)}'`],
    // Lot 4, en dernier (après les paraphrases qui produisent le mot) : le modèle rend « paresseux »
    // par « stingy », « staring » ou « strenuous » ; « fainéant » donne bien « lazy ».
    [`(?<=${S}(?:sont|étaient|seront|seraient|soient|sommes|êtes|étions|étiez|devenus)\\s+(?:(?:très|trop|vraiment|si|tellement|plutôt|assez|un\\s+peu|pas|plus)\\s+)?)paresseux${E}`, "fainéants"],
    [`(?<=${S}(?:${ETRE}|très|trop|vraiment|si|tellement|plutôt|assez|un\\s+peu|devenu|devenue|pas|plus)\\s+)paresseux${E}`, "fainéant"],
]);

// ===================================================================================
// Anglais, avant traduction vers le français
// ===================================================================================

const EN_SMS = {
    pls: "please", plz: "please", plse: "please", plsss: "please", thx: "thanks", thnx: "thanks", tnx: "thanks",
    thanx: "thanks", tysm: "thank you so much", btw: "by the way", idk: "I don't know", idc: "I don't care",
    imo: "in my opinion", imho: "in my opinion", tbh: "to be honest", brb: "I'll be right back,", omg: "oh my God",
    lmao: "lol", lmfao: "lol", rofl: "lol", fyi: "for your information", afaik: "as far as I know",
    irl: "in real life", nvm: "never mind", ttyl: "I'll talk to you later", gtg: "I have to go", g2g: "I have to go",
    wanna: "want to", gonna: "going to", gotta: "have to", kinda: "kind of", sorta: "sort of", dunno: "don't know",
    lemme: "let me", gimme: "give me", cuz: "because", coz: "because", tho: "though", thru: "through",
    b4: "before", "2day": "today", "2morrow": "tomorrow", "2nite": "tonight", tmrw: "tomorrow", tmr: "tomorrow",
    tonite: "tonight", "y'all": "you all", yall: "you all", im: "I'm", ive: "I've",
    dont: "don't", cant: "can't", didnt: "didn't", doesnt: "doesn't", isnt: "isn't", wasnt: "wasn't",
    arent: "aren't", werent: "weren't", couldnt: "couldn't", shouldnt: "shouldn't", wouldnt: "wouldn't",
    havent: "haven't", hasnt: "hasn't", hadnt: "hadn't", thats: "that's", whats: "what's", theres: "there's",
    youre: "you're", theyre: "they're", youve: "you've", weve: "we've", theyve: "they've", youll: "you'll",
    itll: "it'll", wouldve: "would've", couldve: "could've", shouldve: "should've", asap: "as soon as possible",
    ppl: "people", convo: "conversation", bday: "birthday", "b-day": "birthday", sry: "sorry", srry: "sorry",
    soz: "sorry", congrats: "congratulations", hbu: "how about you", wbu: "what about you", ikr: "I know, right",
    jk: "just kidding", "j/k": "just kidding", tysvm: "thank you so much", ofc: "of course", obv: "obviously",
    prob: "probably", probs: "probably", def: "definitely", defo: "definitely", rly: "really", srsly: "seriously",
    abt: "about", bout: "about", msg: "message", pic: "picture", pics: "pictures",
    wtf: "what the fuck", wth: "what the hell", stfu: "shut the fuck up", ffs: "for fuck's sake", omfg: "oh my God",
    lmk: "let me know", ngl: "to be honest", tbf: "to be fair", istg: "I swear to God", fml: "my life sucks",
    idgaf: "I don't give a fuck", gtfo: "get the fuck out",
    // Ajouts du 06/11/2026.
    hmu: "call me", wyd: "what are you doing", nbd: "it's not serious", tmi: "too much information",
    ily: "I love you", ilysm: "I love you so much", ily2: "I love you too", imy: "I miss you", gn: "good night", gm: "good morning", wont: "won't",
    cya: "see you", l8r: "later", gr8: "great", m8: "mate", txt: "text", ttys: "talk to you soon", yw: "you're welcome",
    hbd: "happy birthday", xoxo: "kisses", jw: "just wondering", wdym: "what do you mean", dw: "don't worry",
    smh: "unbelievable", idts: "I don't think so", otw: "on the way", bff: "best friend", bf: "boyfriend", gf: "girlfriend",
    bae: "my love", fomo: "fear of missing out", yolo: "you only live once", tryna: "trying to", finna: "going to",
    imma: "I'm going to", ima: "I'm going to", whatcha: "what are you", "c'mon": "come on", cmon: "come on",
    outta: "out of", lotta: "lot of", "y'know": "you know", whatevs: "whatever", whatev: "whatever", "w/e": "whatever",
    obvs: "obviously", deets: "details", vacay: "vacation", fave: "favorite", fav: "favorite",
    smth: "something", sth: "something", luv: "love", nite: "night", frfr: "seriously", highkey: "really",
    lowkey: "kind of", "jk jk": "just kidding",
    pto: "time off", wfh: "working from home", eod: "end of day", tbd: "to be determined", lgtm: "looks good to me",
    rsvp: "confirm your attendance", byob: "bring your own drinks", fwiw: "for what it's worth",
    "tl;dr": "in short", tldr: "in short", nsfw: "not appropriate for work",
};
const EN_SKIP_UPPER = new Set(["IM", "DEF", "PROB", "PIC", "PICS", "MSG", "ABT", "OFC", "BOUT", "GM", "GF", "BF", "JW", "DW", "TXT", "FAV", "Ima", "IMA"]);
// Sigles qu'on écrit d'ordinaire en capitales : leur développement n'est pas mis en capitales
// (« my BFF » → « my best friend », pas « my BEST FRIEND »).
const EN_ACRONYMS = new Set(["BFF", "FOMO", "YOLO", "TMI", "ILY", "ILYSM", "IMY", "HBD", "WDYM", "IDK", "IDC", "TBH", "IMO", "IMHO", "BTW", "FYI", "OMG", "ASAP", "BRB", "TTYL", "IRL", "NVM", "AFAIK", "SMH", "NGL", "LMK", "TBF", "WYD", "HMU", "NBD", "GTG", "IKR", "JK", "IDTS", "TTYS", "PTO", "WFH", "EOD", "TBD", "LGTM", "RSVP", "BYOB", "FWIW", "TLDR", "TL;DR", "NSFW", "IRL"]);

function enSms(text) {
    return replaceWords(text, EN_SMS, { skipUpper: EN_SKIP_UPPER, acronyms: EN_ACRONYMS })
        // « i » seul : I (pas dans « i.e. », « i) », « i-th »).
        .replace(/(?<![\p{L}\p{N}_'’.-])i(?=\s|['’](?:m|ve|ll|d)(?![\p{L}])|[,!?]|$)/gu, "I")
        // « u » et « r » : you / are (« r u ok », « how r u », « thank u »).
        .replace(/(?<![\p{L}\p{N}_'’-])u(?![\p{L}\p{N}_'’-])/gu, "you")
        .replace(/(?<![\p{L}\p{N}_'’-])r(?=\s+(?:you|we|they|the|these|those|there|all|so|not|going|coming|ready|ok|OK|done|sure|free|busy|home|here)(?![\p{L}]))/gu, "are")
        .replace(/(?<=(?<![\p{L}])(?:you|we|they|how|where|what|who|when|why)\s+)r(?![\p{L}\p{N}_'’-])/giu, "are")
        // « ur » : you're devant un adjectif, your sinon.
        .replace(/(?<![\p{L}\p{N}_'’-])ur(?=\s+(?:welcome|right|wrong|the\s+best|so|not|going|kidding|joking|amazing|awesome|great|late|early|sure|ready|done|free|busy|crazy|funny|sweet|kind|always|never|still|just|probably|coming|being|doing|making|lucky|wrong)(?![\p{L}]))/giu, (m) => keepCase("you're", m))
        // « ur talking about » : you're devant un verbe en -ing (pas « ur wedding »).
        .replace(/(?<![\p{L}\p{N}_'’-])ur(?=\s+(?:talking|saying|doing|going|coming|being|asking|thinking|getting|making|telling|trying|leaving|working|joking|kidding|lying|playing|eating|watching|looking|waiting|sleeping|driving|reading|calling|texting|acting|messing|freaking|overthinking|overreacting)(?![\p{L}]))/giu, (m) => keepCase("you're", m))
        .replace(/(?<![\p{L}\p{N}_'’-])ur(?![\p{L}\p{N}_'’-])/giu, (m) => keepCase("your", m))
        // « ty », « np » seuls.
        .replace(/(?<![\p{L}\p{N}_'’-])ty(?=\s*(?:[!.,]|$|\s+(?:so\s+much|very\s+much|for|guys|all)(?![\p{L}])))/giu, (m) => keepCase("thank you", m))
        .replace(/(?<![\p{L}\p{N}_'’-])np(?=\s*(?:[!.,]|$))/giu, (m) => keepCase("no problem", m))
        // « k », « kk » seuls : OK (pas « 5 k »).
        .replace(/(?<![\p{L}\p{N}_'’-]|\p{N}\s)(?:kk|k)(?=\s*(?:[!.,]|$)|\s+(?:thanks|thx|see|bye|cool|I|i)(?![\p{L}]))/gu, "OK")
        .replace(/(?<![\p{L}\p{N}_'’-])(?:okay|ok)(?![\p{L}\p{N}_'’-])/giu, "OK")
        // « bc » (because) devant un sujet, « rn » en fin de phrase, « w/ », « w/o ».
        .replace(/(?<![\p{L}\p{N}_'’-])bc(?=\s+(?:I|i|you|he|she|it|we|they|the|my|your|of|there|this|that)(?![\p{L}]))/gu, "because")
        .replace(/(?<![\p{L}\p{N}_'’-])rn(?=\s*(?:[!.,?]|$))/gu, "right now")
        .replace(/(?<![\p{L}\p{N}_'’-])w\/o(?=\s)/giu, "without")
        .replace(/(?<![\p{L}\p{N}_'’-])w\/(?=\s)/giu, "with")
        // « fr fr », « no cap » : sérieusement.
        .replace(/(?<![\p{L}\p{N}_'’-])(?:fr\s+fr|no\s+cap)(?:\s*,)?(?=\s+\p{L})/giu, (m) => keepCase("frankly,", m))
        .replace(/(?<![\p{L}\p{N}_'’-])(?:fr\s+fr|no\s+cap)(?=\s*[.!?]|\s*$)/giu, (m) => keepCase("frankly", m))
        // « but like why… » : « like » de remplissage.
        .replace(/(?<=(?<![\p{L}])(?:but|and|so|or)\s+)like\s+(?=(?:why|what|how|when|where|who|seriously|really|totally|literally)(?![\p{L}]))/giu, "")
        // « ill call u » : I'll ; « id love to » : I'd.
        .replace(/(?<![\p{L}\p{N}_'’-])ill(?=\s+(?:call|text|be|see|send|do|let|get|ask|check|try|come|go|make|take|tell|talk|meet|pick|bring|have|need|wait|write|pay|buy|keep|look|think|email|ping|message|ttyl|stop|leave|drive|grab|show|explain|fix|join)(?![\p{L}]))/gu, "I'll")
        .replace(/(?<![\p{L}\p{N}_'’-])id(?=\s+(?:love|like|rather|prefer|be|have|go|say|never|better|do)(?![\p{L}]))/gu, "I'd")
        .replace(/(I['’]ll be right back),(?=\s*(?:[.!?]|$))/gu, "$1")
        // « gotta run », « have to run » : partir.
        .replace(/(?<![\p{L}])(have\s+to|got\s+to|need\s+to)\s+run(?=\s*[,.!]|\s*$)/giu, "$1 go")
        // « …, gotta go » en début de proposition : « I have to go ».
        .replace(/(?<=(?:^|[.!?,;])\s*)(?:have\s+to|got\s+to)(?=\s+\p{L})/giu, (m) => (/^h/i.test(m) ? "I have to" : "I have to"))
        // « your choice » seul : « you choose ».
        .replace(/(?<=^\s*|[.,!?;]\s*)(?:your|ur)\s+(?:choice|call)(?=\s*[.!]|\s*$)/giu, (m) => keepCase("you choose", m));
}

const COPULA = "(?:is|['’]s|was|be|been|are|['’]re|were|looks|seems|sounds|seemed|looked|sounded)";

const HOURS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12 };
const hour = (h) => HOURS[h.toLowerCase()] ?? Number(h);
const SUBJECT_HAVE = { "we're": "we have", "we are": "we have", "i'm": "I have", "i am": "I have", "you're": "you have", "you are": "you have", "they're": "they have", "they are": "they have" };

const EN_OBJECT = { my: "me", your: "you", his: "him", her: "her", our: "us", their: "them" };
// Modal ou négation devant le verbe : la paraphrase reste à l'infinitif (« don't let the cat out of
// the bag » → « don't reveal the secret »), sinon elle passe au passé (« she let… » → « she revealed… »).
const BASE_BEFORE = "((?:don['’]t|do\\s+not|didn['’]t|did\\s+not|never|to|will|['’]ll|can|can['’]t|could|would|should|might|must|let['’]s|please)\\s+)?";

// Aides du lot 4 : sujet d'un « I'm / he's / we are… » et son complément (« I'm on a roll » → « … for me »).
const EN_SUBJECT_OF = (be) => norm(be).split(/['\s]/)[0];
const EN_OBJECT_OF = { i: "me", you: "you", he: "him", she: "her", we: "us", they: "them", it: "it" };
const EN_BE = "I['’]m|I\\s+am|you['’]re|you\\s+are|he['’]s|he\\s+is|she['’]s|she\\s+is|we['’]re|we\\s+are|they['’]re|they\\s+are";
const EN_BE_BEFORE = `(?:${S}(?:is|am|are|was|were|be|been)|['’]s|['’]m|['’]re)`;

const EN_RULES = compile([
    // --- Lot traduction 4 (14/11/2026) : expressions figées, verbes à particule et argot, d'après mes
    // propres batteries (environ 650 phrases anglaises). Chaque paraphrase a été essayée dans le
    // traducteur : « stingy » sort « apaisé », « an old friend » « un viein ami », « I'll be right
    // back » « je reviens tout de sess »…
    [`${S}the\\s+apple\\s+of\\s+(my|his|her|your|our|their)\\s+eye${E}`, (m, p) => `what ${({ my: "I love", his: "he loves", her: "she loves", your: "you love", our: "we love", their: "they love" })[p.toLowerCase()]} most`],
    [`(?<=${EN_BE_BEFORE}\\s+(?:still\\s+)?)sitting\\s+on\\s+the\\s+fence${E}`, "undecided"],
    [`${S}(${EN_BE})\\s+(?:really\\s+|just\\s+)?at\\s+the\\s+end\\s+of\\s+(?:my|his|her|our|their|your)\\s+(?:rope|tether)${E}`, (m, be) => `${EN_SUBJECT_OF(be).replace(/^i$/, "I")} can't take it anymore`],
    [`${S}(I|he|she|we|they|you)\\s+(?:was|were)\\s+at\\s+the\\s+end\\s+of\\s+(?:my|his|her|our|their|your)\\s+(?:rope|tether)${E}`, "$1 couldn't take it anymore"],
    [`${S}(get|gets|got|getting)\\s+(?:along|on)\\s+like\\s+a\\s+house\\s+on\\s+fire${E}`, "$1 along extremely well"],
    [`${S}(get|gets|got|getting)\\s+off\\s+on\\s+the\\s+wrong\\s+foot${E}`, "$1 off to a bad start"],
    [`${S}(start|starts|started)\\s+(?:off\\s+)?on\\s+the\\s+wrong\\s+foot${E}`, "$1 off badly"],
    [`${S}in\\s+(?:way\\s+)?over\\s+(?:my|his|her|our|their|your)\\s+heads?(\\s+with)?${E}`, (m, w) => (w ? "overwhelmed by" : "overwhelmed")],
    [`${S}(been|went|gone|go|going)\\s+through\\s+the\\s+wringer${E}`, "$1 through a lot"],
    [`${S}(he|she)(['’]s|\\s+is)\\s+a\\s+(?:real\\s+)?chip\\s+off\\s+the\\s+old\\s+block${E}`, (m, who, be) => `${who}${be} just like ${/^he$/i.test(who) ? "his" : "her"} father`],
    [`${S}(give|gives|gave|given|giving)\\s+up\\s+(smoking|drinking|alcohol|cigarettes|sugar|meat|coffee)${E}`, (m, v, what) => `${({ give: "quit", gives: "quits", gave: "quit", given: "quit", giving: "quitting" })[v.toLowerCase()]} ${what}`],
    [`${S}(take|takes|took|taking)\\s+after\\s+(my|his|her|your|our|their)\\s+(mother|father|mom|mum|dad|grandmother|grandfather|grandma|grandpa|parents|aunt|uncle|brother|sister)${E}`, (m, v, p, who) => `${({ take: "resemble", takes: "resembles", took: "resembled", taking: "resembling" })[v.toLowerCase()]} ${p} ${who}`],
    // « dropped out of school at sixteen » : « à seize heures » sans « the age of ».
    [`${S}(dropped\\s+out(?:\\s+of\\s+(?:high\\s+)?(?:school|college|university))?|left\\s+(?:school|home)|quit\\s+school|got\\s+married|retired|died|started\\s+(?:working|smoking|school))\\s+at\\s+(thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|twenty-one|thirty|forty|fifty|sixty|sixty-five|seventy|eighty|ninety|\\d{2})${E}(?!\\s*(?:o['’]clock|[ap]\\.?m|:|\\d|years|%|percent))`, "$1 at the age of $2"],
    [`${S}(look|looks|looked|looking)\\s+into\\s+(it|this|that|the\\s+(?:matter|issue|problem|situation|question|case|incident|complaint|bug|error))${E}`, (m, v, what) => `${({ look: "examine", looks: "examines", looked: "examined", looking: "examining" })[v.toLowerCase()]} ${what}`],
    [`${S}(do|does|did|done|doing)\\s+up\\s+((?:my|his|her|your|our|their|the|this|that|an?)\\s+(?:old\\s+|new\\s+|whole\\s+)?(?:kitchen|house|flat|bathroom|room|apartment|place|bedroom|living\\s+room|garden|attic|basement|cottage|barn|shop|office))${E}`, (m, v, what) => `${({ do: "renovate", does: "renovates", did: "renovated", done: "renovated", doing: "renovating" })[v.toLowerCase()]} ${what}`],
    // En fin de phrase seulement (« je reviens tout de sess ») : suivi d'une virgule, le modèle dit bien « je reviens ».
    [`${S}(I['’]ll|I\\s+will|we['’]ll|he['’]ll|she['’]ll|they['’]ll)\\s+be\\s+right\\s+back(?=\\s*[.!?]|\\s*$)`, "$1 be back in a moment"],
    [`${S}(was|were|is|are|been|be|lay|lying)\\s+passed\\s+out${E}`, "$1 unconscious"],
    [`${S}(pass|passes|passed|passing)\\s+out(?=\\s+(?:from|on|in|at|when|after|during|because|and|again|drunk|cold)${E}|\\s*[,.!?;]|\\s*$)`, byVerb({ pass: "faint", passes: "faints", passed: "fainted", passing: "fainting" })],
    [`${S}(back|backs|backed|backing)\\s+out\\s+of\\s+(?=(?:the|a|an|our|this|that|his|her|their|my|your)\\s+(?:\\p{L}+\\s+)?(?:deal|agreement|contract|plan|project|sale|purchase|wedding|trip|commitment|offer|merger|partnership|negotiations?|talks|race|competition|promise|arrangement|transaction|bid)${E})`, byVerb({ back: "withdraw", backs: "withdraws", backed: "withdrew", backing: "withdrawing" }, " from ")],
    [`${S}(stand|stands|stood|standing)\\s+up\\s+for${E}`, byVerb({ stand: "defend", stands: "defends", stood: "defended", standing: "defending" })],
    [`${S}as\\s+we\\s+speak${E}`, "right now"],
    [`${S}(pull|pulls|pulled|pulling)\\s+through(?=\\s*[,.!?;]|\\s+(?:after|and|but|thanks|in\\s+the\\s+end|eventually|fine|okay)${E}|\\s*$)`, byVerb({ pull: "recover", pulls: "recovers", pulled: "recovered", pulling: "recovering" })],
    [`${S}(rip|rips|ripped|ripping)\\s+(me|us|him|her|them|you|people|customers|tourists|everyone)\\s+off${E}`, (m, v, who) => `${({ rip: "scam", rips: "scams", ripped: "scammed", ripping: "scamming" })[v.toLowerCase()]} ${who}`],
    [`${S}(got|get|gets|been|was|were|being|getting)\\s+ripped\\s+off${E}`, "$1 scammed"],
    [`${S}(wrap|wraps|wrapped|wrapping)\\s+up\\s+(?=(?:this|the|our|that|today['’]s|things|it|my|your)${E})`, byVerb({ wrap: "finish", wraps: "finishes", wrapped: "finished", wrapping: "finishing" }, " "), (src) => !/gift|present|paper|blanket|scarf|warm/i.test(src)],
    [`${S}(hang|hangs|hung|hanging)\\s+out\\s+with${E}`, byVerb({ hang: "spend time", hangs: "spends time", hung: "spent time", hanging: "spending time" }, " with"), (src) => !/laundry|washing|clothes|to\s+dry/i.test(src)],
    [`${S}(hang|hangs|hung|hanging)\\s+out(?=\\s+together${E})`, byVerb({ hang: "spend time", hangs: "spends time", hung: "spent time", hanging: "spending time" }), (src) => !/laundry|washing|clothes|to\s+dry/i.test(src)],
    [`(?<!it\\s+all\\s+)${S}(hang|hangs|hung|hanging)\\s+out(?=\\s+(?:sometime|tonight|tomorrow|this|next|later|soon|more|again|after)${E}|\\s*[,.!?]|\\s*$)`, byVerb({ hang: "spend time", hangs: "spends time", hung: "spent time", hanging: "spending time" }, " together"), (src) => !/laundry|washing|clothes|to\s+dry/i.test(src)],
    [`(?<!it\\s+all\\s+)${S}(hang|hangs|hung|hanging)\\s+out(?=\\s+(?:at|on|in|around|here|there|downtown)${E})`, byVerb({ hang: "spend time", hangs: "spends time", hung: "spent time", hanging: "spending time" }), (src) => !/laundry|washing|clothes|to\s+dry/i.test(src)],
    [`${S}(blow|blows|blew|blown|blowing)\\s+(me|us|him|her|them|you)\\s+off${E}`, (m, v, who) => `${({ blow: "ignore", blows: "ignores", blew: "ignored", blown: "ignored", blowing: "ignoring" })[v.toLowerCase()]} ${who}`],
    [`${S}(turn|turns|turned|turning)\\s+in(?=\\s+(?:early|for\\s+the\\s+night|now|soon|late)${E})`, byVerb({ turn: "go to bed", turns: "goes to bed", turned: "went to bed", turning: "going to bed" })],
    [`${S}(slack|slacks|slacked|slacking)\\s+off${E}`, byVerb({ slack: "do nothing", slacks: "does nothing", slacked: "did nothing", slacking: "doing nothing" })],
    [`${S}(come|comes|came|coming)\\s+down\\s+with\\s+(?=(?:the|a|an|some|something|covid|flu|pneumonia|bronchitis|food)${E})`, byVerb({ come: "catch", comes: "catches", came: "caught", coming: "catching" }, " ")],
    [`(?<=${EN_BE_BEFORE}\\s+(?:a\\s+bit\\s+|all\\s+|still\\s+|really\\s+|currently\\s+|kind\\s+of\\s+)?)tied\\s+up(?=\\s+(?:in|with|at|until|till|all|right|this|today|tomorrow|for|on)${E}|\\s*[,.!?;]|\\s*$)`, "busy", (src) => !/rope|chair|hostage|kidnap|basement|robber|gagged|\bbound\b|handcuff|\bboat|\bdock|horse|\bdogs?\b/i.test(src)],
    [`(?<=${S}(?:until|till)\\s+)(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)(?=\\s*(?:[?.,!;:]|$))`, "$1 o'clock"],
    [`${S}(keep|keeps|kept|keeping)\\s+(me|us|him|her|them|you|everyone)\\s+posted${E}`, "$1 $2 informed"],
    [`${S}(?:screwed|messed|fucked)\\s+up\\s+big\\s+time${E}`, "really messed up"],
    [`${S}(give|gives|gave|giving)\\s+(me|us|him|her|them|you)\\s+the\\s+creeps${E}`, (m, v, who) => `${({ give: "scare", gives: "scares", gave: "scared", giving: "scaring" })[v.toLowerCase()]} ${who}`],
    [`${S}(crash|crashes|crashed|crashing)(?=\\s+(?:on|at|in)\\s+(?:my|his|her|our|their|your)\\s+\\p{L}+['’]s(?:\\s+(?:place|house|apartment|flat|couch|sofa))?${E})`, byVerb({ crash: "sleep", crashes: "sleeps", crashed: "slept", crashing: "sleeping" })],
    [`${S}(?:(?:a\\s+bit\\s+of\\s+|kind\\s+of\\s+|such\\s+)?a\\s+(?:total\\s+|real\\s+|complete\\s+)?)control\\s+freak${E}`, "someone who wants to control everything"],
    [`${S}catch\\s+(?:you|ya)\\s+later${E}`, "see you later"],
    [`${S}(I['’]m|I\\s+am|we['’]re|he['’]s|she['’]s|they['’]re)\\s+not\\s+buying\\s+(it|that|this)(?=\\s*[,.!?;]|\\s*$)`, (m, be, what) => `${({ i: "I don't", we: "we don't", he: "he doesn't", she: "she doesn't", they: "they don't" })[EN_SUBJECT_OF(be)]} believe ${what}`, (src) => !/expensive|price|cost|[$€£]|store|shop|cheap|afford|money|\bsale\b/i.test(src)],
    [`(?<=${S}(?:I|we|they|he|she)\\s+)(don['’]t|doesn['’]t|didn['’]t)\\s+buy\\s+(it|that)(?=\\s*[,.!?;]|\\s*$)`, "$1 believe $2", (src) => !/expensive|price|cost|[$€£]|store|shop|cheap|afford|money|\bsale\b|rip-?off|scam/i.test(src)],
    [`(?<=${S}(?:too|so|very|really|quite|pretty|rather|a\\s+bit|a\\s+little|sure\\s+is|sure\\s+are)\\s+)full\\s+of\\s+(?:himself|herself|yourself|yourselves|themselves|myself|ourselves)${E}`, "arrogant"],
    [`${S}(?:totally\\s+)?full\\s+of\\s+(?:himself|herself|yourself|yourselves|themselves|myself|ourselves)${E}`, "very arrogant"],
    [`${S}(I|we|you|they)\\s+could\\s+(really\\s+|sure\\s+|definitely\\s+)?use\\s+(?=(?:a|an|some|your)${E})`, (m, who, adv) => `${who} ${adv ? "really " : ""}need `],
    [`${S}(he|she)\\s+could\\s+(really\\s+|sure\\s+|definitely\\s+)?use\\s+(?=(?:a|an|some|your)${E})`, (m, who, adv) => `${who} ${adv ? "really " : ""}needs `],
    // « very drunk » sort « très ivré » ; « really drunk », « vraiment saoul ».
    [`${S}(was|were|is|are|am|i['’]m|we['’]re|they['’]re|he['’]s|she['’]s|you['’]re)\\s+(?:(?:totally|completely|absolutely|so|really|already)\\s+)?wasted(?=\\s+(?:last|at|on|after|again|yesterday|tonight|when|and)${E}|\\s*[,.!?;]|\\s*$)`, "$1 really drunk"],
    [`${S}(?:such\\s+)?a\\s+(?:real\\s+|total\\s+|complete\\s+|bit\\s+of\\s+a\\s+)?(?:cheapskate|tightwad|penny[-\\s]pincher|skinflint|miser|scrooge)${E}`, "someone who hates spending money"],
    [`(?<=${EN_BE_BEFORE}\\s+)(?:so\\s+|very\\s+|really\\s+|too\\s+|pretty\\s+|incredibly\\s+)?(?:stingy|tight-fisted|tightfisted|miserly)${E}`, "someone who hates spending money"],
    [`${S}(${EN_BE})\\s+zoning\\s+out${E}`, "$1 not paying attention"],
    [`${S}(I|he|she|we|they|you)\\s+(?:just\\s+|totally\\s+)?zoned\\s+out${E}`, (m, who) => `${who} ${/^(?:I|he|she)$/i.test(who) ? "wasn't" : "weren't"} paying attention`],
    [`${S}running\\s+(?:a\\s+bit\\s+|pretty\\s+|really\\s+|very\\s+)?low\\s+on${E}`, "running out of"],
    [`${S}give\\s+me\\s+a\\s+break(?=\\s*!|\\s*,)`, "leave me alone"],
    [`${S}(chicken|chickens|chickened|chickening)\\s+out${E}`, byVerb({ chicken: "get scared and give up", chickens: "gets scared and gives up", chickened: "got scared and gave up", chickening: "getting scared and giving up" })],
    [`${S}(that['’]s|that\\s+is|this\\s+is|that\\s+was)\\s+((?:so|totally|really)\\s+)?sick(?=\\s*!|\\s*,\\s*(?:how|dude|man|bro|where|I\\s+love|I\\s+want|can)${E})`, (m, be, adv) => `${be} ${adv ?? ""}amazing`],
    [`${S}(I['’]m|she['’]s|he['’]s|we['’]re|they['’]re|I\\s+am)\\s+(?:so|totally|completely|really)\\s+over\\s+(?=(?:it|this|that|him|her|them|you|my|his|the|all)${E})`, "$1 so tired of "],
    [`${S}(beat|beats|beating)\\s+(myself|yourself|himself|herself|ourselves|themselves)\\s+up(\\s+(?:over|about|for))?${E}`, (m, v, who, prep) => `${({ beat: "blame", beats: "blames", beating: "blaming" })[v.toLowerCase()]} ${who}${prep ? " for" : ""}`],
    [`${S}back\\s+to\\s+the\\s+drawing\\s+board${E}`, "back to the starting point"],
    [`${S}(${EN_BE})\\s+drawing\\s+a\\s+(?:total\\s+|complete\\s+)?blank${E}`, (m, be) => `${EN_SUBJECT_OF(be).replace(/^i$/, "I")} can't remember anything`],
    [`${S}(I|he|she|we|they|you)\\s+drew\\s+a\\s+(?:total\\s+|complete\\s+)?blank${E}`, "$1 couldn't remember anything"],
    [`${S}(go|goes|went|going|gone)\\s+(?:bananas|bonkers|ballistic|berserk)${E}`, "$1 crazy"],
    [`${S}a\\s+bone\\s+to\\s+pick\\s+with${E}`, "a score to settle with"],
    [`${S}not\\s+made\\s+of\\s+money${E}`, "not rich"],
    [`${S}${BASE_BEFORE}(put|puts|putting)\\s+(?:my|his|her|your|our|their)\\s+foot\\s+in\\s+(?:(?:my|his|her|your|our|their)\\s+mouth|it)${E}`, (m, base, v) => `${base ?? ""}${base ? "make" : ({ put: "made", puts: "makes", putting: "making" })[v.toLowerCase()]} a blunder`],
    [`${S}(see|sees|saw|seeing)\\s+eye\\s+to\\s+eye(\\s+with)?${E}`, (m, v, w) => `${({ see: "have", sees: "has", saw: "had", seeing: "having" })[v.toLowerCase()]} the same opinion${w ? " as" : ""}`],
    [`${S}${BASE_BEFORE}(stick|sticks|stuck|sticking)\\s+to\\s+(my|his|her|your|our|their)\\s+guns${E}`, (m, base, v, p) => `${base ?? ""}${base ? "refuse" : ({ stick: "refuse", sticks: "refuses", stuck: "refused", sticking: "refusing" })[v.toLowerCase()]} to change ${p} mind`],
    [`${S}the\\s+tables\\s+(have|had)\\s+turned${E}`, "the situation $1 reversed"],
    [`${S}(?:still\\s+)?(?:all\\s+)?up\\s+in\\s+the\\s+air${E}`, "still undecided", (src) => !/balloon|plane|\bball\b|throw|threw|hands|kite|bird|jump|toss/i.test(src)],
    [`${S}(wear|wears|wore|wearing)\\s+(my|his|her|your|our|their)\\s+hearts?\\s+on\\s+(?:my|his|her|your|our|their)\\s+sleeves?${E}`, (m, v, p) => `${({ wear: "show", wears: "shows", wore: "showed", wearing: "showing" })[v.toLowerCase()]} ${p} emotions openly`],
    [`${S}a\\s+wolf\\s+in\\s+sheep['’]s\\s+clothing${E}`, "a wolf disguised as a lamb"],
    [`${S}(work|works|worked|working)\\s+(?:my|his|her|your|our|their)\\s+fingers\\s+to\\s+the\\s+bone${E}`, "$1 extremely hard"],
    [`${S}thrown\\s+under\\s+the\\s+bus${E}`, "betrayed"],
    [`${S}(throw|throws|threw|throwing)\\s+(me|us|him|her|them|you)\\s+under\\s+the\\s+bus${E}`, (m, v, who) => `${({ throw: "betray", throws: "betrays", threw: "betrayed", throwing: "betraying" })[v.toLowerCase()]} ${who}`],
    [`${S}(?:kind|kindest|warm|warmest)\\s+regards${E}`, "best regards"],
    [`${S}(check|checking)\\s+in\\s+on\\s+(the|my|our|your)\\s+(project|progress|order|situation|status|work|application|request)${E}`, (m, v, det, what) => `${/ing$/i.test(v) ? "seeing" : "see"} how ${det} ${what} is going`],
    [`${S}(check|checking)\\s+in\\s+on\\s+(him|her|them|you)${E}`, (m, v, who) => `${/ing$/i.test(v) ? "seeing" : "see"} how ${({ him: "he is", her: "she is", them: "they are", you: "you are" })[who.toLowerCase()]} doing`],
    [`${S}(I|we|they|you)\\s+could(?:n['’]t|\\s+not)\\s+care\\s+less${E}`, "$1 really don't care"],
    [`${S}(he|she)\\s+could(?:n['’]t|\\s+not)\\s+care\\s+less${E}`, "$1 really doesn't care"],
    [`${S}(?:it\\s+|that\\s+)?serves\\s+(him|her|them|you|me|us)\\s+right${E}`, (m, who) => ({ him: "he got what he deserved", her: "she got what she deserved", them: "they got what they deserved", you: "you got what you deserved", me: "I got what I deserved", us: "we got what we deserved" })[who.toLowerCase()]],
    [`(?<=^\\s*|[.!?]\\s+|["«“]\\s*)I['’]m\\s+afraid\\s+(?:that\\s+)?(?=(?:I|we|it|you|he|she|they|there|this|that|the|my|your|our|\\p{Lu}[\\p{L}-]+)${E})`, "unfortunately, "],
    [`${S}(he|she)(?:['’]s|\\s+has)\\s+(always\\s+)?got\\s+(my|your|our|their|his|her)\\s+back${E}`, (m, who, adv, p) => `${who}'s ${adv ?? ""}there for ${EN_OBJECT[p.toLowerCase()]}`],
    [`${S}(I|we|they|you)(?:['’]ve|\\s+have)\\s+(always\\s+)?got\\s+(my|your|our|their|his|her)\\s+back${E}`, (m, who, adv, p) => `${who}${/^I$/i.test(who) ? "'m" : "'re"} ${adv ?? ""}there for ${EN_OBJECT[p.toLowerCase()]}`],
    [`${S}(${EN_BE})\\s+(?:so\\s+|totally\\s+)?toast${E}`, "$1 in big trouble"],
    [`${S}a\\s+smart\\s+cookie${E}`, "a very smart person"],
    [`${S}${BASE_BEFORE}(spill|spills|spilled|spilt|spilling)\\s+(?:my|his|her|your|our|their)\\s+guts${E}`, (m, base, v) => `${base ?? ""}${base ? "confess" : ({ spill: "confess", spills: "confesses", spilled: "confessed", spilt: "confessed", spilling: "confessing" })[v.toLowerCase()]} everything`],
    [`${S}(give|gives|gave|giving)\\s+(me|us|him|her|them|you)\\s+a\\s+hard\\s+time(\\s+(?:about|for|over))?${E}`, (m, v, who, prep) => `${({ give: "criticize", gives: "criticizes", gave: "criticized", giving: "criticizing" })[v.toLowerCase()]} ${who}${prep ? " for" : ""}`],
    [`${S}(?:we['’]re|I['’]m|you['’]re|they['’]re|he['’]s|she['’]s|that['’]s|it['’]s|we\\s+are|you\\s+are)\\s+cutting\\s+it\\s+(?:a\\s+bit\\s+|a\\s+little\\s+|pretty\\s+|really\\s+|very\\s+)?(?:close|fine)${E}`, "it's going to be tight"],
    [`${S}(scare|scares|scared)\\s+(me|us|him|her|them|you)\\s+to\\s+death${E}`, (m, v, who) => `${({ scare: "terrify", scares: "terrifies", scared: "terrified" })[v.toLowerCase()]} ${who}`],
    [`${S}scared\\s+to\\s+death${E}`, "terrified"],
    [`${S}(laugh|laughs|laughed|laughing)\\s+(?:my|his|her|your|our|their)\\s+(?:heads?|ass|asses|butts?)\\s+off${E}`, "$1 very hard"],
    [`${S}dressed\\s+to\\s+(?:kill|the\\s+nines)${E}`, "dressed very elegantly"],
    [`${S}a\\s+(?:real\\s+)?big\\s+shot${E}`, "an important person"],
    [`${S}(${EN_BE})\\s+(?:really\\s+)?on\\s+a\\s+roll${E}`, (m, be) => `everything is going well for ${EN_OBJECT_OF[EN_SUBJECT_OF(be)]}`],
    [`${S}(catch|catches|caught|catching)\\s+(me|us|him|her|them|you)\\s+(?:completely\\s+|totally\\s+)?off[-\\s]guard${E}`, (m, v, who) => `${({ catch: "take", catches: "takes", caught: "took", catching: "taking" })[v.toLowerCase()]} ${who} by surprise`],
    [`${S}caught\\s+off[-\\s]guard${E}`, "taken by surprise"],
    [`${S}(having|have|has|had)\\s+second\\s+thoughts${E}`, byVerb({ having: "starting to have doubts", have: "have doubts", has: "has doubts", had: "had doubts" })],
    [`${S}${BASE_BEFORE}(pull|pulls|pulled|pulling)\\s+it\\s+off(?=\\s*[,.!?;]|\\s*$)`, (m, base, v) => `${base ?? ""}${base ? "succeed" : ({ pull: "succeed", pulls: "succeeds", pulled: "succeeded", pulling: "succeeding" })[v.toLowerCase()]}`],
    [`${S}(crack|cracks|cracked|cracking)\\s+up(?:\\s+laughing)?(?=\\s+(?:when|at|every|as\\s+soon)${E}|\\s*[,.!?;]|\\s*$)`, byVerb({ crack: "burst out laughing", cracks: "bursts out laughing", cracked: "burst out laughing", cracking: "bursting out laughing" })],
    [`${S}${BASE_BEFORE}(let|lets|letting|blow|blows|blew|blowing)\\s+off\\s+(?:some\\s+)?steam${E}`, (m, base, v) => `${base ?? ""}${base ? "relax" : ({ let: "relaxed", lets: "relaxes", letting: "relaxing", blow: "relax", blows: "relaxes", blew: "relaxed", blowing: "relaxing" })[v.toLowerCase()]}`],
    [`${S}(?:I['’]ll|I\\s+will|I)\\s+take\\s+your\\s+word\\s+for\\s+it${E}`, "I believe you"],
    [`${S}take\\s+my\\s+word\\s+for\\s+it${E}`, "believe me"],
    [`${S}take\\s+(his|her|their)\\s+word\\s+for\\s+it${E}`, (m, p) => `believe ${EN_OBJECT[p.toLowerCase()]}`],
    [`${S}(runs|ran|running)\\s+the\\s+show${E}`, byVerb({ runs: "is in charge", ran: "was in charge", running: "in charge" })],
    [`${S}(?:around|round)\\s+the\\s+clock${E}`, "day and night"],
    [`${S}(paint|painted|painting)\\s+the\\s+town\\s+red${E}`, byVerb({ paint: "party all night", painted: "partied all night", painting: "partying all night" })],
    [`${S}(show|shows|showed|showing)\\s+off(?=\\s*[,.!?;]|\\s+(?:again|as\\s+usual|in\\s+front|to\\s+impress|all\\s+the\\s+time)${E}|\\s*$)`, byVerb({ show: "brag", shows: "brags", showed: "bragged", showing: "bragging" })],
    [`${S}(he|she)(['’]s|\\s+is)\\s+bad\\s+news${E}`, "$1$2 someone you should avoid"],
    [`${S}(guy|man|woman|girl|kid|dude)\\s+is\\s+bad\\s+news${E}`, "$1 is someone you should avoid"],
    [`${S}(root|roots|rooted|rooting)\\s+for\\s+(?=(?:you|him|her|them|us|me|the|my|our|your)${E})`, byVerb({ root: "cheer", roots: "cheers", rooted: "cheered", rooting: "cheering" }, " for ")],
    [`${S}(hit|hits|hitting)\\s+on\\s+(?=(?:me|you|him|her|them|us)${E}|(?:the|my|his|her|your|that|this|a|every)\\s+(?:\\p{L}+\\s+)?(?:waitress|waiter|girl|guy|woman|man|bartender|barmaid|girlfriend|boyfriend|wife|husband|sister|brother|friend|colleague|coworker|neighbor|neighbour|boss|secretary|nurse|receptionist|assistant|intern|cashier|student|teacher)${E})`, byVerb({ hit: "flirt", hits: "flirts", hitting: "flirting" }, " with ")],
    [`(?<=(?:${S}(?:is|was)|['’]s)\\s+(?:so\\s+|really\\s+|totally\\s+)?)two-faced(?=\\s*[,.!?;]|\\s*$)`, "a hypocrite"],
    [`${S}(I|you|he|she|we|they)\\s+(?:really\\s+|totally\\s+)?blew\\s+it(?=\\s*[,.!?;]|\\s*$)`, "$1 ruined everything"],
    [`${S}(don['’]t|didn['’]t|won['’]t|gonna|going\\s+to|will|['’]ll|might|could)\\s+blow\\s+it(?=\\s*[,.!?;]|\\s*$)`, "$1 ruin everything"],
    [`${S}(you|you\\s+guys)\\s+rock(?=\\s*[,.!]|\\s*$)`, "$1 are awesome"],
    [`${S}(?:such\\s+)?a\\s+(?:real\\s+|total\\s+|little\\s+)?chatterbox${E}`, "very talkative"],
    [`${S}down\\s+in\\s+the\\s+dumps${E}`, "depressed"],
    [`${S}full\\s+of\\s+beans${E}`, "full of energy"],
    // Suite du lot 4 : deuxième série de batteries (expressions, verbes à particule, argot britannique).
    [`${S}cost(s|ing)?\\s+(me\\s+|him\\s+|her\\s+|us\\s+|them\\s+|you\\s+)?a\\s+pretty\\s+penny${E}`, (m, end, who) => `cost${end ?? ""} ${who ?? ""}a fortune`],
    [`${S}(go|goes|went|going)\\s+down\\s+to\\s+the\\s+wire${E}`, byVerb({ go: "last", goes: "lasts", went: "lasted", going: "lasting" }, " until the very last moment")],
    [`${S}(let|lets|letting)\\s+(him|her|me|us|them|you)\\s+off\\s+the\\s+hook${E}`, "$1 $2 go without punishment"],
    [`${S}on\\s+top\\s+of\\s+the\\s+world${E}`, "extremely happy"],
    [`${S}snowed\\s+under${E}`, "overwhelmed"],
    [`${S}(throw|throws|threw|throwing|thrown)\\s+caution\\s+to\\s+the\\s+winds?${E}`, byVerb({ throw: "take", throws: "takes", threw: "took", throwing: "taking", thrown: "taken" }, " a big risk")],
    [`${S}(get|gets|got|getting)\\s+(?:all\\s+)?bent\\s+out\\s+of\\s+shape${E}`, "$1 very upset"],
    [`${S}burn(ed|ing|s|t)?\\s+(?:your|my|his|her|our|their|all|any)\\s+bridges${E}`, (m, end) => `${({ ing: "cutting", s: "cuts" })[end ?? ""] ?? "cut"} ties`],
    [`${S}(clear|clears|cleared|clearing)\\s+the\\s+air${E}`, byVerb({ clear: "have", clears: "has", cleared: "had", clearing: "having" }, " an honest talk")],
    [`${S}(come|comes|came|coming)\\s+clean${E}`, byVerb({ come: "tell", comes: "tells", came: "told", coming: "telling" }, " the truth")],
    [`${S}(dig|digs|dug|digging)\\s+in\\s+(?:his|her|my|your|our|their)\\s+heels${E}`, byVerb({ dig: "refuse", digs: "refuses", dug: "refused", digging: "refusing" }, " to give in")],
    [`${S}(dodge|dodged|dodging)\\s+a\\s+bullet${E}`, byVerb({ dodge: "narrowly avoid", dodged: "narrowly avoided", dodging: "narrowly avoiding" }, " a disaster")],
    [`${S}(fall|falls|fell|fallen|falling)\\s+on\\s+deaf\\s+ears${E}`, byVerb({ fall: "go unheard", falls: "goes unheard", fell: "went unheard", fallen: "gone unheard", falling: "going unheard" })],
    [`${S}(give|gives|gave|giving)\\s+it\\s+a\\s+(?:shot|go|whirl)${E}`, "$1 it a try"],
    [`${S}(I|you|he|she|we|they)\\s+had\\s+a\\s+change\\s+of\\s+heart${E}`, (m, who) => `${who} changed ${EN_POSSESSIVE[who.toLowerCase()]} mind`],
    [`${S}(hit|hits)\\s+the\\s+ground\\s+running${E}`, (m, v) => `${/s$/i.test(v) ? "gets" : "got"} off to a great start`],
    [`${S}(let['’]s|to|should|better|rather|just)\\s+play\\s+it\\s+safe${E}`, "$1 be careful"],
    [`${S}(pull|pulls|pulled|pulling)\\s+the\\s+plug\\s+on${E}`, byVerb({ pull: "end", pulls: "ends", pulled: "ended", pulling: "ending" })],
    [`${S}(run|runs|ran|running)\\s+out\\s+of\\s+steam${E}`, "$1 out of energy"],
    [`${S}(take|takes|took|taking|taken)\\s+(?:a|its|their)\\s+(?:heavy\\s+|serious\\s+|real\\s+)?toll\\s+on${E}`, byVerb({ take: "damage", takes: "damages", took: "damaged", taking: "damaging", taken: "damaged" })],
    [`${S}(turn|turns|turned|turning)\\s+over\\s+a\\s+new\\s+leaf${E}`, byVerb({ turn: "start", turns: "starts", turned: "started", turning: "starting" }, " a new life")],
    [`${S}when\\s+push\\s+comes\\s+to\\s+shove${E}`, "when it really matters"],
    [`${S}zip\\s+(?:your\\s+lips?|it)${E}(?!\\s+up${E})`, "be quiet"],
    [`${S}what\\s+a\\s+bummer${E}`, "what a pity"],
    [`${S}are\\s+you\\s+for\\s+real${E}`, "are you serious"],
    [`${S}low-?key\\s+(?=(?:love|like|hate|want|think|miss|enjoy|loved|liked|hated|wanted)${E})`, "secretly "],
    [`${S}(was|were|am|is|are|i['’]m|he['’]s|she['’]s|we['’]re|they['’]re)\\s+((?:absolutely|so|really|totally)\\s+)?gutted${E}`, (m, be, adv) => `${be} ${adv ?? ""}devastated`],
    [`${S}bloody\\s+(?=(?:freezing|cold|hot|brilliant|awful|good|great|stupid|useless|expensive|hard|difficult|annoying|ridiculous|marvellous|marvelous|late|early|long|tired|hungry)${E})`, "really "],
    [`(?<=${EN_BE_BEFORE}\\s+)such\\s+a\\s+drag${E}`, "so boring"],
    [`${S}such\\s+a\\s+klutz${E}`, "so clumsy"],
    [`${S}a\\s+(?:total\\s+|real\\s+)?klutz${E}`, "very clumsy"],
    [`${S}(get|gets|got|getting)\\s+ripped${E}`, "$1 very muscular", /\bgym\b|workout|muscle|weights|training|protein/i],
    [`${S}(?:ticked|cheesed)\\s+off${E}`, "annoyed"],
    [`(?<=${EN_BE_BEFORE}\\s+|${S}got\\s+)total(?:l)?ed${E}`, "completely destroyed", /\bcars?\b|truck|\bvan\b|bike|motorcycle|vehicle|accident|crash/i],
    [`${S}(${EN_BE})\\s+(?:so\\s+|totally\\s+)?screwed(?=\\s+if${E}|\\s*[,.!]|\\s*$)`, "$1 in big trouble"],
    [`${S}(weather|food|service|movie|hotel|day|week|job|mood|coffee|connection)\\s+(is|was)\\s+(?:really\\s+|pretty\\s+|so\\s+)?(?:lousy|crappy)${E}`, "$1 $2 awful"],
    [`${S}(feel|feels|feeling|felt)\\s+(?:really\\s+|pretty\\s+|so\\s+)?(?:lousy|crappy)${E}`, "$1 awful"],
    [`(?<=${EN_BE_BEFORE}\\s+)acting\\s+up${E}`, "not working properly"],
    [`${S}on\\s+the\\s+fritz${E}`, "broken"],
    [`${S}died\\s+on\\s+me${E}`, "stopped working", /laptop|phone|\bcar\b|computer|battery|printer|engine|\bPC\b|tablet|watch/i],
    [`(?<=${S}(?:need\\s+to|needs\\s+to|want\\s+to|going\\s+to|have\\s+to)\\s+)crash(?=\\s*[,.!]|\\s+(?:early|soon)${E}|\\s*$)`, "sleep"],
    [`${S}a\\s+(?:real\\s+|true\\s+)?go-getter${E}`, "a very ambitious person"],
    [`${S}a\\s+(?:real\\s+|true\\s+)?people\\s+person${E}`, "very sociable"],
    [`${S}a\\s+(?:real\\s+|total\\s+)?pain\\s+to\\s+(work|live|deal|travel|talk)\\s+with${E}`, "very difficult to $1 with"],
    [`${S}(${EN_BE})\\s+a\\s+(?:real\\s+|total\\s+)?sucker\\s+for${E}`, (m, be) => `${EN_SUBJECT_OF(be).replace(/^i$/, "I")} can't resist`],
    [`${S}(he|she)(?:['’]s\\s+got|\\s+has)\\s+a\\s+(?:very\\s+|really\\s+)?short\\s+fuse${E}`, "$1 gets angry very easily"],
    [`${S}(I|you|we|they)(?:['’]ve\\s+got|\\s+have)\\s+a\\s+(?:very\\s+|really\\s+)?short\\s+fuse${E}`, "$1 get angry very easily"],
    [`${S}a\\s+tough\\s+nut\\s+to\\s+crack${E}`, "very hard to deal with"],
    [`${S}(he|she)(?:['’]s\\s+got|\\s+has)\\s+(?:such\\s+)?a\\s+big\\s+mouth${E}`, "$1 talks too much"],
    [`${S}(he|she)(?:['’]s|\\s+is)\\s+all\\s+talk(?:\\s+and\\s+no\\s+action)?${E}`, "$1 talks a lot but never does anything"],
    [`${S}a\\s+sore\\s+loser${E}`, "a bad loser"],
    [`${S}a\\s+(bit\\s+of\\s+a\\s+)?loose\\s+cannon${E}`, (m, bit) => (bit ? "a bit unpredictable" : "unpredictable")],
    [`${S}(he|she)(?:['’]s|\\s+is)\\s+a\\s+(?:fast|quick)\\s+learner${E}`, "$1 learns quickly"],
    [`${S}I(?:['’]m|\\s+am)\\s+a\\s+(?:fast|quick)\\s+learner${E}`, "I learn quickly"],
    [`${S}a\\s+(?:real\\s+|total\\s+)?slave\\s+driver${E}`, "a tyrant"],
    [`${S}a\\s+(?:bit\\s+of\\s+a\\s+|real\\s+|total\\s+)?bookworm${E}`, "someone who loves reading"],
    [`(?<=(?:${S}(?:are|were)|['’]re)\\s+)(?:like\\s+)?two\\s+peas\\s+in\\s+a\\s+pod${E}`, "exactly alike"],
    [`${S}like\\s+chalk\\s+and\\s+cheese${E}`, "completely different"],
    [`${S}a\\s+jack-of-all-trades${E}`, "someone who can do everything"],
    [`${S}(give|gives|gave|giving)\\s+(me|us|him|her|them|you)\\s+a\\s+heads[-\\s]up(\\s+(?:about|on))?${E}`, (m, v, who, prep) => `${({ give: "warn", gives: "warns", gave: "warned", giving: "warning" })[v.toLowerCase()]} ${who}${prep ? " about" : ""}`],
    [`${S}gave\\s+(him|her|them|you|me)\\s+a\\s+ring(?=\\s+(?:last\\s+night|yesterday|this\\s+morning|earlier|back)${E})`, "called $1"],
    [`${S}(I['’]ll|will|can|could|to|please)\\s+give\\s+(him|her|them|you|me)\\s+a\\s+(?:ring|buzz|bell)${E}`, "$1 call $2"],
    [`${S}(?:give\\s+it\\s+a\\s+rest|knock\\s+it\\s+off|cut\\s+it\\s+out)${E}`, "stop it"],
    [`${S}take\\s+a\\s+seat${E}`, "sit down"],
    [`${S}came\\s+up\\s+short\\s+on\\s+(?:the\\s+|my\\s+|his\\s+|her\\s+|our\\s+|their\\s+)?(rent|bills?|payment|mortgage)${E}`, "didn't have enough money for the $1"],
    [`${S}letting\\s+up${E}`, "calming down", /\brain|storm|wind|snow|weather/i],
    [`${S}(doesn['’]t|don['’]t|didn['’]t|can['’]t)\\s+measure\\s+up\\s+to${E}`, (m, v) => `${({ "doesn't": "isn't", "don't": "aren't", "didn't": "wasn't", "can't": "isn't" })[norm(v)]} as good as`],
    [`${S}(brush|brushing|brushed)\\s+up\\s+on${E}`, byVerb({ brush: "improve", brushing: "improving", brushed: "improved" })],
    [`${S}(cut|cuts|cutting)\\s+back\\s+on${E}`, byVerb({ cut: "reduce", cuts: "reduces", cutting: "reducing" })],
    [`${S}(run|runs|ran|running)\\s+up\\s+(?=(?:\\p{L}+\\s+){1,3}(?:bills?|debts?|tab|charges|costs)${E})`, byVerb({ run: "accumulate", runs: "accumulates", ran: "accumulated", running: "accumulating" }, " ")],
    [`${S}(talk|talks|talked|talking)\\s+(me|us|him|her|them|you)\\s+out\\s+of${E}`, (m, v, who) => `${({ talk: "dissuade", talks: "dissuades", talked: "dissuaded", talking: "dissuading" })[v.toLowerCase()]} ${who} from`],
    [`${S}${BASE_BEFORE}(put|puts|putting)\\s+(me|us|him|her|them|you)\\s+down(?=\\s+(?:in\\s+front|all\\s+the\\s+time|constantly|again|every)${E})`, (m, base, v, who) => `${base ?? ""}${base ? "humiliate" : ({ put: "humiliated", puts: "humiliates", putting: "humiliating" })[v.toLowerCase()]} ${who}`],
    [`${S}${BASE_BEFORE}(put|puts|putting)\\s+(it|this|that|things)\\s+off${E}`, (m, base, v, what) => `${base ?? ""}${base ? "postpone" : ({ put: "postponed", puts: "postpones", putting: "postponing" })[v.toLowerCase()]} ${what}`],
    [`${S}step(ped|ping|s)?\\s+up\\s+(?:our|my|your|his|her|their)\\s+game${E}`, (m, end) => `${({ ped: "made", ping: "making", s: "makes" })[end ?? ""] ?? "make"} more effort`],
    [`${S}(fall|falls|fell|fallen|falling)\\s+apart${E}`, byVerb({ fall: "collapse", falls: "collapses", fell: "collapsed", fallen: "collapsed", falling: "collapsing" }), /\bdeal|plan|negotiation|marriage|project|agreement|talks\b|merger|partnership/i],
    [`${S}(fall|falls|fell|fallen|falling)\\s+for\\s+(?=(?:the|a|an|this|that|his|her|their|your|my|every)\\s+(?:\\p{L}+\\s+)?(?:scam|trick|lie|lies|joke|prank|trap|bait|hoax|excuse|story)${E})`, byVerb({ fall: "be fooled by", falls: "is fooled by", fell: "was fooled by", fallen: "been fooled by", falling: "being fooled by" }, " ")],
    [`${S}(fall|fell|fallen|falling)\\s+out\\s+over${E}`, byVerb({ fall: "quarrel", fell: "quarrelled", fallen: "quarrelled", falling: "quarrelling" }, " over")],
    [`(?<!(?:car|engine|truck|motorcycle|motorbike|exhaust|gun|vehicle|bus|van)\\s+)${S}backfire(d|s)?${E}`, (m, end) => `${({ d: "had", s: "has" })[end ?? ""] ?? "have"} the opposite effect`],
    [`(?<=(?:${S}(?:have|has|had)|['’](?:ve|d))\\s+(?:just\\s+|already\\s+)?)(?:dozed|nodded)\\s+off${E}`, "fallen asleep"],
    [`${S}(doze|dozes|dozed|dozing|nod|nods|nodded|nodding)\\s+off${E}`, (m, v) => ({ doze: "fall asleep", nod: "fall asleep", dozes: "falls asleep", nods: "falls asleep", dozed: "fell asleep", nodded: "fell asleep", dozing: "falling asleep", nodding: "falling asleep" })[v.toLowerCase()]],
    [`${S}(own|owns|owned|owning)\\s+up\\s+to${E}`, byVerb({ own: "admit", owns: "admits", owned: "admitted", owning: "admitting" })],
    [`${S}(he|she)(?:['’]s|\\s+is)\\s+dying\\s+for${E}`, "$1 really wants"],
    [`${S}I(?:['’]m|\\s+am)\\s+dying\\s+for${E}`, "I really want"],
    [`${S}(cheer|cheers|cheered|cheering)\\s+(me|us|him|her|them|you)\\s+up${E}`, (m, v, who) => `${({ cheer: "comfort", cheers: "comforts", cheered: "comforted", cheering: "comforting" })[v.toLowerCase()]} ${who}`],
    [`${S}(pass|passes|passed|passing)\\s+up\\s+(?=(?:a|an|the|this|that|such)\\s+(?:\\p{L}+\\s+){0,2}(?:opportunity|chance|offer|job|promotion|deal)${E})`, byVerb({ pass: "miss", passes: "misses", passed: "missed", passing: "missing" }, " ")],
    [`${S}(make|makes|made|making)\\s+it\\s+to\\s+the\\s+(finals?|semi-?finals?|next\\s+round|podium)${E}`, (m, v, what) => `${({ make: "reach", makes: "reaches", made: "reached", making: "reaching" })[v.toLowerCase()]} the ${what}`],
    [`${S}(we|they)\\s+made\\s+up(?=\\s+(?:after|quickly|the\\s+next|eventually|in\\s+the\\s+end)${E}|\\s*[,.!]|\\s*$)`, "$1 reconciled"],
    [`${S}(doesn['’]t|don['’]t|didn['’]t)\\s+add\\s+up${E}`, "$1 make sense"],
    [`${S}speak\\s+up(?=\\s*[,!]|\\s+(?:please|a\\s+bit)${E})`, "speak louder"],
    [`${S}cheer\\s+up(?=\\s*[,!.])`, "don't be sad"],
    [`${S}after\\s+(the|our|their|that)\\s+fight${E}`, "after $1 quarrel", (src) => !/box|punch|\bring\b|\bwar\b|soldier|army|match|street|knife|\bgun|police/i.test(src)],
    // --- Lot traduction 3 (14/11/2026) : tournures figées, argot et verbes à particule. Chaque
    // tournure devient une phrase simple que le modèle traduit bien.
    [`${S}a\\s+penny\\s+for\\s+your\\s+thoughts${E}`, "what are you thinking about"],
    [`${S}out\\s+of\\s+the\\s+blue${E}`, "without warning"],
    [`${S}back\\s+to\\s+square\\s+one${E}`, "back to the starting point"],
    [`${S}(bent|bend|bends|bending)\\s+over\\s+backwards?${E}`, (m, v) => `${({ bent: "did", bend: "do", bends: "does", bending: "doing" })[v.toLowerCase()]} everything possible`],
    [`${S}a\\s+taste\\s+of\\s+(?:his|her|their|my|your|our)\\s+own\\s+medicine${E}`, "the same treatment"],
    [`${S}(forget|forgot|forgive|forgave|settle|settled|resolve|resolved|had|have|has|having|bury|buried|over)\\s+((?:about\\s+)?(?:(?:last\\s+\\p{L}+|yesterday)['’]s\\s+|that\\s+|this\\s+|our\\s+|their\\s+|his\\s+|her\\s+|my\\s+|your\\s+|the\\s+|an?\\s+)(?:big\\s+|stupid\\s+|silly\\s+|heated\\s+|nasty\\s+|bitter\\s+|little\\s+|small\\s+)?)argument${E}`, "$1 $2quarrel"],
    [`${S}(i['’]m|i\\s+am|he['’]s|she['’]s|we['’]re|they['’]re|you['’]re|am|is|are|was|were)\\s+((?:totally|completely|absolutely|so|really)\\s+)?(?:wiped|bushed|pooped|knackered|zonked|shattered|beat)(?:\\s+out)?(?=\\s*(?:[,.;!?]|$)|\\s+(?:after|from|today|tonight|now|already|again)\\b)`, "$1 $2exhausted"],
    [`${S}(concert|show|party|game|goal|trick|move|car|song|track|movie|video|view|set|gig|match|jump|ride|design|bike|setup|build|night|day|place|club|vibe|vibes|crowd)\\s+(is|was|were|are|looks|looked)\\s+((?:so|really|totally|pretty|absolutely)\\s+)?(?:sick|lit|fire|dope)${E}`, "$1 $2 $3awesome"],
    [`${S}(ghost|ghosts|ghosted|ghosting)\\s+(me|him|her|them|us|you)${E}`, (m, v, who) => `${({ ghost: "disappear", ghosts: "disappears", ghosted: "disappeared", ghosting: "disappearing" })[v.toLowerCase()]} from ${({ me: "my", him: "his", her: "her", them: "their", us: "our", you: "your" })[who.toLowerCase()]} life`],
    [`${S}(?:he|she|they|you|i|we)(?:['’]s|['’]re|['’]m|\\s+(?:is|are|am|was|were))\\s+(?:(?:totally|really|absolutely|completely)\\s+)?loaded${E}`, (m) => m.replace(/loaded$/i, "rich"), /\b(?:owns?|money|rich|wealth\w*|millions?|billion\w*|inherit\w*|fortune|yacht|mansion|villa|hotels?|paid|salary|cash|bank|expensive|luxury|spend\w*|spent)\b/i],
    [`${S}(was|were|is|are|am|i['’]m|we['’]re|they['’]re|he['’]s|she['’]s|you['’]re|got|get|gets|getting)\\s+((?:totally|completely|absolutely|so|really|already)\\s+)?(?:hammered|plastered|sloshed)${E}(?!\\s+(?:by\\s+(?:the|a|an|his|her|their|critics|inflation)|with|for)\\b)`, "$1 $2drunk"],
    [`${S}(got|get|gets|getting)\\s+((?:totally|completely|absolutely|so|really|already)\\s+)?(?:wasted|smashed|trashed)${E}(?!\\s+(?:by|with|for|on|in)\\b)`, "$1 $2drunk"],
    [`${S}(got|get|gets|getting)\\s+((?:my|your|his|her|our|their|the|a|an)\\s+(?:\\p{L}+\\s+)?\\p{L}+)\\s+(repaired|fixed|cleaned|washed|painted|serviced|checked|installed|replaced|delivered|printed|tested|inspected|updated|upgraded)${E}`, (m, v, np, pp) => `${({ got: "had", get: "have", gets: "has", getting: "having" })[v.toLowerCase()]} ${np} ${pp}`],
    [`${S}(had|have|has|having|got|get|gets|getting)\\s+(?:my|your|his|her|our|their)\\s+hair\\s+(?:cut|trimmed)${E}`, (m, v) => `${({ had: "got", have: "get", has: "gets", having: "getting" })[v.toLowerCase()] ?? v} a haircut`],
    [`${S}(look|looks|looked|looking)\\s+up\\s+to(?!\\s+the\\s+(?:sky|ceiling|stars|sun|moon|top|clouds|heavens)|\\s+at\\b|\\s+and\\b)${E}`, (m, v) => ({ look: "admire", looks: "admires", looked: "admired", looking: "admiring" })[v.toLowerCase()]],
    [`${S}(fall|falls|fell|fallen|falling)\\s+through(?=\\s*(?:[,.;!?]|$)|\\s+(?:at|in|on|because|due|when|after|and|but|so|again|completely|entirely|once|as)\\b)`, (m, v) => ({ fall: "fail", falls: "fails", fell: "failed", fallen: "failed", falling: "failing" })[v.toLowerCase()]],
    [`${S}(hold|holds|held|holding)\\s+(me|us|him|her|them|you)\\s+up${E}`, (m, v, who) => `${({ hold: "delay", holds: "delays", held: "delayed", holding: "delaying" })[v.toLowerCase()]} ${who}`],
    [`${S}(was|were|is|are|been|be|being)\\s+made\\s+to\\s+(?!order\\b|measure\\b|last\\b|fit\\b|look\\b|seem\\b|feel\\b|believe\\b|think\\b|appear\\b|sound\\b)`, "$1 forced to "],
    [`${S}college${E}`, "university", /scholarship|tuition|campus|degree|graduat\w+|undergrad\w*|freshman|sophomore|professor|semester|enrol\w+|admission|student\s+loan|\bdorm/i],
    [`${S}(get|gets|got|getting)\\s+back\\s+to\\s+(you|him|her|them|us|me)${E}`, (m, v, who) => `${({ get: "reply", gets: "replies", got: "replied", getting: "replying" })[v.toLowerCase()]} to ${who}`],
    [`${S}(server|servers|website|site|service|system|network|app|database|API|connection|internet|wifi|wi-fi|email|mail|portal|platform|page|line|lines)\\s+(is|are|was|were)\\s+down${E}`, "$1 $2 out of service"],
    [`${S}running\\s+((?:about|around|roughly|approximately)\\s+)?((?:\\p{L}+|\\d+)\\s+(?:minutes?|hours?)|an\\s+hour|a\\s+few\\s+minutes)\\s+late${E}`, "$1$2 late"],
    [`(?<=${S}at\\s+)(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)(?=\\s*(?:[?.,!;:]|$)|\\s+(?:and|but|so|tomorrow|tonight|today|sharp)\\b)`, "$1 o'clock"],
    [`${S}(two|three|four|five|six|seven|eight|nine|ten)\\s+miles?${E}`, (m, n) => `${({ two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 })[n.toLowerCase()]} miles`],
    [`${S}(serves|serving|feeds)\\s+(two|three|four|five|six|seven|eight|nine|ten|twelve|\\d+)(?:\\s+(?:people|persons|guests|adults))?(?=\\s*[,.;!?]|\\s+and\\b|$)`, "makes $2 servings"],
    [`${S}(let['’]s|time\\s+to|gonna|going\\s+to|gotta|got\\s+to|have\\s+to|need\\s+to|should)\\s+(?:bounce|bail|scram)(?=\\s+(?:before|now|soon|and|early)\\b|\\s*[,.;!?]|$)`, "$1 leave"],
    // Argot et tournures que le modèle rend mot à mot (essai du 14/11/2026 sur mes propres phrases).
    [`${S}a\\s+(?:whole\\s+|completely\\s+|totally\\s+)?different\\s+kettle\\s+of\\s+fish${E}`, "a completely different matter"],
    [`${S}(blow|blows|blew|blown|blowing)\\s+(my|his|her|their|our|your)\\s+mind${E}`, (m, v, who) => `${({ blow: "amaze", blows: "amazes", blew: "amazed", blown: "amazed", blowing: "amazing" })[v.toLowerCase()]} ${({ my: "me", his: "him", her: "her", their: "them", our: "us", your: "you" })[who.toLowerCase()]}`],
    [`${S}over\\s+the\\s+moon${E}`, "very happy"],
    [`${S}(?:such\\s+)?a\\s+(?:bit\\s+of\\s+a\\s+|little\\s+|total\\s+|real\\s+)?drama\\s+queen${E}`, "someone who dramatizes everything"],
    [`${S}(crash|crashes|crashed|crashing)(?=\\s+(?:on|at|in)\\s+(?:my|his|her|our|their|your|\\p{L}+['’]s)\\s+(?:\\p{L}+\\s+){0,2}(?:place|house|apartment|flat|home|couch|sofa|floor|room)${E})`, (m, v) => ({ crash: "sleep", crashes: "sleeps", crashed: "slept", crashing: "sleeping" })[v.toLowerCase()]],
    [`${S}(was|is|were|are|been)\\s+a\\s+(?:total\\s+|complete\\s+|huge\\s+|big\\s+|massive\\s+)?flop${E}`, "$1 a complete failure"],
    [`${S}(make|makes|made|making)\\s+head\\s+or\\s+tail\\s+of${E}`, "$1 any sense of"],
    [`${S}a\\s+(?:total\\s+|real\\s+)?couch\\s+potato${E}`, "someone who spends all day on the couch"],
    [`${S}cheesy${E}`, "corny"],
    [`${S}(bail|bails|bailed|bailing)\\s+on\\s+(me|us|him|her|them|you)${E}`, (m, v, who) => `${({ bail: "let", bails: "lets", bailed: "let", bailing: "letting" })[v.toLowerCase()]} ${who} down`],
    [`${S}(?:so|totally|completely|really|just)\\s+done\\s+with${E}`, "fed up with"],
    [`${S}sketchy${E}`, "shady"],
    [`${S}(throw|throws|threw|throwing|thrown)\\s+shade\\s+(?:at|on)${E}`, (m, v) => ({ throw: "mock", throws: "mocks", threw: "mocked", throwing: "mocking", thrown: "mocked" })[v.toLowerCase()]],
    [`${S}(such\\s+a|a|total|big|real)\\s+flex(?![\\p{L}])`, "$1 show-off"],
    [`${S}(slay|slays|slayed|slaying)\\s+(?=(?:that|the|this|it|my|her|his|their)\\b)`, (m, v) => `${({ slay: "excel at", slays: "excels at", slayed: "excelled at", slaying: "excelling at" })[v.toLowerCase()]} `],
    [`${S}a\\s+(?:total\\s+|real\\s+)?lightweight${E}`, "someone who can't hold their alcohol", /\b(?:beers?|drinks?|alcohol|wine|shots?|glasses?)\b/i],
    [`${S}(bomb|bombs|bombed|bombing)\\s+(it|(?:the|that|this|my|an?|our|his|her)\\s+(?:exam|test|interview|quiz|audition|presentation|final|midterm|assignment|class|course))${E}`, (m, v, what) => `${({ bomb: "fail", bombs: "fails", bombed: "failed", bombing: "failing" })[v.toLowerCase()]} ${what.replace(/\binterview$/i, "job interview")}`],
    [`${S}a\\s+(?:total\\s+|real\\s+)?pushover${E}`, "someone who gives in to everyone"],
    [`${S}stay\\s+away\\s+from${E}`, "keep your distance from"],
    [`${S}(screw|screws|screwed|screwing)\\s+up${E}`, (m, v) => ({ screw: "mess", screws: "messes", screwed: "messed", screwing: "messing" })[v.toLowerCase()] + " up"],
    [`${S}(chicken|chickens|chickened|chickening)\\s+out${E}`, (m, v) => ({ chicken: "back", chickens: "backs", chickened: "backed", chickening: "backing" })[v.toLowerCase()] + " out"],
    [`${S}((?:i['’]m|he['’]s|she['’]s|we['’]re|they['’]re|you['’]re|am|is|are)\\s+(?:(?:totally|really|so|super|pretty|very|way|kinda|kind\\s+of)\\s+)?)into\\s+(?!the\\b|a\\b|an\\b)`, "$1passionate about "],
    [`${S}(party|joke|excuse|movie|show|game|gift|idea|story|song|date|event|speech)\\s+(is|was|were|are)\\s+((?:kinda|kind\\s+of|so|really|pretty|a\\s+bit|a\\s+little|totally|super)\\s+)?lame${E}`, "$1 $2 $3boring"],
    // « since he was six » : le modèle invente un mot (« depuis l'heize », « dix ana ») ; avec
    // « years old », il traduit bien (« depuis l'âge de six ans »).
    [`${S}(since\\s+(?:I|you|he|she|we|they)\\s+(?:was|were)\\s+(?:\\d{1,3}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety))(?!\\s*(?:years|months|weeks|days|hours|minutes|o['’]clock|percent|%|[\\p{L}\\p{N}-]))`, "$1 years old"],
    // --- Expressions figées et proverbes (06/11/2026) : tournure simple, ou équivalent français mot
    // à mot (« when pigs fly » → « when hens have teeth » → « quand les poules auront des dents »).
    [`${S}${BASE_BEFORE}(let|lets|letting)\\s+the\\s+cat\\s+out\\s+of\\s+the\\s+bag${E}`, (m, base, verb) => `${base ?? ""}${base ? "reveal" : ({ let: "revealed", lets: "reveals", letting: "revealing" })[verb.toLowerCase()]} the secret`],
    [`(all\\s+(?:your|my|our|their|his|her|the)\\s+eggs\\s+in\\s+)one\\s+basket${E}`, "$1the same basket"],
    [`(?<=(?:I['’]m|I\\s+am|you['’]re|you\\s+are|we['’]re|we\\s+are|they['’]re|they\\s+are|he['’]s|she['’]s|I\\s+was|still|kind\\s+of|a\\s+bit)\\s+)on\\s+the\\s+fence${E}`, "undecided"],
    [`${S}(?:sitting|sit)\\s+on\\s+the\\s+fence(?=\\s+(?:about|regarding|over|whether|on\\s+whether)${E})`, "being undecided"],
    [`${S}(?:the\\s+ball\\s+is|the\\s+ball['’]s)\\s+in\\s+(your|my|his|her|our|their)\\s+court${E}`, (m, pos) => `it is ${pos.toLowerCase()} turn to decide`],
    [`${S}(has|have|had|['’]s\\s+got|['’]ve\\s+got|got)\\s+a\\s+(?:big\\s+|huge\\s+|real\\s+)?chip\\s+on\\s+(?:her|his|my|your|their|our)\\s+shoulders?(?=\\s+(?:since|ever\\s+since|for)${E})`, (m, verb) => `${/^had$/i.test(verb) ? "had" : /^(?:have|['’]ve\s+got)$/i.test(verb) ? "have" : "has"} held a grudge`],
    [`${S}(has|have|had|['’]s\\s+got|['’]ve\\s+got|got)\\s+a\\s+(?:big\\s+|huge\\s+|real\\s+)?chip\\s+on\\s+(?:her|his|my|your|their|our)\\s+shoulders?${E}`, (m, verb) => `${/^had$/i.test(verb) ? "held" : /^(?:have|['’]ve\s+got)$/i.test(verb) ? "hold" : "holds"} a grudge`],
    [`(?<=^\\s*|[.!?;]\\s+)bite\\s+the\\s+bullet\\s+and\\s+`, "be brave: "],
    [`${S}(bite|bit|biting|bites)\\s+the\\s+bullet${E}`, (m, verb) => `${({ bite: "find", bit: "found", biting: "finding", bites: "finds" })[verb.toLowerCase()]} the courage`],
    [`${S}judge\\s+a\\s+book\\s+by\\s+its\\s+cover${E}`, "judge people by their appearance"],
    [`${S}(get|got|getting|gets|gotten)\\s+cold\\s+feet${E}`, (m, verb) => `${verb} scared`],
    [`${S}(has|have|had|having)\\s+cold\\s+feet${E}`, "$1 doubts"],
    [`${S}a\\s+blessing\\s+in\\s+disguise${E}`, "for the best"],
    [`${S}(?:all\\s+)?water\\s+under\\s+the\\s+bridge${E}`, "in the past"],
    [`${S}hold\\s+your\\s+horses${E}`, "not so fast"],
    [`${S}the\\s+apple\\s+of\\s+((?:my|his|her|our|their|your)\\s+[\\p{L}-]+['’]s|\\p{Lu}[\\p{L}-]+['’]s)\\s+eyes?${E}`, "$1 favorite"],
    [`${S}curiosity\\s+killed\\s+the\\s+cat${E}`, "curiosity is a bad flaw"],
    [`${S}actions\\s+speak\\s+louder\\s+than\\s+words${E}`, "actions count more than words"],
    [`${S}(can['’]t|cannot|can\\s+not|couldn['’]t|won['’]t)\\s+have\\s+(?:your|his|her|their|our|my)\\s+cake\\s+and\\s+eat\\s+it(?:\\s*,?\\s*too)?${E}`, "$1 have everything"],
    [`${S}(want|wants|wanted|wanting)\\s+to\\s+have\\s+(?:your|his|her|their|our|my)\\s+cake\\s+and\\s+eat\\s+it(?:\\s*,?\\s*too)?${E}`, "$1 everything"],
    [`${S}(?:it['’]s\\s+|it\\s+is\\s+)?six\\s+of\\s+one(?:\\s*,|\\s+and)?\\s+half\\s+a\\s+dozen\\s+of\\s+the\\s+other${E}`, "it's exactly the same thing"],
    [`${S}(has|have|had|['’]ve\\s+got|['’]s\\s+got|got)\\s+(?:a\\s+)?(?:real\\s+|big\\s+|huge\\s+|massive\\s+|serious\\s+|terrible\\s+)?sweet\\s+tooth${E}`, (m, verb) => `${/^had$/i.test(verb) ? "really loved" : /^(?:have|['’]ve\s+got)$/i.test(verb) ? "really love" : "really loves"} sweets`],
    [`${S}let\\s+sleeping\\s+dogs\\s+lie${E}`, "it's better not to wake a sleeping cat"],
    [`${S}every\\s+cloud\\s+has\\s+a\\s+silver\\s+lining${E}`, "every misfortune has a good side"],
    [`${S}the\\s+silver\\s+lining${E}`, "the good side"],
    [`${S}the\\s+early\\s+bird\\s+(?:catches|gets)\\s+the\\s+worm${E}`, "the future belongs to those who get up early"],
    [`${S}(?:an|the)\\s+early\\s+bird${E}`, (m) => m.replace(/bird$/i, "riser")],
    [`${S}(?:bigger|other|better)\\s+fish\\s+to\\s+fry${E}`, "more important things to do"],
    [`${S}when\\s+pigs\\s+(?:fly|can\\s+fly|will\\s+fly|start\\s+flying)${E}`, "when hens have teeth"],
    [`${S}(clean|cleans|cleaned|cleaning)\\s+(?:up\\s+)?(his|her|my|your|their|our|the)\\s+(room|bedroom)${E}`, (m, verb, pos, room) => `${({ clean: "tidy", cleans: "tidies", cleaned: "tidied", cleaning: "tidying" })[verb.toLowerCase()]} ${pos} ${room}`],
    [`${S}(?:(I|you|he|she|we|they)\\s+)?(bit|bite|bites|biting|bitten)\\s+off\\s+more\\s+than\\s+(?:I|you|he|she|we|they|one)\\s+(?:can|could)\\s+chew${E}`, (m, who, verb) => `${who ? `${who} ` : ""}${({ bit: /^(?:we|they|you)$/i.test(who ?? "") ? "were" : "was", bite: "be", bites: "is", biting: "being", bitten: "been" })[verb.toLowerCase()]} too ambitious`],
    [`(?<=(?:I['’]m|I\\s+am|is|['’]s|was|are|['’]re|were|be|been|feel|feeling)\\s+(?:a\\s+bit\\s+|so\\s+|really\\s+|totally\\s+)?)all\\s+thumbs${E}`, "clumsy"],
    [`(?:${S}(is|was|are|were|am)|(['’](?:s|re|m)))\\s+(?:a\\s+|such\\s+a\\s+)(?:total\\s+|real\\s+|complete\\s+|big\\s+)?couch\\s+potato(?:es)?${E}`, (m, full, short) => `${short ? " " : ""}${({ is: "spends", "'s": "spends", "’s": "spends", was: "spent", were: "spent", are: "spend", "'re": "spend", "’re": "spend", am: "spend", "'m": "spend", "’m": "spend" })[(full ?? short).toLowerCase()]} all day on the couch`],
    [`${S}couch\\s+potato(es)?${E}`, (m, es) => (es ? "lazy people glued to the TV" : "lazy person glued to the TV")],
    [`${S}spill\\s+the\\s+tea${E}`, "tell me everything"],
    [`${S}(?:that['’]s|that\\s+is|it['’]s)\\s+(?:just\\s+)?(?:the\\s+way|how)\\s+the\\s+cookie\\s+crumbles${E}`, "that's life"],
    [`${S}cold\\s+turkey${E}`, "all at once"],
    [`${S}${BASE_BEFORE}(cut|cuts|cutting)\\s+corners(\\s+on)?${E}`, (m, base, verb, on) => `${base ?? ""}${base ? "skimp" : ({ cut: "skimped", cuts: "skimps", cutting: "skimping" })[verb.toLowerCase()]} on ${on ? "" : "quality"}`.trimEnd()],
    [`${S}(paid|pay|pays|paying|work|works|worked|working|earn|earns|earned|earning|hired|employed)\\s+under\\s+the\\s+table${E}`, "$1 in cash, illegally"],
    [`${S}(burn|burned|burnt|burning|burns)\\s+the\\s+midnight\\s+oil${E}`, (m, verb) => `${({ burn: "work", burned: "worked", burnt: "worked", burning: "working", burns: "works" })[verb.toLowerCase()]} late into the night`],
    [`${S}(throw|threw|throwing|throws|thrown)\\s+(?:in\\s+the\\s+towel|the\\s+towel\\s+in)${E}`, (m, verb) => ({ throw: "give up", threw: "gave up", throwing: "giving up", throws: "gives up", thrown: "given up" })[verb.toLowerCase()]],
    [`${S}(?:let['’]s|we['’]ll|we\\s+will|I['’]ll|I\\s+will|we\\s+can|we\\s+should)\\s+cross\\s+that\\s+bridge\\s+when\\s+we\\s+(?:come|get)\\s+to\\s+it${E}`, "we'll see when we get there"],
    [`${S}(hit|hitting|hits)\\s+the\\s+books${E}`, (m, verb) => `${({ hit: "study", hitting: "studying", hits: "studies" })[verb.toLowerCase()]} hard`],
    [`${S}a\\s+dime\\s+a\\s+dozen${E}`, "very common"],
    [`(?<=(?:['’]re|are|is|['’]s|was|were|am|['’]m)\\s+)barking\\s+up\\s+the\\s+wrong\\s+tree${E}`, "on the wrong track"],
    [`${S}(beat|beating|beats)\\s+a\\s+dead\\s+horse${E}`, (m, verb) => `${({ beat: "waste", beating: "wasting", beats: "wastes" })[verb.toLowerCase()]} time on a lost cause`],
    [`${S}by\\s+the\\s+skin\\s+of\\s+(?:my|his|her|your|our|their)\\s+teeth${E}`, "narrowly"],
    [`${S}(cut|cutting)\\s+to\\s+the\\s+chase${E}`, (m, verb) => (/ing$/i.test(verb) ? "getting straight to the point" : "get straight to the point")],
    [`${S}in\\s+hot\\s+water${E}`, "in trouble"],
    [`${S}it\\s+takes\\s+two\\s+to\\s+tango${E}`, "both are responsible"],
    [`${S}(jump|jumping|jumped|jumps|get|getting|got|hop|hopping|hopped|climb|climbing)\\s+on\\s+(?:the|this)\\s+bandwagon${E}`, (m, verb) => `${/ing$/i.test(verb) ? "following" : /(?:ed|got)$/i.test(verb) ? "followed" : /s$/i.test(verb) ? "follows" : "follow"} the trend`],
    [`${S}(miss|missed|missing|misses)\\s+the\\s+boat${E}`, "$1 the opportunity"],
    [`${S}no\\s+pain\\s*,?\\s+no\\s+gain${E}`, "you get nothing without effort"],
    [`${S}on\\s+thin\\s+ice${E}`, "in a dangerous situation"],
    [`(?<=^\\s*|[.!?]\\s+)over\\s+my\\s+dead\\s+body(?=\\s*[!.]|\\s*$)`, "absolutely never"],
    [`${S}put\\s+a\\s+sock\\s+in\\s+it${E}`, "shut up"],
    [`${S}(see|saw|seeing|sees)\\s+eye\\s+to\\s+eye${E}`, (m, verb) => ({ see: "agree", saw: "agreed", seeing: "agreeing", sees: "agrees" })[verb.toLowerCase()]],
    [`${S}(stole|steal|steals|stealing|stolen)\\s+(my|your|his|her|our|their)\\s+thunder${E}`, (m, verb, pos) => `${verb} the spotlight from ${EN_OBJECT[pos.toLowerCase()]}`],
    [`${S}with\\s+a\\s+(?:grain|pinch)\\s+of\\s+salt${E}`, "with tweezers"],
    [`${S}time\\s+flies${E}`, "time passes very quickly"],
    [`${S}a\\s+wild\\s+goose\\s+chase${E}`, "a pointless search"],
    [`${S}a\\s+penny\\s+for\\s+your\\s+thoughts${E}`, "what are you thinking about"],
    [`${S}to\\s+add\\s+insult\\s+to\\s+injury${E}`, "to make matters worse"],
    [`${S}(bring|brings|brought|bringing)\\s+home\\s+the\\s+bacon${E}`, (m, verb) => `${({ bring: "earn", brings: "earns", brought: "earned", bringing: "earning" })[verb.toLowerCase()]} the family's money`],
    [`(?<=\\p{L}\\s)by\\s+the\\s+book(?=\\s*[,.!?]|\\s*$)`, "according to the rules"],
    [`${S}(?:cry|crying|cries)\\s+over\\s+spil(?:t|led)\\s+milk${E}`, (m) => (/ing$/i.test(m.split(/\s+/)[0]) ? "regretting the past" : "regret the past")],
    [`${S}(?:very\\s+|so\\s+|really\\s+)?down[-\\s]to[-\\s]earth${E}`, "very simple and realistic"],
    [`${S}(drive|drives|drove|driving|driven)\\s+(me|you|him|her|us|them)\\s+up\\s+the\\s+wall${E}`, "$1 $2 crazy"],
    [`${S}face\\s+the\\s+music${E}`, "accept the consequences"],
    [`${S}(get|gets|got|getting)\\s+a\\s+(?:real\\s+)?kick\\s+out\\s+of${E}`, (m, verb) => `really ${({ get: "enjoy", gets: "enjoys", got: "enjoyed", getting: "enjoying" })[verb.toLowerCase()]}`],
    [`${S}(give|gave|giving|gives|given)\\s+(me|you|him|her|us|them)\\s+the\\s+cold\\s+shoulder${E}`, (m, verb, who) => `${({ give: "ignore", gave: "ignored", giving: "ignoring", gives: "ignores", given: "ignored" })[verb.toLowerCase()]} ${who}`],
    [`${S}(go|goes|went|going|gone)\\s+down\\s+in\\s+flames${E}`, (m, verb) => `${({ go: "fail", goes: "fails", went: "failed", going: "failing", gone: "failed" })[verb.toLowerCase()]} miserably`],
    [`${S}let['’]s\\s+go\\s+Dutch${E}`, "let's each pay our share"],
    [`${S}(go|going|went)\\s+Dutch${E}`, (m, verb) => ({ go: "each pay our share", going: "each paying our share", went: "each paid our share" })[verb.toLowerCase()]],
    [`${S}head\\s+over\\s+heels(?:\\s+in\\s+love)?${E}`, "madly in love"],
    [`${S}(jump|jumped|jumping|jumps)\\s+the\\s+gun${E}`, (m, verb) => `${({ jump: "act", jumped: "acted", jumping: "acting", jumps: "acts" })[verb.toLowerCase()]} too quickly`],
    [`${S}(know|knows|knew|learn|learned|learning|learns|show|showed|showing|shows)\\s+(?:(me|you|him|her|us|them)\\s+)?the\\s+ropes${E}`, (m, verb, who) => `${verb} ${who ? `${who} ` : ""}how things work`],
    [`${S}(leave|left|leaving)\\s+no\\s+stone\\s+unturned${E}`, (m, verb) => `${({ leave: "try", left: "tried", leaving: "trying" })[verb.toLowerCase()]} everything`],
    [`${S}let\\s+(?:your|my|his|her|our|their)\\s+hair\\s+down${E}`, "relax and have fun"],
    [`(?<=(?:is|['’]s|are|['’]re|was|were)\\s+(?:really\\s+|always\\s+|so\\s+)?)on\\s+the\\s+ball(?=\\s*[,.!?]|\\s*$)`, "very efficient"],
    [`${S}at\\s+(\\d{1,2})(?::(\\d\\d))?\\s+(?:o['’]clock\\s+)?(?:on\\s+the\\s+dot|sharp)${E}`, (m, h, mm) => `at ${h}${mm ? `:${mm}` : " o'clock"}`],
    [`${S}out\\s+of\\s+the\\s+woods${E}`, "out of danger"],
    [`(?<=(?:is|['’]s|are|['’]re|was|were|be)\\s+(?:a\\s+bit\\s+|really\\s+|totally\\s+|completely\\s+|so\\s+|way\\s+)?)over\\s+the\\s+top(?=\\s*[,.!?]|\\s*$)`, "excessive"],
    [`${S}(shoot|shooting|shot)\\s+the\\s+breeze${E}`, (m, verb) => ({ shoot: "chat", shooting: "chatting", shot: "chatted" })[verb.toLowerCase()]],
    [`${S}the\\s+elephant\\s+in\\s+the\\s+room${E}`, "the obvious problem nobody talks about"],
    [`${S}the\\s+whole\\s+nine\\s+yards${E}`, "all the way"],
    [`${S}(threw|throw|throws|throwing|thrown)\\s+(me|you|him|her|us|them)\\s+under\\s+the\\s+bus${E}`, (m, verb, who) => `${({ threw: "betrayed", throw: "betray", throws: "betrays", throwing: "betraying", thrown: "betrayed" })[verb.toLowerCase()]} ${who}`],
    [`${S}(tie|tied|tying|ties)\\s+the\\s+knot${E}`, (m, verb) => `${({ tie: "get", tied: "got", tying: "getting", ties: "gets" })[verb.toLowerCase()]} married`],
    [`${S}through\\s+thick\\s+and\\s+thin${E}`, "in good times and bad"],
    [`(?<=(?:is|['’]s|are|['’]re|was|were)\\s+(?:still\\s+|all\\s+)?)up\\s+in\\s+the\\s+air(?=\\s*[,.!?]|\\s*$)`, "uncertain"],
    [`${S}wrap\\s+(?:my|your|his|her|our|their)\\s+(?:head|mind)\\s+around${E}`, "understand"],
    [`${S}at\\s+the\\s+drop\\s+of\\s+a\\s+hat${E}`, "without hesitation"],
    [`${S}(give|gave|giving|gives)\\s+(him|her|them|you)\\s+a\\s+piece\\s+of\\s+my\\s+mind${E}`, (m, verb, who) => `${({ give: "tell", gave: "told", giving: "telling", gives: "tells" })[verb.toLowerCase()]} ${who} exactly what I ${/^gave$/i.test(verb) ? "thought" : "think"}`],
    [`${S}let\\s+(it|this|that)\\s+slide${E}`, "drop $1"],
    [`(?<=(?:is|are|['’]s|['’]re|was|were)\\s+)on\\s+the\\s+house${E}`, "offered by the house"],
    [`${S}a\\s+storm\\s+in\\s+a\\s+(?:teacup|tea\\s+cup)${E}`, "a storm in a glass of water"],
    [`${S}(hit|hits|hitting)\\s+it\\s+off${E}`, (m, verb) => `${({ hit: "got along", hits: "gets along", hitting: "getting along" })[verb.toLowerCase()]} very well`],
    [`${S}a\\s+ballpark\\s+(?:figure|number|estimate)${E}`, "an approximate figure"],
    [`${S}back\\s+to\\s+the\\s+drawing\\s+board${E}`, "back to square one"],
    [`${S}get\\s+(your|his|her|their|our|my)\\s+act\\s+together${E}`, "get organized"],
    [`${S}sit\\s+tight${E}`, "wait here"],
    [`${S}(?:it['’]s|it\\s+is|that['’]s|this\\s+is)\\s+(?:all\\s+)?Greek\\s+to\\s+me${E}`, "it's Chinese to me"],
    [`${S}in\\s+the\\s+doghouse${E}`, "in disgrace"],
    [`${S}(pass|passing|passed|passes)\\s+the\\s+buck${E}`, (m, verb) => `${({ pass: "blame", passing: "blaming", passed: "blamed", passes: "blames" })[verb.toLowerCase()]} others`],
    [`${S}cut\\s+(me|him|her|them|us)\\s+some\\s+slack${E}`, "be less hard on $1"],
    [`${S}a\\s+tough\\s+cookie${E}`, "a very strong person"],
    [`${S}(?:to\\s+make\\s+a\\s+)?long\\s+story\\s+short${E}`, "in short"],
    [`${S}you\\s+get\\s+the\\s+picture${E}`, "you understand"],
    [`${S}(drop|dropped|dropping|drops)\\s+the\\s+ball${E}`, (m, verb) => `${({ drop: "make", dropped: "made", dropping: "making", drops: "makes" })[verb.toLowerCase()]} a mistake`],
    [`${S}the\\s+(?:last|final)\\s+straw${E}`, "the drop that makes the vase overflow"],
    [`${S}(?:you\\s+)?can['’]t\\s+teach\\s+an\\s+old\\s+dog\\s+new\\s+tricks${E}`, "it's hard to change your habits at a certain age"],
    [`${S}better\\s+safe\\s+than\\s+sorry${E}`, "it is better to be careful"],
    [`(?<=(?:feel|feeling|felt|feels)\\s+(?:a\\s+bit\\s+|a\\s+little\\s+|kind\\s+of\\s+|really\\s+)?)off(?=\\s*[,.!?]|\\s*$|\\s+(?:today|tonight|lately|this\\s+morning)${E})`, "unwell"],
    [`${S}in\\s+the\\s+nick\\s+of\\s+time${E}`, "just in time"],
    [`${S}(?:it['’]s|that['’]s|it\\s+is)\\s+a\\s+long\\s+shot${E}`, "it's unlikely"],
    [`${S}keep\\s+(?:your|my|his|her|our|their)\\s+eyes\\s+peeled${E}`, "keep your eyes open"],
    [`${S}out\\s+of\\s+the\\s+loop${E}`, "not informed"],
    [`${S}(pull|pulled|pulling|pulls)\\s+an\\s+all[-\\s]nighter${E}`, (m, verb) => `${({ pull: "stay", pulled: "stayed", pulling: "staying", pulls: "stays" })[verb.toLowerCase()]} up all night`],
    [`${S}rain\\s+on\\s+(?:my|your|his|her|our|their)\\s+parade${E}`, "spoil the fun"],
    [`${S}the\\s+real\\s+deal${E}`, "the real thing"],
    [`${S}a\\s+far\\s+cry\\s+from${E}`, "very different from"],
    [`${S}(?:as\\s+a\\s+)?rule\\s+of\\s+thumb${E}`, (m) => (/^as/i.test(m) ? "as a general rule" : "general rule")],
    [`(?<=\\p{L}\\s)hands\\s+down(?=\\s*[,.!?]|\\s*$)`, "without any doubt"],
    [`(?<=^\\s*|[.!?]\\s+)beats\\s+me(?=\\s*[,.!?]|\\s*$)`, "I have no idea"],
    [`${S}my\\s+lips\\s+are\\s+sealed${E}`, "I won't say anything"],
    [`${S}(?:has\\s+the\\s+)?cat\\s+got\\s+your\\s+tongue(?=\\s*\\?)`, "you're not saying anything"],
    [`(?<=^\\s*|[.!?]\\s+)keep\\s+it\\s+up(?=\\s*[,.!]|\\s*$)`, "continue like this"],
    [`(?<=^\\s*|[.!?]\\s+)you\\s+bet(?=\\s*[,.!]|\\s*$)`, "absolutely"],
    [`${S}(?:I['’]m|I\\s+am)\\s+game(?=\\s*[,.!]|\\s*$|\\s+for${E})`, "I'm up for it"],
    [`(?<=^\\s*|[.!?]\\s+)suit\\s+yourself(?=\\s*[,.!]|\\s*$)`, "do as you wish"],
    [`${S}fair\\s+and\\s+square${E}`, "honestly"],
    [`${S}the\\s+coast\\s+is\\s+clear${E}`, "nobody is around"],
    [`${S}the\\s+best\\s+thing\\s+since\\s+sliced\\s+bread${E}`, "the best invention in the world"],
    [`${S}(add|adding|added|adds)\\s+fuel\\s+to\\s+the\\s+(?:fire|flames)${E}`, (m, verb) => `${({ add: "pour", adding: "pouring", added: "poured", adds: "pours" })[verb.toLowerCase()]} oil on the fire`],
    [`${S}(burn|burned|burnt|burning|burns)\\s+(?:(?:his|her|my|your|our|their|all|the)\\s+)*bridges${E}`, (m, verb) => `${({ burn: "cut", burned: "cut", burnt: "cut", burning: "cutting", burns: "cuts" })[verb.toLowerCase()]} all ties`],
    [`${S}(?:come\\s+)?rain\\s+or\\s+shine${E}`, "whatever the weather"],
    [`${S}every\\s+dog\\s+has\\s+its\\s+day${E}`, "everyone has their moment of glory"],
    [`${S}like\\s+the\\s+back\\s+of\\s+(?:my|his|her|your|our|their)\\s+hands?${E}`, "by heart"],
    [`(?<=(?:['’]re|are|['’]s|is|['’]m|am|was|were|be|get|got|let\\s+(?:me|you|him|her|them|us))\\s+)off\\s+the\\s+hook(?=\\s*[,.!?]|\\s*$|\\s+(?:this|for|now)${E})`, "out of trouble"],
    [`${S}(?:(?:went|go|jumped|jump|going|jumping)\\s+)?out\\s+of\\s+the\\s+frying\\s+pan\\s+(?:and\\s+)?into\\s+the\\s+fire${E}`, (m) => `${/^(?:went|jumped)/i.test(m) ? "went " : /^going|^jumping/i.test(m) ? "going " : /^(?:go|jump)\s/i.test(m) ? "go " : ""}from bad to worse`],
    [`${S}(pay|paid|paying|pays)\\s+through\\s+the\\s+nose${E}`, "$1 a fortune"],
    [`${S}(pull|pulled|pulling|pulls)\\s+(?:some\\s+|a\\s+few\\s+)?strings${E}`, (m, verb) => `${({ pull: "use", pulled: "used", pulling: "using", pulls: "uses" })[verb.toLowerCase()]} contacts`],
    [`${S}(rub|rubbing|rubbed|rubs)\\s+salt\\s+(?:in|into)\\s+(?:the|my|his|her|your|an\\s+open)\\s+wounds?${E}`, (m, verb) => `${({ rub: "stir", rubbing: "stirring", rubbed: "stirred", rubs: "stirs" })[verb.toLowerCase()]} the knife in the wound`],
    [`${S}(?:through|on)\\s+the\\s+grapevine${E}`, "by word of mouth"],
    [`${S}your\\s+guess\\s+is\\s+as\\s+good\\s+as\\s+mine${E}`, "I have no idea either"],
    [`${S}(won['’]t|doesn['’]t|didn['’]t|will\\s+not|does\\s+not|wouldn['’]t|not|never)\\s+break\\s+the\\s+bank${E}`, "$1 cost a fortune"],
    [`${S}on\\s+a\\s+shoestring(?:\\s+budget)?${E}`, "on a very small budget"],
    [`${S}(?:the\\s+)?low[-\\s]hanging\\s+fruits?${E}`, "the easiest tasks"],
    [`${S}(won['’]t|doesn['’]t|didn['’]t|will\\s+not|does\\s+not|to|can|could|will|really)\\s+move\\s+the\\s+needle${E}`, "$1 make a real difference"],
    [`${S}(?:do\\s+|take\\s+|have\\s+)?a\\s+deep\\s+dive\\s+(?:on|into)${E}`, (m) => `${/^(do|take|have)/i.test(m) ? `${m.split(/\s+/)[0]} ` : ""}a detailed analysis of`],
    [`${S}(follow|following|followed|follows)\\s+up\\s+with${E}`, (m, verb) => `${({ follow: "get", following: "getting", followed: "got", follows: "gets" })[verb.toLowerCase()]} back in touch with`],
    [`(?<=(?:I|we|you|they|he|she)\\s+(?:don['’]t|do\\s+not|doesn['’]t|didn['’]t|won['’]t)\\s+(?:have|has)\\s+)(?:the\\s+|enough\\s+)?bandwidth${E}`, "the time"],
    [`${S}(let['’]s|we\\s+should|can\\s+we|we\\s+need\\s+to|we['’]ll)\\s+sync(?:\\s+up)?${E}`, "$1 have a quick meeting"],
    [`${S}(you|she|he|they|we)\\s+(?:totally\\s+|absolutely\\s+)?(?:slayed|slew)\\s+it${E}`, (m, who) => `${who} ${/^(?:he|she)$/i.test(who) ? "was" : "were"} amazing`],
    [`${S}(you['’]re|you\\s+are|she['’]s|he['’]s|they['’]re|we['’]re)\\s+(?:totally\\s+|absolutely\\s+|really\\s+)?(?:killing|slaying|crushing)\\s+it${E}`, "$1 doing an amazing job"],
    [`${S}the\\s+GOAT${E}`, "the greatest of all time"],
    [`(?<=^\\s*|[.!?]\\s+)bet(?=\\s*[,.!]|\\s*$)`, "OK"],
    [`(?<=(?:is|was|['’]s|so|looks|smells)\\s+)bussin['’g]?(?![\\p{L}])`, "really delicious"],
    [`(?<=(?:is|was|['’]s|so|kinda|pretty|really|lowkey|honestly)\\s+)mid(?=\\s*[,.!?]|\\s*$)`, "mediocre"],
    [`(?<=(?:I['’]m|I\\s+am|I\\s+was|we['’]re|she['’]s|he['’]s|we\\s+were)\\s+(?:so\\s+|totally\\s+|literally\\s+|still\\s+)?)shook${E}`, "in shock"],
    [`${S}(she|he|you|they)(['’]s|['’]re|\\s+is|\\s+are)\\s+(?:so\\s+|such\\s+|really\\s+|way\\s+too\\s+)extra(?=\\s*[,.!?]|\\s*$)`, (m, who) => `${who} always ${/^(?:she|he)$/i.test(who) ? "overdoes" : "overdo"} it`],
    [`(?<=(?:is|was|['’]s|so)\\s+)(?:straight\\s+)?fire(?=\\s*[,.!?🔥]|\\s*$)`, "amazing"],
    [`(?<=(?:is|was|['’]s|so|pretty|really)\\s+)dope(?=\\s*[,.!?]|\\s*$)`, "awesome"],
    [`${S}hella${E}`, "really"],
    [`(?<=(?:going\\s+to|gonna|gotta|have\\s+to|need\\s+to|I['’]ll|I\\s+will|might|should|to)\\s+)bail(?=\\s*[,.!?]|\\s*$|\\s+(?:early|now)${E})`, "leave"],
    [`${S}flaky\\s+(tests?|builds?|connection|network|wifi|wi-fi|internet)${E}`, "unstable $1"],
    [`(?<=(?:is|['’]s|so|are|['’]re|was|very|really|super|kinda)\\s+)flaky(?=\\s*[,.!?]|\\s*$|\\s+(?:he|she|they)${E})`, "unreliable"],
    [`${S}hangry${E}`, "irritable because I'm hungry"],
    [`(?<=(?:^|[.!?,]\\s*|ew\\s*,?\\s+|that['’]s\\s+|so\\s+|it['’]s\\s+|is\\s+|was\\s+))gross(?=\\s*[,.!?]|\\s*$)`, "disgusting"],
    [`(?<=(?:feel|feeling|felt|feels|am|['’]m|is|['’]s|was|look|looks|looked|so|really)\\s+)miserable${E}`, "really unhappy"],
    [`(?<=${S}(?:build|pipeline|CI|tests?|checks?))\\s+(is|are|was|were|['’]s)\\s+(?:all\\s+)?(green|red)(?=\\s*[,.!?;]|\\s*$|\\s+(?:again|now|today|on\\s+main|on\\s+master)${E})`, (m, verb, color) => {
        const past = /^w/i.test(verb);
        const plural = /^(?:are|were)$/i.test(verb);
        const pass = color.toLowerCase() === "green";
        return ` ${pass ? (past ? "passed" : plural ? "pass" : "passes") : (past ? "failed" : plural ? "fail" : "fails")}`;
    }],
    [`${S}(an?\\s+)?hot\\s*-?fix(es)?${E}`, (m, det, es) => `${det ? "an " : ""}urgent fix${es ?? ""}`],
    [`${S}(?:it['’]s|it\\s+is|this\\s+is|the\\s+party\\s+is)\\s+bring\\s+your\\s+own\\s+drinks${E}`, "everyone brings their own drinks"],
    [`${S}(ship|shipped|shipping|ships)\\s+(?=(?:a|an|the|this|that|our|my|your|their)\\s+(?:urgent\\s+fix|fix|patch|feature|update|release|version|build|change|PR)${E}|it(?=\\s*[!.,]|\\s*$))`, (m, verb) => `${({ ship: "deploy", shipped: "deployed", shipping: "deploying", ships: "deploys" })[verb.toLowerCase()]} `],
    [`${S}(a|the|our|my|daily|morning|quick)\\s+stand-?up(?:\\s+meeting)?(?=\\s+(?:at|tomorrow|today|this|every|in)${E}|\\s*[,.!?]|\\s*$)`, "$1 daily meeting"],
    [`${S}pay\\s*checks?${E}`, (m) => (/s$/i.test(m) ? "salaries" : "salary")],
    [`${S}store\\s+credit${E}`, "a credit note for the store"],
    [`${S}carry-?ons?(?:\\s+(?:bag|bags|luggage|suitcase))?${E}`, "hand luggage"],
    [`${S}(?:a|the|our|class|school)\\s+field\\s+trip${E}`, "a school outing"],
    [`${S}(got|get|gets|has|had|have|in|getting)\\s+(?:a\\s+)?detention${E}`, (m, verb) => `${verb} a school punishment`],
    [`${S}(?:the\\s+)?dorms?${E}`, (m) => (/^the/i.test(m) ? "the university residence" : "university residence")],
    [`${S}(major|majoring|majored|majors)\\s+in${E}`, (m, verb) => ({ major: "study", majoring: "studying", majored: "studied", majors: "studies" })[verb.toLowerCase()]],
    [`${S}(?:a|the)\\s+potluck(?:\\s+(?:dinner|party|lunch|meal))?${E}`, "a shared meal"],
    [`${S}(?:some\\s+)?downtime${E}`, "a service interruption"],
    [`${S}(bump|bumped|bumping)\\s+(?:up\\s+)?(?:the\\s+)?version(?:\\s+number)?${E}`, (m, verb) => `${({ bump: "increase", bumped: "increased", bumping: "increasing" })[verb.toLowerCase()]} the version number`],
    [`${S}this\\s+coming\\s+(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|weekend|week)${E}`, "next $1"],
    [`(?<=^\\s*|[.!?]\\s+)(?:nah|no)\\s*,?\\s+I['’]m\\s+good(?=\\s*[.!]|\\s*$)`, "no thanks, I'm fine"],
    [`${S}(?:I['’]m|I\\s+am)\\s+all\\s+in(?=\\s*[,.!]|\\s*$)`, "I'm up for it"],
    [`${S}(grab|grabbing|grabbed)\\s+(a\\s+(?:quick\\s+)?bite(?:\\s+to\\s+eat)?|something\\s+to\\s+eat|lunch|dinner|breakfast|a\\s+coffee|coffee|a\\s+drink|drinks|a\\s+beer|a\\s+pizza)${E}`, (m, verb, what) => `${({ grab: "have", grabbing: "having", grabbed: "had" })[verb.toLowerCase()]} ${/bite|something/i.test(what) ? "something to eat" : what}`],
    [`${S}(?:make|making)\\s+(yourself|yourselves)\\s+at\\s+home${E}`, (m, who) => `${/^making/i.test(m) ? "feeling" : "feel"} at home`],
    [`${S}(was|were|got|been|be|being|is|are|get)\\s+let\\s+go(?=\\s*[,.!?]|\\s*$|\\s+(?:last|yesterday|this|after|from|in|today|because|on)${E})`, "$1 dismissed"],
    [`${S}(flake|flaked|flaking|flakes)\\s+on\\s+(me|you|him|her|us|them)${E}`, (m, verb, who) => `${({ flake: "let", flaked: "let", flaking: "letting", flakes: "lets" })[verb.toLowerCase()]} ${who} down`],
    [`(?<=(?:I['’]m|I\\s+am|I\\s+was|he['’]s|she['’]s|we['’]re|a\\s+(?:bit|little)|so|pretty|kinda|kind\\s+of|slightly)\\s+)(?:buzzed|tipsy)${E}`, "slightly drunk"],
    [`${S}(I['’]m|I\\s+am|I\\s+was|he['’]s|she['’]s|we['’]re|they['’]re|you['’]re)\\s+(?:so\\s+|really\\s+|totally\\s+|super\\s+|a\\s+bit\\s+)?hung\\s*-?over${E}`, (m, who) => `${({ "i'm": "I have", "i’m": "I have", "i am": "I have", "i was": "I had", "he's": "he has", "he’s": "he has", "she's": "she has", "she’s": "she has", "we're": "we have", "we’re": "we have", "they're": "they have", "they’re": "they have", "you're": "you have", "you’re": "you have" })[who.toLowerCase().replace(/\s+/g, " ")]} a terrible hangover`],
    [`${S}(pig|pigged|pigging|pigs)\\s+out(\\s+on)?${E}`, (m, verb, on) => `${({ pig: "eat", pigged: "ate", pigging: "eating", pigs: "eats" })[verb.toLowerCase()]} way too much${on ? "" : ""}`],
    [`${S}grub${E}`, "food"],
    [`${S}take\\s+a\\s+chill\\s+pill${E}`, "calm down"],
    [`${S}no\\s+biggie${E}`, "it's not a big deal"],
    [`(?<=(?:is|['’]s|looks|seems|sounds|was|so|kinda|pretty|really|a\\s+bit|super)\\s+)sketchy${E}`, "shady"],
    [`${S}bonkers${E}`, "crazy"],
    [`(?<=(?:['’]re|are|['’]s|is|was|were|go|going|went|totally|completely|absolutely)\\s+)nuts(?=\\s*[,.!?]|\\s*$)`, "crazy"],
    [`${S}chuffed(?:\\s+to\\s+bits)?${E}`, "really happy"],
    [`(?<=^\\s*|[.!?]\\s+)cheers(?=\\s*,\\s*(?:mate|man|buddy|pal|love|dude|mum|mom|dad)${E})`, "thanks"],
    [`${S}(\\d+|a|one|two|three|four|five|ten|twenty|fifty|a\\s+hundred|a\\s+few)\\s+quid${E}`, "$1 British pounds"],
    [`${S}(?:a|such\\s+a|big|total)\\s+(?:wuss|wimp|chicken|scaredy-?cat)(?=\\s*[,.!?]|\\s*$)`, "a coward"],
    [`(?:${S}(is|was|are)|(['’]s|['’]re))\\s+(?:such\\s+a|a\\s+(?:real|total)|a|so)\\s+(?:cheapskate|tightwad|penny-pincher|stingy)${E}`, (m, full, short) => `${short ? short : full} so stingy`],
    [`${S}(\\d+|a|one|two|three|four|five|six|seven|eight|nine|ten|twenty|fifty|a\\s+hundred|a\\s+few)\\s+grand(?![\\p{L}])(?!\\s+(?:piano|prix|canyon|slam|jury|total|opening|finale|tour|hotel|central|prize|national|theft|scheme))`, "$1 thousand"],
    [`${S}skint${E}`, "broke"],
    [`${S}(?:kiss\\s+my\\s+(?:ass|arse)|bite\\s+me|up\\s+yours|eat\\s+shit|drop\\s+dead)${E}`, "go to hell"],
    [`(?<=^\\s*|[.!?,]\\s+)you\\s+(?:dirty\\s+|little\\s+|filthy\\s+)?rat(?=\\s*[!.,]|\\s*$)`, "you traitor"],
    [`${S}(rat|ratted|ratting|rats)\\s+(me|him|her|us|them|you)\\s+out${E}`, (m, verb, who) => `${({ rat: "denounce", ratted: "denounced", ratting: "denouncing", rats: "denounces" })[verb.toLowerCase()]} ${who}`],
    [`${S}(?:a|such\\s+a|big)\\s+cry-?baby${E}`, "a big whiner"],
    [`${S}(?:a|such\\s+a|total|real|big)\\s+(?:party\\s+pooper|killjoy|wet\\s+blanket)${E}`, "a killjoy"],
    [`${S}(is|['’]s|are|['’]re|was)\\s+(?:such\\s+a|a\\s+(?:real|total)|a|so)\\s+(?:cheapskate|tightwad|penny-pincher|stingy)${E}`, "$1 so stingy"],
    [`(?:${S}(is|was)|(['’]s))\\s+(?:such\\s+)?(?:a\\s+)?(?:nosy\\s+)?(?:busybody|nosy\\s+parker)${E}`, (m, full, short) => `${short ? " " : ""}${full === "was" ? "meddled" : "meddles"} in everything`],
    [`${S}(?:an|such\\s+an|a\\s+total|a\\s+real|total)\\s+airhead${E}`, "very scatterbrained"],
    [`${S}(?:a|such\\s+a|the)\\s+(?:political\\s+)?hot\\s+potato${E}`, "a very sensitive subject"],
    [`${S}bite\\s+your\\s+tongue${E}`, "hold your tongue"],
    [`${S}(call|calls|called|calling)\\s+the\\s+shots${E}`, (m, verb) => `${({ call: "make", calls: "makes", called: "made", calling: "making" })[verb.toLowerCase()]} the decisions`],
    [`${S}the\\s+cat(?:['’]s|\\s+is)\\s+out\\s+of\\s+the\\s+bag${E}`, "everyone knows the secret now"],
    [`${S}(went|go|goes|going|gone)\\s+(?:right\\s+)?down\\s+the\\s+(?:drain|toilet|tubes)${E}`, (m, verb) => `${verb} up in smoke`],
    [`${S}(?:straight\\s+|right\\s+)?from\\s+the\\s+horse['’]s\\s+mouth${E}`, "directly from the person concerned"],
    [`${S}in\\s+(?:a\\s+)?(?:real\\s+|bit\\s+of\\s+a\\s+)?pickle${E}`, "in trouble"],
    [`${S}keep\\s+your\\s+shirt\\s+on${E}`, "calm down"],
    [`${S}(make|making|made|makes)\\s+a\\s+mountain\\s+(?:out\\s+)?of\\s+a\\s+molehill${E}`, (m, verb) => `${verb} a big drama out of nothing`],
    [`${S}(passed|pass|passing|passes)\\s+with\\s+flying\\s+colou?rs${E}`, (m, verb) => `${({ passed: "succeeded", pass: "succeed", passing: "succeeding", passes: "succeeds" })[verb.toLowerCase()]} brilliantly`],
    [`${S}(playing|plays|play|played)\\s+hard\\s+to\\s+get${E}`, (m, verb) => `${({ playing: "pretending", plays: "pretends", play: "pretend", played: "pretended" })[verb.toLowerCase()]} not to be interested`],
    [`${S}rock(?:ing)?\\s+the\\s+boat${E}`, (m) => (/ing/i.test(m) ? "making waves" : "make waves")],
    [`${S}for\\s+a\\s+rainy\\s+day${E}`, "for hard times"],
    [`${S}(I|we|you|they)\\s+smell\\s+a\\s+rat${E}`, "$1 find this suspicious"],
    [`(?<=(?:is|are|['’]s|['’]re|was|were)\\s+(?:still\\s+)?)up\\s+for\\s+grabs${E}`, "available to anyone"],
    [`${S}(?:still\\s+)?wet\\s+behind\\s+the\\s+ears${E}`, "still very inexperienced"],
    [`${S}(?:I|we)\\s+(?:was|were|got|have\\s+been)\\s+overcharged${E}`, (m) => (/^we/i.test(m) ? "they billed us too much" : "they billed me too much")],
    [`${S}(overcharged|overcharge|overcharging)\\s+(me|us|you|him|her|them)${E}`, (m, verb, who) => `${({ overcharged: "billed", overcharge: "bill", overcharging: "billing" })[verb.toLowerCase()]} ${who} too much`],
    [`${S}(is|are|was|['’]s)\\s+back-?ordered${E}`, "$1 temporarily out of stock"],
    [`${S}what\\s+time\\s+is\\s+check-?out${E}`, "what time do we have to leave the room"],
    [`${S}(?:a\\s+)?wake-?up\\s+call\\s+at\\s+(\\d{1,2})(?::(\\d\\d))?${E}`, (m, h, mm) => `a call to wake me up at ${h}${mm ? `:${mm}` : " o'clock"}`],
    [`${S}(cram|cramming|crammed|crams)\\s+for${E}`, (m, verb) => `${({ cram: "revise", cramming: "revising", crammed: "revised", crams: "revises" })[verb.toLowerCase()]} intensively for`],
    [`(?<=(?:my|your|his|her|our|their|the)\\s+)finals${E}`, "final exams"],
    [`${S}fold\\s+in\\s+((?:the|your|some)\\s+(?:[\\p{L}-]+\\s+){0,2}?(?:whites|egg\\s+whites|flour|cream|mixture|batter|chocolate|berries|sugar|eggs))${E}`, "incorporate $1 gently"],
    [`${S}split\\s+the\\s+(?:check|bill|tab)${E}`, "pay separately"],
    [`${S}(?:is\\s+(?:it|that|this)\\s+)?for\\s+here\\s+or\\s+to\\s+go(?=\\s*\\?)`, "is it to eat here or to take away"],
    [`${S}(revert|reverted|reverting|reverts)\\s+(?=(?:the|this|that|my|your|our|his|her|a|last|these|those)${E})`, (m, verb) => `${({ revert: "undo", reverted: "undid", reverting: "undoing", reverts: "undoes" })[verb.toLowerCase()]} `],
    [`${S}(push|pushing|pushed|pushes|deploy|deploying|deployed|ship|shipping)\\s+(?:it\\s+)?to\\s+prod(?:uction)?${E}`, (m, verb) => `${({ push: "deploy", pushing: "deploying", pushed: "deployed", pushes: "deploys", ship: "deploy", shipping: "deploying" })[verb.toLowerCase()] ?? verb} to production`],
    [`${S}(?:a\\s+)?(?:generous\\s+)?severance(?:\\s+(?:package|pay))?${E}`, (m) => `${/^a\s/i.test(m) ? "a " : ""}${/generous/i.test(m) ? "generous " : ""}compensation for dismissal`],
    [`${S}(cried|cry|cries|crying)\\s+all\\s+(night|day)(?:\\s+long)?${E}`, "$1 for the entire $2"],
    [`${S}(proposed|propose|proposing|proposes)\\s+to\\s+(her|him)(?=\\s*[,.!?]|\\s*$|\\s+(?:last|yesterday|on|in|at|during|after|before|tonight|today)${E})`, (m, verb, who) => `${({ proposed: "asked", propose: "ask", proposing: "asking", proposes: "asks" })[verb.toLowerCase()]} ${who} to marry ${/her/i.test(who) ? "him" : "her"}`],
    // Comparaisons figées (« as busy as a bee ») : l'adjectif renforcé.
    [`${S}as\\s+(busy|easy|cool|fit|quiet|light|good|old|clear|happy|hungry|white|red|blind|strong|sharp|dead|flat|right|safe|snug|smooth|tough|thin|pale|brave|proud|cold|hard|dry|bright|sick|poor|rich|fresh|free)\\s+as\\s+(?:a\\s+|an\\s+)?(?:bee|beaver|pie|ABC|cucumber|fiddle|mouse|feather|gold|hills|day|crystal|lark|clam|horse|sheet|ghost|beetroot|beet|bat|mole|ox|tack|razor|doornail|pancake|rain|houses|bug\\s+in\\s+a\\s+rug|silk|nails|rake|lion|peacock|ice|rock|bone|button|church\\s+mouse|daisy|bird|dog)${E}`, (m, adj) => ({ busy: "very busy", easy: "very easy", cool: "perfectly calm", fit: "in great shape", quiet: "very quiet", light: "very light", good: "very good", old: "very old", clear: "perfectly clear", happy: "very happy", hungry: "starving", white: "very pale", red: "very red", blind: "very short-sighted", strong: "very strong", sharp: "very sharp", dead: "completely dead", flat: "completely flat", right: "perfectly fine", safe: "perfectly safe", snug: "very cozy", smooth: "very smooth", tough: "very tough", thin: "very thin", pale: "very pale", brave: "very brave", proud: "very proud", cold: "very cold", hard: "very hard", dry: "very dry", bright: "very bright", sick: "very sick", poor: "very poor", rich: "very rich", fresh: "very fresh", free: "completely free" })[adj.toLowerCase()]],
    [`${S}(?:I['’]m|I\\s+am)\\s+at\\s+my\\s+wits['’]?\\s+end${E}`, "I don't know what to do anymore"],
    [`${S}keep\\s+(?:your|my|his|her|our|their)\\s+eyes\\s+(?:peeled|open)${E}`, "keep your eyes open"],
    [`(?<=^\\s*|[.!?]\\s+)better\\s+luck\\s+next\\s+time${E}`, "you'll have more luck next time"],
    [`${S}(?:it['’]s|it\\s+is)\\s+anyone['’]s\\s+guess${E}`, "nobody knows"],
    [`${S}(?:that['’]s|it['’]s|that\\s+is|what)\\s+a\\s+(?:huge\\s+|big\\s+|real\\s+)?weight\\s+off\\s+(?:my|our|his|her)\\s+(?:shoulders|mind|chest)${E}`, "that's a great relief"],
    [`${S}money\\s+is\\s+(?:really\\s+|a\\s+bit\\s+|very\\s+)?tight${E}`, "we don't have much money"],
    [`${S}(living|live|lives|lived)\\s+(?:from\\s+)?(?:pay\\s*check|salary)\\s+to\\s+(?:pay\\s*check|salary)${E}`, (m, verb) => `barely ${({ living: "making", live: "make", lives: "makes", lived: "made" })[verb.toLowerCase()]} ends meet`],
    [`${S}(cost|costs|costing|for|paid|pay|earn|earns|earned|get|got)\\s+peanuts${E}`, "$1 almost nothing"],
    [`${S}(we['’]re|we\\s+are|it['’]s|it\\s+is|they['’]re|they\\s+are|we\\s+were|it\\s+was)\\s+(?:way\\s+|already\\s+|well\\s+)?over\\s+budget${E}`, (m, who) => `${({ "we're": "we have", "we’re": "we have", "we are": "we have", "it's": "it has", "it’s": "it has", "it is": "it has", "they're": "they have", "they’re": "they have", "they are": "they have", "we were": "we had", "it was": "it had" })[who.toLowerCase().replace(/\s+/g, " ")]} exceeded the budget`],
    [`${S}(?:a|the)\\s+jack\\s+of\\s+all\\s+trades${E}`, "someone who can do everything"],
    [`${S}(?:a|such\\s+a|real|total)\\s+social\\s+butterfly${E}`, "very sociable"],
    [`${S}(?:a\\s+)?dog-eat-dog\\s+world${E}`, "a ruthless world"],
    [`${S}the\\s+life\\s+(?:and\\s+soul\\s+)?of\\s+the\\s+party${E}`, "the person who livens up every party"],
    [`${S}like\\s+two\\s+peas\\s+in\\s+a\\s+pod${E}`, "like two drops of water"],
    [`${S}(split|splitting)\\s+hairs${E}`, (m, verb) => `${/ing$/i.test(verb) ? "cutting" : "cut"} hairs into four`],
    [`${S}(he['’]s|she['’]s|you['’]ve|he\\s+has|she\\s+has|you\\s+have)\\s+got\\s+(?:a\\s+lot\\s+of|some)\\s+nerve${E}`, (m, who) => `${({ "he's": "he is", "he’s": "he is", "she's": "she is", "she’s": "she is", "you've": "you are", "you’ve": "you are", "he has": "he is", "she has": "she is", "you have": "you are" })[who.toLowerCase().replace(/\s+/g, " ")]} really shameless`],
    [`${S}a\\s+dirty\\s+look${E}`, "a black look"],
    [`${S}(gave|give|gives|giving)\\s+(me|us|him|her|them)\\s+(?:a|the)\\s+thumbs[-\\s]up${E}`, (m, verb, who) => `${verb} ${who} the green light`],
    [`${S}turn\\s+(the\\s+(?:music|volume|sound|TV|radio|heat|heating|AC|air\\s+conditioning)|it)\\s+down${E}`, "lower $1"],
    [`${S}turn\\s+down\\s+(the\\s+(?:music|volume|sound|TV|radio|heat|heating))${E}`, "lower $1"],
    [`${S}turn\\s+(the\\s+(?:music|volume|sound|TV|radio)|it)\\s+up${E}`, "raise the volume"],
    [`${S}(that|it|this|the\\s+name)\\s+(doesn['’]t|does\\s+not|didn['’]t)\\s+ring\\s+(?:a|any)\\s+bells?${E}`, "$1 $2 sound familiar"],
    [`(?<=(?:broke|hurt|injured|sprained|twisted|fractured|dislocated)\\s+(?:my|his|her|your|their|our)\\s+[\\p{L}-]+\\s+)(skiing|snowboarding|running|cycling|surfing|skating|climbing|hiking|playing\\s+\\p{L}+)${E}`, "while $1"],
    [`${S}(?:you\\s+)piece\\s+of\\s+(?:shit|crap)${E}`, "you bastard"],
    [`${S}(a|what\\s+a|this|that)\\s+piece\\s+of\\s+(?:crap|shit|junk|garbage)${E}`, (m, det) => (/^what/i.test(det) ? "what crap" : /^a$/i.test(det) ? "complete crap" : `${det} crap`)],
    [`${S}(?:get|take|keep)\\s+your\\s+(?:dirty\\s+)?(?:hands|paws)\\s+off\\s+(me|him|her|it|them|my\\s+[\\p{L}-]+)${E}`, "don't touch $1"],
    [`${S}(?:I['’]m|I\\s+am|I['’]ve\\s+been)\\s+running\\s+on\\s+fumes${E}`, "I have almost no energy left"],
    [`${S}(?:we['’]re|we\\s+are|we['’]ve\\s+been)\\s+running\\s+on\\s+fumes${E}`, "we have almost no energy left"],
    [`(['’]s|['’]re)\\s+(?:a|such\\s+a)\\s+(?:real\\s+|total\\s+|huge\\s+)?pain(?:\\s+in\\s+the\\s+(?:neck|butt|ass))?${E}`, "$1 very annoying"],
    [`${S}(nailed|aced)\\s+(?:the|my|his|her|their|our|that|this|your)\\s+(presentation|speech|pitch|performance|demo|talk)${E}`, (m, verb, what) => `gave a brilliant ${what}`],
    [`${S}(nailed|aced)\\s+(the|my|his|her|their|our|that|this|your)\\s+(interview|exam|test|audition|finals?|job\\s+interview|driving\\s+test)${E}`, "brilliantly passed $2 $3"],
    [`${S}(five|ten|twenty|twenty-five)\\s+(?:minutes\\s+)?(to|past|after)\\s+(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|\\d{1,2})(?=\\s*[,.!?]|\\s*$|\\s+(?:in|this|tomorrow|tonight|today|p\\.?m|a\\.?m|o['’]clock|sharp)${E})`, (m, mins, rel, h) => {
        const minutes = { five: 5, ten: 10, twenty: 20, "twenty-five": 25 }[mins.toLowerCase()];
        const base = hour(h);
        return /^to$/i.test(rel) ? `${((base + 10) % 12) + 1}:${String(60 - minutes).padStart(2, "0")}` : `${base}:${String(minutes).padStart(2, "0")}`;
    }],
    [`${S}at\\s+(\\d{1,2})(?::(\\d\\d))?(?=\\s+(?:tomorrow\\s+|this\\s+|in\\s+the\\s+|on\\s+\\p{L}+\\s+)?(?:afternoon|evening)${E})`, (m, h, mm) => `at ${Number(h) < 12 ? Number(h) + 12 : h}:${mm ?? "00"}`],
    // --- Argot, verlan et langage SMS anglais ---
    [`(?<=^\\s*|[.!?]\\s+)(?:kind\\s+of\\s+)?want\\s+to(?=\\s+\\p{L}[^.!?\\n]*\\?)`, "do you want to"],
    [`(?<=^\\s*|[.!?]\\s+)(kind\\s+of\\s+)?want\\s+to(?=\\s+\\p{L})`, (m, kind) => `I ${kind ? "kind of " : ""}want to`],
    [`(?<=^\\s*|[.!?]\\s+)(?:are\\s+)?you\\s+(still\\s+)?up(?=\\s*\\?)`, "are you $1awake"],
    [`${S}(skip|skipping|skipped|skips|cut|cutting|ditch|ditching|ditched)\\s+(class|classes|school|lectures?)${E}`, (m, verb, what) => `${/ing$/i.test(verb) ? "not going" : /(?:ed|cut)$/i.test(verb) && !/^cut$/i.test(verb) ? "didn't go" : "not go"} to ${/school/i.test(what) ? "school" : "class"}`],
    [`(?<=(?:party|concert|show|night|club|game|festival|vibe|place|weekend|wedding|this|that|it)\\s+(?:is|was|['’]s|will\\s+be|gonna\\s+be|going\\s+to\\s+be)\\s+(?:so\\s+|totally\\s+|absolutely\\s+|super\\s+|really\\s+)?)lit(?=\\s*[!.,?]|\\s*$)`, "amazing"],
    [`(?<=(?:was|is|['’]s|so|kinda|kind\\s+of|really|super|very|totally|lowkey|a\\s+bit|that['’]s|it['’]s)\\s+)cringe(?:y|worthy)?(?![\\p{L}])`, "embarrassing"],
    [`${S}cringey${E}`, "embarrassing"],
    [`(?<=(?:that['’]s|that\\s+is|it['’]s|so|kinda|kind\\s+of|pretty|very|really|super|totally|lowkey|is|was|looks|sounds|seems)\\s+)sus(?![\\p{L}])`, "suspicious"],
    [`(?<=(?:is|['’]s|was|so|really|super|still|are|['’]re|were|very)\\s+)salty(?=\\s+(?:about|because|that|since)${E}|\\s*[,.!?]|\\s*$)`, "bitter"],
    [`${S}(ghosted|ghosting|ghost|ghosts)\\s+(me|you|him|her|us|them)${E}`, (m, verb, who) => `${({ ghosted: "stopped answering", ghosting: "ignoring", ghost: "stop answering", ghosts: "ignores" })[verb.toLowerCase()]} ${who}`],
    [`(?<=(?:I['’]m|I\\s+am|we['’]re|we\\s+are|I\\s+was|we\\s+were)\\s+)(?:so\\s+|really\\s+|super\\s+|totally\\s+)?(?:pumped|stoked|psyched|hyped)\\s+(?:for|about)${E}`, "really excited about"],
    [`${S}(?:pumped|stoked|psyched|hyped)(?=\\s*[!.]|\\s*$)`, "really excited"],
    [`(?<=${S}(?:I|he|she|we|they|you)\\s+(?:got|get|was|were|am|['’]m|is|['’]s|are|['’]re)\\s+(?:so\\s+|totally\\s+|completely\\s+|absolutely\\s+|really\\s+)?)(?:wasted|hammered|plastered|trashed|smashed|sloshed)(?=\\s*[,.!?]|\\s*$|\\s+(?:last|at|again|tonight|yesterday|on)${E})`, "very drunk"],
    [`${S}crash\\s+(at|on)\\s+(your|my|his|her|our|their)\\s+(place|house|couch|sofa)${E}`, "sleep $1 $2 $3"],
    [`(?<=(?:is|was|['’]s|that|this)\\s+)legit(?=\\s*[?!.,]|\\s*$)`, "genuine"],
    [`${S}DM\\s+(me|him|her|us|them)${E}`, "send $1 a private message"],
    [`${S}(?:such\\s+a|a|what\\s+a|total|complete|big)\\s+(?:total\\s+|complete\\s+|big\\s+|huge\\s+)?show-?off${E}`, (m) => m.replace(/show-?off$/i, "braggart")],
    [`${S}chill\\s+out${E}`, "calm down"],
    [`(?<=^\\s*|[.!?]\\s+)chill(?=\\s*[,.!])`, "relax"],
    [`${S}rip-?offs?${E}`, (m) => (/s$/i.test(m) ? "scams" : "scam")],
    [`${S}(?:a|such\\s+a|total|real|complete)\\s+(?:total\\s+|real\\s+|complete\\s+)?slob${E}`, (m) => m.replace(/slob$/i, "pig")],
    [`${S}what['’]?s\\s+good(?=\\s*[?!.,])`, "what's new"],
    [`${S}(bombed|bomb|bombing|bombs|flunked|flunk|blew)\\s+(the|my|his|her|your|our|their|that)\\s+(interview|job\\s+interview|exam|test|audition|presentation|pitch|finals?)${E}`, (m, verb, det, what) => `${/ing$/i.test(verb) ? "completely failing" : /^(?:bomb|flunk|bombs)$/i.test(verb) ? "completely fail" : "completely failed"} ${det} ${what.toLowerCase() === "interview" ? "job interview" : what}`],
    [`${S}(being|be|is|['’]s|are|['’]re)\\s+(?:such\\s+|a\\s+|a\\s+real\\s+|a\\s+total\\s+|such\\s+a\\s+)+drama\\s+queens?${E}`, (m, verb) => `${/^['’]/.test(verb) ? verb : verb} so dramatic`],
    [`(?<![\\p{L}\\p{N}_'’-]|the\\s)(?:you\\s+)?creeps?(?=\\s*[!.,]|\\s*$)`, (m) => (/^you/i.test(m) ? "you pervert" : "pervert")],
    [`(?<=^\\s*|[.!?,]\\s+)(?:get\\s+lost|take\\s+a\\s+hike|fuck\\s+off|bugger\\s+off|sod\\s+off|get\\s+out\\s+of\\s+here)(?=\\s*[!.,]|\\s*$|\\s+(?:and|you)${E})`, "go away"],
    [`${S}(?:a|such\\s+a|total|complete|big|what\\s+a)\\s+(?:total\\s+|complete\\s+|big\\s+|huge\\s+)?loser${E}`, (m) => m.replace(/(?:total\s+|complete\s+|big\s+|huge\s+)?loser$/i, "good-for-nothing")],
    [`${S}(?:don['’]t|do\\s+not|stop)\\s+(?:be(?:ing)?\\s+)?(?:such\\s+)?a\\s+(?:smart-?ass|wise-?ass|smart\\s+aleck|wise\\s+guy)${E}`, (m) => (/^stop/i.test(m) ? "stop trying to be clever" : "don't try to be clever")],
    [`${S}(?:a|such\\s+a|total|complete|big|what\\s+a|you)\\s+(?:total\\s+|complete\\s+|big\\s+|little\\s+)?(?:smart-?ass|wise-?ass|smart\\s+aleck|wise\\s+guy)${E}`, (m) => m.replace(/(?:smart-?ass|wise-?ass|smart\s+aleck|wise\s+guy)$/i, "know-it-all")],
    [`${S}(?:a|such\\s+a|total|complete|big|what\\s+a)\\s+(?:total\\s+|complete\\s+|big\\s+)?know-?it-?all${E}`, (m) => m.replace(/know-?it-?all$/i, "person who thinks he knows everything")],
    [`${S}(?:a|such\\s+a|total|complete|big|what\\s+a)\\s+(?:total\\s+|complete\\s+|big\\s+)?(?:suck-?up|kiss-?ass|ass-?kisser|brown-?noser)${E}`, (m) => m.replace(/(?:suck-?up|kiss-?ass|ass-?kisser|brown-?noser)$/i, "flatterer")],
    // --- Faux amis et vie courante ---
    [`${S}(un)?sympathetic${E}`, (m, un) => (un ? "not very understanding" : "understanding")],
    [`${S}change\\s+for\\s+a\\s+(five|ten|twenty|fifty|hundred)${E}`, "change for a $1-dollar bill"],
    [`(?<=${S}you\\s+)(?:need|want)\\s+a\\s+(?:ride|lift)(?=\\s+(?:to|home|back)${E}|\\s*[?.!,]|\\s*$)`, "want me to drive you"],
    [`${S}(give|gave|giving|gives)\\s+(me|you|him|her|us|them)\\s+a\\s+(?:ride|lift)${E}`, (m, verb, who) => `${({ give: "drive", gave: "drove", giving: "driving", gives: "drives" })[verb.toLowerCase()]} ${who}`],
    [`(?<=(?:my|our|his|her|their|the)\\s+(?:parents|folks|mom|mum|dad|roommates?|flatmates?)\\s+(?:are|is|were|was)\\s+)out(?=\\s*[,.!?;]|\\s*$|\\s+(?:tonight|today|this|for|until|till)${E})`, "not at home"],
    [`${S}(?:just\\s+|only\\s+)?messing\\s+(?:with|around\\s+with)\\s+(you|him|her|them|me|us)(?=\\s*[,.!]|\\s*$)`, (m, who) => `${/^just/i.test(m) ? "just " : ""}teasing ${who}`],
    [`${S}(put|putting|puts)\\s+off\\s+(?=(?:the|our|my|this|that|it|his|her|their|your|a)${E})`, (m, verb) => `${({ put: "postpone", putting: "postponing", puts: "postpones" })[verb.toLowerCase()]} `],
    [`${S}(?:I['’]m|I\\s+am)\\s+(?:so\\s+|very\\s+|truly\\s+|really\\s+)?sorry\\s+for\\s+your\\s+loss${E}`, "my deepest condolences"],
    [`${S}help\\s+(yourself|yourselves)\\s+to${E}`, "serve $1"],
    [`(?<=^\\s*|[.!?]\\s+)please\\s+hold(?=\\s*[.!]|\\s*$)`, "please wait"],
    [`${S}(was|were|has\\s+been|have\\s+been|got|is|are)\\s+(taken|withdrawn|charged|deducted)\\s+(from|out\\s+of)\\s+(my|your|his|her|our|their|the)\\s+(account|card)${E}`, "$1 debited from $4 $5"],
    [`${S}(is|are|['’]s)\\s+(?:now\\s+)?out\\s+for\\s+delivery${E}`, "$1 on its way"],
    [`${S}between\\s+(\\d{1,2})\\s+and\\s+(\\d{1,2})\\s*(p\\.?m\\.?|a\\.?m\\.?)`, "between $1 $3 and $2 $3"],
    [`${S}at\\s+(\\d{1,2})(?:\\s+o['’]clock)?\\s+(last\\s+night|tonight|this\\s+evening|yesterday\\s+evening|tomorrow\\s+night|tomorrow\\s+evening)${E}`, (m, h, when) => `at ${h} p.m. ${when}`],
    [`${S}(I|he|she|we|they|you)\\s+got\\s+into\\s+(?=(?:Harvard|Yale|Stanford|Oxford|Cambridge|MIT|Princeton|Columbia|Berkeley|UCLA|NYU|Sciences\\s+Po|Polytechnique|HEC|college|university|uni|med\\s+school|medical\\s+school|law\\s+school|grad\\s+school|graduate\\s+school|my\\s+first\\s+choice|the\\s+program)${E})`, "$1 was accepted at "],
    [`${S}(?:are\\s+)?you\\s+(?:shitting|fucking\\s+with|fucking\\s+kidding)\\s+me${E}`, "are you kidding me"],
    // --- Bureau et informatique ---
    [`${S}roll\\s+back\\s+(?=(?:the|this|that|my|our|your|a)\\s+(?:last\\s+|latest\\s+|previous\\s+|recent\\s+)?(?:deploy|deployment|release|update|change|changes|migration|commit|version)${E})`, "undo "],
    [`${S}(production|prod|the\\s+site|the\\s+website|the\\s+server|the\\s+app|the\\s+service|the\\s+API|the\\s+database)\\s+(is|was)\\s+down(?=\\s*[,.!?;]|\\s*$|\\s+(?:again|since|for|right\\s+now)${E})`, (m, what, verb) => `${what} ${verb === "was" ? "was not working" : "is not working"}`],
    [`${S}(merged?|merging|pushed?|pushing|rebased?|rebasing|into|onto|to|from|off|on)\\s+(?:the\\s+)?(main|master)(?=\\s*[.,!?;]|\\s*$|\\s+(?:last|yesterday|today|this|tonight|now|before|after|and|but|so)${E})`, "$1 the $2 branch"],
    [`${S}(did|didn['’]t|have|haven['’]t|do|don['’]t|did\\s+not)\\s+(you|I|we|they|he|she)\\s+remember\\s+to${E}`, "$1 $2 think to"],
    [`${S}(was|were|got|been|be|being|get|is|are)\\s+laid\\s+off${E}`, "$1 dismissed"],
    [`${S}(lay|lays|laid|laying)\\s+off\\s+(?=(?:\\d|the|some|many|most|all|half|their|our|its|hundreds|thousands|staff|workers|employees|people)${E})`, (m, verb) => `${({ lay: "dismiss", lays: "dismisses", laid: "dismissed", laying: "dismissing" })[verb.toLowerCase()]} `],
    [`${S}(?:annual|yearly|performance)\\s+(?:review|appraisal|evaluation)${E}`, "annual appraisal"],
    [`${S}(?:I['’]m|I\\s+am|we['’]re|we\\s+are)\\s+(?:cc['’]?ing|cc-ing|copying)\\s+(?:in\\s+)?`, (m) => `${/^we/i.test(m) ? "we are" : "I'm"} putting in copy `],
    [`${S}(?:I['’]ve|I\\s+have|I)\\s+(?:cc['’]?d|cc['’]?ed|copied)\\s+(?:in\\s+)?`, "I have put in copy "],
    [`${S}(is|are|was|were|['’]s)\\s+overdrawn${E}`, "$1 in the red"],
    [`${S}blood\\s+tests?${E}`, (m) => (/s$/i.test(m) ? "blood analyses" : "blood analysis")],
    [`${S}(fasten|fastened|fastening)\\s+(?=(?:your|their|his|her|my)\\s+seat\\s*belts?)`, (m, verb) => `${verb.toLowerCase().replace(/^fasten/, "buckle").replace(/^buckleed$/, "buckled").replace(/^buckleing$/, "buckling")} `],
    [`${S}without\\s+a\\s+(?:note|doctor['’]s\\s+note|parent['’]s\\s+note)(?=\\s*[,.!?]|\\s*$)`, "without a written excuse"],
    [`${S}(?:take|have)\\s+your\\s+seats${E}`, "sit down"],
    [`${S}(roll|rolling)\\s+(it|them|the\\s+dough|the\\s+pastry)\\s+out${E}`, (m, verb, what) => `${/ing$/i.test(verb) ? "spreading" : "spread"} ${what} out`],
    [`${S}(roll|rolling)\\s+out\\s+(the\\s+dough|the\\s+pastry)${E}`, (m, verb, what) => `${/ing$/i.test(verb) ? "spreading" : "spread"} ${what} out`],
    // Expressions et tournures.
    [`${S}on\\s+cloud\\s+nine${E}`, "extremely happy"],
    [`${S}(don['’]t|do\\s+not|stop)\\s+beat(?:ing)?\\s+(yourself|yourselves|myself|himself|herself)\\s+up(?:\\s+(?:over|about)\\s+(?:it|this|that))?${E}`, (m, verb, who) => (/^stop/i.test(verb) ? `stop blaming ${who}` : `don't blame ${who}`)],
    [`${S}(?:that|this|the)\\s+ship\\s+has\\s+(?:already\\s+)?sailed${E}`, "it's too late"],
    [`${S}take\\s+a\\s+rain\\s*check\\s+on${E}`, "postpone"],
    [`${S}(?:take|get)\\s+a\\s+rain\\s*check${E}`, "do it another time"],
    [`${S}you\\s+can\\s+say\\s+that\\s+again${E}`, "that's so true"],
    [`(went\\s+down|crashed|failed|stopped\\s+working|happened|died|rebooted|broke\\s+down|went\\s+offline)\\s+overnight${E}`, "$1 during the night"],
    [`${S}(push|pushed|pushing|merge|merged|merging|deploy|deployed|deploying|ship|shipped|apply|applied|commit|committed)\\s+(the|a|my|our|this|that|your)\\s+fix${E}`, "$1 $2 patch"],
    [`${S}(is|are|['’]s|['’]re|was|were|can\\s+be|be)\\s+(?:a|such\\s+a)\\s+(?:real\\s+|total\\s+|huge\\s+|massive\\s+)?pain(?:\\s+in\\s+the\\s+(?:neck|butt|ass))?${E}`, "$1 very annoying"],
    [`${S}out\\s+of\\s+(?:the\\s+)?office${E}`, "away from the office"],
    [`${S}(is|are|['’]s|['’]re)\\s+(currently\\s+|temporarily\\s+)?out\\s+of\\s+stock${E}`, "$1 $2no longer in stock"],
    [`${S}(?:a\\s+)?quarter\\s+past\\s+(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|\\d{1,2})${E}`, (m, h) => `${hour(h)}:15`],
    [`${S}half\\s+past\\s+(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|\\d{1,2})${E}`, (m, h) => `${hour(h)}:30`],
    [`${S}(?:a\\s+)?quarter\\s+(?:to|of)\\s+(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|\\d{1,2})${E}`, (m, h) => `${((hour(h) + 10) % 12) + 1}:45`],
    [`(^|[.!?…]\\s+|\\p{Extended_Pictographic}\\s*)(?:just\\s+)?(landed|arrived|got\\s+home|got\\s+back|woke\\s+up)${E}`, (m, before, verb) => `${before}I just ${verb.toLowerCase()}`],
    [`(^|[.!?…]\\s+|\\p{Extended_Pictographic}\\s*)(running\\s+late|heading\\s+(?:out|home|over|back)|leaving\\s+now|on\\s+my\\s+way|almost\\s+there)${E}`, (m, before, what) => `${before}I'm ${what.toLowerCase()}`],
    [`(^|[.!?…]\\s+|[,;]\\s*)be\\s+(there|back|home|ready|done)\\s+in\\s+(\\d{1,2})(?:\\s*(?:min|mins|minutes))?(?=\\s*(?:[,.!]|$))`, "$1I'll be $2 in $3 minutes"],
    [`${S}omw${E}`, "I'm on my way"],
    [`${S}(what\\s+to|to)\\s+get\\s+(my|your|his|her|our|their)\\s+([\\p{L}-]+)\\s+for\\s+(her|his|their|my|your|our)\\s+(birthday|bday|christmas|anniversary)${E}`, "$1 buy $2 $3 for $4 $5"],
    [`${S}(will|should|would|may|might|can|could)\\s+ship${E}`, "$1 be shipped"],
    [`${S}(it|this|your\\s+order|the\\s+order|the\\s+package|the\\s+item)\\s+ships${E}`, "$1 is shipped"],
    [`${S}pick\\s+up\\s+(some|a\\s+few|a\\s+loaf\\s+of|a\\s+bottle\\s+of|a\\s+carton\\s+of)\\s+`, "buy $1 "],
    [`${S}picked\\s+up\\s+(some|a\\s+few|a\\s+loaf\\s+of|a\\s+bottle\\s+of|a\\s+carton\\s+of)\\s+`, "bought $1 "],
    [`${S}(we['’]re|we\\s+are|I['’]m|I\\s+am|you['’]re|you\\s+are|they['’]re|they\\s+are)\\s+(?:all\\s+|completely\\s+|totally\\s+)?out\\s+of\\s+(milk|bread|coffee|sugar|eggs|butter|toilet\\s+paper|gas|money|cash|time|ideas|ink|paper|water|beer|wine|food|salt|flour|pasta|rice|tea)(\\s+again)?${E}`, (m, who, what, again) => `${again ? "once again, " : ""}${SUBJECT_HAVE[who.toLowerCase().replace(/’/g, "'").replace(/\s+/g, " ")]} no more ${what}`],
    [`${S}(it['’]s|it\\s+is|it\\s+was)\\s+(?:absolutely\\s+|so\\s+|really\\s+)?freezing(?=\\s+(?:in\\s+here|out\\s+there|outside|today|tonight|this|here)|\\s*[,.!]|\\s*$)`, (m, it) => `${/was/.test(it) ? "it was" : "it's"} very cold`],
    [`${S}(?:it['’]s|it\\s+is)\\s+boiling(?=\\s+(?:in\\s+here|out\\s+there|outside|today)|\\s*[,.!]|\\s*$)`, "it's very hot"],
    // Expressions figées → anglais littéral que le modèle traduit bien.
    [`(?<=${COPULA}\\s+(?:just\\s+|really\\s+|totally\\s+|literally\\s+)?)(?:a\\s+)?piece\\s+of\\s+cake${E}`, "very easy"],
    [`${S}break\\s+a\\s+leg${E}`, "good luck"],
    [`${S}(?:a\\s+(?:bit|little)\\s+)?under\\s+the\\s+weather${E}`, (m) => (/^a\s/i.test(m) ? "a bit sick" : "sick")],
    [`${S}(hit|hitting)\\s+the\\s+(?:sack|hay)${E}`, (m, verb) => (/ing/i.test(verb) ? "going to bed" : "go to bed")],
    [`${S}no\\s+worries${E}`, "no problem"],
    [`${S}my\\s+bad${E}`, "sorry"],
    [`${S}(it|this|that)(?:['’]s|\\s+is)\\s+not\\s+rocket\\s+science${E}`, "$1 is not complicated"],
    [`${S}(it|this|that)\\s+isn['’]t\\s+rocket\\s+science${E}`, "$1 isn't complicated"],
    [`${S}call\\s+it\\s+a\\s+(?:day|night)${E}`, "stop for today"],
    [`${S}(?:it['’]s|it\\s+is)\\s+(?:raining\\s+cats\\s+and\\s+dogs|pouring(?:\\s+(?:down|rain))?|bucketing(?:\\s+down)?)${E}`, "it's raining very hard"],
    [`${S}(?:it['’]s\\s+been|it\\s+has\\s+been)\\s+(?:raining\\s+cats\\s+and\\s+dogs|pouring(?:\\s+(?:down|rain))?)${E}`, "it has been raining very hard"],
    [`${S}raining\\s+cats\\s+and\\s+dogs${E}`, "raining very hard"],
    [`${S}on\\s+the\\s+same\\s+page${E}`, "in agreement"],
    [`${S}touch\\s+base(?:\\s+(?:on|about)\\s+(?:it|this|that))?${E}`, "talk about it"],
    [`${S}thanks\\s+for\\s+the\\s+heads[-\\s]up${E}`, "thanks for letting me know"],
    [`${S}(?:just\\s+)?a\\s+(?:quick\\s+)?heads[-\\s]up${E}`, (m) => (/^just/i.test(m) ? "just to let you know" : "a warning")],
    [`${S}long\\s+time\\s+no\\s+see${E}`, "it's been a long time"],
    [`${S}what['’]?s\\s+up(?=\\s*(?:[?!.,]|$)|\\s+(?:with\\s+you|guys|man|dude|bro|everyone)${E})`, "what's new"],
    [`${S}(?:wassup|whassup|sup)(?=\\s*(?:[?!.,]|$))`, "what's new"],
    [`${S}(?:that\\s+|it\\s+)?sounds\\s+good(?:\\s+to\\s+me)?${E}`, "that works for me"],
    [`${S}(?:that\\s+|it\\s+)?sounds\\s+great${E}`, "that's great"],
    [`${S}(that|it|this)\\s+makes\\s+(?:a\\s+lot\\s+of\\s+|total\\s+|perfect\\s+)?sense${E}`, "$1 is logical"],
    [`${S}makes\\s+sense${E}`, "is logical"],
    [`${S}fair\\s+enough${E}`, "that's fair"],
    [`${S}(?:I['’]m|I\\s+am)\\s+(?:down|in)(?=\\s*(?:[!.]|$))`, "I'm up for it"],
    [`${S}(?:I['’]m|I\\s+am)\\s+down\\s+(?=for|to)`, "I'm in "],
    [`${S}count\\s+me\\s+in${E}`, "I'm up for it"],
    [`${S}(cost|costs|costed|costing)\\s+an\\s+arm\\s+and\\s+a\\s+leg${E}`, "$1 a fortune"],
    [`${S}once\\s+in\\s+a\\s+blue\\s+moon${E}`, "very rarely"],
    [`${S}spill(ed|s)?\\s+the\\s+beans${E}`, (m, s) => `reveal${s ?? ""} the secret`],
    [`${S}beat(ing)?\\s+around\\s+the\\s+bush${E}`, (m, ing) => (ing ? "avoiding the subject" : "avoid the subject")],
    [`${S}the\\s+ball\\s+is\\s+in\\s+your\\s+court${E}`, "it's your decision"],
    [`${S}get\\s+the\\s+hang\\s+of${E}`, "learn how to do"],
    [`${S}I['’]m\\s+all\\s+ears${E}`, "I'm listening"],
    [`${S}it['’]s\\s+a\\s+deal${E}`, "agreed"],
    [`${S}feel\\s+free\\s+to\\s+reach\\s+out(?:\\s+to\\s+(me|us))?${E}`, (m, who) => `feel free to contact ${who ?? "me"}`],
    [`${S}(?:for\\s+)?reaching\\s+out(?!\\s+to)${E}`, (m) => (/^for/i.test(m) ? "for contacting me" : "contacting me")],
    [`${S}reach(ing|ed)?\\s+out\\s+to${E}`, (m, ending) => `contact${ending ?? ""}`],
    [`${S}circle\\s+back\\s+(?:on|to)\\s+(this|it|that)${E}`, "talk about $1 again"],
    [`${S}circle\\s+back(?:\\s+(?:to|on))?${E}`, "come back to"],
    // Insultes et grossièretés.
    [`(?<=^\\s*|[.!?,]\\s+)piss\\s+off(?=\\s*[!.,]|\\s*$)`, "get lost"],
    [`${S}screw\\s+(you|him|her|them|this|that)${E}`, (m, who) => (/^(this|that)$/i.test(who) ? "to hell with this" : "go to hell")],
    [`${S}hell\\s+(?:yeah|yes)${E}`, "absolutely"],
    [`${S}hell\\s+no${E}`, "absolutely not"],
    [`${S}dumbass(es)?${E}`, (m, es) => (es ? "idiots" : "idiot")],
    [`${S}(?:what\\s+a|such\\s+a|you)\\s+(?:dick|prick|douchebag|douche|tool|wanker|twat)${E}`, (m) => m.replace(/\S+$/, "jerk")],
    // Vie de bureau et tournures du quotidien.
    [`${S}push(ed)?\\s+(?:back\\s+)?(the|our|this|my|your|that)\\s+(meeting|call|deadline|appointment|launch|release|date|demo|review|interview)\\s+(?:back\\s+)?(?:to|until|till)${E}`, (m, ed, det, what) => `${ed ? "moved" : "move"} ${det} ${what} to`],
    [`${S}(hand|hands|handed|handing)\\s+in\\s+(?:his|her|my|their|your|our)\\s+(?:notice|resignation)${E}`, (m, verb) => ({ hand: "resign", hands: "resigns", handed: "resigned", handing: "resigning" })[verb.toLowerCase()]],
    [`${S}take\\s+(this|it|that)\\s+offline${E}`, "discuss $1 privately"],
    [`${S}walk\\s+(me|us|him|her|them)\\s+through\\s+(it|this|that|the\\s+[\\p{L}-]+)${E}`, "explain $2 to $1 step by step"],
    [`${S}(?:that['’]s|it['’]s|that\\s+is)\\s+a\\s+(?:fair|good|valid)\\s+point${E}`, "that's true"],
    [`${S}I\\s+couldn['’]t\\s+agree\\s+more${E}`, "I completely agree"],
    [`${S}(I['’]m|we['’]re|I\\s+am|we\\s+are)\\s+looking\\s+into\\s+(it|this|that)${E}`, "$1 checking $2"],
    [`${S}(?:it|that)\\s+slipped\\s+my\\s+mind${E}`, "I forgot"],
    [`${S}hang\\s+tight${E}`, "wait a moment"],
    [`${S}(?:I['’]m|I\\s+am)\\s+(?:so\\s+|really\\s+|totally\\s+)?stuffed${E}`, "I've eaten too much"],
    [`${S}(?:I['’]m|I\\s+am)\\s+sick\\s+and\\s+tired\\s+of${E}`, "I'm fed up with"],
    [`${S}(?:it['’]s|that['’]s|it\\s+is)\\s+not\\s+a\\s+big\\s+deal${E}`, "it's not serious"],
    [`${S}(?:it|that)\\s+isn['’]t\\s+a\\s+big\\s+deal${E}`, "it's not serious"],
    [`(?<=^\\s*|[.!?]\\s+)fingers\\s+crossed(?=\\s*[!.]|\\s*$)`, "I'm crossing my fingers"],
    [`(?<=^\\s*|[.!?]\\s+)(?:knock|touch)\\s+(?:on\\s+)?wood(?=\\s*[!.]|\\s*$)`, "I'm touching wood"],
    [`(?<=^\\s*|[.!?]\\s+)good\\s+for\\s+you(?=\\s*[!.]|\\s*$)`, "that's great for you"],
    [`${S}I\\s+owe\\s+you\\s+one${E}`, "I owe you a favor"],
    [`(?<=^\\s*|[.!?,]\\s+)you['’]re\\s+(?:very\\s+|so\\s+|most\\s+)?welcome(?=\\s*[!.]|\\s*$)`, "it's nothing"],
    [`(?<=^\\s*|[.!?]\\s+)no\\s+offen[cs]e(?=\\s*[,.!]|\\s*$|\\s+(?:but|intended))(?:\\s+intended)?`, "I don't want to offend you"],
    [`(?<=^\\s*|[.!?]\\s+)(?:it['’]s\\s+|it\\s+was\\s+|the\\s+)?(?:my|our)\\s+pleasure(?=\\s*[!.]|\\s*$)`, "with pleasure"],
    [`${S}what\\s+a\\s+shame${E}`, "what a pity"],
    [`${S}shoot\\s+(me|us|him|her|them)\\s+(an?|a\\s+quick)\\s+(email|e-mail|message|text|note|line|DM)${E}`, "send $1 $2 $3"],
    [`${S}cover\\s+for\\s+(me|him|her|us|them)${E}`, "replace $1"],
    [`${S}(?:I['’]m|I\\s+am|I\\s+feel|I['’]ve\\s+been)\\s+(?:completely\\s+|totally\\s+|so\\s+)?burn(?:ed|t)\\s+out${E}`, "I'm completely exhausted"],
    [`${S}(?:is|['’]s)\\s+(again\\s+)?jammed(\\s+again)?${E}`, (m, a, b) => `is ${a || b ? "blocked again" : "blocked"}`],
    [`${S}(wi-?fi|connection|internet|signal|call|VPN|network)\\s+keeps\\s+(?:dropping|cutting\\s+out|disconnecting|going\\s+out)${E}`, "$1 keeps disconnecting"],
    [`${S}bear\\s+with\\s+me${E}`, "be patient with me"],
    [`${S}hang\\s+in\\s+there${E}`, "don't give up"],
    [`${S}take\\s+it\\s+easy${E}`, "relax"],
    [`${S}no\\s+big\\s+deal${E}`, "not serious"],
    [`${S}(?:hang|hold)\\s+on(?:\\s+(?:a|one)\\s+(?:sec|second|minute|moment))?(?=\\s*(?:[,.!]|$))`, "wait a moment"],
    [`${S}(?:hang|hold)\\s+on\\s+(?:a|one)\\s+(?:sec|second|minute|moment)${E}`, "wait a moment"],
    [`${S}give\\s+me\\s+(?:a|one)\\s+(?:sec|second|minute)${E}`, "wait a moment"],
    [`${S}(I|we|you|he|she|they)\\s+(can['’]?t|cannot|won['’]t|will\\s+not|couldn['’]t)\\s+make\\s+it(?=\\s*(?:[,.!]|$)|\\s+(?:to|tonight|today|tomorrow|on|this|next|at|in\\s+time|after|before|by)${E})`, "$1 $2 come"],
    [`${S}(can|could|will)\\s+(you|we|they|he|she)\\s+make\\s+it(?=\\s*(?:[,.!?]|$)|\\s+(?:to|tonight|today|tomorrow|on|this|next|at|in\\s+time)${E})`, "$1 $2 come"],
    [`${S}I['’]m\\s+swamped(?:\\s+with\\s+work)?${E}`, "I'm overwhelmed with work"],
    // Expressions courantes (liste générale, au-delà des bancs).
    [`${S}(?:I['’]m|I\\s+am|she['’]s|he['’]s|we['’]re|they['’]re)\\s+over\\s+the\\s+moon${E}`, (m) => m.replace(/over\s+the\s+moon/i, "extremely happy")],
    [`${S}(feel|feeling|felt|feels)\\s+(?:a\\s+(?:bit|little)\\s+)?blue${E}`, "$1 sad"],
    [`${S}(a\\s+lot|so\\s+much|too\\s+much|enough|plenty)\\s+on\\s+(?:my|your|his|her|our|their)\\s+plate${E}`, "$1 to do"],
    [`${S}play\\s+it\\s+by\\s+ear${E}`, "improvise"],
    [`${S}(pull|pulling|pulled|pulls)\\s+(your|my|his|her|our|their)\\s+leg${E}`, (m, verb, pos) => `${({ pull: "tease", pulling: "teasing", pulled: "teased", pulls: "teases" })[verb.toLowerCase()]} ${({ your: "you", my: "me", his: "him", her: "her", our: "us", their: "them" })[pos.toLowerCase()]}`],
    [`${S}(that|it|this)\\s+rings\\s+a\\s+bell${E}`, "$1 sounds familiar"],
    [`${S}get\\s+the\\s+ball\\s+rolling${E}`, "get started"],
    [`${S}sleep\\s+on\\s+it${E}`, "think about it"],
    [`${S}(hit|hits)\\s+the\\s+nail\\s+on\\s+the\\s+head${E}`, "are exactly right"],
    [`${S}(kicked|kick|kicks|kicking)\\s+the\\s+bucket${E}`, (m, verb) => ({ kicked: "died", kick: "die", kicks: "dies", kicking: "dying" })[verb.toLowerCase()]],
    [`${S}don['’]t\\s+count\\s+your\\s+chickens(?:\\s+before\\s+they(?:['’]re|\\s+are)?\\s+hatch(?:ed)?)?${E}`, "don't celebrate too early"],
    [`${S}keep\\s+your\\s+chin\\s+up${E}`, "stay positive"],
    [`${S}the\\s+apple\\s+of\\s+(my|his|her|our|their)\\s+eyes?${E}`, "the person $1 loves most"],
    [`${S}(?:I['’]m|we['’]re)\\s+all\\s+set${E}`, (m) => (/we/i.test(m) ? "we're ready" : "I'm ready")],
    [`${S}good\\s+to\\s+go${E}`, "ready"],
    [`${S}sounds\\s+like\\s+a\\s+plan${E}`, "that's a good plan"],
    [`(?<=^\\s*|[.!?]\\s+)bless\\s+you(?=\\s*[!.]?\\s*$)`, "bless you"],
    [`${S}(?:just\\s+)?kidding(?=\\s*[!.]|\\s*$)`, "I'm joking"],
    [`${S}I['’]m\\s+on\\s+it(?=\\s*[!.]|\\s*$)`, "I'm taking care of it"],
    [`${S}loop\\s+(me|us|him|her|them)\\s+in(?:\\s+on)?${E}`, "include $1 in"],
    [`${S}ping\\s+(you|me|him|her|them|us)${E}`, "send $1 a message"],
    [`${S}(bricked|bricks|brick)\\s+(my|your|his|her|the)\\s+(phone|laptop|computer|tablet|router|console|device)${E}`, (m, verb, pos, what) => `made ${pos} ${what} unusable`],
    [`${S}(he|she)(?:['’]s|\\s+is)\\s+a\\s+(?:really\\s+)?big\\s+deal${E}`, "$1 is very important"],
    [`${S}(?:it['’]s|this\\s+is|that['’]s|it\\s+is)\\s+(?:on\\s+me|my\\s+treat)${E}`, "I'm paying"],
    [`(?<=^\\s*|[.!?]\\s+)I['’]ll\\s+pass(?=\\s*(?:[,.!]|$|\\s+(?:this\\s+time|on\\s+that)))`, "no thanks"],
    [`${S}hit\\s+me\\s+up${E}`, "call me"],
    [`${S}(?:that\\s+was|it\\s+was)\\s+a\\s+close\\s+call${E}`, "that was a close call"],
    [`${S}speak\\s+of\\s+the\\s+devil${E}`, "speak of the devil"],
    [`${S}stay\\s+in(?=\\s*(?:[,.!]|$|\\s+(?:tonight|today|this)))`, "stay at home"],
    [`${S}circle\\s+back\\s+(?:on|to)\\s+(this|it|that)${E}`, "talk about $1 again"],
    [`${S}(?:I['’]m|I\\s+am)\\s+(?:so\\s+|really\\s+|totally\\s+|super\\s+)?(?:beat|wiped\\s+out|knackered|pooped|dead\\s+tired|worn\\s+out)${E}`, "I'm exhausted"],
    [`${S}keep\\s+me\\s+in\\s+the\\s+loop${E}`, "keep me informed"],
    [`${S}in\\s+the\\s+loop${E}`, "informed"],
    [`${S}no\\s+hard\\s+feelings${E}`, "no offense taken"],
    [`${S}my\\s+two\\s+cents${E}`, "my opinion"],
    [`${S}(?:ASAP|asap)${E}`, "as soon as possible"],
    [`${S}FYI${E}`, "for your information"],
    [`${S}LGTM${E}`, "looks good to me"],
    [`${S}WFH${E}`, "working from home"],
    [`${S}OOO${E}`, "out of the office"],
    [`${S}EOD${E}`, "end of day"],
    [`${S}TBD${E}`, "to be determined"],
    // Mails.
    [`${S}please\\s+find\\s+attached${E}`, "attached is"],
    [`${S}please\\s+see\\s+attached${E}`, "see the attachment"],
    [`${S}(?:I\\s+)?hope\\s+(?:this|my)\\s+(?:e-?mail|message|note)\\s+finds\\s+you\\s+well${E}`, "I hope you are well"],
    [`${S}please\\s+let\\s+me\\s+know${E}`, "please tell me"],
    [`${S}let\\s+me\\s+know${E}`, "tell me"],
    [`${S}dear\\s+sir\\s+or\\s+madam${E}`, "Madam, Sir"],
]);

// ===================================================================================
// Après la traduction
// ===================================================================================

const FR_DEVICE = ["l'application", "l'appli", "le serveur", "les serveurs", "l'ordinateur", "mon ordinateur", "ton ordinateur", "son ordinateur", "votre ordinateur", "notre ordinateur", "l'ordinateur portable", "mon ordinateur portable", "le PC", "mon PC", "le système", "le programme", "le logiciel", "le jeu", "le navigateur", "le site", "le site web", "le téléphone", "mon téléphone", "Windows", "Excel", "la machine", "la VM", "le service", "la base de données", "le script", "l'outil", "mon application", "votre application", "ton application", "cette application", "l'appareil"].map(escape).join("|");

const IT_SOURCE = /\b(?:commit|commits|committed|git|merge|branch|repo|repository|push|pull)\b/i;
const BUILD_SOURCE = /\bbuild\b/i;
const RELEASE_SOURCE = /\b(?:release|roll\s*back|rollback)\b/i;

// Contexte de la phrase d'origine pour le vocabulaire (« ticket », « commande », « fichier »).
const ORDER_SOURCE = (src) => /\borders?\b/i.test(src) && /\b(?:charg|ship|deliver|item|refund|purchas|cancel|track|placed|paid|payment|invoice|cart|checkout|shop|store|confirm)\w*/i.test(src);
const TICKET_SOURCE = (src) => /\btickets?\b/i.test(src) && /\b(?:support|IT|bug|jira|help\s*desk|helpdesk|issue|closed|open(?:ed)?|escalat\w*|assign\w*|resolved|priority|backlog|sprint|incident)\b/i.test(src);
const FILE_SOURCE = (src) => /\bfiles?\b/i.test(src) && !/\bfolders?\b|\bdirector(?:y|ies)\b|\bcase\s+files?\b/i.test(src);
const BROKE_SOURCE = /\b(?:I['’]m|I\s+am|we['’]re|we\s+are|he['’]s|she['’]s|they['’]re|you['’]re)\s+(?:so\s+|totally\s+|completely\s+|flat\s+)?broke\b(?!\s+(?:the|a|an|my|his|her|down|up|into|out|it))/i;
const ORDER_DET = { le: "la", ce: "cette", cet: "cette", un: "une", du: "de la", au: "à la", même: "même", nouvel: "nouvelle", nouveau: "nouvelle", votre: "votre", ma: "ma", ta: "ta", sa: "sa", notre: "notre", leur: "leur", mon: "ma", ton: "ta", son: "sa", "l'": "la " };

const PASSED_TEST = (src) => /\bpassed\s+(?:my|his|her|their|your|our|the|this|that|an?)\s+(?:[\w'’-]+\s+){0,2}(?:test|exam|exams|finals|interview|course|audition)\b/i.test(src);
const SCHOOL_CONTEXT = /\b(?:maths?|français|anglais|histoire|géo(?:graphie)?|physique|chimie|SVT|bio(?:logie)?|note|sur\s+20|\/20|profs?|élèves?|classe|interro|bulletin)\b/iu;
const FR_INFINITIVE = { dit: "dire", fait: "faire", vu: "voir", écrit: "écrire", reçu: "recevoir", entendu: "entendre", lu: "lire", pris: "prendre", mis: "mettre", répondu: "répondre", compris: "comprendre", perdu: "perdre", vendu: "vendre", bu: "boire", eu: "avoir", été: "être", fini: "finir", choisi: "choisir", parti: "partir", sorti: "sortir" };
const VENIR_DE = { "tu as": "tu viens", "vous avez": "vous venez", "il a": "il vient", "elle a": "elle vient", "on a": "on vient", "j'ai": "je viens", "j’ai": "je viens", "nous avons": "nous venons", "ils ont": "ils viennent", "elles ont": "elles viennent" };
const FEM_DET = { ton: "ta", mon: "ma", son: "sa", un: "une", "l'": "la", "l’": "la", le: "la", ce: "cette", cet: "cette", du: "de la", au: "à la", votre: "votre", notre: "notre", leur: "leur" };

const FR_FIX = compile([
    // --- Lot traduction 4 (14/11/2026) : calques français relevés sur mes batteries anglaises, chacun
    // sous condition de la tournure anglaise d'origine ; l'équivalent idiomatique français est rendu.
    [`${S}(?:ça|cela|ca)\\s+semble\\s+familier${E}`, "ça me dit quelque chose", /\brings?\s+a\s+bell\b/i],
    [`${S}pour\\s+le\\s+meilleur${E}`, "un mal pour un bien", /blessing\s+in\s+disguise/i],
    [`${S}comme\\s+(?:un\\s+feu\\s+de\\s+forêt|une\\s+traînée\\s+de\\s+feu|un\\s+incendie(?:\\s+de\\s+forêt)?|un\\s+feu\\s+sauvage)${E}`, "comme une traînée de poudre", /like\s+wildfire/i],
    [`${S}papillons\\s+dans\\s+l['’]estomac${E}`, "papillons dans le ventre", /butterflies/i],
    [`${S}(arrivée?s?|venue?s?|rentrée?s?)\\s+((?:\\p{L}+|\\d+)\\s+(?:heures?|minutes?|jours?))\\s+de\\s+retard${E}`, "$1 avec $2 de retard", /\blate\b/i],
    [`${S}un\\s+coup\\s+de\\s+c(?:œ|oe)ur\\s+pour${E}`, "le béguin pour", /\bcrush\s+on\b/i],
    [`${S}(elle|il)\\s+est\\s+(vraiment\\s+|tellement\\s+|si\\s+|très\\s+|super\\s+)?chaude?${E}`, (m, who, adv) => `${who} est ${adv ?? ""}canon`, (src) => /\b(?:she|he)(?:['’]s|\s+is)\s+(?:so\s+|really\s+|super\s+|pretty\s+|very\s+)?hot\b/i.test(src) && !/fever|temperature|sweat|\bsun\b|weather|degrees|°|burn|forehead|thermometer|summer|tea|coffee|soup|oven|stove/i.test(src)],
    [`\\s+est\\s+en\\s+merde${E}`, ", c'est de la merde", /\bis\s+(?:total\s+|complete\s+|utter\s+|just\s+)?crap\b/i],
    [`${S}une\\s+autre\\s+bouffée${E}`, "une bouchée de plus", /another\s+bite/i],
    [`${S}la\\s+hachette${E}`, "la hache de guerre", /\bhatchet\b/i],
    [`${S}l['’]a\\s+appelée?\\s+ex${E}`, "a appelé son ex", /called\s+(?:her|his)\s+ex\b/i],
    [`${S}(me\\s+suis|t['’]es|s['’]est|se\\s+sont|nous\\s+sommes|vous\\s+êtes)\\s+réveillé(e?s?)\\s+du\\s+mauvais\\s+côté\\s+du\\s+lit${E}`, "$1 levé$2 du pied gauche", /wrong\s+side\s+of\s+(?:the\s+)?bed/i],
    [`${S}(je|tu|il|elle|on|nous|vous|ils|elles)\\s+(?:suis|es|est|sommes|êtes|sont)\\s+sorti(e?s?)\\s+du\\s+lit\\s+du\\s+mauvais\\s+côté${E}`, (m, who, e) => `${who} ${bySubject(who, ["me suis", "t'es", "s'est", "nous sommes", "vous êtes", "se sont"])} levé${e} du pied gauche`, /out\s+of\s+bed\s+on\s+the\s+wrong\s+side|wrong\s+side\s+of\s+(?:the\s+)?bed/i],
    [`${S}les\\s+bonbons${E}`, "les sucreries", /sweet\s+tooth/i],
    [`${S}la\\s+pointe\\s+de\\s+l['’]iceberg${E}`, "la partie émergée de l'iceberg", /tip\s+of\s+the\s+iceberg/i],
    [`${S}(fait|font)\\s+joindre\\s+les\\s+deux\\s+bouts${E}`, (m, v) => `${/^font$/i.test(v) ? "joignent" : "joint"} les deux bouts`, /ends\s+meet/i],
    [`${S}(je\\s+)?réussiss(ait|ais|aient)\\s+avec\\s+brio${E}`, (m, je, t) => (je ? "j'ai réussi haut la main" : `${({ ait: "a", ais: "as", aient: "ont" })[t.toLowerCase()]} réussi haut la main`), /flying\s+colou?rs/i],
    [`${S}(a|as|avez)\\s+pris\\s+les\\s+mots\\s+(?:droit\\s+|directement\\s+|tout\\s+droit\\s+)?(?:hors\\s+)?de\\s+ma\\s+bouche${E}`, "m'$1 ôté les mots de la bouche", /words\s+(?:right\s+)?out\s+of\s+my\s+mouth/i],
    [`${S}(me|se|te|nous|vous)\\s+tire(s|nt|z)?\\s+les\\s+cheveux${E}`, (m, who, end) => `${({ me: "m'", te: "t'", se: "s'" })[who.toLowerCase()] ?? `${who} `}arrache${end ?? ""} les cheveux`, /hair\s+out/i],
    [`${S}sur\\s+des\\s+(?:œ|oe)ufs\\s+autour\\s+d(?:e\\s+|['’])`, "sur des œufs avec ", /eggshells/i],
    [`${S}(?:il|elle|ça|cela|ca)\\s+court\\s+dans\\s+(?:la|ma|sa|notre|leur)\\s+famille${E}`, "c'est de famille", /\bruns?\s+in\s+(?:the|my|his|her|our|their)\s+family/i],
    [`${S}ci-jointe?s?\\s+(?:est|sont)\\s+`, "veuillez trouver ci-joint ", /\battached\b/i],
    [`${S}merci\\s+de\\s+(me|nous)\\s+répondre${E}`, (m, who) => `merci de ${/^me$/i.test(who) ? "m'" : "nous "}avoir répondu`, /thank(?:s|\s+you)\s+for\s+(?:getting\s+back|replying|responding|answering)/i],
    [`${S}ce\\s+qui\\s+(?:fonctionne|marche)\\s+(?:le\\s+mieux\\s+)?pour\\s+(toi|vous)${E}`, (m, who) => `ce qui ${/^toi$/i.test(who) ? "te" : "vous"} convient`, /\bworks?\s+(?:best\s+)?for\s+you\b/i],
    [`${S}selon\\s+(notre|nos|votre|vos)\\s+`, "suite à $1 ", /\bas\s+per\s+(?:our|your)\b/i],
    [`${S}à\\s+(vous|toi)\\s+de\\s+faire(?=\\s*[.!]|\\s*$)`, "à $1 de décider", /\bup\s+to\s+you\b/i],
    [`${S}sentez-\\s?vous\\s+chez\\s+vous${E}`, "faites comme chez vous", /at\s+home/i],
    [`${S}sens-\\s?toi\\s+chez\\s+toi${E}`, "fais comme chez toi", /at\s+home/i],
    [`${S}(?:voilà|ici),\\s+(?:vous\\s+allez|tu\\s+vas)(?=\\s*[.!]|\\s*$)`, "voilà", /\bhere\s+you\s+go\b/i],
    [`${S}c['’]est\\s+(?:génial|super|bien|bon)\\s+pour\\s+(vous|toi)(?=\\s*[.!]|\\s*$)`, "tant mieux pour $1", /\bgood\s+for\s+you\b/i],
    [`${S}se\\s+ferme(nt)?\\s+à${E}`, "ferme$1 à", /\bcloses?\s+at\b/i],
    [`${S}perdu\\s+la\\s+trace\\s+du\\s+temps${E}`, "perdu la notion du temps", /track\s+of\s+(?:the\s+)?time/i],
    [`${S}une\\s+goutte\\s+dans\\s+le\\s+seau${E}`, "une goutte d'eau dans l'océan", /drop\s+in\s+the\s+(?:bucket|ocean)/i],
    [`${S}(?:le\\s+pouce\\s+vert|les\\s+pouces\\s+verts|les\\s+doigts\\s+verts)${E}`, "la main verte", /green\s+(?:thumb|fingers)/i],
    [`${S}(jeté|jette|jettes|jettent)\\s+une\\s+crise${E}`, (m, v) => `${({ jeté: "piqué", jette: "pique", jettes: "piques", jettent: "piquent" })[v.toLowerCase()]} une crise`, /\b(?:threw|throws?|throwing)\s+a\s+(?:fit|tantrum)\b/i],
    [`${S}(m['’]|t['’]|nous\\s+|vous\\s+)(a|as|ont|avez|ai|avait)\\s+(encore\\s+)?levée?s?${E}`, (m, who, aux, adv) => `${who}${aux} ${adv ?? ""}posé un lapin`, /\bstood\s+(?:me|you|us)\s+up\b/i],
    [`${S}l['’](a|as|ont|avez|ai|avait)\\s+(encore\\s+)?levée?${E}`, (m, aux, adv) => `lui ${aux} ${adv ?? ""}posé un lapin`, /\bstood\s+(?:him|her)\s+up\b/i],
    [`${S}frapp(e|es|ent|ons|ez|ait|é)\\s+(?:au|du|sur\\s+le|sur\\s+du|le|à)\\s+bois${E}`, "touch$1 du bois", /knock(?:s|ed|ing)?\s+on\s+wood|touch(?:es|ed|ing)?\s+wood/i],
    [`(?<=^|[.!?]\\s+)(Arrête|Arrêtez)\\s+de\\s+se\\s+`, (m, v) => `${v} de ${/z$/i.test(v) ? "vous" : "te"} `, /\bstop\s+\w+ing\b/i],
    [`${S}(tu\\s+t['’]es|vous\\s+vous\\s+êtes)\\s+fait\\s+clouer${E}`, (m, who) => (/^tu/i.test(who) ? "tu as assuré" : "vous avez assuré"), /\bnailed\s+it\b/i],
    // Suite du lot 4 (deuxième série de batteries).
    [`${S}mort\\s+la\\s+poussière${E}`, "rendu l'âme", /\bbit\s+the\s+dust\b/i],
    [`${S}crié\\s+le\\s+loup${E}`, "crié au loup", /\bcr(?:y|ied|ying)\s+wolf\b/i],
    [`${S}un\\s+second\\s+vent${E}`, "un second souffle", /second\s+wind/i],
    [`${S}pli(er|e|ent|é|ons|ez)\\s+les\\s+règles${E}`, "contourn$1 les règles", /\bben[dt]\w*\s+the\s+rules\b/i],
    [`${S}entre\\s+un\\s+rocher\\s+et\\s+un\\s+endroit\\s+difficile${E}`, "entre le marteau et l'enclume", /rock\s+and\s+a\s+hard\s+place/i],
    [`${S}de\\s+la\\s+nourriture\\s+pour\\s+la\\s+pensée${E}`, "matière à réflexion", /food\s+for\s+thought/i],
    [`${S}sortir\\s+quelque\\s+chose\\s+de\\s+ma\\s+poitrine${E}`, "vider mon sac", /off\s+my\s+chest/i],
    [`${S}d['’]aller\\s+avec\\s+le\\s+flux${E}`, "de suivre le mouvement", /\bgo(?:ing|es)?\s+with\s+the\s+flow\b/i],
    [`${S}aller\\s+avec\\s+le\\s+flux${E}`, "suivre le mouvement", /\bgo(?:ing|es)?\s+with\s+the\s+flow\b/i],
    [`${S}a\\s+dû\\s+coûte${E}`, "a dû coûter"],
    [`${S}perd(s|ent)?\\s+(?:mon|son|ton|leur)\\s+contact${E}`, "perd$1 la main", /\blos(?:ing|e|es|t)\s+(?:my|his|her|your|their)\s+touch\b/i],
    [`${S}sur\\s+l['’]impulsion\\s+du\\s+moment${E}`, "sur un coup de tête", /spur\s+of\s+the\s+moment/i],
    [`${S}vu\\s+du\\s+rouge${E}`, "vu rouge", /\b(?:saw|see|seeing|sees)\s+red\b/i],
    [`${S}comme\\s+des\\s+gâteaux\\s+chauds${E}`, "comme des petits pains", /like\s+hot\s*cakes/i],
    [`${S}une\\s+langue\\s+tranchan\\p{L}*`, "une langue acérée", /sharp\s+tongue/i],
    [`${S}un\\s+(vrai\\s+)?parleur\\s+lisse${E}`, (m, vrai) => `un ${vrai ?? ""}beau parleur`, /smooth\s+talker/i],
    [`${S}le\\s+garçon\\s+d['’]une\\s+maman${E}`, "un fils à maman", /mama['’]s\s+boy|mummy['’]s\s+boy|momma['’]s\s+boy/i],
    [`${S}une\\s+fille\\s+de\\s+papa${E}`, "une fille à papa", /daddy['’]s\s+girl/i],
    [`${S}(?:ma|mon|sa|son)\\s+partenaire\\s+dans\\s+le\\s+crime${E}`, (m) => `${m.split(/\s+/)[0].replace(/a$/, "on")} complice`, /partner\s+in\s+crime/i],
    [`${S}(m['’]|t['’]|nous\\s+|vous\\s+|lui\\s+|leur\\s+)(a|as|ont|avez|ai)\\s+fait\\s+le\\s+tour\\s+(du|de\\s+la|de\\s+l['’]|des)\\s*`, (m, who, aux, de) => `${who}${aux} fait visiter ${({ du: "le ", "de la": "la ", des: "les " })[norm(de)] ?? "l'"}`, /\bshow(?:ed|ing|s)?\s+\w+\s+around\b/i],
    [`${S}se\\s+démarrai(t|ent)\\s+d`, "se démarquai$1 d", /\bst(?:ood|ands?|anding)\s+out\b/i],
    [`^(\\s*)Ralentissement,`, "$1Ralentis,", /^\s*slow\s+down\b/i],
    [`${S}je\\s+vais\\s+me\\s+rapporter\\s+à\\s+(toi|vous)${E}`, (m, who) => `je ${/^toi$/i.test(who) ? "te" : "vous"} revaudrai ça`, /make\s+it\s+up\s+to\s+you/i],
    [`^(\\s*)Perdu,`, "$1Dégage,", /^\s*piss\s+off\b/i],
    [`(?<![\\p{L}\\p{N}_-])(étais|était|étions|étaient)\\s+brisé(e?s?)${E}`, "$1 fauché$2", /\b(?:was|were)\s+(?:flat\s+|totally\s+|completely\s+)?broke\b(?!\s+(?:the|a|an|my|his|her|down|up|into|out|it|in)\b)/i],
    [`${S}ne\\s+(fais|faites)\\s+pas\\s+de\\s+bruit${E}`, "n'en $1 pas toute une histoire", /\bdon['’]t\s+make\s+a\s+fuss\b/i],
    // Fautes du modèle, quelle que soit la phrase (« le amour », « un viein ami », « très ivré »).
    [`${S}le\\s+amour${E}`, "l'amour"],
    [`${S}un\\s+vi(?:ein|eir|eillard|eux)\\s+ami${E}`, "un vieil ami"],
    [`${S}ivré(e?)(s?)${E}`, "ivre$2"],
    // --- Lot traduction 3 (14/11/2026) : sorties françaises récurrentes, d'après la phrase anglaise.
    [`(?<![\\p{L}\\p{N}_-])(ajout\\p{L}*)\\s+(?:de\\s+l['’])?insulte\\s+à\\s+la\\s+blessure${E}`, "$1 l'insulte à l'injure", /insult\s+to\s+injury/i],
    [`${S}mise\\s+à\\s+pied${E}`, "licenciement", /\blay-?offs?\b|\blaid\s+off\b/i],
    [`atterr{2,}ai${E}`, "atterrirai"],
    [`${S}(avoir\\s+été|être|étant|été)\\s+((?:trop\\s+)?(?:souvent\\s+|toujours\\s+)?)tardifs?${E}`, "$1 $2en retard", /\blate\b/i],
    [`${S}(une|la|cette|ma|sa|votre|notre)\\s+preuve\\s+d['’]adresse${E}`, (m, d) => `${({ une: "un", la: "le", cette: "ce", ma: "mon", sa: "son", votre: "votre", notre: "notre" })[d.toLowerCase()]} justificatif de domicile`, /proof\s+of\s+(?:address|residence)/i],
    [`${S}preuve\\s+d['’]adresse${E}`, "justificatif de domicile", /proof\s+of\s+(?:address|residence)/i],
    [`${S}je\\s+couvre\\s+(ses|leurs)\\s+quarts(?:\\s+de\\s+travail)?${E}`, (m, p) => (p.toLowerCase() === "ses" ? "je le remplace" : "je les remplace"), /cover(?:ing|s|ed)?\s+(?:his|her|their)\s+shifts?/i],
    [`${S}moyenne\\s+de\\s+l['’]industrie${E}`, "moyenne du secteur", /industry\s+average|average\s+of\s+the\s+industry/i],
    [`${S}mon\\s+nouveau\\s+patron${E}`, "ma nouvelle patronne", /\b(?:boss|manager)\b[^.]*\b(?:woman|she|her|female|lady)\b/i],
    [`${S}(mon|notre|votre|son)\\s+patron${E}`, (m, d) => `${({ mon: "ma", notre: "notre", votre: "votre", son: "sa" })[d.toLowerCase()]} patronne`, /\b(?:boss|manager)\b[^.]*\b(?:woman|she|her|female|lady)\b/i],
    [`${S}(coupé|coupe|couper|coupent|coupait|coupaient)\\s+en\\s+ligne${E}`, (m, v) => `${({ coupé: "doublé", coupe: "double", couper: "doubler", coupent: "doublent", coupait: "doublait", coupaient: "doublaient" })[v.toLowerCase()]} dans la file`, /cut(?:s|ting)?\s+in\s+(?:the\s+)?line/i],
    [`${S}(?:partons|allons-y|on\\s+y\\s+va)${E}`, "on se tire", /\blet['’]s\s+(?:bounce|bail|scram)\b/i],
    [`${S}corny${E}`, "ringard", /\bcheesy\b/i],
    [`${S}me\\s+mec(?=\\s*[,!])`, "mec", /\bdude\b/i],
    // --- Campagne du 06/11/2026 : idiomes, faux amis et vocabulaire, d'après la phrase anglaise.
    [`${S}(attention|faites\\s+attention|fais\\s+attention|soyez\\s+prudente?s?|sois\\s+prudente?)\\s+(?:au\\s+pas|à\\s+l['’]étape|avec\\s+l['’]étape|au\\s+palier|à\\s+l['’]échelon)${E}`, (m, what) => `${/^soyez/i.test(what) ? "faites attention" : /^sois/i.test(what) ? "fais attention" : what} à la marche`, /\b(?:mind|watch)\s+(?:the|your)\s+step\b/i],
    [`${S}je\\s+me\\s+fiche\\s+de\\s+(?:l['’]endroit|savoir)\\s+où${E}`, "je m'en fiche, peu importe où", /\bidc\b|\bI\s+don['’]t\s+care\s+where\b/i],
    [`${S}(révél\\p{L}*|révèl\\p{L}*)\\s+(?:le|un|ce)\\s+secret(\\s+(?:du|de\\s+la|des|de\\s+l['’]))?`, (m, verb, about) => `${({ révélé: "vendu", révéler: "vendre", révèle: "vend", révèles: "vends", révélez: "vendez", révèlent: "vendent", révélant: "vendant", révélera: "vendra" })[verb.toLowerCase()] ?? "vendu"} la mèche${about ? ` à propos${about}` : ""}`, /\bcat\s+out\s+of\s+the\s+bag\b|\bspill(?:ed|s|ing)?\s+the\s+beans\b/i],
    [`${S}(si|aussi|tellement|vraiment)\\s+(?:abruti|abrutie|idiot|idiote|crétin|crétine|imbécile)${E}`, "$1 con", /\b(?:dick|prick|asshole|arsehole|douche(?:bag)?)\b/i],
    [`${S}(un|espèce\\s+d['’]|quel|sale|ce|cet|petit)\\s*(?:abruti|idiot|crétin|imbécile)${E}`, (m, det) => `${/^espèce/i.test(det) ? "espèce de" : /^cet$/i.test(det) ? "ce" : det} connard`, /\b(?:dick|prick|asshole|arsehole|douche(?:bag)?)\b/i],
    [`${S}(tu\\s+te\\s+moques|vous\\s+vous\\s+moquez)\\s+de\\s+moi${E}`, (m, who) => (/^tu/i.test(who) ? "tu te fous de moi" : "vous vous foutez de moi"), /\bshitting\s+me\b|\bfucking\s+(?:with|kidding)\s+me\b/i],
    [`${S}(va-t['’]en|va\\s+t['’]en|pars|perds-toi|fiche\\s+le\\s+camp|allez-vous-en|partez|perdez-vous|fichez\\s+le\\s+camp)${E}`, (m) => (/(?:allez|partez|perdez|fichez)/i.test(m) ? "dégagez" : "dégage"), /\b(?:get\s+lost|take\s+a\s+hike|fuck\s+off|piss\s+off|bugger\s+off|sod\s+off|get\s+out\s+of\s+here)\b/i],
    [`^\\s*[^,.!?\\n]{1,30}(?=\\s*[,.!])`, "Tant pis", /^\s*screw\s+it\s*[,.!]/i],
    [`${S}(?:complètement\\s+)?échoué\\s+(à|au|aux)\\s+`, (m, prep) => `${/complètement/i.test(m) ? "complètement " : ""}raté ${({ à: "", au: "le ", aux: "les " })[prep.toLowerCase()]}`, /\b(?:bombed|bomb|bombing|flunked|flunk|blew)\s+(?:the|my|his|her|your|our|their|that)\b/i],
    [`${S}quel\\s+petit\\s+monde${E}`, "que le monde est petit", /small\s+world/i],
    [`${S}(?:un\\s+)?mauvais\\s+défaut${E}`, "un vilain défaut", /curiosity\s+killed/i],
    [`${S}les\\s+actions\\s+comptent\\s+plus\\s+que\\s+les\\s+mots${E}`, "les actes comptent plus que les paroles", /actions\s+speak/i],
    [`${S}(?:un|le)\\s+chat\\s+endormi${E}`, "le chat qui dort", /sleeping\s+dogs/i],
    [`${S}(ton|mon|son|votre|notre|leur|un|l['’]|le|ce|cet|du|au)\\s*étuis?\\s+à\\s+crayons?${E}`, (m, det) => `${FEM_DET[det.toLowerCase()] ?? det} trousse`, /pencil\s+cases?/i],
    [`${S}(du|le|de|ce)\\s+changement${E}`, (m, det) => `${({ du: "de la", le: "la", de: "de", ce: "cette" })[det.toLowerCase()]} monnaie`, /\bchange\s+for\b|\b(?:small|loose|spare|exact)\s+change\b|\bkeep\s+the\s+change\b/i],
    [`${SJ}(ai|as|a|avons|avez|ont|avait|avais)\\s+passé\\s+(mon|ton|son|notre|votre|leur)\\s+test\\s+de\\s+conduite${E}`, "$1 eu $2 permis", PASSED_TEST],
    [`${SJ}(ai|as|a|avons|avez|ont|avait|avais)\\s+passé\\s+(mon|ton|son|notre|votre|leur|mes|tes|ses|l['’]|le|la|les|ce|cet|cette)\\s*(test|examen|permis|bac|partiel|contrôle|oral|concours|épreuve|entretien|audition)`, (m, aux, det, what) => `${aux} réussi ${/['’]$/.test(det) ? det : `${det} `}${what}`, PASSED_TEST],
    [`${S}bouillit${E}`, "bout"],
    [`${S}bouillissent${E}`, "bouillent"],
    [`${S}(?:à|sur)\\s+la\\s+mer${E}`, "au bord de la mer", /\bby\s+the\s+sea(?:side)?\b|\bon\s+the\s+(?:coast|seaside)\b|\bat\s+the\s+seaside\b/i],
    [`${S}(fermé|fermée|fermer|ferme|fermes|fermez)\\s+(la|ta|votre|ma|sa|leur|notre)\\s+porte(?!\\s+à\\s+clé)${E}`, "$1 $2 porte à clé", /\block(?:ed|s|ing)?\s+(?:the|your|my|his|her|our|their)\s+(?:front\s+|back\s+)?door\b/i],
    [`${S}(brisé|brisée|brisés|brisées)${E}`, (m) => m.replace(/^bris/i, "cass"), (src) => /\b(?:is|are|was|were|['’]s|['’]re|got|been)\s+(?:\w+\s+)?broken\b/i.test(src) && /\b(?:environment|staging|build|server|site|website|app|link|pipeline|tests?|production|prod|deploy\w*|feature|code|script|page|API|endpoint|CI|database|login|checkout)\b/i.test(src)],
    [`${S}(le|un|ce|du|au|votre|ton|mon|son)\\s+drapeau${E}`, (m, det) => ({ le: "l'option", un: "une option", ce: "cette option", du: "de l'option", au: "à l'option", votre: "votre option", ton: "ton option", mon: "mon option", son: "son option" })[det.toLowerCase()], /--[a-z]|`[^`]*-/i],
    [`${S}(les|des|ces|vos|tes|mes|ses)\\s+drapeaux${E}`, "$1 options", /--[a-z]|`[^`]*-/i],
    [`${S}examen\\s+annuel${E}`, "entretien annuel", /\b(?:annual|yearly|performance)\s+(?:review|appraisal|evaluation)\b/i],
    [`${S}(j['’]ai|nous\\s+avons|il\\s+a|elle\\s+a|on\\s+a)\\s+voyagé\\s+pour\\s+(?:le\\s+travail|affaires|mon\\s+travail|le\\s+boulot)${E}`, (m, who) => `${({ "j'ai": "j'étais", "j’ai": "j'étais", "nous avons": "nous étions", "il a": "il était", "elle a": "elle était", "on a": "on était" })[who.toLowerCase().replace(/\s+/g, " ")]} en déplacement professionnel`, /travel(?:l)?ing\s+for\s+(?:work|business)/i],
    [`${S}(votre|ton|le|son|mon|leur|un|du)\\s+NIP${E}`, "$1 code PIN", /\bPIN\b/],
    [`${S}guichet\\s+automatique(?:\\s+bancaire)?${E}`, "distributeur automatique", /\bATMs?\b/],
    [`${S}(fixer|fixez|fixe|serrer|serrez|serre)\\s+(?=(?:votre|ta|vos|tes|leur|leurs)\\s+ceintures?)`, (m, verb) => `${({ fixer: "attacher", fixez: "attachez", fixe: "attache", serrer: "attacher", serrez: "attachez", serre: "attache" })[verb.toLowerCase()]} `, /\b(?:fasten|buckle)\b/i],
    [`${S}(tu\\s+as|vous\\s+avez|il\\s+a|elle\\s+a|on\\s+a|j['’]ai|nous\\s+avons|ils\\s+ont|elles\\s+ont)\\s+juste\\s+(dit|fait|vu|écrit|reçu|envoyé|appelé|parlé|demandé|répondu|mangé|acheté|entendu|lu|pris|mis|compris|perdu|fini|trouvé|raté|oublié|gagné|reçu)${E}`, (m, who, participle) => {
        const p = participle.toLowerCase();
        const infinitive = FR_INFINITIVE[p] ?? p.replace(/é$/, "er");
        return `${VENIR_DE[who.toLowerCase().replace(/\s+/g, " ")]} ${/^[aeéèêiouyh]/i.test(infinitive) ? "d'" : "de "}${infinitive}`;
    }, /\b(?:did|have|has)\s+(?:you|he|she|they|I|we)\s+just\b|\bjust\s+(?:said|told|did|saw)\b/i],
    [`${S}(tu\\p{L}*)\\s+deux\\s+oiseaux\\s+(?:avec|d['’])\\s*une\\s+(?:seule\\s+)?pierre${E}`, (m, verb) => `${({ tue: "fais", tues: "fais", tuez: "faites", tuer: "faire", tué: "fait", tuons: "faisons", tuent: "font", tuant: "faisant", tuera: "fera", tuerai: "ferai" })[verb.toLowerCase()] ?? "faire"} d'une pierre deux coups`, /two\s+birds\s+with\s+one\s+stone/i],
    [`${S}(?:il\\s+)?vaut\\s+mieux\\s+être\\s+(?:prudente?s?|en\\s+sécurité|sûre?)(?:\\s+que\\s+(?:désolée?|navrée?))?${E}`, "mieux vaut prévenir que guérir", /better\s+safe\s+than\s+sorry/i],
    [`${S}mieux\\s+vaut\\s+être\\s+(?:prudente?s?|en\\s+sécurité|sûre?)(?:\\s+que\\s+(?:désolée?|navrée?))?${E}`, "mieux vaut prévenir que guérir", /better\s+safe\s+than\s+sorry/i],
    [`${S}sans\\s+(?:une\\s+)?note${E}`, "sans mot d'excuse", /\babsen(?:t|ce)\b|\bmissed\s+school\b/i],
    [`${S}(c['’]est|tu\\s+es|il\\s+est|elle\\s+est|vous\\s+êtes)\\s+(un|une)\\s+tel(?:le)?\\s+`, "$1 vraiment $2 "],
    [`${S}(volé|vole|voler|volent|volait)\\s+(?:les\\s+projecteurs|le\\s+spectacle|le\\s+tonnerre|le\\s+show)${E}`, "$1 la vedette", /\bthunder\b|\bstole\s+the\s+show\b|\bsteal\w*\s+the\s+show\b/i],
    [`${S}(enterr\\p{L}*)\\s+la\\s+hachette${E}`, "$1 la hache de guerre", /bury\w*\s+the\s+hatchet/i],
    [`${S}(?:la\\s+|une\\s+)?réclamation\\s+(?:de|des)\\s+bagages${E}`, (m) => (/^une/i.test(m) ? "un retrait des bagages" : /^la/i.test(m) ? "le retrait des bagages" : "retrait des bagages"), /baggage\s+claim/i],
    [`${S}(?:le|ce|votre|ton)\\s+bordereau\\s+(?:de\\s+)?permission${E}`, "l'autorisation parentale", /permission\s+slip/i],
    [`${S}(?:une|la)\\s+conférence\\s+parents?-(?:enseignants?|professeurs?)${E}`, "une réunion parents-professeurs", /parent-teacher/i],
    [`${S}(?:pliez|plie|plier)\\s+(?:dans\\s+)?(les|le|la|l['’])\\s*`, (m, det) => `incorporez délicatement ${/['’]$/.test(det) ? det : `${det} `}`, /\bfold\b/i],
    [`${S}(?:sur|en)\\s+appel${E}`, "d'astreinte", /\bon[-\s]call\b/i],
    [`${S}(j['’]ai|tu\\s+as|il\\s+a|elle\\s+a|on\\s+a|nous\\s+avons|vous\\s+avez|ils\\s+ont|elles\\s+ont)\\s+réalisé(?=\\s+(?:que|qu['’]|à\\s+quel\\s+point|combien)${E})`, (m, who) => ({ "j'ai": "je me suis rendu compte", "j’ai": "je me suis rendu compte", "tu as": "tu t'es rendu compte", "il a": "il s'est rendu compte", "elle a": "elle s'est rendu compte", "on a": "on s'est rendu compte", "nous avons": "nous nous sommes rendu compte", "vous avez": "vous vous êtes rendu compte", "ils ont": "ils se sont rendu compte", "elles ont": "elles se sont rendu compte" })[who.toLowerCase().replace(/\s+/g, " ")], /\brealiz(?:e|ed|es|ing)\b|\brealis(?:e|ed|es|ing)\b/i],
    [`${S}(une|la|quelle|cette)\\s+déception${E}`, (m, det) => `${det} tromperie`, (src) => /\bdeception\b/i.test(src) && !/disappoint/i.test(src)],
    [`${S}(la|une|cette)\\s+conférence${E}`, (m, det) => `${({ la: "le", une: "un", cette: "ce" })[det.toLowerCase()]} cours`, (src) => /\blectures?\b/i.test(src) && /\b(?:college|university|professor|class|student|campus|semester|course|uni|biology|math|history|physics|chemistry|law|economics)\b/i.test(src)],
    [`${S}mauviète${E}`, "mauviette"],
    [`${S}je\\s+(?=[aeéèêiouâîôûœ]\\p{L})`, "j'"],
    [`${S}(?:aussi\\s+)?têtue?s?\\s+(?:qu['’]un\\s+mulet|qu['’]une\\s+mule|comme\\s+un\\s+mulet)${E}`, (m) => `${/têtues?/i.test(m) ? "têtue" : "têtu"} comme une mule`],
    [`${S}(boi\\p{L}*)\\s+comme\\s+un\\s+poisson${E}`, "$1 comme un trou", /drink\w*\s+like\s+a\s+fish/i],
    [`${S}un\\s+loup\\s+en\\s+(?:tenue|vêtements|habits)\\s+de\\s+(?:mouton|brebis)${E}`, "un loup déguisé en agneau"],
    [`${S}les\\s+poils\\s+en\\s+quatre${E}`, "les cheveux en quatre", /split\w*\s+hairs/i],
    [`${S}(donné|donne|donnent|donner)\\s+un\\s+regard\\s+(noir|sale|mauvais)${E}`, (m, verb) => `${({ donné: "lancé", donne: "lance", donnent: "lancent", donner: "lancer" })[verb.toLowerCase()]} un regard noir`],
    [`${S}(ne\\s+)?(pleure|pleurez|crie|criez)\\s+(pas\\s+)?(?:de\\s+|au\\s+)?loup${E}`, (m, ne, verb, not) => `${ne ?? ""}${/ez$/i.test(verb) ? "criez" : "crie"} ${not ?? ""}au loup`.replace(/\s+/g, " "), /\bcry\w*\s+wolf\b/i],
    // « I used to play » : imparfait (le modèle met le passé composé, ou un imparfait fautif).
    [`${S}(j['’]ai|tu\\s+as|il\\s+a|elle\\s+a|on\\s+a|nous\\s+avons|vous\\s+avez|ils\\s+ont|elles\\s+ont)\\s+(\\p{L}+é|fait|vu|pris|bu|eu|lu|dit|mis|vécu|couru|dormi|écrit|été)(?=\\s)`, (m, who, participle) => {
        const subject = who.toLowerCase().replace(/\s+/g, " ").replace(/^j['’]ai$/, "je").split(" ")[0];
        const irregular = { fait: "fais", vu: "voy", pris: "pren", bu: "buv", eu: "av", lu: "lis", dit: "dis", mis: "mett", vécu: "viv", couru: "cour", dormi: "dorm", écrit: "écriv", été: "ét" };
        const p = participle.toLowerCase();
        const stem = irregular[p] ?? p.replace(/é$/, "").replace(/(?<=g)$/, "e").replace(/c$/, "ç");
        const ending = bySubject(subject, ["ais", "ais", "ait", "ions", "iez", "aient"]);
        const fixedStem = /(?:ge|ç)$/.test(stem) && /^i/.test(ending) ? stem.replace(/e$/, "").replace(/ç$/, "c") : stem;
        const form = `${fixedStem}${ending}`;
        return `${subject === "je" ? (/^[aeéèêiouyh]/i.test(form) ? "j'" : "je ") : `${subject} `}${form}`;
    }, /\bused\s+to\s+[a-z]+/i],
    [`${S}(je|tu|il|elle|on|nous|vous|ils|elles)\\s+(?:jour|jonv|jouar)(ais|ait|ions|iez|aient)${E}`, "$1 jou$2"],
    [`${S}(elle|il|j['’]ai|tu\\s+as|on)\\s*(?:a\\s+)?(?:eu\\s+)?coupé\\s+(?:ses|mes|tes|leurs)\\s+cheveux${E}`, (m, who) => ({ elle: "elle s'est fait couper les cheveux", il: "il s'est fait couper les cheveux", "j'ai": "je me suis fait couper les cheveux", "j’ai": "je me suis fait couper les cheveux", "tu as": "tu t'es fait couper les cheveux", on: "on s'est fait couper les cheveux" })[who.toLowerCase().replace(/\s+/g, " ")], /\b(?:got|had|get|getting)\s+(?:her|his|my|your|their|our)\s+hair\s+(?:cut|done)\b/i],
    [`${S}(elle|il)\\s+a\\s+eu\\s+ses\\s+cheveux\\s+coupés${E}`, "$1 s'est fait couper les cheveux", /hair\s+cut/i],
    [`${S}(un|une)\\s+killjoys?${E}`, "un rabat-joie"],
    [`${S}compensation\\s+pour\\s+licenciement${E}`, "indemnité de licenciement"],
    [`^(\\s*)(?:vous|tu)\\s*,?\\s+(enfoiré|connard|salaud|crétin|idiot|abruti|imbécile|ordure|traître)(?=\\s*[!.,])`, (m, space, word) => `${space}Espèce ${/^[aeéèêiouyh]/i.test(word) ? "d'" : "de "}${word}`, /^\s*you\s+[\p{L}-]+\s*[!.,]/iu],
    [`${S}(inculpé|inculpée|inculpés)(?=\\s+(?:deux|trois|deux\\s+fois|à\\s+tort|plusieurs))`, "facturé", /\bcharged?\b[^.]*\b(?:twice|two\s+times|card|account|fee|bill|order)\b/i],
    [`${S}à\\s+(\\d{1,2})\\s+(heures?|h)(?:\\s+(\\d\\d))?(?!\\s*(?:pile|précises?|exactement))`, (m, h, unit, mm) => `à ${h} ${unit}${mm ? ` ${mm}` : ""} pile`, /\bon\s+the\s+dot\b|\b\d{1,2}(?::\d\d)?\s*(?:o['’]clock\s+)?sharp\b/i],
    [`${S}(?:rassemblez-vous|rassemble-toi|reprenez-vous|reprends-toi|mettez-vous\\s+ensemble|mets-toi\\s+ensemble)${E}`, (m) => (/(?:ez|vous)/i.test(m) ? "ressaisissez-vous" : "ressaisis-toi"), /\bpull\s+(?:yourself|yourselves)\s+together\b/i],
    [`${S}case\\s+à\\s+carré${E}`, "case départ"],
    [`${S}c['’]est\\s+de\\s+retour\\s+(?:à\\s+la\\s+case\\s+départ|au\\s+point\\s+de\\s+départ)${E}`, "c'est le retour à la case départ"],
    [`${S}(blâmer|blâme|blâmes|blâment|blâmez|blâmé)\\s+les\\s+autres${E}`, (m, verb) => `${({ blâmer: "rejeter", blâme: "rejette", blâmes: "rejettes", blâment: "rejettent", blâmez: "rejetez", blâmé: "rejeté" })[verb.toLowerCase()]} la faute sur les autres`, /\bpass\w*\s+the\s+buck\b/i],
    [`${S}bons?\\s+pour\\s+rien${E}`, (m) => (/^bons/i.test(m) ? "bons à rien" : "bon à rien")],
    [`${S}n['’](essaie|essaye|essayez)\\s+pas\\s+d['’]être\\s+(?:intelligente?|malin|maligne)${E}`, (m, verb) => (/ez$/i.test(verb) ? "ne faites pas le malin" : "ne fais pas le malin"), /smart-?ass|wise-?ass|smart\s+aleck|wise\s+guy/i],
    [`${S}(?:c['’]est|tout\\s+est)\\s+(?:du\\s+)?(?:chinois|grec)\\s+pour\\s+moi${E}`, "c'est du chinois pour moi", /Greek\s+to\s+me/i],
    [`${S}je\\s+ne\\s+peux\\s+pas\\s+attendre\\s+(de|d['’])`, "j'ai hâte $1", /can['’]t\s+wait\s+to\b/i],
    [`${S}parlons-en${E}`, "faisons le point", /\btouch\s+base\b/i],
    [`${S}(tu\\s+es|vous\\s+êtes|il\\s+est|elle\\s+est|t['’]es)\\s+(?:tellement\\s+|si\\s+)?plein(?:e?s?)\\s+de\\s+(?:merde|conneries|bêtises)${E}`, (m, who) => `${({ "tu es": "tu racontes", "t'es": "tu racontes", "t’es": "tu racontes", "vous êtes": "vous racontez", "il est": "il raconte", "elle est": "elle raconte" })[who.toLowerCase().replace(/\s+/g, " ")]} n'importe quoi`, /\bfull\s+of\s+(?:shit|crap|it|bull)/i],
    [`${S}(un|une)\\s+(connard|connasse|cochon|crétin|crétine|idiot|idiote|abruti|abrutie|arnaque|nul|nulle|loser|raté|ratée|imbécile|salaud|gâchis|désastre)\\s+total(?:e)?${E}`, (m, det, noun) => `${det} ${/^une$/i.test(det) ? "vraie" : "vrai"} ${noun}`],
    [`^(\\s*)C['’]est\\s+(?=\\d{1,2}\\s?h(?:\\s?\\d\\d)?(?:\\s*[.!?]|\\s*$))`, "$1Il est ", /^\s*it['’]s\s+(?:\d|ten|five|twenty|a\s+quarter|half|noon|midnight)/i],
    [`${S}à\\s+(midi|minuit)(?!\\s+(?:pile|précis|exactement))${E}`, "à $1 pile", /\b(?:noon|midnight)\s+sharp\b|\bsharp\s+at\s+(?:noon|midnight)\b|\b(?:noon|midnight)\s+on\s+the\s+dot\b/i],
    [`${S}(mélange|mélanges|mélangez|mélanger|mélangé|mélangeant|remuez|remue|remuer)(\\s+pas)?\\s+le\\s+couteau${E}`, (m, verb, not) => `${({ mélange: "remue", mélanges: "remues", mélangez: "remuez", mélanger: "remuer", mélangé: "remué", mélangeant: "remuant" })[verb.toLowerCase()] ?? verb}${not ?? ""} le couteau`, /\bsalt\s+in(?:to)?\s+(?:the|my|his|her|your|an\s+open)\s+wound/i],
    [`${S}(?:une|la)\\s+note\\s+de\\s+crédit(?:\\s+pour\\s+(?:la\\s+boutique|le\\s+magasin))?${E}`, "un avoir", /\bstore\s+credit\b/i],
    [`${S}(?:un\\s+)?siège\\s+(?:d['’]allée|côté\\s+allée|de\\s+couloir)${E}`, (m) => (/^un/i.test(m) ? "une place côté couloir" : "place côté couloir"), /\baisle\s+seat/i],
    [`${S}(?:un\\s+)?siège\\s+(?:de\\s+fenêtre|côté\\s+fenêtre|près\\s+de\\s+la\\s+fenêtre)${E}`, (m) => (/^un/i.test(m) ? "une place côté hublot" : "place côté hublot"), /\bwindow\s+seat/i],
    [`${S}(?:votre|ta|la)\\s+table\\s+(?:de\\s+plateau|à\\s+plateau|plateau)${E}`, (m) => `${m.split(/\s+/)[0]} tablette`, /\btray\s+tables?\b/i],
    [`${S}(?:faites-vous|fais-toi|mettez-vous|mets-toi|sentez-vous|sens-toi)\\s+(?:à\\s+la\\s+maison|chez\\s+vous|chez\\s+toi|à\\s+l['’]aise|comme\\s+(?:à\\s+la\\s+maison|chez\\s+vous|chez\\s+toi))${E}`, (m) => (/(?:vous|ez)/i.test(m) ? "faites comme chez vous" : "fais comme chez toi"), /\bmake\s+(?:yourself|yourselves)\s+at\s+home\b|\bfeel\s+at\s+home\b/i],
    [`${S}(demandé|demande|demandent|demander|demandez)\\s+(?=(?:un|une|le|la|les|des|qu['’]|que|son|sa|ses|leur|mon|ma|mes|à\\s+parler|à\\s+voir|des\\s+excuses)${E})`, (m, verb) => `${({ demandé: "exigé", demande: "exige", demandent: "exigent", demander: "exiger", demandez: "exigez" })[verb.toLowerCase()]} `, /\bdemand(?:ed|s|ing)?\s+(?:a|an|the|to|that|his|her|their|my|our|your|some|an?\s+apology|immediate)\b/i],
    [`${S}(ce\\s+n['’]est|ce\\s+n['’]était|c['’]est)\\s+pas\\s+(?:si\\s+|très\\s+)?sérieux${E}`, (m) => (/était/i.test(m) ? "ce n'était pas grave" : "ce n'est pas grave"), /\bbig\s+deal\b|\bnbd\b|\bbiggie\b/i],
    [`${S}(?:les|des)\\s+choses\\s+(?:douces|sucrées)${E}`, "les sucreries", /sweet\s+tooth|\bsweets\b/i],
    [`${S}la\\s+(?:dérouler|rouler|répandre)${E}`, "l'étaler", /\broll(?:ed|ing)?\s+(?:it|them|the\s+dough|the\s+pastry)\s+out\b|\broll\s+out\s+the\s+(?:dough|pastry)\b/i],
    [`${S}(?:dérouler|rouler|répandre)\\s+la\\s+pâte${E}`, "étaler la pâte", /\broll(?:ed|ing)?\s+(?:it|them|the\s+dough|the\s+pastry)\s+out\b|\broll\s+out\s+the\s+(?:dough|pastry)\b/i],
    [`(?<=${S}(?:veux|veut|voulons|voulez|veulent|voulais|voulait|envie\\s+de|vais|va|allons|vont)\\s+)(?:un\\s+peu\\s+)?ne\\s+pas\\s+aller\\s+(?:en\\s+classe|en\\s+cours|à\\s+l['’]école|au\\s+cours|à\\s+la\\s+fac)${E}`, "sécher les cours", /\b(?:skip|cut|ditch)\w*\s+(?:class|classes|school|lectures?)\b/i],
    [`(?:s['’]il\\s+vous\\s+plaît\\s*,?\\s+)?(?:attendez|patientez|tenez(?:\\s+bon)?|veuillez\\s+attendre|veuillez\\s+tenir(?:\\s+la\\s+ligne)?)(?=\\s*[.!]|\\s*$)`, "veuillez patienter, ne quittez pas", /\bplease\s+hold\b/i],
    [`${S}(est|sont|était)\\s+dans\\s+le\\s+rouge\\s+(?:par|de)\\s+`, "$1 à découvert de ", /\boverdrawn\b/i],
    [`${S}(êtes-vous|vous\\s+êtes)\\s+(satisfait|prêt|sûr|content|certain|ravi|intéressé|déçu|disponible|libre)(?![\\p{L}])`, (m, verb, adj) => `${verb} ${/(?:e|disponible|libre)$/i.test(adj) ? adj : `${adj}e`}`, /^\s*(?:Mrs|Ms|Miss)\.?\s+\p{Lu}[\p{L}'’-]*\s*,|^\s*(?:madam|ma['’]am)\s*,/iu],
    [`${S}(êtes-vous|vous\\s+êtes)\\s+(?:prête|prêt|prêts)(?=\\s*,?\\s*(?:les\\s+filles|mesdames|mes\\s+chéries)${E})`, "$1 prêtes", /\b(?:girls|ladies)\b/i],
    // Idiomes : le modèle a traduit la paraphrase, on remet l'expression française.
    [`${S}(pleut|pleuvait|pleuvra|a\\s+plu)\\s+(?:très\\s+fort|beaucoup|à\\s+torrents)${E}`, "$1 des cordes", /cats\s+and\s+dogs|pouring|bucketing/i],
    [`${S}(?:extrêmement|très|tellement|si)\\s+heureu(?:x|se)s?${E}`, "aux anges", /cloud\s+nine|over\s+the\s+moon/i],
    [`^\\s*[^\\n]{1,40}?(?=\\s*[!.]?\\s*$)`, "à tes souhaits", /^\s*bless\s+you\s*[!.]?\s*$/i],
    [`^\\s*[^\\n]{1,40}?(?=\\s*[!.]?\\s*$)`, "je touche du bois", /^\s*(?:knock|touch)\s+(?:on\s+)?wood\s*[!.]?\s*$/i],
    [`^\\s*[^\\n]{1,40}?(?=\\s*[!.]?\\s*$)`, "va te faire voir", /^\s*screw\s+you\s*[!.]?\s*$/i],
    [`^\\s*[^\\n]{1,40}?(?=\\s*[!.]?\\s*$)`, "carrément", /^\s*hell\s+(?:yeah|yes)\s*[!.]?\s*$/i],
    [`^\\s*[^\\n]{1,40}?(?=\\s*[!.]?\\s*$)`, "dégage", /^\s*(?:piss\s+off|get\s+lost)\s*[!.]?\s*$/i],
    [`^\\s*(?:vous\\s+êtes|tu\\s+es|t['’]es)\\s+(?:un\\s+|une\\s+)?(idiot|idiote|crétin|crétine|imbécile|abruti|abrutie|débile|con|conne)(?=\\s*!)`, "espèce d'$1", /^\s*you\s+(?:idiot|moron|fool|dumbass|jerk|imbecile|halfwit)\s*!/i],
    [`${S}trous?\\s+du\\s+cul${E}`, (m) => (/^trous/i.test(m) ? "connards" : "connard")],
    [`${S}quelle\\s+(?:bite|queue)${E}`, "quel connard"],
    // « bike » : un vélo, sauf si l'anglais parle de moto.
    [`${S}(la|une|ma|ta|sa|cette|votre|notre|leur)\\s+moto${E}`, (m, det) => `${({ la: "le", une: "un", ma: "mon", ta: "ton", sa: "son", cette: "ce", votre: "votre", notre: "notre", leur: "leur" })[det.toLowerCase()]} vélo`, (src) => /\bbikes?\b/i.test(src) && !/\b(?:motor\s*bikes?|motorcycles?|dirt\s*bikes?)\b/i.test(src)],
    [`${S}(les|des|mes|tes|ses|ces|vos|nos|leurs)\\s+motos${E}`, "$1 vélos", (src) => /\bbikes?\b/i.test(src) && !/\b(?:motor\s*bikes?|motorcycles?|dirt\s*bikes?)\b/i.test(src)],
    // Civilités anglaises restées dans le français.
    [`(?<![\\p{L}])Mr\\.?(?=\\s+\\p{Lu})`, "M."],
    [`(?<![\\p{L}])(?:Mrs|Ms)\\.?(?=\\s+\\p{Lu})`, "Mme"],
    [`(?<![\\p{L}])Miss(?=\\s+\\p{Lu})`, "Mlle"],
    [`(?<=^\\s*|[.!?]\\s+)(?:ce\\s+n['’]est\\s+rien|c['’]est\\s+rien)(?=\\s*[!.]|\\s*$)`, "de rien", /you['’]re\s+(?:very\s+|so\s+|most\s+)?welcome\s*[!.]?\s*$/i],
    [`${S}(avec|à|au|de)\\s+(?:l['’])?IT${E}`, (m, prep) => `${/^(avec|à|au)$/i.test(prep) ? "auprès du" : "du"} service informatique`, /\b(?:with|to|from|contact)\s+IT\b|\bIT\s+(?:department|support|team|desk)\b/],
    [`${S}(?:continue|ne\\s+cesse)\\s+de\\s+se\\s+bloquer${E}`, "plante sans arrêt", /crash/i],
    [`${S}(est|sont)\\s+(à\\s+nouveau\\s+|encore\\s+)?(?:coincée?s?|bloquée?s?)${E}`, (m, etre, again) => `${etre} ${again ?? ""}en bourrage papier`.replace(/\s+/g, " "), /\b(?:printer|copier|scanner)\b[^.!?]*\bjammed\b/i],
    [`${S}(?:reste|restez|soyez|sois)\\s+positi(?:f|ve|fs|ves)${E}`, (m) => (/ez$/i.test(m.split(/\s/)[0]) ? "gardez le moral" : "garde le moral"), /chin\s+up/i],
    [`${S}ne\\s+(?:te\\s+réjouis|vous\\s+réjouissez|fête|fêtez|célèbre|célébrez)\\s+pas\\s+trop\\s+(?:tôt|vite)${E}`, "il ne faut pas vendre la peau de l'ours avant de l'avoir tué", /count\s+your\s+chickens/i],
    [`${S}c['’]était\\s+(?:un\\s+appel\\s+(?:rapproché|serré|proche)|un\\s+appel\\s+de\\s+près)${E}`, "c'était moins une", /close\s+call/i],
    [`(?<=^\\s*|[.!?]\\s+)(?:parle|parlez|parlons)\\s+du\\s+diable${E}`, "quand on parle du loup", /speak\s+of\s+the\s+devil/i],
    [`${S}c['’]est\\s+un\\s+petit\\s+monde${E}`, "le monde est petit", /small\s+world/i],
    [`${S}pas\\s+(?:ma|ta|sa|notre|votre)\\s+tasse\\s+de\\s+thé${E}`, "pas mon truc", /cup\s+of\s+tea/i],
    [`${S}la\\s+personne\\s+qu['’](?:il|elle|ils|elles|je|j['’])\\s*(?:aime|aiment)\\s+le\\s+plus${E}`, "la prunelle de mes yeux", /apple\s+of\s+(?:my|his|her)\s+eye/i],
    [`${S}ne\\s+(?:te|vous)\\s+réjouis(?:sez)?\\s+pas\\s+trop\\s+(?:tôt|vite)${E}`, "il ne faut pas vendre la peau de l'ours avant de l'avoir tué", /count\s+your\s+chickens/i],
    [`${S}(?:garde|gardez)\\s+(?:le|ton|votre)\\s+moral(?:\\s+(?:en\\s+haut|élevé))?${E}`, (m) => (/gardez/i.test(m) ? "gardez le moral" : "garde le moral"), /chin\s+up|spirits\s+up/i],
    [`${S}(la|une|cette|la\\s+prochaine)\\s+rencontre${E}`, "$1 réunion", (src) => /\bmeetings?\b/i.test(src) && !/\b(?:nice|glad|pleased|happy)\s+to\s+meet\b|\bmet\b/i.test(src)],
    [`${S}(le|un|ce|du|au|mon|ton|votre|notre)\\s+pont${E}`, (m, det) => `${({ le: "la", un: "une", ce: "cette", du: "de la", au: "à la", mon: "ma", ton: "ta", votre: "votre", notre: "notre" })[det.toLowerCase()]} présentation`, (src) => /\bdeck\b/i.test(src) && /\b(?:slides?|call|present|meeting|pitch|review|send|share|client|investor)\w*/i.test(src)],
    [`${S}n['’]abandonne\\s+pas${E}`, "tiens bon", /hang\s+in\s+there/i],
    [`${S}n['’]abandonnez\\s+pas${E}`, "tenez bon", /hang\s+in\s+there/i],
    [`${S}(tu|vous|il|elle|on|je)\\s+(?:l['’])?(as|avez|a|ai)\\s+(complètement\\s+|totalement\\s+|vraiment\\s+|parfaitement\\s+)?(?:cloué|clouée|réussi)${E}`, (m, who, aux, adv) => `${who.toLowerCase() === "je" ? "j'" : `${who} `}${aux} ${adv ?? ""}assuré`.replace(/\s+/g, " "), /nailed\s+it/i],
    [`${S}meca${E}`, "mec", /\bdude\b/i],
    [`${S}ne\\s+te\\s+blâme\\s+pas${E}`, "ne t'en veux pas", /beat(?:ing)?\s+(?:yourself|yourselves)\s+up/i],
    [`${S}ne\\s+vous\\s+blâmez\\s+pas${E}`, "ne vous en voulez pas", /beat(?:ing)?\s+(?:yourself|yourselves)\s+up/i],
    [`${S}(?:très|vraiment|tellement|si)\\s+(?:ennuyeu(?:x|se)s?|agaçante?s?|pénibles?)${E}`, (m) => (/s$/i.test(m) && !/ennuyeux$/i.test(m) ? "pénibles" : "pénible"), /\bpain\b/i],
    [`${S}(${FR_DEVICE})\\s+(ne\\s+cesse\\s+(?:pas\\s+)?de\\s+geler|continue\\s+de\\s+geler|n['’]arrête\\s+pas\\s+de\\s+geler|gèle|a\\s+gelé|s['’]est\\s+gelée?)${E}`, (m, subject, verb) => `${subject} ${/cesse|continue|arrête/.test(verb) ? "se fige sans arrêt" : /a gelé|s.est/.test(verb) ? "s'est figé" : "se fige"}`],
    [`${S}(suis|es|est|sommes|êtes|sont)\\s+(?:complètement\\s+|totalement\\s+)?(?:brisée?s?|cassée?s?|ruinée?s?)${E}`, "$1 fauché", BROKE_SOURCE],
    [`${S}(je\\s+suis|je\\s+serai|nous\\s+sommes|on\\s+est)\\s+(?:à\\s+la|pour\\s+une|pour\\s+la|pour|à|dedans\\s+pour)\\s+(?=\\p{L})`, "$1 partant pour ", /\b(?:I['’]m|I\s+am|we['’]re)\s+(?:down|in|up)\s+for\b/i],
    [`${S}(?:pour\\s+)?(?:tout\\s+inconvénient|tous\\s+les\\s+inconvénients|les\\s+inconvénients|l['’]inconvénient|tout\\s+désagrément)(?:\\s+que\\s+cela\\s+(?:pourrait|peut|pourra|a\\s+pu)\\s+(?:vous\\s+)?(?:causer|occasionner|entraîner))?${E}`, (m) => `${/^pour/i.test(m) ? "pour " : ""}la gêne occasionnée`, /inconvenience/i],
    [`${S}(?:hors\\s+de\\s+(?:mes|ses|nos)\\s+fonctions|hors\\s+du\\s+bureau|loin\\s+du\\s+bureau)${E}`, "absent du bureau", /out\s+of\s+(?:the\s+)?office|away\s+from\s+the\s+office/i],
    // Vocabulaire selon le contexte de la phrase d'origine.
    [`${S}(le|les|un|des|ce|ces|mon|ton|son|votre|notre|leur|vos|nos)\\s+billets?${E}`, (m, det) => `${det} ${/s$/i.test(m) ? "tickets" : "ticket"}`, TICKET_SOURCE],
    [`${S}(un|des|deux|trois|au\\s+moins\\s+un|dont\\s+un|un\\s+seul)\\s+numéros?${E}`, (m, det) => `${det} ${/s$/i.test(m) ? "chiffres" : "chiffre"}`, (src) => /\b(?:password|passcode|PIN)\b/i.test(src) && /\bnumbers?\b/i.test(src)],
    [`${S}(sauvé|sauvés|sauvée|sauvées|sauver|sauve|sauves|sauvez)${E}`, (m) => m.replace(/sauv/i, "sauvegard"), /\bback(?:ed)?\s*up\b|\bbackups?\b/i],
    [`${S}de\\s+mise\\s+en\\s+scène${E}`, "de préproduction", /\bstaging\b/i],
    [`${S}(engager|engagez|engage)\\s+(?=(?:vos|tes|les|ses|nos|mes|des|ces)\\s+(?:clés|fichiers|modifications|changements|mots\\s+de\\s+passe|secrets|identifiants|données))`, (m) => (/ez\s*$/i.test(m) ? "commitez " : "commiter "), IT_SOURCE],
    [`${S}ne\\s+pas\\s+commiter${E}`, "ne commitez pas", /\bdon['’]t\s+commit\b/i],
    [`${S}(le|ce|cet|un|du|au)\\s+ordre${E}`, (m, det) => `${ORDER_DET[det.toLowerCase()]} commande`, ORDER_SOURCE],
    [`${S}(même|nouvel|nouveau|votre|ma|ta|sa|notre|leur|mon|ton|son)\\s+ordre${E}`, (m, det) => `${ORDER_DET[det.toLowerCase()]} commande`, ORDER_SOURCE],
    [`${S}l['’]ordre${E}`, "la commande", ORDER_SOURCE],
    [`${S}(le|la|un|une|ce|votre|mon|ton|son|notre|leur|mauvais|bon)\\s+dossiers?${E}`, (m, det) => `${det} ${/s$/i.test(m) ? "fichiers" : "fichier"}`, FILE_SOURCE],
    // Civilités : « Mme. Patel » → « Mme Patel », « Madame. Johnson » → « Madame Johnson ».
    [`${S}(Mme|Mmes|Mlle|Mlles|Dr|Pr|Me|Madame|Monsieur|Mademoiselle)\\.(?=\\s+\\p{Lu})`, "$1"],
    // Nombres : « 2.000 » ou « 2,000 » (séparateur anglais) → « 2 000 ».
    [`(?<![\\p{N}.,])(\\d{1,3})[.,](\\d{3})(?:[.,](\\d{3}))?(?![\\p{N}]|[.,]\\d)`, (m, a, b, c) => [a, b, c].filter(Boolean).join(" "), (src) => /\d{1,3},\d{3}(?!\d)/.test(src)],
    // Calques de l'anglais.
    [`${S}ça\\s+(?:a|fait)\\s+(?:du|beaucoup\\s+de|tout\\s+son)\\s+sens${E}`, "c'est logique"],
    [`${S}(?:c['’]est|ça)\\s+(?:est\\s+)?bon\\s+avec\\s+moi${E}`, "ça me va"],
    [`${S}ça\\s+me\\s+semble\\s+bon${E}`, "ça me va"],
    [`${S}ça\\s+sonne\\s+bien${E}`, "ça me va"],
    [`${S}ça\\s+marche\\s+pour\\s+moi${E}`, "ça me va"],
    [`${S}assez\\s+juste${E}`, "c'est juste"],
    [`${S}j['’]espère\\s+que\\s+(?:cet|ce)\\s+(?:e-?mail|courriel|message|courrier)\\s+vous\\s+trouve(?:ra)?\\s+(?:bien|en\\s+bonne\\s+santé)${E}`, "j'espère que vous allez bien"],
    [`${S}s['’]il\\s+vous\\s+pla[iî]t\\s+laissez-moi\\s+savoir${E}`, "merci de me faire savoir"],
    [`${S}s['’]il\\s+te\\s+pla[iî]t\\s+laisse-moi\\s+savoir${E}`, "merci de me faire savoir"],
    [`${S}laissez-moi\\s+savoir${E}`, "faites-moi savoir"],
    [`${S}laisse-moi\\s+savoir${E}`, "fais-moi savoir"],
    [`${S}(pourriez-vous|pouvez-vous|pourrais-tu|peux-tu|veuillez)\\s+s['’]il\\s+(?:vous|te)\\s+pla[iî]t${E}`, "$1"],
    [`${S}cher\\s+monsieur\\s+ou\\s+madame${E}`, "Madame, Monsieur"],
    [`${S}(?:les\\s+)?meilleures\\s+salutations${E}`, "cordialement"],
    [`${S}(?:salutations\\s+aimables|aimables\\s+salutations|sincères\\s+salutations|salutations\\s+chaleureuses|chaleureuses\\s+salutations)${E}`, "bien cordialement"],
    [`^\\s*sinc[eè]rement\\s*,\\s*$`, "Cordialement,"],
    [`^\\s*(?:à\\s+votre|à\\s+ta)\\s+santé\\s*,\\s*$`, "Cordialement,"],
    [`${S}ça\\s+fait\\s+des\\s+(?:âges|siècles)${E}`, "ça fait une éternité"],
    [`${S}je\\s+suis\\s+dedans${E}`, "je suis partant"],
    [`${S}prends-le\\s+doucement${E}`, "détends-toi"],
    [`${S}prenez-le\\s+doucement${E}`, "détendez-vous"],
    [`${S}accroche-toi\\s+là${E}`, "tiens bon"],
    [`${S}accrochez-vous\\s+là${E}`, "tenez bon"],
    [`${S}cassez?\\s+une\\s+jambe${E}`, "bonne chance"],
    [`${S}un\\s+morceau\\s+de\\s+gâteau${E}`, "du gâteau"],
    [`${S}revenir\\s+vers\\s+(toi|vous)${E}`, (m, who) => (who.toLowerCase() === "toi" ? "te recontacter" : "vous recontacter")],
    [`${S}(?:je\\s+suis\\s+)?en\\s+retard\\s+de\\s+courir${E}`, "je suis en retard"],
    // Informatique.
    [`${S}(une|la|ma|ta|sa|votre|notre|cette|leur|ma\\s+nouvelle)\\s+(?:demande|requête)\\s+de\\s+(?:tirage|traction|extraction)${E}`, "$1 pull request"],
    [`${S}(?:les|des|mes|tes|vos|nos|ces)\\s+(?:demandes|requêtes)\\s+de\\s+(?:tirage|traction|extraction)${E}`, (m) => `${m.split(/\s/)[0]} pull requests`],
    [`${S}(?:demande|requête)s?\\s+de\\s+(?:tirage|traction|extraction)${E}`, (m) => (/^(?:demandes|requêtes)/i.test(m) ? "pull requests" : "pull request")],
    [`${S}(mon|ton|son|votre|notre|leur|le|un|ce|cet|dernier|premier)\\s+engagement${E}`, (m, det) => `${/^cet$/i.test(det) ? "ce" : det} commit`, IT_SOURCE],
    [`${S}(mes|tes|ses|vos|nos|leurs|les|des|ces)\\s+engagements${E}`, "$1 commits", IT_SOURCE],
    [`${S}(?:engager|commettre)\\s+(?=(?:mes|les|ses|vos|tes)\\s+(?:changements|modifications))`, "commiter ", IT_SOURCE],
    [`${S}(${FR_DEVICE})\\s+(s['’]est\\s+écrasée?|s['’]écrase|s['’]écrasent|se\\s+sont\\s+écrasés|ne\\s+cesse\\s+(?:pas\\s+)?de\\s+s['’]écraser|continue\\s+de\\s+s['’]écraser|n['’]arrête\\s+pas\\s+de\\s+s['’]écraser|s['’]écrasait)${E}`, (m, subject, verb) => {
        const v = verb.toLowerCase();
        const fixed = /s.est/.test(v) ? "a planté" : /se sont/.test(v) ? "ont planté" : /écrasent/.test(v) ? "plantent" : /cesse|continue|arrête/.test(v) ? "plante sans arrêt" : /écrasait/.test(v) ? "plantait" : "plante";
        return `${subject} ${fixed}`;
    }],
    [`${S}(${FR_DEVICE})\\s+(a|ont)\\s+arrêté\\s+de\\s+travailler${E}`, "$1 $2 cessé de fonctionner"],
    [`${S}(${FR_DEVICE})\\s+(est|sont)\\s+tombée?s?(?=\\s*(?:[,.!?]|$|\\s+(?:hier|ce|cette|la\\s+nuit|cet)${E}))`, "$1 $2 tombé en panne"],
    [`${S}la\\s+construction\\s+(?:est|a\\s+été)\\s+(?:cassée|brisée|rompue|interrompue)${E}`, "le build est cassé", BUILD_SOURCE],
    [`${S}(?:la|cette)\\s+construction${E}`, "le build", BUILD_SOURCE],
    [`${S}faire\\s+reculer\\s+la\\s+libération${E}`, "revenir à la version précédente", RELEASE_SOURCE],
    [`${S}la\\s+libération${E}`, "la version", RELEASE_SOURCE],
    // Heures : « 8:15 » → « 8 h 15 », « train 8:15 » → « train de 8 h 15 ».
    [`${S}(train|bus|vol|avion|métro|car|navette|TGV|RER|tram)\\s+(?=(?:[01]?\\d|2[0-3]):[0-5]\\d(?![\\p{N}:]))`, "$1 de "],
    [`(?<![\\p{N}:/.,])([01]?\\d|2[0-3]):([0-5]\\d)(?![\\p{N}:])(?:\\s*(?:h|heures?))?`, "$1 h $2"],
    [`(?<![\\p{N}:/.,])([01]?\\d|2[0-3])h([0-5]\\d)(?![\\p{N}])`, "$1 h $2"],
    [`(?<![\\p{N}:/.,])([01]?\\d|2[0-3])\\s?h\\s?00(?![\\p{N}])`, "$1 h"],
]);

const TIME_AFTER_SINCE = "(?:\\d|yesterday|last|this|the|my|his|her|our|their|early|morning|noon|midnight|then|childhood|birth|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|January|February|March|April|May|June|July|August|September|October|November|December|ages|forever|several|many|years|months|weeks|days|hours|a\\s+(?:few|long|while)|an?\\s+(?:hour|week|month|year))";
const STATE = "((?:very\\s+|so\\s+|really\\s+|quite\\s+|a\\s+bit\\s+|extremely\\s+|super\\s+|still\\s+)?[\\p{L}-]+)";

const SERVER_SOURCE = (src) => /\bserveurs?\b/i.test(src) && !/\b(?:restaurant|resto|café|bar|brasserie|pourboire|addition|menu|plat|table|serveuse|cuisine|boisson|apéro)\b/i.test(src);

const EN_POSSESSIVE = { i: "my", you: "your", he: "his", she: "her", we: "our", they: "their" };
const BOOK_SOURCE = (src) => /épuisée?s?/i.test(src) && /\b(?:librair\p{L}*|libraire|livres?|romans?|exemplaires?|stock|éditions?|tomes?|BD|album|disque|magasin|rupture)\b/iu.test(src);

// Comparaison figée dans la phrase française (« têtu comme une mule ») : l'anglais dit « as … as ».
const FR_COMPARISON = /\bcomme\s+(?:un|une|le|la|l['’]|les|des|ses)\b|\bcomme\s+\p{Lu}/u;

const EN_FIX = compile([
    // --- Lot traduction 4 (14/11/2026) : calques anglais relevés sur mes batteries françaises, chacun
    // sous condition de l'expression française d'origine.
    [`${S}(stubborn|strong|sick|cunning|sly|proud|solid|naked|drunk|rich|skinny|thin|deaf|soft|gentle|happy|slow|fast|light|old|boring|serious|pretty|beautiful|talkative|blind|free|quiet|brave|red|white|pale|cold|hungry|poor|ugly|clever|stupid|silent|fresh|wise|good|sweet|tall|fat|bald|mad|dirty|clean|quick|smart|wet|dry|flat|black|innocent|patient|lazy|sober|cute|calm|tough|heavy|stiff|bright|busy|white|sharp|hard|cool|dumb|mute) like (an?|the) ([\\p{L}-]+)${E}`, "as $1 as $2 $3", FR_COMPARISON],
    [`${S}as stubborn as a donkey${E}`, "as stubborn as a mule", /têtue?s?\s+comme/i],
    [`${S}(?:as )?proud(?: of \\p{L}+)? (?:like|as) a (?:peacock|cock|rooster)${E}`, "as proud as a peacock", /fi(?:er|ère)s?\s+comme\s+un\s+(?:coq|paon)/i],
    [`${S}as (?:beautiful|pretty|cute) as a heart${E}`, "as pretty as a picture", /comme\s+un\s+c(?:œ|oe)ur/i],
    [`${S}(?:as )?wise (?:as|like) an image${E}`, "as good as gold", /sages?\s+comme\s+(?:une\s+image|des\s+images)/i],
    [`${S}as soft as a lamb${E}`, "as gentle as a lamb", /comme\s+un\s+agneau/i],
    [`${S}as skinny as a nail${E}`, "as thin as a rake", /comme\s+un\s+clou/i],
    [`${S}(?:as )?rich (?:like|as) Cr[eé]sus${E}`, "as rich as Croesus", /Crésus/i],
    [`${S}(?:as )?deaf (?:like|as) a pot${E}`, "as deaf as a post", /sourde?s?\s+comme\s+un\s+pot/i],
    [`${S}(?:as )?boring (?:like|as) (?:the )?rain${E}`, "as dull as dishwater", /comme\s+la\s+pluie/i],
    [`${S}(?:as )?serious (?:like|as) a pope${E}`, "as solemn as a judge", /comme\s+un\s+pape/i],
    [`${S}as drunk as a pig${E}`, "as drunk as a skunk", /comme\s+un\s+cochon/i],
    [`${S}as naked as a worm${E}`, "stark naked", /comme\s+un\s+ver/i],
    [`${S}(?:as )?old (?:like|as) the world${E}`, "as old as the hills", /comme\s+le\s+monde/i],
    [`${S}(?:as )?(?:dumb|mute|silent) (?:like|as) a (?:grave|tomb|carp)${E}`, "as silent as the grave", /muet(?:te)?s?\s+comme\s+une\s+(?:tombe|carpe)/i],
    [`${S}(eat|eats|ate|eating) like four${E}`, "$1 like a horse", /comme\s+quatre/i],
    [`${S}(work|works|worked|working) like a convict${E}`, "$1 like a dog", /comme\s+un\s+forçat/i],
    [`${S}like two drops of water${E}`, "like two peas in a pod", /deux\s+gouttes\s+d['’]eau/i],
    [`${S}like (?:hot |small |little )?(?:buns|rolls|breads?)${E}`, "like hot cakes", /comme\s+des\s+petits\s+pains/i],
    [`${S}(has|have|had) a hair on (?:his|her|my|your|their|the) tongue${E}`, "$1 a lisp", /cheveu\s+sur\s+la\s+langue/i],
    [`${S}set(s|ting)? fire to the powder${E}`, (m, end) => ({ s: "lights the fuse", ting: "lighting the fuse" })[end ?? ""] ?? "lit the fuse", /feu\s+aux\s+poudres/i],
    [`${S}(it['’]s|it is|that['’]s|it was) (?:the )?day and (?:the )?night${E}`, "$1 like night and day", /le\s+jour\s+et\s+la\s+nuit/i],
    [`${S}put (his|her|their|my|your|our|its) threats? (?:to|into|in) execution${E}`, "carried out $1 threat", /mis\s+(?:sa|ses|leur|leurs|ma|mes|ta|tes)\s+menaces?\s+à\s+exécution/i],
    [`${S}jumped (?:into|in) the water${E}`, "took the plunge", (src) => /jet\p{L}+\s+à\s+l['’]eau/iu.test(src) && !/piscine|\blac\b|rivière|\bmer\b|plong|\bnag|baign|sauv|noy|fleuve|étang|bateau|\bpont\b/i.test(src)],
    [`${S}it(?:['’]s| is) the third wheel${E}`, "she's the third wheel", /\belle\s+tien\p{L}*\s+la\s+chandelle/iu],
    [`${S}sent (me|him|her|us|them|you) for a walk${E}`, "told $1 to get lost", /envoy\p{L}*\s+(?:promener|balader|paître|bouler)/iu],
    [`${S}I wish you a good continuation${E}`, "I wish you all the best", /bonne\s+continuation/i],
    [`${S}good continuation${E}`, "all the best", /bonne\s+continuation/i],
    [`${S}(?:make|do) the point (?:about|on)${E}`, "take stock of", /\bfai\p{L}*\s+le\s+point\b/iu],
    [`${S}(?:making|doing) the point (?:about|on)${E}`, "taking stock of", /\bfai\p{L}*\s+le\s+point\b/iu],
    [`${S}(?:make|do) the point${E}`, "take stock", /\bfai\p{L}*\s+le\s+point\b/iu],
    [`${S}(?:making|doing) the point${E}`, "taking stock", /\bfai\p{L}*\s+le\s+point\b/iu],
    [`${S}(?:made|did) the point${E}`, "took stock", /\bfai\p{L}*\s+le\s+point\b/iu],
    // « De rien. » sort « Nothing. Nothing », « Il n'y a pas de quoi » « There's nothing to do with it ».
    [`${S}Nothing[.!]?(?:\\s+Nothing)?[.!]?\\s*$`, "You're welcome.", /(?:^|[.!?»"]\s+)de\s+rien\s*[.!]*\s*$/i],
    [`${S}There['’]s nothing to do with it${E}`, "You're welcome", /(?:^|[.!?]\s+)(?:il\s+)?(?:n['’]\s*)?y\s+a\s+pas\s+de\s+quoi\s*(?:[.!,]|$)/i],
    [`^\\s*Not enough[.!]?\\s*$`, "You're welcome.", /^\s*pas\s+de\s+quoi\s*[.!]*\s*$/i],
    [`${S}what a bad luck${E}`, "what bad luck", /malchance|poisse|pas\s+de\s+chance/i],
    // Suite du lot 4 (deuxième série de batteries).
    [`${S}(?:climbed|got|went up|rode|mounted) on (his|her|their|my|your|our) (?:big|great|high|tall|large) horses${E}`, "got on $1 high horse", /grands\s+chevaux/i],
    [`${S}cut(ting)? (?:the )?hairs? in(?:to)? four${E}`, (m, ing) => (ing ? "splitting hairs" : "split hairs"), /cheveux\s+en\s+quatre/i],
    [`${S}took the lead${E}`, "took the plunge", /saut\p{L}*\s+le\s+pas/iu],
    [`${S}(?:came|got|went) out of (?:his|her|their|my|your) hinges${E}`, "flew off the handle", /sorti\p{L}*\s+de\s+(?:ses|mes|tes|leurs)\s+gonds/iu],
    [`${S}(see|sees|seen|saw|seeing) life in pink${E}`, "$1 life through rose-colored glasses", /vie\s+en\s+rose/i],
    [`${S}(makes|make|made|making) (her|his|my|your|their|our) eyes soft${E}`, (m, v, p) => `${v} eyes at ${EN_OBJECT[p.toLowerCase()]}`, /yeux\s+doux/i],
    [`${S}(putting|puts|put) (her|his|my|your|their|our) nose everywhere${E}`, (m, v, p) => `${({ putting: "sticking", puts: "sticks", put: "stuck" })[v.toLowerCase()]} ${p} nose into everything`, /nez\s+partout/i],
    [`${S}none your business${E}`, "none of your business"],
    [`${S}take care of your (?:own )?(?:business|stuff|affairs)${E}`, "mind your own business", /(?:mêle|occupe)\p{L}*-(?:toi|vous)\s+de\s+(?:tes|vos)/iu],
    [`${S}I don['’]t care like the year forty${E}`, "I couldn't care less", /an\s+quarante/i],
    [`${S}between the hammer and the anvil${E}`, "between a rock and a hard place", /marteau\s+et\s+l['’]enclume/i],
    [`${S}on (?:his|her|my|their|your|our) little cloud${E}`, "on cloud nine", /petit\s+nuage/i],
    [`${S}I wash my hands(?! of)${E}`, "I wash my hands of it", /m['’]en\s+lave\s+les\s+mains/i],
    [`${S}my heart hurts${E}`, "I feel sick", /mal\s+au\s+c(?:œ|oe)ur/i],
    [`${S}I have water in my mouth${E}`, "my mouth is watering", /l['’]eau\s+à\s+la\s+bouche/i],
    [`(?<=(?:${S}(?:is|are|was|were)|['’]s|['’]re) )doing the hard${E}`, "being picky", /fine\s+bouche|fai\p{L}*\s+l[ea]\s+difficile/iu],
    [`${S}(?:she|he|I|they|we|you) (?:has|have) (her|his|my|their|our|your) legs in cotton${E}`, "$1 legs feel like jelly", /jambes\s+en\s+coton/i],
    [`${S}I don['’]t know what to do with it${E}`, "I don't know where I stand", /sur\s+quel\s+pied\s+danser/i],
    [`${S}(has|have|had) (?:a )?hard skin${E}`, "$1 a thick skin", /peau\s+dure/i],
    [`${S}(?:fine|good|well|comfortable) in (his|her|my|their|your|our) skin${E}`, "comfortable in $1 own skin", /bien\s+dans\s+(?:sa|ma|ta|leur|notre)\s+peau/i],
    [`${S}exagert${E}`, "exaggerate"],
    [`${S}(a|an|the|his|her|my|your|their|our)\\s+(good|bad|great|terrible|better|excellent|poor|low|high)\\s+note(s?)\\s+in${E}`, "$1 $2 grade$3 in", /\bnotes?\s+en\s+(?:maths?|français|anglais|histoire|géo\p{L}*|physique|chimie|SVT|bio\p{L}*|philo\p{L}*|sport|espagnol|allemand|latin|musique|dessin|techno\p{L}*|sciences)/iu],
    [`${S}puts (?:his|her|their|my|our|your|the|a) hands? (?:to|in|into|on) the dough${E}`, "pitches in", /main\s+à\s+la\s+pâte/i],
    [`${S}putting (?:his|her|their|my|our|your|the|a) hands? (?:to|in|into|on) the dough${E}`, "pitching in", /main\s+à\s+la\s+pâte/i],
    [`${S}put (?:his|her|their|my|our|your|the|a) hands? (?:to|in|into|on) the dough${E}`, "pitched in", /(?:ai|as|a|avons|avez|ont|avait)\s+(?:\p{L}+\s+)?mis\s+la\s+main\s+à\s+la\s+pâte/iu],
    [`${S}(?:put|get) (?:his|her|their|my|our|your|the|a) hands? (?:to|in|into|on) the dough${E}`, "pitch in", /main\s+à\s+la\s+pâte/i],
    [`${S}(was|were|been|got|get|getting) dropped${E}`, "$1 dumped", /largu|plaqu/i],
    // --- Lot traduction 3 (14/11/2026) : sorties anglaises récurrentes, d'après la phrase française.
    [`${S}sill${E}`, "miller", /meunier/i],
    [`${S}No[eë]l${E}`, "Christmas", /(?:à|de|pour|passé|passer|passons|fêter|fêtons|fête|joyeux|veille|vacances|marché|sapin|cadeaux?|repas|réveillon|lendemain)\s+(?:de\s+|du\s+)?Noël/i],
    [`${S}(?:the\\s+)?World(?=\\s+(?:article|newspaper|journalist|editorial|daily|report|reporter|columnist|survey|poll)\\b)`, "Le Monde", /(?:article|journal|journaliste|éditorial|quotidien|enquête|sondage|reportage|chroniqueur)s?\s+(?:du|de|dans)\s+(?:Le\s+)?Monde\b|\bLe\s+Monde\b/],
    [`${S}(from|in|of|by|to)\\s+(?:the\\s+)?World${E}`, "$1 Le Monde", /(?:article|journal|journaliste|éditorial|quotidien|enquête|sondage|reportage|chroniqueur)s?\s+(?:du|de|dans)\s+(?:Le\s+)?Monde\b|\bLe\s+Monde\b/],
    [`${S}(?:crossed|burned|burnt|toasted|grilled)\\s+((?:\\p{L}+\\s+)?red\\s+lights?)`, "ran $1", /(?:grill|brûl)\p{L}*\s+(?:\p{L}+\s+)?feux?\s+rouges?/iu],
    [`${S}(a\\s+(?:real\\s+|true\\s+)?)sting${E}`, "$1cheapskate", /radin|avare|pingre|grippe-sou/i],
    [`${S}(pulled|pull|pulling|pulls|took|take|taking|takes)\\s+the\\s+carpet\\s+(?:out\\s+)?(?:from\\s+)?under\\s+(my|your|his|her|our|their)\\s+feet${E}`, (m, v, who) => `${v} the rug out from under ${({ my: "me", your: "you", his: "him", her: "her", our: "us", their: "them" })[who.toLowerCase()]}`, /tapis|herbe\s+sous\s+(?:le|les)\s+pieds?/i],
    // --- Campagne du 06/11/2026 : la paraphrase traduite, puis l'expression anglaise attendue.
    [`${S}(I|you|he|she|we|they)\\s+(made|make|makes|has\\s+made|have\\s+made|had\\s+made)\\s+(?:a\\s+)?(?:big\\s+|huge\\s+|real\\s+|terrible\\s+)?(?:gaffe|blunder|mistake|faux\\s+pas|faux-pas)${E}`, (m, who, verb) => `${who} ${({ made: "put", make: "put", makes: "puts" })[verb.toLowerCase()] ?? verb.replace(/made$/i, "put")} ${EN_POSSESSIVE[who.toLowerCase()]} foot in it`, /pieds\s+dans\s+le\s+plat/i],
    [`${S}(share|shared|sharing|shares|cut|divide|divided)\\s+the\\s+difference${E}`, (m, verb) => `${({ sharing: "splitting", shares: "splits" })[verb.toLowerCase()] ?? "split"} the difference`, /poire\s+en\s+deux/i],
    [`${S}(the\\s+|a\\s+|his\\s+|her\\s+|my\\s+|your\\s+|their\\s+)?bachelor['’]?s?(?:\\s+degree)?${E}`, (m, det) => `${det ?? ""}baccalaureate`, /\bbac(?:calauréat)?\b/i],
    [`${S}(taking|take|takes|took|pass|passed|passing|sitting|sit|sat|got|get|gets|had|failed|fail|preparing\\s+for|studying\\s+for|revising\\s+for)\\s+(?:the|her|his|my|your|their)\\s+high\\s+school(?!\\s+(?:diploma|exam|leaving|certificate))${E}`, "$1 the baccalaureate", /\bbac\b/i],
    [`${S}in\\s+(?:the\\s+|a\\s+)?(?:terminale?|senior\\s+year)${E}`, "in the final year of high school", /\bterminale\b/i],
    [`${S}(gently\\s+|carefully\\s+|delicately\\s+)?incorporate\\s+(them|it)(\\s+(?:gently|carefully|delicately))?${E}`, "$1fold $2 in$3", (src) => /incorpor/i.test(src) && /blancs|pâte|farine|crème|mélange|appareil|préparation|œufs|oeufs|beurre|sucre/i.test(src)],
    [`${S}(the|my|our|your|his|her|their)\\s+neighbou?r(s?)\\s+(?:from\\s+)?above${E}`, "$1 upstairs neighbor$2", /voisine?s?\s+(?:du\s+dessus|d['’]en\s+haut)/i],
    [`${S}(the|my|our|your|his|her|their)\\s+neighbou?r(s?)\\s+(?:from\\s+)?below${E}`, "$1 downstairs neighbor$2", /voisine?s?\s+(?:du\s+dessous|d['’]en\s+bas)/i],
    [`${S}(clean|cleans|cleaned|cleaning)\\s+(?:up\\s+)?(your|his|her|my|our|their|the)\\s+(room|bedroom|office|desk)${E}`, (m, verb, pos, room) => `${({ clean: "tidy", cleans: "tidies", cleaned: "tidied", cleaning: "tidying" })[verb.toLowerCase()]} up ${pos} ${room}`, /\brang(?:e|es|ez|er|é|eons)\b/i],
    [`${S}at\\s+the\\s+(last|next|first|final|latest)\\s+(?:check|control|inspection)${E}`, "in the $1 test", (src) => /\bcontrôles?\b/i.test(src) && SCHOOL_CONTEXT.test(src)],
    [`${S}(?:check|control|inspection)(s?)${E}`, "test$1", (src) => /\bcontrôles?\b/i.test(src) && SCHOOL_CONTEXT.test(src)],
    [`${S}(a|the|your|his|her|my|warm|wool|woolly)\\s+cap${E}`, "$1 hat", (src) => /\bbonnets?\b/i.test(src) && !/casquette/i.test(src)],
    [`${S}(?:some\\s+)?currency${E}`, "change", (src) => /\bmonnaie\b/i.test(src) && !/monnaies?\s+(?:unique|locale|étrangère|nationale|européenne|virtuelle|numérique)|\bcrypto/i.test(src)],
    [`${S}ring(s|ing)?\\s+(?:at\\s+)?the\\s+door(?![\\p{L}])`, "ring$1 the doorbell"],
    [`${S}(doesn['’]t|does\\s+not|isn['’]t|is\\s+not)\\s+work(?:ing)?\\s+(?:anymore\\s+|any\\s+more\\s+)?since${E}`, "hasn't been working since", /depuis/i],
    [`${S}(don['’]t|do\\s+not|aren['’]t|are\\s+not)\\s+work(?:ing)?\\s+(?:anymore\\s+|any\\s+more\\s+)?since${E}`, "haven't been working since", /depuis/i],
    [`${S}(is|has\\s+been|was)\\s+in\\s+the\\s+red\\s+(?:of|by)\\s+`, (m, verb) => `${/^was/i.test(verb) ? "was" : "has been"} overdrawn by `, /découvert/i],
    [`€[\\s\\u00a0\\u202f]?(\\d{1,3}),(\\d{2})(?![\\d])`, "€$1.$2"],
    [`^(\\s*)(?:Madam,\\s*Sir|Madam\\s+or\\s+Sir|Madam,\\s+Mister)(?=\\s*[,:])`, "$1Dear Sir or Madam", /^\s*Madame,?\s+Monsieur/i],
    [`(?<=^|[.!?]\\s+)Kindly\\s*[.,]?\\s*$`, "Best regards", /cordialement|bonne\s+réception/i],
    [`${S}come\\s+back\\s+to\\s+me${E}`, "get back to me", /revenir\s+vers\s+moi|reviens\s+vers\s+moi|revenez\s+vers\s+moi/i],
    [`${S}(my|your|his|her|the|an?)\\s+agenda${E}`, (m, det) => `${/^an$/i.test(det) ? "a" : det} planner`, /\bagenda\b/i],
    [`${S}(my|your|his|her|the)\\s+ID${E}`, "$1 username", /\bidentifiants?\b/i],
    [`${S}on\\s+(?:guard|strain|standby\\s+duty|duty)(?=\\s+(?:this|next|tonight|tomorrow|on|every|all)${E}|\\s*[,.!?]|\\s*$)`, "on call", /astreinte/i],
    [`${S}transfer(s|red|ring)?\\s+(?:me\\s+)?(the|this|that|your|my|his|her)\\s+(e-?mails?|mails?|messages?)${E}`, (m, ending, det, what) => `forward${({ s: "s", red: "ed", ring: "ing" })[ending ?? ""] ?? ""} me ${det} ${what}`, /\b(?:faire\s+suivre|transférer|transfère|transfères|transférez)\b/i],
    [`${S}(?:the\\s+)?Chained\\s+Duck${E}`, "Le Canard enchaîné", /Canard\s+enchaîné/i],
    [`${S}(it|the\\s+book|the\\s+novel|the\\s+album|the\\s+edition|the\\s+model|the\\s+item)\\s+(was|is|has\\s+been)\\s+exhausted${E}`, "$1 $2 sold out", BOOK_SOURCE],
    [`${S}sweet\\s+butter${E}`, "unsalted butter", /beurre\s+doux/i],
    [`${S}(?:bread\\s+of\\s+crumb|crumb\\s+bread)${E}`, "sliced bread", /pain\s+de\s+mie/i],
    [`${S}list\\s+of\\s+(?:races|errands|shopping)${E}`, "shopping list", /liste\s+de(?:s)?\s+courses/i],
    [`${S}the\\s+drop\\s+(?:of\\s+)?too\\s+much${E}`, "the last straw", /goutte|bouquet|comble/i],
    [`${S}(missed|miss|misses|missing)\\s+school\\s+(?:voluntarily|deliberately|on\\s+purpose|intentionally)${E}`, (m, verb) => `${({ missed: "skipped", miss: "skip", misses: "skips", missing: "skipping" })[verb.toLowerCase()]} school`, /séch\p{L}*|buissonnière/iu],
    [`${S}(missed|miss|misses|missing)\\s+(?:voluntarily|deliberately|on\\s+purpose|intentionally)\\s+(school|class|classes|the\\s+class|the\\s+lesson|the\\s+meeting)${E}`, (m, verb, what) => `${({ missed: "skipped", miss: "skip", misses: "skips", missing: "skipping" })[verb.toLowerCase()]} ${what}`, /séch\p{L}*|buissonnière/iu],
    [`${S}when\\s+the\\s+pigs\\s+(fly|will\\s+fly|can\\s+fly)${E}`, "when pigs $1", /poules\s+auront\s+des\s+dents/i],
    // « Il venait de partir » : « had just left ».
    [`${S}(I|you|he|she|it|we|they)\\s+just\\s+(\\p{L}+ed|left|gone|come|came|went|arrived|finished|said|told|done|did|seen|saw|got|eaten|ate|bought|sent|made|taken|took|given|gave|written|wrote|spoken|spoke|begun|began|lost|found|met|heard|fallen|fell)${E}`, (m, who, verb) => `${who} had just ${({ came: "come", went: "gone", did: "done", saw: "seen", ate: "eaten", took: "taken", gave: "given", wrote: "written", spoke: "spoken", began: "begun", fell: "fallen" })[verb.toLowerCase()] ?? verb}`, /\bvenai(?:s|t|ent)\s+d/i],
    // Réplique de dialogue (« — Si, j'arrive ») : le tiret devenu guillemet ouvrant.
    [`(?<=[.!?]\\s*)“(?![^”]*”)`, "— ", /\s[—–]\s/],
    // Prénom féminin en sujet (« Victoire a fêté sa victoire ») : « her », pas « his ».
    [`${S}(his|himself)${E}`, (m) => (/self$/i.test(m) ? "herself" : "her"), (src) => {
        const first = /^\s*(\p{Lu}[\p{L}'’-]+)\s+(?!et\s)/u.exec(src);
        return !!first && FEMININE_NAMES.has(first[1]) && !/\b(?:il|lui|ils|son\s+mari|son\s+frère|son\s+père|son\s+fils)\b/i.test(src);
    }],
    // Proverbes et expressions que le modèle rend mot à mot.
    [`${S}(throw|throwing|threw|thrown|pour|pouring|poured|add|adding|added|put|putting|pull|pulling)\\s+(?:some\\s+)?oil\\s+(?:on|onto|in|into)\\s+(?:the\\s+)?fire${E}`, (m, verb) => `${({ throwing: "adding", pouring: "adding", adding: "adding", putting: "adding", pulling: "adding", threw: "added", thrown: "added", poured: "added", added: "added" })[verb.toLowerCase()] ?? "add"} fuel to the fire`, /huile\s+sur\s+le\s+feu/i],
    [`${S}(stir|stirring|stirred|twist|twisting|twisted|turn|turning|turned|move|moving)\\s+the\\s+knife\\s+in\\s+the\\s+wound${E}`, (m, verb) => `${/ing$/i.test(verb) ? "rubbing" : /ed$/i.test(verb) ? "rubbed" : "rub"} salt in the wound`, /couteau\s+dans\s+la\s+plaie/i],
    [`^(\\s*)In\\s+Rome,\\s+(?:do|act)\\s+(?:like|as)\\s+(?:the\\s+)?Romans(?:\\s+do)?`, "$1When in Rome, do as the Romans do", /Rome[^.]*Romains/i],
    [`${S}your\\s+(?:opinion|guess|advice)\\s+is\\s+(?:worth|as\\s+good\\s+as)\\s+mine${E}`, "your guess is as good as mine", /vaut\s+le\s+mien/i],
    [`${S}the\\s+more\\s+(?:crazy|mad|fools?|crazies)[^,.!?\\n]{0,25},\\s+the\\s+more\\s+(?:you|we|one|people)\\s+laughs?${E}`, "the more the merrier", /plus\s+on\s+est\s+de\s+fous/i],
    [`${S}(?:a|one)\\s+misfortune\\s+never\\s+(?:comes|arrives)\\s+alone${E}`, "when it rains, it pours", /malheur\s+n['’]arrive\s+jamais\s+seul/i],
    [`${S}far\\s+from\\s+(?:the\\s+)?eyes,?\\s+(?:far|away)\\s+from\\s+(?:the\\s+)?heart${E}`, "out of sight, out of mind", /loin\s+des\s+yeux/i],
    [`${S}such\\s+(?:a\\s+)?father,\\s+such\\s+(?:a\\s+)?son${E}`, "like father, like son", /tel\s+père/i],
    [`${S}such\\s+(?:a\\s+)?mother,\\s+such\\s+(?:a\\s+)?daughter${E}`, "like mother, like daughter", /telle\s+mère/i],
    [`${S}(?:do\\s+not|don['’]t|never|you\\s+should\\s+not|you\\s+shouldn['’]t)\\s+wake\\s+(?:up\\s+)?(?:the|a)\\s+sleeping\\s+cat${E}`, "let sleeping dogs lie", /chat\s+qui\s+dort/i],
    [`${S}(in|at|to|from|into)\\s+college${E}`, "$1 middle school", (src) => /\bcollège\b/i.test(src) && !/Collège\s+de\s+France/.test(src)],
    [`${S}the\\s+world\\s+upside\\s+down${E}`, "the world turned upside down", /monde\s+à\s+l['’]envers/i],
    [`${S}(?:better\\s+)?a\\s+bird\\s+in\\s+the\\s+hand\\s+than\\s+two\\s+in\\s+the\\s+bush(?:es)?${E}`, "a bird in the hand is worth two in the bush", /tiens\s+vaut\s+mieux/i],
    [`${S}(?:you\\s+)?(?:have|had|got)\\s+(?:a|some)\\s+fine\\s+by\\s+parking${E}`, (m) => m.replace(/by\s+parking$/i, "for parking"), /garant/i],
    [`${S}(?:a|the)\\s+departure\\s+party${E}`, (m) => m.replace(/departure\s+party$/i, "farewell party")],
    [`(?:${S}(is|are)|(['’]s|['’]re))\\s+getting\\s+(angry|upset|annoyed|mad|irritated)\\s+(?:for|over|about)\\s+(?:nothing|anything)${E}`, (m, full, short, mood) => `${short ? " " : ""}${/re$/i.test(full ?? short) ? "get" : "gets"} ${mood} over nothing`, /\bprend\p{L}*\s+la\s+mouche/iu],
    [`^(\\s*)(?:Do|Shall)\\s+we\\s+(?:make|do|have|eat|get)\\s+(a|an|some)\\s+`, "$1How about $2 ", /^\s*on\s+se\s+(?:fait|mange|prend)\s+(?:un|une|des)\b/i],
    [`^(\\s*)(\\p{L}+!)\\s+\\2(?=\\s|$)`, "$1$2", (src) => !/(\p{L}+)\s*!\s*\1\s*!/iu.test(src)],
    [`${S}(?:with\\s+)?(?:a\\s+)?mention\\s+(?:very\\s+(?:well|good)|very\\s+fine)${E}`, "with highest honors", /mention\s+très\s+bien/i],
    // Idiomes : la paraphrase traduite, puis l'expression anglaise.
    [`${S}(?:didn['’]t|did\\s+not)\\s+(?:come|show\\s+up)\\s+(?:to|for)\\s+(?:the|our|my)\\s+(?:meeting|appointment|date|rendezvous)(?:\\s+with\\s+(me|you))?${E}`, (m, who) => `stood ${who ?? "me"} up`, /posé\s+un\s+lapin|fait\s+faux\s+bond/i],
    [`${S}dig(s|ging|ged)?\\s+(my|your|his|her|our|their)\\s+(?:head|brain|mind)s?${E}`, (m, ending, pos) => `rack${ending === "ging" ? "ing" : ending === "ged" ? "ed" : ending ?? ""} ${pos} brain`, /creus\p{L}*\s+(?:la\s+tête|les\s+méninges)/iu],
    [`${S}(?:it['’]s|it\\s+is|they['’]re|they\\s+are|these\\s+are)\\s+not\\s+(?:your|my)\\s+(?:business|affairs?)${E}`, "it's none of your business", /oignons/i],
    [`${S}waiters?${E}`, (m) => (/s$/i.test(m) ? "servers" : "server"), SERVER_SOURCE],
    [`${S}(?:it\\s+)?made\\s+my\\s+heart\\s+warm${E}`, "it warmed my heart", /chaud\s+au\s+cœur/i],
    [`${S}damn\\s+shit${E}`, "fucking hell", /bordel\s+de\s+merde/i],
    [`${S}(I|you|he|she|we|they)\\s+(?:don['’]t|doesn['’]t)\\s+care${E}`, (m, who) => `${who} ${/^(he|she)$/i.test(who) ? "doesn't" : "don't"} give a fuck`, /bats\s+les\s+couilles|m['’]en\s+tape|branle/i],
    [`${S}(?:a\\s+|the\\s+|his\\s+|her\\s+|my\\s+|their\\s+)?(?:flashing|flasher|flashers|blinker|indicator\\s+light)s?${E}`, "signaling", /clignotant/i],
    [`${S}(telecommut\\p{L}*|teleworking|teletravailing)${E}`, (m) => (/ing$/i.test(m) ? "working from home" : "work from home"), /télétravail/i],
    [`${S}(by|to|with|from|for)\\s+(his|her|my|their|our|your|the)\\s+leaders?${E}`, (m, prep, pos) => `${prep} ${pos} boss`, /\bchef\b/i],
    [`${S}avoid(s|ing|ed)?\\s+the\\s+(?:subject|issue|question|topic)${E}`, (m, ending) => `beat${ending === "s" ? "s" : ending === "ing" ? "ing" : ""} around the bush`, /autour\s+du\s+pot/i],
    [`${S}(?:is\\s+|keeps\\s+)?(?:continuously\\s+|constantly\\s+|always\\s+)?(?:shut(?:s|ting)?\\s+down|disconnect(?:s|ing|ed)?|cut(?:s|ting)?\\s+(?:off|out))(?:\\s+(?:all\\s+the\\s+time|constantly|non-?stop|continuously))?${E}`, "keeps dropping", /\bsaute\b|\bsautent\b/i],
    [`${S}I(?:['’]ll|\\s+will)\\s+(?:come|get)\\s+back\\s+to\\s+you\\s+(?:about|regarding|concerning|on)${E}`, "I'm following up on", /relancer|reviens\s+vers\s+vous/i],
    [`${S}the\\s+good\\s+one${E}`, "the right one", (src) => /\b(?:le|la)\s+bon(?:ne)?\b/i.test(src) && /renvoy|envoi|envoy|donne|lien|fichier|version|adresse|numéro/i.test(src)],
    [`${S}(?:a\\s+)?(?:holly|hoarse|husky|broken|raspy)\\s+voice${E}`, "a frog in my throat", /chat\s+dans\s+la\s+gorge/i],
    [`${S}(crashed|went\\s+down|broke\\s+down|stopped\\s+working|failed|happened|died|rebooted|restarted|was|were)([^.!?\\n]*?)${S}tonight${E}`, "$1$2last night", /cette\s+nuit/i],
    [`${S}(?:make|do|have)\\s+a\\s+(quick\\s+)?point${E}`, (m, quick) => `have a ${quick ?? ""}catch-up`, /\bpoint\b/i],
    [`${S}a\\s+quick\\s+point${E}`, "a quick catch-up", /point\s+rapide|petit\s+point/i],
    [`${S}re-?read\\s+(my|your|the|this|our|his|her)\\s+(pull\\s+request|PR|merge\\s+request|code|changes|commit|branch|patch)${E}`, "review $1 $2"],
    [`${S}computer\\s+(support|department|service|team|helpdesk)${E}`, "IT $1", /informatique/i],
    [`${S}(?:raise|relaunch|revive|remind|boost)\\s+you\\s+(?:about|regarding|concerning|on)${E}`, "follow up with you on", /relancer/i],
    [`${S}I(?:['’]m|\\s+am)\\s+(?:coming|getting)\\s+back\\s+to\\s+you\\s+(?:about|regarding|concerning|on)${E}`, "I'm following up on", /relancer|reviens\s+vers\s+vous/i],
    [`${S}I\\s+come\\s+back\\s+to\\s+you\\s+(?:about|regarding|concerning|on)${E}`, "I'm following up on", /relancer|reviens\s+vers\s+vous/i],
    [`${S}(?:while\\s+waiting\\s+for|waiting\\s+for|awaiting|pending)\\s+your\\s+(?:answer|reply|response)${E}`, "I look forward to your reply", /attente\s+de\s+votre|en\s+attendant\s+votre/i],
    // Nombres : « 1 250 € » → « €1,250 », « 4,50 € » → « €4.50 ».
    [`(?<![\\p{N},.])(\\d{1,3})[   ](\\d{3})(?:[   ](\\d{3}))?(?![\\p{N}])`, (m, a, b, c) => [a, b, c].filter(Boolean).join(",")],
    [`(?<![\\p{N},.])(\\d{1,3}(?:,\\d{3})+|\\d+)(?:,(\\d{2}))?\\s?€`, (m, whole, cents) => `€${whole}${cents ? `.${cents}` : ""}`],
    // Civilités : « M. Dupont » → « Mr. Dupont », « Mme Leroy » → « Mrs. Leroy ».
    [`${S}M\\.\\s+(?=\\p{Lu})`, "Mr. "],
    [`${S}Mme\\.?\\s+(?=\\p{Lu})`, "Mrs. "],
    [`${S}Mlle\\.?\\s+(?=\\p{Lu})`, "Miss "],
    [`${S}good\\s+day\\s+to\\s+you${E}`, "have a nice day"],
    [`^\\s*good\\s+day(?=\\s*[!.]?\\s*$)`, "Have a nice day"],
    [`${S}bon\\s+app[eé]tite?${E}`, "enjoy your meal"],
    [`^\\s*cordially\\s*,?\\s*$`, "Best regards,"],
    [`^\\s*(?:good\\s+on\\s+you|well\\s+to\\s+you|good\\s+to\\s+you)\\s*,?\\s*$`, "Best regards,"],
    [`(?<=^\\s*|[.!?]\\s+)(?:good\\s+on\\s+you|well\\s+to\\s+you|good\\s+to\\s+you)\\s*\\.?\\s*$`, "Best regards.", /bien\s+à\s+(?:vous|toi)/i],
    [`^\\s*(?:big|huge|lots\\s+of)\\s+kisses\\s*!?\\s*$`, "Lots of love"],
    [`^\\s*to\\s+more\\s*!?\\s*$`, "See you!"],
    [`^\\s*I['’]m\\s+kissing\\s+you\\s*[.!]?\\s*$`, "Love,"],
    // « is … since » : présent français avec « depuis » → present perfect.
    [`${S}(?:I['’]m|I\\s+am)\\s+${STATE}\\s+since\\s+(?=${TIME_AFTER_SINCE})`, (m, state) => `I've been ${state} since `],
    [`${S}(he|she|it|this|that)(?:['’]s|\\s+is)\\s+${STATE}\\s+since\\s+(?=${TIME_AFTER_SINCE})`, (m, subj, state) => (/^(been|had|got|gone)$/i.test(state) ? m : `${subj} has been ${state} since `)],
    [`${S}(you|we|they)(?:['’]re|\\s+are)\\s+${STATE}\\s+since\\s+(?=${TIME_AFTER_SINCE})`, "$1 have been $2 since "],
    [`${S}((?:my|your|his|her|our|their|the|this|that)\\s+[\\p{L}-]+)\\s+is\\s+${STATE}\\s+since\\s+(?=${TIME_AFTER_SINCE})`, (m, subj, state) => (/^(been|gone)$/i.test(state) ? m : `${subj} has been ${state} since `)],
    [`${S}((?:my|your|his|her|our|their|the|these|those)\\s+[\\p{L}-]+s)\\s+are\\s+${STATE}\\s+since\\s+(?=${TIME_AFTER_SINCE})`, (m, subj, state) => (/^(been|gone)$/i.test(state) ? m : `${subj} have been ${state} since `)],
    // Heures françaises restées telles quelles (« 8h15 ») : 8:15.
    [`(?<![\\p{N}:])([01]?\\d|2[0-3])\\s?h\\s?([0-5]\\d)(?![\\p{N}])`, "$1:$2"],
    [`${S}the\\s+(train|bus|flight|plane|ferry)\\s+(?:by|at|of)\\s+(\\d{1,2}:\\d\\d)${E}`, "the $2 $1"],
]);

// Typographie française : espace insécable avant ? ! : ; et à l'intérieur des guillemets. Le code
// entre accents graves (« `Error: Cannot find module` ») n'est pas touché.
function frenchTypography(text) {
    const code = [];
    const masked = text.replace(/`[^`\n]*`/g, (span) => {
        code.push(span);
        return `\u0000${code.length - 1}\u0000`;
    });
    return frenchSpacing(masked).replace(/\u0000(\d+)\u0000/g, (m, n) => code[Number(n)]);
}

function frenchSpacing(text) {
    return text
        .replace(/[“"]([^“”"\n]{1,300})[”"]/g, "« $1 »")
        .replace(/(?<=[\p{L}\p{N}»)\]"'’…%€$])[   ]?([?!;:])(?=\s|$|[?!»")\]])/gu, " $1")
        .replace(/«[  ]*/g, "« ")
        .replace(/[  ]*»/g, " »");
}

function englishTypography(text) {
    return text
        .replace(/«[   ]*([^«»\n]{1,300}?)[   ]*»/g, "“$1”")
        .replace(/«[   ]*/g, "“")
        .replace(/[   ]*»/g, "”")
        .replace(/[   ]+([?!;:])(?=\s|$)/g, "$1");
}

// --- Noms propres ---
// Le modèle traduit les prénoms et les marques qui sont aussi des mots (« Pierre » → « Peter »,
// « Victoire » → « Victory », « Mrs. Hope » → « Mme L'espoir », « at Subway » → « au métro »).
// Avant la traduction, ces noms sont remplacés par des noms inventés que le modèle recopie tels
// quels ; ils sont remis en place après.
const NAME_WORDS = {
    fr: "Pierre Victoire Blanche Claire Constance Prudence Patience Ange Céleste Fleur Perle Reine Noël Grâce Aimé Aimée Désiré Désirée Fidèle Félicité Espérance Clémence Rose Violette Capucine Marguerite Olive Prune Cerise Mélodie Harmonie Aurore Océane Marine Ambre Jade Colombe Hermine Lune Étoile Constant Clément Modeste Sage Placide Fortuné Bienvenu Prosper Léger Lebrun Leblanc Lenoir Legrand Lefort Petit Grand Blanc Noir Roux Brun Boulanger Boucher Berger Charpentier Fournier Marchand Meunier Mercier Chevalier Bonnet Leroy Lemaire Masson Moulin Rivière Fontaine Lacroix Laforêt Lamy Bonhomme Lejeune Martin Pascal Lion Loup Renard Lapin Poisson Mouton Chasseur Pêcheur Lefèvre Faure Garnier Bertrand Roche Rocher Roy Duval Laporte Fabre Barbier Picard Legros Poulain Vacher Couturier Tailleur Messier Huet Paris",
    en: "Hope Joy Faith Grace Bill Mark Bob Frank Rose Lily Daisy Ivy Holly Iris Violet Poppy Sunny Dawn Eve Hunter Baker Smith Cook Mason Taylor Carter Hill Brown Green White Black King Young Rich Chance Destiny Harmony Melody Crystal Amber Ruby Pearl Jade Rusty Sandy Jack Nick Pat Sue Art Carol Drew Guy Ray Rob Rod Stone Wolf Fox Bird Lamb Wood Woods Rice Price Fields Rivers Banks Bush Cash Gates Jobs Page Bell Ford Cross Church Hall Lane Bishop Knight Porter Parker Miller Fisher Walker Butler Cooper Turner Glory Honor Liberty Patience Prudence Mercy Charity Trinity Heaven Angel Star Sky River Ocean Storm Rain Snow Robin Jay Wren Hawk Raven Dove Penny Hazel Willow Rowan Sage Marshall Hunt Wells Lake Marsh Moss Reed Field Brooks Peace Love Bliss Deacon Booker Archer Fletcher Sawyer Pierce Rocky Bud Buck Chip Lucky Max Spike Ace",
};
const BRAND_WORDS = "Orange Free Total Apple Fnac But Boulanger Casino Match Picard Sosh Teams Word Excel Outlook Office Edge Chrome Safari Windows Signal Notion Discord Steam Twitch Zoom Meta Slack Shell Target Subway Gap Visa Puma Jaguar Corona Uber Tinder Kindle Echo Alexa Siri Ring Nest Square Stripe Lime Bolt Lyft Monster Bounty Mars Dove Tide Amazon Oracle Mercury Galaxy Pixel Surface Switch Clio Twingo Mégane Captur Zoé Polo Golf Fiesta Panda Punto Yaris Corolla Civic Mustang Beetle Mini Smart Dacia Fiat Seat Kia Delta United Frontier Spirit Virgin Sun Gold Diesel Converse Vans Guess Coach Patagonia Uniqlo Chanel Mango Promod Celio Jules Kiabi Gifi Action Normal Lidl Aldi Leader Darty Conforama Castorama Truffaut Monoprix Auchan Carrefour Leclerc Intermarché Système Cora Vinted Leboncoin Doctolib Deezer Spotify Netflix Disney Canal Freebox Livebox Bbox Twitter Facebook Instagram WhatsApp Telegram Snapchat TikTok YouTube Google Microsoft Samsung Sony Nintendo Tesla Renault Peugeot Citroën";
const TITLES = "Mr\\.?|Mrs\\.?|Ms\\.?|Mx\\.?|Dr\\.?|Prof\\.?|M\\.|Mme|Mlle|Mmes|MM\\.|Monsieur|Madame|Mademoiselle|Messieurs|Docteur|Maître|Professeur|Sir|Lady|Lord|Miss|Uncle|Aunt|Oncle|Tante|Tonton|Tata|Papi|Mamie|Coach";
const PLACEHOLDERS = ["Zorvak", "Kelmira", "Dravenor", "Pelvator", "Quintarix", "Morvelan", "Tazurik", "Velkoran", "Brisvane", "Calvorn", "Nexildor", "Ombrevak", "Fendrask", "Silvarek", "Torvelin", "Grastovan", "Melkoriz", "Pendravix", "Kavorlin", "Zelmarok"];
const nameSets = {
    fr: new Set(NAME_WORDS.fr.split(" ")),
    en: new Set(NAME_WORDS.en.split(" ")),
    brands: new Set(BRAND_WORDS.split(" ")),
};
const WEEKDAYS_MONTHS = /^(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|January|February|March|April|May|June|July|August|September|October|November|December|The|A|An|It|This|That|My|Your|His|Her|Our|Their)$/;
// Prénoms féminins qui sont aussi des mots : cachés au modèle, qui ne sait plus que « sa » est « her ».
const FEMININE_NAMES = new Set("Victoire Blanche Claire Constance Prudence Patience Céleste Fleur Perle Reine Grâce Aimée Désirée Félicité Espérance Clémence Rose Violette Capucine Marguerite Olive Prune Cerise Mélodie Harmonie Aurore Océane Marine Ambre Jade Colombe Hermine Lune Étoile".split(" "));
// Une marque en tête de phrase n'est un nom que si un verbe suit (« Orange a augmenté… »).
const BRAND_VERB = /^\s+(?:a|ont|est|sont|va|vient|propose|annonce|augmente|baisse|lance|offre|rachète|supprime|ferme|ouvre|recrute|licencie|has|have|is|are|was|were|announced|raised|launched|offers|bought|released|cut|closed|opened|hired|fired)\b/u;

function isSentenceStart(text, index) {
    const before = text.slice(0, index);
    return /^\s*$/.test(before) || /[.!?…:\n]\s*["«“(]?\s*$/.test(before);
}

export function maskNames(text, from) {
    const source = String(text ?? "");
    const spans = [];
    const add = (start, end) => {
        if (!spans.some((s) => start < s.end && end > s.start)) {
            spans.push({ start, end });
        }
    };
    // Après une civilité : « Mrs. Hope », « M. Boulanger », « Mme Petit ».
    const titled = new RegExp(`(?<![\\p{L}])(?:${TITLES})\\s+(\\p{Lu}[\\p{L}'’-]+)`, "gu");
    for (const m of source.matchAll(titled)) {
        // Vers le français, seulement les noms qui sont aussi des mots (« Mrs. Hope », « Mr. Baker »).
        if (from === "en" && !nameSets.en.has(m[1])) {
            continue;
        }
        const start = m.index + m[0].length - m[1].length;
        add(start, start + m[1].length);
    }
    // Prénoms et noms qui sont aussi des mots, marques : avec une majuscule.
    const names = nameSets[from] ?? new Set();
    for (const m of source.matchAll(/(?<![\p{L}\p{N}_'’-])\p{Lu}[\p{Ll}'’-]+(?![\p{L}\p{N}_])/gu)) {
        const word = m[0];
        const start = m.index;
        const atStart = isSentenceStart(source, start);
        const after = source.slice(start + word.length);
        const nextIsName = /^\s+(?:et|and|&)\s+\p{Lu}/u.test(after) || /^\s*,\s*\p{Lu}[\p{Ll}]+\s+(?:et|and)\s+\p{Lu}/u.test(after);
        // Nom composé (« White House », « Black Friday », « Bill Gates ») : le modèle le connaît.
        if (/^[  ]+\p{Lu}/u.test(after) || /\p{Lu}[\p{L}'’-]*[  ]+$/u.test(source.slice(0, start))) {
            continue;
        }
        // Vers le français, prudence : le modèle connaît la plupart des prénoms anglais. Seules les
        // marques après une préposition (« at Subway », « on Target ») sont cachées, ainsi que les
        // titres d'œuvres après « read », « watched »… (« I've read Beloved »).
        if (from === "en") {
            if (nameSets.brands.has(word) && /(?:^|\s)(?:at|from|on|with|to|in|via|by)\s+$/i.test(source.slice(0, start))) {
                add(start, start + word.length);
            } else if (!atStart && !WEEKDAYS_MONTHS.test(word) && /(?:^|\s)(?:read|reading|reread|re-read|watched|watching|seen|saw|finished|loved|recommend|recommended|bought|borrowed|lent|reviewed)\s+$/i.test(source.slice(0, start))) {
                add(start, start + word.length);
            }
            continue;
        }
        if (names.has(word)) {
            // En tête de phrase, un mot anglais (« Hope you're well », « Will you… ») n'est un
            // prénom que devant « and Bob » ; en français, un prénom suivi d'un verbe aussi.
            if (atStart && !nextIsName && !(from === "fr" && /^\s+(?:a|est|va|vient|arrive|m['’]a|t['’]a|nous\s+a|dit|part|sera|était|avait|et|aussi|n['’]est|ne)\b/u.test(after))) {
                continue;
            }
            add(start, start + word.length);
        } else if (nameSets.brands.has(word)) {
            if (atStart && !BRAND_VERB.test(after)) {
                continue;
            }
            add(start, start + word.length);
        }
    }
    if (!spans.length) {
        return { text: source, restore: (out) => out };
    }
    const free = PLACEHOLDERS.filter((p) => !source.includes(p));
    const used = [];
    let out = "";
    let last = 0;
    for (const span of spans.sort((a, b) => a.start - b.start).slice(0, free.length)) {
        const placeholder = free[used.length];
        used.push({ placeholder, name: source.slice(span.start, span.end) });
        out += source.slice(last, span.start) + placeholder;
        last = span.end;
    }
    out += source.slice(last);
    const restore = (translated) => {
        let result = String(translated ?? "");
        for (const { placeholder, name } of used) {
            result = result.replace(new RegExp(placeholder, "giu"), name);
        }
        return result;
    };
    return { text: out, restore };
}

// --- Fonctions publiques ---

// --- Proverbes ---
// Un proverbe complet n'a pas d'équivalent mot à mot : avant la traduction, il est remplacé par un
// mot inventé que le modèle recopie tel quel, puis ce mot devient le proverbe de la langue cible
// (« Birds of a feather flock together » → « Qui se ressemble s'assemble »).
// [motif français, motif anglais, proverbe français, proverbe anglais] ; NEVER : sens unique.
const C = "\\s*,?\\s*";
const NEVER = "(?!)";
const PROVERBS = [
    ["qui\\s+se\\s+ressemble\\s+s['’]assemble", "birds\\s+of\\s+a\\s+feather(?:\\s+flock\\s+together)?", "qui se ressemble s'assemble", "birds of a feather flock together"],
    ["un\\s+malheur\\s+n['’]arrive\\s+jamais\\s+seul", "when\\s+it\\s+rains" + C + "it\\s+pours|it\\s+never\\s+rains\\s+but\\s+it\\s+pours", "un malheur n'arrive jamais seul", "when it rains, it pours"],
    ["loin\\s+des\\s+yeux" + C + "loin\\s+du\\s+c(?:œ|oe)ur", "out\\s+of\\s+sight" + C + "out\\s+of\\s+mind", "loin des yeux, loin du cœur", "out of sight, out of mind"],
    ["tel\\s+père" + C + "tel\\s+fils", "like\\s+father" + C + "like\\s+son", "tel père, tel fils", "like father, like son"],
    ["telle\\s+mère" + C + "telle\\s+fille", "like\\s+mother" + C + "like\\s+daughter", "telle mère, telle fille", "like mother, like daughter"],
    ["plus\\s+on\\s+est\\s+de\\s+fous" + C + "plus\\s+on\\s+rit", "the\\s+more\\s+the\\s+merrier", "plus on est de fous, plus on rit", "the more the merrier"],
    ["un\\s+(?:«\\s*)?tiens(?:\\s*»)?\\s+vaut\\s+mieux\\s+que\\s+deux\\s+(?:«\\s*)?tu\\s+l['’]auras(?:\\s*»)?", "a\\s+bird\\s+in\\s+the\\s+hand\\s+is\\s+worth\\s+two\\s+in\\s+the\\s+bush", "un tiens vaut mieux que deux tu l'auras", "a bird in the hand is worth two in the bush"],
    ["tout\\s+est\\s+bien\\s+qui\\s+finit\\s+bien", "all['’]s\\s+well\\s+that\\s+ends\\s+well|all\\s+is\\s+well\\s+that\\s+ends\\s+well", "tout est bien qui finit bien", "all's well that ends well"],
    ["les\\s+chiens\\s+ne\\s+font\\s+pas\\s+des\\s+chats", "the\\s+apple\\s+(?:doesn['’]t|does\\s+not|never)\\s+falls?\\s+far\\s+from\\s+the\\s+tree", "les chiens ne font pas des chats", "the apple doesn't fall far from the tree"],
    ["les\\s+grands\\s+esprits\\s+se\\s+rencontrent", "great\\s+minds\\s+think\\s+alike", "les grands esprits se rencontrent", "great minds think alike"],
    ["pas\\s+de\\s+nouvelles" + C + "bonnes\\s+nouvelles", "no\\s+news\\s+is\\s+good\\s+news", "pas de nouvelles, bonnes nouvelles", "no news is good news"],
    ["faute\\s+de\\s+grives" + C + "on\\s+mange\\s+des\\s+merles", "beggars\\s+can['’]t\\s+be\\s+choosers", "faute de grives, on mange des merles", "beggars can't be choosers"],
    ["(?:à|a)\\s+Rome" + C + "(?:il\\s+faut\\s+)?fai(?:s|re|tes)\\s+comme\\s+les\\s+Romains", "when\\s+in\\s+Rome(?:" + C + "do\\s+as\\s+the\\s+Romans(?:\\s+do)?)?", "à Rome, fais comme les Romains", "when in Rome, do as the Romans do"],
    ["(?:à|a)\\s+quelque\\s+chose\\s+malheur\\s+est\\s+bon", "every\\s+cloud\\s+has\\s+a\\s+silver\\s+lining", "à quelque chose malheur est bon", "every cloud has a silver lining"],
    ["après\\s+la\\s+pluie" + C + "(?:vient\\s+)?le\\s+beau\\s+temps", "after\\s+rain\\s+comes\\s+(?:sunshine|fair\\s+weather)", "après la pluie, le beau temps", "every cloud has a silver lining"],
    ["l['’]avenir\\s+appartient\\s+à\\s+ceux\\s+qui\\s+se\\s+lèvent\\s+tôt", "the\\s+early\\s+bird\\s+(?:catches|gets)\\s+the\\s+worm", "l'avenir appartient à ceux qui se lèvent tôt", "the early bird catches the worm"],
    ["la\\s+curiosité\\s+est\\s+un\\s+vilain\\s+défaut", "curiosity\\s+killed\\s+the\\s+cat", "la curiosité est un vilain défaut", "curiosity killed the cat"],
    ["les\\s+actes\\s+valent\\s+mieux\\s+que\\s+les\\s+(?:paroles|mots)", "actions\\s+speak\\s+louder\\s+than\\s+words", "les actes valent mieux que les paroles", "actions speak louder than words"],
    ["c['’]est\\s+en\\s+forgeant\\s+qu['’]on\\s+devient\\s+forgeron", "practice\\s+makes\\s+perfect", "c'est en forgeant qu'on devient forgeron", "practice makes perfect"],
    ["quand\\s+le\\s+chat\\s+n['’]est\\s+pas\\s+là" + C + "les\\s+souris\\s+dansent", "when\\s+the\\s+cat['’]s\\s+away" + C + "the\\s+mice\\s+will\\s+play|when\\s+the\\s+cat\\s+is\\s+away" + C + "the\\s+mice\\s+will\\s+play", "quand le chat n'est pas là, les souris dansent", "when the cat's away, the mice will play"],
    ["chat\\s+échaudé\\s+craint\\s+l['’]eau\\s+froide", "once\\s+bitten" + C + "twice\\s+shy", "chat échaudé craint l'eau froide", "once bitten, twice shy"],
    ["l['’]habit\\s+ne\\s+fait\\s+pas\\s+le\\s+moine", "(?:don['’]t|do\\s+not|never|you\\s+can['’]t|you\\s+shouldn['’]t)\\s+judge\\s+a\\s+book\\s+by\\s+its\\s+cover", "l'habit ne fait pas le moine", "don't judge a book by its cover"],
    ["qui\\s+vivra\\s+verra", "(?:only\\s+)?time\\s+will\\s+tell(?=\\s*[.!]|\\s*$)", "qui vivra verra", "time will tell"],
    ["c['’]est\\s+l['’]hôpital\\s+qui\\s+se\\s+moque\\s+de\\s+la\\s+charité", "(?:that['’]s\\s+|it['’]s\\s+)?the\\s+pot\\s+calling\\s+the\\s+kettle\\s+black", "c'est l'hôpital qui se moque de la charité", "that's the pot calling the kettle black"],
    ["rien\\s+ne\\s+sert\\s+de\\s+courir" + C + "il\\s+faut\\s+partir\\s+à\\s+point", "slow\\s+and\\s+steady\\s+wins\\s+the\\s+race", "rien ne sert de courir, il faut partir à point", "slow and steady wins the race"],
    ["tout\\s+ce\\s+qui\\s+brille\\s+n['’]est\\s+pas\\s+(?:d['’])?or", "all\\s+that\\s+glitters\\s+is\\s+not\\s+gold|all\\s+that\\s+glistens\\s+is\\s+not\\s+gold", "tout ce qui brille n'est pas or", "all that glitters is not gold"],
    ["il\\s+ne\\s+faut\\s+(?:jamais\\s+)?(?:pas\\s+)?remettre\\s+à\\s+demain\\s+ce\\s+qu['’]on\\s+peut\\s+faire\\s+(?:le\\s+jour\\s+même|aujourd['’]hui)", "(?:never\\s+|don['’]t\\s+)put\\s+off\\s+(?:until|till)\\s+tomorrow\\s+what\\s+you\\s+can\\s+do\\s+today", "il ne faut pas remettre à demain ce qu'on peut faire le jour même", "never put off until tomorrow what you can do today"],
    ["tout\\s+vient\\s+à\\s+point\\s+à\\s+qui\\s+sait\\s+attendre", "good\\s+things\\s+come\\s+to\\s+those\\s+who\\s+wait", "tout vient à point à qui sait attendre", "good things come to those who wait"],
    ["(?:il\\s+)?faut\\s+battre\\s+le\\s+fer\\s+tant\\s+qu['’]il\\s+est\\s+chaud", "strike\\s+while\\s+the\\s+iron\\s+is\\s+hot", "il faut battre le fer tant qu'il est chaud", "strike while the iron is hot"],
    ["on\\s+n['’]a\\s+rien\\s+sans\\s+rien", "no\\s+pain" + C + "no\\s+gain", "on n'a rien sans rien", "no pain, no gain"],
    ["qui\\s+ne\\s+tente\\s+rien\\s+n['’]a\\s+rien", "nothing\\s+ventured" + C + "nothing\\s+gained", "qui ne tente rien n'a rien", "nothing ventured, nothing gained"],
    ["vouloir" + C + "c['’]est\\s+pouvoir", "where\\s+there['’]s\\s+a\\s+will" + C + "there['’]s\\s+a\\s+way", "vouloir, c'est pouvoir", "where there's a will, there's a way"],
    ["ce\\s+qui\\s+est\\s+fait\\s+est\\s+fait", "what['’]s\\s+done\\s+is\\s+done", "ce qui est fait est fait", "what's done is done"],
    ["la\\s+nuit\\s+porte\\s+conseil", NEVER, "la nuit porte conseil", "sleep on it"],
    ["rien\\s+ne\\s+vaut\\s+son\\s+chez-soi", "there['’]s\\s+no\\s+place\\s+like\\s+home|home\\s+sweet\\s+home", "rien ne vaut son chez-soi", "there's no place like home"],
    ["les\\s+goûts\\s+et\\s+les\\s+couleurs" + C + "(?:ça\\s+)?ne\\s+se\\s+discutent?\\s+pas", "there['’]s\\s+no\\s+accounting\\s+for\\s+taste", "les goûts et les couleurs, ça ne se discute pas", "there's no accounting for taste"],
    ["(?:on\\s+ne\\s+peut\\s+pas|tu\\s+ne\\s+peux\\s+pas|vous\\s+ne\\s+pouvez\\s+pas)\\s+avoir\\s+le\\s+beurre\\s+et\\s+l['’]argent\\s+du\\s+beurre", "you\\s+can['’]t\\s+have\\s+your\\s+cake\\s+and\\s+eat\\s+it(?:" + C + "too)?", "on ne peut pas avoir le beurre et l'argent du beurre", "you can't have your cake and eat it too"],
    ["il\\s+n['’]y\\s+a\\s+pas\\s+de\\s+fumée\\s+sans\\s+feu", "(?:there['’]s\\s+)?no\\s+smoke\\s+without\\s+fire|where\\s+there['’]s\\s+smoke" + C + "there['’]s\\s+fire", "il n'y a pas de fumée sans feu", "there's no smoke without fire"],
    ["le\\s+temps" + C + "c['’]est\\s+de\\s+l['’]argent", "time\\s+is\\s+money", "le temps, c'est de l'argent", "time is money"],
    ["mieux\\s+vaut\\s+tard\\s+que\\s+jamais", "better\\s+late\\s+than\\s+never", "mieux vaut tard que jamais", "better late than never"],
    ["mieux\\s+vaut\\s+prévenir\\s+que\\s+guérir", "better\\s+safe\\s+than\\s+sorry", "mieux vaut prévenir que guérir", "better safe than sorry"],
    ["l['’]union\\s+fait\\s+la\\s+force", "united\\s+we\\s+stand|many\\s+hands\\s+make\\s+light\\s+work", "l'union fait la force", "united we stand"],
    ["(?:il\\s+ne\\s+faut\\s+pas|ne)\\s+réveill(?:er|e)\\s+(?:pas\\s+)?le\\s+chat\\s+qui\\s+dort", "let\\s+sleeping\\s+dogs\\s+lie", "il ne faut pas réveiller le chat qui dort", "let sleeping dogs lie"],
    [NEVER, "the\\s+(?:last|final)\\s+straw", "la goutte d'eau qui fait déborder le vase", "the last straw"],
    [NEVER, "(?:it['’]s|that['’]s)\\s+(?:all\\s+|just\\s+)?water\\s+under\\s+the\\s+bridge|water\\s+under\\s+the\\s+bridge", "c'est de l'eau passée sous les ponts", "water under the bridge"],
    ["(?:il\\s+ne\\s+faut\\s+pas\\s+vendre|ne\\s+vend(?:s|ez)\\s+pas)\\s+la\\s+peau\\s+de\\s+l['’]ours\\s+avant\\s+de\\s+l['’]avoir\\s+tu[ée]e?","don['’]t\\s+count\\s+your\\s+chickens(?:\\s+before\\s+they(?:['’]re|\\s+are)?\\s+hatch(?:ed)?)?", "il ne faut pas vendre la peau de l'ours avant de l'avoir tué", "don't count your chickens before they hatch"],
    ["paris\\s+ne\\s+s['’]est\\s+pas\\s+fait\\s+en\\s+un\\s+jour|rome\\s+ne\\s+s['’]est\\s+pas\\s+faite\\s+en\\s+un\\s+jour", "rome\\s+wasn['’]t\\s+built\\s+in\\s+a\\s+day", "Paris ne s'est pas fait en un jour", "Rome wasn't built in a day"],
    ["chacun\\s+(?:ses|son)\\s+goûts?(?=\\s*[.,!?;]|\\s*$)", "(?:each|to\\s+each)\\s+(?:to\\s+their|his|her|their)\\s+own(?=\\s*[.,!?;]|\\s*$)", "chacun ses goûts", "to each their own"],
    ["il\\s+ne\\s+faut\\s+jamais\\s+dire\\s+jamais", "never\\s+say\\s+never", "il ne faut jamais dire jamais", "never say never"],
    ["il\\s+y\\s+a\\s+un\\s+début\\s+à\\s+tout", "there['’]s\\s+a\\s+first\\s+time\\s+for\\s+everything", "il y a un début à tout", "there's a first time for everything"],
    ["jamais\\s+deux\\s+sans\\s+trois", "things\\s+come\\s+in\\s+threes|bad\\s+things\\s+come\\s+in\\s+threes", "jamais deux sans trois", "things come in threes"],
    ["le\\s+silence\\s+est\\s+d['’]or", "silence\\s+is\\s+golden", "le silence est d'or", "silence is golden"],
    ["chacun\\s+pour\\s+soi", "every\\s+man\\s+for\\s+himself", "chacun pour soi", "every man for himself"],
    ["il\\s+y\\s+a\\s+plusieurs\\s+façons\\s+de\\s+plumer\\s+un\\s+canard", "there['’]s\\s+more\\s+than\\s+one\\s+way\\s+to\\s+skin\\s+a\\s+cat", "il y a plusieurs façons de plumer un canard", "there's more than one way to skin a cat"],
    ["trop\\s+de\\s+cuisiniers\\s+gâtent\\s+la\\s+sauce", "too\\s+many\\s+cooks\\s+spoil\\s+the\\s+broth", "trop de cuisiniers gâtent la sauce", "too many cooks spoil the broth"],
    [NEVER, "there['’]s\\s+no\\s+such\\s+thing\\s+as\\s+a\\s+free\\s+lunch", "rien n'est gratuit", "there's no such thing as a free lunch"],
    ["une\\s+image\\s+vaut\\s+mille\\s+mots", "a\\s+picture\\s+is\\s+worth\\s+a\\s+thousand\\s+words", "une image vaut mille mots", "a picture is worth a thousand words"],
    ["deux\\s+précautions\\s+valent\\s+mieux\\s+qu['’]une", "look\\s+before\\s+you\\s+leap", "deux précautions valent mieux qu'une", "look before you leap"],
    [NEVER, "easy\\s+come" + C + "easy\\s+go", "ce qui vient facilement repart facilement", "easy come, easy go"],
    [NEVER, "you\\s+scratch\\s+my\\s+back" + C + "(?:and\\s+)?I['’]ll\\s+scratch\\s+yours", "un service en vaut un autre", "you scratch my back, I'll scratch yours"],
    ["si\\s+ça\\s+marche" + C + "(?:il\\s+ne\\s+faut\\s+pas|on\\s+ne)\\s+(?:y\\s+)?touche(?:r)?\\s+pas|on\\s+ne\\s+change\\s+pas\\s+une\\s+équipe\\s+qui\\s+gagne", "if\\s+it\\s+ain['’]t\\s+broke" + C + "don['’]t\\s+fix\\s+it|if\\s+it\\s+isn['’]t\\s+broken" + C + "don['’]t\\s+fix\\s+it", "on ne change pas une équipe qui gagne", "if it ain't broke, don't fix it"],
    // Lot traduction 4 (14/11/2026).
    ["jusqu['’]ici" + C + "tout\\s+va\\s+bien", "so\\s+far" + C + "so\\s+good", "jusqu'ici, tout va bien", "so far, so good"],
    ["motus\\s+et\\s+bouche\\s+cousue", "mum['’]s\\s+the\\s+word", "motus et bouche cousue", "mum's the word"],
];
const PROVERB_TOKENS = ["Quorvadel", "Brentalix", "Vinskarod"];
const proverbRegex = (lang) => PROVERBS.map((p) => ({ re: new RegExp(B(lang === "fr" ? p[0] : p[1]), "giu"), fr: p[2], en: p[3] }));
const PROVERB_RE = { fr: proverbRegex("fr"), en: proverbRegex("en") };

// Proverbes du texte d'origine, dans l'ordre (au plus trois par texte).
function findProverbs(text, from) {
    const found = [];
    for (const p of PROVERB_RE[from] ?? []) {
        for (const m of String(text).matchAll(p.re)) {
            if (!found.some((f) => m.index < f.end && m.index + m[0].length > f.start)) {
                found.push({ start: m.index, end: m.index + m[0].length, target: from === "fr" ? p.en : p.fr });
            }
        }
    }
    return found.sort((a, b) => a.start - b.start).slice(0, PROVERB_TOKENS.length);
}

function maskProverbs(text, from) {
    const found = findProverbs(text, from);
    let out = text;
    for (let i = found.length - 1; i >= 0; i--) {
        out = out.slice(0, found[i].start) + PROVERB_TOKENS[i] + out.slice(found[i].end);
    }
    return out;
}

function restoreProverbs(output, source, to) {
    const found = findProverbs(source, to === "fr" ? "en" : "fr");
    let out = output;
    found.forEach((f, i) => {
        out = out.replace(new RegExp(`${PROVERB_TOKENS[i]}`, "gi"), (m, offset) => {
            const atStart = /(?:^|[.!?…:;]\s*["«“(]?\s*)$/u.test(out.slice(0, offset));
            return atStart ? f.target[0].toUpperCase() + f.target.slice(1) : f.target;
        });
    });
    return out;
}

const SMS_DIGITS = {
    fr: { bi1: "bien", ri1: "rien", dem1: "demain", a2m1: "à demain", "@2m1": "à demain", koi2n9: "quoi de neuf", "2m1": "demain" },
    en: { b4: "before", l8r: "later", gr8: "great", m8: "mate", w8: "wait", ily2: "I love you too", g2g: "I have to go", h8: "hate", str8: "straight", "2day": "today", "2morrow": "tomorrow", "2moro": "tomorrow", "2nite": "tonight", "4ever": "forever", "2u": "to you", "4u": "for you", any1: "anyone", some1: "someone", ne1: "anyone" },
};

// Adresses, courriels, code, chemins, mentions et identifiants techniques du texte : recopiés tels
// quels pendant la traduction (le modèle abîme « https://exemple.fr/… » en « https://exampe.fr/… »).
const KEPT = /^(?:https?:\/\/|ftp:\/\/|www\.)|^`|^[\p{L}\p{N}._%+-]+@[\p{L}\p{N}-]+\.|^(?:[A-Za-z]:\\|\\\\|~?\/|\.{1,2}\/)/u;

export function keptTerms(text) {
    const source = String(text ?? "");
    const terms = new Set();
    const spans = protectedSpans(source);
    // Seulement les zones les plus larges (l'adresse entière, pas ses morceaux).
    const widest = spans.filter((a) => !spans.some((b) => b !== a && b.start <= a.start && b.end >= a.end && (b.end - b.start) > (a.end - a.start)));
    for (const span of widest) {
        const term = source.slice(span.start, span.end).trim();
        // Adresses, courriels, code, chemins : le modèle les abîme. Les noms (iPhone, srv-web-02)
        // passent bien tels quels, et les entourer de marqueurs dégrade la phrase autour.
        if (term && term.length <= 300 && KEPT.test(term)) {
            terms.add(term);
        }
    }
    return [...terms].slice(0, 40);
}

export function rewriteSource(text, from) {
    let input = String(text ?? "");
    if (!input.trim()) {
        return input;
    }
    input = maskProverbs(input, from);
    // Mots de SMS avec chiffres (« bi1 », « l8r ») : remplacés avant le repérage des zones protégées,
    // qui les prendrait pour des identifiants.
    const digits = SMS_DIGITS[from];
    if (digits) {
        input = input.replace(new RegExp(`(?<!\`)${B(Object.keys(digits).map(escape).join("|"))}(?!\`)`, "giu"), (m) => keepCase(digits[m.toLowerCase()], m));
    }
    // Plages horaires « 9 h-18 h » : « 9:00-18:00 » (avant le repérage des zones protégées, qui
    // prendrait « h-18 » pour un identifiant).
    if (from === "fr") {
        input = input.replace(/(?<![\p{N}:,.])([01]?\d|2[0-3])[\s  ]?h[\s  ]?[-–][\s  ]?([01]?\d|2[0-3])[\s  ]?h(?![\p{L}\p{N}])/gu, "$1:00-$2:00");
    } else {
        // « between 2 and 6 p.m. » : « between 2 p.m. and 6 p.m. » (« p.m. » serait une zone protégée).
        input = input.replace(/(?<![\p{L}])between\s+(\d{1,2})\s+and\s+(\d{1,2})\s*(p\.?m\.?|a\.?m\.?)(?![\p{L}])/giu, "between $1 $3 and $2 $3")
            // « the exam starts at 8 » : « at 8 o'clock » (vu ici en entier, avant les zones protégées).
            .replace(/(?<=(?:starts?|begins?|opens?|closes?|ends?|leaves?|arrives?|meet|meeting|wake\s+up|be\s+there|come|lands?)\s+at\s+)(\d{1,2})(?=\s*[.!,;]|\s*$)/giu, "$1 o'clock")
            // « 5ish » : vers 5 heures.
            .replace(/(?<![\p{L}\p{N}])(?:at\s+)?(\d{1,2})(?:-|\s)?ish(?![\p{L}])/giu, (m, h) => `${/^at/i.test(m) ? "at " : ""}around ${h} o'clock`);
    }
    return outsideProtected(input, (part) => (from === "fr"
        ? applyRules(frSms(part), FR_RULES, { source: input })
        : applyRules(enSms(part), EN_RULES, { source: input })));
}

// Garde-fou des nombres : le modèle perd parfois un chiffre (« 22,05 € » → « €2.05 »). Un nombre à
// décimales, ou de trois chiffres et plus, du texte d'origine qui ressort tronqué est remis en place,
// au format de la langue cible (virgule décimale en français, point en anglais).
function guardNumbers(output, source, to) {
    const fromFr = to === "en";
    const sourceRe = fromFr ? /(?<![\d:.,])\d{1,3}(?:[   ]\d{3})+(?:,\d+)?(?![\d:])|(?<![\d:.,])\d+(?:,\d+)?(?![\d:h])/g : /(?<![\d:.,])\d{1,3}(?:,\d{3})+(?:\.\d+)?(?![\d:])|(?<![\d:.,])\d+(?:\.\d+)?(?![\d:])/g;
    const outRe = fromFr ? /(?<![\d:.,])\d{1,3}(?:,\d{3})+(?:\.\d+)?(?![\d:])|(?<![\d:.,])\d+(?:\.\d+)?(?![\d:])/g : /(?<![\d:.,])\d{1,3}(?:[   ]\d{3})+(?:,\d+)?(?![\d:])|(?<![\d:.,])\d+(?:,\d+)?(?![\d:h])/g;
    const value = (raw, french) => (french ? raw.replace(/[   ]/g, "").replace(",", ".") : raw.replace(/,/g, ""));
    const wanted = [...String(source).matchAll(sourceRe)].map((m) => value(m[0], fromFr)).filter((v) => /\./.test(v) || v.replace(/\D/g, "").length >= 3);
    if (!wanted.length) {
        return output;
    }
    const found = [...output.matchAll(outRe)].map((m) => ({ raw: m[0], index: m.index, v: value(m[0], !fromFr) }));
    let result = output;
    for (const v of wanted) {
        if (found.some((f) => f.v === v)) {
            continue;
        }
        // « 42,195 » (virgule décimale) lu comme « 42 195 » : trois décimales ressemblent à des milliers.
        const grouped = fromFr && /\.\d{3}$/.test(v) ? found.find((f) => /,/.test(f.raw) && f.v === v.replace(".", "") && !wanted.includes(f.v)) : null;
        if (grouped) {
            result = result.slice(0, grouped.index) + v + result.slice(grouped.index + grouped.raw.length);
            found.splice(found.indexOf(grouped), 1);
            continue;
        }
        const broken = found.find((f) => f.v !== v && v.endsWith(f.v) && f.v.length >= v.length - 2 && !wanted.includes(f.v));
        if (broken) {
            const [whole, decimals] = v.split(".");
            const formatted = fromFr
                ? `${Number(whole).toLocaleString("en-US")}${decimals ? `.${decimals}` : ""}`
                : `${whole.replace(/\B(?=(\d{3})+(?!\d))/g, " ")}${decimals ? `,${decimals}` : ""}`;
            result = result.slice(0, broken.index) + formatted + result.slice(broken.index + broken.raw.length);
            found.splice(found.indexOf(broken), 1);
        }
    }
    return result;
}

// Le modèle mêle parfois « tu » et « vous » dans une même phrase (« assieds-toi, enlevez ton manteau »).
// Si le texte tutoie et ne vouvoie nulle part ailleurs, les impératifs de « vous » passent au « tu ».
const VOUS_IMPERATIVES = { enlevez: "enlève", laissez: "laisse", sauvez: "sauve", gardez: "garde", envoyez: "envoie", appelez: "appelle", regardez: "regarde", écoutez: "écoute", venez: "viens", allez: "va", attendez: "attends", prenez: "prends", faites: "fais", dites: "dis", rappelez: "rappelle", montrez: "montre", donnez: "donne", passez: "passe", mettez: "mets", ouvrez: "ouvre", fermez: "ferme", essayez: "essaie", restez: "reste", commencez: "commence", continuez: "continue", videz: "vide", prêtez: "prête", apportez: "apporte", ramenez: "ramène", emmenez: "emmène", trouvez: "trouve", utilisez: "utilise", arrêtez: "arrête", oubliez: "oublie", pensez: "pense", répondez: "réponds", dépêchez: "dépêche", rejoignez: "rejoins", suivez: "suis", lisez: "lis", écrivez: "écris", servez: "sers", mangez: "mange", buvez: "bois", gardez: "garde", rentrez: "rentre", sortez: "sors", entrez: "entre", asseyez: "assieds", prévenez: "préviens", téléphonez: "téléphone", rassurez: "rassure", détendez: "détends", reposez: "repose", respirez: "respire", profitez: "profite", amusez: "amuse" };
const TU_MARK = /(?<![\p{L}'’-])(?:tu|ton|ta|tes|toi|te|tien|tienne)(?![\p{L}'’])|(?<![\p{L}])t['’](?=\p{L})/iu;
const VOUS_MARK = /(?<![\p{L}])(?:vous|votre|vos|vôtre|vôtres)(?![\p{L}])/iu;
const VOUS_IMPERATIVE_RE = new RegExp(`(?<![\\p{L}'’-])(?<!\\bvous\\s)(${Object.keys(VOUS_IMPERATIVES).join("|")})(?=[\\s,;.!?-]|$)`, "giu");
export function harmonizeImperatives(text) {
    if (!TU_MARK.test(text) || VOUS_MARK.test(text)) {
        return text;
    }
    return text.replace(VOUS_IMPERATIVE_RE, (word) => keepCase(VOUS_IMPERATIVES[word.toLowerCase()], word));
}

export function fixTarget(text, to, { source = "" } = {}) {
    const input = String(text ?? "");
    if (!input.trim()) {
        return input;
    }
    let fixed = outsideProtected(guardNumbers(restoreProverbs(input, source, to), source, to), (part) => applyRules(part, to === "fr" ? FR_FIX : EN_FIX, { source }));
    // Tiret de dialogue ajouté par le modèle (« I'll pass. » → « - Non merci. »).
    if (/^\s*[-–—]\s/.test(fixed) && !/^\s*[-–—]/.test(source)) {
        fixed = fixed.replace(/^\s*[-–—]\s+/, "");
    }
    // Majuscule au début si le texte d'origine en avait une (« Let's play it by ear » → « improvisons »).
    if (/^\p{Lu}/u.test(source.trimStart()) && /^\p{Ll}/u.test(fixed.trimStart())) {
        fixed = fixed.replace(/^(\s*)(\p{Ll})/u, (m, space, letter) => space + letter.toUpperCase());
    }
    if (to === "fr") {
        fixed = harmonizeImperatives(fixed);
    }
    return to === "fr" ? frenchTypography(fixed) : englishTypography(fixed);
}
