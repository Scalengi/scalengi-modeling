import test from "node:test";
import assert from "node:assert/strict";
import {
  createDocument,
  addNode,
  connectNodes,
  createRegistryFromLibraries,
  placeDocument,
} from "../packages/core/dist/index.js";
import { bundledLibraries } from "../packages/libraries/dist/index.js";
const registry = createRegistryFromLibraries(bundledLibraries);

function pair(title, x) {
  let doc = addNode(createDocument(title), registry, "bpmn:task", { x, y: 40 });
  doc = addNode(doc, registry, "bpmn:task", { x: x + 240, y: 40 });
  doc = connectNodes(doc, doc.nodes[0].id, doc.nodes[1].id);
  doc.edges[0].waypoints = [{ x: x + 200, y: 200 }];
  return doc;
}

test("replace keeps the canvas identity and swaps its content", () => {
  const base = pair("Canevas", 0),
    imported = pair("Fichier", 500);
  const next = placeDocument(base, imported, registry, "replace");
  assert.equal(next.id, base.id);
  assert.equal(next.title, "Canevas");
  assert.deepEqual(next.nodes, imported.nodes);
  assert.deepEqual(next.edges, imported.edges);
});

test("beside lands to the right with fresh identifiers", () => {
  const base = pair("Canevas", 0),
    imported = pair("Fichier", -300);
  const next = placeDocument(base, imported, registry, "beside", { gap: 100 });
  assert.equal(next.id, base.id);
  assert.equal(next.nodes.length, 4);
  assert.equal(next.edges.length, 2);
  const right = Math.max(...base.nodes.map((n) => n.position.x + n.size.width));
  const added = next.nodes.slice(2);
  assert.equal(Math.min(...added.map((n) => n.position.x)), right + 100);
  assert.equal(added[0].position.y, 40);
  const ids = new Set([...base.nodes, ...base.edges].map((e) => e.id));
  assert.ok(added.every((n) => !ids.has(n.id)));
  // The link and its bend point follow the shapes.
  const edge = next.edges[1];
  assert.equal(edge.sourceNodeId, added[0].id);
  assert.equal(edge.targetNodeId, added[1].id);
  assert.equal(
    edge.waypoints[0].x - added[0].position.x,
    imported.edges[0].waypoints[0].x - imported.nodes[0].position.x,
  );
});

test("beside keeps containment inside the imported pool", () => {
  let imported = addNode(createDocument("Pool"), registry, "bpmn:pool", {
    x: 0,
    y: 0,
  });
  imported = addNode(imported, registry, "bpmn:task", { x: 80, y: 40 });
  imported.nodes[1].parentId = imported.nodes[0].id;
  const next = placeDocument(pair("Canevas", 0), imported, registry, "beside");
  const [pool, task] = next.nodes.slice(2);
  assert.equal(task.parentId, pool.id);
  assert.equal(task.position.x - pool.position.x, 80);
});

test("an empty canvas receives the import where it was drawn", () => {
  const imported = pair("Fichier", 300);
  const next = placeDocument(
    createDocument("Vide"),
    imported,
    registry,
    "beside",
  );
  assert.deepEqual(
    next.nodes.map((n) => n.position),
    imported.nodes.map((n) => n.position),
  );
});
