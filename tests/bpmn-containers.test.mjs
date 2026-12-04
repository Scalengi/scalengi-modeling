import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  addNode,
  addPartition,
  adoptNode,
  connectNodes,
  containerHeader,
  createDocument,
  createRegistryFromLibraries,
  moveNode,
  movePartition,
  partitions,
  replaceShape,
  resizeContainer,
  resizePartition,
  semanticIssues,
  transposeDocument,
  validateDocument,
} from "../packages/core/dist/index.js";
import { bundledLibraries } from "../packages/libraries/dist/index.js";
import { bpmnCodec } from "../packages/bpmn/dist/index.js";
const registry = createRegistryFromLibraries(bundledLibraries);
const fixture = () =>
  readFile(new URL("./fixtures/containers.bpmn", import.meta.url), "utf8");
const imported = async () => {
  const { value, warnings } = await bpmnCodec.decode(await fixture(), registry);
  return {
    doc: value,
    warnings,
    byId: new Map(value.nodes.map((n) => [n.id, n])),
  };
};

test("an expanded sub-process holds its content, nested ones included", async () => {
  const { byId, warnings } = await imported();
  assert.equal(byId.get("Sub").shapeId, "bpmn:expanded-sub-process");
  assert.equal(byId.get("Sub").parentId, "H");
  for (const id of ["SubStart", "Cut", "Inner", "SubEnd", "SubNote"])
    assert.equal(byId.get(id).parentId, "Sub", id);
  assert.equal(byId.get("Glue").parentId, "Inner");
  assert.equal(byId.get("Inner").shapeId, "bpmn:expanded-sub-process");
  // Shapes keep the bounds of the file.
  assert.deepEqual(byId.get("Cut").position, { x: 290, y: 110 });
  assert.deepEqual(byId.get("Sub").size, { width: 660, height: 220 });
  assert.ok(!warnings.some((w) => /sous-processus/i.test(w.message)));
});

test("sub-process content is written inside it and reads back the same", async () => {
  const { doc } = await imported();
  const { value: xml } = await bpmnCodec.encode(doc, registry);
  const sub = xml.slice(
    xml.indexOf('<bpmn:subProcess id="Node_'),
    xml.lastIndexOf("</bpmn:subProcess>"),
  );
  for (const name of ["Découper", "Assembler", "Coller", "Atelier 2"])
    assert.ok(sub.includes(name), name);
  // Activity children come first, then the content (BPMN schema order).
  assert.ok(sub.indexOf("<bpmn:incoming>") < sub.indexOf("<bpmn:startEvent"));
  assert.equal(xml.match(/isExpanded="true"/g)?.length, 2);
  const { value: again } = await bpmnCodec.decode(xml, registry);
  const label = new Map(again.nodes.map((n) => [n.label, n]));
  const parent = (name) =>
    again.nodes.find((n) => n.id === label.get(name).parentId)?.label;
  assert.equal(parent("Découper"), "Fabriquer");
  assert.equal(parent("Coller"), "Assembler");
  assert.equal(parent("Assembler"), "Fabriquer");
  assert.equal(again.edges.length, doc.edges.length);
});

test("a sequence flow never crosses a sub-process boundary", async () => {
  const { doc } = await imported();
  const crossing = connectNodes(doc, "Cut", "End");
  const issues = semanticIssues(crossing, registry).map((i) => i.code);
  assert.ok(issues.includes("sequence-subprocess"));
  // Inside the same sub-process, or between the frame and its neighbours: fine.
  assert.deepEqual(semanticIssues(doc, registry), []);
});

test("an occupied frame refuses to collapse; an empty one shrinks", async () => {
  const { doc } = await imported();
  assert.throws(
    () => replaceShape(doc, registry, "Sub", "bpmn:sub-process"),
    /Videz/,
  );
  const empty = replaceShape(doc, registry, "Glue", "bpmn:task");
  const withoutGlue = {
    ...empty,
    nodes: empty.nodes.filter((n) => n.id !== "Glue"),
  };
  const collapsed = replaceShape(
    withoutGlue,
    registry,
    "Inner",
    "bpmn:sub-process",
  );
  const inner = collapsed.nodes.find((n) => n.id === "Inner");
  assert.deepEqual(inner.size, registry.get("bpmn:sub-process").defaultSize);
  validateDocument(collapsed, registry);
  // Expanding grows the activity to hold content.
  let doc2 = addNode(createDocument("x"), registry, "bpmn:sub-process", {
    x: 0,
    y: 0,
  });
  doc2 = replaceShape(
    doc2,
    registry,
    doc2.nodes[0].id,
    "bpmn:expanded-sub-process",
  );
  assert.deepEqual(
    doc2.nodes[0].size,
    registry.get("bpmn:expanded-sub-process").defaultSize,
  );
});

test("a shape dropped in an expanded sub-process belongs to it and moves with it", () => {
  let doc = addNode(
    createDocument("x"),
    registry,
    "bpmn:expanded-sub-process",
    { x: 0, y: 0 },
  );
  const sub = doc.nodes[0].id;
  doc = addNode(doc, registry, "bpmn:task", { x: 40, y: 40 });
  const task = doc.nodes[1];
  assert.equal(task.parentId, sub);
  doc = moveNode(doc, sub, { x: 100, y: 50 });
  assert.deepEqual(doc.nodes[1].position, { x: 140, y: 90 });
  // The frame never shrinks over its content.
  doc = resizeContainer(doc, registry, sub, { width: 60, height: 60 });
  const frame = doc.nodes[0];
  assert.ok(frame.position.x + frame.size.width >= 140 + task.size.width);
});

test("a vertical pool keeps its lanes side by side under a top band", async () => {
  const { doc, byId } = await imported();
  const pool = byId.get("V"),
    [first, second] = ["VL1", "VL2"].map((id) => byId.get(id));
  // The band grows upwards to Scalengi's size; lanes and shapes stay.
  assert.equal(containerHeader(doc, registry, pool).size, 32);
  assert.equal(containerHeader(doc, registry, pool).vertical, true);
  assert.equal(pool.position.y, 430 - 32);
  assert.equal(pool.position.x, 0);
  assert.deepEqual(first.position, { x: 0, y: 430 });
  assert.deepEqual(second.position, { x: 200, y: 430 });
  assert.deepEqual(byId.get("Store").position, { x: 250, y: 700 });
  assert.deepEqual(
    partitions(doc, registry, "V").map((n) => n.id),
    ["VL1", "VL2"],
  );
  const { value: xml } = await bpmnCodec.encode(doc, registry);
  assert.equal(xml.match(/isHorizontal="false"/g)?.length, 3);
});

test("vertical lanes are added on the right and resized in width", async () => {
  const { doc } = await imported();
  let next = addPartition(doc, registry, "V");
  const lanes = partitions(next, registry, "V");
  assert.equal(lanes.length, 3);
  const added = lanes[2];
  assert.equal(added.position.y, 430);
  assert.equal(added.position.x, 400);
  // Lanes added later follow their pool's layout.
  assert.equal(containerHeader(next, registry, added).vertical, true);
  next = resizePartition(next, registry, "VL1", 230);
  const [a, b] = partitions(next, registry, "V");
  assert.equal(a.size.width, 230);
  assert.equal(b.position.x, 230);
  assert.equal(a.size.height, b.size.height);
  validateDocument(next, registry);
});

test("a shape dropped under a vertical lane title joins the lane", async () => {
  const { doc } = await imported();
  let next = addNode(doc, registry, "bpmn:task", { x: 220, y: 470 });
  assert.equal(next.nodes.at(-1).parentId, "VL2");
  // Over the title band it stays out.
  next = moveNode(next, next.nodes.at(-1).id, { x: 220, y: 432 });
  next = adoptNode(next, registry, next.nodes.at(-1).id);
  assert.notEqual(next.nodes.at(-1).parentId, "VL2");
});

test("transposing twice gives the document back", async () => {
  const { doc } = await imported();
  assert.deepEqual(transposeDocument(transposeDocument(doc)), doc);
});

test("an event sub-process keeps its trigger and its dotted outline", async () => {
  let doc = addNode(
    createDocument("x"),
    registry,
    "bpmn:expanded-sub-process",
    { x: 0, y: 0 },
    "Annulation",
  );
  doc.nodes[0].properties = { "bpmn:triggeredByEvent": true };
  doc = addNode(doc, registry, "bpmn:start-message", { x: 40, y: 80 });
  const { value: xml } = await bpmnCodec.encode(doc, registry);
  assert.match(xml, /<bpmn:subProcess [^>]*triggeredByEvent="true"/);
  const { value: again } = await bpmnCodec.decode(xml, registry);
  const frame = again.nodes.find((n) => n.label === "Annulation");
  assert.equal(frame.properties["bpmn:triggeredByEvent"], true);
  assert.deepEqual(registry.get(frame.shapeId).dashedWhen, {
    key: "bpmn:triggeredByEvent",
    value: true,
  });
});

test("imported data and annotations stay with the lane or pool drawn around them", async () => {
  const xml = (
    await readFile(
      new URL("./fixtures/containers.bpmn", import.meta.url),
      "utf8",
    )
  )
    .replace(
      '<bpmn:participant id="V"',
      '<bpmn:textAnnotation id="CollabNote"><bpmn:text>Pool H</bpmn:text></bpmn:textAnnotation><bpmn:participant id="V"',
    )
    .replace(
      '<bpmn:sequenceFlow id="V1"',
      '<bpmn:dataStoreReference id="Shelf" name="Rayons" /><bpmn:sequenceFlow id="V1"',
    )
    .replace(
      "</bpmndi:BPMNPlane>",
      '<bpmndi:BPMNShape id="CollabNote_di" bpmnElement="CollabNote"><dc:Bounds x="880" y="200" width="100" height="40" /></bpmndi:BPMNShape>' +
        '<bpmndi:BPMNShape id="Shelf_di" bpmnElement="Shelf"><dc:Bounds x="270" y="820" width="50" height="50" /></bpmndi:BPMNShape></bpmndi:BPMNPlane>',
    );
  const { value } = await bpmnCodec.decode(xml, registry);
  const node = (id) => value.nodes.find((n) => n.id === id);
  // Drawn inside lane « Stock », not referenced by it: held by the lane.
  assert.equal(node("Shelf").parentId, "VL2");
  // Written at collaboration level, drawn inside pool H: it follows the pool.
  assert.equal(node("CollabNote").parentId, "H");
  // The sub-process annotation keeps its sub-process.
  assert.equal(node("SubNote").parentId, "Sub");
  // Moving the lane carries the data store along, lanes keep their sizes.
  const before = node("Shelf").position;
  const lanes = (d) =>
    d.nodes.filter((n) => n.id === "VL1" || n.id === "VL2").map((n) => n.size);
  const moved = movePartition(value, registry, "VL2", "up");
  const after = moved.nodes.find((n) => n.id === "Shelf").position;
  assert.ok(after.x < before.x, `${before.x} → ${after.x}`);
  assert.deepEqual(lanes(moved).sort(), lanes(value).sort());
  // Export stays valid BPMN: the store is not a lane member.
  const out = (await bpmnCodec.encode(moved, registry)).value;
  const store = out.match(/<bpmn:dataStoreReference id="([^"]+)"/)[1];
  assert.doesNotMatch(out, new RegExp(`<bpmn:flowNodeRef>${store}<`));
});
