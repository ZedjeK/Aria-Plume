<!--
  La conjugaison (issue 49, maquette 1) : tous les temps d'un verbe sur un écran. Une forme conjuguée ou un verbe pronominal
  marchent aussi ; un verbe inconnu propose ses voisins.
-->
<script lang="ts">
  import { Case, type Outils } from 'aria-interface';
  import type { EtatMoteur, OptionsConjugaison } from '../api';
  import AvecMoteur from '../composants/AvecMoteur.svelte';
  import { direVerbe, enTemps } from '../conjugaison';
  import { conjugueur } from '../conjugueur.svelte';

  interface Props {
    outils: Outils;
    /** Où en est le moteur, à chaque lecture. */
    surMoteur: (etat: EtatMoteur) => void;
  }

  let { outils, surMoteur }: Props = $props();

  const OPTIONS: { id: keyof OptionsConjugaison; titre: string }[] = [
    { id: 'pronominal', titre: 'Pronominal' },
    { id: 'negative', titre: 'Négation' },
    { id: 'interrogative', titre: 'Question' },
    { id: 'compound', titre: 'Temps composés' },
    { id: 'feminine', titre: 'Féminin' },
  ];

  const resultat = $derived(conjugueur.resultat);
  const temps = $derived(resultat?.found ? enTemps(resultat.moods) : []);
  /** La forme la plus longue décide du nombre de colonnes. */
  const lettres = $derived(Math.max(0, ...temps.flatMap((t) => t.formes.map((forme) => forme.length))));

  /** « se lever » coche « Pronominal » ; un verbe qui l'est toujours, ou jamais, ne laisse pas le choix. */
  const coche = (id: keyof OptionsConjugaison): boolean =>
    id === 'pronominal' && resultat?.found ? resultat.options.pronominal : conjugueur.options[id];
  const fige = (id: keyof OptionsConjugaison): boolean => id === 'pronominal' && resultat?.found === true && Math.abs(resultat.pronominable) === 1;
</script>

{#snippet verbes(titre: string, liste: string[])}
  <p class="proches">
    {titre}
    {#each liste as verbe (verbe)}<button type="button" onclick={() => conjugueur.choisir(verbe)}>{verbe}</button>{/each}
  </p>
{/snippet}

<h1 class="cache">Conjugaison</h1>

<AvecMoteur {outils} {surMoteur}>
  <div class="page-conjugaison">
    <input
      {@attach (champ: HTMLInputElement) => champ.focus()}
      type="text"
      value={conjugueur.verbe}
      oninput={(e) => conjugueur.saisir(e.currentTarget.value)}
      maxlength="60"
      autocomplete="off"
      spellcheck="false"
      aria-label="Verbe à conjuguer"
      placeholder="Un verbe : prendre, se lever, ou même « prenions »"
    />
    <div class="options">
      {#each OPTIONS as { id, titre } (id)}
        <Case bind:cochee={() => coche(id), (actif) => conjugueur.regler(id, actif)} desactive={fige(id)}>{titre}</Case>
      {/each}
    </div>

    <div class="tete" role="status">
      {#if conjugueur.panne}
        <p class="panne">{conjugueur.panne}</p>
      {:else if !resultat}
        <p class="note">Écris un verbe : tous ses temps s'affichent ici.</p>
      {:else if resultat.found}
        <p class="verbe">
          <b>{resultat.infinitiveForm}</b>
          {#if resultat.fromForm}<span class="note">← « {resultat.input} »</span>{/if}
          <span class="note">{direVerbe(resultat)}</span>
        </p>
        {#if resultat.others.length > 0}{@render verbes(resultat.others.length > 1 ? 'Autres verbes possibles :' : 'Autre verbe possible :', resultat.others)}{/if}
      {:else}
        <p><b class="panne">{resultat.input}</b> <span class="note">Verbe inconnu.</span></p>
        {#if resultat.suggestions.length > 0}{@render verbes('Tu voulais dire :', resultat.suggestions)}{/if}
      {/if}
    </div>

    {#if resultat?.found}
      <!-- svelte-ignore a11y_no_noninteractive_tabindex (un tableau qui défile doit s'atteindre au clavier) -->
      <div class="tableau" style:--lettres={lettres} tabindex="0" role="region" aria-label="Tableau de conjugaison">
        {#each temps as { titre, formes } (titre)}
          <section>
            <h2>{titre}</h2>
            <ul>
              {#each formes as forme, i (i)}<li>{forme}</li>{/each}
            </ul>
          </section>
        {/each}
      </div>
      <p class="note">
        Participe présent : <b>{resultat.presentParticiple}</b>{#if resultat.pastParticiples.length > 0}{' · '}passé : <b
            >{resultat.pastParticiples.join(', ')}</b
          >{/if}
      </p>
    {/if}
  </div>
</AvecMoteur>

<style>
  .page-conjugaison {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: 10px;
    min-height: 0;
  }

  p {
    margin: 0;
  }

  input[type='text'] {
    width: 100%;
    padding: 9px 12px;
    font-size: 16px;
  }

  input[type='text']:focus-visible {
    border-color: var(--cyan);
    outline: none;
  }

  .options {
    display: flex;
    flex-wrap: wrap;
    gap: 6px 18px;
  }

  /* Les cases du socle s'empilent ; ici, elles tiennent sur une rangée. */
  .options :global(.case-aria.case-aria) {
    gap: 6px;
    margin-top: 0;
  }

  .tete b {
    font-size: 18px;
    font-weight: 600;
  }

  .note {
    color: var(--texte-2);
  }

  .note b {
    color: var(--texte);
    font-weight: 600;
  }

  .panne {
    color: var(--rouge);
  }

  .verbe {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 0 12px;
  }

  .proches {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
    margin-top: 6px;
    color: var(--texte-2);
  }

  .proches button {
    padding: 3px 9px;
    border: 1px solid var(--cyan);
    background: var(--fond);
    color: var(--cyan);
    font: 600 13px var(--police);
    cursor: pointer;
  }

  /* Quatre temps par rangée tant que la plus longue forme y tient ; sinon moins, et le tableau défile. */
  .tableau {
    display: grid;
    flex: 1;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, max(calc(var(--lettres) * 7.4px + 22px), calc((100% - 24px) / 4))), 1fr));
    grid-auto-rows: max-content;
    gap: 8px;
    min-height: 120px;
    overflow: hidden auto;
  }

  section {
    padding: 8px 10px;
    border: 1px solid var(--ligne);
    background: var(--panneau);
  }

  h2 {
    margin: 0 0 4px;
    color: var(--cyan);
    font-size: 12.5px;
    font-weight: 600;
  }

  ul {
    margin: 0;
    padding: 0;
    list-style: none;
    font-size: 13.5px;
    line-height: 1.55;
  }

  .cache {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }
</style>
