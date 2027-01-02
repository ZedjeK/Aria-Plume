import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { OptionsConjugaison, VerbeConjugue, VerbeInconnu } from './api';

const conjuguer = vi.hoisted(() => vi.fn<(verbe: string, options: OptionsConjugaison) => Promise<VerbeConjugue | VerbeInconnu>>());
vi.mock('./api', () => ({ conjuguer }));
vi.mock('aria-interface', () => ({ messageErreur: (e: unknown) => String(e) }));
const { Conjugueur } = await import('./conjugueur.svelte');

const rendre = (verbe: string, options: OptionsConjugaison): VerbeConjugue => ({
  found: true,
  input: verbe,
  infinitive: verbe.replace('se ', ''),
  others: [],
  fromForm: false,
  info: '',
  auxiliary: '',
  pronominable: 0,
  incomplete: false,
  options: { ...options, pronominal: options.pronominal || verbe.startsWith('se ') },
  infinitiveForm: verbe,
  presentParticiple: '',
  pastParticiples: [],
  moods: [],
});

beforeEach(() => {
  vi.useFakeTimers();
  conjuguer.mockReset();
  conjuguer.mockImplementation((verbe, options) => Promise.resolve(rendre(verbe, options)));
});
afterEach(() => vi.useRealTimers());

it('conjugue après une pause, une seule fois pour plusieurs frappes', async () => {
  const c = new Conjugueur();
  c.saisir('pren');
  c.saisir('prendre');
  await vi.advanceTimersByTimeAsync(350);
  expect(conjuguer).toHaveBeenCalledTimes(1);
  expect(c.resultat).toMatchObject({ found: true, infinitive: 'prendre' });
  c.saisir(' ');
  expect(c.resultat).toBeNull();
});

it('décocher « pronominal » retire celui du verbe, sans le garder pour le suivant', async () => {
  const c = new Conjugueur();
  c.choisir('se lever');
  await vi.advanceTimersByTimeAsync(0);
  expect(c.options.pronominal).toBe(false);
  c.regler('pronominal', false);
  await vi.advanceTimersByTimeAsync(0);
  expect(c.verbe).toBe('lever');
  expect(c.resultat).toMatchObject({ options: { pronominal: false } });
});

it('dit une panne, qui part à la réussite suivante', async () => {
  const c = new Conjugueur();
  conjuguer.mockRejectedValueOnce('moteur absent');
  c.choisir('aller');
  await vi.advanceTimersByTimeAsync(0);
  expect(c.panne).toBe('moteur absent');
  c.regler('negative', true);
  await vi.advanceTimersByTimeAsync(0);
  expect(c.panne).toBe('');
});
