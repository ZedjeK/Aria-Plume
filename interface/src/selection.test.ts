import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Prise } from './api';
import { nomDeSource, Selection } from './selection.svelte';

const coeur = vi.hoisted(() => ({ lireSelection: vi.fn(), renvoyerSelection: vi.fn() }));
vi.mock('./api', () => coeur);
vi.mock('aria-interface', () => ({ messageErreur: (e: unknown) => String(e) }));

const PRISE: Prise = { numero: 3, texte: 'les serveur', source: 'Note - Bloc-notes', renvoyable: true, message: '' };

async function arrivee(prise: Prise | null = PRISE): Promise<Selection> {
  coeur.lireSelection.mockResolvedValue(prise);
  const selection = new Selection();
  await selection.chercher();
  return selection;
}

beforeEach(() => {
  vi.resetAllMocks();
  coeur.renvoyerSelection.mockResolvedValue(undefined);
});

describe('chercher', () => {
  it("garde le texte pris jusqu'à ce que l'éditeur le prenne", async () => {
    const selection = await arrivee();
    expect(selection.arrivee?.texte).toBe('les serveur');
    expect(selection.origine).toBeNull();
    expect(selection.entrer('mon brouillon')).toBe('les serveur');
    expect(selection.arrivee).toBeNull();
    expect(selection.de('les serveurs')?.source).toBe('Note - Bloc-notes');
  });

  it("dit pourquoi rien n'a été pris, sans toucher au texte ni à son origine", async () => {
    const selection = await arrivee();
    selection.entrer('');
    coeur.lireSelection.mockResolvedValue({ ...PRISE, texte: null, renvoyable: false, message: 'Rien.' });
    await selection.chercher();
    expect(selection.message).toBe('Rien.');
    expect(selection.arrivee).toBeNull();
    expect(selection.de('les serveurs')?.numero).toBe(3);
  });

  it('ne fait rien sans sélection, et dit une panne', async () => {
    const selection = await arrivee(null);
    expect([selection.arrivee, selection.message]).toEqual([null, '']);
    coeur.lireSelection.mockRejectedValue('tombé');
    await selection.chercher();
    expect(selection.message).toBe('tombé');
  });
});

describe('de', () => {
  it("oublie l'origine quand Ctrl+Z ramène le texte d'avant", async () => {
    const selection = await arrivee();
    selection.entrer('mon brouillon');
    expect(selection.de('mon brouillon')).toBeNull();
    expect(selection.de('les serveur')).not.toBeNull();
  });

  it("la garde quand l'éditeur avait déjà ce texte", async () => {
    const selection = await arrivee();
    selection.entrer('les serveur');
    expect(selection.de('les serveur')).not.toBeNull();
  });
});

describe('renvoyer', () => {
  it('renvoie le texte corrigé une seule fois', async () => {
    const selection = await arrivee();
    selection.entrer('');
    expect(await selection.renvoyer('les serveurs')).toBe(true);
    expect(coeur.renvoyerSelection).toHaveBeenCalledExactlyOnceWith(3, 'les serveurs');
    expect(await selection.renvoyer('les serveurs')).toBe(false);
    expect(coeur.renvoyerSelection).toHaveBeenCalledTimes(1);
  });

  it("garde l'origine après un échec, pour réessayer", async () => {
    const selection = await arrivee();
    selection.entrer('');
    coeur.renvoyerSelection.mockRejectedValueOnce('fermée');
    await expect(selection.renvoyer('les serveurs')).rejects.toBe('fermée');
    expect(selection.enCours).toBe(false);
    expect(await selection.renvoyer('les serveurs')).toBe(true);
  });

  it("n'envoie ni un texte vide, ni celui d'avant, ni rien à un terminal", async () => {
    const selection = await arrivee();
    selection.entrer('mon brouillon');
    expect(await selection.renvoyer(' \n')).toBe(false);
    expect(await selection.renvoyer('mon brouillon')).toBe(false);
    const terminal = await arrivee({ ...PRISE, renvoyable: false });
    terminal.entrer('');
    expect(await terminal.renvoyer('les serveurs')).toBe(false);
    expect(coeur.renvoyerSelection).not.toHaveBeenCalled();
  });
});

describe('nomDeSource', () => {
  it('a un nom même pour une fenêtre sans titre', () => {
    expect(nomDeSource('Note')).toBe('Note');
    expect(nomDeSource('')).toBe('un autre logiciel');
  });
});
