# ADR 0020 — UML 2.5.1 : diagramme de classes et échange XMI

Date : 27 novembre 2026. Statut : première version intégrée ; périmètre limité au diagramme de classes.

## Contexte

Le propriétaire veut une bibliothèque UML qui respecte la norme OMG et s’échange au format standard. Les références sont :

- **UML 2.5.1**, OMG formal/17-12-05 : classificateurs (clause 9), classes et interfaces (11.4, 10.4), types de données et énumérations (10.2, 10.3), associations (11.5), généralisation (9.9), dépendances et réalisations (7.8), commentaires (7.2), paquetages (12.2), notation des multiplicités (7.5.4), des propriétés (9.5.4) et des opérations (9.6.4).
- **XMI 2.5.1**, OMG formal/15-06-07 : sérialisation XML des modèles MOF et éléments `xmi:Extension`.
- **UML DI** (annexe B d’UML 2.5.1), construit sur **Diagram Definition 1.1** (DC et DI) : `UMLClassDiagram`, `UMLClassifierShape`, `UMLShape`, `UMLEdge`, `dc:Bounds` et `dc:Point`. Les noms de classes et d’attributs ont été vérifiés sur les fichiers normatifs `UMLDI.xmi` et `DC.xmi` publiés par l’OMG.

Espaces de noms écrits à l’export : `http://www.omg.org/spec/XMI/20131001`, `http://www.omg.org/spec/UML/20161101`, `http://www.omg.org/spec/UML/20161101/UMLDI`, `http://www.omg.org/spec/DD/20131001/DC` et `.../DI`. Les types primitifs sont référencés dans `http://www.omg.org/spec/UML/20161101/PrimitiveTypes.xmi`.

Aucun code d’un autre éditeur n’est repris : la bibliothèque, le parseur de notation et le codec sont réimplémentés d’après ces spécifications.

## Décision

### Périmètre de la première version : diagramme de classes

`umlLibrary` (`@scalengi/modeling-libraries`) propose :

| Forme | Métaclasse | Palette | Compartiments |
| --- | --- | --- | --- |
| Classe | `uml:Class` | oui | nom (italique si abstraite), attributs, opérations |
| Interface | `uml:Interface` | oui | «interface», attributs, opérations |
| Énumération | `uml:Enumeration` | oui | «enumeration», littéraux, opérations |
| Type de données | `uml:DataType` | variante | «dataType», attributs, opérations |
| Type primitif | `uml:PrimitiveType` | variante | «primitive» |
| Paquetage | `uml:Package` | oui | conteneur, nom dans l’onglet |
| Commentaire | `uml:Comment` | oui | coin replié, texte du corps |

Les cinq classificateurs forment la famille `classifier` (groupe « Classificateurs ») : une entrée de palette par concept, et passage d’une variante à l’autre dans « Type de l’élément », comme pour BPMN. L’occurrence conserve son identifiant, ses liens et ses propriétés.

Relations, choisies dans « Relation UML » :

| Relation | Trait | Extrémités |
| --- | --- | --- |
| Association | plein | flèche ouverte seulement si une seule extrémité est navigable (notation `oneWay`, défaut d’UML DI) |
| Agrégation | plein | losange vide côté source (le tout) |
| Composition | plein | losange plein côté source (le tout) |
| Généralisation | plein | triangle vide côté cible (le général) |
| Réalisation | tirets | triangle vide côté cible |
| Dépendance | tirets | flèche ouverte côté cible |
| Utilisation | tirets | flèche ouverte et mot-clé «use» |
| Lien de commentaire | tirets | sans marqueur (automatique dès qu’une extrémité est un commentaire) |

Les associations portent nom, rôles, multiplicités et navigabilité de chaque extrémité. Rôles et multiplicités sont dessinés près de chaque extrémité, de part et d’autre du trait. Couleurs neutres, rectangles à angles droits : UML n’attribue aucune couleur.

### Primitives génériques ajoutées au moteur

- `ShapeDefinition.compartments(node)` renvoie une `CompartmentLayout` : mots-clés, nom (italique, souligné), sections et lignes stylées. Le renderer dessine les séparateurs. Aucun balisage ne vient du document.
- `RelationVisual` accepte tous les marqueurs aux deux extrémités, un `keyword` affiché avec le libellé, et des `endLabels` (texte primaire et secondaire par extrémité).
- Les losanges touchent désormais le contour par leur pointe, au lieu d’être centrés sur lui, et sont plus allongés. Cette correction vaut aussi pour les agrégations et compositions ArchiMate. Elle ne change ni les documents ni les types.

Ces ajouts sont optionnels : document v1 inchangé, aucune migration.

### Notation textuelle des membres

Attributs, opérations et littéraux s’éditent une ligne par membre dans l’inspecteur, avec la syntaxe UML :

```text
-id : Integer {readOnly, id}
+date : String [0..1]
static -count : Integer = 0
+/total : Real
+addLine(in product : Produit, qty : Integer = 1) : Ligne
abstract +validate() : Boolean {query}
```

Écart d’édition : UML exprime « statique » par le soulignement et « abstrait » par l’italique, ce que le texte brut ne peut pas porter. Les mots-clés de tête `static` et `abstract` sont donc acceptés à la saisie. Le dessin les retire et applique soulignement ou italique. Une ligne non conforme reste affichée telle quelle et produit un avertissement `uml-feature-syntax`.

### Validations

`umlIssues` signale : type de relation inconnu ; association, agrégation ou composition entre non-classificateurs ; généralisation vers soi-même, entre natures différentes (UML 9.9.4) ou en cycle ; multiplicité ou rôle invalide ; ligne de membre non conforme ; homonymes dans un même paquetage ; commentaire attaché à un commentaire.

### Codec XMI (`@scalengi/modeling-uml`, `umlXmiCodec`)

Export :

- `xmi:XMI` racine contenant un `uml:Model` et un `umldi:UMLClassDiagram` (`isFrame="false"`). Les éléments sont imbriqués selon leurs paquetages (`packagedElement`).
- Attributs → `ownedAttribute` (`visibility`, `isStatic`, `isDerived`, `isReadOnly`, `isOrdered`, `isUnique`, `isID`, `isDerivedUnion`, multiplicités `LiteralInteger` et `LiteralUnlimitedNatural`, valeur par défaut en littéral typé ou `OpaqueExpression`). Opérations → `ownedOperation` et `ownedParameter`, y compris `direction="return"`. Littéraux → `ownedLiteral`. Documentation → `ownedComment` annotant l’élément.
- Types : classificateur homonyme de la vue (référence par `type`), primitive UML (`href` vers PrimitiveTypes), sinon `uml:PrimitiveType` créé au niveau du modèle.
- Généralisation → `generalization` du spécifique. Réalisation vers une interface → `interfaceRealization`, sinon `uml:Realization`. Dépendance et utilisation → `uml:Dependency` et `uml:Usage`.
- Association → `uml:Association` avec deux `memberEnd`. L’extrémité « partie », typée par la cible, porte `aggregation="shared|composite"`. Une extrémité navigable appartient au classificateur opposé (`ownedAttribute`), sinon à l’association (`ownedEnd`).
- Commentaires → `ownedComment` avec `annotatedElement`. L’`UMLEdge` d’un lien de commentaire a pour `modelElement` le commentaire.
- UML DI : un `UMLClassifierShape` ou `UMLShape` par occurrence, avec `bounds` en coordonnées du diagramme. Les membres d’un paquetage sont imbriqués dans sa forme. Un `UMLEdge` par lien, dont les `waypoint` décrivent le tracé réellement dessiné, extrémités comprises.
- Les identifiants XMI sont des NCName : un identifiant de document invalide est préfixé ou nettoyé.

La présentation que ni UML ni UML DI ne savent exprimer (identifiants exacts du document, styles d’occurrence, points d’accroche et de passage, routage, libellé d’une généralisation, propriétés non UML) voyage dans `xmi:Extension extender="Scalengi Modeling"`, que les autres outils ignorent (XMI 2.5.1, 7.13). Grâce à elle, l’aller-retour Scalengi est **sans perte** : document identique et XMI identique après réexport (test `XMI round trip restores the document without loss`). Sans ces extensions, le modèle, la mise en page, l’imbrication des paquetages et toutes les propriétés UML sont restitués ; seuls changent les identifiants des occurrences et la forme du tracé (polyligne droite).

Import tolérant :

- Lit XMI 2.x (OMG, `schema.omg.org`, XMI 2.0 `http://www.omg.org/XMI`) et UML 2.x (OMG, sérialisation Eclipse UML2). La racine peut être `xmi:XMI` ou `uml:Model`. Un `xmi:type` absent est déduit de la propriété XMI, comme le prévoit la norme : `generalization`, `ownedComment`, `ownedAttribute`, `ownedOperation`…
- Références par attribut, `xmi:idref` ou `href`. Les types externes gardent leur fragment, par exemple `#Integer`.
- Diagramme : le premier `UMLClassDiagram`, sinon le premier diagramme UML DI. Sans UML DI (diagrammes propriétaires ou fichier `.notation` séparé), les éléments sont disposés en grille avec un avertissement.
- Les éléments hors périmètre (cas d’utilisation, activités, composants…) sont comptés et signalés, jamais supprimés en silence. Les associations n-aires sont signalées. `uml:Abstraction` est importée comme dépendance, avec avertissement.

Sécurité : taille bornée à `MAX_DOCUMENT_BYTES`, DTD et entités refusées (donc aucune entité externe), XML mal formé refusé, nombre d’éléments et profondeur bornés, identifiants dupliqués refusés, nombres finis et bornés, textes tronqués, extension Scalengi bornée et validée (ancres, points de passage, puis `validateDocument`). Aucun contenu importé n’est exécuté ni interprété comme du HTML.

## Écarts connus à la norme

- **Normalisation textuelle** : `0..*` s’écrit `*` ; les modificateurs booléens sont réordonnés (`readOnly, ordered, nonunique, id, union`) ; `seq` devient `ordered, nonunique`. Les modificateurs à référence (`redefines`, `subsets`) ne sont pas exportés et produisent un avertissement.
- **Identifiants des membres** : attributs, opérations et paramètres reçoivent des identifiants dérivés de leur classificateur et de leur rang. Les identifiants d’origine d’un fichier importé ne sont pas conservés pour ces membres.
- **Stéréotypes** : seuls les mots-clés normatifs (`«interface»`, `«enumeration»`, `«dataType»`, `«primitive»`, `«use»`) sont pris en charge. Les profils et applications de stéréotypes ne sont pas encore importés ni exportés.
- **Libellés DI** : `UMLNameLabel`, `UMLMultiplicityLabel`, `UMLAssociationEndLabel` et les compartiments DI ne sont pas écrits. Le renderer place ces textes lui-même ; à l’import, leur position est ignorée.
- **Inspecteur** : les champs de rôles et de multiplicités restent visibles pour toutes les relations, même ceux qu’une généralisation n’utilise pas.
- **Autres contraintes** : visibilité des classificateurs, classes actives, classes et associations dérivées, contraintes OCL, classes d’association, qualifieurs et templates ne sont pas couverts.
- **Essais croisés** : les fichiers d’essai de `tests/fixtures/uml/` sont écrits à la main selon les conventions de sérialisation Eclipse UML2 et XMI 2.1, sans contenu tiers. Un essai avec des fichiers produits par des outils UML courants reste à mener : il exige un téléchargement approuvé, avec provenance et licence vérifiées.

## Suite prévue

1. Cas d’utilisation (acteur, cas, sujet, include et extend, `UMLUseCaseDiagram`).
2. Séquence (lignes de vie, messages, fragments combinés, `UMLInteractionDiagram`).
3. Activité (actions, nœuds de contrôle, flots, partitions, `UMLActivityDiagram`).
4. Profils et stéréotypes, libellés DI, essais croisés sur fichiers d’outils.
