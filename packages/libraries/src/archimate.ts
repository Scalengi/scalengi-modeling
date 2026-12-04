import type {
  DiagramDocument,
  DiagramLibrary,
  ShapeRegistry,
  SemanticIssue,
  ShapeDefinition,
  RelationVisual,
  ScalengiTone,
} from "@scalengi/modeling-core";

/** Native Scalengi drawings based on the ArchiMate 4 concept taxonomy. */
const concepts = [
  // Shared concepts
  ["role", "Role", "Rôle", "Commun", "badge", "card"],
  [
    "collaboration",
    "Collaboration",
    "Collaboration",
    "Commun",
    "users",
    "card",
  ],
  ["service", "Service", "Service", "Commun", "sparkles", "pill"],
  ["process", "Process", "Processus", "Commun", "workflow", "pill"],
  ["function", "Function", "Fonction", "Commun", "settings", "card"],
  ["event", "Event", "Événement", "Commun", "zap", "hexagon"],
  ["path", "Path", "Chemin", "Commun", "route", "pill"],
  ["grouping", "Grouping", "Groupe", "Commun", "boxes", "group"],
  ["location", "Location", "Lieu", "Commun", "pin", "card"],
  // Business
  [
    "business-actor",
    "BusinessActor",
    "Acteur métier",
    "Métier",
    "user",
    "card",
  ],
  ["business-role", "BusinessRole", "Rôle métier", "Métier", "badge", "card"],
  [
    "business-collaboration",
    "BusinessCollaboration",
    "Collaboration métier",
    "Métier",
    "users",
    "card",
  ],
  [
    "business-interface",
    "BusinessInterface",
    "Interface métier",
    "Métier",
    "panel",
    "card",
  ],
  [
    "business-service",
    "BusinessService",
    "Service métier",
    "Métier",
    "sparkles",
    "pill",
  ],
  [
    "business-process",
    "BusinessProcess",
    "Processus métier",
    "Métier",
    "workflow",
    "pill",
  ],
  [
    "business-function",
    "BusinessFunction",
    "Fonction métier",
    "Métier",
    "settings",
    "card",
  ],
  [
    "business-event",
    "BusinessEvent",
    "Événement métier",
    "Métier",
    "zap",
    "hexagon",
  ],
  [
    "business-object",
    "BusinessObject",
    "Objet métier",
    "Métier",
    "file",
    "document",
  ],
  ["product", "Product", "Produit", "Métier", "package", "card"],
  // Application
  [
    "application-component",
    "ApplicationComponent",
    "Composant applicatif",
    "Application",
    "component",
    "component",
  ],
  [
    "application-collaboration",
    "ApplicationCollaboration",
    "Collaboration applicative",
    "Application",
    "users",
    "card",
  ],
  [
    "application-interface",
    "ApplicationInterface",
    "Interface applicative",
    "Application",
    "panel",
    "card",
  ],
  [
    "application-service",
    "ApplicationService",
    "Service applicatif",
    "Application",
    "sparkles",
    "pill",
  ],
  [
    "application-process",
    "ApplicationProcess",
    "Processus applicatif",
    "Application",
    "workflow",
    "pill",
  ],
  [
    "application-function",
    "ApplicationFunction",
    "Fonction applicative",
    "Application",
    "settings",
    "card",
  ],
  [
    "application-event",
    "ApplicationEvent",
    "Événement applicatif",
    "Application",
    "zap",
    "hexagon",
  ],
  [
    "data-object",
    "DataObject",
    "Objet de données",
    "Application",
    "database",
    "document",
  ],
  // Technology and physical
  ["node", "Node", "Nœud technique", "Technique", "server", "cube"],
  [
    "technology-interface",
    "TechnologyInterface",
    "Interface technique",
    "Technique",
    "panel",
    "card",
  ],
  ["device", "Device", "Équipement", "Technique", "monitor", "cube"],
  [
    "system-software",
    "SystemSoftware",
    "Logiciel système",
    "Technique",
    "code",
    "component",
  ],
  [
    "technology-collaboration",
    "TechnologyCollaboration",
    "Collaboration technique",
    "Technique",
    "users",
    "card",
  ],
  [
    "technology-service",
    "TechnologyService",
    "Service technique",
    "Technique",
    "sparkles",
    "pill",
  ],
  [
    "technology-process",
    "TechnologyProcess",
    "Processus technique",
    "Technique",
    "workflow",
    "pill",
  ],
  [
    "technology-function",
    "TechnologyFunction",
    "Fonction technique",
    "Technique",
    "settings",
    "card",
  ],
  [
    "technology-event",
    "TechnologyEvent",
    "Événement technique",
    "Technique",
    "zap",
    "hexagon",
  ],
  ["equipment", "Equipment", "Matériel", "Technique", "wrench", "cube"],
  ["facility", "Facility", "Installation", "Technique", "building", "cube"],
  [
    "communication-network",
    "CommunicationNetwork",
    "Réseau de communication",
    "Technique",
    "network",
    "card",
  ],
  [
    "distribution-network",
    "DistributionNetwork",
    "Réseau de distribution",
    "Technique",
    "gitfork",
    "card",
  ],
  ["artifact", "Artifact", "Artefact", "Technique", "file", "document"],
  ["material", "Material", "Matériau", "Technique", "layers", "cube"],
  // Motivation
  [
    "stakeholder",
    "Stakeholder",
    "Partie prenante",
    "Motivation",
    "user",
    "octagon",
  ],
  ["driver", "Driver", "Facteur", "Motivation", "compass", "octagon"],
  ["assessment", "Assessment", "Évaluation", "Motivation", "scan", "octagon"],
  ["goal", "Goal", "Objectif", "Motivation", "target", "octagon"],
  ["outcome", "Outcome", "Résultat", "Motivation", "flag", "octagon"],
  ["principle", "Principle", "Principe", "Motivation", "book", "octagon"],
  ["requirement", "Requirement", "Exigence", "Motivation", "list", "octagon"],
  ["meaning", "Meaning", "Signification", "Motivation", "message", "octagon"],
  ["value", "Value", "Valeur", "Motivation", "gem", "octagon"],
  // Strategy
  ["resource", "Resource", "Ressource", "Stratégie", "boxes", "card"],
  ["capability", "Capability", "Capacité", "Stratégie", "hexagon", "pill"],
  [
    "value-stream",
    "ValueStream",
    "Chaîne de valeur",
    "Stratégie",
    "route",
    "pill",
  ],
  [
    "course-of-action",
    "CourseOfAction",
    "Plan d’action",
    "Stratégie",
    "compass",
    "pill",
  ],
  // Implementation and migration
  [
    "work-package",
    "WorkPackage",
    "Lot de travaux",
    "Migration",
    "briefcase",
    "pill",
  ],
  [
    "deliverable",
    "Deliverable",
    "Livrable",
    "Migration",
    "package",
    "document",
  ],
  ["plateau", "Plateau", "Palier", "Migration", "layers", "card"],
] as const;

const theme = {
  Commun: { stroke: "#74675a", fill: "#f3efe8" },
  Métier: { stroke: "#876922", fill: "#fff5d8" },
  Application: { stroke: "#376e83", fill: "#e9f5fa" },
  Technique: { stroke: "#427250", fill: "#e9f6ec" },
  Motivation: { stroke: "#765586", fill: "#f4eafa" },
  Stratégie: { stroke: "#90662f", fill: "#fff1da" },
  Migration: { stroke: "#995c52", fill: "#fcebe8" },
} as const;

export const archimateRelationshipTypes = [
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
] as const;

export function archimateIssues(
  doc: DiagramDocument,
  registry: ShapeRegistry,
): SemanticIssue[] {
  const issues: SemanticIssue[] = [];
  const nodes = new Map(doc.nodes.map((node) => [node.id, node]));
  for (const edge of doc.edges) {
    const source = nodes.get(edge.sourceNodeId);
    const target = nodes.get(edge.targetNodeId);
    if (
      !source ||
      !target ||
      !source.shapeId.startsWith("archimate:") ||
      !target.shapeId.startsWith("archimate:")
    )
      continue;
    const relation = edge.properties["archimate:relationship"];
    if (
      relation !== undefined &&
      !archimateRelationshipTypes.includes(
        relation as (typeof archimateRelationshipTypes)[number],
      )
    ) {
      issues.push({
        code: "archimate-relationship",
        elementId: edge.id,
        message: "Type de relation ArchiMate inconnu.",
      });
    }
    if (source.id === target.id && relation !== "Association") {
      issues.push({
        code: "archimate-self-link",
        elementId: edge.id,
        message: "Seule une association peut relier un concept à lui-même.",
      });
    }
    if (
      relation === "Triggering" &&
      !/(Process|Function|Event|Service|WorkPackage|ValueStream)$/.test(
        registry.get(source.shapeId)?.semanticType ?? "",
      )
    ) {
      issues.push({
        code: "archimate-trigger-source",
        elementId: edge.id,
        message: "Un déclenchement part d'un comportement ArchiMate.",
      });
    }
  }
  return issues;
}

const relationshipVisuals: Record<string, RelationVisual> = {
  Composition: { line: "solid", start: "filled-diamond", end: "none" },
  Aggregation: { line: "solid", start: "diamond", end: "none" },
  Assignment: { line: "solid", start: "filled-circle", end: "filled-arrow" },
  Realization: { line: "dashed", end: "triangle" },
  Serving: { line: "solid", end: "arrow" },
  Access: { line: "dashed", end: "arrow" },
  Influence: { line: "dashed", end: "arrow" },
  Triggering: { line: "solid", end: "filled-arrow" },
  Flow: { line: "dashed", end: "filled-arrow" },
  Association: { line: "solid", end: "none" },
  Specialization: { line: "solid", end: "triangle" },
};

/** ArchiMate icon notation: structural rectangles, rounded behaviors, passive compartments. */
function presentation(
  id: string,
  frame: string,
): NonNullable<ShapeDefinition["visual"]> {
  const symbol = id.replace(/^(business|application|technology)-/, "");
  const frames: Record<
    string,
    NonNullable<ShapeDefinition["visual"]>["frame"]
  > = {
    object: "compartment",
    "data-object": "compartment",
    product: "compartment",
    event: "event",
    "value-stream": "chevron",
    artifact: "document",
    deliverable: "document",
    grouping: "group",
    plateau: "stack",
  };
  return {
    frame:
      frames[symbol] ??
      (frame === "card"
        ? "rectangle"
        : (frame as NonNullable<ShapeDefinition["visual"]>["frame"])),
    symbol:
      symbol === "grouping"
        ? undefined
        : ({
            "system-software": "software",
            "communication-network": "network",
            "distribution-network": "distribution",
            "data-object": "object",
          }[symbol] ?? symbol),
    fill: "#ffffff",
  };
}

export const archimateLibrary: DiagramLibrary = {
  id: "archimate",
  title: "ArchiMate 4",
  version: "0.1.0",
  shapes: concepts.map(([id, type, title, category, _icon, frame]) => ({
    id: `archimate:${id}`,
    title,
    category: `ArchiMate · ${category}`,
    kind: "custom",
    color: theme[category].stroke,
    appearance: {
      colorPolicy: "notation",
      // Keep the existing shared-concept colors when the manual slate preset becomes neutral.
      ...(category === "Commun"
        ? { fill: "#f6f8fb", stroke: "#7c899d", textColor: "#303e54" }
        : {}),
      tone: (
        {
          Commun: "slate",
          Métier: "amber",
          Application: "indigo",
          Technique: "mint",
          Motivation: "violet",
          Stratégie: "amber",
          Migration: "rose",
        } as Record<string, ScalengiTone>
      )[category],
      cornerRadius: 4,
    },
    visual: { ...presentation(id, frame), fill: theme[category].fill },
    defaultSize: { width: 156, height: 74 },
    semanticType: `archimate:${type}`,
    validateSemantics: archimateIssues,
    edgeVisual: (_document, edge) =>
      relationshipVisuals[
        String(edge.properties["archimate:relationship"] ?? "Association")
      ] ?? relationshipVisuals.Association!,
    propertyFields: [
      {
        key: "archimate:documentation",
        label: "Documentation",
        type: "textarea",
      },
    ],
    edgePropertyFields: [
      {
        key: "archimate:relationship",
        label: "Relation ArchiMate",
        type: "select",
        options: archimateRelationshipTypes.map((value) => ({
          value,
          label: value,
        })),
      },
      {
        key: "archimate:documentation",
        label: "Documentation",
        type: "textarea",
      },
    ],
  })),
};
