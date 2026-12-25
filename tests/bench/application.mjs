// Aria Plume — joue les correctifs proposés, au lieu de seulement les lire : chaque première suggestion est
// appliquée au texte comme le fait l'interface, puis le texte obtenu est relu.
//
//     node tests/bench/application.mjs <série.mjs> [<série.mjs> …] [-v] [--part 1/4]
//
// Séries au format de textes.mjs. Ce qui compte comme un correctif qui ne colle pas à la phrase :
//   coupe       le mot remplacé commence ou finit au milieu d'un mot
//   double      le mot posé se retrouve deux fois de suite (« la la »)
//   espace      espace en trop ou en moins à la jonction
//   elision     « le arbre », « l' chat », « ce est » : le mot posé demande une autre forme à côté
//   majuscule   la majuscule du mot remplacé est perdue
//   identique   la suggestion ne change rien
//   repris      le moteur souligne encore le mot qu'il vient de poser
//   autre-mot   sur une faute balisée : ce n'est pas le mot attendu, qui est plus loin dans la liste
//   absent      sur une faute balisée : le mot attendu n'est pas dans la liste
//   boucle      « Tout corriger » redonné en boucle ne se stabilise pas
// -v les affiche un par un. Ne pas l'utiliser sur une série de contrôle pendant qu'on corrige.
import path from "node:path";
import { pathToFileURL } from "node:url";
import { createAria } from "../../extension/core/index.js";
import { nodePlatform } from "../../extension/core/platform/node.js";
import { createService } from "../../extension/core/service.js";
import { DEFAULTS } from "../../extension/core/shared/settings.js";
import { parse } from "./textes-eval.mjs";

const PASSAGES = 5;
const COMPTEES = new Set(["orthographe", "grammaire"]);
const LETTRE = /[\p{L}\p{N}]/u;
const MOT = "[\\p{L}\\p{N}]+(?:['’-][\\p{L}\\p{N}]+)*['’]?";
const normaliser = (texte) => texte.replace(/’/g, "'").replace(/[\u00a0\u202f]/g, " ");
const recouvre = (a, b) => a.start < b.end && a.end > b.start;
const poser = (texte, { start, end }, mot) => texte.slice(0, start) + mot + texte.slice(end);

/** Ce qu'« Tout corriger » applique : content/checker.js, fixable(). */
function retenues(alertes) {
    const gardees = [];
    for (const alerte of alertes.filter((a) => COMPTEES.has(a.kind) && a.suggestions.length).sort((a, b) => a.start - b.start || b.end - a.end)) {
        if (!gardees.length || alerte.start >= gardees.at(-1).end) {
            gardees.push(alerte);
        }
    }
    return gardees;
}

const motAvant = (texte, position) => new RegExp(`(${MOT})[ \\u00a0]$`, "u").exec(texte.slice(0, position))?.[1].toLowerCase();
const motApres = (texte, position) => new RegExp(`^[ \\u00a0](${MOT})`, "u").exec(texte.slice(position))?.[1].toLowerCase();
const voyelle = (mot) => /^[aeiouyàâäéèêëîïôöùûü]/iu.test(mot ?? "") && !/^(?:oui|onz|ouistiti|yaourt|yacht|yoga|uhlan|ululer)/iu.test(mot);
// Élisions qui ne dépendent pas d'un « h » : seulement devant une voyelle ou une consonne écrite.
const sansElision = (gauche, droite) => /^(?:je|me|te|se|le|la|ne|de|que|jusque|lorsque|puisque)$/iu.test(gauche ?? "") && voyelle(droite);
const elisionEnTrop = (texte) => /(?<!\p{L})(?:[jmtsldnc]|qu)['’] ?[bcdfgjklmnpqrstvwxz]/iu.test(texte);

/** Les défauts qui se voient au seul texte, avant et après le geste. */
function defautsDeForme(texte, alerte) {
    const mot = alerte.suggestions[0];
    const ancien = texte.slice(alerte.start, alerte.end);
    const defauts = [];
    if (mot === ancien) {
        return ["identique"];
    }
    const colle = (a, b) => LETTRE.test(a ?? "") && LETTRE.test(b ?? "");
    const avant = texte[alerte.start - 1];
    const apres = texte[alerte.end];
    if (colle(avant, ancien[0]) || colle(ancien.at(-1), apres)) {
        defauts.push("coupe");
    } else if (colle(avant, mot === "" ? apres : mot[0]) || (mot !== "" && colle(mot.at(-1), apres))) {
        defauts.push("espace");
    }
    const nouveau = poser(texte, alerte, mot);
    const fin = alerte.start + mot.length;
    const vue = nouveau.slice(Math.max(0, alerte.start - 2), fin + 2);
    if (/ {2}/.test(vue) && !/ {2}/.test(texte.slice(Math.max(0, alerte.start - 2), alerte.end + 2)) || (mot === "" && / [,.)]/.test(vue))) {
        defauts.push("espace");
    }
    if (mot !== "") {
        const mots = [...mot.matchAll(new RegExp(MOT, "gu"))].map((m) => m[0].toLowerCase());
        const anciens = [...ancien.matchAll(new RegExp(MOT, "gu"))].map((m) => m[0].toLowerCase());
        const gauche = motAvant(nouveau, alerte.start);
        const droite = motApres(nouveau, fin);
        // « nous nous », « vous vous » et « que que » se suivent dans une phrase juste.
        const doublon = (a, b) => a && a === b && !/^(?:nous|vous|\d+)$/u.test(a);
        if ((doublon(gauche, mots[0]) && gauche !== anciens[0]) || (doublon(droite, mots.at(-1)) && droite !== anciens.at(-1))) {
            defauts.push("double");
        }
        const autour = (t, s, e) => t.slice(Math.max(0, s - 6), e + 12);
        if ((sansElision(gauche, mots[0]) && !sansElision(gauche, anciens[0])) || (sansElision(mots.at(-1), droite) && !sansElision(anciens.at(-1), droite))
            || (elisionEnTrop(autour(nouveau, alerte.start, fin)) && !elisionEnTrop(autour(texte, alerte.start, alerte.end)))) {
            defauts.push("elision");
        }
        if (/^\p{Lu}/u.test(ancien) && /^\p{Ll}/u.test(mot) && /(?:^|[.!?…]\s+)["«»\s]*$/u.test(texte.slice(0, alerte.start))) {
            defauts.push("majuscule");
        }
    }
    return defauts;
}

const args = process.argv.slice(2);
const fichiers = args.filter((a) => a.endsWith(".mjs"));
const bavard = args.includes("-v");
const [part, parts] = (args.includes("--part") ? args[args.indexOf("--part") + 1] : "1/1").split("/").map(Number);
if (!fichiers.length) {
    console.error("Usage : node tests/bench/application.mjs <série.mjs> [<série.mjs> …] [-v] [--part 1/4]");
    process.exit(2);
}

const aria = createAria(nodePlatform);
const reglages = { ...DEFAULTS, repetitions: false };
const service = createService({
    aria,
    getSettings: async (defauts) => Object.fromEntries(Object.keys(defauts).map((cle) => [cle, cle in reglages ? reglages[cle] : defauts[cle]])),
    saveValues: async () => {},
});
const relire = async (texte, lang) => (await service.check({ text: texte, lang })).matches;

const liste = (await Promise.all(fichiers.map(async (f) => (await import(pathToFileURL(path.resolve(f)).href)).textes))).flat()
    .filter((_, i) => i % parts === part - 1);
const totaux = new Map();
let joues = 0;
for (const { text, lang } of liste) {
    const { wrong, zones } = parse(text);
    const alertes = await relire(wrong, lang);
    const noter = (type, alerte, suite) => {
        totaux.set(type, (totaux.get(type) ?? 0) + 1);
        if (bavard) {
            const contexte = `${wrong.slice(Math.max(0, alerte.start - 40), alerte.start)}[${wrong.slice(alerte.start, alerte.end)}]${wrong.slice(alerte.end, alerte.end + 40)}`;
            console.log([type, alerte.rule, contexte, `→ ${alerte.suggestions.slice(0, 4).join(" | ")}`, suite].join("\t").replace(/\n/g, " / "));
        }
    };
    for (const alerte of alertes.filter((a) => COMPTEES.has(a.kind) && a.suggestions.length)) {
        joues++;
        for (const defaut of defautsDeForme(wrong, alerte)) {
            noter(defaut, alerte, "");
        }
        const mot = alerte.suggestions[0];
        const touchees = zones.filter((z) => recouvre(alerte, z));
        let juste = true;
        if (touchees.length) {
            const attendu = normaliser([...touchees].sort((a, b) => b.start - a.start).reduce((t, z) => poser(t, z, z.right), wrong));
            const rang = alerte.suggestions.findIndex((s) => normaliser(poser(wrong, alerte, s)) === attendu);
            juste = rang === 0;
            if (!juste) {
                noter(rang > 0 ? "autre-mot" : "absent", alerte, `attendu : ${touchees.map((z) => z.right).join(" + ")}`);
            }
        }
        const pose = { start: alerte.start, end: alerte.start + mot.length };
        if (mot !== "") {
            const encore = (await relire(poser(wrong, alerte, mot), lang)).find((a) => COMPTEES.has(a.kind) && recouvre(a, pose));
            if (encore) {
                noter("repris", alerte, `${touchees.length ? (juste ? "mot attendu" : "mot raté") : "hors faute"}, ensuite [${encore.rule}] ${poser(wrong, alerte, mot).slice(encore.start, encore.end)} → ${encore.suggestions.slice(0, 3).join(" | ")}`);
            }
        }
    }
    // « Tout corriger », encore et encore : le texte doit cesser de changer.
    let texte = wrong;
    let aFaire = retenues(alertes);
    for (let passage = 1; aFaire.length && passage <= PASSAGES; passage++) {
        texte = [...aFaire].reverse().reduce((t, a) => poser(t, a, a.suggestions[0]), texte);
        aFaire = retenues(await relire(texte, lang));
        if (aFaire.length && passage === PASSAGES) {
            const [reste] = aFaire;
            totaux.set("boucle", (totaux.get("boucle") ?? 0) + 1);
            if (bavard) {
                console.log(["boucle", reste.rule, texte.replace(/\n/g, " / "), `${texte.slice(reste.start, reste.end)} → ${reste.suggestions[0]}`].join("\t"));
            }
        }
    }
}
console.log(`TOTAL\ttextes=${liste.length}\tjoués=${joues}\t${[...totaux].sort().map(([type, n]) => `${type}=${n}`).join("\t")}`);
await aria.close();
