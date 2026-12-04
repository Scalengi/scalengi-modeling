import { DOMParser } from "@xmldom/xmldom";
import {
  diagnostic,
  ModelingError,
  createDocument,
  validateDocument,
  assertXmlInput,
  type DiagramCodec,
  type DiagramDocument,
  type DiagramEdge,
  type DiagramNode,
  type ModelingDiagnostic,
} from "@scalengi/modeling-core";

const NS = "http://www.opengroup.org/xsd/archimate/3.0/";
const XSI = "http://www.w3.org/2001/XMLSchema-instance";
const conceptMap: Record<string, string> = {
  BusinessActor: "business-actor",
  BusinessRole: "role",
  BusinessCollaboration: "collaboration",
  BusinessProcess: "business-process",
  BusinessFunction: "function",
  BusinessService: "service",
  BusinessEvent: "event",
  BusinessObject: "business-object",
  ApplicationComponent: "application-component",
  ApplicationInterface: "application-interface",
  DataObject: "data-object",
  Node: "node",
  Device: "device",
  SystemSoftware: "system-software",
  Artifact: "artifact",
  Path: "path",
  Capability: "capability",
  Resource: "resource",
  ValueStream: "value-stream",
  Goal: "goal",
  Requirement: "requirement",
  Outcome: "outcome",
  WorkPackage: "work-package",
  Plateau: "plateau",
  Grouping: "grouping",
  Location: "location",
  BusinessInterface: "business-interface",
  Product: "product",
  ApplicationCollaboration: "application-collaboration",
  ApplicationProcess: "application-process",
  ApplicationFunction: "application-function",
  ApplicationService: "application-service",
  ApplicationEvent: "application-event",
  TechnologyInterface: "technology-interface",
  TechnologyCollaboration: "technology-collaboration",
  TechnologyProcess: "technology-process",
  TechnologyFunction: "technology-function",
  TechnologyService: "technology-service",
  TechnologyEvent: "technology-event",
  Equipment: "equipment",
  Facility: "facility",
  CommunicationNetwork: "communication-network",
  DistributionNetwork: "distribution-network",
  Material: "material",
  Stakeholder: "stakeholder",
  Driver: "driver",
  Assessment: "assessment",
  Principle: "principle",
  Meaning: "meaning",
  Value: "value",
  CourseOfAction: "course-of-action",
  Deliverable: "deliverable",
};
const legacyType: Record<string, string> = {
  "business-actor": "BusinessActor",
  role: "BusinessRole",
  collaboration: "BusinessCollaboration",
  "business-process": "BusinessProcess",
  process: "BusinessProcess",
  function: "BusinessFunction",
  service: "BusinessService",
  event: "BusinessEvent",
  "business-object": "BusinessObject",
  "application-component": "ApplicationComponent",
  "application-interface": "ApplicationInterface",
  "data-object": "DataObject",
  node: "Node",
  device: "Device",
  "system-software": "SystemSoftware",
  artifact: "Artifact",
  path: "Path",
  capability: "Capability",
  resource: "Resource",
  "value-stream": "ValueStream",
  goal: "Goal",
  requirement: "Requirement",
  outcome: "Outcome",
  "work-package": "WorkPackage",
  plateau: "Plateau",
  grouping: "Grouping",
  location: "Location",
  "business-role": "BusinessRole",
  "business-collaboration": "BusinessCollaboration",
  "business-interface": "BusinessInterface",
  "business-service": "BusinessService",
  "business-function": "BusinessFunction",
  "business-event": "BusinessEvent",
  product: "Product",
  "application-collaboration": "ApplicationCollaboration",
  "application-process": "ApplicationProcess",
  "application-function": "ApplicationFunction",
  "application-service": "ApplicationService",
  "application-event": "ApplicationEvent",
  "technology-interface": "TechnologyInterface",
  "technology-collaboration": "TechnologyCollaboration",
  "technology-process": "TechnologyProcess",
  "technology-function": "TechnologyFunction",
  "technology-service": "TechnologyService",
  "technology-event": "TechnologyEvent",
  equipment: "Equipment",
  facility: "Facility",
  "communication-network": "CommunicationNetwork",
  "distribution-network": "DistributionNetwork",
  material: "Material",
  stakeholder: "Stakeholder",
  driver: "Driver",
  assessment: "Assessment",
  principle: "Principle",
  meaning: "Meaning",
  value: "Value",
  "course-of-action": "CourseOfAction",
  deliverable: "Deliverable",
};
const relations = new Set([
  "Composition",
  "Aggregation",
  "Assignment",
  "Realization",
  "Serving",
  "Access",
  "Influence",
  "Triggering",
  "Flow",
  "Association",
  "Specialization",
]);
const children = (
  parent: globalThis.Element,
  name: string,
): globalThis.Element[] =>
  Array.from(parent.childNodes).filter(
    (n): n is globalThis.Element =>
      n.nodeType === 1 &&
      (n as globalThis.Element).localName === name &&
      (n as globalThis.Element).namespaceURI === NS,
  );
const first = (parent: globalThis.Element, name: string) =>
  children(parent, name)[0];
const value = (parent: globalThis.Element, name: string) =>
  first(parent, name)?.textContent?.trim() ?? "";
const attr = (el: globalThis.Element, name: string) =>
  el.getAttribute(name) ?? "";
const type = (el: globalThis.Element) =>
  (el.getAttributeNS(XSI, "type") ?? "").split(":").at(-1) ?? "";
const esc = (s: string) =>
  s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
const tag = (name: string, content: string) =>
  content ? `<${name}>${esc(content)}</${name}>` : "";
const numeric = (el: globalThis.Element, name: string, fallback: number) => {
  const text = attr(el, name);
  if (!text) return fallback;
  const result = Number(text);
  if (!Number.isFinite(result))
    throw new ModelingError(
      "archimate.invalid-geometry",
      "Géométrie ArchiMate invalide : {name}",
      { name },
    );
  return result;
};

function parse(source: string): globalThis.Element {
  assertXmlInput(source);
  const errors: string[] = [];
  const xml = new DOMParser({
    onError: (_level, message) => errors.push(message),
  }).parseFromString(source, "application/xml");
  const root = xml.documentElement as unknown as globalThis.Element;
  if (
    errors.length ||
    !root ||
    root.localName !== "model" ||
    root.namespaceURI !== NS
  )
    throw new ModelingError(
      "archimate.invalid-open-exchange-3-x",
      "Fichier ArchiMate Open Exchange 3.x invalide",
    );
  return root;
}

export const archimateCodec: DiagramCodec = {
  id: "archimate",
  title: "ArchiMate Open Exchange 3.x",
  extensions: ["xml"],
  mimeType: "application/xml",
  carries: (node) => node.shapeId.startsWith("archimate:"),
  decode: async (source, registry) => {
    const root = parse(source);
    const warnings: ModelingDiagnostic[] = [];
    if (
      /<(?:[A-Za-z_][\w.-]*:)?(?:style|properties|organizations|label|bendpoints)\b/.test(
        source,
      )
    )
      warnings.push(
        diagnostic(
          "archimate.styles-extra-properties-and-model-organization",
          "Styles, propriétés supplémentaires et organisation du modèle ne sont pas conservés par cette première version.",
        ),
      );
    const definitions = new Map<
      string,
      {
        shapeId: string;
        label: string;
        documentation: string;
        originalType: string;
      }
    >();
    for (const el of children(first(root, "elements") ?? root, "element")) {
      const id = attr(el, "identifier"),
        originalType = type(el),
        mapped = conceptMap[originalType];
      if (!id || definitions.has(id))
        throw new ModelingError(
          "archimate.missing-or-duplicate-concept-identifier",
          "Identifiant de concept ArchiMate absent ou dupliqué",
        );
      if (!mapped || !registry.has(`archimate:${mapped}`))
        throw new ModelingError(
          "archimate.unsupported-concept",
          "Concept ArchiMate non pris en charge : {value0}",
          { value0: originalType || id },
        );
      if (legacyType[mapped] !== originalType)
        warnings.push(
          diagnostic(
            "archimate.converted-to-4-concept",
            "{originalType} converti en concept ArchiMate 4 ({mapped}).",
            { originalType, mapped },
          ),
        );
      definitions.set(id, {
        shapeId: `archimate:${mapped}`,
        label: value(el, "name"),
        documentation: value(el, "documentation"),
        originalType,
      });
    }
    const relationships = new Map<
      string,
      {
        source: string;
        target: string;
        kind: string;
        label: string;
        documentation: string;
      }
    >();
    for (const el of children(
      first(root, "relationships") ?? root,
      "relationship",
    )) {
      const id = attr(el, "identifier"),
        kind = type(el);
      if (!id || relationships.has(id) || !relations.has(kind))
        throw new ModelingError(
          "archimate.unknown-or-duplicate-relationship",
          "Relation ArchiMate inconnue ou dupliquée : {value0}",
          { value0: id || kind },
        );
      const from = attr(el, "source"),
        to = attr(el, "target");
      if (!definitions.has(from) || !definitions.has(to))
        throw new ModelingError(
          "archimate.relationship-refers-to-missing-concept-or",
          "Relation {id} vers un concept absent ou une autre relation non prise en charge",
          { id },
        );
      relationships.set(id, {
        source: from,
        target: to,
        kind,
        label: value(el, "name"),
        documentation: value(el, "documentation"),
      });
    }
    const view = first(first(root, "views") ?? root, "diagrams");
    const diagrams = view ? children(view, "view") : [];
    if (diagrams.length > 1)
      warnings.push(
        diagnostic(
          "archimate.only-first-view-imported",
          "Seule la première vue sur {value0} est importée.",
          { value0: diagrams.length },
        ),
      );
    if (!diagrams.length)
      warnings.push(
        diagnostic(
          "archimate.no-view-found-automatic-layout-was",
          "Aucune vue trouvée : une disposition automatique a été créée.",
        ),
      );
    const selected = diagrams[0];
    const nodes: DiagramNode[] = [],
      edges: DiagramEdge[] = [];
    const occurrences = new Map<string, string>();
    const occupied = new Set<string>();
    const addViewNode = (
      el: globalThis.Element,
      offset = { x: 0, y: 0 },
      depth = 0,
    ) => {
      if (depth > 32 || nodes.length > 10000)
        throw new ModelingError(
          "archimate.view-too-large",
          "Vue ArchiMate trop grande",
        );
      const ref = attr(el, "elementRef"),
        definition = definitions.get(ref);
      if (!definition)
        throw new ModelingError(
          "archimate.unknown-view-reference",
          "Référence de vue inconnue : {ref}",
          { ref },
        );
      const id = attr(el, "identifier");
      if (!id || occupied.has(id))
        throw new ModelingError(
          "archimate.missing-or-duplicate-view-identifier",
          "Identifiant de vue absent ou dupliqué",
        );
      occupied.add(id);
      const x = offset.x + numeric(el, "x", 0),
        y = offset.y + numeric(el, "y", 0);
      nodes.push({
        id,
        shapeId: definition.shapeId,
        label: definition.label,
        position: { x, y },
        size: { width: numeric(el, "w", 150), height: numeric(el, "h", 68) },
        properties: {
          "archimate:elementRef": ref,
          "archimate:originalType": definition.originalType,
          ...(definition.documentation
            ? { "archimate:documentation": definition.documentation }
            : {}),
        },
      });
      if (!occurrences.has(ref)) occurrences.set(ref, id);
      for (const nested of children(el, "node"))
        addViewNode(nested, { x, y }, depth + 1);
    };
    if (selected) for (const el of children(selected, "node")) addViewNode(el);
    for (const [ref, definition] of definitions)
      if (!occurrences.has(ref)) {
        const index = nodes.length;
        const id = occupied.has(ref) ? `occ-${index}-${ref}` : ref;
        occupied.add(id);
        nodes.push({
          id,
          shapeId: definition.shapeId,
          label: definition.label,
          position: {
            x: 80 + (index % 5) * 220,
            y: 80 + Math.floor(index / 5) * 130,
          },
          size: { width: 150, height: 68 },
          properties: {
            "archimate:elementRef": ref,
            "archimate:originalType": definition.originalType,
            ...(definition.documentation
              ? { "archimate:documentation": definition.documentation }
              : {}),
          },
        });
        occurrences.set(ref, id);
      }
    const viewConnections = selected ? children(selected, "connection") : [];
    for (const el of viewConnections) {
      const ref = attr(el, "relationshipRef"),
        relation = relationships.get(ref);
      if (!relation)
        throw new ModelingError(
          "archimate.unknown-relationship-reference",
          "Référence de relation inconnue : {ref}",
          { ref },
        );
      const from = attr(el, "source"),
        to = attr(el, "target");
      if (!occupied.has(from) || !occupied.has(to))
        throw new ModelingError(
          "archimate.unknown-connection-endpoint",
          "Extrémité de connexion inconnue : {ref}",
          { ref },
        );
      edges.push({
        id: attr(el, "identifier") || ref,
        sourceNodeId: from,
        targetNodeId: to,
        kind: "archimate",
        label: relation.label,
        properties: {
          "archimate:relationship": relation.kind,
          "archimate:relationshipRef": ref,
          ...(relation.documentation
            ? { "archimate:documentation": relation.documentation }
            : {}),
        },
      });
    }
    const viewed = new Set(
      viewConnections.map((el) => attr(el, "relationshipRef")),
    );
    for (const [ref, relation] of relationships)
      if (!viewed.has(ref)) {
        edges.push({
          id: occupied.has(ref) ? `edge-${ref}` : ref,
          sourceNodeId: occurrences.get(relation.source)!,
          targetNodeId: occurrences.get(relation.target)!,
          kind: "archimate",
          label: relation.label,
          properties: {
            "archimate:relationship": relation.kind,
            "archimate:relationshipRef": ref,
            ...(relation.documentation
              ? { "archimate:documentation": relation.documentation }
              : {}),
          },
        });
        warnings.push(
          diagnostic(
            "archimate.relationship-added-to-view-because-it",
            "Relation {ref} ajoutée à la vue car elle n'y figurait pas.",
            { ref },
          ),
        );
      }
    const doc: DiagramDocument = {
      ...createDocument(value(root, "name") || "Modèle ArchiMate"),
      id: attr(root, "identifier") || crypto.randomUUID(),
      nodes,
      edges,
    };
    validateDocument(doc, registry);
    return { value: doc, warnings };
  },
  encode: async (document, registry) => {
    validateDocument(document, registry);
    if (document.nodes.some((node) => !node.shapeId.startsWith("archimate:")))
      throw new ModelingError(
        "archimate.view-contains-non-elements-export",
        "La vue contient des éléments non ArchiMate. Exportez une vue ArchiMate seule.",
      );
    const byRef = new Map<string, DiagramNode>();
    for (const node of document.nodes) {
      const ref = String(node.properties["archimate:elementRef"] || node.id);
      const existing = byRef.get(ref);
      if (
        existing &&
        (existing.shapeId !== node.shapeId || existing.label !== node.label)
      )
        throw new ModelingError(
          "archimate.incompatible-occurrences-concept",
          "Occurrences incompatibles du concept {ref}",
          { ref },
        );
      byRef.set(ref, existing ?? node);
    }
    const refFor = (id: string) => {
      const node = document.nodes.find((n) => n.id === id)!;
      return String(node.properties["archimate:elementRef"] || node.id);
    };
    const definitions = [...byRef].map(([ref, node]) => {
      const key = node.shapeId.slice("archimate:".length);
      const preferred = String(node.properties["archimate:originalType"] || "");
      const legacy =
        preferred && conceptMap[preferred] === key
          ? preferred
          : legacyType[key];
      if (!legacy)
        throw new ModelingError(
          "archimate.4-concept-without-open-exchange",
          "Concept ArchiMate 4 sans équivalent Open Exchange 3.x : {key}",
          { key },
        );
      return `<element identifier="${esc(ref)}" xsi:type="${legacy}">${tag("name", node.label)}${tag("documentation", String(node.properties["archimate:documentation"] || ""))}</element>`;
    });
    const relationIds = new Map<string, DiagramEdge>();
    for (const edge of document.edges) {
      const relation = String(
        edge.properties["archimate:relationship"] || "Association",
      );
      if (!relations.has(relation))
        throw new ModelingError(
          "archimate.unsupported-relationship",
          "Relation ArchiMate non prise en charge : {relation}",
          { relation },
        );
      const ref = String(
        edge.properties["archimate:relationshipRef"] || edge.id,
      );
      const existing = relationIds.get(ref);
      if (
        existing &&
        (refFor(existing.sourceNodeId) !== refFor(edge.sourceNodeId) ||
          refFor(existing.targetNodeId) !== refFor(edge.targetNodeId) ||
          String(
            existing.properties["archimate:relationship"] || "Association",
          ) !== relation)
      )
        throw new ModelingError(
          "archimate.inconsistent-relationship",
          "Relation {ref} incohérente",
          { ref },
        );
      relationIds.set(ref, existing ?? edge);
    }
    const relationships = [...relationIds].map(
      ([ref, edge]) =>
        `<relationship identifier="${esc(ref)}" source="${esc(refFor(edge.sourceNodeId))}" target="${esc(refFor(edge.targetNodeId))}" xsi:type="${esc(String(edge.properties["archimate:relationship"] || "Association"))}">${tag("name", edge.label)}${tag("documentation", String(edge.properties["archimate:documentation"] || ""))}</relationship>`,
    );
    const viewNodes = document.nodes.map(
      (node) =>
        `<node identifier="${esc(node.id)}" elementRef="${esc(refFor(node.id))}" x="${node.position.x}" y="${node.position.y}" w="${node.size.width}" h="${node.size.height}" xsi:type="Element"/>`,
    );
    const viewEdges = document.edges.map(
      (edge) =>
        `<connection identifier="${esc(edge.id)}" relationshipRef="${esc(String(edge.properties["archimate:relationshipRef"] || edge.id))}" source="${esc(edge.sourceNodeId)}" target="${esc(edge.targetNodeId)}" xsi:type="Relationship"/>`,
    );
    const xml = `<?xml version="1.0" encoding="UTF-8"?><model xmlns="${NS}" xmlns:xsi="${XSI}" identifier="${esc(document.id)}">${tag("name", document.title)}<elements>${definitions.join("")}</elements><relationships>${relationships.join("")}</relationships><views><diagrams><view identifier="view-${esc(document.id)}" xsi:type="Diagram">${tag("name", document.title)}${viewNodes.join("")}${viewEdges.join("")}</view></diagrams></views></model>`;
    return {
      value: xml,
      warnings: [
        diagnostic(
          "archimate.open-exchange-3-x-export",
          "Export Open Exchange 3.x : les concepts ArchiMate 4 sont projetés vers des types 3.x pour Archi.",
        ),
      ],
    };
  },
};
