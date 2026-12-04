# Scalengi Atelier — langage graphique v1

31 octobre 2026. Demandé par le propriétaire : une identité Scalengi personnelle, plus douce et facile à lire, partagée par les bibliothèques actuelles et futures. Ce document définit les règles de réutilisation ; les valeurs exécutables ont une seule source dans `packages/core/src/appearance.ts`.

## Intention

Un dessin lisible, calme, avec une hiérarchie nette. Les éléments appartiennent à la même application sans effacer leurs silhouettes métier. Les éléments ont un fond blanc et un contour neutre par défaut. Les couleurs automatiques sont réservées aux conventions de notation documentées, comme les domaines ArchiMate ; le texte et les contours restent contrastés. L’accent d’interface suit les préférences de Scalengi, indépendamment de la couleur métier de l’objet. Le logo, la navigation et les proportions du shell restent ceux de Scalengi.

Miro sert de référence de facilité d’usage : sélection directe, styles accessibles et ajout rapide. Aucun composant, code, marque, SVG ou asset Miro n’est repris. La [documentation des formes Miro](https://help.miro.com/hc/en-us/articles/360017730713-Shapes) décrit ces principes, pas une charte à reproduire.

## Palette commune

| Clé publique | Nom affiché | Surface | Contour | Texte |
| --- | --- | --- | --- | --- |
| slate | Neutre | #ffffff | #000000 | #404040 |
| indigo | Iris | #f3f5ff | #6e7daf | #34426d |
| mint | Sauge | #eef8f3 | #5b8875 | #315b4b |
| amber | Sable | #fff7e9 | #a8834e | #71562e |
| rose | Terre rose | #fff2ef | #a87265 | #774d44 |
| violet | Lavande | #f7f2fc | #9577ad | #604773 |

Les couples surface/texte atteignent au moins 4,5:1 ; les contours au moins 3:1 sur leur surface. Ces rapports sont testés. Les choix manuels de couleur restent libres et ne sont pas une garantie d’accessibilité.

Les couleurs ne portent jamais seules une différence sémantique : silhouette, libellé, type, symbole et trait complètent le sens. BPMN conserve cercles, doubles contours et fin plus épaisse ; ArchiMate conserve les domaines et ses symboles. Les palettes colorées servent à un choix explicite de l’utilisateur, sans modifier le type de l’occurrence. Elles ne colorent pas automatiquement les familles BPMN, essentielles, organisation, capacités, SIPOC ou C4.

Évolution du lot UX/UI V1 (11 novembre 2026) : les contours neutres deviennent noirs en clair et dans les exports, y compris les éléments externes. En sombre, ils suivent la couleur de texte contrastée. Les choix enregistrés et conventions de notation restent prioritaires. Le renderer masque son badge React Flow via son API publique ; les notices de dépendances restent distribuées.

## Thème sombre

Le host active le thème avec `data-theme="dark"` ou la classe `dark` sur un ancêtre du point de montage, et fournit ses variables HSL publiques (`--card`, `--foreground`, `--border`). Sur le canevas et dans la palette, les couleurs neutres par défaut (fond, contour, texte) et la mini-carte suivent alors ces variables. Ce rendu n’existe que dans la feuille de styles : `resolveShapeAppearance`, les documents et le JSON gardent les valeurs de la palette claire.

Restent inchangées : les notations `colorPolicy = "notation"`, les couleurs enregistrées sur une occurrence (y compris un choix explicite de la palette Neutre) et les exports image, toujours dessinés sur fond blanc. Un texte non choisi reste sombre sur un fond choisi par l’utilisateur.

## Formes et texte

- Contour de base 1,5 px, fin BPMN 3,5 px ; les valeurs explicites des documents restent prioritaires.
- Arrondi courant 10 px, tâches BPMN 12 px, structures ArchiMate 4 px ; les géométries normatives et angles porteurs de sens restent distincts.
- Texte courant 12,5 px, graisse 550, interligne 1,4, espacement légèrement resserré. La police provient de l’application, sans téléchargement de police.
- Informations secondaires C4 plus petites et en retrait ; en-têtes SIPOC proportionnés à la hauteur réelle du bloc.
- Les libellés externes des événements/passerelles ont une largeur de lecture distincte du symbole, pour éviter les mots cassés dans un cercle de 48 px.
- Ombre très discrète ; aucune translation ou mise à l’échelle au survol qui déplacerait les ports.

## Interaction et personnalisation

Un contour de sélection visible suit la silhouette : trait de 8 px à 90 % d’opacité, d’épaisseur constante à l’écran pendant le zoom. Sa couleur suit le token public `--modeling-accent`, puis le thème du host. L’aperçu autonome utilise un accent orange par défaut. Le contour reste une couche d’interaction exclue des exports. Le survol renforce légèrement l’ombre. Les boutons d’ajout rapide restent autour de l’objet, avec cibles tactiles élargies. Le double-clic édite le texte ; un indice explicite est disponible au survol. La préférence de mouvement réduit supprime les transitions décoratives. Les contrôles restent refusés en lecture seule ou sous verrou ; les autorisations du host gardent l’autorité.

Dans Style, les six palettes appliquent en une commande surface/contour/texte. Les réglages manuels restent disponibles. La palette est réutilisable dans un inspecteur host via `DiagramColorPresets`. L’export conserve les couleurs et géométries mais exclut les halos de sélection et les contrôles interactifs.

## Ajout rapide — 29 novembre 2026

Amélioration approuvée par le propriétaire : les flèches d’ajout rapide sont
réservées aux objets sélectionnés et modifiables. À la souris, une seule flèche
apparaît du côté approché ; le survol du bouton n’ouvre aucun choix. Le clic ouvre
les choix courts ; le bouton de bibliothèque donne accès à la liste complète.
Désélection, déplacement ou édition du libellé ferment les contrôles et
réinitialisent leur état. Sur écran tactile, les boutons restent
disponibles après sélection ; le clavier permet de les atteindre par Tab et
d’ouvrir les choix par Entrée. Le tracé des relations depuis le contour conserve
son fonctionnement sans sélection préalable.
Sur téléphone (650 px et moins), le panneau de propriétés occupe les 38 %
inférieurs du canevas pour laisser la forme sélectionnée et ses flèches
accessibles ; son contenu reste défilable. La disposition bureau est conservée.

## Ajouter une bibliothèque

```ts
import type { DiagramLibrary } from '@scalengi/modeling/core';

const library: DiagramLibrary = {
  id: 'my-library', title: 'Ma bibliothèque', version: '0.1.0',
  shapes: [{
    id: 'my-library:element', title: 'Élément', category: 'Ma bibliothèque',
    kind: 'custom', semanticType: 'my-library:Element',
    color: '#64748b', defaultSize: { width: 180, height: 96 },
    visual: { frame: 'compartment', fill: '#ffffff' },
    appearance: { cornerRadius: 10 },
  }],
};
```

Choisir une silhouette ; le renderer commun fournit le fond blanc, les contours neutres, la typographie, la sélection, le survol, la palette et l’export. Pour une convention de notation documentée utilisant la couleur, déclarer explicitement `appearance: { colorPolicy: 'notation', tone: 'indigo' }`. Une simple couleur ou un ton décoratif dans la définition ne colore plus l’élément par défaut. Un symbole de notation reste un symbole métier, jamais un logo substitué à la forme. Une convention incompatible avec l’arrondi courant peut déclarer `appearance.cornerRadius` explicitement. Aucun import React Flow ou composant spécifique dans l’hôte.

`resolveShapeAppearance(shape, node.style)` applique les valeurs neutres communes, les couleurs d’une notation explicitement déclarée, puis les choix manuels de l’occurrence. Les périmètres transparents restent transparents. Les réglages du document restent prioritaires. Ces valeurs ne sont pas recopiées dans le JSON quand elles sont seulement des défauts de présentation.

## Réutiliser dans un autre package Scalengi

`scalengiPalette`, `scalengiDesignTokens`, `ShapeAppearance` et `ScalengiTone` sont des données/types publics de `/core`, sans React, DOM, stockage ni réseau. Un autre composant peut consommer palette et métriques sans importer l’éditeur. `DiagramColorPresets` est un composant React contrôlé : `value`, `onChange`, `disabled`. Les futurs packages reprennent ces données et règles ; aucun changement automatique d’Inventory ou Views n’est annoncé dans ce lot.

Les points CSS publics de personnalisation sont `--modeling-font-family`, `--modeling-shadow`, `--modeling-accent` `--modeling-label-surface` et `--modeling-caption-ink`. Utiliser un token ou les API publiques ; ne pas styler les classes internes du package depuis Scalengi.

Toute évolution de cette identité doit mettre à jour cette fiche, les tokens et les captures des bibliothèques concernées. La documentation doit distinguer identité commune et règles de notation.

Évolution alpha.17 : liens et marqueurs noirs par défaut en clair et export, contrastés selon le thème sombre ; un stroke explicite conserve sa priorité. Les surfaces de menus utilisent une présence courte (240 ms à l’ouverture, 160 ms à la fermeture) et une transition de dimensions. Mouvement réduit : changements immédiats. Les listes d’ajout rapide passent devant les objets voisins et captent leur propre défilement sans zoom du canvas.

Alpha.18 corrige le mouvement réellement visible : la barre utilise la surface peinte elle-même, avec dimensions interpolées et fondu bref du contenu. Courbe progressive sur 300 ms, sortie sur 200 ms ; interruptions reprises sans revenir à la taille de départ. Les contrôles sont immédiatement inert pendant la fermeture. Animation native, mouvement réduit immédiat ; aucune modification du canvas ou du document pendant ces transitions.

Alpha.19 : un choix explicite de l’application (data-motion full/reduced) prime sur la préférence du système ; sans choix hôte, le mouvement réduit système reste respecté. Cette séparation évite de désactiver les animations demandées par un utilisateur dont le Mac réduit les mouvements globalement.

Alpha.20 : inspecteur Style resserré, pastilles/couleurs carrées de 28 px, métriques et commandes réunies sur les mêmes lignes. Les libellés accessibles, focus, valeurs manuelles et lecture seule restent actifs. La présentation compacte est portée par le package ; le host ne surcharge pas les styles privés.

## Propriétés BPMN — 29 novembre 2026

La famille de l’objet sélectionné apparaît comme indication. Aucun sélecteur
Activité/Événement/Passerelle/Pool/Couloir n’est ajouté au produit. Types et modes
de répétition utilisent des boutons illustrés par les glyphes natifs, accompagnés
d’infobulles et du nom sélectionné au-dessus. Tous les types sont directement
accessibles dans une grille compacte de symboles, sans section supplémentaire. Documentation et options avancées sont repliées ; un
indicateur signale les valeurs présentes. Les paramètres de répétition et de
déclencheur sont contextuels. L’orientation d’une pool se choisit par deux boutons,
les couloirs héritant de ce choix. Voir ADR 0023 pour la conservation des données.

Les petits aperçus d’événements des propriétés réservent l’espace au symbole :
cercles de 26 px, trait 1 px ou 1,8 px pour une fin, symbole de 13 px. Début,
intermédiaire à double cercle et fin gardent leurs distinctions BPMN. Les noms,
explications et états suivent la langue de l’éditeur (`fr`, `en`, `es`), sans
modifier les libellés ni les valeurs sémantiques des documents.
