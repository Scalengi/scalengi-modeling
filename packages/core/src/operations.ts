import { ModelingError } from "./diagnostics.js";
import { adoptNode, descendants } from "./containment.js";
import { reprojectAttached } from "./attachment.js";
import type {
  DiagramDocument,
  DiagramEdge,
  DiagramNode,
  LinkLabelPosition,
  Point,
  RelativeAnchor,
  ShapeRegistry,
} from "./model.js";
import {
  validAnchor,
  validLabelOffset,
  validLinkLabelPosition,
  validWaypoints,
} from "./portable.js";
import type { LinkRouting } from "./routing.js";

export type Side = "top" | "right" | "bottom" | "left";

function requireNode(document: DiagramDocument, id: string): DiagramNode {
  const node = document.nodes.find((candidate) => candidate.id === id);
  if (!node)
    throw new ModelingError("core.node-not-found", "Nœud introuvable : {id}", {
      id,
    });
  return node;
}

export function addNode(
  document: DiagramDocument,
  registry: ShapeRegistry,
  shapeId: string,
  position: Point,
  label?: string,
): DiagramDocument {
  const shape = registry.get(shapeId);
  if (!shape)
    throw new ModelingError(
      "core.unknown-shape",
      "Forme inconnue : {shapeId}",
      { shapeId },
    );
  if (!Number.isFinite(position.x) || !Number.isFinite(position.y))
    throw new ModelingError("core.invalid-position", "Position invalide");
  const initial =
    label === undefined
      ? shape.initialContent?.(document, registry)
      : undefined;
  const node: DiagramNode = {
    id: crypto.randomUUID(),
    shapeId,
    label: label ?? initial?.label ?? "",
    position: { ...position },
    size: { ...shape.defaultSize },
    properties: { ...initial?.properties },
  };
  return adoptNode(
    { ...document, nodes: [...document.nodes, node] },
    registry,
    node.id,
  );
}

export function addAdjacent(
  document: DiagramDocument,
  registry: ShapeRegistry,
  sourceId: string,
  shapeId: string,
  side: Side,
): DiagramDocument {
  const source = requireNode(document, sourceId);
  const shape = registry.get(shapeId);
  if (!shape)
    throw new ModelingError(
      "core.unknown-shape",
      "Forme inconnue : {shapeId}",
      { shapeId },
    );
  const gap = 96;
  const position: Point = {
    x:
      side === "right"
        ? source.position.x + source.size.width + gap
        : side === "left"
          ? source.position.x - shape.defaultSize.width - gap
          : source.position.x +
            (source.size.width - shape.defaultSize.width) / 2,
    y:
      side === "bottom"
        ? source.position.y + source.size.height + gap
        : side === "top"
          ? source.position.y - shape.defaultSize.height - gap
          : source.position.y +
            (source.size.height - shape.defaultSize.height) / 2,
  };
  const vertical = side === "left" || side === "right";
  const overlaps = (candidate: Point) =>
    document.nodes.some(
      (node) =>
        !registry.get(node.shapeId)?.container &&
        candidate.x < node.position.x + node.size.width + 20 &&
        candidate.x + shape.defaultSize.width + 20 > node.position.x &&
        candidate.y < node.position.y + node.size.height + 20 &&
        candidate.y + shape.defaultSize.height + 20 > node.position.y,
    );
  for (let attempt = 0; attempt < 100 && overlaps(position); attempt += 1) {
    if (vertical) position.y += shape.defaultSize.height + 28;
    else position.x += shape.defaultSize.width + 28;
  }
  const withNode = addNode(document, registry, shapeId, position);
  const newNode = withNode.nodes.at(-1)!;
  const edge: DiagramEdge = {
    id: crypto.randomUUID(),
    sourceNodeId: side === "left" || side === "top" ? newNode.id : source.id,
    targetNodeId: side === "left" || side === "top" ? source.id : newNode.id,
    kind: "default",
    label: "",
    properties: {},
  };
  return { ...withNode, edges: [...withNode.edges, edge] };
}

/**
 * Adds a shape centred on `centre` and links it from `sourceId`: the end of a
 * link drawn from a shape and dropped on empty canvas.
 */
export function addConnectedAt(
  document: DiagramDocument,
  registry: ShapeRegistry,
  sourceId: string,
  shapeId: string,
  centre: Point,
): DiagramDocument {
  requireNode(document, sourceId);
  const shape = registry.get(shapeId);
  if (!shape)
    throw new ModelingError(
      "core.unknown-shape",
      "Forme inconnue : {shapeId}",
      { shapeId },
    );
  const before = new Set(document.nodes.map((n) => n.id));
  const withNode = addNode(document, registry, shapeId, {
    x: Math.round(centre.x - shape.defaultSize.width / 2),
    y: Math.round(centre.y - shape.defaultSize.height / 2),
  });
  const added = withNode.nodes.find((n) => !before.has(n.id))!;
  return connectElements(withNode, {
    sourceNodeId: sourceId,
    targetNodeId: added.id,
  });
}

export function connectNodes(
  document: DiagramDocument,
  sourceNodeId: string,
  targetNodeId: string,
  sourcePort?: string,
  targetPort?: string,
): DiagramDocument {
  requireNode(document, sourceNodeId);
  requireNode(document, targetNodeId);
  if (sourceNodeId === targetNodeId)
    throw new ModelingError(
      "core.shape-cannot-connect-to-itself-in",
      "Une forme ne peut pas être reliée à elle-même dans ce premier contrat",
    );
  if (
    document.edges.some(
      (edge) =>
        edge.sourceNodeId === sourceNodeId &&
        edge.targetNodeId === targetNodeId &&
        edge.sourcePort === sourcePort &&
        edge.targetPort === targetPort,
    )
  )
    return document;
  return {
    ...document,
    edges: [
      ...document.edges,
      {
        id: crypto.randomUUID(),
        sourceNodeId,
        targetNodeId,
        ...(sourcePort ? { sourcePort } : {}),
        ...(targetPort ? { targetPort } : {}),
        kind: "default",
        label: "",
        properties: {},
      },
    ],
  };
}

export type ConnectionEnds = {
  sourceNodeId: string;
  targetNodeId: string;
  /** Omit for an end that floats along the outline. */
  sourceAnchor?: RelativeAnchor;
  targetAnchor?: RelativeAnchor;
  kind?: string;
};

/** Creates a link whose ends float or sit on a precise point of each outline. */
export function connectElements(
  document: DiagramDocument,
  ends: ConnectionEnds,
): DiagramDocument {
  requireNode(document, ends.sourceNodeId);
  requireNode(document, ends.targetNodeId);
  if (ends.sourceNodeId === ends.targetNodeId)
    throw new ModelingError(
      "core.shape-cannot-connect-to-itself-in",
      "Une forme ne peut pas être reliée à elle-même dans ce premier contrat",
    );
  for (const anchor of [ends.sourceAnchor, ends.targetAnchor])
    if (anchor !== undefined && !validAnchor(anchor))
      throw new ModelingError(
        "core.invalid-anchor-point",
        "Point d’accroche invalide",
      );
  const floating = !ends.sourceAnchor && !ends.targetAnchor;
  if (
    floating &&
    document.edges.some(
      (edge) =>
        edge.sourceNodeId === ends.sourceNodeId &&
        edge.targetNodeId === ends.targetNodeId &&
        edge.kind === (ends.kind ?? "default") &&
        !edge.sourceAnchor &&
        !edge.targetAnchor &&
        !edge.sourcePort &&
        !edge.targetPort,
    )
  )
    return document;
  const edge: DiagramEdge = {
    id: crypto.randomUUID(),
    sourceNodeId: ends.sourceNodeId,
    targetNodeId: ends.targetNodeId,
    ...(ends.sourceAnchor ? { sourceAnchor: { ...ends.sourceAnchor } } : {}),
    ...(ends.targetAnchor ? { targetAnchor: { ...ends.targetAnchor } } : {}),
    kind: ends.kind ?? "default",
    label: "",
    properties: {},
  };
  return { ...document, edges: [...document.edges, edge] };
}

/**
 * Route edit of one link. `null` clears a field: a null anchor lets the end float,
 * null waypoints give the automatic route back. Changing an end drops its historical side.
 */
export type EdgeRoutePatch = {
  sourceNodeId?: string;
  targetNodeId?: string;
  sourceAnchor?: RelativeAnchor | null;
  targetAnchor?: RelativeAnchor | null;
  waypoints?: Point[] | null;
};

export function updateEdgeRoute(
  document: DiagramDocument,
  edgeId: string,
  patch: EdgeRoutePatch,
): DiagramDocument {
  const current = document.edges.find((edge) => edge.id === edgeId);
  if (!current)
    throw new ModelingError(
      "core.link-not-found",
      "Lien introuvable : {edgeId}",
      { edgeId },
    );
  const next: DiagramEdge = { ...current };
  for (const end of ["source", "target"] as const) {
    const nodeKey = `${end}NodeId` as const;
    const anchorKey = `${end}Anchor` as const;
    const portKey = `${end}Port` as const;
    const nodeId = patch[nodeKey];
    const anchor = patch[anchorKey];
    if (nodeId !== undefined) {
      requireNode(document, nodeId);
      next[nodeKey] = nodeId;
    }
    if (anchor !== undefined || nodeId !== undefined) delete next[portKey];
    if (anchor === null) delete next[anchorKey];
    else if (anchor !== undefined) {
      if (!validAnchor(anchor))
        throw new ModelingError(
          "core.invalid-anchor-point",
          "Point d’accroche invalide",
        );
      next[anchorKey] = { x: anchor.x, y: anchor.y };
    }
  }
  if (next.sourceNodeId === next.targetNodeId)
    throw new ModelingError(
      "core.shape-cannot-connect-to-itself-in",
      "Une forme ne peut pas être reliée à elle-même dans ce premier contrat",
    );
  if (patch.waypoints === null || patch.waypoints?.length === 0)
    delete next.waypoints;
  else if (patch.waypoints !== undefined) {
    if (!validWaypoints(patch.waypoints))
      throw new ModelingError(
        "core.invalid-waypoints",
        "Points de passage invalides",
      );
    // Hundredths of a unit are enough and keep saved documents readable.
    next.waypoints = patch.waypoints.map((point) => ({
      x: Math.round(point.x * 100) / 100,
      y: Math.round(point.y * 100) / 100,
    }));
  }
  return {
    ...document,
    edges: document.edges.map((edge) => (edge.id === edgeId ? next : edge)),
  };
}

/** Bend points follow when both ends of a link move by the same offset. */
export function translateEnclosedWaypoints(
  document: DiagramDocument,
  movedNodeIds: ReadonlySet<string>,
  delta: Point,
): DiagramDocument {
  if (!delta.x && !delta.y) return document;
  return followMovedNodes(
    document,
    new Map([...movedNodeIds].map((id) => [id, delta])),
  );
}

const SAME_OFFSET = 0.5;

/**
 * Where the bend points of a link go when its ends move.
 *
 * Both ends moved together: the bends translate with them. One end moved (or
 * both by different offsets): straight and curved links stretch, each bend
 * moving by a share of each end's offset that depends on its rank, so the
 * route keeps its shape instead of staying pinned in place. Orthogonal links
 * keep their bends: their segments re-route around them.
 */
export function followWaypoints(
  waypoints: readonly Point[],
  sourceDelta: Point,
  targetDelta: Point,
  routing: LinkRouting = "smoothstep",
): Point[] {
  if (!waypoints.length) return [];
  const still = (d: Point) => !d.x && !d.y;
  if (still(sourceDelta) && still(targetDelta)) return [...waypoints];
  if (
    Math.abs(sourceDelta.x - targetDelta.x) <= SAME_OFFSET &&
    Math.abs(sourceDelta.y - targetDelta.y) <= SAME_OFFSET
  )
    return waypoints.map((p) => ({
      x: p.x + sourceDelta.x,
      y: p.y + sourceDelta.y,
    }));
  if (routing === "smoothstep") return [...waypoints];
  const count = waypoints.length + 1;
  return waypoints.map((p, i) => {
    const t = (i + 1) / count;
    return {
      x: p.x + sourceDelta.x * (1 - t) + targetDelta.x * t,
      y: p.y + sourceDelta.y * (1 - t) + targetDelta.y * t,
    };
  });
}

const routing = (edge: DiagramEdge): LinkRouting =>
  edge.style?.routing ?? "smoothstep";
const sameOffset = (a: Point | undefined, b: Point | undefined) =>
  !!a &&
  !!b &&
  Math.abs(a.x - b.x) <= SAME_OFFSET &&
  Math.abs(a.y - b.y) <= SAME_OFFSET;

/** Moves the bend points of every link whose ends are in `deltas` (node id → offset). */
export function followMovedNodes(
  document: DiagramDocument,
  deltas: ReadonlyMap<string, Point>,
): DiagramDocument {
  const zero = { x: 0, y: 0 };
  let changed = false;
  const edges = document.edges.map((edge) => {
    if (!edge.waypoints?.length) return edge;
    const source = deltas.get(edge.sourceNodeId),
      target = deltas.get(edge.targetNodeId);
    if (!source && !target) return edge;
    if (routing(edge) === "smoothstep" && !sameOffset(source, target))
      return edge;
    const waypoints = followWaypoints(
      edge.waypoints,
      source ?? zero,
      target ?? zero,
      edge.style?.routing,
    );
    changed = true;
    return { ...edge, waypoints };
  });
  return changed ? { ...document, edges } : document;
}

export function moveNode(
  document: DiagramDocument,
  nodeId: string,
  position: Point,
): DiagramDocument {
  const current = requireNode(document, nodeId);
  if (!Number.isFinite(position.x) || !Number.isFinite(position.y))
    throw new ModelingError("core.invalid-position", "Position invalide");
  const children = descendants(document, nodeId);
  // Shapes attached to the moved node or to one of its contents follow.
  for (const n of document.nodes)
    if (
      n.attachedToId &&
      (n.attachedToId === nodeId || children.has(n.attachedToId))
    )
      children.add(n.id);
  children.delete(nodeId);
  const delta = {
    x: position.x - current.position.x,
    y: position.y - current.position.y,
  };
  const moved =
    delta.x || delta.y
      ? followMovedNodes(
          document,
          new Map([nodeId, ...children].map((id) => [id, delta])),
        )
      : document;
  return {
    ...moved,
    nodes: moved.nodes.map((n) =>
      n.id === nodeId
        ? { ...n, position: { ...position } }
        : children.has(n.id)
          ? {
              ...n,
              position: {
                x: n.position.x + position.x - current.position.x,
                y: n.position.y + position.y - current.position.y,
              },
            }
          : n,
    ),
  };
}

export function resizeNode(
  document: DiagramDocument,
  nodeId: string,
  size: { width: number; height: number },
): DiagramDocument {
  requireNode(document, nodeId);
  if (
    !Number.isFinite(size.width) ||
    !Number.isFinite(size.height) ||
    size.width < 40 ||
    size.height < 40 ||
    size.width > 8192 ||
    size.height > 8192
  ) {
    throw new ModelingError(
      "core.invalid-shape-dimensions",
      "Dimensions de forme invalides",
    );
  }
  const previous = requireNode(document, nodeId);
  const next = {
    ...document,
    nodes: document.nodes.map((node) =>
      node.id === nodeId ? { ...node, size: { ...size } } : node,
    ),
  };
  return reprojectAttached(next, requireNode(next, nodeId), previous);
}

export function renameNode(
  document: DiagramDocument,
  nodeId: string,
  label: string,
): DiagramDocument {
  requireNode(document, nodeId);
  if (label.length > 300)
    throw new ModelingError("core.invalid-label", "Libellé invalide");
  return {
    ...document,
    nodes: document.nodes.map((node) =>
      node.id === nodeId ? { ...node, label } : node,
    ),
  };
}

/** Sets the text drawn on a link. */
export function renameEdge(
  document: DiagramDocument,
  edgeId: string,
  label: string,
): DiagramDocument {
  if (!document.edges.some((edge) => edge.id === edgeId))
    throw new ModelingError(
      "core.link-not-found",
      "Lien introuvable : {edgeId}",
      { edgeId },
    );
  if (label.length > 300)
    throw new ModelingError("core.invalid-label", "Libellé invalide");
  return {
    ...document,
    edges: document.edges.map((edge) =>
      edge.id === edgeId ? { ...edge, label } : edge,
    ),
  };
}

const invalidLabelPosition = () =>
  new ModelingError(
    "core.invalid-label-position",
    "Position du texte invalide",
  );
/** Pixels under which a moved text counts as back in its default place. */
const LABEL_SNAP = 2;
const settled = (offset: Point) =>
  Math.abs(offset.x) <= LABEL_SNAP && Math.abs(offset.y) <= LABEL_SNAP;
const rounded = (p: Point) => ({ x: Math.round(p.x), y: Math.round(p.y) });

/**
 * Moves the text drawn outside a shape (under an event, a gateway, a data
 * item) from its default place; `null` puts it back.
 */
export function moveNodeLabel(
  document: DiagramDocument,
  nodeId: string,
  offset: Point | null,
): DiagramDocument {
  requireNode(document, nodeId);
  if (offset && !validLabelOffset(offset)) throw invalidLabelPosition();
  return {
    ...document,
    nodes: document.nodes.map((node) => {
      if (node.id !== nodeId) return node;
      const { labelOffset: _previous, ...rest } = node;
      return offset && !settled(offset)
        ? { ...rest, labelOffset: rounded(offset) }
        : rest;
    }),
  };
}

/** Places a link's text along its route; `null` puts it back over the middle. */
export function placeLinkLabel(
  document: DiagramDocument,
  edgeId: string,
  position: LinkLabelPosition | null,
): DiagramDocument {
  if (!document.edges.some((edge) => edge.id === edgeId))
    throw new ModelingError(
      "core.link-not-found",
      "Lien introuvable : {edgeId}",
      { edgeId },
    );
  if (position && !validLinkLabelPosition(position))
    throw invalidLabelPosition();
  let next: LinkLabelPosition | undefined;
  if (position) {
    const { offset, ...place } = position;
    next =
      offset && !settled(offset)
        ? { ...place, offset: rounded(offset) }
        : place;
    if (next.along === "middle" && !next.beside && !next.offset)
      next = undefined;
  }
  return {
    ...document,
    edges: document.edges.map((edge) => {
      if (edge.id !== edgeId) return edge;
      const { labelPosition: _previous, ...rest } = edge;
      return next ? { ...rest, labelPosition: next } : rest;
    }),
  };
}

export function removeNode(
  document: DiagramDocument,
  nodeId: string,
): DiagramDocument {
  requireNode(document, nodeId);
  const removed = descendants(document, nodeId);
  removed.add(nodeId);
  // Attached shapes have no meaning without their host.
  for (const n of document.nodes)
    if (n.attachedToId && removed.has(n.attachedToId)) removed.add(n.id);
  return {
    ...document,
    nodes: document.nodes.filter((n) => !removed.has(n.id)),
    edges: document.edges.filter(
      (e) => !removed.has(e.sourceNodeId) && !removed.has(e.targetNodeId),
    ),
  };
}

export function removeEdge(
  document: DiagramDocument,
  edgeId: string,
): DiagramDocument {
  return {
    ...document,
    edges: document.edges.filter((edge) => edge.id !== edgeId),
  };
}

/**
 * Changes the shape of an occurrence (same id, label, links and styles). A
 * shape that becomes a container grows to its default size; a container
 * that stops being one goes back to its new default size, once emptied.
 */
export function replaceShape(
  document: DiagramDocument,
  registry: ShapeRegistry,
  nodeId: string,
  shapeId: string,
): DiagramDocument {
  const node = requireNode(document, nodeId);
  const previous = registry.get(node.shapeId);
  const next = registry.get(shapeId);
  if (!next)
    throw new ModelingError(
      "core.unknown-shape",
      "Forme inconnue : {shapeId}",
      { shapeId },
    );
  if (shapeId === node.shapeId) return document;
  const children = document.nodes.filter((n) => n.parentId === nodeId);
  if (children.some((n) => !next.container?.accepts.includes(n.shapeId)))
    throw new ModelingError(
      "core.empty-this-container-before-changing-its",
      "Videz ce conteneur avant de changer sa forme.",
    );
  const replaced = {
    ...document,
    nodes: document.nodes.map((n) => (n.id === nodeId ? { ...n, shapeId } : n)),
  };
  if (!!previous?.container === !!next.container) return replaced;
  const size = next.container
    ? {
        width: Math.max(node.size.width, next.defaultSize.width),
        height: Math.max(node.size.height, next.defaultSize.height),
      }
    : { ...next.defaultSize };
  return resizeNode(replaced, nodeId, size);
}
