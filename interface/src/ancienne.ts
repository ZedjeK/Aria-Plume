import type { RestesAncienne } from './api';

/** Ce que l'ancienne version a laissé sans suite, et ce qu'un clic y change ; rien s'il ne reste rien. */
export function proposition({ raccourci, demarrage }: RestesAncienne): string {
  const perdue = 'encore l’ancienne version, qui n’est plus là';
  if (raccourci && demarrage) {
    return `Ton raccourci du Bureau et le démarrage avec Windows visent ${perdue}. Une fois rattachés, le raccourci ouvre cette version, et elle démarre avec Windows.`;
  }
  if (raccourci) return `Ton raccourci du Bureau vise ${perdue}. Une fois rattaché, il ouvre cette version.`;
  if (demarrage) return `Le démarrage avec Windows vise ${perdue}. Une fois rattaché, c’est cette version qui démarre.`;
  return '';
}
