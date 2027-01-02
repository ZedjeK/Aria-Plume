<!--
  La fenêtre d'Aria Plume : le socle (Fenetre) apporte le menu latéral, le décor, la barre de titre, le bandeau
  de mise à jour, le Journal et les Paramètres ; l'appli donne son logo, ses familles de pages, ses pastilles d'état
  et ses pages.
-->
<script lang="ts">
  import { onMount } from 'svelte';
  import { listen } from '@tauri-apps/api/event';
  import { Fenetre, type Famille, type MotifFond, type Pastille, type ReglagesAppli } from 'aria-interface';
  import logo from './logo.svg';
  import type { EtatMoteur } from './api';
  import { pastilleMoteur } from './moteur';
  import Accueil from './pages/Accueil.svelte';
  import Conjugaison from './pages/Conjugaison.svelte';
  import Correction from './pages/Correction.svelte';
  import ReglagesPlume from './pages/ReglagesPlume.svelte';
  import Traduction from './pages/Traduction.svelte';
  import Vocabulaire from './pages/Vocabulaire.svelte';
  import { selection } from './selection.svelte';

  // Les familles des pages du travail de l'appli.
  const familles: Famille[] = [
    {
      titre: 'Travail',
      pages: [
        { id: 'accueil', titre: 'Accueil' },
        { id: 'correction', titre: 'Correction', pleineHauteur: true, serree: true },
        { id: 'traduction', titre: 'Traduction', pleineHauteur: true, serree: true, large: true },
        { id: 'conjugaison', titre: 'Conjugaison', pleineHauteur: true, serree: true },
        { id: 'vocabulaire', titre: 'Vocabulaire' },
      ],
    },
  ];

  // Le fond animé dit ce que fait l'appli : à remplacer par le motif de la fiche (docs/FICHE.md, ligne « Fond
  // animé »). Exemple : un dé qui roule à travers la zone. Voir socle/LISEZ-MOI.md du modèle, « Motif du fond animé ».
  const motif: MotifFond = ({ contexte, x, y, taille, avance, couleur, ratio, hasard }) => {
    const cote = taille * 4;
    contexte.translate(x, y);
    contexte.rotate(hasard.angle + hasard.sens * avance * Math.PI * 4);
    contexte.globalAlpha = 0.5;
    contexte.strokeStyle = couleur;
    contexte.lineWidth = ratio;
    contexte.strokeRect(-cote / 2, -cote / 2, cote, cote);
  };

  /** Où en est le moteur, tel que l'Accueil vient de le lire. */
  let moteur = $state<EtatMoteur | null>(null);
  const pastilles = $derived<Pastille[]>([pastilleMoteur(moteur)]);

  // Le raccourci global a pu servir avant que la fenêtre soit prête : elle écoute d'abord, puis lit ce qui attend.
  onMount(() => {
    const arret = listen('selection', () => void selection.chercher());
    void selection.chercher();
    return () => void arret.then((f) => f());
  });
</script>

{#snippet reglagesDePlume({ signaler }: ReglagesAppli)}
  <ReglagesPlume {signaler} />
{/snippet}

<Fenetre {logo} {familles} {pastilles} {motif} accueil="correction" parametres={reglagesDePlume}>
  {#snippet contenu(page, outils)}
    {#if page === 'accueil'}
      <Accueil {outils} surMoteur={(etat) => (moteur = etat)} />
    {:else if page === 'correction'}
      <Correction {outils} surMoteur={(etat) => (moteur = etat)} />
    {:else if page === 'traduction'}
      <Traduction {outils} surMoteur={(etat) => (moteur = etat)} />
    {:else if page === 'conjugaison'}
      <Conjugaison {outils} surMoteur={(etat) => (moteur = etat)} />
    {:else if page === 'vocabulaire'}
      <Vocabulaire signaler={outils.signaler} />
    {/if}
  {/snippet}
</Fenetre>
