// Aria Plume — réunit les alertes des règles et l'avis du modèle de langue.
//
// Les règles savent pourquoi un mot est faux ; le modèle sait quel mot va dans la phrase. Trois gestes :
//   - une alerte des règles que le modèle contredit nettement ne sort pas ;
//   - les propositions d'une alerte sont reclassées : l'ordre des règles et la note du modèle s'additionnent ;
//   - une faute que les règles ne voient pas sort quand le modèle en est nettement sûr.
// Script classique : chargé par importScripts dans le worker français. Il dépose self.Arbitre.
(function () {
    // Écarts en logarithme de probabilité : 1 ≈ 2,7 fois plus probable, 3 ≈ 20 fois.
    const REGLAGES = {
        ajouter: 2.5,       // une faute que seul le modèle voit
        veto: 5,            // une alerte des règles contredite
        rangRegle: 1.5,     // ce que coûte chaque rang dans la liste des règles
        inconnuRegle: 3,    // une proposition que les règles n'avaient pas
        proche: 4,          // une proposition de plus ne sort que si elle reste à cet écart de la meilleure
        doubler: 0.4,       // mot répété ou oublié : la preuve demandée en plus (multiplié par l'écart « ajouter »)
    };
    const JUGEES = new Set(["orthographe", "grammaire"]);
    const droite = (texte) => texte.replace(/’/g, "'");
    const egal = (texte) => droite(texte).toLowerCase();

    const NOMBRE = { s: "singulier", p: "pluriel" };
    const GENRE = { m: "masculin", f: "féminin" };
    const PERSONNE = { "1s": "1re personne du singulier", "2s": "2e personne du singulier", "3s": "3e personne du singulier", "1p": "1re personne du pluriel", "2p": "2e personne du pluriel", "3p": "3e personne du pluriel" };

    /** Ce que le mot attendu a de particulier, d'après ses étiquettes : « un infinitif », « un pluriel »… */
    function nature(morphs) {
        const tout = morphs.join("|");
        if (/:Y[:/]/.test(tout) && !/:(?:Ip|Q)[:/]/.test(tout)) {
            return "l'infinitif";
        }
        const participe = morphs.find((m) => /:V[^/]*:Q/.test(m));
        const accord = /:([mf]):([sp])/.exec(participe ?? morphs.find((m) => /:[NA]:/.test(m)) ?? "");
        if (participe) {
            return accord ? `le participe passé au ${GENRE[accord[1]]} ${NOMBRE[accord[2]]}` : "le participe passé";
        }
        const personne = /:([123][sp])/.exec(morphs.find((m) => /:V/.test(m)) ?? "");
        if (personne) {
            return `le verbe à la ${PERSONNE[personne[1]]}`;
        }
        return accord ? `le ${GENRE[accord[1]]} ${NOMBRE[accord[2]]}` : null;
    }

    function create(preparation, { getMorph, reglages = {} }) {
        const R = { ...REGLAGES, ...reglages };
        const { SORTE } = self.Candidats;

        function expliquer(ecrit, geste) {
            const juste = geste.texte;
            const [a, b] = [`« ${ecrit} »`, `« ${juste} »`];
            switch (geste.sorte) {
                case SORTE.flexionSon:
                case SORTE.flexion: {
                    const attendue = nature(getMorph(juste.toLowerCase()));
                    return attendue ? `D'après la phrase, on attend ici ${attendue} : ${b}.` : `D'après la phrase, on attend plutôt ${b}.`;
                }
                case SORTE.homophone:
                    return `${a} et ${b} se confondent facilement : d'après la phrase, on attend ${b}.`;
                case SORTE.accent:
                    return `Accent : d'après la phrase, on attend ${b}.`;
                case SORTE.coupe:
                case SORTE.fusion:
                    return `D'après la phrase, on écrit ici ${b}.`;
                case SORTE.insertion:
                    return `Il semble manquer un petit mot : ${b}.`;
                case SORTE.suppression:
                    return `Un mot semble en trop : ${b} suffit.`;
                default:
                    return `D'après la phrase, on attend plutôt ${b}.`;
            }
        }

        /** Les propositions du modèle, mot par mot, sans celles qui redonnent le texte tel quel. */
        function lireNotes(texte, morceaux, notes) {
            const mots = [];
            morceaux.forEach((morceau, m) => morceau.jetons.forEach((jeton, i) => {
                const { garder, meilleures } = notes[m][i];
                const gestes = [];
                for (const [colonne, note] of meilleures) {
                    const geste = colonne > 0 ? preparation.geste(morceau, i, colonne, texte) : null;
                    if (geste && egal(geste.texte) !== egal(texte.slice(geste.debut, geste.fin))) {
                        gestes.push({ ...geste, note });
                    }
                }
                mots.push({ jeton, garder, gestes, inconnu: morceau.types[i].inconnu, plancher: meilleures.at(-1)[1], possibles: morceau.places[i].formes.map((f) => egal(f.forme)) });
            }));
            return mots;
        }

        /** L'écart entre une proposition des règles et le mot écrit, ou null si le modèle ne la connaît pas. */
        function ecartDe(texte, alerte, proposition, mots) {
            const but = egal(texte.slice(0, alerte.start) + proposition + texte.slice(alerte.end));
            let meilleur = null;
            for (const mot of mots) {
                for (const geste of mot.gestes) {
                    if (egal(texte.slice(0, geste.debut) + geste.texte + texte.slice(geste.fin)) === but) {
                        meilleur = Math.max(meilleur ?? -Infinity, geste.note - mot.garder);
                    }
                }
            }
            return meilleur;
        }

        // Le modèle garde le mot écrit, et toutes les propositions de la règle lui semblent bien moins probables. Une
        // proposition qu'il ne connaît pas (majuscule, deux mots, préposition) n'est pas jugée : la règle a la main.
        function contredite(texte, alerte, mot) {
            if (mot.inconnu || mot.garder < -0.7 || !alerte.suggestions.length) {
                return false;
            }
            const plancher = mot.plancher - mot.garder;
            return alerte.suggestions.every((s) => {
                const ecart = ecartDe(texte, alerte, s, [mot]) ?? (mot.possibles.includes(egal(s)) ? plancher : Infinity);
                return ecart < -R.veto;
            });
        }

        function reclasser(alerte, mot) {
            const scores = new Map();
            const absent = mot.plancher - 1;
            alerte.suggestions.forEach((s, rang) => scores.set(droite(s), { texte: s, score: absent - R.rangRegle * Math.min(rang, 3) }));
            const memes = mot.gestes.filter((g) => g.debut === alerte.start && g.fin === alerte.end);
            for (const geste of memes) {
                const connue = scores.get(droite(geste.texte));
                if (connue) {
                    connue.score += geste.note - absent;
                } else if (geste.sorte < SORTE.insertion && geste.note > memes[0].note - R.proche) {
                    scores.set(droite(geste.texte), { texte: geste.texte, score: geste.note - R.inconnuRegle });
                }
            }
            alerte.suggestions = [...scores.values()].sort((a, b) => b.score - a.score).slice(0, 5).map((x) => x.texte);
        }

        /** alertes : celles des règles ; epargnes : passages que les règles jugent justes. Renvoie la liste réunie. */
        const reunir = (texte, alertes, morceaux, notes, epargnes = []) => decider(texte, alertes, lireNotes(texte, morceaux, notes), epargnes);

        function decider(texte, alertes, mots, epargnes) {
            const out = [];
            for (const alerte of alertes) {
                const touches = JUGEES.has(alerte.kind) ? mots.filter((m) => m.jeton.debut < alerte.end && m.jeton.fin > alerte.start) : [];
                const seul = touches.length === 1 ? touches[0] : null;
                if (seul && contredite(texte, alerte, seul)) {
                    continue;
                }
                if (seul?.gestes.length && !alerte.suggestions.some((s) => egal(s) === egal(texte.slice(alerte.start, alerte.end)))) {
                    reclasser(alerte, seul);
                }
                out.push(alerte);
            }
            const neuves = [];
            for (const mot of mots) {
                const [premier] = mot.gestes;
                const ecart = premier ? premier.note - mot.garder : -Infinity;
                const demande = R.ajouter * (premier && premier.sorte >= SORTE.insertion ? 1 + R.doubler : 1);
                if (!mot.inconnu && ecart >= demande) {
                    const memes = mot.gestes.filter((g) => g.debut === premier.debut && g.fin === premier.fin && (g === premier || (g.sorte < SORTE.insertion && g.note > premier.note - R.proche)));
                    neuves.push({ ecart, premier, suggestions: memes.slice(0, 5).map((g) => g.texte) });
                }
            }
            for (const { premier, suggestions } of neuves.sort((a, b) => b.ecart - a.ecart)) {
                const occupe = (m) => m.start < premier.fin && m.end > premier.debut;
                if (!out.some((m) => JUGEES.has(m.kind) && occupe(m)) && !epargnes.some(occupe)) {
                    out.push({
                        start: premier.debut,
                        end: premier.fin,
                        kind: "grammaire",
                        detail: "modèle",
                        message: expliquer(texte.slice(premier.debut, premier.fin), premier),
                        suggestions,
                        rule: `aria_modele_${Object.keys(SORTE)[premier.sorte]}`,
                    });
                }
            }
            return out.sort((a, b) => a.start - b.start);
        }

        return { reunir, lireNotes, decider };
    }

    self.Arbitre = { create, REGLAGES };
})();
