import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Correction } from './api';

const corriger = vi.hoisted(() => vi.fn<(texte: string, langue: string) => Promise<Correction>>());
vi.mock('./api', () => ({ corriger }));
vi.mock('aria-interface', () => ({ messageErreur: (e: unknown) => String(e) }));
const { LONGUEUR_MAXIMALE, Redaction } = await import('./redaction.svelte');

/** Le moteur signale chaque « faut ». */
const lire = (texte: string): Correction => ({
  lang: 'fr',
  matches: [...texte.matchAll(/faut/g)].map((m) => ({
    start: m.index,
    end: m.index + 4,
    message: '',
    suggestions: ['faute'],
    rule: 'spelling',
    kind: 'orthographe',
  })),
});

beforeEach(() => {
  vi.useFakeTimers();
  corriger.mockReset();
  corriger.mockImplementation((texte) => Promise.resolve(lire(texte)));
});
afterEach(() => vi.useRealTimers());

describe('le texte en cours', () => {
  it('se relit après la pause, une seule fois pour plusieurs frappes', async () => {
    const r = new Redaction();
    r.saisir('Une fau');
    await vi.advanceTimersByTimeAsync(300);
    r.saisir('Une faut');
    expect(r.aJour).toBe(false);
    await vi.advanceTimersByTimeAsync(499);
    expect(corriger).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(corriger).toHaveBeenCalledExactlyOnceWith('Une faut', 'auto');
    expect(r.fautes.map((f) => f.mot)).toEqual(['faut']);
    expect(r.aJour).toBe(true);
  });

  it('ne montre jamais une lecture dépassée, et relit ce qui a changé', async () => {
    const r = new Redaction();
    let rendre: (c: Correction) => void = () => {};
    corriger.mockImplementationOnce(() => new Promise((resoudre) => (rendre = resoudre)));
    r.saisir('Une faut ici');
    await vi.advanceTimersByTimeAsync(500);
    r.saisir('Ici, une faut');
    await vi.advanceTimersByTimeAsync(600);
    expect(corriger).toHaveBeenCalledTimes(1);
    rendre(lire('Une faut ici'));
    await vi.advanceTimersByTimeAsync(0);
    await vi.advanceTimersByTimeAsync(0);
    expect(corriger).toHaveBeenLastCalledWith('Ici, une faut', 'auto');
    expect(r.fautes.map((f) => f.start)).toEqual([9]);
    expect(r.aJour).toBe(true);
  });

  it('dit pourquoi une lecture échoue, et s’en remet', async () => {
    const r = new Redaction();
    corriger.mockRejectedValueOnce('le moteur s’est arrêté');
    r.saisir('Une faut');
    await vi.advanceTimersByTimeAsync(500);
    expect(r.panne).toBe('le moteur s’est arrêté');
    expect(corriger).toHaveBeenCalledTimes(1);
    r.relire();
    await vi.advanceTimersByTimeAsync(0);
    expect(r.panne).toBe('');
    expect(r.fautes).toHaveLength(1);
  });

  it('n’envoie ni un texte vide ni un texte démesuré', async () => {
    const r = new Redaction();
    r.saisir('Une faut');
    await vi.advanceTimersByTimeAsync(500);
    r.saisir(' ');
    await vi.advanceTimersByTimeAsync(500);
    expect(r.fautes).toEqual([]);
    r.saisir('a'.repeat(LONGUEUR_MAXIMALE + 1));
    await vi.advanceTimersByTimeAsync(500);
    expect(r.tropLong).toBe(true);
    expect(corriger).toHaveBeenCalledTimes(1);
  });
});
