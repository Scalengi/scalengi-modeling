import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync, writeFileSync } from "node:fs";
import ts from "typescript";

// Public API of each module, as an integrator sees it in the published types:
// exported names, their kind, and the signature of functions and classes.
// A change here is a change of the 1.x contract. Refresh on purpose with
// UPDATE_API_SURFACE=1 pnpm test:unit, and review the diff like code.
const modules = [
  "core",
  "libraries",
  "bpmn",
  "layout",
  "diagram-xml",
  "archimate",
  "uml",
  "react",
];
const snapshot = new URL("./api-surface.json", import.meta.url);
const entries = modules.map(
  (name) =>
    new URL(`../packages/${name}/dist/index.d.ts`, import.meta.url).pathname,
);
const program = ts.createProgram(entries, {
  module: ts.ModuleKind.ESNext,
  moduleResolution: ts.ModuleResolutionKind.Bundler,
  target: ts.ScriptTarget.ES2022,
  jsx: ts.JsxEmit.ReactJSX,
  skipLibCheck: true,
  noEmit: true,
  // Explicit, so the snapshot does not depend on the compiler's defaults
  // (TypeScript 6 turned strict on), and nullability changes are visible.
  strict: true,
});
const checker = program.getTypeChecker();
const flags =
  ts.TypeFormatFlags.NoTruncation | ts.TypeFormatFlags.WriteArrowStyleSignature;
// Signatures name types without the machine-specific path of the build.
const portable = (text) => text.replace(/import\("[^"]*"\)\./g, "");
// Well-known symbols get a compiler-internal number (`__@iterator@110`) that
// changes between TypeScript versions; keep only their name.
const memberName = (member) =>
  member.name.replace(/^__@(\w+)@\d+$/, "[Symbol.$1]");

function describe(symbol, declaration) {
  const target =
    symbol.flags & ts.SymbolFlags.Alias
      ? checker.getAliasedSymbol(symbol)
      : symbol;
  const f = target.flags;
  const type = checker.getTypeOfSymbolAtLocation(target, declaration);
  const signatures = (kind) =>
    checker
      .getSignaturesOfType(type, kind)
      .map((s) => portable(checker.signatureToString(s, undefined, flags)))
      .sort();
  if (f & ts.SymbolFlags.Class) {
    const members = checker
      .getPropertiesOfType(checker.getDeclaredTypeOfSymbol(target))
      .filter((m) => !m.name.startsWith("#"))
      .map(memberName)
      .sort();
    return {
      kind: "class",
      new: signatures(ts.SignatureKind.Construct),
      members,
    };
  }
  if (f & ts.SymbolFlags.Function)
    return { kind: "function", call: signatures(ts.SignatureKind.Call) };
  if (f & (ts.SymbolFlags.TypeAlias | ts.SymbolFlags.Interface)) {
    const declared = checker.getDeclaredTypeOfSymbol(target);
    const members = checker
      .getPropertiesOfType(declared)
      .map(memberName)
      .sort();
    return members.length ? { kind: "type", members } : { kind: "type" };
  }
  if (f & ts.SymbolFlags.Variable) {
    const call = signatures(ts.SignatureKind.Call);
    return call.length ? { kind: "const", call } : { kind: "const" };
  }
  return { kind: "other" };
}

function surface() {
  const result = {};
  modules.forEach((name, index) => {
    const file = program.getSourceFile(entries[index]);
    const module = checker.getSymbolAtLocation(file);
    const exports = {};
    for (const symbol of checker
      .getExportsOfModule(module)
      .sort((a, b) => a.name.localeCompare(b.name)))
      exports[symbol.name] = describe(symbol, file);
    result[name] = exports;
  });
  return result;
}

test("the public API matches the reviewed snapshot", () => {
  const current = surface();
  if (process.env.UPDATE_API_SURFACE === "1")
    writeFileSync(snapshot, JSON.stringify(current, null, 2) + "\n");
  const expected = JSON.parse(readFileSync(snapshot, "utf8"));
  for (const name of modules) {
    const added = Object.keys(current[name]).filter(
      (key) => !(key in expected[name]),
    );
    const removed = Object.keys(expected[name]).filter(
      (key) => !(key in current[name]),
    );
    assert.deepEqual(
      { added, removed },
      { added: [], removed: [] },
      `${name}: exports changed; run UPDATE_API_SURFACE=1 pnpm test:unit and review`,
    );
    for (const key of Object.keys(expected[name]))
      assert.deepEqual(
        current[name][key],
        expected[name][key],
        `${name}.${key} changed; run UPDATE_API_SURFACE=1 pnpm test:unit and review`,
      );
  }
});
