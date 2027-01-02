# Fiche projet : Aria Plume

Ce que cette appli a de propre. À relire avant toute modification, et à tenir à
jour quand l'appli change.

| | |
| --- | --- |
| Nom | Aria Plume (dépôt et exe : `Aria-Plume`) |
| Promesse | Correcteur et traducteur français-anglais, entièrement sur ton PC. |
| Topics GitHub | `chrome-extension` `correcteur` `francais` `grammalecte` `mcp` `offline` `opera-gx` `privacy` `traduction` |
| Capture du README | la page Correction avec un texte de démonstration ; rien à flouter |
| Symbole de la cartouche | plume (`docs/symbole.svg`) |
| Fond animé | des lignes de texte fantômes qui s'écrivent, se font souligner puis corriger ; aléatoires : les lignes, leur place et les fautes ; de 3 à 8 corrections visibles |
| Stack | Rust, Tauri 2, Svelte 5 (TypeScript) |
| Socle | la version épinglée dans `appli/Cargo.toml` et `interface/package.json` |
| Modules en option | `moteur`, `telechargement`, `raccourcis`, `notifications`, `fichiers` (export et import), `liens` ; activés au jalon qui s'en sert |
| Moteurs et modèles | Node 24 (24.0.0 à 25.0.0 exclu ; 24.24.0 installée, sans npm) ; moteur `aria-plume` 1.x (le JavaScript et WebAssembly de `extension/core` et `extension/engines` et son hôte `moteur/hote.mjs`, assemblés par `moteur/paquet.mjs`), lancé à part sous Node bridé (lecture de son dossier et de celui des modèles, ni écriture ni autre programme), avec un petit modèle de langue français pour la correction (`extension/data/modele-fr.bin`, 14 Mo) ; modèles de traduction Bergamot français-anglais et anglais-français (`bergamot-fr-en`). Téléchargés après un clic qui en annonce le volume, environ 121 Mo (décision d'appli 0001) |
| Droits administrateur | non |
| Démarrage automatique | oui, désactivé par défaut |
| Installation | dans `%USERPROFILE%\.Aria-Plume\programme`, comme toute appli Aria (décision 0008) ; dans `%ProgramFiles%\Aria-Plume` si les droits administrateur sont « en permanence » (décision 0017) |
| Port local (interface web) | 47823, pages HTTPS des compléments Word et Outlook (jalon 5) |
| Données de l'utilisateur | `%USERPROFILE%\.Aria-Plume` ; secrètes (DPAPI) : le jeton du pont avec l'extension et la clé privée du certificat local |
| Écritures hors du dossier de données | démarrage automatique (avec accord), raccourci du Bureau (avec accord), fichiers d'export choisis par l'utilisateur (réglages et vocabulaire en JSON, dictionnaire en texte), dossier commun `%USERPROFILE%\.Aria` (moteurs et modèles), inscription aux notifications, `NativeMessagingHosts` de Chrome, Edge, Brave et Chromium (connexion des navigateurs), clé `WEF\Developer` de Word, certificat racine de l'utilisateur ; le presse-papiers sert à prendre une sélection et à la remplacer, seulement au raccourci (Alt+Maj+C) ou à « Renvoyer », puis il est remis, sauf les données qu'un logiciel ne donne qu'à la demande (une pièce jointe copiée d'Outlook) ; la copie que fait l'autre logiciel reste dans l'historique de Windows (Win+V) |
| Données reprises d'une ancienne version | `%USERPROFILE%\.Aria-Plume` de la 0.41.0 (Electron), repris sur place, une fois, depuis une copie : réglages, dictionnaire, glossaire, termes à ne pas traduire, mots ignorés, fautes récurrentes. Retiré : le réglage « Proposer l'installation », que le contrat rend sans objet. Son raccourci du Bureau et son entrée de démarrage (`electron.app.Aria Plume`) passent à la nouvelle version sur un clic, depuis l'accueil. L'ancienne application mise de côté (`programme.precedent`, environ 470 Mo), ses téléchargements, son journal et ce qui datait d'avant la 0.40 se rangent dans `sauvegardes\ancienne-version-<date>`, avec l'accord de l'utilisateur : la place est rendue s'il l'efface ensuite depuis les Paramètres, sur un second accord. Laissés sur place, repris aux jalons 4 et 5 : jeton du pont, certificat et extension |
| Connexions sortantes | `api.github.com` (nouvelle version) ; `github.com` et `release-assets.githubusercontent.com` (mise à jour, moteur, modèles et extension) ; `nodejs.org` (Node) ; `appsforoffice.microsoft.com` (`office.js`, chargé par Word et Outlook) ; `aka.ms`, ouvert dans le navigateur (installation du complément Outlook). Aucun texte ni réglage n'est envoyé |
| Composants tiers embarqués | dans l'exe : les crates et paquets listés dans `LICENCES-TIERS.txt`. Hors de l'exe, téléchargés avec leurs licences : Node (MIT) ; le moteur, avec Grammalecte (GPL-3.0), Harper (Apache-2.0), Bergamot (MPL-2.0) et le modèle de langue français (GPL-3.0), détaillés dans `moteur/LICENCES-TIERS.txt` |
| Réussite de la v0.1 | pour la première version sur le socle : toutes les fonctions de la 0.41.0 reviennent, les réglages sont repris, et la phrase témoin est corrigée en 2 s au plus après dix minutes fenêtre cachée |
| Prochaine version : objectif | une application utilisable sur le socle : fenêtre, correction, traduction, conjugaison, réglages, icône et reprise des données |
| Non-objectifs | aucune règle ni fonction nouvelle pendant la refonte ; ni Linux ni macOS ; aucun service en ligne, aucune télémétrie |
| Plateformes | Windows 11 et Windows 10 22H2 |
| Budget | exe de 10 Mo au plus ; mémoire au repos de 600 Mo au plus, moteur et WebView2 compris (maquette : 591 Mo, 0.40.0 : 827 Mo ; mesuré le 26/12/2026 : 508 Mo de mémoire de travail, le moteur arrêté après cinq minutes sans demande, contre 1 153 Mo après une correction et une traduction) ; fenêtre ouverte en 2 s au plus |

La refonte et ses jalons : issue « Migration vers le socle ».
