// Aria Plume — ce que le modèle voit d'un mot : sa forme (si elle est courante), son lemme, ses étiquettes de
// dictionnaire, et ses suites de trois lettres quand le dictionnaire ne le connaît pas.
// Script classique : dépose self.Traits. Partagé par l'entraînement (tools/) et la correction.
(function () {
    const MAX = { lemmes: 3, etiquettes: 12, trigrammes: 14 };
    const N_TRI = 8192;
    /** Étiquettes d'une lecture du dictionnaire, sans le lemme : la nature entière, et la construction du verbe. */
    function etiquettes(morph) {
        const suite = morph.slice(morph.indexOf("/") + 1).replace(/\/.*$/, "").replace(/;S|;C/g, "");
        const verbe = /^:V(\d)([^:]*)/.exec(suite);
        if (!verbe) {
            return [suite];
        }
        return [`:V${verbe[1] === "0" ? verbe[0].slice(2, 4) : ""}${suite.slice(verbe[0].length)}`, `v${verbe[2]}`];
    }
    const lemme = (morph) => morph.slice(1, morph.indexOf("/"));
    function trigrammes(bas) {
        const s = `^${bas}$`;
        const out = [];
        for (let i = 0; i + 3 <= s.length && out.length < MAX.trigrammes; i++) {
            let h = 2166136261;
            for (let k = i; k < i + 3; k++) {
                h = Math.imul(h ^ s.charCodeAt(k), 16777619) >>> 0;
            }
            out.push(1 + ((h ^ (h >>> 15)) >>> 0) % (N_TRI - 1));
        }
        return out;
    }
    self.Traits = { MAX, N_TRI, etiquettes, lemme, trigrammes };
})();
