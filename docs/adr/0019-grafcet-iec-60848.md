# ADR 0019 — Bibliothèque GRAFCET (IEC 60848) et export vers les automates

Date : 27 novembre 2026. Statut : implémenté (bibliothèque, règles, scénario studio) ; export PLCopen XML non implémenté, voir la recommandation.

Demande du propriétaire : un GRAFCET « fin et propre, qui respecte la norme », et une recommandation argumentée sur un export vers les automates (CODESYS…).

## Référence

IEC 60848:2013, édition 3 (NF EN 60848, octobre 2013) : _langage de spécification GRAFCET pour diagrammes fonctionnels en séquence_. La norme est payante ; les symboles ont été vérifiés contre des supports pédagogiques publics qui la citent. Aucun code, SVG ou image d’un autre éditeur n’est repris : les symboles sont tracés par le renderer commun depuis les bornes du nœud.

GRAFCET est un langage de **spécification**. SFC (IEC 61131-3) est un langage de **programmation**. La différence conditionne toute la partie export.

## Décision : périmètre de la bibliothèque `grafcet`

Une seule entrée de palette par objet ; les variantes passent par « Type de l’élément » (`family`, `variantGroup`), comme pour BPMN. Contours neutres, angles vifs (`appearance.cornerRadius = 0`), aucune couleur de convention : la norme ne donne aucun sens à la couleur.

| Entrée de palette               | Variantes (« Type de l’élément »)                                                                                        | Symbole                                                                                                                                                      |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Étape                           | étape, étape initiale, macro-étape, étape d’entrée E, étape de sortie S, étape encapsulante, étape encapsulante initiale | carré ; double carré ; bords haut et bas doublés ; coins coupés par une diagonale ; double carré à coins coupés                                              |
| Transition                      | transition, transition source, transition puits                                                                          | trait épais en travers de la liaison ; numéro `(n)` à gauche, réceptivité à droite                                                                           |
| Action continue                 | action conditionnelle, mémorisée à l’activation, mémorisée à la désactivation, sur événement, ordre de forçage           | rectangle ; trait vertical et condition au-dessus ; flèche montante en haut ; flèche descendante en bas ; trait marqué et événement au-dessus ; double cadre |
| Divergence / convergence en OU  | divergence / convergence en ET                                                                                           | trait simple ; double trait                                                                                                                                  |
| Renvoi vers une étape           | renvoi depuis une transition                                                                                             | flèche orientée, nommée par l’étape                                                                                                                          |
| Grafcet partiel (encapsulation) | expansion de macro-étape                                                                                                 | cadre ; nom (G1, M2) en bas à gauche, étape encapsulante en haut                                                                                             |
| Commentaire                     | —                                                                                                                        | texte entre guillemets                                                                                                                                       |

- **Étapes.** Le libellé est le nom de l’étape (son numéro). Une nouvelle étape prend le premier numéro libre ; macro-étape `M`, entrée `E`, sortie `S`. Les étapes marquées « active à l’activation de l’étape encapsulante » portent l’astérisque à gauche. L’édition 2013 ne donne plus de symbole propre aux étapes d’entrée et de sortie : elles sont dessinées comme des étapes et reconnues par leur type et leur préfixe.
- **Transitions et réceptivités.** La réceptivité est le libellé, saisi en texte libre : fronts `↑a` / `↓a`, complément `¬a`, ET `·`, OU `+`, temporisation `2s/X5` ou `t1/X3/t2`, variables d’étape `X5`. Le numéro de transition est une propriété, numérotée automatiquement. _Simplification justifiée :_ pas d’analyseur d’expression complet ; la norme ne fixe pas de grammaire textuelle unique et les sites utilisent des conventions locales. Les références `Xn` sont tout de même contrôlées.
- **Actions.** Une action est une occurrence reliée à son étape par un trait sans flèche. Plusieurs actions d’une étape se juxtaposent à droite. La condition (`grafcet:condition`) et l’événement (`grafcet:event`) sont des propriétés affichées au-dessus de la case. Une action mémorisée s’écrit en affectation (`Cpt := Cpt + 1`).
- **Liaisons.** Orientées de haut en bas sans flèche ; une liaison qui remonte reçoit automatiquement sa flèche. _Simplification :_ la flèche est posée au bout de la liaison et non au milieu du segment montant ; le sens d’évolution reste lisible.
- **Divergences / convergences.** Ce sont des formes à part entière (`kind: "bar"`). Le cœur gagne un contour `midline` : les liaisons rejoignent le trait central au lieu du bord du nœud, ce qui évite un vide visible tout en respectant la hauteur minimale de 24 px du document v1.
- **Sauts, reprises, renvois.** Un saut ou une reprise d’étapes est une divergence en OU avec une liaison orientée (flèche automatique pour la reprise). Les renvois remplacent une liaison trop longue.
- **Forçage et encapsulation — inclus.** L’ordre de forçage s’écrit `G2{8}`, `G2{*}`, `G2{}` ou `G2{INIT}` dans un double cadre. Le grafcet partiel est un conteneur ; il porte l’étape encapsulante. Les expansions de macro-étapes utilisent le même cadre. _Non inclus :_ l’animation de situation (jetons) et la simulation, qui relèvent d’un outil d’exécution, pas d’un éditeur de spécification.

## Règles sémantiques

`grafcetIssues` est la règle `validateSemantics` de la bibliothèque. Comme les autres règles du package, elle **refuse le changement** qui introduit un défaut :

- alternance étape / transition (pas de liaison étape → étape ni transition → transition) ;
- une divergence ou convergence relie des étapes d’un côté et des transitions de l’autre ; plusieurs étapes vers une transition imposent le double trait (ET), plusieurs transitions vers une étape le trait simple (OU) ;
- une action est rattachée à une seule étape ; un renvoi suit une transition ou précède une étape ; un commentaire n’a pas de liaison ; une transition source n’a pas d’amont, une transition puits pas d’aval ;
- noms d’étape, numéros de transition et noms de grafcets partiels uniques.

`grafcetDiagnostics` donne des **conseils non bloquants**, car un grafcet en construction est souvent incomplet : aucune étape initiale, étape sans numéro, réceptivité vide (écrire `1`), transition sans amont/aval, action orpheline, renvoi vers une étape absente, `Xn` inconnu, ordre de forçage mal formé ou visant un grafcet partiel absent, encapsulation sans étape marquée `*`, expansion sans exactement une entrée et une sortie. Le host choisit comment les présenter.

## Évolutions du cœur (additives)

- `ShapeDefinition.initialContent(document, registry)` : libellé et propriétés d’une nouvelle occurrence quand l’appelant n’en donne pas (numérotation). Sans effet pour les packs existants.
- `ShapeDefinition.visual.captions` (`VisualCaption`) : propriétés d’occurrence affichées à gauche, à droite, au-dessus ou au-dessous de la forme (numéro de transition, condition, astérisque). Texte React, jamais du HTML.
- Nouveaux `visual.frame` GRAFCET et `kind: "bar"` avec le contour de routage `midline`.

Le document v1, les IDs, les transactions et les autorisations du host sont inchangés ; aucune migration. Le minimum de redimensionnement en hauteur devient `min(40, hauteur par défaut)` pour ne pas agrandir une barre de 24 px au premier geste.

## Export vers les automates : PLCopen XML (TC6) et CODESYS

### Ce qu’il faudrait produire

PLCopen XML TC6 (v2.01) décrit un POU en SFC : `step`, `transition` (condition en ST en ligne ou référence), `selectionDivergence/Convergence`, `simultaneousDivergence/Convergence`, `jumpStep`, `macroStep`, `actionBlock` avec qualificatifs IEC 61131-3 (N, R, S, P, P0, P1, L, D, SD, DS, SL). Chaque objet graphique exige une position, des points de connexion et des identifiants locaux reliés (`connectionPointIn/refLocalId`). CODESYS importe ce format ; la fidélité dépend de sa version et de ses options.

### Pertes de sens GRAFCET → SFC

| GRAFCET (IEC 60848)                                     | SFC (IEC 61131-3)                           | Perte                                                              |
| ------------------------------------------------------- | ------------------------------------------- | ------------------------------------------------------------------ |
| Plusieurs étapes initiales, plusieurs grafcets connexes | une seule étape initiale par réseau         | découper en plusieurs POU et les coordonner à la main              |
| Réceptivité textuelle libre, fronts `↑a`, `¬`, `·`, `+` | expression ST typée sur variables déclarées | analyseur, table de variables et blocs `R_TRIG`/`F_TRIG` à générer |
| Temporisation `2s/X5`                                   | `Step5.T >= T#2s`                           | traduction possible, au prix d’un analyseur                        |
| Action continue                                         | qualificatif N                              | aucune                                                             |
| Action conditionnelle                                   | aucun qualificatif                          | code `IF … THEN` à générer dans une action                         |
| Mémorisée à l’activation / désactivation                | P1 / P0 (ou S/R)                            | partielle selon la cible                                           |
| Action sur événement, affectation `:=`                  | aucun équivalent direct                     | code à générer                                                     |
| Forçage `G2{8}` et encapsulation                        | aucun équivalent                            | perte totale ou code propriétaire                                  |
| Transitions source et puits                             | aucun équivalent                            | perte                                                              |
| Macro-étape                                             | `macroStep` PLCopen                         | import CODESYS à vérifier                                          |
| Mise en page libre, renvois                             | positions PLCopen ; sauts SFC               | approximation                                                      |

### Effort chiffré

- **Export minimal** (une séquence par POU, étapes, transitions avec condition recopiée telle quelle, divergences, sauts, actions N et P1/P0 par nom) : 4 à 6 jours avec projection, tests et rapport de pertes. Le fichier n’est **pas compilable** sans déclaration de variables. La recette dans CODESYS (application Windows) n’est pas possible sur ce poste et la CI est coupée.
- **Export fidèle** (analyseur de réceptivités, table de variables typées, fronts et temporisations, actions conditionnelles et événementielles générées, découpage multi-POU, rapport de pertes) : 4 à 6 semaines, plus une recette par cible (CODESYS, plateformes dérivées).

### Utilité réelle

Le GRAFCET sert à **spécifier** et à se mettre d’accord (bureau d’études, automaticien, client, formation). Le programme automate est écrit par l’automaticien, dans son atelier et avec ses conventions. Un SFC généré depuis une spécification sans variables typées doit être repris presque entièrement : le gain réel est faible, et un fichier « importable » mais faux crée un risque. Aucun parcours Scalengi actuel ne demande de pousser un programme vers un automate.

### Recommandation

**Ne pas implémenter l’export PLCopen XML maintenant.** Garder le JSON natif (sans perte) et les exports image SVG/PNG. Le coût de l’export utile (4 à 6 semaines) dépasse largement sa valeur actuelle ; l’export minimal produit un fichier que l’automaticien devra reprendre, sans recette possible ici.

À réévaluer si un client ou un parcours Scalengi demande explicitement ce passage. L’ordre serait alors : (1) une table de variables typées dans le pack, (2) un analyseur de réceptivités et ses diagnostics, (3) un codec PLCopen `carries`/projection sur le modèle de BPMN, (4) une recette dans la version CODESYS du client. Une étape intermédiaire plus utile et moins chère serait un export tabulaire de la spécification (étapes, actions, transitions, réceptivités) pour le cahier des charges.

## Vérifications

Tests unitaires `tests/grafcet.test.mjs` : palette et variantes, numérotation, refus des liaisons non conformes, divergences, unicité, conseils, encapsulation et expansion, flèches montantes, round-trip JSON. Test navigateur `tests/e2e/grafcet.spec.ts` sur `?scenario=grafcet` (poste de perçage : divergence/convergence en ET, sélection en OU, reprise, macro-étape et expansion, grafcet de sécurité forçant G1) : symboles, positions des légendes, palette, changement de type, refus d’un nom dupliqué, export SVG. Captures `docs/research/grafcet-{desktop,mobile}.png`.
