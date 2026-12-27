import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join } from "node:path";

const root = new URL("../", import.meta.url);
const read = (path) => readFileSync(new URL(path, root), "utf8");
const workspace = JSON.parse(read("package.json"));
const releaseNames = [
  "core",
  "libraries",
  "bpmn",
  "diagram-xml",
  "archimate",
  "uml",
  "react",
];
for (const name of releaseNames) {
  const manifest = JSON.parse(read(`packages/${name}/package.json`));
  assert.equal(manifest.private, true, `${name} must remain private in source`);
  assert.equal(manifest.version, workspace.version, `${name} version differs`);
  assert.equal(manifest.name, `@scalengi/modeling-${name}`);
}
const studio = JSON.parse(read("apps/studio/package.json"));
assert.equal(studio.private, true);
assert.equal(studio.version, workspace.version);
const demo = JSON.parse(read("apps/demo/package.json"));
assert.equal(demo.private, true);
assert.equal(demo.version, workspace.version);
assert.equal(workspace.license, "BUSL-1.1");
assert.ok(read("LICENSE").includes("Additional Use Grant:"));
const workflows = readdirSync(new URL(".github/workflows/", root)).filter(
  (file) => /\.ya?ml$/.test(file),
);
for (const file of workflows) {
  const source = read(`.github/workflows/${file}`);
  // pull_request_target runs with write access on an outsider's pull request,
  // and GitHub blocks it by default in public repositories.
  assert.doesNotMatch(
    source,
    /\bpull_request_target\b/,
    `${file}: pull_request_target is not allowed`,
  );
  // Whatever can write to the repository waits for a maintainer's approval.
  if (/\bcontents:\s*write\b|\bwrite-all\b/.test(source))
    assert.match(
      source,
      /^    environment: release$/m,
      `${file}: a job that can write must use the release environment`,
    );
  for (const match of source.matchAll(/\buses:\s*([^\s#]+)/g)) {
    assert.match(
      match[1],
      /^[^@]+@[0-9a-f]{40}$/,
      `${file}: action is not SHA pinned: ${match[1]}`,
    );
  }
}
for (const file of workflows)
  assert.match(
    read(`.github/workflows/${file}`),
    /^permissions:/m,
    `${file}: declare top-level permissions`,
  );
const age = /^minimumReleaseAge:\s*(\d+)\s*$/m.exec(
  read("pnpm-workspace.yaml"),
);
assert(
  Number(age?.[1]) >= 4320,
  "pnpm-workspace.yaml: minimumReleaseAge must stay at three days or more",
);
const tracked = execFileSync("git", ["ls-files", "-z"], {
  cwd: new URL(".", root),
})
  .toString()
  .split("\0");
assert(
  !tracked.includes(".npmrc"),
  "A repository .npmrc could expose credentials",
);
assert(
  !tracked.some(
    (name) => /^\.env(?:\.|$)/.test(name) && !name.endsWith(".example"),
  ),
  "Environment secrets are tracked",
);
console.log("Security configuration checks passed");
