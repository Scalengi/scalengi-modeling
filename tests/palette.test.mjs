import test from "node:test";
import assert from "node:assert/strict";
import {
  createRegistryFromLibraries,
  createDocument,
  addNode,
  validateDocument,
} from "../packages/core/dist/index.js";
import { bundledLibraries } from "../packages/libraries/dist/index.js";
import {
  paletteLibraries,
  paletteShapes,
} from "../packages/react/dist/palette.js";

test("host palette changes preserve existing foreign-family elements and native definitions", () => {
  const registry = createRegistryFromLibraries(bundledLibraries);
  const document = addNode(createDocument(), registry, "core:activity", {
    x: 0,
    y: 0,
  });
  const definition = registry.get("core:activity");
  assert.deepEqual(paletteLibraries(registry, ["bpmn"]), ["bpmn"]);
  assert.deepEqual(paletteLibraries(registry, []), []);
  assert.deepEqual(paletteLibraries(registry, ["missing"]), []);
  assert.ok(paletteLibraries(registry).includes("archimate"));
  assert.deepEqual(paletteLibraries(registry, ["bpmn", "bpmn"]), ["bpmn"]);
  assert.equal(
    validateDocument(document, registry).nodes[0].shapeId,
    "core:activity",
  );
  assert.ok(
    paletteShapes(registry, ["bpmn"]).every((shape) =>
      shape.id.startsWith("bpmn:"),
    ),
  );
  assert.deepEqual(paletteShapes(registry, []), []);
  assert.equal(registry.get("core:activity"), definition);
});
