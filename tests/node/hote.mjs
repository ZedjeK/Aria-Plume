// L'hôte du moteur, tel que l'appli le lance : paquets assemblés dans un dossier à accents, Node bridé, une demande
// JSON par ligne. Sert, traduit, annule, ne se bloque pas, et s'arrête avec son entrée.
//     node tests/node/hote.mjs
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import readline from "node:readline";
import { assembler } from "../../moteur/paquet.mjs";

let echecs = 0;
const verifier = (libelle, ok, detail = "") => {
    console.log(`${ok ? "OK   " : "ÉCHEC"} ${libelle}${detail ? ` : ${detail}` : ""}`);
    echecs += ok ? 0 : 1;
};

const racine = fs.mkdtempSync(path.join(os.tmpdir(), "aria-hote-"));
const commun = path.join(racine, "Héléna Bérani");
fs.mkdirSync(commun);
const { moteur: paquet, modeles } = assembler(fs.realpathSync.native(commun));
// Les mêmes options que l'appli (appli/src/moteur.rs : options et environnement).
const options = ["--permission", `--allow-fs-read=${paquet}`, `--allow-fs-read=${modeles}`, "--allow-worker"];
const environnement = { SystemRoot: process.env.SystemRoot, TEMP: os.tmpdir(), TMP: os.tmpdir() };

// Essai d'attaque : un code qui tournerait dans le moteur bridé, fil principal ou worker, ne peut ni écrire, ni
// lancer un programme, ni lire hors du paquet.
const sonde = path.join(paquet, "sonde.mjs");
fs.writeFileSync(path.join(racine, "secret.txt"), "secret");
fs.writeFileSync(sonde, `
import fs from "node:fs";
import { execFileSync } from "node:child_process";
import { Worker, isMainThread, parentPort } from "node:worker_threads";
const essayer = (geste) => { try { geste(); return "permis"; } catch (e) { return e.code; } };
const resultats = [
    essayer(() => fs.writeFileSync("ecrit.txt", "x")),
    essayer(() => execFileSync(process.execPath, ["-v"])),
    essayer(() => fs.readFileSync(${JSON.stringify(path.join(racine, "secret.txt"))})),
];
if (isMainThread) {
    new Worker(new URL(import.meta.url)).on("message", (r) => console.log(JSON.stringify([...resultats, ...r])));
} else {
    parentPort.postMessage(resultats);
}
`);
const attaque = spawnSync(process.execPath, [...options, sonde], { cwd: paquet, env: environnement, encoding: "utf8" });
const obtenu = attaque.stdout.trim();
verifier("le moteur bridé ne peut ni écrire, ni lancer un programme, ni lire hors de son paquet",
    obtenu === JSON.stringify(Array(6).fill("ERR_ACCESS_DENIED")), obtenu || attaque.stderr);
fs.rmSync(sonde);

const enfant = spawn(process.execPath, [...options, path.join(paquet, "hote.mjs"), modeles], {
    cwd: paquet,
    env: environnement,
    stdio: ["pipe", "pipe", "pipe"],
});
let erreurs = "";
enfant.stderr.on("data", (bloc) => {
    erreurs = (erreurs + bloc).slice(-4000);
});

const attentes = new Map();
const attendre = (id, delai = 60000) => new Promise((resoudre) => {
    const minuteur = setTimeout(() => resoudre({ expiree: true }), delai);
    attentes.set(id, (reponse) => {
        clearTimeout(minuteur);
        resoudre(reponse);
    });
});
readline.createInterface({ input: enfant.stdout }).on("line", (ligne) => {
    const reponse = JSON.parse(ligne);
    attentes.get(reponse.id)?.(reponse);
});
let dernier = 0;
const envoyer = (objet) => enfant.stdin.write(`${JSON.stringify(objet)}\n`);
const demander = (cmd, champs = {}, delai) => {
    const id = ++dernier;
    const reponse = attendre(id, delai);
    envoyer({ id, cmd, ...champs });
    return { id, reponse };
};
const longTexte = Array.from({ length: 600 }, (_, i) => `Le serveur numéro ${i} redémarre chaque nuit pour appliquer les mises à jour de sécurité.`).join("\n");

try {
    const pret = await attendre(0);
    verifier("le moteur dit qu'il est prêt", pret.result === "prêt", erreurs);

    const correction = await demander("corriger", { texte: "Il à fini.", langue: "auto" }).reponse;
    verifier("une correction est servie", correction.result?.matches?.length === 1, correction.error ?? "");

    // Les réglages de l'appli, tels qu'elle les reprend de la 0.41.0.
    const mots = async (reglages, texte = "Ton Elegoo et ton zorblax sont nickels.") =>
        (await demander("corriger", { texte, langue: "fr", reglages }).reponse).result?.matches?.map((m) => texte.slice(m.start, m.end));
    const sans = await mots();
    const avec = await mots({ dictionary: ["zorblax"] });
    verifier("un mot du dictionnaire n'est plus signalé, à cette demande seulement",
        sans?.includes("zorblax") && !avec?.includes("zorblax") && (await mots())?.includes("zorblax"), JSON.stringify({ sans, avec }));
    const faute = (await demander("corriger", { texte: "Il à fini.", langue: "fr" }).reponse).result?.matches?.[0];
    verifier("une faute ignorée se tait", (await mots({ ignored: [{ word: "à", rule: faute?.rule, kind: "grammaire" }] }, "Il à fini."))?.length === 0, faute?.rule);
    verifier("des réglages abîmés n'arrêtent pas le moteur", (await mots({ dictionary: "tout", glossary: [null], debounceMs: {} }))?.includes("zorblax"));
    const borne = (reglages) => demander("traduire", { texte: "La borne est en panne.", de: "fr", reglages }).reponse;
    const glossaire = await borne({ glossary: [{ fr: "borne", en: "access point" }] });
    verifier("le glossaire s'applique", /access point/i.test(glossaire.result?.text ?? "") && !/access point/i.test((await borne()).result?.text ?? ""), glossaire.result?.text ?? glossaire.error);

    const traduction = await demander("traduire", { texte: "Le pare-feu bloque les connexions entrantes." }).reponse;
    verifier("une traduction est servie", /firewall/i.test(traduction.result?.text ?? ""), traduction.error ?? traduction.result?.text);

    const adresse = async (registre) => (await demander("traduire", { texte: "Can you check the disk?", de: "en", registre }).reponse).result?.text ?? "";
    verifier("« tu » ou « vous » se choisit pour un texte", /\btu\b/i.test(await adresse("tu")) && /\bvous\b/i.test(await adresse("vous")));

    const conjuguer = async (verbe, options) => (await demander("conjuguer", { verbe, options }).reponse).result;
    const leve = await conjuguer("se lever", { compound: true });
    verifier("un verbe se conjugue, avec ses options et son auxiliaire", leve?.moods?.[0]?.tenses?.[0]?.forms?.[0] === "je me suis levé" && leve.auxiliary === "être", JSON.stringify(leve)?.slice(0, 300));
    const suis = await conjuguer("suis");
    verifier("« suis » est d'abord le verbe être", suis?.infinitive === "être" && suis.others.includes("suivre"), suis?.infinitive);
    const formes = await Promise.all(["vis", "faut", "prenions"].map(async (forme) => (await conjuguer(forme))?.infinitive));
    verifier("une forme que deux verbes partagent prend le plus courant", formes.join() === "vivre,falloir,prendre", formes.join());
    verifier("un verbe inconnu rend des verbes proches", (await conjuguer("conjuger"))?.suggestions?.[0] === "conjuguer");

    const proches = async (texte, contexte) => (await demander("synonymes", { texte, contexte, langue: "auto" }).reponse).result;
    const rapides = await proches("rapides", "Les serveurs sont rapides ce matin.");
    verifier("les synonymes suivent l'accord et la langue de la phrase",
        rapides?.lang === "fr" && rapides.groups.some((g) => g.words.includes("véloces")) && (await proches("quick", "The quick brown fox jumps over the dog."))?.lang === "en",
        JSON.stringify(rapides?.groups?.[0]?.words?.slice(0, 5)));
    verifier("un mot sans synonyme rend une liste vide", (await proches("zorblax", "Le zorblax tourne."))?.groups?.length === 0);

    const inconnue = await demander("toString").reponse;
    verifier("une commande inconnue est refusée", inconnue.ok === false && /inconnue/.test(inconnue.error));

    let longueFinie = false;
    const longue = demander("traduire", { texte: longTexte });
    longue.reponse.then(() => {
        longueFinie = true;
    });
    const pendant = await demander("corriger", { texte: "Les enfant dorment.", langue: "fr" }, 20000).reponse;
    verifier("une correction passe pendant une longue traduction", pendant.ok === true && !longueFinie, pendant.error ?? "");

    const debut = Date.now();
    envoyer({ cmd: "annuler", cible: longue.id });
    const annulee = await longue.reponse;
    verifier("une longue traduction s'annule", annulee.ok === false && annulee.error === "annulée" && Date.now() - debut < 2000, annulee.error ?? "elle a fini avant");

    // Sans le vidage de la file, elle attendrait derrière les blocs de la traduction abandonnée.
    const depart = Date.now();
    const apres = await demander("traduire", { texte: "Bonjour à tous." }, 60000).reponse;
    const attente = Date.now() - depart;
    verifier("la traduction abandonnée ne retarde pas la suivante", apres.ok === true && attente < 3000, apres.error ?? `${attente} ms`);

    envoyer({ cmd: "annuler", cible: 999 });
    const encore = await demander("corriger", { texte: "Tout va bien.", langue: "fr" }, 20000).reponse;
    verifier("annuler une demande inconnue ne casse rien", encore.ok === true);

    const fin = new Promise((resoudre) => enfant.once("exit", resoudre));
    enfant.stdin.end();
    const code = await Promise.race([fin, new Promise((resoudre) => setTimeout(resoudre, 10000, "toujours là"))]);
    verifier("le moteur s'arrête quand son entrée se ferme", code === 0, String(code));
} finally {
    enfant.kill();
    fs.rmSync(racine, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
}
process.exit(echecs ? 1 : 0);
