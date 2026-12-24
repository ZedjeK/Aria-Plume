// Les paquets du moteur et des modèles : le même dépôt donne le même fichier, chacun porte ses licences, et un contenu
// qui change fait monter sa version.
//     node tests/node/paquets.mjs
import { changes, contenuDe, empreinteDe, zipper } from "../../moteur/paquet.mjs";

let echecs = 0;
const verifier = (libelle, ok, detail = "") => {
    console.log(`${ok ? "OK   " : "ÉCHEC"} ${libelle}${detail ? ` : ${detail}` : ""}`);
    echecs += ok ? 0 : 1;
};

for (const paquet of ["moteur", "modeles"]) {
    const contenu = contenuDe(paquet);
    const zip = zipper(contenu);
    verifier(`${paquet} : deux constructions donnent le même zip`, zip.equals(zipper(contenuDe(paquet))), `${(zip.length / 1e6).toFixed(1)} Mo`);
    const licences = contenu.get("LICENCES-TIERS.txt")?.toString() ?? "";
    verifier(`${paquet} : les textes des licences sont dedans`,
        ["GNU GENERAL PUBLIC LICENSE", "Mozilla Public License Version 2.0", "Apache License"].every((texte) => licences.includes(texte))
        && contenu.has("LICENSE") && contenu.has("THIRD_PARTY.md"));
}

const modeles = contenuDe("modeles");
const noms = JSON.parse(modeles.get("registry.json")).flatMap((paire) => Object.values(paire.files).map((f) => f.name));
verifier("modeles : chaque fichier du registre est là", noms.length === 6 && noms.every((nom) => modeles.has(nom)));
verifier("moteur : aucun modèle en double", ![...contenuDe("moteur").keys()].some((nom) => nom.startsWith("models/")));

const fichier = (texte) => new Map([["a.js", Buffer.from(texte)]]);
verifier("une ligne changée change l'empreinte du contenu", empreinteDe(fichier("a")) !== empreinteDe(fichier("b")));

const enRetard = changes();
verifier("la version de chaque paquet est celle de son contenu", enRetard.length === 0, enRetard.length
    ? `${enRetard.join(", ")} a changé : monte sa version (moteur/VERSION ou VERSION-MODELES) si elle a déjà été publiée, puis node moteur/paquet.mjs --figer`
    : "");

process.exit(echecs ? 1 : 0);
