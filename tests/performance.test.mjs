import { test } from "node:test";
import assert from "node:assert/strict";
import {
  descendants,
  edgeVisual,
  createRegistryFromLibraries,
  validateDocument,
  exportDocument,
  importDocument,
  MAX_DOCUMENT_BYTES,
} from "../packages/core/dist/index.js";
import { bundledLibraries } from "../packages/libraries/dist/index.js";

test("dense documents round trip inside the unchanged byte limit without spending it on indentation", () => {
  const registry = createRegistryFromLibraries(bundledLibraries);
  const nodes = Array.from({ length: 10_000 }, (_, i) => ({
    id: `n${i}`,
    shapeId: "bpmn:task",
    label: `Activité ${i}`,
    position: { x: i * 20, y: 0 },
    size: { width: 140, height: 80 },
    properties: {},
  }));
  const edges = Array.from({ length: 29_997 }, (_, i) => ({
    id: `e${i}`,
    sourceNodeId: `n${i % 9999}`,
    targetNodeId: `n${(i % 9999) + 1}`,
    kind: "default",
    label: "",
    properties: {},
  }));
  const document = { schemaVersion: 1, id: "dense", title: "", nodes, edges };
  assert.ok(
    Buffer.byteLength(JSON.stringify(document, null, 2)) > MAX_DOCUMENT_BYTES,
  );
  const raw = exportDocument(document, registry);
  assert.ok(Buffer.byteLength(raw) <= MAX_DOCUMENT_BYTES);
  assert.deepEqual(importDocument(raw, registry), document);
  assert.throws(
    () =>
      exportDocument(
        {
          ...document,
          nodes: nodes.map((node) => ({ ...node, label: "x".repeat(300) })),
        },
        registry,
      ),
    /Document trop grand/,
  );
  assert.throws(
    () => importDocument(" ".repeat(MAX_DOCUMENT_BYTES + 1), registry),
    /Fichier trop grand/,
  );
});

test("descendants traverses a deep 10,000-shape tree without rescanning the document", () => {
  let visits = 0;
  const nodes = Array.from({ length: 10_000 }, (_, i) => ({
    id: `n${i}`,
    ...(i ? { parentId: `n${i - 1}` } : {}),
  }));
  const document = {
    nodes: {
      *[Symbol.iterator]() {
        for (const node of nodes) {
          visits++;
          yield node;
        }
      },
    },
  };
  const children = descendants(document, "n0");
  assert.equal(children.size, 9999);
  assert.equal(children.has("n9999"), true);
  assert.equal(visits, 10_000);
});

test("indexed relation visuals preserve BPMN pools, lanes, semantic kind and custom callbacks", () => {
  const registry = createRegistryFromLibraries(bundledLibraries);
  const node = (id, shapeId, parentId) => ({
    id,
    shapeId,
    ...(parentId ? { parentId } : {}),
    label: "",
    properties: {},
    position: { x: 0, y: 0 },
    size: { width: 140, height: 80 },
  });
  const nodes = [
    node("p1", "bpmn:pool"),
    node("p2", "bpmn:pool"),
    node("l1", "bpmn:lane", "p1"),
    node("t1", "bpmn:task", "l1"),
    node("t2", "bpmn:task", "p2"),
    node("t3", "bpmn:task", "p1"),
  ];
  const edges = [
    {
      id: "sequence",
      sourceNodeId: "t1",
      targetNodeId: "t3",
      kind: "default",
      label: "",
      properties: {},
    },
    {
      id: "message",
      sourceNodeId: "t1",
      targetNodeId: "t2",
      kind: "default",
      label: "",
      properties: {},
    },
  ];
  const document = validateDocument(
    { schemaVersion: 1, id: "indexed", title: "", nodes, edges },
    registry,
  );
  const index = new Map(nodes.map((n) => [n.id, n]));
  for (const edge of edges)
    assert.deepEqual(
      edgeVisual(document, edge, registry, index),
      edgeVisual(document, edge, registry),
    );
  // Prove that the shared index is also used inside the BPMN callback.
  const indexed = {
    ...document,
    nodes: new Proxy(nodes, {
      get(target, key, receiver) {
        if (key === "find") throw new Error("Array scan");
        return Reflect.get(target, key, receiver);
      },
    }),
  };
  assert.deepEqual(edgeVisual(indexed, edges[1], registry, index), {
    line: "dashed",
    start: "circle",
    end: "arrow",
  });
  assert.deepEqual(edgeVisual(indexed, edges[0], registry, index), {
    line: "solid",
    end: "filled-arrow",
  });
});
