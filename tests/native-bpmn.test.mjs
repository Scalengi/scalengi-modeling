import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  createDocument,
  addNode,
  connectNodes,
  createRegistryFromLibraries,
  assertSemanticChange,
  semanticIssues,
} from "../packages/core/dist/index.js";
import {
  bundledLibraries,
  bpmnLibrary,
} from "../packages/libraries/dist/index.js";
import { bpmnCodec } from "../packages/bpmn/dist/index.js";
const registry = createRegistryFromLibraries(bundledLibraries);
test("the palette shows each object once; variants stay one type change away", () => {
  const visible = bpmnLibrary.shapes.filter((s) => !s.paletteHidden);
  assert.deepEqual(
    visible.map((s) => s.id),
    [
      "bpmn:start-event",
      "bpmn:task",
      "bpmn:exclusive-gateway",
      "bpmn:data-object",
      "bpmn:data-store",
      "bpmn:annotation",
      "bpmn:group",
      "bpmn:pool",
    ],
  );
  assert.equal(
    bpmnLibrary.shapes.filter((s) => s.family === "activity").length,
    11,
  );
  assert.equal(
    bpmnLibrary.shapes.filter((s) => s.family === "gateway").length,
    5,
  );
  const family = (id) => bpmnLibrary.shapes.find((s) => s.id === id).family;
  for (const [variant, entry] of [
    ["bpmn:intermediate-event", "bpmn:start-event"],
    ["bpmn:end-event", "bpmn:start-event"],
    ["bpmn:sub-process", "bpmn:task"],
    ["bpmn:parallel-gateway", "bpmn:exclusive-gateway"],
  ])
    assert.equal(family(variant), family(entry));
});
test("semantic changes cannot turn the source of a sequence into an end event", () => {
  let doc = addNode(createDocument(), registry, "bpmn:task", { x: 0, y: 0 });
  doc = addNode(doc, registry, "bpmn:task", { x: 220, y: 0 });
  doc = connectNodes(doc, doc.nodes[0].id, doc.nodes[1].id);
  const invalid = {
    ...doc,
    nodes: doc.nodes.map((n, i) =>
      i === 0 ? { ...n, shapeId: "bpmn:end-event" } : n,
    ),
  };
  assert.throws(() => assertSemanticChange(doc, invalid, registry), /fin/);
  const repaired = { ...invalid, edges: [] };
  assert.doesNotThrow(() => assertSemanticChange(invalid, repaired, registry));
});
test("event-based gateways require compatible receiving targets", () => {
  let doc = addNode(createDocument(), registry, "bpmn:event-based-gateway", {
    x: 0,
    y: 0,
  });
  doc = addNode(doc, registry, "bpmn:service-task", { x: 220, y: 0 });
  doc = connectNodes(doc, doc.nodes[0].id, doc.nodes[1].id);
  assert(
    semanticIssues(doc, registry).some(
      (i) => i.code === "event-gateway-target",
    ),
  );
  doc = {
    ...doc,
    nodes: doc.nodes.map((n, i) =>
      i === 1 ? { ...n, shapeId: "bpmn:catch-timer" } : n,
    ),
  };
  assert.equal(semanticIssues(doc, registry).length, 0);
});
test("timer and script parameters survive XML round trips without being executed", async () => {
  let doc = addNode(createDocument(), registry, "bpmn:catch-timer", {
    x: 0,
    y: 0,
  });
  doc.nodes[0].properties = {
    "bpmn:timerKind": "timeCycle",
    "bpmn:expression": "R3/PT10M",
  };
  doc = addNode(doc, registry, "bpmn:script-task", { x: 220, y: 0 });
  doc.nodes[1].properties = {
    "bpmn:scriptFormat": "javascript",
    "bpmn:script": 'throw new Error("must stay text")',
    "bpmn:loop": "parallel",
    "bpmn:loopExpression": "3",
  };
  const xml = (await bpmnCodec.encode(doc, registry)).value;
  assert.match(xml, /<bpmn:timeCycle/);
  assert.match(xml, /<bpmn:script>/);
  const round = (await bpmnCodec.decode(xml, registry)).value;
  assert.deepEqual(
    round.nodes.map((n) => [n.shapeId, n.properties]),
    doc.nodes.map((n) => [n.shapeId, n.properties]),
  );
});
test("native XML resolves namespaces and rejects dangling references and malformed markup", async () => {
  const doc = addNode(createDocument(), registry, "bpmn:task", { x: 0, y: 0 });
  const xml = (await bpmnCodec.encode(doc, registry)).value;
  const alias = xml
    .replaceAll("bpmn:", "model:")
    .replace("xmlns:bpmn=", "xmlns:model=");
  assert.equal((await bpmnCodec.decode(alias, registry)).value.nodes.length, 1);
  await assert.rejects(
    () =>
      bpmnCodec.decode(
        xml.replace('bpmnElement="Node_1"', 'bpmnElement="missing"'),
        registry,
      ),
    /Aucun élément BPMN dessiné/,
  );
  await assert.rejects(
    () =>
      bpmnCodec.decode(
        xml.replace(
          "http://www.omg.org/spec/BPMN/20100524/MODEL",
          "https://invalid.example/model",
        ),
        registry,
      ),
    /Espace/,
  );
  await assert.rejects(() => bpmnCodec.decode(xml.slice(0, -12), registry));
});
test("no external BPMN runtime remains in the workspace lockfile", async () => {
  const lock = await readFile(
    new URL("../pnpm-lock.yaml", import.meta.url),
    "utf8",
  );
  assert.doesNotMatch(lock, /bpmn-js|bpmn-moddle|@bpmn-io\//);
});

test("data, annotations, groups and collapsed sub-processes survive a BPMN round trip", async () => {
  let doc = createDocument("Données");
  const at = (shape, x) => {
    doc = addNode(doc, registry, shape, { x, y: 0 });
    return doc.nodes.at(-1).id;
  };
  const start = at("bpmn:start-event", 0),
    task = at("bpmn:task", 120),
    sub = at("bpmn:sub-process", 320),
    data = at("bpmn:data-object", 120),
    store = at("bpmn:data-store", 320),
    note = at("bpmn:annotation", 520);
  at("bpmn:group", -40);
  doc.nodes = doc.nodes.map((n) =>
    n.id === note ? { ...n, label: "Vérifier les pièces" } : n,
  );
  for (const [a, b] of [
    [start, task],
    [task, sub],
    [data, task],
    [sub, store],
    [note, task],
  ])
    doc = connectNodes(doc, a, b);
  assert.deepEqual(semanticIssues(doc, registry), []);
  const xml = (await bpmnCodec.encode(doc, registry)).value;
  assert.match(xml, /<bpmn:dataObjectReference [^>]*dataObjectRef=/);
  assert.match(xml, /<bpmn:dataInputAssociation id="[^"]+"><bpmn:sourceRef>/);
  assert.match(xml, /<bpmn:dataOutputAssociation id="[^"]+"><bpmn:targetRef>/);
  assert.match(
    xml,
    /<bpmn:textAnnotation [^>]*><bpmn:text>Vérifier les pièces<\/bpmn:text>/,
  );
  assert.match(xml, /<bpmn:association /);
  assert.match(xml, /isExpanded="false"/);
  const decoded = (await bpmnCodec.decode(xml, registry)).value;
  const shapes = decoded.nodes.map((n) => n.shapeId).sort();
  assert.deepEqual(shapes, doc.nodes.map((n) => n.shapeId).sort());
  assert.equal(decoded.edges.length, 5);
  assert.equal(
    decoded.nodes.find((n) => n.shapeId === "bpmn:annotation").label,
    "Vérifier les pièces",
  );
});
test("groups are never linked and two data elements are not linked directly", () => {
  let doc = addNode(createDocument(), registry, "bpmn:group", { x: 0, y: 0 });
  doc = addNode(doc, registry, "bpmn:task", { x: 400, y: 0 });
  doc = addNode(doc, registry, "bpmn:data-object", { x: 0, y: 300 });
  doc = addNode(doc, registry, "bpmn:data-store", { x: 200, y: 300 });
  const [group, task, data, store] = doc.nodes.map((n) => n.id);
  doc = connectNodes(doc, group, task);
  doc = connectNodes(doc, data, store);
  const codes = semanticIssues(doc, registry)
    .map((i) => i.code)
    .sort();
  assert.deepEqual(codes, ["data-data", "group-link"]);
});
