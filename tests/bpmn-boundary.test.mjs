import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  createDocument,
  addNode,
  moveNode,
  resizeNode,
  removeNode,
  connectNodes,
  adoptNode,
  validateDocument,
  semanticIssues,
  assertSemanticChange,
  placeDocument,
  createRegistryFromLibraries,
} from "../packages/core/dist/index.js";
import { bundledLibraries } from "../packages/libraries/dist/index.js";
import { bpmnCodec } from "../packages/bpmn/dist/index.js";
const registry = createRegistryFromLibraries(bundledLibraries);
const codes = (doc) => semanticIssues(doc, registry).map((i) => i.code);
const centre = (n) => ({
  x: n.position.x + n.size.width / 2,
  y: n.position.y + n.size.height / 2,
});

/** A task at (200, 100) 140×72, its bottom outline at y = 172. */
function withTask() {
  return addNode(
    createDocument("Attaché"),
    registry,
    "bpmn:task",
    { x: 200, y: 100 },
    "Valider",
  );
}
/** Drops a palette event so that its centre lands on `at`. */
function drop(doc, shapeId, at) {
  const size = registry.get(shapeId).defaultSize;
  return addNode(doc, registry, shapeId, {
    x: at.x - size.width / 2,
    y: at.y - size.height / 2,
  });
}

test("an event dropped on an activity outline attaches and becomes a boundary event", () => {
  const doc = drop(withTask(), "bpmn:catch-timer", { x: 250, y: 168 });
  const [task, event] = doc.nodes;
  assert.equal(event.shapeId, "bpmn:boundary-timer");
  assert.equal(event.attachedToId, task.id);
  // It takes the boundary variant size, around the same centre.
  assert.deepEqual(event.size, { width: 40, height: 40 });
  // Snapped exactly onto the bottom outline.
  assert.deepEqual(centre(event), { x: 250, y: 172 });
  assert.deepEqual(codes(doc), []);
  // The palette's intermediate event attaches too, as a timer by default.
  const generic = drop(withTask(), "bpmn:intermediate-event", {
    x: 342,
    y: 130,
  }).nodes[1];
  assert.equal(generic.shapeId, "bpmn:boundary-timer");
  assert.equal(centre(generic).x, 340);
  // The palette shows a single event: it attaches the same way.
  const single = drop(withTask(), "bpmn:start-event", { x: 250, y: 170 })
    .nodes[1];
  assert.equal(single.shapeId, "bpmn:boundary-timer");
  // Away from an activity it stays a start event.
  const free = drop(withTask(), "bpmn:start-event", { x: 600, y: 300 })
    .nodes[1];
  assert.equal(free.shapeId, "bpmn:start-event");
  assert.equal(free.attachedToId, undefined);
});

test("an event dropped away from any outline stays a free event", () => {
  const doc = drop(withTask(), "bpmn:catch-message", { x: 600, y: 300 });
  assert.equal(doc.nodes[1].shapeId, "bpmn:catch-message");
  assert.equal(doc.nodes[1].attachedToId, undefined);
  // Throwing events never attach.
  const thrown = drop(withTask(), "bpmn:throw-signal", { x: 250, y: 172 });
  assert.equal(thrown.nodes[1].attachedToId, undefined);
  // A gateway is not an activity host.
  let gate = addNode(createDocument(), registry, "bpmn:exclusive-gateway", {
    x: 0,
    y: 0,
  });
  gate = drop(gate, "bpmn:catch-timer", { x: 32, y: 64 });
  assert.equal(gate.nodes[1].attachedToId, undefined);
});

test("an attached event moves, resizes and disappears with its host", () => {
  let doc = drop(withTask(), "bpmn:catch-timer", { x: 270, y: 172 });
  const [task, event] = doc.nodes;
  doc = moveNode(doc, task.id, { x: 300, y: 150 });
  assert.deepEqual(centre(doc.nodes[1]), { x: 370, y: 222 });
  // Resizing keeps the event at the same place along the outline.
  doc = resizeNode(doc, task.id, { width: 280, height: 72 });
  assert.deepEqual(centre(doc.nodes[1]), { x: 440, y: 222 });
  assert.deepEqual(codes(doc), []);
  doc = removeNode(doc, task.id);
  assert.equal(doc.nodes.length, 0);
  assert.ok(event.id);
});

test("dragging an attached event off the outline frees it", () => {
  let doc = drop(withTask(), "bpmn:catch-signal", { x: 250, y: 172 });
  const event = doc.nodes[1];
  doc = adoptNode(
    moveNode(doc, event.id, { x: 600, y: 400 }),
    registry,
    event.id,
  );
  assert.equal(doc.nodes[1].shapeId, "bpmn:catch-signal");
  assert.equal(doc.nodes[1].attachedToId, undefined);
  // An error boundary has no free catching form; it becomes a plain event.
  let error = drop(withTask(), "bpmn:catch-timer", { x: 250, y: 172 });
  error.nodes[1].shapeId = "bpmn:boundary-error";
  error = adoptNode(
    moveNode(error, error.nodes[1].id, { x: 600, y: 400 }),
    registry,
    error.nodes[1].id,
  );
  assert.equal(error.nodes[1].shapeId, "bpmn:intermediate-event");
});

test("an attached event shares its host's lane and follows it into another one", () => {
  let doc = addNode(createDocument(), registry, "bpmn:pool", { x: 0, y: 0 });
  const pool = doc.nodes[0];
  doc = addNode(doc, registry, "bpmn:task", { x: 200, y: 100 }, "Faire");
  assert.equal(doc.nodes[1].parentId, pool.id);
  // Centre below the pool, but on the task outline.
  doc = drop(doc, "bpmn:catch-timer", { x: 250, y: 172 });
  assert.equal(doc.nodes[2].parentId, pool.id);
  assert.equal(doc.nodes[2].attachedToId, doc.nodes[1].id);
  validateDocument(doc, registry);
  const broken = structuredClone(doc);
  delete broken.nodes[2].parentId;
  assert.throws(() => validateDocument(broken, registry), /conteneur/);
});

test("boundary rules: no incoming flow, a single outgoing flow, on the outline", () => {
  let doc = drop(withTask(), "bpmn:catch-timer", { x: 250, y: 172 });
  doc = addNode(doc, registry, "bpmn:end-event", { x: 400, y: 300 });
  doc = addNode(doc, registry, "bpmn:end-event", { x: 500, y: 300 });
  doc = addNode(doc, registry, "bpmn:task", { x: 0, y: 300 });
  const [, event, end1, end2, other] = doc.nodes.map((n) => n.id);
  assert.deepEqual(codes(connectNodes(doc, other, event)), [
    "boundary-incoming",
  ]);
  const one = connectNodes(doc, event, end1);
  assert.deepEqual(codes(one), []);
  assert.deepEqual(codes(connectNodes(one, event, end2)), [
    "boundary-outgoing",
  ]);
  // The editor refuses a second outgoing flow.
  assert.throws(
    () => assertSemanticChange(one, connectNodes(one, event, end2), registry),
    /un seul flux sortant/,
  );
  const off = structuredClone(one);
  off.nodes[1].position.y += 20;
  assert.deepEqual(codes(off), ["boundary-outline"]);
  const interrupting = structuredClone(one);
  interrupting.nodes[1].shapeId = "bpmn:boundary-error";
  interrupting.nodes[1].properties["bpmn:cancelActivity"] = "false";
  assert.deepEqual(codes(interrupting), ["boundary-interrupting"]);
});

test("a compensation boundary reaches its handler by association", () => {
  let doc = withTask();
  doc = drop(doc, "bpmn:catch-timer", { x: 250, y: 172 });
  doc.nodes[1].shapeId = "bpmn:boundary-compensation";
  doc = addNode(doc, registry, "bpmn:task", { x: 220, y: 300 }, "Annuler");
  const [, event, handler] = doc.nodes.map((n) => n.id);
  doc = connectNodes(doc, event, handler);
  assert.deepEqual(codes(doc), ["compensation-target"]);
  doc.nodes[2].properties["bpmn:isForCompensation"] = true;
  assert.deepEqual(codes(doc), []);
  const visual = registry
    .get("bpmn:boundary-compensation")
    .edgeVisual(doc, doc.edges[0], registry);
  assert.deepEqual(visual, { line: "dotted", end: "arrow" });
});

test("a call activity names a BPMN identifier", () => {
  let doc = addNode(createDocument(), registry, "bpmn:call-activity", {
    x: 0,
    y: 0,
  });
  doc.nodes[0].properties["bpmn:calledElement"] = "Process_Credit";
  assert.deepEqual(codes(doc), []);
  doc.nodes[0].properties["bpmn:calledElement"] = "contrôle crédit";
  assert.deepEqual(codes(doc), ["call-element-name"]);
  assert.equal(registry.get("bpmn:call-activity").family, "activity");
});

test("boundary events and call activities export in schema order and come back", async () => {
  let doc = addNode(createDocument("Export"), registry, "bpmn:start-event", {
    x: 0,
    y: 100,
  });
  doc = addNode(
    doc,
    registry,
    "bpmn:call-activity",
    { x: 200, y: 92 },
    "Appel",
  );
  doc = addNode(doc, registry, "bpmn:end-event", { x: 420, y: 100 });
  doc = addNode(doc, registry, "bpmn:end-event", { x: 420, y: 260 });
  const [start, call, end, late] = doc.nodes.map((n) => n.id);
  doc.nodes[1].properties["bpmn:calledElement"] = "Process_Credit";
  doc = drop(doc, "bpmn:catch-timer", { x: 300, y: 164 });
  const timer = doc.nodes[4].id;
  doc.nodes[4].properties = {
    "bpmn:cancelActivity": "false",
    "bpmn:timerKind": "timeDuration",
    "bpmn:expression": "PT1H",
  };
  doc = connectNodes(doc, start, call);
  doc = connectNodes(doc, call, end);
  doc = connectNodes(doc, timer, late);
  const { value: xml, warnings } = await bpmnCodec.encode(doc, registry);
  assert.match(
    xml,
    /<bpmn:callActivity id="Node_2" name="Appel" calledElement="Process_Credit">/,
  );
  const boundary = xml.match(/<bpmn:boundaryEvent [^>]*>/)[0];
  assert.match(boundary, /attachedToRef="Node_2"/);
  assert.match(boundary, /cancelActivity="false"/);
  // tFlowNode outgoing comes before the tCatchEvent event definition.
  const inner = xml.slice(xml.indexOf(boundary));
  assert.ok(
    inner.indexOf("<bpmn:outgoing>") <
      inner.indexOf("<bpmn:timerEventDefinition"),
  );
  assert.ok(!warnings.some((w) => /flux sortant/.test(w.message)));
  const back = await bpmnCodec.decode(xml, registry);
  const event = back.value.nodes.find(
    (n) => n.shapeId === "bpmn:boundary-timer",
  );
  assert.equal(event.attachedToId, "Node_2");
  assert.equal(event.properties["bpmn:cancelActivity"], "false");
  assert.equal(event.properties["bpmn:expression"], "PT1H");
  const callBack = back.value.nodes.find((n) => n.id === "Node_2");
  assert.equal(callBack.shapeId, "bpmn:call-activity");
  assert.equal(callBack.properties["bpmn:calledElement"], "Process_Credit");
});

test("an attached event without outgoing flow exports with a warning", async () => {
  const doc = drop(withTask(), "bpmn:catch-message", { x: 250, y: 172 });
  const { warnings } = await bpmnCodec.encode(doc, registry);
  assert.ok(warnings.some((w) => /flux sortant/.test(w.message)));
});

test("files from other modelers bring their boundary events and call activities", async () => {
  const source = await readFile(
    new URL("./fixtures/boundary-call.bpmn", import.meta.url),
    "utf8",
  );
  const { value, warnings } = await bpmnCodec.decode(source, registry);
  const byId = new Map(value.nodes.map((n) => [n.id, n]));
  assert.equal(byId.get("Call").shapeId, "bpmn:call-activity");
  // The prefixed name is kept by its local part.
  assert.equal(
    byId.get("Call").properties["bpmn:calledElement"],
    "CreditCheck",
  );
  assert.ok(warnings.some((w) => /identifiant local/.test(w.message)));
  assert.equal(byId.get("OnError").shapeId, "bpmn:boundary-error");
  assert.equal(byId.get("OnError").attachedToId, "Call");
  assert.equal(byId.get("Remind").properties["bpmn:cancelActivity"], "false");
  // Snapped onto the outline it was drawn 3 units away from.
  assert.equal(centre(byId.get("Remind")).y, 158);
  assert.equal(byId.get("Compensate").shapeId, "bpmn:boundary-compensation");
  assert.equal(value.edges.length, 6);
  // Back out again, the compensation stays a directed association.
  const { value: xml } = await bpmnCodec.encode(value, registry);
  assert.match(xml, /<bpmn:association [^>]*associationDirection="One"/);
  assert.equal((xml.match(/<bpmn:boundaryEvent /g) ?? []).length, 3);
});

test("a boundary event on a non-activity is left out on import, and named", async () => {
  const source = await readFile(
    new URL("./fixtures/boundary-call.bpmn", import.meta.url),
    "utf8",
  );
  const { value, warnings } = await bpmnCodec.decode(
    source.replace('attachedToRef="Call"', 'attachedToRef="Start"'),
    registry,
  );
  assert.ok(
    warnings.some((w) => /non repris : BoundaryEvent \(1\)/.test(w.message)),
  );
  assert.ok(value.nodes.every((n) => n.attachedToId !== "Start"));
});

test("placing an imported diagram beside keeps attachments", () => {
  const imported = drop(withTask(), "bpmn:catch-timer", { x: 250, y: 172 });
  const base = addNode(createDocument(), registry, "bpmn:task", { x: 0, y: 0 });
  let n = 0;
  const placed = placeDocument(base, imported, registry, "beside", {
    newId: () => `id-${++n}`,
  });
  assert.equal(placed.nodes[2].attachedToId, placed.nodes[1].id);
  assert.deepEqual(codes(placed), []);
});
