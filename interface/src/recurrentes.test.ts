import { expect, it } from 'vitest';
import type { Placee } from './editeur';
import { aCompter, principales } from './recurrentes';

const faute = (rule: string, kind: Placee['kind']): Placee => ({
  start: 0,
  end: 1,
  message: '',
  suggestions: ['à'],
  rule,
  kind,
  mot: 'a',
});

it('compte les fautes de langue dans leur famille, jamais le style', () => {
  const homophone = faute('aria_homophone_a_a', 'grammaire');
  const lot = [homophone, faute('spelling', 'orthographe'), faute('aria_repetition', 'style')];
  expect(aCompter(lot.map((f) => ({ faute: f, par: 'à' })), 'fr').map((a) => a.famille)).toEqual(['homophones', 'orthographe']);
  expect(aCompter([{ faute: homophone, par: 'à' }], 'en')[0]?.famille).toBe('anglaisGrammaire');
});

it('montre les plus fréquentes, même si des comptes sont abîmés', () => {
  const comptes = {
    verbe: { count: 2, last: 'x', examples: [{ from: 'viendras', to: 'viendra' }] },
    homophones: { count: 5, last: 'x', examples: [{ from: 'a', to: '' }] },
    groupe: { count: 1, last: 'x', examples: [null, 3, { from: {} }] },
    inventee: { count: 9 },
    constructor: { count: 9 },
    conjugaison: { count: 'beaucoup' },
    mode: null,
  };
  expect(principales(comptes).map((r) => [r.famille, r.nombre, r.exemples])).toEqual([
    ['homophones', 5, 'a → (retiré)'],
    ['verbe', 2, 'viendras → viendra'],
    ['groupe', 1, ''],
  ]);
  expect(principales(null)).toEqual([]);
});
