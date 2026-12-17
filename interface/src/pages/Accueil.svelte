<!--
  Page provisoire : corriger ou traduire un texte, pour éprouver le moteur. L'éditeur (issue 48) et les pages de
  traduction et de conjugaison (issue 49) la remplaceront.
-->
<script lang="ts">
  import { Bouton, Panneau, TacheEnCours, messageErreur, taches, type Identite } from 'aria-interface';
  import { corriger, traduire, type Faute } from '../api';

  interface Props {
    identite: Identite | null;
    signaler: (texte: string, erreur?: boolean) => void;
  }

  let { identite, signaler }: Props = $props();

  let texte = $state('');
  let enCours = $state(false);
  /** Les fautes du texte corrigé, tel qu'il était à la demande ; null tant que rien n'est corrigé. */
  let fautes = $state<{ mot: string; faute: Faute }[] | null>(null);
  let traduction = $state('');
  const traductions = $derived(Object.values(taches).filter((t) => t.libelle === 'Traduction'));

  async function faire(geste: () => Promise<void>) {
    enCours = true;
    fautes = null;
    traduction = '';
    try {
      await geste();
    } catch (e) {
      // Une annulation demandée n'est pas une erreur.
      const raison = messageErreur(e);
      if (raison !== 'annulée') signaler(raison, true);
    } finally {
      enCours = false;
    }
  }

  const lancerCorrection = () =>
    faire(async () => {
      const demande = texte;
      const reponse = await corriger(demande, 'auto');
      fautes = reponse.matches.map((faute) => ({ mot: demande.slice(faute.start, faute.end), faute }));
    });

  const lancerTraduction = () =>
    faire(async () => {
      traduction = (await traduire(texte, 'auto')).text;
    });
</script>

<h1>Accueil</h1>
{#if identite}<p class="sous-titre">{identite.promesse}</p>{/if}

<Panneau titre="Ton texte" accentue>
  <textarea bind:value={texte} rows="6" aria-label="Texte à corriger ou à traduire" placeholder="Écris ou colle ton texte."
  ></textarea>
  <div class="actions">
    <Bouton desactive={enCours || !texte.trim()} onclick={lancerTraduction}>Traduire</Bouton>
    <Bouton genre="principal" desactive={enCours || !texte.trim()} onclick={lancerCorrection}>Corriger</Bouton>
  </div>
  {#each traductions as tache (tache.id)}
    <TacheEnCours {tache} {signaler} />
  {/each}
</Panneau>

{#if fautes}
  <Panneau titre="Correction">
    {#if fautes.length === 0}
      <p>Aucune faute trouvée.</p>
    {:else}
      <ul>
        {#each fautes as { mot, faute } (`${faute.start}-${faute.rule}`)}
          <li>
            <strong>{mot}</strong>{#if faute.suggestions.length}
              → {faute.suggestions.slice(0, 3).join(', ')}{/if}
            <span class="discret">{faute.message}</span>
          </li>
        {/each}
      </ul>
    {/if}
  </Panneau>
{/if}

{#if traduction}
  <Panneau titre="Traduction">
    <p class="traduit">{traduction}</p>
  </Panneau>
{/if}

<style>
  textarea {
    width: 100%;
    box-sizing: border-box;
    resize: vertical;
  }

  .actions {
    display: flex;
    justify-content: flex-end;
    gap: 12px;
    margin-top: 16px;
  }

  li {
    margin-bottom: 8px;
  }

  .traduit {
    white-space: pre-wrap;
  }
</style>
