// Les corrections acceptées, rangées par famille de fautes comme le fait l'extension.
import { familyOf, topMistakes } from '../../extension/core/shared/mistakes.js';
import type { Acceptee } from './api';
import type { Placee } from './editeur';

/** Ce qui se compte parmi des corrections acceptées : ni le style, ni la typographie, ni les répétitions. */
export const aCompter = (corrections: { faute: Placee; par: string }[], langue: 'fr' | 'en'): Acceptee[] =>
  corrections.flatMap(({ faute, par }) => {
    const famille = familyOf({ rule: faute.rule, kind: faute.kind, lang: langue });
    return famille ? [{ famille, mot: faute.mot, correction: par }] : [];
  });

export interface Recurrente {
  famille: string;
  titre: string;
  /** La règle, en une ligne. */
  regle: string;
  nombre: number;
  /** « a → à · et → est ». */
  exemples: string;
}

/** Un exemple tel qu'il doit être ; un fichier importé peut en porter d'abîmés. */
const estUnExemple = (e: unknown): e is { from: string; to: string } =>
  typeof e === 'object' && e !== null && 'from' in e && 'to' in e && typeof e.from === 'string' && typeof e.to === 'string';

/** Les familles où l'utilisateur se trompe le plus, la première en tête. */
export const principales = (familles: unknown): Recurrente[] =>
  topMistakes(familles, 5)
    .filter(({ label, count }) => typeof label === 'string' && typeof count === 'number')
    .map(({ family, label, rule, count, examples }) => ({
      famille: family,
      titre: label,
      regle: rule,
      nombre: count,
      exemples: (Array.isArray(examples) ? examples : [])
        .filter(estUnExemple)
        .map((e) => `${e.from} → ${e.to || '(retiré)'}`)
        .join(' · '),
    }));
