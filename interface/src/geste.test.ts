import { describe, expect, it } from 'vitest';
import { jouerGeste } from './geste';

/** La ligne d'état de la fenêtre, telle que le socle la tient : le dernier message remplace le précédent. */
function ligneEtat(depart = '') {
  const etat = { texte: depart, erreur: depart !== '' };
  return {
    etat,
    signaler: (texte: string, erreur = false) => Object.assign(etat, { texte, erreur }),
  };
}

const raisonDe = (e: unknown) => String(e);

describe('jouerGeste', () => {
  it('efface le message d’un essai précédent quand le geste réussit', async () => {
    const ligne = ligneEtat('Le moteur de correction n’est pas prêt.');

    await jouerGeste(() => Promise.resolve(), ligne.signaler, raisonDe);

    expect(ligne.etat.texte).toBe('');
  });

  it('dit pourquoi le geste échoue', async () => {
    const ligne = ligneEtat();

    await jouerGeste(() => Promise.reject('moteur arrêté'), ligne.signaler, raisonDe);

    expect(ligne.etat).toEqual({ texte: 'moteur arrêté', erreur: true });
  });

  it('ne prend pas une annulation demandée pour une erreur', async () => {
    const ligne = ligneEtat();

    await jouerGeste(() => Promise.reject('annulée'), ligne.signaler, raisonDe);

    expect(ligne.etat.texte).toBe('');
  });
});
