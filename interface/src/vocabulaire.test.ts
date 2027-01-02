import { describe, expect, it } from 'vitest';
import type { Propres } from './api';
import { direAjout, estListe, filtrer, lignes, onglets } from './vocabulaire';

const propres: Propres = {
  dictionary: ['VLAN', 'Hávamál', 'elegoo'],
  glossary: [{ fr: 'borne', en: 'access point' }],
  keepTerms: ['VLAN'],
  ignored: [
    { word: 'nickel', rule: 'spelling', kind: 'orthographe' },
    { word: 'nickel', rule: 'style_oral', kind: 'style' },
  ],
  disabledKinds: [],
  englishDialect: 'american',
  formalFrench: false,
  repetitionDistance: 30,
  repetitions: true,
  colors: { orthographe: '#ff5c7a', grammaire: '#ff8a1f', style: '#5c8bff' },
  debounceMs: 500,
  trackMistakes: true,
  translateRegister: 'site',
};
const table = lignes(propres);

describe('lignes', () => {
  it('réunit les quatre listes, dans l’ordre alphabétique', () => {
    expect(table.map((l) => l.mot)).toEqual(['borne', 'elegoo', 'Hávamál', 'nickel', 'nickel', 'VLAN', 'VLAN']);
  });

  it('donne une clé à chacune, même pour un mot présent deux fois', () => {
    expect(new Set(table.map((l) => l.cle)).size).toBe(table.length);
  });

  it('rend une table vide sans vocabulaire', () => {
    expect(lignes({ ...propres, dictionary: [], glossary: [], keepTerms: [], ignored: [] })).toEqual([]);
  });
});

describe('filtrer', () => {
  it('cherche sans accents ni majuscules', () => {
    expect(filtrer(table, 'tout', ' HAVA ').map((l) => l.mot)).toEqual(['Hávamál']);
  });

  it('trouve un terme par sa traduction', () => {
    expect(filtrer(table, 'tout', 'access').map((l) => l.mot)).toEqual(['borne']);
  });

  it('ne cherche pas dans l’explication d’un mot', () => {
    expect(filtrer(table, 'tout', 'signalé')).toEqual([]);
  });

  it('garde une seule liste', () => {
    expect(filtrer(table, 'gardes', '').map((l) => l.liste)).toEqual(['gardes']);
  });
});

describe('onglets', () => {
  it('comptent chaque liste', () => {
    expect(onglets(table).map((o) => o.titre)).toEqual(['Tout 7', 'Dictionnaire 3', 'Glossaire 1', 'Gardés 1', 'Ignorés 2']);
    expect(estListe('tout')).toBe(false);
  });
});

describe('direAjout', () => {
  const rien = { ajoutes: 0, deja: 0, remplaces: 0, refuses: 0 };

  it('ne dit que ce qui s’est passé', () => {
    expect(direAjout({ ...rien, ajoutes: 1 })).toBe('1 ajouté.');
    expect(direAjout({ ...rien, ajoutes: 3, deja: 1, refuses: 2 })).toBe('3 ajoutés, 1 déjà là, 2 refusés (caractères ou longueur).');
    expect(direAjout({ ...rien, deja: 1 })).toBe('1 déjà là.');
  });

  it('dit qu’une traduction en remplace une autre', () => {
    expect(direAjout({ ...rien, ajoutes: 1, remplaces: 1 })).toContain('remplacée');
  });
});
