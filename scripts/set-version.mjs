import { readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { assertReleaseVersion } from "./release-version.mjs";

const requested = assertReleaseVersion(process.argv[2]);
const root = resolve(import.meta.dirname, "..");
const paths = [
  "package.json",
  "apps/studio/package.json",
  "apps/demo/package.json",
  ...[
    "core",
    "libraries",
    "bpmn",
    "layout",
    "diagram-xml",
    "archimate",
    "uml",
    "react",
  ].map((name) => `packages/${name}/package.json`),
];
const manifests = paths.map((path) => {
  const absolute = join(root, path);
  const source = readFileSync(absolute, "utf8");
  return {
    path: absolute,
    source,
    manifest: JSON.parse(source),
  };
});
const current = manifests[0].manifest.version;
if (manifests.some(({ manifest }) => manifest.version !== current)) {
  throw new Error(
    "Les versions des manifestes divergent déjà ; corriger avant publication",
  );
}
const updates = manifests.map(({ path, source }) => {
  const matches = [...source.matchAll(/("version"\s*:\s*")[^"]+(")/g)];
  if (matches.length !== 1) throw new Error(`Version ambiguë : ${path}`);
  return {
    path,
    source: source.replace(
      /("version"\s*:\s*")[^"]+(")/,
      (_, prefix, suffix) => `${prefix}${requested}${suffix}`,
    ),
  };
});
for (const { path, source } of updates) {
  writeFileSync(path, source);
}
console.log(
  `${paths.length} manifestes mis à jour : ${current} → ${requested}`,
);
