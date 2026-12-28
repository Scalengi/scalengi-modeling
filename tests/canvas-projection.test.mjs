import assert from "node:assert/strict";
import { test } from "node:test";
import {
  addNode,
  addPartition,
  connectElements,
  createDocument,
  createRegistryFromLibraries,
} from "../packages/core/dist/index.js";
import { bundledLibraries } from "../packages/libraries/dist/index.js";
import { createModelingTranslator } from "../packages/react/dist/i18n.js";
import {
  BACKDROP_Z,
  canCullLinks,
  liftSelectedContainers,
  minimapNodeColor,
  minimapNodeStrokeColor,
  mergeProjection,
  nodeDepths,
  partitionsOf,
  projectEdges,
  projectNodes,
  withPreviewGeometry,
} from "../packages/react/dist/canvas-projection.js";
import { CanvasGesture } from "../packages/react/dist/canvas-gesture.js";
import {
  CanvasSelection,
  applyCanvasNodeChanges,
} from "../packages/react/dist/node-changes.js";
import { createRelationMarkers } from "../packages/react/dist/relation-markers.js";
import { QuickAddHoverStore } from "../packages/react/dist/hover-zones.js";

// The canvas projection is plain data: these checks run without a browser.
const registry = createRegistryFromLibraries(bundledLibraries);
const t = createModelingTranslator("en");
function pool() {
  let doc = addNode(createDocument("Projection"), registry, "bpmn:pool", {
    x: 30,
    y: 50,
  });
  const poolId = doc.nodes[0].id;
  doc = addPartition(doc, registry, poolId);
  doc = addPartition(doc, registry, poolId);
  doc = addNode(doc, registry, "bpmn:task", { x: 200, y: 120 }, "A");
  const a = doc.nodes.at(-1).id;
  doc = addNode(doc, registry, "bpmn:task", { x: 420, y: 120 }, "B");
  const b = doc.nodes.at(-1).id;
  doc = connectElements(doc, { sourceNodeId: a, targetNodeId: b });
  return { doc, poolId, a, b };
}
const lanes = {
  onAddPartition() {},
  onPreviewPartition() {},
  onCancelPartition() {},
  onResizePartition() {},
};
function project(doc, overrides = {}) {
  const nodesById = new Map(doc.nodes.map((n) => [n.id, n]));
  const { partitionIds, lastPartitionIds } = partitionsOf(
    doc,
    registry,
    nodesById,
  );
  return projectNodes({
    document: doc,
    registry,
    nodesById,
    depths: nodeDepths(doc.nodes, nodesById),
    partitionIds,
    lastPartitionIds,
    mode: "select",
    editable: () => true,
    t,
    quickAdd: true,
    shapes: [],
    onAddAdjacent() {},
    onStartLink() {},
    onRename() {},
    lanes,
    ...overrides,
  });
}

test("containers come before their contents, with positions relative to the parent", () => {
  const { doc, poolId, a } = pool();
  const cards = project(doc);
  const index = new Map(cards.map((card, i) => [card.id, i]));
  const task = doc.nodes.find((n) => n.id === a);
  const parent = doc.nodes.find((n) => n.id === task.parentId);
  assert.ok(index.get(poolId) < index.get(parent.id));
  assert.ok(index.get(parent.id) < index.get(a));
  const card = cards.find((c) => c.id === a);
  assert.deepEqual(card.position, {
    x: task.position.x - parent.position.x,
    y: task.position.y - parent.position.y,
  });
  assert.equal(card.ariaLabel, "A");
  assert.equal(card.data.lanes, undefined);
  assert.equal(card.data.onResizePartition, lanes.onResizePartition);
});

test("the minimap tints containers and keeps the shapes they hold visible", () => {
  let { doc, poolId, a } = pool();
  doc = addNode(doc, registry, "bpmn:group", { x: 600, y: 400 });
  const groupId = doc.nodes.at(-1).id;
  doc = {
    ...doc,
    nodes: doc.nodes.map((n) =>
      n.id === poolId ? { ...n, style: { ...n.style, stroke: "#0055aa" } } : n,
    ),
  };
  const cards = new Map(project(doc).map((card) => [card.id, card]));
  const lane = doc.nodes.find((n) => n.parentId === poolId).id;
  for (const id of [poolId, lane, groupId]) {
    const fill = minimapNodeColor(cards.get(id));
    const stroke = minimapNodeStrokeColor(cards.get(id));
    // A solid fill would hide every shape inside the container.
    assert.match(fill, /^color-mix\(in srgb, .+ 8%, transparent\)$/, id);
    assert.notEqual(stroke, "transparent", id);
    assert.ok(fill.includes(stroke), id);
  }
  // The user's color still shows on the container.
  assert.equal(minimapNodeStrokeColor(cards.get(poolId)), "#0055aa");
  // Other shapes keep a solid fill and no outline, as before.
  const task = cards.get(a);
  assert.doesNotMatch(minimapNodeColor(task), /transparent/);
  assert.equal(minimapNodeStrokeColor(task), "transparent");
});

test("lanes are fixed in the pool, behind the shapes, and the last one closes it", () => {
  const { doc, poolId } = pool();
  const cards = project(doc);
  const laneCards = cards.filter((c) => c.data.partition);
  assert.equal(laneCards.length, 2);
  for (const lane of laneCards) {
    assert.equal(lane.draggable, false);
    assert.equal(lane.deletable, false);
    assert.deepEqual(lane.handles, []);
    assert.equal(lane.zIndex, BACKDROP_Z);
  }
  assert.equal(laneCards.filter((c) => c.data.partitionLast).length, 1);
  assert.equal(cards.find((c) => c.id === poolId).zIndex, BACKDROP_Z);
  assert.ok(
    cards.filter((c) => !c.data.shape.container).every((c) => c.zIndex === 3),
  );
});

test("a pool knows when lanes cover it, and an empty pool does not", () => {
  const { doc, poolId } = pool();
  const covered = project(doc).filter((c) => c.data.partitioned);
  assert.deepEqual(
    covered.map((c) => c.id),
    [poolId],
  );
  const empty = addNode(createDocument("Vide"), registry, "bpmn:pool", {
    x: 0,
    y: 0,
  });
  assert.equal(project(empty)[0].data.partitioned, false);
});

test("locked shapes and read-only modes project as not editable", () => {
  const { doc, a } = pool();
  const cards = project(doc, { editable: (id) => id !== a });
  const locked = cards.find((c) => c.id === a);
  assert.equal(locked.draggable, false);
  assert.equal(locked.deletable, false);
  assert.equal(locked.data.editable, false);
  const panning = project(doc, { mode: "pan" });
  assert.ok(panning.every((c) => !c.draggable));
});

test("links carry their label, markers and the shortest sides", () => {
  const { doc } = pool();
  const nodesById = new Map(doc.nodes.map((n) => [n.id, n]));
  const [edge] = projectEdges({
    document: doc,
    registry,
    relationMarkers: createRelationMarkers(doc, registry, "m", nodesById),
    nodesById,
    t,
  });
  assert.equal(edge.ariaLabel, "Link from A to B");
  assert.equal(edge.sourceHandle, "right");
  assert.equal(edge.targetHandle, "left");
  assert.equal(edge.type, "link");
  assert.equal(canCullLinks(doc.edges, nodesById), true);
});

test("a selected container goes behind its contents", () => {
  const { doc, poolId } = pool();
  const cards = project(doc).map((c) =>
    c.id === poolId ? { ...c, selected: true } : c,
  );
  const lifted = liftSelectedContainers(cards);
  assert.ok(lifted.find((c) => c.id === poolId).zIndex < BACKDROP_Z);
});

test("a gesture keeps its preview when the document is projected again", () => {
  const { doc, a } = pool();
  const cards = project(doc);
  const moved = {
    ...doc,
    nodes: doc.nodes.map((n) =>
      n.id === a
        ? { ...n, position: { x: n.position.x + 40, y: n.position.y } }
        : n,
    ),
  };
  const preview = withPreviewGeometry(cards, moved, new Set([a]));
  const before = cards.find((c) => c.id === a).position;
  assert.equal(preview.find((c) => c.id === a).position.x, before.x + 40);
  // Held shape: keeps the preview; others follow the new projection.
  const merged = mergeProjection(preview, project(doc), new Set([a]));
  assert.equal(merged.find((c) => c.id === a).position.x, before.x + 40);
  const released = mergeProjection(preview, project(doc), new Set());
  assert.equal(released.find((c) => c.id === a).position.x, before.x);
});

test("a gesture starts once, ends with a commit and can be dropped", () => {
  const { doc, a } = pool();
  const gesture = new CanvasGesture();
  gesture.begin(doc);
  const id = gesture.id;
  gesture.begin({ ...doc, title: "Later" }, "resize");
  assert.equal(gesture.base, doc);
  assert.equal(gesture.id, id);
  assert.equal(gesture.kind, "resize");
  gesture.draft(a, { position: { x: 1, y: 2 } });
  gesture.draft(a, { size: { width: 100, height: 60 } });
  assert.deepEqual(gesture.geometry(doc), [
    { id: a, position: { x: 1, y: 2 }, size: { width: 100, height: 60 } },
  ]);
  gesture.active.add(a);
  gesture.cancel();
  assert.equal(gesture.base, null);
  assert.equal(gesture.kind, "move");
  assert.equal(gesture.active.size, 0);
  assert.equal(gesture.drafts.size, 0);
});

function nodeChanges(doc, onChange) {
  const nodesById = new Map(doc.nodes.map((n) => [n.id, n]));
  const events = [];
  const ctx = {
    document: doc,
    registry,
    nodesById,
    attachedByHost: new Map(),
    editable: () => true,
    mode: "select",
    alignmentGuides: false,
    zoom: 1,
    gesture: new CanvasGesture(),
    selection: new CanvasSelection(),
    quickHover: new QuickAddHoverStore(),
    setNodes() {},
    setGuides() {},
    onChange,
    restore: () => events.push("restore"),
    emit: (phase) => events.push(phase),
    setNotice() {},
  };
  return { ctx, events };
}

test("a drag changes the document once, when it ends", () => {
  const { doc, b } = pool();
  const changes = [];
  const { ctx, events } = nodeChanges(doc, (next, basis) => {
    changes.push({ next, basis });
  });
  const card = project(doc).find((c) => c.id === b);
  const at = (dx, dragging) => [
    {
      type: "position",
      id: b,
      position: { x: card.position.x + dx, y: card.position.y },
      dragging,
    },
  ];
  applyCanvasNodeChanges(at(10, true), ctx);
  applyCanvasNodeChanges(at(30, true), ctx);
  assert.equal(changes.length, 0);
  applyCanvasNodeChanges(at(30, false), ctx);
  assert.equal(changes.length, 1);
  assert.equal(changes[0].basis, doc);
  const before = doc.nodes.find((n) => n.id === b).position.x;
  assert.equal(
    changes[0].next.nodes.find((n) => n.id === b).position.x,
    before + 30,
  );
  assert.ok(events.includes("commit"));
  assert.equal(ctx.gesture.base, null);
});

test("a refused drag puts the cards back and announces a cancel", () => {
  const { doc, b } = pool();
  const { ctx, events } = nodeChanges(doc, () => false);
  const card = project(doc).find((c) => c.id === b);
  const change = (dragging) => [
    {
      type: "position",
      id: b,
      position: { x: card.position.x + 20, y: card.position.y },
      dragging,
    },
  ];
  applyCanvasNodeChanges(change(true), ctx);
  applyCanvasNodeChanges(change(false), ctx);
  assert.ok(events.includes("restore"));
  assert.ok(events.includes("cancel"));
  assert.ok(!events.includes("commit"));
});
