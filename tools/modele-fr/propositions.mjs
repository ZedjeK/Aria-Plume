// Les corrections d'un mot inconnu, telles que le modèle les apprend : [[forme, coût], …], les moins coûteuses d'abord.
//
// Le moteur les calcule par modelProposals (worker.js) : retouches, mots collés, mots de même son, puis autres formes des
// trois premières. Les retouches prennent presque tout le temps. fautes-ortho.mjs les calcule donc une fois et les garde
// sur disque ; les mots collés et de même son, qui dépendent des formes que le modèle connaîtra, s'ajoutent dans
// tables.mjs. Cette liste en deux temps peut différer un peu de celle du moteur : voir LISEZMOI.md.

const GARDEES = 44;

/** Première moitié : sans les mots collés ni les mots de même son. */
export function retouches(moteur, faute) {
    return moteur.proposer(faute, { ...moteur.candidats, decoller: () => [], memeSon: () => [] });
}

/** Seconde moitié : complète des retouches relues sur disque. */
export function completer({ candidats, frequence }, faute, retouchees) {
    const couts = new Map(retouchees);
    const ajouter = (forme, cout) => couts.set(forme, Math.min(couts.get(forme) ?? 9, cout));
    for (const [forme, cout] of candidats.decoller(faute)) {
        ajouter(forme, cout);
    }
    for (const forme of candidats.memeSon(faute)) {
        ajouter(forme, 1.1 - frequence(forme));
    }
    return [...couts].sort((a, b) => a[1] - b[1]).slice(0, GARDEES);
}

/** Une ligne de fichier : faute, mot juste, « forme~coût|forme~coût… » (coûts au centième). */
export function ecrireFaute(faute, juste, propositions) {
    return `${faute}\t${juste}\t${propositions.map(([forme, cout]) => `${forme}~${cout.toFixed(2)}`).join("|")}`;
}

export function lireFaute(ligne) {
    const [faute, juste, texte] = ligne.split("\t");
    const propositions = texte.split("|").map((proposition) => {
        const i = proposition.lastIndexOf("~");
        return [proposition.slice(0, i), Number(proposition.slice(i + 1))];
    });
    return { faute, juste, propositions };
}
