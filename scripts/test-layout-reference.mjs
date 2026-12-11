// Checks the automatic layout on a folder of BPMN files, such as the OMG
// interchange test models (BPMN MIWG, folder `Reference` of the public test
// suite). The files are not kept in this repository: give their folder.
//
// Each file is imported, then laid out left to right and top to bottom. A
// layout must succeed, give a valid document, keep every shape inside its
// pool, lane or sub-process, keep shapes apart, draw links without long
// detours and finish in a few seconds.
//
// Run after `pnpm build`: node scripts/test-layout-reference.mjs <folder>
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import {
  createRegistryFromLibraries,
  validateDocument,
} from "../packages/core/dist/index.js";
import { bpmnCodec } from "../packages/bpmn/dist/index.js";
import { layoutDiagram } from "../packages/layout/dist/index.js";
import { bundledLibraries } from "../packages/libraries/dist/index.js";

const folder = process.argv[2];
if (!folder) {
  console.error("Usage: node scripts/test-layout-reference.mjs <folder>");
  process.exit(2);
}
const MAX_MILLISECONDS = 5000;
// Drawn length of all links over their straight (square) length.
const MAX_DETOUR_RATIO = 1.3;

const registry = createRegistryFromLibraries(bundledLibraries);
const containers = new Set(["bpmn:pool", "bpmn:lane"]);
const box = (n) => ({
  left: n.position.x,
  top: n.position.y,
  right: n.position.x + n.size.width,
  bottom: n.position.y + n.size.height,
});
const centre = (n) => ({
  x: n.position.x + n.size.width / 2,
  y: n.position.y + n.size.height / 2,
});
const square = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

function problems(document) {
  const found = [];
  const byId = new Map(document.nodes.map((n) => [n.id, n]));
  const ancestors = (n) => {
    const all = new Set();
    for (let p = n.parentId; p; p = byId.get(p)?.parentId) all.add(p);
    return all;
  };
  for (const n of document.nodes) {
    const parent = n.parentId && byId.get(n.parentId);
    if (!parent) continue;
    const c = box(n);
    const p = box(parent);
    if (
      c.left < p.left - 1 ||
      c.right > p.right + 1 ||
      c.top < p.top - 1 ||
      c.bottom > p.bottom + 1
    )
      found.push(`"${n.label || n.shapeId}" leaves "${parent.label}"`);
  }
  // A group surrounds shapes on purpose; an attached event sits on its host.
  const shapes = document.nodes.filter(
    (n) =>
      !containers.has(n.shapeId) &&
      n.shapeId !== "bpmn:group" &&
      !n.attachedToId,
  );
  for (const [i, a] of shapes.entries())
    for (const b of shapes.slice(i + 1)) {
      if (ancestors(a).has(b.id) || ancestors(b).has(a.id)) continue;
      const x = box(a);
      const y = box(b);
      if (
        x.left < y.right - 1 &&
        y.left < x.right - 1 &&
        x.top < y.bottom - 1 &&
        y.top < x.bottom - 1
      )
        found.push(
          `"${a.label || a.shapeId}" covers "${b.label || b.shapeId}"`,
        );
    }
  let drawn = 0;
  let straight = 0;
  for (const edge of document.edges) {
    const source = byId.get(edge.sourceNodeId);
    const target = byId.get(edge.targetNodeId);
    const points = [centre(source), ...(edge.waypoints ?? []), centre(target)];
    for (let i = 1; i < points.length; i++)
      drawn += square(points[i - 1], points[i]);
    straight += square(centre(source), centre(target));
  }
  const ratio = straight ? drawn / straight : 1;
  if (ratio > MAX_DETOUR_RATIO)
    found.push(`links ${ratio.toFixed(2)} times their straight length`);
  return { found, ratio };
}

const files = readdirSync(folder)
  .filter((f) => f.endsWith(".bpmn"))
  .sort((a, b) => a.localeCompare(b, "en", { numeric: true }));
if (files.length === 0) {
  console.error(`No .bpmn file in ${folder}`);
  process.exit(2);
}
let failed = 0;
for (const file of files) {
  const imported = (
    await bpmnCodec.decode(readFileSync(join(folder, file), "utf8"), registry)
  ).value;
  for (const direction of ["horizontal", "vertical"]) {
    const name = `${file} ${direction}`;
    try {
      const started = performance.now();
      const { document } = await layoutDiagram(imported, registry, {
        direction,
      });
      const ms = Math.round(performance.now() - started);
      validateDocument(document, registry);
      const { found, ratio } = problems(document);
      if (ms > MAX_MILLISECONDS) found.push(`${ms} ms`);
      if (found.length) {
        failed++;
        console.log(`✖ ${name}: ${found.join("; ")}`);
      } else
        console.log(
          `✔ ${name}: ${imported.nodes.length} shapes, ${ms} ms, links ×${ratio.toFixed(2)}`,
        );
    } catch (error) {
      failed++;
      console.log(`✖ ${name}: ${error.code ?? ""} ${error.message}`);
    }
  }
}
console.log(
  failed
    ? `${failed} layouts out of ${files.length * 2} failed.`
    : `All ${files.length * 2} layouts passed.`,
);
process.exit(failed ? 1 : 0);
