import { describe, expect, it, vi } from 'vitest';
import { annonce, ligne } from './moteur';

// Le paquet entier charge des composants, que Node ne sait pas lire.
vi.mock('aria-interface', () => ({ octetsLisibles: (octets: number) => `${octets} o` }));

const piece = (reste: number) => ({ nom: 'Node', version: '24.24.0', source: 'nodejs.org', reste });

describe('annonce', () => {
  it('dit le volume total avant de commencer', () => {
    const texte = annonce({ pret: false, aTelecharger: [piece(30), piece(12)] });

    expect(texte).toContain('a besoin de son moteur');
    expect(texte).toContain('42 o à télécharger');
  });

  it('propose une mise à jour quand le moteur sert déjà', () => {
    expect(annonce({ pret: true, aTelecharger: [piece(5)] })).toContain('plus récente');
  });

  it('ne parle pas de télécharger ce qui est déjà reçu', () => {
    expect(annonce({ pret: false, aTelecharger: [piece(0)] })).not.toContain('télécharger');
    expect(ligne(piece(0))).toBe('Node 24.24.0, depuis nodejs.org : déjà reçu');
  });

  it('se tait quand tout est à jour', () => {
    expect(annonce({ pret: true, aTelecharger: [] })).toBe('');
  });
});
