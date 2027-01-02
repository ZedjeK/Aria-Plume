<!--
  Vocabulaire : tout ce que l'appli sait des mots de l'utilisateur, dans une seule table (dictionnaire, glossaire, termes
  gardés, fautes ignorées). Le même champ cherche dans la table et ajoute à la liste choisie.
-->
<script lang="ts">
  import { onMount } from 'svelte';
  import { Bouton, Panneau, SousOnglets, choisirEnregistrement, choisirFichiers, messageErreur } from 'aria-interface';
  import {
    ajouterVocabulaire,
    exporterDictionnaire,
    importerDictionnaire,
    lirePropres,
    retirerVocabulaire,
    type Liste,
    type Propres,
  } from '../api';
  import { jouerGeste } from '../geste';
  import { LIGNES_MONTREES, NOMS, direAjout, estListe, filtrer, lignes, onglets, type Ligne } from '../vocabulaire';

  interface Props {
    signaler: (texte: string, erreur?: boolean) => void;
  }

  let { signaler }: Props = $props();

  /** null tant que rien n'est lu. */
  let propres = $state.raw<Propres | null>(null);
  let panne = $state('');
  let onglet = $state('tout');
  let texte = $state('');
  let anglais = $state('');
  /** La liste choisie pour l'ajout ; l'onglet ouvert, quand c'en est une, l'emporte. */
  let choisie = $state<Liste>('dictionnaire');
  let enCours = $state(false);
  let champ = $state<HTMLInputElement>();

  const table = $derived(propres ? lignes(propres) : []);
  const vues = $derived(filtrer(table, estListe(onglet) ? onglet : 'tout', texte));
  const cible = $derived<Liste>(estListe(onglet) && onglet !== 'ignores' ? onglet : choisie);
  const FILTRES = [{ nom: 'Liste de mots', extensions: ['txt'] }];

  async function lire(): Promise<void> {
    try {
      propres = await lirePropres();
      panne = '';
    } catch (e) {
      panne = messageErreur(e);
    }
  }

  onMount(() => void lire());

  async function faire(geste: () => Promise<void>): Promise<void> {
    enCours = true;
    await jouerGeste(geste, signaler, messageErreur);
    await lire();
    enCours = false;
  }

  const ajouter = () =>
    faire(async () => {
      const ajout = await ajouterVocabulaire(cible, texte, cible === 'glossaire' ? anglais : null);
      texte = '';
      anglais = '';
      signaler(direAjout(ajout));
      champ?.focus();
    });

  const retirer = (ligne: Ligne) =>
    faire(async () => {
      await retirerVocabulaire(ligne.liste, ligne.entree);
      signaler(`« ${ligne.mot} » est retiré.`);
      // Le bouton cliqué est parti avec sa ligne : au clavier, on repart du champ.
      champ?.focus();
    });

  const importer = () =>
    faire(async () => {
      const [chemin] = await choisirFichiers({ titre: 'Ajouter les mots d’une liste', filtres: FILTRES });
      if (chemin) signaler(direAjout(await importerDictionnaire(chemin)));
    });

  const exporter = () =>
    faire(async () => {
      const options = { titre: 'Enregistrer le dictionnaire', nomPropose: 'aria-plume-dictionnaire.txt', filtres: FILTRES };
      const chemin = await choisirEnregistrement(options);
      if (!chemin) return;
      await exporterDictionnaire(chemin);
      signaler('Dictionnaire exporté, un mot par ligne.');
    });
</script>

<h1>Vocabulaire</h1>
<p class="sous-titre">Tes mots, et ce que la correction et la traduction en font.</p>

{#if panne}
  <Panneau titre="Vocabulaire">
    <p>{panne}</p>
    <Bouton onclick={() => void lire()}>Réessayer</Bouton>
  </Panneau>
{:else if propres}
  <form
    class="saisie"
    onsubmit={(e) => {
      e.preventDefault();
      if (!enCours && texte.trim()) void ajouter();
    }}
  >
    <input
      class="champ"
      bind:this={champ}
      bind:value={texte}
      spellcheck="false"
      autocomplete="off"
      aria-label={cible === 'glossaire' ? 'Chercher, ou terme français à ajouter' : 'Chercher ou ajouter un mot'}
      placeholder={cible === 'glossaire' ? 'Chercher, ou terme français' : 'Chercher ou ajouter un mot'}
    />
    {#if cible === 'glossaire'}
      <input
        class="champ"
        bind:value={anglais}
        spellcheck="false"
        autocomplete="off"
        aria-label="Sa traduction en anglais"
        placeholder="Sa traduction en anglais"
      />
    {/if}
    <select
      aria-label="Liste où ajouter"
      value={cible}
      onchange={(e) => {
        const voulue = e.currentTarget.value;
        if (!estListe(voulue)) return;
        choisie = voulue;
        if (onglet !== 'tout') onglet = voulue;
      }}
    >
      <option value="dictionnaire">Dictionnaire</option>
      <option value="glossaire">Glossaire</option>
      <option value="gardes">À garder tel quel</option>
    </select>
    <Bouton genre="principal" type="submit" desactive={enCours || !texte.trim() || (cible === 'glossaire' && !anglais.trim())}>
      Ajouter
    </Bouton>
  </form>

  <SousOnglets onglets={onglets(table)} bind:actif={onglet} />

  {#if vues.length > 0}
    <table>
      <thead>
        <tr><th>Mot</th><th>Ce que Plume en fait</th><th>Liste</th><th><span class="cache">Geste</span></th></tr>
      </thead>
      <tbody>
        {#each vues.slice(0, LIGNES_MONTREES) as ligne (ligne.cle)}
          <tr>
            <td class="mot">{ligne.mot}</td>
            <td class="effet">{ligne.effet}</td>
            <td><span class="etiquette {ligne.liste}">{NOMS[ligne.liste].un}</span></td>
            <td class="geste">
              <button
                type="button"
                class="retirer"
                aria-label={`Retirer « ${ligne.mot} » (${NOMS[ligne.liste].un})`}
                disabled={enCours}
                onclick={() => void retirer(ligne)}>Retirer</button
              >
            </td>
          </tr>
        {/each}
      </tbody>
    </table>
    {#if vues.length > LIGNES_MONTREES}
      <p class="note">Les {LIGNES_MONTREES} premiers sur {vues.length} : cherche un mot pour voir les autres.</p>
    {/if}
  {:else if texte.trim()}
    <p class="note">Aucun mot ne correspond à ta recherche. « Ajouter » le met dans la liste choisie.</p>
  {:else if onglet === 'ignores'}
    <p class="note">Aucune faute ignorée. Une faute s'ignore depuis la correction.</p>
  {:else}
    <p class="note">Rien ici pour l'instant. Écris un mot, ou plusieurs séparés par des virgules, puis « Ajouter ».</p>
  {/if}

  <div class="liste-de-mots">
    <Bouton genre="discret" petit desactive={enCours} onclick={() => void importer()}>Importer une liste</Bouton>
    <Bouton genre="discret" petit desactive={enCours || propres.dictionary.length === 0} onclick={() => void exporter()}>
      Exporter le dictionnaire
    </Bouton>
    <span class="note">Un fichier texte, un mot par ligne ; importer ajoute au dictionnaire sans rien retirer.</span>
  </div>
{/if}

<style>
  .saisie {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 12px;
    margin-bottom: 18px;
  }

  .champ {
    flex: 1 1 12em;
    min-width: 0;
  }

  table {
    width: 100%;
    border-collapse: collapse;
    margin-top: 8px;
  }

  th,
  td {
    padding: 8px 10px;
    text-align: left;
    border-bottom: 1px solid var(--ligne);
  }

  th {
    color: var(--texte-2);
    font-size: 11px;
    font-weight: 600;
    letter-spacing: 0.1em;
    text-transform: uppercase;
  }

  .mot {
    font-weight: 600;
    overflow-wrap: anywhere;
  }

  .effet,
  .note {
    color: var(--texte-2);
  }

  .geste {
    text-align: right;
  }

  .etiquette {
    padding: 2px 8px;
    border: 1px solid currentcolor;
    font-size: 11px;
    font-weight: 600;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    white-space: nowrap;
  }

  .dictionnaire {
    color: var(--cyan);
  }

  .glossaire {
    color: var(--bleu);
  }

  .gardes {
    color: var(--ambre);
  }

  .ignores {
    color: var(--texte-2);
  }

  .retirer {
    padding: 2px 6px;
    border: 0;
    background: none;
    color: var(--texte-2);
    font: inherit;
    cursor: pointer;
  }

  .retirer:hover,
  .retirer:focus-visible {
    color: var(--texte);
    text-decoration: underline;
  }

  .liste-de-mots {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px 12px;
    margin-top: 18px;
  }

  .cache {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }
</style>
