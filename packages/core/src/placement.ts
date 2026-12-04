import { ModelingError } from "./diagnostics.js";
import type { DiagramDocument, ShapeRegistry } from "./model.js";
import { MAX_EDGES, MAX_NODES, validateDocument } from "./portable.js";

export type PlacementMode = "replace" | "beside";
export type PlacementOptions = {
  /** Space left between the current diagram and the imported one. */
  gap?: number;
  /** Fresh identifiers for "beside"; defaults to `crypto.randomUUID`. */
  newId?: () => string;
};

/**
 * Brings an imported diagram into an existing canvas, which keeps its
 * identity and title.
 * - "replace": the imported content takes the place of the current one.
 * - "beside": the imported content gets fresh identifiers and lands to the
 *   right of the current one, top-aligned, bend points included.
 */
export function placeDocument(
  base: DiagramDocument,
  imported: DiagramDocument,
  registry: ShapeRegistry,
  mode: PlacementMode,
  options: PlacementOptions = {},
): DiagramDocument {
  if (mode === "replace") {
    const next = { ...base, nodes: imported.nodes, edges: imported.edges };
    validateDocument(next, registry);
    return next;
  }
  if (
    base.nodes.length + imported.nodes.length > MAX_NODES ||
    base.edges.length + imported.edges.length > MAX_EDGES
  )
    throw new ModelingError(
      "core.diagram-would-exceed-maximum-size",
      "Le schéma dépasserait la taille maximale",
    );
  const newId = options.newId ?? (() => crypto.randomUUID());
  const gap = options.gap ?? 120;
  const box = (doc: DiagramDocument) =>
    doc.nodes.length
      ? {
          left: Math.min(...doc.nodes.map((n) => n.position.x)),
          top: Math.min(...doc.nodes.map((n) => n.position.y)),
          right: Math.max(...doc.nodes.map((n) => n.position.x + n.size.width)),
        }
      : undefined;
  const current = box(base),
    incoming = box(imported);
  const shift =
    current && incoming
      ? {
          x: current.right + gap - incoming.left,
          y: current.top - incoming.top,
        }
      : { x: 0, y: 0 };
  const ids = new Map<string, string>();
  for (const element of [...imported.nodes, ...imported.edges])
    ids.set(element.id, newId());
  const moved = (p: { x: number; y: number }) => ({
    x: p.x + shift.x,
    y: p.y + shift.y,
  });
  const next: DiagramDocument = {
    ...base,
    nodes: [
      ...base.nodes,
      ...imported.nodes.map((node) => ({
        ...node,
        id: ids.get(node.id)!,
        ...(node.parentId ? { parentId: ids.get(node.parentId)! } : {}),
        ...(node.attachedToId
          ? { attachedToId: ids.get(node.attachedToId)! }
          : {}),
        position: moved(node.position),
      })),
    ],
    edges: [
      ...base.edges,
      ...imported.edges.map((edge) => ({
        ...edge,
        id: ids.get(edge.id)!,
        sourceNodeId: ids.get(edge.sourceNodeId)!,
        targetNodeId: ids.get(edge.targetNodeId)!,
        ...(edge.waypoints ? { waypoints: edge.waypoints.map(moved) } : {}),
      })),
    ],
  };
  validateDocument(next, registry);
  return next;
}
