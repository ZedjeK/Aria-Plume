import type { Ajout, Ignoree, Liste, Propres, Traduit } from './api';

/** Une ligne de la table : un mot, ce que l'appli en fait, et de quoi le retirer. */
export interface Ligne {
  cle: string;
  mot: string;
  effet: string;
  liste: Liste;
  entree: string | Traduit | Ignoree;
}

/** Le nom d'une liste, au pluriel pour son onglet et au singulier dans la table. */
export const NOMS: Record<Liste, { onglet: string; un: string }> = {
  dictionnaire: { onglet: 'Dictionnaire', un: 'Dictionnaire' },
  glossaire: { onglet: 'Glossaire', un: 'Glossaire' },
  gardes: { onglet: 'Gardés', un: 'Gardé' },
  ignores: { onglet: 'Ignorés', un: 'Ignoré' },
};

const LISTES = Object.keys(NOMS) as Liste[];

/** Au-delà, la table ne se lit plus : la recherche prend le relais. */
export const LIGNES_MONTREES = 200;

const ordre = new Intl.Collator('fr', { sensitivity: 'base', numeric: true });

/** Tout le vocabulaire en une table, dans l'ordre alphabétique. */
export function lignes({ dictionary, glossary, keepTerms, ignored }: Propres): Ligne[] {
  const table: Omit<Ligne, 'cle'>[] = [
    ...dictionary.map((mot) => ({
      mot,
      effet: 'N’est plus signalé, et se propose à la place d’une faute de frappe',
      liste: 'dictionnaire' as const,
      entree: mot,
    })),
    ...glossary.map((terme) => ({
      mot: terme.fr,
      effet: `Se traduit par « ${terme.en} », et inversement`,
      liste: 'glossaire' as const,
      entree: terme,
    })),
    ...keepTerms.map((mot) => ({
      mot,
      effet: 'Reste tel quel dans une traduction',
      liste: 'gardes' as const,
      entree: mot,
    })),
    ...ignored.map((faute) => ({
      mot: faute.word,
      effet: `Cette faute n’est plus signalée (${faute.kind})`,
      liste: 'ignores' as const,
      entree: faute,
    })),
  ];
  return table
    .map((ligne) => ({ ...ligne, cle: `${ligne.liste} ${JSON.stringify(ligne.entree)}` }))
    .sort((a, b) => ordre.compare(a.mot, b.mot));
}

/** Sans accents ni majuscules : « hava » trouve « Hávamál ». */
const simplifier = (texte: string): string => texte.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** Les lignes d'une liste, ou de toutes, dont le mot ou sa traduction contient la recherche. */
export function filtrer(table: readonly Ligne[], liste: Liste | 'tout', recherche: string): Ligne[] {
  const cherche = simplifier(recherche.trim());
  return table.filter((ligne) => {
    if (liste !== 'tout' && ligne.liste !== liste) return false;
    const texte = ligne.liste === 'glossaire' ? `${ligne.mot} ${ligne.effet}` : ligne.mot;
    return simplifier(texte).includes(cherche);
  });
}

/** Les onglets, avec le nombre d'entrées de chacun. */
export function onglets(table: readonly Ligne[]): { id: string; titre: string }[] {
  const nombre = (liste: Liste) => table.filter((ligne) => ligne.liste === liste).length;
  return [
    { id: 'tout', titre: `Tout ${table.length}` },
    ...LISTES.map((liste) => ({ id: liste, titre: `${NOMS[liste].onglet} ${nombre(liste)}` })),
  ];
}

export const estListe = (id: string): id is Liste => (LISTES as string[]).includes(id);

const compter = (nombre: number, un: string, plusieurs: string): string => `${nombre} ${nombre > 1 ? plusieurs : un}`;

/** Ce qu'un ajout a fait, en une phrase. */
export function direAjout({ ajoutes, deja, remplaces, refuses }: Ajout): string {
  const parties = [ajoutes > 0 ? compter(ajoutes, 'ajouté', 'ajoutés') : ''];
  if (remplaces > 0) parties.push('l’ancienne traduction est remplacée');
  if (deja > 0) parties.push(`${compter(deja, 'déjà là', 'déjà là')}`);
  if (refuses > 0) parties.push(compter(refuses, 'refusé (caractères ou longueur)', 'refusés (caractères ou longueur)'));
  const phrase = parties.filter(Boolean).join(', ');
  return `${phrase.charAt(0).toUpperCase()}${phrase.slice(1)}.`;
}
