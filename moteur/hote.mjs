// Aria Plume — l'hôte du moteur : le moteur de correction et de traduction (core/), lancé à part sous Node par
// l'appli. Une demande JSON par ligne sur l'entrée standard, une réponse JSON par ligne sur la sortie standard :
//     → { "id": 1, "cmd": "corriger", "texte": "…", "langue": "auto", "reglages": { "dictionary": ["Elegoo"] } }
//     ← { "id": 1, "ok": true, "result": { … } }  ou  { "id": 1, "ok": false, "error": "…" }
// « reglages » est facultatif : ceux de l'appli, sous les noms de core/shared/settings.js, revérifiés ici.
// « annuler » (avec « cible ») abandonne une demande en cours. Rien n'est écrit sur le disque ni envoyé sur le
// réseau. L'entrée coupée (appli fermée), l'hôte s'arrête.
//
//     node hote.mjs <dossier des modèles de traduction>
// Il tourne depuis le paquet assemblé par paquet.mjs, où core/ est à côté de lui.

import path from "node:path";
import readline from "node:readline";
import { pathToFileURL } from "node:url";

const [{ createAria }, { nodePlatform }, { createService }, { sanitize }] = await Promise.all(
    ["core/index.js", "core/platform/node.js", "core/service.js", "core/shared/settings.js"].map((chemin) => import(new URL(chemin, import.meta.url))),
);

// La sortie standard ne porte que les réponses : ce que le moteur journalise part sur la sortie d'erreur.
console.log = console.info = console.debug = (...parties) => console.error(...parties);

const aria = createAria(nodePlatform, { models: pathToFileURL(path.join(process.argv[2], "registry.json")).href });
// Chaque demande porte ses réglages : changés dans l'appli, ils valent dès la suivante.
function serviceAvec(reglages) {
    const lus = sanitize(reglages);
    const getSettings = async (defauts) => Object.fromEntries(Object.entries(defauts).map(([cle, defaut]) => [cle, lus[cle] ?? defaut]));
    return createService({ aria, getSettings, saveValues: async () => {} });
}

const travail = (id) => `hote-${id}`;

const COMMANDES = {
    corriger: (d) => serviceAvec(d.reglages).check({ text: String(d.texte ?? ""), lang: d.langue ?? "auto", personal: true }),
    // « contexte » : le texte autour du mot, qui dit sa langue mieux que lui.
    synonymes: (d) => serviceAvec(d.reglages).synonyms({ word: d.texte, context: String(d.contexte ?? ""), hint: d.langue }),
    // « registre » : « tu » ou « vous » pour ce texte ; sans lui, celui des réglages.
    traduire: (d) => serviceAvec(d.reglages).translate({ text: String(d.texte ?? ""), from: d.de ?? "auto", register: d.registre, jobId: travail(d.id) }),
    conjuguer: (d) => serviceAvec(d.reglages).conjugate({ verb: d.verbe, options: d.options }),
};

// Les demandes en cours, et de quoi abandonner chacune.
const enCours = new Map();
const repondre = (objet) => process.stdout.write(`${JSON.stringify(objet)}\n`);

// Retire de la file les blocs pas encore traduits. Un second passage rattrape ceux qui n'y étaient pas encore
// (moteur de traduction en cours de chargement) ; le bloc déjà en route se termine, sa réponse est jetée.
function viderLaFile(id) {
    const vider = () => aria.cancelTranslation(travail(id)).catch(() => {});
    vider();
    setTimeout(vider, 1000).unref();
}

async function servir(demande) {
    const { id, cmd } = demande;
    const commande = Object.hasOwn(COMMANDES, cmd) ? COMMANDES[cmd] : null;
    if (!commande) {
        throw new Error(`commande inconnue : ${cmd}`);
    }
    const abandon = new Promise((_, refuser) => {
        enCours.set(id, () => {
            refuser(new Error("annulée"));
            viderLaFile(id);
        });
    });
    try {
        return await Promise.race([commande(demande), abandon]);
    } finally {
        enCours.delete(id);
    }
}

const entree = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
entree.on("line", async (ligne) => {
    let demande;
    try {
        demande = JSON.parse(ligne);
        if (demande.cmd === "annuler") {
            enCours.get(demande.cible)?.();
            return;
        }
        repondre({ id: demande.id, ok: true, result: await servir(demande) });
    } catch (erreur) {
        repondre({ id: demande?.id ?? null, ok: false, error: String(erreur?.message ?? erreur) });
    }
});
entree.on("close", async () => {
    // Un moteur qui refuse de se fermer ne doit pas survivre à l'appli.
    setTimeout(() => process.exit(0), 3000).unref();
    await aria.close();
    process.exit(0);
});
repondre({ id: 0, ok: true, result: "prêt" });
