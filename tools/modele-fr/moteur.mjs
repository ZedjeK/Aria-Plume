// Le moteur français de l'extension, chargé dans ce processus pour lire son dictionnaire et ses propositions.
//
// extension/core/fr/worker.js est fait pour un worker de navigateur. On lui en donne l'essentiel (XMLHttpRequest,
// importScripts, postMessage) dans un contexte isolé de Node, puis on y charge traits.js et candidats.js : ce sont les
// fichiers mêmes que la correction utilise, si bien que l'entraînement et la correction voient les mêmes formes.
import fs from "node:fs";
import vm from "node:vm";

const MOTEUR = new URL("../../extension/core/fr/", import.meta.url);
const lireTexte = (adresse) => fs.readFileSync(new URL(adresse), "utf8");

// Le worker lit ses dictionnaires de façon synchrone. Une demande en « arraybuffer » est celle de modele-fr.bin : elle
// reste sans réponse, car le modèle qu'on fabrique ne doit pas juger ses propres données.
class LectureDeFichier {
    open(methode, adresse) {
        this.adresse = adresse;
    }

    overrideMimeType() {}

    send() {
        this.status = 200;
        if (this.responseType !== "arraybuffer") {
            this.responseText = lireTexte(this.adresse);
        }
    }
}

function creerContexte() {
    const muet = () => {};
    const contexte = {
        console: { log: muet, info: muet, debug: muet, warn: muet, error: console.error },
        URL,
        TextEncoder,
        TextDecoder,
        performance,
        setTimeout,
        clearTimeout,
        XMLHttpRequest: LectureDeFichier,
        location: new URL("worker.js", MOTEUR),
        postMessage: muet,
    };
    contexte.self = contexte;
    vm.createContext(contexte);
    contexte.importScripts = (...adresses) => {
        for (const adresse of adresses) {
            executer(contexte, new URL(adresse, contexte.location));
        }
    };
    return contexte;
}

function executer(contexte, adresse) {
    vm.runInContext(lireTexte(adresse), contexte, { filename: adresse.href });
}

/**
 * Charge le moteur et rend ce que la fabrication lui demande :
 *   Candidats, Traits : les modules partagés ; candidats : les formes possibles d'un mot (candidats.js) ;
 *   estValide(mot), lectures(mot), frequence(mot) : le dictionnaire (frequence : de 0, inconnu, à 1, très courant) ;
 *   proposer(mot, candidats) : corrections d'un mot inconnu, [[forme, coût], …], par modelProposals de worker.js ;
 *   evaluer(code) : pour le reste.
 */
export function ouvrirMoteur() {
    const contexte = creerContexte();
    executer(contexte, contexte.location);
    const evaluer = (code) => vm.runInContext(code, contexte);
    evaluer("init()");
    for (const module of ["candidats", "traits"]) {
        executer(contexte, new URL(`modele/${module}.js`, MOTEUR));
    }
    // Les mêmes branchements que loadModel, dans worker.js. Les deux budgets limitent les recherches longues par
    // vérification ; ici chaque mot a droit au sien, comme s'il était seul dans son texte.
    const outils = evaluer(`({
        estValide: (mot) => spellChecker.isValid(mot),
        lectures: (mot) => spellChecker.getMorph(mot),
        frequence: (mot) => commonness(mot),
        candidats: Candidats.create({
            isValid: (mot) => spellChecker.isValid(mot), getMorph: (mot) => spellChecker.getMorph(mot), conj, mfsp, phonet,
            known: (mot) => AriaFrequences.known(mot), commonness, coutDe: Proches.coutDe,
        }),
        proposer: (mot, candidats) => {
            editCandidatesBudget = MAX_EDIT_CANDIDATES_WORDS;
            nearBudget = MAX_EDIT_CANDIDATES_WORDS;
            return modelProposals(mot, candidats);
        },
    })`);
    return { ...outils, Candidats: contexte.Candidats, Traits: contexte.Traits, evaluer };
}
