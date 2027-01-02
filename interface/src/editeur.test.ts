import { describe, expect, it } from 'vitest';
import type { Faute } from './api';
import {
  REPETITION,
  autour,
  corrigeables,
  decaler,
  direFautes,
  direLongueur,
  garderMajuscule,
  groupes,
  morceaux,
  motVise,
  peutSApprendre,
  placer,
  toutCorriger,
  voisine,
} from './editeur';

const TEXTE = "Les serveur ont redémarré. J'ai verifier tout. Le portail à changé.";
const faute = (mot: string, suggestions: string[], plus: Partial<Faute> = {}, texte = TEXTE): Faute => {
  const start = texte.indexOf(mot);
  return { start, end: start + mot.length, message: '', suggestions, rule: `r-${mot}`, kind: 'grammaire', ...plus };
};
const TROIS = [faute('à', ['a']), faute('serveur', ['serveurs']), faute('verifier', ['vérifié', 'vérifier'], { kind: 'orthographe' })];

describe('les fautes placées', () => {
  it('se suivent dans l’ordre du texte, sans se recouvrir ni en sortir', () => {
    const trop = { ...faute('à', ['a']), start: 500, end: 501 };
    const vide = { ...faute('à', ['a']), end: faute('à', []).start };
    const recouverte = faute('ont', ['a'], { start: 8, end: 14 });
    expect(placer(TEXTE, [...TROIS, recouverte, trop, vide]).map((f) => f.mot)).toEqual(['serveur', 'verifier', 'à']);
  });

  it('coupent le texte sans rien en perdre, ni souligner l’espace d’après', () => {
    const coupes = morceaux(TEXTE, placer(TEXTE, [faute('serveur ', ['serveurs '])]));
    expect(coupes.map((m) => m.texte).join('')).toBe(TEXTE);
    expect(coupes.find((m) => m.faute)?.texte).toBe('serveur');
    expect(morceaux('', [])).toEqual([{ debut: 0, texte: '', faute: null }]);
  });

  it('suivent leur mot pendant la frappe, et s’effacent quand on les touche', () => {
    const placees = placer(TEXTE, TROIS);
    const devant = `Bonjour. ${TEXTE}`;
    for (const f of decaler(placees, TEXTE, devant)) expect(devant.slice(f.start, f.end)).toBe(f.mot);
    expect(decaler(placees, TEXTE, devant)).toHaveLength(3);
    const touchee = TEXTE.replace('serveur', 'serveurs');
    expect(decaler(placees, TEXTE, touchee).map((f) => f.mot)).toEqual(['verifier', 'à']);
    expect(decaler(placees, TEXTE, '')).toEqual([]);
  });
});

describe('« Tout corriger »', () => {
  it('pose la première proposition des fautes de langue, en un seul remplacement', () => {
    const style = faute('tout', ['l’ensemble'], { kind: 'style' });
    const sansIdee = faute('redémarré', []);
    const placees = placer(TEXTE, [...TROIS, style, sansIdee]);
    expect(corrigeables(placees)).toHaveLength(3);
    const r = toutCorriger(TEXTE, placees);
    expect(r && TEXTE.slice(0, r.debut) + r.par + TEXTE.slice(r.fin)).toBe(
      "Les serveurs ont redémarré. J'ai vérifié tout. Le portail a changé.",
    );
    expect(toutCorriger(TEXTE, placer(TEXTE, [style]))).toBeNull();
  });

  it('sait retirer un mot en trop', () => {
    const texte = 'Il va va bien.';
    const r = toutCorriger(texte, placer(texte, [{ ...faute('va ', [''], {}, texte) }]));
    expect(r).toEqual({ debut: 3, fin: 6, par: '' });
  });
});

it('va d’une faute à l’autre et repart de l’autre bout', () => {
  const placees = placer(TEXTE, TROIS);
  const vers = (place: number, sens: 1 | -1) => voisine(placees, place, sens)?.mot;
  expect(vers(0, 1)).toBe('serveur');
  expect(vers(placees[0]?.end ?? 0, 1)).toBe('verifier');
  expect(vers(TEXTE.length, 1)).toBe('serveur');
  expect(vers(0, -1)).toBe('à');
  expect(vers(placees[1]?.start ?? 0, -1)).toBe('serveur');
  expect(voisine([], 0, 1)).toBeNull();
});

it('dit ce qu’il y a dans le texte', () => {
  const repetition = faute('tout', [], { kind: 'style', rule: REPETITION });
  const typo = faute('portail', [], { kind: 'typographie' });
  expect(direFautes([...TROIS, repetition, typo])).toEqual({ fautes: '3 fautes', reste: ['1 remarque de style', '1 répétition'] });
  expect(direFautes([])).toEqual({ fautes: 'Aucune faute', reste: [] });
  expect(direLongueur("J'ai 2 porte-clés.")).toBe('3 mots · 1 min de lecture');
});

it('n’apprend qu’un mot mal orthographié, d’un seul tenant', () => {
  const [mot] = placer('zorblax', [faute('zorblax', [], { kind: 'orthographe' }, 'zorblax')]);
  if (!mot) throw new Error('faute absente');
  expect(peutSApprendre(mot)).toBe(true);
  expect(peutSApprendre({ ...mot, kind: 'grammaire' })).toBe(false);
  expect(peutSApprendre({ ...mot, mot: 'deux mots' })).toBe(false);
});

describe('le mot dont on cherche les synonymes', () => {
  const texte = 'Regarde l’écran (rapide) du poste de travail.';
  const vise = (debut: number, fin = debut) => motVise(texte, debut, fin)?.mot;
  it('est celui du curseur, sans son article élidé ni sa ponctuation', () => {
    expect(vise(0)).toBe('Regarde');
    expect(vise(texte.indexOf('écran') + 2)).toBe('écran');
    expect(vise(texte.indexOf('rapide'))).toBe('rapide');
    expect(motVise('a  b', 2, 2)).toBeNull();
    expect(motVise('', 0, 0)).toBeNull();
  });
  it('ou une sélection d’un à trois mots', () => {
    const poste = texte.indexOf('poste');
    expect(vise(poste, texte.indexOf('.'))).toBe('poste de travail');
    expect(vise(poste, poste + 6)).toBe('poste');
    expect(vise(0, texte.length)).toBeUndefined();
    expect(vise(texte.indexOf('l’écran'), texte.indexOf(' (rapide'))).toBe('écran');
  });
  it('se rangent par nature, sans doublon', () => {
    const groups = [
      { pos: 'adjectif, nom', words: ['vif', 'prompt', 'vif'] },
      { pos: '', words: ['agile'] },
      { pos: 'adjectif, nom', words: ['preste'] },
    ];
    expect(groupes({ word: 'rapide', groups, lang: 'fr' })).toEqual([
      { titre: 'Adjectif · nom', choix: ['vif', 'prompt', 'preste'] },
      { titre: '', choix: ['agile'] },
    ]);
  });
  it('garde ses majuscules et son contexte', () => {
    expect(garderMajuscule('Rapide', 'agile')).toBe('Agile');
    expect(garderMajuscule('RAPIDE', 'agile')).toBe('AGILE');
    expect(garderMajuscule('rapide', 'agile')).toBe('agile');
    expect(autour(texte, 0, 7)).toBe(texte);
  });
});
