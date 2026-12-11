// Size budget of the browser preview, measured on its production build.
// The preview loads its converters at start so file exchange keeps working
// offline after the first load; this budget keeps that choice in check.
// Run after `pnpm build:demo`: node scripts/check-demo-size.mjs
import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { gzipSync } from "node:zlib";

const dist = resolve(import.meta.dirname, "../apps/demo/dist");
const assets = join(dist, "assets");
// Loaded at start: the entry script and the chunks it imports statically.
// Chunks reached only through import() load on first use (the layout engine)
// and have their own, smaller budget.
const budget = { js: 300_000, css: 14_000, deferred: 40_000 }; // gzip bytes
const totals = { js: 0, css: 0, deferred: 0 };
const html = readFileSync(join(dist, "index.html"), "utf8");
const initial = new Set();
const pending = [...html.matchAll(/src="\.\/assets\/([^"]+\.js)"/g)].map(
  (m) => m[1],
);
while (pending.length) {
  const file = pending.pop();
  if (initial.has(file)) continue;
  initial.add(file);
  const source = readFileSync(join(assets, file), "utf8");
  for (const m of source.matchAll(
    /(?:\bfrom\s*|\bimport\s*)["'`]\.\/([^"'`]+\.js)["'`]/g,
  ))
    pending.push(m[1]);
}
for (const file of readdirSync(assets)) {
  const kind = file.endsWith(".js")
    ? initial.has(file)
      ? "js"
      : "deferred"
    : file.endsWith(".css")
      ? "css"
      : "";
  if (!kind) continue;
  totals[kind] += gzipSync(readFileSync(join(assets, file)), {
    level: 9,
  }).length;
}
const report = Object.entries(totals)
  .map(
    ([kind, size]) =>
      `${kind} ${(size / 1000).toFixed(1)} kB gzip (budget ${budget[kind] / 1000} kB)`,
  )
  .join(", ");
console.log(`Demo size: ${report}`);
for (const kind of Object.keys(budget))
  if (totals[kind] > budget[kind])
    throw new Error(`Demo ${kind} exceeds its budget: ${report}`);
