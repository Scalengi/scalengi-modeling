import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  addNode,
  addPartition,
  attachNode,
  connectNodes,
  createDocument,
  createRegistryFromLibraries,
  validateDocument,
} from "../packages/core/dist/index.js";
import { bpmnCodec } from "../packages/bpmn/dist/index.js";
import {
  bpmnAutoLayout,
  canLayoutDiagram,
  layoutDiagram,
} from "../packages/layout/dist/index.js";
import { bundledLibraries } from "../packages/libraries/dist/index.js";

const registry = createRegistryFromLibraries(bundledLibraries);
/** Two pools, a lane, and a message flow between them. */
function collaboration() {
  let d = createDocument("Collaboration");
  d = addNode(d, registry, "bpmn:pool", { x: 0, y: 0 }, "Order");
  const poolA = d.nodes.at(-1).id;
  d = addPartition(d, registry, poolA);
  d = addNode(d, registry, "bpmn:user-task", { x: 148, y: 44 }, "Check");
  const taskA = d.nodes.at(-1).id;
  d = addNode(d, registry, "bpmn:task", { x: 330, y: 44 }, "Approve");
  const taskA2 = d.nodes.at(-1).id;
  d = addNode(d, registry, "bpmn:pool", { x: 0, y: 400 }, "Delivery");
  const poolB = d.nodes.at(-1).id;
  d = addNode(d, registry, "bpmn:service-task", { x: 96, y: 460 }, "Ship");
  const taskB = d.nodes.at(-1).id;
  d = connectNodes(d, taskA, taskA2);
  d = connectNodes(d, taskA2, taskB);
  return { d, poolA, poolB };
}

const unordered = readFileSync(
  new URL("./fixtures/layout-unordered.bpmn", import.meta.url),
  "utf8",
);
async function imported() {
  return (await bpmnCodec.decode(unordered, registry)).value;
}
const byLabel = (doc, label) => doc.nodes.find((n) => n.label === label);
const box = (n) => ({
  left: n.position.x,
  top: n.position.y,
  right: n.position.x + n.size.width,
  bottom: n.position.y + n.size.height,
});
const overlaps = (a, b) =>
  a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
function assertNoOverlap(doc) {
  const flowNodes = doc.nodes.filter(
    (n) => !["bpmn:pool", "bpmn:lane"].includes(n.shapeId),
  );
  for (const [i, a] of flowNodes.entries())
    for (const b of flowNodes.slice(i + 1))
      assert.ok(!overlaps(box(a), box(b)), `${a.label} overlaps ${b.label}`);
}
function assertInside(doc, child, parentId) {
  const parent = doc.nodes.find((n) => n.id === parentId);
  const c = box(child);
  const p = box(parent);
  assert.ok(
    c.left >= p.left && c.right <= p.right && c.top >= p.top,
    `${child.label} leaves ${parent.label}`,
  );
  assert.ok(c.bottom <= p.bottom, `${child.label} leaves ${parent.label}`);
}
const sequence = [
  "Request received",
  "Qualify the request",
  "Simple?",
  "Answer the customer",
  "Answer sent",
];

test("a pool with lanes is laid out left to right, ids and contents unchanged", async () => {
  const doc = await imported();
  assert.equal(canLayoutDiagram(doc, registry), true);
  const { document: laid } = await layoutDiagram(doc, registry, {
    direction: "horizontal",
  });
  validateDocument(laid, registry);
  assert.deepEqual(
    laid.nodes.map((n) => [n.id, n.shapeId, n.label, n.parentId]),
    doc.nodes.map((n) => [n.id, n.shapeId, n.label, n.parentId]),
  );
  assert.deepEqual(
    laid.edges.map((e) => [e.id, e.sourceNodeId, e.targetNodeId, e.label]),
    doc.edges.map((e) => [e.id, e.sourceNodeId, e.targetNodeId, e.label]),
  );
  const xs = sequence.map((label) => byLabel(laid, label).position.x);
  assert.deepEqual(
    xs,
    [...xs].sort((a, b) => a - b),
  );
  // The main path is drawn on one line.
  const middle = (n) => n.position.y + n.size.height / 2;
  for (const label of sequence)
    assert.equal(
      middle(byLabel(laid, label)),
      middle(byLabel(laid, sequence[0])),
    );
  assertNoOverlap(laid);
  for (const node of laid.nodes.filter((n) => n.parentId))
    assertInside(laid, node, node.parentId);
});

test("vertical layout turns the pool and reads from top to bottom", async () => {
  const doc = await imported();
  const { document: laid } = await layoutDiagram(doc, registry, {
    direction: "vertical",
  });
  validateDocument(laid, registry);
  const pool = laid.nodes.find((n) => n.shapeId === "bpmn:pool");
  assert.equal(pool.properties["bpmn:isHorizontal"], false);
  assert.ok(pool.size.height > pool.size.width);
  const ys = sequence.map((label) => byLabel(laid, label).position.y);
  assert.deepEqual(
    ys,
    [...ys].sort((a, b) => a - b),
  );
  assertNoOverlap(laid);
  for (const node of laid.nodes.filter((n) => n.parentId))
    assertInside(laid, node, node.parentId);
  // Back to horizontal: the pool turns again.
  const { document: again } = await layoutDiagram(laid, registry, {
    direction: "horizontal",
  });
  assert.notEqual(
    again.nodes.find((n) => n.shapeId === "bpmn:pool").properties[
      "bpmn:isHorizontal"
    ],
    false,
  );
});

test("several pools with message flows stay apart", async () => {
  const { d, poolA, poolB } = collaboration();
  const { document: laid } = await layoutDiagram(d, registry, {
    direction: "horizontal",
  });
  validateDocument(laid, registry);
  const a = box(laid.nodes.find((n) => n.id === poolA));
  const b = box(laid.nodes.find((n) => n.id === poolB));
  assert.ok(!overlaps(a, b));
  assertNoOverlap(laid);
});

test("documents without BPMN shapes are left to other engines", async () => {
  const doc = addNode(createDocument("Org"), registry, "organization:unit", {
    x: 0,
    y: 0,
  });
  assert.equal(bpmnAutoLayout.canLayout(doc, registry), false);
  const empty = createDocument("Empty");
  assert.equal(canLayoutDiagram(empty, registry), false);
  assert.equal((await layoutDiagram(empty, registry)).document, empty);
});

/**
 * Every BPMN shape of the library in one process: a chain of activities,
 * gateways and events, each start and end variant, every boundary event on
 * one task, a link event pair, data and a text annotation.
 */
function everyBpmnShape() {
  const ids = bundledLibraries
    .find((library) => library.id === "bpmn")
    .shapes.map((shape) => shape.id);
  const special =
    /^bpmn:(start|end|boundary)-|^bpmn:(pool|lane|annotation|group|data-object|data-store|catch-link|throw-link|event-based-gateway)$/;
  const chain = ids.filter(
    (id) => !special.test(id) || id === "bpmn:start-event",
  );
  // An event-based gateway leads to an event that receives.
  chain.splice(
    chain.indexOf("bpmn:catch-message"),
    0,
    "bpmn:event-based-gateway",
  );
  let d = createDocument("Every BPMN shape");
  let count = 0;
  const add = (shapeId, label = shapeId.slice(5)) => {
    // Scattered on purpose: the layout puts them in order.
    const at = {
      x: 40 + ((count * 7) % 11) * 160,
      y: 40 + Math.floor(count / 11) * 160,
    };
    count++;
    d = addNode(d, registry, shapeId, at, label);
    return d.nodes.at(-1).id;
  };
  const link = (source, target) => {
    d = connectNodes(d, source, target);
  };
  let previous;
  for (const shapeId of chain) {
    const id = add(shapeId);
    if (previous) link(previous, id);
    previous = id;
  }
  link(previous, add("bpmn:throw-link", "Next"));
  link(add("bpmn:catch-link", "Next"), add("bpmn:end-event"));
  const task = d.nodes.find((n) => n.shapeId === "bpmn:task");
  for (const id of ids.filter(
    (s) => /^bpmn:start-./.test(s) && s !== "bpmn:start-event",
  ))
    link(add(id), task.id);
  for (const id of ids.filter(
    (s) => /^bpmn:end-./.test(s) && s !== "bpmn:end-event",
  ))
    link(task.id, add(id));
  for (const shapeId of ids.filter((s) => s.startsWith("bpmn:boundary-"))) {
    d = addNode(
      d,
      registry,
      shapeId,
      {
        x: task.position.x + task.size.width / 2 - 18,
        y: task.position.y + task.size.height - 18,
      },
      shapeId.slice(5),
    );
    const boundary = d.nodes.at(-1).id;
    d = attachNode(d, registry, boundary);
    // Compensation is reached by association, not by a sequence flow.
    if (shapeId !== "bpmn:boundary-compensation")
      link(boundary, add("bpmn:end-event"));
  }
  link(add("bpmn:data-object"), task.id);
  link(task.id, add("bpmn:data-store"));
  link(add("bpmn:annotation", "Note"), task.id);
  return { d, ids };
}

for (const direction of ["horizontal", "vertical"])
  test(`every BPMN shape is laid out ${direction === "horizontal" ? "left to right" : "top to bottom"}`, async () => {
    const { d, ids } = everyBpmnShape();
    const placeable = ids.filter(
      (id) => !["bpmn:pool", "bpmn:lane", "bpmn:group"].includes(id),
    );
    assert.deepEqual(
      placeable.filter((id) => !d.nodes.some((n) => n.shapeId === id)),
      [],
    );
    const { document: laid } = await layoutDiagram(d, registry, { direction });
    validateDocument(laid, registry);
    assert.deepEqual(
      laid.nodes.map((n) => n.id),
      d.nodes.map((n) => n.id),
    );
    assert.equal(laid.edges.length, d.edges.length);
    const attached = laid.nodes.filter((n) => n.attachedToId);
    assert.equal(attached.length, d.nodes.filter((n) => n.attachedToId).length);
    assertNoOverlap({
      ...laid,
      nodes: laid.nodes.filter((n) => !n.attachedToId),
    });
  });
