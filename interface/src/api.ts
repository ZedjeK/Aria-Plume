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

/** Une traduction imposée, dans les deux sens. */
export interface Traduit {
  fr: string;
  en: string;
}

/** Une faute que l'utilisateur ne veut plus voir : le mot, et la règle qui le signalait. */
export interface Ignoree {
  word: string;
  rule: string;
  kind: string;
}

export type Genre = 'orthographe' | 'grammaire' | 'style' | 'typographie';
export type Registre = 'site' | 'tu' | 'vous' | 'libre';
export type Anglais = 'american' | 'british' | 'canadian' | 'australian' | 'indian';

/** Les réglages de l'appli que la fenêtre change un par un. */
export interface Reglables {
  disabledKinds: Genre[];
  englishDialect: Anglais;
  formalFrench: boolean;
  repetitionDistance: number;
  repetitions: boolean;
  translateRegister: Registre;
}

/** Le vocabulaire et les réglages propres à l'appli, complets, sous les noms du moteur et de l'extension. */
export interface Propres extends Reglables {
  dictionary: string[];
  glossary: Traduit[];
  keepTerms: string[];
  ignored: Ignoree[];
}

export type Liste = 'dictionnaire' | 'glossaire' | 'gardes' | 'ignores';

export interface Ajout {
  ajoutes: number;
  deja: number;
  remplaces: number;
  refuses: number;
}

export interface Import {
  repris: string[];
  nonRepris: string[];
}

export const lirePropres = (): Promise<Propres> => invoke<Propres>('lire_propres');

export const reglerPropre = <C extends keyof Reglables>(cle: C, valeur: Reglables[C]): Promise<void> =>
  invoke<void>('regler_propre', { cle, valeur });

/** `anglais` : la traduction, pour le glossaire. */
export const ajouterVocabulaire = (liste: Liste, texte: string, anglais: string | null = null): Promise<Ajout> =>
  invoke<Ajout>('ajouter_vocabulaire', { liste, texte, anglais });

export const retirerVocabulaire = (liste: Liste, entree: string | Traduit | Ignoree): Promise<void> =>
  invoke<void>('retirer_vocabulaire', { liste, entree });

// Les quatre suivantes prennent un chemin choisi dans la fenêtre de Windows ; les autres sont refusés.
export const exporterPropres = (chemin: string): Promise<void> => invoke<void>('exporter_propres', { chemin });
export const importerPropres = (chemin: string): Promise<Import> => invoke<Import>('importer_propres', { chemin });
export const exporterDictionnaire = (chemin: string): Promise<void> => invoke<void>('exporter_dictionnaire', { chemin });
export const importerDictionnaire = (chemin: string): Promise<Ajout> => invoke<Ajout>('importer_dictionnaire', { chemin });
