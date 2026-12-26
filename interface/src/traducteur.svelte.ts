// Les deux textes de la page Traduction : écrire dans l'un traduit vers l'autre. Ils vivent à part de la page, comme celui de
// l'éditeur : quitter la page et y revenir ne les perd pas. Rien ne s'écrit sur le disque.
import { messageErreur } from 'aria-interface';
import { traduire, type Langue } from './api';
import { LONGUEUR_MAXIMALE } from './redaction.svelte';
import { comparer, registreDe, type Relecture } from './traduction';

export type Cote = 'gauche' | 'droite';
type Connue = 'fr' | 'en';

export const autreCote = (cote: Cote): Cote => (cote === 'gauche' ? 'droite' : 'gauche');
const autreLangue = (langue: Connue): Connue => (langue === 'fr' ? 'en' : 'fr');

/** La pause attendue après une frappe (celle de la 0.41), en millisecondes. */
const PAUSE = 400;

export class Traducteur {
  textes = $state<Record<Cote, string>>({ gauche: '', droite: '' });
  /** La langue de chaque côté, une fois reconnue. */
  langues = $state<Record<Cote, Connue | null>>({ gauche: null, droite: null });
  /** La langue du côté gauche ; « auto » : trouvée d'après le texte. */
  sens = $state<Langue>('auto');
  /** Vers le français ; null : celui des Paramètres. */
  registre = $state<'tu' | 'vous' | null>(null);
  /** Le côté écrit à la main ; l'autre est la traduction. */
  source = $state<Cote>('gauche');
  enCours = $state(false);
  panne = $state('');
  /** La relecture est demandée ; elle suit alors chaque traduction. */
  aRelire = $state(false);
  relecture = $state.raw<Relecture | null>(null);
  /** Le texte qu'une frappe de l'autre côté est en train de remplacer. */
  garde = $state.raw<{ cote: Cote; texte: string } | null>(null);
  readonly tropLong = $derived(this.textes[this.source].length > LONGUEUR_MAXIMALE);

  #minuteur: ReturnType<typeof setTimeout> | undefined;
  /** Le numéro de la dernière demande : une réponse plus ancienne ne compte plus. */
  #tour = 0;

  saisir(cote: Cote, texte: string): void {
    if (cote !== this.source) {
      const remplace = this.textes[this.source];
      this.garde = remplace.trim() === '' ? null : { cote: this.source, texte: remplace };
      this.source = cote;
    }
    this.textes[cote] = texte;
    this.#demander(PAUSE);
  }

  /** Un texte venu d'une autre page. */
  prendre(texte: string): void {
    this.effacer();
    this.textes.gauche = texte;
    this.#demander(0);
  }

  /** Remet le texte que la frappe dans la traduction a remplacé. */
  reprendre(): void {
    if (!this.garde) return;
    const { cote, texte } = this.garde;
    this.garde = null;
    this.source = cote;
    this.textes[cote] = texte;
    this.#demander(0);
  }

  /** Échange les deux côtés, sans rien retraduire : écrire ensuite traduit dans l'autre sens. */
  echanger(): void {
    this.#oublier();
    this.textes = { gauche: this.textes.droite, droite: this.textes.gauche };
    this.langues = { gauche: this.langues.droite, droite: this.langues.gauche };
    if (this.sens !== 'auto') this.sens = autreLangue(this.sens);
    this.source = 'gauche';
    if (this.aRelire) void this.#relire(this.#tour);
  }

  effacer(): void {
    this.#oublier();
    this.textes = { gauche: '', droite: '' };
    this.langues = { gauche: null, droite: null };
    this.source = 'gauche';
  }

  choisirSens(sens: Langue): void {
    this.sens = sens;
    this.#demander(0);
  }

  choisirRegistre(registre: 'tu' | 'vous' | null): void {
    this.registre = registre;
    this.#demander(0);
  }

  basculerRelecture(): void {
    this.aRelire = !this.aRelire;
    this.relecture = null;
    // Une traduction en route la fera à son tour.
    if (this.aRelire && !this.enCours) void this.#relire(this.#tour);
  }

  /** Traduit de nouveau, après une panne ou un changement de vocabulaire. */
  retraduire(): void {
    this.#demander(0);
  }

  #oublier(): void {
    clearTimeout(this.#minuteur);
    this.#tour += 1;
    this.enCours = false;
    this.panne = '';
    this.relecture = null;
    this.garde = null;
  }

  #demander(dans: number): void {
    clearTimeout(this.#minuteur);
    this.#tour += 1;
    const tour = this.#tour;
    this.panne = '';
    this.relecture = null;
    const vide = this.textes[this.source].trim() === '';
    if (vide) this.textes[autreCote(this.source)] = '';
    this.enCours = !vide && !this.tropLong;
    if (this.enCours) this.#minuteur = setTimeout(() => void this.#traduire(tour), dans);
  }

  async #traduire(tour: number): Promise<void> {
    const { source, sens } = this;
    const langue = sens === 'auto' || source === 'gauche' ? sens : autreLangue(sens);
    try {
      const reponse = await traduire(this.textes[source], langue, this.registre);
      if (tour !== this.#tour) return;
      this.textes[autreCote(source)] = reponse.text;
      this.langues[source] = reponse.from;
      this.langues[autreCote(source)] = reponse.to;
      if (this.aRelire) await this.#relire(tour);
    } catch (e) {
      this.#echouer(tour, e);
    }
    if (tour === this.#tour) this.enCours = false;
  }

  /** Ramène la traduction dans la langue de départ, sur le même ton, et compare. */
  async #relire(tour: number): Promise<void> {
    const depart = this.textes[this.source];
    const cote = autreCote(this.source);
    const traduit = this.textes[cote];
    const langue = this.langues[cote];
    if (traduit.trim() === '' || !langue) return;
    this.enCours = true;
    try {
      const retour = await traduire(traduit, langue, langue === 'en' ? registreDe(depart) : null);
      if (tour === this.#tour && this.aRelire) this.relecture = comparer(depart, retour.text);
    } catch (e) {
      this.#echouer(tour, e);
    }
    if (tour === this.#tour) this.enCours = false;
  }

  #echouer(tour: number, e: unknown): void {
    if (tour !== this.#tour) return;
    const raison = messageErreur(e);
    this.panne = raison === 'annulée' ? 'Traduction arrêtée.' : raison;
  }
}

export const traducteur = new Traducteur();
