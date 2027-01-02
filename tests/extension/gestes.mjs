// Les gestes de l'essai, communs à correctifs.mjs (champs ordinaires) et à editeurs.mjs (vraies bibliothèques d'édition).
import path from "node:path";
import { attendre, jusqua, ouvrir } from "./navigateur.mjs";

export const FAUTIF = "L'agent a trouvé un porfeuille noir. La convention a été renouvèlé hier. Fau-t-il prévenir le gardien ?";
export const JUSTE = "L'agent a trouvé un portefeuille noir. La convention a été renouvelée hier. Faut-il prévenir le gardien ?";
const ORDRE = ["renouvèlé", "Fau-t-il", "porfeuille"];
const lisse = (t) => t.replace(/[\s\u00a0\u200b\ufeff]+/g, " ").replace(/’/g, "'").trim();

export const bavard = process.argv.includes("-v");
let echecs = 0;
export function dire(ok, champ, quoi, detail = "") {
    echecs += ok ? 0 : 1;
    console.log(`${ok ? "OK   " : "ÉCHEC"} ${champ.padEnd(8)} ${quoi}${detail && (!ok || bavard) ? ` : ${detail}` : ""}`);
}
export function finir() {
    console.log(echecs ? `${echecs} échec(s)` : "Tout est bon.");
    process.exit(echecs ? 1 : 0);
}

/**
 * Corrige le texte d'un champ, un mot après l'autre puis d'un coup, dans une page neuve à chaque fois.
 *   editable  zone éditable (soulignée par le navigateur) plutôt que champ de formulaire
 *   pose      la page contient déjà le texte fautif ; sinon il est tapé
 *   lire      le texte tel que la page le connaît, si ce n'est pas celui qu'elle affiche
 *   annuler   vérifie aussi que Ctrl+Z rend le texte de départ : « navigateur » (son historique) ou « clavier » (la touche)
 */
export async function jouer(PAGE, champ, { editable, pose, lire, annuler, chemin = `document.querySelector("#${champ}")` }) {
    for (const geste of ["un par un", "tout corriger"]) {
        const nav = await ouvrir({ page: PAGE });
        try {
            const texte = async () => lisse(await nav.evaluer(lire ?? (editable ? `${chemin}.innerText` : `${chemin}.value`)));
            // Les mots soulignés et leur place à l'écran.
            const soulignes = async () => {
                if (editable) {
                    return nav.dansExtension(`[...CSS.highlights].filter(([n]) => n.startsWith("aria-odl-")).flatMap(([, h]) => [...h]).filter((r) => r.toString()).map((r) => { const c = r.getClientRects()[0]; return { mot: r.toString(), x: c.left + c.width / 2, y: c.top + c.height / 2 }; })`);
                }
                const marques = await nav.trouver("aria-odl-overlay", (n) => n.localName === "mark");
                // (Le calque se redessine pendant qu'on le lit : une marque disparue entre-temps se relit au tour suivant.)
                return (await Promise.all(marques.map(async (m) => ({ mot: m.texte, ...await nav.centre(m).catch(() => null) })))).filter((m) => m.x !== undefined);
            };
            await nav.evaluer(`${chemin}.scrollIntoView({ block: "center" }); ${chemin}.focus()`);
            if (!pose) {
                await nav.taper(FAUTIF);
            }
            const vus = await jusqua(async () => { const l = await soulignes(); return l.length >= 3 && l; }, 15000);
            if (!vus) {
                dire(false, champ, `${geste} : les trois fautes sont soulignées`, JSON.stringify(await soulignes()));
                continue;
            }
            if (geste === "un par un") {
                for (const mot of ORDRE) {
                    const cible = await jusqua(async () => (await soulignes()).find((s) => s.mot === mot), 5000, 30);
                    if (!cible) {
                        dire(false, champ, `« ${mot} » est encore souligné`, `${JSON.stringify((await soulignes()).map((s) => s.mot))} dans « ${await texte()} »`);
                        continue;
                    }
                    await nav.cliquer(cible, "right");
                    const boutons = await jusqua(async () => { const l = await nav.trouver("aria-odl-bubble", (n, a) => a.class === "sugg"); return l.length && l; }, 3000, 30);
                    if (!boutons) {
                        dire(false, champ, `« ${mot} » : l'infobulle s'ouvre`);
                        continue;
                    }
                    if (process.env.CAPTURES && mot === ORDRE[0]) {
                        await nav.photo(path.join(process.env.CAPTURES, `extension-${champ}.png`));
                    }
                    const avant = await texte();
                    await nav.cliquer(await nav.centre(boutons[0]));
                    await jusqua(async () => (await texte()) !== avant, 2000, 20);
                    await attendre(80);  // le temps d'aller au mot suivant : un éditeur se redessine entre-temps
                }
            } else {
                await nav.commander("open-panel");
                const bouton = await jusqua(async () => (await nav.trouver("aria-odl-panel", (n, a) => a.class === "primary"))[0], 10000);
                if (!bouton) {
                    dire(false, champ, "le panneau propose « Tout corriger »");
                    continue;
                }
                await nav.cliquer(await nav.centre(bouton));
            }
            await attendre(300);
            const obtenu = await jusqua(async () => { const t = await texte(); return t === JUSTE && t; }, 2500) ?? await texte();
            dire(obtenu === JUSTE, champ, `${geste} : le texte est le bon`, obtenu);
            await attendre(1200);
            const restes = (await soulignes()).map((s) => s.mot);
            dire(restes.length === 0, champ, `${geste} : plus rien n'est souligné`, restes.join(", "));
            if (annuler && geste === "un par un") {
                await nav.evaluer(`${chemin}.focus()`);
                let rendu = "";
                // Trois corrections, donc trois annulations.
                for (let n = 0; n < 3; n++) {
                    await (annuler === "clavier" ? nav.touche("z", "KeyZ", 90, 2) : nav.evaluer('document.execCommand("undo")'));
                    await attendre(100);
                    rendu = await texte();
                }
                dire(rendu === FAUTIF, champ, "Ctrl+Z trois fois rend le texte de départ", rendu);
            }
            if (nav.erreurs.length) {
                dire(false, champ, `${geste} : aucune erreur de script`, nav.erreurs.join(" | "));
            }
        } catch (erreur) {
            dire(false, champ, `${geste} : essai interrompu`, erreur.message);
        } finally {
            await nav.fermer();
        }
    }
}
