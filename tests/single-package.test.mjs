import assert from "node:assert/strict";
import { test } from "node:test";
import { execFileSync, spawnSync } from "node:child_process";
import {
  mkdtempSync,
  readFileSync,
  readdirSync,
  existsSync,
  rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname, resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const script = join(root, "scripts/prepare-release.mjs");
test("one published package embeds all modules and resolves internal imports locally", () => {
  const output = mkdtempSync(join(tmpdir(), "scalengi-single-package-"));
  try {
    execFileSync("node", [script, "release-test", output]);
    const packageDir = join(output, "modeling");
    const manifest = JSON.parse(
      readFileSync(join(packageDir, "package.json"), "utf8"),
    );
    assert.equal(manifest.name, "@release-test/modeling");
    assert.equal(manifest.private, undefined);
    assert.equal(manifest.license, "BUSL-1.1");
    assert.equal(manifest.scripts, undefined);
    assert.equal(manifest.devDependencies, undefined);
    assert.equal(
      manifest.version,
      JSON.parse(readFileSync(join(root, "package.json"), "utf8")).version,
    );
    assert.equal(manifest.dependencies["@xmldom/xmldom"], "0.9.12");
    assert.equal(manifest.peerDependencies.react, "^19.0.0");
    assert.ok(
      !Object.keys(manifest.dependencies).some(
        (name) =>
          name.startsWith("@scalengi/") || name.startsWith("@release-test/"),
      ),
    );
    assert.deepEqual(readdirSync(packageDir).sort(), [
      "LICENSE",
      "LICENSE-AGPL-3.0.txt",
      "NOTICE",
      "README.md",
      "THIRD_PARTY_NOTICES.txt",
      "dist",
      "package.json",
      "release-license.json",
    ]);
    for (const subpath of [
      ".",
      "./core",
      "./libraries",
      "./react",
      "./bpmn",
      "./diagram-xml",
      "./layout",
      "./archimate",
      "./uml",
    ]) {
      const entry = manifest.exports[subpath];
      assert.ok(existsSync(join(packageDir, entry.import)));
      assert.ok(existsSync(join(packageDir, entry.types)));
    }
    const stylesheet = manifest.exports["./style.css"];
    assert.ok(existsSync(join(packageDir, stylesheet.default)));
    assert.ok(existsSync(join(packageDir, stylesheet.types)));
    // Exactly these entry points: no compatibility alias remains in 1.0.
    assert.deepEqual(Object.keys(manifest.exports).sort(), [
      ".",
      "./archimate",
      "./bpmn",
      "./core",
      "./diagram-xml",
      "./layout",
      "./libraries",
      "./react",
      "./style.css",
      "./uml",
    ]);
    const policy = JSON.parse(
      readFileSync(join(packageDir, "release-license.json")),
    );
    // The archive carries the repository's licence metadata unchanged:
    // dates stay null until the first public distribution is recorded.
    const source = JSON.parse(
      readFileSync(join(root, "licensing/policy.json"), "utf8"),
    );
    assert.equal(policy.firstPublicRelease, source.firstPublicRelease);
    assert.equal(policy.changeDate, source.changeDate);
    assert.equal(policy.changeLicense, "AGPL-3.0-only");
    assert.equal(policy.conversionYears, 4);
    function inspect(directory) {
      for (const entry of readdirSync(directory, { withFileTypes: true })) {
        const path = join(directory, entry.name);
        if (entry.isDirectory()) inspect(path);
        else {
          const content = readFileSync(path, "utf8");
          assert.doesNotMatch(content, /@scalengi\/modeling-/);
          assert.doesNotMatch(
            content,
            /studio-header|studio-shell|header-actions|canvas-toolbar/,
          );
          for (const match of content.matchAll(
            /(?:from\s+|import\s*)(["'])(\.[^"']+\.js)\1/g,
          )) {
            const target = resolve(dirname(path), match[2]);
            assert.ok(existsSync(target), `Missing runtime module ${target}`);
            if (path.endsWith(".d.ts"))
              assert.ok(existsSync(target.replace(/\.js$/, ".d.ts")));
          }
        }
      }
    }
    inspect(join(packageDir, "dist"));
    const repeated = spawnSync("node", [script, "release-test", output]);
    assert.notEqual(
      repeated.status,
      0,
      "A stale release directory must be refused",
    );
  } finally {
    rmSync(output, { recursive: true, force: true });
  }
});
