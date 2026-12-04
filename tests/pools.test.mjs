import test from "node:test";
import assert from "node:assert/strict";
import {
  addNode,
  addPartition,
  renameNode,
  createDocument,
  createRegistryFromLibraries,
  connectNodes,
  moveNode,
  removeNode,
  assignContainer,
  adoptNode,
  validateDocument,
  exportDocument,
  importDocument,
} from "../packages/core/dist/index.js";
import { bundledLibraries } from "../packages/libraries/dist/index.js";
import { bpmnCodec, prepareBpmnExport } from "../packages/bpmn/dist/index.js";
export const registry = createRegistryFromLibraries(bundledLibraries);
export function collaboration() {
  let d = createDocument("Collaboration BPMN");
  d = addNode(d, registry, "bpmn:pool", { x: 0, y: 0 }, "Commande");
  const poolA = d.nodes.at(-1).id;
  d = addPartition(d, registry, poolA);
  d = renameNode(d, d.nodes.at(-1).id, "Équipe");
  const lane = d.nodes.at(-1).id;
  d = addNode(d, registry, "bpmn:user-task", { x: 148, y: 44 }, "Contrôler");
  const taskA = d.nodes.at(-1).id;
  d = addNode(d, registry, "bpmn:task", { x: 330, y: 44 }, "Valider");
  const taskA2 = d.nodes.at(-1).id;
  d = addNode(d, registry, "bpmn:pool", { x: 0, y: 400 }, "Livraison");
  const poolB = d.nodes.at(-1).id;
  d = addNode(d, registry, "bpmn:service-task", { x: 96, y: 460 }, "Expédier");
  const taskB = d.nodes.at(-1).id;
  d = connectNodes(d, taskA, taskA2);
  d = connectNodes(d, taskA2, taskB);
  return { d, poolA, poolB, lane, taskA, taskA2, taskB };
}
test("pool/lanes adopt nodes, move their contents and persist membership", () => {
  const { d, poolA, lane, taskA } = collaboration();
  assert.equal(d.nodes.find((n) => n.id === lane).parentId, poolA);
  assert.equal(d.nodes.find((n) => n.id === taskA).parentId, lane);
  const moved = moveNode(d, poolA, { x: 50, y: 80 });
  assert.deepEqual(moved.nodes.find((n) => n.id === taskA).position, {
    x: 198,
    y: 124,
  });
  assert.deepEqual(
    importDocument(exportDocument(moved, registry), registry),
    moved,
  );
  const outside = adoptNode(
    moveNode(d, taskA, { x: 1000, y: 1000 }),
    registry,
    taskA,
  );
  assert.equal(outside.nodes.find((n) => n.id === taskA).parentId, undefined);
  const reparent = assignContainer(outside, registry, taskA, poolA);
  assert.equal(reparent.nodes.find((n) => n.id === taskA).parentId, poolA);
  const removed = removeNode(d, poolA);
  assert.equal(
    removed.nodes.some((n) => n.id === taskA),
    false,
  );
  validateDocument(removed, registry);
  assert.throws(
    () => addNode(createDocument(), registry, "bpmn:lane", { x: 0, y: 0 }),
    /couloir/,
  );
});
test("collaboration pools, lane membership, sequence and message flows round trip", async () => {
  const { d } = collaboration();
  const xml = (await bpmnCodec.encode(d, registry)).value;
  assert.match(xml, /<bpmn:collaboration/);
  assert.match(xml, /<bpmn:participant/);
  assert.match(xml, /<bpmn:lane /);
  assert.match(xml, /<bpmn:flowNodeRef>/);
  assert.match(xml, /<bpmn:messageFlow/);
  const decoded = (await bpmnCodec.decode(xml, registry)).value;
  assert.equal(
    decoded.nodes.filter((n) => n.shapeId === "bpmn:pool").length,
    2,
  );
  const task = decoded.nodes.find((n) => n.label === "Contrôler"),
    lane = decoded.nodes.find((n) => n.label === "Équipe");
  assert.equal(task.parentId, lane.id);
  assert.deepEqual(
    decoded.edges.map((e) => e.kind),
    ["sequence", "message"],
  );
  assert.equal(
    (
      await bpmnCodec.decode(
        (await bpmnCodec.encode(decoded, registry)).value,
        registry,
      )
    ).value.nodes.length,
    d.nodes.length,
  );
});
test("BPMN properties are semantic XML, not discarded custom style data", async () => {
  const { d, taskA, poolA } = collaboration();
  const enriched = {
    ...d,
    edges: d.edges.filter(
      (e) => e.sourceNodeId !== taskA && e.targetNodeId !== taskA,
    ),
    nodes: d.nodes.map((n) =>
      n.id === taskA
        ? {
            ...n,
            properties: {
              "bpmn:documentation": "Contrôle & validation",
              "bpmn:loop": "standard",
              "bpmn:loopExpression": "retry < 3",
              "bpmn:testBefore": true,
              "bpmn:isForCompensation": true,
            },
          }
        : n.id === poolA
          ? {
              ...n,
              properties: {
                "bpmn:processName": "Processus commandes",
                "bpmn:processDocumentation": "Description du processus",
              },
            }
          : n,
    ),
  };
  const xml = (await bpmnCodec.encode(enriched, registry)).value;
  assert.match(xml, /standardLoopCharacteristics/);
  assert.match(xml, /loopCondition/);
  const decoded = (await bpmnCodec.decode(xml, registry)).value;
  assert.deepEqual(
    decoded.nodes.find((n) => n.label === "Contrôler").properties,
    enriched.nodes.find((n) => n.id === taskA).properties,
  );
  assert.equal(
    decoded.nodes.find((n) => n.label === "Commande").properties[
      "bpmn:processDocumentation"
    ],
    "Description du processus",
  );
});
test("explicit sequence flows cannot cross processes; message flows cannot stay in one process", async () => {
  const { d } = collaboration();
  await assert.rejects(
    () =>
      bpmnCodec.encode(
        {
          ...d,
          edges: d.edges.map((e, i) =>
            i === 1 ? { ...e, kind: "sequence" } : e,
          ),
        },
        registry,
      ),
    /même pool/,
  );
  await assert.rejects(
    () =>
      bpmnCodec.encode(
        {
          ...d,
          edges: d.edges.map((e, i) =>
            i === 0 ? { ...e, kind: "message" } : e,
          ),
        },
        registry,
      ),
    /flux de séquence/,
  );
});
test("mixed projection is explicit, removes external links, and leaves source intact", async () => {
  const { d, taskA } = collaboration();
  let mixed = addNode(
    d,
    registry,
    "core:note",
    { x: 900, y: 0 },
    "Note hors BPMN",
  );
  mixed = connectNodes(mixed, taskA, mixed.nodes.at(-1).id);
  const original = JSON.stringify(mixed),
    projected = prepareBpmnExport(mixed, registry);
  assert.equal(projected.excludedNodeIds.length, 1);
  assert.equal(projected.excludedEdgeIds.length, 1);
  assert.equal(JSON.stringify(mixed), original);
  await assert.rejects(
    () => bpmnCodec.encode(mixed, registry),
    /pas une forme BPMN/,
  );
  await bpmnCodec.encode(projected.document, registry);
});
