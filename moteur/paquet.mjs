// Assemble le paquet du moteur : ce que l'appli lance depuis le dossier commun, hors de l'exe.
//     node moteur/paquet.mjs <dossier>
// écrit <dossier>\<version>\ (version lue dans moteur/VERSION) et affiche son chemin. Pour essayer l'appli :
//     node moteur/paquet.mjs "$env:USERPROFILE\.Aria\moteurs\aria-plume"
// La version majeure est celle du protocole entre l'appli et l'hôte : elle change avec lui.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ICI = path.dirname(fileURLToPath(import.meta.url));
const EXTENSION = path.join(ICI, "..", "extension");

export const VERSION = fs.readFileSync(path.join(ICI, "VERSION"), "utf8").trim();

export function assembler(destination) {
    const paquet = path.join(destination, VERSION);
    fs.rmSync(paquet, { recursive: true, force: true });
    for (const dossier of ["core", "engines", "models", "data"]) {
        fs.cpSync(path.join(EXTENSION, dossier), path.join(paquet, dossier), { recursive: true });
    }
    fs.copyFileSync(path.join(ICI, "hote.mjs"), path.join(paquet, "hote.mjs"));
    fs.copyFileSync(path.join(EXTENSION, "THIRD_PARTY.md"), path.join(paquet, "THIRD_PARTY.md"));
    // Le paquet dit lui-même ce que sont ses fichiers : un package.json posé plus haut n'y change rien.
    fs.writeFileSync(path.join(paquet, "package.json"), `${JSON.stringify({ type: "module", private: true })}\n`);
    return paquet;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    const destination = process.argv[2];
    if (!destination) {
        console.error("Il manque le dossier de destination : node moteur/paquet.mjs <dossier>");
        process.exit(1);
    }
    console.log(assembler(path.resolve(destination)));
}
