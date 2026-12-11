import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import ts from "typescript";
import { DiagramProvider } from "../packages/react/dist/provider.js";
import {
  createDocument,
  createRegistryFromLibraries,
} from "../packages/core/dist/index.js";
import { bundledLibraries } from "../packages/libraries/dist/index.js";
import {
  createModelingTranslator,
  resolveModelingLocale,
  translateDiagnostic,
  ModelingLocaleProvider,
  useModelingLocale,
} from "../packages/react/dist/i18n.js";
import { messages as en } from "../packages/react/dist/locales/en.js";
import { messages as es } from "../packages/react/dist/locales/es.js";
import { diagnostics as diagnosticsEn } from "../packages/react/dist/locales/diagnostics.en.js";
import { diagnostics as diagnosticsEs } from "../packages/react/dist/locales/diagnostics.es.js";
import { ModelingError, diagnostic } from "../packages/core/dist/index.js";
const require = createRequire(
  new URL("../packages/react/package.json", import.meta.url),
);
const { createElement: h } = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const neutral = new Set([
  "ArchiMate 4",
  "BPMN 2.0",
  "GRAFCET",
  "SIPOC",
  "UML 2.5.1",
  "c4",
  "capabilities",
  "organization",
  "sipoc",
]);
test("all shipped libraries, variants, fields and option labels have English and Spanish translations", () => {
  for (const library of bundledLibraries) {
    const labels = [library.title];
    for (const shape of library.shapes) {
      labels.push(
        shape.title,
        shape.category,
        shape.variantGroup,
        shape.visual?.heading,
      );
      for (const field of [
        ...(shape.propertyFields ?? []),
        ...(shape.edgePropertyFields ?? []),
      ])
        labels.push(
          field.label,
          ...(field.options ?? []).map((option) => option.label),
        );
    }
    for (const label of labels.filter(Boolean))
      for (const catalog of [en, es])
        assert.ok(
          neutral.has(label) || Object.hasOwn(catalog, label),
          `Missing translation: ${label}`,
        );
  }
});
test("catalogs cover the same messages and preserve placeholders", () => {
  assert.deepEqual(Object.keys(en).sort(), Object.keys(es).sort());
  const slots = (text) => (text.match(/\{\d+\}/g) ?? []).sort();
  for (const [key, value] of Object.entries(en)) {
    assert.deepEqual(slots(key), slots(value), key);
    assert.deepEqual(slots(key), slots(es[key]), key);
  }
});
test("every literal UI translation key is present in both catalogs", () => {
  const files = readdirSync(new URL("../packages/react/src/", import.meta.url))
    .filter((name) => name.endsWith(".tsx"))
    .map((name) => new URL("../packages/react/src/" + name, import.meta.url));
  files.push(new URL("../apps/demo/src/demo.tsx", import.meta.url));
  for (const file of files) {
    const source = ts.createSourceFile(
      file.pathname,
      readFileSync(file, "utf8"),
      99,
      true,
      4,
    );
    function visit(node) {
      if (ts.isJsxText(node)) {
        const text = node.text.trim().replace(/\s+/g, " ");
        assert.ok(
          !Object.hasOwn(en, text),
          "UI message bypasses translation: " + text,
        );
      }
      if (
        ts.isCallExpression(node) &&
        node.expression.getText(source) === "t" &&
        ts.isStringLiteral(node.arguments[0])
      ) {
        const key = node.arguments[0].text;
        assert.ok(
          Object.hasOwn(en, key) && Object.hasOwn(es, key),
          `Missing UI message: ${key}`,
        );
      }
      ts.forEachChild(node, visit);
    }
    visit(source);
  }
});
test("regional tags, fallback, overrides and diagnostics are deterministic without changing content", () => {
  assert.equal(resolveModelingLocale("es-MX"), "es");
  assert.equal(resolveModelingLocale("EN_gb"), "en");
  assert.equal(resolveModelingLocale("de"), "fr");
  const t = createModelingTranslator("es");
  assert.equal(
    t("core.node-not-found", { id: "Customer <123>" }),
    "Nodo no encontrado: Customer <123>",
  );
  assert.equal(t("Ajouter {0}", { 0: "Tarea" }), "Añadir Tarea");
  assert.equal(t("__proto__"), "__proto__");
  assert.equal(t("Unknown custom text"), "Unknown custom text");
  assert.equal(
    createModelingTranslator("en", { Libellé: "Name" })("Libellé"),
    "Name",
  );
  assert.equal(createModelingTranslator("fr")("Libellé"), "Libellé");
  assert.equal(
    t(
      "Écrire l’ordre de forçage sous la forme G2{8}, G2{*}, G2{} ou G2{INIT}.",
    ),
    "Escribe la orden de forzado como G2{8}, G2{*}, G2{} o G2{INIT}.",
  );
});
test("independent React locale scopes inherit without sharing or modifying registries", () => {
  function Probe() {
    const { locale, t } = useModelingLocale();
    return h("span", { lang: locale }, t("Libellé"));
  }
  const before = JSON.stringify(bundledLibraries);
  const html = renderToStaticMarkup(
    h(
      "div",
      null,
      h(
        ModelingLocaleProvider,
        { locale: "en" },
        h(Probe),
        h(ModelingLocaleProvider, null, h(Probe)),
      ),
      h(ModelingLocaleProvider, { locale: "es" }, h(Probe)),
    ),
  );
  assert.equal(
    html,
    '<div><span lang="en">Label</span><span lang="en">Label</span><span lang="es">Etiqueta</span></div>',
  );
  assert.equal(JSON.stringify(bundledLibraries), before);
});

test("DiagramProvider accepts controlled per-instance locale options", () => {
  function Probe() {
    const { locale, t } = useModelingLocale();
    return h("span", { lang: locale }, t("Libellé"));
  }
  const props = {
    document: createDocument("Customer title"),
    registry: createRegistryFromLibraries(bundledLibraries),
    favoriteShapeIds: [],
    onChange: () => {},
  };
  const html = renderToStaticMarkup(
    h(
      "div",
      null,
      h(DiagramProvider, { ...props, locale: "en-GB" }, h(Probe)),
      h(
        DiagramProvider,
        { ...props, locale: "es-ES", messages: { Libellé: "Nombre" } },
        h(Probe),
      ),
    ),
  );
  assert.match(html, /<span lang="en">Label<\/span>/);
  assert.match(html, /<span lang="es">Nombre<\/span>/);
});

test("every engine and codec diagnostic has a stable code translated in English and Spanish", () => {
  const roots = [
    "core",
    "libraries",
    "bpmn",
    "layout",
    "diagram-xml",
    "uml",
    "archimate",
  ];
  const templates = new Map();
  for (const root of roots) {
    const directory = new URL("../packages/" + root + "/src/", import.meta.url);
    for (const file of readdirSync(directory).filter((name) =>
      name.endsWith(".ts"),
    )) {
      const source = ts.createSourceFile(
        file,
        readFileSync(new URL(file, directory), "utf8"),
        99,
        true,
      );
      function visit(node) {
        const name =
          (ts.isCallExpression(node) || ts.isNewExpression(node)) &&
          node.expression.getText(source);
        // Plain errors would reach users untranslated and without a code.
        assert.notEqual(name, "Error", `Plain Error in ${root}/${file}`);
        if (name === "ModelingError" || name === "diagnostic") {
          const [code, template] = node.arguments;
          if (root === "core" && file === "diagnostics.ts") return;
          assert.ok(
            ts.isStringLiteralLike(code) && ts.isStringLiteralLike(template),
            `Literal code and template in ${root}/${file}`,
          );
          assert.match(code.text, new RegExp(`^${root}\\.[a-z0-9-]+$`));
          const known = templates.get(code.text);
          assert.ok(
            known === undefined || known === template.text,
            `One template per code: ${code.text}`,
          );
          templates.set(code.text, template.text);
        }
        ts.forEachChild(node, visit);
      }
      visit(source);
    }
  }
  const slots = (text) =>
    [...text.matchAll(/\{([^{}]+)\}/g)].map((m) => m[1]).sort();
  assert.ok(templates.size > 150);
  for (const [code, french] of templates)
    for (const catalog of [diagnosticsEn, diagnosticsEs]) {
      assert.ok(Object.hasOwn(catalog, code), "Missing diagnostic: " + code);
      assert.deepEqual(slots(catalog[code]), slots(french), code);
    }
  for (const catalog of [diagnosticsEn, diagnosticsEs])
    for (const code of Object.keys(catalog))
      assert.ok(templates.has(code), "Unused diagnostic: " + code);
});

test("diagnostics keep the French message and translate by code", () => {
  const error = new ModelingError(
    "core.node-not-found",
    "Nœud introuvable : {id}",
    {
      id: "n1",
    },
  );
  assert.equal(error.message, "Nœud introuvable : n1");
  assert.equal(error.code, "core.node-not-found");
  assert.ok(error instanceof Error);
  assert.equal(
    translateDiagnostic(createModelingTranslator("en"), error),
    "Node not found: n1",
  );
  assert.equal(
    translateDiagnostic(createModelingTranslator("fr"), error),
    "Nœud introuvable : n1",
  );
  // A host override by code wins, in French too.
  assert.equal(
    translateDiagnostic(
      createModelingTranslator("fr", {
        "core.node-not-found": "Élément {id} absent",
      }),
      error,
    ),
    "Élément n1 absent",
  );
  // Unknown codes fall back to the French default, not to the code.
  const custom = diagnostic("host.custom", "Refus de l’hôte");
  assert.equal(
    translateDiagnostic(createModelingTranslator("es"), custom),
    "Refus de l’hôte",
  );
  assert.equal(
    translateDiagnostic(
      createModelingTranslator("en"),
      "boom",
      "Action impossible",
    ),
    "Action unavailable",
  );
});
