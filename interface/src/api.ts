// Les commandes Rust de l'appli que l'interface peut appeler (appli\src\commandes.rs), avec leurs types. Celles du
// socle viennent du paquet aria-interface. Une commande ajoutée ici doit aussi l'être dans appli\build.rs et dans
// appli\capabilities\principale.json.
import { invoke } from '@tauri-apps/api/core';

/** Une faute trouvée dans un texte : sa place (comme `texte.slice`), son explication et ses propositions. */
export interface Faute {
  start: number;
  end: number;
  message: string;
  suggestions: string[];
  rule: string;
}

export interface Correction {
  matches: Faute[];
  lang: 'fr' | 'en';
}

export interface Traduction {
  text: string;
  from: 'fr' | 'en';
  to: 'fr' | 'en';
}

export type Langue = 'auto' | 'fr' | 'en';

export const corriger = (texte: string, langue: Langue): Promise<Correction> =>
  invoke<Correction>('corriger', { texte, langue });

/** La traduction dans l'autre langue ; « annulée » si sa tâche a été annulée. */
export const traduire = (texte: string, langue: Langue): Promise<Traduction> =>
  invoke<Traduction>('traduire', { texte, langue });
