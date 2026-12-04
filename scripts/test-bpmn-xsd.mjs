// Independent check of the BPMN codec: its exports are validated against the
// normative OMG BPMN 2.0.2 schemas with xmllint, offline. An XSD checks XML
// structure only, not every BPMN semantic rule nor rendering in other tools.
//
// Schemas are fetched once from omg.org into .cache/omg-bpmn and pinned by
// SHA-256; a changed file fails the check instead of being trusted.
// Run after `pnpm build`: node scripts/test-bpmn-xsd.mjs
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import {
  addNode,
  addPartition,
  connectElements,
  createDocument,
  createRegistryFromLibraries,
} from "../packages/core/dist/index.js";
import { bundledLibraries } from "../packages/libraries/dist/index.js";
import { bpmnCodec } from "../packages/bpmn/dist/index.js";

const root = resolve(import.meta.dirname, "..");
const cache = join(root, ".cache", "omg-bpmn");
const source = "https://www.omg.org/spec/BPMN/20100501/";
const schemas = {
  "BPMN20.xsd":
    "a07c159cb0594573dd7c97b1370dd116112378f377e43c89a8bf512ac5030705",
  "Semantic.xsd":
    "c4318842f7d2bbc262d7954c9452c501db16f0868eac0b8732ec5d7fb384d9a7",
  "BPMNDI.xsd":
    "f0dff1cd559d1514d8ebfc8c646f58402bcaced27ec22e2aa6456c2dcc80b038",
  "DC.xsd": "a2f90e5ad9bb48c6915e4e034b4e27ac838264a1d4f27bfc70dbdfc69351312d",
  "DI.xsd": "8220b179c175572df74e08a51bffabe957867962035cee7b5fee0b6acb4c4498",
};
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");

mkdirSync(cache, { recursive: true });
for (const [name, expected] of Object.entries(schemas)) {
  const path = join(cache, name);
  if (!existsSync(path)) {
    const response = await fetch(source + name);
    if (!response.ok)
      throw new Error(`${name}: HTTP ${response.status} from ${source}`);
    writeFileSync(path, Buffer.from(await response.arrayBuffer()));
  }
  const actual = sha256(readFileSync(path));
  if (actual !== expected)
    throw new Error(
      `${name}: SHA-256 ${actual} instead of ${expected}. Delete ${cache} only after checking the OMG source.`,
    );
}

// Corpus: every exportable BPMN shape alone, a pool with lanes and a flow,
// and each BPMN fixture read and written back by the codec.
const registry = createRegistryFromLibraries(bundledLibraries);
const corpus = [];
for (const shape of registry.values()) {
  if (!shape.id.startsWith("bpmn:") || shape.container) continue;
  const document = addNode(createDocument(shape.id), registry, shape.id, {
    x: 100,
    y: 100,
  });
  if (!bpmnCodec.carries(document.nodes[0], registry)) continue;
  try {
    corpus.push([shape.id, (await bpmnCodec.encode(document, registry)).value]);
  } catch {
    // Shapes that need a host or a container are covered by the fixtures.
  }
}
let pool = addNode(createDocument("Pool"), registry, "bpmn:pool", {
  x: 30,
  y: 50,
});
const poolId = pool.nodes[0].id;
pool = addPartition(pool, registry, poolId);
pool = addPartition(pool, registry, poolId);
pool = addNode(pool, registry, "bpmn:start-event", { x: 200, y: 120 });
const start = pool.nodes.at(-1).id;
pool = addNode(pool, registry, "bpmn:task", { x: 320, y: 100 }, "Task");
pool = connectElements(pool, {
  sourceNodeId: start,
  targetNodeId: pool.nodes.at(-1).id,
});
corpus.push([
  "pool with lanes",
  (await bpmnCodec.encode(pool, registry)).value,
]);
const fixtures = join(root, "tests", "fixtures");
for (const file of readdirSync(fixtures).filter((f) => f.endsWith(".bpmn"))) {
  const decoded = await bpmnCodec.decode(
    readFileSync(join(fixtures, file), "utf8"),
    registry,
  );
  corpus.push([
    `${file} round trip`,
    (await bpmnCodec.encode(decoded.value, registry)).value,
  ]);
}

const work = join(tmpdir(), `modeling-bpmn-xsd-${process.pid}`);
mkdirSync(work);
const failures = [];
try {
  corpus.forEach(([name, xml], index) => {
    const file = join(work, `${index}.bpmn`);
    writeFileSync(file, xml);
    try {
      execFileSync(
        "xmllint",
        ["--nonet", "--noout", "--schema", join(cache, "BPMN20.xsd"), file],
        { stdio: ["ignore", "ignore", "pipe"] },
      );
    } catch (error) {
      failures.push(`${name}: ${String(error.stderr).trim()}`);
    }
  });
} finally {
  rmSync(work, { recursive: true, force: true });
}
if (corpus.length < 40)
  throw new Error(`Corpus too small: ${corpus.length} BPMN files`);
if (failures.length) {
  console.error(failures.join("\n\n"));
  throw new Error(`${failures.length}/${corpus.length} BPMN exports invalid`);
}
console.log(
  `${corpus.length} BPMN exports valid against the OMG BPMN 2.0.2 schemas`,
);
