// Invente des fautes d'orthographe et de frappe comme on les fait : à l'oreille, de mémoire, au clavier.

// Une graphie et celle qu'on écrit à sa place, avec son poids : « o » pour « eau », une consonne double simplifiée, un
// accent oublié. Tout ce qui se trouve dans le mot entre au tirage ; le poids dit à quelle fréquence la faute se fait.
const GRAPHIES = [
    ["eau", "o", 5], ["eau", "au", 3], ["au", "o", 5], ["o", "au", 2], ["en", "an", 4], ["an", "en", 4],
    ["em", "en", 2], ["am", "an", 2], ["om", "on", 2], ["im", "in", 2], ["ain", "in", 4], ["ein", "in", 3],
    ["ein", "ain", 3], ["ain", "ein", 3], ["ai", "é", 3], ["ai", "è", 3], ["ai", "e", 2], ["ei", "ai", 3],
    ["è", "ai", 2], ["ê", "ai", 1], ["et", "é", 2], ["ph", "f", 5], ["f", "ph", 1], ["qu", "k", 4], ["qu", "c", 2],
    ["c", "k", 2], ["c", "qu", 1], ["cc", "c", 6], ["ss", "s", 4], ["ss", "c", 2], ["ss", "ç", 1], ["s", "ss", 3],
    ["s", "z", 3], ["s", "c", 2], ["c", "s", 4], ["c", "ss", 3], ["ç", "c", 5], ["ç", "ss", 3], ["ç", "s", 2],
    ["sc", "s", 4], ["sc", "c", 4], ["ti", "si", 3], ["ti", "ci", 2], ["tion", "sion", 4], ["tion", "ssion", 1],
    ["sion", "tion", 3], ["th", "t", 5], ["rh", "r", 5], ["ch", "sh", 1], ["ch", "c", 1], ["h", "", 4], ["y", "i", 5],
    ["i", "y", 2], ["ill", "y", 2], ["ill", "ll", 1], ["ill", "il", 3], ["il", "ill", 2], ["ge", "j", 2],
    ["g", "j", 3], ["j", "g", 2], ["gu", "g", 3], ["x", "cs", 1], ["x", "gz", 1], ["xc", "x", 5], ["exc", "ex", 4],
    ["cc", "x", 1], ["œu", "eu", 3], ["œu", "oeu", 4], ["oeu", "eu", 3], ["eu", "e", 2], ["oi", "oa", 2],
    ["oi", "wa", 0.5], ["ou", "u", 0.7], ["un", "in", 1], ["mm", "m", 6], ["nn", "n", 6], ["ll", "l", 6],
    ["tt", "t", 6], ["pp", "p", 6], ["rr", "r", 6], ["ff", "f", 6], ["dd", "d", 5], ["gg", "g", 4], ["m", "mm", 3],
    ["n", "nn", 3], ["l", "ll", 3], ["t", "tt", 3], ["p", "pp", 3], ["r", "rr", 3], ["f", "ff", 2], ["mn", "n", 5],
    ["mpt", "nt", 4], ["ct", "c", 2], ["pt", "t", 2], ["bs", "ps", 3], ["bt", "pt", 3], ["gn", "ni", 2],
    ["ie", "i", 2], ["emm", "am", 3], ["amment", "ament", 4], ["emment", "ament", 4], ["emment", "amment", 4],
    ["ement", "ment", 2], ["â", "a", 6], ["ê", "e", 6], ["ê", "è", 5], ["ê", "é", 3], ["î", "i", 6], ["ô", "o", 6],
    ["û", "u", 6], ["é", "e", 5], ["é", "è", 4], ["è", "é", 5], ["è", "e", 5], ["e", "é", 4], ["e", "è", 1],
    ["à", "a", 4], ["ù", "u", 4], ["ï", "i", 5], ["ë", "e", 5], ["enn", "ein", 0.3], ["ier", "yer", 1],
    ["quer", "ker", 3], ["que", "k", 1.5], ["qu", "q", 3], ["aill", "aill", 0], ["eil", "eille", 3],
    ["ail", "aille", 3], ["euil", "euille", 3], ["ueil", "euil", 5],
];

// Les mêmes échanges, en fin de mot seulement : lettres muettes et terminaisons qui sonnent pareil.
const FINALES = [
    ["s", "", 3], ["t", "", 3], ["d", "", 3], ["x", "", 3], ["x", "s", 4], ["e", "", 3], ["p", "", 2], ["", "e", 2],
    ["", "s", 2], ["", "t", 1.5], ["es", "", 1], ["ée", "é", 1], ["é", "ée", 2], ["té", "tée", 3], ["ie", "it", 1],
    ["is", "i", 2], ["it", "i", 2], ["oir", "oire", 3], ["oire", "oir", 3], ["ment", "man", 2], ["ment", "mant", 3],
    ["er", "é", 3], ["er", "ait", 1], ["ait", "ai", 2], ["ais", "ai", 2], ["ent", "e", 1], ["ient", "ien", 3],
    ["il", "ille", 2], ["ur", "ure", 3], ["ur", "ures", 1], ["eur", "eure", 3], ["al", "ale", 2],
];

// Le clavier français : à chaque lettre, celles que le doigt touche par mégarde.
const RANGS = ["azertyuiop", "qsdfghjklm", "wxcvbn"];
const DECALAGE_DE_RANG = 0.4;
const PLACES = new Map(RANGS.flatMap((rang, y) => [...rang].map((lettre, x) => [lettre, [x + DECALAGE_DE_RANG * y, y]])));
const seTouchent = ([x1, y1], [x2, y2]) => Math.abs(y1 - y2) <= 1 && Math.abs(x1 - x2) <= 1.01;
const VOISINES = new Map([...PLACES].map(([lettre, place]) => {
    const voisines = [...PLACES].filter(([autre, ailleurs]) => autre !== lettre && seTouchent(place, ailleurs));
    return [lettre, voisines.map(([autre]) => autre)];
}));

const sansAccents = (texte) => texte.normalize("NFD").replace(/\p{M}/gu, "");

// Tire un texte dans [[texte, poids], …], selon les poids.
function tirer(choix, hasard) {
    let total = 0;
    for (const [, poids] of choix) {
        total += poids;
    }
    let reste = hasard() * total;
    for (const [texte, poids] of choix) {
        reste -= poids;
        if (reste <= 0) {
            return texte;
        }
    }
    return choix.at(-1)?.[0];
}

function fauteDOreille(mot, hasard) {
    const choix = [];
    for (const [juste, ecrite, poids] of GRAPHIES) {
        for (let i = mot.indexOf(juste); i !== -1; i = mot.indexOf(juste, i + 1)) {
            // On se trompe moins sur la première lettre.
            choix.push([mot.slice(0, i) + ecrite + mot.slice(i + juste.length), i === 0 ? poids * 0.5 : poids]);
        }
    }
    for (const [juste, ecrite, poids] of FINALES) {
        if (mot.endsWith(juste) && mot.length - juste.length >= 2) {
            choix.push([mot.slice(0, mot.length - juste.length) + ecrite, poids * 0.8]);
        }
    }
    return choix.length ? tirer(choix, hasard) : mot;
}

function fauteDeClavier(mot, hasard) {
    const genre = hasard();
    const i = Math.floor(hasard() * mot.length);
    if (genre < 0.3) {                                          // une lettre oubliée
        return mot.slice(0, i) + mot.slice(i + 1);
    }
    if (genre < 0.55 && mot.length > 2) {                       // deux lettres inversées
        const k = Math.floor(hasard() * (mot.length - 1));
        return mot.slice(0, k) + mot[k + 1] + mot[k] + mot.slice(k + 2);
    }
    const voisines = VOISINES.get(sansAccents(mot[i])) ?? ["e"];
    const voisine = voisines[Math.floor(hasard() * voisines.length)];
    if (genre < 0.75) {                                         // la touche d'à côté
        return mot.slice(0, i) + voisine + mot.slice(i + 1);
    }
    if (genre < 0.88) {                                         // une lettre doublée
        return mot.slice(0, i) + mot[i] + mot.slice(i);
    }
    return mot.slice(0, i) + voisine + mot.slice(i);            // une lettre de trop
}

function nombreDeFautes(mot, hasard) {
    if (mot.length < 5 || hasard() < 0.62) {
        return 1;
    }
    return hasard() < 0.75 ? 2 : 3;
}

// Qui écrit : à l'oreille surtout, au clavier surtout, ou les deux.
function partDOreille(hasard) {
    const genre = hasard();
    if (genre < 0.62) {
        return 0.95;
    }
    return genre < 0.9 ? 0.08 : 0.5;
}

/** Une graphie fautive de `mot` : une à trois fautes, le plus souvent une ; parfois sans aucun accent. */
export function fauter(mot, hasard) {
    const nombre = nombreDeFautes(mot, hasard);
    const oreille = partDOreille(hasard);
    let ecrit = mot;
    for (let k = 0; k < nombre; k++) {
        ecrit = hasard() < oreille ? fauteDOreille(ecrit, hasard) : fauteDeClavier(ecrit, hasard);
        if (!ecrit) {
            return mot;
        }
    }
    return hasard() < 0.06 ? sansAccents(ecrit) : ecrit;
}
