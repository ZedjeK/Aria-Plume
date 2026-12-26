// Pilote un navigateur Chromium du poste (Edge, Chrome, Chromium) avec l'extension chargée, par son protocole de
// débogage, sans aucun paquet à installer. Profil jetable, sans fenêtre : le navigateur de l'utilisateur n'est pas touché.
//     const nav = await ouvrir({ page: "<!doctype html>…" }); …; await nav.fermer();
// Sans extension, pour l'interface de l'application : { extension: false, servir: (demande, reponse) => …, avant: "script" }.
// NAVIGATEUR=<chemin de l'exe> pour en choisir un autre ; EXTENSION=<dossier> pour une autre version de l'extension 
// FENETRE=1 pour le voir travailler.
import { spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const EXTENSION = process.env.EXTENSION ?? fileURLToPath(new URL("../../extension", import.meta.url));
// Edge désinstallé laisse son moteur entier dans EdgeCore\<version> : il suffit.
const COEUR = "C:/Program Files (x86)/Microsoft/EdgeCore";
const CONNUS = [
    process.env.NAVIGATEUR,
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
    "C:/Program Files/Chromium/Application/chrome.exe",
    "/usr/bin/chromium",
    "/usr/bin/microsoft-edge",
    ...(fs.existsSync(COEUR) ? fs.readdirSync(COEUR).map((version) => `${COEUR}/${version}/msedge.exe`) : []),
];
export const attendre = (ms) => new Promise((fini) => setTimeout(fini, ms));
export async function jusqua(essai, ms = 20000, pas = 100) {
    for (const fin = Date.now() + ms; Date.now() < fin; await attendre(pas)) {
        const valeur = await essai();
        if (valeur) {
            return valeur;
        }
    }
    return null;
}

export async function ouvrir({ page, extension = true, servir = null, avant = "", taille = [1100, 900] }) {
    const exe = CONNUS.find((c) => c && fs.existsSync(c));
    if (!exe) {
        throw new Error("Aucun navigateur Chromium trouvé : donne son chemin dans NAVIGATEUR.");
    }
    const profil = fs.mkdtempSync(path.join(os.tmpdir(), "aria-plume-extension-"));
    const serveur = http.createServer((demande, reponse) => {
        if (servir) {
            servir(demande, reponse);
            return;
        }
        reponse.writeHead(200, { "content-type": "text/html; charset=utf-8" });
        reponse.end(page);
    });
    await new Promise((pret) => serveur.listen(0, "127.0.0.1", pret));
    const adresse = `http://127.0.0.1:${serveur.address().port}/`;
    const processus = spawn(exe, [
        ...(process.env.FENETRE ? [] : ["--headless=new"]), `--user-data-dir=${profil}`, "--remote-debugging-port=0", "--no-first-run", "--no-default-browser-check",
        "--disable-sync", "--disable-background-networking", `--window-size=${taille}`,
        ...(extension ? [`--disable-extensions-except=${EXTENSION}`, `--load-extension=${EXTENSION}`] : []), "about:blank",
    ], { stdio: ["ignore", "ignore", "pipe"] });
    let journal = "";
    processus.stderr.on("data", (d) => { journal += d; });
    const url = await jusqua(() => /DevTools listening on (ws:\S+)/.exec(journal)?.[1], 20000);
    if (!url) {
        processus.kill();
        throw new Error(`Le navigateur n'a pas démarré : ${journal.slice(0, 400)}`);
    }

    const ws = new WebSocket(url);
    await new Promise((ok, ko) => { ws.onopen = ok; ws.onerror = ko; });
    let numero = 0;
    const attentes = new Map();
    const ecoutes = [];
    ws.onmessage = ({ data }) => {
        const message = JSON.parse(data);
        if (message.id) {
            const { ok, ko } = attentes.get(message.id);
            attentes.delete(message.id);
            message.error ? ko(new Error(message.error.message)) : ok(message.result);
        } else {
            ecoutes.forEach((e) => e(message));
        }
    };
    const envoyer = (methode, params = {}, sessionId = undefined) => new Promise((ok, ko) => {
        attentes.set(++numero, { ok, ko });
        ws.send(JSON.stringify({ id: numero, method: methode, params, sessionId }));
    });

    const { targetId } = await envoyer("Target.createTarget", { url: "about:blank" });
    const { sessionId: onglet } = await envoyer("Target.attachToTarget", { targetId, flatten: true });
    const contextes = [];
    const erreurs = [];
    ecoutes.push(({ method, params, sessionId }) => {
        if (sessionId === onglet && method === "Runtime.executionContextCreated") {
            contextes.push(params.context);
        } else if (sessionId === onglet && method === "Runtime.executionContextsCleared") {
            contextes.length = 0;
        } else if (sessionId === onglet && method === "Runtime.exceptionThrown") {
            erreurs.push(params.exceptionDetails.exception?.description ?? params.exceptionDetails.text);
        }
    });
    const dire = (methode, params) => envoyer(methode, params, onglet);
    await dire("Runtime.enable");
    await dire("Page.enable");
    await dire("DOM.enable");
    if (!extension) {
        await dire("Emulation.setDeviceMetricsOverride", { width: taille[0], height: taille[1], deviceScaleFactor: 1, mobile: false });
        await dire("Page.addScriptToEvaluateOnNewDocument", { source: avant });
    }
    await dire("Page.navigate", { url: adresse });

    const evaluer = async (code, contextId = undefined, session = onglet) => {
        const { result, exceptionDetails } = await envoyer("Runtime.evaluate", { expression: code, contextId, awaitPromise: true, returnByValue: true }, session);
        if (exceptionDetails) {
            throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
        }
        return result.value;
    };
    // Le monde isolé du script de page : c'est lui qui voit les soulignements des zones éditables.
    const monde = extension && await jusqua(() => contextes.find((c) => c.auxData?.type === "isolated" && /^chrome-extension:/.test(c.origin)), 15000);
    if (extension && !monde) {
        throw new Error("L'extension ne s'est pas chargée dans la page.");
    }
    const dansExtension = (code) => evaluer(code, monde.id);

    // Les éléments de nos bulles et calques sont dans des arbres fermés : seul le protocole les traverse.
    async function trouver(racine, filtre) {
        const { root } = await dire("DOM.getDocument", { depth: -1, pierce: true });
        const trouves = [];
        const texteDe = (n) => (n.nodeType === 3 ? n.nodeValue : [...(n.children ?? []), ...(n.shadowRoots ?? [])].map(texteDe).join(""));
        const visiter = (n, dedans, cache) => {
            const attributs = Object.fromEntries((n.attributes ?? []).flatMap((v, i, l) => (i % 2 ? [] : [[v, l[i + 1]]])));
            const ici = dedans || n.localName === racine;
            const invisible = cache || (n.localName === racine && "hidden" in attributs);
            if (ici && !invisible && n.nodeType === 1 && filtre(n, attributs)) {
                trouves.push({ backendNodeId: n.backendNodeId, classe: attributs.class ?? "", texte: texteDe(n) });
            }
            [...(n.children ?? []), ...(n.shadowRoots ?? [])].forEach((enfant) => visiter(enfant, ici, invisible));
        };
        visiter(root, false, false);
        return trouves;
    }
    async function centre({ backendNodeId }) {
        const { model } = await dire("DOM.getBoxModel", { backendNodeId });
        const q = model.content;
        return { x: (q[0] + q[4]) / 2, y: (q[1] + q[5]) / 2, haut: q[1] };
    }
    async function cliquer({ x, y }, bouton = "left", fois = 1) {
        for (const type of ["mouseMoved", "mousePressed", "mouseReleased"]) {
            await dire("Input.dispatchMouseEvent", { type, x, y, button: type === "mouseMoved" ? "none" : bouton, buttons: type === "mousePressed" ? (bouton === "left" ? 1 : 2) : 0, clickCount: type === "mouseMoved" ? 0 : fois });
        }
    }
    const taper = (text) => dire("Input.insertText", { text });
    // plus : { text } pour une touche qui écrit, { commands: ["undo"] } pour un raccourci du champ.
    async function touche(key, code, virtuel, modifiers = 0, plus = {}) {
        for (const type of ["keyDown", "keyUp"]) {
            await dire("Input.dispatchKeyEvent", { type, key, code, windowsVirtualKeyCode: virtuel, modifiers, ...(type === "keyDown" ? plus : {}) });
        }
    }

    // Le service worker de l'extension, pour lancer une commande comme le menu ou un raccourci : open-panel,
    // translate-selection, synonyms.
    async function commander(commande) {
        const { targetInfos } = await envoyer("Target.getTargets");
        const travailleur = targetInfos.find((t) => t.type === "service_worker" && t.url === `${monde.origin}/background.js`);
        const { sessionId } = await envoyer("Target.attachToTarget", { targetId: travailleur.targetId, flatten: true });
        await evaluer(`chrome.tabs.query({}).then((l) => ariaOdl.sendToContent(l.find((t) => t.url === ${JSON.stringify(adresse)}).id, 0, ${JSON.stringify(commande)}))`, undefined, sessionId);
        await envoyer("Target.detachFromTarget", { sessionId });
    }
    async function photo(fichier) {
        const { data } = await dire("Page.captureScreenshot", { format: "png" });
        fs.writeFileSync(fichier, Buffer.from(data, "base64"));
    }
    async function fermer() {
        await envoyer("Browser.close").catch(() => {});
        await Promise.race([new Promise((fini) => processus.once("exit", fini)), attendre(5000)]);
        processus.kill();
        serveur.close();
        for (let essai = 0; essai < 20; essai++) {
            try {
                fs.rmSync(profil, { recursive: true, force: true });
                break;
            } catch {
                await attendre(250);  // le navigateur tient encore ses fichiers
            }
        }
    }
    const { product } = await envoyer("Browser.getVersion");
    return { produit: product, evaluer, dansExtension, trouver, centre, cliquer, taper, touche, commander, photo, fermer, erreurs };
}
