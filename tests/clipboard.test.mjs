import test from "node:test";
import assert from "node:assert/strict";
import {
  MAX_DOCUMENT_BYTES,
  addNode,
  addPartition,
  attachNode,
  connectNodes,
  copyElements,
  createDocument,
  createRegistryFromLibraries,
  exportFragment,
  fragmentText,
  importFragment,
  partitions,
  pasteFragment,
  setPoolOrientation,
  validateDocument,
} from "../packages/core/dist/index.js";
import { bundledLibraries } from "../packages/libraries/dist/index.js";
const registry = createRegistryFromLibraries(bundledLibraries);

const add = (doc, shape, x, y, label) =>
  addNode(doc, registry, shape, { x, y }, label);
const byLabel = (doc, label) => doc.nodes.find((n) => n.label === label);
const code = (expected) => (error) => error.code === expected;

/** A, B and C linked in a row, with a bend point between A and B. */
function row() {
  let doc = createDocument("Source");
  doc = add(doc, "bpmn:task", 0, 0, "A");
  doc = add(doc, "bpmn:task", 300, 0, "B");
  doc = add(doc, "bpmn:task", 600, 0, "C");
  const [a, b, c] = doc.nodes;
  doc = connectNodes(doc, a.id, b.id);
  doc = connectNodes(doc, b.id, c.id);
  doc.edges[0].waypoints = [{ x: 200, y: 150 }];
  doc.edges[0].label = "oui";
  a.style = { fill: "#ffeecc" };
  a.properties = { note: "gardée" };
  return doc;
}
/** A pool with one lane that holds a task. */
function pool(title = "Pool") {
  let doc = add(createDocument(title), "bpmn:pool", 0, 0, title);
  doc = addPartition(doc, registry, doc.nodes[0].id);
  const lane = doc.nodes[1];
  return add(
    doc,
    "bpmn:task",
    lane.position.x + 60,
    lane.position.y + 20,
    "Dedans",
  );
}

test("a copy keeps inner links, texts, properties and styles, and drops other links", () => {
  const doc = row();
  const [a, b] = doc.nodes;
  const fragment = copyElements(doc, [a.id, b.id]);
  assert.equal(fragment.nodes.length, 2);
  assert.deepEqual(
    fragment.edges.map((e) => e.label),
    ["oui"],
  );
  const { document: next, elementIds } = pasteFragment(doc, registry, fragment);
  assert.equal(next.nodes.length, 5);
  assert.equal(next.edges.length, 3);
  const [copyA, copyB] = next.nodes.slice(3);
  assert.deepEqual(elementIds, [copyA.id, copyB.id]);
  assert.notEqual(copyA.id, a.id);
  assert.equal(copyA.label, "A");
  assert.deepEqual(copyA.style, a.style);
  assert.deepEqual(copyA.properties, a.properties);
  assert.deepEqual(copyA.position, { x: 24, y: 24 });
  const link = next.edges[2];
  assert.equal(link.sourceNodeId, copyA.id);
  assert.equal(link.targetNodeId, copyB.id);
  assert.deepEqual(link.waypoints, [{ x: 224, y: 174 }]);
  // The originals are untouched, the copies independent.
  assert.deepEqual(next.nodes.slice(0, 3), doc.nodes);
  copyA.properties.note = "changée";
  assert.equal(a.properties.note, "gardée");
});

test("nothing is copied without a shape, a link alone included", () => {
  const doc = row();
  assert.equal(copyElements(doc, []), null);
  assert.equal(copyElements(doc, [doc.edges[0].id, "absent"]), null);
});

test("a paste at a point is centred on it, in another diagram too", () => {
  const doc = row();
  const fragment = copyElements(doc, [doc.nodes[0].id]);
  const { document: next } = pasteFragment(
    createDocument("Autre"),
    registry,
    fragment,
    { at: { x: 1000, y: 500 } },
  );
  const [node] = next.nodes;
  assert.equal(node.position.x + node.size.width / 2, 1000);
  assert.equal(node.position.y + node.size.height / 2, 500);
});

test("a container takes its contents along", () => {
  const doc = pool();
  const fragment = copyElements(doc, [doc.nodes[0].id]);
  assert.equal(fragment.nodes.length, 3);
  const { document: next, elementIds } = pasteFragment(
    doc,
    registry,
    fragment,
    { at: { x: 400, y: 2000 } },
  );
  const [copyPool, copyLane, copyTask] = next.nodes.slice(3);
  assert.deepEqual(elementIds, [copyPool.id]);
  assert.equal(copyLane.parentId, copyPool.id);
  assert.equal(copyTask.parentId, copyLane.id);
});

test("shapes pasted over a lane join it and stay inside", () => {
  const doc = pool();
  const lane = doc.nodes[1];
  const source = row();
  const copied = copyElements(source, [source.nodes[0].id]);
  const { document: next } = pasteFragment(doc, registry, copied, {
    // Near the corner: the shape is brought back inside.
    at: {
      x: lane.position.x + lane.size.width - 5,
      y: lane.position.y + lane.size.height - 5,
    },
  });
  const node = byLabel(next, "A");
  assert.equal(node.parentId, lane.id);
  assert.ok(
    node.position.x + node.size.width <= lane.position.x + lane.size.width,
  );
  assert.ok(
    node.position.y + node.size.height <= lane.position.y + lane.size.height,
  );
});

test("a shape copied out of its lane stands alone on the canvas", () => {
  const doc = pool();
  const fragment = copyElements(doc, [byLabel(doc, "Dedans").id]);
  assert.equal(fragment.nodes[0].parentId, undefined);
  const { document: next } = pasteFragment(doc, registry, fragment, {
    at: { x: 5000, y: 5000 },
  });
  assert.equal(next.nodes.at(-1).parentId, undefined);
});

for (const orientation of ["horizontal", "vertical"])
  test(`a lane joins the ${orientation} pool under it as its last lane`, () => {
    let doc = pool();
    const { id } = doc.nodes[0];
    if (orientation === "vertical")
      doc = setPoolOrientation(doc, registry, id, "vertical");
    const before = partitions(doc, registry, id);
    const fragment = copyElements(doc, [before[0].id]);
    const { document: next, elementIds } = pasteFragment(
      doc,
      registry,
      fragment,
    );
    const lanes = partitions(next, registry, id);
    assert.equal(lanes.length, 2);
    assert.equal(lanes[0].id, before[0].id);
    assert.equal(lanes[1].id, elementIds[0]);
    const box = next.nodes.find((n) => n.id === id);
    const [side, length] =
      orientation === "vertical" ? ["x", "width"] : ["y", "height"];
    assert.equal(
      lanes[1].position[side],
      lanes[0].position[side] + lanes[0].size[length],
    );
    assert.equal(
      lanes[1].position[side] + lanes[1].size[length],
      box.position[side] + box.size[length],
    );
    const task = next.nodes.find((n) => n.parentId === lanes[1].id);
    assert.equal(task.label, "Dedans");
    assert.ok(task.position[side] >= lanes[1].position[side]);
  });

test("a lane pasted in a pool without lanes leaves its contents in a first lane", () => {
  const source = pool("Source");
  const fragment = copyElements(source, [source.nodes[1].id]);
  let doc = add(createDocument("Cible"), "bpmn:pool", 0, 0, "Cible");
  doc = add(doc, "bpmn:task", 120, 40, "Présente");
  const { document: next } = pasteFragment(doc, registry, fragment, {
    at: { x: 100, y: 60 },
  });
  const lanes = partitions(next, registry, doc.nodes[0].id);
  assert.equal(lanes.length, 2);
  assert.equal(byLabel(next, "Présente").parentId, lanes[0].id);
  assert.equal(byLabel(next, "Dedans").parentId, lanes[1].id);
});

test("a lane pasted outside every pool is refused", () => {
  const doc = pool();
  const fragment = copyElements(doc, [doc.nodes[1].id]);
  assert.throws(
    () => pasteFragment(doc, registry, fragment, { at: { x: 5000, y: 5000 } }),
    code("core.place-this-lane-entirely-inside-pool"),
  );
});

test("attached shapes follow their host, or stand alone without it", () => {
  let doc = add(createDocument("Bord"), "bpmn:task", 0, 0, "Hôte");
  const host = doc.nodes[0];
  const event = [...registry.values()].find(
    (s) => s.attachment && !s.attachment.required,
  );
  doc = add(
    doc,
    event.id,
    host.position.x + 40 - event.defaultSize.width / 2,
    host.size.height - event.defaultSize.height / 2,
    "Bord",
  );
  doc = attachNode(doc, registry, doc.nodes[1].id);
  const attached = doc.nodes[1];
  assert.equal(attached.attachedToId, host.id);

  const both = pasteFragment(doc, registry, copyElements(doc, [host.id]), {
    at: { x: 900, y: 900 },
  });
  assert.equal(both.document.nodes[3].attachedToId, both.document.nodes[2].id);
  assert.deepEqual(both.elementIds, [both.document.nodes[2].id]);

  const alone = pasteFragment(doc, registry, copyElements(doc, [attached.id]), {
    at: { x: 900, y: 900 },
  });
  assert.equal(alone.document.nodes[2].attachedToId, undefined);

  // Inside a lane, the attached shape shares its host's container.
  const target = pool();
  const lane = target.nodes[1];
  const inside = pasteFragment(target, registry, copyElements(doc, [host.id]), {
    at: {
      x: lane.position.x + lane.size.width / 2,
      y: lane.position.y + lane.size.height / 2,
    },
  }).document;
  assert.equal(byLabel(inside, "Hôte").parentId, lane.id);
  assert.equal(byLabel(inside, "Bord").parentId, lane.id);
});

test("the clipboard text keeps the whole fragment, its plain text the labels", () => {
  const doc = row();
  const fragment = copyElements(
    doc,
    doc.nodes.map((n) => n.id),
  );
  assert.deepEqual(
    importFragment(exportFragment(fragment), registry),
    fragment,
  );
  assert.equal(fragmentText(fragment), "A\nB\nC");
});

test("clipboard content is untrusted", () => {
  const doc = row();
  const good = copyElements(
    doc,
    doc.nodes.map((n) => n.id),
  );
  const read = (change) => {
    const value = structuredClone(good);
    change(value);
    return () => importFragment(JSON.stringify(value), registry);
  };
  for (const raw of ["", "bonjour", "null", "[]", "{}", JSON.stringify(doc)])
    assert.throws(
      () => importFragment(raw, registry),
      code("core.invalid-fragment"),
    );
  assert.throws(
    () => importFragment(" ".repeat(MAX_DOCUMENT_BYTES + 1), registry),
    code("core.file-too-large"),
  );
  assert.throws(
    read((f) => (f.version = 2)),
    code("core.invalid-fragment"),
  );
  assert.throws(
    read((f) => (f.script = "x")),
    code("core.unknown-field"),
  );
  assert.throws(
    read((f) => (f.nodes[0].shapeId = "inconnue:forme")),
    code("core.unknown-shape"),
  );
  assert.throws(
    read((f) => (f.nodes[0].position = { x: "0", y: 0 })),
    code("core.invalid-position"),
  );
  assert.throws(
    read((f) => (f.nodes[1].id = f.nodes[0].id)),
    code("core.duplicate-node"),
  );
  assert.throws(
    read((f) => (f.nodes[0].parentId = "ailleurs")),
    code("core.invalid-container"),
  );
  assert.throws(
    read((f) => (f.nodes[0].attachedToId = "ailleurs")),
    code("core.invalid-attachment"),
  );
  assert.throws(
    read((f) => (f.edges[0].targetNodeId = "ailleurs")),
    code("core.duplicate-or-orphaned-link"),
  );
  // Containers in a circle pass the reading and are refused by the paste.
  const twoPools = {
    ...good,
    edges: [],
    nodes: [0, 1].map((i) => ({
      ...pool().nodes[0],
      id: `p${i}`,
      parentId: `p${1 - i}`,
    })),
  };
  const circle = importFragment(JSON.stringify(twoPools), registry);
  assert.throws(
    () => pasteFragment(doc, registry, circle),
    code("core.invalid-container"),
  );
});

test("a paste beyond the maximum size is refused before any work", () => {
  const doc = row();
  const fragment = copyElements(doc, [doc.nodes[0].id]);
  const full = { ...doc, nodes: Array(10_000).fill(doc.nodes[0]) };
  assert.throws(
    () => pasteFragment(full, registry, fragment),
    code("core.diagram-would-exceed-maximum-size"),
  );
});

test("one shape of every library can be duplicated", () => {
  for (const shape of registry.values()) {
    if (shape.requiredParent?.length) continue;
    const doc = add(createDocument("Forme"), shape.id, 0, 0);
    const { document: next } = pasteFragment(
      doc,
      registry,
      copyElements(doc, [doc.nodes[0].id]),
      { at: { x: 3000, y: 3000 } },
    );
    assert.equal(next.nodes.length, 2, shape.id);
    assert.equal(next.nodes[1].shapeId, doc.nodes[0].shapeId);
    validateDocument(next, registry);
  }
});

test("a large selection is pasted quickly", () => {
  const doc = createDocument("Grand");
  const task = add(doc, "bpmn:task", 0, 0, "T").nodes[0];
  doc.nodes = Array.from({ length: 4000 }, (_, i) => ({
    ...task,
    id: `n${i}`,
    position: { x: (i % 80) * 200, y: Math.floor(i / 80) * 150 },
  }));
  const fragment = copyElements(
    doc,
    doc.nodes.map((n) => n.id),
  );
  const started = performance.now();
  const { document: next } = pasteFragment(doc, registry, fragment);
  assert.equal(next.nodes.length, 8000);
  assert.ok(performance.now() - started < 3000);
});
