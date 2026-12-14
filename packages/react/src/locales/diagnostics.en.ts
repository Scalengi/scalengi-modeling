/**
 * English text of engine and codec diagnostics, keyed by their stable code.
 * The French default lives next to each `ModelingError` or `diagnostic()` call.
 * `{name}` slots are filled with the diagnostic params.
 */
export const diagnostics: Readonly<Record<string, string>> = {
  "archimate.4-concept-without-open-exchange":
    "ArchiMate 4 concept without an Open Exchange 3.x equivalent: {key}",
  "archimate.converted-to-4-concept":
    "{originalType} converted to an ArchiMate 4 concept ({mapped}).",
  "archimate.incompatible-occurrences-concept":
    "Incompatible occurrences of concept {ref}",
  "archimate.inconsistent-relationship": "Inconsistent relationship {ref}",
  "archimate.invalid-geometry": "Invalid ArchiMate geometry: {name}",
  "archimate.invalid-open-exchange-3-x":
    "Invalid ArchiMate Open Exchange 3.x file",
  "archimate.missing-or-duplicate-concept-identifier":
    "Missing or duplicate ArchiMate concept identifier",
  "archimate.missing-or-duplicate-view-identifier":
    "Missing or duplicate view identifier",
  "archimate.no-view-found-automatic-layout-was":
    "No view found: an automatic layout was created.",
  "archimate.only-first-view-imported":
    "Only the first view of {value0} is imported.",
  "archimate.open-exchange-3-x-export":
    "Open Exchange 3.x export: ArchiMate 4 concepts are mapped to 3.x types for Archi.",
  "archimate.relationship-added-to-view-because-it":
    "Relationship {ref} added to the view because it was missing.",
  "archimate.relationship-refers-to-missing-concept-or":
    "Relationship {id} refers to a missing concept or another unsupported relationship",
  "archimate.styles-extra-properties-and-model-organization":
    "Styles, extra properties and model organization are not retained in this first version.",
  "archimate.unknown-connection-endpoint": "Unknown connection endpoint: {ref}",
  "archimate.unknown-or-duplicate-relationship":
    "Unknown or duplicate ArchiMate relationship: {value0}",
  "archimate.unknown-relationship-reference":
    "Unknown relationship reference: {ref}",
  "archimate.unknown-view-reference": "Unknown view reference: {ref}",
  "archimate.unsupported-concept": "Unsupported ArchiMate concept: {value0}",
  "archimate.unsupported-relationship":
    "Unsupported ArchiMate relationship: {relation}",
  "archimate.view-contains-non-elements-export":
    "The view contains non-ArchiMate elements. Export an ArchiMate-only view.",
  "archimate.view-too-large": "ArchiMate view too large",
  "bpmn.attributes-without-effect-ignored":
    "BPMN attributes without diagram effects ignored: {attributes}.",
  "bpmn.boundary-event-must-have-host-activity":
    "A boundary event must have a host activity",
  "bpmn.boundary-event-without-outgoing-flow":
    "This boundary event has no outgoing flow yet: BPMN requires one.",
  "bpmn.call-activity-reference-reduced-to-local":
    "Call activity reference reduced to a local identifier.",
  "bpmn.called-process-invalid-identifier":
    "Called process: invalid BPMN identifier",
  "bpmn.collapsed-sub-process-content-not-imported":
    "Collapsed sub-process content not imported: only the frame is retained.",
  "bpmn.compensation-connects-to-compensation-activity":
    "Compensation connects to a compensation activity",
  "bpmn.condition-default-flow-not-allowed-for":
    "Condition/default flow not allowed for this source",
  "bpmn.default-flow-cannot-have-condition":
    "A default flow cannot have a condition",
  "bpmn.descriptive-non-executable-export-scalengi-styles":
    "Descriptive, non-executable export. Colors are kept; other Scalengi styles and business properties are not included.",
  "bpmn.di-diagram-required": "A BPMN DI diagram is required",
  "bpmn.duplicate-identifier": "Duplicate BPMN identifier",
  "bpmn.elements-not-retained": "BPMN elements not retained: {elements}.",
  "bpmn.elements-outside-pools-grouped":
    "BPMN elements outside pools are grouped into a separate participant on export.",
  "bpmn.event-triggers-without-scalengi-shape-event":
    "Event triggers without a Scalengi shape: the event is retained without a trigger.",
  "bpmn.events-with-multiple-triggers-only-first":
    "Events with multiple triggers: only the first is retained.",
  "bpmn.expected-definitions-root": "Expected a BPMN definitions root",
  "bpmn.export-refused": "BPMN export: {reason}",
  "bpmn.forbidden-xml-attribute": "Forbidden XML attribute",
  "bpmn.group-cannot-connected": "A group cannot be connected",
  "bpmn.invalid-boolean": "Invalid BPMN boolean",
  "bpmn.invalid-gateway-direction": "Invalid gateway direction",
  "bpmn.invalid-loop-type": "Invalid BPMN loop type",
  "bpmn.invalid-sequence-flow-for-start-or":
    "Invalid sequence flow for a start or end event",
  "bpmn.invalid-time-expression": "Invalid time expression",
  "bpmn.invalid-xml-number": "Invalid XML number",
  "bpmn.lane-cannot-flow-endpoint": "A lane cannot be a flow endpoint",
  "bpmn.lanes-process-without-pool-not-retained":
    "Lanes of a process without a pool not retained: elements keep their positions.",
  "bpmn.links-that-violate-rules-omitted":
    "Links that violate BPMN rules omitted ({n}): {message}",
  "bpmn.links-to-elements-not-imported-omitted":
    "Links to elements not imported omitted: {orphanLinks}.",
  "bpmn.links-with-more-than-bends-last":
    "Links with more than {MAX_WAYPOINTS} bends: the last bends are simplified.",
  "bpmn.malformed-xml": "Malformed XML",
  "bpmn.message-flow-must-connect-two-different":
    "A message flow must connect two different participants",
  "bpmn.nested-lanes-only-leaf-lanes-retained":
    "Nested lanes: only leaf lanes are retained.",
  "bpmn.no-drawn-elements-to-import": "No drawn BPMN elements to import",
  "bpmn.no-elements-to-export": "No BPMN elements to export",
  "bpmn.only-first-diagram-in-file-imported":
    "Only the first diagram in the file is imported.",
  "bpmn.processes-absent-from-main-diagram-not":
    "Processes absent from the main diagram not imported (no pool or drawing).",
  "bpmn.references-to-definitions-outside-file-ignored":
    "References to definitions outside the file ignored.",
  "bpmn.sequence-flow-must-stay-in-its":
    "A sequence flow must stay in its process; use a message flow between pools.",
  "bpmn.sequence-flow-stays-inside-its-sub":
    "A sequence flow stays inside its sub-process.",
  "bpmn.shape-not-exportable-shape":
    "Shape {shapeId} is not an exportable BPMN shape.",
  "bpmn.source-can-only-have-one-default":
    "A source can only have one default flow",
  "bpmn.transactions-and-ad-hoc-sub-processes":
    "Transactions and ad hoc sub-processes retained as sub-processes.",
  "bpmn.two-data-items-cannot-connect-directly":
    "Two data items cannot connect directly",
  "bpmn.unknown-type": "Unknown BPMN type",
  "bpmn.unsupported-link-type": "Unsupported BPMN link type",
  "bpmn.unsupported-xml-namespace": "Unsupported XML namespace: {namespaceURI}",
  "bpmn.xml-structure-too-large": "XML structure too large",
  "core.action-depends-on-rejected-change":
    "Action depends on a rejected change",
  "core.attached-element-shares-its-host-s":
    "An attached element shares its host's container",
  "core.change-cannot-replace-document-identity":
    "A change cannot replace the document identity",
  "core.conflicting-mutations": "Conflicting mutations",
  "core.container-cycle": "Container cycle",
  "core.container-without-lanes": "Container without lanes",
  "core.diagram-would-exceed-maximum-size":
    "The diagram would exceed the maximum size",
  "core.document-too-large": "Document too large",
  "core.dtds-and-xml-entities-forbidden": "DTDs and XML entities are forbidden",
  "core.duplicate-format": "Duplicate format: {id}",
  "core.duplicate-mutation": "Duplicate mutation",
  "core.duplicate-node": "Duplicate node",
  "core.duplicate-or-orphaned-link": "Duplicate or orphaned link",
  "core.duplicate-transactions": "Duplicate transactions",
  "core.empty-this-container-before-changing-its":
    "Empty this container before changing its shape.",
  "core.enlarge-container-before-placing-this-element":
    "Enlarge the container before placing this element inside it.",
  "core.file-too-large": "File too large",
  "core.history-changed-during-action": "History changed during the action",
  "core.incompatible-document": "Incompatible document",
  "core.incompatible-snapshot": "Incompatible snapshot",
  "core.invalid-alignment": "Invalid alignment",
  "core.invalid-anchor-point": "Invalid anchor point",
  "core.invalid-label-position": "Invalid text position",
  "core.invalid-attachment": "Invalid attachment",
  "core.invalid-boolean-style": "Invalid boolean style",
  "core.invalid-checkpoint": "Invalid checkpoint",
  "core.invalid-color": "Invalid color",
  "core.invalid-container": "Invalid container",
  "core.invalid-dimensions": "Invalid dimensions",
  "core.invalid-document-or-unsupported-version":
    "Invalid document or unsupported version",
  "core.invalid-element": "Invalid element",
  "core.invalid-element-type": "Invalid element type",
  "core.invalid-field": "Invalid field",
  "core.invalid-fragment": "The copied content cannot be read",
  "core.invalid-height": "Invalid height",
  "core.invalid-history-dependencies": "Invalid history dependencies",
  "core.invalid-history-limits": "Invalid history limits",
  "core.invalid-interaction-preview": "Invalid interaction preview",
  "core.invalid-label": "Invalid label",
  "core.invalid-library": "Invalid library: {id}",
  "core.invalid-link": "Invalid link",
  "core.invalid-mutation": "Invalid mutation",
  "core.invalid-node-or-unknown-shape": "Invalid node or unknown shape",
  "core.invalid-orientation": "Invalid orientation",
  "core.invalid-position": "Invalid position",
  "core.invalid-precondition": "Invalid precondition",
  "core.invalid-preview-geometry": "Invalid preview geometry",
  "core.invalid-properties": "Invalid properties",
  "core.invalid-property": "Invalid property",
  "core.invalid-revision": "Invalid revision",
  "core.invalid-routing": "Invalid routing",
  "core.invalid-shape-dimensions": "Invalid shape dimensions",
  "core.invalid-shape-identifier": "Invalid shape identifier: {id}",
  "core.invalid-source-port": "Invalid source port",
  "core.invalid-style": "Invalid style",
  "core.invalid-style-value": "Invalid style value",
  "core.invalid-target-port": "Invalid target port",
  "core.invalid-title": "Invalid title",
  "core.invalid-transaction": "Invalid transaction",
  "core.invalid-transaction-result": "Invalid transaction result",
  "core.invalid-waypoints": "Invalid waypoints",
  "core.invalid-xml-file": "Invalid XML file",
  "core.lane-not-found": "Lane not found",
  "core.lanes-must-belong-to-same-pool": "Lanes must belong to the same pool",
  "core.link-not-found": "Link not found: {edgeId}",
  "core.local-edit-based-on-outdated-revision":
    "Local edit based on an outdated revision",
  "core.missing-or-duplicate-results-for-pending":
    "Missing or duplicate results for pending transactions",
  "core.missing-revision-resynchronization-required":
    "Missing revision: resynchronization required",
  "core.node-not-found": "Node not found: {id}",
  "core.place-this-lane-entirely-inside-pool":
    "Place this lane entirely inside a pool.",
  "core.required-container-missing": "Required container missing",
  "core.revision-out-range": "Revision out of range",
  "core.shape-cannot-connect-to-itself-in":
    "A shape cannot connect to itself in this initial contract",
  "core.shape-declared-more-than-once": "Shape declared more than once: {id}",
  "core.shape-outside-library": "Shape outside library: {id}",
  "core.this-container-does-not-support-both":
    "This container does not support both orientations",
  "core.transaction-identifier-reused": "Transaction identifier reused",
  "core.transaction-too-large-or-missing": "Transaction too large or missing",
  "core.unknown-field": "Unknown field: {field}",
  "core.unknown-mutation": "Unknown mutation",
  "core.unknown-shape": "Unknown shape: {shapeId}",
  "core.unknown-style": "Unknown style: {key}",
  "core.xml-file-has-too-many-elements": "XML file has too many elements",
  "core.xml-file-nested-too-deeply": "XML file is nested too deeply",
  "diagram-xml.containers-not-supported-by-this":
    "Containers are not supported by this XML export; use JSON or BPMN.",
  "diagram-xml.duplicate-or-missing-identifier":
    "Duplicate or missing XML identifier",
  "diagram-xml.enriched-objects-not-supported-yet":
    "Enriched XML objects are not supported yet.",
  "diagram-xml.export-only-covers-simple-shape":
    "XML export only covers simple-shape packs. Use BPMN XML for BPMN.",
  "diagram-xml.groups-require-container-support":
    "XML groups require container support.",
  "diagram-xml.html-diagram-labels-require-dedicated-conversion":
    "HTML diagram labels require a dedicated conversion.",
  "diagram-xml.import-supports-single-uncompressed":
    "XML import supports a single uncompressed XML diagram.",
  "diagram-xml.invalid-diagram": "Invalid diagram XML",
  "diagram-xml.link-waypoints-and-markers-recalculated":
    "Link waypoints and markers recalculated.",
  "diagram-xml.link-without-endpoint": "XML link without an endpoint",
  "diagram-xml.relative-geometry-not-supported":
    "Relative geometry not supported",
  "diagram-xml.simple-shape-export-business-properties":
    "Simple-shape XML export: business properties, animations and custom routes are not retained.",
  "diagram-xml.special-color-not-retained":
    "Special color not retained: {value0}",
  "diagram-xml.styles-not-retained": "Styles not retained: {unknown}",
  "diagram-xml.unsupported-shape": "Unsupported XML shape: {kind}",
  "layout.diagram-cannot-be-laid-out":
    "This diagram cannot be laid out: {reason}",
  "uml.abstraction-imported-as-dependency":
    "Abstraction {id} imported as a dependency.",
  "uml.association-connects-two-classifiers-fix-relationship":
    "An association connects two classifiers: fix the relationship before export.",
  "uml.association-endpoint-missing": "Association endpoint {id} missing.",
  "uml.dependency-has-multiple-clients-or-suppliers":
    "Dependency {id} has multiple clients or suppliers: only the first are drawn.",
  "uml.diagram-nested-too-deeply": "XMI diagram nested too deeply",
  "uml.duplicate-identifier": "Duplicate XMI identifier: {id}",
  "uml.element-s-outside-class-diagram-scope":
    "{count} {type} element(s) outside the class diagram scope: not imported.",
  "uml.generalization-connects-two-classifiers-fix-relationship":
    "A generalization connects two classifiers: fix the relationship before export.",
  "uml.generalization-has-no-name-in":
    "A generalization has no name in UML: its label is retained only for Scalengi.",
  "uml.incompatible-occurrences-element":
    "Incompatible occurrences of element {key}",
  "uml.invalid-2-x-file":
    "Invalid UML 2.x XMI file: no UML model or package found.",
  "uml.invalid-attribute-exported-by-name-only":
    "Invalid attribute exported by name only: {line}",
  "uml.invalid-geometry": "Invalid XMI geometry",
  "uml.invalid-literal-exported-unchanged":
    "Invalid literal exported unchanged: {line}",
  "uml.invalid-multiplicity-ignored": "Invalid multiplicity ignored: {raw}",
  "uml.invalid-operation-exported-by-name-only":
    "Invalid operation exported by name only: {line}",
  "uml.link-to-unsupported-element-ignored":
    "Link to an unsupported element ({value0}): ignored.",
  "uml.link-without-displayed-endpoint-ignored":
    "Link {value0} without a displayed endpoint: ignored.",
  "uml.malformed": "Malformed XMI",
  "uml.model-too-large": "UML model too large",
  "uml.models-found-their-elements-merged":
    "{value0} models found: their elements are merged.",
  "uml.modifier-not-exported-its-reference-not":
    "Modifier {{modifier}} of {where} not exported: its reference is not represented.",
  "uml.nested-too-deeply": "XMI nested too deeply",
  "uml.no-di-diagram-elements-arranged":
    "No UML DI diagram: elements are arranged automatically.",
  "uml.non-binary-association-not-imported":
    "Non-binary association {id}: not imported.",
  "uml.only-diagram-imported-out":
    "Only diagram “{value0}” is imported out of {value1}.",
  "uml.too-large": "XMI too large",
  "uml.view-contains-non-elements-export":
    "The view contains non-UML elements. Export a UML-only view.",
};
