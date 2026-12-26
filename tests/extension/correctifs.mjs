// L'extension dans un vrai navigateur : clic droit sur un mot souligné, clic sur la première proposition, puis lecture du
// texte obtenu, dans chaque sorte de champ. Les corrections s'enchaînent sans attendre la nouvelle analyse, dans le
// désordre, puis « Tout corriger » fait le même travail d'un coup.
//     node tests/extension/correctifs.mjs [-v] [champ …]      (CAPTURES=<dossier> pour des images)
import { dire, finir, jouer } from "./gestes.mjs";
import { jusqua, ouvrir } from "./navigateur.mjs";

const args = process.argv.slice(2);
const choisis = args.filter((a) => !a.startsWith("-"));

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
    zone: { annuler: "navigateur" }, ligne: {}, simple: { editable: true, annuler: "navigateur" }, brut: { editable: true },
    riche: { editable: true, pose: true }, retrait: { editable: true, pose: true },
    pilotee: {}, modele: { editable: true, lire: "modeleTexte()" }, sourd: { editable: true }, ombre: { chemin: "document.querySelector('#hote').shadowRoot.querySelector('#ombre')" },
};

for (const [champ, options] of Object.entries(CHAMPS)) {
    if (!choisis.length || choisis.includes(champ)) {
        await jouer(PAGE, champ, options);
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

// Texte changé par la page, sans saisie : une messagerie qui vide le champ après l'envoi, un brouillon qui se charge.
if (!choisis.length || choisis.includes("suivi")) {
    const nav = await ouvrir({ page: '<!doctype html><meta charset="utf-8"><div id="suivi" contenteditable="true" style="width:600px"></div>' });
    try {
        const mots = () => nav.dansExtension('[...CSS.highlights].flatMap(([, h]) => [...h]).map((r) => r.toString()).filter(Boolean).join()');
        await nav.evaluer('document.querySelector("#suivi").focus()');
        await nav.taper("Un porfeuille perdu.");
        dire(await jusqua(async () => (await mots()) === "porfeuille", 15000), "suivi", "la faute tapée est soulignée");
        await nav.evaluer('document.querySelector("#suivi").textContent = ""');
        dire(await jusqua(async () => (await mots()) === "", 3000), "suivi", "champ vidé par la page : plus de soulignement");
        await nav.evaluer('document.querySelector("#suivi").textContent = "Un certifacit perdu."');
        dire(await jusqua(async () => (await mots()) === "certifacit", 3000), "suivi", "texte posé par la page : sa faute est soulignée");
    } catch (erreur) {
        dire(false, "suivi", "essai interrompu", erreur.message);
    } finally {
        await nav.fermer();
    }
}

// Le modèle de langue se charge aussi dans le navigateur : sans lui, « la gène » ne donnerait que « le gène » en premier.
if (!choisis.length || choisis.includes("langue")) {
    const nav = await ouvrir({ page: '<!doctype html><meta charset="utf-8"><textarea id="langue" rows="3" style="width:600px"></textarea>' });
    try {
        await nav.evaluer('document.querySelector("#langue").focus()');
        await nav.taper("Merci de votre patience, et désolé pour la gène.");
        const cible = await jusqua(async () => {
            const marque = (await nav.trouver("aria-odl-overlay", (n) => n.localName === "mark")).find((m) => m.texte === "la gène");
            return marque && nav.centre(marque).catch(() => null);
        }, 15000);
        await nav.cliquer(cible, "right");
        const [bouton] = await jusqua(async () => { const l = await nav.trouver("aria-odl-bubble", (n, a) => a.class === "sugg"); return l.length && l; }, 3000) || [];
        dire(bouton?.texte === "la gêne", "langue", "« la gène » : « la gêne » en premier", bouton?.texte ?? "aucune");
    } catch (erreur) {
        dire(false, "langue", "essai interrompu", erreur.message);
    } finally {
        await nav.fermer();
    }
}
finir();
