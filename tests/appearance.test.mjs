import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  scalengiPalette,
  resolveShapeAppearance,
  createDocument,
  addNode,
  createRegistryFromLibraries,
  exportDocument,
  importDocument,
} from "../packages/core/dist/index.js";
import { bundledLibraries } from "../packages/libraries/dist/index.js";
import { neutralRoles } from "../packages/react/dist/neutral-theme.js";
const registry = createRegistryFromLibraries(bundledLibraries);
const archimateShapes = bundledLibraries.find(
  (library) => library.id === "archimate",
).shapes;
function luminance(hex) {
  const values = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return values[0] * 0.2126 + values[1] * 0.7152 + values[2] * 0.0722;
}
test("Scalengi palette keeps readable text and per-instance choices survive native round trips", () => {
  for (const palette of Object.values(scalengiPalette)) {
    const [a, b] = [luminance(palette.fill), luminance(palette.textColor)].sort(
      (x, y) => y - x,
    );
    assert.ok((a + 0.05) / (b + 0.05) >= 4.5, palette.label);
    const stroke = luminance(palette.stroke);
    assert.ok(
      (Math.max(a, stroke) + 0.05) / (Math.min(a, stroke) + 0.05) >= 3,
      `Contour ${palette.label}`,
    );
  }
  const original = addNode(
    createDocument(),
    registry,
    "bpmn:user-task",
    { x: 30, y: 20 },
    "Conservé",
  );
  const shape = registry.get("bpmn:user-task");
  const chosen = {
    fill: "#fff7e9",
    stroke: "#123456",
    strokeWidth: 4,
    fontSize: 18,
    textColor: "#111111",
  };
  original.nodes[0].style = chosen;
  const before = JSON.stringify(original);
  const resolved = resolveShapeAppearance(shape, chosen);
  for (const [key, value] of Object.entries(chosen))
    assert.equal(resolved[key], value);
  resolveShapeAppearance(shape);
  assert.equal(JSON.stringify(original), before);
  assert.deepEqual(
    importDocument(exportDocument(original, registry), registry),
    original,
  );
  assert.ok(
    resolveShapeAppearance(registry.get("bpmn:end-event")).strokeWidth >
      resolveShapeAppearance(registry.get("bpmn:start-event")).strokeWidth,
  );
});

test("automatic colors require a notation policy; all other bundled shapes remain neutral", () => {
  for (const library of bundledLibraries)
    for (const shape of library.shapes) {
      const resolved = resolveShapeAppearance(shape);
      if (library.id === "archimate") {
        assert.equal(shape.appearance.colorPolicy, "notation", shape.id);
        assert.notEqual(resolved.fill, "#ffffff", shape.id);
      } else {
        assert.ok(["#ffffff", "transparent"].includes(resolved.fill), shape.id);
        assert.equal(resolved.stroke, "#000000", shape.id);
        assert.equal(resolved.textColor, "#404040", shape.id);
      }
    }
  const definition = {
    ...registry.get("bpmn:user-task"),
    appearance: { tone: "mint", fill: "#123456", stroke: "#123456" },
  };
  assert.equal(resolveShapeAppearance(definition).fill, "#ffffff");
  assert.equal(
    resolveShapeAppearance({
      ...definition,
      appearance: { ...definition.appearance, colorPolicy: "notation" },
    }).fill,
    "#123456",
  );
  assert.equal(
    resolveShapeAppearance(definition, { fill: "#abcdef" }).fill,
    "#abcdef",
  );
});

test("only default neutral colors follow the host theme", () => {
  const task = registry.get("bpmn:user-task");
  assert.deepEqual(neutralRoles(task), {
    fill: true,
    stroke: true,
    text: true,
  });
  // A saved choice stays as saved; text stays paired with a chosen surface.
  assert.deepEqual(neutralRoles(task, { fill: "#fff7e9" }), {
    fill: false,
    stroke: true,
    text: false,
  });
  assert.deepEqual(neutralRoles(task, { stroke: "#123456" }), {
    fill: true,
    stroke: false,
    text: true,
  });
  for (const shape of archimateShapes)
    assert.deepEqual(
      neutralRoles(shape),
      { fill: false, stroke: false, text: false },
      shape.id,
    );
  for (const library of bundledLibraries)
    for (const shape of library.shapes)
      if (resolveShapeAppearance(shape).fill === "transparent")
        assert.equal(neutralRoles(shape).fill, false, shape.id);
});

test("neutral theme tokens keep the light palette as their canvas default", () => {
  const css = readFileSync(
    new URL("../packages/react/src/style.css", import.meta.url),
    "utf8",
  );
  const { slate } = scalengiPalette;
  const block = css.match(/^\.sd-workbench \{[^}]+\}/m)[0];
  assert.match(block, new RegExp(`--sd-neutral-fill: ${slate.fill};`));
  assert.match(block, new RegExp(`--sd-neutral-stroke: ${slate.stroke};`));
  assert.match(block, new RegExp(`--sd-neutral-text: ${slate.textColor};`));
  const exporting = css.match(/^\.sd-exporting \{[^}]+\}/m)[0];
  assert.match(exporting, new RegExp(`--sd-neutral-fill: ${slate.fill};`));
  assert.match(exporting, new RegExp(`--sd-neutral-stroke: ${slate.stroke};`));
  assert.match(exporting, new RegExp(`--sd-neutral-text: ${slate.textColor};`));
});
