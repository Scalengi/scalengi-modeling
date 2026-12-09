import { noticeOf, type CanvasNoticeMessage } from "./canvas-notice.js";
import { useRef, useState, type PointerEvent } from "react";
import { useReactFlow } from "@xyflow/react";
import {
  anchorPoint,
  connectElements,
  relativeAnchor,
  outlineIntersection,
  type DiagramDocument,
  type Point,
  type RelativeAnchor,
  type RouteShape,
  type ShapeRegistry,
} from "@scalengi/modeling-core";
import {
  AttachPreview,
  OUTLINE_SNAP,
  attachment,
  capture,
  borderAt,
  canEndLink,
  shapeAt,
  shapeFromInternal,
  type BorderHoverStore,
} from "./links.js";
import { BORDER_INNER_PX, BORDER_OUTER_PX } from "./hover-zones.js";

type Attach = { id: string; shape: RouteShape; anchor: RelativeAnchor | null };
export type LinkToolState = {
  source: Attach;
  pointer: Point;
  target: Attach | null;
  /** Click on the source without moving: the next click chooses the target. */
  armed: boolean;
};

/**
 * Relation tool: press on any part of a shape and slide to another one. Pressing or
 * releasing near an outline pins that precise point; anywhere inside, the end floats.
 */
export function useLinkTool({
  document,
  registry,
  enabled,
  canEdit,
  onChange,
  onNotice,
  onDropEmpty,
  borderEnabled = false,
  borderHover,
  onBorderClick,
}: {
  document: DiagramDocument;
  registry: ShapeRegistry;
  enabled: boolean;
  canEdit: (id: string) => boolean;
  onChange: (next: DiagramDocument, basis?: DiagramDocument) => boolean | void;
  onNotice: (message: CanvasNoticeMessage) => void;
  /** A link drawn from a grip and released on empty canvas. */
  onDropEmpty?: (sourceId: string, point: Point, client: Point) => void;
  /** Pressing on a shape's outline and sliding draws a link, in the selection tool. */
  borderEnabled?: boolean;
  borderHover?: BorderHoverStore;
  /** Click (no slide) on an outline: selects that shape. */
  onBorderClick?: (id: string) => void;
}) {
  const flow = useReactFlow();
  const [state, setState] = useState<LinkToolState | null>(null);
  const pressed = useRef<{ pointerId: number; x: number; y: number } | null>(
    null,
  );
  /** Gesture started from a shape's grip, in any tool: a click stays a click. */
  const grip = useRef<{
    fromBorder: boolean;
    sourceId: string;
    anchor: RelativeAnchor | null;
    pointerId: number;
    x: number;
    y: number;
  } | null>(null);
  /** Outline under a pointer, unless it is over a control, a link or a held modifier. */
  const findBorder = (event: PointerEvent<Element>) => {
    if (!borderEnabled || event.shiftKey || event.metaKey || event.ctrlKey)
      return undefined;
    const target = event.target as Element | null;
    if (
      target?.closest?.(
        "button, input, textarea, select, [contenteditable='true'], .nodrag, .sd-resize-control, .react-flow__edge, .react-flow__panel, .react-flow__minimap, .react-flow__controls",
      )
    )
      return undefined;
    const zoom = flow.getZoom();
    const hit = borderAt(
      document,
      registry,
      flow.screenToFlowPosition({ x: event.clientX, y: event.clientY }),
      BORDER_OUTER_PX / zoom,
      BORDER_INNER_PX / zoom,
    );
    return hit && canEdit(hit.id) ? hit : undefined;
  };
  const tolerance = () => OUTLINE_SNAP / flow.getZoom();
  const isContainer = (id: string) =>
    !!registry.get(document.nodes.find((n) => n.id === id)?.shapeId ?? "")
      ?.container;
  /**
   * Shape under the pointer. With `exclude` (the source of a link being drawn)
   * it is the end of that link, as `canEndLink` decides.
   */
  const locate = (event: PointerEvent, exclude?: string): Attach | null => {
    const point = flow.screenToFlowPosition({
      x: event.clientX,
      y: event.clientY,
    });
    // Over the source itself there is no target, even if a container lies beneath.
    const hit = shapeAt(document, registry, point, tolerance());
    if (!hit || hit.id === exclude || !canEdit(hit.id)) return null;
    if (
      exclude !== undefined &&
      !canEndLink(document, registry, hit, point, tolerance())
    )
      return null;
    return {
      ...hit,
      anchor: attachment(hit.shape, point, tolerance(), event.altKey),
    };
  };
  const reset = () => {
    pressed.current = null;
    grip.current = null;
    setState(null);
  };
  /** Starts a link from a shape's grip; the line appears once the pointer moves. */
  const begin = (
    sourceId: string,
    event: PointerEvent<Element>,
    anchor: RelativeAnchor | null = null,
    // Without capture a click on an outline still reaches the shape and selects it.
    captured = true,
  ) => {
    if (event.button !== 0 || !canEdit(sourceId)) return;
    if (captured) capture(event);
    grip.current = {
      fromBorder: !captured,
      sourceId,
      anchor,
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY,
    };
  };
  const gripMove = (event: PointerEvent<Element>) => {
    const g = grip.current;
    if (!g || g.pointerId !== event.pointerId) return false;
    // Released outside the editor: the gesture is over.
    if (event.buttons === 0) {
      reset();
      return true;
    }
    const pointer = flow.screenToFlowPosition({
      x: event.clientX,
      y: event.clientY,
    });
    if (!state) {
      if (Math.hypot(event.clientX - g.x, event.clientY - g.y) <= 4)
        return true;
      const node = flow.getInternalNode(g.sourceId);
      const shape = shapeFromInternal(node);
      if (!shape) return true;
      setState({
        source: { id: g.sourceId, shape, anchor: g.anchor },
        pointer,
        target: null,
        armed: false,
      });
      return true;
    }
    setState({ ...state, pointer, target: locate(event, g.sourceId) });
    return true;
  };
  const gripUp = (event: PointerEvent<Element>) => {
    const g = grip.current;
    if (!g || g.pointerId !== event.pointerId) return false;
    grip.current = null;
    if (!state) {
      if (g.fromBorder) onBorderClick?.(g.sourceId);
      return true;
    }
    setState(null);
    const target = locate(event, g.sourceId);
    if (target) {
      connect(state.source, target);
      return true;
    }
    // Released on empty canvas, or inside a pool or group away from its
    // border: a new shape goes there.
    const under = locate(event);
    if (!under || (under.id !== g.sourceId && isContainer(under.id)))
      onDropEmpty?.(
        g.sourceId,
        flow.screenToFlowPosition({ x: event.clientX, y: event.clientY }),
        { x: event.clientX, y: event.clientY },
      );
    return true;
  };
  const connect = (source: Attach, target: Attach) => {
    try {
      onChange(
        connectElements(document, {
          sourceNodeId: source.id,
          targetNodeId: target.id,
          ...(source.anchor ? { sourceAnchor: source.anchor } : {}),
          ...(target.anchor ? { targetAnchor: target.anchor } : {}),
        }),
        document,
      );
    } catch (error) {
      onNotice(noticeOf(error, "Lien refusé"));
    }
  };
  const handlers = {
    onPointerDownCapture(event: PointerEvent<HTMLDivElement>) {
      if (!enabled && event.button === 0) {
        const border = findBorder(event);
        if (!border) return;
        // Pressed on an outline: a slide draws a link, a click still selects.
        event.stopPropagation();
        event.preventDefault();
        borderHover?.set(null);
        begin(
          border.id,
          event,
          event.altKey
            ? relativeAnchor(border.shape.bounds, border.point)
            : null,
          false,
        );
        return;
      }
      if (!enabled || event.button !== 0) return;
      const point = flow.screenToFlowPosition({
        x: event.clientX,
        y: event.clientY,
      });
      if (state?.armed) {
        const target = locate(event, state.source.id);
        if (!target) {
          if (!locate(event)) reset();
          return;
        }
        event.stopPropagation();
        event.preventDefault();
        pressed.current = {
          pointerId: event.pointerId,
          x: event.clientX,
          y: event.clientY,
        };
        capture(event);
        setState({ ...state, pointer: point, target, armed: false });
        return;
      }
      const source = locate(event);
      if (!source) return;
      event.stopPropagation();
      event.preventDefault();
      capture(event);
      pressed.current = {
        pointerId: event.pointerId,
        x: event.clientX,
        y: event.clientY,
      };
      setState({ source, pointer: point, target: null, armed: false });
    },
    onPointerMove(event: PointerEvent<HTMLDivElement>) {
      if (gripMove(event)) return;
      if (borderHover && !enabled)
        borderHover.set(
          event.buttons === 0 ? (findBorder(event) ?? null) : null,
        );
      if (!enabled || !state) return;
      if (pressed.current && pressed.current.pointerId !== event.pointerId)
        return;
      const pointer = flow.screenToFlowPosition({
        x: event.clientX,
        y: event.clientY,
      });
      setState({ ...state, pointer, target: locate(event, state.source.id) });
    },
    onPointerUp(event: PointerEvent<HTMLDivElement>) {
      if (gripUp(event)) return;
      const press = pressed.current;
      if (!enabled || !state || !press || press.pointerId !== event.pointerId)
        return;
      pressed.current = null;
      const moved =
        Math.hypot(event.clientX - press.x, event.clientY - press.y) > 4;
      const target = locate(event, state.source.id);
      if (target && (moved || state.target)) {
        connect(state.source, target);
        setState(null);
      } else if (!moved && !state.target)
        setState({ ...state, armed: true, target: null });
      else setState(null);
    },
    onPointerCancel: reset,
  };
  return { state, handlers, reset, begin };
}

/** Animated line from the source outline to the pointer, plus the target to come. */
export function LinkToolPreview({
  state,
  zoom,
}: {
  state: LinkToolState;
  zoom: number;
}) {
  const aim = state.target
    ? state.target.anchor
      ? anchorPoint(state.target.shape.bounds, state.target.anchor)
      : centre(state.target.shape)
    : state.pointer;
  const from = state.source.anchor
    ? anchorPoint(state.source.shape.bounds, state.source.anchor)
    : outlineIntersection(state.source.shape, aim);
  const to = state.target
    ? state.target.anchor
      ? aim
      : outlineIntersection(state.target.shape, from)
    : state.pointer;
  return (
    <svg className="sd-link-tool" aria-hidden="true">
      <AttachPreview
        shape={state.source.shape}
        anchor={state.source.anchor}
        zoom={zoom}
      />
      {state.target && (
        <AttachPreview
          shape={state.target.shape}
          anchor={state.target.anchor}
          zoom={zoom}
        />
      )}
      {!state.armed && (
        <>
          <path
            className="sd-connection-preview"
            d={`M${from.x},${from.y} L${to.x},${to.y}`}
            strokeWidth={2 / zoom}
            strokeDasharray={`${5 / zoom} ${5 / zoom}`}
          />
          <circle
            className="sd-connection-tip"
            cx={to.x}
            cy={to.y}
            r={3.5 / zoom}
          />
        </>
      )}
    </svg>
  );
}
const centre = (shape: RouteShape): Point => ({
  x: shape.bounds.x + shape.bounds.width / 2,
  y: shape.bounds.y + shape.bounds.height / 2,
});
