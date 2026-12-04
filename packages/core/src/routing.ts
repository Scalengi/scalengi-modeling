import type {
  DiagramEdge,
  ElementStyle,
  LinkLabelPosition,
  Point,
  RelativeAnchor,
} from "./model.js";

/** Pure link geometry: shared by the editor, image exports and notation codecs. */
export type Bounds = { x: number; y: number; width: number; height: number };
/**
 * `midline`: a bar (GRAFCET junction) whose links meet its horizontal centre
 * line; it is routed as a rectangle, then vertical ends reach the line.
 */
export type OutlineKind = "rect" | "ellipse" | "diamond" | "midline";
export type RouteShape = { bounds: Bounds; outline: OutlineKind };
export type LinkRouting = NonNullable<ElementStyle["routing"]>;
export type OutlineSide = "top" | "right" | "bottom" | "left";

const STUB = 22;
const EPSILON = 0.5;

export function outlineFor(kind: string | undefined): OutlineKind {
  return kind === "ellipse"
    ? "ellipse"
    : kind === "diamond"
      ? "diamond"
      : kind === "bar"
        ? "midline"
        : "rect";
}

const center = (b: Bounds): Point => ({
  x: b.x + b.width / 2,
  y: b.y + b.height / 2,
});

/** Historical fixed sides are read as the middle of that side. */
export function portAnchor(
  port: string | undefined,
): RelativeAnchor | undefined {
  switch (port) {
    case "top":
      return { x: 0.5, y: 0 };
    case "right":
      return { x: 1, y: 0.5 };
    case "bottom":
      return { x: 0.5, y: 1 };
    case "left":
      return { x: 0, y: 0.5 };
    default:
      return undefined;
  }
}

export function anchorPoint(bounds: Bounds, anchor: RelativeAnchor): Point {
  return {
    x: bounds.x + anchor.x * bounds.width,
    y: bounds.y + anchor.y * bounds.height,
  };
}

export function relativeAnchor(bounds: Bounds, point: Point): RelativeAnchor {
  const clamp = (v: number) => Math.min(1, Math.max(0, v));
  const round = (v: number) => Math.round(v * 10_000) / 10_000;
  return {
    x: round(clamp((point.x - bounds.x) / Math.max(bounds.width, 1))),
    y: round(clamp((point.y - bounds.y) / Math.max(bounds.height, 1))),
  };
}

/** Where the ray from the shape centre toward `toward` leaves the outline. */
export function outlineIntersection(shape: RouteShape, toward: Point): Point {
  const c = center(shape.bounds);
  const dx = toward.x - c.x,
    dy = toward.y - c.y;
  if (Math.abs(dx) < 1e-6 && Math.abs(dy) < 1e-6) return { x: c.x, y: c.y };
  const a = shape.bounds.width / 2,
    b = shape.bounds.height / 2;
  let t: number;
  if (shape.outline === "ellipse")
    t = 1 / Math.sqrt((dx * dx) / (a * a) + (dy * dy) / (b * b));
  else if (shape.outline === "diamond")
    t = 1 / (Math.abs(dx) / a + Math.abs(dy) / b);
  else t = Math.min(a / Math.abs(dx || 1e-9), b / Math.abs(dy || 1e-9));
  return { x: c.x + dx * t, y: c.y + dy * t };
}

/** Nearest point of the outline, used to place a precise anchor. */
export function nearestOutlinePoint(shape: RouteShape, point: Point): Point {
  const { x, y, width: w, height: h } = shape.bounds;
  if (shape.outline === "rect" || shape.outline === "midline") {
    const px = Math.min(x + w, Math.max(x, point.x));
    const py = Math.min(y + h, Math.max(y, point.y));
    const inside = px === point.x && py === point.y;
    if (!inside) return { x: px, y: py };
    const distances = [py - y, x + w - px, y + h - py, px - x];
    const side = distances.indexOf(Math.min(...distances));
    return side === 0
      ? { x: px, y }
      : side === 1
        ? { x: x + w, y: py }
        : side === 2
          ? { x: px, y: y + h }
          : { x, y: py };
  }
  if (shape.outline === "diamond") {
    const c = center(shape.bounds);
    const corners = [
      { x: c.x, y },
      { x: x + w, y: c.y },
      { x: c.x, y: y + h },
      { x, y: c.y },
    ];
    let best = corners[0]!,
      bestDistance = Infinity;
    for (let i = 0; i < 4; i += 1) {
      const candidate = projectOnSegment(
        point,
        corners[i]!,
        corners[(i + 1) % 4]!,
      );
      const d = distance(candidate, point);
      if (d < bestDistance) {
        bestDistance = d;
        best = candidate;
      }
    }
    return best;
  }
  // Ellipse: the radial projection, except at the very centre where every
  // direction is equivalent: the outline is then at the shorter half-axis.
  const c = center(shape.bounds);
  if (Math.abs(point.x - c.x) < 1e-6 && Math.abs(point.y - c.y) < 1e-6)
    return w < h ? { x, y: c.y } : { x: c.x, y };
  return outlineIntersection(shape, point);
}

/** Distance from a point to the outline, negative inside the shape. */
export function outlineDistance(shape: RouteShape, point: Point): number {
  const nearest = nearestOutlinePoint(shape, point);
  const d = distance(nearest, point);
  return containsPoint(shape, point) ? -d : d;
}

export function containsPoint(shape: RouteShape, point: Point): boolean {
  const c = center(shape.bounds);
  const a = shape.bounds.width / 2,
    b = shape.bounds.height / 2;
  const dx = point.x - c.x,
    dy = point.y - c.y;
  if (shape.outline === "ellipse")
    return (dx * dx) / (a * a) + (dy * dy) / (b * b) <= 1;
  if (shape.outline === "diamond")
    return Math.abs(dx) / a + Math.abs(dy) / b <= 1;
  return Math.abs(dx) <= a && Math.abs(dy) <= b;
}

/** Side of the bounds a boundary point faces, for orthogonal departures and curve tangents. */
export function sideOf(bounds: Bounds, point: Point): OutlineSide {
  const c = center(bounds);
  const nx = (point.x - c.x) / Math.max(bounds.width, 1);
  const ny = (point.y - c.y) / Math.max(bounds.height, 1);
  return Math.abs(nx) >= Math.abs(ny)
    ? nx >= 0
      ? "right"
      : "left"
    : ny >= 0
      ? "bottom"
      : "top";
}

const normals: Record<OutlineSide, Point> = {
  top: { x: 0, y: -1 },
  right: { x: 1, y: 0 },
  bottom: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
};
const horizontal = (side: OutlineSide) => side === "left" || side === "right";

function sideMiddle(bounds: Bounds, side: OutlineSide): Point {
  return anchorPoint(bounds, portAnchor(side)!);
}

/** Side of `bounds` that faces `toward`, by the dominant axis. */
function facingSide(bounds: Bounds, toward: Point): OutlineSide {
  const c = center(bounds);
  const dx = toward.x - c.x,
    dy = toward.y - c.y;
  if (
    Math.abs(dx) / Math.max(bounds.width, 1) >=
    Math.abs(dy) / Math.max(bounds.height, 1)
  )
    return dx >= 0 ? "right" : "left";
  return dy >= 0 ? "bottom" : "top";
}

export type RouteEnd = {
  shape: RouteShape;
  anchor?: RelativeAnchor | undefined;
};
export type LinkRoute = {
  /** Polyline from source to target, ends included. */
  points: Point[];
  path: string;
  label: Point;
  sourceSide: OutlineSide;
  targetSide: OutlineSide;
  /** Middle of each drawn segment, on the curve when the link is curved. */
  midpoints: Point[];
};

export function edgeEndAnchor(edge: DiagramEdge, end: "source" | "target") {
  return end === "source"
    ? (edge.sourceAnchor ?? portAnchor(edge.sourcePort))
    : (edge.targetAnchor ?? portAnchor(edge.targetPort));
}

/** Computes the drawn route of one link from both shapes, its anchors and bend points. */
export function routeLink(
  source: RouteEnd,
  target: RouteEnd,
  waypoints: readonly Point[] = [],
  routing: LinkRouting = "smoothstep",
): LinkRoute {
  const asRect = (end: RouteEnd): RouteEnd =>
    end.shape.outline === "midline"
      ? { ...end, shape: { ...end.shape, outline: "rect" } }
      : end;
  const points = toMidline(
    routing === "smoothstep"
      ? orthogonalPoints(asRect(source), asRect(target), waypoints)
      : freePoints(asRect(source), asRect(target), waypoints),
    source.shape,
    target.shape,
  );
  const sourceSide = sideOf(source.shape.bounds, points[0]!);
  const targetSide = sideOf(target.shape.bounds, points.at(-1)!);
  const path =
    routing === "smoothstep"
      ? roundedPath(points, 10)
      : routing === "default"
        ? curvePath(points, sourceSide, targetSide)
        : polylinePath(points);
  const midpoints =
    routing === "default"
      ? curveSegments(points, sourceSide, targetSide).map(
          ([p1, c1, c2, p2]) => ({
            x: (p1.x + 3 * c1.x + 3 * c2.x + p2.x) / 8,
            y: (p1.y + 3 * c1.y + 3 * c2.y + p2.y) / 8,
          }),
        )
      : points.slice(1).map((p, i) => ({
          x: (points[i]!.x + p.x) / 2,
          y: (points[i]!.y + p.y) / 2,
        }));
  return {
    points,
    path,
    label:
      routing === "default" && midpoints.length % 2 === 1
        ? midpoints[(midpoints.length - 1) / 2]!
        : midpoint(points),
    sourceSide,
    targetSide,
    midpoints,
  };
}

function endPoint(end: RouteEnd, toward: Point): Point {
  return end.anchor
    ? anchorPoint(end.shape.bounds, end.anchor)
    : outlineIntersection(end.shape, toward);
}

function freePoints(
  source: RouteEnd,
  target: RouteEnd,
  waypoints: readonly Point[],
): Point[] {
  const sourceAim =
    waypoints[0] ??
    (target.anchor
      ? anchorPoint(target.shape.bounds, target.anchor)
      : center(target.shape.bounds));
  const targetAim =
    waypoints.at(-1) ??
    (source.anchor
      ? anchorPoint(source.shape.bounds, source.anchor)
      : center(source.shape.bounds));
  return [
    endPoint(source, sourceAim),
    ...waypoints.map((p) => ({ ...p })),
    endPoint(target, targetAim),
  ];
}

/**
 * Orthogonal ends: a floating end slides along the facing side so that its first
 * segment stays straight when the next point is level with the shape.
 */
function orthogonalEnd(
  end: RouteEnd,
  next: Point,
): { point: Point; side: OutlineSide } {
  const b = end.shape.bounds;
  if (end.anchor) {
    const point = anchorPoint(b, end.anchor);
    return { point, side: sideOf(b, point) };
  }
  const withinY = next.y > b.y + 4 && next.y < b.y + b.height - 4;
  const withinX = next.x > b.x + 4 && next.x < b.x + b.width - 4;
  if (withinY && (next.x >= b.x + b.width || next.x <= b.x)) {
    const side: OutlineSide = next.x >= b.x + b.width ? "right" : "left";
    return { point: horizontalHit(end.shape, next.y, side), side };
  }
  if (withinX && (next.y >= b.y + b.height || next.y <= b.y)) {
    const side: OutlineSide = next.y >= b.y + b.height ? "bottom" : "top";
    return { point: verticalHit(end.shape, next.x, side), side };
  }
  const side = facingSide(b, next);
  return { point: sideMiddle(b, side), side };
}

function horizontalHit(shape: RouteShape, y: number, side: OutlineSide): Point {
  const b = shape.bounds;
  if (shape.outline === "rect")
    return { x: side === "right" ? b.x + b.width : b.x, y };
  const c = center(b);
  const a = b.width / 2,
    h = b.height / 2;
  const dy = Math.min(Math.abs(y - c.y), h);
  const half =
    shape.outline === "ellipse"
      ? a * Math.sqrt(Math.max(0, 1 - (dy * dy) / (h * h)))
      : a * (1 - dy / h);
  return { x: side === "right" ? c.x + half : c.x - half, y };
}

function verticalHit(shape: RouteShape, x: number, side: OutlineSide): Point {
  const b = shape.bounds;
  if (shape.outline === "rect")
    return { x, y: side === "bottom" ? b.y + b.height : b.y };
  const c = center(b);
  const a = b.width / 2,
    h = b.height / 2;
  const dx = Math.min(Math.abs(x - c.x), a);
  const half =
    shape.outline === "ellipse"
      ? h * Math.sqrt(Math.max(0, 1 - (dx * dx) / (a * a)))
      : h * (1 - dx / a);
  return { x, y: side === "bottom" ? c.y + half : c.y - half };
}

/** Ends on the top or bottom edge of a `midline` bar move onto its centre line. */
function toMidline(
  points: Point[],
  source: RouteShape,
  target: RouteShape,
): Point[] {
  const onto = (point: Point, shape: RouteShape) => {
    if (shape.outline !== "midline") return point;
    const b = shape.bounds;
    const edge =
      Math.abs(point.y - b.y) <= EPSILON ||
      Math.abs(point.y - (b.y + b.height)) <= EPSILON;
    return edge ? { x: point.x, y: b.y + b.height / 2 } : point;
  };
  if (points.length < 2) return points;
  const next = [...points];
  next[0] = onto(next[0]!, source);
  next[next.length - 1] = onto(next.at(-1)!, target);
  return next;
}

function orthogonalPoints(
  source: RouteEnd,
  target: RouteEnd,
  waypoints: readonly Point[],
): Point[] {
  if (!waypoints.length) return autoOrthogonal(source, target);
  const start = orthogonalEnd(source, waypoints[0]!);
  const end = orthogonalEnd(target, waypoints.at(-1)!);
  const points: Point[] = [start.point];
  let leaving = horizontal(start.side);
  for (const point of [...waypoints, end.point]) {
    const previous = points.at(-1)!;
    const isLast = point === end.point;
    if (
      Math.abs(previous.x - point.x) > EPSILON &&
      Math.abs(previous.y - point.y) > EPSILON
    ) {
      // The last segment must enter the target perpendicularly to its side.
      const enterHorizontal = isLast ? horizontal(end.side) : !leaving;
      const corner = enterHorizontal
        ? { x: previous.x, y: point.y }
        : { x: point.x, y: previous.y };
      points.push(corner);
    }
    leaving = Math.abs(points.at(-1)!.y - point.y) <= EPSILON;
    points.push({ ...point });
  }
  return simplify(points);
}

function autoOrthogonal(source: RouteEnd, target: RouteEnd): Point[] {
  const sc = source.anchor
    ? anchorPoint(source.shape.bounds, source.anchor)
    : center(source.shape.bounds);
  const tc = target.anchor
    ? anchorPoint(target.shape.bounds, target.anchor)
    : center(target.shape.bounds);
  const s = source.anchor
    ? { point: sc, side: sideOf(source.shape.bounds, sc) }
    : orthogonalEnd(source, tc);
  const t = target.anchor
    ? { point: tc, side: sideOf(target.shape.bounds, tc) }
    : orthogonalEnd(target, s.point);
  const a = s.point,
    b = t.point;
  if (Math.abs(a.x - b.x) <= EPSILON || Math.abs(a.y - b.y) <= EPSILON) {
    if (horizontal(s.side) === horizontal(t.side) && aligned(a, b, s.side))
      return [a, b];
  }
  const sn = normals[s.side],
    tn = normals[t.side];
  const a1 = { x: a.x + sn.x * STUB, y: a.y + sn.y * STUB };
  const b1 = { x: b.x + tn.x * STUB, y: b.y + tn.y * STUB };
  const middle: Point[] = [];
  if (horizontal(s.side) && horizontal(t.side)) {
    const forward =
      s.side === "right" ? b.x - a.x > 2 * STUB : a.x - b.x > 2 * STUB;
    if (forward && s.side !== t.side) {
      const mx = (a.x + b.x) / 2;
      return simplify([a, { x: mx, y: a.y }, { x: mx, y: b.y }, b]);
    }
    const my = (a.y + b.y) / 2;
    middle.push({ x: a1.x, y: my }, { x: b1.x, y: my });
  } else if (!horizontal(s.side) && !horizontal(t.side)) {
    const forward =
      s.side === "bottom" ? b.y - a.y > 2 * STUB : a.y - b.y > 2 * STUB;
    if (forward && s.side !== t.side) {
      const my = (a.y + b.y) / 2;
      return simplify([a, { x: a.x, y: my }, { x: b.x, y: my }, b]);
    }
    const mx = (a.x + b.x) / 2;
    middle.push({ x: mx, y: a1.y }, { x: mx, y: b1.y });
  } else {
    // One bend when it lies ahead of both sides; otherwise step out of each shape first.
    const corner = horizontal(s.side) ? { x: b.x, y: a.y } : { x: a.x, y: b.y };
    if (aligned(a, corner, s.side) && aligned(b, corner, t.side))
      return simplify([a, corner, b]);
    const turn = horizontal(s.side)
      ? { x: a1.x, y: b1.y }
      : { x: b1.x, y: a1.y };
    return simplify([a, a1, turn, b1, b]);
  }
  return simplify([a, a1, ...middle, b1, b]);
}

function aligned(a: Point, b: Point, side: OutlineSide) {
  const n = normals[side];
  return (b.x - a.x) * n.x + (b.y - a.y) * n.y > 0;
}

/** Drops duplicate and collinear interior points. */
export function simplify(points: readonly Point[]): Point[] {
  const out: Point[] = [];
  for (const p of points) {
    const last = out.at(-1);
    if (
      last &&
      Math.abs(last.x - p.x) <= EPSILON &&
      Math.abs(last.y - p.y) <= EPSILON
    )
      continue;
    out.push({ x: p.x, y: p.y });
    while (out.length >= 3) {
      const [a, b, c] = out.slice(-3) as [Point, Point, Point];
      const cross = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
      if (Math.abs(cross) > EPSILON * Math.max(1, distance(a, c))) break;
      out.splice(out.length - 2, 1);
    }
  }
  return out;
}

export function polylinePath(points: readonly Point[]): string {
  return points.map((p, i) => `${i ? "L" : "M"}${r(p.x)},${r(p.y)}`).join(" ");
}

function roundedPath(points: readonly Point[], radius: number): string {
  if (points.length < 3) return polylinePath(points);
  let d = `M${r(points[0]!.x)},${r(points[0]!.y)}`;
  for (let i = 1; i < points.length - 1; i += 1) {
    const prev = points[i - 1]!,
      p = points[i]!,
      next = points[i + 1]!;
    const k = Math.min(radius, distance(prev, p) / 2, distance(p, next) / 2);
    const a = towards(p, prev, k),
      b = towards(p, next, k);
    d += ` L${r(a.x)},${r(a.y)} Q${r(p.x)},${r(p.y)} ${r(b.x)},${r(b.y)}`;
  }
  const last = points.at(-1)!;
  return `${d} L${r(last.x)},${r(last.y)}`;
}

type Cubic = [Point, Point, Point, Point];
function curveSegments(
  points: readonly Point[],
  sourceSide: OutlineSide,
  targetSide: OutlineSide,
): Cubic[] {
  const first = points[0]!,
    last = points.at(-1)!;
  if (points.length === 2) {
    const reach = Math.max(30, distance(first, last) * 0.35);
    return [
      [
        first,
        {
          x: first.x + normals[sourceSide].x * reach,
          y: first.y + normals[sourceSide].y * reach,
        },
        {
          x: last.x + normals[targetSide].x * reach,
          y: last.y + normals[targetSide].y * reach,
        },
        last,
      ],
    ];
  }
  // Catmull-Rom through every bend point, written as cubic segments.
  return points.slice(0, -1).map((p1, i) => {
    const p0 = points[i - 1] ?? p1,
      p2 = points[i + 1]!,
      p3 = points[i + 2] ?? p2;
    return [
      p1,
      { x: p1.x + (p2.x - p0.x) / 6, y: p1.y + (p2.y - p0.y) / 6 },
      { x: p2.x - (p3.x - p1.x) / 6, y: p2.y - (p3.y - p1.y) / 6 },
      p2,
    ];
  });
}
function curvePath(
  points: readonly Point[],
  sourceSide: OutlineSide,
  targetSide: OutlineSide,
): string {
  const segments = curveSegments(points, sourceSide, targetSide);
  return segments.reduce(
    (d, [, c1, c2, p]) =>
      `${d} C${r(c1.x)},${r(c1.y)} ${r(c2.x)},${r(c2.y)} ${r(p.x)},${r(p.y)}`,
    `M${r(points[0]!.x)},${r(points[0]!.y)}`,
  );
}

/** Point halfway along the polyline, for the label. */
export function midpoint(points: readonly Point[]): Point {
  if (points.length === 1) return { ...points[0]! };
  const lengths = points.slice(1).map((p, i) => distance(points[i]!, p));
  let remaining = lengths.reduce((a, b) => a + b, 0) / 2;
  for (let i = 0; i < lengths.length; i += 1) {
    if (remaining <= lengths[i]! || i === lengths.length - 1)
      return towards(
        points[i]!,
        points[i + 1]!,
        Math.min(remaining, lengths[i]!),
      );
    remaining -= lengths[i]!;
  }
  return { ...points[0]! };
}

/** Widest a link's text runs before it goes to the next line. */
export const LINK_LABEL_MAX_WIDTH = 160;

/**
 * Lines of a link's text, broken between words once a line would pass
 * {@link LINK_LABEL_MAX_WIDTH}. Widths are estimated, never measured, so the
 * editor, image exports and codecs break the text at the same places.
 */
export function wrapLinkLabel(text: string, fontSize = 11.5): string[] {
  const perLine = Math.max(
    1,
    Math.floor(LINK_LABEL_MAX_WIDTH / (fontSize * 0.6)),
  );
  const lines: string[] = [];
  for (const paragraph of text.split("\n")) {
    let line = "";
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      for (let rest = word; rest; ) {
        const candidate = line ? `${line} ${rest}` : rest;
        if (candidate.length <= perLine) {
          line = candidate;
          rest = "";
        } else if (line) {
          lines.push(line);
          line = "";
        } else {
          // A word longer than a line is cut where the line ends.
          lines.push(rest.slice(0, perLine));
          rest = rest.slice(perLine);
        }
      }
    }
    lines.push(line);
  }
  return lines;
}

/**
 * Size a link's text takes once drawn with its backdrop. Estimated, never
 * measured, so that codecs without a browser place it the same way.
 */
export function estimateLinkLabelBox(
  text: string,
  fontSize = 11.5,
): { width: number; height: number } {
  const lines = wrapLinkLabel(text, fontSize);
  const longest = Math.max(0, ...lines.map((line) => line.length));
  return {
    width: Math.ceil(longest * fontSize * 0.6 + 14),
    height: Math.ceil(lines.length * fontSize * 1.4 + 8),
  };
}

/** Gap kept between a link's text and the line or shape it sits beside. */
const LABEL_GAP = 4;

/**
 * Centre of a link's text: at the start, middle or end of the route, over the
 * line or beside it (above a level segment, right of an upright one), then
 * moved by hand. Without a position the text sits over the middle, as drawn
 * by `routeLink`.
 */
export function linkLabelCenter(
  route: Pick<LinkRoute, "points" | "label">,
  position: LinkLabelPosition | undefined,
  box: { width: number; height: number },
): Point {
  if (!position) return { ...route.label };
  const points = route.points;
  const lengths = points.slice(1).map((p, i) => distance(points[i]!, p));
  const total = lengths.reduce((a, b) => a + b, 0);
  const at = (length: number) => {
    let remaining = Math.max(0, Math.min(total, length));
    for (let i = 0; i < lengths.length; i++) {
      if (remaining <= lengths[i]! || i === lengths.length - 1) {
        const a = points[i]!,
          b = points[i + 1]!;
        return {
          point: towards(a, b, Math.min(remaining, lengths[i]!)),
          level: Math.abs(b.x - a.x) >= Math.abs(b.y - a.y),
        };
      }
      remaining -= lengths[i]!;
    }
    return { point: { ...points[0]! }, level: true };
  };
  const first = at(0),
    last = at(total);
  // At an end the text clears the shape: half its own length plus a gap.
  const clear = (level: boolean) =>
    Math.min(
      total / 2,
      (position.beside && level ? 0 : (level ? box.width : box.height) / 2) +
        10,
    );
  const place =
    position.along === "start"
      ? at(clear(first.level))
      : position.along === "end"
        ? at(total - clear(last.level))
        : { point: { ...route.label }, level: at(total / 2).level };
  const center = { ...place.point };
  if (position.beside) {
    if (place.level) center.y -= box.height / 2 + LABEL_GAP;
    else center.x += box.width / 2 + LABEL_GAP + 2;
    // Beside the line at an end, the text starts past the shape.
    if (position.along !== "middle" && place.level) {
      const forward =
        position.along === "start"
          ? Math.sign(at(total / 2).point.x - first.point.x) || 1
          : Math.sign(at(total / 2).point.x - last.point.x) || -1;
      center.x += (forward * box.width) / 2;
    }
  }
  return {
    x: center.x + (position.offset?.x ?? 0),
    y: center.y + (position.offset?.y ?? 0),
  };
}

export function distance(a: Point, b: Point) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}
function towards(from: Point, to: Point, length: number): Point {
  const d = distance(from, to);
  if (d < 1e-9) return { ...from };
  return {
    x: from.x + ((to.x - from.x) * length) / d,
    y: from.y + ((to.y - from.y) * length) / d,
  };
}
export function projectOnSegment(p: Point, a: Point, b: Point): Point {
  const dx = b.x - a.x,
    dy = b.y - a.y;
  const l = dx * dx + dy * dy;
  if (!l) return { ...a };
  const t = Math.min(1, Math.max(0, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l));
  return { x: a.x + t * dx, y: a.y + t * dy };
}
const r = (v: number) => Math.round(v * 100) / 100;

/**
 * Moves one segment of an orthogonal route perpendicular to itself and returns
 * the new bend points. Ends stay attached; a floating end slides to stay level.
 */
export function moveOrthogonalSegment(
  points: readonly Point[],
  index: number,
  offset: number,
): Point[] {
  const next = points.map((p) => ({ ...p }));
  const a = next[index]!,
    b = next[index + 1]!;
  const isHorizontal = Math.abs(a.y - b.y) <= Math.abs(a.x - b.x);
  const shift = (p: Point) =>
    isHorizontal ? { x: p.x, y: p.y + offset } : { x: p.x + offset, y: p.y };
  const interior = next.slice(1, -1);
  const moved = interior.map((p, i) =>
    i + 1 === index || i + 1 === index + 1 ? shift(p) : p,
  );
  if (index === 0) moved.unshift(shift(a));
  if (index + 1 === next.length - 1) moved.push(shift(b));
  return simplify(moved);
}

/** Bend points after inserting one at `index` of the interior list. */
export function insertWaypoint(
  waypoints: readonly Point[],
  index: number,
  point: Point,
): Point[] {
  const next = waypoints.map((p) => ({ ...p }));
  next.splice(Math.max(0, Math.min(index, next.length)), 0, { ...point });
  return next;
}
