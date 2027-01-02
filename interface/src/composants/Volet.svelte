<!--
  Un des deux textes de la page Traduction : un vrai champ, posé sur un calque qui marque les termes du vocabulaire. Le champ
  défile seul ; le calque le suit.
-->
<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { Bout } from '../traduction';

  interface Props {
    /** « ton texte · français ». */
    titre: string;
    /** C'est la traduction : son titre se distingue. */
    traduit: boolean;
    /** Le texte du champ, coupé autour de ses termes. */
    bouts: Bout[];
    texte: string;
    /** Le nom du champ pour un lecteur d'écran. */
    nom: string;
    aide: string;
    /** À droite du titre. */
    outils?: Snippet | undefined;
    surSaisie: (texte: string) => void;
    /** Où en est le défilement, de 0 à 1 ; pas quand il vient de `defiler`. */
    surDefilement: (part: number) => void;
  }

  let { titre, traduit, bouts, texte, nom, aide, outils, surSaisie, surDefilement }: Props = $props();

  let champ = $state<HTMLTextAreaElement>();
  let calque = $state<HTMLElement>();
  let suivi = false;

  /** Amène le texte à cette part de sa hauteur, sans le redire. */
  export function defiler(part: number): void {
    if (!champ) return;
    const haut = part * (champ.scrollHeight - champ.clientHeight);
    if (Math.abs(haut - champ.scrollTop) < 1) return;
    suivi = true;
    champ.scrollTop = haut;
  }

  function auDefilement(): void {
    if (!champ) return;
    if (calque) calque.scrollTop = champ.scrollTop;
    const course = champ.scrollHeight - champ.clientHeight;
    if (!suivi && course > 0) surDefilement(champ.scrollTop / course);
    suivi = false;
  }

  // Un texte plus court peut remonter sans que le champ dise qu'il a défilé.
  $effect(() => {
    void bouts;
    if (calque && champ) calque.scrollTop = champ.scrollTop;
  });
</script>

<div class="volet">
  <div class="tete">
    <span class="titre" class:traduit>{titre}</span>
    {@render outils?.()}
  </div>
  <div class="pile">
    <!-- Le caractère de la fin, sans largeur, garde la dernière ligne quand elle est vide. -->
    <!-- prettier-ignore -->
    <div class="calque" bind:this={calque} aria-hidden="true">{#each bouts as { debut, texte: bout, marque } (debut)}{#if marque}<mark>{bout}</mark>{:else}{bout}{/if}{/each}&#8203;</div>
    <textarea
      bind:this={champ}
      value={texte}
      oninput={(e) => surSaisie(e.currentTarget.value)}
      onscroll={auDefilement}
      spellcheck="false"
      aria-label={nom}
      placeholder={aide}
    ></textarea>
  </div>
</div>

<style>
  .volet {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: 6px;
    min-width: 0;
    min-height: 0;
  }

  .tete {
    display: flex;
    align-items: center;
    gap: 8px;
    min-height: 28px;
  }

  .titre {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    color: var(--texte-2);
    font: 12px var(--police-code);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .traduit {
    color: var(--cyan);
  }

  .pile {
    display: grid;
    flex: 1;
    min-height: 0;
    border: 1px solid var(--ligne);
    background: var(--panneau);
  }

  .pile:focus-within {
    border-color: var(--cyan);
  }

  .calque,
  textarea {
    grid-area: 1 / 1;
    width: 100%;
    min-width: 0;
    height: 100%;
    min-height: 0;
    margin: 0;
    padding: 12px 14px;
    border: 0;
    font: 500 15px/1.65 var(--police);
    letter-spacing: normal;
    white-space: pre-wrap;
    overflow-wrap: break-word;
    tab-size: 4;
    /* La même largeur de texte des deux côtés, barre de défilement ou non. */
    scrollbar-gutter: stable;
  }

  .calque {
    overflow: hidden;
    color: transparent;
    user-select: none;
  }

  textarea {
    position: relative;
    z-index: 1;
    overflow: hidden auto;
    resize: none;
    background: none;
  }

  /* Le cadre du volet dit déjà où est le clavier. */
  textarea:focus-visible {
    outline: none;
  }

  textarea::placeholder {
    color: var(--texte-2);
    opacity: 1;
  }

  mark {
    background: color-mix(in srgb, var(--cyan) 22%, transparent);
    color: transparent;
  }
</style>
