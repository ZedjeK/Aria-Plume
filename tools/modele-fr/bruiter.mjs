// Glisse des fautes dans une phrase juste et note, mot par mot, ce qu'il faudrait choisir pour la réparer.
//
// Une faute n'est glissée que si la réparation figure parmi les formes possibles du mot écrit (tables.mjs) : le modèle
// ne peut choisir que ce que le moteur saura lui proposer.
import { casse, DEBUT, FIN, INCONNU, lireJson, lireTable, PREMIER_MOT } from "./commun.mjs";

/**
 * Ce que le modèle doit choisir à chaque place. Le code se traduit en colonne dans notes.py (fonction cible) :
 *   sans réponse attendue ; garder le mot ; la forme de rang r ; la fusion de rang r avec le mot suivant ;
 *   le petit mot de rang r oublié juste avant ; le mot de trop.
 */
const CIBLE = { aucune: -1, garder: 0, forme: (r) => 1 + r, fusion: (r) => 100 + r, oubli: (r) => 200 + r, deTrop: 300 };

const MOTS_MIN = 3;
const MOTS_MAX = 90;
const FUSIONS = 6;
const FUSIONS_GARDEES = 3e6;
// Les petits mots qu'on ajoute par mégarde se prennent parmi les premiers d'INSERTIONS : « de », « le », « que »…
const PETITS_MOTS_AJOUTES = 26;

const PERSONNES = /:([123][sp])/g;
const TEMPS = /:(?:Ip|Iq|If|K|Sp|Is|Sq|Q|Y|P)(?=[:/])/g;
const personnesDe = (lectures) => lectures.flatMap((lecture) => [...lecture.matchAll(PERSONNES)].map((trouvee) => trouvee[1]));
const tempsDe = (lectures) => lectures.join().match(TEMPS) ?? [];

/** taux : [[part de mots fautifs, part des phrases], …]. */
export function creerBruiteur(moteur, N, donnees, hasard, taux) {
    const { Candidats, candidats } = moteur;
    const { son, SORTE, SUPPRIMABLES } = Candidats;
    const { insertions, premiersOOV: apresLesFautes } = lireJson(donnees, "tables.json");
    const vocabulaire = lireJson(donnees, "vocab.json");
    candidats.apprendreSons(vocabulaire.formes.map(([forme]) => forme));

    // Formes possibles du mot n : les places debuts[n] à debuts[n + 1] de ces tables.
    const debuts = lireTable(donnees, "off", Uint32Array);
    const premiers = lireTable(donnees, "p1", Uint32Array);
    const seconds = lireTable(donnees, "p2", Uint32Array);
    const sortes = lireTable(donnees, "sorte", Uint8Array);
    const frequences = lireTable(donnees, "freq", Uint8Array);

    const texteDe = new Map([...N.numeros].map(([mot, numero]) => [numero, mot.toLowerCase()]));
    const inconnus = new Map(vocabulaire.noms.map((nom, i) => [nom, N.total + i]));
    const fautesDe = new Map(Object.entries(vocabulaire.juste));
    const rangDOubli = new Map(insertions.map((numero, i) => [numero, i]));
    const supprimables = new Set([...SUPPRIMABLES].map((mot) => N.deForme(mot)));

    const estUnMot = (numero) => numero >= PREMIER_MOT && numero < N.total;
    const auSort = (liste) => liste[Math.floor(hasard() * liste.length)];

    /** Rang de la forme (premier, second) parmi celles du mot écrit, ou -1. */
    function rangParmiLesFormes(ecrit, premier, second) {
        for (let k = debuts[ecrit]; k < debuts[ecrit + 1]; k++) {
            if (premiers[k] === premier && seconds[k] === second) {
                return k - debuts[ecrit];
            }
        }
        return -1;
    }

    const sons = new Map();
    function sonDe(numero) {
        let entendu = sons.get(numero);
        if (entendu === undefined) {
            const mot = texteDe.get(numero) ?? "";
            const entMuet = mot.endsWith("ent") && moteur.lectures(mot).some((lecture) => /:V/.test(lecture) && /:3p/.test(lecture));
            entendu = son(mot, entMuet);
            sons.set(numero, entendu);
        }
        return entendu;
    }

    /** Une autre forme du même mot, qui ne sonne pas pareil : on se trompe de personne plus que de temps. */
    function poidsDeFlexion(ecrit, juste) {
        const [lecturesEcrit, lecturesJuste] = [ecrit, juste].map((numero) => moteur.lectures(texteDe.get(numero) ?? ""));
        const [personnesEcrit, personnesJuste] = [personnesDe(lecturesEcrit), personnesDe(lecturesJuste)];
        if (!personnesJuste.length && !personnesEcrit.length) {
            return 0.6;
        }
        if (!personnesJuste.length || !personnesEcrit.length) {
            return 0.3;
        }
        const tempsJuste = tempsDe(lecturesJuste);
        const memeTemps = tempsDe(lecturesEcrit).some((temps) => tempsJuste.includes(temps));
        const memePersonne = personnesEcrit.some((personne) => personnesJuste.includes(personne));
        return memeTemps && !memePersonne ? 0.7 : 0.1;
    }

    /** À quel point on écrit `ecrit` pour `juste` : surtout ce qui s'entend pareil, et surtout un mot courant. */
    function poidsDeConfusion(ecrit, juste, sorte) {
        const frequence = frequences[ecrit] / 100;
        if (sorte === SORTE.flexionSon) {
            // On oublie une marque muette plus souvent qu'on n'en ajoute une.
            const lettresEnPlus = (texteDe.get(ecrit) ?? "").length - (texteDe.get(juste) ?? "").length;
            return 10 * (0.4 + frequence) * (lettresEnPlus < 0 ? 1.4 : lettresEnPlus > 0 ? 0.8 : 1);
        }
        if (sorte === SORTE.homophone) {
            if (frequence < 0.3) {
                return 0.1;
            }
            return sonDe(ecrit) === sonDe(juste) ? 6 * frequence * frequence : 0.4 * frequence * frequence;
        }
        if (sorte === SORTE.accent) {
            return 2.5 * frequence;
        }
        if (sorte === SORTE.frappe) {
            return 0.6 * frequence;
        }
        return poidsDeFlexion(ecrit, juste);
    }

    /**
     * Ce qu'on peut écrire à la place d'un mot juste : { choix: [{ premier, second, rang, poids }], total }. Les formes
     * voisines du mot juste servent ici à l'envers ; rang est celui du mot juste parmi les formes du mot écrit.
     */
    const confusionsConnues = new Map();
    function confusionsDe(juste) {
        const connues = confusionsConnues.get(juste);
        if (connues) {
            return connues;
        }
        const choix = [];
        let total = 0;
        for (let k = debuts[juste]; k < debuts[juste + 1]; k++) {
            const [premier, second, sorte] = [premiers[k], seconds[k], sortes[k]];
            let rang = -1;
            let poids = 0;
            if (second === 0) {
                rang = rangParmiLesFormes(premier, juste, 0);
                poids = rang < 0 ? 0 : poidsDeConfusion(premier, juste, sorte);
            } else if (sorte === SORTE.coupe) {
                poids = 5 * Math.min(frequences[premier], frequences[second]) / 100;
            }
            if (poids > 0.02) {
                choix.push({ premier, second, rang, poids });
                total += poids;
            }
        }
        const confusions = { choix, total };
        confusionsConnues.set(juste, confusions);
        return confusions;
    }

    function tirerUneConfusion({ choix, total }) {
        let reste = hasard() * total;
        for (const confusion of choix) {
            reste -= confusion.poids;
            if (reste <= 0) {
                return confusion;
            }
        }
        return choix.at(-1);
    }

    /** Ce que deux mots voisins ont pu vouloir dire, en un ou deux numéros : [[premier, second ou 0], …]. */
    const fusionsConnues = new Map();
    function fusionsDe(premier, second) {
        const cle = premier * 4194304 + second;                 // 4194304 = 2^22, au-dessus de tous les numéros
        let fusions = fusionsConnues.get(cle);
        if (!fusions) {
            fusions = candidats.pourDeux(texteDe.get(premier), texteDe.get(second))
                .map((forme) => Candidats.decouper(forme, N.estForme).map((jeton) => N.deForme(jeton.bas)))
                .filter((numeros) => numeros.length <= 2 && numeros.every((numero) => numero >= 0))
                .map((numeros) => [numeros[0], numeros[1] ?? 0]);
            if (fusionsConnues.size > FUSIONS_GARDEES) {
                fusionsConnues.clear();
            }
            fusionsConnues.set(cle, fusions);
        }
        return fusions;
    }
    const rangDeFusion = (premier, second, juste, suivant) => fusionsDe(premier, second).findIndex(([a, b]) => a === juste && b === suivant);

    /** Les numéros et les casses d'une phrase, ou null si elle ne convient pas à l'entraînement. */
    function numeroterLaPhrase(phrase) {
        const jetons = Candidats.decouper(phrase, N.estForme);
        if (jetons.length < MOTS_MIN || jetons.length > MOTS_MAX) {
            return null;
        }
        const types = [];
        let sansNumero = 0;
        for (const jeton of jetons) {
            let numero = N.deJeton(jeton);
            if (numero < 0) {
                numero = inconnus.get(jeton.bas) ?? INCONNU;
                if (jeton.mot === jeton.bas) {
                    sansNumero++;
                    // La phrase porte déjà une faute connue, et rien ne dit laquelle est la bonne correction.
                    if (numero >= N.total && numero < apresLesFautes) {
                        return null;
                    }
                }
            }
            types.push(numero);
        }
        // Trop de mots inconnus en minuscules : une autre langue, ou un texte mal écrit.
        return sansNumero > 1 + jetons.length / 25 ? null : { types, casses: jetons.map((jeton) => casse(jeton.mot)) };
    }

    function tirerLeTaux() {
        let reste = hasard();
        for (const [valeur, part] of taux) {
            reste -= part;
            if (reste <= 0) {
                return valeur;
            }
        }
        return 0;
    }

    let fautes = 0;

    /**
     * Récrit une phrase avec des fautes : { types, casses, cibles }, ou null si un mot oublié n'a plus de suivant pour
     * porter sa réparation. Chaque manière de fauter rend le nombre de mots justes qu'elle a consommés, 0 si elle ne
     * s'applique pas ; elles s'essaient dans l'ordre, et cet ordre fait partie du tirage.
     */
    function recrire({ types, casses }, tauxDeFautes) {
        const ecrits = { types: [DEBUT], casses: [0], cibles: [CIBLE.aucune] };
        let oubli = null;                                       // cible du mot oublié, que portera le mot suivant

        const ecrire = (numero, sonCasse, cible) => {
            ecrits.types.push(numero);
            ecrits.casses.push(sonCasse);
            ecrits.cibles.push(cible);
        };
        const ecrireJuste = (numero, sonCasse) => {
            ecrire(numero, sonCasse, oubli ?? CIBLE.garder);
            oubli = null;
        };
        // Un mot remplacé ne porte que sa propre réparation : l'oubli qui le précédait n'est plus signalé.
        const ecrireFaux = (numero, sonCasse, cible) => {
            ecrire(numero, sonCasse, cible);
            oubli = null;
        };

        function placer(i) {
            const juste = types[i];
            const saCasse = casses[i];
            const nom = texteDe.get(juste);
            const suivant = types[i + 1] ?? 0;
            const suiviDUnMot = estUnMot(suivant);
            const aDesFormes = estUnMot(juste) && debuts[juste + 1] > debuts[juste];

            // Une majuscule au milieu de la phrase annonce un nom propre : on n'y touche pas.
            const nomPropre = saCasse && i > 0 && types[i - 1] >= PREMIER_MOT;
            const intact = !estUnMot(juste) || !tauxDeFautes || nomPropre;
            if (intact || hasard() > tauxDeFautes * (aDesFormes ? 1.25 : 0.6)) {
                ecrireJuste(juste, saCasse);
                return 1;
            }

            // Deux mots écrits en un seul, ou autrement (« c'est » → ces, s'est).
            function confondreDeuxMots() {
                const fusions = fusionsDe(juste, suivant);
                if (!fusions.length || hasard() >= 0.8) {
                    return 0;
                }
                const [premier, second] = auSort(fusions);
                if (second === 0) {
                    const rang = rangParmiLesFormes(premier, juste, suivant);
                    if (rang < 0 || frequences[premier] <= 35) {
                        return 0;
                    }
                    ecrireFaux(premier, saCasse, CIBLE.forme(rang));
                } else {
                    const rang = rangDeFusion(premier, second, juste, suivant);
                    if (rang < 0) {
                        return 0;
                    }
                    ecrireFaux(premier, saCasse, CIBLE.fusion(rang));
                    ecrire(second, 0, CIBLE.aucune);
                }
                fautes++;
                return 2;
            }

            // Deux mots collés en un mot qui n'existe pas (« avecle »).
            function collerDeuxMots() {
                const collages = fautesDe.get(`${nom} ${texteDe.get(suivant)}`);
                if (!collages) {
                    return 0;
                }
                const colle = auSort(collages);
                const rang = rangParmiLesFormes(colle, juste, suivant);
                if (rang < 0) {
                    return 0;
                }
                ecrireFaux(colle, saCasse, CIBLE.forme(rang));
                fautes++;
                return 2;
            }

            function oublierLePetitMot() {
                const rang = rangDOubli.get(juste);
                if (rang === undefined || !suivant || oubli !== null) {
                    return 0;
                }
                fautes++;
                if (saCasse) {
                    ecrire(juste, saCasse, CIBLE.garder);       // en tête de phrase, l'oubli déplacerait la majuscule
                } else {
                    oubli = CIBLE.oubli(rang);
                }
                return 1;
            }

            // Un mot répété, ou un petit mot en trop.
            function ajouterUnMot() {
                ecrireJuste(juste, saCasse);
                if (hasard() < 0.6 && nom.length < 8) {
                    ecrire(juste, 0, CIBLE.deTrop);
                    fautes++;
                    return 1;
                }
                const petit = insertions[Math.floor(hasard() * PETITS_MOTS_AJOUTES)];
                if (supprimables.has(petit) && petit !== suivant) {
                    ecrire(petit, 0, CIBLE.deTrop);
                    fautes++;
                }
                return 1;
            }

            // Une faute d'orthographe ou de frappe inventée par fautes-ortho.mjs.
            function malOrthographier(tirage) {
                const graphies = nom.length > 2 ? fautesDe.get(nom) : null;
                if (!graphies || (tirage >= (nom.length > 5 ? 0.33 : 0.18) && aDesFormes)) {
                    return 0;
                }
                const graphie = auSort(graphies);
                const rang = rangParmiLesFormes(graphie, juste, 0);
                if (rang < 0) {
                    return 0;
                }
                ecrireFaux(graphie, saCasse, CIBLE.forme(rang));
                fautes++;
                return 1;
            }

            // Un mot du dictionnaire pour un autre : accord, homophone, accent, frappe, ou deux mots pour un.
            function confondre() {
                const confusions = confusionsDe(juste);
                if (!confusions.choix.length) {
                    ecrireJuste(juste, saCasse);
                    return 1;
                }
                const { premier, second, rang } = tirerUneConfusion(confusions);
                fautes++;
                if (second === 0) {
                    ecrireFaux(premier, saCasse, CIBLE.forme(rang));
                    return 1;
                }
                const rangFusion = rangDeFusion(premier, second, juste, 0);
                if (rangFusion < 0) {
                    ecrireJuste(juste, saCasse);
                    return 1;
                }
                ecrireFaux(premier, saCasse, CIBLE.fusion(rangFusion));
                ecrire(second, 0, CIBLE.aucune);
                return 1;
            }

            const tirage = hasard();
            return (suiviDUnMot && !casses[i + 1] && tirage < 0.75 && confondreDeuxMots())
                || (suiviDUnMot && tirage < 0.12 && collerDeuxMots())
                || (tirage > 0.93 && oublierLePetitMot())
                || (tirage > 0.905 && tirage <= 0.93 && ajouterUnMot())
                || malOrthographier(tirage)
                || confondre();
        }

        for (let i = 0; i < types.length;) {
            i += placer(i);
        }
        ecrire(FIN, 0, CIBLE.aucune);
        return oubli === null ? ecrits : null;
    }

    /** Pour chaque mot suivi d'un mot : ce que les deux ont pu vouloir dire ensemble, [place, premier, second, rang]. */
    function fusionsDeLaPhrase({ types }) {
        const fusions = [];
        for (let i = 1; i < types.length - 2; i++) {
            if (estUnMot(types[i]) && estUnMot(types[i + 1])) {
                fusionsDe(types[i], types[i + 1]).slice(0, FUSIONS).forEach(([premier, second], rang) => {
                    fusions.push([i, premier, second, rang]);
                });
            }
        }
        return fusions;
    }

    return {
        /** La phrase bruitée { types, casses, cibles, fusions }, ou null si elle ne convient pas. */
        bruiter(phrase) {
            const numerotee = numeroterLaPhrase(phrase);
            const ecrits = numerotee && recrire(numerotee, tirerLeTaux());
            return ecrits && { ...ecrits, fusions: fusionsDeLaPhrase(ecrits) };
        },
        get fautes() {
            return fautes;
        },
    };
}
