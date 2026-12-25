<!--
  Les réglages propres à Aria Plume dans la page Paramètres du socle : ce que la correction signale, la traduction, l'export
  et l'import. Ils passent par les commandes de l'appli, qui vérifient chaque valeur ; un import se voit donc aussitôt ici.
-->
<script lang="ts">
  import { onMount } from 'svelte';
  import { Bouton, Case, Panneau, choisirEnregistrement, choisirFichiers, messageErreur } from 'aria-interface';
  import {
    exporterPropres,
    importerPropres,
    lirePropres,
    reglerPropre,
    type Anglais,
    type Genre,
    type Import,
    type Propres,
    type Reglables,
    type Registre,
  } from '../api';
  import { jouerGeste } from '../geste';

  interface Props {
    signaler: (texte: string, erreur?: boolean) => void;
  }

  let { signaler }: Props = $props();

  const GENRES: { id: Genre; titre: string; aide: string }[] = [
    { id: 'orthographe', titre: 'Orthographe', aide: 'Les mots mal écrits ou inconnus.' },
    { id: 'grammaire', titre: 'Grammaire', aide: 'Accords, conjugaison, homophones.' },
    { id: 'style', titre: 'Style', aide: 'Tournures lourdes, pléonasmes, répétitions.' },
    { id: 'typographie', titre: 'Typographie', aide: 'Espaces, guillemets, ponctuation.' },
  ];
  const REGISTRES: { id: Registre; titre: string }[] = [
    { id: 'site', titre: 'Le plus présent dans le texte' },
    { id: 'tu', titre: 'Toujours « tu »' },
    { id: 'vous', titre: 'Toujours « vous »' },
    { id: 'libre', titre: 'Comme le propose le modèle' },
  ];
  const ANGLAIS: { id: Anglais; titre: string }[] = [
    { id: 'american', titre: 'Américain' },
    { id: 'british', titre: 'Britannique' },
    { id: 'canadian', titre: 'Canadien' },
    { id: 'australian', titre: 'Australien' },
    { id: 'indian', titre: 'Indien' },
  ];
  const FILTRES = [{ nom: 'Réglages d’Aria Plume', extensions: ['json'] }];

  let propres = $state<Propres | null>(null);
  let panne = $state('');
  let enCours = $state(false);
  /** Le bilan du dernier import, gardé sous les yeux : la ligne d'état s'efface. */
  let bilan = $state<Import | null>(null);

  async function lire(): Promise<void> {
    try {
      propres = await lirePropres();
      panne = '';
    } catch (e) {
      panne = messageErreur(e);
    }
  }

  onMount(() => void lire());

  /** Enregistre un réglage ; refusé, la page remontre la valeur en place. */
  async function regler<C extends keyof Reglables>(cle: C, valeur: Reglables[C]): Promise<void> {
    await jouerGeste(
      async () => {
        await reglerPropre(cle, valeur);
        signaler('Réglage enregistré.');
      },
      signaler,
      messageErreur,
    );
    await lire();
  }

  function reglerGenre(genre: Genre, signale: boolean): void {
    if (!propres) return;
    const autres = propres.disabledKinds.filter((g) => g !== genre);
    void regler('disabledKinds', signale ? autres : [...autres, genre]);
  }

  /** Un nombre hors bornes est ramené dedans : le champ montre celui qui est gardé. */
  async function reglerDistance(champ: HTMLInputElement): Promise<void> {
    await regler('repetitionDistance', champ.valueAsNumber);
    if (propres) champ.value = String(propres.repetitionDistance);
  }

  async function faire(geste: () => Promise<void>): Promise<void> {
    enCours = true;
    await jouerGeste(geste, signaler, messageErreur);
    enCours = false;
  }

  const exporter = () =>
    faire(async () => {
      const jour = new Date().toLocaleDateString('sv');
      const options = { titre: 'Exporter les réglages', nomPropose: `aria-plume-reglages-${jour}.json`, filtres: FILTRES };
      const chemin = await choisirEnregistrement(options);
      if (!chemin) return;
      await exporterPropres(chemin);
      signaler('Réglages et vocabulaire exportés.');
    });

  const importer = () =>
    faire(async () => {
      const [chemin] = await choisirFichiers({ titre: 'Importer des réglages', filtres: FILTRES });
      if (!chemin) return;
      bilan = null;
      bilan = await importerPropres(chemin);
      await lire();
      signaler('Réglages importés.');
    });
</script>

{#if panne}
  <Panneau titre="Correction">
    <p>{panne}</p>
    <Bouton onclick={() => void lire()}>Réessayer</Bouton>
  </Panneau>
{:else if propres}
  <Panneau titre="Ce que la correction signale">
    {#each GENRES as genre (genre.id)}
      <Case
        cochee={!propres.disabledKinds.includes(genre.id)}
        aide={genre.aide}
        onchange={(signale) => reglerGenre(genre.id, signale)}
      >
        {genre.titre}
      </Case>
    {/each}
    <div class="separe">
      <Case
        cochee={propres.formalFrench}
        aide="Signale aussi ce qui passe à l'oral mais pas à l'écrit : « j'ai pas le temps », « pallier à », « aller au coiffeur »."
        onchange={(soigne) => void regler('formalFrench', soigne)}
      >
        Français écrit soigné
      </Case>
      <Case
        cochee={propres.repetitions}
        aide="Un mot revenu trop vite, dans la catégorie Style. Ceux de ton dictionnaire ne comptent pas."
        onchange={(signale) => void regler('repetitions', signale)}
      >
        Répétitions
      </Case>
    </div>
    <label class="ligne">
      Mots entre deux répétitions
      <input
        type="number"
        min="10"
        max="60"
        step="5"
        value={propres.repetitionDistance}
        disabled={!propres.repetitions || propres.disabledKinds.includes('style')}
        onchange={(e) => void reglerDistance(e.currentTarget)}
      />
    </label>
    <p class="aide">Tes mots se règlent dans la page Vocabulaire.</p>
  </Panneau>

  <Panneau titre="Langues">
    <label class="ligne">
      Traduction vers le français, « tu » ou « vous »
      <select
        value={propres.translateRegister}
        onchange={(e) => {
          const choix = REGISTRES.find((r) => r.id === e.currentTarget.value);
          if (choix) void regler('translateRegister', choix.id);
        }}
      >
        {#each REGISTRES as registre (registre.id)}<option value={registre.id}>{registre.titre}</option>{/each}
      </select>
    </label>
    <label class="ligne">
      Anglais de référence de la correction
      <select
        value={propres.englishDialect}
        onchange={(e) => {
          const choix = ANGLAIS.find((a) => a.id === e.currentTarget.value);
          if (choix) void regler('englishDialect', choix.id);
        }}
      >
        {#each ANGLAIS as variante (variante.id)}<option value={variante.id}>{variante.titre}</option>{/each}
      </select>
    </label>
  </Panneau>

  <Panneau titre="Exporter et importer">
    <p class="aide">
      Un fichier avec tes réglages de correction et de traduction, et ton vocabulaire, à relire sur un autre PC ou dans
      l'extension. Importer remplace ce que le fichier contient, après une copie de tes réglages dans les sauvegardes.
    </p>
    <div class="ligne">
      <Bouton desactive={enCours} onclick={() => void exporter()}>Exporter</Bouton>
      <Bouton desactive={enCours} onclick={() => void importer()}>Importer</Bouton>
    </div>
    {#if bilan}
      <ul>
        {#each bilan.repris as ligne (ligne)}<li>{ligne}</li>{/each}
        {#each bilan.nonRepris as ligne (ligne)}<li class="laisse">Laissé de côté, {ligne}</li>{/each}
      </ul>
    {/if}
  </Panneau>
{/if}

<style>
  .separe {
    margin-top: 16px;
  }

  .ligne {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px 16px;
    margin-top: 12px;
  }

  .aide {
    color: var(--texte-2);
  }

  .laisse {
    color: var(--ambre);
  }
</style>
