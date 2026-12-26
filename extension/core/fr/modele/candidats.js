// Aria Plume — ce qu'on a pu vouloir écrire à la place d'un mot juste ou faux, et le découpage du texte en mots.
//
// Pour chaque mot, la liste des formes que l'on confond avec lui : les autres formes du même mot (« mange » : manges,
// mangent, manger, mangé…), celles qui se prononcent pareil, celles qu'un accent ou une touche sépare, et les
// graphies en deux mots (« ces » : c'est, s'est). Le modèle de langue (reseau.js) les départage d'après la phrase.
// La même liste sert à l'entraînement (tools/modele-fr/) et à la correction : elles ne peuvent pas diverger.
//
// Script classique : chargé par importScripts dans le worker français. Il dépose self.Candidats.
(function () {
    // Pourquoi une forme est proposée. L'ordre compte : c'est le numéro que le modèle a appris.
    const SORTE = { garder: 0, flexionSon: 1, flexion: 2, homophone: 3, accent: 4, frappe: 5, coupe: 6, fusion: 7, orthographe: 8, insertion: 9, suppression: 10 };

    const ELISIONS = { "l'": "le", "d'": "de", "j'": "je", "m'": "me", "t'": "te", "s'": "se", "n'": "ne", "c'": "ce", "qu'": "que", "jusqu'": "jusque", "lorsqu'": "lorsque", "puisqu'": "puisque", "quoiqu'": "quoique", "quelqu'": "quelque", "presqu'": "presque" };
    const ELISION = /^(?:[cdjlmnst]|qu|jusqu|lorsqu|puisqu|quoiqu|quelqu|presqu)'/;
    const LIES = ["je", "tu", "il", "elle", "on", "nous", "vous", "ils", "elles", "ce", "le", "la", "les", "lui", "leur", "moi", "toi", "y", "en", "ci", "là", "même", "mêmes"];
    const LIE = new Map([...LIES.map((m) => [`-${m}`, m]), ["-t-il", "il"], ["-t-elle", "elle"], ["-t-on", "on"]]);
    const SUITE_LIEE = /^(.+?)(-t-(?:il|elle|on)|-(?:je|tu|ils?|elles?|on|nous|vous|ce|les?|la|lui|leur|moi|toi|y|en|ci|là|mêmes?)(?:-(?:les?|la|lui|leur|moi|toi|nous|y|en))?)$/;

    // Graphies en plusieurs mots qui sonnent comme un seul : [un mot, [les autres graphies]], lues dans les deux sens.
    const COUPES = [["ces", "c'est", "s'est"], ["ses", "c'est", "s'est"], ["sais", "c'est", "s'est"], ["sait", "c'est", "s'est"], ["ma", "m'a", "m'as"], ["ta", "t'a", "t'as"], ["la", "l'a", "l'as"], ["là", "l'a", "l'as"],
        ["mon", "m'ont"], ["ton", "t'ont"], ["mes", "m'est", "m'es", "m'ait"], ["tes", "t'es", "t'est", "t'ai"], ["les", "l'ai", "l'est", "l'ait"], ["des", "d'es"], ["nez", "n'est", "n'ai"], ["né", "n'est", "n'ai"],
        ["ni", "n'y"], ["si", "s'y"], ["dans", "d'en"], ["dent", "d'en"], ["quand", "qu'en"], ["quant", "qu'en"], ["camp", "qu'en"], ["sans", "s'en", "c'en"], ["sent", "s'en", "c'en"], ["sens", "s'en", "c'en"], ["cent", "s'en", "c'en"],
        ["tant", "t'en"], ["temps", "t'en"], ["tend", "t'en"], ["mens", "m'en"], ["ment", "m'en"], ["lent", "l'en"], ["quel", "qu'elle"], ["quelle", "qu'elle"], ["quels", "qu'elles"], ["quelles", "qu'elles"], ["qui", "qu'il", "qu'ils", "qu'y"], ["quille", "qu'il"],
        ["quelque", "quel que", "quelle que"], ["quelques", "quels que", "quelles que"], ["quoique", "quoi que"], ["plutôt", "plus tôt"], ["bientôt", "bien tôt"], ["aussitôt", "aussi tôt"], ["sitôt", "si tôt"], ["tantôt", "tant tôt"],
        ["davantage", "d'avantage", "d'avantages"], ["parce", "par ce"], ["lui", "l'huit"], ["non", "n'ont", "n'on"], ["nom", "n'ont"], ["on", "on n'"], ["son", "s'ont"], ["sont", "s'ont"], ["cela", "ce la"], ["ça", "s'a"], ["sa", "s'a", "ç'a"],
        ["peut-être", "peut être"], ["là-bas", "la bas"], ["là-dedans", "la dedans"], ["là-dessus", "la dessus"], ["là-dessous", "la dessous"], ["là-haut", "la haut"], ["s'il", "si il"], ["s'ils", "si ils"], ["qu'on", "qu'en"], ["qu'ont", "qu'on"], ["mis", "m'y"], ["mit", "m'y"], ["na", "n'a"], ["ya", "y a"], ["sil", "s'il"], ["auxquelles", "au quelles", "aux quelles"], ["auxquels", "au quels", "aux quels"], ["auquel", "au quel"], ["duquel", "du quel"], ["desquels", "des quels"], ["est-ce", "est ce"], ["va-t'en", "va t'en"], ["entrain", "en train"], ["surtout", "sur tout"], ["partout", "par tout"], ["pourquoi", "pour quoi"], ["afin", "à fin"], ["enfin", "en fin"], ["malgré", "mal gré"], ["bonheur", "bonne heure"], ["autour", "au tour"], ["alentour", "à l'entour"],
        ["autant", "au temps", "au tant"], ["aussi", "au si"], ["envers", "en vers"], ["ensemble", "en semble"], ["encore", "en corps"], ["emmène", "en mène"], ["environ", "en viron"], ["dailleurs", "d'ailleurs"], ["laquelle", "la quelle"], ["lequel", "le quel"],
        ["mieux", "m'y eux"], ["jet", "j'ai"], ["geai", "j'ai"], ["jais", "j'ai"], ["jeu", "j'eus"], ["cette", "c'était"], ["set", "c'est"], ["sept", "c'est"], ["saie", "c'est"], ["avoir", "à voir"], ["affaire", "à faire"], ["apart", "à part"], ["apeine", "à peine"], ["voila", "voilà"],
        ["alors", "à lors", "a lors"], ["acause", "à cause"], ["debout", "de bout"], ["depuis", "de puis"], ["dessous", "de sous"], ["dessus", "de sus"], ["delà", "de là"], ["deça", "de ça"], ["demain", "de main"], ["maintenant", "main tenant"], ["toujours", "tout jours", "tous jours"], ["beaucoup", "beau coup"], ["longtemps", "long temps"], ["quelquefois", "quelques fois"], ["autrefois", "autre fois"], ["parfois", "par fois"], ["toutefois", "toute fois", "toutes fois"], ["chacun", "chaque un"], ["quelqu'un", "quelque un"]];
    // Mots grammaticaux qu'on accorde ou qu'on échange entre eux.
    const FAMILLES = ["le la les l'", "un une des", "ce cet cette ces", "mon ma mes", "ton ta tes", "son sa ses", "notre nos", "votre vos", "leur leurs", "nôtre notre nôtres", "vôtre votre vôtres", "quel quelle quels quelles", "lequel laquelle lesquels lesquelles auquel",
        "auquel auxquels auxquelles duquel", "duquel desquels desquelles auquel", "tout toute tous toutes", "aucun aucune aucuns aucunes", "celui celle ceux celles", "il ils", "elle elles", "du des de", "de des du", "au aux à", "aux au eux", "quelque quelques", "même mêmes", "tel telle tels telles",
        "certain certaine certains certaines", "chacun chacune", "a à as", "à a", "ou où", "où ou", "et est ai es ait", "est et es ai ait", "es est et ai", "ai et est ait es", "ait ai est et aie", "on ont", "ont on", "son sont", "sont son", "ce se", "se ce", "ça sa", "sa ça", "ces ses", "ses ces sais sait", "la là", "là la",
        "mais mes met mets", "mes mais met", "peu peut peux", "peut peux peu", "peux peut peu", "quand quant", "quant quand", "près prêt prêts", "prêt près", "dans dent", "sans sang cent sent sens", "voir voire", "voire voir", "or hors", "hors or", "dû du due", "du dû", "sur sûr sûre", "sûr sur", "dont donc", "donc dont",
        "leur leurs lui", "leurs leur", "qui que", "que qui dont", "dont que", "cette cet sept", "fois foi foie", "tant temps tend", "temps tant tend", "trop tros", "entre antre", "censé sensé", "vers vert verre ver", "ont on", "si ci scie", "ci si", "ni nie", "y il", "été était étaient étais étaient étés", "était été étaient étais", "étaient était été",
        "au haut eau", "davantage avantage", "parce par", "car quart", "moi mois", "toi toit", "soi soit sois", "soit soi sois soient", "bien biens", "cela celle", "dès des", "des dès les", "pas pat", "puis puits", "c' s' ç'", "s' c'", "à de en chez sur dans par", "de à que en", "en à dans sur", "sur à dans", "dans à en sur", "aux les", "les aux", "le lui du", "lui le la", "du le de", "que dont qui où", "qui que dont", "pour à de", "par pour", "est a", "a est", "suis ai", "ai suis", "sommes avons", "avons sommes", "sont ont", "ont sont", "était avait", "avait était", "étaient avaient", "avaient étaient", "êtes avez", "avez êtes", "sera aura", "serait aurait", "être avoir", "avoir être", "bel beau belle", "beau bel", "nouvel nouveau nouvelle", "nouveau nouvel", "vieil vieux vieille", "vieux vieil", "aux au", "je j'", "ne n'", "me m'", "te t'", "de d'", "que qu'"];
    // Petits mots qu'on oublie, et qu'on propose devant un mot. L'ordre compte (numéro appris par le modèle).
    const INSERTIONS = ["de", "d'", "à", "le", "la", "l'", "les", "un", "une", "des", "du", "au", "en", "que", "qu'", "qui", "ne", "n'", "pas", "se", "s'", "est", "a", "et", "y", "il", "elle", "je", "j'", "tu", "on", "nous", "vous", "ce", "c'", "sur", "dans", "pour", "plus", "me", "m'", "te", "t'", "être", "avoir", "par", "avec", "ou", "ils", "sont", "ont", "ai", "si", "tout", "fait"];
    const SUPPRIMABLES = new Set([...INSERTIONS, "aussi", "très", "mais", "donc", "aux", "leur", "lui", "mon", "son", "ça", "bien"]);

    // Le son approché d'un mot : deux formes de même son se confondent bien plus souvent. « petit » et « petite » ne
    // sonnent pas pareil, « petite » et « petites » si. muetEnt : verbe à la 3e personne du pluriel (« aiment »).
    const SONS_ENTIERS = new Map(Object.entries({ est: "E", es: "E", et: "E", ai: "E", eu: "u", eus: "u", eut: "u", un: "I", il: "il", ils: "il", femme: "fam", femmes: "fam", sept: "sEt°", hier: "iEr", enfer: "Afer", hiver: "ivEr", hivers: "ivEr" }));
    // Les graphies d'un même son, dans l'ordre ; « ß » tient lieu du s qui ne sonne jamais z. « m » : un mot par ligne, tous
    // les mots du modèle se lisent d'un coup.
    const SONS = [
        [/[’']/g, ""], [/[œæ]/g, "e"], [/ph/g, "f"], [/sc(?=[eiyéèê])|ç|c(?=[eiyéèêë])|ss/g, "ß"], [/ch|sh/g, "S"], [/th/g, "t"], [/h/g, ""], [/qu|q|c/g, "k"],
        [/ge(?=[aoâôu])/g, "j"], [/gu(?=[eiyéèê])/g, "G"], [/g(?=[eiyéèê])/g, "j"], [/G/g, "g"], [/x(?=.)/g, "ks"],
        [/eau|au|ô/g, "o"], [/ou|où/g, "U"], [/oi|oî/g, "wa"], [/aî/g, "E"], [/eu/g, "2"], [/(?:ai|ei)(?![nm](?![aeiouyéèê°]))/g, "E"], [/[éèêë]/g, "E"],
        [/(?:ain|ein|in|un|yn|aim|im|ym)(?![aeiouyEUwnm2°])/g, "I"], [/(?:en|an|em|am)(?![aeiouyEUwnm2°])/g, "A"], [/(?:on|om)(?![aeiouyEUwnm2°])/g, "O"], [/([AIO])[gk]$/gm, "$1"],
        [/([aeiouyEUIAO2])s(?=[aeiouyEUIAO2°])/g, "$1z"], [/ß/g, "s"], [/ill/g, "y"], [/y/g, "i"], [/[âà]/g, "a"], [/[îï]/g, "i"], [/[ûùü]/g, "u"], [/e/g, "E"], [/([^°\n])\1+/g, "$1"], [/([lrfkmbgvj])°$/gm, "$1"],
        [/E°$/gm, "°"], [/([lrfkmbgvj])°$/gm, "$1"],
    ];
    const SONS_GARDES = 60000;
    const sonsConnus = new Map();
    function son(mot, muetEnt = false) {
        const cle = muetEnt ? `${mot}!` : mot;
        let entendu = sonsConnus.get(cle);
        if (entendu === undefined) {
            entendu = ecouter([[mot, muetEnt]])[0];
            if (sonsConnus.size >= SONS_GARDES) {
                sonsConnus.clear();
            }
            sonsConnus.set(cle, entendu);
        }
        return entendu;
    }
    /** Le son de chaque mot, [[mot, muetEnt], …]. Ensemble : trente fois moins de remplacements que mot par mot. */
    function ecouter(mots) {
        const sons = mots.map(([mot]) => SONS_ENTIERS.get(mot.toLowerCase()));
        let lignes = mots.filter((_, i) => !sons[i]).map(([mot, muetEnt]) => preparerSon(mot.toLowerCase(), muetEnt)).join("\n");
        for (const [graphie, valeur] of SONS) {
            lignes = lignes.replace(graphie, valeur);
        }
        const entendus = lignes.split("\n");
        let suivant = 0;
        return sons.map((entier) => entier ?? entendus[suivant++]);
    }
    // La fin du mot, qui décide de ce qui s'entend.
    function preparerSon(s, muetEnt) {
        if (/^(?:[^aeiouy]|qu)e$/.test(s)) {
            s = `${s}u`;                                        // le, de, que
        } else if (/^[^aeiouy]es$/.test(s)) {
            s = s.replace(/es$/, "é");                          // les, des
        } else if (muetEnt) {
            s = s.replace(/aient$/, "é").replace(/ent$/, "e");
        }
        if (/(?:..er|ez|ée?s?|ais?|ait|aient|et|è|ê[st]?|aies?)$/.test(s) && s !== "cher") {
            s = s.replace(/(?:er|ez|ée?s?|ais?|ait|aient|et|è|ê[st]?|aies?)$/, "é");
        } else if (/[^aeiouyéèêîïôûùà]es?$/.test(s)) {
            s = s.replace(/es?$/, "e°");                        // la consonne d'avant s'entend
        } else {
            s = s.replace(/([aeiouyéîïû])es?$/, "$1").replace(/[stdxzp]+$/, (f, i) => (i > 0 ? "" : f));
        }
        return s;
    }

    // Mots entiers malgré leur apostrophe ; au-delà de MOT_LONG lettres, plus rien n'est cherché dans le dictionnaire.
    const ENTIERS = /^(?:quelqu'une?|quelques-un|presqu'île|d'abord|d'accord)/;
    const MOT_LONG = 60;
    /** Découpe un texte : [{ mot, bas, debut, fin, genre }] ; genre : "mot", "nombre", "signe" ou "ligne". */
    function decouper(texte, valide) {
        const out = [];
        const motif = /(\p{L}[\p{L}\p{M}\p{N}]*(?:['’\-‑][\p{L}\p{M}\p{N}]+)*['’]?)|(\p{N}+(?:[.,:hH/ ]\p{N}+)*)|(\n)|([^\s\p{L}\p{N}])/gu;
        const pousser = (debut, fin, genre) => {
            const mot = texte.slice(debut, fin);
            out.push({ mot, bas: mot.toLowerCase().replace(/[’`]/g, "'").replace(/‑/g, "-"), debut, fin, genre });
        };
        // Un mot à apostrophes et traits d'union, morceau par morceau, de gauche à droite.
        const couper = (debut, fin) => {
            const attente = [[debut, fin]];
            while (attente.length) {
                const [de, a, genre] = attente.pop();
                if (genre) {
                    pousser(de, a, genre);
                    continue;
                }
                const bas = texte.slice(de, a).toLowerCase().replace(/[’`]/g, "'").replace(/‑/g, "-");
                const elide = ELISION.exec(bas);
                if (!/['-]/.test(bas)) {
                    pousser(de, a, "mot");
                } else if (elide && bas.length > elide[0].length && !(bas.length < 25 && ENTIERS.test(bas) && valide(bas))) {
                    pousser(de, de + elide[0].length, "mot");
                    attente.push([de + elide[0].length, a]);
                } else if (bas.length < MOT_LONG && (valide(bas) || valide(texte.slice(de, a)))) {
                    pousser(de, a, "mot");
                } else {
                    attente.push(...morceauxDe(bas, de, a).reverse());
                }
            }
        };
        // « dira-t-il », « dis-le-moi », « franco-allemand » : [début, fin, genre s'il n'y a plus rien à couper].
        function morceauxDe(bas, debut, fin) {
            const lie = bas.length < MOT_LONG ? SUITE_LIEE.exec(bas) : null;
            if (lie) {
                const suite = debut + lie[1].length;
                const deux = lie[2].startsWith("-t-") ? null : /^(-(?:les?|la|moi|toi|lui|nous|vous|t))(-.+)$/.exec(lie[2]);
                const milieu = deux ? suite + deux[1].length : suite;
                return [[debut, suite], ...(deux ? [[suite, milieu, "mot"]] : []), [milieu, fin, "mot"]];
            }
            const tiret = bas.indexOf("-");
            if (tiret > 0) {
                return [[debut, debut + tiret], [debut + tiret, debut + tiret + 1, "signe"], ...(debut + tiret + 1 < fin ? [[debut + tiret + 1, fin]] : [])];
            }
            const apostrophe = bas.indexOf("'");
            return apostrophe > 0 && apostrophe === bas.length - 1 && !ELISION.test(bas) ? [[debut, fin - 1, "mot"], [fin - 1, fin, "signe"]] : [[debut, fin, "mot"]];
        }
        for (const m of texte.matchAll(motif)) {
            const [debut, fin] = [m.index, m.index + m[0].length];
            m[1] ? couper(debut, fin) : pousser(debut, fin, m[2] ? "nombre" : m[3] ? "ligne" : "signe");
        }
        return out;
    }

    function create({ isValid, getMorph, conj, mfsp, phonet, known, commonness, coutDe }) {
        // Les mots courants rangés par leur son : « sabeaux » → sabots, « tousse » → toux.
        const parSon = new Map();
        let usuels = new Set();
        const muet3p = (m) => /ent$/.test(m) && getMorph(m).some((x) => /:V/.test(x) && /:3p/.test(x));
        function apprendreSons(courants) {
            parSon.clear();
            usuels = new Set(courants);
            const mots = courants.filter((m) => m.length > 1 && /^[a-zà-öø-ÿœ-]+$/.test(m));
            ecouter(mots.map((m) => [m, muet3p(m)])).forEach((cle, i) => {
                parSon.set(cle, [...(parSon.get(cle) ?? []), mots[i]]);
            });
        }
        /** Les mots courants de même son qu'un mot écrit, juste ou non, les plus proches d'abord. */
        function memeSon(bas) {
            if (bas.length < 3) {
                return [];
            }
            return (parSon.get(son(bas, muet3p(bas))) ?? [])
                .filter((m) => m !== bas && m.length > 1)
                .map((m) => [m, coutDe(bas, m, 4)])
                .filter(([, cout]) => cout < 4)
                .sort((a, b) => a[1] - commonness(a[0]) - b[1] + commonness(b[0]))
                .slice(0, 8)
                .map(([m]) => m);
        }

        const autres = new Map();
        const ajouterAutres = (mot, forme) => autres.set(mot, [...(autres.get(mot) ?? []), forme]);
        for (const [un, ...plusieurs] of COUPES) {
            for (const p of plusieurs) {
                ajouterAutres(un, [p, SORTE.coupe]);
            }
        }
        for (const famille of FAMILLES) {
            const [premier, ...reste] = famille.split(" ");
            for (const r of reste) {
                ajouterAutres(premier, [r, SORTE.homophone]);
            }
        }
        // En sens inverse : deux mots écrits pour un (« l'a » pour « la », « quoi que » pour « quoique »), et entre graphies en deux mots.
        const fusions = new Map();
        const parties = (forme) => decouper(forme, () => false).map((t) => t.bas);
        for (const [un, ...plusieurs] of COUPES) {
            for (const p of plusieurs) {
                const cle = parties(p).join(" ");
                fusions.set(cle, [...new Set([...(fusions.get(cle) ?? []), un, ...plusieurs.filter((q) => q !== p)])]);
            }
        }
        const lemmes = (morphs) => morphs.map((m) => m.slice(1, m.indexOf("/")));
        const PERSONNES = [":1s", ":2s", ":3s", ":1p", ":2p", ":3p"];

        function verbales(lemme, morph, visiter) {
            const temps = (morph.match(/:(?:Ip|Iq|Is|If|K|Sp|Sq|E)(?=[:/]|$)/g) ?? []).map((t) => (t === ":E" ? ":Ip" : t));
            const qui = PERSONNES.filter((p) => morph.includes(p));
            const cj = (t, p) => {
                const forme = conj.getConj(lemme, t, p);
                if (forme && forme !== lemme) {
                    visiter(forme, t, p);
                }
            };
            visiter(lemme, ":Y", "");
            for (const p of [":m:s", ":m:p", ":f:s", ":f:p"]) {
                cj(":Q", p);
            }
            for (const p of PERSONNES) {
                cj(temps[0] ?? ":Ip", p);
            }
            if (temps.length) {
                cj(":Ip", ":2p");
                for (const p of qui.length ? qui : [":3s"]) {
                    for (const t of [":Ip", ":Iq", ":If", ":K", ":Sp"]) {
                        cj(t, p);
                    }
                }
                cj(":Is", qui.includes(":3p") ? ":3p" : ":3s");
                cj(":Sq", ":3s");
            } else {
                for (const [t, p] of [[":Iq", ":1s"], [":Iq", ":3s"], [":Iq", ":3p"], [":Is", ":3s"], [":Is", ":1s"]]) {
                    cj(t, p);
                }
            }
            cj(":P", ":P");
        }

        function nominales(lemme, visiter) {
            const garde = (f) => {
                if (f && isValid(f) && lemmes(getMorph(f)).includes(lemme)) {
                    visiter(f);
                }
            };
            const pluriels = (f) => [`${f}s`, `${f}x`, f.replace(/a(?:il|l)$/, "aux"), ...(mfsp.getMiscPlural(f) ?? [])].filter((p) => p !== f);
            garde(lemme);
            pluriels(lemme).forEach(garde);
            for (const f of [...mfsp.getFemForm(lemme, false), ...mfsp.getFemForm(lemme, true), `${lemme}e`, `${lemme}es`]) {
                garde(f);
            }
        }

        const LETTRES = [..."abcdefghijklmnopqrstuvwxyzàâçéèêîôùû"];
        const ACCENTUEES = { a: "àâ", e: "éèêë", i: "îï", o: "ô", u: "ùûü", c: "ç", à: "aâ", â: "aà", é: "eèê", è: "eéê", ê: "eéè", ë: "e", î: "i", ï: "i", ô: "o", ù: "u", û: "u", ü: "u", ç: "c" };
        const cache = new Map();
        const COURTS = new Set("a à y ai as au ce de du en et eu il je la là le me ne ni on ou où pu sa se si su ta te tu un va vu ça ma".split(" "));

        /** Les formes voisines d'un mot du dictionnaire, en minuscules : [[forme, sorte, coût], …], sans le mot. */
        function pour(bas) {
            const deja = cache.get(bas);
            if (deja) {
                return deja;
            }
            const vues = new Map();
            const ajouter = (forme, sorte, cout = 0) => {
                if (forme && forme !== bas && !vues.has(forme)) {
                    vues.set(forme, [forme, sorte, cout]);
                }
            };
            const base = ELISIONS[bas] ?? LIE.get(bas) ?? bas;
            for (const [forme, sorte] of autres.get(bas) ?? []) {
                ajouter(forme, sorte);
            }
            if (base === bas) {
                const morphs = getMorph(bas);
                const muet = (f, p) => p === ":3p" && /ent$/.test(f);
                const ici = son(bas, morphs.some((m) => /:V/.test(m) && /:3p/.test(m)) && /ent$/.test(bas));
                const flexion = (f, t, p) => ajouter(f, son(f, muet(f, p)) === ici ? SORTE.flexionSon : SORTE.flexion);
                for (const morph of morphs) {
                    const lemme = morph.slice(1, morph.indexOf("/"));
                    if (/:V/.test(morph)) {
                        verbales(lemme, morph, flexion);
                    }
                    if (/:[NA]:/.test(morph) && !/:V/.test(morph)) {
                        nominales(lemme, flexion);
                    }
                }
                for (const f of phonet.getSimil(bas)) {
                    if (isValid(f)) {
                        ajouter(f.toLowerCase() === f ? f : f.toLowerCase(), SORTE.homophone);
                    }
                }
                if (bas.length > 1 && bas.length < 25) {
                    for (let i = 0; i < bas.length; i++) {
                        for (const a of ACCENTUEES[bas[i]] ?? "") {
                            const f = bas.slice(0, i) + a + bas.slice(i + 1);
                            if (isValid(f) && getMorph(f).some((m) => !/:1ś/.test(m))) {
                                ajouter(f, SORTE.accent);
                            }
                        }
                    }
                }
                for (const f of memeSon(bas)) {
                    ajouter(f, SORTE.homophone);
                }
                if (bas.length > 2 && bas.length < 7 && commonness(bas) < 0.55) {
                    for (const [f] of decoller(bas)) {
                        if (f.includes("'")) {
                            ajouter(f, SORTE.coupe);
                        }
                    }
                }
                if (bas.length > 2 && bas.length < 16) {
                    const proches = [];
                    const essai = (f) => {
                        if (f !== bas && !vues.has(f) && usuels.has(f) && f.length > 1 && isValid(f) && commonness(f) > 0.4) {
                            proches.push([f, coutDe(bas, f, 2) - commonness(f)]);
                        }
                    };
                    for (let i = 0; i <= bas.length; i++) {
                        essai(bas.slice(0, i) + bas.slice(i + 1));
                        if (i < bas.length - 1) {
                            essai(bas.slice(0, i) + bas[i + 1] + bas[i] + bas.slice(i + 2));
                        }
                        for (const l of LETTRES) {
                            essai(bas.slice(0, i) + l + bas.slice(i));
                            essai(bas.slice(0, i) + l + bas.slice(i + 1));
                        }
                    }
                    for (const [f] of proches.sort((a, b) => a[1] - b[1]).slice(0, 10)) {
                        ajouter(f, SORTE.frappe);
                    }
                }
            }
            const liste = [...vues.values()].slice(0, 44);
            if (cache.size > 20000) {
                cache.clear();
            }
            cache.set(bas, liste);
            return liste;
        }

        /** Ce que deux mots voisins ont pu vouloir dire en un seul, ou autrement : [forme, …]. */
        function pourDeux(a, b) {
            const out = [...(fusions.get(`${a} ${b}`) ?? [])];
            if (/^\p{L}+$/u.test(a) && /^\p{L}+$/u.test(b) && a.length + b.length > 4) {
                for (const f of [a + b, `${a}-${b}`]) {
                    if (isValid(f) && (f.includes("-") || commonness(f) > 0.3) && !out.includes(f)) {
                        out.push(f);
                    }
                }
            }
            // Verbe et pronom sans trait d'union : « peux tu », « dis moi ».
            if (LIE.has(`-${b}`) && getMorph(a).some((m) => /:V/.test(m) && /:(?:E|Ip|Iq|If|K|Is)(?=[:/])/.test(m))) {
                out.push(`${a}-${b}`);
            }
            return [...new Set(out)].slice(0, 6);
        }

        /** Deux mots collés, espace ou apostrophe oubliée : « jai » → j'ai, « avecle » → avec le. [[forme, coût], …] */
        function decoller(bas) {
            const out = [];
            const courant = (m) => (m.length > 2 ? known(m) : COURTS.has(m)) && isValid(m);
            for (let i = 1; i < bas.length; i++) {
                const [a, b] = [bas.slice(0, i), bas.slice(i)];
                if (ELISIONS[`${a}'`] && b.length > 1 && /^[aeiouyhàâéèêîôû]/.test(b) && isValid(b)) {
                    out.push([`${a}'${b}`, 0.5 - commonness(b)]);
                } else if (ELISIONS[`${a}'`] && b.length > 2 && !isValid(b)) {
                    memeSon(b).filter((m) => /^[aeiouyhàâéèêîôû]/.test(m)).slice(0, 2).forEach((m) => out.push([`${a}'${m}`, 1.2 - commonness(m)]));
                }
                if (ELISIONS[`${a}'`] && isValid(b)) {
                    continue;
                }
                if (courant(a) && courant(b)) {
                    out.push([`${a} ${b}`, 1.3 - commonness(a) * 0.5 - commonness(b) * 0.5]);
                }
            }
            return out.sort((x, y) => x[1] - y[1]).slice(0, 6);
        }

        return { pour, pourDeux, decoller, memeSon, apprendreSons };
    }

    self.Candidats = { create, decouper, son, SORTE, INSERTIONS, SUPPRIMABLES, ELISIONS, LIE };
})();
