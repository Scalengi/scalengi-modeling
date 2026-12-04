import { ModelingError } from "./diagnostics.js";
import type {
  DiagramDocument,
  DiagramNode,
  ShapeRegistry,
  Size,
} from "./model.js";
import { descendants } from "./containment.js";
import { followMovedNodes, moveNode, resizeNode } from "./operations.js";
import {
  containerHeader,
  isVerticalContainer,
  transposeDocument,
} from "./orientation.js";

/**
 * Partition rules are written for a horizontal pool: title band on the left,
 * lanes stacked from top to bottom. A vertical pool runs the same rules on
 * the transposed document, so lanes sit side by side under a top band.
 */
function oriented(
  doc: DiagramDocument,
  registry: ShapeRegistry,
  containerId: string,
  run: (doc: DiagramDocument) => DiagramDocument,
): DiagramDocument {
  const node = doc.nodes.find((n) => n.id === containerId);
  if (!node || !isVerticalContainer(doc, registry, node)) return run(doc);
  return transposeDocument(run(transposeDocument(doc)));
}
function header(doc: DiagramDocument, registry: ShapeRegistry, id: string) {
  const node = doc.nodes.find((n) => n.id === id);
  return node ? containerHeader(doc, registry, node).size : 0;
}

function context(doc: DiagramDocument, registry: ShapeRegistry, id: string) {
  const pool = doc.nodes.find((n) => n.id === id);
  const config = pool && registry.get(pool.shapeId)?.container;
  if (!pool || !config?.partitionShapeId)
    throw new ModelingError(
      "core.container-without-lanes",
      "Conteneur sans couloirs",
    );
  return {
    pool,
    config: {
      ...config,
      headerSize: containerHeader(doc, registry, pool).size,
    },
  };
}
/** Lanes of a pool, in reading order: top to bottom, or left to right when vertical. */
export function partitions(
  doc: DiagramDocument,
  registry: ShapeRegistry,
  id: string,
): DiagramNode[] {
  const { pool, config } = context(doc, registry, id);
  const axis = isVerticalContainer(doc, registry, pool) ? "x" : "y";
  return doc.nodes
    .filter((n) => n.parentId === id && n.shapeId === config.partitionShapeId)
    .sort((a, b) => a.position[axis] - b.position[axis]);
}
/** Lanes in the frame where they stack downwards (transposed when vertical). */
function stacked(
  doc: DiagramDocument,
  registry: ShapeRegistry,
  id: string,
): DiagramNode[] {
  const { config } = context(doc, registry, id);
  return doc.nodes
    .filter((n) => n.parentId === id && n.shapeId === config.partitionShapeId)
    .sort((a, b) => a.position.y - b.position.y);
}
export function isPartition(
  doc: DiagramDocument,
  registry: ShapeRegistry,
  node: DiagramNode,
): boolean {
  if (!node.parentId) return false;
  const parent = doc.nodes.find((n) => n.id === node.parentId);
  return (
    !!parent &&
    registry.get(parent.shapeId)?.container?.partitionShapeId === node.shapeId
  );
}
function minimumHeight(doc: DiagramDocument, lane: DiagramNode) {
  const children = descendants(doc, lane.id);
  return Math.max(
    50,
    ...doc.nodes
      .filter((n) => children.has(n.id))
      .map((n) => n.position.y - lane.position.y + n.size.height + 12),
  );
}
/** Canonical coordinates stay absolute; moving a partition moves its entire subtree. */
function layoutPartitionsH(
  doc: DiagramDocument,
  registry: ShapeRegistry,
  id: string,
): DiagramDocument {
  const { pool, config } = context(doc, registry, id);
  const lanes = stacked(doc, registry, id);
  if (!lanes.length) return doc;
  let next = doc;
  let y = pool.position.y;
  const nested = descendants(doc, id);
  const offsets = new Map<string, number>();
  const laneIds = new Set(lanes.map((l) => l.id));
  for (const lane of lanes) {
    const offset = pool.position.x + config.headerSize - lane.position.x;
    for (const childId of descendants(doc, lane.id))
      offsets.set(childId, offset);
  }
  const width = Math.max(
    pool.size.width,
    config.headerSize + 120,
    ...doc.nodes
      .filter((n) => nested.has(n.id) && !laneIds.has(n.id))
      .map((n) => {
        const shift = offsets.get(n.id) ?? 0;
        return n.position.x + shift - pool.position.x + n.size.width + 12;
      }),
  );
  const heights = lanes.map((l) =>
    Math.max(l.size.height, minimumHeight(doc, l)),
  );
  heights[heights.length - 1]! += Math.max(
    0,
    pool.size.height - heights.reduce((a, b) => a + b, 0),
  );
  lanes.forEach((lane, i) => {
    next = moveNode(next, lane.id, {
      x: pool.position.x + config.headerSize,
      y,
    });
    next = resizeNode(next, lane.id, {
      width: width - config.headerSize,
      height: heights[i]!,
    });
    y += heights[i]!;
  });
  return resizeNode(next, id, { width, height: y - pool.position.y });
}
function addPartitionH(
  doc: DiagramDocument,
  registry: ShapeRegistry,
  id: string,
): DiagramDocument {
  const { pool, config } = context(doc, registry, id);
  const lanes = stacked(doc, registry, id);
  let ordinal = lanes.length + 1;
  while (lanes.some((l) => l.label === `Lane ${ordinal}`)) ordinal++;
  const lane: DiagramNode = {
    id: crypto.randomUUID(),
    shapeId: config.partitionShapeId!,
    parentId: id,
    label: `Lane ${ordinal}`,
    position: {
      x: pool.position.x + config.headerSize,
      y: pool.position.y + (lanes.length ? pool.size.height : 0),
    },
    size: {
      width: pool.size.width - config.headerSize,
      height: lanes.length ? 140 : pool.size.height,
    },
    properties: {},
  };
  let next = { ...doc, nodes: [...doc.nodes, lane] };
  // First partition owns the existing contents, without changing process membership.
  if (!lanes.length)
    next = {
      ...next,
      nodes: next.nodes.map((n) =>
        n.parentId === id && n.id !== lane.id ? { ...n, parentId: lane.id } : n,
      ),
    };
  if (!lanes.length) {
    const laneHeader = header(next, registry, lane.id);
    for (const child of next.nodes.filter((n) => n.parentId === lane.id))
      next = moveNode(next, child.id, {
        x: Math.max(child.position.x, lane.position.x + laneHeader + 12),
        y: Math.max(child.position.y, lane.position.y + 12),
      });
  }
  return layoutPartitionsH(next, registry, id);
}
function removePartitionH(
  doc: DiagramDocument,
  registry: ShapeRegistry,
  laneId: string,
): DiagramDocument {
  const lane = doc.nodes.find((n) => n.id === laneId);
  if (!lane || !isPartition(doc, registry, lane))
    throw new ModelingError("core.lane-not-found", "Couloir introuvable");
  const poolId = lane.parentId!;
  const lanes = stacked(doc, registry, poolId);
  const index = lanes.findIndex((n) => n.id === laneId);
  const target = lanes[index - 1] ?? lanes[index + 1];
  // Merge the removed area into its neighbour; keep every activity and link in place.
  const next = {
    ...doc,
    nodes: doc.nodes
      .filter((n) => n.id !== laneId)
      .map((n) => {
        if (n.id === target?.id)
          return {
            ...n,
            position: {
              ...n.position,
              y: Math.min(n.position.y, lane.position.y),
            },
            size: { ...n.size, height: n.size.height + lane.size.height },
          };
        return n.parentId === laneId
          ? { ...n, parentId: target?.id ?? poolId }
          : n;
      }),
    edges: doc.edges.filter(
      (e) => e.sourceNodeId !== laneId && e.targetNodeId !== laneId,
    ),
  };
  return layoutPartitionsH(next, registry, poolId);
}
/** Reorder adjacent lanes while their activities and links keep the same membership. */
function movePartitionH(
  doc: DiagramDocument,
  registry: ShapeRegistry,
  laneId: string,
  direction: "up" | "down",
): DiagramDocument {
  const lane = doc.nodes.find((n) => n.id === laneId);
  if (!lane || !isPartition(doc, registry, lane))
    throw new ModelingError("core.lane-not-found", "Couloir introuvable");
  const ordered = stacked(doc, registry, lane.parentId!);
  const index = ordered.findIndex((n) => n.id === laneId);
  const neighbour = ordered[index + (direction === "up" ? -1 : 1)];
  if (!neighbour) return doc;
  let next = doc;
  if (direction === "up") {
    next = moveNode(next, lane.id, {
      ...lane.position,
      y: neighbour.position.y,
    });
    next = moveNode(next, neighbour.id, {
      ...neighbour.position,
      y: neighbour.position.y + lane.size.height,
    });
  } else {
    next = moveNode(next, neighbour.id, {
      ...neighbour.position,
      y: lane.position.y,
    });
    next = moveNode(next, lane.id, {
      ...lane.position,
      y: lane.position.y + neighbour.size.height,
    });
  }
  return layoutPartitionsH(next, registry, lane.parentId!);
}

/** Place a lane before or after another lane in the same pool. */
function reorderPartitionH(
  doc: DiagramDocument,
  registry: ShapeRegistry,
  sourceId: string,
  targetId: string,
  placement: "before" | "after",
): DiagramDocument {
  const source = doc.nodes.find((n) => n.id === sourceId);
  const target = doc.nodes.find((n) => n.id === targetId);
  if (
    !source ||
    !target ||
    !isPartition(doc, registry, source) ||
    !isPartition(doc, registry, target) ||
    source.parentId !== target.parentId
  )
    throw new ModelingError(
      "core.lanes-must-belong-to-same-pool",
      "Les lanes doivent appartenir à la même pool",
    );
  if (sourceId === targetId) return doc;
  let next = doc;
  const order = stacked(next, registry, source.parentId!).map((n) => n.id);
  const without = order.filter((id) => id !== sourceId);
  const targetIndex = without.indexOf(targetId);
  without.splice(targetIndex + (placement === "after" ? 1 : 0), 0, sourceId);
  // Adjacent swaps keep each lane's descendants, geometry and semantic references together.
  for (
    let position = order.indexOf(sourceId);
    position !== without.indexOf(sourceId);

  ) {
    const direction = position < without.indexOf(sourceId) ? "down" : "up";
    next = movePartitionH(next, registry, sourceId, direction);
    position += direction === "down" ? 1 : -1;
  }
  return next;
}

function resizePartitionH(
  doc: DiagramDocument,
  registry: ShapeRegistry,
  id: string,
  height: number,
): DiagramDocument {
  if (!Number.isFinite(height))
    throw new ModelingError("core.invalid-height", "Hauteur invalide");
  const lane = doc.nodes.find((n) => n.id === id)!;
  const poolId = lane.parentId!;
  let next = layoutPartitionsH(doc, registry, poolId);
  const lanes = stacked(next, registry, poolId);
  const i = lanes.findIndex((n) => n.id === id),
    current = lanes[i]!,
    neighbour = lanes[i + 1];
  let delta =
    Math.max(minimumHeight(next, current), height) - current.size.height;
  if (neighbour)
    delta = Math.min(
      delta,
      neighbour.size.height - minimumHeight(next, neighbour),
    );
  next = resizeNode(next, id, {
    ...current.size,
    height: current.size.height + delta,
  });
  if (neighbour)
    next = resizeNode(next, neighbour.id, {
      ...neighbour.size,
      height: neighbour.size.height - delta,
    });
  else {
    const pool = next.nodes.find((n) => n.id === poolId)!;
    next = resizeNode(next, poolId, {
      ...pool.size,
      height: pool.size.height + delta,
    });
  }
  return layoutPartitionsH(next, registry, poolId);
}
function resizeContainerH(
  doc: DiagramDocument,
  registry: ShapeRegistry,
  id: string,
  size: Size,
): DiagramDocument {
  const node = doc.nodes.find((n) => n.id === id)!;
  if (isPartition(doc, registry, node))
    return resizePartitionH(doc, registry, id, size.height);
  const config = registry.get(node.shapeId)?.container;
  if (!config) return resizeNode(doc, id, size);
  const lanes = config.partitionShapeId ? stacked(doc, registry, id) : [];
  if (!lanes.length) {
    // A container never shrinks over what it holds.
    const nested = descendants(doc, id);
    const contents = doc.nodes.filter((n) => nested.has(n.id));
    const least = config.partitionShapeId
      ? { width: 240, height: 120 }
      : { width: 40, height: 40 };
    return resizeNode(doc, id, {
      width: Math.max(
        size.width,
        least.width,
        ...contents.map(
          (n) => n.position.x - node.position.x + n.size.width + 12,
        ),
      ),
      height: Math.max(
        size.height,
        least.height,
        ...contents.map(
          (n) => n.position.y - node.position.y + n.size.height + 12,
        ),
      ),
    });
  }
  let next = doc;
  if (lanes.length) {
    const last = lanes.at(-1)!;
    next = resizeNode(next, last.id, {
      ...last.size,
      height: Math.max(
        minimumHeight(doc, last),
        last.size.height + size.height - node.size.height,
      ),
    });
  }
  return layoutPartitionsH(resizeNode(next, id, size), registry, id);
}

export function layoutPartitions(
  doc: DiagramDocument,
  registry: ShapeRegistry,
  id: string,
): DiagramDocument {
  return oriented(doc, registry, id, (d) => layoutPartitionsH(d, registry, id));
}

/** Change a pool's layout in one document edit; contents keep their sizes and membership. */
export function setPoolOrientation(
  doc: DiagramDocument,
  registry: ShapeRegistry,
  id: string,
  orientation: "horizontal" | "vertical",
): DiagramDocument {
  if (!["horizontal", "vertical"].includes(orientation))
    throw new ModelingError("core.invalid-orientation", "Orientation invalide");
  const { pool, config } = context(doc, registry, id);
  if (!config.vertical || typeof config.vertical.value !== "boolean")
    throw new ModelingError(
      "core.this-container-does-not-support-both",
      "Ce conteneur ne propose pas les deux orientations",
    );
  const vertical = orientation === "vertical";
  if (vertical === isVerticalContainer(doc, registry, pool)) return doc;
  const lanes = partitions(doc, registry, id);
  const poolHeader = vertical
    ? config.vertical.headerSize
    : registry.get(pool.shapeId)!.container!.headerSize;
  const nextPool = {
    ...pool,
    properties: {
      ...pool.properties,
      [config.vertical.key]: vertical
        ? config.vertical.value
        : !config.vertical.value,
    },
  };
  const basis = {
    ...doc,
    nodes: doc.nodes.map((n) => (n.id === id ? nextPool : n)),
  };
  const moved = new Map<string, { x: number; y: number }>();
  const replacements = new Map<string, DiagramNode>();
  const origin = (document: DiagramDocument, node: DiagramNode) => {
    const h = containerHeader(document, registry, node);
    return {
      x: node.position.x + (h.vertical ? 8 : h.size + 8),
      y: node.position.y + (h.vertical ? h.size + 8 : 8),
    };
  };
  const groups = lanes.length ? lanes : [pool];
  const grouped = new Set<string>();
  const room = groups.map((group) => {
    const ids = descendants(doc, group.id);
    for (const child of ids) grouped.add(child);
    const before = origin(doc, group);
    const after = origin(basis, group);
    const content = doc.nodes.filter((n) => ids.has(n.id));
    return {
      group,
      ids,
      before,
      left: after.x - group.position.x,
      top: after.y - group.position.y,
      width: Math.max(
        0,
        ...content.map((n) => n.position.x - before.x + n.size.width),
      ),
      height: Math.max(
        0,
        ...content.map((n) => n.position.y - before.y + n.size.height),
      ),
    };
  });
  let width = Math.max(120, pool.size.height);
  let height = Math.max(120, pool.size.width);
  if (lanes.length) {
    if (vertical)
      height = Math.max(
        height,
        poolHeader + Math.max(...room.map((r) => r.top + r.height + 12)),
      );
    else
      width = Math.max(
        width,
        poolHeader + Math.max(...room.map((r) => r.left + r.width + 12)),
      );
    let offset = 0;
    for (const r of room) {
      const size = vertical
        ? {
            width: Math.max(r.group.size.height, r.left + r.width + 12),
            height: height - poolHeader,
          }
        : {
            width: width - poolHeader,
            height: Math.max(r.group.size.width, r.top + r.height + 12),
          };
      const position = vertical
        ? { x: pool.position.x + offset, y: pool.position.y + poolHeader }
        : { x: pool.position.x + poolHeader, y: pool.position.y + offset };
      const lane = { ...r.group, position, size };
      replacements.set(lane.id, lane);
      moved.set(lane.id, {
        x: position.x - r.group.position.x,
        y: position.y - r.group.position.y,
      });
      const after = origin(basis, lane);
      const delta = { x: after.x - r.before.x, y: after.y - r.before.y };
      for (const child of doc.nodes.filter((n) => r.ids.has(n.id))) {
        replacements.set(child.id, {
          ...child,
          position: {
            x: child.position.x + delta.x,
            y: child.position.y + delta.y,
          },
        });
        moved.set(child.id, delta);
      }
      offset += vertical ? size.width : size.height;
    }
    if (vertical) width = offset;
    else height = offset;
  }
  // A pool may also contain elements directly, including imported diagrams without lanes.
  const before = origin(doc, pool),
    after = origin(basis, nextPool);
  const poolContents = descendants(doc, id);
  const delta = { x: after.x - before.x, y: after.y - before.y };
  for (const child of doc.nodes.filter(
    (n) =>
      poolContents.has(n.id) &&
      !grouped.has(n.id) &&
      !lanes.some((l) => l.id === n.id),
  )) {
    const position = {
      x: child.position.x + delta.x,
      y: child.position.y + delta.y,
    };
    replacements.set(child.id, { ...child, position });
    moved.set(child.id, delta);
    width = Math.max(
      width,
      position.x - pool.position.x + child.size.width + 12,
    );
    height = Math.max(
      height,
      position.y - pool.position.y + child.size.height + 12,
    );
  }
  if (!lanes.length) {
    const r = room[0]!;
    for (const child of doc.nodes.filter((n) => r.ids.has(n.id))) {
      const position = {
        x: child.position.x + delta.x,
        y: child.position.y + delta.y,
      };
      replacements.set(child.id, { ...child, position });
      moved.set(child.id, delta);
    }
    width = Math.max(width, r.left + r.width + 12);
    height = Math.max(height, r.top + r.height + 12);
  }
  replacements.set(id, { ...nextPool, size: { width, height } });
  const next = followMovedNodes(
    { ...doc, nodes: doc.nodes.map((n) => replacements.get(n.id) ?? n) },
    moved,
  );
  return lanes.length ? layoutPartitions(next, registry, id) : next;
}
export function addPartition(
  doc: DiagramDocument,
  registry: ShapeRegistry,
  id: string,
): DiagramDocument {
  return oriented(doc, registry, id, (d) => addPartitionH(d, registry, id));
}
export function removePartition(
  doc: DiagramDocument,
  registry: ShapeRegistry,
  laneId: string,
): DiagramDocument {
  return oriented(doc, registry, laneId, (d) =>
    removePartitionH(d, registry, laneId),
  );
}
/** Reorder adjacent lanes; "up" is towards the left in a vertical pool. */
export function movePartition(
  doc: DiagramDocument,
  registry: ShapeRegistry,
  laneId: string,
  direction: "up" | "down",
): DiagramDocument {
  return oriented(doc, registry, laneId, (d) =>
    movePartitionH(d, registry, laneId, direction),
  );
}
/** Place a lane before or after another lane in the same pool. */
export function reorderPartition(
  doc: DiagramDocument,
  registry: ShapeRegistry,
  sourceId: string,
  targetId: string,
  placement: "before" | "after",
): DiagramDocument {
  return oriented(doc, registry, sourceId, (d) =>
    reorderPartitionH(d, registry, sourceId, targetId, placement),
  );
}
/**
 * Sets a lane's extent across the pool: its height, or its width in a
 * vertical pool. The neighbour, or the pool, absorbs the difference.
 */
export function resizePartition(
  doc: DiagramDocument,
  registry: ShapeRegistry,
  id: string,
  extent: number,
): DiagramDocument {
  return oriented(doc, registry, id, (d) =>
    resizePartitionH(d, registry, id, extent),
  );
}
export function resizeContainer(
  doc: DiagramDocument,
  registry: ShapeRegistry,
  id: string,
  size: Size,
): DiagramDocument {
  return oriented(doc, registry, id, (d) =>
    resizeContainerH(
      d,
      registry,
      id,
      d === doc ? size : { width: size.height, height: size.width },
    ),
  );
}
