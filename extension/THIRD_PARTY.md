# Composants tiers

Les fichiers des moteurs sont copiés sans modification, sauf un garde-fou de quelques lignes dans `engines/bergamot/translator.js` (file vidée pendant le chargement d'un worker : la version d'origine plantait), signalé par un commentaire « Aria Plume ». Seuls les modèles de traduction sont recompressés en gzip ; leur empreinte SHA-256 d'origine est vérifiée après décompression. Le thésaurus anglais est converti depuis WordNet par un script du dépôt, de façon reproductible.

| Composant | Version | Licence | Dossier |
|---|---|---|---|
| Grammalecte (moteur + dictionnaire) | 2.3.0 | GPL-3.0 | `engines/grammalecte/` |
| Harper (harper.js, binaire slim) | 2.10.0 | Apache-2.0 (voir `engines/harper/LICENSE`) | `engines/harper/` |
| Bergamot Translator | 0.4.9 | MPL-2.0 | `engines/bergamot/` |
| Modèles de traduction fr→en et en→fr | 2.0 | MPL-2.0 | `models/` |
| Fréquences des mots (tirées du vocabulaire des modèles par `tools/build-frequences.mjs`) | 2.0 | MPL-2.0 | `core/shared/frequences-data.js` |
| Modèle de langue par paires de mots, compté sur les phrases de [Tatoeba](https://tatoeba.org) par `tools/build-ngrammes.mjs` | export du 31/10/2026 | CC BY 2.0 FR | `core/shared/ngrammes-fr.js`, `core/shared/ngrammes-en.js` |
| Homophones entre les natures de leurs voisins, comptés sur les phrases de [Tatoeba](https://tatoeba.org) par `tools/build-contextes.mjs` (natures tirées du dictionnaire de Grammalecte en français, de WordNet en anglais) | exports du 07/11/2026 | CC BY 2.0 FR | `core/shared/contextes-fr.js`, `core/shared/contextes-en.js` |
| Homophones de sens et mots qui les accompagnent dans la phrase, comptés sur les phrases de [Tatoeba](https://tatoeba.org) par `tools/build-voisinage.mjs` | export du 07/11/2026 | CC BY 2.0 FR | `core/shared/voisinage-fr.js` |
| Modèle de langue français (poids sur 8 bits et vocabulaire), entraîné par les outils de `tools/modele-fr/` sur des phrases de [Tatoeba](https://tatoeba.org), de [Wikipédia en français](https://fr.wikipedia.org) et de [FineWeb-2](https://huggingface.co/datasets/HuggingFaceFW/fineweb-2), en imitant [CamemBERTa v2](https://huggingface.co/almanach/camembertav2-base) ; formes et lemmes tirés du dictionnaire de Grammalecte | décembre 2026 | GPL-3.0 (dictionnaire) ; sources : CC BY 2.0 FR, CC BY-SA 3.0 et GFDL, ODC-BY 1.0, MIT | `data/modele-fr.bin` |
| Natures des mots anglais (nom, verbe, adjectif, adverbe), tirées des index de [WordNet](https://wordnet.princeton.edu) 3.1 (paquet npm `wordnet-db` 3.1.14) par `tools/build-contextes.mjs` | 3.1 | Licence WordNet (`data/LICENSE-WordNet.txt`) | table « lexicon » de `core/shared/contextes-en.js` |
| Thésaurus français de Grammalecte | 2.3.0 | GPL-3.0 | `engines/grammalecte/fr/thesaurus*_data.json` |
| WordNet (synonymes anglais, converti par `tools/build-thesaurus-en.mjs`) | 3.1 | licence WordNet (Princeton, voir `data/LICENSE-WordNet.txt`) | `data/thesaurus-en.json.gz` |
| Polices Space Grotesk et IBM Plex Mono (Fontsource, woff2) | 5.2.8 / 5.2.7 | SIL OFL 1.1 (voir `fonts/OFL-*.txt`) | `fonts/` |

Provenance, empreintes et textes complets des licences : `LICENCES-TIERS.txt` (joint au paquet du moteur ; dans le dépôt, `moteur/LICENCES-TIERS.txt`).
Comme l'extension embarque Grammalecte, l'extension prise comme un tout est diffusée selon les termes de la GPL-3.0.
