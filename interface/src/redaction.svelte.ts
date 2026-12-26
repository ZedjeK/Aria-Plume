// Le texte en cours de correction et ce que le moteur en dit. Il vit à part de la page : quitter la page et y revenir ne le
// perd pas. Il ne s'écrit nulle part, et part avec l'appli.
import { messageErreur } from 'aria-interface';
import { corriger, type Langue } from './api';
import { decaler, placer, type Placee } from './editeur';

/** Au-delà, une relecture à chaque pause figerait la correction (comme dans la 0.41). */
export const LONGUEUR_MAXIMALE = 50_000;

export class Redaction {
  texte = $state('');
  langue = $state<Langue>('auto');
  fautes = $state.raw<Placee[]>([]);
  /** La langue reconnue à la dernière lecture. */
  lue = $state<'fr' | 'en'>('fr');
  /** Les fautes sont celles du texte tel qu'il est là. */
  aJour = $state(true);
  /** Pourquoi la dernière lecture a échoué. */
  panne = $state('');
  readonly tropLong = $derived(this.texte.length > LONGUEUR_MAXIMALE);

  /** La pause attendue après une frappe, en millisecondes. */
  delai = 500;
  #minuteur: ReturnType<typeof setTimeout> | undefined;
  #enCours = false;

  /** Le texte vient de changer. */
  saisir(texte: string): void {
    this.fautes = decaler(this.fautes, this.texte, texte);
    this.texte = texte;
    this.relire(this.delai);
  }

  choisirLangue(langue: Langue): void {
    this.langue = langue;
    this.relire();
  }

  /** Relit le texte, tout de suite ou après une pause. */
  relire(dans = 0): void {
    clearTimeout(this.#minuteur);
    this.aJour = false;
    this.#minuteur = setTimeout(() => void this.#lire(), dans);
  }

  /** Retire des fautes sans attendre la relecture. */
  retirer(aRetirer: (faute: Placee) => boolean): void {
    this.fautes = this.fautes.filter((faute) => !aRetirer(faute));
    this.relire();
  }

  async #lire(): Promise<void> {
    // Une seule lecture à la fois : celle en cours, dépassée, sera suivie d'une autre.
    if (this.#enCours) return;
    const { texte, langue } = this;
    if (texte.trim().length < 2 || this.tropLong) {
      this.fautes = [];
      this.panne = '';
      this.aJour = true;
      return;
    }
    this.#enCours = true;
    const depart = this.#minuteur;
    try {
      const reponse = await corriger(texte, langue);
      if (this.#minuteur === depart) {
        this.fautes = placer(texte, reponse.matches);
        this.lue = reponse.lang;
        this.panne = '';
        this.aJour = true;
      }
    } catch (e) {
      if (this.#minuteur === depart) this.panne = messageErreur(e);
    } finally {
      this.#enCours = false;
      // Demandée pendant cette lecture : si son minuteur est déjà passé, il n'a rien pu lire.
      if (this.#minuteur !== depart) this.relire();
    }
  }
}

export const redaction = new Redaction();
