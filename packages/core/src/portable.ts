import { ModelingError } from "./diagnostics.js";
import { validateContainment } from "./containment.js";
import { validateAttachments } from "./attachment.js";
import { validateStyle } from "./styles.js";
import type {
  DiagramDocument,
  DiagramEdge,
  DiagramNode,
  PropertyValue,
  ShapeRegistry,
} from "./model.js";

export const MAX_DOCUMENT_BYTES = 5_000_000;
export const MAX_NODES = 10_000;
export const MAX_EDGES = 30_000;
export const MAX_WAYPOINTS = 64;
const forbiddenKeys = new Set(["__proto__", "prototype", "constructor"]);
const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const validId = (value: unknown): value is string =>
  typeof value === "string" &&
  value.length > 0 &&
  value.length <= 120 &&
  !forbiddenKeys.has(value);
const validText = (value: unknown, max: number): value is string =>
  typeof value === "string" && value.length <= max;
const validNumber = (value: unknown, max = 1_000_000): value is number =>
  typeof value === "number" && Number.isFinite(value) && Math.abs(value) <= max;
const documentKeys = new Set([
  "schemaVersion",
  "id",
  "title",
  "nodes",
  "edges",
]);
const nodeKeys = new Set([
  "id",
  "shapeId",
  "label",
  "position",
  "size",
  "properties",
  "style",
  "parentId",
  "attachedToId",
  "labelOffset",
]);
const edgeKeys = new Set([
  "id",
  "sourceNodeId",
  "targetNodeId",
  "sourcePort",
  "targetPort",
  "sourceAnchor",
  "targetAnchor",
  "waypoints",
  "kind",
  "label",
  "labelPosition",
  "properties",
  "style",
]);
/**
 * The document contract is closed: a field outside it is refused rather than
 * carried along, so an import cannot smuggle unbounded data past the limits.
 * Business data belongs in `properties`, which is bounded.
 */
function onlyKeys(
  value: Record<string, unknown>,
  allowed: ReadonlySet<string>,
  what: string,
) {
  for (const key of Object.keys(value))
    if (!allowed.has(key)) {
      const field = `${what}.${key.slice(0, 80)}`;
      throw new ModelingError("core.unknown-field", "Champ inconnu : {field}", {
        field,
      });
    }
}
/** Farthest a text may be moved from its default place, in pixels. */
export const MAX_LABEL_OFFSET = 2_000;
const isPoint = (
  value: unknown,
  max?: number,
): value is { x: number; y: number } =>
  isRecord(value) &&
  Object.keys(value).length === 2 &&
  validNumber(value.x, max) &&
  validNumber(value.y, max);

/** Shared with transactions: an anchor stays inside the shape bounds. */
export function validAnchor(value: unknown): boolean {
  return (
    isRecord(value) &&
    Object.keys(value).length === 2 &&
    validNumber(value.x, 1) &&
    validNumber(value.y, 1) &&
    value.x >= 0 &&
    value.y >= 0
  );
}
/** A text moved by hand stays near what it names. */
export function validLabelOffset(value: unknown): boolean {
  return isPoint(value, MAX_LABEL_OFFSET);
}
/** Shared with transactions. */
export function validLinkLabelPosition(value: unknown): boolean {
  if (!isRecord(value)) return false;
  const keys = Object.keys(value);
  return (
    keys.every((k) => ["along", "beside", "offset"].includes(k)) &&
    ["start", "middle", "end"].includes(value.along as string) &&
    typeof value.beside === "boolean" &&
    (value.offset === undefined || validLabelOffset(value.offset))
  );
}
export function validWaypoints(value: unknown): boolean {
  return (
    Array.isArray(value) &&
    value.length <= MAX_WAYPOINTS &&
    value.every((point) => isPoint(point))
  );
}

function validateProperties(
  value: unknown,
): asserts value is Record<string, PropertyValue> {
  if (!isRecord(value) || Object.keys(value).length > 100)
    throw new ModelingError("core.invalid-properties", "Propriétés invalides");
  for (const [key, entry] of Object.entries(value)) {
    if (
      !validId(key) ||
      key.length > 80 ||
      !(
        entry === null ||
        typeof entry === "boolean" ||
        validText(entry, 1000) ||
        validNumber(entry)
      )
    ) {
      throw new ModelingError("core.invalid-property", "Propriété invalide");
    }
  }
}

function validateNode(
  value: unknown,
  registry: ShapeRegistry,
): asserts value is DiagramNode {
  if (
    !isRecord(value) ||
    !validId(value.id) ||
    !validId(value.shapeId) ||
    !registry.has(value.shapeId) ||
    !validText(value.label, 300)
  )
    throw new ModelingError(
      "core.invalid-node-or-unknown-shape",
      "Nœud invalide ou forme inconnue",
    );
  onlyKeys(value, nodeKeys, "node");
  if (!isPoint(value.position))
    throw new ModelingError("core.invalid-position", "Position invalide");
  if (
    !isRecord(value.size) ||
    Object.keys(value.size).length !== 2 ||
    !validNumber(value.size.width, 100_000) ||
    !validNumber(value.size.height, 100_000) ||
    value.size.width < 24 ||
    value.size.height < 24
  )
    throw new ModelingError("core.invalid-dimensions", "Dimensions invalides");
  if (
    "parentId" in value &&
    value.parentId !== undefined &&
    !validId(value.parentId)
  )
    throw new ModelingError("core.invalid-container", "Conteneur invalide");
  if (
    "attachedToId" in value &&
    value.attachedToId !== undefined &&
    (!validId(value.attachedToId) || value.attachedToId === value.id)
  )
    throw new ModelingError("core.invalid-attachment", "Rattachement invalide");
  if (value.labelOffset !== undefined && !validLabelOffset(value.labelOffset))
    throw new ModelingError(
      "core.invalid-label-position",
      "Position du texte invalide",
    );
  validateProperties(value.properties);
  if (value.style !== undefined) validateStyle(value.style);
}

function validateEdge(value: unknown): asserts value is DiagramEdge {
  if (
    !isRecord(value) ||
    !validId(value.id) ||
    !validId(value.sourceNodeId) ||
    !validId(value.targetNodeId) ||
    !validId(value.kind) ||
    !validText(value.label, 300)
  )
    throw new ModelingError("core.invalid-link", "Lien invalide");
  onlyKeys(value, edgeKeys, "edge");
  if (value.sourcePort !== undefined && !validId(value.sourcePort))
    throw new ModelingError("core.invalid-source-port", "Port source invalide");
  if (value.targetPort !== undefined && !validId(value.targetPort))
    throw new ModelingError("core.invalid-target-port", "Port cible invalide");
  for (const key of ["sourceAnchor", "targetAnchor"] as const)
    if (value[key] !== undefined && !validAnchor(value[key]))
      throw new ModelingError(
        "core.invalid-anchor-point",
        "Point d’accroche invalide",
      );
  if (value.waypoints !== undefined && !validWaypoints(value.waypoints))
    throw new ModelingError(
      "core.invalid-waypoints",
      "Points de passage invalides",
    );
  if (
    value.labelPosition !== undefined &&
    !validLinkLabelPosition(value.labelPosition)
  )
    throw new ModelingError(
      "core.invalid-label-position",
      "Position du texte invalide",
    );
  validateProperties(value.properties);
  if (value.style !== undefined) validateStyle(value.style);
}

/** Every shape and link on its own, with unique ids and links between known shapes. */
function validateElements(
  nodes: readonly unknown[],
  edges: readonly unknown[],
  registry: ShapeRegistry,
): void {
  if (nodes.length > MAX_NODES || edges.length > MAX_EDGES)
    throw new ModelingError("core.document-too-large", "Document trop grand");
  const nodeIds = new Set<string>();
  for (const node of nodes) {
    validateNode(node, registry);
    if (nodeIds.has(node.id))
      throw new ModelingError("core.duplicate-node", "Nœud dupliqué");
    nodeIds.add(node.id);
  }
  const edgeIds = new Set<string>();
  for (const edge of edges) {
    validateEdge(edge);
    if (
      nodeIds.has(edge.id) ||
      edgeIds.has(edge.id) ||
      !nodeIds.has(edge.sourceNodeId) ||
      !nodeIds.has(edge.targetNodeId)
    )
      throw new ModelingError(
        "core.duplicate-or-orphaned-link",
        "Lien dupliqué ou orphelin",
      );
    edgeIds.add(edge.id);
  }
}

export function validateDocument(
  value: unknown,
  registry: ShapeRegistry,
): DiagramDocument {
  if (
    !isRecord(value) ||
    value.schemaVersion !== 1 ||
    !validId(value.id) ||
    !validText(value.title, 300) ||
    !Array.isArray(value.nodes) ||
    !Array.isArray(value.edges)
  )
    throw new ModelingError(
      "core.invalid-document-or-unsupported-version",
      "Document invalide ou version non prise en charge",
    );
  onlyKeys(value, documentKeys, "document");
  validateElements(value.nodes, value.edges, registry);
  validateContainment(value as DiagramDocument, registry);
  validateAttachments(value as DiagramDocument, registry);
  return value as DiagramDocument;
}

export function importDocument(
  raw: string,
  registry: ShapeRegistry,
): DiagramDocument {
  if (new TextEncoder().encode(raw).byteLength > MAX_DOCUMENT_BYTES)
    throw new ModelingError("core.file-too-large", "Fichier trop grand");
  return validateDocument(JSON.parse(raw) as unknown, registry);
}

export function exportDocument(
  document: DiagramDocument,
  registry: ShapeRegistry,
): string {
  validateDocument(document, registry);
  let raw = JSON.stringify(document, null, 2);
  // Large documents should not exhaust the byte budget on indentation alone.
  // The same structure and input byte limit apply to both JSON layouts.
  if (new TextEncoder().encode(raw).byteLength > MAX_DOCUMENT_BYTES)
    raw = JSON.stringify(document);
  if (new TextEncoder().encode(raw).byteLength > MAX_DOCUMENT_BYTES)
    throw new ModelingError("core.document-too-large", "Document trop grand");
  return raw;
}

/**
 * Shapes and links copied out of a diagram, on their own. They may come from
 * any clipboard: read them with `importFragment` only.
 */
export type DiagramFragment = {
  format: "scalengi-modeling/fragment";
  version: 1;
  nodes: DiagramNode[];
  edges: DiagramEdge[];
};
const fragmentKeys = new Set(["format", "version", "nodes", "edges"]);

/** Untrusted text to a fragment, under the same limits as a document. */
export function importFragment(
  raw: string,
  registry: ShapeRegistry,
): DiagramFragment {
  if (new TextEncoder().encode(raw).byteLength > MAX_DOCUMENT_BYTES)
    throw new ModelingError("core.file-too-large", "Fichier trop grand");
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    value = undefined;
  }
  if (
    !isRecord(value) ||
    value.format !== "scalengi-modeling/fragment" ||
    value.version !== 1 ||
    !Array.isArray(value.nodes) ||
    !Array.isArray(value.edges)
  )
    throw new ModelingError(
      "core.invalid-fragment",
      "Le contenu copié n’est pas lisible",
    );
  onlyKeys(value, fragmentKeys, "fragment");
  const unknown = value.nodes.find(
    (node) =>
      isRecord(node) && validId(node.shapeId) && !registry.has(node.shapeId),
  ) as { shapeId: string } | undefined;
  if (unknown)
    throw new ModelingError(
      "core.unknown-shape",
      "Forme inconnue : {shapeId}",
      { shapeId: unknown.shapeId },
    );
  validateElements(value.nodes, value.edges, registry);
  const fragment = value as DiagramFragment;
  const ids = new Set(fragment.nodes.map((node) => node.id));
  for (const { parentId, attachedToId } of fragment.nodes) {
    if (parentId && !ids.has(parentId))
      throw new ModelingError("core.invalid-container", "Conteneur invalide");
    if (attachedToId && !ids.has(attachedToId))
      throw new ModelingError(
        "core.invalid-attachment",
        "Rattachement invalide",
      );
  }
  return fragment;
}

/** The fragment as text, refused above the limit that `importFragment` accepts. */
export function exportFragment(fragment: DiagramFragment): string {
  const raw = JSON.stringify(fragment);
  if (new TextEncoder().encode(raw).byteLength > MAX_DOCUMENT_BYTES)
    throw new ModelingError("core.document-too-large", "Document trop grand");
  return raw;
}
