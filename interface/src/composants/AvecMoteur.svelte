<!--
  Une page qui a besoin du moteur : son contenu quand il est prêt, sinon ce qui manque et par où passer.
-->
<script lang="ts">
  import { onMount, type Snippet } from 'svelte';
  import { Bouton, Panneau, messageErreur, type Outils } from 'aria-interface';
  import { etatMoteur, type EtatMoteur } from '../api';

  interface Props {
    outils: Outils;
    /** Où en est le moteur, à chaque lecture. */
    surMoteur: (etat: EtatMoteur) => void;
    /** Ce que la page lit une fois le moteur prêt ; son échec se montre comme celui du moteur. */
    surPret?: () => Promise<void>;
    /** Ce qui attend l'utilisateur ici, une fois le moteur installé. */
    attente?: string;
    children: Snippet;
  }

  let { outils, surMoteur, surPret, attente = '', children }: Props = $props();

  let moteur = $state<EtatMoteur | null>(null);
  let panne = $state('');

  async function lire(): Promise<void> {
    try {
      const etat = await etatMoteur();
      surMoteur(etat);
      if (etat.pret) await surPret?.();
      moteur = etat;
      panne = '';
    } catch (e) {
      panne = messageErreur(e);
    }
  }

  onMount(() => void lire());
</script>

{#if panne}
  <Panneau titre="Moteur">
    <p>{panne}</p>
    <Bouton onclick={() => void lire()}>Réessayer</Bouton>
  </Panneau>
{:else if moteur?.pret}
  {@render children()}
{:else if moteur}
  <Panneau titre="Moteur" accentue>
    <p>Le moteur n'est pas encore installé sur ce PC. L'Accueil dit ce qu'il y a à recevoir.</p>
    {#if attente}<p>{attente}</p>{/if}
    <Bouton genre="principal" onclick={() => outils.ouvrir('accueil')}>Aller à l'Accueil</Bouton>
  </Panneau>
{/if}
