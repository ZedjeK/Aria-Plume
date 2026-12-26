<!--
  La traduction (issue 49, maquettes 1 et 6) : deux textes côte à côte, qui défilent ensemble. Écrire dans l'un traduit vers
  l'autre. Sur demande, la traduction revient dans la langue de départ, et ce qui a bougé est marqué.
-->
<script lang="ts">
  import { Bouton, TacheEnCours, taches, type Outils } from 'aria-interface';
  import { lirePropres, type EtatMoteur, type Langue, type Propres } from '../api';
  import AvecMoteur from '../composants/AvecMoteur.svelte';
  import Volet from '../composants/Volet.svelte';
  import { compterMots } from '../editeur';
  import { LONGUEUR_MAXIMALE } from '../redaction.svelte';
  import { autreCote, traducteur, type Cote } from '../traducteur.svelte';
  import { reperer, termesEn } from '../traduction';

  interface Props {
    outils: Outils;
    /** Où en est le moteur, à chaque lecture. */
    surMoteur: (etat: EtatMoteur) => void;
  }

  let { outils, surMoteur }: Props = $props();

  const COTES: Cote[] = ['gauche', 'droite'];
  const NOMS = { fr: 'français', en: 'anglais' };
  const SENS: { id: Langue; titre: string }[] = [
    { id: 'auto', titre: 'Sens trouvé tout seul' },
    { id: 'fr', titre: 'Français → anglais' },
    { id: 'en', titre: 'Anglais → français' },
  ];
  const REGISTRES = [
    { id: null, titre: 'tu ou vous' },
    { id: 'tu', titre: 'tu' },
    { id: 'vous', titre: 'vous' },
  ] as const;

  let vocabulaire = $state.raw<Pick<Propres, 'glossary' | 'keepTerms'>>({ glossary: [], keepTerms: [] });
  const volets = $state<Partial<Record<Cote, Volet>>>({});

  const traduit = $derived(autreCote(traducteur.source));
  const vide = $derived(traducteur.textes[traducteur.source].trim() === '');
  const sansTraduction = $derived(traducteur.textes[traduit].trim() === '');
  /** Rien à copier : la traduction montrée est encore celle du texte d'avant. */
  const depassee = $derived(sansTraduction || traducteur.enCours || traducteur.panne !== '');
  /** Une longue traduction, que l'on peut annuler. */
  const longues = $derived(Object.values(taches).filter((t) => t.libelle === 'Traduction' && t.etape === 'en-cours'));

  const couper = (cote: Cote) => {
    const langue = traducteur.langues[cote];
    const texte = traducteur.textes[cote];
    return langue ? reperer(texte, termesEn(langue, vocabulaire)) : [{ debut: 0, texte, marque: false }];
  };
  const bouts = $derived({ gauche: couper('gauche'), droite: couper('droite') });
  const termes = $derived(bouts[traducteur.source].filter((bout) => bout.marque).length);

  const bilan = $derived.by(() => {
    const { source, textes } = traducteur;
    if (traducteur.tropLong) {
      return `Ce texte dépasse ${LONGUEUR_MAXIMALE.toLocaleString('fr')} caractères : traduis-le en plusieurs fois.`;
    }
    if (vide) return 'Rien à traduire pour l’instant.';
    if (traducteur.enCours) return sansTraduction || !traducteur.aRelire ? 'Traduction…' : 'Traduction et relecture…';
    const mots = compterMots(textes[source]);
    const suivis = termes > 0 ? `${termes} terme${termes > 1 ? 's' : ''} de ton vocabulaire · ` : '';
    return `${suivis}${mots} mot${mots > 1 ? 's' : ''}`;
  });

  function titreDe(cote: Cote): string {
    const langue = traducteur.langues[cote];
    const role = cote === traducteur.source ? 'ton texte' : 'traduction';
    return langue ? `${role} · ${NOMS[langue]}` : role;
  }

  async function preparer(): Promise<void> {
    const propres = await lirePropres();
    const change = JSON.stringify([propres.glossary, propres.keepTerms]) !== JSON.stringify([vocabulaire.glossary, vocabulaire.keepTerms]);
    vocabulaire = propres;
    // Le vocabulaire ou les Paramètres ont pu changer depuis la dernière visite.
    if (change && !vide && !traducteur.enCours) traducteur.retraduire();
  }

  async function copier(): Promise<void> {
    try {
      await navigator.clipboard.writeText(traducteur.textes[traduit]);
      outils.signaler('Traduction copiée.');
    } catch {
      outils.signaler('Le presse-papiers est occupé : réessaie.', true);
    }
  }
</script>

<h1 class="cache">Traduction</h1>

<AvecMoteur {outils} {surMoteur} surPret={preparer}>
  <div class="page-traduction">
    <div class="barre">
      <select
        aria-label="Sens de la traduction"
        value={traducteur.sens}
        onchange={(e) => {
          const choisi = SENS.find((s) => s.id === e.currentTarget.value);
          if (choisi) traducteur.choisirSens(choisi.id);
        }}
      >
        {#each SENS as { id, titre } (id)}<option value={id}>{titre}</option>{/each}
      </select>
      <button type="button" class="echanger" aria-label="Échanger les deux textes" title="Échanger les deux textes" onclick={() => traducteur.echanger()}>⇄</button>
      <span class="place"></span>
      <Bouton genre="discret" petit desactive={vide && sansTraduction} onclick={() => traducteur.effacer()}>Effacer</Bouton>
      <Bouton genre="principal" petit desactive={depassee} onclick={() => void copier()}>Copier la traduction</Bouton>
    </div>

    <div class="cotes">
      {#each COTES as cote (cote)}
        {#snippet registre()}
          <select
            class="registre"
            aria-label="Tutoiement ou vouvoiement"
            value={traducteur.registre ?? ''}
            onchange={(e) => {
              const choisi = REGISTRES.find((r) => (r.id ?? '') === e.currentTarget.value);
              if (choisi) traducteur.choisirRegistre(choisi.id);
            }}
          >
            {#each REGISTRES as { id, titre } (id)}<option value={id ?? ''}>{titre}</option>{/each}
          </select>
        {/snippet}
        <Volet
          bind:this={volets[cote]}
          titre={titreDe(cote)}
          traduit={cote !== traducteur.source}
          bouts={bouts[cote]}
          texte={traducteur.textes[cote]}
          nom={cote === 'gauche' ? 'Texte de gauche' : 'Texte de droite'}
          aide={cote === 'gauche' ? 'Écris ou colle ton texte, en français ou en anglais.' : '… ou écris ici : l’autre côté se traduit.'}
          outils={cote !== traducteur.source && traducteur.langues[cote] === 'fr' ? registre : undefined}
          surSaisie={(texte) => traducteur.saisir(cote, texte)}
          surDefilement={(part) => volets[autreCote(cote)]?.defiler(part)}
        />
      {/each}
    </div>

    {#if traducteur.aRelire}
      {@const relecture = traducteur.relecture}
      <section class="relecture" aria-label="Relecture">
        <div class="barre">
          <span class="titre">
            relu en {NOMS[traducteur.langues[traducteur.source] ?? 'fr']}{relecture
              ? ` · ${relecture.ecarts === 0 ? 'aucun écart' : `${relecture.ecarts} écart${relecture.ecarts > 1 ? 's' : ''}`}`
              : ''}
          </span>
          {#if relecture?.ecarts}<span class="note">Un écart n'est pas toujours une faute.</span>{/if}
          <span class="place"></span>
          <Bouton genre="discret" petit onclick={() => traducteur.basculerRelecture()}>Masquer</Bouton>
        </div>
        <!-- prettier-ignore -->
        <!-- svelte-ignore a11y_no_noninteractive_tabindex (un texte qui défile doit s'atteindre au clavier) -->
        <div class="retour" tabindex="0" role="region" aria-label="Traduction ramenée dans la langue de départ">{#if relecture}{#each relecture.bouts as { debut, texte, marque } (debut)}{#if marque}<mark>{texte}</mark>{:else}{texte}{/if}{/each}{:else if traducteur.enCours}Relecture…{/if}</div>
      </section>
    {/if}

    {#each longues as tache (tache.id)}<TacheEnCours {tache} signaler={outils.signaler} />{/each}

    <div class="barre">
      <p class="bilan" class:panne={traducteur.panne !== ''} role="status">{traducteur.panne || bilan}</p>
      {#if traducteur.panne}<Bouton petit onclick={() => traducteur.retraduire()}>Réessayer</Bouton>{/if}
      {#if traducteur.garde}<Bouton petit onclick={() => traducteur.reprendre()}>Reprendre mon texte</Bouton>{/if}
      {#if !traducteur.aRelire}
        <Bouton petit desactive={sansTraduction} onclick={() => traducteur.basculerRelecture()}>
          Relire en {NOMS[traducteur.langues[traducteur.source] ?? 'fr']}
        </Bouton>
      {/if}
    </div>
  </div>
</AvecMoteur>

<style>
  .page-traduction {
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

  .place {
    flex: 1;
  }

  .echanger {
    width: 34px;
    height: 30px;
    border: 1px solid var(--ligne);
    background: var(--panneau);
    color: var(--cyan);
    font: 600 16px/1 var(--police);
    cursor: pointer;
  }

  .echanger:hover {
    border-color: var(--cyan);
  }

  .registre {
    padding: 2px 6px;
    font-size: 12.5px;
  }

  .cotes {
    display: flex;
    flex: 3;
    gap: 12px;
    min-height: 120px;
  }

  .relecture {
    display: flex;
    flex: 2;
    flex-direction: column;
    gap: 6px;
    min-height: 90px;
  }

  .titre {
    color: var(--ambre);
    font: 12px var(--police-code);
  }

  .note {
    color: var(--texte-2);
    font-size: 12.5px;
  }

  .retour {
    flex: 1;
    min-height: 0;
    overflow: hidden auto;
    padding: 10px 14px;
    border: 1px solid var(--ligne);
    background: var(--panneau);
    line-height: 1.6;
    white-space: pre-wrap;
    overflow-wrap: break-word;
  }

  mark {
    background: color-mix(in srgb, var(--orange) 28%, transparent);
    color: var(--ambre);
  }

  .bilan {
    flex: 1;
    min-width: 0;
    margin: 0;
    color: var(--texte-2);
  }

  /* La raison d'une panne vient du moteur, sans majuscule. */
  .bilan::first-letter {
    text-transform: uppercase;
  }

  .panne {
    color: var(--rouge);
  }

  .cache {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }
</style>
