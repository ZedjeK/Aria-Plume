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

/** Une chose à télécharger pour le moteur ; `reste` : les octets encore à recevoir. */
export interface ATelecharger {
  nom: string;
  version: string;
  source: string;
  reste: number;
}

export interface EtatMoteur {
  /** Tout ce qu'il faut pour corriger et traduire est là. */
  pret: boolean;
  /** Ce qui manque, ou ce que cette version de l'appli met à jour ; vide si tout est à jour. */
  aTelecharger: ATelecharger[];
}

/** Ce que la 0.41 a laissé hors de son dossier et qui vise encore son exe, parti depuis. */
export interface RestesAncienne {
  raccourci: boolean;
  demarrage: boolean;
}

export type Langue = 'auto' | 'fr' | 'en';

export const corriger = (texte: string, langue: Langue): Promise<Correction> =>
  invoke<Correction>('corriger', { texte, langue });

/** La traduction dans l'autre langue ; « annulée » si sa tâche a été annulée. */
export const traduire = (texte: string, langue: Langue): Promise<Traduction> =>
  invoke<Traduction>('traduire', { texte, langue });

export const etatMoteur = (): Promise<EtatMoteur> => invoke<EtatMoteur>('etat_moteur');

/** Télécharge et installe ce qui manque au moteur ; « annulée » si sa tâche a été annulée. */
export const installerMoteur = (): Promise<void> => invoke<void>('installer_moteur');

export const restesAncienne = (): Promise<RestesAncienne> => invoke<RestesAncienne>('restes_ancienne');

/** Fait suivre à cette version le raccourci du Bureau et le démarrage avec Windows de l'ancienne. */
export const rattacherAncienne = (): Promise<void> => invoke<void>('rattacher_ancienne');
