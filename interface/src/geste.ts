/**
 * Joue un geste demandé au moteur et tient la ligne d'état : le message d'un essai précédent s'efface au départ, un
 * échec s'y dit, une annulation demandée n'en est pas un.
 */
export async function jouerGeste(
  geste: () => Promise<void>,
  signaler: (texte: string, erreur?: boolean) => void,
  raisonDe: (e: unknown) => string,
): Promise<void> {
  signaler('');
  try {
    await geste();
  } catch (e) {
    const raison = raisonDe(e);
    if (raison !== 'annulée') signaler(raison, true);
  }
}
