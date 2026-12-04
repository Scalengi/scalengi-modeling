import test from "node:test";
import assert from "node:assert/strict";
import {
  addNode,
  addAdjacent,
  createDocument,
  createRegistryFromLibraries,
  connectNodes,
  importDocument,
  exportDocument,
  setElementStyle,
  validateDocument,
} from "../packages/core/dist/index.js";
import { bundledLibraries } from "../packages/libraries/dist/index.js";
import { bpmnCodec } from "../packages/bpmn/dist/index.js";
const registry = createRegistryFromLibraries(bundledLibraries);
function process() {
  let d = addNode(
    createDocument("Commande & livraison"),
    registry,
    "bpmn:start-event",
    { x: 10, y: 20 },
    "Début",
  );
  d = addAdjacent(d, registry, d.nodes[0].id, "bpmn:task", "right");
  return addAdjacent(d, registry, d.nodes[1].id, "bpmn:end-event", "right");
}
test("native JSON preserves styles, references and existing schema-1 files", () => {
  const d = process();
  const styled = setElementStyle(d, d.nodes[0].id, {
    fill: "#ffcc00",
    fontSize: 18,
    dashed: true,
  });
  assert.deepEqual(
    importDocument(exportDocument(styled, registry), registry),
    styled,
  );
  assert.equal(d.nodes[1].label, "");
});
test("BPMN XML contains semantic process, sequence flows and DI, and round trips", async () => {
  const d = process();
  const { value: xml } = await bpmnCodec.encode(d, registry);
  assert.match(xml, /bpmndi:BPMNShape/);
  assert.match(xml, /bpmn:sequenceFlow/);
  const { value: decoded } = await bpmnCodec.decode(xml, registry);
  assert.equal(decoded.title, d.title);
  assert.deepEqual(
    decoded.nodes.map((n) => [n.shapeId, n.label, n.position, n.size]),
    d.nodes.map((n) => [n.shapeId, n.label, n.position, n.size]),
  );
  assert.equal(decoded.edges.length, 2);
  const second = await bpmnCodec.decode(
    (await bpmnCodec.encode(decoded, registry)).value,
    registry,
  );
  assert.deepEqual(second.value, decoded);
});
test("every advertised BPMN shape is round-trippable", async () => {
  // Shapes that only exist attached are covered by tests/bpmn-boundary.test.mjs.
  for (const shape of registry.values())
    if (
      shape.semanticType?.startsWith("bpmn:") &&
      !shape.requiredParent &&
      !shape.attachment?.required
    ) {
      const d = addNode(createDocument(), registry, shape.id, { x: 0, y: 0 });
      const decoded = await bpmnCodec.decode(
        (await bpmnCodec.encode(d, registry)).value,
        registry,
      );
      assert.equal(decoded.value.nodes[0].shapeId, shape.id);
    }
});
test("BPMN names what it adapts or leaves out instead of dropping it silently", async () => {
  const xml = (await bpmnCodec.encode(process(), registry)).value;
  const transaction = await bpmnCodec.decode(
    xml
      .replace("<bpmn:task", "<bpmn:transaction")
      .replace("</bpmn:task>", "</bpmn:transaction>"),
    registry,
  );
  assert.ok(
    transaction.value.nodes.some((n) => n.shapeId === "bpmn:sub-process"),
  );
  assert.ok(transaction.warnings.some((w) => /Transactions/.test(w.message)));
  const choreography = await bpmnCodec.decode(
    xml
      .replace("<bpmn:task", "<bpmn:choreographyTask")
      .replace("</bpmn:task>", "</bpmn:choreographyTask>"),
    registry,
  );
  assert.ok(
    choreography.warnings.some((w) =>
      /non repris : ChoreographyTask/.test(w.message),
    ),
  );
  const quantity = await bpmnCodec.decode(
    xml.replace("<bpmn:task", '<bpmn:task startQuantity="2"'),
    registry,
  );
  assert.ok(
    quantity.warnings.some((w) => /ignorés : startQuantity/.test(w.message)),
  );
  await assert.rejects(
    () => bpmnCodec.decode('<!DOCTYPE x [<!ENTITY a "x">]>' + xml, registry),
    /DTD/,
  );
  await assert.rejects(
    () =>
      bpmnCodec.encode(
        addNode(createDocument(), registry, "core:activity", { x: 0, y: 0 }),
        registry,
      ),
    /pas une forme BPMN/,
  );
});
test("reject unsafe styles, orphan links, non-finite coordinates and duplicate IDs", () => {
  const d = process();
  assert.throws(
    () =>
      setElementStyle(d, d.nodes[0].id, { fill: "url(https://example.test)" }),
    /Couleur/,
  );
  assert.throws(
    () =>
      validateDocument(
        { ...d, edges: [{ ...d.edges[0], targetNodeId: "absent" }] },
        registry,
      ),
    /orphelin/,
  );
  assert.throws(
    () =>
      validateDocument(
        { ...d, nodes: [{ ...d.nodes[0], position: { x: Infinity, y: 0 } }] },
        registry,
      ),
    /Position/,
  );
  assert.throws(
    () =>
      validateDocument(
        { ...d, edges: [{ ...d.edges[0], id: d.nodes[0].id }] },
        registry,
      ),
    /dupliqué/,
  );
});
test("quick add works for each side without overlapping the source", () => {
  for (const side of ["top", "right", "bottom", "left"]) {
    const d = addNode(createDocument(), registry, "flowchart:process", {
      x: 0,
      y: 0,
    });
    const n = addAdjacent(
      d,
      registry,
      d.nodes[0].id,
      "flowchart:decision",
      side,
    );
    assert.equal(n.nodes.length, 2);
    assert.equal(n.edges.length, 1);
    assert.notDeepEqual(n.nodes[0].position, n.nodes[1].position);
  }
});

test("simple diagram XML exchanges labels, shapes, colors and references", async () => {
  const { diagramXmlCodec } = await import(
    "../packages/diagram-xml/dist/index.js"
  );
  let d = addNode(
    createDocument("Échange <Scalengi>"),
    registry,
    "core:activity",
    { x: 10, y: 20 },
    "A & B <texte>",
  );
  d = addAdjacent(d, registry, d.nodes[0].id, "flowchart:decision", "right");
  d = setElementStyle(d, d.nodes[0].id, {
    fill: "#ffeedd",
    stroke: "#123456",
    fontSize: 20,
    bold: true,
  });
  const xml = (await diagramXmlCodec.encode(d, registry)).value;
  const { value: decoded } = await diagramXmlCodec.decode(xml, registry);
  assert.equal(decoded.title, d.title);
  assert.deepEqual(
    decoded.nodes.map((n) => [n.id, n.shapeId, n.label, n.position, n.size]),
    d.nodes.map((n) => [n.id, n.shapeId, n.label, n.position, n.size]),
  );
  assert.equal(decoded.nodes[0].style.fill, "#ffeedd");
  assert.equal(decoded.nodes[0].style.bold, true);
  assert.equal(decoded.edges[0].sourceNodeId, d.edges[0].sourceNodeId);
  await assert.rejects(
    () => diagramXmlCodec.decode(xml.replace("html=0", "html=1"), registry),
    /HTML/,
  );
  await assert.rejects(
    () =>
      diagramXmlCodec.decode(
        "<mxfile><diagram>compressed</diagram></mxfile>",
        registry,
      ),
    /non compressé/,
  );
  await assert.rejects(
    () => diagramXmlCodec.decode("<!DOCTYPE x>" + xml, registry),
    /DTD/,
  );
});

test("saved BPMN fixture remains readable across codec changes", async () => {
  const { readFile } = await import("node:fs/promises");
  const xml = await readFile(
    new URL("./fixtures/process.bpmn", import.meta.url),
    "utf8",
  );
  const decoded = await bpmnCodec.decode(xml, registry);
  assert.equal(decoded.value.nodes.length, 8);
  assert.equal(decoded.value.edges.length, 7);
  const roundTrip = await bpmnCodec.decode(
    (await bpmnCodec.encode(decoded.value, registry)).value,
    registry,
  );
  assert.deepEqual(roundTrip.value, decoded.value);
});
