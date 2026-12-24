// La mise à jour de la 0.41.0 accepte la release : son code, au tag v0.41.0 (app/updates.js, miseajour.js,
// installation.js), exige ce qui est vérifié ici.
//     node tests/node/transition.mjs
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { zipper } from "../../moteur/paquet.mjs";
import { contenuTransition } from "../../tools/zip-transition.mjs";

let echecs = 0;
const verifier = (libelle, ok, detail = "") => {
    console.log(`${ok ? "OK   " : "ÉCHEC"} ${libelle}${detail ? ` : ${detail}` : ""}`);
    echecs += ok ? 0 : 1;
};

// updates.js, pickAsset : un seul fichier de la release porte ce nom, sinon la 0.41.0 prendrait le premier venu.
const liste = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "tools", "release-en-plus.txt");
const joints = fs.readFileSync(liste, "utf8").split(/\r?\n/).filter((ligne) => ligne && !ligne.startsWith("#"));
verifier("la release joint un seul zip « -win-x64 »", joints.filter((nom) => /-win-x64\.zip$/i.test(nom)).join() === "Aria-Plume-{VERSION}-win-x64.zip");

const exe = Buffer.from("exe d'essai");
const contenu = contenuTransition({ exe, licences: Buffer.from("licences"), version: "9.9.9", commit: "abc" });
const dossier = fs.mkdtempSync(path.join(os.tmpdir(), "aria-transition-"));
try {
    const zip = path.join(dossier, "Aria-Plume-9.9.9-win-x64.zip");
    fs.writeFileSync(zip, zipper(contenu));
    const extrait = path.join(dossier, "application");
    fs.mkdirSync(extrait);
    // miseajour.js décompresse avec le tar de Windows ; ailleurs, celui du système ne lit pas toujours un zip.
    if (process.platform === "win32") {
        execFileSync(path.join(process.env.SystemRoot ?? "C:\\Windows", "System32", "tar.exe"), ["-xf", zip, "-C", extrait]);
        // trouverApplication et analyserSource.
        verifier("l'exe porte le nom que cherche la 0.41.0", fs.readFileSync(path.join(extrait, "Aria Plume.exe")).equals(exe));
        verifier("la forme d'une application Electron", ["app.asar", path.join("aria", "manifest.json")]
            .every((nom) => fs.existsSync(path.join(extrait, "resources", nom))));
        // L'installation du socle : chaque fichier de la liste est à côté de l'exe, l'exe sous son nom ou un autre.
        const noms = fs.readFileSync(path.join(extrait, "fichiers.txt"), "utf8").trim().split("\n");
        verifier("la liste installe l'exe sous le nom du socle", noms.includes("Aria-Plume.exe") && !noms.includes("Aria Plume.exe"));
        verifier("chaque autre fichier de la liste est là", noms.filter((nom) => nom !== "Aria-Plume.exe").every((nom) => fs.existsSync(path.join(extrait, nom))));
    } else {
        console.log("SAUTÉ décompression : elle demande le tar de Windows");
    }
} finally {
    fs.rmSync(dossier, { recursive: true, force: true });
}
verifier("BUILDINFO.txt : la première ligne finit par la version", contenu.get("BUILDINFO.txt").toString().split("\n")[0] === "Aria-Plume 9.9.9");

process.exit(echecs ? 1 : 0);
