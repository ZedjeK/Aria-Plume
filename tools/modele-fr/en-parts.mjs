// Lance une étape en plusieurs parts, quelques-unes à la fois : chaque part est un processus Node.
// Usage : node en-parts.mjs <étape.mjs> <parts> <à la fois> <arguments de l'étape…>
//         node en-parts.mjs lots.mjs 20 4 donnees --graine 3
//
// Chaque processus prend sa mémoire : 1,2 Go mesurés pour lots.mjs. La première part en échec arrête la suite.
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const [etape, texteParts, texteEnsemble, ...suite] = process.argv.slice(2);
const [parts, ensemble] = [Number(texteParts), Number(texteEnsemble)];
if (!etape || !(parts >= 1) || !(ensemble >= 1) || !suite.length) {
    console.error("Usage : node en-parts.mjs <étape.mjs> <parts> <à la fois> <arguments de l'étape…>");
    process.exit(2);
}
const script = fileURLToPath(new URL(etape, import.meta.url));

function lancer(part) {
    return new Promise((reussir, echouer) => {
        const enfant = spawn(process.execPath, [script, ...suite, "--part", String(part), "--parts", String(parts)], { stdio: "inherit" });
        enfant.on("error", echouer);
        enfant.on("exit", (code) => (code === 0 ? reussir() : echouer(new Error(`${etape}, part ${part} : code ${code}`))));
    });
}

let prochaine = 0;
let echec = null;
async function enchainer() {
    while (prochaine < parts && !echec) {
        const part = prochaine++;
        try {
            await lancer(part);
        } catch (erreur) {
            echec ??= erreur;
        }
    }
}
await Promise.all(Array.from({ length: Math.min(ensemble, parts) }, enchainer));
if (echec) {
    console.error(echec.message);
    process.exit(1);
}
