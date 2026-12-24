import {
  containerFor,
  isPartition,
  type Bounds,
  type DiagramDocument,
  type Point,
  type ShapeRegistry,
} from "@scalengi/modeling-core";

/** Space left between a shape added by a click and its neighbours. */
const GAP = 40;
/** Places tried on each side of the wanted one, half a shape apart. */
const REACH = 8;
/** Shift used when the visible canvas has no free place left. */
const CASCADE = 24;

const touch = (a: Bounds, b: Bounds, gap: number) =>
  a.x < b.x + b.width + gap &&
  b.x < a.x + a.width + gap &&
  a.y < b.y + b.height + gap &&
  b.y < a.y + a.height + gap;

/**
 * Where to put a shape added without a chosen position: at `wanted` (its top
 * left corner) when nothing is there, else the nearest free place of the
 * `visible` canvas, first to the right, in the same container. Containers only
 * avoid each other, since shapes are meant to lie inside them.
 */
export function freePlace(
  document: DiagramDocument,
  registry: ShapeRegistry,
  shapeId: string,
  wanted: Point,
  visible: Bounds,
): Point {
  const shape = registry.get(shapeId);
  // A lane goes where its pool is.
  if (!shape || shape.requiredParent?.length) return wanted;
  const frame = (id: string) => {
    const definition = registry.get(id);
    return !!definition?.container || definition?.visual?.frame === "group";
  };
  const size = shape.defaultSize;
  const obstacles = document.nodes
    .filter(
      (node) =>
        frame(node.shapeId) === frame(shapeId) &&
        !isPartition(document, registry, node),
    )
    .map((node) => ({ ...node.position, ...node.size }));
  const free = (at: Point, gap: number) =>
    !obstacles.some((box) => touch({ ...at, ...size }, box, gap));
  if (free(wanted, 0)) return wanted;
  const parentAt = (position: Point) =>
    containerFor(document, registry, {
      id: "",
      shapeId,
      label: "",
      position,
      size,
      properties: {},
    })?.id;
  const parent = parentAt(wanted);
  const shown = (at: Point) =>
    at.x >= visible.x &&
    at.y >= visible.y &&
    at.x + size.width <= visible.x + visible.width &&
    at.y + size.height <= visible.y + visible.height;
  const places: { at: Point; cost: number }[] = [];
  for (let i = -REACH; i <= REACH; i++)
    for (let j = -REACH; j <= REACH; j++) {
      const dx = (i * (size.width + GAP)) / 2,
        dy = (j * (size.height + GAP)) / 2;
      const at = { x: wanted.x + dx, y: wanted.y + dy };
      // Counted in shapes; at the same distance: right, below, left, above.
      const side = i > 0 ? 0 : j > 0 ? 1 : i < 0 ? 2 : 3;
      if (shown(at)) places.push({ at, cost: Math.hypot(i, j) + side / 100 });
    }
  places.sort((a, b) => a.cost - b.cost);
  const found = places.find(
    ({ at }) => free(at, GAP / 2) && parentAt(at) === parent,
  );
  if (found) return found.at;
  // No room: shifted, so that no shape hides another one exactly.
  let at = wanted;
  while (
    obstacles.some(
      (box) =>
        Math.abs(box.x - at.x) < CASCADE / 2 &&
        Math.abs(box.y - at.y) < CASCADE / 2,
    )
  )
    at = { x: at.x + CASCADE, y: at.y + CASCADE };
  return at;
}
