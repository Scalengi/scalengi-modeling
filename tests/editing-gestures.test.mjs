import test from "node:test";
import assert from "node:assert/strict";
import {
  addNode,
  connectNodes,
  createDocument,
  createRegistryFromLibraries,
} from "../packages/core/dist/index.js";
import { bundledLibraries } from "../packages/libraries/dist/index.js";
import {
  BORDER_INNER_PX,
  BORDER_OUTER_PX,
  borderAt,
} from "../packages/react/dist/hover-zones.js";
import { freePlace } from "../packages/react/dist/free-place.js";
import { deleteElements } from "../packages/react/dist/node-changes.js";

const registry = createRegistryFromLibraries(bundledLibraries);
const draw = (...shapes) =>
  shapes.reduce(
    (doc, [shape, x, y]) => addNode(doc, registry, shape, { x, y }, shape),
    createDocument("Gestes"),
  );
const borderIn = (doc, point, zoom) =>
  borderAt(
    doc,
    registry,
    point,
    BORDER_OUTER_PX / zoom,
    BORDER_INNER_PX / zoom,
  );

test("a neighbour's link zone never reaches inside another shape", () => {
  const doc = draw(["core:activity", 0, 0]);
  const { width, height } = doc.nodes[0].size;
  const beside = addNode(doc, registry, "core:activity", {
    x: width + 10,
    y: 0,
  });
  const [first, second] = beside.nodes;
  const middle = { x: width / 2, y: height / 2 };
  // From close up to the smallest zoom, the middle moves the shape.
  for (const zoom of [3, 1, 0.5, 0.3, 0.15])
    assert.equal(borderIn(beside, middle, zoom), undefined, `zoom ${zoom}`);
  // Its own outline still starts a link, and so does the gap between them.
  const edge = { x: width - 2, y: height / 2 };
  assert.equal(borderIn(beside, edge, 0.3)?.id, first.id);
  assert.equal(
    borderIn(beside, { x: width + 9, y: height / 2 }, 1)?.id,
    second.id,
  );
});

test("a small shape lying on another one keeps its link zone", () => {
  const doc = draw(["bpmn:task", 0, 0], ["bpmn:boundary-timer", 40, -18]);
  const event = doc.nodes.find((n) => n.attachedToId);
  assert.ok(event);
  const below = {
    x: event.position.x + event.size.width / 2,
    y: event.position.y + event.size.height + 6,
  };
  assert.equal(borderIn(doc, below, 1)?.id, event.id);
});

const visible = { x: -600, y: -400, width: 1200, height: 800 };
function addMany(shapeId, count, start = createDocument("Ajouts")) {
  const { width, height } = registry.get(shapeId).defaultSize;
  let doc = start;
  for (let i = 0; i < count; i++)
    doc = addNode(
      doc,
      registry,
      shapeId,
      freePlace(
        doc,
        registry,
        shapeId,
        { x: -width / 2, y: -height / 2 },
        visible,
      ),
    );
  return doc;
}
const crossing = (a, b) =>
  a.position.x < b.position.x + b.size.width &&
  b.position.x < a.position.x + a.size.width &&
  a.position.y < b.position.y + b.size.height &&
  b.position.y < a.position.y + a.size.height;

test("shapes added in a row take free places of the visible canvas", () => {
  const { nodes } = addMany("core:activity", 9);
  const { width, height } = nodes[0].size;
  assert.deepEqual(nodes[0].position, { x: -width / 2, y: -height / 2 });
  assert.ok(nodes[1].position.x > nodes[0].position.x);
  for (const [i, a] of nodes.entries()) {
    assert.ok(a.position.x >= visible.x && a.position.y >= visible.y);
    assert.ok(a.position.x + width <= visible.x + visible.width);
    assert.ok(a.position.y + height <= visible.y + visible.height);
    for (const b of nodes.slice(i + 1)) assert.equal(crossing(a, b), false);
  }
});

test("a full canvas shifts new shapes instead of hiding the previous one", () => {
  const { nodes } = addMany("core:activity", 60);
  const places = new Set(
    nodes.map(({ position }) => `${position.x},${position.y}`),
  );
  assert.equal(places.size, 60);
});

test("a shape added inside a pool stays in that pool; a pool may cover shapes", () => {
  const pool = registry.get("bpmn:pool").defaultSize;
  let doc = addNode(createDocument("Pool"), registry, "bpmn:pool", {
    x: -pool.width / 2,
    y: -pool.height / 2,
  });
  doc = addMany("bpmn:task", 3, doc);
  for (const node of doc.nodes.slice(1))
    assert.equal(node.parentId, doc.nodes[0].id);
  const wanted = { x: -pool.width / 2, y: -pool.height / 2 };
  const tasks = addMany("bpmn:task", 1);
  assert.deepEqual(
    freePlace(tasks, registry, "bpmn:pool", wanted, visible),
    wanted,
  );
});

test("deleting shapes takes their links and contents, and leaves locked elements", () => {
  let doc = draw(
    ["core:activity", 0, 0],
    ["core:activity", 300, 0],
    ["core:activity", 600, 0],
  );
  const [a, b, c] = doc.nodes.map((n) => n.id);
  doc = connectNodes(connectNodes(doc, a, b), b, c);
  const links = doc.edges.map((e) => e.id);
  const next = deleteElements(doc, () => true, [b], links);
  assert.deepEqual(
    next.nodes.map((n) => n.id),
    [a, c],
  );
  assert.equal(next.edges.length, 0);
  assert.equal(
    deleteElements(doc, () => false, [b], links),
    doc,
  );
  assert.equal(
    deleteElements(doc, (id) => id !== b, [b], [links[0]]).nodes.length,
    3,
  );
  const pool = draw(["bpmn:pool", 0, 0], ["bpmn:task", 200, 60]);
  assert.ok(pool.nodes[1].parentId);
  const both = pool.nodes.map((n) => n.id);
  assert.equal(deleteElements(pool, () => true, both, []).nodes.length, 0);
});
