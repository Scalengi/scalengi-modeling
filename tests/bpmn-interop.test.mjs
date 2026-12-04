import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  createDocument,
  addNode,
  connectNodes,
  createRegistryFromLibraries,
  semanticIssues,
  routeLink,
  edgeEndAnchor,
} from "../packages/core/dist/index.js";
import { bundledLibraries } from "../packages/libraries/dist/index.js";
import { bpmnCodec } from "../packages/bpmn/dist/index.js";
const registry = createRegistryFromLibraries(bundledLibraries);
const fixture = () =>
  readFile(
    new URL("./fixtures/modeler-patterns.bpmn", import.meta.url),
    "utf8",
  );
const at = (xml, tag) => xml.indexOf(tag);

test("files written by other modelers import with every shape", async () => {
  const { value, warnings } = await bpmnCodec.decode(await fixture(), registry);
  const byLabel = new Map(value.nodes.map((n) => [n.label, n]));
  // Group label comes from its category; the annotation stays outside pools.
  assert.equal(byLabel.get("Traitement")?.shapeId, "bpmn:group");
  assert.equal(byLabel.get("Hors pools")?.parentId, undefined);
  assert.equal(byLabel.get("Livrer")?.shapeId, "bpmn:sub-process");
  assert.equal(value.edges.length, 5);
  assert.ok(warnings.some((w) => /sous-processus réduits/.test(w.message)));
});

test("a data input carries the target the schema requires", async () => {
  let doc = addNode(createDocument("Données"), registry, "bpmn:data-object", {
    x: 0,
    y: 0,
  });
  doc = addNode(doc, registry, "bpmn:script-task", { x: 120, y: 0 }, "Calcul");
  const [data, task] = doc.nodes.map((n) => n.id);
  doc.nodes[1].properties = {
    "bpmn:loop": "standard",
    "bpmn:script": "x",
  };
  doc = connectNodes(doc, data, task);
  const { value: xml } = await bpmnCodec.encode(doc, registry);
  assert.match(xml, /<bpmn:property id="(Property_\d+)"[^>]*\/>/);
  const property = xml.match(/<bpmn:property id="(Property_\d+)"/)[1];
  assert.ok(xml.includes(`<bpmn:targetRef>${property}</bpmn:targetRef>`));
  // tActivity then tScriptTask sequence order.
  const order = [
    "<bpmn:property",
    "<bpmn:dataInputAssociation",
    "<bpmn:standardLoopCharacteristics",
    "<bpmn:script>",
  ].map((tag) => at(xml, tag));
  assert.deepEqual(
    order,
    [...order].sort((a, b) => a - b),
  );
  assert.ok(order.every((i) => i > 0));
});

test("sequence flows are listed on their nodes, groups keep their label", async () => {
  let doc = addNode(createDocument("Flux"), registry, "bpmn:start-event", {
    x: 0,
    y: 0,
  });
  doc = addNode(doc, registry, "bpmn:task", { x: 120, y: 0 }, "Faire");
  doc = addNode(doc, registry, "bpmn:group", { x: -40, y: -40 }, "Lot");
  doc = connectNodes(doc, doc.nodes[0].id, doc.nodes[1].id);
  const { value: xml, warnings } = await bpmnCodec.encode(doc, registry);
  assert.match(xml, /<bpmn:outgoing>Flow_1<\/bpmn:outgoing>/);
  assert.match(xml, /<bpmn:incoming>Flow_1<\/bpmn:incoming>/);
  assert.match(
    xml,
    /<bpmn:categoryValue id="CategoryValue_\d+" value="Lot"\/>/,
  );
  assert.ok(!warnings.some((w) => /groupes/.test(w.message)));
  const back = await bpmnCodec.decode(xml, registry);
  assert.ok(back.value.nodes.some((n) => n.label === "Lot"));
});

test("annotations outside pools belong to the collaboration", async () => {
  let doc = addNode(createDocument("Pools"), registry, "bpmn:pool", {
    x: 0,
    y: 0,
  });
  doc = addNode(doc, registry, "bpmn:task", { x: 80, y: 40 }, "Faire");
  doc.nodes[1].parentId = doc.nodes[0].id;
  doc = addNode(doc, registry, "bpmn:annotation", { x: 900, y: 0 }, "Note");
  const { value: xml, warnings } = await bpmnCodec.encode(doc, registry);
  assert.ok(!xml.includes("Participant_Free"));
  assert.ok(!warnings.some((w) => /hors pool/.test(w.message)));
  const collaboration = xml.slice(at(xml, "<bpmn:collaboration"));
  assert.ok(collaboration.includes("<bpmn:textAnnotation"));
});

test("events exchange data in their BPMN direction only", () => {
  let doc = addNode(createDocument("Sens"), registry, "bpmn:data-object", {
    x: 0,
    y: 0,
  });
  doc = addNode(doc, registry, "bpmn:start-event", { x: 120, y: 0 });
  doc = addNode(doc, registry, "bpmn:end-event", { x: 240, y: 0 });
  const [data, start, end] = doc.nodes.map((n) => n.id);
  const codes = (d) => semanticIssues(d, registry).map((i) => i.code);
  assert.deepEqual(codes(connectNodes(doc, data, start)), ["data-catch-input"]);
  assert.deepEqual(codes(connectNodes(doc, end, data)), ["data-throw-output"]);
  assert.deepEqual(codes(connectNodes(doc, start, data)), []);
  assert.deepEqual(codes(connectNodes(doc, data, end)), []);
});

test("narrow headers from other modelers widen the pool, nothing else moves", async () => {
  const { value } = await bpmnCodec.decode(await fixture(), registry);
  const byId = new Map(value.nodes.map((n) => [n.id, n]));
  const pool = byId.get("P1"),
    lane = byId.get("L1");
  // The file draws a 30 px pool header; Scalengi needs its own.
  assert.ok(pool.position.x < 0);
  assert.equal(pool.position.x + pool.size.width, 700);
  assert.equal(lane.position.x, pool.position.x + 96);
  assert.equal(lane.size.width, 700 - lane.position.x);
  // Shapes keep the place the file gave them.
  assert.deepEqual(byId.get("Task").position, { x: 180, y: 78 });
  assert.deepEqual(byId.get("Start").position, { x: 80, y: 100 });
});

test("links keep the route drawn in the file, point for point", async () => {
  const { value } = await bpmnCodec.decode(await fixture(), registry);
  const byId = new Map(value.nodes.map((n) => [n.id, n]));
  const end = (n, anchor) => ({
    shape: { bounds: { ...n.position, ...n.size }, outline: "rect" },
    anchor,
  });
  const route = (id) => {
    const e = value.edges.find((x) => x.id === id);
    return routeLink(
      end(byId.get(e.sourceNodeId), edgeEndAnchor(e, "source")),
      end(byId.get(e.targetNodeId), edgeEndAnchor(e, "target")),
      e.waypoints,
      e.style?.routing,
    ).points.map((p) => ({
      x: Math.round(p.x * 100) / 100,
      y: Math.round(p.y * 100) / 100,
    }));
  };
  assert.deepEqual(route("F1"), [
    { x: 116, y: 118 },
    { x: 180, y: 118 },
  ]);
  // The message flow starts on the pool's bottom edge, as drawn.
  assert.deepEqual(route("MF"), [
    { x: 230, y: 320 },
    { x: 230, y: 158 },
  ]);
  // Square routes stay orthogonal, the editor's default style; the diagonal
  // association keeps its straight line.
  for (const e of value.edges)
    assert.equal(
      e.style?.routing,
      e.id === "NoteLink" ? "straight" : undefined,
      e.id,
    );
});

test("a diagonal route stays straight, a nearly square one is levelled", async () => {
  const xml = (await fixture())
    .replace(
      /(<bpmndi:BPMNEdge[^>]*bpmnElement="F1"[^>]*>)[\s\S]*?(<\/bpmndi:BPMNEdge>)/,
      '$1<di:waypoint x="116" y="118" /><di:waypoint x="150" y="90" /><di:waypoint x="180" y="100" />$2',
    )
    .replace(
      /(<bpmndi:BPMNEdge[^>]*bpmnElement="MF"[^>]*>)[\s\S]*?(<\/bpmndi:BPMNEdge>)/,
      '$1<di:waypoint x="230" y="320" /><di:waypoint x="231" y="240" /><di:waypoint x="231" y="158" />$2',
    );
  const { value } = await bpmnCodec.decode(xml, registry);
  const edge = (id) => value.edges.find((e) => e.id === id);
  assert.equal(edge("F1").style?.routing, "straight");
  assert.equal(edge("MF").style?.routing, undefined);
  assert.deepEqual(edge("MF").waypoints, [{ x: 230, y: 240 }]);
});

test("an imported annotation grows downwards until its text fits", async () => {
  const long =
    "Vérifier la commande avec le client avant tout envoi, puis confirmer par écrit le délai annoncé.";
  const xml = (await fixture()).replace(
    "<bpmn:text>Hors pools</bpmn:text>",
    `<bpmn:text>${long}</bpmn:text>`,
  );
  const { value } = await bpmnCodec.decode(xml, registry);
  const note = value.nodes.find((n) => n.id === "Note");
  assert.equal(note.size.width, 100);
  // 82 px of text width, about 12 characters a line: 8 lines at least, but
  // no more than the text needs (the original box must not balloon).
  assert.ok(note.size.height >= 8 * 12.5 * 1.4 + 12, String(note.size.height));
  assert.ok(note.size.height <= 11 * 12.5 * 1.4 + 12, String(note.size.height));
  // One line needs 30 px with the note's padding: the 40 px box is kept.
  const { value: short } = await bpmnCodec.decode(await fixture(), registry);
  assert.deepEqual(short.nodes.find((n) => n.id === "Note").size, {
    width: 100,
    height: 40,
  });
});
