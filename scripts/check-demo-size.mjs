// Size budget of the browser preview, measured on its production build.
// The preview loads its converters at start so file exchange keeps working
// offline after the first load; this budget keeps that choice in check.
// Run after `pnpm build:demo`: node scripts/check-demo-size.mjs
import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { gzipSync } from "node:zlib";

const assets = resolve(import.meta.dirname, "../apps/demo/dist/assets");
const budget = { js: 300_000, css: 14_000 }; // gzip bytes
const totals = { js: 0, css: 0 };
for (const file of readdirSync(assets)) {
  const kind = file.endsWith(".js") ? "js" : file.endsWith(".css") ? "css" : "";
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
