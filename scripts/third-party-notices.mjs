import { createRequire } from "node:module";
import { readFileSync, readdirSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

// `--check` writes nothing: it fails when a runtime dependency has no licence
// text and only warns when the notices need `pnpm notices` before a release.
const checkOnly = process.argv.includes("--check");
const root = resolve(import.meta.dirname, "..");
const visited = new Set();
const notices = [];
// Packages published without their licence file, and the package of the same
// repository, under the same licence, that carries the text.
const licenceFrom = { "react-compiler-runtime": "react" };
function visit(name, from) {
  const require = createRequire(from);
  let folder;
  try {
    folder = dirname(require.resolve(`${name}/package.json`));
  } catch {
    folder = dirname(require.resolve(name));
    while (folder !== dirname(folder)) {
      const manifest = join(folder, "package.json");
      if (
        existsSync(manifest) &&
        JSON.parse(readFileSync(manifest)).name === name
      )
        break;
      folder = dirname(folder);
    }
  }
  const path = join(folder, "package.json");
  const manifest = JSON.parse(readFileSync(path, "utf8"));
  if (manifest.name !== name)
    throw new Error(`Cannot resolve license: ${name}`);
  const key = `${name}@${manifest.version}`;
  if (visited.has(key)) return;
  visited.add(key);
  const licenceFiles = (directory) =>
    readdirSync(directory).filter((file) =>
      /^(LICENSE|LICENCE|COPYING|NOTICE)(?:[.-].*)?$/i.test(file),
    );
  let textFolder = folder;
  let files = licenceFiles(folder);
  if (!files.length && licenceFrom[name]) {
    const other = dirname(require.resolve(`${licenceFrom[name]}/package.json`));
    const source = JSON.parse(readFileSync(join(other, "package.json")));
    if (source.license !== manifest.license)
      throw new Error(`Licence of ${key} no longer matches ${source.name}`);
    textFolder = other;
    files = licenceFiles(other);
  }
  if (!files.length) throw new Error(`Missing license text: ${key}`);
  notices.push(
    `${key} (${manifest.license})\n${files
      .map((file) => `${file}\n${readFileSync(join(textFolder, file), "utf8")}`)
      .join("\n")}`,
  );
  for (const dependency of Object.keys(manifest.dependencies ?? {}))
    visit(dependency, path);
}
for (const folder of readdirSync(join(root, "packages"))) {
  const path = join(root, "packages", folder, "package.json");
  const manifest = JSON.parse(readFileSync(path, "utf8"));
  for (const dependency of Object.keys(manifest.dependencies ?? {}))
    if (!dependency.startsWith("@scalengi/")) visit(dependency, path);
}
// Code copied into a package, kept under its own licence.
const copied = [
  {
    name: "bpmn-auto-layout@2.0.0-alpha.2",
    license: "MIT",
    source: "https://github.com/bpmn-io/bpmn-auto-layout",
    folder: "packages/layout/src/bpmn-auto-layout",
  },
];
for (const { name, license, source, folder } of copied) {
  const text = readFileSync(join(root, folder, "LICENSE"), "utf8");
  visited.add(name);
  notices.push(
    `${name} (${license}), adapted in ${folder} from ${source}\nLICENSE\n${text}`,
  );
}
for (const name of ["react", "react-dom"])
  visit(name, join(root, "apps/studio/package.json"));
const output = join(root, "THIRD_PARTY_NOTICES.txt");
const text =
  `Third-party runtime dependency notices\n\n${notices.sort().join("\n\n---\n\n")}`.trimEnd() +
  "\n";
if (!checkOnly) writeFileSync(output, text);
else if (readFileSync(output, "utf8") !== text)
  console.log(
    "::warning file=THIRD_PARTY_NOTICES.txt::Out of date: run `pnpm notices` before the next release.",
  );
console.log(`${visited.size} runtime dependency license notices collected`);
