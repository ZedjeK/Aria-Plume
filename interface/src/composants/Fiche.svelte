<!--
  La fiche sous un mot de l'éditeur : ce qui cloche, et de quoi le remplacer. La même sert aux synonymes et à la conjugaison.
  Elle se pose dans la zone qui défile, à la place que la page lui donne.
  Au clavier : les flèches vont d'un bouton à l'autre, un chiffre prend l'un des neuf premiers choix ; Échap est à la page.
-->
<script lang="ts">
  import type { Snippet } from 'svelte';

  interface Groupe {
    titre: string;
    choix: string[];
    /** Une précision à côté d'un choix : le temps d'un verbe. */
    details?: ReadonlyMap<string, string>;
  }

  interface Props {
    mot: string;
    /** « Orthographe », « Synonymes »… */
    genre: string;
    couleur: string;
    message: string;
    groupes: Groupe[];
    /** Où se poser dans la zone, et où pointe la flèche, en pixels. */
    place: { gauche: number; haut: number; fleche: number };
    /** `auClavier` : le choix ne vient pas de la souris. */
    surChoix: (choix: string, auClavier: boolean) => void;
    surFermer: () => void;
    /** Sous le mot, de quoi passer d'une liste à l'autre. */
    onglets?: Snippet | undefined;
    actions?: Snippet;
    element?: HTMLElement | undefined;
  }

  let {
    mot,
    genre,
    couleur,
    message,
    groupes,
    place,
    surChoix,
    surFermer,
    onglets,
    actions,
    element = $bindable(),
  }: Props = $props();

  /** Un mot peut avoir cent synonymes : le reste se demande. */
  const MONTRES = 18;
  let tout = $state(false);

  const vus = $derived(
    groupes.map((groupe) => {
      const choix = tout ? groupe.choix : groupe.choix.slice(0, MONTRES);
      return { ...groupe, choix, reste: groupe.choix.length - choix.length };
    }),
  );
  const numeros = $derived(new Map(vus.flatMap((g) => g.choix.map((c) => `${g.titre} ${c}`)).map((cle, i) => [cle, i + 1])));
  const reste = $derived(vus.reduce((somme, groupe) => somme + groupe.reste, 0));

  function auClavier(e: KeyboardEvent): void {
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    const chiffre = /^[1-9]$/.test(e.key) ? Number(e.key) : 0;
    const choisi = vus.flatMap((groupe) => groupe.choix)[chiffre - 1];
    const sens = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (choisi !== undefined) surChoix(choisi, true);
    else if (sens) {
      const boutons = [...(element?.querySelectorAll('button') ?? [])];
      const ici = boutons.findIndex((bouton) => bouton === document.activeElement);
      boutons.at((ici + sens + boutons.length) % boutons.length)?.focus();
    } else return;
    e.preventDefault();
  }
</script>

<!-- À la souris, le curseur reste dans le texte. -->
<div
  class="fiche"
  bind:this={element}
  role="dialog"
  tabindex="-1"
  aria-label={`${genre} : ${mot}`}
  style:left={`${place.gauche}px`}
  style:top={`${place.haut}px`}
  style:--fleche={`${place.fleche}px`}
  onmousedown={(e) => e.preventDefault()}
  onkeydown={auClavier}
>
  <div class="tete">
    <b class="mot">{mot}</b>
    <span class="genre" style:color={couleur}>{genre}</span>
  </div>
  {#if onglets}<div class="actions onglets">{@render onglets()}</div>{/if}
  {#if message}<p class="message">{message}</p>{/if}
  {#each vus as groupe (groupe.titre)}
    {#if groupe.titre}<p class="titre">{groupe.titre}</p>{/if}
    <div class="choix">
      {#each groupe.choix as choix (choix)}
        {@const numero = numeros.get(`${groupe.titre} ${choix}`) ?? 0}
        <button type="button" class="prendre" onclick={(e) => surChoix(choix, e.detail === 0)}>
          {#if numero <= 9}<kbd aria-hidden="true">{numero}</kbd>{/if}<span>{choix === '' ? '(retirer)' : choix}</span>
          {#if groupe.details?.has(choix)}<small>{groupe.details.get(choix)}</small>{/if}
        </button>
      {/each}
    </div>
  {/each}
  <div class="actions">
    {#if reste > 0}<button type="button" onclick={() => (tout = true)}>Voir les {reste} autres</button>{/if}
    {@render actions?.()}
    <button type="button" class="fermer" onclick={surFermer}>Fermer</button>
  </div>
</div>

<style>
  .fiche {
    position: absolute;
    z-index: 3;
    width: 400px;
    max-width: calc(100% - 16px);
    padding: 12px 14px;
    border: 2px solid var(--cyan);
    background: var(--panneau);
    box-shadow: 0 14px 40px rgb(0 0 0 / 75%);
  }

  .fiche:focus {
    outline: none;
  }

  /* La flèche qui désigne le mot. */
  .fiche::before {
    content: '';
    position: absolute;
    top: -8px;
    left: var(--fleche);
    width: 12px;
    height: 12px;
    border-top: 2px solid var(--cyan);
    border-left: 2px solid var(--cyan);
    background: var(--panneau);
    transform: rotate(45deg);
  }

  .tete {
    display: flex;
    align-items: baseline;
    gap: 10px;
  }

  .mot {
    overflow-wrap: anywhere;
    font-size: 16px;
    font-weight: 600;
  }

  .genre {
    font-family: var(--police-code);
    font-size: 12px;
  }

  .message,
  .titre {
    margin: 2px 0 8px;
    color: var(--texte-2);
  }

  .titre {
    margin: 8px 0 4px;
    font-size: 12px;
  }

  .choix,
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }

  .actions {
    margin-top: 10px;
    padding-top: 10px;
    border-top: 1px solid var(--ligne);
  }

  /* Ceux que la page ajoute aussi. */
  .prendre,
  .actions :global(button) {
    padding: 3px 9px;
    border: 1px solid var(--ligne);
    background: var(--fond);
    color: var(--texte-2);
    font: inherit;
    font-size: 13px;
    cursor: pointer;
  }

  .prendre:hover,
  .actions :global(button:hover) {
    color: var(--texte);
    border-color: var(--texte-2);
  }

  .actions.onglets {
    margin: 8px 0;
    padding: 0;
    border: 0;
  }

  .onglets :global(button[aria-pressed='true']) {
    border-color: var(--cyan);
    background: var(--cyan);
    color: var(--fond);
    font-weight: 600;
  }

  small {
    margin-left: 4px;
    color: var(--texte-2);
    font-size: 12px;
    font-weight: 500;
  }

  .choix .prendre {
    border-color: var(--cyan);
    color: var(--cyan);
    font-weight: 600;
  }

  .actions .fermer {
    margin-left: auto;
  }

  /* Les chiffres ne servent que si la fiche a le clavier : ailleurs, ils s'écrivent dans le texte. */
  kbd {
    display: none;
    margin-right: 6px;
    color: var(--texte-2);
    font: 11px var(--police-code);
  }

  .fiche:focus-within kbd {
    display: inline;
  }
</style>
