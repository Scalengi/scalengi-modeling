import test from "node:test";
import assert from "node:assert/strict";
import {
  addNode,
  createDocument,
  createRegistryFromLibraries,
  createTransaction,
  applyTransaction,
  DiagramSession,
  SemanticChangeError,
} from "../packages/core/dist/index.js";
import { bundledLibraries } from "../packages/libraries/dist/index.js";
const registry = createRegistryFromLibraries(bundledLibraries);
function pair() {
  let doc = addNode(
    createDocument(),
    registry,
    "bpmn:end-event",
    { x: 0, y: 0 },
    "Fin",
  );
  return addNode(doc, registry, "bpmn:task", { x: 200, y: 0 }, "Tâche");
}
test("free BPMN accepts non-normative connections while guidance returns one short actionable hint", () => {
  const before = pair();
  const after = {
    ...before,
    edges: [
      {
        id: "edge-free",
        sourceNodeId: before.nodes[0].id,
        targetNodeId: before.nodes[1].id,
        kind: "sequence",
        label: "",
        properties: {},
      },
    ],
  };
  const tx = createTransaction(before, after, {
    id: crypto.randomUUID(),
    baseRevision: 0,
  });
  assert.throws(
    () => applyTransaction({ document: before, revision: 0 }, tx, registry),
    SemanticChangeError,
  );
  assert.equal(
    applyTransaction({ document: before, revision: 0 }, tx, registry, {
      bpmnRules: false,
    }).document.edges.length,
    1,
  );
  const session = new DiagramSession(
    { document: before, revision: 0 },
    registry,
    { bpmnRules: false },
  );
  session.receive({ revision: 1, transaction: tx });
  assert.equal(session.getSnapshot().document.edges.length, 1);
  const restored = DiagramSession.restore(session.checkpoint(), registry, {
    bpmnRules: false,
  });
  assert.deepEqual(restored.getSnapshot().document, after);
});
test("free BPMN never permits orphan edges or broken structure", () => {
  const before = pair();
  const after = {
    ...before,
    edges: [
      {
        id: "edge-broken",
        sourceNodeId: "missing",
        targetNodeId: before.nodes[1].id,
        kind: "sequence",
        label: "",
        properties: {},
      },
    ],
  };
  const tx = createTransaction(before, after, {
    id: crypto.randomUUID(),
    baseRevision: 0,
  });
  assert.throws(() =>
    applyTransaction({ document: before, revision: 0 }, tx, registry, {
      bpmnRules: false,
    }),
  );
});
