import {
  ModelingError,
  diagnostic,
  uniqueDiagnostics,
  outlineFor,
  routeLink,
  validateDocument,
  type DiagramDocument,
  type DiagramEdge,
  type DiagramNode,
  type PropertyValue,
  type RouteShape,
  type ShapeRegistry,
  type ModelingDiagnostic,
} from "@scalengi/modeling-core";
import {
  parseUmlAttribute,
  parseUmlLiteral,
  parseUmlMultiplicity,
  parseUmlOperation,
  parseUmlRole,
  umlClassifierShapes,
  umlKeys,
  umlLines,
  umlMetaclass,
  umlRelationship,
  type UmlMultiplicity,
  type UmlRelationshipType,
} from "@scalengi/modeling-libraries";
import {
  DC_NS,
  DI_NS,
  EXTENDER,
  PRIMITIVE_TYPES,
  UMLDI_NS,
  UML_NS,
  XMI_NS,
  esc,
  ncname,
} from "./xml.js";

/** UML primitive types referenced from the OMG PrimitiveTypes library. */
export const umlPrimitiveTypes = new Set([
  "Boolean",
  "Integer",
  "Real",
  "String",
  "UnlimitedNatural",
]);
/** Property keys the XMI model carries itself; others travel in the extension. */
export const standardNodeKeys = new Set<string>([
  umlKeys.attributes,
  umlKeys.operations,
  umlKeys.literals,
  umlKeys.isAbstract,
  umlKeys.documentation,
  umlKeys.elementId,
]);
export const standardEdgeKeys = new Set<string>([
  umlKeys.relationship,
  umlKeys.sourceRole,
  umlKeys.sourceMultiplicity,
  umlKeys.sourceNavigable,
  umlKeys.targetRole,
  umlKeys.targetMultiplicity,
  umlKeys.targetNavigable,
  umlKeys.elementId,
]);

const attr = (name: string, value: string | number | boolean | undefined) =>
  value === undefined || value === "" ? "" : ` ${name}="${esc(String(value))}"`;

/** Presentation that UML DI cannot express, for Scalengi only; others skip it (XMI 2.5.1 §7.13). */
function extension(data: Record<string, unknown>) {
  const entries = Object.entries(data).filter(([, v]) => v !== undefined);
  if (!entries.length) return "";
  return `<xmi:Extension extender="${EXTENDER}"><presentation data="${esc(JSON.stringify(Object.fromEntries(entries)))}"/></xmi:Extension>`;
}
function extraProperties(
  properties: Record<string, PropertyValue>,
  standard: ReadonlySet<string>,
) {
  const extra = Object.entries(properties).filter(([k]) => !standard.has(k));
  return extra.length ? Object.fromEntries(extra) : undefined;
}

function multiplicity(id: string, value: UmlMultiplicity | undefined) {
  if (!value) return "";
  return `<lowerValue xmi:type="uml:LiteralInteger" xmi:id="${id}-lower" value="${value.lower}"/><upperValue xmi:type="uml:LiteralUnlimitedNatural" xmi:id="${id}-upper" value="${value.upper}"/>`;
}

/** Literal specifications for plain values, an opaque expression otherwise. */
function defaultValue(id: string, text: string | undefined) {
  if (!text) return "";
  const own = `xmi:id="${id}-default"`;
  if (/^-?\d{1,15}$/.test(text))
    return `<defaultValue xmi:type="uml:LiteralInteger" ${own} value="${text}"/>`;
  if (/^-?\d+\.\d+(?:[eE][-+]?\d+)?$/.test(text))
    return `<defaultValue xmi:type="uml:LiteralReal" ${own} value="${text}"/>`;
  if (text === "true" || text === "false")
    return `<defaultValue xmi:type="uml:LiteralBoolean" ${own} value="${text}"/>`;
  if (text === "null")
    return `<defaultValue xmi:type="uml:LiteralNull" ${own}/>`;
  if (/^"[^"]*"$/.test(text))
    return `<defaultValue xmi:type="uml:LiteralString" ${own} value="${esc(text.slice(1, -1))}"/>`;
  return `<defaultValue xmi:type="uml:OpaqueExpression" ${own}><body>${esc(text)}</body></defaultValue>`;
}

const propertyModifiers: Record<string, [string, boolean][]> = {
  readOnly: [["isReadOnly", true]],
  ordered: [["isOrdered", true]],
  unordered: [["isOrdered", false]],
  unique: [["isUnique", true]],
  nonunique: [["isUnique", false]],
  id: [["isID", true]],
  union: [["isDerivedUnion", true]],
  seq: [
    ["isOrdered", true],
    ["isUnique", false],
  ],
  sequence: [
    ["isOrdered", true],
    ["isUnique", false],
  ],
};

type Context = {
  warnings: ModelingDiagnostic[];
  typeRef: (name: string) => string;
};

function modifierAttributes(
  modifiers: readonly string[],
  table: Record<string, [string, boolean][]>,
  where: string,
  context: Context,
) {
  const values = new Map<string, boolean>();
  for (const modifier of modifiers) {
    const known = table[modifier];
    if (known) for (const [k, v] of known) values.set(k, v);
    else
      context.warnings.push(
        diagnostic(
          "uml.modifier-not-exported-its-reference-not",
          "Modificateur {{modifier}} de {where} non exporté : sa référence n’est pas représentée.",
          { modifier, where },
        ),
      );
  }
  return [...values].map(([k, v]) => attr(k, v)).join("");
}

/** `type="id"` for a classifier of the model, a child `<type href>` for a UML primitive. */
function typed(name: string | undefined, context: Context) {
  if (!name) return { attribute: "", child: "" };
  if (umlPrimitiveTypes.has(name))
    return {
      attribute: "",
      child: `<type href="${PRIMITIVE_TYPES}#${name}"/>`,
    };
  return { attribute: attr("type", context.typeRef(name)), child: "" };
}

function attributeXml(
  owner: string,
  index: number,
  line: string,
  context: Context,
) {
  const id = `${owner}-attr-${index}`;
  const value = parseUmlAttribute(line);
  if (!value) {
    context.warnings.push(
      diagnostic(
        "uml.invalid-attribute-exported-by-name-only",
        "Attribut non conforme exporté par son seul nom : {line}",
        { line },
      ),
    );
    return `<ownedAttribute xmi:type="uml:Property" xmi:id="${id}"${attr("name", line)}/>`;
  }
  const type = typed(value.type, context);
  return `<ownedAttribute xmi:type="uml:Property" xmi:id="${id}"${attr("name", value.name)}${attr("visibility", value.visibility)}${value.isStatic ? attr("isStatic", true) : ""}${value.isDerived ? attr("isDerived", true) : ""}${modifierAttributes(value.modifiers, propertyModifiers, value.name, context)}${type.attribute}>${type.child}${multiplicity(id, value.multiplicity)}${defaultValue(id, value.defaultValue)}</ownedAttribute>`;
}

function operationXml(
  owner: string,
  index: number,
  line: string,
  context: Context,
) {
  const id = `${owner}-op-${index}`;
  const value = parseUmlOperation(line);
  if (!value) {
    context.warnings.push(
      diagnostic(
        "uml.invalid-operation-exported-by-name-only",
        "Opération non conforme exportée par son seul nom : {line}",
        { line },
      ),
    );
    return `<ownedOperation xmi:type="uml:Operation" xmi:id="${id}"${attr("name", line)}/>`;
  }
  const parameters = value.parameters.map((p, i) => {
    const pid = `${id}-param-${i}`;
    const type = typed(p.type, context);
    return `<ownedParameter xmi:type="uml:Parameter" xmi:id="${pid}"${attr("name", p.name)}${attr("direction", p.direction)}${type.attribute}>${type.child}${multiplicity(pid, p.multiplicity)}${defaultValue(pid, p.defaultValue)}</ownedParameter>`;
  });
  if (value.returnType) {
    const pid = `${id}-return`;
    const type = typed(value.returnType, context);
    parameters.push(
      `<ownedParameter xmi:type="uml:Parameter" xmi:id="${pid}" direction="return"${type.attribute}>${type.child}${multiplicity(pid, value.returnMultiplicity)}</ownedParameter>`,
    );
  }
  return `<ownedOperation xmi:type="uml:Operation" xmi:id="${id}"${attr("name", value.name)}${attr("visibility", value.visibility)}${value.isStatic ? attr("isStatic", true) : ""}${value.isAbstract ? attr("isAbstract", true) : ""}${modifierAttributes(value.modifiers, { query: [["isQuery", true]] }, value.name, context)}>${parameters.join("")}</ownedOperation>`;
}

function documentationXml(id: string, text: unknown) {
  return typeof text === "string" && text.trim()
    ? `<ownedComment xmi:type="uml:Comment" xmi:id="${id}-doc" annotatedElement="${id}"><body>${esc(text)}</body></ownedComment>`
    : "";
}

type End = {
  id: string;
  name?: string;
  visibility?: string;
  isDerived?: boolean;
  multiplicity?: UmlMultiplicity;
  type: string;
  aggregation?: "shared" | "composite";
};
function endXml(tag: string, end: End, association: string) {
  return `<${tag} xmi:type="uml:Property" xmi:id="${end.id}"${attr("name", end.name)}${attr("visibility", end.visibility)}${end.isDerived ? attr("isDerived", true) : ""}${attr("type", end.type)}${attr("aggregation", end.aggregation)} association="${association}">${multiplicity(end.id, end.multiplicity)}</${tag}>`;
}

function route(
  edge: DiagramEdge,
  nodes: ReadonlyMap<string, DiagramNode>,
  registry: ShapeRegistry,
) {
  const shape = (node: DiagramNode): RouteShape => ({
    bounds: { ...node.position, ...node.size },
    outline: outlineFor(registry.get(node.shapeId)?.kind),
  });
  const source = nodes.get(edge.sourceNodeId)!,
    target = nodes.get(edge.targetNodeId)!;
  return routeLink(
    {
      shape: shape(source),
      ...(edge.sourceAnchor ? { anchor: edge.sourceAnchor } : {}),
    },
    {
      shape: shape(target),
      ...(edge.targetAnchor ? { anchor: edge.targetAnchor } : {}),
    },
    edge.waypoints ?? [],
    edge.style?.routing ?? "smoothstep",
  ).points;
}

const round = (n: number) => Math.round(n * 100) / 100;

export function encodeXmi(
  document: DiagramDocument,
  registry: ShapeRegistry,
): { value: string; warnings: ModelingDiagnostic[] } {
  validateDocument(document, registry);
  const foreign = document.nodes.filter((n) => !n.shapeId.startsWith("uml:"));
  if (foreign.length)
    throw new ModelingError(
      "uml.view-contains-non-elements-export",
      "La vue contient des éléments non UML. Exportez une vue UML seule.",
    );
  const warnings: ModelingDiagnostic[] = [];
  const nodes = new Map(document.nodes.map((n) => [n.id, n]));
  const used = new Set<string>();
  const unique = (raw: string) => {
    let id = ncname(raw),
      n = 2;
    while (used.has(id)) id = `${ncname(raw)}-${n++}`;
    used.add(id);
    return id;
  };

  // Model elements: one per uml:elementId (or node id), first occurrence wins.
  const elementOf = new Map<string, string>();
  const owners = new Map<string, DiagramNode>();
  const byKey = new Map<string, string>();
  for (const node of document.nodes) {
    const key = String(node.properties[umlKeys.elementId] || node.id);
    let id = byKey.get(key);
    if (id) {
      const first = owners.get(id)!;
      if (first.shapeId !== node.shapeId || first.label !== node.label)
        throw new ModelingError(
          "uml.incompatible-occurrences-element",
          "Occurrences incompatibles de l’élément {key}",
          { key },
        );
    } else {
      id = unique(key);
      byKey.set(key, id);
      owners.set(id, node);
    }
    elementOf.set(node.id, id);
  }
  const shapeIds = new Map(
    document.nodes.map((n) => [n.id, unique(`di-${n.id}`)]),
  );
  const ownerPackage = (node: DiagramNode): string | undefined => {
    const parent = node.parentId ? nodes.get(node.parentId) : undefined;
    return parent?.shapeId === "uml:package"
      ? elementOf.get(parent.id)
      : undefined;
  };

  // Type names resolve to classifiers of the view, then UML primitives,
  // then to primitive types created once at model level.
  const classifierByName = new Map<string, string>();
  for (const [id, node] of owners)
    if (umlClassifierShapes.includes(node.shapeId) && node.label.trim())
      if (!classifierByName.has(node.label.trim()))
        classifierByName.set(node.label.trim(), id);
  const externalTypes = new Map<string, string>();
  const context: Context = {
    warnings,
    typeRef: (name) => {
      const known = classifierByName.get(name);
      if (known) return known;
      let id = externalTypes.get(name);
      if (!id) {
        id = unique(`type-${name}`);
        externalTypes.set(name, id);
      }
      return id;
    },
  };

  const members = new Map<string, string[]>(); // owner element id ("" = model) → XML
  const addMember = (owner: string | undefined, xml: string) =>
    members.set(owner ?? "", [...(members.get(owner ?? "") ?? []), xml]);
  const classifierExtras = new Map<string, string[]>();
  const addToClassifier = (id: string, xml: string) =>
    classifierExtras.set(id, [...(classifierExtras.get(id) ?? []), xml]);

  // Relationships, deduplicated by uml:elementId.
  const relationships = new Map<string, string>();
  const relationOf = new Map<string, string>();
  const annotations = new Map<string, string[]>();
  for (const edge of document.edges) {
    const source = nodes.get(edge.sourceNodeId)!,
      target = nodes.get(edge.targetNodeId)!;
    const sourceEl = elementOf.get(source.id)!,
      targetEl = elementOf.get(target.id)!;
    if (source.shapeId === "uml:comment" || target.shapeId === "uml:comment") {
      const [comment, annotated] =
        source.shapeId === "uml:comment"
          ? [sourceEl, targetEl]
          : [targetEl, sourceEl];
      annotations.set(comment, [
        ...new Set([...(annotations.get(comment) ?? []), annotated]),
      ]);
      relationOf.set(edge.id, comment);
      continue;
    }
    const kind: UmlRelationshipType = umlRelationship(edge);
    const key = String(edge.properties[umlKeys.elementId] || edge.id);
    const existing = relationships.get(key);
    if (existing) {
      relationOf.set(edge.id, existing);
      continue;
    }
    const id = unique(key);
    relationships.set(key, id);
    relationOf.set(edge.id, id);
    const name = attr("name", edge.label);
    const isClassifier = (n: DiagramNode) =>
      umlClassifierShapes.includes(n.shapeId);
    switch (kind) {
      case "Generalization":
        if (!isClassifier(source) || !isClassifier(target))
          throw new ModelingError(
            "uml.generalization-connects-two-classifiers-fix-relationship",
            "Une généralisation relie deux classificateurs : corrigez la relation avant l’export.",
          );
        if (edge.label)
          warnings.push(
            diagnostic(
              "uml.generalization-has-no-name-in",
              "Une généralisation n’a pas de nom en UML : son libellé est conservé seulement pour Scalengi.",
            ),
          );
        addToClassifier(
          sourceEl,
          `<generalization xmi:type="uml:Generalization" xmi:id="${id}" general="${targetEl}"/>`,
        );
        break;
      case "Realization":
        if (isClassifier(source) && target.shapeId === "uml:interface") {
          addToClassifier(
            sourceEl,
            `<interfaceRealization xmi:type="uml:InterfaceRealization" xmi:id="${id}"${name} client="${sourceEl}" supplier="${targetEl}" contract="${targetEl}" implementingClassifier="${sourceEl}"/>`,
          );
          break;
        }
        addMember(
          ownerPackage(source),
          `<packagedElement xmi:type="uml:Realization" xmi:id="${id}"${name} client="${sourceEl}" supplier="${targetEl}"/>`,
        );
        break;
      case "Dependency":
      case "Usage":
        addMember(
          ownerPackage(source),
          `<packagedElement xmi:type="uml:${kind}" xmi:id="${id}"${name} client="${sourceEl}" supplier="${targetEl}"/>`,
        );
        break;
      default: {
        if (!isClassifier(source) || !isClassifier(target))
          throw new ModelingError(
            "uml.association-connects-two-classifiers-fix-relationship",
            "Une association relie deux classificateurs : corrigez la relation avant l’export.",
          );
        const end = (side: "source" | "target"): End => {
          const role = parseUmlRole(
            String(
              edge.properties[
                side === "source" ? umlKeys.sourceRole : umlKeys.targetRole
              ] ?? "",
            ),
          );
          const raw = String(
            edge.properties[
              side === "source"
                ? umlKeys.sourceMultiplicity
                : umlKeys.targetMultiplicity
            ] ?? "",
          ).trim();
          const value = parseUmlMultiplicity(raw);
          if (raw && !value)
            warnings.push(
              diagnostic(
                "uml.invalid-multiplicity-ignored",
                "Multiplicité non conforme ignorée : {raw}",
                { raw },
              ),
            );
          return {
            id: `${id}-${side}`,
            ...(role
              ? {
                  name: role.name,
                  visibility: role.visibility,
                  isDerived: role.isDerived,
                }
              : {}),
            multiplicity: value,
            type: side === "source" ? sourceEl : targetEl,
            // The part end carries the aggregation; the diamond is drawn at the whole.
            ...(side === "target" && kind === "Composition"
              ? { aggregation: "composite" as const }
              : side === "target" && kind === "Aggregation"
                ? { aggregation: "shared" as const }
                : {}),
          };
        };
        const sourceEnd = end("source"),
          targetEnd = end("target");
        const owned: string[] = [];
        // A navigable end is owned by the classifier at the other end.
        if (edge.properties[umlKeys.targetNavigable] === true)
          addToClassifier(sourceEl, endXml("ownedAttribute", targetEnd, id));
        else owned.push(endXml("ownedEnd", targetEnd, id));
        if (edge.properties[umlKeys.sourceNavigable] === true)
          addToClassifier(targetEl, endXml("ownedAttribute", sourceEnd, id));
        else owned.push(endXml("ownedEnd", sourceEnd, id));
        addMember(
          ownerPackage(source),
          `<packagedElement xmi:type="uml:Association" xmi:id="${id}"${name} memberEnd="${sourceEnd.id} ${targetEnd.id}">${owned.join("")}</packagedElement>`,
        );
      }
    }
  }

  // Classifiers, packages and comments, nested by package.
  const elementXml = (id: string, node: DiagramNode): string => {
    const type = umlMetaclass[node.shapeId]!;
    const p = node.properties;
    if (type === "Comment") {
      const annotated = annotations.get(id) ?? [];
      return `<ownedComment xmi:type="uml:Comment" xmi:id="${id}"${attr("annotatedElement", annotated.join(" "))}><body>${esc(node.label)}</body></ownedComment>`;
    }
    const doc = documentationXml(id, p[umlKeys.documentation]);
    if (type === "Package")
      return `<packagedElement xmi:type="uml:Package" xmi:id="${id}"${attr("name", node.label)}>${doc}${(members.get(id) ?? []).join("")}</packagedElement>`;
    const parts: string[] = [doc];
    parts.push(
      ...(classifierExtras.get(id) ?? []).filter((x) =>
        x.startsWith("<generalization"),
      ),
    );
    parts.push(
      ...(classifierExtras.get(id) ?? []).filter((x) =>
        x.startsWith("<interfaceRealization"),
      ),
    );
    umlLines(p[umlKeys.attributes]).forEach((line, i) =>
      parts.push(attributeXml(id, i, line, context)),
    );
    parts.push(
      ...(classifierExtras.get(id) ?? []).filter((x) =>
        x.startsWith("<ownedAttribute"),
      ),
    );
    umlLines(p[umlKeys.operations]).forEach((line, i) =>
      parts.push(operationXml(id, i, line, context)),
    );
    if (type === "Enumeration")
      umlLines(p[umlKeys.literals]).forEach((line, i) => {
        if (!parseUmlLiteral(line))
          warnings.push(
            diagnostic(
              "uml.invalid-literal-exported-unchanged",
              "Littéral non conforme exporté tel quel : {line}",
              { line },
            ),
          );
        parts.push(
          `<ownedLiteral xmi:type="uml:EnumerationLiteral" xmi:id="${id}-literal-${i}"${attr("name", line)}/>`,
        );
      });
    return `<packagedElement xmi:type="uml:${type}" xmi:id="${id}"${attr("name", node.label)}${p[umlKeys.isAbstract] === true ? attr("isAbstract", true) : ""}>${parts.join("")}</packagedElement>`;
  };
  // Packages are written after their members are known: deepest first.
  const depth = (node: DiagramNode) => {
    let d = 0,
      current = node;
    while (current.parentId && nodes.has(current.parentId) && d < 64) {
      current = nodes.get(current.parentId)!;
      d++;
    }
    return d;
  };
  // Deepest first: a package is written once all its members are filed.
  const ordered = [...owners].sort(([, a], [, b]) => depth(b) - depth(a));
  for (const [id, node] of ordered)
    addMember(ownerPackage(node), elementXml(id, node));
  for (const [name, id] of externalTypes)
    addMember(
      undefined,
      `<packagedElement xmi:type="uml:PrimitiveType" xmi:id="${id}"${attr("name", name)}/>`,
    );

  // UML DI: shapes nest like the packages, edges stay at diagram level.
  const shapeXml = (node: DiagramNode): string => {
    const own = shapeIds.get(node.id)!;
    const type = umlClassifierShapes.includes(node.shapeId)
      ? "UMLClassifierShape"
      : "UMLShape";
    const children = document.nodes
      .filter((n) => n.parentId === node.id)
      .map(shapeXml)
      .join("");
    const extra = extraProperties(node.properties, standardNodeKeys);
    return `<ownedElement xmi:type="umldi:${type}" xmi:id="${own}" modelElement="${elementOf.get(node.id)}"><bounds xmi:type="dc:Bounds" x="${round(node.position.x)}" y="${round(node.position.y)}" width="${round(node.size.width)}" height="${round(node.size.height)}"/>${extension({ id: node.id, elementId: node.properties[umlKeys.elementId], style: node.style, properties: extra })}${children}</ownedElement>`;
  };
  const shapesXml = document.nodes
    .filter((n) => !n.parentId || !nodes.has(n.parentId))
    .map(shapeXml)
    .join("");
  const edgesXml = document.edges
    .map((edge) => {
      const id = unique(`di-${edge.id}`);
      const points = route(edge, nodes, registry)
        .map(
          (p) =>
            `<waypoint xmi:type="dc:Point" x="${round(p.x)}" y="${round(p.y)}"/>`,
        )
        .join("");
      const comment =
        nodes.get(edge.sourceNodeId)!.shapeId === "uml:comment" ||
        nodes.get(edge.targetNodeId)!.shapeId === "uml:comment";
      const named = !comment && umlRelationship(edge) !== "Generalization";
      return `<ownedElement xmi:type="umldi:UMLEdge" xmi:id="${id}" modelElement="${relationOf.get(edge.id)}" source="${shapeIds.get(edge.sourceNodeId)}" target="${shapeIds.get(edge.targetNodeId)}">${points}${extension(
        {
          id: edge.id,
          elementId: edge.properties[umlKeys.elementId],
          kind: edge.kind === "default" ? undefined : edge.kind,
          label: !named && edge.label ? edge.label : undefined,
          style: edge.style,
          waypoints: edge.waypoints,
          sourceAnchor: edge.sourceAnchor,
          targetAnchor: edge.targetAnchor,
          sourcePort: edge.sourcePort,
          targetPort: edge.targetPort,
          properties: extraProperties(edge.properties, standardEdgeKeys),
        },
      )}</ownedElement>`;
    })
    .join("");

  const modelId = unique(`model-${document.id}`);
  const diagramId = unique(`diagram-${document.id}`);
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<xmi:XMI xmi:version="20131001" xmlns:xmi="${XMI_NS}" xmlns:uml="${UML_NS}" xmlns:umldi="${UMLDI_NS}" xmlns:dc="${DC_NS}" xmlns:di="${DI_NS}"><uml:Model xmi:type="uml:Model" xmi:id="${modelId}"${attr("name", document.title)}>${(members.get("") ?? []).join("")}</uml:Model><umldi:UMLClassDiagram xmi:type="umldi:UMLClassDiagram" xmi:id="${diagramId}"${attr("name", document.title)} isFrame="false">${extension({ id: document.id })}${shapesXml}${edgesXml}</umldi:UMLClassDiagram></xmi:XMI>
`;
  return { value: xml, warnings: uniqueDiagnostics(warnings) };
}
