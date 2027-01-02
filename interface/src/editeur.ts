// La logique de l'éditeur de correction, sans rien d'affiché : où sont les fautes, laquelle vient ensuite, ce que « Tout
// corriger » pose, le mot dont on cherche les synonymes. Les comportements viennent de la 0.41
// (extension\popup\popup.js et extension\content\checker.js).
import type { Faute, Genre, Synonymes } from './api';

/** Une faute placée dans le texte montré. */
export interface Placee extends Faute {
  /** Le mot souligné, tel qu'il est dans le texte. */
  mot: string;
}

/** Un bout de texte, souligné ou non. */
export interface Morceau {
  debut: number;
  texte: string;
  faute: Placee | null;
}

/** Un passage à remplacer dans le texte. */
export interface Remplacement {
  debut: number;
  fin: number;
  par: string;
}

export const REPETITION = 'aria_repetition';

const bornesInclues = (a: Faute, b: Faute): number => a.start - b.start || b.end - a.end;

/** Les fautes à montrer, dans l'ordre du texte. Quand deux se recouvrent, la première : corrigée, l'autre reviendra. */
export function placer(texte: string, fautes: readonly Faute[]): Placee[] {
  const placees: Placee[] = [];
  for (const faute of [...fautes].sort(bornesInclues)) {
    if (faute.start < (placees.at(-1)?.end ?? 0) || faute.end <= faute.start || faute.end > texte.length) continue;
    const suggestions = [...new Set(faute.suggestions)];
    placees.push({ ...faute, suggestions, mot: texte.slice(faute.start, faute.end) });
  }
  return placees;
}

/** Le texte coupé aux fautes. L'espace que certaines règles prennent avec le mot n'est pas souligné. */
export function morceaux(texte: string, fautes: readonly Placee[]): Morceau[] {
  const coupes: Morceau[] = [];
  let ici = 0;
  for (const faute of fautes) {
    const mot = faute.mot.trimEnd() || faute.mot;
    if (faute.start > ici) coupes.push({ debut: ici, texte: texte.slice(ici, faute.start), faute: null });
    coupes.push({ debut: faute.start, texte: mot, faute });
    ici = faute.start + mot.length;
  }
  coupes.push({ debut: ici, texte: texte.slice(ici), faute: null });
  return coupes;
}

/**
 * Pendant la frappe, en attendant la relecture : les fautes d'après la modification suivent leur mot, celles qu'elle
 * touche s'effacent.
 */
export function decaler(fautes: readonly Placee[], avant: string, apres: string): Placee[] {
  const court = Math.min(avant.length, apres.length);
  let debut = 0;
  while (debut < court && avant[debut] === apres[debut]) debut += 1;
  let fin = 0;
  while (fin < court - debut && avant[avant.length - 1 - fin] === apres[apres.length - 1 - fin]) fin += 1;
  const reprise = avant.length - fin;
  const ecart = apres.length - avant.length;
  return fautes.flatMap((faute) => {
    if (faute.end < debut) return [faute];
    if (faute.start > reprise) return [{ ...faute, start: faute.start + ecart, end: faute.end + ecart }];
    return [];
  });
}

/** Une faute de langue : ce que compte « fautes » et ce que « Tout corriger » corrige. */
const deLangue = (faute: Faute): boolean => faute.kind === 'orthographe' || faute.kind === 'grammaire';

/** Les fautes que « Tout corriger » corrige : orthographe et grammaire, avec au moins une proposition. */
export const corrigeables = (fautes: readonly Placee[]): Placee[] =>
  fautes.filter((faute) => deLangue(faute) && faute.suggestions.length > 0);

/** Un seul remplacement, de la première faute à la dernière : un seul Ctrl+Z l'annule. */
export function toutCorriger(texte: string, fautes: readonly Placee[]): Remplacement | null {
  const liste = corrigeables(fautes);
  const premiere = liste[0];
  if (!premiere) return null;
  let par = '';
  let ici = premiere.start;
  for (const faute of liste) {
    par += texte.slice(ici, faute.start) + (faute.suggestions[0] ?? faute.mot);
    ici = faute.end;
  }
  return { debut: premiere.start, fin: ici, par };
}

/** La faute d'après (ou d'avant) cette place ; au bout du texte, on repart de l'autre bout. */
export function voisine(fautes: readonly Placee[], place: number, sens: 1 | -1): Placee | null {
  const trouvee =
    sens === 1 ? fautes.find((faute) => faute.start >= place) : fautes.findLast((faute) => faute.end <= place);
  return trouvee ?? fautes.at(sens === 1 ? 0 : -1) ?? null;
}

/** La même faute, dans une autre liste : après une relecture, ou une fois décalée. */
export const memeFaute = (a: Placee, b: Placee): boolean => a.start === b.start && a.end === b.end && a.rule === b.rule;

const accorder = (nombre: number, un: string, plusieurs = `${un}s`): string => `${nombre} ${nombre > 1 ? plusieurs : un}`;

const MOTS = /[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu;
const MOTS_PAR_MINUTE = 230;

export const compterMots = (texte: string): number => texte.match(MOTS)?.length ?? 0;

/** « 63 mots · 1 min de lecture ». */
export function direLongueur(texte: string): string {
  const mots = compterMots(texte);
  return `${accorder(mots, 'mot')} · ${Math.max(1, Math.round(mots / MOTS_PAR_MINUTE))} min de lecture`;
}

/** « 5 fautes », puis le reste : « 1 remarque de style », « 2 répétitions ». */
export function direFautes(fautes: readonly Faute[]): { fautes: string; reste: string[] } {
  const repetitions = fautes.filter((faute) => faute.rule === REPETITION).length;
  const langue = fautes.filter(deLangue).length;
  const style = fautes.length - langue - repetitions;
  return {
    fautes: langue > 0 ? accorder(langue, 'faute') : 'Aucune faute',
    reste: [
      ...(style > 0 ? [accorder(style, 'remarque de style', 'remarques de style')] : []),
      ...(repetitions > 0 ? [accorder(repetitions, 'répétition')] : []),
    ],
  };
}

export const NOMS_GENRES: Record<Genre, string> = {
  orthographe: 'Orthographe',
  grammaire: 'Grammaire',
  style: 'Style',
  typographie: 'Typographie',
};

/** Le nom montré d'une faute : son genre, ou « Répétition ». */
export const nomDe = (faute: Faute): string => (faute.rule === REPETITION ? 'Répétition' : NOMS_GENRES[faute.kind]);

const MOT_DU_DICTIONNAIRE = /^[\p{L}\p{N}][\p{L}\p{N}'’._-]{0,59}$/u;

/** Seul un mot mal orthographié, et d'un seul tenant, s'ajoute au dictionnaire. */
export const peutSApprendre = (faute: Placee): boolean =>
  faute.kind === 'orthographe' && MOT_DU_DICTIONNAIRE.test(faute.mot.trim());

const LETTRE = /[\p{L}\p{N}'’-]/u;
const ELISION = /^(?:[ldjmnstc]|qu|jusqu|lorsqu|puisqu)['’]/iu;

function motEntier(texte: string, debut: number, fin: number): [number, number] {
  let de = debut;
  let a = fin;
  while (de > 0 && LETTRE.test(texte.charAt(de - 1))) de -= 1;
  while (a < texte.length && LETTRE.test(texte.charAt(a))) a += 1;
  // Ni apostrophe ni tiret au bord ; « l'écran » : on cherche « écran ».
  while (de < a && /['’-]/.test(texte.charAt(de))) de += 1;
  while (a > de && /['’-]/.test(texte.charAt(a - 1))) a -= 1;
  const elision = ELISION.exec(texte.slice(de, a))?.[0].length ?? 0;
  return elision < a - de ? [de + elision, a] : [de, a];
}

/** Ce dont on cherche les synonymes : le mot du curseur, ou une sélection d'un à trois mots ; null s'il n'y en a pas. */
export function motVise(texte: string, debut: number, fin: number): { debut: number; fin: number; mot: string } | null {
  let de = debut;
  let a = fin;
  if (debut === fin) [de, a] = motEntier(texte, debut, fin);
  else {
    const choisi = texte.slice(debut, fin);
    de += choisi.length - choisi.trimStart().length;
    a = de + choisi.trim().length;
    // Un double-clic sur « l'écran » prend tout : on cherche « écran ».
    if (!/\s/.test(texte.slice(de, a))) [de, a] = motEntier(texte, de, a);
  }
  const mot = texte.slice(de, a);
  return /[\p{L}\p{N}]/u.test(mot) && mot.length <= 60 && mot.split(/\s+/u).length <= 3 ? { debut: de, fin: a, mot } : null;
}

/** Le texte autour d'un mot : il en dit la langue. */
export const autour = (texte: string, debut: number, fin: number): string =>
  texte.slice(Math.max(0, debut - 200), fin + 200);

/** Les synonymes par nature, chacune une seule fois : « Adjectif · nom ». */
export function groupes({ groups }: Synonymes): { titre: string; choix: string[] }[] {
  const parNature = new Map<string, Set<string>>();
  for (const { pos, words } of groups) {
    const titre = (pos.charAt(0).toUpperCase() + pos.slice(1)).replaceAll(', ', ' · ');
    const choix = parNature.get(titre) ?? new Set();
    for (const mot of words) choix.add(mot);
    parNature.set(titre, choix);
  }
  return [...parNature].map(([titre, choix]) => ({ titre, choix: [...choix] }));
}

/** « Rapide » donne « Agile », « RAPIDE » donne « AGILE ». */
export function garderMajuscule(origine: string, mot: string): string {
  if (origine.length > 1 && origine === origine.toUpperCase() && /\p{Lu}/u.test(origine)) return mot.toUpperCase();
  return /^\p{Lu}/u.test(origine) ? mot.charAt(0).toUpperCase() + mot.slice(1) : mot;
}
