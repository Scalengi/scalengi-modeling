import { noticeOf, type CanvasNoticeMessage } from "./canvas-notice.js";
import {
  createContext,
  memo,
  useContext,
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type PointerEvent as ReactPointerEvent,
} from "react";
import {
  BaseEdge,
  useInternalNode,
  useReactFlow,
  useNodesStore,
  useViewportStore,
  type EdgeProps,
  type Edge,
  type InternalNode,
} from "@xyflow/react";
import {
  anchorPoint,
  containsPoint,
  distance,
  edgeEndAnchor,
  estimateLinkLabelBox,
  linkLabelCenter,
  wrapLinkLabel,
  placeLinkLabel,
  followWaypoints,
  insertWaypoint,
  isPartition,
  moveOrthogonalSegment,
  nearestOutlinePoint,
  outlineDistance,
  outlineFor,
  relativeAnchor,
  routeLink,
  updateEdgeRoute,
  type DiagramDocument,
  type DiagramEdge,
  type LinkLabelPosition,
  type LinkRoute,
  type LinkRouting,
  type Point,
  type RelativeAnchor,
  type RelationVisual,
  type RouteShape,
  type ShapeRegistry,
} from "@scalengi/modeling-core";
import type { CardData } from "./node.js";
import { EndLabels } from "./end-labels.js";
import {
  LinkLabelContext,
  LinkLabelEditor,
  useLinkLabelEditing,
} from "./link-label-editor.js";

type End = "source" | "target";
/** Transient route edit; only the committed document is persisted or shared. */
export type LinkDraft = {
  edgeId: string;
  sourceNodeId?: string;
  targetNodeId?: string;
  sourceAnchor?: RelativeAnchor | null;
  targetAnchor?: RelativeAnchor | null;
  waypoints?: Point[] | null;
  loose?: { end: End; point: Point };
  /** The link's text being slid by hand. */
  labelOffset?: Point;
};

/** Tiny external store: a route edit repaints only the edited link and its handles. */
export class LinkDraftStore {
  private draft: LinkDraft | null = null;
  private listeners = new Set<() => void>();
  get = () => this.draft;
  set(draft: LinkDraft | null) {
    this.draft = draft;
    for (const listener of this.listeners) listener();
  }
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };
}

export type LinkContextValue = {
  document: DiagramDocument;
  registry: ShapeRegistry;
  store: LinkDraftStore;
  canEdit: (edge: DiagramEdge) => boolean;
  onChange: (next: DiagramDocument, basis?: DiagramDocument) => boolean | void;
  onNotice: (message: CanvasNoticeMessage) => void;
};
export const LinkContext = createContext<LinkContextValue | null>(null);
// Drawing a link only needs its draft store, not the changing document or
// callbacks used by the selected link's editor.
export const LinkDraftContext = createContext<LinkDraftStore | null>(null);
function useLinkContext() {
  const value = useContext(LinkContext);
  if (!value) throw new Error("LinkContext manquant");
  return value;
}
function useDraft(store: LinkDraftStore, edgeId: string) {
  const get = useCallback(() => {
    const draft = store.get();
    return draft?.edgeId === edgeId ? draft : null;
  }, [store, edgeId]);
  return useSyncExternalStore(store.subscribe, get, get);
}

/** Keeps a gesture on its element; a pointer the browser no longer tracks is ignored. */
export function capture(event: ReactPointerEvent<Element>) {
  try {
    event.currentTarget.setPointerCapture(event.pointerId);
  } catch {
    /* The gesture still works through bubbling events. */
  }
}

/** Screen tolerance, in pixels, inside which a pointer attaches to a precise outline point. */
export const OUTLINE_SNAP = 10;

export function shapeFromInternal(
  node: InternalNode | undefined,
): LiveShape | undefined {
  if (!node) return undefined;
  const data = node.data as CardData;
  const width = node.measured?.width ?? node.width ?? data.node?.size.width;
  const height = node.measured?.height ?? node.height ?? data.node?.size.height;
  if (!width || !height) return undefined;
  const saved = data.node?.position;
  const offset = saved && {
    x: node.internals.positionAbsolute.x - saved.x,
    y: node.internals.positionAbsolute.y - saved.y,
  };
  return {
    ...(offset && (Math.abs(offset.x) > 0.01 || Math.abs(offset.y) > 0.01)
      ? { offset }
      : {}),
    bounds: {
      x: node.internals.positionAbsolute.x,
      y: node.internals.positionAbsolute.y,
      width,
      height,
    },
    outline: outlineFor(data.shape?.kind),
  };
}
/** A shape as drawn now; `offset` is how far an unsaved gesture moved it from the document. */
export type LiveShape = RouteShape & { offset?: Point };
const pointShape = (point: Point): RouteShape => ({
  bounds: { x: point.x, y: point.y, width: 0, height: 0 },
  outline: "rect",
});

export function draftRoute(
  edge: DiagramEdge,
  draft: LinkDraft | null,
  shapeOf: (id: string) => LiveShape | undefined,
): LinkRoute | undefined {
  const routing: LinkRouting = edge.style?.routing ?? "smoothstep";
  const end = (side: End) => {
    if (draft?.loose?.end === side)
      return { shape: pointShape(draft.loose.point) };
    const nodeId =
      (side === "source" ? draft?.sourceNodeId : draft?.targetNodeId) ??
      (side === "source" ? edge.sourceNodeId : edge.targetNodeId);
    const shape = shapeOf(nodeId);
    if (!shape) return undefined;
    const key = side === "source" ? "sourceAnchor" : "targetAnchor";
    const anchor =
      draft && key in draft
        ? (draft[key] ?? undefined)
        : edgeEndAnchor(edge, side);
    return anchor ? { shape, anchor } : { shape };
  };
  const source = end("source"),
    target = end("target");
  if (!source || !target) return undefined;
  const waypoints =
    draft && "waypoints" in draft
      ? (draft.waypoints ?? [])
      : liveWaypoints(edge, routing, shapeOf);
  return routeLink(
    { ...source, shape: plain(source.shape) },
    { ...target, shape: plain(target.shape) },
    waypoints,
    routing,
  );
}

const plain = ({ bounds, outline }: LiveShape): RouteShape => ({
  bounds,
  outline,
});

/** Saved bend points, moved the way the document will move them when the drag ends. */
function liveWaypoints(
  edge: DiagramEdge,
  routing: LinkRouting,
  shapeOf: (id: string) => LiveShape | undefined,
): Point[] {
  const saved = edge.waypoints ?? [];
  if (!saved.length) return saved;
  const zero = { x: 0, y: 0 };
  return followWaypoints(
    saved,
    shapeOf(edge.sourceNodeId)?.offset ?? zero,
    shapeOf(edge.targetNodeId)?.offset ?? zero,
    routing,
  );
}

const MIDDLE: LinkLabelPosition = { along: "middle", beside: false };

/** Where a link's text is drawn now, a slide in progress included. */
export function liveLabelCenter(
  edge: DiagramEdge,
  draft: LinkDraft | null,
  route: LinkRoute,
  text: string,
  fontSize?: number,
): Point {
  const position = draft?.labelOffset
    ? { ...(edge.labelPosition ?? MIDDLE), offset: draft.labelOffset }
    : edge.labelPosition;
  return linkLabelCenter(route, position, estimateLinkLabelBox(text, fontSize));
}

/**
 * A link's text, broken into lines as {@link wrapLinkLabel} says, on a
 * backdrop that keeps it readable over the line.
 */
function LinkText({
  text,
  at,
  style,
  backdrop,
  padding = [7, 4],
  radius = 6,
}: {
  text: string;
  at: Point;
  style?: React.CSSProperties;
  backdrop?: React.CSSProperties;
  padding?: [number, number];
  radius?: number;
}) {
  const fontSize = typeof style?.fontSize === "number" ? style.fontSize : 11.5;
  const lines = wrapLinkLabel(text, fontSize);
  const lineHeight = fontSize * 1.4;
  const ref = useRef<SVGTextElement>(null);
  const [measured, setMeasured] = useState<{ width: number } | null>(null);
  // Measured once the text is drawn, when its words or size change.
  useLayoutEffect(() => {
    const box = ref.current?.getBBox();
    if (box) setMeasured({ width: box.width });
  }, [text, fontSize, style?.fontWeight]);
  const estimate = estimateLinkLabelBox(text, fontSize);
  const width = (measured?.width ?? estimate.width - 14) + padding[0] * 2;
  const height = lines.length * lineHeight + padding[1] * 2;
  return (
    <g
      className="react-flow__edge-textwrapper sd-link-text"
      transform={`translate(${at.x - width / 2} ${at.y - height / 2})`}
    >
      <rect
        className="react-flow__edge-textbg"
        width={width}
        height={height}
        rx={radius}
        ry={radius}
        style={backdrop}
      />
      <text
        ref={ref}
        className="react-flow__edge-text"
        style={style}
        textAnchor="middle"
        x={width / 2}
        y={padding[1]}
      >
        {lines.map((line, index) => (
          <tspan
            key={index}
            x={width / 2}
            dy={index ? lineHeight : lineHeight * 0.78}
          >
            {line || "\u00a0"}
          </tspan>
        ))}
      </text>
    </g>
  );
}

export type LinkEdgeData = {
  edge: DiagramEdge;
  endLabels?: RelationVisual["endLabels"];
  labelStyle?: React.CSSProperties;
};
export type LinkFlowEdge = Edge<LinkEdgeData, "link">;

/** Draws a link from the live shapes: floating ends follow the outline while shapes move. */
export const LinkEdge = memo(function LinkEdge({
  id,
  source,
  target,
  data,
  style,
  markerStart,
  markerEnd,
  label,
  labelStyle,
  labelBgStyle,
  labelBgPadding,
  labelBgBorderRadius,
  interactionWidth,
}: EdgeProps<LinkFlowEdge>) {
  const store = useContext(LinkDraftContext);
  if (!store) throw new Error("LinkDraftContext manquant");
  const draft = useDraft(store, id);
  const typing = useLinkLabelEditing(id);
  const sourceNode = useInternalNode(draft?.sourceNodeId ?? source);
  const targetNode = useInternalNode(draft?.targetNodeId ?? target);
  if (!data) return null;
  const shapes = new Map<string, RouteShape | undefined>([
    [sourceNode?.id ?? "", shapeFromInternal(sourceNode)],
    [targetNode?.id ?? "", shapeFromInternal(targetNode)],
  ]);
  const route = draftRoute(data.edge, draft, (nodeId) => shapes.get(nodeId));
  if (!route) return null;
  const at = liveLabelCenter(
    data.edge,
    draft,
    route,
    typeof label === "string" ? label : data.edge.label,
    typeof labelStyle?.fontSize === "number" ? labelStyle.fontSize : undefined,
  );
  return (
    <>
      <BaseEdge
        id={id}
        path={route.path}
        style={style}
        markerStart={markerStart}
        markerEnd={markerEnd}
        interactionWidth={interactionWidth ?? 18}
      />
      {!typing && typeof label === "string" && label && (
        <LinkText
          text={label}
          at={at}
          style={labelStyle}
          backdrop={labelBgStyle}
          padding={labelBgPadding}
          radius={labelBgBorderRadius}
        />
      )}
      {typing && (
        <LinkLabelEditor
          edgeId={id}
          label={data.edge.label}
          at={at}
          style={labelStyle}
        />
      )}
      {data.endLabels && (
        <EndLabels
          points={route.points}
          labels={data.endLabels}
          style={labelStyle}
        />
      )}
    </>
  );
});

/** Which shape lies under a diagram point: the smallest one wins, lanes are skipped. */
export function shapeAt(
  document: DiagramDocument,
  registry: ShapeRegistry,
  point: Point,
  margin: number,
  exclude?: string,
): { id: string; shape: RouteShape } | undefined {
  let best: { id: string; shape: RouteShape; area: number } | undefined;
  for (const node of document.nodes) {
    if (node.id === exclude || isPartition(document, registry, node)) continue;
    const definition = registry.get(node.shapeId);
    const shape: RouteShape = {
      bounds: { ...node.position, ...node.size },
      outline: outlineFor(definition?.kind),
    };
    const near =
      containsPoint(shape, point) || outlineDistance(shape, point) <= margin;
    if (!near) continue;
    const area =
      node.size.width * node.size.height * (definition?.container ? 1000 : 1);
    if (!best || area < best.area) best = { id: node.id, shape, area };
  }
  return best && { id: best.id, shape: best.shape };
}

/**
 * The shape a link being drawn or moved would end on. A pool, group or package
 * is an end only near its outline: inside, it never takes the highlight from
 * the shapes it holds, and a sequence flow cannot end on it there anyway.
 */
export function linkEndAt(
  document: DiagramDocument,
  registry: ShapeRegistry,
  point: Point,
  margin: number,
  exclude?: string,
): { id: string; shape: RouteShape } | undefined {
  const hit = shapeAt(document, registry, point, margin, exclude);
  return hit && canEndLink(document, registry, hit, point, margin)
    ? hit
    : undefined;
}

/** Whether a link may end on `hit` at `point`: a container only near its outline. */
export function canEndLink(
  document: DiagramDocument,
  registry: ShapeRegistry,
  hit: { id: string; shape: RouteShape },
  point: Point,
  margin: number,
): boolean {
  const node = document.nodes.find((n) => n.id === hit.id);
  return (
    !registry.get(node?.shapeId ?? "")?.container ||
    Math.abs(outlineDistance(hit.shape, point)) <= margin
  );
}

export { borderAt, type BorderHit } from "./hover-zones.js";
import type { BorderHit } from "./hover-zones.js";

/** Hovered outline, kept out of React state so the editor does not repaint on every move. */
export class BorderHoverStore {
  private hit: BorderHit | null = null;
  private listeners = new Set<() => void>();
  get = () => this.hit;
  set(hit: BorderHit | null) {
    const same =
      hit === this.hit ||
      (!!hit &&
        !!this.hit &&
        hit.id === this.hit.id &&
        Math.abs(hit.point.x - this.hit.point.x) < 0.5 &&
        Math.abs(hit.point.y - this.hit.point.y) < 0.5);
    if (same) return;
    this.hit = hit;
    for (const listener of this.listeners) listener();
  }
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };
}

/** Dot on the hovered outline: pressing there and sliding draws a link. */
export function BorderHoverPreview({
  store,
  zoom,
}: {
  store: BorderHoverStore;
  zoom: number;
}) {
  const hit = useSyncExternalStore(store.subscribe, store.get, store.get);
  if (!hit) return null;
  return (
    <svg className="sd-link-tool sd-border-hover" aria-hidden="true">
      <circle
        className="sd-border-halo"
        cx={hit.point.x}
        cy={hit.point.y}
        r={9 / zoom}
      />
      <circle
        className="sd-connection-tip"
        cx={hit.point.x}
        cy={hit.point.y}
        r={4.5 / zoom}
        stroke="white"
        strokeWidth={1.5 / zoom}
      />
    </svg>
  );
}

/** Near the outline (or with Alt) the end sits on that precise point; inside, it floats. */
export function attachment(
  shape: RouteShape,
  point: Point,
  tolerance: number,
  precise: boolean,
): RelativeAnchor | null {
  if (!precise && Math.abs(outlineDistance(shape, point)) > tolerance)
    return null;
  return relativeAnchor(shape.bounds, nearestOutlinePoint(shape, point));
}

/** Preview of the shape a pointer is about to attach to: outline glow plus a dot or a cross. */
export function AttachPreview({
  shape,
  anchor,
  zoom,
}: {
  shape: RouteShape;
  anchor: RelativeAnchor | null;
  zoom: number;
}) {
  const { x, y, width, height } = shape.bounds;
  const pad = 4 / zoom;
  const outline =
    shape.outline === "ellipse" ? (
      <ellipse
        cx={x + width / 2}
        cy={y + height / 2}
        rx={width / 2 + pad}
        ry={height / 2 + pad}
      />
    ) : shape.outline === "diamond" ? (
      <polygon
        points={`${x + width / 2},${y - pad} ${x + width + pad},${y + height / 2} ${x + width / 2},${y + height + pad} ${x - pad},${y + height / 2}`}
      />
    ) : (
      <rect
        x={x - pad}
        y={y - pad}
        width={width + pad * 2}
        height={height + pad * 2}
        rx={8 / zoom}
      />
    );
  const point = anchor
    ? anchorPoint(shape.bounds, anchor)
    : { x: x + width / 2, y: y + height / 2 };
  const s = 5 / zoom;
  return (
    <g className="sd-attach-preview" data-precise={anchor ? "true" : "false"}>
      <g className="sd-attach-outline" strokeWidth={2 / zoom}>
        {outline}
      </g>
      {anchor ? (
        <path
          className="sd-attach-cross"
          d={`M${point.x - s},${point.y - s} L${point.x + s},${point.y + s} M${point.x + s},${point.y - s} L${point.x - s},${point.y + s}`}
          strokeWidth={2.2 / zoom}
        />
      ) : (
        <circle
          className="sd-attach-dot"
          cx={point.x}
          cy={point.y}
          r={4 / zoom}
        />
      )}
    </g>
  );
}

type Gesture =
  | { kind: "end"; end: End; pointerId: number }
  | { kind: "label"; pointerId: number; start: Point; origin: Point }
  | {
      kind: "waypoint";
      index: number;
      pointerId: number;
      start: Point;
      origin: Point[];
    }
  | {
      kind: "insert";
      index: number;
      pointerId: number;
      start: Point;
      origin: Point[];
    }
  | {
      kind: "segment";
      index: number;
      pointerId: number;
      start: Point;
      points: Point[];
      horizontal: boolean;
    };

/** Handles of the selected link: both ends, bend points and segment grips. */
export function LinkEditor({ edgeId }: { edgeId: string }) {
  const { document, registry, store, canEdit, onChange, onNotice } =
    useLinkContext();
  const flow = useReactFlow();
  const zoom = useViewportStore((s) => s.transform[2]);
  // Re-render while shapes move so the handles stay on the route.
  useNodesStore((s) => s.nodes);
  const draft = useDraft(store, edgeId);
  const labels = useContext(LinkLabelContext);
  const gesture = useRef<Gesture | null>(null);
  const [hover, setHover] = useState<{
    shape: RouteShape;
    anchor: RelativeAnchor | null;
  } | null>(null);
  const edge = document.edges.find((e) => e.id === edgeId);
  const shapeOf = (id: string) => shapeFromInternal(flow.getInternalNode(id));
  // Read from the live shapes on every render: they move without a document change.
  const route = edge ? draftRoute(edge, draft, shapeOf) : undefined;
  if (!edge || !route || !canEdit(edge)) return null;
  const routing: LinkRouting = edge.style?.routing ?? "smoothstep";
  const flowPoint = (event: ReactPointerEvent) =>
    flow.screenToFlowPosition({ x: event.clientX, y: event.clientY });
  const begin = (event: ReactPointerEvent<SVGElement>, next: Gesture) => {
    if (event.button !== 0) return;
    event.stopPropagation();
    event.preventDefault();
    capture(event);
    gesture.current = next;
  };
  const commit = (patch: Parameters<typeof updateEdgeRoute>[2]) => {
    try {
      onChange(updateEdgeRoute(document, edge.id, patch), document);
    } catch (error) {
      onNotice(noticeOf(error, "Tracé refusé"));
    }
  };
  const move = (event: ReactPointerEvent<SVGElement>) => {
    const g = gesture.current;
    if (!g || g.pointerId !== event.pointerId) return;
    const p = flowPoint(event);
    if (g.kind === "end") {
      const other = g.end === "source" ? edge.targetNodeId : edge.sourceNodeId;
      const hit = linkEndAt(document, registry, p, OUTLINE_SNAP / zoom, other);
      if (hit) {
        const anchor = attachment(
          hit.shape,
          p,
          OUTLINE_SNAP / zoom,
          event.altKey,
        );
        setHover({ shape: hit.shape, anchor });
        store.set({
          edgeId: edge.id,
          [`${g.end}NodeId`]: hit.id,
          [`${g.end}Anchor`]: anchor,
        });
      } else {
        setHover(null);
        store.set({ edgeId: edge.id, loose: { end: g.end, point: p } });
      }
    } else if (g.kind === "waypoint") {
      const waypoints = g.origin.map((w, i) =>
        i === g.index
          ? { x: w.x + p.x - g.start.x, y: w.y + p.y - g.start.y }
          : w,
      );
      store.set({ edgeId: edge.id, waypoints });
    } else if (g.kind === "label") {
      if (!store.get() && distance(p, g.start) * zoom < 3) return;
      store.set({
        edgeId: edge.id,
        labelOffset: {
          x: g.origin.x + p.x - g.start.x,
          y: g.origin.y + p.y - g.start.y,
        },
      });
    } else if (g.kind === "insert") {
      if (distance(p, g.start) * zoom < 3) return;
      store.set({
        edgeId: edge.id,
        waypoints: insertWaypoint(g.origin, g.index, p),
      });
    } else {
      const offset = g.horizontal ? p.y - g.start.y : p.x - g.start.x;
      store.set({
        edgeId: edge.id,
        waypoints: moveOrthogonalSegment(g.points, g.index, offset),
      });
    }
  };
  const end = (event: ReactPointerEvent<SVGElement>) => {
    const g = gesture.current;
    if (!g || g.pointerId !== event.pointerId) return;
    gesture.current = null;
    const current = store.get();
    store.set(null);
    setHover(null);
    if (!current || current.edgeId !== edge.id || current.loose) return;
    if (g.kind === "label") {
      if (!current.labelOffset) return;
      try {
        onChange(
          placeLinkLabel(document, edge.id, {
            ...(edge.labelPosition ?? MIDDLE),
            offset: current.labelOffset,
          }),
          document,
        );
      } catch (error) {
        onNotice(noticeOf(error, "Modification refusée"));
      }
    } else if (g.kind === "end") {
      const nodeKey = `${g.end}NodeId` as const;
      const anchorKey = `${g.end}Anchor` as const;
      if (current[nodeKey] === undefined) return;
      commit({
        ...(current[nodeKey] !== edge[nodeKey]
          ? { [nodeKey]: current[nodeKey] }
          : {}),
        [anchorKey]: current[anchorKey] ?? null,
      });
    } else if (current.waypoints !== undefined)
      commit({ waypoints: current.waypoints });
  };
  const cancel = () => {
    gesture.current = null;
    store.set(null);
    setHover(null);
  };
  const handlers = {
    onPointerMove: move,
    onPointerUp: end,
    onPointerCancel: cancel,
    onLostPointerCapture: () => {
      if (gesture.current) cancel();
    },
  };
  const r = 5.5 / zoom;
  const points = route.points;
  const waypoints = draft?.waypoints ?? liveWaypoints(edge, routing, shapeOf);
  const free = routing !== "smoothstep";
  const labelBox = edge.label ? estimateLinkLabelBox(edge.label) : undefined;
  const labelAt = labelBox && liveLabelCenter(edge, draft, route, edge.label);
  return (
    <svg
      className="sd-link-editor"
      aria-hidden="true"
      // The grips in the middle of the selected link cover it: a double-click
      // there still types the link's text, as on the link itself.
      onDoubleClick={(event) => {
        if (
          !(event.target as Element).matches(
            ".sd-link-segment, .sd-link-insert, .sd-link-label-grip",
          )
        )
          return;
        event.stopPropagation();
        labels?.set(edge.id);
      }}
    >
      {hover && (
        <AttachPreview shape={hover.shape} anchor={hover.anchor} zoom={zoom} />
      )}
      {labelBox && labelAt && (
        // Over the text: slid, it moves the text alone; double-clicked, it
        // opens the text for typing.
        <rect
          className="sd-link-grip sd-link-label-grip nopan nodrag"
          x={labelAt.x - labelBox.width / 2}
          y={labelAt.y - labelBox.height / 2}
          width={labelBox.width}
          height={labelBox.height}
          rx={6}
          strokeWidth={1 / zoom}
          onPointerDown={(event) =>
            begin(event, {
              kind: "label",
              pointerId: event.pointerId,
              start: flowPoint(event),
              origin: edge.labelPosition?.offset ?? { x: 0, y: 0 },
            })
          }
          {...handlers}
        />
      )}
      {free &&
        route.midpoints.map((m, i) => {
          if (distance(points[i]!, points[i + 1]!) * zoom < 36) return null;
          return (
            <circle
              key={`insert-${i}`}
              className="sd-link-grip sd-link-insert nopan nodrag"
              cx={m.x}
              cy={m.y}
              r={r * 0.8}
              strokeWidth={1.5 / zoom}
              onPointerDown={(event) =>
                begin(event, {
                  kind: "insert",
                  index: i,
                  pointerId: event.pointerId,
                  start: flowPoint(event),
                  origin: waypoints,
                })
              }
              {...handlers}
            />
          );
        })}
      {free &&
        waypoints.map((w, i) => (
          <rect
            key={`waypoint-${i}`}
            className="sd-link-grip sd-link-waypoint nopan nodrag"
            x={w.x - r}
            y={w.y - r}
            width={r * 2}
            height={r * 2}
            rx={2 / zoom}
            strokeWidth={1.5 / zoom}
            onPointerDown={(event) =>
              begin(event, {
                kind: "waypoint",
                index: i,
                pointerId: event.pointerId,
                start: flowPoint(event),
                origin: waypoints,
              })
            }
            onDoubleClick={(event) => {
              event.stopPropagation();
              commit({ waypoints: waypoints.filter((_, j) => j !== i) });
            }}
            {...handlers}
          />
        ))}
      {!free &&
        points.slice(0, -1).map((p, i) => {
          const q = points[i + 1]!;
          const length = distance(p, q) * zoom;
          if (length < 24) return null;
          const horizontal = Math.abs(p.y - q.y) <= Math.abs(p.x - q.x);
          const w = (horizontal ? 18 : 6) / zoom,
            h = (horizontal ? 6 : 18) / zoom;
          return (
            <rect
              key={`segment-${i}`}
              className="sd-link-grip sd-link-segment nopan nodrag"
              data-axis={horizontal ? "horizontal" : "vertical"}
              x={(p.x + q.x) / 2 - w / 2}
              y={(p.y + q.y) / 2 - h / 2}
              width={w}
              height={h}
              rx={3 / zoom}
              strokeWidth={1.5 / zoom}
              onPointerDown={(event) =>
                begin(event, {
                  kind: "segment",
                  index: i,
                  pointerId: event.pointerId,
                  start: flowPoint(event),
                  points,
                  horizontal,
                })
              }
              {...handlers}
            />
          );
        })}
      {(["source", "target"] as const).map((side) => {
        const p = side === "source" ? points[0]! : points.at(-1)!;
        const precise = !!edgeEndAnchor(edge, side);
        return (
          <circle
            key={side}
            className="sd-link-grip sd-link-end nopan nodrag"
            data-end={side}
            data-precise={precise ? "true" : "false"}
            cx={p.x}
            cy={p.y}
            r={r}
            strokeWidth={2 / zoom}
            onPointerDown={(event) =>
              begin(event, {
                kind: "end",
                end: side,
                pointerId: event.pointerId,
              })
            }
            {...handlers}
          />
        );
      })}
    </svg>
  );
}
