<!--
  Page provisoire : corriger ou traduire un texte, pour éprouver le moteur. L'éditeur (issue 48) et les pages de
  traduction et de conjugaison (issue 49) la remplaceront.
-->
<script lang="ts">
  import { onMount } from 'svelte';
  import { Bouton, Panneau, TacheEnCours, messageErreur, taches, type Identite } from 'aria-interface';
  import { proposition } from '../ancienne';
  import {
    corriger,
    etatMoteur,
    installerMoteur,
    rattacherAncienne,
    restesAncienne,
    traduire,
    type EtatMoteur,
    type Faute,
    type RestesAncienne,
  } from '../api';
  import { jouerGeste } from '../geste';
  import { annonce, ligne } from '../moteur';

  interface Props {
    identite: Identite | null;
    signaler: (texte: string, erreur?: boolean) => void;
    /** Où en est le moteur, à chaque lecture. */
    surMoteur: (etat: EtatMoteur) => void;
  }

  let { identite, signaler, surMoteur }: Props = $props();

  /** Où en est le moteur ; null tant qu'on ne le sait pas. */
  let moteur = $state<EtatMoteur | null>(null);
  /** Pourquoi l'état du moteur n'a pas pu être lu. */
  let panne = $state('');
  let demandee = $state(false);
  const installations = $derived(Object.values(taches).filter((t) => t.libelle === 'Installation du moteur'));
  /** Vrai aussi quand cette page a été quittée puis rouverte pendant l'installation. */
  const installation = $derived(demandee || installations.some((t) => t.etape === 'en-cours'));
  const aInstaller = $derived(moteur ? annonce(moteur) : '');

  let texte = $state('');
  let enCours = $state(false);
  /** Les fautes du texte corrigé, tel qu'il était à la demande ; null tant que rien n'est corrigé. */
  let fautes = $state<{ mot: string; faute: Faute }[] | null>(null);
  let traduction = $state('');
  const traductions = $derived(Object.values(taches).filter((t) => t.libelle === 'Traduction'));

  async function lireMoteur(): Promise<void> {
    try {
      moteur = await etatMoteur();
      surMoteur(moteur);
      panne = '';
    } catch (e) {
      panne = messageErreur(e);
    }
  }

  // À l'ouverture de la page, et chaque fois qu'une installation s'arrête : réussie ou coupée, elle a changé ce qui
  // reste à recevoir. Rouverte pendant l'installation, la page ne sait encore rien : elle lit aussi.
  $effect(() => {
    if (!installation || !moteur) void lireMoteur();
  });

  /** Ce que l'ancienne version a laissé hors de son dossier ; null tant qu'on ne le sait pas. */
  let restes = $state<RestesAncienne | null>(null);
  let rattachement = $state(false);
  const aRattacher = $derived(restes ? proposition(restes) : '');

  async function lireRestes(): Promise<void> {
    try {
      restes = await restesAncienne();
    } catch (e) {
      signaler(messageErreur(e), true);
    }
  }

  onMount(() => void lireRestes());

  async function rattacher(): Promise<void> {
    rattachement = true;
    await jouerGeste(
      async () => {
        await rattacherAncienne();
        signaler('Rattaché à cette version.');
      },
      signaler,
      messageErreur,
    );
    // Un échec peut n'en toucher qu'un : la page ne propose plus que ce qui reste.
    await lireRestes();
    rattachement = false;
  }

  async function installer(): Promise<void> {
    demandee = true;
    await jouerGeste(installerMoteur, signaler, messageErreur);
    demandee = false;
  }

  async function faire(geste: () => Promise<void>) {
    enCours = true;
    fautes = null;
    traduction = '';
    await jouerGeste(geste, signaler, messageErreur);
    enCours = false;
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

{#if aRattacher}
  <Panneau titre="Ancienne version">
    <p>{aRattacher}</p>
    <p class="discret">
      {#if restes?.raccourci}Une copie de l'ancien raccourci est gardée dans les sauvegardes.{/if}
      {#if restes?.demarrage}Le démarrage avec Windows se coupe dans les Paramètres.{/if}
    </p>
    <div class="actions">
      <Bouton desactive={rattachement} onclick={() => void rattacher()}>Rattacher à cette version</Bouton>
    </div>
  </Panneau>
{/if}

{#if panne}
  <Panneau titre="Moteur">
    <p>{panne}</p>
    <div class="actions"><Bouton onclick={() => void lireMoteur()}>Réessayer</Bouton></div>
  </Panneau>
{:else if moteur && (aInstaller || installation)}
  <Panneau titre="Moteur" accentue={!moteur.pret}>
    <p>{aInstaller}</p>
    <ul>
      {#each moteur.aTelecharger as piece (piece.nom)}
        <li>{ligne(piece)}</li>
      {/each}
    </ul>
    <p class="discret">
      Chaque fichier est vérifié avant de servir. Une coupure ne perd rien : le téléchargement reprend où il en était.
      Tes textes, eux, ne quittent jamais ton PC.
    </p>
    <div class="actions">
      <Bouton genre={moteur.pret ? 'secondaire' : 'principal'} desactive={installation} onclick={() => void installer()}>
        {moteur.pret ? 'Mettre à jour' : 'Installer'}
      </Bouton>
    </div>
    {#each installations as tache (tache.id)}
      <TacheEnCours {tache} {signaler} />
    {/each}
  </Panneau>
{/if}

{#if moteur?.pret}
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
{/if}

{#if fautes}
  <Panneau titre="Correction">
    {#if fautes.length === 0}
      <p>Aucune faute trouvée.</p>
    {:else}
      <ul>
        {#each fautes as { mot, faute } (`${faute.start}-${faute.rule}`)}
          <li>
            <strong>{mot}</strong>{#if faute.suggestions.length}{' → '}{faute.suggestions.slice(0, 3).join(', ')}{/if}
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
