// Aria Plume — les mots du dictionnaire proches d'un mot faux, à deux ou trois lettres près.
//
// Les retouches d'une lettre (worker.js, scoredEditCandidates) retrouvent « maisson » → maison, pas « porfeuille » →
// portefeuille ni « certifacit » → certificat : le bon mot n'était pas dans la liste, qui se remplissait de mots sans
// rapport (« prophétie », « sertirait »). Ici, tout le dictionnaire de Grammalecte est parcouru en gardant, lettre
// après lettre, la distance au mot écrit ; une branche s'arrête dès qu'elle est trop loin. Puis chaque mot trouvé
// reçoit le coût de la faute telle qu'on la fait : à l'oreille, à la mémoire ou au clavier.
//
// Script classique : chargé par importScripts dans le worker français. Il dépose self.Proches.
(function () {
    const BASE = { à: "a", â: "a", ä: "a", ç: "c", é: "e", è: "e", ê: "e", ë: "e", î: "i", ï: "i", ô: "o", ö: "o", ù: "u", û: "u", ü: "u", ÿ: "y" };
    const nu = (lettre) => BASE[lettre] ?? lettre;
    const VOYELLES = new Set("aeiouyœæ");
    // Deux graphies d'un même son, dans les deux sens : [écrit, juste].
    const SONS = [["o", "au"], ["o", "eau"], ["au", "eau"], ["an", "en"], ["am", "em"], ["an", "am"], ["en", "em"], ["in", "ain"], ["in", "ein"], ["ain", "ein"], ["in", "im"], ["on", "om"], ["un", "in"],
        ["e", "ai"], ["e", "ei"], ["ai", "ei"], ["f", "ph"], ["k", "qu"], ["c", "qu"], ["k", "c"], ["q", "qu"], ["q", "c"], ["s", "c"], ["s", "z"], ["s", "ss"], ["ss", "c"], ["s", "sc"], ["t", "th"], ["r", "rh"], ["i", "y"],
        ["j", "g"], ["j", "ge"], ["g", "gu"], ["ch", "sh"], ["x", "cs"], ["x", "cc"], ["x", "xc"], ["x", "ks"], ["ti", "si"], ["ti", "ci"], ["y", "ill"], ["y", "il"], ["oi", "oa"], ["eu", "œu"], ["e", "eu"], ["oe", "œ"], ["er", "e"], ["ez", "e"], ["et", "e"], ["n", "mn"], ["gn", "ni"], ["w", "ou"], ["k", "que"], ["c", "que"], ["c", "ch"], ["k", "ch"]]
        .flatMap(([a, b]) => [[a, b], [b, a]]);
    const PAR_FIN = new Map();
    for (const [ecrit, juste] of SONS) {
        const cle = ecrit.at(-1) + juste.at(-1);
        PAR_FIN.set(cle, [...(PAR_FIN.get(cle) ?? []), [ecrit, juste]]);
    }
    const RANGS = ["azertyuiop", "qsdfghjklm", "wxcvbn"];
    const PLACE = new Map(RANGS.flatMap((rang, y) => [...rang].map((touche, x) => [touche, [x + 0.4 * y, y]])));
    function voisines(a, b) {
        const [p, q] = [PLACE.get(a), PLACE.get(b)];
        return !!p && !!q && Math.abs(p[1] - q[1]) <= 1 && Math.abs(p[0] - q[0]) <= 1;
    }

    const COUT = { accent: 0.25, son: 0.45, double: 0.3, voyelle: 0.75, touche: 0.8, lettre: 1.15, oubli: 0.75, muette: 0.5, enTrop: 0.95, enTropVoisine: 0.75, inversion: 0.5, premiere: 0.3 };

    /** Ce que coûte la faute qui fait écrire `ecrit` pour `juste` ; Infinity au-delà de `plafond`. */
    function coutDe(ecrit, juste, plafond) {
        const a = [...ecrit].map(nu).join("");
        const b = [...juste].map(nu).join("");
        const lignes = [new Float64Array(b.length + 1)];
        const oubli = (j) => (b[j] === b[j - 1] ? COUT.double : b[j] === "h" ? COUT.muette : j === b.length - 1 && /[tdsxpegc]/.test(b[j]) ? COUT.muette : COUT.oubli) + (j === 0 && b[j] !== "h" ? COUT.premiere : 0);
        const enTrop = (i) => (a[i] === a[i - 1] || a[i] === a[i + 1] ? COUT.double : a[i] === "h" ? COUT.muette : voisines(a[i], a[i - 1]) || voisines(a[i], a[i + 1]) ? COUT.enTropVoisine : COUT.enTrop) + (i === 0 ? COUT.premiere : 0);
        for (let j = 1; j <= b.length; j++) {
            lignes[0][j] = lignes[0][j - 1] + oubli(j - 1);
        }
        for (let i = 1; i <= a.length; i++) {
            const ligne = new Float64Array(b.length + 1);
            ligne[0] = lignes[i - 1][0] + enTrop(i - 1);
            let mini = ligne[0];
            for (let j = 1; j <= b.length; j++) {
                const [x, y] = [a[i - 1], b[j - 1]];
                let cout;
                if (x === y) {
                    cout = lignes[i - 1][j - 1] + (ecrit[i - 1] === juste[j - 1] ? 0 : COUT.accent);
                } else {
                    cout = lignes[i - 1][j - 1] + (VOYELLES.has(x) && VOYELLES.has(y) ? COUT.voyelle : voisines(x, y) ? COUT.touche : COUT.lettre) + (i === 1 && j === 1 ? COUT.premiere : 0);
                    if (i > 1 && j > 1 && x === b[j - 2] && a[i - 2] === y) {
                        cout = Math.min(cout, lignes[i - 2][j - 2] + COUT.inversion);
                    }
                }
                cout = Math.min(cout, lignes[i - 1][j] + enTrop(i - 1), ligne[j - 1] + oubli(j - 1));
                for (const [de, vers] of PAR_FIN.get(x + y) ?? []) {
                    if (de.length <= i && vers.length <= j && a.startsWith(de, i - de.length) && b.startsWith(vers, j - vers.length)) {
                        cout = Math.min(cout, lignes[i - de.length][j - vers.length] + COUT.son);
                    }
                }
                ligne[j] = cout;
                mini = Math.min(mini, cout);
            }
            // (Un son de trois lettres peut revenir trois lignes plus haut : on ne coupe que largement au-dessus.)
            if (mini > plafond + 1) {
                return Infinity;
            }
            lignes.push(ligne);
        }
        const total = lignes[a.length][b.length];
        return total <= plafond ? total : Infinity;
    }

    /** dictionnaire : le graphe de Grammalecte (IBDAWG), lu sans le modifier. */
    function create(dictionnaire) {
        const { lByDic: graphe, nChar, _arcMask: MASQUE, _finalNodeMask: FIN, _lastArcMask: DERNIER } = dictionnaire;
        const lettres = [];
        for (const [valeur, lettre] of dictionnaire.dCharVal) {
            if (valeur <= nChar) {
                lettres[valeur] = /^[a-zà-öø-ÿœæ]$/.test(lettre) ? lettre : null;  // ni majuscule, ni trait d'union, ni chiffre
            }
        }

        /** Les mots à `limite` lettres au plus (accents à part, deux lettres inversées comptent pour une). */
        function trouver(mot, limite) {
            const cible = [...mot].map(nu);
            const n = cible.length;
            const lignes = Array.from({ length: n + limite + 2 }, () => new Uint8Array(n + 1));
            for (let j = 0; j <= n; j++) {
                lignes[0][j] = j;
            }
            const chemin = [];
            const bases = [];
            const trouves = [];
            const descendre = (noeud, profondeur) => {
                if (profondeur > n + limite) {
                    return;
                }
                const avant = lignes[profondeur - 1];
                const ligne = lignes[profondeur];
                const plusHaut = profondeur > 1 ? lignes[profondeur - 2] : null;
                for (let adresse = noeud; ; adresse += 2) {
                    const arc = graphe[adresse];
                    const lettre = lettres[arc & MASQUE];
                    if (lettre) {
                        const base = nu(lettre);
                        ligne[0] = profondeur;
                        let mini = profondeur;
                        const precedente = bases[profondeur - 2];
                        for (let j = 1; j <= n; j++) {
                            let d = avant[j - 1] + (cible[j - 1] === base ? 0 : 1);
                            if (avant[j] + 1 < d) {
                                d = avant[j] + 1;
                            }
                            if (ligne[j - 1] + 1 < d) {
                                d = ligne[j - 1] + 1;
                            }
                            if (plusHaut && j > 1 && cible[j - 1] === precedente && cible[j - 2] === base && plusHaut[j - 2] + 1 < d) {
                                d = plusHaut[j - 2] + 1;
                            }
                            ligne[j] = d;
                            if (d < mini) {
                                mini = d;
                            }
                        }
                        if (mini <= limite) {
                            const suite = graphe[adresse + 1];
                            chemin[profondeur - 1] = lettre;
                            bases[profondeur - 1] = base;
                            if (ligne[n] <= limite && graphe[suite] & FIN) {
                                trouves.push(chemin.slice(0, profondeur).join(""));
                            }
                            descendre(suite, profondeur + 1);
                        }
                    }
                    if (arc & DERNIER) {
                        return;
                    }
                }
            };
            descendre(0, 1);
            return trouves;
        }

        return { trouver, coutDe };
    }

    self.Proches = { create, coutDe };
})();
