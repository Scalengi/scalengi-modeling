import type { PointerEvent as ReactPointerEvent } from "react";
import type { ReactFlowInstance } from "@xyflow/react";
import type {
  DiagramDocument,
  ShapeRegistry,
  Side,
} from "@scalengi/modeling-core";
import {
  captionBelow,
  quickAddMargin,
  quickAddSideAt,
  reachableFrom,
  type QuickAddHoverStore,
} from "./hover-zones.js";
import { shapeAt } from "./links.js";

/**
 * Shows the approached side of a selected shape. A `tap` prepares the arrow
 * for the selection committed by the same touch/pen gesture.
 */
export function trackQuickAddSide(
  event: ReactPointerEvent<HTMLDivElement>,
  tap: boolean,
  {
    enabled,
    flow,
    document,
    registry,
    selected,
    editable,
    quickHover,
  }: {
    /** Quick-add on, select mode, editable canvas, no link being drawn. */
    enabled: boolean;
    flow: Pick<ReactFlowInstance, "getZoom" | "screenToFlowPosition">;
    document: DiagramDocument;
    registry: ShapeRegistry;
    selected: readonly string[];
    editable: (id: string) => boolean;
    quickHover: QuickAddHoverStore;
  },
) {
  if (!enabled || event.buttons !== 0) {
    quickHover.clear();
    return;
  }
  const zoom = flow.getZoom();
  const point = flow.screenToFlowPosition({
    x: event.clientX,
    y: event.clientY,
  });
  const sideOf = (id: string, current: Side | null) => {
    const node = document.nodes.find((n) => n.id === id);
    if (
      !node ||
      (!tap && !selected.includes(id)) ||
      registry.get(node.shapeId)?.container ||
      !editable(id)
    )
      return null;
    return quickAddSideAt(
      { ...node.position, ...node.size },
      point,
      zoom,
      current,
      tap,
      captionBelow(node, registry.get(node.shapeId)),
    );
  };
  // The shown arrow keeps priority while the pointer heads to its button.
  const shown = quickHover.get();
  const kept = shown && sideOf(shown.id, shown.side);
  if (shown && kept) return quickHover.set({ id: shown.id, side: kept });
  // Over the text drawn under a symbol, a press slides the text: no arrow
  // opens on top of it. One already shown stays reachable (above).
  if ((event.target as Element | null)?.closest?.(".sd-caption-movable"))
    return quickHover.set(null);
  const hit = shapeAt(document, registry, point, quickAddMargin(zoom));
  // No arrow opens over a neighbour, where a press must move that neighbour.
  const node = hit && document.nodes.find((n) => n.id === hit.id);
  const side =
    node && reachableFrom(document, registry, point)(node)
      ? sideOf(node.id, null)
      : null;
  quickHover.set(node && side ? { id: node.id, side } : null);
}
