// L'interface construite de l'application (interface/dist), servie à un navigateur sans fenêtre sous sa politique de sécurité,
// avec le vrai moteur. Seules les commandes de l'exe sont remplacées ; elles ont leurs essais en Rust.
//     const { nav, service, fermer } = await ouvrirAppli({ reglages, commandes: ({ service }) => ({ … }) });
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createAria } from "../../extension/core/index.js";
import { nodePlatform } from "../../extension/core/platform/node.js";
import { createService } from "../../extension/core/service.js";
import { ouvrir } from "../extension/navigateur.mjs";

const RACINE = fileURLToPath(new URL("../../", import.meta.url));
const DIST = path.join(RACINE, "interface", "dist");
const CSP = JSON.parse(fs.readFileSync(path.join(RACINE, "appli", "tauri.conf.json"), "utf8")).app.security.csp;
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".woff": "font/woff" };

// Le pont de Tauri, et les prototypes gelés comme dans la fenêtre de l'application (freezePrototype).
const AVANT = `
window.__refus = [];
document.addEventListener("securitypolicyviolation", (e) => window.__refus.push(e.violatedDirective + " " + e.blockedURI));
let suivant = 1;
const rappels = new Map(), ecoutes = [];
// Un événement de l'exe, tel que Tauri le donne à ceux qui l'écoutent.
window.__emettre = (event, payload = null) => ecoutes.filter(([nom]) => nom === event).map(([, id]) => rappels.get(id)?.({ event, id, payload })).length;
window.__TAURI_EVENT_PLUGIN_INTERNALS__ = { unregisterListener() {} };
window.__TAURI_INTERNALS__ = {
    metadata: { currentWindow: { label: "principale" }, currentWebview: { label: "principale", windowLabel: "principale" } },
    transformCallback: (rappel) => { rappels.set(suivant, rappel); return suivant++; },
    unregisterCallback: (id) => void rappels.delete(id),
    convertFileSrc: (c) => c,
    async invoke(cmd, args) {
        if (cmd === "plugin:event|listen") { ecoutes.push([args.event, args.handler]); return suivant++; }
        if (cmd.startsWith("plugin:")) { return null; }
        const r = await (await fetch("/appel", { method: "POST", body: JSON.stringify({ cmd, args }) })).json();
        if (r.ko) { throw r.ko; }
        return r.ok;
    },
};
Object.freeze(Object.prototype);`;

/** `reglages` : ce que l'exe garderait dans reglages.json, lu à chaque demande. */
export async function ouvrirAppli({ reglages, commandes }) {
    const aria = createAria(nodePlatform);
    const service = createService({ aria, getSettings: async (defauts) => ({ ...defauts, ...reglages }), saveValues: async () => {} });
    const COMMANDES = {
        etat_moteur: () => ({ pret: true, aTelecharger: [] }),
        corriger: ({ texte, langue }) => service.check({ text: texte, lang: langue, personal: true }),
        synonymes: ({ mot, contexte, langue }) => service.synonyms({ word: mot, context: contexte, hint: langue }),
        traduire: ({ texte, langue, registre }) => service.translate({ text: texte, from: langue, register: registre }),
        conjuguer: ({ verbe, options }) => service.conjugate({ verb: verbe, options }),
        lire_propres: () => ({ colors: { orthographe: "#ff5c7a", grammaire: "#ff8a1f", style: "#5c8bff" }, debounceMs: 200, glossary: [], keepTerms: [], ...reglages }),
        restes_ancienne: () => ({ raccourci: false, demarrage: false }),
        socle_identite: () => ({ nom: "Plume", version: "0.0.0", promesse: "Essai", enFond: true, modules: [], recents: [] }),
        socle_lire_reglages: () => ({ format: 1, fond: { actif: false, vitesse: "lente", minimum: 1, maximum: 2 }, chercherMisesAJour: false, assistantVu: true, notifications: false, raccourcis: {}, fichiersRecents: 10, appli: {} }),
        socle_lire_taches: () => [],
        socle_lire_journal: () => [],
        ...commandes({ service }),
    };
    async function servir(demande, reponse) {
        const chemin = new URL(demande.url, "http://x").pathname;
        if (chemin === "/appel") {
            let corps = "";
            for await (const bloc of demande) {
                corps += bloc;
            }
            const { cmd, args } = JSON.parse(corps);
            try {
                const resultat = await COMMANDES[cmd]?.(args);
                reponse.end(JSON.stringify({ ok: resultat ?? null }));
            } catch (erreur) {
                reponse.end(JSON.stringify({ ko: erreur.message }));
            }
            return;
        }
        const fichier = path.join(DIST, chemin === "/" ? "index.html" : chemin);
        if (!fichier.startsWith(DIST) || !fs.existsSync(fichier)) {
            reponse.writeHead(404).end();
            return;
        }
        reponse.writeHead(200, { "content-type": TYPES[path.extname(fichier)] ?? "application/octet-stream", "content-security-policy": CSP });
        reponse.end(fs.readFileSync(fichier));
    }

    const nav = await ouvrir({ extension: false, servir, avant: AVANT, taille: [900, 600] });
    return { nav, service, fermer: async () => { await nav.fermer(); await aria.close(); } };
}
