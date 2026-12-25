// L'extension dans un vrai navigateur : clic droit sur un mot souligné, clic sur la première proposition, puis lecture du
// texte obtenu, dans chaque sorte de champ. Les corrections s'enchaînent sans attendre la nouvelle analyse, dans le
// désordre, puis « Tout corriger » fait le même travail d'un coup.
//     node tests/extension/correctifs.mjs [-v] [champ …]      (CAPTURES=<dossier> pour des images)
import path from "node:path";
import { attendre, jusqua, ouvrir } from "./navigateur.mjs";

const args = process.argv.slice(2);
const bavard = args.includes("-v");
const choisis = args.filter((a) => !a.startsWith("-"));
const FAUTIF = "L'agent a trouvé un porfeuille noir. La convention a été renouvèlé hier. Fau-t-il prévenir le gardien ?";
const JUSTE = "L'agent a trouvé un portefeuille noir. La convention a été renouvelée hier. Faut-il prévenir le gardien ?";
const ORDRE = ["renouvèlé", "Fau-t-il", "porfeuille"];

const PAGE = `<!doctype html><html lang="fr"><meta charset="utf-8"><title>Essai</title>
<style>body{font:16px/1.5 sans-serif;margin:12px} textarea,input,[contenteditable]{display:block;width:900px;margin:8px 0;padding:6px;border:1px solid #888;font:inherit}</style>
<textarea id="zone" rows="3"></textarea>
<input id="ligne" type="text">
<div id="simple" contenteditable="true"></div>
<div id="brut" contenteditable="plaintext-only"></div>
<div id="riche" contenteditable="true"><p>L'agent a <i>trouvé</i> un por<b>feuille</b> noir.</p><p>La <b>convention</b> a été <span style="color:teal">renouvèlé</span> hier.<br>Fau-t-il prévenir le gardien ?</p></div>
<div id="retrait" contenteditable="true">
    <p>
        L'agent a trouvé
        un porfeuille noir. La convention
        a été renouvèlé hier. Fau-t-il prévenir
        le gardien ?
    </p>
</div>
<textarea id="pilotee" rows="3"></textarea>
<div id="modele" contenteditable="true"></div>
<div id="sourd" contenteditable="true"></div>
<div id="hote"></div>
<script>
// « pilotee » : un champ que le cadre de la page réécrit à chaque saisie (React et ses champs contrôlés).
const pilotee = document.querySelector("#pilotee");
const poser = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value").set;
let etat = "";
pilotee.addEventListener("input", () => { etat = pilotee.value; const p = pilotee.selectionStart; setTimeout(() => { poser.call(pilotee, etat); pilotee.setSelectionRange(p, p); }, 0); });

// « modele » : un éditeur qui refuse la saisie du navigateur, tient son propre texte et sa propre sélection, mise à
// jour par « selectionchange » (Slate, Lexical, Draft : Discord, Messenger, WhatsApp), et redessine tout.
const modele = document.querySelector("#modele");
let texte = "", sel = [0, 0], interne = false;
const dessiner = () => { interne = true; modele.innerHTML = ""; const s = document.createElement("span"); s.textContent = texte || "\\u200b"; modele.append(s); const r = document.createRange(); r.setStart(s.firstChild, Math.min(sel[1], s.firstChild.data.length)); r.collapse(true); const g = getSelection(); g.removeAllRanges(); g.addRange(r); interne = false; };
const place = (n, o) => { const r = document.createRange(); r.setStart(modele, 0); r.setEnd(n, o); return r.toString().replace(/\\u200b/g, "").length; };
document.addEventListener("selectionchange", () => { const g = getSelection(); if (!interne && g.rangeCount && modele.contains(g.anchorNode)) { const r = g.getRangeAt(0); sel = [place(r.startContainer, r.startOffset), place(r.endContainer, r.endOffset)]; } });
modele.addEventListener("beforeinput", (e) => {
    e.preventDefault();
    let [a, b] = sel;
    if (e.inputType === "deleteContentBackward" && a === b) { a = Math.max(0, a - 1); }
    const ajout = e.inputType.startsWith("insert") ? (e.data ?? e.dataTransfer?.getData("text/plain") ?? "") : "";
    texte = texte.slice(0, a) + ajout + texte.slice(b);
    sel = [a + ajout.length, a + ajout.length];
    setTimeout(() => { dessiner(); modele.dispatchEvent(new Event("input", { bubbles: true })); }, 0);
});
window.modeleTexte = () => texte;

// « sourd » : une page qui bloque les saisies qu'elle n'a pas vues venir du clavier, sans rien en faire.
document.querySelector("#sourd").addEventListener("beforeinput", (e) => { if (!e.isTrusted) { e.preventDefault(); } });

// « ombre » : un champ dans l'arbre fantôme d'un composant.
document.querySelector("#hote").attachShadow({ mode: "open" }).innerHTML = '<textarea id="ombre" rows="3" style="display:block;width:900px;font:16px sans-serif"></textarea>';
</script></html>`;

const CHAMPS = {
    zone: { annuler: true }, ligne: {}, simple: { editable: true, annuler: true }, brut: { editable: true },
    riche: { editable: true, pose: true }, retrait: { editable: true, pose: true },
    pilotee: {}, modele: { editable: true, lire: "modeleTexte()" }, sourd: { editable: true }, ombre: { chemin: "document.querySelector('#hote').shadowRoot.querySelector('#ombre')" },
};
const lisse = (t) => t.replace(/[\s\u00a0\u200b]+/g, " ").replace(/’/g, "'").trim();
let echecs = 0;
const dire = (ok, champ, quoi, detail = "") => {
    echecs += ok ? 0 : 1;
    console.log(`${ok ? "OK   " : "ÉCHEC"} ${champ.padEnd(8)} ${quoi}${detail && (!ok || bavard) ? ` : ${detail}` : ""}`);
};

for (const [champ, { editable, pose, lire, annuler, chemin = `document.querySelector("#${champ}")` }] of Object.entries(CHAMPS)) {
    if (choisis.length && !choisis.includes(champ)) {
        continue;
    }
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
                await nav.evaluer(`${chemin}.focus(); for (let n = 0; n < 3; n++) document.execCommand("undo")`);
                const rendu = await texte();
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

// Deux mots faux l'un sous l'autre, lignes serrées : un clic tout en haut du second ouvre ses propositions, pas celles
// du mot du dessus.
if (!choisis.length || choisis.includes("serre")) {
    for (const editable of [false, true]) {
        const nav = await ouvrir({ page: `<!doctype html><meta charset="utf-8"><style>#serre{font:13px Consolas,monospace;line-height:1.1;width:300px;height:80px;white-space:pre-wrap}</style>${editable ? '<div id="serre" contenteditable="true"></div>' : '<textarea id="serre"></textarea>'}` });
        const nom = editable ? "serre (zone éditable)" : "serre (champ)";
        try {
            await nav.evaluer('document.querySelector("#serre").focus()');
            await nav.taper("Un porfeuille perdu.\nUn certifacit perdu.");
            const cible = await jusqua(async () => {
                if (editable) {
                    return nav.dansExtension('[...CSS.highlights].flatMap(([, h]) => [...h]).filter((r) => r.toString() === "certifacit").map((r) => { const c = r.getClientRects()[0]; return { x: c.left + c.width / 2, haut: c.top }; })[0]');
                }
                const marque = (await nav.trouver("aria-odl-overlay", (n) => n.localName === "mark")).find((m) => m.texte === "certifacit");
                return marque && nav.centre(marque).catch(() => null);
            }, 15000);
            await nav.cliquer({ x: cible.x, y: cible.haut + 1 }, "right");
            const [bouton] = await jusqua(async () => { const l = await nav.trouver("aria-odl-bubble", (n, a) => a.class === "sugg"); return l.length && l; }, 3000) || [];
            dire(bouton?.texte === "certificat", nom, "l'infobulle est celle du mot cliqué", bouton?.texte ?? "aucune");
        } catch (erreur) {
            dire(false, nom, "essai interrompu", erreur.message);
        } finally {
            await nav.fermer();
        }
    }
}
console.log(echecs ? `${echecs} échec(s)` : "Tout est bon.");
process.exit(echecs ? 1 : 0);
