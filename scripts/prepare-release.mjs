import {
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from "node:fs";
import { resolve, join, dirname, relative } from "node:path";
import { assertReleaseVersion } from "./release-version.mjs";

const [ownerInput, outputInput] = process.argv.slice(2);
const owner = ownerInput?.toLowerCase();
if (!owner || !/^[a-z0-9-]+$/.test(owner) || !outputInput) {
  throw new Error(
    "Usage: node scripts/prepare-release.mjs <github-owner> <output-dir>",
  );
}
const root = resolve(import.meta.dirname, "..");
const destination = join(resolve(outputInput), "modeling");
const names = [
  "core",
  "libraries",
  "bpmn",
  "layout",
  "diagram-xml",
  "archimate",
  "uml",
  "react",
];
const version = assertReleaseVersion(
  JSON.parse(readFileSync(join(root, "package.json"), "utf8")).version,
);
const dependencies = {};
const peerDependencies = {};
function mergeDependencies(target, entries = {}) {
  for (const [name, range] of Object.entries(entries)) {
    if (name.startsWith("@scalengi/modeling-")) {
      if (!names.includes(name.slice("@scalengi/modeling-".length)))
        throw new Error(`Module interne inconnu : ${name}`);
      continue;
    }
    const current = target[name];
    if (current && current !== range) {
      // Existing codecs share xmldom: retain the stricter exact version.
      if (current === range.replace(/^\^/, "")) continue;
      if (range !== current.replace(/^\^/, ""))
        throw new Error(
          `Dépendance incompatible : ${name}, ${current}, ${range}`,
        );
    }
    target[name] = range;
  }
}
for (const name of names) {
  const source = join(root, "packages", name);
  for (const entry of ["index.js", "index.d.ts"]) {
    if (!existsSync(join(source, "dist", entry)))
      throw new Error(`Module ${name} non compilé`);
  }
  const manifest = JSON.parse(
    readFileSync(join(source, "package.json"), "utf8"),
  );
  if (manifest.version !== version || manifest.private !== true)
    throw new Error(`Module ${name} : version ou confidentialité incohérente`);
  mergeDependencies(dependencies, manifest.dependencies);
  mergeDependencies(peerDependencies, manifest.peerDependencies);
}

// Only a fresh release directory is accepted, so stale files cannot be published.
mkdirSync(dirname(destination), { recursive: true });
mkdirSync(destination);
for (const name of names) {
  cpSync(
    join(root, "packages", name, "dist"),
    join(destination, "dist", name),
    {
      recursive: true,
    },
  );
}
function rewriteFiles(directory) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) rewriteFiles(path);
    else if (/\.(js|d\.ts|css)$/.test(entry.name)) {
      const source = readFileSync(path, "utf8");
      const rewritten = source.replace(
        /(["'])@scalengi\/modeling-([^"']+)\1/g,
        (_, quote, name) => {
          if (!names.includes(name))
            throw new Error(`Import interne inconnu : ${name}`);
          let target = relative(
            dirname(path),
            join(destination, "dist", name, "index.js"),
          ).replaceAll("\\", "/");
          if (!target.startsWith(".")) target = `./${target}`;
          return `${quote}${target}${quote}`;
        },
      );
      writeFileSync(path, rewritten);
    }
  }
}
rewriteFiles(join(destination, "dist"));
const entry =
  names.map((name) => `export * from "./${name}/index.js";`).join("\n") + "\n";
writeFileSync(join(destination, "dist", "index.js"), entry);
writeFileSync(join(destination, "dist", "index.d.ts"), entry);
writeFileSync(
  join(destination, "dist", "style.css"),
  '@import "./react/style.css";\n',
);
// Types for the side-effect import: TypeScript 6 checks that
// `import "@scalengi/modeling/style.css"` resolves, even without a bundler's
// CSS declarations.
writeFileSync(join(destination, "dist", "style.css.d.ts"), "export {};\n");
const moduleExport = (name) => ({
  types: `./dist/${name ? `${name}/` : ""}index.d.ts`,
  import: `./dist/${name ? `${name}/` : ""}index.js`,
});
for (const name of ["LICENSE", "NOTICE", "THIRD_PARTY_NOTICES.txt"]) {
  cpSync(join(root, name), join(destination, name));
}
cpSync(
  join(root, "licensing/AGPL-3.0-only.txt"),
  join(destination, "LICENSE-AGPL-3.0.txt"),
);
const policy = JSON.parse(
  readFileSync(join(root, "licensing/policy.json"), "utf8"),
);
writeFileSync(
  join(destination, "release-license.json"),
  JSON.stringify(
    { ...policy, version, additionalUseGrant: "LICENSE" },
    null,
    2,
  ) + "\n",
);
const manifest = {
  name: `@${owner}/modeling`,
  version,
  license: "BUSL-1.1",
  description:
    "Scalengi Modeling: embeddable React diagram editor with shape libraries and BPMN, UML, ArchiMate and diagram XML codecs",
  type: "module",
  main: "./dist/index.js",
  types: "./dist/index.d.ts",
  exports: {
    ".": moduleExport(),
    "./style.css": {
      types: "./dist/style.css.d.ts",
      default: "./dist/style.css",
    },
    ...Object.fromEntries(
      names.map((name) => [`./${name}`, moduleExport(name)]),
    ),
  },
  files: [
    "dist",
    "LICENSE",
    "NOTICE",
    "THIRD_PARTY_NOTICES.txt",
    "LICENSE-AGPL-3.0.txt",
    "release-license.json",
  ],
  sideEffects: ["**/*.css"],
  dependencies,
  peerDependencies,
  repository: {
    type: "git",
    url: `git+https://github.com/${owner}/scalengi-modeling.git`,
  },
};
writeFileSync(
  join(destination, "package.json"),
  JSON.stringify(manifest, null, 2) + "\n",
);
writeFileSync(
  join(destination, "README.md"),
  readFileSync(join(root, "docs", "package-readme.md"), "utf8").replaceAll(
    "@scalengi/modeling",
    `@${owner}/modeling`,
  ),
);
console.log(
  `Un package @${owner}/modeling@${version} préparé avec les huit modules intégrés`,
);
