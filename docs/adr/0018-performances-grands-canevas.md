# ADR 0018 — Réduire le coût des grands canevas

Date : 25 novembre 2026. Statut : implémenté, évaluation locale reproductible avec `pnpm benchmark:canvas`.

## Décision

Le document v1, les IDs d’occurrence, les transactions et la frontière avec le host restent inchangés. Les optimisations sont dans le cœur et l’adaptateur partagé, jamais seulement dans le studio. Aucune dépendance ajoutée, aucun code d’un autre modeleur repris.

L’adaptateur construit des index éphémères par version du tableau de nœuds : accès par ID, éléments attachés par hôte, partitions et profondeur des conteneurs. Le parcours des descendants construit une table d’adjacence puis visite chaque descendant une fois, sans rescanner tous les nœuds pour chaque parent.

`edgeVisual(document, edge, registry, nodesById?)` et le callback `ShapeDefinition.edgeVisual` acceptent un quatrième argument facultatif `ReadonlyMap<string, DiagramNode>`. Le moteur BPMN réutilise cet index pour ses ancêtres et les types sémantiques. Les appels et callbacks à trois arguments restent compatibles. Cet index est un accélérateur local construit depuis le document exact ; aucune sérialisation, migration ou modification du protocole Rust n’est nécessaire.

Les marqueurs SVG sont partagés par côté, symbole et couleur, puis référencés par ID de lien. Les styles explicites et les thèmes sont conservés. Le rendu des liens reçoit un contexte de brouillon stable, distinct du document courant. Un abonnement retourne le brouillon du lien concerné ; le déplacement d’un coude ne doit pas repeindre tous les liens. Le calcul de couleur de la mini-carte garde une identité stable pour conserver sa mémorisation.

Au-delà de 250 nœuds, les documents dont chaque lien reste dans le rectangle de ses deux formes utilisent le rendu visible de React Flow. Un coude dans ce rectangle est accepté ; un détour hors du rectangle, une courbe ou une boucle garde le rendu complet. Les dimensions et ports sont déclarés depuis la géométrie canonique pour rendre les extrémités et requêtes de caméra disponibles avant tout montage DOM. Les petits diagrammes gardent leur comportement de montage précédent.

La sélection du rendu visible de React Flow se base sur le rectangle qui englobe les deux formes d’un lien. Un tracé dont tous les coudes restent dans ce rectangle n’est visible que si ce rectangle l’est : il est donc dessiné exactement quand il le faut. Un détour hors du rectangle, une courbe ou une boucle peut traverser l’écran alors que ses deux formes sont hors champ ; un seul de ces liens garde le rendu complet pour tout le document. Sur les 22 modèles de référence MIWG importés, 9 liens sur 459 sortent de leur rectangle et 15 fichiers sur 22 bénéficient du rendu visible, contre 0 avec la règle « aucun coude ». Une prochaine optimisation pourra dessiner à part ces quelques détours pour ne plus pénaliser tout le document.

Les exports SVG/PNG montent temporairement le document entier, attendent le rendu et les mesures, puis restaurent le rendu partiel, même en cas d’erreur de capture. Les captures concurrentes sont comptées par canevas. La limite d’image existante est vérifiée avant de monter le document entier.

## Vérification et limites

Tests unitaires du parcours de 10 000 descendants et de l’équivalence des symboles BPMN avec/sans index. Tests navigateur : document de 10 000 formes, déplacement puis navigation vers un élément jamais monté ; export complet de 300 formes dont une partie hors champ et retour au rendu partiel. Les parcours existants restent vérifiés, notamment droits, présence, conteneurs, séparateurs, thèmes et caméra.

Le scénario `?scenario=performance&nodes=10000` génère des données synthétiques isolées, sans stockage. Le script `scripts/benchmark-canvas.mjs` mesure une version de production. Les résultats restent propres au matériel, au navigateur, au cadrage et à la densité du graphe testés. Les limites de sécurité de 10 000 formes, 30 000 liens et 5 Mo ne sont pas augmentées.

Le profil CPU a révélé un autre parcours quadratique dans `RemotePresence` : à chaque déplacement du viewport, chaque lien recherchait ses deux extrémités dans le tableau complet, même sans collaborateur. Le composant inactif ne monte plus la couche abonnée au viewport. Quand elle est active, les index de nœuds/liens et les listes d’indicateurs sont mémorisés ; seules les sélections et les verrous réellement présents produisent des étiquettes. Les aperçus temporaires et la validation de leurs messages restent inchangés.

Le JSON natif garde sa présentation indentée tant qu’elle tient dans la limite de 5 Mo. Si seule l’indentation dépasse ce budget, l’export utilise le même JSON sans espaces superflus. Si le contenu compact dépasse encore la limite, l’export est refusé. L’import conserve exactement sa limite en octets et ses validations ; le round-trip de 10 000 formes et 29 997 liens est testé, ainsi que les refus de taille. Aucun plafond de sécurité n’est relevé.
