# Fabriquer le modèle de langue français

Ces outils produisent `extension/data/modele-fr.bin` : un petit modèle qui lit la phrase et note, pour chaque mot, les
formes qu'on a pu vouloir écrire (accord, homophone, accent, faute de frappe, mot oublié ou en trop). Le moteur le lit par
`extension/core/fr/modele/reseau.js`. Il apprend sur des phrases justes où l'on glisse des fautes dont on connaît la
réparation. Les formes possibles viennent de `candidats.js`, `traits.js` et `worker.js`, les fichiers mêmes du moteur :
changer l'un d'eux demande de tout reprendre à l'étape 4.

## Données et licences

| Source | Où la mettre dans `corpus/` | Licence |
| --- | --- | --- |
| Tatoeba, phrases françaises | `tatoeba/fra_sentences.tsv.bz2` | CC BY 2.0 FR |
| Wikipédia en français, 20231101, fichiers 0 et 1 sur 17 | `wikipedia/0.parquet`, `wikipedia/1.parquet` | CC BY-SA |
| FineWeb-2, `fra_Latn`, premier fichier de `train` et de `test` | `web/train0.parquet`, `web/test.parquet` | ODC-BY |
| CamemBERTa v2 (`almanach/camembertav2-base`), pour le professeur | dossier à part, `camembertav2/` ici | MIT |
| Dictionnaire de Grammalecte | déjà dans l'extension | GPL-3.0 |

Le fichier produit contient des poids, et 40 000 formes et 24 000 lemmes tirés du dictionnaire.

## Étapes

Il faut Node et Python avec numpy, pyarrow, torch et transformers. Tout se lance d'ici ; `d` est le dossier de travail
(10 Go libres, sans les corpus). `node en-parts.mjs lots.mjs 20 6 …` lance 20 parts, 6 à la fois, de 1,2 Go chacune.
Durées relevées sur un portable à 16 fils et une RTX 3060 de 6 Go.

| | Commande | Durée |
| --- | --- | --- |
| 1 | `python -X utf8 morceaux.py corpus d/morceaux` | 10 à 20 min |
| 2 | `node lexique.mjs d` | 25 s |
| 3 | `node en-parts.mjs compter.mjs 6 6 d` | 4 min |
| 4 | `node en-parts.mjs fautes-ortho.mjs 6 6 d` | 47 min |
| 5 | `node en-parts.mjs mots-colles.mjs 4 4 d` | 10 min |
| 6 | `node tables.mjs d` | 4 min |
| 7 | `node lots.mjs d --genre juge --graine 9` | 20 s |

**Premier modèle, pour trier les phrases.** Certaines phrases des corpus portent déjà une faute ; un premier modèle les
repère et les étapes suivantes les écartent.

| | Commande | Durée |
| --- | --- | --- |
| 8 | `node en-parts.mjs lots.mjs 20 6 d --graine 1` | 8 min |
| 9 | `python -X utf8 entrainer.py d d/m1.pt --lots "g1-*"`, arrêté à 7 500 pas sur 28 599 | 30 min |
| 10 | `node en-parts.mjs lots.mjs 20 6 d --genre propre`, puis `python -X utf8 trier.py d d/m1.pt 0.8` | 26 min |

**Le modèle livré.** Il s'entraîne deux fois, sur des fautes différentes. Les lots `p-*` et `g1-*` peuvent partir.

| | Commande | Durée |
| --- | --- | --- |
| 11 | lots de graine 2, puis `entrainer.py d d/m2.pt --lots "g2-*"`, arrêté à 5 000 pas sur 27 982 | 8 + 14 min |
| 12 | lots de graine 3, puis `entrainer.py d d/m3.pt --lots "g3-*" --reprise d/m2.pt --rythme 1.5e-3` | 8 + 71 min |
| 13 | `python -X utf8 exporter.py d/m3.pt d/vocab.json modele-fr.bin` | 5 s |

**Suite à l'essai : imiter un professeur.** Un dossier `d2` reçoit les fichiers des étapes 2 à 5 et `jetees.bin`, plus
une seconde série de fautes. Les poids de `d` y servent encore tant que `compte-*.json` et `lexique.tsv` sont les mêmes.

| | Commande | Durée |
| --- | --- | --- |
| 14 | `node en-parts.mjs fautes-ortho.mjs 3 3 d2 --graine 2` | 65 min |
| 15 | étape 6, étape 7 et lots de graine 5 dans `d2`, avec `--morceaux d/morceaux` pour les lots | 15 min |
| 16 | `entrainer.py d d/prof.pt --lots "g3-*" --professeur camembertav2 --mots 1100 --phrases 22 --max 16000` | 90 min |
| 17 | `python -X utf8 etiqueter.py d2 d/prof.pt camembertav2 "g5-0[0-5]-*"` (12 lots sur 40) | 52 min |
| 18 | `entrainer.py d2 d2/m5.pt --lots "g5-0[0-5]-*" --reprise d/m3.pt --etiquettes --part 0.8 --passes 3` | 1 h, estimée |

`entrainer.py` récrit sa sortie et affiche ses notes à 200 pas, 1 000 pas, puis tous les 2 500 (1 500 pour le
professeur). Avant de refaire des lots de même nom, retire les anciens, avec leurs fichiers `.c` et `.v`.

## Ce qui ne se refait pas au bit près

- **Les étapes en Node** redonnent les mêmes octets, à corpus et moteur égaux. Les fautes de la première campagne ont été
  tirées avec un moteur plus ancien : mêmes fautes aujourd'hui, propositions parfois dans un autre ordre.
- **`morceaux.py`** écarte les doublons par une empreinte qui change à chaque lancement ; l'effet attendu est nul.
- **`entrainer.py`** : l'ordre des phrases est tiré sans graine fixe par numpy, et la carte graphique n'additionne pas
  toujours dans le même ordre. Deux entraînements donnent des notes proches, pas les mêmes poids. `m1` et `m2` ont été
  arrêtés à la main ; `--max` ne revient pas au même, car il raccourcit aussi la descente du rythme.
- **Le professeur** : relevé sur la commande lancée, `--mots 1100 --phrases 22 --max 16000 --rythme 2e-3`.
- **`etiqueter.py` et `trier.py`** calculent sur 16 bits sur la carte, en pleine précision sur le processeur.
- **`exporter.py`** redonne le même fichier pour le même modèle.
