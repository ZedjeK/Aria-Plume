import { describe, expect, it } from 'vitest';
import { proposition } from './ancienne';

describe('proposition', () => {
  it('se tait quand il ne reste rien', () => {
    expect(proposition({ raccourci: false, demarrage: false })).toBe('');
  });

  it('ne parle que de ce qui reste', () => {
    expect(proposition({ raccourci: true, demarrage: false })).not.toContain('Windows');
    expect(proposition({ raccourci: false, demarrage: true })).not.toContain('raccourci');
  });

  it('annonce que l’appli démarrera avec Windows', () => {
    expect(proposition({ raccourci: true, demarrage: true })).toContain('elle démarre avec Windows');
  });
});
