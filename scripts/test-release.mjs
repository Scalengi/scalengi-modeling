import { execFileSync } from "node:child_process";
import {
  mkdtempSync,
  writeFileSync,
  rmSync,
  readFileSync,
  readdirSync,
  mkdirSync,
} from "node:fs";
import assert from "node:assert/strict";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { checkConsumer } from "./check-consumer.mjs";

const root = resolve(import.meta.dirname, "..");
const temp = mkdtempSync(join(tmpdir(), "scalengi-single-release-"));
const owner = "scalengi-release-audit";
try {
  execFileSync(
    "node",
    [join(import.meta.dirname, "prepare-release.mjs"), owner, temp],
    { stdio: "pipe" },
  );
  const packageDir = join(temp, "modeling");
  const manifest = JSON.parse(
    readFileSync(join(packageDir, "package.json"), "utf8"),
  );
  assert.equal(manifest.name, `@${owner}/modeling`);
  for (const name of Object.keys(manifest.dependencies))
    assert.ok(!name.startsWith("@scalengi/") && !name.startsWith(`@${owner}/`));
  const filename = execFileSync("npm", ["pack", "--quiet"], {
    cwd: packageDir,
    encoding: "utf8",
  }).trim();
  assert.equal(
    readdirSync(packageDir).filter((name) => name.endsWith(".tgz")).length,
    1,
  );
  const consumer = join(temp, "consumer");
  mkdirSync(consumer);
  writeFileSync(
    join(consumer, "package.json"),
    JSON.stringify({
      name: "single-release-consumer",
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
      join(packageDir, filename),
      "react@^19",
      "react-dom@^19",
      "@types/react@^19",
      "@types/react-dom@^19",
    ],
    { cwd: consumer, stdio: "pipe" },
  );
  checkConsumer(consumer, manifest.name);
  writeFileSync(
    join(consumer, "tsconfig.json"),
    JSON.stringify({
      compilerOptions: {
        target: "ES2022",
        module: "NodeNext",
        moduleResolution: "NodeNext",
        jsx: "react-jsx",
        strict: true,
        noEmit: true,
      },
      include: ["main.tsx"],
    }),
  );
  execFileSync(
    "node",
    [
      join(root, "node_modules/typescript/bin/tsc"),
      "-p",
      join(consumer, "tsconfig.json"),
    ],
    { cwd: consumer, stdio: "inherit" },
  );
  execFileSync(
    "node",
    [
      join(root, "apps/studio/node_modules/vite/bin/vite.js"),
      "build",
      consumer,
    ],
    { cwd: consumer, stdio: "inherit" },
  );
  console.log(
    "Une seule archive : installation, API, types et compilation navigateur/CSS validés hors monorepo",
  );
} finally {
  rmSync(temp, { recursive: true, force: true });
}
