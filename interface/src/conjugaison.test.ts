import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { OptionsConjugaison, VerbeConjugue, VerbeInconnu } from './api';

const conjuguer = vi.hoisted(() => vi.fn<(verbe: string, options: OptionsConjugaison) => Promise<VerbeConjugue | VerbeInconnu>>());
vi.mock('./api', () => ({ conjuguer }));
const { chercherVerbe, direVerbe, enTemps, poser, SANS_OPTION, situer } = await import('./conjugaison');

type Formes = Record<string, string>;
/** Un verbe tel que le moteur le rend ; les temps s'écrivent « Mode Temps », les personnes séparées par « | ». */
const verbe = (infinitive: string, options: OptionsConjugaison, temps: Formes, reste: Partial<VerbeConjugue> = {}): VerbeConjugue => ({
  found: true,
  input: infinitive,
  infinitive,
  others: [],
  fromForm: true,
  info: '',
  auxiliary: 'avoir',
  pronominable: 0,
  incomplete: false,
  options,
  infinitiveForm: infinitive,
  presentParticiple: '',
  pastParticiples: [],
  moods: [...new Set(Object.keys(temps).map((nom) => nom.split(' ')[0] ?? ''))].map((mode) => ({
    name: mode,
    tenses: Object.entries(temps)
      .filter(([nom]) => nom.startsWith(`${mode} `))
      .map(([nom, formes]) => ({ name: nom.slice(mode.length + 1), forms: formes.split('|') })),
  })),
  ...reste,
});

const PRENDRE = {
  'Indicatif Présent': 'je prends|tu prends|il prend|nous prenons|vous prenez|ils prennent',
  'Indicatif Imparfait': 'je prenais|tu prenais|il prenait|nous prenions|vous preniez|ils prenaient',
  'Indicatif Futur': 'je prendrai|tu prendras|il prendra|nous prendrons|vous prendrez|ils prendront',
  'Subjonctif Présent': 'je prenne|tu prennes|il prenne|nous prenions|vous preniez|ils prennent',
  'Indicatif Passé simple': 'je pris|tu pris|il prit|nous prîmes|vous prîtes|ils prirent',
};
const AVOIR_PRIS = { 'Indicatif Passé composé': 'j’ai pris|tu as pris|il a pris|nous avons pris|vous avez pris|ils ont pris' };
const TOMBER = {
  'Indicatif Présent': 'je tombe|tu tombes|il tombe|nous tombons|vous tombez|ils tombent',
  'Indicatif Futur': 'je tomberai|tu tomberas|il tombera|nous tomberons|vous tomberez|ils tomberont',
};
const ETRE_TOMBE = (e: string, ils: string) => ({
  'Indicatif Passé composé': `je suis tombé${e}|tu es tombé${e}|${ils} est tombé${e}|nous sommes tombé${e}s|vous êtes tombé${e}s|${ils}s sont tombé${e}s`,
});
const LEVER = { 'Indicatif Présent': 'je me lève|tu te lèves|il se lève|nous nous levons|vous vous levez|ils se lèvent' };
const ETRE_LEVE = {
  'Indicatif Passé composé':
    'je me suis levé|tu t’es levé|il s’est levé|nous nous sommes levés|vous vous êtes levés|ils se sont levés',
};
const ALLER = {
  'Indicatif Présent': 'je vais|tu vas|il va|nous allons|vous allez|ils vont',
  'Indicatif Futur': 'j’irai|tu iras|il ira|nous irons|vous irez|ils iront',
};

beforeEach(() => {
  conjuguer.mockImplementation((mot, options) => {
    const { compound, feminine } = options;
    if (/^pr[ie]/.test(mot)) return Promise.resolve(verbe('prendre', options, compound ? AVOIR_PRIS : PRENDRE, { fromForm: mot !== 'prendre' }));
    if (/^tomb/.test(mot)) {
      const compose = feminine ? ETRE_TOMBE('e', 'elle') : ETRE_TOMBE('', 'il');
      return Promise.resolve(verbe('tomber', options, compound ? compose : TOMBER, { auxiliary: 'être' }));
    }
    if (/^l[eè]v/.test(mot)) return Promise.resolve(verbe('lever', options, compound ? ETRE_LEVE : LEVER, { auxiliary: 'être' }));
    if (/^(?:vai?s|va|ir)/.test(mot)) return Promise.resolve(verbe('aller', options, compound ? {} : ALLER, { auxiliary: 'être' }));
    return Promise.resolve({ found: false, input: mot, suggestions: [] });
  });
});

/** Le verbe entre crochets, et ses autres temps : « forme (temps) ». */
async function autres(phrase: string): Promise<string[] | null> {
  const debut = phrase.indexOf('[');
  const texte = phrase.replace(/[[\]]/g, '');
  const trouve = await chercherVerbe(texte, debut, phrase.indexOf(']') - 1);
  return trouve?.vise?.choix.map(({ forme, temps }) => `${forme} (${temps})`) ?? null;
}

/** La phrase, une fois ce temps choisi. */
async function devient(phrase: string, temps: string): Promise<string | undefined> {
  const debut = phrase.indexOf('[');
  const texte = phrase.replace(/[[\]]/g, '');
  const vise = (await chercherVerbe(texte, debut, phrase.indexOf(']') - 1))?.vise;
  const choix = vise?.choix.find((c) => c.temps === temps);
  if (!vise || !choix) return undefined;
  const pose = poser(texte, vise.debut, vise.fin, choix.forme);
  return pose ? texte.slice(0, pose.debut) + pose.par + texte.slice(pose.fin) : undefined;
}

describe('un verbe dans sa phrase', () => {
  it('se propose aux autres temps, à la personne du sujet', async () => {
    expect(await autres("Jeudi, nous [prenons] l'escalier.")).toEqual([
      'prenions (imparfait, subjonctif)',
      'prendrons (futur)',
      'avons pris (passé composé)',
      'prîmes (passé simple)',
    ]);
    expect(await autres('Le serveur [prend] feu.')).toContain('prendra (futur)');
    expect(await autres('Il nous [prend] tout.')).toContain('prendra (futur)');
    expect(await autres('Elles les [prennent].')).toContain('prendront (futur)');
  });

  it("suit l'élision du mot d'avant, dans les deux sens", async () => {
    expect(await devient('Je [prends] le train.', 'passé composé')).toBe("J'ai pris le train.");
    expect(await devient("J'ai [pris] le train.", 'présent')).toBe('Je prends le train.');
    expect(await devient('Je ne [vais] pas là.', 'futur')).toBe("Je n'irai pas là.");
    expect(await devient('Je sais que tu [vas] là.', 'futur')).toBe('Je sais que tu iras là.');
  });

  it('garde les pronoms réfléchis', async () => {
    expect(await devient('Nous nous [levons] tôt.', 'passé composé')).toBe('Nous nous sommes levés tôt.');
    expect(await devient('Tu te [lèves] tôt.', 'passé composé')).toBe("Tu t'es levé tôt.");
    expect(await devient("Il s'est [levé] tôt.", 'présent')).toBe('Il se lève tôt.');
  });

  it("n'accorde un participe que si le genre du sujet est connu", async () => {
    expect(await autres('Elle [tombe].')).toContain('est tombée (passé composé)');
    expect(await autres('La pluie [tombe].')).toEqual(['tombera (futur)']);
    expect(await devient('La pluie est [tombée].', 'présent')).toBe('La pluie tombe.');
  });

  it('laisse les temps composés quand la négation les couperait', async () => {
    expect(await autres('Tu ne [prends] pas le train.')).not.toContain('as pris (passé composé)');
    expect(await autres('Tu ne [prends] pas le train.')).toContain('prendras (futur)');
  });

  it('se tait dans le doute', async () => {
    const douteuses = ['Voici la [prise].', 'Il a bien [pris] le train.', 'Tu [prend] le train.', 'Une [tombe].', 'Il faut [prendre] le train.'];
    for (const phrase of douteuses) {
      expect(await autres(phrase), phrase).toBeNull();
    }
    // Un infinitif n'a pas de temps, mais il se conjugue.
    expect(await chercherVerbe('Il faut prendre le train.', 8, 15)).toEqual({ infinitif: 'prendre', vise: null });
    expect(await chercherVerbe('Le serveur dort.', 3, 10)).toBeNull();
  });

  it("dit au moteur ce que la phrase a d'utile", () => {
    expect(situer("Elle s'est levée", 11, 16)).toEqual({
      debut: 7,
      fin: 16,
      sujet: 2,
      feminin: true,
      genreConnu: true,
      pronominal: true,
      nie: false,
      compose: true,
    });
  });
});

describe('le tableau', () => {
  it('nomme les temps et retire les formes qui n’existent pas', () => {
    const pleuvoir = verbe('pleuvoir', SANS_OPTION, { 'Indicatif Présent': '||il pleut|||ils pleuvent', 'Subjonctif Présent': '||il pleuve|||' });
    expect(enTemps(pleuvoir.moods)).toEqual([
      { titre: 'Présent', formes: ['il pleut', 'ils pleuvent'] },
      { titre: 'Subjonctif présent', formes: ['il pleuve'] },
    ]);
    expect(direVerbe({ ...pleuvoir, info: '3ᵉ groupe', incomplete: true })).toBe('3ᵉ groupe · auxiliaire avoir · conjugaison incomplète');
  });
});
