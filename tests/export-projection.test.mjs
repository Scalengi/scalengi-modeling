import test from "node:test";
import assert from "node:assert/strict";
import {
  createDocument,
  addNode,
  connectNodes,
  createRegistryFromLibraries,
  projectForCodec,
  jsonCodec,
} from "../packages/core/dist/index.js";
import { bundledLibraries } from "../packages/libraries/dist/index.js";
import { bpmnCodec, prepareBpmnExport } from "../packages/bpmn/dist/index.js";
import { archimateCodec } from "../packages/archimate/dist/index.js";
import { diagramXmlCodec } from "../packages/diagram-xml/dist/index.js";
const registry = createRegistryFromLibraries(bundledLibraries);

function mixed() {
  let doc = createDocument("Mixte");
  doc = addNode(doc, registry, "bpmn:start-event", { x: 0, y: 0 });
  doc = addNode(doc, registry, "bpmn:task", { x: 120, y: 0 }, "Traiter");
  doc = addNode(doc, registry, "archimate:role", { x: 0, y: 200 }, "Client");
  doc = addNode(doc, registry, "flowchart:process", { x: 240, y: 200 }, "Note");
  const [start, task, role, step] = doc.nodes.map((n) => n.id);
  doc = connectNodes(doc, start, task);
  // A cross-library link, as the free linking tool allows.
  doc = {
    ...doc,
    edges: [
      ...doc.edges,
      {
        id: "cross",
        sourceNodeId: task,
        targetNodeId: role,
        kind: "default",
        label: "",
        properties: {},
      },
    ],
  };
  return { doc, start, task, role, step };
}

test("BPMN export keeps only standard elements and the flows between them", async () => {
  const { doc, start, task, role, step } = mixed();
  const projection = prepareBpmnExport(doc, registry);
  assert.deepEqual(
    projection.document.nodes.map((n) => n.id),
    [start, task],
  );
  assert.deepEqual(projection.excludedNodeIds, [role, step]);
  assert.deepEqual(projection.excludedEdgeIds, ["cross"]);
  // The full document is refused, the projection exports and reads back.
  await assert.rejects(() => bpmnCodec.encode(doc, registry));
  const xml = (await bpmnCodec.encode(projection.document, registry)).value;
  const back = (await bpmnCodec.decode(xml, registry)).value;
  assert.deepEqual(
    back.nodes.map((n) => [n.shapeId, n.label]),
    [
      ["bpmn:start-event", ""],
      ["bpmn:task", "Traiter"],
    ],
  );
  assert.equal(back.edges.length, 1);
});

test("each format carries its own library; JSON carries everything", () => {
  const { doc, start, task, role, step } = mixed();
  const ids = (codec) =>
    projectForCodec(doc, registry, codec).document.nodes.map((n) => n.id);
  assert.deepEqual(ids(jsonCodec), [start, task, role, step]);
  assert.deepEqual(ids(archimateCodec), [role]);
  assert.deepEqual(ids(diagramXmlCodec), [step]);
  const empty = createDocument();
  assert.equal(
    projectForCodec(empty, registry, bpmnCodec).document.nodes.length,
    0,
  );
});

test("lanes stay in their pool; nodes leave a dropped container", () => {
  let doc = createDocument();
  doc = addNode(doc, registry, "bpmn:pool", { x: 0, y: 0 });
  const pool = doc.nodes[0].id;
  doc = addNode(doc, registry, "bpmn:task", { x: 80, y: 40 });
  doc.nodes[1].parentId = pool;
  const projected = projectForCodec(doc, registry, bpmnCodec).document;
  assert.equal(projected.nodes[1].parentId, pool);
  // A simple shape whose container is not carried loses its parent.
  const shapes = {
    nodes: [
      {
        id: "outer",
        shapeId: "flowchart:process",
        label: "",
        position: { x: 0, y: 0 },
        size: { width: 10, height: 10 },
        properties: {},
        parentId: "missing-container",
      },
    ],
    edges: [],
  };
  const lonely = projectForCodec(
    { ...createDocument(), ...shapes },
    registry,
    diagramXmlCodec,
  ).document.nodes[0];
  assert.equal(lonely.parentId, undefined);
});

const foreign = `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:bpmndi="http://www.omg.org/spec/BPMN/20100524/DI" xmlns:dc="http://www.omg.org/spec/DD/20100524/DC" xmlns:di="http://www.omg.org/spec/DD/20100524/DI" xmlns:vendor="https://example.com/vendor" xmlns:color="http://www.omg.org/spec/BPMN/non-normative/color/1.0" id="Definitions_1" targetNamespace="https://example.org/modeling/fixture" exporter="Another modeler" exporterVersion="5.0" vendor:executionPlatform="Engine" vendor:executionPlatformVersion="8.4">
  <bpmn:process id="Process_1" isExecutable="true">
    <bpmn:startEvent id="Start_1"><bpmn:outgoing>Flow_1</bpmn:outgoing></bpmn:startEvent>
    <bpmn:serviceTask id="Task_1" name="Facturer"><bpmn:extensionElements><vendor:taskDefinition type="billing" /></bpmn:extensionElements><bpmn:incoming>Flow_1</bpmn:incoming></bpmn:serviceTask>
    <bpmn:sequenceFlow id="Flow_1" sourceRef="Start_1" targetRef="Task_1" />
  </bpmn:process>
  <bpmndi:BPMNDiagram id="Diagram_1"><bpmndi:BPMNPlane id="Plane_1" bpmnElement="Process_1">
    <bpmndi:BPMNShape id="S1" bpmnElement="Start_1" color:border-color="#000"><dc:Bounds x="100" y="100" width="36" height="36" /></bpmndi:BPMNShape>
    <bpmndi:BPMNShape id="S2" bpmnElement="Task_1"><dc:Bounds x="200" y="80" width="100" height="80" /><bpmndi:BPMNLabel /></bpmndi:BPMNShape>
    <bpmndi:BPMNEdge id="E1" bpmnElement="Flow_1"><di:waypoint x="136" y="118" /><di:waypoint x="200" y="120" /></bpmndi:BPMNEdge>
  </bpmndi:BPMNPlane></bpmndi:BPMNDiagram>
</bpmn:definitions>`;

test("files from other modelers import without their extensions, quietly, not refused", async () => {
  const { value, warnings } = await bpmnCodec.decode(foreign, registry);
  assert.deepEqual(
    value.nodes.map((n) => [n.shapeId, n.label]),
    [
      ["bpmn:start-event", ""],
      ["bpmn:service-task", "Facturer"],
    ],
  );
  assert.equal(value.edges.length, 1);
  // What belongs to the tool that wrote the file (execution platform,
  // extensions, an executable flag) is left out without a message.
  assert.deepEqual(warnings, []);
  // A BPMN element without a drawing is named, never silently dropped.
  const undrawn = await bpmnCodec.decode(
    foreign.replace(
      "<bpmn:sequenceFlow",
      '<bpmn:transaction id="Tx_1" /><bpmn:sequenceFlow',
    ),
    registry,
  );
  assert.ok(
    undrawn.warnings.some((w) =>
      /non repris : Transaction \(1\)/.test(w.message),
    ),
  );
});
