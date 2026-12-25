// Les mêmes gestes dans de vraies bibliothèques d'édition : le texte se lit dans le modèle de l'éditeur, pas à l'écran.
// Elles ne font pas partie du dépôt : installe-les dans un dossier à part, puis donne-le.
//     npm install --ignore-scripts slate slate-react slate-dom slate-history react react-dom lexical @lexical/plain-text \
//         @lexical/rich-text @lexical/history prosemirror-state prosemirror-view prosemirror-schema-basic \
//         prosemirror-history prosemirror-keymap prosemirror-commands
//     node tests/extension/editeurs.mjs <dossier> [-v] [slate | lexical | riche | prosemirror …]
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { finir, jouer } from "./gestes.mjs";

const [dossier, ...choisis] = process.argv.slice(2).filter((a) => !a.startsWith("-"));
if (!dossier || !fs.existsSync(path.join(dossier, "node_modules"))) {
    console.error("Usage : node tests/extension/editeurs.mjs <dossier où les éditeurs sont installés> [-v] [éditeur …]");
    process.exit(2);
}
// L'assembleur de l'interface suffit à faire un seul script de chaque éditeur.
const { rolldown } = await import(pathToFileURL(createRequire(new URL("../../interface/package.json", import.meta.url)).resolve("rolldown")).href);

const lexical = (paquet, fonction) => `
    import { createEditor, $getRoot } from "lexical";
    import { ${fonction} } from "${paquet}";
    import { createEmptyHistoryState, registerHistory } from "@lexical/history";
    const editeur = createEditor({ namespace: "essai", onError: (e) => { throw e; } });
    editeur.setRootElement(document.querySelector("#champ"));
    ${fonction}(editeur);
    registerHistory(editeur, createEmptyHistoryState(), 0);
    window.modeleTexte = () => editeur.getEditorState().read(() => $getRoot().getTextContent());
`;
const EDITEURS = {
    slate: `
        import React from "react";
        import { createRoot } from "react-dom/client";
        import { createEditor, Node } from "slate";
        import { Slate, Editable, withReact } from "slate-react";
        import { withHistory } from "slate-history";
        const editeur = withHistory(withReact(createEditor()));
        const depart = [{ type: "paragraph", children: [{ text: "" }] }];
        createRoot(document.querySelector("#racine")).render(React.createElement(Slate, { editor: editeur, initialValue: depart }, React.createElement(Editable, { id: "champ" })));
        window.modeleTexte = () => editeur.children.map((n) => Node.string(n)).join("\\n");
    `,
    lexical: lexical("@lexical/plain-text", "registerPlainText"),
    riche: lexical("@lexical/rich-text", "registerRichText"),
    prosemirror: `
        import { EditorState } from "prosemirror-state";
        import { EditorView } from "prosemirror-view";
        import { schema } from "prosemirror-schema-basic";
        import { history, undo } from "prosemirror-history";
        import { keymap } from "prosemirror-keymap";
        import { baseKeymap } from "prosemirror-commands";
        const vue = new EditorView(document.querySelector("#racine"), { state: EditorState.create({ schema, plugins: [history(), keymap({ "Mod-z": undo }), keymap(baseKeymap)] }), attributes: { id: "champ" } });
        window.modeleTexte = () => vue.state.doc.textBetween(0, vue.state.doc.content.size, "\\n");
    `,
};

for (const [nom, source] of Object.entries(EDITEURS)) {
    if (choisis.length && !choisis.includes(nom)) {
        continue;
    }
    const entree = "\0editeur";
    const lot = await rolldown({
        input: entree,
        platform: "browser",
        transform: { define: { "process.env.NODE_ENV": '"production"' } },
        logLevel: "silent",
        plugins: [{
            name: "editeur",
            resolveId(id, depuis) {
                // La page est écrite ici, ses paquets sont dans le dossier donné.
                return id === entree ? id : depuis === entree ? this.resolve(id, path.join(path.resolve(dossier), "page.js"), { skipSelf: true }) : null;
            },
            load: (id) => (id === entree ? source : null),
        }],
    });
    const { output } = await lot.generate({ format: "iife", minify: true });
    const script = output[0].code.replace(/<\/script/gi, "<\\/script");
    const page = `<!doctype html><html lang="fr"><meta charset="utf-8"><title>${nom}</title><style>body{font:16px/1.5 sans-serif;margin:12px}#champ{width:900px;min-height:60px;padding:6px;border:1px solid #888;white-space:pre-wrap}</style>
<div id="racine">${/lexical|riche/.test(nom) ? '<div id="champ" contenteditable="true"></div>' : ""}</div><script>${script}</script></html>`;
    await jouer(page, nom, { editable: true, annuler: "clavier", lire: "modeleTexte()", chemin: 'document.querySelector("#champ")' });
}
finir();
