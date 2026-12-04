import { ModelingError } from "./diagnostics.js";
import type { DiagramDocument, Point, Size } from "./model.js";
/** Ephemeral geometry; never apply this message to the persisted document. */
export type DiagramInteraction = {
  protocolVersion: 1;
  documentId: string;
  gestureId: string;
  sequence: number;
  phase: "update" | "commit" | "cancel";
  kind: "move" | "resize";
  nodes: readonly { id: string; position: Point; size: Size }[];
};
export type InteractionPreview = {
  event: DiagramInteraction;
  receivedAt: number;
};
/** Keep the last sequence even after expiry/cancel, until the host removes the session. */
export function receiveInteractionPreview(
  previous: InteractionPreview | undefined,
  event: DiagramInteraction,
  document: DiagramDocument,
  receivedAt: number,
): InteractionPreview {
  if (
    event.protocolVersion !== 1 ||
    event.documentId !== document.id ||
    !Number.isSafeInteger(event.sequence) ||
    event.sequence < 1 ||
    !Number.isFinite(receivedAt) ||
    typeof event.gestureId !== "string" ||
    !event.gestureId ||
    event.gestureId.length > 120 ||
    !["update", "commit", "cancel"].includes(event.phase) ||
    !["move", "resize"].includes(event.kind) ||
    !Array.isArray(event.nodes) ||
    event.nodes.length > 1000
  )
    throw new ModelingError(
      "core.invalid-interaction-preview",
      "Aperçu d’interaction invalide",
    );
  const ids = new Set<string>();
  for (const node of event.nodes) {
    if (
      typeof node.id !== "string" ||
      ids.has(node.id) ||
      !document.nodes.some((n) => n.id === node.id) ||
      ![node.position?.x, node.position?.y].every(
        (v) => Number.isFinite(v) && Math.abs(v) <= 1e7,
      ) ||
      ![node.size?.width, node.size?.height].every(
        (v) => Number.isFinite(v) && v > 0 && v <= 100000,
      )
    )
      throw new ModelingError(
        "core.invalid-preview-geometry",
        "Géométrie d’aperçu invalide",
      );
    ids.add(node.id);
  }
  if (
    previous &&
    previous.event.documentId === document.id &&
    event.sequence <= previous.event.sequence
  )
    return previous;
  return { event: structuredClone(event), receivedAt };
}
export function visibleInteractionNodes(
  preview: InteractionPreview,
  document: DiagramDocument,
  now: number,
  ttlMs = 2000,
): DiagramInteraction["nodes"] {
  if (
    preview.event.documentId !== document.id ||
    preview.event.phase === "cancel" ||
    now - preview.receivedAt >= ttlMs
  )
    return [];
  const nodes = preview.event.nodes.filter((node) =>
    document.nodes.some((n) => n.id === node.id),
  );
  if (
    preview.event.phase === "commit" &&
    nodes.every((node) => {
      const actual = document.nodes.find((n) => n.id === node.id)!;
      return (
        actual.position.x === node.position.x &&
        actual.position.y === node.position.y &&
        actual.size.width === node.size.width &&
        actual.size.height === node.size.height
      );
    })
  )
    return [];
  return nodes;
}
