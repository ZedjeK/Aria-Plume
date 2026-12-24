# 0002 — Un zip de transition pour la mise à jour de la 0.41.0

- Date : 2026-12-24
- Statut : acceptée

## Contexte

La 0.40 et la 0.41 (Electron) se mettent à jour elles-mêmes, avec le même code. Il attend de la release la plus récente
un zip dont le nom finit par `-win-x64.zip`, son empreinte `.sha256` à côté, et dedans `Aria Plume.exe`,
`resources\app.asar` et `resources\aria\manifest.json`. La release du socle ne porte que `Aria-Plume-<version>.zip`,
avec `Aria-Plume.exe` : la 0.41.0 annoncerait la nouvelle version sans pouvoir l'installer. Ce nom et ce contenu
viennent du socle, qui ne se modifie pas ici.

## Décision

- **Un second zip part avec chaque release** : `Aria-Plume-<version>-win-x64.zip`, fait par `tools/zip-transition.mjs`.
  Il porte le même exe sous l'ancien nom, et deux fichiers témoins à la place de ceux d'Electron.
- **L'installation reste celle du socle** : l'ancienne version lance l'exe reçu, qui propose de s'installer. Il se range
  sous son nom, `Aria-Plume.exe`, sans les témoins, et l'ancienne version part entière dans `programme.precedent\`.
- **L'exe quitte d'abord le dossier de l'ancienne version** (`appli/src/transition.rs`) : il en hérite comme dossier
  courant, et Windows refuserait de le renommer.

## Conséquences

- L'utilisateur accepte deux fois : dans l'ancienne version, puis dans la fenêtre d'installation. S'il refuse la
  seconde, l'ancienne version reste en place et se rouvre à la main.
- La page de la release montre deux zips de l'appli : les notes disent de prendre `Aria-Plume-<version>.zip`.
- Une installation faite par ce zip se met ensuite à jour par le zip ordinaire.

## À revoir si

- La signature de l'exe est activée : ce zip est fait avant elle, et porterait un exe non signé.
- Plus personne n'utilise la 0.40 ni la 0.41 : le zip, son script et `transition.rs` se retirent ensemble.
