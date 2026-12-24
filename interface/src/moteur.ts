import { octetsLisibles, type Pastille } from 'aria-interface';
import type { ATelecharger, EtatMoteur } from './api';

/** Une ligne de l'annonce : quoi, d'où, et combien il reste à recevoir. */
export const ligne = ({ nom, version, source, reste }: ATelecharger): string =>
  `${nom} ${version}, depuis ${source} : ${reste === 0 ? 'déjà reçu' : octetsLisibles(reste)}`;

/** Ce que l'installation demande, dit avant de la lancer ; rien si tout est à jour. */
export function annonce({ pret, aTelecharger }: EtatMoteur): string {
  if (aTelecharger.length === 0) return '';
  const reste = aTelecharger.reduce((total, piece) => total + piece.reste, 0);
  const volume = reste === 0 ? 'Tout est déjà reçu, il reste à l’installer' : `${octetsLisibles(reste)} à télécharger, une seule fois`;
  return pret
    ? `Une version plus récente du moteur est disponible. ${volume}.`
    : `Pour corriger et traduire sur ton PC, Aria Plume a besoin de son moteur. ${volume}.`;
}

/** L'état du moteur dans le menu ; il ne démarre qu'à la première demande. */
export function pastilleMoteur(etat: EtatMoteur | null): Pastille {
  if (etat && !etat.pret) return { nom: 'Moteur', detail: 'à installer', ton: 'attention' };
  return { nom: 'Moteur', detail: 'à la demande', ton: 'repos' };
}
