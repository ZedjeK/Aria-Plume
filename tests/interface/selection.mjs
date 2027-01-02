// Corriger la sélection, côté page : ce que le raccourci global apporte entre dans l'éditeur, et « Renvoyer » le rend. Joué à
// la souris et au clavier dans un vrai navigateur sans fenêtre, à la plus petite taille de l'application, avec le vrai moteur.
// La copie et le collage chez l'autre logiciel ont leurs essais en Rust (appli/src/selection).
//     npm --prefix interface run build ; node tests/interface/selection.mjs      (CAPTURES=<dossier> pour des images)
import path from "node:path";
import { jusqua } from "../extension/navigateur.mjs";
import { ouvrirAppli } from "./appli.mjs";

const TEXTE = "Bonjour à tous,\n\nSuite à la coupure de cette nuit, les serveur ont été redémarrés ce matin. J'ai verifier les sauvegardes.";
const TITRE = "RE: Coupure de cette nuit et remise en service des serveurs - Message (HTML)";
const BROUILLON = "Mon brouillon.";

let echecs = 0;
const verifier = (libelle, ok, detail = "") => {
    console.log(`${ok ? "OK   " : "ÉCHEC"} ${libelle}${detail === "" || ok ? "" : ` : ${typeof detail === "string" ? detail : JSON.stringify(detail)}`}`);
    echecs += ok ? 0 : 1;
};

let attente = null;
let numero = 0;
let pret = true;
let refus = "";
const renvoyes = [];
const { nav, fermer } = await ouvrirAppli({
    reglages: { dictionary: [], ignored: [], disabledKinds: [], repetitions: false },
    commandes: () => ({
        etat_moteur: () => ({ pret, aTelecharger: [] }),
        lire_selection: () => {
            const prise = attente;
            attente = null;
            return prise;
        },
        renvoyer_selection: (args) => {
            renvoyes.push(args);
            if (refus) {
                throw new Error(refus);
            }
        },
        noter_corrections: () => {},
    }),
});
const { evaluer, touche, cliquer, taper } = nav;
const ZONE = 'document.querySelector("textarea")';
const lireTexte = () => evaluer(`${ZONE}?.value ?? null`);
const etat = () => evaluer('document.querySelector(".etat")?.textContent ?? ""');
const source = () => evaluer('document.querySelector(".source")?.textContent ?? null');
const boutons = () => evaluer('[...document.querySelectorAll(".page-editeur .barre button")].map((b) => b.textContent.trim())');
const bouton = (nom) => evaluer(`(() => { const e = [...document.querySelectorAll("button")].find((e) => e.textContent.trim() === ${JSON.stringify(nom)}); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
const marques = () => evaluer('document.querySelectorAll("mark").length');
const annuler = () => touche("z", "KeyZ", 90, 2, { commands: ["undo"] });
const retablir = () => touche("y", "KeyY", 89, 2, { commands: ["redo"] });
const photo = (nom) => process.env.CAPTURES && nav.photo(path.join(process.env.CAPTURES, `${nom}.png`));
// Ce que fait l'exe après le raccourci : il garde la prise, mène à la page, puis l'annonce.
const raccourci = async (prise) => {
    numero += prise.texte === null ? 0 : 1;
    attente = { numero, source: TITRE, renvoyable: true, message: "", ...prise };
    await evaluer('__emettre("aller-a", "correction"); __emettre("selection"); 1');
};
const recu = (texte) => jusqua(async () => await lireTexte() === texte, 5000);

try {
    await jusqua(() => evaluer(`!!${ZONE}`), 15000);
    verifier("sans sélection, la page est celle d'avant", await source() === null && !(await boutons()).includes("Renvoyer"), await boutons());

    // La prise, par-dessus un brouillon
    await evaluer(`${ZONE}.focus(); 1`);
    await taper(BROUILLON);
    await raccourci({ texte: TEXTE });
    verifier("le texte pris remplace celui de la page", await recu(TEXTE), await lireTexte());
    verifier("la page dit d'où il vient", await source() === `Pris dans ${TITRE}`, await source());
    verifier("les fautes se soulignent", await jusqua(async () => await marques() === 2, 8000), await marques());
    verifier("« Renvoyer » est le dernier bouton, après « Tout corriger »", (await boutons()).slice(-2).join() === "Tout corriger,Renvoyer", await boutons());
    const debords = await evaluer(`(() => { const p = document.querySelector(".page-editeur"), b = p.getBoundingClientRect(); return [...p.querySelectorAll(".barre > *")].filter((e) => { const r = e.getBoundingClientRect(); return r.right > b.right + 1 || r.left < b.left - 1 || r.height > 45; }).map((e) => e.textContent.trim()); })()`);
    verifier("les deux barres tiennent sur une ligne à 900 pixels, titre long compris", debords.length === 0, debords);
    verifier("un seul bouton orange", await evaluer('document.querySelectorAll(".page-editeur .bouton.principal").length') === 1);
    await photo("se-1-pris");

    // Ctrl+Z ramène le brouillon, qui n'a rien à faire dans l'autre logiciel
    await annuler();
    verifier("Ctrl+Z remet le brouillon", await recu(BROUILLON), await lireTexte());
    verifier("et retire « Renvoyer »", await jusqua(async () => await source() === null && !(await boutons()).includes("Renvoyer"), 2000), await boutons());
    await touche("Enter", "Enter", 13, 2);
    verifier("Ctrl+Entrée n'envoie pas le brouillon", renvoyes.length === 0, renvoyes);
    await retablir();
    verifier("Ctrl+Y les ramène", await recu(TEXTE) && (await boutons()).includes("Renvoyer"), await boutons());

    // Corriger, puis renvoyer
    await jusqua(async () => await marques() === 2, 8000);
    await cliquer(await bouton("Tout corriger"));
    refus = "Le texte n'a pas pu repartir : la fenêtre d'origine est fermée. Il est dans le presse-papiers : colle-le avec Ctrl+V.";
    await cliquer(await bouton("Renvoyer"));
    verifier("un échec se dit, et le texte reste", await jusqua(async () => (await etat()).includes("colle-le avec Ctrl+V"), 3000) && (await lireTexte()).includes("les serveurs"), await etat());
    await photo("se-2-echec");
    refus = "";
    await cliquer(await bouton("Renvoyer"));
    verifier("« Renvoyer » rend le texte corrigé, à la bonne sélection", await jusqua(async () => renvoyes.length === 2, 3000) && renvoyes[1].numero === 1 && renvoyes[1].texte.includes("les serveurs ont") && renvoyes[1].texte.includes("J'ai vérifié"), renvoyes);
    verifier("il ne repart qu'une fois", await jusqua(async () => await source() === null && !(await boutons()).includes("Renvoyer"), 2000), await boutons());

    // Au clavier, depuis une autre page
    await cliquer(await bouton("Vocabulaire"));
    await jusqua(async () => await lireTexte() === null, 3000);
    await raccourci({ texte: "Ils mange." });
    verifier("le raccourci ramène à la correction depuis une autre page", await recu("Ils mange."), await lireTexte());
    await touche("Enter", "Enter", 13, 2);
    verifier("Ctrl+Entrée renvoie", await jusqua(async () => renvoyes.length === 3, 3000) && renvoyes[2].texte === "Ils mange.", renvoyes.at(-1));

    // Rien à prendre, terminal, effacement
    await raccourci({ texte: null, renvoyable: false, message: "Rien n'est sélectionné dans « Note » : choisis du texte, puis recommence." });
    verifier("rien de sélectionné se dit, sans toucher au texte", await jusqua(async () => (await etat()).startsWith("Rien n'est sélectionné"), 3000) && await lireTexte() === "Ils mange.", await etat());
    await raccourci({ texte: "erreur : fichier absent", source: "Terminal", renvoyable: false });
    await recu("erreur : fichier absent");
    verifier("un texte de terminal se corrige sans pouvoir repartir", await source() === "Pris dans Terminal" && !(await boutons()).includes("Renvoyer"), await boutons());
    await raccourci({ texte: "Il sont là." });
    await recu("Il sont là.");
    await cliquer(await bouton("Effacer"));
    verifier("« Effacer » oublie l'origine", await source() === null, await source());

    // Un long texte
    const long = `${"Les serveurs ont été redémarrés ce matin.\n".repeat(1100)}`;
    const debut = Date.now();
    await raccourci({ texte: long });
    verifier(`un texte de ${long.length} caractères entre en moins de deux secondes`, await recu(long) && Date.now() - debut < 2000, `${Date.now() - debut} ms`);
    await cliquer(await bouton("Effacer"));
    await taper("court");
    const message = "Les serveurs ont été redémarrés ce matin.\n".repeat(60);
    await raccourci({ texte: message });
    await recu(message);
    await annuler();
    verifier("un message long par-dessus un brouillon : un seul Ctrl+Z le remet", await recu("court"), (await lireTexte())?.slice(0, 40));

    // Le moteur n'est pas installé : le texte attend
    pret = false;
    await cliquer(await bouton("Vocabulaire"));
    await jusqua(async () => await lireTexte() === null, 3000);
    await raccourci({ texte: "Les serveur." });
    verifier("sans moteur, la page dit que le texte attend", await jusqua(async () => (await evaluer("document.body.textContent")).includes(`Le texte pris dans « ${TITRE} » t'attend ici.`), 3000));
    await photo("se-3-moteur");
    pret = true;
    await cliquer(await bouton("Vocabulaire"));
    await cliquer(await bouton("Correction"));
    verifier("et il entre une fois le moteur là", await recu("Les serveur.") && (await boutons()).includes("Renvoyer"), await lireTexte());

    const refusCsp = await evaluer("window.__refus");
    verifier("la politique de sécurité n'a rien refusé, aucune erreur dans la page", refusCsp.length === 0 && nav.erreurs.length === 0, [refusCsp, nav.erreurs]);
} catch (erreur) {
    verifier("l'essai va au bout", false, erreur.stack);
} finally {
    await fermer();
}
console.log(echecs ? `${echecs} échec(s)` : "tout est bon");
process.exit(echecs ? 1 : 0);
