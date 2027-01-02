<p align="center">
  <img src="docs/logo.png" width="160" alt="Logo d'Aria Plume : le A néon de la famille Aria dans sa cartouche, avec une plume">
</p>

<h1 align="center">Aria Plume</h1>

<p align="center"><b>Écris sans fautes. Traduis sans fuite.</b></p>

<p align="center">
  Un correcteur et un traducteur français ↔ anglais qui tourne entièrement sur ton PC.<br>
  Aucun serveur, aucun compte : ton texte ne quitte jamais ta machine.
</p>

<p align="center">
  <a href="https://github.com/ZedjeK/Aria-Plume/releases/latest"><img src="https://img.shields.io/github/v/release/ZedjeK/Aria-Plume?label=version&color=ff8a1f" alt="Dernière version"></a>
  <img src="https://img.shields.io/badge/Windows%20%C2%B7%20Opera%20GX%20%C2%B7%20Chromium-0a1633" alt="Windows, Opera GX et navigateurs Chromium">
  <img src="https://img.shields.io/badge/100%20%25-local-5ef2f5?labelColor=0a1633" alt="100 % local">
  <img src="https://img.shields.io/badge/licence-MIT%20%2F%20GPL--3.0-5b8cff" alt="Licence MIT (code d'Aria) et GPL-3.0 (ensemble)">
</p>

<p align="center">
  <a href="https://github.com/ZedjeK/Aria-Plume/releases/latest"><b>Télécharger</b></a> ·
  <a href="#installation"><b>Installer</b></a> ·
  <a href="#en-images"><b>En images</b></a> ·
  <a href="#sécurité"><b>Sécurité</b></a>
</p>

<p align="center">
  <img src="docs/images/mail-infobulle.webp" width="780" alt="Un mail en cours d'écriture : quatre fautes soulignées en orange, et l'infobulle d'Aria Plume qui propose « est » à la place de « et ».">
</p>

La plume de l'écrivain, pour des textes soignés. Anciennement *Aria ODL* (**O**util **D**e **L**angage).

## En bref

- **Correction en direct** dans tes pages web (Gmail, Discord, claude.ai…) : clic droit sur une faute soulignée, l'infobulle explique et corrige. Homophones, accords à distance, concordance des temps : ce que les correcteurs laissent passer.
- **Traduction** d'une sélection ou d'une page entière, dans les deux sens, avec ton glossaire et un registre cohérent (tu ou vous).
- **Popup** avec traduction rapide, correcteur et conjugueur complet.
- **Application Windows** : <kbd>Alt+Maj+C</kbd> sur une sélection dans n'importe quel logiciel, compléments **Word** et **Outlook**, serveur **MCP** pour prêter ces outils à ton IA.
- **100 % local** : les moteurs (Grammalecte, Harper, Bergamot et les modèles de Mozilla) tournent chez toi, et l'extension n'a aucun accès au réseau.
- **Gratuit et libre**, sans compte ni pistage.

## En images

<table>
  <tr>
    <td width="50%"><img src="docs/images/page-traduite.webp" alt="Un article anglais sur l'auto-hébergement, affiché en français, avec la barre d'Aria Plume : EN vers FR, Voir l'original."></td>
    <td width="50%"><img src="docs/images/appli-correction.webp" alt="L'application Aria Plume : « Les enfant sont partit a la plage », trois fautes expliquées et leurs corrections."></td>
  </tr>
  <tr>
    <td><b>Une page entière traduite</b>, liens et mise en forme gardés, un clic pour revoir l'original.</td>
    <td><b>L'application Windows</b> : correction, traduction et conjugaison, aussi sur une sélection dans n'importe quel logiciel (<kbd>Alt+Maj+C</kbd>).</td>
  </tr>
  <tr>
    <td><img src="docs/images/popup.webp" alt="La popup d'Aria Plume : correction en direct activée, et une phrase française traduite en anglais."></td>
    <td>
      <b>La popup</b> : traduction rapide dans les deux sens, correcteur, conjugueur et réglages pour le site ouvert. Elle s'ouvre aussi dans une fenêtre séparée qui reste à côté de ton travail.
      <br><br>
      Captures prises sur la version 0.38, sans retouche.
    </td>
  </tr>
</table>

## Ce qu'il fait

<details>
<summary><b>Toutes les fonctions en détail</b> (cliquer pour déplier)</summary>

| Fonction | Ce que ça fait | Moteur |
| --- | --- | --- |
| **Correction en direct** | Souligne les fautes pendant que tu écris, dans n'importe quel champ (Gmail, Discord, claude.ai…). Clic droit sur un mot souligné : l'infobulle propose la correction | Grammalecte (français), Harper (anglais) |
| **Accords complets** | Quand un accord touche plusieurs mots, une seule vague couvre le passage et propose la phrase entièrement corrigée (« Les enfant sont prêt » → « Les enfants sont prêts ») | Grammalecte, relancé jusqu'à ce que le passage soit sans faute |
| **Homophones** | Ce que Grammalecte laisse passer ou corrige mal : « **Sa** marche pas » → *Ça*, « le serveur **et** tombé » → *est*, « il **à** fini » → *a*, « **ces** pas grave » → *C'est*, « il **ses** trompé » → *s'est*, « ils **on** fini » → *ont*, « je pense **quel** viendra » → *qu'elle*, « il **ni** a plus rien » → *n'y*. Règles prudentes : dans le doute, rien n'est souligné | Règles d'Aria sur la morphologie de Grammalecte |
| **Synonymes** | Clic droit sur un mot d'un champ (ou sur une sélection d'un à trois mots) → *Synonymes avec Aria Plume*. Un clic remplace le mot (Ctrl+Z annule) ; dans le texte d'une page, il copie le synonyme. Les synonymes français sont accordés comme le mot (« marchaient » → « cheminaient », « belles » → « charmantes ») | Thésaurus de Grammalecte (français), WordNet 3.1 (anglais) |
| **Conjugueur** | Onglet *Conjugaison* de la popup et de la fenêtre séparée : tous les temps d'un verbe, avec négation, forme interrogative, temps composés, forme pronominale et féminin. Accepte un verbe conjugué (« marchait » → *marcher*) et propose les verbes proches d'une faute (« conjuger » → *conjuguer*) | Module de conjugaison de Grammalecte |
| **Grammaire en plus** | Ce que Grammalecte ne voit pas : participe passé des verbes pronominaux (« elles se sont lavé » → *lavées*, mais « elles se sont parlé » reste invariable), concordance après « si » (« si j'avais su, je **serai** venu » → *serais*), *tout* devant un adjectif féminin (« **tout** contente » → *toute*), *prêt*/*près* (« **prêt** de la gare » → *près*), « va s'y » → *vas-y*. Et les cas relevés dans la Banque de dépannage linguistique de l'OQLF : « **tant qu'à** moi » → *quant à*, « **quoique** tu fasses » → *quoi que*, « **si non** » → *sinon*, « il est **la** » → *là*, « plus d'un technicien **sont** venus » → *est*, « j'en ai **mangées** trois » → *mangé*, « combien de pommes as-tu **mangé** » → *mangées*, « elle s'en est **prise** à moi » → *pris*, « **achète-en** » → *achètes-en*, « les enfants **obéissant** sont rares » → *obéissants* | Règles d'Aria sur la morphologie et la conjugaison de Grammalecte |
| **Anglais en plus** | Ce que Harper laisse passer : « rather walk **then** drive » → *than*, « and **than** we left » → *then*, « **your** welcome » → *you're*, « **its** not working » → *it's*, « **it's** own » → *its*, « don't **loose** » → *lose*, « **who's** car » → *whose*, « **there** going » → *they're*, « I **seen** » → *saw*, « **borrow** me » → *lend*, « **less** people » → *fewer* | Règles d'Aria (core/en/rules.js) |
| **Formes fautives** | Les fautes qui ne sont pas des fautes de frappe reçoivent la bonne forme en premier : « faisez » → *faites*, « disez » → *dites*, « envoierai » → *enverrai*, « chevals » → *chevaux* | Règles du pluriel et module de conjugaison de Grammalecte |
| **Panneau complet** | Toutes les fautes du champ actif ou de la sélection, avec leur explication. **Tout corriger** applique d'un clic la première suggestion de chaque faute d'orthographe et de grammaire (un seul Ctrl+Z l'annule dans un champ de texte, un Ctrl+Z par correction dans une zone éditable) | Grammalecte, Harper |
| **Traduction de sélection** | Sélection ou champ : infobulle avec la traduction, sens inversable, Copier, Remplacer (Ctrl+Z annule) | Bergamot + modèles Mozilla |
| **Traduction de page** | Toute la page, au fil du défilement, liens et mise en forme conservés, bascule original ↔ traduction | Bergamot + modèles Mozilla |
| **Traduction qui comprend l'argot** | SMS (« slt cv », « idk »), oral (« t'inquiète »), argot et insultes (« crevé », « relou », « Ta gueule »), quelque 300 expressions (« il pleut des cordes » ↔ « raining cats and dogs », « poser un lapin » → « stood me up »), formules de mail (« Cordialement » → « Best regards »). Prénoms et marques qui sont aussi des mots (« Pierre », « Subway »), adresses, courriels et code ressortent intacts | Réécritures d'Aria avant et après le modèle |
| **Tu ou vous, sans mélange** | Vers le français, le texte entier est au tutoiement ou au vouvoiement, conjugaison comprise (« Pouvez-vous » ↔ « Peux-tu », « Dites-moi » ↔ « Dis-moi ») : vous sur les sites en français soigné, tu sur Discord, ailleurs le registre le plus présent (réglable). « Je » au masculin par défaut, accords relus | Aria + conjugaison de Grammalecte |
| **Dictionnaire personnel** | « Ajouter au dictionnaire » dans l'infobulle ou le panneau : le mot n'est plus souligné, en français comme en anglais, et il est proposé quand tu l'écris avec une faute de frappe. Liste modifiable, import et export en .txt | — |
| **Glossaire de traduction** | Impose la traduction d'un terme dans les deux sens (« serveur ↔ server » : fini le « waiter ») et garde tels quels les termes à ne jamais traduire (« logs », « VLAN »). Vaut pour la sélection, la page entière et la traduction rapide | Bergamot, guidé par des marqueurs posés autour des termes |
| **Répétitions** | Vague bleue sous un mot plein revenu trop vite (« il faut vérifier… il faut aussi **vérifier** »), avec des synonymes dans l'infobulle. En français, les formes d'un même mot comptent ensemble (serveur, serveurs). Sigles, noms propres, petits mots, unités (« huit heures… deux heures ») et mots du dictionnaire personnel ne comptent pas. Distance réglable de 10 à 60 mots | Morphologie et thésaurus de Grammalecte (français), WordNet (anglais) |
| **Français écrit soigné** | Réglage décoché par défaut : signale aussi ce que les grammaires condamnent à l'écrit mais qui passe à l'oral, comme le *ne* oublié (« j'ai pas le temps »), « je n'ai **pas** vu personne », « se rappeler **de** cette journée », « pallier **à** », « aller **au** coiffeur ». Réglable site par site : activé d'office sur Gmail et Outlook, coupé sur Discord, et un choix *Comme d'habitude / Toujours / Jamais* dans la popup pour le site ouvert | Grammalecte (règle du *ne*) et règles d'Aria |
| **Relecture avant envoi** | Dans Gmail, au clic sur « Envoyer » (ou Ctrl+Entrée), s'il reste des fautes d'orthographe ou de grammaire dans ce que tu as écrit (citation et signature exclues), le mail est retenu : *Voir les fautes* ou *Envoyer quand même*. Sans faute, il part normalement ; en cas de doute (analyse trop longue, page de Gmail modifiée), il part aussi | Grammalecte, Harper |
| **Tes fautes récurrentes** | Les corrections que tu acceptes sont comptées par famille (homophones, participe passé, -er/-é, conjugaison…) ; la page de réglages montre le top 5 avec tes derniers exemples et la règle en une ligne. Tout reste dans le navigateur, comptage désactivable, bouton pour tout effacer | Familles des règles de Grammalecte et d'Aria |
| **Réglages** | Délai avant analyse, variante d'anglais, catégories signalées, répétitions et leur distance, français écrit soigné, couleurs des vagues, correcteur du navigateur masqué, mots ignorés, dictionnaire, glossaire et sites désactivés, export et import dans un fichier | — |
| **Correcteur dans la popup** | Onglet *Correction* de la popup et de la fenêtre séparée : écris ou colle un texte, les fautes se soulignent comme dans les pages (clic droit pour corriger, *Tout corriger*, Copier). Langue automatique, ou imposée en français ou en anglais. **Récupérer** prend le texte sélectionné dans la page, **Renvoyer** l'y remet corrigé ; **Traduire** l'envoie dans l'onglet Traduction ; un compteur donne fautes, répétitions, mots et temps de lecture ; dans la fenêtre séparée assez large, la liste des fautes s'affiche à droite du texte. Marche même si la correction en direct est coupée | Grammalecte, Harper |
| **Traduction rapide** | Deux bulles dans la popup ou dans une fenêtre séparée : écrire dans l'une traduit vers l'autre, dans les deux sens | Bergamot + modèles Mozilla |
| **Avec l'application** | Si l'application de bureau est installée et les navigateurs connectés, l'extension lui confie l'analyse, la traduction, la conjugaison et les synonymes, et partage ses réglages avec elle : un seul dictionnaire, un seul glossaire partout. La popup affiche « Moteur : application ✓ ». L'application démarre toute seule en arrière-plan quand l'extension en a besoin ; si elle ne répond pas, l'extension reprend son propre moteur | Le moteur de l'application, par la messagerie native du navigateur |

</details>

La langue est détectée toute seule. Le banc d'essai, accessible depuis la popup, mesure les temps de réponse et vérifie que le navigateur accepte l'extension.

## Installation

L'extension n'est pas publiée sur un store : elle se charge en mode développeur. Avec l'application de bureau, c'est guidé : **Réglages → Application → Extension du navigateur**, un clic sur ton navigateur, puis les trois clics que les navigateurs réservent à l'utilisateur.

1. Récupère le dossier `extension` : le plus simple est `Aria-Plume-extension-<version>.zip` dans les [Releases](https://github.com/ZedjeK/Aria-Plume/releases) (à décompresser), sinon **Code → Download ZIP** sur cette page, ou `git clone`.
2. Ouvre `opera://extensions` (ou `chrome://extensions`, `edge://extensions`…) et active le **Mode développeur**.
3. **Charger l'extension non empaquetée** → choisis le dossier `extension`.
4. Ouvre `opera://extensions/shortcuts` et vérifie les raccourcis : **Alt+Maj+V** (panneau complet) et **Alt+Maj+L** (traduire la sélection). Saisis-les à la main s'ils sont vides.
5. Recharge les onglets déjà ouverts (F5) : la correction en direct ne s'active que dans les pages chargées après l'installation.

Testé sur Opera GX 136 (Chromium 152). L'extension utilise le document offscreen et l'API CSS Custom Highlight : il faut un navigateur Chromium récent.

**Pour mettre à jour** : remplace le dossier `extension`, puis clique sur ⟳ sur la carte d'Aria Plume et recharge tes onglets.

**Passage à la 0.35** : l'extension a désormais un identifiant fixe (nécessaire pour parler à l'application). Le navigateur la voit comme une nouvelle extension : exporte d'abord tes réglages (Réglages → Sauvegarde), retire l'ancienne carte, charge le dossier de la 0.35, puis importe tes réglages. Cette manipulation ne se fera qu'une fois.

### L'application de bureau (Windows)

Dans les [Releases](https://github.com/ZedjeK/Aria-Plume/releases) : `Aria-Plume-<version>-win-x64.zip`. **Décompresse d'abord le zip en entier** (clic droit, « Extraire tout ») avant de lancer `Aria Plume.exe` : lancé depuis l'aperçu du zip, l'exe est seul, sans le reste de l'application. Au premier lancement, il propose de se ranger dans ton dossier personnel (`.Aria-Plume\programme`, sans droits administrateur, avec un raccourci sur le Bureau si tu le coches) ou de tourner sur place ; la version précédente est gardée. Correcteur, traduction, conjugaison, raccourci global **Alt+Maj+C** sur une sélection dans n'importe quel logiciel, **pont avec l'extension** (Réglages → « Connecter les navigateurs »), **compléments Word et Outlook** et **serveur MCP** (`--mcp`) pour prêter ces outils à Claude Desktop, LM Studio ou toute IA qui parle MCP. Détails : [`app/README.md`](app/README.md). Au premier lancement, SmartScreen avertit (exe non signé) : « Informations complémentaires » → « Exécuter quand même ». L'application te prévient quand une nouvelle version sort (une demande à GitHub par jour au plus, réglable ; aucun texte n'est envoyé) ; installée, elle se met à jour sur un clic, après avoir vérifié l'empreinte SHA-256 du fichier téléchargé.

## Premiers pas

1. **Écris** dans n'importe quel champ : les fautes se soulignent 500 ms après ta dernière frappe. Rouge pour l'orthographe, orange pour la grammaire, bleu pour le style et la typographie.
2. **Clic droit sur un mot souligné** : l'infobulle explique la faute et propose la correction. « Ajouter au dictionnaire » apprend un mot (`systemd`, `Elegoo`…) une fois pour toutes. Ailleurs, le menu habituel du navigateur reste là.
3. **Trouver un synonyme** : clic droit sur un mot → *Aria Plume* → *Synonymes avec Aria Plume*, puis clic sur le synonyme choisi.
4. **Traduire un passage** : sélectionne-le, clic droit → *Aria Plume* → *Traduire avec Aria Plume* (ou Alt+Maj+L).
5. **Traduire la page** : clic droit sur la page → *Traduire la page avec Aria Plume*, ou le bouton de la popup. La barre en haut à droite bascule entre la traduction et l'original ; la croix remet tout comme avant.
6. **La popup** (clic sur l'icône) : correction en direct on/off, désactivation par site, français soigné pour le site ouvert, traduction rapide, correcteur, conjugueur, réglages et banc d'essai. Le bouton ⧉ l'ouvre dans une **fenêtre séparée**, redimensionnable, qui reste ouverte et suit l'onglet que tu regardes.

## Sécurité

- **Aucun accès réseau dans l'extension** : la politique de sécurité de l'extension (`connect-src 'self'`) bride le service worker, le document offscreen et les moteurs : même en cas de bug, ils ne peuvent rien envoyer à l'extérieur. Le script injecté dans les pages n'est pas couvert par cette politique, mais il ne fait aucun appel réseau et ne communique qu'avec l'extension. Les moteurs et les modèles sont dans le dossier `extension`.
- **L'application de bureau** ne se connecte à internet que pour vérifier les mises à jour : une demande à l'API de GitHub (« quelle est la dernière version ? »), une fois par jour au plus, désactivable dans ses réglages. Aucun texte, aucun réglage, aucun identifiant n'est envoyé. Le complément Office charge en plus `office.js` depuis le serveur de Microsoft, comme tout complément Office.
- **Champs ignorés** : les champs de mot de passe, ceux que le site déclare comme numéro de carte bancaire ou code à usage unique (attribut `autocomplete`) et les éditeurs de code ne sont jamais lus. Un champ sensible mal balisé par le site peut être analysé, mais toujours en local.
- **Modèles vérifiés** : l'empreinte SHA-256 publiée par Mozilla est contrôlée à chaque chargement d'un modèle.
- **Pont avec l'application** : l'extension ne parle qu'à l'application Aria Plume de ton PC, par la messagerie native du navigateur (un programme local que le navigateur lance lui-même), jamais par le réseau. Le navigateur n'autorise que l'identifiant de l'extension Aria Plume, et l'application exige un jeton stocké dans un fichier lisible par toi seul. Sans l'application, cette permission ne sert à rien et l'extension fonctionne seule.
- **Rien d'envoyé** : les réglages, les mots ignorés, le dictionnaire personnel, le glossaire et le décompte de tes fautes restent dans le stockage local du navigateur (et, si tu as connecté les navigateurs, dans le fichier de réglages de l'application) ; les textes de la traduction rapide dans le stockage de session, effacé à la fermeture du navigateur. L'export des réglages crée un fichier sur ton PC, rien de plus.

| Permission | Pourquoi |
| --- | --- |
| Lire et modifier les données de tous les sites | Souligner les fautes et traduire dans les pages. La lecture reste locale : rien n'est envoyé |
| `offscreen` | Faire tourner les moteurs WebAssembly dans un document caché de l'extension |
| `scripting` | Réinjecter le script dans un onglet ouvert avant une mise à jour de l'extension |
| `contextMenus` | Entrées du clic droit |
| `storage` | Réglages, mots ignorés, dictionnaire personnel, glossaire et textes de la traduction rapide |
| `nativeMessaging` | Parler à l'application Aria Plume installée sur ton PC, si tu as connecté les navigateurs |

### Limites à connaître

- Les règles d'homophones sont prudentes et laissent passer les mots inconnus du dictionnaire et les phrases fautives qui restent possibles telles quelles : « Un bon repas **est** un bon film », écrit pour « et », passe sans alerte, alors que « La voiture **est** la moto sont au garage » est repéré. *et*/*est*, *ou*/*où* et *a*/*à* sont les paires qui échappent le plus souvent.
- Les règles de grammaire d'Aria restent prudentes : avec *vous*, qui peut désigner une seule personne, « vous vous êtes trompé de porte » n'est jamais signalé, même si tu t'adresses à un groupe.
- Les homophones couverts par Aria sont sa/ça, et/est, a/à, ces/ses/c'est/s'est, on/ont, quel/qu'elle, ni/n'y, son/sont, ou/où et ce/se, plus des paires de sens (mer/mère, amande/amende…) que les mots de la phrase départagent. Les autres restent à la charge de Grammalecte, et un cas que le contexte ne tranche pas n'est pas signalé : « La mère était trop agitée pour sortir le bateau » passe sans alerte, « nous avons nagé dans la mère » est repéré.
- La traduction manque parfois de contexte : seul, « Le serveur est tombé en panne » devient « The **waiter** broke down ». Le glossaire corrige les termes que tu y mets ; relis le reste du jargon technique.
- Un terme imposé par le glossaire ne change pas les mots autour : en français, l'article reste celui que le modèle avait choisi (« le borne Wi-Fi » si le modèle pensait à « le point d'accès »).
- La traduction de page ne traite pas le contenu des iframes, et traduit toute la page dans le même sens.
- La relecture avant envoi repose sur la structure de la page de Gmail (bouton « Envoyer », zone de rédaction) : testée sur une reproduction locale, à confirmer sur le vrai Gmail. Si Gmail change sa page, la relecture ne se déclenche plus, mais n'empêche jamais l'envoi.
- Les applications de bureau (Discord, Gmail…) et Google Docs, qui dessine son texte sur un canvas, sont hors de portée d'une extension.
- Les synonymes proposés pour une répétition viennent des mêmes thésaurus, qui ignorent le contexte : pour « serveur », ils proposent « barman ». Choisis, ou clique sur « Ignorer » pour ne plus voir ce mot signalé.
- Les thésaurus mélangent les sens d'un mot : pour « rapide », « agile » côtoie « bref » ou « alarme », et « serveur » n'a pas de sens informatique en français. En anglais, seules les formes régulières retrouvent leur base (« servers », « running », pas « broke »).
- La mise à jour intégrée vérifie l'empreinte SHA-256 du zip : elle prouve que le fichier est arrivé intact, pas d'où il vient, puisque l'empreinte est publiée dans la même release. La provenance repose sur le compte GitHub de l'auteur ; le code n'est pas signé.
- Le jeton du pont avec l'extension est chiffré par DPAPI (`secrets\pont.jeton`) : il ne se relit que depuis ton compte Windows, sur ce PC. DPAPI ne protège pas contre un programme lancé sous le même compte, qui peut demander lui-même le déchiffrement ; il protège le fichier copié, sauvegardé ou lu depuis un autre compte. Le jeton ne garde de toute façon que l'accès au pont local (correction, traduction, réglages de l'application).
- Projet personnel, sans audit de sécurité indépendant.

## Moteur Aria

Toute la logique (correction, traduction, conjugaison, synonymes) vit dans `extension/core/`, sans dépendance à Chrome : le même moteur tourne dans l'extension et sous Node, première brique de l'application et du serveur MCP à venir. Contrat de l'interface : [`extension/core/api.md`](extension/core/api.md). Feuille de route : [`docs/FEUILLE-DE-ROUTE.md`](docs/FEUILLE-DE-ROUTE.md).

```sh
node tests/node/smoke.mjs     # le moteur sous Node : vérification, traduction, conjugaison, synonymes
node tests/bench/run.mjs      # banc de mesure : corpus FR et EN, textes avec fautes, tests de Grammalecte, exemples WordNet
node tests/node/paquets.mjs   # les paquets du moteur et des modèles : reproductibles, avec leurs licences, à la bonne version
node tests/node/chemins.mjs   # le moteur dans un dossier « Héléna Bérani » (accents, espaces) ; moteur de traduction cassé puis réparé
node tests/bench/robustesse.mjs   # cas limites : vide, énorme, emojis, code, URL, chemins, accents décomposés…
node tests/bench/endurance.mjs --minutes 60   # phrases générées à la volée pendant une heure
node tests/bench/serie.mjs tests/bench/textes-11a-fr.mjs -v   # une série de textes balisés, hors du banc
node tests/bench/tatoeba.mjs fra_sentences.tsv 10 avant.jsonl  # fausses alertes sur un dixième de Tatoeba
node tests/bench/tatoeba-diff.mjs avant.jsonl apres.jsonl     # alertes nouvelles et disparues entre deux passages
node tests/bench/lenteur.mjs --div 10   # temps du correcteur sur des textes piégés
node tests/bench/injection-fr.mjs fra_sentences.tsv injection.mjs --decalages 1,2,3,4   # fautes injectées dans Tatoeba
node tests/bench/serie.mjs injection.mjs --par-type   # résultat par type de faute
```

`fra_sentences.tsv` vient de l'export de [Tatoeba](https://tatoeba.org/fr/downloads) (phrases en français, licence CC BY 2.0 FR) et n'est pas dans le dépôt.

Node 22 ou plus récent. Aucune dépendance npm.

## Provenance des composants embarqués

Les fichiers des moteurs sont copiés sans modification depuis leur source officielle.

| Composant | Source | Vérification |
| --- | --- | --- |
| Grammalecte 2.3.0 | Extension officielle `grammalecte_fr-2.3.0.xpi`, addons.mozilla.org | SHA-256 de l'xpi : `443030004dbf62ecd5fc42f7b96872b96c9e3765f1cba4704a2a4170bb945256`. Seuls les fichiers du moteur, le dictionnaire `fr-allvars.json` et le thésaurus (`thesaurus1_data.json`, `thesaurus2_data.json`) sont repris |
| harper.js 2.10.0 | Paquet npm `harper.js` | Intégrité npm : `sha512-s6BDuqtRbX8M/5exH1G5M7VzAuv6l0TagbRxMY37OsrT/1kWFjWmqHydWrkYFqTUW+fFhu4Hj2yUxvChp862Pg==`. SHA-256 de `harper_wasm_slim_bg.wasm` : `8d354f62d697194235959cb6fa58699b195c058de36d59e914f4078410e9e0a1` |
| Bergamot Translator 0.4.9 | Paquet npm `@browsermt/bergamot-translator` | Intégrité npm : `sha512-bNuuCwM/JnsIYQCKXcYKFT4Qc5vLMoB8Nbvz8ReIgs7xzebK8Sa+R8iEK8mLvNBe/WaZ6zrPaUQilLsRT/ea8Q==`. SHA-256 de `bergamot-translator-worker.wasm` : `95a2b58dd6773bf1b3f345d71f9149928b9f75f4ec9c9064c0b3e42c298671b2` |
| WordNet 3.1 | Paquet npm `wordnet-db` 3.1.14 | Intégrité npm : `sha512-zVyFsvE+mq9MCmwXUWHIcpfbrHHClZWZiVOzKSxNJruIcFn2RbY55zkhiAMMxM8zCVSmtNiViq8FsAZSFpMYag==`. Converti en `extension/data/thesaurus-en.json.gz` par `tools/build-thesaurus-en.mjs` (même entrée, même fichier) |
| Modèles Mozilla fr→en et en→fr 2.0 | Mozilla Remote Settings, collection `translations-models` | Empreintes SHA-256 publiées par Mozilla, recopiées dans `extension/models/registry.json` et contrôlées par l'extension après décompression |

## Structure

```text
extension/
├── manifest.json               # Manifest V3 : permissions, raccourcis, CSP sans réseau
├── background.js               # service worker : menus, raccourcis, détection de langue, routage
├── bridge-client.js            # pont avec l'application : connexion native, bascule, réglages partagés
├── offscreen/                  # document caché qui fait tourner le moteur (relais vers core/)
├── core/                       # moteur Aria : notre code, sans dépendance à Chrome (voir docs/FEUILLE-DE-ROUTE.md)
│   ├── api.md                  # contrat de l'interface
│   ├── index.js                # interface unique : createAria(plateforme) → check, translate, conjugate, synonyms
│   ├── service.js              # réglages, détection de langue, fautes récurrentes : partagé par l'extension et l'application
│   ├── platform/
│   │   ├── browser.js          # lecture des fichiers, workers et imports dans un navigateur
│   │   ├── node.js             # la même chose sous Node (worker_threads)
│   │   └── node-worker.js      # amorce : donne aux workers l'environnement d'un navigateur
│   ├── fr/
│   │   ├── worker.js           # Grammalecte : suggestions améliorées, accords complets, synonymes, conjugaison, répétitions
│   │   ├── homophones.js       # règles d'Aria : homophones, participes, concordance, registre… et outils communs
│   │   ├── familles/           # règles d'Aria rangées par famille, un fichier chacune : accords, conjugaison,
│   │   │                       # homophones, participes, précision, typographie
│   │   └── modele/             # modèle de langue : lit la phrase, départage et complète les règles
│   ├── en/
│   │   ├── worker.js           # Harper
│   │   ├── rules.js            # règles anglaises d'Aria (then/than, your/you're, its/it's…)
│   │   ├── repetitions.js      # répétitions en anglais
│   │   └── thesaurus.js        # synonymes anglais (WordNet)
│   ├── translate/
│   │   └── glossary.js         # glossaire de traduction
│   └── shared/
│       ├── ids.js              # identifiant fixe de l'extension et nom du relais de l'application
│       ├── settings.js         # réglages par défaut et contrôle des valeurs importées
│       └── mistakes.js         # familles de fautes récurrentes
├── content/
│   ├── checker.js              # script de page : vagues, infobulles, panneau, traduction
│   └── highlight.css           # couleurs des vagues dans les zones éditables
├── popup/                      # interrupteurs, traduction rapide, correcteur, conjugueur, fenêtre séparée
├── options/                    # page de réglages
├── test/                       # banc d'essai
├── icons/                      # logo (SVG) et icônes de l'extension
├── data/                       # thésaurus anglais tiré de WordNet et sa licence, modèle de langue français
├── engines/                    # Grammalecte (et son thésaurus), Harper, Bergamot (tiers, non modifiés)
└── models/                     # modèles de traduction Mozilla (gzip) et leurs empreintes
app/                            # application de bureau (Electron) : fenêtre, raccourci global, pont, MCP — voir app/README.md
tools/
├── build-thesaurus-en.mjs      # conversion de WordNet en thésaurus anglais
└── modele-fr/                  # fabrication du modèle de langue français, étape par étape (LISEZMOI.md)
tests/
├── bench/                      # banc de mesure (run.mjs), robustesse (robustesse.mjs), endurance (endurance.mjs)
├── extension/                  # l'extension dans Chromium : identifiant (id.mjs), pont de bout en bout (pont.mjs)
└── node/                       # le moteur sous Node : node tests/node/smoke.mjs
```

## Licence

Code d'Aria Plume sous licence [MIT](LICENSE). Les composants tiers gardent leur propre licence : Grammalecte sous GPL-3.0, Harper sous Apache-2.0, Bergamot et les modèles Mozilla sous MPL-2.0, WordNet sous la licence de Princeton. Comme le moteur et l'extension embarquent Grammalecte, chacun, pris comme un tout, est diffusé selon les termes de la GPL-3.0. Détails et textes complets : [moteur/LICENCES-TIERS.txt](moteur/LICENCES-TIERS.txt) ; pour l'exe, [LICENCES-TIERS.txt](LICENCES-TIERS.txt).

Aria Plume n'est ni affilié ni approuvé par les projets Grammalecte, Harper, Bergamot, Mozilla ou WordNet.
