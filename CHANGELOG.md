# Journal des versions

Un bloc par version, le plus récent en haut. Les notes complètes d'une version
sont dans `docs/releases/`.

## Non publié

### Ajouté

- Première version d'Aria Plume.
- Le moteur de correction et de traduction s'installe depuis l'Accueil : le volume est annoncé avant de commencer, chaque
  fichier est vérifié, et un téléchargement coupé reprend où il en était.
- La mise à jour intégrée de la 0.40 et de la 0.41 propose cette version et l'installe.
- Au premier lancement, les données de la 0.41 sont reprises : dictionnaire, glossaire, termes à ne pas traduire, fautes
  ignorées, fautes récurrentes et réglages. Une copie est gardée avant, et l'assistant dit ce qui n'a pas pu l'être.
- L'éditeur de correction revient, sur toute la largeur de la fenêtre : les fautes se soulignent pendant que tu écris, et une
  fiche s'ouvre sous le mot, avec l'explication, les propositions, « Ignorer » et « Ajouter au dictionnaire ». F8 va d'une
  faute à l'autre et un chiffre pose le mot ; « Tout corriger » s'annule d'un seul Ctrl+Z.
- Les synonymes d'un mot s'ouvrent dans la même fiche, par un double-clic ou Maj+F7.
- Un verbe s'y change aussi de temps, à la même personne : « je prends » devient « j'ai pris » d'un seul choix. Dans le doute
  (« la porte »), rien n'est proposé.
- La page Traduction met ton texte et sa traduction côte à côte : écrire d'un côté traduit de l'autre, et les termes de ton
  vocabulaire sont marqués. « tu » ou « vous » se choisit pour un seul texte. « Relire en français » ramène la traduction dans
  ta langue et marque ce qui a bougé.
- La page Conjugaison montre tous les temps d'un verbe sur un écran, avec négation, question, temps composés, pronominal et
  féminin. Une forme conjuguée marche aussi, et un verbe mal écrit propose ses voisins.
- Une page Vocabulaire réunit tes mots dans une seule table : dictionnaire, glossaire, termes à garder tels quels et fautes
  ignorées. Le même champ cherche et ajoute ; une liste de mots s'importe et s'exporte en fichier texte.
- Les Paramètres règlent ce que la correction signale, les répétitions, le français écrit soigné, « tu » ou « vous » et la
  variante d'anglais. Réglages et vocabulaire s'exportent dans un fichier et s'importent ; un fichier invalide ne change rien.
- Les Paramètres règlent aussi la pause avant de relire et la couleur des soulignements, et montrent tes fautes récurrentes,
  avec la règle à retenir.
- L'icône près de l'horloge dit si le moteur est prêt, à installer ou en panne, et son menu mène à la correction, à la
  traduction et à la conjugaison.
- Laissée de côté cinq minutes, l'application arrête son moteur et rend sa mémoire. Il se réveille quand la fenêtre revient au
  premier plan, et son démarrage est plus court d'un tiers.
- L'accueil propose de rattacher à cette version le raccourci du Bureau et le démarrage avec Windows de la 0.41, qui visaient
  encore l'ancienne application.
- L'application propose, une seule fois, de ranger ce que la 0.41 a laissé (environ 470 Mo) dans tes sauvegardes, puis les
  Paramètres le proposent. Une fois rangée, l'ancienne version s'y efface pour de bon et rend sa place, si tu le demandes.
- Alt+Maj+C corrige un texte sélectionné dans n'importe quel logiciel : il s'ouvre dans l'éditeur, qui dit d'où il vient, et
  « Renvoyer » (ou Ctrl+Entrée) le remplace là-bas, corrigé. Le presse-papiers est remis ensuite. Si le texte ne peut pas
  repartir, l'application le dit et te le laisse à coller. Le raccourci se change ou se coupe dans les Paramètres ; celui de
  la 0.41 est repris. Le menu de l'icône propose la même chose.
- Laissée dans son icône, l'application cherche une nouvelle version une fois par jour. Une seule case coupe la recherche.

### Retiré

- Le réglage « Proposer l'installation » : l'application s'installe toujours avant de servir.

### Modifié

- Nouveau logo, aux couleurs de la famille Aria, avec la plume sur sa bande orange : application et extension.
- La correction française repère plus de fautes d'accord, de conjugaison, d'homophones et de participes, et propose plus
  souvent le bon mot en premier.
- Elle retrouve le bon mot même quand plusieurs lettres sont fausses (« porfeuille » donne « portefeuille »), et l'accorde
  avec la phrase (« La convention a été renouvèlé » donne « renouvelée »).
- Une phrase juste après correction est moins souvent soulignée à nouveau : « Celles que tu m'as prêtées » et « Chacun a
  son avis » ne le sont plus.
- Elle s'appuie aussi sur un petit modèle de langue, qui lit toute la phrase et choisit le mot qui y va : « désolé pour la
  gène » donne « la gêne », plus « le gène ». Il arrive avec le moteur et tourne sur ton PC : aucun texte n'en sort.
- Elle relit mieux les espaces, les majuscules et la ponctuation, et laisse tranquilles les messages écrits sans majuscules.
- Elle retrouve les mots collés (« Avezvous » devient « Avez-vous ») et le trait d'union oublié (« Coupe la en deux »
  devient « Coupe-la en deux »).

### Corrigé

- Conjugueur : « suis » donne d'abord le verbe être, « vis » vivre et « faut » falloir. L'auxiliaire annoncé pour « se lever »
  est bien « être ».
- Extension : dans les éditeurs qui tiennent leur propre texte, comme ceux de certaines messageries, le mot corrigé, traduit
  ou remplacé par un synonyme est bien pris en compte. Il changeait à l'écran, mais l'éditeur gardait l'ancien.
- Extension : dans ces mêmes éditeurs, ce qui est tapé ou corrigé est toujours relu, et les soulignements disparaissent quand
  la page vide le champ, après un envoi par exemple.
- Extension : quand les lignes sont serrées, le clic droit ouvre les propositions du mot cliqué, plus celles du mot du
  dessus.
- Extension : une phrase coupée par des retours à la ligne dans le code de la page n'est plus corrigée comme deux phrases.
