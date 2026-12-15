# Engine and converter diagnostics

Stable codes of errors (`ModelingError`) and warnings (`CodecResult.warnings`).
A code is a translation key: `messages={{ "core.node-not-found": "…" }}`.
`{name}` slots are filled from `params`. See [ADR 0026](adr/0026-diagnostics-codes.md).

Generated from the sources; `tests/localization.test.mjs` checks that every
code is listed and translated.

| Code | French default text | English |
| --- | --- | --- |
| `archimate.4-concept-without-open-exchange` | Concept ArchiMate 4 sans équivalent Open Exchange 3.x : {key} | ArchiMate 4 concept without an Open Exchange 3.x equivalent: {key} |
| `archimate.converted-to-4-concept` | {originalType} converti en concept ArchiMate 4 ({mapped}). | {originalType} converted to an ArchiMate 4 concept ({mapped}). |
| `archimate.incompatible-occurrences-concept` | Occurrences incompatibles du concept {ref} | Incompatible occurrences of concept {ref} |
| `archimate.inconsistent-relationship` | Relation {ref} incohérente | Inconsistent relationship {ref} |
| `archimate.invalid-geometry` | Géométrie ArchiMate invalide : {name} | Invalid ArchiMate geometry: {name} |
| `archimate.invalid-open-exchange-3-x` | Fichier ArchiMate Open Exchange 3.x invalide | Invalid ArchiMate Open Exchange 3.x file |
| `archimate.missing-or-duplicate-concept-identifier` | Identifiant de concept ArchiMate absent ou dupliqué | Missing or duplicate ArchiMate concept identifier |
| `archimate.missing-or-duplicate-view-identifier` | Identifiant de vue absent ou dupliqué | Missing or duplicate view identifier |
| `archimate.no-view-found-automatic-layout-was` | Aucune vue trouvée : une disposition automatique a été créée. | No view found: an automatic layout was created. |
| `archimate.only-first-view-imported` | Seule la première vue sur {value0} est importée. | Only the first view of {value0} is imported. |
| `archimate.open-exchange-3-x-export` | Export Open Exchange 3.x : les concepts ArchiMate 4 sont projetés vers des types 3.x pour Archi. | Open Exchange 3.x export: ArchiMate 4 concepts are mapped to 3.x types for Archi. |
| `archimate.relationship-added-to-view-because-it` | Relation {ref} ajoutée à la vue car elle n'y figurait pas. | Relationship {ref} added to the view because it was missing. |
| `archimate.relationship-refers-to-missing-concept-or` | Relation {id} vers un concept absent ou une autre relation non prise en charge | Relationship {id} refers to a missing concept or another unsupported relationship |
| `archimate.styles-extra-properties-and-model-organization` | Styles, propriétés supplémentaires et organisation du modèle ne sont pas conservés par cette première version. | Styles, extra properties and model organization are not retained in this first version. |
| `archimate.unknown-connection-endpoint` | Extrémité de connexion inconnue : {ref} | Unknown connection endpoint: {ref} |
| `archimate.unknown-or-duplicate-relationship` | Relation ArchiMate inconnue ou dupliquée : {value0} | Unknown or duplicate ArchiMate relationship: {value0} |
| `archimate.unknown-relationship-reference` | Référence de relation inconnue : {ref} | Unknown relationship reference: {ref} |
| `archimate.unknown-view-reference` | Référence de vue inconnue : {ref} | Unknown view reference: {ref} |
| `archimate.unsupported-concept` | Concept ArchiMate non pris en charge : {value0} | Unsupported ArchiMate concept: {value0} |
| `archimate.unsupported-relationship` | Relation ArchiMate non prise en charge : {relation} | Unsupported ArchiMate relationship: {relation} |
| `archimate.view-contains-non-elements-export` | La vue contient des éléments non ArchiMate. Exportez une vue ArchiMate seule. | The view contains non-ArchiMate elements. Export an ArchiMate-only view. |
| `archimate.view-too-large` | Vue ArchiMate trop grande | ArchiMate view too large |
| `bpmn.attributes-without-effect-ignored` | Attributs BPMN sans effet dans le schéma ignorés : {attributes}. | BPMN attributes without diagram effects ignored: {attributes}. |
| `bpmn.boundary-event-must-have-host-activity` | Un événement attaché doit avoir une activité hôte | A boundary event must have a host activity |
| `bpmn.boundary-event-without-outgoing-flow` | Un événement attaché n’a pas encore de flux sortant : la norme BPMN en demande un. | This boundary event has no outgoing flow yet: BPMN requires one. |
| `bpmn.call-activity-reference-reduced-to-local` | Référence d’activité d’appel ramenée à un identifiant local. | Call activity reference reduced to a local identifier. |
| `bpmn.called-process-invalid-identifier` | Processus appelé : identifiant BPMN invalide | Called process: invalid BPMN identifier |
| `bpmn.collapsed-sub-process-content-not-imported` | Contenu des sous-processus réduits non importé : seul leur cadre est repris. | Collapsed sub-process content not imported: only the frame is retained. |
| `bpmn.compensation-connects-to-compensation-activity` | Une compensation se relie à une activité de compensation | Compensation connects to a compensation activity |
| `bpmn.condition-default-flow-not-allowed-for` | Condition/flux par défaut non autorisé pour cette source | Condition/default flow not allowed for this source |
| `bpmn.default-flow-cannot-have-condition` | Un flux par défaut ne peut pas avoir de condition | A default flow cannot have a condition |
| `bpmn.descriptive-non-executable-export-scalengi-styles` | Export descriptif non exécutable. Les couleurs sont reprises ; les autres styles et les propriétés métier Scalengi ne sont pas inclus. | Descriptive, non-executable export. Colors are kept; other Scalengi styles and business properties are not included. |
| `bpmn.di-diagram-required` | Un diagramme BPMN DI est requis | A BPMN DI diagram is required |
| `bpmn.duplicate-identifier` | Identifiant BPMN dupliqué | Duplicate BPMN identifier |
| `bpmn.elements-not-retained` | Éléments BPMN non repris : {elements}. | BPMN elements not retained: {elements}. |
| `bpmn.elements-outside-pools-grouped` | Les éléments BPMN hors pool sont regroupés dans un participant distinct à l’export. | BPMN elements outside pools are grouped into a separate participant on export. |
| `bpmn.event-triggers-without-scalengi-shape-event` | Déclencheurs d’événement sans forme Scalengi : l’événement est repris sans déclencheur. | Event triggers without a Scalengi shape: the event is retained without a trigger. |
| `bpmn.events-with-multiple-triggers-only-first` | Événements à plusieurs déclencheurs : seul le premier est repris. | Events with multiple triggers: only the first is retained. |
| `bpmn.expected-definitions-root` | Racine BPMN definitions attendue | Expected a BPMN definitions root |
| `bpmn.export-refused` | Export BPMN : {reason} | BPMN export: {reason} |
| `bpmn.forbidden-xml-attribute` | Attribut XML interdit | Forbidden XML attribute |
| `bpmn.group-cannot-connected` | Un groupe ne se relie pas | A group cannot be connected |
| `bpmn.invalid-boolean` | Booléen BPMN invalide | Invalid BPMN boolean |
| `bpmn.invalid-gateway-direction` | Direction de passerelle invalide | Invalid gateway direction |
| `bpmn.invalid-loop-type` | Type de boucle BPMN invalide | Invalid BPMN loop type |
| `bpmn.invalid-sequence-flow-for-start-or` | Flux de séquence invalide pour un événement de début ou de fin | Invalid sequence flow for a start or end event |
| `bpmn.invalid-time-expression` | Expression temporelle invalide | Invalid time expression |
| `bpmn.invalid-xml-number` | Nombre XML invalide | Invalid XML number |
| `bpmn.lane-cannot-flow-endpoint` | Un couloir ne peut pas être une extrémité de flux | A lane cannot be a flow endpoint |
| `bpmn.lanes-process-without-pool-not-retained` | Couloirs d’un processus sans pool non repris : les éléments restent à leur place. | Lanes of a process without a pool not retained: elements keep their positions. |
| `bpmn.links-that-violate-rules-omitted` | Liens contraires aux règles BPMN laissés de côté ({n}) : {message} | Links that violate BPMN rules omitted ({n}): {message} |
| `bpmn.links-to-elements-not-imported-omitted` | Liens vers des éléments non importés laissés de côté : {orphanLinks}. | Links to elements not imported omitted: {orphanLinks}. |
| `bpmn.links-with-more-than-bends-last` | Liens de plus de {MAX_WAYPOINTS} coudes : les derniers coudes sont simplifiés. | Links with more than {MAX_WAYPOINTS} bends: the last bends are simplified. |
| `bpmn.malformed-xml` | XML mal formé | Malformed XML |
| `bpmn.message-flow-must-connect-two-different` | Un flux de message doit relier deux participants différents | A message flow must connect two different participants |
| `bpmn.nested-lanes-only-leaf-lanes-retained` | Couloirs imbriqués : seuls les couloirs de dernier niveau sont repris. | Nested lanes: only leaf lanes are retained. |
| `bpmn.no-drawn-elements-to-import` | Aucun élément BPMN dessiné à importer | No drawn BPMN elements to import |
| `bpmn.no-elements-to-export` | Aucun élément BPMN à exporter | No BPMN elements to export |
| `bpmn.only-first-diagram-in-file-imported` | Seul le premier diagramme du fichier est importé. | Only the first diagram in the file is imported. |
| `bpmn.processes-absent-from-main-diagram-not` | Processus absents du diagramme principal non importés (sans pool ni dessin). | Processes absent from the main diagram not imported (no pool or drawing). |
| `bpmn.references-to-definitions-outside-file-ignored` | Références vers des définitions extérieures au fichier ignorées. | References to definitions outside the file ignored. |
| `bpmn.sequence-flow-must-stay-in-its` | Un flux de séquence doit rester dans son processus ; utilisez un flux de message entre pools. | A sequence flow must stay in its process; use a message flow between pools. |
| `bpmn.sequence-flow-stays-inside-its-sub` | Un flux de séquence reste dans son sous-processus. | A sequence flow stays inside its sub-process. |
| `bpmn.shape-not-exportable-shape` | La forme {shapeId} n'est pas une forme BPMN exportable. | Shape {shapeId} is not an exportable BPMN shape. |
| `bpmn.source-can-only-have-one-default` | Une source ne peut avoir qu’un flux par défaut | A source can only have one default flow |
| `bpmn.transactions-and-ad-hoc-sub-processes` | Transactions et sous-processus ad hoc repris comme sous-processus. | Transactions and ad hoc sub-processes retained as sub-processes. |
| `bpmn.two-data-items-cannot-connect-directly` | Deux données ne se relient pas directement | Two data items cannot connect directly |
| `bpmn.unknown-type` | Type BPMN inconnu | Unknown BPMN type |
| `bpmn.unsupported-link-type` | Type de lien BPMN non pris en charge | Unsupported BPMN link type |
| `bpmn.unsupported-xml-namespace` | Espace XML non pris en charge : {namespaceURI} | Unsupported XML namespace: {namespaceURI} |
| `bpmn.xml-structure-too-large` | Structure XML trop grande | XML structure too large |
| `core.action-depends-on-rejected-change` | Action dépendante d’une modification refusée | Action depends on a rejected change |
| `core.attached-element-shares-its-host-s` | Un élément rattaché partage le conteneur de son hôte | An attached element shares its host's container |
| `core.change-cannot-replace-document-identity` | Un changement ne remplace pas l’identité du document | A change cannot replace the document identity |
| `core.conflicting-mutations` | Mutations contradictoires | Conflicting mutations |
| `core.container-cycle` | Cycle de conteneurs | Container cycle |
| `core.container-without-lanes` | Conteneur sans couloirs | Container without lanes |
| `core.diagram-would-exceed-maximum-size` | Le schéma dépasserait la taille maximale | The diagram would exceed the maximum size |
| `core.document-too-large` | Document trop grand | Document too large |
| `core.dtds-and-xml-entities-forbidden` | DTD et entités XML interdites | DTDs and XML entities are forbidden |
| `core.duplicate-format` | Format dupliqué : {id} | Duplicate format: {id} |
| `core.duplicate-mutation` | Mutation dupliquée | Duplicate mutation |
| `core.duplicate-node` | Nœud dupliqué | Duplicate node |
| `core.duplicate-or-orphaned-link` | Lien dupliqué ou orphelin | Duplicate or orphaned link |
| `core.duplicate-transactions` | Transactions dupliquées | Duplicate transactions |
| `core.empty-this-container-before-changing-its` | Videz ce conteneur avant de changer sa forme. | Empty this container before changing its shape. |
| `core.enlarge-container-before-placing-this-element` | Agrandissez le conteneur avant d’y placer cet élément. | Enlarge the container before placing this element inside it. |
| `core.file-too-large` | Fichier trop grand | File too large |
| `core.history-changed-during-action` | Historique modifié pendant l’action | History changed during the action |
| `core.incompatible-document` | Document incompatible | Incompatible document |
| `core.incompatible-snapshot` | Snapshot incompatible | Incompatible snapshot |
| `core.invalid-alignment` | Alignement invalide | Invalid alignment |
| `core.invalid-anchor-point` | Point d’accroche invalide | Invalid anchor point |
| `core.invalid-label-position` | Position du texte invalide | Invalid text position |
| `core.invalid-attachment` | Rattachement invalide | Invalid attachment |
| `core.invalid-boolean-style` | Style booléen invalide | Invalid boolean style |
| `core.invalid-checkpoint` | Checkpoint invalide | Invalid checkpoint |
| `core.invalid-color` | Couleur invalide | Invalid color |
| `core.invalid-container` | Conteneur invalide | Invalid container |
| `core.invalid-dimensions` | Dimensions invalides | Invalid dimensions |
| `core.invalid-document-or-unsupported-version` | Document invalide ou version non prise en charge | Invalid document or unsupported version |
| `core.invalid-element` | Élément invalide | Invalid element |
| `core.invalid-element-type` | Type d’élément invalide | Invalid element type |
| `core.invalid-field` | Champ invalide | Invalid field |
| `core.invalid-fragment` | Le contenu copié n’est pas lisible | The copied content cannot be read |
| `core.invalid-height` | Hauteur invalide | Invalid height |
| `core.invalid-history-dependencies` | Dépendances d’historique invalides | Invalid history dependencies |
| `core.invalid-history-limits` | Limites d’historique invalides | Invalid history limits |
| `core.invalid-interaction-preview` | Aperçu d’interaction invalide | Invalid interaction preview |
| `core.invalid-label` | Libellé invalide | Invalid label |
| `core.invalid-library` | Bibliothèque invalide : {id} | Invalid library: {id} |
| `core.invalid-link` | Lien invalide | Invalid link |
| `core.invalid-mutation` | Mutation invalide | Invalid mutation |
| `core.invalid-node-or-unknown-shape` | Nœud invalide ou forme inconnue | Invalid node or unknown shape |
| `core.invalid-orientation` | Orientation invalide | Invalid orientation |
| `core.invalid-position` | Position invalide | Invalid position |
| `core.invalid-precondition` | Précondition invalide | Invalid precondition |
| `core.invalid-preview-geometry` | Géométrie d’aperçu invalide | Invalid preview geometry |
| `core.invalid-properties` | Propriétés invalides | Invalid properties |
| `core.invalid-property` | Propriété invalide | Invalid property |
| `core.invalid-revision` | Révision invalide | Invalid revision |
| `core.invalid-routing` | Tracé invalide | Invalid routing |
| `core.invalid-shape-dimensions` | Dimensions de forme invalides | Invalid shape dimensions |
| `core.invalid-shape-identifier` | Identifiant de forme invalide : {id} | Invalid shape identifier: {id} |
| `core.invalid-source-port` | Port source invalide | Invalid source port |
| `core.invalid-style` | Style invalide | Invalid style |
| `core.invalid-style-value` | Valeur de style invalide | Invalid style value |
| `core.invalid-target-port` | Port cible invalide | Invalid target port |
| `core.invalid-title` | Titre invalide | Invalid title |
| `core.invalid-transaction` | Transaction invalide | Invalid transaction |
| `core.invalid-transaction-result` | Résultat de transaction invalide | Invalid transaction result |
| `core.invalid-waypoints` | Points de passage invalides | Invalid waypoints |
| `core.invalid-xml-file` | Fichier XML invalide | Invalid XML file |
| `core.lane-not-found` | Couloir introuvable | Lane not found |
| `core.lanes-must-belong-to-same-pool` | Les lanes doivent appartenir à la même pool | Lanes must belong to the same pool |
| `core.link-not-found` | Lien introuvable : {edgeId} | Link not found: {edgeId} |
| `core.local-edit-based-on-outdated-revision` | Édition locale basée sur une révision périmée | Local edit based on an outdated revision |
| `core.missing-or-duplicate-results-for-pending` | Résultats manquants ou dupliqués pour les transactions en attente | Missing or duplicate results for pending transactions |
| `core.missing-revision-resynchronization-required` | Révision manquante : resynchronisation requise | Missing revision: resynchronization required |
| `core.node-not-found` | Nœud introuvable : {id} | Node not found: {id} |
| `core.place-this-lane-entirely-inside-pool` | Déposez ce couloir entièrement dans une pool. | Place this lane entirely inside a pool. |
| `core.required-container-missing` | Conteneur obligatoire manquant | Required container missing |
| `core.revision-out-range` | Révision hors limite | Revision out of range |
| `core.shape-cannot-connect-to-itself-in` | Une forme ne peut pas être reliée à elle-même dans ce premier contrat | A shape cannot connect to itself in this initial contract |
| `core.shape-declared-more-than-once` | Forme déclarée plusieurs fois : {id} | Shape declared more than once: {id} |
| `core.shape-outside-library` | Forme hors bibliothèque : {id} | Shape outside library: {id} |
| `core.this-container-does-not-support-both` | Ce conteneur ne propose pas les deux orientations | This container does not support both orientations |
| `core.transaction-identifier-reused` | Identifiant de transaction réutilisé | Transaction identifier reused |
| `core.transaction-too-large-or-missing` | Transaction trop grande ou absente | Transaction too large or missing |
| `core.unknown-field` | Champ inconnu : {field} | Unknown field: {field} |
| `core.unknown-mutation` | Mutation inconnue | Unknown mutation |
| `core.unknown-shape` | Forme inconnue : {shapeId} | Unknown shape: {shapeId} |
| `core.unknown-style` | Style inconnu : {key} | Unknown style: {key} |
| `core.xml-file-has-too-many-elements` | XML trop volumineux | XML file has too many elements |
| `core.xml-file-nested-too-deeply` | XML trop profond | XML file is nested too deeply |
| `diagram-xml.containers-not-supported-by-this` | Les conteneurs ne sont pas pris en charge par cet export XML ; utilisez JSON ou BPMN. | Containers are not supported by this XML export; use JSON or BPMN. |
| `diagram-xml.duplicate-or-missing-identifier` | Identifiant XML dupliqué ou absent | Duplicate or missing XML identifier |
| `diagram-xml.enriched-objects-not-supported-yet` | Les objets XML enrichis ne sont pas encore pris en charge. | Enriched XML objects are not supported yet. |
| `diagram-xml.export-only-covers-simple-shape` | Export XML : seuls les packs de formes simples sont couverts. Utiliser BPMN XML pour BPMN. | XML export only covers simple-shape packs. Use BPMN XML for BPMN. |
| `diagram-xml.groups-require-container-support` | Les groupes XML nécessitent le support des conteneurs. | XML groups require container support. |
| `diagram-xml.html-diagram-labels-require-dedicated-conversion` | Les libellés HTML du diagramme nécessitent une conversion dédiée. | HTML diagram labels require a dedicated conversion. |
| `diagram-xml.import-supports-single-uncompressed` | Import XML : un seul diagramme XML non compressé est pris en charge. | XML import supports a single uncompressed XML diagram. |
| `diagram-xml.invalid-diagram` | XML de diagramme invalide | Invalid diagram XML |
| `diagram-xml.link-waypoints-and-markers-recalculated` | Points de passage et marqueurs des liens recalculés. | Link waypoints and markers recalculated. |
| `diagram-xml.link-without-endpoint` | Lien XML sans extrémité | XML link without an endpoint |
| `diagram-xml.relative-geometry-not-supported` | Géométrie relative non prise en charge | Relative geometry not supported |
| `diagram-xml.simple-shape-export-business-properties` | Export XML de formes simples : propriétés métier, animations et tracés personnalisés non conservés. | Simple-shape XML export: business properties, animations and custom routes are not retained. |
| `diagram-xml.special-color-not-retained` | Couleur spéciale non reprise : {value0} | Special color not retained: {value0} |
| `diagram-xml.styles-not-retained` | Styles non repris : {unknown} | Styles not retained: {unknown} |
| `diagram-xml.unsupported-shape` | Forme XML non prise en charge : {kind} | Unsupported XML shape: {kind} |
| `uml.abstraction-imported-as-dependency` | Abstraction {id} importée comme dépendance. | Abstraction {id} imported as a dependency. |
| `uml.association-connects-two-classifiers-fix-relationship` | Une association relie deux classificateurs : corrigez la relation avant l’export. | An association connects two classifiers: fix the relationship before export. |
| `uml.association-endpoint-missing` | Extrémité d’association {id} absente. | Association endpoint {id} missing. |
| `uml.dependency-has-multiple-clients-or-suppliers` | Dépendance {id} à plusieurs clients ou fournisseurs : seuls les premiers sont tracés. | Dependency {id} has multiple clients or suppliers: only the first are drawn. |
| `uml.diagram-nested-too-deeply` | Diagramme XMI trop profond | XMI diagram nested too deeply |
| `uml.duplicate-identifier` | Identifiant XMI dupliqué : {id} | Duplicate XMI identifier: {id} |
| `uml.element-s-outside-class-diagram-scope` | {count} élément(s) {type} hors du périmètre diagramme de classes : non importés. | {count} {type} element(s) outside the class diagram scope: not imported. |
| `uml.generalization-connects-two-classifiers-fix-relationship` | Une généralisation relie deux classificateurs : corrigez la relation avant l’export. | A generalization connects two classifiers: fix the relationship before export. |
| `uml.generalization-has-no-name-in` | Une généralisation n’a pas de nom en UML : son libellé est conservé seulement pour Scalengi. | A generalization has no name in UML: its label is retained only for Scalengi. |
| `uml.incompatible-occurrences-element` | Occurrences incompatibles de l’élément {key} | Incompatible occurrences of element {key} |
| `uml.invalid-2-x-file` | Fichier XMI UML 2.x invalide : aucun modèle ou paquetage UML trouvé. | Invalid UML 2.x XMI file: no UML model or package found. |
| `uml.invalid-attribute-exported-by-name-only` | Attribut non conforme exporté par son seul nom : {line} | Invalid attribute exported by name only: {line} |
| `uml.invalid-geometry` | Géométrie XMI invalide | Invalid XMI geometry |
| `uml.invalid-literal-exported-unchanged` | Littéral non conforme exporté tel quel : {line} | Invalid literal exported unchanged: {line} |
| `uml.invalid-multiplicity-ignored` | Multiplicité non conforme ignorée : {raw} | Invalid multiplicity ignored: {raw} |
| `uml.invalid-operation-exported-by-name-only` | Opération non conforme exportée par son seul nom : {line} | Invalid operation exported by name only: {line} |
| `uml.link-to-unsupported-element-ignored` | Lien vers un élément non pris en charge ({value0}) : ignoré. | Link to an unsupported element ({value0}): ignored. |
| `uml.link-without-displayed-endpoint-ignored` | Lien {value0} sans extrémité affichée : ignoré. | Link {value0} without a displayed endpoint: ignored. |
| `uml.malformed` | XMI mal formé | Malformed XMI |
| `uml.model-too-large` | Modèle UML trop grand | UML model too large |
| `uml.models-found-their-elements-merged` | {value0} modèles trouvés : leurs éléments sont réunis. | {value0} models found: their elements are merged. |
| `uml.modifier-not-exported-its-reference-not` | Modificateur {{modifier}} de {where} non exporté : sa référence n’est pas représentée. | Modifier {{modifier}} of {where} not exported: its reference is not represented. |
| `uml.nested-too-deeply` | XMI trop profond | XMI nested too deeply |
| `uml.no-di-diagram-elements-arranged` | Aucun diagramme UML DI : les éléments sont disposés automatiquement. | No UML DI diagram: elements are arranged automatically. |
| `uml.non-binary-association-not-imported` | Association {id} non binaire : non importée. | Non-binary association {id}: not imported. |
| `uml.only-diagram-imported-out` | Seul le diagramme « {value0} » est importé sur {value1}. | Only diagram “{value0}” is imported out of {value1}. |
| `uml.too-large` | XMI trop volumineux | XMI too large |
| `uml.view-contains-non-elements-export` | La vue contient des éléments non UML. Exportez une vue UML seule. | The view contains non-UML elements. Export a UML-only view. |
