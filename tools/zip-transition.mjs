// Le zip que la 0.40 et la 0.41 savent installer (docs/decisions-appli/0002-zip-de-transition.md). Leur mise à jour ne
// reconnaît que « …-win-x64.zip », et refuse ce qui n'a pas la forme d'une application Electron. L'exe est tel que
// compilé : une signature posée plus tard, dans le workflow de release, n'y est pas.
//     node tools/zip-transition.mjs <exe> <LICENCES-TIERS.txt> <version de l'appli> <commit> <zip>

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { zipper } from "../moteur/paquet.mjs";

// L'ancienne version cherche un exe de son propre nom, avec une espace. L'installation du socle le range ensuite sous
// le nom de la liste, Aria-Plume.exe.
const EXE_CHERCHE = "Aria Plume.exe";
const EXE_INSTALLE = "Aria-Plume.exe";
const TEMOIN = "Fichier témoin : les versions 0.40 et 0.41 d'Aria Plume vérifient sa présence avant de se mettre à jour. "
    + "Il ne sert à rien d'autre et n'est pas installé.\n";

/** Le contenu du zip : Map(nom avec des « / » → octets). */
export function contenuTransition({ exe, licences, version, commit }) {
    const installes = [EXE_INSTALLE, "BUILDINFO.txt", "LICENCES-TIERS.txt"];
    return new Map([
        [EXE_CHERCHE, exe],
        // L'installation lit la version à la fin de la première ligne.
        ["BUILDINFO.txt", Buffer.from(`Aria-Plume ${version}\nCommit : ${commit}\nZip de transition depuis la 0.41.0\n`)],
        ["LICENCES-TIERS.txt", licences],
        ["fichiers.txt", Buffer.from(`${installes.join("\n")}\n`)],
        ["resources/app.asar", Buffer.from(TEMOIN)],
        ["resources/aria/manifest.json", Buffer.from(`${JSON.stringify({ temoin: TEMOIN.trim() })}\n`)],
    ]);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    const [exe, licences, version, commit, zip] = process.argv.slice(2);
    if (!zip) {
        console.error("Voir l'usage en tête de tools/zip-transition.mjs.");
        process.exit(1);
    }
    const octets = zipper(contenuTransition({ exe: fs.readFileSync(exe), licences: fs.readFileSync(licences), version, commit }));
    fs.writeFileSync(zip, octets);
    console.log(`${path.basename(zip)} : ${(octets.length / 1e6).toFixed(1)} Mo`);
}
