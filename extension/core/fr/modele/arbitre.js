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
        ajouter: -0.5,      // une faute que seul le modèle voit, quand le mot écrit et le mot attendu s'entendent pareil
        sobre: 1.5,         // le même écart, dans un texte où rien d'autre n'est faux : l'auteur fait peu de fautes
        densite: 60,        // une faute pour autant de mots, et le texte n'est plus sobre
        audible: 1.5,       // la même, quand ils ne sonnent pas pareil : on se trompe moins souvent à l'oreille
        nette: 0.7,         // un mot inconnu compte comme une faute quand le modèle voit bien lequel était voulu
        doute: 1,           // une alerte des règles contredite d'autant se rejuge une fois les autres fautes corrigées…
        veto: 5,            // … et ne sort pas si le modèle la contredit alors d'autant
        muette: 0.2,        // une alerte sans proposition ne sort que si le modèle doute du mot écrit
        rangRegle: 0.8,     // ce que coûte chaque rang dans la liste des règles
        inconnuRegle: 3,    // une proposition que les règles n'avaient pas
        proche: 4,          // une proposition de plus ne sort que si elle reste à cet écart de la meilleure
        groupeRang: 1,      // l'avance de la première version des règles, pour une alerte sur plusieurs mots
        groupeArticle: 1.5, // ce que coûte une autre version quand un accent suffit à l'accord
        groupeInconnu: -6,  // un mot inconnu dans une version proposée
        tours: 3,           // relectures de la phrase corrigée
        voisine: 40,        // lettres : à moins, deux fautes trouvées ensemble attendent chacune leur tour
        doubler: 1.5,       // un petit mot oublié ou de trop
        fusion: 0.5,        // deux mots pour un (« plus tôt », « plutôt »)
        nombreLibre: 1.5,   // le pluriel d'un nom que rien n'accorde : « Décisions : », « un local à vélos »
    };
    const MORCEAUX_GARDES = 1000;
    const DOUTES_PAR_PASSAGE = 8;
    const [GROUPE_MOTS, GROUPE_TOURS, GROUPE_VERSIONS] = [6, 4, 4];
    const MOTS_PAR_VERIFICATION = 8000;     // au-delà, les règles travaillent seules sur la fin du texte
    const ETRANGER = 0.5;                   // part de mots inconnus à partir de laquelle un morceau n'est pas du français
    // Règles qui appliquent une norme que l'usage bouscule, ou qui reconnaissent une tournure entière : accord avec un
    // complément placé avant, « quel que soit », « plus tôt », « sensé », « vingts », élision… Le modèle, qui juge à la
    // fréquence, n'a pas à les faire taire.
    const NORMES = /ppas_(?:relative|cod|combien|quel|pronominal|invariable|l_avant)|_COD_|homophone_courant|_c13_sens|quelque_quel|quoique|plutot|ballade|demi_accord|gn_nombre_|gn_vingt|__eleu_|cens[ée]_sens|personne_complement|toute_tout|quant_quand|qu_en_quand|repaire|sans_cent|pres_pret|près_prêt|envie_envi/;
    const JUGEES = new Set(["orthographe", "grammaire"]);
    const droite = (texte) => texte.replace(/’/g, "'");
    const sansAccent = (texte) => texte.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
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

    /** preparation : Preparation.create(…) ; reseau : Reseau.create(…). */
    function create(preparation, reseau, { getMorph, reglages = {} }) {
        const R = { ...REGLAGES, ...reglages };
        const { SORTE, son } = self.Candidats;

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

        /** Un passage en anglais, une liste de noms, du code : le modèle n'a rien à en dire. */
        function etranger(morceau) {
            const mots = morceau.types.filter((type, i) => morceau.jetons[i].genre === "mot");
            return mots.length > 7 && mots.filter((type) => type.inconnu).length > ETRANGER * mots.length;
        }

        // Les notes d'un morceau, gardées : en tapant, seule la phrase touchée se relit.
        const gardees = new Map();
        let reste = 0;      // mots que le modèle peut encore lire dans cette vérification
        function notesDe(texte, morceau) {
            // (Le préfixe fait une chaîne neuve : une simple tranche garderait en mémoire tout le texte dont elle vient.)
            const cle = `|${texte.slice(morceau.jetons[0].debut, morceau.jetons.at(-1).fin)}`;
            let notes = gardees.get(cle);
            if (!notes) {
                if (reste < morceau.jetons.length || etranger(morceau)) {
                    return null;
                }
                reste -= morceau.jetons.length;
                notes = reseau.noter(morceau, preparation);
                if (gardees.size >= MORCEAUX_GARDES) {
                    gardees.delete(gardees.keys().next().value);
                }
                gardees.set(cle, notes);
            }
            return notes;
        }

        /** Ce que le modèle pense de chaque mot, sans les propositions qui redonnent le texte tel quel. */
        function lire(texte, signalees = []) {
            const mots = [];
            for (const morceau of preparation.preparer(texte, (jeton) => signalees.some((a) => a.start < jeton.fin && a.end > jeton.debut))) {
                const notes = notesDe(texte, morceau);
                if (!notes) {
                    continue;
                }
                morceau.jetons.forEach((jeton, i) => {
                    const { garder, meilleures } = notes[i];
                    const gestes = [];
                    for (const [colonne, note] of meilleures) {
                        const geste = colonne > 0 ? preparation.geste(morceau, i, colonne, texte) : null;
                        if (geste && egal(geste.texte) !== egal(texte.slice(geste.debut, geste.fin))) {
                            gestes.push({ ...geste, note });
                        }
                    }
                    mots.push({ jeton, garder, gestes, inconnu: morceau.types[i].inconnu, plancher: meilleures.at(-1)[1], possibles: morceau.places[i].formes.map((f) => egal(f.forme)) });
                });
            }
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

        /** Même verbe, même personne, autre temps ou autre mode : « est » → soit, « aurais » → avais. */
        function changeDeMode(ecrit, propose) {
            const lire1 = (mot) => getMorph(mot).filter((m) => /:V/.test(m)).map((m) => ({ lemme: m.slice(1, m.indexOf("/")), personnes: m.match(/:[123][sp]/g) ?? [], temps: m.match(/:(?:I[pqsf]|K|S[pq]|E)(?=[:/])/g) ?? [] }));
            const [a, b] = [lire1(ecrit), lire1(propose)];
            const commun = (x, y) => x.some((v) => y.includes(v));
            return a.some((x) => b.some((y) => x.lemme === y.lemme && commun(x.personnes, y.personnes) && !commun(x.temps, y.temps)));
        }

        // De combien le modèle préfère le mot écrit à toutes les propositions de la règle. Une proposition qu'il ne
        // connaît pas (majuscule, deux mots, préposition) n'est pas jugée : la règle a la main. Ni un changement de temps
        // ou de mode (« bien qu'il est là » → soit) : il l'a trop peu vu, et les règles savent ce que la conjonction demande.
        function contradiction(texte, alerte, mot) {
            if (mot.inconnu || mot.garder < -0.7 || NORMES.test(alerte.rule)) {
                return -Infinity;
            }
            if (!alerte.suggestions.length) {
                return mot.garder > -R.muette ? Infinity : -Infinity;
            }
            if (changeDeMode(texte.slice(alerte.start, alerte.end), alerte.suggestions[0])) {
                return -Infinity;
            }
            const plancher = mot.plancher - mot.garder;
            return -Math.max(...alerte.suggestions.map((s) => ecartDe(texte, alerte, s, [mot]) ?? (mot.possibles.includes(egal(s)) ? plancher : Infinity)));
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

        const occupe = (a, b) => a.start < b.end && a.end > b.start;

        /** Le texte où les corrections sont posées, et de quoi ramener une position au texte d'origine. */
        function poser(texte, corrections) {
            const liste = [...corrections].sort((a, b) => a.start - b.start).filter((c, i, l) => !i || c.start >= l[i - 1].end);
            const zones = [];
            let sortie = "";
            let place = 0;
            for (const { start, end, texte: mis } of liste) {
                sortie += texte.slice(place, start);
                zones.push({ start, end, debut: sortie.length, fin: sortie.length + mis.length });
                sortie += mis;
                place = end;
            }
            return { texte: sortie + texte.slice(place), zones };
        }
        /** Le même passage dans le texte d'origine, ou null s'il touche une correction posée. */
        function ramener(zones, debut, fin) {
            let ecart = 0;
            for (const z of zones) {
                if (z.debut >= fin) {
                    break;
                }
                if (z.fin > debut) {
                    return null;
                }
                ecart = z.end - z.fin;
            }
            return { start: debut + ecart, end: fin + ecart };
        }

        // Un nom dont seul le nombre change, sans déterminant, nombre ni adjectif devant : les deux se disent souvent.
        function nombreLibre(mots, i, geste) {
            const morphs = getMorph(mots[i].jeton.mot);
            if (geste.sorte !== SORTE.flexionSon || !morphs.length || !morphs.every((m) => /:N:/.test(m))) {
                return false;
            }
            const avant = mots[i - 1]?.jeton;
            return !avant || avant.genre === "signe" || (avant.genre === "mot" && !getMorph(avant.mot).some((m) => /:(?:D|A)(?=[:/])/.test(m)));
        }

        /** L'écart demandé pour signaler une faute que les règles n'ont pas vue. */
        function demande(mots, i, geste, ajouter) {
            if (geste.sorte >= SORTE.insertion) {
                return ajouter + R.doubler;
            }
            if (geste.sorte === SORTE.fusion) {
                return ajouter + R.fusion;
            }
            const muet = geste.sorte === SORTE.flexionSon || son(mots[i].jeton.mot) === son(geste.texte);
            return ajouter + (muet ? 0 : R.audible) + (nombreLibre(mots, i, geste) ? R.nombreLibre : 0);
        }

        // Au milieu de mots inconnus (« Looks good to me », « git commit ») : une citation, pas du français.
        function cite(mots, i) {
            const voisins = [i - 2, i - 1, i + 1, i + 2].map((k) => mots[k]).filter((m) => m?.jeton.genre === "mot");
            return voisins.filter((m) => m.inconnu).length * 2 > voisins.length;
        }

        /** Les fautes que le modèle voit dans ce texte : [{ start, end, ecart, geste, suggestions }], les plus sûres d'abord. */
        function fautes(mots, ajouter) {
            const out = [];
            for (const [i, mot] of mots.entries()) {
                const [premier] = mot.gestes;
                if (!premier || mot.inconnu || cite(mots, i)) {
                    continue;
                }
                const ecart = premier.note - mot.garder;
                if (ecart >= demande(mots, i, premier, ajouter)) {
                    const memes = mot.gestes.filter((g) => g.debut === premier.debut && g.fin === premier.fin && (g === premier || (g.sorte < SORTE.insertion && g.note > premier.note - R.proche)));
                    out.push({ start: premier.debut, end: premier.fin, ecart, geste: premier, suggestions: memes.slice(0, 5).map((g) => g.texte) });
                }
            }
            return out.sort((a, b) => b.ecart - a.ecart);
        }

        /** Un article et son nom, « la gêne » : ont-ils un genre en commun ? */
        function memeGenre(groupe) {
            const genres = droite(groupe).split(/\s+/).map((mot, i) => new Set(getMorph(mot.toLowerCase()).filter((m) => (i ? /:N(?=[:/])/ : /:D(?=[:/])/).test(m))
                .flatMap((m) => (/:e(?=[:/])/.test(m) ? ["m", "f"] : m.match(/(?<=:)[mf](?=[:/])/g) ?? []))));
            return genres.length === 2 && [...genres[0]].some((g) => genres[1].has(g));
        }

        // Une alerte sur plusieurs mots (« ma demandé » → « ma demandée ») : le modèle corrige ce groupe à son idée, un mot
        // à la fois, puis la version dont tous les mots vont le mieux dans la phrase passe devant. S'y ajoute
        // celle où un accent suffit à l'accord : « la gène » → « la gêne », là où la règle n'a que « le gène ». On se trompe
        // d'accent bien plus souvent que d'article.
        function reclasserGroupe(p, alerte) {
            const pose = (s) => p.local.slice(0, alerte.start) + s + p.local.slice(alerte.end);
            const autour = (mots, longueur) => mots.filter((m) => m.jeton.fin >= alerte.start - 1 && m.jeton.debut <= alerte.start + longueur + 1);
            const accents = p.mots.filter((m) => !m.inconnu).flatMap((m) => m.gestes)
                .filter((g) => g.debut >= alerte.start && g.fin <= alerte.end && sansAccent(g.texte) === sansAccent(p.local.slice(g.debut, g.fin)))
                .map((g) => p.local.slice(alerte.start, g.debut) + g.texte + p.local.slice(g.fin, alerte.end)).filter(memeGenre);
            let sienne = p.local.slice(alerte.start, alerte.end);
            for (let tour = 0; tour < GROUPE_TOURS; tour++) {
                const fin = alerte.start + sienne.length;
                const gestes = lire(pose(sienne)).filter((m) => !m.inconnu && m.gestes.length).map((m) => ({ geste: m.gestes[0], ecart: m.gestes[0].note - m.garder }))
                    .filter(({ geste, ecart }) => ecart > 0 && geste.debut >= alerte.start && geste.fin <= fin).sort((a, b) => b.ecart - a.ecart);
                if (!gestes.length) {
                    break;
                }
                const { geste } = gestes[0];
                sienne = sienne.slice(0, geste.debut - alerte.start) + geste.texte + sienne.slice(geste.fin - alerte.start);
            }
            const ecrit = droite(p.local.slice(alerte.start, alerte.end));
            const versions = [...new Set([...alerte.suggestions.slice(0, GROUPE_VERSIONS), sienne, ...accents].map(droite))].filter((v) => v && v !== ecrit);
            const miennes = new Set(accents.map(droite));
            const notees = versions.map((v, rang) => {
                const mots = autour(lire(pose(v)), v.length);
                return { v, score: mots.reduce((n, m) => n + (m.inconnu ? R.groupeInconnu : Math.max(m.garder, -12)), 0) - R.groupeRang * Math.min(rang, 1) - (accents.length && !miennes.has(v) ? R.groupeArticle : 0) };
            });
            const tete = notees.sort((a, b) => b.score - a.score).map((x) => x.v);
            alerte.suggestions = [...new Set([...tete, ...alerte.suggestions.map(droite)])].slice(0, 5);
        }

        // --- Un passage : quelques phrases, jugées ensemble ---
        // Tout se joue dans le passage (positions comprises) : une correction n'y fait relire que lui, et un long texte
        // plein de fautes coûte autant de fois un passage, pas autant de fois le texte.
        function passage(texte, debut, fin, alertes) {
            const local = texte.slice(debut, fin);
            const ici = alertes.map((a) => ({ alerte: a, start: a.start - debut, end: a.end - debut }));
            const mots = lire(local, ici);
            return { debut, local, mots, ici, alertes: [], posees: [] };
        }

        function apresDeterminant(mots, mot) {
            const avant = mots[mots.indexOf(mot) - 1]?.jeton;
            return avant?.genre === "mot" && /^\p{Ll}/u.test(mot.jeton.mot) && getMorph(avant.bas).some((m) => /:D(?=[:/])/.test(m));
        }

        /** Les alertes des règles dans ce passage : contredites, elles tombent ; sinon, leurs propositions sont reclassées. */
        function jugerRegles(p) {
            const douteuses = [];
            let groupes = 0;
            for (const place of p.ici) {
                const { alerte, start, end } = place;
                const touches = JUGEES.has(alerte.kind) ? p.mots.filter((m) => m.jeton.debut < end && m.jeton.fin > start) : [];
                const seul = touches.length === 1 ? touches[0] : null;
                const locale = { ...alerte, start, end };
                if (seul && contradiction(p.local, locale, seul) > R.doute) {
                    douteuses.push(locale);
                }
                if (seul?.gestes.length) {
                    // Le même mot avec une majuscule (« bruxelles ») : la règle a la main. Sauf un prénom derrière
                    // un déterminant (« domine la coline ») : la colline passe devant ; pas un lieu (« la bretagne »).
                    const nomPropre = alerte.suggestions.filter((s) => egal(s) === egal(p.local.slice(start, end)));
                    if (!nomPropre.length) {
                        reclasser(locale, seul);
                    } else if (seul.inconnu && seul.gestes[0].note > -R.nette && apresDeterminant(p.mots, seul) && nomPropre.every((s) => getMorph(s).every((m) => /:M[12]/.test(m)))) {
                        locale.suggestions = alerte.suggestions.filter((s) => !nomPropre.includes(s));
                        reclasser(locale, seul);
                        locale.suggestions = [...locale.suggestions, ...nomPropre].slice(0, 5);
                    }
                }
                if (touches.length > 1 && touches.length <= GROUPE_MOTS && alerte.suggestions.length && ++groupes <= DOUTES_PAR_PASSAGE) {
                    reclasserGroupe(p, locale);
                }
                p.alertes.push(locale);
                if (locale.suggestions.length && JUGEES.has(alerte.kind) && !p.posees.some((x) => occupe(x, locale))) {
                    p.posees.push({ start, end, texte: locale.suggestions[0] });
                }
            }
            // Une alerte à demi contredite (« j'ai refusé de signé ») : le modèle relit la phrase où tout le reste est corrigé.
            for (const alerte of douteuses.slice(0, DOUTES_PAR_PASSAGE)) {
                const autres = p.posees.filter((x) => x.start !== alerte.start || x.end !== alerte.end);
                const { texte: relu, zones } = poser(p.local, autres);
                const decalage = zones.reduce((n, z) => (z.end <= alerte.start ? z.fin - z.end : n), 0);
                const deplacee = { ...alerte, start: alerte.start + decalage, end: alerte.end + decalage };
                const mot = (autres.length ? lire(relu) : p.mots).find((m) => m.jeton.debut < deplacee.end && m.jeton.fin > deplacee.start);
                if (mot && contradiction(relu, deplacee, mot) > R.veto) {
                    p.alertes.splice(p.alertes.indexOf(alerte), 1);
                    p.posees = autres;
                }
            }
        }

        /** Un tour de lecture : ajoute les fautes que seul le modèle voit, et rend leur nombre. */
        function chercher(p, ajouter, epargnes, dernier) {
            const { texte: corrige, zones } = poser(p.local, p.posees);
            const prises = [];
            for (const f of fautes(p.posees.length ? lire(corrige) : p.mots, ajouter)) {
                const place = ramener(zones, f.start, f.end);
                const absolue = place && { start: place.start + p.debut, end: place.end + p.debut };
                if (!place || p.alertes.some((m) => JUGEES.has(m.kind) && occupe(m, place)) || epargnes.some((m) => occupe(m, absolue))) {
                    continue;
                }
                // Deux fautes voisines trouvées ensemble : la plus sûre d'abord, l'autre se rejuge au tour suivant.
                if (!dernier && prises.some((x) => Math.abs(x.start - place.start) < R.voisine)) {
                    continue;
                }
                prises.push(place);
                p.alertes.push({
                    ...place, kind: "grammaire", detail: "modèle", message: expliquer(corrige.slice(f.start, f.end), f.geste),
                    suggestions: f.suggestions, rule: `aria_modele_${Object.keys(SORTE)[f.geste.sorte]}`,
                });
                p.posees.push({ ...place, texte: f.suggestions[0] });
            }
            return prises.length;
        }

        // Une faute certaine : une alerte de grammaire, ou un mot inconnu dont le modèle voit bien lequel était voulu.
        function certaines(p) {
            const nette = (alerte) => p.mots.some((m) => m.inconnu && m.jeton.debut < alerte.end && m.jeton.fin > alerte.start && m.gestes[0]?.note > -R.nette);
            return p.alertes.filter((m) => m.kind === "grammaire" || (m.kind === "orthographe" && nette(m))).length;
        }

        /** alertes : celles des règles ; epargnes : passages que les règles jugent justes. Renvoie la liste réunie, neuve. */
        function reunir(texte, alertes, epargnes = []) {
            reste = MOTS_PAR_VERIFICATION;
            const etendues = preparation.etendues(texte);
            const dedans = ([debut, fin]) => alertes.filter((a) => a.start >= debut && a.end <= fin);
            const passages = etendues.map((e) => passage(texte, ...e, dedans(e)));
            // (À cheval sur deux passages : l'alerte passe telle quelle.)
            const out = alertes.filter((a) => !etendues.some(([debut, fin]) => a.start >= debut && a.end <= fin));
            passages.forEach(jugerRegles);
            const total = passages.reduce((n, p) => n + p.mots.length, 0);
            for (let tour = 0; tour < R.tours; tour++) {
                const sures = passages.reduce((n, p) => n + certaines(p), 0);
                const ajouter = sures > 0 && sures * R.densite >= total ? R.ajouter : R.sobre;
                const nouvelles = passages.reduce((n, p) => n + chercher(p, ajouter, epargnes, tour === R.tours - 1), 0);
                if (!nouvelles) {
                    break;
                }
            }
            // Les propositions suivent l'apostrophe du texte : droite, sauf s'il n'emploie que la courbe.
            const courbe = texte.includes("’") && !texte.includes("'");
            for (const p of passages) {
                out.push(...p.alertes.map((a) => ({ ...a, start: a.start + p.debut, end: a.end + p.debut, suggestions: courbe ? a.suggestions.map((s) => s.replace(/'/g, "’")) : a.suggestions })));
            }
            return out.sort((a, b) => a.start - b.start);
        }

        return { reunir };
    }

    self.Arbitre = { create, REGLAGES };
})();
