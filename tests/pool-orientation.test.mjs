import test from "node:test";
import assert from "node:assert/strict";
import {
  addNode,
  addPartition,
  connectNodes,
  createDocument,
  createRegistryFromLibraries,
  partitions,
  setPoolOrientation,
  isVerticalContainer,
  validateDocument,
  createTransaction,
  invertTransaction,
  applyTransaction,
  exportDocument,
  importDocument,
} from "../packages/core/dist/index.js";
import { bundledLibraries } from "../packages/libraries/dist/index.js";
import { bpmnCodec } from "../packages/bpmn/dist/index.js";
const registry = createRegistryFromLibraries(bundledLibraries);
function fixture(lanes = true) {
  let doc = addNode(
    createDocument(),
    registry,
    "bpmn:pool",
    { x: 30, y: 50 },
    "Service",
  );
  const pool = doc.nodes[0].id;
  doc = addNode(doc, registry, "bpmn:task", { x: 170, y: 110 }, "A");
  const a = doc.nodes.at(-1).id;
  if (lanes) {
    doc = addPartition(doc, registry, pool);
    doc = addPartition(doc, registry, pool);
    doc = addNode(doc, registry, "bpmn:task", { x: 180, y: 430 }, "B");
    doc = connectNodes(doc, a, doc.nodes.at(-1).id);
  }
  return { doc, pool };
}
function inside(doc) {
  const byId = new Map(doc.nodes.map((n) => [n.id, n]));
  for (const n of doc.nodes) {
    if (!n.parentId) continue;
    const p = byId.get(n.parentId);
    assert.ok(n.position.x >= p.position.x, n.label + " left");
    assert.ok(n.position.y >= p.position.y, n.label + " top");
    assert.ok(
      n.position.x + n.size.width <= p.position.x + p.size.width + 0.001,
      n.label + " right",
    );
    assert.ok(
      n.position.y + n.size.height <= p.position.y + p.size.height + 0.001,
      n.label + " bottom",
    );
  }
}
test("orientation preserves sizes, IDs, membership and properties; lanes remain contiguous", () => {
  const { doc, pool } = fixture();
  let changed = setPoolOrientation(doc, registry, pool, "vertical");
  for (const orientation of ["vertical", "horizontal", "vertical"]) {
    changed = setPoolOrientation(changed, registry, pool, orientation);
    validateDocument(changed, registry);
    inside(changed);
    assert.equal(
      isVerticalContainer(changed, registry, changed.nodes[0]),
      orientation === "vertical",
    );
    const lanes = partitions(changed, registry, pool);
    const axis = orientation === "vertical" ? "x" : "y";
    const size = orientation === "vertical" ? "width" : "height";
    assert.equal(
      lanes[1].position[axis],
      lanes[0].position[axis] + lanes[0].size[size],
    );
    assert.deepEqual(
      changed.nodes.map((n) => n.id),
      doc.nodes.map((n) => n.id),
    );
    for (const n of doc.nodes) {
      const next = changed.nodes.find((m) => m.id === n.id);
      assert.equal(next.parentId, n.parentId);
      assert.equal(next.label, n.label);
      if (n.shapeId === "bpmn:task") assert.deepEqual(next.size, n.size);
      assert.deepEqual(
        next.properties,
        n.id === pool
          ? {
              ...n.properties,
              "bpmn:isHorizontal": orientation === "horizontal",
            }
          : n.properties,
      );
    }
    assert.deepEqual(
      changed.edges.map((e) => [
        e.id,
        e.sourceNodeId,
        e.targetNodeId,
        e.properties,
      ]),
      doc.edges.map((e) => [
        e.id,
        e.sourceNodeId,
        e.targetNodeId,
        e.properties,
      ]),
    );
  }
  assert.equal(
    setPoolOrientation(changed, registry, pool, "vertical"),
    changed,
  );
});
test("empty and occupied pools without lanes switch without changing their activities", () => {
  for (const occupied of [true, false]) {
    const f = fixture(false);
    const doc = occupied ? f.doc : { ...f.doc, nodes: [f.doc.nodes[0]] };
    const next = setPoolOrientation(doc, registry, f.pool, "vertical");
    validateDocument(next, registry);
    inside(next);
    assert.deepEqual(
      importDocument(exportDocument(next, registry), registry),
      next,
    );
  }
});
test("orientation is one reversible transaction and retains BPMN DI on export/import", async () => {
  const { doc, pool } = fixture();
  const next = setPoolOrientation(doc, registry, pool, "vertical");
  const tx = createTransaction(doc, next, {
    id: "orientation",
    baseRevision: 0,
  });
  assert.ok(tx);
  assert.deepEqual(
    applyTransaction({ document: doc, revision: 0 }, tx, registry).document,
    next,
  );
  const inverse = invertTransaction(tx, { id: "undo", baseRevision: 1 });
  assert.deepEqual(
    applyTransaction({ document: next, revision: 1 }, inverse, registry)
      .document,
    doc,
  );
  const encoded = await bpmnCodec.encode(next, registry);
  const restored = (await bpmnCodec.decode(encoded.value, registry)).value;
  const restoredPool = restored.nodes.find((n) => n.label === "Service");
  assert.equal(restoredPool.properties["bpmn:isHorizontal"], false);
  assert.equal(partitions(restored, registry, restoredPool.id).length, 2);
  for (const label of ["A", "B"]) {
    const n = restored.nodes.find((n) => n.label === label);
    assert.equal(
      restored.nodes.find((p) => p.id === n.parentId).label,
      next.nodes.find(
        (p) => p.id === next.nodes.find((n) => n.label === label).parentId,
      ).label,
    );
  }
});
test("orientation does not modify another pool or its links", () => {
  const { doc, pool } = fixture();
  const other = addNode(
    doc,
    registry,
    "bpmn:pool",
    { x: 1200, y: 50 },
    "Autre",
  );
  const second = other.nodes.at(-1);
  const next = setPoolOrientation(other, registry, pool, "vertical");
  assert.deepEqual(
    next.nodes.find((n) => n.id === second.id),
    second,
  );
  assert.throws(() =>
    setPoolOrientation(
      other,
      registry,
      other.nodes.find((n) => n.label === "A").id,
      "vertical",
    ),
  );
  assert.throws(() => setPoolOrientation(other, registry, pool, "diagonal"));
});

test("attached events follow their activity and orientation transactions include every moved element", async () => {
  const { transactionElementIds } = await import(
    "../packages/core/dist/index.js"
  );
  const f = fixture();
  const task = f.doc.nodes.find((n) => n.label === "A");
  const doc = addNode(
    f.doc,
    registry,
    "bpmn:boundary-timer",
    { x: task.position.x + task.size.width - 20, y: task.position.y + 16 },
    "Délai",
  );
  const event = doc.nodes.at(-1);
  assert.equal(event.attachedToId, task.id);
  const next = setPoolOrientation(doc, registry, f.pool, "vertical");
  validateDocument(next, registry);
  const target = next.nodes.find((n) => n.id === task.id),
    boundary = next.nodes.find((n) => n.id === event.id);
  assert.equal(boundary.attachedToId, task.id);
  assert.deepEqual(boundary.size, event.size);
  assert.equal(
    boundary.position.x - target.position.x,
    event.position.x - task.position.x,
  );
  assert.equal(
    boundary.position.y - target.position.y,
    event.position.y - task.position.y,
  );
  const tx = createTransaction(doc, next, {
    id: "boundary-orientation",
    baseRevision: 0,
  });
  const affected = transactionElementIds(tx);
  for (const id of [f.pool, task.id, event.id])
    assert.ok(affected.includes(id));
});
