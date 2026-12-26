// Le fichier du moteur qui range une correction dans sa famille (extension/core/shared/mistakes.js), partagé avec
// l'extension : l'interface s'en sert tel quel, pour que les deux comptent pareil.
declare module '*/shared/mistakes.js' {
  export interface Compte {
    family: string;
    label: string;
    rule: string;
    count: number;
    examples?: unknown;
  }
  export function familyOf(faute: { rule: string; kind: string; lang: string }): string | null;
  export function topMistakes(comptes: unknown, combien: number): Compte[];
}
