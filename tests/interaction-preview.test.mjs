import test from "node:test";
import assert from "node:assert/strict";
import {
  createDocument,
  addNode,
  createRegistryFromLibraries,
  receiveInteractionPreview,
  visibleInteractionNodes,
} from "../packages/core/dist/index.js";
import { bundledLibraries } from "../packages/libraries/dist/index.js";
const registry = createRegistryFromLibraries(bundledLibraries);
const document = addNode(
  createDocument(),
  registry,
  "core:activity",
  { x: 0, y: 0 },
  "A",
);
const original = JSON.stringify(document);
const node = document.nodes[0];
const event = {
  protocolVersion: 1,
  documentId: document.id,
  gestureId: "gesture-1",
  sequence: 1,
  phase: "update",
  kind: "move",
  nodes: [{ id: node.id, position: { x: 140, y: 70 }, size: node.size }],
};
test("live geometry is visible before commit and never changes the saved diagram", () => {
  const preview = receiveInteractionPreview(undefined, event, document, 100);
  assert.equal(
    visibleInteractionNodes(preview, document, 200)[0].position.x,
    140,
  );
  assert.equal(JSON.stringify(document), original);
  event.nodes[0].position.x = 141;
  assert.equal(preview.event.nodes[0].position.x, 140);
  event.nodes[0].position.x = 140;
});
test("duplicates cannot renew expiry and reordered packets cannot revive cancelled gestures", () => {
  const first = receiveInteractionPreview(undefined, event, document, 100);
  assert.equal(receiveInteractionPreview(first, event, document, 2000), first);
  assert.equal(visibleInteractionNodes(first, document, 2100).length, 0);
  const stopped = receiveInteractionPreview(
    first,
    { ...event, sequence: 3, phase: "cancel" },
    document,
    300,
  );
  assert.equal(
    receiveInteractionPreview(
      stopped,
      { ...event, sequence: 2 },
      document,
      400,
    ),
    stopped,
  );
  assert.equal(visibleInteractionNodes(stopped, document, 401).length, 0);
});
test("final preview bridges commit latency and disappears when authoritative geometry arrives", () => {
  const preview = receiveInteractionPreview(
    undefined,
    { ...event, phase: "commit" },
    document,
    100,
  );
  assert.equal(visibleInteractionNodes(preview, document, 150).length, 1);
  const committed = {
    ...document,
    nodes: document.nodes.map((n) => ({
      ...n,
      position: event.nodes[0].position,
    })),
  };
  assert.equal(visibleInteractionNodes(preview, committed, 200).length, 0);
  assert.equal(
    visibleInteractionNodes(preview, { ...document, nodes: [] }, 200).length,
    0,
  );
});
test("invalid geometry and cross-document previews are rejected", () => {
  for (const bad of [
    { ...event, documentId: "other" },
    { ...event, sequence: -1 },
    { ...event, nodes: [...event.nodes, ...event.nodes] },
    {
      ...event,
      nodes: [{ ...event.nodes[0], position: { x: Infinity, y: 0 } }],
    },
  ])
    assert.throws(() =>
      receiveInteractionPreview(undefined, bad, document, 100),
    );
});
