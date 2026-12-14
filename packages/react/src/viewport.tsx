import { FIT_PADDING, SHAPE_FIT_PADDING } from "./canvas-flow.js";
import { reducedMotion } from "./motion.js";
import { useEffect, useRef } from "react";
import {
  getNodesBounds,
  getViewportForBounds,
  useNodesInitialized,
  useOptionsStore,
  useReactFlow,
  useViewportStore,
  type Rect,
} from "@xyflow/react";
/**
 * A local navigation intent, independent of document transactions and authorization.
 *
 * `effect` (alpha.22) chains two diagrams like a zoom through an element:
 * - `dive` zooms into `nodeId` until it fills the view, as if entering it;
 * - `arrive` starts higher above the destination (zoomed out, same centre), as if
 *   the diagram were seen inside the entered element, then zooms in and settles on
 *   `nodeId` (or the whole diagram).
 * Going back up is the same move reversed:
 * - `rise` zooms out of the current view, as if leaving the diagram upwards;
 * - `emerge` starts inside `nodeId` (filling the view) and zooms out until it is
 *   framed, as if coming out of that element in the parent diagram.
 * The dive accelerates and the arrival decelerates, so chained together they read
 * as one continuous zoom. Reduced motion (host `data-motion` or system) makes both
 * instant. `onStart` runs once the arrival's first frame is in place (a host can
 * then lift a cover); `onComplete` runs once the camera has settled, also when the
 * request cannot be applied.
 */
export type DiagramViewportRequest = {
  key: number;
  nodeId?: string;
  duration?: number;
  effect?: "dive" | "arrive" | "rise" | "emerge";
  onStart?: () => void;
  onComplete?: () => void;
};
const easeIn = (t: number) => t * t * t;
const easeOut = (t: number) => 1 - (1 - t) ** 3;
const clampDuration = (value: number | undefined, fallback: number) =>
  Math.min(
    2000,
    Math.max(0, Number.isFinite(value) ? (value ?? fallback) : fallback),
  );
export function ViewportController({
  request,
}: {
  request?: DiagramViewportRequest;
}) {
  const initialized = useNodesInitialized();
  const flow = useReactFlow();
  const width = useViewportStore((state) => state.width);
  const height = useViewportStore((state) => state.height);
  const minZoom = useOptionsStore((state) => state.minZoom);
  const applied = useRef<DiagramViewportRequest | null>(null);
  useEffect(() => {
    if (!request || applied.current === request) return;
    if (!Number.isSafeInteger(request.key)) return;
    // An arrival on an empty diagram never initializes nodes: settle at once.
    const empty = flow.getNodes().length === 0;
    if (!initialized && !empty) return;
    if (!width || !height) return;
    const node = request.nodeId ? flow.getInternalNode(request.nodeId) : null;
    if (request.nodeId && !node && request.effect !== "rise") {
      if (request.effect) {
        // A missing target still completes the chained navigation.
        if (request.effect === "dive" || empty) {
          applied.current = request;
          request.onStart?.();
          request.onComplete?.();
          return;
        }
      } else return;
    }
    applied.current = request;
    const instant = reducedMotion();
    // An interrupted move also ends here: a newer request replaces this one.
    const complete = () => {
      if (applied.current === request) request.onComplete?.();
    };
    const start = () => request.onStart?.();
    const rect: Rect | null = node
      ? {
          x: node.internals.positionAbsolute.x,
          y: node.internals.positionAbsolute.y,
          width: node.measured.width ?? node.width ?? 0,
          height: node.measured.height ?? node.height ?? 0,
        }
      : null;
    if (request.effect === "dive") {
      if (!rect || instant) {
        start();
        complete();
        return;
      }
      // Past "fills the view": the element overflows the screen as the next diagram takes over.
      const zoom = Math.min(
        8,
        Math.max(
          flow.getZoom(),
          Math.min(
            width / Math.max(rect.width, 1),
            height / Math.max(rect.height, 1),
          ) * 2.2,
        ),
      );
      void flow
        .setCenter(rect.x + rect.width / 2, rect.y + rect.height / 2, {
          zoom,
          duration: clampDuration(request.duration, 650),
          ease: easeIn,
        })
        .then(complete, complete);
      return;
    }
    if (request.effect === "rise") {
      if (instant) {
        start();
        complete();
        return;
      }
      // Up and away from the same centre.
      const view = flow.getViewport();
      const zoom = Math.max(minZoom, view.zoom * 0.3);
      const centerX = (width / 2 - view.x) / view.zoom;
      const centerY = (height / 2 - view.y) / view.zoom;
      void flow
        .setViewport(
          {
            zoom,
            x: width / 2 - centerX * zoom,
            y: height / 2 - centerY * zoom,
          },
          { duration: clampDuration(request.duration, 600), ease: easeIn },
        )
        .then(complete, complete);
      return;
    }
    if (request.effect === "arrive" || request.effect === "emerge") {
      if (empty) {
        start();
        complete();
        return;
      }
      const bounds = rect ?? getNodesBounds(flow.getNodes());
      const target = getViewportForBounds(
        bounds,
        width,
        height,
        minZoom,
        rect ? 1.6 : 1,
        rect ? SHAPE_FIT_PADDING : FIT_PADDING,
      );
      if (instant) {
        void flow
          .setViewport(target, { duration: 0 })
          .then(start)
          .then(complete, complete);
        return;
      }
      // Arrive: higher above the same centre, the camera comes down into the diagram.
      // Emerge: inside the element, the camera backs out until it is framed.
      const centerX = rect
        ? rect.x + rect.width / 2
        : (width / 2 - target.x) / target.zoom;
      const centerY = rect
        ? rect.y + rect.height / 2
        : (height / 2 - target.y) / target.zoom;
      const startZoom =
        request.effect === "emerge" && rect
          ? Math.min(
              8,
              Math.min(
                width / Math.max(rect.width, 1),
                height / Math.max(rect.height, 1),
              ) * 2.2,
            )
          : Math.max(minZoom, target.zoom * 0.3);
      void flow
        .setViewport(
          {
            zoom: startZoom,
            x: width / 2 - centerX * startZoom,
            y: height / 2 - centerY * startZoom,
          },
          { duration: 0 },
        )
        .then(() => {
          start();
          return flow.setViewport(target, {
            duration: clampDuration(request.duration, 900),
            ease: easeOut,
          });
        })
        .then(complete, complete);
      return;
    }
    const duration = instant ? 0 : clampDuration(request.duration, 350);
    void flow.fitView({
      ...(request.nodeId ? { nodes: [{ id: request.nodeId }] } : {}),
      padding: request.nodeId ? SHAPE_FIT_PADDING : FIT_PADDING,
      maxZoom: request.nodeId ? 1.6 : 1,
      duration,
    });
  }, [initialized, request, flow, width, height, minZoom]);
  return null;
}
