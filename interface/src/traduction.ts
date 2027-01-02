// La logique de la traduction, sans rien d'affiché : les termes du vocabulaire repérés dans un texte, et ce qui a bougé
// quand une traduction revient dans la langue de départ.

export interface Bout {
  debut: number;
  texte: string;
  marque: boolean;
}

/** Les termes dans une langue : ceux du glossaire, et ceux qui restent tels quels. */
export const termesEn = (langue: 'fr' | 'en', { glossary, keepTerms }: { glossary: { fr: string; en: string }[]; keepTerms: string[] }): string[] => [
  ...glossary.map((paire) => paire[langue]),
  ...keepTerms,
];

const LETTRE = '[\\p{L}\\p{N}_-]';

/** Le texte coupé autour de ses termes. Les plus longs d'abord, et le pluriel d'un seul mot, comme dans le moteur (glossary.js). */
export function reperer(texte: string, termes: readonly string[]): Bout[] {
  const motifs = termes
    .map((terme) => terme.trim())
    .filter((terme) => terme !== '')
    .sort((a, b) => b.length - a.length)
    .map((terme) => {
      const corps = terme.split(/\s+/u).map((mot) => mot.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
      return corps.length === 1 ? `${corps[0] ?? ''}(?:es|s|x)?` : corps.join('\\s+');
    });
  if (motifs.length === 0) return [{ debut: 0, texte, marque: false }];
  const bouts: Bout[] = [];
  let ici = 0;
  for (const trouve of texte.matchAll(new RegExp(`(?<!${LETTRE})(?:${motifs.join('|')})(?!${LETTRE})`, 'giu'))) {
    if (trouve.index > ici) bouts.push({ debut: ici, texte: texte.slice(ici, trouve.index), marque: false });
    bouts.push({ debut: trouve.index, texte: trouve[0], marque: true });
    ici = trouve.index + trouve[0].length;
  }
  bouts.push({ debut: ici, texte: texte.slice(ici), marque: false });
  return bouts;
}

/** Au-delà, comparer deux lignes mot à mot figerait la page : elles se montrent sans marque. */
const COMPARAISONS_MAX = 2_000_000;

const nu = (mot: string): string => mot.replaceAll('’', "'").replace(/^[«"(\s]+|[»").,;:!?…\s]+$/gu, '').toLowerCase();

/** Les mots de `retour` absents de `depart` (plus longue suite commune), ceux qui se suivent dans une seule marque. */
function comparerLigne(depart: string, retour: string): Omit<Bout, 'debut'>[] {
  // Chaque mot garde ses espaces ; une ponctuation seule suit le mot d'avant.
  const decouper = (ligne: string) => ligne.match(/\s*[^\s]+(?:\s+[»:;!?]+)*/gu) ?? [];
  const a = decouper(depart);
  const b = decouper(retour);
  if (a.length * b.length > COMPARAISONS_MAX) return [{ texte: retour, marque: false }];
  const motsA = a.map(nu);
  const motsB = b.map(nu);
  const large = b.length + 1;
  const longueurs = new Uint32Array((a.length + 1) * large);
  const lire = (i: number, j: number) => longueurs[i * large + j] ?? 0;
  for (let i = a.length - 1; i >= 0; i -= 1) {
    for (let j = b.length - 1; j >= 0; j -= 1) {
      longueurs[i * large + j] = motsA[i] === motsB[j] ? lire(i + 1, j + 1) + 1 : Math.max(lire(i + 1, j), lire(i, j + 1));
    }
  }
  const bouts: Omit<Bout, 'debut'>[] = [];
  const ajouter = (texte: string, marque: boolean) => {
    const dernier = bouts.at(-1);
    if (dernier?.marque === marque) {
      dernier.texte += texte;
      return;
    }
    // L'espace d'avant une marque n'en fait pas partie.
    const espace = marque ? (/^\s+/.exec(texte)?.[0] ?? '') : '';
    if (espace && dernier) dernier.texte += espace;
    else if (espace) bouts.push({ texte: espace, marque: false });
    bouts.push({ texte: texte.slice(espace.length), marque });
  };
  let i = 0;
  let j = 0;
  while (j < b.length) {
    const commun = i < a.length && motsA[i] === motsB[j];
    if (!commun && i < a.length && lire(i + 1, j) >= lire(i, j + 1)) {
      i += 1;
      continue;
    }
    ajouter(b[j] ?? '', !commun);
    if (commun) i += 1;
    j += 1;
  }
  return bouts;
}

/** Une relecture : le texte revenu dans sa langue, et le nombre d'endroits où il a bougé. */
export interface Relecture {
  bouts: Bout[];
  ecarts: number;
}

/** Compare ligne à ligne : le moteur traduit chaque ligne à part, elles se répondent donc une à une. */
export function comparer(depart: string, retour: string): Relecture {
  const lignes = depart.split('\n');
  const bouts: Bout[] = [];
  let place = 0;
  for (const [n, ligne] of retour.split('\n').entries()) {
    for (const bout of [...(n > 0 ? [{ texte: '\n', marque: false }] : []), ...comparerLigne(lignes[n] ?? '', ligne)]) {
      if (bout.texte === '') continue;
      bouts.push({ debut: place, ...bout });
      place += bout.texte.length;
    }
  }
  return { bouts, ecarts: bouts.filter((bout) => bout.marque).length };
}

/** « tu » ou « vous », tel qu'un texte français s'adresse à quelqu'un ; null s'il ne le dit pas. */
export function registreDe(texte: string): 'tu' | 'vous' | null {
  const compter = (mots: string) => texte.match(new RegExp(`(?<![\\p{L}'’])(?:${mots})(?![\\p{L}'’])`, 'giu'))?.length ?? 0;
  const tu = compter('tu|te|toi|ton|ta|tes');
  const vous = compter('vous|votre|vos');
  if (tu === vous) return null;
  return tu > vous ? 'tu' : 'vous';
}
