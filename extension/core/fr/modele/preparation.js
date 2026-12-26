// Aria Plume — prépare un texte pour le modèle de langue : morceaux, mots, traits et formes possibles, puis traduit la
// colonne qu'il choisit en un geste sur le texte (« remplace ces lettres par celles-ci »).
// Script classique : chargé par importScripts dans le worker français. Il dépose self.Preparation.
(function () {
    const SIGNES = new Set([".", ",", ";", ":", "!", "?", "…", "(", ")", "\"", "«", "»", "“", "”", "-", "–", "—", "'", "’", "/", "%", "€", "&", "*", "+", "°"]);
    // Colonnes du modèle : 0 garder ; 1 à 44 les formes possibles ; puis 6 fusions, les petits mots oubliés, le mot en trop.
    const FORMES = 44;
    const FUSIONS = 6;
    const MORCEAU = 64;     // mots par morceau : des phrases entières tant qu'elles tiennent
    const PHRASE = 88;      // une phrase plus longue est coupée
    const TYPES_GARDES = 30000;

    /** 0 minuscules, 1 majuscule initiale, 2 tout en majuscules, 3 mélange. */
    function casse(mot) {
        if (mot === mot.toLowerCase()) {
            return 0;
        }
        if (mot.length > 1 && mot === mot.toUpperCase()) {
            return 2;
        }
        return /^\p{Lu}[^\p{Lu}]*$/u.test(mot) ? 1 : 3;
    }

    /**
     * isValid, getMorph, commonness : le dictionnaire ; candidats : Candidats.create(…) ; estForme(mot) : le mot, casse
     * comprise, est-il une forme du dictionnaire ; proposer(mot) : corrections d'un mot inconnu, [[forme, coût], …] ;
     * vocabulaires : numéros des formes, lemmes et étiquettes appris par le modèle.
     */
    function create({ isValid, getMorph, commonness, candidats, estForme, proposer }, vocabulaires) {
        const { decouper, ELISIONS, LIE, INSERTIONS, SUPPRIMABLES, SORTE } = self.Candidats;
        const { MAX, etiquettes, lemme, trigrammes } = self.Traits;
        const DEBUT_ETIQUETTES = 1 + MAX.lemmes;
        const DEBUT_TRIGRAMMES = DEBUT_ETIQUETTES + MAX.etiquettes;
        const sens = (mot) => ELISIONS[mot] ?? LIE.get(mot) ?? mot;
        const lettre = (mot) => /\p{L}/u.test(mot) && mot[0] !== "<";
        const initiale = (mot) => mot[0].toUpperCase() + mot.slice(1);

        // Un « type » par mot différent : ses traits, sa fréquence, ses formes possibles (calculées au besoin).
        const types = new Map();
        function type(cle, inconnu = false) {
            const connu = types.get(cle);
            if (connu) {
                return connu;
            }
            const traits = new Uint16Array(DEBUT_TRIGRAMMES + MAX.trigrammes);
            traits[0] = vocabulaires.formes.get(cle) ?? 0;
            let freq = 0;
            if (inconnu) {
                traits.set(trigrammes(cle), DEBUT_TRIGRAMMES);
            } else if (lettre(cle)) {
                const morphs = getMorph(sens(cle));
                traits.set([...new Set(morphs.map(lemme))].map((l) => vocabulaires.lemmes.get(l)).filter(Boolean).slice(0, MAX.lemmes), 1);
                traits.set([...new Set(morphs.flatMap(etiquettes))].slice(0, MAX.etiquettes).map((e) => vocabulaires.etiquettes.get(e) ?? 0), DEBUT_ETIQUETTES);
                freq = Math.round(100 * commonness(sens(cle))) / 100;
            }
            const nouveau = { cle, traits, freq, inconnu, formes: null, vecteur: null };
            if (types.size > TYPES_GARDES) {
                types.clear();
            }
            types.set(cle, nouveau);
            return nouveau;
        }

        function typeDe(jeton) {
            if (jeton.genre !== "mot") {
                return type(jeton.genre === "nombre" ? "<nombre>" : SIGNES.has(jeton.mot) ? jeton.mot : "<signe>");
            }
            if (/^\p{Lu}/u.test(jeton.mot)) {
                const propre = [jeton.mot, jeton.mot[0] + jeton.mot.slice(1).toLowerCase()].find(estForme);
                if (propre) {
                    return type(propre);
                }
            }
            return type(jeton.bas, !estForme(jeton.bas) && !ELISIONS[jeton.bas] && !LIE.has(jeton.bas));
        }

        // Une forme possible, en un ou deux morceaux que le modèle connaît, ou null.
        const connues = new Map();
        const entree = (bas) => (isValid(bas) || ELISIONS[bas] || LIE.has(bas) ? bas : isValid(initiale(bas)) ? initiale(bas) : null);
        function parties(forme) {
            let cles = connues.get(forme);
            if (cles === undefined) {
                cles = decouper(forme, isValid).map((jeton) => entree(jeton.bas));
                cles = cles.length <= 2 && cles.every(Boolean) ? cles : null;
                if (connues.size > 2 * TYPES_GARDES) {
                    connues.clear();
                }
                connues.set(forme, cles);
            }
            return cles;
        }
        const possible = (forme, sorte, cout, cles) => ({ forme, p1: type(cles[0]), p2: cles[1] ? type(cles[1]) : null, sorte, cout: Math.max(-1.6, Math.min(4.775, cout)) });

        function formes(t) {
            if (!t.formes) {
                const brutes = t.inconnu ? proposer(t.cle).map(([forme, cout]) => [forme, SORTE.orthographe, cout]) : lettre(t.cle) ? candidats.pour(t.cle.toLowerCase()) : [];
                const vues = new Set([t.cle]);
                t.formes = [];
                for (const [forme, sorte, cout] of brutes) {
                    const cles = parties(forme.toLowerCase());
                    const cle = cles?.join(" ");
                    if (cles && !vues.has(cle) && t.formes.length < FORMES) {
                        vues.add(cle);
                        t.formes.push(possible(forme, sorte, cout, cles));
                    }
                }
            }
            return t.formes;
        }

        function fusions(jetons, ts, i) {
            const [a, b, ja, jb] = [ts[i], ts[i + 1], jetons[i], jetons[i + 1]];
            if (!b || ja.genre !== "mot" || jb.genre !== "mot" || jb.debut - ja.fin > 1) {
                return [];
            }
            return candidats.pourDeux(a.cle.toLowerCase(), b.cle.toLowerCase()).flatMap((forme) => {
                const cles = parties(forme);
                return cles ? [possible(forme, SORTE.fusion, 0, cles)] : [];
            }).slice(0, FUSIONS);
        }

        function morceau(jetons, aCorriger) {
            const ts = jetons.map(typeDe);
            const places = jetons.map((jeton, i) => ({
                formes: ts[i].inconnu && !aCorriger(jeton) ? [] : formes(ts[i]),
                fusions: fusions(jetons, ts, i),
                supprimable: SUPPRIMABLES.has(jeton.bas) || (i > 0 && jetons[i - 1].bas === jeton.bas),
            }));
            return { jetons, types: ts, casse: jetons.map((jeton) => casse(jeton.mot)), places };
        }

        /**
         * Le texte en morceaux d'une à quelques phrases, sans jamais mêler deux lignes. aCorriger(jeton) : un mot inconnu
         * que les règles signalent ; les autres (noms propres, marques) n'ont pas de proposition, longues à chercher.
         */
        function preparer(texte, aCorriger = () => true) {
            return groupes(texte).map((jetons) => morceau(jetons, aCorriger));
        }
        /** Le début et la fin de chacun de ces morceaux. */
        const etendues = (texte) => groupes(texte).map((jetons) => [jetons[0].debut, jetons.at(-1).fin]);

        function groupes(texte) {
            const out = [];
            let courant = [];
            let phrase = [];
            const vider = () => {
                if (courant.length) {
                    out.push(courant);
                }
                courant = [];
            };
            const finir = () => {
                if (courant.length + phrase.length > MORCEAU) {
                    vider();
                }
                while (phrase.length > PHRASE) {
                    out.push(phrase.splice(0, MORCEAU));
                }
                courant.push(...phrase);
                phrase = [];
            };
            const jetons = decouper(texte, isValid);
            jetons.forEach((jeton, i) => {
                if (jeton.genre === "ligne") {
                    finir();
                    vider();
                    return;
                }
                phrase.push(jeton);
                if (/^[.!?…]$/.test(jeton.mot) && !/^[.!?…»")]$/.test(jetons[i + 1]?.mot ?? "")) {
                    finir();
                }
            });
            finir();
            vider();
            return out;
        }

        // La majuscule du mot écrit passe à la forme proposée.
        function vetir(forme, mot) {
            const c = casse(mot);
            return c === 2 && mot.length > 1 ? forme.toUpperCase() : c === 1 ? initiale(forme) : forme;
        }

        function remplacer({ jetons }, i, choix) {
            const [jeton, suivant] = [jetons[i], jetons[i + 1]];
            const [elide, etaitElide] = [/'$/.test(choix.forme), /['’]$/.test(jeton.mot)];
            // « de » → d' : l'espace part avec ; « l' » → la : elle revient.
            const espace = etaitElide && !elide && suivant?.debut === jeton.fin ? " " : "";
            return { debut: jeton.debut, fin: elide && !etaitElide && suivant ? suivant.debut : jeton.fin, texte: vetir(choix.forme, jeton.mot) + espace, sorte: choix.sorte };
        }

        function inserer({ jetons }, i, petit) {
            const [avant, jeton] = [jetons[i - 1], jetons[i]];
            if (/^-/.test(jeton.bas) || (avant && avant.fin === jeton.debut && /['’-]$/.test(avant.mot))) {
                return null;
            }
            const tete = casse(jeton.mot) === 1 && (!avant || /^[.!?…]$/.test(avant.mot));
            const suite = (/'$/.test(petit) ? "" : " ") + (tete ? jeton.mot[0].toLowerCase() + jeton.mot.slice(1) : jeton.mot);
            return { debut: jeton.debut, fin: jeton.fin, texte: (tete ? initiale(petit) : petit) + suite, sorte: SORTE.insertion };
        }

        function supprimer({ jetons, places }, i, texte) {
            const [avant, jeton, apres] = [jetons[i - 1], jetons[i], jetons[i + 1]];
            if (!places[i].supprimable) {
                return null;
            }
            if (avant && /\p{L}/u.test(avant.mot) && !/['’]$/.test(avant.mot)) {
                return { debut: avant.debut, fin: jeton.fin, texte: texte.slice(avant.debut, avant.fin), sorte: SORTE.suppression };
            }
            return apres ? { debut: jeton.debut, fin: apres.fin, texte: vetir(texte.slice(apres.debut, apres.fin), jeton.mot), sorte: SORTE.suppression } : null;
        }

        /** Ce que veut dire la colonne choisie au mot i d'un morceau : { debut, fin, texte, sorte }, ou null. */
        function geste(m, i, colonne, texte) {
            if (colonne <= FORMES) {
                const choix = m.places[i].formes[colonne - 1];
                return choix ? remplacer(m, i, choix) : null;
            }
            const fusion = colonne - FORMES - 1;
            if (fusion < FUSIONS) {
                const choix = m.places[i].fusions[fusion];
                return choix ? { debut: m.jetons[i].debut, fin: m.jetons[i + 1].fin, texte: vetir(choix.forme, m.jetons[i].mot), sorte: SORTE.fusion } : null;
            }
            const petit = INSERTIONS[fusion - FUSIONS];
            return petit ? inserer(m, i, petit) : supprimer(m, i, texte);
        }

        return { preparer, etendues, geste, type };
    }

    self.Preparation = { create, FORMES, FUSIONS };
})();
