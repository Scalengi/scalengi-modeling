import test from "node:test";
import assert from "node:assert/strict";
import {
  createDocument,
  addNode,
  addAdjacent,
  connectElements,
  connectNodes,
  createRegistryFromLibraries,
  createTransaction,
  applyTransaction,
  moveNode,
  followMovedNodes,
  followWaypoints,
  nearestOutlinePoint,
  outlineIntersection,
  outlineDistance,
  routeLink,
  moveOrthogonalSegment,
  updateEdgeRoute,
  validateDocument,
  portAnchor,
} from "../packages/core/dist/index.js";
import { bundledLibraries } from "../packages/libraries/dist/index.js";
import { bpmnCodec } from "../packages/bpmn/dist/index.js";
import { alignmentSnap } from "../packages/react/dist/alignment.js";
import { snapToGuides } from "../packages/react/dist/node-changes.js";

const registry = createRegistryFromLibraries(bundledLibraries);
const box = (x, y, width = 100, height = 60) => ({ x, y, width, height });
const rect = (b) => ({ bounds: b, outline: "rect" });

function twoTasks() {
  let doc = createDocument("Liens");
  doc = addNode(doc, registry, "bpmn:task", { x: 0, y: 0 });
  doc = addNode(doc, registry, "bpmn:task", { x: 400, y: 0 });
  return { doc, a: doc.nodes[0].id, b: doc.nodes[1].id };
}

test("floating ends leave each outline toward the other shape", () => {
  const point = outlineIntersection(rect(box(0, 0)), { x: 500, y: 30 });
  assert.deepEqual(point, { x: 100, y: 30 });
  const ellipse = outlineIntersection(
    { bounds: box(0, 0, 40, 40), outline: "ellipse" },
    { x: 20, y: 500 },
  );
  assert.deepEqual(ellipse, { x: 20, y: 40 });
  const diamond = outlineIntersection(
    { bounds: box(0, 0, 50, 50), outline: "diamond" },
    { x: -100, y: 25 },
  );
  assert.deepEqual(diamond, { x: 0, y: 25 });
});

test("precise anchors snap to the nearest outline point, inside or outside", () => {
  assert.deepEqual(nearestOutlinePoint(rect(box(0, 0)), { x: 30, y: 4 }), {
    x: 30,
    y: 0,
  });
  assert.deepEqual(nearestOutlinePoint(rect(box(0, 0)), { x: 130, y: 20 }), {
    x: 100,
    y: 20,
  });
});

test("routes: straight, orthogonal and curved links keep their ends on the outlines", () => {
  const source = { shape: rect(box(0, 0)) };
  const target = { shape: rect(box(300, 200)) };
  const straight = routeLink(source, target, [], "straight");
  assert.equal(straight.points.length, 2);
  const orthogonal = routeLink(source, target, [], "smoothstep");
  for (let i = 1; i < orthogonal.points.length; i += 1) {
    const [p, q] = [orthogonal.points[i - 1], orthogonal.points[i]];
    assert.ok(
      p.x === q.x || p.y === q.y,
      "every segment is horizontal or vertical",
    );
  }
  const bent = routeLink(source, target, [{ x: 50, y: 300 }], "default");
  assert.deepEqual(bent.points[1], { x: 50, y: 300 });
  assert.match(bent.path, /^M.* C/);
  // A floating end slides along the side level with the next bend point.
  const level = routeLink(
    source,
    target,
    [
      { x: 200, y: 40 },
      { x: 200, y: 230 },
    ],
    "smoothstep",
  );
  assert.deepEqual(level.points[0], { x: 100, y: 40 });
});

test("historical sides are read as the middle of that side", () => {
  assert.deepEqual(portAnchor("right"), { x: 1, y: 0.5 });
  assert.equal(portAnchor(undefined), undefined);
});

test("dragging an orthogonal segment returns bend points and keeps the route orthogonal", () => {
  const route = routeLink(
    { shape: rect(box(0, 0)) },
    { shape: rect(box(300, 200)) },
    [],
    "smoothstep",
  );
  const middle = route.points.findIndex(
    (p, i) => i < route.points.length - 1 && p.x === route.points[i + 1].x,
  );
  const waypoints = moveOrthogonalSegment(route.points, middle, 40);
  const moved = routeLink(
    { shape: rect(box(0, 0)) },
    { shape: rect(box(300, 200)) },
    waypoints,
    "smoothstep",
  );
  for (let i = 1; i < moved.points.length; i += 1) {
    const [p, q] = [moved.points[i - 1], moved.points[i]];
    assert.ok(Math.abs(p.x - q.x) < 0.6 || Math.abs(p.y - q.y) < 0.6);
  }
  assert.ok(moved.points.some((p) => p.x === route.points[middle].x + 40));
});

test("links can float or sit on precise points, and route edits are validated", () => {
  const { doc, a, b } = twoTasks();
  const floating = connectElements(doc, { sourceNodeId: a, targetNodeId: b });
  assert.equal(floating.edges.length, 1);
  assert.equal(floating.edges[0].sourceAnchor, undefined);
  assert.equal(
    connectElements(floating, { sourceNodeId: a, targetNodeId: b }),
    floating,
  );
  const precise = connectElements(doc, {
    sourceNodeId: a,
    targetNodeId: b,
    targetAnchor: { x: 0, y: 0.25 },
  });
  assert.deepEqual(precise.edges[0].targetAnchor, { x: 0, y: 0.25 });
  const id = precise.edges[0].id;
  const bent = updateEdgeRoute(precise, id, {
    waypoints: [{ x: 200, y: 150 }],
    targetAnchor: null,
  });
  assert.deepEqual(bent.edges[0].waypoints, [{ x: 200, y: 150 }]);
  assert.equal(bent.edges[0].targetAnchor, undefined);
  validateDocument(bent, registry);
  assert.throws(() =>
    updateEdgeRoute(bent, id, { sourceAnchor: { x: 2, y: 0 } }),
  );
  assert.throws(() => updateEdgeRoute(bent, id, { targetNodeId: a }));
  assert.throws(() =>
    validateDocument(
      { ...bent, edges: [{ ...bent.edges[0], waypoints: [{ x: "1", y: 2 }] }] },
      registry,
    ),
  );
  assert.throws(() =>
    validateDocument(
      {
        ...bent,
        edges: [{ ...bent.edges[0], sourceAnchor: { x: 0.5, y: 0.5, z: 1 } }],
      },
      registry,
    ),
  );
  const tooMany = Array.from({ length: 65 }, (_, i) => ({ x: i, y: i }));
  assert.throws(() => updateEdgeRoute(bent, id, { waypoints: tooMany }));
});

test("changing an end drops its historical side; clearing restores the automatic route", () => {
  const { doc, a, b } = twoTasks();
  const legacy = connectNodes(doc, a, b, "right", "left");
  const id = legacy.edges[0].id;
  const moved = updateEdgeRoute(legacy, id, { sourceAnchor: { x: 0.5, y: 1 } });
  assert.equal(moved.edges[0].sourcePort, undefined);
  assert.equal(moved.edges[0].targetPort, "left");
  const reset = updateEdgeRoute(moved, id, {
    waypoints: null,
    sourceAnchor: null,
    targetAnchor: null,
  });
  assert.equal(reset.edges[0].targetPort, undefined);
  assert.equal(reset.edges[0].sourceAnchor, undefined);
});

test("quick add creates floating links", () => {
  let doc = createDocument("Ajout");
  doc = addNode(doc, registry, "bpmn:task", { x: 0, y: 0 });
  const next = addAdjacent(
    doc,
    registry,
    doc.nodes[0].id,
    "bpmn:task",
    "right",
  );
  assert.equal(next.edges[0].sourcePort, undefined);
  assert.equal(next.edges[0].targetPort, undefined);
});

test("route edits travel as field-level transactions", () => {
  const { doc, a, b } = twoTasks();
  const linked = connectElements(doc, { sourceNodeId: a, targetNodeId: b });
  const id = linked.edges[0].id;
  const bent = updateEdgeRoute(linked, id, {
    waypoints: [{ x: 200, y: 120 }],
    sourceAnchor: { x: 1, y: 0.2 },
  });
  const tx = createTransaction(linked, bent, {
    id: "tx-route",
    baseRevision: 3,
  });
  assert.deepEqual(tx.mutations.map((m) => m.path.join(".")).sort(), [
    "sourceAnchor",
    "waypoints",
  ]);
  const applied = applyTransaction(
    { revision: 3, document: linked },
    tx,
    registry,
  );
  assert.deepEqual(applied.document.edges[0], bent.edges[0]);
});

test("bend points follow when both ends move together, not when one end moves", () => {
  let doc = createDocument("Groupe");
  doc = addNode(doc, registry, "bpmn:pool", { x: 0, y: 0 });
  const pool = doc.nodes[0];
  doc = addNode(doc, registry, "bpmn:task", {
    x: pool.position.x + 80,
    y: pool.position.y + 40,
  });
  doc = addNode(doc, registry, "bpmn:task", {
    x: pool.position.x + 300,
    y: pool.position.y + 40,
  });
  const [, t1, t2] = doc.nodes;
  doc = connectElements(doc, { sourceNodeId: t1.id, targetNodeId: t2.id });
  doc = updateEdgeRoute(doc, doc.edges[0].id, {
    waypoints: [{ x: 250, y: 200 }],
  });
  if (t1.parentId === pool.id && t2.parentId === pool.id) {
    const moved = moveNode(doc, pool.id, {
      x: pool.position.x + 50,
      y: pool.position.y,
    });
    assert.deepEqual(moved.edges[0].waypoints, [{ x: 300, y: 200 }]);
  }
  const single = moveNode(doc, t1.id, {
    x: t1.position.x + 30,
    y: t1.position.y,
  });
  assert.deepEqual(single.edges[0].waypoints, [{ x: 250, y: 200 }]);
});

test("the centre of a round shape is inside it, never on its outline", () => {
  const circle = { bounds: box(0, 0, 56, 56), outline: "ellipse" };
  assert.equal(outlineDistance(circle, { x: 28, y: 28 }), -28);
  const wide = { bounds: box(0, 0, 100, 40), outline: "ellipse" };
  assert.deepEqual(nearestOutlinePoint(wide, { x: 50, y: 20 }), {
    x: 50,
    y: 0,
  });
  const tall = { bounds: box(0, 0, 40, 100), outline: "ellipse" };
  assert.deepEqual(nearestOutlinePoint(tall, { x: 20, y: 50 }), {
    x: 0,
    y: 50,
  });
});

test("straight and curved bends stretch when one end moves", () => {
  const bends = [
    { x: 100, y: 100 },
    { x: 200, y: 100 },
  ];
  const right = { x: 30, y: 0 },
    still = { x: 0, y: 0 };
  assert.deepEqual(followWaypoints(bends, still, right, "straight"), [
    { x: 110, y: 100 },
    { x: 220, y: 100 },
  ]);
  assert.deepEqual(followWaypoints(bends, right, right, "default"), [
    { x: 130, y: 100 },
    { x: 230, y: 100 },
  ]);
  assert.deepEqual(followWaypoints(bends, still, right, "smoothstep"), bends);

  let { doc, a, b } = twoTasks();
  doc = connectElements(doc, { sourceNodeId: a, targetNodeId: b });
  doc = updateEdgeRoute(doc, doc.edges[0].id, {
    waypoints: [{ x: 250, y: 200 }],
  });
  doc = {
    ...doc,
    edges: [{ ...doc.edges[0], style: { routing: "straight" } }],
  };
  const target = doc.nodes.find((n) => n.id === b);
  const moved = moveNode(doc, b, {
    x: target.position.x + 40,
    y: target.position.y + 20,
  });
  assert.deepEqual(moved.edges[0].waypoints, [{ x: 270, y: 210 }]);
  // Moving both ends one after the other adds up to a plain translation.
  const source = moved.nodes.find((n) => n.id === a);
  const both = moveNode(moved, a, {
    x: source.position.x + 40,
    y: source.position.y + 20,
  });
  assert.deepEqual(both.edges[0].waypoints, [{ x: 290, y: 220 }]);
  const group = followMovedNodes(
    doc,
    new Map([
      [a, { x: 40, y: 20 }],
      [b, { x: 40, y: 20 }],
    ]),
  );
  assert.deepEqual(group.edges[0].waypoints, [{ x: 290, y: 220 }]);
});

test("BPMN interchange writes the drawn route and reads bend points back", async () => {
  let doc = createDocument("Échange");
  doc = addNode(doc, registry, "bpmn:start-event", { x: 0, y: 100 });
  doc = addNode(doc, registry, "bpmn:task", { x: 300, y: 300 });
  doc = connectElements(doc, {
    sourceNodeId: doc.nodes[0].id,
    targetNodeId: doc.nodes[1].id,
  });
  doc = updateEdgeRoute(doc, doc.edges[0].id, {
    waypoints: [
      { x: 150, y: 118 },
      { x: 150, y: 330 },
    ],
  });
  const xml = (await bpmnCodec.encode(doc, registry)).value;
  assert.match(xml, /<di:waypoint x="150" y="118"/);
  const round = (await bpmnCodec.decode(xml, registry)).value;
  assert.deepEqual(round.edges[0].waypoints, [
    { x: 150, y: 118 },
    { x: 150, y: 330 },
  ]);
  // The route comes back point for point: precise ends, square segments
  // that stay orthogonal.
  assert.equal(round.edges[0].style?.routing, undefined);
  assert.ok(round.edges[0].sourceAnchor && round.edges[0].targetAnchor);
  const again = (await bpmnCodec.encode(round, registry)).value;
  const points = (s) =>
    [...s.matchAll(/<di:waypoint x="([\d.]+)" y="([\d.]+)"/g)].map((m) =>
      m.slice(1).join(","),
    );
  assert.deepEqual(points(again), points(xml));
});

test("a pool around a moved shape draws no alignment guide", () => {
  const node = (id, x, y, width, height) => ({
    id,
    shapeId: "bpmn:task",
    label: "",
    position: { x, y },
    size: { width, height },
    properties: {},
  });
  // The task's centre sits 2 units from the pool's middle line.
  const pool = node("pool", 0, 0, 600, 300);
  const task = node("task", 248, 108, 100, 80);
  const next = node("next", 450, 400, 100, 80);
  const document = { nodes: [pool, task, next], edges: [] };
  const moved = snapToGuides(
    [
      {
        type: "position",
        id: "task",
        position: { x: 250, y: 108 },
        dragging: true,
      },
    ],
    {
      document,
      nodesById: new Map(document.nodes.map((n) => [n.id, n])),
      zoom: 1,
    },
  );
  assert.deepEqual(moved.guides, []);
  assert.equal(moved.changes[0].position.y, 108);
});

test("alignment guides snap centres only, within the threshold", () => {
  const snap = alignmentSnap(box(203, 0), [box(200, 300), box(600, 2)], 6);
  assert.equal(snap.dx, -3);
  assert.equal(snap.dy, 2);
  assert.deepEqual(
    snap.guides.map((g) => g.axis),
    ["x", "y"],
  );
  assert.deepEqual(snap.guides[0], { axis: "x", at: 250, from: 2, to: 360 });
  // Left edges 3 apart but centres 23 apart (different widths): no snap.
  const edges = alignmentSnap(box(203, 100), [box(200, 300, 140)], 6);
  assert.deepEqual(edges, { dx: 0, dy: 0, guides: [] });
  const far = alignmentSnap(box(220, 100), [box(200, 300)], 6);
  assert.deepEqual(far, { dx: 0, dy: 0, guides: [] });
});
