import {
  isPartition,
  nearestOutlinePoint,
  outlineDistance,
  outlineFor,
  type Bounds,
  type DiagramDocument,
  type DiagramNode,
  type ShapeDefinition,
  type Point,
  type RouteShape,
  type ShapeRegistry,
  type Side,
} from "@scalengi/modeling-core";

/*
 * Hover zones around a shape, in screen pixels so they feel the same at any zoom.
 * They decide what a press does (draw a link or move the shape) and which
 * quick-add arrow shows; the clickable targets themselves keep their size.
 */

/** Outline band outside the shape where a press starts a link. */
export const BORDER_OUTER_PX = 14;
/** Outline band inside the shape where a press starts a link. */
export const BORDER_INNER_PX = 16;
/**
 * The inside band never exceeds this share of the shape's smaller side, so the
 * centre of a small shape (an event, a gateway) still moves it.
 */
export const BORDER_INNER_SHARE = 0.25;

/**
 * Containers (pools, groups, expanded sub-processes) are moved by their frame
 * and title: inside, only this thin band starts a link.
 */
export const BORDER_CONTAINER_INNER_PX = 6;

/** How far outside an edge the pointer shows that side's quick-add arrow. */
export const QUICK_ADD_REACH_PX = 52;
/** How far inside an edge the pointer shows that side's quick-add arrow. */
export const QUICK_ADD_INNER_PX = 44;
/** The pointer this close to an arrow's button shows it, at any zoom. */
export const QUICK_ADD_NEAR_PX = 20;
/** A shown arrow stays while the pointer is within this distance of its button. */
export const QUICK_ADD_KEEP_PX = 28;
/** Near a corner, another side takes over only once it is this much closer. */
export const QUICK_ADD_SWITCH_PX = 8;
/** A shown arrow lingers this long after the pointer leaves every zone. */
export const QUICK_ADD_HIDE_DELAY_MS = 260;
/**
 * Arrow button geometry in diagram units, as laid out by `.sd-quick-zone`
 * (10 px padding, 26 px button): its centre lies this far beyond the edge.
 */
export const QUICK_ADD_ARROW_OFFSET = 23;
export const QUICK_ADD_ARROW_HALF = 13;

/** Shape whose outline the pointer is on: pressing there draws a link instead of moving it. */
export type BorderHit = { id: string; shape: RouteShape; point: Point };

const contains = (b: Bounds, p: Point) =>
  p.x > b.x && p.x < b.x + b.width && p.y > b.y && p.y < b.y + b.height;
const overlap = (a: Bounds, b: Bounds) =>
  a.x < b.x + b.width &&
  b.x < a.x + a.width &&
  a.y < b.y + b.height &&
  b.y < a.y + a.height;
const boundsOf = (node: DiagramNode): Bounds => ({
  ...node.position,
  ...node.size,
});

/**
 * Tells which shapes may react to a pointer that is beside them. Inside a
 * shape the pointer belongs to that shape: a neighbour's zone, wide in diagram
 * units at a low zoom, must not reach over it. Only a smaller shape lying on
 * it (an attached event, a shape in a pool) keeps its zone there.
 */
export function reachableFrom(
  document: DiagramDocument,
  registry: ShapeRegistry,
  point: Point,
): (node: DiagramNode) => boolean {
  const areaOf = (node: DiagramNode) =>
    node.size.width *
    node.size.height *
    (registry.get(node.shapeId)?.container ? 1000 : 1);
  let inside: DiagramNode | undefined;
  for (const node of document.nodes)
    if (
      contains(boundsOf(node), point) &&
      !isPartition(document, registry, node) &&
      (!inside || areaOf(node) < areaOf(inside))
    )
      inside = node;
  return (node) =>
    !inside ||
    node.id === inside.id ||
    contains(boundsOf(node), point) ||
    (areaOf(node) < areaOf(inside) &&
      overlap(boundsOf(node), boundsOf(inside)));
}

/**
 * The outline under a diagram point, within `outer` outside the shape and an
 * `inner` band inside it (capped at `BORDER_INNER_SHARE` of a small shape, so it
 * can still be grabbed and moved; thinner for containers, see
 * `BORDER_CONTAINER_INNER_PX`). A smaller shape under the pointer always
 * wins, so a shape lying on a pool's or a task's border keeps its own body, and
 * a neighbour never reaches inside another shape (see `reachableFrom`).
 */
export function borderAt(
  document: DiagramDocument,
  registry: ShapeRegistry,
  point: Point,
  outer: number,
  inner: number,
): BorderHit | undefined {
  let best: (BorderHit & { distance: number; area: number }) | undefined;
  let under: { id: string; area: number } | undefined;
  const reachable = reachableFrom(document, registry, point);
  for (const node of document.nodes) {
    if (isPartition(document, registry, node) || !reachable(node)) continue;
    const definition = registry.get(node.shapeId);
    const shape: RouteShape = {
      bounds: { ...node.position, ...node.size },
      outline: outlineFor(definition?.kind),
    };
    const area =
      node.size.width * node.size.height * (definition?.container ? 1000 : 1);
    const d = outlineDistance(shape, point);
    const band = Math.min(
      definition?.container
        ? inner * (BORDER_CONTAINER_INNER_PX / BORDER_INNER_PX)
        : inner,
      Math.min(node.size.width, node.size.height) * BORDER_INNER_SHARE,
    );
    if (d < -band && (!under || area < under.area))
      under = { id: node.id, area };
    if (d < -band || d > outer) continue;
    const distance = Math.abs(d);
    if (
      !best ||
      distance < best.distance - 0.5 ||
      (distance <= best.distance + 0.5 && area < best.area)
    )
      best = {
        id: node.id,
        shape,
        point: nearestOutlinePoint(shape, point),
        distance,
        area,
      };
  }
  if (!best || (under && under.id !== best.id && under.area < best.area))
    return undefined;
  return { id: best.id, shape: best.shape, point: best.point };
}

const SIDES = ["top", "right", "bottom", "left"] as const;

/** Signed distance from each edge line, positive outside the shape. */
function edgeDistances(b: Bounds, p: Point): Record<Side, number> {
  return {
    top: b.y - p.y,
    right: p.x - (b.x + b.width),
    bottom: p.y - (b.y + b.height),
    left: b.x - p.x,
  };
}

/**
 * Height of the text drawn right under a symbol (event, gateway, data item),
 * in diagram units; 0 when there is none or it was moved away. The bottom
 * quick-add arrow sits below it so that the text stays easy to grab.
 */
export function captionBelow(
  node: Pick<DiagramNode, "label" | "size" | "labelOffset" | "style">,
  definition: Pick<ShapeDefinition, "markerPosition" | "container"> | undefined,
): number {
  const text = node.label.trim();
  if (
    definition?.markerPosition !== "center" ||
    definition.container ||
    node.labelOffset ||
    !text
  )
    return 0;
  const fontSize = node.style?.fontSize ?? 12.5;
  // As laid out by `.sd-central-symbol .sd-card-content`: 128 px at least,
  // 7 px above and below.
  const perLine = Math.max(
    1,
    Math.floor(Math.max(node.size.width, 128) / (fontSize * 0.6)),
  );
  const lines = text
    .split(/\r?\n/)
    .reduce((n, line) => n + Math.max(1, Math.ceil(line.length / perLine)), 0);
  return Math.ceil(lines * fontSize * 1.4 + 14);
}

/** Centre of a side's quick-add arrow button, in diagram units. */
export function quickAddArrowCentre(b: Bounds, side: Side, below = 0): Point {
  const cx = b.x + b.width / 2,
    cy = b.y + b.height / 2;
  if (side === "top") return { x: cx, y: b.y - QUICK_ADD_ARROW_OFFSET };
  if (side === "bottom")
    return { x: cx, y: b.y + b.height + below + QUICK_ADD_ARROW_OFFSET };
  if (side === "left") return { x: b.x - QUICK_ADD_ARROW_OFFSET, y: cy };
  return { x: b.x + b.width + QUICK_ADD_ARROW_OFFSET, y: cy };
}

/** Screen distance from the pointer to a side's arrow button (0 over it). */
function arrowDistance(
  b: Bounds,
  side: Side,
  p: Point,
  zoom: number,
  below = 0,
) {
  const c = quickAddArrowCentre(b, side, below);
  const dx = Math.max(0, Math.abs(p.x - c.x) - QUICK_ADD_ARROW_HALF);
  let dy = Math.max(0, Math.abs(p.y - c.y) - QUICK_ADD_ARROW_HALF);
  // Heading down over the text to the bottom arrow below it keeps the arrow.
  if (side === "bottom" && below && p.y >= b.y + b.height && p.y <= c.y) dy = 0;
  return Math.hypot(dx, dy) * zoom;
}

/**
 * The single quick-add arrow to show for a pointer near a shape: the side the
 * pointer approaches, within `QUICK_ADD_INNER_PX` inside and
 * `QUICK_ADD_REACH_PX` outside that edge. A shown arrow (`current`) stays while
 * the pointer heads to its button or hesitates near a corner. A tap (`anywhere`,
 * touch screens have no hover) shows the nearest side's arrow even mid-shape.
 */
export function quickAddSideAt(
  bounds: Bounds,
  point: Point,
  zoom: number,
  current: Side | null = null,
  anywhere = false,
  /** Text drawn under the shape, pushing the bottom arrow down (`captionBelow`). */
  below = 0,
): Side | null {
  if (
    current &&
    arrowDistance(bounds, current, point, zoom, below) <= QUICK_ADD_KEEP_PX
  )
    return current;
  // Beside a hidden arrow: zoomed in, its button may lie beyond the edge reach.
  let near: Side | null = null;
  let nearDistance = QUICK_ADD_NEAR_PX;
  for (const s of SIDES) {
    const distance = arrowDistance(bounds, s, point, zoom, below);
    if (distance <= nearDistance) {
      near = s;
      nearDistance = distance;
    }
  }
  if (near) return near;
  const d = edgeDistances(bounds, point);
  let side: Side = "top";
  for (const s of SIDES) if (d[s] > d[side]) side = s;
  const nearest = d[side] * zoom;
  if (
    nearest > QUICK_ADD_REACH_PX ||
    (nearest < -QUICK_ADD_INNER_PX && !anywhere)
  )
    return null;
  if (
    current &&
    current !== side &&
    d[current] * zoom >= nearest - QUICK_ADD_SWITCH_PX
  )
    return current;
  return side;
}

/** Diagram distance around a shape inside which an arrow may show. */
export const quickAddMargin = (zoom: number) =>
  Math.max(
    QUICK_ADD_REACH_PX / zoom,
    QUICK_ADD_ARROW_OFFSET + QUICK_ADD_ARROW_HALF + QUICK_ADD_KEEP_PX / zoom,
  );

export type QuickAddHover = { id: string; side: Side };

/**
 * Hovered quick-add arrow, outside React state: only the shape whose arrow
 * changes repaints. Hiding waits `QUICK_ADD_HIDE_DELAY_MS`, so a pointer that
 * drifts off for a moment does not lose the arrow.
 */
export class QuickAddHoverStore {
  private hover: QuickAddHover | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private listeners = new Set<() => void>();
  constructor(private delay = QUICK_ADD_HIDE_DELAY_MS) {}
  get = () => this.hover;
  sideFor = (id: string): Side | null =>
    this.hover?.id === id ? this.hover.side : null;
  /** Shows an arrow at once; `null` hides the current one after the delay. */
  set(next: QuickAddHover | null) {
    if (!next) {
      if (this.hover && this.timer === undefined)
        this.timer = setTimeout(() => {
          this.timer = undefined;
          this.apply(null);
        }, this.delay);
      return;
    }
    this.cancel();
    this.apply(next);
  }
  /** Hides at once: a press, a drag or another tool. */
  clear() {
    this.cancel();
    this.apply(null);
  }
  private cancel() {
    if (this.timer !== undefined) clearTimeout(this.timer);
    this.timer = undefined;
  }
  private apply(next: QuickAddHover | null) {
    const prev = this.hover;
    if (
      prev === next ||
      (prev && next && prev.id === next.id && prev.side === next.side)
    )
      return;
    this.hover = next;
    for (const listener of this.listeners) listener();
  }
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };
}
