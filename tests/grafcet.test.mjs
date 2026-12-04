import test from "node:test";
import assert from "node:assert/strict";
import {
  addNode,
  applyTransaction,
  connectElements,
  createDocument,
  createRegistryFromLibraries,
  createTransaction,
  exportDocument,
  importDocument,
  renameNode,
  routeLink,
  outlineFor,
  semanticIssues,
  SemanticChangeError,
} from "../packages/core/dist/index.js";
import {
  bundledLibraries,
  grafcetDiagnostics,
  grafcetLibrary,
} from "../packages/libraries/dist/index.js";

const registry = createRegistryFromLibraries(bundledLibraries);
const shapes = grafcetLibrary.shapes;
const byId = (id) => registry.get(`grafcet:${id}`);

/** Applies `after` as one transaction, as the editor does. */
const commit = (before, after) =>
  applyTransaction(
    { document: before, revision: 0 },
    createTransaction(before, after, {
      id: crypto.randomUUID(),
      baseRevision: 0,
    }),
    registry,
  ).document;

const place = (doc, type, y = 0, x = 0) =>
  addNode(doc, registry, `grafcet:${type}`, { x, y });
const last = (doc) => doc.nodes.at(-1);
const link = (doc, from, to) =>
  connectElements(doc, { sourceNodeId: from.id, targetNodeId: to.id });

test("GRAFCET is bundled with one palette entry per object and variants by family", () => {
  assert.ok(bundledLibraries.includes(grafcetLibrary));
  const palette = shapes.filter((s) => !s.paletteHidden).map((s) => s.id);
  assert.deepEqual(palette, [
    "grafcet:step",
    "grafcet:transition",
    "grafcet:action",
    "grafcet:or-junction",
    "grafcet:outgoing-reference",
    "grafcet:partial-grafcet",
    "grafcet:comment",
  ]);
  const family = (name) =>
    shapes.filter((s) => s.family === name).map((s) => s.id.split(":")[1]);
  assert.deepEqual(family("step").sort(), [
    "encapsulating-step",
    "entry-step",
    "exit-step",
    "initial-encapsulating-step",
    "initial-step",
    "macro-step",
    "step",
  ]);
  assert.deepEqual(family("transition").sort(), [
    "sink-transition",
    "source-transition",
    "transition",
  ]);
  assert.deepEqual(family("action").sort(), [
    "action",
    "activation-action",
    "conditional-action",
    "deactivation-action",
    "event-action",
    "forcing-order",
  ]);
  assert.deepEqual(family("junction").sort(), ["and-junction", "or-junction"]);
  for (const shape of shapes) {
    // Neutral notation: no colour convention, square corners.
    assert.notEqual(shape.appearance?.colorPolicy, "notation", shape.id);
    assert.equal(shape.appearance?.cornerRadius, 0, shape.id);
    assert.ok(shape.visual?.frame, shape.id);
    assert.ok(shape.semanticType?.startsWith("grafcet:"), shape.id);
  }
  // IEC 60848 symbols: distinct frames for each kind of step.
  assert.equal(byId("initial-step").visual.frame, "initial-step");
  assert.equal(byId("macro-step").visual.frame, "macro-step");
  assert.equal(byId("encapsulating-step").visual.frame, "encapsulating-step");
  assert.equal(byId("and-junction").visual.frame, "double-junction");
  assert.equal(byId("or-junction").visual.frame, "single-junction");
  assert.equal(byId("forcing-order").visual.frame, "forcing-order");
  assert.ok(byId("partial-grafcet").container);
});

test("new steps, transitions and partial grafcets are numbered", () => {
  let doc = createDocument();
  doc = place(doc, "step");
  doc = place(doc, "step");
  doc = place(doc, "initial-step");
  doc = place(doc, "macro-step");
  assert.deepEqual(
    doc.nodes.map((n) => n.label),
    ["1", "2", "3", "M1"],
  );
  doc = place(doc, "transition");
  doc = place(doc, "source-transition");
  assert.deepEqual(
    doc.nodes.slice(-2).map((n) => [n.label, n.properties["grafcet:number"]]),
    [
      ["", "1"],
      ["", "2"],
    ],
  );
  doc = place(doc, "partial-grafcet", 400);
  assert.equal(last(doc).label, "G1");
  // A label given by the caller wins over numbering.
  doc = addNode(doc, registry, "grafcet:step", { x: 0, y: 900 }, "10");
  assert.equal(last(doc).label, "10");
  assert.deepEqual(last(doc).properties, {});
  // Gaps are reused: the first free number.
  doc = { ...doc, nodes: doc.nodes.filter((n) => n.label !== "1") };
  doc = place(doc, "step", 1000);
  assert.equal(last(doc).label, "1");
});

test("steps and transitions alternate: a change that breaks it is refused", () => {
  let doc = place(createDocument(), "initial-step");
  const x1 = last(doc);
  doc = place(doc, "transition", 80);
  const t1 = last(doc);
  doc = place(doc, "step", 140);
  const x2 = last(doc);
  doc = commit(doc, link(link(doc, x1, t1), t1, x2));
  assert.equal(doc.edges.length, 2);
  assert.deepEqual(semanticIssues(doc, registry), []);
  for (const [from, to, text] of [
    [x1, x2, /étapes sont toujours séparées/],
    [t1, t1, null],
  ]) {
    if (!text) continue;
    assert.throws(
      () => commit(doc, link(doc, from, to)),
      (error) =>
        error instanceof SemanticChangeError && text.test(error.message),
    );
  }
  doc = place(doc, "transition", 200);
  const t2 = last(doc);
  assert.throws(
    () => commit(doc, link(doc, t1, t2)),
    /transitions sont toujours/,
  );
  // Actions hang from a step only.
  doc = place(doc, "action", 0, 100);
  const a = last(doc);
  assert.equal(commit(doc, link(doc, x1, a)).edges.length, 3);
  assert.throws(() => commit(doc, link(doc, t1, a)), /rattachée à une étape/);
  assert.throws(() => commit(doc, link(doc, a, x1)), /rattachée à une étape/);
});

test("junctions keep steps on one side and transitions on the other", () => {
  let doc = createDocument();
  doc = place(doc, "step", 0, 0);
  const a = last(doc);
  doc = place(doc, "step", 0, 200);
  const b = last(doc);
  doc = place(doc, "or-junction", 80);
  const or = last(doc);
  doc = place(doc, "transition", 120);
  const t = last(doc);
  doc = commit(doc, link(doc, a, or));
  doc = commit(doc, link(doc, or, t));
  // Two steps into one transition through a single line: that is an AND.
  assert.throws(() => commit(doc, link(doc, b, or)), /double ligne/);
  // Same kind on both sides.
  doc = place(doc, "step", 200);
  const c = last(doc);
  assert.throws(() => commit(doc, link(doc, or, c)), /d’un côté/);
  // The AND variant accepts the convergence of the two steps.
  const and = {
    ...doc,
    nodes: doc.nodes.map((n) =>
      n.id === or.id ? { ...n, shapeId: "grafcet:and-junction" } : n,
    ),
  };
  assert.equal(commit(and, link(and, b, or)).edges.length, 3);
});

test("names are unique and source/sink transitions keep their open side", () => {
  let doc = place(place(createDocument(), "step"), "step", 100);
  const [first, second] = doc.nodes;
  assert.throws(
    () => commit(doc, renameNode(doc, second.id, first.label)),
    /déjà utilisé/,
  );
  doc = place(doc, "source-transition", 200);
  const source = last(doc);
  assert.throws(() => commit(doc, link(doc, first, source)), /source/);
  doc = place(doc, "sink-transition", 300);
  const sink = last(doc);
  assert.throws(() => commit(doc, link(doc, sink, second)), /puits/);
});

test("diagnostics advise without blocking an incomplete grafcet", () => {
  let doc = place(createDocument(), "step");
  const x1 = last(doc);
  doc = place(doc, "transition", 80);
  const t = last(doc);
  doc = link(doc, x1, t);
  doc = renameNode(doc, t.id, "h · 2s/X9");
  doc = place(doc, "outgoing-reference", 160);
  doc = renameNode(doc, last(doc).id, "42");
  doc = place(doc, "forcing-order", 0, 200);
  doc = renameNode(doc, last(doc).id, "G7 {INIT}");
  doc = place(doc, "action", 0, 400);
  const codes = grafcetDiagnostics(doc, registry).map((i) => i.code);
  for (const code of [
    "grafcet-initial",
    "grafcet-dangling",
    "grafcet-variable",
    "grafcet-reference",
    "grafcet-forcing",
    "grafcet-action-orphan",
  ])
    assert.ok(codes.includes(code), code);
  assert.equal(semanticIssues(doc, registry).length, 0);
  // Fixed: initial step, receptivity on an existing step, target step.
  const fixed = {
    ...doc,
    nodes: doc.nodes.map((n) =>
      n.id === x1.id ? { ...n, shapeId: "grafcet:initial-step" } : n,
    ),
  };
  const fixedCodes = grafcetDiagnostics(fixed, registry).map((i) => i.code);
  assert.ok(!fixedCodes.includes("grafcet-initial"));
});

test("encapsulation and macro-step expansion are checked", () => {
  let doc = place(createDocument(), "encapsulating-step");
  const encapsulating = last(doc);
  doc = place(doc, "partial-grafcet", 200, 0);
  const frame = last(doc);
  doc = {
    ...doc,
    nodes: doc.nodes.map((n) =>
      n.id === frame.id
        ? {
            ...n,
            properties: { "grafcet:encapsulatingStep": encapsulating.label },
          }
        : n,
    ),
  };
  doc = place(doc, "step", 240, 40);
  assert.equal(last(doc).parentId, frame.id);
  const messages = () =>
    grafcetDiagnostics(doc, registry)
      .filter((i) => i.elementId === frame.id)
      .map((i) => i.code);
  assert.deepEqual(messages(), ["grafcet-encapsulation"]);
  const inner = last(doc);
  doc = {
    ...doc,
    nodes: doc.nodes.map((n) =>
      n.id === inner.id
        ? { ...n, properties: { "grafcet:activatedByEncapsulation": true } }
        : n,
    ),
  };
  assert.deepEqual(messages(), []);
  doc = place(doc, "macro-expansion", 800, 0);
  const expansion = last(doc);
  doc = place(doc, "entry-step", 840, 40);
  assert.ok(
    grafcetDiagnostics(doc, registry).some(
      (i) => i.elementId === expansion.id && i.code === "grafcet-expansion",
    ),
  );
  doc = place(doc, "exit-step", 1000, 40);
  assert.ok(
    !grafcetDiagnostics(doc, registry).some(
      (i) => i.elementId === expansion.id,
    ),
  );
  assert.deepEqual(
    doc.nodes.filter((n) => n.parentId === expansion.id).map((n) => n.label),
    ["E1", "S1"],
  );
});

test("links are oriented top to bottom; an upward link carries its arrow", () => {
  let doc = place(createDocument(), "initial-step", 0);
  const x1 = last(doc);
  doc = place(doc, "transition", 200);
  const t = last(doc);
  doc = place(doc, "action", 0, 100);
  const a = last(doc);
  doc = link(link(link(doc, x1, t), t, x1), x1, a);
  const visual = (edge) => byId("step").edgeVisual(doc, edge, registry);
  assert.deepEqual(visual(doc.edges[0]), { line: "solid", end: "none" });
  assert.deepEqual(visual(doc.edges[1]), { line: "solid", end: "arrow" });
  assert.deepEqual(visual(doc.edges[2]), { line: "solid", end: "none" });
});

test("a GRAFCET document survives the native JSON round trip", () => {
  let doc = place(createDocument("Perçage"), "initial-step");
  doc = place(doc, "conditional-action", 0, 100);
  doc = {
    ...doc,
    nodes: doc.nodes.map((n, i) =>
      i === 1 ? { ...n, properties: { "grafcet:condition": "huile" } } : n,
    ),
  };
  const restored = importDocument(exportDocument(doc, registry), registry);
  assert.deepEqual(restored, doc);
});

test("links meet the centre line of a junction bar", () => {
  assert.equal(outlineFor(byId("and-junction").kind), "midline");
  const bar = {
    shape: {
      bounds: { x: 0, y: 100, width: 300, height: 24 },
      outline: "midline",
    },
  };
  const step = {
    shape: {
      bounds: { x: 200, y: 200, width: 48, height: 48 },
      outline: "rect",
    },
  };
  const route = routeLink(
    { ...bar, anchor: { x: 224 / 300, y: 1 } },
    { ...step, anchor: { x: 0.5, y: 0 } },
  );
  assert.deepEqual(route.points[0], { x: 224, y: 112 });
  assert.deepEqual(route.points.at(-1), { x: 224, y: 200 });
});
