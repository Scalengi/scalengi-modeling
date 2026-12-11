import {
  bpmnCodec,
  bpmnModelOf,
  decodeBpmnModel,
  type BpmnModelElement,
} from "@scalengi/modeling-bpmn";
import {
  ModelingError,
  projectForCodec,
  type DiagramDocument,
  type DiagramNode,
  type ModelingDiagnostic,
  type ShapeRegistry,
} from "@scalengi/modeling-core";
import { getExpandedIds } from "./bpmn-auto-layout/layout/bpmn/Predicates.js";
import { generateDiagrams } from "./bpmn-auto-layout/layout/DiagramGeneration.js";
import { layoutCollaboration } from "./bpmn-auto-layout/layout/collaboration/index.js";
import { layoutProcessScope } from "./bpmn-auto-layout/layout/process/index.js";
import { withElementSizes } from "./bpmn-auto-layout/di/DiUtil.js";
import type { BpmnElement } from "./bpmn-auto-layout/layout/bpmn/Types.js";
import { adopt, adoptTree, instanceOf } from "./model-adapter.js";

/** Horizontal: the flow runs left to right, lanes are rows. Vertical: top to bottom, lanes are columns. */
export type LayoutDirection = "horizontal" | "vertical";
export type LayoutOptions = { direction?: LayoutDirection };
export type LayoutResult = {
  document: DiagramDocument;
  warnings: ModelingDiagnostic[];
};

const containerTypes = new Set(["bpmn:Participant", "bpmn:Lane"]);

/** Whether `layoutDiagram` has something to lay out: at least one BPMN element. */
export function canLayoutDiagram(
  document: DiagramDocument,
  registry: ShapeRegistry,
): boolean {
  return document.nodes.some((node) => bpmnCodec.carries!(node, registry));
}

type Shape = {
  bpmnElement?: BpmnModelElement;
  bounds?: { x: number; y: number; width: number; height: number };
  isHorizontal?: boolean;
  isMarkerVisible?: boolean;
  label?: unknown;
  waypoint?: { x: number; y: number }[];
};

/**
 * Lays out the BPMN elements of a document from their structure only: flow
 * from start to end, pools and lanes across the whole width (or height),
 * orthogonal links. Identifiers, labels, properties and styles are kept;
 * positions, sizes of pools and lanes, link routes and text placements are
 * replaced. Data placed in another lane of its pool becomes part of that
 * lane. Shapes that are not BPMN stay where they are. A diagram that breaks
 * BPMN rules is laid out too. The document given is not changed. The result is one change the host can undo as a whole.
 *
 * Built on the layout of bpmn-auto-layout (MIT, see THIRD_PARTY_NOTICES).
 */
export async function layoutDiagram(
  document: DiagramDocument,
  registry: ShapeRegistry,
  options: LayoutOptions = {},
): Promise<LayoutResult> {
  const vertical = options.direction === "vertical";
  const projection = projectForCodec(document, registry, bpmnCodec);
  if (!projection.document.nodes.length) return { document, warnings: [] };
  const { definitions, elements } = bpmnModelOf(projection.document, registry);
  const nodes = new Map(projection.document.nodes.map((n) => [n.id, n]));
  const nodeOf = new Map<BpmnModelElement, DiagramNode>();
  for (const [id, element] of elements) {
    const node = nodes.get(id);
    if (node) nodeOf.set(element, node);
  }
  adoptTree(definitions);
  linkGroupMembers(projection.document, elements);
  const roots = (definitions.rootElements ?? []) as BpmnModelElement[];
  const root =
    roots.find((e) => e.$type === "bpmn:Collaboration") ??
    roots.find((e) => e.$type === "bpmn:Process");
  if (!root) return { document, warnings: [] };
  const scope = root as unknown as BpmnElement;
  const expandedIds = getExpandedIds(
    definitions as unknown as BpmnElement,
    scope,
  );
  // The editor's own sizes, turned a quarter for a vertical layout: the
  // engine always lays out left to right, and the result is turned back.
  const sizeOf = (element: unknown) => {
    const node = nodeOf.get(element as BpmnModelElement);
    const type = (element as BpmnModelElement | undefined)?.$type ?? "";
    if (!node || containerTypes.has(type) || expandedIds.has(node.id))
      return null;
    if (expandedIds.has((element as BpmnModelElement).id)) return null;
    const { width, height } = node.size;
    return vertical ? { width: height, height: width } : { width, height };
  };
  let diagrams: unknown[];
  try {
    diagrams = withElementSizes(sizeOf, () => {
      const result = instanceOf(root.$type, "bpmn:Collaboration")
        ? layoutCollaboration(scope, { expandedIds })
        : layoutProcessScope(scope, { expandedIds });
      return generateDiagrams(
        {
          create: (type, attributes) =>
            adopt({ $type: type, ...(attributes ?? {}) }) as never,
        },
        result.layout,
      );
    });
  } catch (error) {
    throw new ModelingError(
      "layout.diagram-cannot-be-laid-out",
      "Ce diagramme ne peut pas être mis en forme : {reason}",
      { reason: error instanceof Error ? error.message : String(error) },
    );
  }
  const main = diagrams[0] as
    { plane?: { planeElement?: Shape[] } } | undefined;
  for (const shape of main?.plane?.planeElement ?? []) {
    delete shape.isMarkerVisible;
    if (!vertical) continue;
    // A quarter turn about the diagonal: x and y, width and height swap.
    // Texts go back under their symbols, where the editor draws them.
    delete shape.label;
    if (shape.bounds) {
      const { x, y, width, height } = shape.bounds;
      // A text keeps its reading width: only its centre turns.
      if (shape.bpmnElement?.$type === "bpmn:TextAnnotation")
        Object.assign(shape.bounds, {
          x: y + height / 2 - width / 2,
          y: x + width / 2 - height / 2,
        });
      else
        Object.assign(shape.bounds, {
          x: y,
          y: x,
          width: height,
          height: width,
        });
    }
    for (const point of shape.waypoint ?? [])
      Object.assign(point, { x: point.y, y: point.x });
    if (shape.isHorizontal !== undefined) shape.isHorizontal = false;
  }
  definitions.diagrams = (main ? [main] : []) as BpmnModelElement[];
  const decoded = await decodeBpmnModel(definitions, registry);
  return {
    document: applyGeometry(document, decoded.value, elements, vertical),
    warnings: [],
  };
}

/**
 * In the editor a group holds what it surrounds; the engine wants members that
 * name the group's category. Each shape lying inside a group gets that link,
 * hidden from the XML writer, so the group is drawn again around its shapes.
 */
function linkGroupMembers(
  document: DiagramDocument,
  elements: ReadonlyMap<string, BpmnModelElement>,
) {
  const inside = (a: DiagramNode, b: DiagramNode) =>
    a.position.x >= b.position.x &&
    a.position.y >= b.position.y &&
    a.position.x + a.size.width <= b.position.x + b.size.width &&
    a.position.y + a.size.height <= b.position.y + b.size.height;
  for (const group of document.nodes) {
    const element = elements.get(group.id);
    if (element?.$type !== "bpmn:Group") continue;
    const category =
      (element.categoryValueRef as BpmnModelElement | undefined) ??
      (adopt({
        $type: "bpmn:CategoryValue",
        id: `${element.id}_members`,
      }) as BpmnModelElement);
    if (!element.categoryValueRef)
      Object.defineProperty(element, "categoryValueRef", {
        value: category,
        enumerable: false,
        configurable: true,
      });
    for (const node of document.nodes) {
      const member = elements.get(node.id);
      if (!member || member === element || !inside(node, group)) continue;
      if (containerTypes.has(member.$type)) continue;
      const current = Object.getOwnPropertyDescriptor(
        member,
        "categoryValueRef",
      );
      if (current?.enumerable) continue;
      Object.defineProperty(member, "categoryValueRef", {
        value: [...((current?.value as BpmnModelElement[]) ?? []), category],
        enumerable: false,
        configurable: true,
      });
    }
  }
}

const routeKeys = [
  "sourceAnchor",
  "targetAnchor",
  "waypoints",
  "labelPosition",
] as const;

/** Copies the laid-out geometry onto the original nodes and links, by identity. */
function applyGeometry(
  document: DiagramDocument,
  laidOut: DiagramDocument,
  elements: ReadonlyMap<string, BpmnModelElement>,
  vertical: boolean,
): DiagramDocument {
  const next = structuredClone(document);
  const nodes = new Map(laidOut.nodes.map((n) => [n.id, n]));
  const edges = new Map(laidOut.edges.map((e) => [e.id, e]));
  const moved = (id: string) => nodes.has(elements.get(id)?.id ?? "");
  for (const node of next.nodes) {
    const placed = nodes.get(elements.get(node.id)?.id ?? "");
    if (!placed) continue;
    node.position = { ...placed.position };
    node.size = { ...placed.size };
    if (placed.labelOffset) node.labelOffset = { ...placed.labelOffset };
    else delete node.labelOffset;
    if ("bpmn:isHorizontal" in placed.properties || vertical)
      node.properties = {
        ...node.properties,
        ...("bpmn:isHorizontal" in placed.properties
          ? { "bpmn:isHorizontal": placed.properties["bpmn:isHorizontal"]! }
          : {}),
      };
    else if ("bpmn:isHorizontal" in node.properties) {
      const { ["bpmn:isHorizontal"]: _removed, ...rest } = node.properties;
      node.properties = rest;
    }
  }
  for (const edge of next.edges) {
    const routed = edges.get(elements.get(edge.id)?.id ?? "");
    if (!routed) {
      // BPMN cannot express this link: its old route no longer fits the
      // shapes that moved, so the editor draws it again from side to side.
      if (moved(edge.sourceNodeId) || moved(edge.targetNodeId))
        for (const key of routeKeys) delete edge[key];
      continue;
    }
    for (const key of routeKeys) {
      if (routed[key] !== undefined)
        (edge as Record<string, unknown>)[key] = structuredClone(routed[key]);
      else delete edge[key];
    }
    if (routed.style?.routing)
      edge.style = { ...edge.style, routing: routed.style.routing };
    else if (edge.style?.routing) {
      const { routing: _routing, ...style } = edge.style;
      edge.style = style;
    }
  }
  if (vertical) clearAnnotations(next);
  fillPools(next);
  rehomeData(next);
  return next;
}

/**
 * In a vertical layout a text keeps its reading width inside a slot made for
 * its turned size, and can cover a neighbour: it moves to the nearest free
 * place, sideways first.
 */
function clearAnnotations(document: DiagramDocument) {
  const ignored = new Set(["bpmn:pool", "bpmn:lane", "bpmn:group"]);
  const byId = new Map(document.nodes.map((n) => [n.id, n]));
  const holds = (outer: DiagramNode, inner: DiagramNode) => {
    for (let p = inner.parentId; p; p = byId.get(p)?.parentId)
      if (p === outer.id) return true;
    return false;
  };
  const meets = (a: DiagramNode, b: DiagramNode, dx: number, dy: number) =>
    a.position.x + dx < b.position.x + b.size.width &&
    b.position.x < a.position.x + dx + a.size.width &&
    a.position.y + dy < b.position.y + b.size.height &&
    b.position.y < a.position.y + dy + a.size.height;
  // Nearest first, sideways before up or down.
  const moves: [number, number][] = [];
  for (let dx = -400; dx <= 400; dx += 20)
    for (let dy = -400; dy <= 400; dy += 20) moves.push([dx, dy]);
  moves.sort(
    ([ax, ay], [bx, by]) =>
      Math.abs(ax) + 2 * Math.abs(ay) - (Math.abs(bx) + 2 * Math.abs(by)),
  );
  for (const note of document.nodes) {
    if (note.shapeId !== "bpmn:annotation") continue;
    const others = document.nodes.filter(
      (n) =>
        n !== note &&
        !ignored.has(n.shapeId) &&
        !holds(n, note) &&
        !holds(note, n),
    );
    const parent = note.parentId ? byId.get(note.parentId) : undefined;
    const fits = (dx: number, dy: number) =>
      !parent ||
      (note.position.x + dx >= parent.position.x &&
        note.position.y + dy >= parent.position.y &&
        note.position.x + dx + note.size.width <=
          parent.position.x + parent.size.width &&
        note.position.y + dy + note.size.height <=
          parent.position.y + parent.size.height);
    const free = moves.find(
      ([dx, dy]) =>
        fits(dx, dy) && !others.some((other) => meets(note, other, dx, dy)),
    );
    if (free && (free[0] || free[1]))
      note.position = {
        x: note.position.x + free[0],
        y: note.position.y + free[1],
      };
  }
}

/**
 * The engine may leave a band at either end of a pool that no lane covers,
 * where a data store can land: the first and last lanes grow to the pool's edges.
 */
function fillPools(document: DiagramDocument) {
  for (const pool of document.nodes) {
    if (pool.shapeId !== "bpmn:pool") continue;
    const lanes = document.nodes.filter(
      (n) => n.parentId === pool.id && n.shapeId === "bpmn:lane",
    );
    if (lanes.length === 0) continue;
    const stacked = lanes.every(
      (lane) => lane.position.x === lanes[0]!.position.x,
    );
    const axis = stacked ? "y" : "x";
    const extent = stacked ? "height" : "width";
    const first = lanes.reduce((a, b) =>
      b.position[axis] < a.position[axis] ? b : a,
    );
    const last = lanes.reduce((a, b) =>
      b.position[axis] > a.position[axis] ? b : a,
    );
    const start = pool.position[axis];
    const end = start + pool.size[extent];
    if (first.position[axis] > start) {
      first.size = {
        ...first.size,
        [extent]: first.size[extent] + first.position[axis] - start,
      };
      first.position = { ...first.position, [axis]: start };
    }
    if (last.position[axis] + last.size[extent] < end)
      last.size = { ...last.size, [extent]: end - last.position[axis] };
  }
}

/** Data moved into another lane of its pool belongs to that lane; data left outside its pool comes back into its lane. */
function rehomeData(document: DiagramDocument) {
  const byId = new Map(document.nodes.map((n) => [n.id, n]));
  const lanes = document.nodes.filter((n) => n.shapeId === "bpmn:lane");
  const poolOf = (node: DiagramNode): string | undefined => {
    let current: DiagramNode | undefined = node;
    while (current?.parentId) {
      const parent = byId.get(current.parentId);
      if (parent?.shapeId === "bpmn:pool") return parent.id;
      current = parent;
    }
    return undefined;
  };
  for (const node of document.nodes) {
    if (!dataShapes.has(node.shapeId)) continue;
    const parent = node.parentId ? byId.get(node.parentId) : undefined;
    if (parent?.shapeId !== "bpmn:lane") continue;
    const x = node.position.x + node.size.width / 2;
    const y = node.position.y + node.size.height / 2;
    const contains = (lane: DiagramNode) =>
      x >= lane.position.x &&
      x <= lane.position.x + lane.size.width &&
      y >= lane.position.y &&
      y <= lane.position.y + lane.size.height;
    if (contains(parent)) continue;
    const pool = poolOf(node);
    // The innermost lane of the same pool that holds the shape's centre.
    const target = lanes
      .filter((lane) => contains(lane) && poolOf(lane) === pool)
      .sort(
        (a, b) => a.size.width * a.size.height - b.size.width * b.size.height,
      )[0];
    if (target) {
      node.parentId = target.id;
      continue;
    }
    // Left outside its pool: brought back to the nearest edge of its lane.
    const margin = 10;
    node.position = {
      x: Math.min(
        Math.max(node.position.x, parent.position.x + margin),
        parent.position.x + parent.size.width - node.size.width - margin,
      ),
      y: Math.min(
        Math.max(node.position.y, parent.position.y + margin),
        parent.position.y + parent.size.height - node.size.height - margin,
      ),
    };
  }
}
const dataShapes = new Set(["bpmn:data-object", "bpmn:data-store"]);
