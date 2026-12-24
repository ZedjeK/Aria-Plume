// Banc « bac-13-accords » (français) : bac à sable de la campagne 13, famille accords (24/12/2026).
// Phrases écrites pour les causes repérées dans le moteur, sans reprendre les séries de travail. Le type
// nomme la cause ; « …-neuf » : phrases écrites après la règle, sans la retoucher (le vrai chiffre).
const faute = (type, textes) => textes.map((text) => ({ lang: "fr", genre: "faute", type, text }));
const juste = (type, textes) => textes.map((text) => ({ lang: "fr", genre: "juste", type, text }));

export const textes = [
    // Voisin fautif : un adjectif ou un participe mal accordé, dans le groupe sujet ou dans l'incise, cachait le sujet.
    ...faute("voisin-fautif", [
        "Les factures {{impayé=>impayées|pp}} du mois dernier {{bloque=>bloquent|acc}} la commande.",
        "Ces rideaux épais et {{sombre=>sombres|acc}} {{assombrissait=>assombrissaient|acc}} toute la chambre.",
        "Les volontaires, {{fatigué=>fatigués|pp}} par la marche, {{reprenait=>reprenaient|acc}} leur souffle à l'ombre.",
        "Nos chèvres, {{échappé=>échappées|pp}} de l'enclos depuis l'aube, {{broutait=>broutaient|acc}} les rosiers du maire.",
        "Je crois que des outils aussi {{lourd=>lourds|acc}} {{finira=>finiront|acc}} par abîmer le plancher.",
        "Les messages {{envoyé=>envoyés|pp}} depuis la tablette n'{{arrive=>arrivent|acc}} jamais à destination.",
        "Mes voisines, {{ravi=>ravies|acc}} de la nouvelle, {{chantait=>chantaient|acc}} dans l'escalier.",
        "Les routes {{étroite=>étroites|acc}} et {{sinueux=>sinueuses|acc}} du massif {{ralentissait=>ralentissaient|acc}} les secours.",
        "Les tasses, une fois {{lavé=>lavées|pp}}, {{retrouvera=>retrouveront|acc}} leur place sur l'étagère.",
        "Tous les arbres {{planté=>plantés|pp}} le long du canal {{perdra=>perdront|acc}} leurs feuilles avant novembre.",
        "Les enquêteurs, surpris et {{méfiant=>méfiants|acc}}, {{relisait=>relisaient|acc}} chaque témoignage.",
        "Ses deux tantes, {{assis=>assises|pp}} au premier rang, {{applaudissait=>applaudissaient|acc}} à tout rompre.",
        "Les colis {{livré=>livrés|pp}} en point relais {{devra=>devront|acc}} être retirés sous dix jours.",
        "Les fenêtres {{exposé=>exposées|pp}} au nord {{laissait=>laissaient|acc}} passer un filet d'air glacé.",
    ]),
    ...juste("voisin-fautif", [
        "Les factures impayées du mois dernier bloquent la commande.",
        "Les enfants, le visage barbouillé de confiture, riaient aux éclats.",
        "Le directeur des ressources humaines, fatigué par la réunion, reprenait son souffle.",
        "Les photos que le journaliste, pressé par le temps, envoyait à la rédaction étaient floues.",
        "La sœur de mes voisins, ravie de la nouvelle, chantait dans l'escalier.",
        "Les tasses une fois lavées, Paul range la cuisine.",
        "Les bras chargés de paquets, ma tante avançait à petits pas.",
        "Les yeux fermés, elle écoutait la pluie.",
        "Les travaux terminés, l'entreprise quitte le chantier demain.",
        "Le prix des chambres, petit déjeuner compris, dépasse notre budget.",
        "Les cheveux courts lui donnent un air sévère.",
        "Parmi les candidats retenus, un seul parle portugais.",
        "Les premiers jours passés, chacun retrouva ses habitudes.",
        "Les mains croisées derrière le dos, le surveillant arpentait la cour.",
    ]),
    ...faute("voisin-fautif-neuf", [
        "Les nageuses, {{épuisé=>épuisées|pp}} mais heureuses, {{saluait=>saluaient|acc}} la foule depuis le ponton.",
        "Les stylos {{rangé=>rangés|pp}} dans ce tiroir {{appartient=>appartiennent|acc}} à la comptable.",
        "Quand les élèves {{absent=>absents|acc}} la veille {{demandera=>demanderont|acc}} le cours, donnez-leur cette copie.",
        "Ces chemises {{ample=>amples|acc}} et {{léger=>légères|acc}} {{conviendra=>conviendront|acc}} très bien pour la croisière.",
        "Mes neveux, {{déçu=>déçus|pp}} du résultat, {{boudait=>boudaient|acc}} au fond du car.",
        "Des plats trop {{salé=>salés|acc}} {{nuit=>nuisent|acc}} à la santé des personnes fragiles.",
        "Les câbles {{abîmé=>abîmés|pp}} par les rongeurs {{provoquait=>provoquaient|acc}} des coupures à répétition.",
        "Les ouvrières, {{réuni=>réunies|pp}} devant la grille, {{réclamait=>réclamaient|acc}} leur prime.",
        "Plusieurs dossiers {{incomplet=>incomplets|acc}} ou {{illisible=>illisibles|acc}} {{retarde=>retardent|acc}} le traitement des demandes.",
        "Les oliviers {{centenaire=>centenaires|acc}} de la propriété {{souffrira=>souffriront|acc}} du gel.",
        "Les vitres, à peine {{nettoyé=>nettoyées|pp}}, {{retrouvait=>retrouvaient|acc}} leurs traces de doigts.",
        "Nos pommes {{cueilli=>cueillies|pp}} à la main {{garde=>gardent|acc}} leur parfum tout l'hiver.",
    ]),
    ...juste("voisin-fautif-neuf", [
        "Les nageuses, épuisées mais heureuses, saluaient la foule depuis le ponton.",
        "Les volets clos, la maison semblait abandonnée.",
        "La liste des élèves absents la veille circule dans la classe.",
        "Les plus fatigués, assis sur un banc, attendaient le car.",
        "Une fois les cartons vidés, Rachid plie les emballages.",
        "Les épaules rentrées, le regard fuyant, il répondait à peine.",
        "Le toit des vieilles granges, rongé par la mousse, menace de s'effondrer.",
        "Chaque matin, les volets à peine ouverts, le chat réclame sa pâtée.",
        "Ceux que ces bruits sourds et répétés dérangent peuvent changer de chambre.",
        "Les pieds trempés et gelé jusqu'aux os, Bastien pousse enfin la porte.",
        "Le vendeur de voitures anciennes, réputé dans la région, prend sa retraite.",
        "Les comptes arrêtés au 31 décembre, l'associé demande sa part.",
    ]),
];
