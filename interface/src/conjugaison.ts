// La conjugaison, sans rien d'affiché : les temps d'un verbe pour la page Conjugaison, et le verbe d'une phrase de
// l'éditeur, retrouvé avec sa personne pour le changer de temps.
//
// Dans une phrase, le doute se tait : sans sujet sûr, un verbe ne se propose pas à un autre temps.
import { conjuguer, type Mode, type OptionsConjugaison, type VerbeConjugue } from './api';
import type { Remplacement } from './editeur';

export const SANS_OPTION: OptionsConjugaison = {
  pronominal: false,
  negative: false,
  compound: false,
  interrogative: false,
  feminine: false,
};

export interface Temps {
  titre: string;
  formes: string[];
}

/** Les temps à montrer : « Futur », « Subjonctif présent », « Impératif présent ». */
export const enTemps = (modes: readonly Mode[]): Temps[] =>
  modes.flatMap(({ name, tenses }) =>
    tenses.map((temps) => ({
      titre: name === 'Indicatif' ? temps.name : `${name} ${temps.name.toLowerCase()}`,
      formes: temps.forms.filter((forme) => forme !== ''),
    })),
  );

/** « 1ᵉʳ groupe · transitif · auxiliaire avoir ». */
export const direVerbe = ({ info, auxiliary, incomplete }: VerbeConjugue): string =>
  [info, `auxiliaire ${auxiliary}`, ...(incomplete ? ['conjugaison incomplète'] : [])].join(' · ');

const AVOIR =
  'ai as a avons avez ont avais avait avions aviez avaient eus eut eûmes eûtes eurent aurai auras aura aurons aurez ' +
  'auront aurais aurait aurions auriez auraient aie aies ait ayons ayez aient';
const ETRE =
  'suis es est sommes êtes sont étais était étions étiez étaient fus fut fûmes fûtes furent serai seras sera serons ' +
  'serez seront serais serait serions seriez seraient sois soit soyons soyez soient';
const AUXILIAIRES = new Set(`${AVOIR} ${ETRE}`.split(' '));

/** Les pronoms qui ne sont que sujets, avec le rang de leur personne. « nous » et « vous » se jugent à part. */
const SUJETS = new Map([
  ['je', 0],
  ['j', 0],
  ['tu', 1],
  ['il', 2],
  ['elle', 2],
  ['on', 2],
  ['ils', 5],
  ['elles', 5],
]);
const AMBIGUS = new Map([
  ['nous', 3],
  ['vous', 4],
]);
/** Ce qui se glisse entre le sujet et son verbe. */
const ENTRE_DEUX = new Set('ne n me m te t se s le la l les lui leur y en'.split(' '));
/** Juste avant un mot, ils en font un nom ou un infinitif, pas un verbe conjugué. */
const AVANT_UN_NOM = new Set(
  ('le la les l un une des du ce cet cette ces mon ma mes ton ta tes son sa ses notre votre nos vos leur leurs au aux ' +
    'de d à en par pour sans sur dans avec').split(' '),
);
const REFLECHIS = new Map([
  [0, ['me', 'm']],
  [1, ['te', 't']],
  [2, ['se', 's']],
  [3, ['nous']],
  [4, ['vous']],
  [5, ['se', 's']],
]);

interface Precedent {
  debut: number;
  mot: string;
  /** Collé par une apostrophe : « j'ai ». */
  colle: boolean;
}

/** Le mot juste avant cette place, sans ponctuation entre les deux. */
function motAvant(texte: string, place: number): Precedent | null {
  const trouve = /([\p{L}-]+)(['’]|[ \u00a0\u202f]+)$/u.exec(texte.slice(Math.max(0, place - 60), place));
  const [tout, mot, lien] = trouve ?? [];
  if (tout === undefined || mot === undefined || lien === undefined) return null;
  return { debut: place - tout.length, mot: mot.toLowerCase(), colle: /['’]/.test(lien) };
}

/** Un verbe dans sa phrase, avant de savoir lequel. */
export interface Situation {
  debut: number;
  fin: number;
  /** Le rang de la personne du sujet ; null si c'est un nom (« le serveur prend »). */
  sujet: number | null;
  feminin: boolean;
  /** Le genre du sujet est connu, donc l'accord du participe aussi. */
  genreConnu: boolean;
  pronominal: boolean;
  nie: boolean;
  /** « ai pris » : l'auxiliaire est dans la place. */
  compose: boolean;
}

/** Ce que la phrase dit d'un mot qui serait un verbe ; null si elle dit qu'il n'en est pas un, ou dans le doute. */
export function situer(texte: string, debut: number, fin: number): Situation | null {
  const mot = texte.slice(debut, fin);
  const premier = motAvant(texte, debut);
  const compose = premier !== null && !premier.colle && AUXILIAIRES.has(premier.mot);
  const ici = compose ? premier.debut : debut;

  const entre: string[] = [];
  let sujet: number | null = null;
  let feminin = false;
  let precedent = motAvant(texte, ici);
  while (precedent && entre.length < 5) {
    const personne = SUJETS.get(precedent.mot);
    if (personne !== undefined) {
      sujet = personne;
      feminin = precedent.mot.startsWith('elle');
      break;
    }
    if (!ENTRE_DEUX.has(precedent.mot) && !AMBIGUS.has(precedent.mot)) break;
    entre.unshift(precedent.mot);
    precedent = motAvant(texte, precedent.debut);
  }
  const explicite = sujet !== null || entre.some((m) => AMBIGUS.has(m));
  if (sujet === null) {
    // « nous nous levons » : le premier est le sujet.
    const rang = entre.findIndex((m) => AMBIGUS.has(m));
    if (rang >= 0) {
      sujet = AMBIGUS.get(entre[rang] ?? '') ?? null;
      entre.splice(rang, 1);
    }
  }
  if (!explicite) {
    const dernier = motAvant(texte, ici);
    // « ce sera » : le sujet de être.
    const deEtre = dernier?.mot === 'ce' && ETRE.split(' ').includes(texte.slice(ici, fin).toLowerCase());
    if (dernier && AVANT_UN_NOM.has(dernier.mot) && !deEtre) return null;
  }
  if (!compose) {
    // « il a bien dit » : un participe, loin de son auxiliaire.
    let avant = precedent;
    for (let n = 0; avant && n < 3; n += 1) {
      if (!explicite && AUXILIAIRES.has(avant.mot)) return null;
      avant = motAvant(texte, avant.debut);
    }
  }
  const reflechis = sujet === null ? ['se', 's'] : (REFLECHIS.get(sujet) ?? []);
  return {
    debut: ici,
    fin,
    sujet,
    feminin: feminin || (compose && !explicite && /es?$/i.test(mot)),
    genreConnu: explicite || compose,
    pronominal: entre.some((m) => reflechis.includes(m)),
    nie: entre.includes('ne') || entre.includes('n'),
    compose,
  };
}

/** Une forme sans son pronom sujet, ni le réfléchi : « nous nous sommes levés » donne « sommes levés ». */
function sansPronoms(forme: string, pronominal: boolean): string {
  const seule = forme.replace(/^(?:je |j['’]|tu |il |elle |on |nous |vous |ils |elles )/u, '');
  return pronominal ? seule.replace(/^(?:me |m['’]|te |t['’]|se |s['’]|nous |vous )/u, '') : seule;
}

/** Les temps proposés dans l'éditeur, dans l'ordre où on les cherche. */
const PROPOSES: [mode: string, temps: string, nom: string][] = [
  ['Indicatif', 'Présent', 'présent'],
  ['Indicatif', 'Imparfait', 'imparfait'],
  ['Indicatif', 'Futur', 'futur'],
  ['Conditionnel', 'Présent', 'conditionnel'],
  ['Indicatif', 'Passé composé', 'passé composé'],
  ['Indicatif', 'Plus-que-parfait', 'plus-que-parfait'],
  ['Subjonctif', 'Présent', 'subjonctif'],
  ['Indicatif', 'Passé simple', 'passé simple'],
];
const PERSONNES = ['je', 'tu', 'il, elle', 'nous', 'vous', 'ils, elles'];

export interface VerbeVise {
  infinitif: string;
  /** Celle du sujet : avec « nous ». */
  personne: string;
  /** Le verbe aux autres temps ; une forme que deux temps partagent n'y est qu'une fois. */
  choix: { forme: string; temps: string }[];
  debut: number;
  fin: number;
}

/** Le verbe d'une phrase aux autres temps ; null si aucune personne ne colle au texte. */
export function viser(texte: string, situation: Situation, simple: VerbeConjugue, compose: VerbeConjugue): VerbeVise | null {
  const { debut, fin, sujet } = situation;
  const ecrit = texte.slice(debut, fin).replace(/\s+/g, ' ').toLowerCase();
  const lire = (verbe: VerbeConjugue, personne: number) => (forme: string[]) =>
    sansPronoms(forme[personne] ?? '', verbe.options.pronominal);
  const source = situation.compose ? compose : simple;
  const possibles = source.moods
    .filter((mode) => mode.name !== 'Impératif')
    .flatMap((mode) => mode.tenses)
    .flatMap(({ forms }) => forms.flatMap((_, i) => (lire(source, i)(forms).toLowerCase() === ecrit ? [i] : [])));
  // Sans pronom, le sujet est un nom : la troisième personne, sinon rien.
  const personne = sujet === null ? [2, 5].find((p) => possibles.includes(p)) : possibles.find((p) => p === sujet);
  if (personne === undefined) return null;

  // « ne prend pas » deviendrait « n'a pris pas » ; « la porte tombe », « est tombé ».
  const suite = /^\s+(\p{L}+)/u.exec(texte.slice(fin))?.[1] ?? '';
  const auxiliaire = !situation.compose && ['être', 'avoir'].includes(simple.infinitive) && /(?:é|i|u|s|t)e?s?$/u.test(suite);
  const accordInconnu = compose.auxiliary === 'être' && !situation.genreConnu;
  const avecComposes = !situation.nie && !accordInconnu && !auxiliaire;

  const choix = new Map<string, string>();
  for (const [mode, temps, nom] of PROPOSES) {
    const estCompose = nom === 'passé composé' || nom === 'plus-que-parfait';
    if (estCompose && !avecComposes) continue;
    const verbe = estCompose ? compose : simple;
    const formes = verbe.moods.find((m) => m.name === mode)?.tenses.find((t) => t.name === temps)?.forms;
    const forme = formes ? lire(verbe, personne)(formes) : '';
    if (forme === '' || forme.toLowerCase() === ecrit || !poser(texte, debut, fin, forme)) continue;
    const deja = choix.get(forme);
    choix.set(forme, deja ? `${deja}, ${nom}` : nom);
  }
  if (choix.size === 0) return null;
  return {
    infinitif: simple.infinitive,
    personne: `avec « ${sujet === null ? (personne === 2 ? 'il' : 'ils') : (PERSONNES[personne] ?? '')} »`,
    choix: [...choix].map(([forme, temps]) => ({ forme, temps })),
    debut,
    fin,
  };
}

const VOYELLE = /^[aeiouyàâéèêëîïôû]/iu;
/** Ce que devient un mot élidé devant une consonne ; « l' » peut être « le » ou « la ». */
const ENTIERS = new Map([
  ['j', 'e'],
  ['n', 'e'],
  ['m', 'e'],
  ['t', 'e'],
  ['s', 'e'],
  ['c', 'e'],
  ['qu', 'e'],
  ['lorsqu', 'e'],
  ['puisqu', 'e'],
]);
const ELIDES = new Set(['je', 'ne', 'me', 'te', 'se', 'le', 'la', 'que', 'lorsque', 'puisque']);

/** Le verbe changé dans son texte, avec l'élision du mot d'avant : « je prends » donne « j'ai pris ». Null si elle est douteuse. */
export function poser(texte: string, debut: number, fin: number, forme: string): Remplacement | null {
  const seul: Remplacement = { debut, fin, par: forme };
  // Le même début de mot garde ce que le texte a choisi (« j'habite », « je hais »).
  if (texte.charAt(debut).toLowerCase() === forme.charAt(0).toLowerCase()) return seul;
  const avant = motAvant(texte, debut);
  if (!avant) return seul;
  const ecrit = texte.slice(avant.debut, avant.debut + avant.mot.length);
  const voyelle = VOYELLE.test(forme);
  if (avant.colle && !voyelle) {
    const fini = ENTIERS.get(avant.mot);
    return fini === undefined ? null : { debut: avant.debut, fin, par: `${ecrit}${fini} ${forme}` };
  }
  if (!avant.colle && voyelle) {
    // « ce a été » s'écrit « ç'a été » : trop rare pour s'y risquer.
    if (avant.mot === 'ce') return /^[eé]/iu.test(forme) ? { debut: avant.debut, fin, par: `${ecrit.slice(0, -1)}'${forme}` } : null;
    if (ELIDES.has(avant.mot)) return { debut: avant.debut, fin, par: `${ecrit.slice(0, -1)}'${forme}` };
  }
  return seul;
}

/** Le verbe écrit à cette place, et de quoi le changer de temps ; `infinitif` seul quand la phrase ne suffit pas. */
export async function chercherVerbe(
  texte: string,
  debut: number,
  fin: number,
): Promise<{ infinitif: string; vise: VerbeVise | null } | null> {
  const mot = texte.slice(debut, fin);
  if (/\s/.test(mot)) return null;
  const situation = situer(texte, debut, fin);
  const options = { ...SANS_OPTION, pronominal: situation?.pronominal ?? false, feminine: situation?.feminin ?? false };
  const [simple, compose] = await Promise.all([conjuguer(mot, options), conjuguer(mot, { ...options, compound: true })]);
  if (!simple.found || !compose.found) return null;
  const vise = situation && viser(texte, situation, simple, compose);
  // Un nom qui est aussi une forme de verbe (« la porte ») : rien à conjuguer.
  return vise || !simple.fromForm ? { infinitif: simple.infinitive, vise } : null;
}
