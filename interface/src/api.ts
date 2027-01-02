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
  kind: Genre;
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

/** Des synonymes de même nature (« verbe », « adjectif, nom »). */
export interface GroupeDeSynonymes {
  pos: string;
  words: string[];
}

export interface Synonymes {
  word: string;
  /** Le mot du dictionnaire, quand le texte en a une forme accordée. */
  lemma?: string | undefined;
  /** Vrai quand les synonymes n'ont pas pu être accordés comme le mot. */
  base?: boolean | undefined;
  groups: GroupeDeSynonymes[];
  lang: 'fr' | 'en';
}

/** Les synonymes d'un à trois mots ; `contexte` : le texte autour, qui en dit la langue. */
export const synonymes = (mot: string, contexte: string, langue: Langue): Promise<Synonymes> =>
  invoke<Synonymes>('synonymes', { mot, contexte, langue });

/**
 * La traduction dans l'autre langue ; « annulée » si sa tâche a été annulée, ou si une autre traduction l'a remplacée.
 * `registre` : pour ce texte seulement, vers le français ; null : celui des Paramètres.
 */
export const traduire = (texte: string, langue: Langue, registre: 'tu' | 'vous' | null = null): Promise<Traduction> =>
  invoke<Traduction>('traduire', { texte, langue, registre });

export interface OptionsConjugaison {
  pronominal: boolean;
  negative: boolean;
  /** Les temps composés à la place des temps simples. */
  compound: boolean;
  interrogative: boolean;
  feminine: boolean;
}

export interface Mode {
  /** « Indicatif », « Subjonctif »… */
  name: string;
  /** Les six personnes (trois à l'impératif), avec leur pronom ; vide pour une forme qui n'existe pas. */
  tenses: { name: string; forms: string[] }[];
}

export interface VerbeConjugue {
  found: true;
  input: string;
  infinitive: string;
  /** Les autres verbes que cette forme peut être. */
  others: string[];
  /** Le verbe était donné conjugué. */
  fromForm: boolean;
  info: string;
  auxiliary: string;
  /** -1 : jamais ; 0 : possible ; 1 : toujours ; 2 : cas particuliers. */
  pronominable: number;
  incomplete: boolean;
  /** Celles qui ont servi : un verbe toujours pronominal le reste. */
  options: OptionsConjugaison;
  infinitiveForm: string;
  presentParticiple: string;
  pastParticiples: string[];
  moods: Mode[];
}

export interface VerbeInconnu {
  found: false;
  input: string;
  /** Des verbes proches. */
  suggestions: string[];
}

/** Tous les temps d'un verbe, à l'infinitif ou conjugué. */
export const conjuguer = (verbe: string, options: OptionsConjugaison): Promise<VerbeConjugue | VerbeInconnu> =>
  invoke<VerbeConjugue | VerbeInconnu>('conjuguer', { verbe, options });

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

/** Les couleurs des soulignements, en « #rrggbb » ; la typographie prend celle du style. */
export type Couleurs = Record<'orthographe' | 'grammaire' | 'style', string>;

/** Les réglages de l'appli que la fenêtre change un par un. */
export interface Reglables {
  /** Une couleur absente reprend celle d'origine. */
  colors: Partial<Couleurs>;
  /** La pause attendue avant de relire, en millisecondes. */
  debounceMs: number;
  disabledKinds: Genre[];
  englishDialect: Anglais;
  formalFrench: boolean;
  repetitionDistance: number;
  repetitions: boolean;
  /** Compter les corrections acceptées. */
  trackMistakes: boolean;
  translateRegister: Registre;
}

/** Le vocabulaire et les réglages propres à l'appli, complets, sous les noms du moteur et de l'extension. */
export interface Propres extends Reglables {
  colors: Couleurs;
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

/** Ne signale plus ce mot pour cette règle ; la page Vocabulaire le garde, et sait l'en retirer. */
export const ignorerFaute = (faute: Ignoree): Promise<void> => invoke<void>('ignorer_faute', { faute });

/** Une correction acceptée, dans sa famille de fautes (`recurrentes.ts`). */
export interface Acceptee {
  famille: string;
  mot: string;
  correction: string;
}

/** Les corrections comptées, par famille, telles que `reglages.json` les garde. */
export interface Recurrentes {
  familles: unknown;
  depuis: string | null;
}

export const noterCorrections = (acceptees: Acceptee[]): Promise<void> =>
  invoke<void>('noter_corrections', { acceptees, quand: new Date().toISOString() });
export const lireRecurrentes = (): Promise<Recurrentes> => invoke<Recurrentes>('lire_recurrentes');
export const effacerRecurrentes = (): Promise<void> => invoke<void>('effacer_recurrentes');

/** Ce que le raccourci global a rapporté d'un autre logiciel. */
export interface Prise {
  numero: number;
  /** Null si rien n'a pu être pris ; `message` dit pourquoi. */
  texte: string | null;
  /** Le titre de la fenêtre d'origine, vide s'il n'y en a pas. */
  source: string;
  /** Le texte peut repartir à la place de la sélection ; pas dans un terminal. */
  renvoyable: boolean;
  message: string;
}

/** La sélection qui attend, une seule fois ; null s'il n'y en a pas. L'événement « selection » en annonce une. */
export const lireSelection = (): Promise<Prise | null> => invoke<Prise | null>('lire_selection');

/** Remplace la sélection d'origine par `texte`, puis range la fenêtre. Un échec le laisse dans le presse-papiers. */
export const renvoyerSelection = (numero: number, texte: string): Promise<void> =>
  invoke<void>('renvoyer_selection', { numero, texte });

export const retirerVocabulaire = (liste: Liste, entree: string | Traduit | Ignoree): Promise<void> =>
  invoke<void>('retirer_vocabulaire', { liste, entree });

// Les quatre suivantes prennent un chemin choisi dans la fenêtre de Windows ; les autres sont refusés.
export const exporterPropres = (chemin: string): Promise<void> => invoke<void>('exporter_propres', { chemin });
export const importerPropres = (chemin: string): Promise<Import> => invoke<Import>('importer_propres', { chemin });
export const exporterDictionnaire = (chemin: string): Promise<void> => invoke<void>('exporter_dictionnaire', { chemin });
export const importerDictionnaire = (chemin: string): Promise<Ajout> => invoke<Ajout>('importer_dictionnaire', { chemin });
