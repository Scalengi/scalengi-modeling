import { useEffect, useRef } from "react";
import { useOptionsStore, useReactFlow } from "@xyflow/react";
import { reducedMotion } from "./motion.js";
import { QUICK_ADD_ARROW_HALF, QUICK_ADD_ARROW_OFFSET } from "./hover-zones.js";
import {
  coveredBy,
  panelShadow,
  revealOffset,
  visibleCanvasArea,
} from "./keep-visible.js";

/** A DOMRect keeps its sides on its prototype: copy them so spreads work. */
const plain = ({ left, top, right, bottom }: DOMRect) => ({
  left,
  top,
  right,
  bottom,
});

/** Screen space kept around the shape, beyond its quick-add buttons. */
const SCREEN_MARGIN_PX = 12;
const PAN_DURATION_MS = 240;

/**
 * When the properties panel opens or widens and hides the selected shape (or
 * its quick-add buttons), pans the canvas just enough to show it again. It
 * never zooms, never recentres, and does nothing unless the panel covers the
 * shape. Without a panel in
 * the same workbench it stays idle.
 */
export function KeepSelectionVisible({ nodeId }: { nodeId: string | null }) {
  const flow = useReactFlow();
  const domNode = useOptionsStore((state) => state.domNode);
  const pressed = useRef(false);
  useEffect(() => {
    // A pan in the middle of a press would move a shape being dragged.
    const down = () => (pressed.current = true);
    const up = () => (pressed.current = false);
    window.addEventListener("pointerdown", down, true);
    window.addEventListener("pointerup", up, true);
    window.addEventListener("pointercancel", up, true);
    return () => {
      window.removeEventListener("pointerdown", down, true);
      window.removeEventListener("pointerup", up, true);
      window.removeEventListener("pointercancel", up, true);
    };
  }, []);
  useEffect(() => {
    if (!nodeId || !domNode) return;
    const workbench = domNode.closest(".sd-workbench");
    const findPanel = () =>
      workbench?.querySelector<HTMLElement>("[data-diagram-inspector]") ?? null;
    let frame = 0;
    // Set when a check waits for the end of a press; other clicks never pan.
    let deferred = false;
    const reveal = () => {
      const panel = findPanel();
      const node = flow.getInternalNode(nodeId);
      if (!panel || !node) return;
      const view = flow.getViewport();
      const canvas = plain(domNode.getBoundingClientRect());
      const { x, y } = node.internals.positionAbsolute;
      const width = node.measured.width ?? node.width ?? 0;
      const height = node.measured.height ?? node.height ?? 0;
      const left = canvas.left + view.x + x * view.zoom;
      const top = canvas.top + view.y + y * view.zoom;
      const target = {
        left,
        top,
        right: left + width * view.zoom,
        bottom: top + height * view.zoom,
      };
      const margin =
        (QUICK_ADD_ARROW_OFFSET + QUICK_ADD_ARROW_HALF) * view.zoom +
        SCREEN_MARGIN_PX;
      const box = plain(panel.getBoundingClientRect());
      // Only the panel is a reason to move: a shape cut by another canvas
      // edge, or anywhere the panel does not reach, stays where it is.
      if (!coveredBy(target, panelShadow(canvas, box), margin)) return;
      const offset = revealOffset(
        target,
        visibleCanvasArea(canvas, [box]),
        margin,
      );
      if (!offset.x && !offset.y) return;
      void flow.setViewport(
        { x: view.x + offset.x, y: view.y + offset.y, zoom: view.zoom },
        { duration: reducedMotion(domNode) ? 0 : PAN_DURATION_MS },
      );
    };
    const schedule = () => {
      cancelAnimationFrame(frame);
      deferred = pressed.current;
      if (deferred) return;
      // After layout, once the panel has taken its place.
      frame = requestAnimationFrame(reveal);
    };
    const released = () => {
      if (deferred && !pressed.current) schedule();
    };
    // The panel opens with the selection; it may also widen or the canvas shrink.
    const resize = new ResizeObserver(schedule);
    resize.observe(domNode);
    const panel = findPanel();
    if (panel) resize.observe(panel);
    window.addEventListener("pointerup", released);
    schedule();
    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      window.removeEventListener("pointerup", released);
    };
  }, [nodeId, domNode, flow]);
  return null;
}
