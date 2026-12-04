import {
  organizationLibrary,
  capabilitiesLibrary,
  sipocLibrary,
  c4Library,
} from "./business.js";
import {
  basicLibrary,
  type DiagramLibrary,
  type ShapeDefinition,
} from "@scalengi/modeling-core";
import { bpmnLibrary } from "./bpmn.js";
import { archimateLibrary } from "./archimate.js";
import { grafcetLibrary } from "./grafcet.js";
import { umlLibrary } from "./uml.js";
export { basicLibrary, bpmnLibrary, archimateLibrary, umlLibrary };
export {
  umlClassifierShapes,
  umlEdgePropertyFields,
  umlEdgeVisual,
  umlIssues,
  umlKeys,
  umlMetaclass,
  umlRelationship,
  umlRelationshipTypes,
  type UmlRelationshipType,
} from "./uml.js";
export * from "./uml-notation.js";
export { archimateIssues, archimateRelationshipTypes } from "./archimate.js";
export {
  grafcetLibrary,
  grafcetIssues,
  grafcetDiagnostics,
  grafcetEdgeVisual,
} from "./grafcet.js";
const shape = (
  id: string,
  title: string,
  kind: ShapeDefinition["kind"],
): ShapeDefinition => ({
  id,
  title,
  category: "Organigramme",
  kind,
  color: "#64748b",
  defaultSize:
    kind === "diamond"
      ? { width: 64, height: 64 }
      : kind === "ellipse"
        ? { width: 48, height: 48 }
        : { width: 140, height: 72 },
});
export const flowchartLibrary: DiagramLibrary = {
  id: "flowchart",
  title: "Organigramme",
  version: "0.1.0",
  shapes: [
    shape("flowchart:process", "Traitement", "rounded"),
    shape("flowchart:decision", "Décision", "diamond"),
    shape("flowchart:terminal", "Début / fin", "ellipse"),
    shape("flowchart:document", "Document", "note"),
  ],
};
export const bundledLibraries = [
  basicLibrary,
  flowchartLibrary,
  bpmnLibrary,
  archimateLibrary,
  grafcetLibrary,
  umlLibrary,
  organizationLibrary,
  capabilitiesLibrary,
  sipocLibrary,
  c4Library,
] as const;

export {
  organizationLibrary,
  capabilitiesLibrary,
  sipocLibrary,
  c4Library,
} from "./business.js";
