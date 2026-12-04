import test from "node:test";
import assert from "node:assert/strict";
import {
  addNode,
  addPartition,
  partitions,
  removePartition,
  movePartition,
  reorderPartition,
  resizePartition,
  resizeContainer,
  renameNode,
  createDocument,
  createRegistryFromLibraries,
  connectNodes,
  moveNode,
  exportDocument,
  importDocument,
} from "../packages/core/dist/index.js";
import { bundledLibraries } from "../packages/libraries/dist/index.js";
import { bpmnCodec } from "../packages/bpmn/dist/index.js";
const registry = createRegistryFromLibraries(bundledLibraries);
function fixture() {
  let doc = addNode(
    createDocument(),
    registry,
    "bpmn:pool",
    { x: 0, y: 0 },
    "Pool",
  );
  const pool = doc.nodes[0].id;
  doc = addNode(doc, registry, "bpmn:task", { x: 104, y: 40 }, "A");
  const a = doc.nodes.at(-1).id;
  doc = addPartition(doc, registry, pool);
  const first = doc.nodes.at(-1).id;
  doc = addPartition(doc, registry, pool);
  const second = doc.nodes.at(-1).id;
  doc = addNode(doc, registry, "bpmn:task", { x: 148, y: 350 }, "B");
  const b = doc.nodes.at(-1).id;
  doc = connectNodes(doc, a, b);
  return { doc, pool, first, second, a, b };
}
test("pool-owned lanes stack and take ownership of existing activities, without header overlap", () => {
  const { doc, pool, first, second, a, b } = fixture();
  const lanes = partitions(doc, registry, pool);
  assert.equal(lanes[0].position.x, 96);
  assert.equal(lanes[1].position.y, lanes[0].size.height);
  assert.equal(doc.nodes.find((n) => n.id === a).parentId, first);
  assert.equal(doc.nodes.find((n) => n.id === b).parentId, second);
  assert.ok(doc.nodes.find((n) => n.id === a).position.x >= 128);
  assert.deepEqual(
    importDocument(exportDocument(doc, registry), registry),
    doc,
  );
});
test("removing either lane preserves every activity, edge and host ID; final lane returns contents to pool", () => {
  for (const which of ["first", "second"]) {
    const f = fixture();
    let doc = removePartition(f.doc, registry, f[which]);
    const remaining = partitions(doc, registry, f.pool)[0];
    for (const id of [f.a, f.b]) {
      assert.equal(doc.nodes.find((n) => n.id === id).parentId, remaining.id);
      assert.deepEqual(
        doc.nodes.find((n) => n.id === id).position,
        f.doc.nodes.find((n) => n.id === id).position,
      );
    }
    assert.deepEqual(doc.edges, f.doc.edges);
    doc = removePartition(doc, registry, remaining.id);
    assert.equal(partitions(doc, registry, f.pool).length, 0);
    for (const id of [f.a, f.b])
      assert.equal(doc.nodes.find((n) => n.id === id).parentId, f.pool);
    assert.deepEqual(doc.edges, f.doc.edges);
  }
});
test("separator distributes height with next lane, protects contents, and last separator resizes pool", () => {
  const { doc, pool, first, second, b } = fixture();
  let next = resizePartition(doc, registry, first, 340);
  assert.equal(next.nodes.find((n) => n.id === pool).size.height, 460);
  assert.equal(next.nodes.find((n) => n.id === second).position.y, 340);
  assert.equal(next.nodes.find((n) => n.id === b).position.y, 370);
  next = resizePartition(next, registry, first, 10000);
  const lane = next.nodes.find((n) => n.id === second),
    child = next.nodes.find((n) => n.id === b);
  assert.ok(
    child.position.y + child.size.height <= lane.position.y + lane.size.height,
  );
  next = resizePartition(next, registry, second, 200);
  assert.equal(
    next.nodes.find((n) => n.id === pool).size.height,
    partitions(next, registry, pool).reduce((sum, n) => sum + n.size.height, 0),
  );
  const smaller = resizeContainer(next, registry, pool, {
    width: 240,
    height: 120,
  });
  for (const n of smaller.nodes.filter((n) => [first, second].includes(n.id)))
    assert.equal(
      n.size.width,
      smaller.nodes.find((n) => n.id === pool).size.width - 96,
    );
});
test("lane management preserves native IDs through rename, pool move and JSON; BPMN exports the resulting membership", async () => {
  const f = fixture();
  let doc = renameNode(f.doc, f.first, "Équipe");
  doc = moveNode(doc, f.pool, { x: 100, y: 100 });
  doc = removePartition(doc, registry, f.second);
  const restored = importDocument(exportDocument(doc, registry), registry);
  assert.deepEqual(
    restored.nodes.map((n) => n.id),
    doc.nodes.map((n) => n.id),
  );
  const encoded = await bpmnCodec.encode(restored, registry);
  const decoded = (await bpmnCodec.decode(encoded.value, registry)).value;
  const lane = decoded.nodes.find((n) => n.label === "Équipe");
  for (const label of ["A", "B"])
    assert.equal(
      decoded.nodes.find((n) => n.label === label).parentId,
      lane.id,
    );
});

test("host extension references remain explicit and stable after rename and lane removal", async () => {
  const { elementContext } = await import(
    "../packages/react/dist/host-extension.js"
  );
  const f = fixture();
  const before = elementContext(
    f.doc,
    f.doc.nodes.find((n) => n.id === f.a),
    registry,
  );
  const doc = removePartition(
    renameNode(f.doc, f.a, "Renommé"),
    registry,
    f.first,
  );
  const after = elementContext(
    doc,
    doc.nodes.find((n) => n.id === f.a),
    registry,
  );
  assert.deepEqual(after.reference, before.reference);
  assert.deepEqual(after.reference, {
    documentId: f.doc.id,
    elementId: f.a,
    kind: "node",
  });
  assert.equal(after.parentId, f.second);
  assert.equal(after.semanticType, "bpmn:Task");
  assert.equal(
    elementContext(doc, doc.edges[0], registry).reference.kind,
    "edge",
  );
});

test("reordering lanes swaps their visible places while preserving membership, IDs and BPMN references", async () => {
  const f = fixture();
  const original = partitions(f.doc, registry, f.pool).map((n) => n.id);
  const swapped = movePartition(f.doc, registry, f.first, "down");
  assert.deepEqual(
    partitions(swapped, registry, f.pool).map((n) => n.id),
    original.toReversed(),
  );
  assert.equal(swapped.nodes.find((n) => n.id === f.a).parentId, f.first);
  assert.equal(swapped.nodes.find((n) => n.id === f.b).parentId, f.second);
  assert.deepEqual(swapped.edges, f.doc.edges);
  const same = movePartition(swapped, registry, f.first, "down");
  assert.strictEqual(same, swapped);
  const restored = movePartition(swapped, registry, f.first, "up");
  assert.deepEqual(
    partitions(restored, registry, f.pool).map((n) => n.id),
    original,
  );
  assert.deepEqual(
    restored.nodes.find((n) => n.id === f.a).position,
    f.doc.nodes.find((n) => n.id === f.a).position,
  );
  const xml = (await bpmnCodec.encode(swapped, registry)).value;
  const imported = (await bpmnCodec.decode(xml, registry)).value;
  assert.equal(
    imported.nodes.find((n) => n.label === "A").parentId,
    imported.nodes.find((n) => n.label === "Lane 1").id,
  );
});

test("dropping a lane before or after any sibling preserves lane contents", () => {
  const f = fixture();
  const withThird = addPartition(f.doc, registry, f.pool);
  const third = partitions(withThird, registry, f.pool)[2].id;
  const reordered = reorderPartition(
    withThird,
    registry,
    third,
    f.first,
    "before",
  );
  assert.deepEqual(
    partitions(reordered, registry, f.pool).map((lane) => lane.id),
    [third, f.first, f.second],
  );
  assert.equal(
    reordered.nodes.find((node) => node.id === f.a).parentId,
    f.first,
  );
  assert.equal(
    reordered.nodes.find((node) => node.id === f.b).parentId,
    f.second,
  );
  assert.deepEqual(reordered.edges, withThird.edges);
  const last = reorderPartition(reordered, registry, third, f.second, "after");
  assert.deepEqual(
    partitions(last, registry, f.pool).map((lane) => lane.id),
    [f.first, f.second, third],
  );
  assert.deepEqual(
    importDocument(exportDocument(last, registry), registry),
    last,
  );
  assert.strictEqual(
    reorderPartition(last, registry, third, third, "before"),
    last,
  );
});
