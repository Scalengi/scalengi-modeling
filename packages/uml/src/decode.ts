import {
  ModelingError,
  diagnostic,
  createDocument,
  relativeAnchor,
  validateDocument,
  validAnchor,
  validWaypoints,
  type DiagramDocument,
  type DiagramEdge,
  type DiagramNode,
  type ElementStyle,
  type Point,
  type PropertyValue,
  type ShapeRegistry,
  uniqueDiagnostics,
  type ModelingDiagnostic,
} from "@scalengi/modeling-core";
import {
  formatUmlAttribute,
  formatUmlMultiplicity,
  formatUmlOperation,
  umlKeys,
  umlVisibilitySymbol,
  type UmlAttribute,
  type UmlMultiplicity,
  type UmlOperation,
  type UmlParameter,
  type UmlRelationshipType,
  type UmlVisibility,
} from "@scalengi/modeling-libraries";
import {
  EXTENDER,
  MAX_DEPTH,
  bool,
  elementChildren,
  finite,
  isUmlDiNamespace,
  isUmlNamespace,
  isXmiNamespace,
  metaclass,
  parseXml,
  property,
  references,
  typePrefixNamespace,
  value,
  xmiAttr,
  type El,
} from "./xml.js";

const shapeOfMetaclass: Record<string, string> = {
  Class: "uml:class",
  Interface: "uml:interface",
  Enumeration: "uml:enumeration",
  DataType: "uml:data-type",
  PrimitiveType: "uml:primitive-type",
  Package: "uml:package",
  Model: "uml:package",
  Comment: "uml:comment",
};
const relationshipMetaclasses = new Set([
  "Association",
  "Generalization",
  "InterfaceRealization",
  "Realization",
  "Dependency",
  "Usage",
  "Abstraction",
]);
const featureMetaclasses = new Set([
  "Property",
  "Operation",
  "Parameter",
  "EnumerationLiteral",
]);
/**
 * Metaclass of a UML element. XMI omits `xmi:type` when it equals the
 * declared type of the property (Eclipse UML2 does), so those are inferred.
 */
const implicitTypes: Record<string, string> = {
  generalization: "Generalization",
  interfaceRealization: "InterfaceRealization",
  ownedComment: "Comment",
  ownedAttribute: "Property",
  ownedEnd: "Property",
  ownedOperation: "Operation",
  ownedParameter: "Parameter",
  ownedLiteral: "EnumerationLiteral",
};
function umlType(el: El): string | undefined {
  if (xmiAttr(el, "type"))
    return isUmlNamespace(typePrefixNamespace(el)) ? metaclass(el) : undefined;
  if (isUmlNamespace(el.namespaceURI)) return el.localName;
  return el.namespaceURI ? undefined : implicitTypes[el.localName];
}
const visibilities = new Set(["public", "private", "protected", "package"]);
const MAX_TEXT = 1000;

type Element = {
  id: string;
  el: El;
  metaclass: string;
  owner?: string;
};
type Presentation = {
  id?: string;
  elementId?: string;
  kind?: string;
  label?: string;
  style?: ElementStyle;
  waypoints?: Point[];
  sourceAnchor?: { x: number; y: number };
  targetAnchor?: { x: number; y: number };
  sourcePort?: string;
  targetPort?: string;
  properties?: Record<string, PropertyValue>;
};

/** Scalengi presentation data in an `xmi:Extension`; anything malformed is ignored. */
function presentation(el: El): Presentation {
  for (const child of elementChildren(el)) {
    if (
      child.localName !== "Extension" ||
      !isXmiNamespace(child.namespaceURI) ||
      child.getAttribute("extender") !== EXTENDER
    )
      continue;
    const data = property(child, "presentation")[0]?.getAttribute("data");
    if (!data || data.length > 50_000) return {};
    try {
      const parsed = JSON.parse(data) as unknown;
      if (
        typeof parsed !== "object" ||
        parsed === null ||
        Array.isArray(parsed)
      )
        return {};
      const p = parsed as Record<string, unknown>;
      const record = (v: unknown) =>
        typeof v === "object" && v !== null && !Array.isArray(v)
          ? (v as Record<string, never>)
          : undefined;
      const str = (v: unknown) => (typeof v === "string" ? v : undefined);
      return {
        id: str(p.id),
        elementId: str(p.elementId),
        kind: str(p.kind),
        label: str(p.label),
        style: record(p.style),
        waypoints: validWaypoints(p.waypoints)
          ? (p.waypoints as Point[])
          : undefined,
        sourceAnchor: validAnchor(p.sourceAnchor)
          ? (p.sourceAnchor as Point)
          : undefined,
        targetAnchor: validAnchor(p.targetAnchor)
          ? (p.targetAnchor as Point)
          : undefined,
        sourcePort: str(p.sourcePort),
        targetPort: str(p.targetPort),
        properties: record(p.properties),
      };
    } catch {
      return {};
    }
  }
  return {};
}

const clip = (text: string) => text.slice(0, MAX_TEXT);

export function decodeXmi(
  source: string,
  registry: ShapeRegistry,
): { value: DiagramDocument; warnings: ModelingDiagnostic[] } {
  const root = parseXml(source);
  const warnings: ModelingDiagnostic[] = [];
  const isXmiRoot =
    root.localName === "XMI" && isXmiNamespace(root.namespaceURI);
  const tops = isXmiRoot ? elementChildren(root) : [root];
  const models = tops.filter(
    (el) =>
      isUmlNamespace(typePrefixNamespace(el)) &&
      ["Model", "Package", "Profile"].includes(metaclass(el)),
  );
  if (!models.length)
    throw new ModelingError(
      "uml.invalid-2-x-file",
      "Fichier XMI UML 2.x invalide : aucun modèle ou paquetage UML trouvé.",
    );
  if (models.length > 1)
    warnings.push(
      diagnostic(
        "uml.models-found-their-elements-merged",
        "{value0} modèles trouvés : leurs éléments sont réunis.",
        { value0: models.length },
      ),
    );

  // Index every identified element of the UML models.
  const elements = new Map<string, Element>();
  const skipped = new Map<string, number>();
  const diagrams: El[] = [];
  const walk = (el: El, owner: string | undefined, depth: number) => {
    if (depth > MAX_DEPTH)
      throw new ModelingError("uml.nested-too-deeply", "XMI trop profond");
    const ns = typePrefixNamespace(el);
    if (isUmlDiNamespace(ns) && /Diagram$/.test(metaclass(el))) {
      diagrams.push(el);
      return;
    }
    const type = umlType(el);
    if (!type) return;
    const id = xmiAttr(el, "id");
    if (id) {
      if (elements.has(id))
        throw new ModelingError(
          "uml.duplicate-identifier",
          "Identifiant XMI dupliqué : {id}",
          { id },
        );
      elements.set(id, { id, el, metaclass: type, owner });
    }
    if (
      depth > 0 &&
      !shapeOfMetaclass[type] &&
      !relationshipMetaclasses.has(type) &&
      !featureMetaclasses.has(type) &&
      !/^(Literal|Opaque|Instance)/.test(type)
    )
      skipped.set(type, (skipped.get(type) ?? 0) + 1);
    const container = depth === 0 || type === "Package" || type === "Model";
    for (const child of elementChildren(el))
      walk(child, container ? id : owner, depth + 1);
  };
  for (const model of models) walk(model, undefined, 0);
  for (const top of tops)
    if (
      !models.includes(top) &&
      isUmlDiNamespace(typePrefixNamespace(top)) &&
      /Diagram$/.test(metaclass(top))
    )
      diagrams.push(top);
  for (const [type, count] of skipped)
    if (!["Comment"].includes(type))
      warnings.push(
        diagnostic(
          "uml.element-s-outside-class-diagram-scope",
          "{count} élément(s) {type} hors du périmètre diagramme de classes : non importés.",
          { count, type },
        ),
      );

  const nameOf = (id: string) =>
    clip((elements.get(id)?.el.getAttribute("name") ?? "").trim());
  const typeName = (el: El): string | undefined => {
    const ref = references(el, "type")[0];
    if (!ref) return undefined;
    if (ref.external || !elements.has(ref.id)) {
      // External library: keep the fragment (`…PrimitiveTypes.xmi#Integer`).
      const fragment = ref.id.split(/[/.]/).at(-1) ?? ref.id;
      return fragment.replace(/^EAJava_|^EAnone_/, "") || undefined;
    }
    return nameOf(ref.id) || undefined;
  };
  const multiplicityOf = (el: El): UmlMultiplicity | undefined => {
    const lowerEl = property(el, "lowerValue")[0];
    const upperEl = property(el, "upperValue")[0];
    if (!lowerEl && !upperEl) return undefined;
    const read = (e: El | undefined, fallback: number | "*") => {
      if (!e) return fallback;
      const raw = (e.getAttribute("value") ?? "").trim();
      if (raw === "*" || raw === "-1") return "*";
      if (raw === "") return 0;
      const n = Number(raw);
      return Number.isInteger(n) && n >= 0 && n < 1e9 ? n : fallback;
    };
    const lower = read(lowerEl, 1);
    const upper = read(upperEl, 1);
    return {
      lower: lower === "*" ? 0 : lower,
      upper,
    };
  };
  const visibility = (el: El): UmlVisibility | undefined => {
    const v = el.getAttribute("visibility") ?? "";
    return visibilities.has(v) ? (v as UmlVisibility) : undefined;
  };
  const defaultOf = (el: El): string | undefined => {
    const d = property(el, "defaultValue")[0];
    if (!d) return undefined;
    const type = metaclass(d);
    const raw = d.getAttribute("value");
    switch (type) {
      case "LiteralString":
        return `"${raw ?? ""}"`;
      case "LiteralInteger":
      case "LiteralUnlimitedNatural":
        return raw ?? "0";
      case "LiteralReal":
        return raw ?? "0.0";
      case "LiteralBoolean":
        return raw === "true" ? "true" : "false";
      case "LiteralNull":
        return "null";
      case "InstanceValue": {
        const ref = references(d, "instance")[0];
        return ref ? nameOf(ref.id) || undefined : undefined;
      }
      default: {
        const body = value(d, "body")?.trim();
        return body || raw?.trim() || undefined;
      }
    }
  };
  const modifiers = (el: El, kind: "property" | "operation") => {
    const result: string[] = [];
    if (kind === "operation") {
      if (bool(el, "isQuery")) result.push("query");
      return result;
    }
    if (bool(el, "isReadOnly")) result.push("readOnly");
    if (bool(el, "isOrdered")) result.push("ordered");
    if (bool(el, "isUnique") === false) result.push("nonunique");
    if (bool(el, "isID")) result.push("id");
    if (bool(el, "isDerivedUnion")) result.push("union");
    return result;
  };
  const attributeLine = (el: El): string => {
    const name = (el.getAttribute("name") ?? "").trim() || "attribut";
    const attr: UmlAttribute = {
      ...(visibility(el) ? { visibility: visibility(el)! } : {}),
      isStatic: bool(el, "isStatic") === true,
      isDerived: bool(el, "isDerived") === true,
      name,
      modifiers: modifiers(el, "property"),
    };
    const type = typeName(el);
    if (type) attr.type = type;
    const m = multiplicityOf(el);
    if (m) attr.multiplicity = m;
    const d = defaultOf(el);
    if (d) attr.defaultValue = d;
    return formatUmlAttribute(attr);
  };
  const operationLine = (el: El): string => {
    const parameters: UmlParameter[] = [];
    let returnType: string | undefined;
    let returnMultiplicity: UmlMultiplicity | undefined;
    for (const p of property(el, "ownedParameter")) {
      const direction = p.getAttribute("direction") ?? "";
      if (direction === "return") {
        returnType = typeName(p) ?? returnType;
        returnMultiplicity = multiplicityOf(p);
        continue;
      }
      const parameter: UmlParameter = {
        name: (p.getAttribute("name") ?? "").trim() || "param",
      };
      if (direction === "in" || direction === "out" || direction === "inout")
        parameter.direction = direction;
      const type = typeName(p);
      if (type) parameter.type = type;
      const m = multiplicityOf(p);
      if (m) parameter.multiplicity = m;
      const d = defaultOf(p);
      if (d) parameter.defaultValue = d;
      parameters.push(parameter);
    }
    const op: UmlOperation = {
      ...(visibility(el) ? { visibility: visibility(el)! } : {}),
      isStatic: bool(el, "isStatic") === true,
      isAbstract: bool(el, "isAbstract") === true,
      name: (el.getAttribute("name") ?? "").trim() || "operation",
      parameters,
      ...(returnType ? { returnType } : {}),
      ...(returnType && returnMultiplicity ? { returnMultiplicity } : {}),
      modifiers: modifiers(el, "operation"),
    };
    return formatUmlOperation(op);
  };
  const bodyOf = (comment: El) => clip((value(comment, "body") ?? "").trim());

  /** Node properties read from a classifier, package or comment. */
  const propertiesOf = (element: Element): Record<string, PropertyValue> => {
    const el = element.el;
    const result: Record<string, PropertyValue> = {};
    const docs = property(el, "ownedComment")
      .filter((c) => {
        const annotated = references(c, "annotatedElement");
        return (
          !annotated.length ||
          (annotated.length === 1 && annotated[0]!.id === element.id)
        );
      })
      .map(bodyOf)
      .filter(Boolean);
    if (docs.length) result[umlKeys.documentation] = clip(docs.join("\n\n"));
    if (element.metaclass === "Package" || element.metaclass === "Model")
      return result;
    if (bool(el, "isAbstract") && element.metaclass === "Class")
      result[umlKeys.isAbstract] = true;
    const attributes = property(el, "ownedAttribute")
      .filter(
        (a) =>
          !a.getAttribute("association") &&
          !references(a, "association").length,
      )
      .map(attributeLine);
    if (attributes.length)
      result[umlKeys.attributes] = clip(attributes.join("\n"));
    const operations = property(el, "ownedOperation").map(operationLine);
    if (operations.length)
      result[umlKeys.operations] = clip(operations.join("\n"));
    if (element.metaclass === "Enumeration") {
      const literals = property(el, "ownedLiteral")
        .map((l) => (l.getAttribute("name") ?? "").trim())
        .filter(Boolean);
      if (literals.length) result[umlKeys.literals] = clip(literals.join("\n"));
    }
    return result;
  };

  // Relationships: endpoints in model terms.
  type Relation = {
    id: string;
    kind: UmlRelationshipType | "Comment";
    source: string;
    target: string;
    name: string;
    properties: Record<string, PropertyValue>;
  };
  const relationOf = (element: Element): Relation[] => {
    const el = element.el;
    const name = clip((el.getAttribute("name") ?? "").trim());
    const first = (n: string) => references(el, n)[0]?.id ?? "";
    switch (element.metaclass) {
      case "Generalization":
        return [
          {
            id: element.id,
            kind: "Generalization",
            source: xmiAttr(el.parentNode as El, "id"),
            target: first("general"),
            name: "",
            properties: { [umlKeys.relationship]: "Generalization" },
          },
        ];
      case "InterfaceRealization":
        return [
          {
            id: element.id,
            kind: "Realization",
            source:
              first("implementingClassifier") ||
              first("client") ||
              xmiAttr(el.parentNode as El, "id"),
            target: first("contract") || first("supplier"),
            name,
            properties: { [umlKeys.relationship]: "Realization" },
          },
        ];
      case "Realization":
      case "Dependency":
      case "Usage":
      case "Abstraction": {
        const clients = references(el, "client"),
          suppliers = references(el, "supplier");
        if (clients.length > 1 || suppliers.length > 1)
          warnings.push(
            diagnostic(
              "uml.dependency-has-multiple-clients-or-suppliers",
              "Dépendance {id} à plusieurs clients ou fournisseurs : seuls les premiers sont tracés.",
              { id: element.id },
            ),
          );
        const kind =
          element.metaclass === "Abstraction"
            ? "Dependency"
            : element.metaclass;
        if (element.metaclass === "Abstraction")
          warnings.push(
            diagnostic(
              "uml.abstraction-imported-as-dependency",
              "Abstraction {id} importée comme dépendance.",
              { id: element.id },
            ),
          );
        return [
          {
            id: element.id,
            kind: kind as UmlRelationshipType,
            source: clients[0]?.id ?? "",
            target: suppliers[0]?.id ?? "",
            name,
            properties: { [umlKeys.relationship]: kind },
          },
        ];
      }
      case "Association": {
        const ends = references(el, "memberEnd").map((r) => r.id);
        if (ends.length !== 2) {
          warnings.push(
            diagnostic(
              "uml.non-binary-association-not-imported",
              "Association {id} non binaire : non importée.",
              { id: element.id },
            ),
          );
          return [];
        }
        const navigableOwned = new Set(
          references(el, "navigableOwnedEnd").map((r) => r.id),
        );
        const endInfo = (id: string) => {
          const end = elements.get(id);
          if (!end) return undefined;
          const type = references(end.el, "type")[0]?.id ?? "";
          const ownedByAssociation = (end.el.parentNode as El | null) === el;
          return {
            el: end.el,
            type,
            navigable: !ownedByAssociation || navigableOwned.has(id),
            aggregation: end.el.getAttribute("aggregation") ?? "none",
          };
        };
        let a = endInfo(ends[0]!),
          b = endInfo(ends[1]!);
        if (!a || !b) {
          warnings.push(
            diagnostic(
              "uml.association-endpoint-missing",
              "Extrémité d’association {id} absente.",
              { id: element.id },
            ),
          );
          return [];
        }
        // memberEnd[0] is typed by the source; the part end carries the aggregation.
        if (a.aggregation !== "none" && b.aggregation === "none")
          [a, b] = [b, a];
        const role = (e: typeof a) => {
          const n = (e.el.getAttribute("name") ?? "").trim();
          const v = visibility(e.el);
          return n
            ? `${v ? umlVisibilitySymbol[v] : ""}${bool(e.el, "isDerived") ? "/" : ""}${n}`
            : "";
        };
        const mult = (e: typeof a) => {
          const m = multiplicityOf(e.el);
          return m ? formatUmlMultiplicity(m) : "";
        };
        const kind: UmlRelationshipType =
          b.aggregation === "composite"
            ? "Composition"
            : b.aggregation === "shared"
              ? "Aggregation"
              : "Association";
        const props: Record<string, PropertyValue> = {
          [umlKeys.relationship]: kind,
        };
        const put = (key: string, v: string | boolean) => {
          if (v) props[key] = v;
        };
        put(umlKeys.sourceRole, role(a));
        put(umlKeys.sourceMultiplicity, mult(a));
        put(umlKeys.sourceNavigable, a.navigable);
        put(umlKeys.targetRole, role(b));
        put(umlKeys.targetMultiplicity, mult(b));
        put(umlKeys.targetNavigable, b.navigable);
        return [
          {
            id: element.id,
            kind,
            source: a.type,
            target: b.type,
            name,
            properties: props,
          },
        ];
      }
    }
    return [];
  };
  const relations = new Map<string, Relation>();
  for (const element of elements.values())
    for (const relation of relationOf(element))
      relations.set(relation.id, relation);

  const nodes: DiagramNode[] = [];
  const edges: DiagramEdge[] = [];
  const nodeIds = new Set<string>();
  const occurrences = new Map<string, string>(); // element id → first node id
  const fresh = (preferred: string) => {
    let id = preferred.slice(0, 120) || "element",
      n = 2;
    while (nodeIds.has(id)) id = `${preferred.slice(0, 100)}-${n++}`;
    nodeIds.add(id);
    return id;
  };
  const makeNode = (
    element: Element,
    id: string,
    bounds: { x: number; y: number; width: number; height: number },
    extra: Presentation,
    parentId?: string,
  ) => {
    const shapeId = shapeOfMetaclass[element.metaclass]!;
    const node: DiagramNode = {
      id,
      shapeId,
      label:
        element.metaclass === "Comment"
          ? bodyOf(element.el).slice(0, 300)
          : nameOf(element.id).slice(0, 300),
      position: { x: bounds.x, y: bounds.y },
      size: {
        width: Math.max(24, bounds.width),
        height: Math.max(24, bounds.height),
      },
      properties: {
        ...(extra.properties ?? {}),
        ...propertiesOf(element),
      },
      ...(parentId ? { parentId } : {}),
      ...(extra.style ? { style: extra.style } : {}),
    };
    // Scalengi files say which occurrences carried an explicit element id;
    // other files keep the XMI id whenever it differs from the node id.
    const elementId = extra.id !== undefined ? extra.elementId : element.id;
    if (elementId && elementId !== id)
      node.properties[umlKeys.elementId] = elementId.slice(0, 1000);
    nodes.push(node);
    if (!occurrences.has(element.id)) occurrences.set(element.id, id);
    return node;
  };

  // Diagram: the first class diagram, else the first diagram.
  const diagram =
    diagrams.find((d) => metaclass(d) === "UMLClassDiagram") ?? diagrams[0];
  if (diagrams.length > 1)
    warnings.push(
      diagnostic(
        "uml.only-diagram-imported-out",
        "Seul le diagramme « {value0} » est importé sur {value1}.",
        {
          value0: diagram!.getAttribute("name") ?? "",
          value1: diagrams.length,
        },
      ),
    );
  const shapeToNode = new Map<string, string>();
  let documentId: string | undefined;
  if (diagram) {
    documentId = presentation(diagram).id;
    const visitShape = (
      el: El,
      parentNode: string | undefined,
      depth: number,
    ) => {
      if (depth > MAX_DEPTH)
        throw new ModelingError(
          "uml.diagram-nested-too-deeply",
          "Diagramme XMI trop profond",
        );
      for (const child of property(el, "ownedElement").concat(
        property(el, "compartment"),
        property(el, "elementInCompartment"),
      )) {
        const type = metaclass(child);
        if (type === "UMLEdge") continue;
        const ref = references(child, "modelElement")[0]?.id;
        const element = ref ? elements.get(ref) : undefined;
        const bounds = property(child, "bounds")[0];
        if (
          element &&
          bounds &&
          shapeOfMetaclass[element.metaclass] &&
          /Shape$/.test(type)
        ) {
          const extra = presentation(child);
          const shapeId = xmiAttr(child, "id");
          const id = fresh(extra.id ?? (shapeId || element.id));
          // A member drawn inside its package's shape stays inside it.
          const parent =
            parentNode &&
            nodes.find((n) => n.id === parentNode)?.shapeId === "uml:package"
              ? parentNode
              : undefined;
          makeNode(
            element,
            id,
            {
              x: finite(bounds.getAttribute("x"), 0),
              y: finite(bounds.getAttribute("y"), 0),
              width: finite(bounds.getAttribute("width"), 160),
              height: finite(bounds.getAttribute("height"), 80),
            },
            extra,
            parent,
          );
          if (shapeId) shapeToNode.set(shapeId, id);
          visitShape(child, id, depth + 1);
        } else if (!/Label$/.test(type))
          visitShape(child, parentNode, depth + 1);
      }
    };
    visitShape(diagram, undefined, 0);
    // Packages drawn around members that the file did not nest.
    for (const node of nodes) {
      if (node.parentId) continue;
      const element = [...occurrences].find(([, n]) => n === node.id)?.[0];
      const owner = element ? elements.get(element)?.owner : undefined;
      const parent = owner ? occurrences.get(owner) : undefined;
      const box = parent ? nodes.find((n) => n.id === parent) : undefined;
      if (
        box &&
        box.shapeId === "uml:package" &&
        node.position.x >= box.position.x &&
        node.position.y >= box.position.y &&
        node.position.x + node.size.width <= box.position.x + box.size.width &&
        node.position.y + node.size.height <= box.position.y + box.size.height
      )
        node.parentId = box.id;
    }
  } else {
    warnings.push(
      diagnostic(
        "uml.no-di-diagram-elements-arranged",
        "Aucun diagramme UML DI : les éléments sont disposés automatiquement.",
      ),
    );
    let index = 0;
    for (const element of elements.values()) {
      if (
        !shapeOfMetaclass[element.metaclass] ||
        !element.owner ||
        element.metaclass === "Model"
      )
        continue;
      // Documentation comments stay properties of their element.
      if (element.metaclass === "Comment") {
        const annotated = references(element.el, "annotatedElement");
        const ownerId = xmiAttr(element.el.parentNode as El, "id");
        if (
          !annotated.length ||
          (annotated.length === 1 && annotated[0]!.id === ownerId)
        )
          continue;
      }
      makeNode(
        element,
        fresh(element.id),
        {
          x: 40 + (index % 4) * 260,
          y: 40 + Math.floor(index / 4) * 200,
          width: element.metaclass === "Comment" ? 180 : 200,
          height: element.metaclass === "Comment" ? 80 : 128,
        },
        {},
      );
      index++;
      if (nodes.length >= 10_000)
        throw new ModelingError("uml.model-too-large", "Modèle UML trop grand");
    }
  }

  // Edges drawn in the diagram, then (without a diagram) every relationship.
  const edgeIds = new Set<string>();
  const freshEdge = (preferred: string) => {
    let id = preferred.slice(0, 120) || "relation",
      n = 2;
    while (edgeIds.has(id) || nodeIds.has(id))
      id = `${preferred.slice(0, 100)}-${n++}`;
    edgeIds.add(id);
    return id;
  };
  const addEdge = (
    relation: Relation,
    sourceNode: string,
    targetNode: string,
    extra: Presentation,
    id: string,
    points: Point[],
  ) => {
    const source = nodes.find((n) => n.id === sourceNode)!,
      target = nodes.find((n) => n.id === targetNode)!;
    const edge: DiagramEdge = {
      id,
      sourceNodeId: sourceNode,
      targetNodeId: targetNode,
      kind: extra.kind ?? "default",
      label: (extra.label ?? relation.name).slice(0, 300),
      properties: { ...(extra.properties ?? {}), ...relation.properties },
      ...(extra.style ? { style: extra.style } : {}),
    };
    if (relation.kind === "Comment")
      delete edge.properties[umlKeys.relationship];
    const elementId = extra.id !== undefined ? extra.elementId : relation.id;
    if (relation.kind !== "Comment" && elementId && elementId !== id)
      edge.properties[umlKeys.elementId] = elementId;
    if (extra.id !== undefined) {
      if (extra.waypoints) edge.waypoints = extra.waypoints;
      if (extra.sourceAnchor) edge.sourceAnchor = extra.sourceAnchor;
      if (extra.targetAnchor) edge.targetAnchor = extra.targetAnchor;
      if (extra.sourcePort) edge.sourcePort = extra.sourcePort;
      if (extra.targetPort) edge.targetPort = extra.targetPort;
    } else if (points.length >= 2) {
      // Other tools: keep the drawn polyline and where it meets each shape.
      const inner = points.slice(1, -1).slice(0, 64);
      if (inner.length) edge.waypoints = inner;
      const clamp = (a: { x: number; y: number }) => ({
        x: Math.min(1, Math.max(0, Math.round(a.x * 1000) / 1000)),
        y: Math.min(1, Math.max(0, Math.round(a.y * 1000) / 1000)),
      });
      edge.sourceAnchor = clamp(
        relativeAnchor({ ...source.position, ...source.size }, points[0]!),
      );
      edge.targetAnchor = clamp(
        relativeAnchor({ ...target.position, ...target.size }, points.at(-1)!),
      );
      edge.style = { ...edge.style, routing: "straight" };
    }
    edges.push(edge);
  };
  if (diagram) {
    const visitEdges = (el: El, depth: number) => {
      if (depth > MAX_DEPTH) return;
      for (const child of property(el, "ownedElement")) {
        if (metaclass(child) !== "UMLEdge") {
          visitEdges(child, depth + 1);
          continue;
        }
        const ref = references(child, "modelElement")[0]?.id ?? "";
        let sourceNode =
          shapeToNode.get(references(child, "source")[0]?.id ?? "") ?? "";
        let targetNode =
          shapeToNode.get(references(child, "target")[0]?.id ?? "") ?? "";
        if (!sourceNode || !targetNode) {
          warnings.push(
            diagnostic(
              "uml.link-without-displayed-endpoint-ignored",
              "Lien {value0} sans extrémité affichée : ignoré.",
              { value0: xmiAttr(child, "id") },
            ),
          );
          continue;
        }
        const extra = presentation(child);
        const points = property(child, "waypoint").map((p) => ({
          x: finite(p.getAttribute("x"), 0),
          y: finite(p.getAttribute("y"), 0),
        }));
        const element = elements.get(ref);
        let relation = relations.get(ref);
        if (element?.metaclass === "Comment")
          relation = {
            id: ref,
            kind: "Comment",
            source: "",
            target: "",
            name: "",
            properties: {},
          };
        if (!relation) {
          warnings.push(
            diagnostic(
              "uml.link-to-unsupported-element-ignored",
              "Lien vers un élément non pris en charge ({value0}) : ignoré.",
              { value0: ref || "aucun" },
            ),
          );
          continue;
        }
        // Keep the whole of an aggregation at the source, as drawn.
        const elementOfNode = (nodeId: string) =>
          [...occurrences].find(([, n]) => n === nodeId)?.[0] ??
          nodes.find((n) => n.id === nodeId)?.properties[umlKeys.elementId];
        if (
          relation.kind !== "Comment" &&
          relation.source !== relation.target &&
          elementOfNode(sourceNode) === relation.target &&
          elementOfNode(targetNode) === relation.source
        ) {
          [sourceNode, targetNode] = [targetNode, sourceNode];
          points.reverse();
        }
        addEdge(
          relation,
          sourceNode,
          targetNode,
          extra,
          freshEdge(extra.id ?? (xmiAttr(child, "id") || ref)),
          points,
        );
      }
    };
    visitEdges(diagram, 0);
  } else {
    for (const relation of relations.values()) {
      const s = occurrences.get(relation.source),
        t = occurrences.get(relation.target);
      if (!s || !t) continue;
      addEdge(relation, s, t, {}, freshEdge(relation.id), []);
    }
    for (const element of elements.values()) {
      if (element.metaclass !== "Comment") continue;
      const comment = occurrences.get(element.id);
      if (!comment) continue;
      for (const ref of references(element.el, "annotatedElement")) {
        const target = occurrences.get(ref.id);
        if (target)
          addEdge(
            {
              id: element.id,
              kind: "Comment",
              source: "",
              target: "",
              name: "",
              properties: {},
            },
            comment,
            target,
            {},
            freshEdge(`${element.id}-${ref.id}`),
            [],
          );
      }
    }
  }

  const model = models[0]!;
  const doc: DiagramDocument = {
    ...createDocument(
      (
        diagram?.getAttribute("name") ||
        model.getAttribute("name") ||
        "Modèle UML"
      ).slice(0, 300),
    ),
    ...(documentId || xmiAttr(model, "id")
      ? { id: (documentId || xmiAttr(model, "id")).slice(0, 120) }
      : {}),
    nodes,
    edges,
  };
  validateDocument(doc, registry);
  return { value: doc, warnings: uniqueDiagnostics(warnings) };
}
