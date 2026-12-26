// L'éditeur de correction de l'application, joué à la souris et au clavier dans un vrai navigateur sans fenêtre : la page
// construite (interface/dist), sous la politique de sécurité de l'application, avec le vrai moteur. Seules les commandes de
// l'exe sont remplacées ; elles ont leurs essais en Rust.
//     npm --prefix interface run build ; node tests/interface/editeur.mjs      (CAPTURES=<dossier> pour des images)
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createAria } from "../../extension/core/index.js";
import { nodePlatform } from "../../extension/core/platform/node.js";
import { createService } from "../../extension/core/service.js";
import { attendre, jusqua, ouvrir } from "../extension/navigateur.mjs";

const RACINE = fileURLToPath(new URL("../../", import.meta.url));
const DIST = path.join(RACINE, "interface", "dist");
const CSP = JSON.parse(fs.readFileSync(path.join(RACINE, "appli", "tauri.conf.json"), "utf8")).app.security.csp;
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".woff": "font/woff" };
const TEXTE = "Bonjour à tous,\n\nSuite à la coupure de cette nuit, les serveur ont été redémarrés ce matin. J'ai verifier les sauvegardes : elles sont complètes. Le portail à retrouvé son fonctionnement normal.\n\nMerci à zorblax et à zorblax.";

let echecs = 0;
const verifier = (libelle, ok, detail = "") => {
    console.log(`${ok ? "OK   " : "ÉCHEC"} ${libelle}${detail === "" || ok ? "" : ` : ${typeof detail === "string" ? detail : JSON.stringify(detail)}`}`);
    echecs += ok ? 0 : 1;
};

// Ce que l'exe garderait dans reglages.json.
const reglages = { dictionary: [], ignored: [], disabledKinds: [], repetitions: false };
const notees = [];
let pret = true;
let panne = "";
const aria = createAria(nodePlatform);
const service = createService({ aria, getSettings: async (defauts) => ({ ...defauts, ...reglages }), saveValues: async () => {} });
const COMMANDES = {
    corriger: ({ texte, langue }) => {
        if (panne) {
            throw new Error(panne);
        }
        return service.check({ text: texte, lang: langue, personal: true });
    },
    synonymes: ({ mot, contexte, langue }) => service.synonyms({ word: mot, context: contexte, hint: langue }),
    etat_moteur: () => ({ pret, aTelecharger: [] }),
    lire_propres: () => ({ ...reglages, colors: { orthographe: "#ff5c7a", grammaire: "#ff8a1f", style: "#5c8bff" }, debounceMs: 200, glossary: [], keepTerms: [] }),
    ignorer_faute: ({ faute }) => void reglages.ignored.push(faute),
    ajouter_vocabulaire: ({ texte }) => {
        reglages.dictionary.push(texte);
        return { ajoutes: 1, deja: 0, remplaces: 0, refuses: 0 };
    },
    noter_corrections: ({ acceptees }) => void notees.push(...acceptees),
    restes_ancienne: () => ({ raccourci: false, demarrage: false }),
    socle_identite: () => ({ nom: "Plume", version: "0.0.0", promesse: "Essai", enFond: true, modules: [], recents: [] }),
    socle_lire_reglages: () => ({ format: 1, fond: { actif: false, vitesse: "lente", minimum: 1, maximum: 2 }, chercherMisesAJour: false, assistantVu: true, notifications: false, raccourcis: {}, fichiersRecents: 10, appli: {} }),
    socle_lire_taches: () => [],
    socle_lire_journal: () => [],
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

// Le pont de Tauri, et les prototypes gelés comme dans la fenêtre de l'application (freezePrototype).
const AVANT = `
window.__refus = [];
document.addEventListener("securitypolicyviolation", (e) => window.__refus.push(e.violatedDirective + " " + e.blockedURI));
let suivant = 1;
window.__TAURI_EVENT_PLUGIN_INTERNALS__ = { unregisterListener() {} };
window.__TAURI_INTERNALS__ = {
    metadata: { currentWindow: { label: "principale" }, currentWebview: { label: "principale", windowLabel: "principale" } },
    transformCallback: () => suivant++,
    unregisterCallback() {},
    convertFileSrc: (c) => c,
    async invoke(cmd, args) {
        if (cmd.startsWith("plugin:")) { return cmd.endsWith("|listen") ? suivant++ : null; }
        const r = await (await fetch("/appel", { method: "POST", body: JSON.stringify({ cmd, args }) })).json();
        if (r.ko) { throw r.ko; }
        return r.ok;
    },
};
Object.freeze(Object.prototype);`;

const nav = await ouvrir({ extension: false, servir, avant: AVANT, taille: [900, 600] });
const { evaluer, touche, cliquer, taper } = nav;
const ZONE = 'document.querySelector("textarea")';
const lireTexte = () => evaluer(`${ZONE}.value`);
const curseur = () => evaluer(`${ZONE}.selectionStart`);
const marques = () => evaluer('[...document.querySelectorAll("mark:not(.vise)")].map((m) => m.textContent)');
const fiche = () => evaluer(`(() => { const f = document.querySelector('[role="dialog"].fiche'); if (!f) return null; const c = (s) => [...f.querySelectorAll(s)].map((b) => b.lastChild.textContent.trim()); const r = f.getBoundingClientRect(), z = document.querySelector(".feuille").getBoundingClientRect(); return { nom: f.getAttribute("aria-label"), message: f.querySelector(".message")?.textContent ?? "", choix: c(".prendre"), actions: c(".actions button"), clavier: f.contains(document.activeElement), chiffres: getComputedStyle(f.querySelector("kbd") ?? f).display, dedans: r.left >= z.left && r.right <= z.right && r.top >= z.top - 1 && r.bottom <= z.bottom + 1 }; })()`);
const etat = () => evaluer('document.querySelector(".etat")?.textContent ?? ""');
const bilan = () => evaluer('document.querySelector(".bilan")?.textContent.trim() ?? ""');
const auTexte = () => evaluer(`document.activeElement === ${ZONE}`);
const centreDe = (selecteur, filtre = "true") => evaluer(`(() => { const e = [...document.querySelectorAll(${JSON.stringify(selecteur)})].find((e) => ${filtre}); if (!e) return null; const r = e.getClientRects()[0]; return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
const marque = (mot) => centreDe("mark", `e.textContent === ${JSON.stringify(mot)}`);
const bouton = (nom) => centreDe("button", `e.textContent.trim() === ${JSON.stringify(nom)}`);
const F8 = (maj = false) => touche("F8", "F8", 119, maj ? 8 : 0);
const chiffre = (n) => touche(String(n), `Digit${n}`, 48 + n, 0, { text: String(n) });
const annuler = () => touche("z", "KeyZ", 90, 2, { commands: ["undo"] });
const echap = () => touche("Escape", "Escape", 27);
const entree = () => touche("Enter", "Enter", 13, 0, { text: "\r" });
const ficheDe = (nom) => jusqua(async () => { const f = await fiche(); return f?.nom.endsWith(` : ${nom}`) && f; }, 4000);
const calme = (attendu) => jusqua(async () => JSON.stringify(await marques()) === JSON.stringify(attendu), 8000);
const remplir = async (texte) => {
    await evaluer(`${ZONE}.focus(); ${ZONE}.select(); 1`);
    await touche("Delete", "Delete", 46);
    await taper(texte);
};
const placer = (de, a = de) => evaluer(`${ZONE}.focus(); ${ZONE}.setSelectionRange(${de}, ${a}); 1`);
const photo = (nom) => process.env.CAPTURES && nav.photo(path.join(process.env.CAPTURES, `${nom}.png`));

try {
    await jusqua(() => evaluer(`!!${ZONE}`), 15000);
    verifier("l'application s'ouvre sur la correction, sans texte ni faute", await bilan() === "Rien à relire pour l'instant.", await bilan());
    await photo("ed-1-vide");

    // Le soulignement
    await placer(0);
    await taper(TEXTE);
    const FAUTES = ["serveur", "verifier", "à", "zorblax", "zorblax"];
    verifier("les fautes se soulignent", await calme(FAUTES), await marques());
    verifier("le bilan compte les fautes", await bilan() === "5 fautes", await bilan());
    for (const mot of ["serveur", "verifier"]) {
        await cliquer(await marque(mot));
        const place = await curseur();
        verifier(`le soulignement de « ${mot} » est sous son mot`, place >= TEXTE.indexOf(mot) && place <= TEXTE.indexOf(mot) + mot.length, place);
    }

    // À la souris
    let f = await ficheDe("verifier");
    verifier("un clic ouvre la fiche, le curseur reste dans le texte", f && f.choix.at(0) === "vérifié" && !f.clavier && f.chiffres === "none" && await auTexte(), f);
    verifier("la fiche tient dans la zone", f?.dedans === true, f);
    await photo("ed-2-fiche");
    await chiffre(7);
    verifier("un chiffre tapé là s'écrit dans le texte", (await lireTexte()).length === TEXTE.length + 1 && (await lireTexte()).includes("7") && await fiche() === null, await lireTexte());
    await annuler();
    await calme(FAUTES);
    await cliquer(await marque("verifier"));
    await ficheDe("verifier");
    await cliquer(await centreDe(".prendre", 'e.lastChild.textContent.trim() === "vérifié"'));
    verifier("un clic sur une proposition la pose", (await lireTexte()).includes("J'ai vérifié les") && await fiche() === null && await auTexte(), await lireTexte());
    verifier("la correction acceptée est comptée dans sa famille", notees.length === 1 && notees[0].famille === "orthographe", notees);
    await annuler();
    verifier("Ctrl+Z la retire", await lireTexte() === TEXTE, await lireTexte());
    await calme(FAUTES);
    await cliquer(await marque("à"), "right");
    verifier("un clic droit ouvre aussi la fiche", !!await ficheDe("à"));
    await echap();
    verifier("Échap la ferme", await fiche() === null && await auTexte());

    // Au clavier, du début à la fin
    await placer(0);
    await F8();
    f = await ficheDe("serveur");
    verifier("F8 ouvre la première faute et lui donne le clavier", f?.clavier && f.chiffres !== "none", f);
    await photo("ed-3-clavier");
    await F8();
    verifier("F8 passe à la suivante", (await ficheDe("verifier"))?.clavier);
    await F8(true);
    verifier("Maj+F8 revient", (await ficheDe("serveur"))?.clavier);
    await F8(true);
    verifier("et repart de la fin", (await ficheDe("zorblax"))?.clavier);
    await F8();
    await ficheDe("serveur");
    await chiffre(1);
    f = await ficheDe("verifier");
    verifier("un chiffre pose le mot et ouvre la faute suivante", (await lireTexte()).includes("les serveurs ont") && f?.clavier, f);
    await annuler();
    verifier("depuis la fiche, Ctrl+Z annule dans le texte", await lireTexte() === TEXTE && await auTexte(), await lireTexte());
    await calme(FAUTES);
    await placer(TEXTE.indexOf("verifier"));
    await F8();
    await ficheDe("verifier");
    await touche("ArrowRight", "ArrowRight", 39);
    const vise = await evaluer("document.activeElement.textContent");
    await entree();
    verifier("les flèches choisissent, Entrée pose", /vérifier/.test(vise) && (await lireTexte()).includes("J'ai vérifier les"), vise);
    await ficheDe("à");
    await chiffre(1);
    await ficheDe("zorblax");
    await touche("ArrowLeft", "ArrowLeft", 37);
    for (let i = 0; i < 6 && !/dictionnaire/.test(await evaluer("document.activeElement.textContent")); i++) {
        await touche("ArrowLeft", "ArrowLeft", 37);
    }
    await entree();
    verifier("« Ajouter au dictionnaire » retire tous ses soulignements", await jusqua(async () => !(await marques()).includes("zorblax"), 4000) && reglages.dictionary[0] === "zorblax", await marques());
    await attendre(600);
    verifier("et la relecture ne les ramène pas", !(await marques()).includes("zorblax"), await marques());

    // Ignorer, puis plus rien
    await remplir("Le flarnix tourne.");
    await calme(["flarnix"]);
    await F8();
    await ficheDe("flarnix");
    while (!/Ignorer/.test(await evaluer("document.activeElement.textContent"))) {
        await touche("ArrowRight", "ArrowRight", 39);
    }
    await entree();
    verifier("ignorer la dernière faute rend le clavier au texte", await jusqua(async () => await auTexte() && await fiche() === null, 3000) && reglages.ignored[0]?.word === "flarnix", reglages.ignored);
    verifier("et le dit", await jusqua(async () => /flarnix » ne sera plus signalé/.test(await etat()), 2000), await etat());
    verifier("le bilan le confirme", await jusqua(async () => await bilan() === "Aucune faute", 3000), await bilan());

    // Tout corriger
    await remplir(TEXTE);
    await calme(["serveur", "verifier", "à"]);
    await cliquer(await bouton("Tout corriger"));
    const corrige = await lireTexte();
    verifier("« Tout corriger » corrige tout d'un coup", corrige.includes("les serveurs ont") && corrige.includes("J'ai vérifié") && corrige.includes("Le portail a retrouvé"), corrige);
    verifier("et le dit", /3 corrections faites/.test(await etat()), await etat());
    await annuler();
    verifier("un seul Ctrl+Z annule tout", await lireTexte() === TEXTE, await lireTexte());

    // Les synonymes
    await remplir("Rapide, le serveur répond bien.");
    await placer(2);
    await touche("F7", "F7", 118, 8);
    f = await jusqua(async () => { const g = await fiche(); return g?.choix.length && g; }, 5000);
    verifier("Maj+F7 cherche les synonymes du mot", f?.nom === "Synonymes : Rapide" && f.clavier, f);
    await photo("ed-4-synonymes");
    const premier = f?.choix[0] ?? "";
    await chiffre(1);
    const attendu = premier.charAt(0).toUpperCase() + premier.slice(1);
    verifier("le synonyme choisi garde la majuscule", (await lireTexte()).startsWith(`${attendu}, le serveur`), await lireTexte());
    const mot = await evaluer(`(() => { const c = document.createRange(); const n = [...document.querySelector(".calque").childNodes].find((n) => n.nodeType === 3 && n.data.includes("répond")); const i = n.data.indexOf("répond"); c.setStart(n, i); c.setEnd(n, i + 6); const r = c.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
    await cliquer(mot);
    await cliquer(mot, "left", 2);
    verifier("un double-clic aussi", (await jusqua(async () => { const g = await fiche(); return g?.choix.length && g; }, 5000))?.nom === "Synonymes : répond", await fiche());
    await echap();

    // Un long texte
    const ligne = "Cette phrase est juste et ne demande rien à personne, même si elle est un peu longue pour cette fenêtre. ";
    await remplir(`${`${ligne.repeat(3)}\n`.repeat(40)}Les serveur dorment.\n`);
    verifier("un long texte se relit", await calme(["serveur"]), await marques());
    const enBas = () => evaluer(`(() => { const z = document.querySelector(".feuille"); return z.scrollTop > 0 && z.scrollHeight - z.scrollTop - z.clientHeight < 60 && document.querySelector("textarea").scrollTop === 0; })()`);
    verifier("ce qu'on colle à la fin reste visible", await enBas());
    for (let i = 0; i < 12; i++) {
        await entree();
    }
    await taper("Fin.");
    verifier("et ce qu'on y tape aussi", await enBas());
    await touche("Home", "Home", 36, 2, { commands: ["moveToBeginningOfDocument"] });
    verifier("le curseur qui remonte fait défiler", await jusqua(() => evaluer('document.querySelector(".feuille").scrollTop < 20'), 2000));
    await calme(["serveur"]);
    await evaluer('document.querySelector(".feuille").scrollTop = 0; 1');
    await placer(0);
    await F8();
    f = await ficheDe("serveur");
    verifier("F8 amène à l'écran une faute lointaine et sa fiche", f?.dedans && f.clavier, f);
    await photo("ed-5-long");
    await echap();
    await cliquer(await marque("serveur"));
    const long = await lireTexte();
    const ou = await curseur();
    verifier("son soulignement est encore sous son mot", ou >= long.indexOf("serveur dorment") && ou <= long.indexOf(" dorment"), ou);
    verifier("rien ne dépasse de la fenêtre", await evaluer("document.documentElement.scrollWidth <= innerWidth && document.querySelector('.page').scrollWidth <= document.querySelector('.page').clientWidth"));

    // Quitter la page, effacer
    await cliquer(await bouton("Accueil"));
    await jusqua(() => evaluer('/Traduire/.test(document.body.innerText)'), 3000);
    await cliquer(await bouton("Correction"));
    await jusqua(() => evaluer(`!!${ZONE}`), 5000);
    verifier("le texte est encore là au retour", await lireTexte() === long && await calme(["serveur"]));
    await cliquer(await bouton("Effacer"));
    verifier("« Effacer » vide le champ", await lireTexte() === "" && await calme([]));
    await annuler();
    verifier("et Ctrl+Z le remet", await lireTexte() === long);

    // Ce qui échoue
    panne = "le moteur s'est arrêté : réessaie, il redémarre";
    await remplir("Les serveur dorment.");
    verifier("une panne se dit, avec de quoi réessayer", await jusqua(async () => await bilan() === panne && !!await bouton("Réessayer"), 4000), await bilan());
    await photo("ed-6-panne");
    panne = "";
    await cliquer(await bouton("Réessayer"));
    verifier("et réessayer relit", await calme(["serveur"]), await marques());
    await remplir("a".repeat(50001));
    verifier("un texte démesuré le dit", await jusqua(async () => /dépasse/.test(await bilan()), 4000), await bilan());
    pret = false;
    await cliquer(await bouton("Accueil"));
    await cliquer(await bouton("Correction"));
    verifier("sans moteur, la page mène à l'Accueil", await jusqua(async () => !!await bouton("Aller à l'Accueil"), 3000));

    verifier("aucune ressource refusée par la politique de sécurité", (await evaluer("window.__refus")).length === 0, await evaluer("window.__refus"));
    verifier("aucune erreur dans la page", nav.erreurs.length === 0, nav.erreurs);
} catch (erreur) {
    verifier("essai interrompu", false, erreur.stack);
    await photo("ed-echec");
} finally {
    await nav.fermer();
    await aria.close();
}
process.exit(echecs ? 1 : 0);
