<!--
  L'éditeur de correction (issue 48, maquette 2) : le texte sur toute la largeur, les fautes soulignées, et une fiche sous le
  mot choisi. F8 va d'une faute à l'autre, Maj+F8 revient, Maj+F7 cherche des synonymes, comme un double-clic ;
  un verbe s'y change aussi de temps (issue 49).

  Un texte pris dans un autre logiciel par le raccourci global dit d'où il vient, et « Renvoyer » (Ctrl+Entrée) l'y remplace.

  Le texte est un vrai champ, posé sur un calque qui porte les soulignements : la frappe, la sélection et Ctrl+Z restent ceux
  de Windows. Chaque correction passe par ce champ, donc s'annule comme une frappe.
-->
<script lang="ts">
  import { tick, untrack } from 'svelte';
  import { Bouton, messageErreur, type Outils } from 'aria-interface';
  import {
    ajouterVocabulaire,
    ignorerFaute,
    lirePropres,
    noterCorrections,
    synonymes,
    type Couleurs,
    type EtatMoteur,
    type Langue,
    type Synonymes,
  } from '../api';
  import AvecMoteur from '../composants/AvecMoteur.svelte';
  import Fiche from '../composants/Fiche.svelte';
  import { chercherVerbe, poser as poserVerbe } from '../conjugaison';
  import { conjugueur } from '../conjugueur.svelte';
  import {
    autour,
    corrigeables,
    direFautes,
    direLongueur,
    garderMajuscule,
    groupes,
    memeFaute,
    morceaux,
    motVise,
    nomDe,
    peutSApprendre,
    toutCorriger,
    voisine,
    type Placee,
    type Remplacement,
  } from '../editeur';
  import { jouerGeste } from '../geste';
  import { LONGUEUR_MAXIMALE, redaction } from '../redaction.svelte';
  import { aCompter } from '../recurrentes';
  import { nomDeSource, selection } from '../selection.svelte';
  import { traducteur } from '../traducteur.svelte';

  interface Props {
    outils: Outils;
    /** Où en est le moteur, à chaque lecture. */
    surMoteur: (etat: EtatMoteur) => void;
  }

  let { outils, surMoteur }: Props = $props();
  const signaler = (texte: string, erreur?: boolean) => outils.signaler(texte, erreur);

  /** Le mot dont on cherche les synonymes, et la conjugaison si c'est un verbe ; `trouves` : null pendant la recherche. */
  interface Recherche {
    vise: Placee;
    trouves: Synonymes | null;
    verbe: Awaited<ReturnType<typeof chercherVerbe>>;
    liste: 'synonymes' | 'conjugaison';
    panne: string;
  }

  const LANGUES: { id: Langue; titre: string }[] = [
    { id: 'auto', titre: 'Langue : auto' },
    { id: 'fr', titre: 'Français' },
    { id: 'en', titre: 'Anglais' },
  ];

  const LISTES: { id: Recherche['liste']; titre: string }[] = [
    { id: 'synonymes', titre: 'Synonymes' },
    { id: 'conjugaison', titre: 'Conjugaison' },
  ];

  let couleurs = $state.raw<Couleurs | null>(null);

  let racine = $state<HTMLElement>();
  let feuille = $state<HTMLElement>();
  let zone = $state<HTMLTextAreaElement>();
  let calque = $state<HTMLElement>();
  let fiche = $state<HTMLElement>();
  let place = $state.raw({ gauche: 0, haut: 0, fleche: 0 });

  let ouverte = $state.raw<Placee | null>(null);
  let recherche = $state.raw<Recherche | null>(null);

  /** La faute de la fiche ouverte, telle que la dernière lecture la dit ; null si elle n'y est plus. */
  const courante = $derived.by(() => {
    const cherchee = ouverte;
    return cherchee ? (redaction.fautes.find((faute) => memeFaute(faute, cherchee)) ?? null) : null;
  });
  const rang = $derived(courante ? redaction.fautes.indexOf(courante) + 1 : 0);
  const vide = $derived(redaction.texte.trim() === '');
  const bilan = $derived(direFautes(redaction.fautes));
  /** D'où vient ce texte, s'il a été pris dans un autre logiciel. */
  const origine = $derived(selection.de(redaction.texte));
  /** Ce que le calque marque : les fautes, et le mot dont on cherche les synonymes. */
  const marques = $derived.by(() => {
    const vise = recherche?.vise;
    if (!vise) return redaction.fautes;
    const autres = redaction.fautes.filter((faute) => faute.end <= vise.start || faute.start >= vise.end);
    return [...autres, vise].sort((a, b) => a.start - b.start);
  });

  // Le raccourci global agit sur un champ du navigateur, et seulement une fois la page là : d'où ces deux effets.
  $effect(() => {
    if (selection.arrivee && zone) untrack(recevoir);
  });
  $effect(() => {
    if (selection.message) untrack(direSelection);
  });

  /** Le texte pris remplace celui de la page comme une frappe : Ctrl+Z le remet. */
  function recevoir(): void {
    const avant = redaction.texte;
    const texte = selection.entrer(avant);
    if (texte === avant) return;
    remplacer({ debut: 0, fin: avant.length, par: texte }, avant.trim() !== '');
    signaler('');
    zone?.setSelectionRange(0, 0);
    if (feuille) feuille.scrollTop = 0;
  }

  function direSelection(): void {
    signaler(selection.message);
    selection.message = '';
  }

  const renvoyer = () =>
    jouerGeste(
      async () => {
        fermer();
        if (await selection.renvoyer(redaction.texte)) signaler('Texte renvoyé.');
      },
      signaler,
      messageErreur,
    );

  async function preparer(): Promise<void> {
    const propres = await lirePropres();
    couleurs = propres.colors;
    redaction.delai = propres.debounceMs;
    // Le dictionnaire ou les réglages ont pu changer depuis la dernière lecture.
    if (!vide) redaction.relire();
  }

  function fermer(): void {
    ouverte = null;
    recherche = null;
  }

  /** Pose la fiche sous son mot, sans la laisser sortir de la zone. */
  function poser(debut: number): void {
    const marque = feuille?.querySelector(`mark[data-debut="${debut}"]`);
    const rectangles = marque?.getClientRects();
    const premier = rectangles?.[0];
    const dernier = rectangles?.[rectangles.length - 1];
    if (!marque || !feuille || !fiche || !premier || !dernier) return;
    const cadre = feuille.getBoundingClientRect();
    const mot = premier.left - cadre.left;
    const gauche = Math.max(8, Math.min(mot - 14, feuille.clientWidth - fiche.offsetWidth - 8));
    const haut = dernier.bottom - cadre.top + feuille.scrollTop + 10;
    place = { gauche, haut, fleche: Math.max(8, mot - gauche + 4) };
  }

  /**
   * Garde le curseur à l'écran pendant la frappe. Le champ prend la hauteur du texte une fois la page redessinée, trop tard
   * pour que le navigateur le fasse lui-même. Le calque, qui porte le même texte, dit où est le curseur.
   */
  async function suivreCurseur(): Promise<void> {
    await tick();
    if (!feuille || !zone || !calque) return;
    zone.scrollTop = 0;
    let reste = zone.selectionEnd;
    const noeuds = document.createTreeWalker(calque, NodeFilter.SHOW_TEXT);
    let noeud = noeuds.nextNode();
    while (noeud && reste >= (noeud.nodeValue?.length ?? 0)) {
      reste -= noeud.nodeValue?.length ?? 0;
      noeud = noeuds.nextNode();
    }
    if (!noeud) return;
    const lettre = document.createRange();
    lettre.setStart(noeud, reste);
    lettre.setEnd(noeud, reste + 1);
    const { top, bottom } = lettre.getBoundingClientRect();
    const cadre = feuille.getBoundingClientRect();
    const MARGE = 12;
    if (bottom > cadre.bottom - MARGE) feuille.scrollTop += bottom - cadre.bottom + MARGE;
    else if (top < cadre.top + MARGE) feuille.scrollTop -= cadre.top + MARGE - top;
  }

  async function montrer(debut: number, auClavier: boolean): Promise<void> {
    await tick();
    poser(debut);
    await tick();
    feuille?.querySelector(`mark[data-debut="${debut}"]`)?.scrollIntoView({ block: 'nearest' });
    fiche?.scrollIntoView({ block: 'nearest' });
    const premier = fiche?.querySelector<HTMLElement>('.prendre') ?? fiche?.querySelector('button') ?? fiche;
    if (auClavier) premier?.focus({ preventScroll: true });
  }

  async function ouvrir(faute: Placee, auClavier: boolean): Promise<void> {
    recherche = null;
    ouverte = faute;
    await montrer(faute.start, auClavier);
  }

  /** La faute suivante ou précédente, depuis la fiche ouverte, sinon depuis le curseur. */
  function aller(sens: 1 | -1, auClavier: boolean): void {
    const { fautes } = redaction;
    const curseur = zone?.selectionStart ?? 0;
    const dessous = fautes.find((faute) => faute.start <= curseur && curseur <= faute.end);
    const depart = sens === 1 ? courante?.end : courante?.start;
    const suivante = courante ? voisine(fautes, depart ?? 0, sens) : (dessous ?? voisine(fautes, curseur, sens));
    if (suivante) {
      // Une fois cette faute écartée, on repart d'elle.
      zone?.setSelectionRange(suivante.end, suivante.end);
      void ouvrir(suivante, auClavier);
    } else {
      fermer();
      zone?.focus();
      if (auClavier && !vide) signaler('Plus rien à corriger.');
    }
  }

  /**
   * Remplace un passage comme si l'utilisateur l'avait tapé : Ctrl+Z l'annule. `annulable` : faux s'il n'y a rien à
   * retrouver ; le navigateur insère sinon ligne par ligne, et mille lignes prennent plusieurs secondes.
   */
  function remplacer({ debut, fin, par }: Remplacement, annulable = true): void {
    if (!zone) return;
    zone.focus();
    zone.setSelectionRange(debut, fin);
    // La seule façon de remplir un champ sans perdre son historique ; WebView2 la garde.
    const fait = annulable && (par === '' ? document.execCommand('delete') : document.execCommand('insertText', false, par));
    if (!fait) {
      zone.setRangeText(par, debut, fin, 'end');
      redaction.saisir(zone.value);
    }
    fermer();
    redaction.relire();
  }

  /** Compte les corrections acceptées. Un échec ne gêne pas la correction, déjà faite : il se dit, sans plus. */
  function noter(corrections: { faute: Placee; par: string }[]): void {
    const acceptees = aCompter(corrections, redaction.lue);
    if (acceptees.length > 0) noterCorrections(acceptees).catch((e: unknown) => signaler(messageErreur(e), true));
  }

  function corrigerFaute(faute: Placee, par: string, auClavier: boolean): void {
    if (redaction.texte.slice(faute.start, faute.end) !== faute.mot) {
      fermer();
      redaction.relire();
      return;
    }
    noter([{ faute, par }]);
    remplacer({ debut: faute.start, fin: faute.end, par });
    if (auClavier) aller(1, true);
  }

  function corrigerTout(): void {
    const liste = corrigeables(redaction.fautes);
    const remplacement = toutCorriger(redaction.texte, redaction.fautes);
    if (!remplacement) return;
    noter(liste.map((faute) => ({ faute, par: faute.suggestions[0] ?? '' })));
    remplacer(remplacement);
    signaler(`${liste.length > 1 ? `${liste.length} corrections faites` : 'Une correction faite'}. Ctrl+Z annule.`);
  }

  /** Une faute écartée : la suivante s'ouvre au clavier ; à la souris, on revient au texte. */
  function passer(auClavier: boolean): void {
    if (auClavier) aller(1, true);
    else {
      fermer();
      zone?.focus();
    }
  }

  const ignorer = (faute: Placee, auClavier: boolean) =>
    jouerGeste(
      async () => {
        const mot = faute.mot.trim();
        await ignorerFaute({ word: mot, rule: faute.rule, kind: faute.kind });
        redaction.retirer((autre) => autre.rule === faute.rule && autre.mot.trim() === mot);
        passer(auClavier);
        signaler(`« ${mot} » ne sera plus signalé ici. La page Vocabulaire garde la liste.`);
      },
      signaler,
      messageErreur,
    );

  const apprendre = (faute: Placee, auClavier: boolean) =>
    jouerGeste(
      async () => {
        const mot = faute.mot.trim();
        await ajouterVocabulaire('dictionnaire', mot);
        redaction.retirer((autre) => autre.kind === 'orthographe' && autre.mot.trim() === mot);
        passer(auClavier);
        signaler(`« ${mot} » est dans ton dictionnaire.`);
      },
      signaler,
      messageErreur,
    );

  async function chercherSynonymes(auClavier: boolean): Promise<void> {
    if (!zone) return;
    const { texte } = redaction;
    const vise = motVise(texte, zone.selectionStart, zone.selectionEnd);
    if (!vise) {
      signaler('Place le curseur sur un mot, ou choisis-en un à trois.');
      return;
    }
    const { debut, fin, mot } = vise;
    const demandee: Recherche = {
      vise: { start: debut, end: fin, mot, message: '', suggestions: [], rule: 'synonymes', kind: 'style' },
      trouves: null,
      verbe: null,
      liste: 'synonymes',
      panne: '',
    };
    ouverte = null;
    recherche = demandee;
    await montrer(debut, false);
    let suite: Recherche;
    try {
      const [trouves, verbe] = await Promise.all([
        synonymes(mot, autour(texte, debut, fin), redaction.langue),
        redaction.lue === 'fr' ? chercherVerbe(texte, debut, fin) : null,
      ]);
      suite = { ...demandee, trouves, verbe, liste: trouves.groups.length === 0 && verbe?.vise ? 'conjugaison' : 'synonymes' };
    } catch (e) {
      suite = { ...demandee, panne: messageErreur(e) };
    }
    // La fiche a pu se fermer, ou une autre s'ouvrir, pendant la recherche.
    if (recherche !== demandee) return;
    recherche = suite;
    await montrer(debut, auClavier);
  }

  /** Change le verbe de temps ; le mot d'avant s'élide ou se rouvre avec lui. */
  function changerTemps({ vise, verbe }: Recherche, forme: string): void {
    const place = verbe?.vise;
    const pose = place && poserVerbe(redaction.texte, place.debut, place.fin, forme);
    if (!pose) return;
    // Le verbe seul garde sa majuscule ; avec le mot d'avant, c'est lui qui porte celle de la phrase.
    const seul = pose.debut === vise.start;
    remplacer({ ...pose, par: seul ? garderMajuscule(vise.mot, pose.par) : pose.par });
  }

  function ouvrirConjugaison(infinitif: string): void {
    conjugueur.choisir(infinitif);
    outils.ouvrir('conjugaison');
  }

  function traduireAilleurs(): void {
    traducteur.prendre(redaction.texte);
    outils.ouvrir('traduction');
  }

  function direRecherche({ trouves, verbe, liste, panne }: Recherche): string {
    if (panne) return panne;
    if (liste === 'conjugaison') return verbe?.vise ? `${verbe.infinitif}, ${verbe.vise.personne}` : '';
    if (!trouves) return 'Recherche…';
    if (trouves.groups.length === 0) return 'Aucun synonyme trouvé.';
    if (!trouves.lemma || trouves.lemma.toLowerCase() === trouves.word.toLowerCase()) return '';
    return trouves.base ? `Ceux de « ${trouves.lemma} », à accorder.` : `Ceux de « ${trouves.lemma} », accordés.`;
  }

  /** La faute dessinée sous ce point de l'écran, son soulignement compris. */
  function fauteA(e: MouseEvent): Placee | null {
    const marque = document.elementsFromPoint(e.clientX, e.clientY).find((el) => el instanceof HTMLElement && el.dataset.debut);
    const debut = marque instanceof HTMLElement ? Number(marque.dataset.debut) : -1;
    return redaction.fautes.find((faute) => faute.start === debut) ?? null;
  }

  function auClic(e: MouseEvent): void {
    const faute = fauteA(e);
    if (faute) void ouvrir(faute, false);
    else fermer();
  }

  function auClicDroit(e: MouseEvent): void {
    const faute = fauteA(e);
    if (!faute) return;
    e.preventDefault();
    void ouvrir(faute, false);
  }

  function auClavier(e: KeyboardEvent): void {
    // Une fenêtre du socle est ouverte par-dessus la page : le clavier est à elle.
    if (!racine || document.querySelector('dialog[open]')) return;
    const dansLaFiche = fiche?.contains(document.activeElement) ?? false;
    if (e.key === 'F8') {
      e.preventDefault();
      if (courante && !dansLaFiche) void ouvrir(courante, true);
      else aller(e.shiftKey ? -1 : 1, true);
    } else if (e.key === 'Enter' && e.ctrlKey && origine?.renvoyable) {
      e.preventDefault();
      void renvoyer();
    } else if (e.key === 'F7' && e.shiftKey) {
      e.preventDefault();
      void chercherSynonymes(true);
    } else if (e.key === 'Escape' && (courante || recherche)) {
      e.preventDefault();
      fermer();
      zone?.focus();
    } else if (e.key.toLowerCase() === 'z' && e.ctrlKey && document.activeElement !== zone) {
      // Depuis la fiche ou un bouton de la page, Ctrl+Z vise encore le texte.
      if (document.activeElement !== document.body && !racine?.contains(document.activeElement)) return;
      e.preventDefault();
      zone?.focus();
      document.execCommand(e.shiftKey ? 'redo' : 'undo');
    }
  }

  async function copier(): Promise<void> {
    try {
      await navigator.clipboard.writeText(redaction.texte);
      signaler('Texte copié.');
    } catch {
      signaler('Le presse-papiers est occupé : réessaie.', true);
    }
  }

  function effacer(): void {
    remplacer({ debut: 0, fin: redaction.texte.length, par: '' });
    selection.oublier();
    signaler('Texte effacé. Ctrl+Z le remet.');
  }
</script>

<svelte:window
  onkeydown={auClavier}
  onresize={() => {
    const debut = recherche?.vise.start ?? courante?.start;
    if (debut !== undefined) poser(debut);
  }}
/>

<h1 class="cache">Correction</h1>

{#snippet onglets()}
  {#each LISTES as { id, titre } (id)}
    <button
      type="button"
      aria-pressed={recherche?.liste === id}
      onclick={() => {
        if (recherche) recherche = { ...recherche, liste: id };
      }}>{titre}</button
    >
  {/each}
{/snippet}

<AvecMoteur
  {outils}
  {surMoteur}
  surPret={preparer}
  attente={selection.arrivee ? `Le texte pris dans « ${nomDeSource(selection.arrivee.source)} » t'attend ici.` : ''}
>
  <div class="page-editeur" bind:this={racine}>
    <div class="barre">
      <select
        aria-label="Langue du texte"
        value={redaction.langue}
        onchange={(e) => {
          const choisie = LANGUES.find((l) => l.id === e.currentTarget.value);
          fermer();
          if (choisie) redaction.choisirLangue(choisie.id);
        }}
      >
        {#each LANGUES as langue (langue.id)}<option value={langue.id}>{langue.titre}</option>{/each}
      </select>
      {#if origine}
        <span class="source" title={nomDeSource(origine.source)}>Pris dans <b>{nomDeSource(origine.source)}</b></span>
      {:else}
        <span class="aide" title="F8 : faute suivante · Maj+F7 : synonymes et temps du verbe">F8 : faute · Maj+F7 : mot</span>
      {/if}
      <Bouton genre="discret" petit desactive={redaction.texte === ''} onclick={effacer}>Effacer</Bouton>
      <Bouton petit desactive={vide} onclick={traduireAilleurs}>Traduire</Bouton>
      <Bouton petit desactive={vide} onclick={() => void copier()}>Copier</Bouton>
    </div>

    <div
      class="feuille"
      bind:this={feuille}
      style:--orthographe={couleurs?.orthographe}
      style:--grammaire={couleurs?.grammaire}
      style:--style={couleurs?.style}
    >
      <div class="pile">
        <!-- Le caractère de la fin, sans largeur, garde la dernière ligne quand elle est vide. -->
        <!-- prettier-ignore -->
        <div class="calque" bind:this={calque} aria-hidden="true">{#each morceaux(redaction.texte, marques) as { debut, texte, faute } (debut)}{#if faute}<mark
              data-debut={debut}
              class={faute === recherche?.vise ? 'vise' : faute.kind}
              class:active={faute === courante}>{texte}</mark>{:else}{texte}{/if}{/each}&#8203;</div>
        <textarea
          bind:this={zone}
          value={redaction.texte}
          oninput={(e) => {
            fermer();
            // Ce qui était dit d'un geste d'avant ne vaut plus.
            signaler('');
            redaction.saisir(e.currentTarget.value);
            void suivreCurseur();
          }}
          onclick={auClic}
          ondblclick={(e) => {
            if (!fauteA(e)) void chercherSynonymes(false);
          }}
          oncontextmenu={auClicDroit}
          spellcheck="false"
          aria-label="Texte à corriger"
          placeholder="Écris ou colle ton texte : les fautes se soulignent. Clique sur l'une d'elles pour la corriger, ou double-clique sur un mot pour ses synonymes, et sur un verbe pour le changer de temps."
        ></textarea>
      </div>
      {#if courante}
        {@const faute = courante}
        <Fiche
          bind:element={fiche}
          mot={faute.mot.trim()}
          genre={nomDe(faute)}
          couleur={faute.kind === 'orthographe' || faute.kind === 'grammaire' ? `var(--${faute.kind})` : 'var(--style)'}
          message={faute.message}
          groupes={faute.suggestions.length > 0 ? [{ titre: '', choix: faute.suggestions }] : []}
          {place}
          surChoix={(par, clavier) => corrigerFaute(faute, par, clavier)}
          surFermer={() => passer(false)}
        >
          {#snippet actions()}
            <button type="button" onclick={(e) => void ignorer(faute, e.detail === 0)}>Ignorer</button>
            {#if peutSApprendre(faute)}
              <button type="button" onclick={(e) => void apprendre(faute, e.detail === 0)}>Ajouter au dictionnaire</button>
            {/if}
          {/snippet}
        </Fiche>
      {:else if recherche}
        {@const ici = recherche}
        {@const { vise, trouves, verbe, liste } = ici}
        {@const temps = liste === 'conjugaison' ? (verbe?.vise?.choix ?? []) : []}
        <Fiche
          bind:element={fiche}
          mot={vise.mot}
          genre={liste === 'conjugaison' ? 'Conjugaison' : 'Synonymes'}
          couleur="var(--cyan)"
          message={direRecherche(ici)}
          groupes={liste === 'conjugaison'
            ? [{ titre: '', choix: temps.map((t) => t.forme), details: new Map(temps.map((t) => [t.forme, t.temps])) }]
            : trouves
              ? groupes(trouves)
              : []}
          {place}
          surChoix={(par) =>
            liste === 'conjugaison'
              ? changerTemps(ici, par)
              : remplacer({ debut: vise.start, fin: vise.end, par: garderMajuscule(vise.mot, par) })}
          surFermer={() => passer(false)}
          onglets={verbe?.vise ? onglets : undefined}
        >
          {#snippet actions()}
            {#if verbe}
              <button type="button" onclick={() => ouvrirConjugaison(verbe.infinitif)}>Toute la conjugaison</button>
            {/if}
          {/snippet}
        </Fiche>
      {/if}
    </div>

    <div class="barre">
      <p class="bilan" role="status">
        {#if redaction.panne}
          <span class="fautes">{redaction.panne}</span>
        {:else if redaction.tropLong}
          Ce texte dépasse {LONGUEUR_MAXIMALE.toLocaleString('fr')} caractères : corrige-le en plusieurs fois.
        {:else if vide}
          Rien à relire pour l'instant.
        {:else if !redaction.aJour && redaction.fautes.length === 0}
          Relecture…
        {:else}
          <b class:fautes={bilan.fautes !== 'Aucune faute'}>{bilan.fautes}</b>{#each bilan.reste as partie (partie)}{` · ${partie}`}{/each}
        {/if}
      </p>
      {#if redaction.panne}<Bouton petit onclick={() => redaction.relire()}>Réessayer</Bouton>{/if}
      {#if !vide && !origine?.renvoyable}<span class="longueur">{direLongueur(redaction.texte)}</span>{/if}
      {#if redaction.fautes.length > 0}
        <button type="button" class="voisine" aria-label="Faute précédente" onclick={() => aller(-1, false)}>‹</button>
        <span class="rang">{courante ? `${rang} sur ${redaction.fautes.length}` : `${redaction.fautes.length} à voir`}</span>
        <button type="button" class="voisine" aria-label="Faute suivante" onclick={() => aller(1, false)}>›</button>
      {/if}
      <Bouton
        genre={origine?.renvoyable ? 'secondaire' : 'principal'}
        petit
        desactive={corrigeables(redaction.fautes).length === 0}
        onclick={corrigerTout}
      >
        Tout corriger
      </Bouton>
      {#if origine?.renvoyable}
        <Bouton genre="principal" petit desactive={vide || selection.enCours} onclick={() => void renvoyer()}>Renvoyer</Bouton>
      {/if}
    </div>
  </div>
</AvecMoteur>

<style>
  .page-editeur {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: 10px;
    min-height: 0;
  }

  .barre {
    display: flex;
    align-items: center;
    gap: 10px;
  }

  .aide,
  .longueur,
  .rang {
    color: var(--texte-2);
    white-space: nowrap;
  }

  .aide {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-align: right;
    text-overflow: ellipsis;
    font-size: 12.5px;
  }

  .source {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    color: var(--texte-2);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .source b {
    color: var(--texte);
    font-weight: 600;
  }

  .bilan {
    flex: 1;
    min-width: 0;
    margin: 0;
  }

  /* La raison d'une panne vient du moteur, sans majuscule. */
  .bilan::first-letter {
    text-transform: uppercase;
  }

  .fautes {
    color: var(--rouge);
  }

  .rang {
    font: 12px var(--police-code);
  }

  .voisine {
    width: 30px;
    height: 30px;
    border: 1px solid var(--ligne);
    background: var(--panneau);
    color: var(--cyan);
    font: 600 17px/1 var(--police);
    cursor: pointer;
  }

  .voisine:hover {
    border-color: var(--cyan);
  }

  /* C'est elle qui défile : le champ et son calque ont la hauteur de tout le texte, et restent l'un sur l'autre. */
  .feuille {
    position: relative;
    z-index: 1;
    flex: 1;
    min-height: 160px;
    overflow: hidden auto;
    border: 1px solid color-mix(in srgb, var(--cyan) 45%, transparent);
    background: var(--panneau);
  }

  .feuille:has(textarea:focus) {
    border-color: var(--cyan);
  }

  .pile {
    display: grid;
    min-height: 100%;
  }

  .calque,
  textarea {
    grid-area: 1 / 1;
    width: 100%;
    min-width: 0;
    margin: 0;
    padding: 14px 18px 40px;
    border: 0;
    font: 500 16px/1.85 var(--police);
    letter-spacing: normal;
    white-space: pre-wrap;
    overflow-wrap: break-word;
    tab-size: 4;
  }

  .calque {
    color: transparent;
    user-select: none;
  }

  textarea {
    position: relative;
    z-index: 1;
    height: 100%;
    overflow: hidden;
    resize: none;
    background: none;
  }

  /* Le cadre de la feuille dit déjà où est le clavier. */
  textarea:focus-visible {
    outline: none;
  }

  textarea::placeholder {
    color: var(--texte-2);
    opacity: 1;
  }

  mark {
    background: none;
    color: transparent;
    text-decoration: underline wavy var(--style, var(--bleu)) 1.5px;
    text-underline-offset: 5px;
    text-decoration-skip-ink: none;
  }

  .orthographe {
    text-decoration-color: var(--orthographe, var(--rouge));
  }

  .grammaire {
    text-decoration-color: var(--grammaire, var(--orange));
  }

  .vise {
    text-decoration: none;
  }

  .vise,
  .active {
    background: color-mix(in srgb, var(--cyan) 22%, transparent);
  }

  .cache {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }
</style>
