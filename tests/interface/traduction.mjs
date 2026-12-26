// Les pages Traduction et Conjugaison de l'application, jouées dans un vrai navigateur sans fenêtre avec le vrai moteur.
//     npm --prefix interface run build ; node tests/interface/traduction.mjs      (CAPTURES=<dossier> pour des images)
import path from "node:path";
import { attendre, jusqua } from "../extension/navigateur.mjs";
import { ouvrirAppli } from "./appli.mjs";

const FR = "Bonjour Sarah,\nLa fenêtre de maintenance commence jeudi. Le commutateur du deuxième étage sera remplacé, et le cluster Proxmox redémarrera.\nPense à enregistrer ton travail.";
let echecs = 0;
const verifier = (libelle, ok, detail = "") => {
    console.log(`${ok ? "OK   " : "ÉCHEC"} ${libelle}${detail === "" || ok ? "" : ` : ${typeof detail === "string" ? detail : JSON.stringify(detail)}`}`);
    echecs += ok ? 0 : 1;
};

const reglages = { dictionary: [], ignored: [], disabledKinds: [], repetitions: false, glossary: [{ fr: "fenêtre de maintenance", en: "maintenance window" }, { fr: "commutateur", en: "switch" }], keepTerms: ["Proxmox"] };
let pret = true;
let panne = "";
const { nav, fermer } = await ouvrirAppli({
    reglages,
    commandes: ({ service }) => ({
        etat_moteur: () => ({ pret, aTelecharger: [] }),
        traduire: ({ texte, langue, registre }) => {
            if (panne) {
                throw new Error(panne);
            }
            return service.translate({ text: texte, from: langue, register: registre });
        },
    }),
});
const { evaluer, touche, cliquer, taper } = nav;
const GAUCHE = 'document.querySelector("[aria-label=\'Texte de gauche\']")';
const DROITE = 'document.querySelector("[aria-label=\'Texte de droite\']")';
const lire = (zone) => evaluer(`${zone}.value`);
const centreDe = (selecteur, filtre = "true") => evaluer(`(() => { const e = [...document.querySelectorAll(${JSON.stringify(selecteur)})].find((e) => ${filtre}); if (!e) return null; const r = e.getClientRects()[0]; return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
const bouton = (nom) => centreDe("button", `e.textContent.trim() === ${JSON.stringify(nom)} && !e.disabled`);
const bilan = () => evaluer('document.querySelector(".bilan")?.textContent.trim() ?? ""');
const marques = (volet) => evaluer(`[...document.querySelectorAll(".volet")][${volet}] ? [...[...document.querySelectorAll(".volet")][${volet}].querySelectorAll("mark")].map((m) => m.textContent) : []`);
const titres = () => evaluer('[...document.querySelectorAll(".volet .titre")].map((t) => t.textContent)');
const remplir = async (zone, texte) => {
    await evaluer(`${zone}.focus(); ${zone}.select(); 1`);
    await touche("Delete", "Delete", 46);
    await taper(texte);
};
const choisir = (nom, valeur) => evaluer(`(() => { const s = document.querySelector("select[aria-label='${nom}']"); s.value = ${JSON.stringify(valeur)}; s.dispatchEvent(new Event("change", { bubbles: true })); })()`);
const calme = (motif) => jusqua(async () => motif.test(await bilan()), 20000);
const sansDebord = () => evaluer("document.documentElement.scrollWidth <= innerWidth && document.querySelector('.page').scrollWidth <= document.querySelector('.page').clientWidth && document.querySelector('.page').scrollHeight <= document.querySelector('.page').clientHeight + 1");
const photo = (nom) => process.env.CAPTURES && nav.photo(path.join(process.env.CAPTURES, `${nom}.png`));

try {
    // La traduction
    await jusqua(async () => !!await bouton("Traduction"), 15000);
    await cliquer(await bouton("Traduction"));
    await jusqua(() => evaluer(`!!${GAUCHE}`), 5000);
    verifier("la page s'ouvre vide", await bilan() === "Rien à traduire pour l’instant.", await bilan());
    await photo("tr-1-vide");
    await remplir(GAUCHE, FR);
    verifier("écrire à gauche traduit à droite", await calme(/mots$/) && /maintenance window starts/i.test(await lire(DROITE)), await lire(DROITE));
    verifier("chaque côté dit sa langue", JSON.stringify(await titres()) === '["ton texte · français","traduction · anglais"]', await titres());
    verifier("les termes du vocabulaire sont marqués des deux côtés", (await marques(0)).join() === "fenêtre de maintenance,commutateur,Proxmox" && (await marques(1)).join() === "maintenance window,switch,Proxmox", [await marques(0), await marques(1)]);
    verifier("et la marque se voit", !/^rgba\(0, 0, 0, 0\)$|transparent/.test(await evaluer('getComputedStyle(document.querySelector(".volet mark")).backgroundColor')), await evaluer('getComputedStyle(document.querySelector(".volet mark")).backgroundColor'));
    verifier("et comptés", /^3 termes de ton vocabulaire/.test(await bilan()), await bilan());
    const alignes = await evaluer(`(() => { const v = document.querySelector(".volet"); const c = v.querySelector(".calque"), t = v.querySelector("textarea"); return [c.clientWidth, t.clientWidth, c.scrollHeight, t.scrollHeight]; })()`);
    verifier("les marques sont sous leurs mots", alignes[0] === alignes[1] && Math.abs(alignes[2] - alignes[3]) <= 1, alignes);
    verifier("la page tient dans la petite fenêtre", await sansDebord());
    await photo("tr-2-traduit");

    // La relecture
    await cliquer(await bouton("Relire en français"));
    const ecarts = () => evaluer('[...document.querySelectorAll(".retour mark")].map((m) => m.textContent)');
    verifier("la relecture marque ce qui a bougé", await jusqua(async () => (await ecarts()).some((e) => /étape/.test(e)), 10000), await ecarts());
    verifier("elle reprend le ton du texte", /\bton travail/.test(await evaluer('document.querySelector(".retour").textContent')), await evaluer('document.querySelector(".retour").textContent'));
    verifier("et la page tient encore", await sansDebord());
    await photo("tr-3-relecture");
    await cliquer(await bouton("Masquer"));
    verifier("« Masquer » la referme", await evaluer('!document.querySelector(".relecture")'));

    // Dans l'autre sens
    await remplir(DROITE, "Can you check the disk space before you leave?");
    verifier("écrire à droite traduit à gauche", await calme(/9 mots$/) && /espace disque/.test(await lire(GAUCHE)), await lire(GAUCHE));
    await choisir("Tutoiement ou vouvoiement", "vous");
    verifier("« vous » se choisit pour ce texte", await jusqua(async () => /vous/i.test(await lire(GAUCHE)), 10000), await lire(GAUCHE));
    await choisir("Tutoiement ou vouvoiement", "tu");
    verifier("« tu » aussi", await jusqua(async () => /\btu\b/i.test(await lire(GAUCHE)), 10000), await lire(GAUCHE));
    await cliquer(await bouton("Reprendre mon texte"));
    verifier("« Reprendre mon texte » rend celui qui a été remplacé", await lire(GAUCHE) === FR && await calme(/mots$/) && /maintenance window/.test(await lire(DROITE)), await lire(GAUCHE));
    const avant = [await lire(GAUCHE), await lire(DROITE)];
    await cliquer(await bouton("⇄"));
    verifier("⇄ échange les deux textes", await lire(GAUCHE) === avant[1] && await lire(DROITE) === avant[0]);

    // Un long texte
    const long = Array.from({ length: 40 }, (_, i) => `Ligne ${i + 1} : la fenêtre de maintenance commence jeudi soir.`).join("\n");
    await remplir(GAUCHE, long);
    await calme(/mots$/);
    await evaluer(`${GAUCHE}.scrollTop = 500; 1`);
    await attendre(200);
    const defile = await evaluer(`[...document.querySelectorAll(".volet")].map((v) => [v.querySelector("textarea").scrollTop, v.querySelector(".calque").scrollTop])`);
    verifier("les deux textes défilent ensemble, marques comprises", defile[0][0] === 500 && defile[1][0] > 100 && defile.every(([a, b]) => Math.abs(a - b) <= 1), defile);
    await remplir(GAUCHE, "a ".repeat(25001));
    verifier("un texte démesuré le dit", await calme(/dépasse/), await bilan());

    // Ce qui échoue
    await remplir(GAUCHE, "Buenos días, el servidor no responde desde esta mañana. ¿Puedes mirarlo cuando tengas un momento?");
    verifier("une autre langue se dit", await calme(/non prise en charge/i), await bilan());
    panne = "le moteur s'est arrêté : réessaie, il redémarre";
    await remplir(GAUCHE, "Bonjour à tous.");
    verifier("une panne se dit, avec de quoi réessayer", await calme(/s'est arrêté/) && !!await bouton("Réessayer"), await bilan());
    verifier("et la traduction d'avant ne se copie plus", !await bouton("Copier la traduction"));
    await photo("tr-4-panne");
    panne = "";
    await cliquer(await bouton("Réessayer"));
    verifier("et réessayer traduit", await calme(/3 mots$/) && /everyone|all/i.test(await lire(DROITE)), await lire(DROITE));
    await cliquer(await bouton("Correction"));
    await jusqua(() => evaluer('!!document.querySelector("[aria-label=\'Texte à corriger\']")'), 5000);
    await remplir('document.querySelector("textarea")', "Le serveur redémarre.");
    await cliquer(await bouton("Traduire"));
    verifier("« Traduire », depuis l'éditeur, apporte le texte ici", await jusqua(async () => await lire(GAUCHE).catch(() => "") === "Le serveur redémarre." && /restart/i.test(await lire(DROITE)), 8000));
    await cliquer(await bouton("Effacer"));
    verifier("« Effacer » vide les deux côtés", await lire(GAUCHE) === "" && await lire(DROITE) === "");

    // La conjugaison
    const VERBE = 'document.querySelector("[aria-label=\'Verbe à conjuguer\']")';
    const tableau = () => evaluer('Object.fromEntries([...document.querySelectorAll(".tableau section")].map((s) => [s.querySelector("h2").textContent, [...s.querySelectorAll("li")].map((l) => l.textContent)]))');
    const attendu = (temps, forme) => jusqua(async () => (await tableau())[temps]?.includes(forme), 6000);
    const cocher = async (nom) => cliquer(await centreDe(".options input", `e.closest("label").textContent.trim() === ${JSON.stringify(nom)}`));
    const entete = () => evaluer('document.querySelector(".tete").textContent.replace(/\\s+/g, " ").trim()');
    await cliquer(await bouton("Conjugaison"));
    await jusqua(() => evaluer(`!!${VERBE}`), 5000);
    verifier("le champ du verbe a le clavier", await evaluer(`document.activeElement === ${VERBE}`));
    await taper("prenions");
    verifier("une forme conjuguée donne tous les temps", await attendu("Futur", "nous prendrons") && /prendre ← « prenions »/.test(await entete()), await entete());
    const visibles = () => evaluer('(() => { const t = document.querySelector(".tableau"); return [t.scrollHeight - t.clientHeight, t.scrollWidth - t.clientWidth, getComputedStyle(t).gridTemplateColumns.split(" ").length, [...t.querySelectorAll("li")].some((l) => l.scrollWidth > l.clientWidth || l.getClientRects()[0].height > 24)]; })()');
    let vue = await visibles();
    verifier("les huit temps simples tiennent sans défiler", Object.keys(await tableau()).length === 8 && vue[0] <= 1 && vue[2] === 4 && !vue[3], vue);
    verifier("la page tient dans la petite fenêtre", await sansDebord());
    await photo("cj-1-simple");
    await cocher("Temps composés");
    verifier("« Temps composés » change le tableau", await attendu("Passé composé", "nous avons pris"), Object.keys(await tableau()));
    await cocher("Pronominal");
    await cocher("Féminin");
    verifier("les options s'ajoutent", await attendu("Passé composé", "elles se sont prises"), (await tableau())["Passé composé"]);
    await cocher("Négation");
    await cocher("Question");
    await attendre(500);
    vue = await visibles();
    verifier("les formes longues prennent moins de colonnes, sans être coupées", vue[1] <= 0 && vue[2] < 4 && !vue[3], vue);
    await photo("cj-2-options");
    for (const nom of ["Question", "Négation", "Féminin", "Pronominal", "Temps composés"]) {
        await cocher(nom);
    }
    await remplir(VERBE, "se lever");
    const pronominal = () => evaluer('[...document.querySelectorAll(".options input")].map((i) => [i.checked, i.disabled])[0]');
    verifier("« se lever » coche « Pronominal », avec l'auxiliaire être", await attendu("Présent", "je me lève") && (await pronominal())[0] && /auxiliaire être/.test(await entete()), await entete());
    await cocher("Pronominal");
    verifier("le décocher conjugue « lever »", await attendu("Présent", "je lève") && await lire(VERBE) === "lever" && !(await pronominal())[0], await lire(VERBE));
    await remplir(VERBE, "se souvenir");
    await attendu("Présent", "je me souviens");
    verifier("un verbe toujours pronominal ne laisse pas le choix", JSON.stringify(await pronominal()) === "[true,true]", await pronominal());
    await remplir(VERBE, "suis");
    await attendu("Présent", "je suis");
    await cliquer(await bouton("suivre"));
    verifier("l'autre verbe possible se choisit", await attendu("Futur", "je suivrai"), await entete());
    await remplir(VERBE, "conjuger");
    await jusqua(async () => !!await bouton("conjuguer"), 5000);
    await photo("cj-3-inconnu");
    verifier("un verbe inconnu le dit", /conjuger Verbe inconnu/.test(await entete()), await entete());
    await cliquer(await bouton("conjuguer"));
    verifier("et propose ses voisins", await attendu("Présent", "je conjugue"));
    await cliquer(await bouton("Correction"));
    await cliquer(await bouton("Conjugaison"));
    verifier("le verbe est encore là au retour", await jusqua(async () => await lire(VERBE).catch(() => "") === "conjuguer", 3000));

    // Sans moteur
    pret = false;
    for (const page of ["Traduction", "Conjugaison"]) {
        await cliquer(await bouton("Accueil"));
        await cliquer(await bouton(page));
        verifier(`sans moteur, ${page} mène à l'Accueil`, await jusqua(async () => !!await bouton("Aller à l'Accueil"), 3000));
    }
    verifier("aucune ressource refusée par la politique de sécurité", (await evaluer("window.__refus")).length === 0, await evaluer("window.__refus"));
    verifier("aucune erreur dans la page", nav.erreurs.length === 0, nav.erreurs);
} catch (erreur) {
    verifier("essai interrompu", false, erreur.stack);
    await photo("tr-echec");
} finally {
    await fermer();
}
process.exit(echecs ? 1 : 0);
