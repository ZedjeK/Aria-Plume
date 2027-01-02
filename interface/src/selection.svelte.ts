// La sélection d'un autre logiciel, apportée par le raccourci global : le texte qui attend d'entrer dans l'éditeur, puis
// d'où il vient, pour le renvoyer. Comme le texte en cours, elle vit à part de la page et ne s'écrit nulle part.
import { messageErreur } from 'aria-interface';
import { lireSelection, renvoyerSelection, type Prise } from './api';

/** D'où vient le texte de l'éditeur. */
export interface Origine {
  numero: number;
  source: string;
  renvoyable: boolean;
  /** Ce que l'éditeur contenait avant : Ctrl+Z peut y revenir, et ce texte-là n'a rien à faire dans l'autre logiciel. */
  avant: string | null;
}

/** Le nom à montrer, même pour une fenêtre sans titre. */
export const nomDeSource = (source: string): string => source || 'un autre logiciel';

export class Selection {
  /** Le texte pris, pas encore dans l'éditeur. */
  arrivee = $state.raw<(Prise & { texte: string }) | null>(null);
  /** Pourquoi la dernière prise n'a rien donné ; à dire une fois. */
  message = $state('');
  origine = $state.raw<Origine | null>(null);
  enCours = $state(false);

  /** Vient chercher ce que le raccourci a pris. */
  async chercher(): Promise<void> {
    try {
      const prise = await lireSelection();
      if (!prise) return;
      const { texte } = prise;
      if (texte === null) this.message = prise.message;
      else this.arrivee = { ...prise, texte };
    } catch (e) {
      this.message = messageErreur(e);
    }
  }

  /** Le texte pris entre dans l'éditeur, à la place de `avant` ; rend ce texte. */
  entrer(avant: string): string {
    const prise = this.arrivee;
    if (!prise) return avant;
    const { numero, source, renvoyable, texte } = prise;
    this.arrivee = null;
    this.origine = { numero, source, renvoyable, avant: avant === texte ? null : avant };
    return texte;
  }

  /** D'où vient `texte` ; null si ce n'est pas, ou plus, celui d'un autre logiciel. */
  de(texte: string): Origine | null {
    return this.origine && texte !== this.origine.avant ? this.origine : null;
  }

  oublier(): void {
    this.origine = null;
  }

  /** Renvoie `texte` à la place de la sélection. Reparti, il n'a plus d'origine : une sélection ne se remplace qu'une fois. */
  async renvoyer(texte: string): Promise<boolean> {
    const origine = this.de(texte);
    if (!origine?.renvoyable || this.enCours || texte.trim() === '') return false;
    this.enCours = true;
    try {
      await renvoyerSelection(origine.numero, texte);
      // Une autre sélection a pu arriver pendant le renvoi.
      if (this.origine === origine) this.oublier();
      return true;
    } finally {
      this.enCours = false;
    }
  }
}

export const selection = new Selection();
