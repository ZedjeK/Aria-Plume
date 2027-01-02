# 0001 — Le moteur se télécharge en trois pièces

- Date : 2026-12-24
- Statut : acceptée

## Contexte

La correction et la traduction tournent sous Node, avec des données volumineuses : l'exe du socle doit tenir dans
10 Mo, et le moteur, les modèles et Node pèsent ensemble plus de 100 Mo à télécharger. La décision 0009 range moteurs et
modèles dans le dossier commun des applis Aria, une version par dossier. Le moteur embarque Grammalecte (GPL-3.0) : il
part avec ses licences, à part de l'exe.

## Décision

- **Trois pièces**, installées dans cet ordre, car l'essai du moteur a besoin des deux autres : Node
  (`moteurs\node\<version>`), les modèles de traduction (`modeles\bergamot-fr-en-<version>`), le moteur
  (`moteurs\aria-plume\<version>`). Un correctif du moteur ne fait pas retélécharger les modèles.
- **Node vient de nodejs.org**, à une version précise dont la taille et l'empreinte sont écrites dans
  `appli/src/installation.rs`. De son archive, seuls `node.exe` et `LICENSE` sont gardés : npm ne sert pas.
- **Le moteur et les modèles viennent de la release de l'appli.** `moteur/paquet.mjs` les construit depuis ce dépôt ;
  `build.ps1` donne leur nom, leur taille et leur empreinte à l'exe, qui refuse tout autre fichier.
- **Une version publiée ne change plus de contenu** : `moteur/empreintes.json` garde l'empreinte de chaque contenu, et
  `tests/node/paquets.mjs` échoue si le contenu change sans que sa version monte.
- **Rien ne se télécharge sans un geste** : l'Accueil annonce le volume et les sources, puis attend le bouton.

## Conséquences

- Monter Node se fait à la main, dans `installation.rs` : un correctif de sécurité de Node demande une version de
  l'appli.
- Chaque release porte environ 76 Mo de fichiers en plus, même quand le moteur n'a pas changé.
- Un exe compilé sans `build.ps1` ne sait pas télécharger le moteur : il le dit, et sert avec un moteur rangé par
  `node moteur/paquet.mjs "$env:USERPROFILE\.Aria"`.
- Les anciennes versions restent dans le dossier commun : une autre appli peut s'en servir.

## À revoir si

- Une autre appli Aria se sert de Node : son installation irait alors dans le socle.
- Le moteur quitte Node.
