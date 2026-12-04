import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync, rmSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const temp = mkdtempSync(join(tmpdir(), "scalengi-modeling-pack-"));
const packages = [
  "core",
  "libraries",
  "bpmn",
  "diagram-xml",
  "archimate",
  "uml",
  "react",
];
try {
  for (const name of packages) {
    execFileSync(
      "pnpm",
      [
        "--filter",
        `@scalengi/modeling-${name}`,
        "pack",
        "--pack-destination",
        temp,
      ],
      {
        cwd: root,
        stdio: "pipe",
      },
    );
  }
  const archives = readdirSync(temp)
    .filter((name) => name.endsWith(".tgz"))
    .map((name) => join(temp, name));
  if (archives.length !== packages.length) throw new Error("Archive manquante");
  writeFileSync(
    join(temp, "package.json"),
    JSON.stringify({
      name: "external-consumer",
      private: true,
      type: "module",
    }),
  );
  execFileSync(
    "npm",
    [
      "install",
      "--ignore-scripts",
      "--no-audit",
      "--no-fund",
      ...archives,
      "react@^19",
      "react-dom@^19",
    ],
    {
      cwd: temp,
      stdio: "pipe",
    },
  );
  writeFileSync(
    join(temp, "smoke.mjs"),
    `
import assert from 'node:assert/strict';
import { createDocument, createRegistryFromLibraries, addNode, createTransaction, applyTransaction, DiagramSession } from '@scalengi/modeling-core';
import { bundledLibraries } from '@scalengi/modeling-libraries';
import { CollaborativeDiagramWorkbench } from '@scalengi/modeling-react';
import { bpmnCodec } from '@scalengi/modeling-bpmn';
import { diagramXmlCodec } from '@scalengi/modeling-diagram-xml';
import { archimateCodec } from '@scalengi/modeling-archimate';
import { umlXmiCodec } from '@scalengi/modeling-uml';
const registry = createRegistryFromLibraries(bundledLibraries);
const before = createDocument('Package externe');
const after = addNode(before, registry, 'core:activity', {x:0,y:0}, 'Fonctionne');
const tx = createTransaction(before, after, {id:'packed-consumer',baseRevision:0});
assert.ok(tx);
const session = new DiagramSession({revision:0,document:before},registry);
session.submit(tx);
const snapshot = applyTransaction({revision:0,document:before},tx,registry);
session.receive({revision:1,transaction:tx});
assert.equal(session.getSnapshot().document.nodes.length,1);
assert.deepEqual(session.checkpoint().confirmed.document,snapshot.document);
for (const codec of [bpmnCodec, diagramXmlCodec, archimateCodec, umlXmiCodec]) assert.ok(codec);
assert.equal(typeof CollaborativeDiagramWorkbench,'function');
console.log('Archives installées et API utilisable hors monorepo');
`,
  );
  execFileSync("node", ["smoke.mjs"], { cwd: temp, stdio: "inherit" });
} finally {
  rmSync(temp, { recursive: true, force: true });
}
