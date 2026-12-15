import { attachNode } from "./attachment.js";
import { innerBox } from "./container-box.js";
import { containerFor } from "./containment.js";
import { ModelingError } from "./diagnostics.js";
import type {
  DiagramDocument,
  DiagramEdge,
  DiagramNode,
  Point,
  ShapeRegistry,
} from "./model.js";
import { moveNode } from "./operations.js";
import { isVerticalContainer } from "./orientation.js";
import { addPartition, layoutPartitions, partitions } from "./partitions.js";
import {
  MAX_EDGES,
  MAX_NODES,
  validateDocument,
  type DiagramFragment,
} from "./portable.js";

export type PasteOptions = {
  /** Centre of the pasted shapes, in diagram coordinates. */
  at?: Point;
  /** Without `at`: distance from the copied shapes; 24 pixels each way by default. */
  offset?: Point;
  /** Fresh identifiers; defaults to `crypto.randomUUID`. */
  newId?: () => string;
};
export type PasteResult = {
  document: DiagramDocument;
  /** The pasted shapes to select: contents and attached shapes follow them. */
  elementIds: readonly string[];
};

/**
 * Copies the selected shapes with everything they hold: contents, attached
 * shapes and the links between copied shapes. A link to a shape left out is
 * not copied. Null when no shape is selected.
 */
export function copyElements(
  document: DiagramDocument,
  ids: readonly string[],
): DiagramFragment | null {
  const followers = new Map<string, string[]>();
  for (const node of document.nodes)
    for (const owner of [node.parentId, node.attachedToId]) {
      if (!owner) continue;
      const known = followers.get(owner);
      if (known) known.push(node.id);
      else followers.set(owner, [node.id]);
    }
  const selected = new Set(ids);
  const copied = new Set<string>();
  const queue = document.nodes
    .filter((node) => selected.has(node.id))
    .map((node) => node.id);
  while (queue.length) {
    const id = queue.pop()!;
    if (copied.has(id)) continue;
    copied.add(id);
    queue.push(...(followers.get(id) ?? []));
  }
  if (!copied.size) return null;
  const nodes = document.nodes
    .filter((node) => copied.has(node.id))
    .map((node) => {
      const { parentId, attachedToId, ...rest } = node;
      return {
        ...rest,
        ...(parentId && copied.has(parentId) ? { parentId } : {}),
        ...(attachedToId && copied.has(attachedToId) ? { attachedToId } : {}),
      };
    });
  return structuredClone({
    format: "scalengi-modeling/fragment",
    version: 1,
    nodes,
    edges: document.edges.filter(
      (edge) => copied.has(edge.sourceNodeId) && copied.has(edge.targetNodeId),
    ),
  });
}

/** The copied texts, one per line, for a paste outside a diagram. */
export function fragmentText(fragment: DiagramFragment): string {
  return fragment.nodes
    .map((node) => node.label.trim())
    .filter(Boolean)
    .join("\n");
}

const DEFAULT_OFFSET: Point = { x: 24, y: 24 };
const isTop = (node: DiagramNode) => !node.parentId && !node.attachedToId;
const contains = (node: DiagramNode, point: Point) =>
  point.x >= node.position.x &&
  point.y >= node.position.y &&
  point.x <= node.position.x + node.size.width &&
  point.y <= node.position.y + node.size.height;
const area = (node: DiagramNode) => node.size.width * node.size.height;
const boundsOf = (nodes: readonly DiagramNode[]) => ({
  left: Math.min(...nodes.map((n) => n.position.x)),
  top: Math.min(...nodes.map((n) => n.position.y)),
  right: Math.max(...nodes.map((n) => n.position.x + n.size.width)),
  bottom: Math.max(...nodes.map((n) => n.position.y + n.size.height)),
});

/** Smallest container of the diagram under the point that may hold all the shapes. */
function containerUnder(
  document: DiagramDocument,
  registry: ShapeRegistry,
  point: Point,
  shapes: readonly DiagramNode[],
): DiagramNode | undefined {
  return document.nodes
    .filter((node) => {
      const accepts = registry.get(node.shapeId)?.container?.accepts;
      return (
        !!accepts &&
        contains(node, point) &&
        shapes.every((shape) => accepts.includes(shape.shapeId))
      );
    })
    .sort((a, b) => area(a) - area(b))[0];
}

/** Shift along one axis that brings a span inside another, when it fits. */
function shiftInside(
  start: number,
  end: number,
  from: number,
  to: number,
): number {
  if (end - start > to - from) return 0;
  return Math.max(from - start, 0) || Math.min(to - end, 0);
}

/**
 * Adds copied shapes to the diagram with fresh identifiers, around a point or
 * beside the originals. Shapes join the container under them by the same rules
 * as a drag; a lane joins the pool under it as its last lane. Never modifies
 * the fragment; throws when the diagram cannot hold the shapes.
 */
export function pasteFragment(
  document: DiagramDocument,
  registry: ShapeRegistry,
  fragment: DiagramFragment,
  options: PasteOptions = {},
): PasteResult {
  if (!fragment.nodes.length) return { document, elementIds: [] };
  if (
    document.nodes.length + fragment.nodes.length > MAX_NODES ||
    document.edges.length + fragment.edges.length > MAX_EDGES
  )
    throw new ModelingError(
      "core.diagram-would-exceed-maximum-size",
      "Le schéma dépasserait la taille maximale",
    );
  const needsParent = (node: DiagramNode) =>
    !!registry.get(node.shapeId)?.requiredParent?.length;
  const tops = fragment.nodes.filter(isTop);
  const box = boundsOf(tops.length ? tops : fragment.nodes);
  const middle = {
    x: (box.left + box.right) / 2,
    y: (box.top + box.bottom) / 2,
  };
  const offset = options.offset ?? DEFAULT_OFFSET;
  const target = options.at ?? {
    x: middle.x + offset.x,
    y: middle.y + offset.y,
  };
  const delta = {
    x: Math.round(target.x - middle.x),
    y: Math.round(target.y - middle.y),
  };
  // Shapes that fit in the container under the point land entirely inside it.
  const holder = containerUnder(document, registry, target, tops);
  if (holder && !tops.some(needsParent)) {
    const inner = innerBox(document, registry, holder);
    delta.x += shiftInside(
      box.left + delta.x,
      box.right + delta.x,
      inner.x,
      inner.right,
    );
    delta.y += shiftInside(
      box.top + delta.y,
      box.bottom + delta.y,
      inner.y,
      inner.bottom,
    );
  }
  const newId = options.newId ?? (() => crypto.randomUUID());
  const ids = new Map<string, string>();
  for (const element of [...fragment.nodes, ...fragment.edges])
    ids.set(element.id, newId());
  const moved = (p: Point) => ({ x: p.x + delta.x, y: p.y + delta.y });
  const containers: DiagramDocument = {
    ...document,
    nodes: document.nodes.filter((n) => registry.get(n.shapeId)?.container),
    edges: [],
  };
  const lanes: { id: string; poolId: string }[] = [];
  const parents = new Map<string, string | undefined>();
  const nodes = fragment.nodes.map((node): DiagramNode => {
    const { parentId, attachedToId, ...rest } = structuredClone(node);
    const next: DiagramNode = {
      ...rest,
      id: ids.get(node.id)!,
      position: moved(node.position),
      ...(parentId ? { parentId: ids.get(parentId)! } : {}),
      ...(attachedToId ? { attachedToId: ids.get(attachedToId)! } : {}),
    };
    if (!isTop(node)) return next;
    if (needsParent(node)) {
      const pool = containerUnder(document, registry, target, [node]);
      if (!pool)
        throw new ModelingError(
          "core.place-this-lane-entirely-inside-pool",
          "Déposez ce couloir entièrement dans une pool.",
        );
      const partition = registry.get(pool.shapeId)?.container?.partitionShapeId;
      if (partition === node.shapeId)
        lanes.push({ id: next.id, poolId: pool.id });
      return { ...next, parentId: pool.id };
    }
    const parentIdOfTop = containerFor(containers, registry, next)?.id;
    parents.set(next.id, parentIdOfTop);
    return parentIdOfTop ? { ...next, parentId: parentIdOfTop } : next;
  });
  // Attached shapes share the container of their host.
  const placed = nodes.map((node) => {
    const parentId = node.attachedToId && parents.get(node.attachedToId);
    return parentId ? { ...node, parentId } : node;
  });
  const edges = fragment.edges.map((edge): DiagramEdge => ({
    ...structuredClone(edge),
    id: ids.get(edge.id)!,
    sourceNodeId: ids.get(edge.sourceNodeId)!,
    targetNodeId: ids.get(edge.targetNodeId)!,
    ...(edge.waypoints ? { waypoints: edge.waypoints.map(moved) } : {}),
  }));
  let next: DiagramDocument = {
    ...document,
    nodes: [...document.nodes, ...placed],
    edges: [...document.edges, ...edges],
  };
  // A shape made to sit on an outline attaches to the one under it.
  for (const node of tops)
    if (registry.get(node.shapeId)?.attachment)
      next = attachNode(next, registry, ids.get(node.id)!);
  for (const lane of lanes) next = appendLane(next, registry, lane);
  validateDocument(next, registry);
  return { document: next, elementIds: tops.map((node) => ids.get(node.id)!) };
}

/** Puts a pasted lane after the others; the pool grows to hold it. */
function appendLane(
  document: DiagramDocument,
  registry: ShapeRegistry,
  { id, poolId }: { id: string; poolId: string },
): DiagramDocument {
  let next = document;
  if (!partitions(next, registry, poolId).some((lane) => lane.id !== id)) {
    // The contents of a pool without lanes get their own lane first.
    const apart = (parentId?: string) => ({
      ...next,
      nodes: next.nodes.map((n) => {
        if (n.id !== id) return n;
        const { parentId: _previous, ...rest } = n;
        return parentId ? { ...rest, parentId } : rest;
      }),
    });
    next = addPartition(apart(), registry, poolId);
    next = apart(poolId);
  }
  const pool = next.nodes.find((n) => n.id === poolId)!;
  const lane = next.nodes.find((n) => n.id === id)!;
  const vertical = isVerticalContainer(next, registry, pool);
  const position = vertical
    ? { x: pool.position.x + pool.size.width, y: pool.position.y }
    : { x: pool.position.x, y: pool.position.y + pool.size.height };
  next = moveNode(next, lane.id, position);
  return layoutPartitions(next, registry, poolId);
}
