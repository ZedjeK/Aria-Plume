<!--
  Le moteur et son installation, ce que l'ancienne version a laissé, et le chemin vers les pages de travail.
-->
<script lang="ts">
  import { onMount } from 'svelte';
  import { Bouton, Panneau, TacheEnCours, messageErreur, taches, type Outils } from 'aria-interface';
  import { proposition } from '../ancienne';
  import {
    etatMoteur,
    installerMoteur,
    rattacherAncienne,
    restesAncienne,
    type EtatMoteur,
    type RestesAncienne,
  } from '../api';
  import { jouerGeste } from '../geste';
  import { annonce, ligne } from '../moteur';

  interface Props {
    outils: Outils;
    /** Où en est le moteur, à chaque lecture. */
    surMoteur: (etat: EtatMoteur) => void;
  }

  let { outils, surMoteur }: Props = $props();
  const signaler = (texte: string, erreur?: boolean) => outils.signaler(texte, erreur);

  const PAGES = [
    { id: 'correction', titre: 'Corriger un texte' },
    { id: 'traduction', titre: 'Traduire' },
    { id: 'conjugaison', titre: 'Conjuguer un verbe' },
  ];

  /** Où en est le moteur ; null tant qu'on ne le sait pas. */
  let moteur = $state<EtatMoteur | null>(null);
  /** Pourquoi l'état du moteur n'a pas pu être lu. */
  let panne = $state('');
  let demandee = $state(false);
  const installations = $derived(Object.values(taches).filter((t) => t.libelle === 'Installation du moteur'));
  /** Vrai aussi quand cette page a été quittée puis rouverte pendant l'installation. */
  const installation = $derived(demandee || installations.some((t) => t.etape === 'en-cours'));
  const aInstaller = $derived(moteur ? annonce(moteur) : '');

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
</script>

<h1>Accueil</h1>
{#if outils.identite}<p class="sous-titre">{outils.identite.promesse}</p>{/if}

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
  <Panneau titre="Le moteur est prêt" accentue>
    <p>Tout se passe sur ton PC : aucun texte n'en sort.</p>
    <div class="actions">
      {#each PAGES as { id, titre } (id)}<Bouton onclick={() => outils.ouvrir(id)}>{titre}</Bouton>{/each}
    </div>
  </Panneau>
{/if}

<style>
  .actions {
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: 12px;
    margin-top: 16px;
  }

  li {
    margin-bottom: 8px;
  }
</style>
