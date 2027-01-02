import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Traduction } from './api';

const traduire = vi.hoisted(() => vi.fn<(texte: string, langue: string, registre: string | null) => Promise<Traduction>>());
vi.mock('./api', () => ({ traduire, corriger: vi.fn() }));
vi.mock('aria-interface', () => ({ messageErreur: (e: unknown) => String(e) }));
const { comparer, registreDe, reperer, termesEn } = await import('./traduction');
const { Traducteur } = await import('./traducteur.svelte');

const marques = (bouts: { texte: string; marque: boolean }[]) => bouts.filter((b) => b.marque).map((b) => b.texte);

describe('le vocabulaire dans un texte', () => {
  it('repère les termes entiers, le plus long d’abord, pluriel compris', () => {
    const termes = termesEn('fr', { glossary: [{ fr: 'mot de passe', en: 'password' }, { fr: 'mot', en: 'word' }], keepTerms: ['C++'] });
    const texte = 'Mot de  passe, deux mots, motif, C++.';
    const bouts = reperer(texte, termes);
    expect(marques(bouts)).toEqual(['Mot de  passe', 'mots', 'C++']);
    expect(bouts.map((b) => b.texte).join('')).toBe(texte);
    expect(reperer(texte, [' '])).toEqual([{ debut: 0, texte, marque: false }]);
  });
});

describe('la relecture', () => {
  it('marque ce qui a bougé, sans compter la ponctuation ni la casse', () => {
    const { bouts, ecarts } = comparer(
      "Bonjour,\nLe commutateur du deuxième étage sera remplacé, et l’accès coupé.",
      "Bonjour,\nLe commutateur de la deuxième étape sera remplacé et l'accès coupé.",
    );
    expect(marques(bouts)).toEqual(['de la', 'étape']);
    expect(ecarts).toBe(2);
    expect(bouts.map((b) => b.texte).join('')).toContain('Bonjour,\nLe commutateur de la');
  });

  it('ne compte rien quand tout revient', () => {
    expect(comparer('Tout va bien :\n\nmerci !', 'Tout va bien :\n\nmerci !').ecarts).toBe(0);
  });

  it('reconnaît le ton du texte de départ', () => {
    expect(registreDe('Pense à ton travail, je t’appelle.')).toBe('tu');
    expect(registreDe('Votre travail vous attend.')).toBe('vous');
    expect(registreDe('Le train part.')).toBeNull();
  });
});

describe('les deux textes', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    traduire.mockReset();
    traduire.mockImplementation((texte, langue) => {
      const from = langue === 'en' || (langue === 'auto' && texte.startsWith('en:')) ? 'en' : 'fr';
      return Promise.resolve({ text: from === 'fr' ? `en:${texte}` : texte.replace(/^en:/, ''), from, to: from === 'fr' ? 'en' : 'fr' });
    });
  });
  afterEach(() => vi.useRealTimers());

  it('écrire d’un côté traduit de l’autre, après une pause', async () => {
    const t = new Traducteur();
    t.saisir('gauche', 'Bon');
    t.saisir('gauche', 'Bonjour');
    expect(t.enCours).toBe(true);
    await vi.advanceTimersByTimeAsync(400);
    expect(traduire).toHaveBeenCalledExactlyOnceWith('Bonjour', 'auto', null);
    expect(t.textes).toEqual({ gauche: 'Bonjour', droite: 'en:Bonjour' });
    expect(t.langues).toEqual({ gauche: 'fr', droite: 'en' });
    expect(t.enCours).toBe(false);
  });

  it('garde le texte que la frappe dans la traduction remplace', async () => {
    const t = new Traducteur();
    t.saisir('gauche', 'Bonjour');
    await vi.advanceTimersByTimeAsync(400);
    t.saisir('droite', 'en:Bonsoir');
    t.saisir('droite', 'en:Bonsoir !');
    await vi.advanceTimersByTimeAsync(400);
    expect(t.textes.gauche).toBe('Bonsoir !');
    t.reprendre();
    await vi.advanceTimersByTimeAsync(0);
    expect(t.textes).toEqual({ gauche: 'Bonjour', droite: 'en:Bonjour' });
    expect(t.garde).toBeNull();
  });

  it('un sens imposé vaut pour les deux côtés', async () => {
    const t = new Traducteur();
    t.choisirSens('fr');
    t.saisir('droite', 'ok');
    await vi.advanceTimersByTimeAsync(400);
    expect(traduire).toHaveBeenLastCalledWith('ok', 'en', null);
    t.echanger();
    expect(t.sens).toBe('en');
    expect(t.textes.gauche).toBe('ok');
  });

  it('ne montre jamais une réponse dépassée', async () => {
    const t = new Traducteur();
    let rendre = (_: Traduction): void => undefined;
    traduire.mockImplementationOnce(() => new Promise((ok) => (rendre = ok)));
    t.saisir('gauche', 'Vieux');
    await vi.advanceTimersByTimeAsync(400);
    t.saisir('gauche', 'Neuf');
    rendre({ text: 'Old', from: 'fr', to: 'en' });
    await vi.advanceTimersByTimeAsync(400);
    expect(t.textes.droite).toBe('en:Neuf');
    t.effacer();
    expect(t.textes).toEqual({ gauche: '', droite: '' });
  });

  it('relit sur le ton du texte, et suit la traduction suivante', async () => {
    const t = new Traducteur();
    t.saisir('gauche', 'Prends ton temps');
    await vi.advanceTimersByTimeAsync(400);
    traduire.mockImplementationOnce(() => Promise.resolve({ text: 'Prends le temps', from: 'en', to: 'fr' }));
    t.basculerRelecture();
    await vi.advanceTimersByTimeAsync(0);
    expect(traduire).toHaveBeenLastCalledWith('en:Prends ton temps', 'en', 'tu');
    expect(t.relecture?.ecarts).toBe(1);
    t.saisir('gauche', 'Autre');
    expect(t.relecture).toBeNull();
    await vi.advanceTimersByTimeAsync(400);
    expect(t.relecture?.ecarts).toBe(0);
    t.basculerRelecture();
    expect(t.relecture).toBeNull();
  });

  it('dit une panne, et une traduction arrêtée', async () => {
    const t = new Traducteur();
    traduire.mockRejectedValueOnce('le moteur est absent');
    t.saisir('gauche', 'Bonjour');
    await vi.advanceTimersByTimeAsync(400);
    expect(t.panne).toBe('le moteur est absent');
    traduire.mockRejectedValueOnce('annulée');
    t.retraduire();
    await vi.advanceTimersByTimeAsync(0);
    expect(t.panne).toBe('Traduction arrêtée.');
    t.retraduire();
    await vi.advanceTimersByTimeAsync(0);
    expect([t.panne, t.textes.droite]).toEqual(['', 'en:Bonjour']);
  });
});
