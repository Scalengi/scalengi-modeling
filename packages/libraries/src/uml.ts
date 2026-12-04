import type {
  CompartmentLayout,
  CompartmentLine,
  DiagramDocument,
  DiagramEdge,
  DiagramLibrary,
  DiagramNode,
  PropertyField,
  RelationVisual,
  SemanticIssue,
  ShapeDefinition,
  ShapeRegistry,
} from "@scalengi/modeling-core";
import {
  formatUmlAttribute,
  formatUmlOperation,
  parseUmlAttribute,
  parseUmlLiteral,
  parseUmlMultiplicity,
  parseUmlOperation,
  parseUmlRole,
  umlLines,
} from "./uml-notation.js";

/**
 * UML 2.5.1 class diagrams (OMG formal/17-12-05, clauses 7, 9, 10, 11, 12).
 * Original drawings: rectangles with compartments, the package tab and the
 * comment's folded corner. Neutral colours: UML assigns none.
 */
export const umlRelationshipTypes = [
  "Association",
  "Aggregation",
  "Composition",
  "Generalization",
  "Realization",
  "Dependency",
  "Usage",
] as const;
export type UmlRelationshipType = (typeof umlRelationshipTypes)[number];
const relationshipTitles: Record<UmlRelationshipType, string> = {
  Association: "Association",
  Aggregation: "Agrégation",
  Composition: "Composition",
  Generalization: "Généralisation",
  Realization: "Réalisation",
  Dependency: "Dépendance",
  Usage: "Utilisation «use»",
};

/** Property keys shared by the library and the XMI codec. */
export const umlKeys = {
  attributes: "uml:attributes",
  operations: "uml:operations",
  literals: "uml:literals",
  isAbstract: "uml:isAbstract",
  documentation: "uml:documentation",
  elementId: "uml:elementId",
  relationship: "uml:relationship",
  sourceRole: "uml:sourceRole",
  sourceMultiplicity: "uml:sourceMultiplicity",
  sourceNavigable: "uml:sourceNavigable",
  targetRole: "uml:targetRole",
  targetMultiplicity: "uml:targetMultiplicity",
  targetNavigable: "uml:targetNavigable",
} as const;

/** Metaclass of each shape; also its XMI type (`uml:` + value). */
export const umlMetaclass: Record<string, string> = {
  "uml:class": "Class",
  "uml:interface": "Interface",
  "uml:enumeration": "Enumeration",
  "uml:data-type": "DataType",
  "uml:primitive-type": "PrimitiveType",
  "uml:package": "Package",
  "uml:comment": "Comment",
};
const classifierShapes = [
  "uml:class",
  "uml:interface",
  "uml:enumeration",
  "uml:data-type",
  "uml:primitive-type",
];

function featureLines(
  text: unknown,
  kind: "attribute" | "operation" | "literal",
): CompartmentLine[] {
  return umlLines(text).map((line) => {
    if (kind === "literal") return { text: line };
    if (kind === "attribute") {
      const value = parseUmlAttribute(line);
      return value
        ? {
            text: formatUmlAttribute(value, { keywords: false }),
            ...(value.isStatic ? { underline: true } : {}),
          }
        : { text: line };
    }
    const value = parseUmlOperation(line);
    return value
      ? {
          text: formatUmlOperation(value, { keywords: false }),
          ...(value.isStatic ? { underline: true } : {}),
          ...(value.isAbstract ? { italic: true } : {}),
        }
      : { text: line };
  });
}

function layout(
  keyword: string | undefined,
  sections: readonly ["attribute" | "operation" | "literal", string][],
) {
  return (node: DiagramNode): CompartmentLayout => ({
    ...(keyword ? { keywords: [keyword] } : {}),
    italicName: node.properties[umlKeys.isAbstract] === true,
    sections: sections.map(([kind, key]) => ({
      key,
      lines: featureLines(node.properties[key], kind),
    })),
  });
}

const documentation: PropertyField = {
  key: umlKeys.documentation,
  label: "Documentation",
  type: "textarea",
};
const attributesField: PropertyField = {
  key: umlKeys.attributes,
  label: "Attributs (un par ligne)",
  type: "textarea",
};
const operationsField: PropertyField = {
  key: umlKeys.operations,
  label: "Opérations (une par ligne)",
  type: "textarea",
};
const abstractField: PropertyField = {
  key: umlKeys.isAbstract,
  label: "Abstraite",
  type: "boolean",
};
const literalsField: PropertyField = {
  key: umlKeys.literals,
  label: "Littéraux (un par ligne)",
  type: "textarea",
};

export const umlEdgePropertyFields: readonly PropertyField[] = [
  {
    key: umlKeys.relationship,
    label: "Relation UML",
    type: "select",
    options: umlRelationshipTypes.map((value) => ({
      value,
      label: relationshipTitles[value],
    })),
  },
  { key: umlKeys.sourceRole, label: "Rôle côté source", type: "text" },
  {
    key: umlKeys.sourceMultiplicity,
    label: "Multiplicité côté source",
    type: "text",
  },
  {
    key: umlKeys.sourceNavigable,
    label: "Source navigable",
    type: "boolean",
  },
  { key: umlKeys.targetRole, label: "Rôle côté cible", type: "text" },
  {
    key: umlKeys.targetMultiplicity,
    label: "Multiplicité côté cible",
    type: "text",
  },
  {
    key: umlKeys.targetNavigable,
    label: "Cible navigable",
    type: "boolean",
  },
];

const text = (value: unknown) => (typeof value === "string" ? value : "");

export function umlRelationship(edge: DiagramEdge): UmlRelationshipType {
  const value = edge.properties[umlKeys.relationship];
  return umlRelationshipTypes.includes(value as UmlRelationshipType)
    ? (value as UmlRelationshipType)
    : "Association";
}

/** True when either end is a comment: the link is a dashed anchor line. */
function commentLink(
  edge: DiagramEdge,
  nodesById: ReadonlyMap<string, DiagramNode>,
) {
  return (
    nodesById.get(edge.sourceNodeId)?.shapeId === "uml:comment" ||
    nodesById.get(edge.targetNodeId)?.shapeId === "uml:comment"
  );
}

function endLabel(edge: DiagramEdge, side: "source" | "target") {
  const role = text(
    edge.properties[
      side === "source" ? umlKeys.sourceRole : umlKeys.targetRole
    ],
  ).trim();
  const multiplicity = text(
    edge.properties[
      side === "source"
        ? umlKeys.sourceMultiplicity
        : umlKeys.targetMultiplicity
    ],
  ).trim();
  return role || multiplicity
    ? {
        ...(role ? { primary: role } : {}),
        ...(multiplicity ? { secondary: multiplicity } : {}),
      }
    : undefined;
}

/**
 * UML 2.5.1 11.5.4 / 9.9 / 7.8: the whole is the source of an aggregation or
 * composition, the diamond sits at its end. Navigability follows the default
 * `oneWay` notation of UML DI: an arrow only when one end alone is navigable.
 */
export function umlEdgeVisual(
  document: DiagramDocument,
  edge: DiagramEdge,
  _registry?: ShapeRegistry,
  nodesById: ReadonlyMap<string, DiagramNode> = new Map(
    document.nodes.map((node) => [node.id, node]),
  ),
): RelationVisual {
  if (commentLink(edge, nodesById))
    return { line: "dashed", start: "none", end: "none" };
  const relationship = umlRelationship(edge);
  switch (relationship) {
    case "Generalization":
      return { line: "solid", end: "triangle" };
    case "Realization":
      return { line: "dashed", end: "triangle" };
    case "Dependency":
      return { line: "dashed", end: "arrow" };
    case "Usage":
      return { line: "dashed", end: "arrow", keyword: "use" };
  }
  const source = edge.properties[umlKeys.sourceNavigable] === true;
  const target = edge.properties[umlKeys.targetNavigable] === true;
  const labels = {
    source: endLabel(edge, "source"),
    target: endLabel(edge, "target"),
  };
  return {
    line: "solid",
    start:
      relationship === "Composition"
        ? "filled-diamond"
        : relationship === "Aggregation"
          ? "diamond"
          : source && !target
            ? "arrow"
            : "none",
    end: target && !source ? "arrow" : "none",
    ...(labels.source || labels.target
      ? {
          endLabels: {
            ...(labels.source ? { source: labels.source } : {}),
            ...(labels.target ? { target: labels.target } : {}),
          },
        }
      : {}),
  };
}

const issue = (
  code: string,
  elementId: string,
  message: string,
): SemanticIssue => ({ code: `uml-${code}`, elementId, message });

/** Well-formedness checks of UML 2.5.1 that a class diagram can show. */
export function umlIssues(
  document: DiagramDocument,
  _registry?: ShapeRegistry,
): SemanticIssue[] {
  const issues: SemanticIssue[] = [];
  const nodes = new Map(document.nodes.map((node) => [node.id, node]));
  const uml = (id: string) => {
    const node = nodes.get(id);
    return node?.shapeId.startsWith("uml:") ? node : undefined;
  };
  const generalizations = new Map<string, string[]>();
  for (const edge of document.edges) {
    const source = uml(edge.sourceNodeId),
      target = uml(edge.targetNodeId);
    if (!source || !target) continue;
    if (commentLink(edge, nodes)) {
      if (source.shapeId === "uml:comment" && target.shapeId === "uml:comment")
        issues.push(
          issue(
            "comment-link",
            edge.id,
            "Un commentaire s’attache à un élément, pas à un autre commentaire.",
          ),
        );
      continue;
    }
    const relationship = umlRelationship(edge);
    const value = edge.properties[umlKeys.relationship];
    if (value !== undefined && value !== relationship)
      issues.push(
        issue("relationship", edge.id, "Type de relation UML inconnu."),
      );
    const classifiers =
      classifierShapes.includes(source.shapeId) &&
      classifierShapes.includes(target.shapeId);
    if (
      ["Association", "Aggregation", "Composition"].includes(relationship) &&
      !classifiers
    )
      issues.push(
        issue(
          "association-end",
          edge.id,
          "Une association relie des classificateurs (classes, interfaces, types).",
        ),
      );
    if (relationship === "Generalization") {
      if (source.id === target.id)
        issues.push(
          issue(
            "generalization-self",
            edge.id,
            "Un classificateur ne peut pas se spécialiser lui-même.",
          ),
        );
      else if (!classifiers || source.shapeId !== target.shapeId)
        issues.push(
          issue(
            "generalization-kind",
            edge.id,
            "Une généralisation relie deux classificateurs de même nature (UML 9.9.4).",
          ),
        );
      generalizations.set(source.id, [
        ...(generalizations.get(source.id) ?? []),
        target.id,
      ]);
    }
    if (
      relationship === "Realization" &&
      classifierShapes.includes(source.shapeId) &&
      !["uml:interface", "uml:class"].includes(target.shapeId)
    )
      issues.push(
        issue(
          "realization-target",
          edge.id,
          "Un classificateur réalise une interface ou une spécification.",
        ),
      );
    for (const key of [
      umlKeys.sourceMultiplicity,
      umlKeys.targetMultiplicity,
    ]) {
      const raw = text(edge.properties[key]).trim();
      if (raw && !parseUmlMultiplicity(raw))
        issues.push(
          issue(
            "multiplicity",
            edge.id,
            `Multiplicité invalide : ${raw} (exemples : 1, 0..1, *, 1..*).`,
          ),
        );
    }
    for (const key of [umlKeys.sourceRole, umlKeys.targetRole]) {
      const raw = text(edge.properties[key]).trim();
      if (raw && !parseUmlRole(raw))
        issues.push(issue("role", edge.id, `Nom de rôle invalide : ${raw}.`));
    }
  }
  // Generalization hierarchies are acyclic (UML 9.9.3, Classifier::non_final_parents).
  const state = new Map<string, "visiting" | "done">();
  const visit = (id: string): boolean => {
    if (state.get(id) === "visiting") return true;
    if (state.get(id) === "done") return false;
    state.set(id, "visiting");
    const cyclic = (generalizations.get(id) ?? []).some(
      (next) => next !== id && visit(next),
    );
    state.set(id, "done");
    return cyclic;
  };
  for (const id of generalizations.keys())
    if (visit(id)) {
      issues.push(
        issue(
          "generalization-cycle",
          id,
          "La hiérarchie de généralisation forme un cycle.",
        ),
      );
      break;
    }
  const names = new Map<string, string>();
  for (const node of document.nodes) {
    if (
      !classifierShapes.includes(node.shapeId) &&
      node.shapeId !== "uml:package"
    )
      continue;
    const name = node.label.trim();
    if (!name) continue;
    const key = `${node.parentId ?? ""}\u0000${name}`;
    const other = names.get(key);
    if (
      other &&
      String(nodes.get(other)?.properties[umlKeys.elementId] ?? other) !==
        String(node.properties[umlKeys.elementId] ?? node.id)
    )
      issues.push(
        issue(
          "name-clash",
          node.id,
          `Deux membres du même paquetage s’appellent ${name}.`,
        ),
      );
    else names.set(key, node.id);
    for (const [key, kind] of [
      [umlKeys.attributes, "attribute"],
      [umlKeys.operations, "operation"],
      [umlKeys.literals, "literal"],
    ] as const)
      for (const line of umlLines(node.properties[key])) {
        const ok =
          kind === "attribute"
            ? parseUmlAttribute(line)
            : kind === "operation"
              ? parseUmlOperation(line)
              : parseUmlLiteral(line);
        if (!ok)
          issues.push(
            issue(
              "feature-syntax",
              node.id,
              `Ligne non conforme à la notation UML : ${line}`,
            ),
          );
      }
  }
  return issues;
}

const shared = {
  kind: "custom" as const,
  color: "#64748b",
  validateSemantics: umlIssues,
  edgeVisual: umlEdgeVisual,
  edgePropertyFields: umlEdgePropertyFields,
};
// UML draws classifiers as plain rectangles: square corners carry no meaning
// but are the normative look, so the shared rounding is turned off.
const square = { cornerRadius: 0 };
const classifier = (
  id: string,
  title: string,
  keyword: string | undefined,
  sections: readonly ["attribute" | "operation" | "literal", string][],
  fields: readonly PropertyField[],
  extra: Partial<ShapeDefinition> = {},
): ShapeDefinition => ({
  ...shared,
  id,
  title,
  category: "UML · Classes",
  family: "classifier",
  variantGroup: "Classificateurs",
  semanticType: `uml:${umlMetaclass[id]}`,
  defaultSize: {
    width: 200,
    height: sections.length ? 56 + sections.length * 36 : 56,
  },
  visual: { frame: "rectangle", fill: "#ffffff" },
  appearance: square,
  compartments: layout(keyword, sections),
  propertyFields: [...fields, documentation],
  ...extra,
});

const umlShapes: ShapeDefinition[] = [
  classifier(
    "uml:class",
    "Classe",
    undefined,
    [
      ["attribute", umlKeys.attributes],
      ["operation", umlKeys.operations],
    ],
    [abstractField, attributesField, operationsField],
  ),
  classifier(
    "uml:interface",
    "Interface",
    "interface",
    [
      ["attribute", umlKeys.attributes],
      ["operation", umlKeys.operations],
    ],
    [attributesField, operationsField],
  ),
  classifier(
    "uml:enumeration",
    "Énumération",
    "enumeration",
    [
      ["literal", umlKeys.literals],
      ["operation", umlKeys.operations],
    ],
    [literalsField, operationsField],
  ),
  classifier(
    "uml:data-type",
    "Type de données",
    "dataType",
    [
      ["attribute", umlKeys.attributes],
      ["operation", umlKeys.operations],
    ],
    [attributesField, operationsField],
    { paletteHidden: true },
  ),
  classifier("uml:primitive-type", "Type primitif", "primitive", [], [], {
    paletteHidden: true,
  }),
  {
    ...shared,
    id: "uml:package",
    title: "Paquetage",
    category: "UML · Classes",
    semanticType: "uml:Package",
    defaultSize: { width: 360, height: 240 },
    visual: { frame: "package", fill: "#ffffff" },
    appearance: square,
    container: {
      accepts: [...classifierShapes, "uml:package", "uml:comment"],
      headerSize: 8,
    },
    propertyFields: [documentation],
  },
  {
    ...shared,
    id: "uml:comment",
    title: "Commentaire",
    category: "UML · Classes",
    semanticType: "uml:Comment",
    defaultSize: { width: 180, height: 80 },
    visual: { frame: "document", fill: "#ffffff" },
    appearance: square,
    propertyFields: [],
  },
];

export const umlLibrary: DiagramLibrary = {
  id: "uml",
  title: "UML 2.5.1",
  version: "0.1.0",
  shapes: umlShapes,
};
export const umlClassifierShapes: readonly string[] = classifierShapes;
