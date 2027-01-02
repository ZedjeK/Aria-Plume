// Le verbe de la page Conjugaison, ses options et ce que le moteur en dit. Il vit à part de la page, qui le retrouve au retour.
import { messageErreur } from 'aria-interface';
import { conjuguer, type OptionsConjugaison, type VerbeConjugue, type VerbeInconnu } from './api';
import { SANS_OPTION } from './conjugaison';

/** La pause attendue après une frappe (celle de la 0.41), en millisecondes. */
const PAUSE = 350;

export class Conjugueur {
  verbe = $state('');
  /** Les choix de l'utilisateur ; un verbe toujours pronominal ne les change pas pour le suivant. */
  options = $state<OptionsConjugaison>({ ...SANS_OPTION });
  resultat = $state.raw<VerbeConjugue | VerbeInconnu | null>(null);
  panne = $state('');

  #minuteur: ReturnType<typeof setTimeout> | undefined;
  #tour = 0;

  saisir(verbe: string): void {
    this.verbe = verbe;
    this.#demander(PAUSE);
  }

  /** Un verbe choisi, non tapé. */
  choisir(verbe: string): void {
    this.verbe = verbe;
    this.#demander(0);
  }

  regler(option: keyof OptionsConjugaison, actif: boolean): void {
    // « se lever » coche la case : la décocher demande « lever ».
    if (option === 'pronominal' && !actif && !this.options.pronominal && this.resultat?.found) {
      this.verbe = this.resultat.infinitive;
    }
    this.options[option] = actif;
    this.#demander(0);
  }

  #demander(dans: number): void {
    clearTimeout(this.#minuteur);
    this.#tour += 1;
    const tour = this.#tour;
    if (this.verbe.trim() === '') {
      this.resultat = null;
      this.panne = '';
      return;
    }
    this.#minuteur = setTimeout(() => void this.#conjuguer(tour), dans);
  }

  async #conjuguer(tour: number): Promise<void> {
    try {
      const resultat = await conjuguer(this.verbe, { ...this.options });
      if (tour !== this.#tour) return;
      this.resultat = resultat;
      this.panne = '';
    } catch (e) {
      if (tour === this.#tour) this.panne = messageErreur(e);
    }
  }
}

export const conjugueur = new Conjugueur();
