import test from "node:test";
import assert from "node:assert/strict";
import {
  createDocument,
  createRegistryFromLibraries,
  addNode,
  connectNodes,
  semanticIssues,
  createTransaction,
  applyTransaction,
  importDocument,
  exportDocument,
  edgeVisual,
} from "../packages/core/dist/index.js";
import { bundledLibraries } from "../packages/libraries/dist/index.js";
const registry = createRegistryFromLibraries(bundledLibraries);
function nodes(...shapes) {
  return shapes.reduce(
    (document, shape, i) =>
      addNode(document, registry, shape, { x: i * 240, y: 0 }),
    createDocument(),
  );
}
test("business packs are independently selectable and native JSON preserves all occurrences", () => {
  for (const id of ["organization", "capabilities", "sipoc", "c4"]) {
    const pack = bundledLibraries.find((library) => library.id === id);
    assert.ok(pack?.shapes.length >= 4);
    const isolated = createRegistryFromLibraries([pack]);
    const document = pack.shapes
      .filter((shape) => !shape.container)
      .reduce(
        (doc, shape, i) =>
          addNode(doc, isolated, shape.id, { x: i * 200, y: 0 }),
        createDocument(),
      );
    assert.deepEqual(
      importDocument(exportDocument(document, isolated), isolated),
      document,
    );
    assert.equal(isolated.values().next().value.libraryTitle, pack.title);
  }
});
test("organization hierarchy rejects cycles atomically and SIPOC rejects incompatible links", () => {
  let document = nodes("organization:unit", "organization:unit");
  document = connectNodes(document, document.nodes[0].id, document.nodes[1].id);
  assert.deepEqual(semanticIssues(document, registry), []);
  const cycle = connectNodes(
    document,
    document.nodes[1].id,
    document.nodes[0].id,
  );
  assert.equal(
    semanticIssues(cycle, registry).filter(
      (issue) => issue.code === "pack-cycle",
    ).length,
    2,
  );
  assert.throws(
    () =>
      applyTransaction(
        { document, revision: 0 },
        createTransaction(document, cycle, { id: "cycle", baseRevision: 0 }),
        registry,
      ),
    /cycle/,
  );
  const sipoc = nodes("sipoc:supplier", "sipoc:customer");
  assert.equal(
    semanticIssues(
      connectNodes(sipoc, sipoc.nodes[0].id, sipoc.nodes[1].id),
      registry,
    )[0].code,
    "pack-relation",
  );
});
test("automatic and explicit relations share their semantic presentation", () => {
  let document = nodes("c4:person", "c4:system");
  document = connectNodes(document, document.nodes[0].id, document.nodes[1].id);
  assert.equal(edgeVisual(document, document.edges[0], registry).end, "arrow");
  const invalid = {
    ...document,
    edges: document.edges.map((edge) => ({ ...edge, kind: "unregistered" })),
  };
  assert.equal(semanticIssues(invalid, registry)[0].code, "pack-relation");
});
test("BPMN derives message notation from participants without manual styling", () => {
  const document = nodes(
    "bpmn:pool",
    "bpmn:pool",
    "bpmn:send-task",
    "bpmn:receive-task",
  );
  document.nodes[2].parentId = document.nodes[0].id;
  document.nodes[3].parentId = document.nodes[1].id;
  const edge = {
    id: "message",
    sourceNodeId: document.nodes[2].id,
    targetNodeId: document.nodes[3].id,
    kind: "default",
    label: "",
    properties: {},
  };
  assert.deepEqual(edgeVisual(document, edge, registry), {
    line: "dashed",
    start: "circle",
    end: "arrow",
  });
  assert.deepEqual(
    edgeVisual(document, { ...edge, kind: "sequence" }, registry),
    { line: "solid", end: "filled-arrow" },
  );
});

test("notation correction preserves existing occurrences and uses semantic ArchiMate relationships", () => {
  const document = nodes("c4:person", "c4:data-store", "sipoc:input");
  for (const node of document.nodes) node.size = { width: 180, height: 80 };
  const saved = exportDocument(document, registry);
  assert.deepEqual(importDocument(saved, registry), document);
  let architecture = nodes(
    "archimate:application-component",
    "archimate:application-component",
  );
  architecture = connectNodes(
    architecture,
    architecture.nodes[0].id,
    architecture.nodes[1].id,
  );
  const edge = architecture.edges[0];
  const visual = (relationship) =>
    edgeVisual(
      architecture,
      { ...edge, properties: { "archimate:relationship": relationship } },
      registry,
    );
  assert.deepEqual(visual("Composition"), {
    line: "solid",
    start: "filled-diamond",
    end: "none",
  });
  assert.deepEqual(visual("Aggregation"), {
    line: "solid",
    start: "diamond",
    end: "none",
  });
  assert.deepEqual(visual("Realization"), { line: "dashed", end: "triangle" });
  assert.deepEqual(visual("Specialization"), {
    line: "solid",
    end: "triangle",
  });
  assert.deepEqual(visual("Access"), { line: "dashed", end: "arrow" });
  assert.deepEqual(visual("Association"), { line: "solid", end: "none" });
});
