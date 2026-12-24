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
  modelingLocales,
  resolveModelingLocale,
  translateDiagnostic,
  ModelingLocaleProvider,
  useModelingLocale,
} from "../packages/react/dist/i18n.js";
import { ModelingError, diagnostic } from "../packages/core/dist/index.js";
/** Every offered language except the French source, with its two catalogs. */
const catalogs = {};
for (const { code } of modelingLocales) {
  if (code === "fr") continue;
  const folder = "../packages/react/dist/locales/";
  catalogs[code] = {
    ...(await import(`${folder}${code}.js`)),
    ...(await import(`${folder}diagnostics.${code}.js`)),
  };
}
const en = catalogs.en.messages;
const diagnosticsEn = catalogs.en.diagnostics;
const languageNames = new Set(modelingLocales.map(({ label }) => label));
const slots = (text) =>
  [...text.matchAll(/\{([^{}]+)\}/g)].map((match) => match[1]).sort();
/** Sample document content of the demo has its own text in each language. */
function sample(node, source) {
  for (let parent = node.parent; parent; parent = parent.parent)
    if (ts.isVariableDeclaration(parent))
      return parent.name.getText(source) === "samples";
  return false;
}
const require = createRequire(
  new URL("../packages/react/package.json", import.meta.url),
);
const { createElement: h } = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const neutral = new Set([
  "ArchiMate · {0}",
  "Scalengi JSON",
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
test("all shipped libraries, variants, fields and option labels are translated in every language", () => {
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
      for (const [locale, { messages }] of Object.entries(catalogs))
        assert.ok(
          neutral.has(label) || Object.hasOwn(messages, label),
          `Missing ${locale} translation: ${label}`,
        );
  }
});
test("a relation is never named like a shape, so both translate on their own", () => {
  // Texts are keyed by their French source: "Produit" cannot be both the
  // noun of a shape and the verb of a relation.
  const shapes = new Set(
    bundledLibraries.flatMap((library) =>
      library.shapes.map((shape) => shape.title),
    ),
  );
  for (const library of bundledLibraries)
    for (const shape of library.shapes)
      for (const relation of shape.relations ?? [])
        assert.ok(
          !shapes.has(relation.title),
          `${library.id}: relation "${relation.title}" shares a shape title`,
        );
  const t = createModelingTranslator("de");
  assert.equal(t("Génère"), "Erzeugt");
  assert.equal(t("Produit"), "Produkt");
});
test("catalogs cover the same messages and preserve placeholders", () => {
  const reference = Object.keys(en).sort();
  const codes = Object.keys(diagnosticsEn).sort();
  for (const [locale, { messages, diagnostics }] of Object.entries(catalogs)) {
    assert.deepEqual(Object.keys(messages).sort(), reference, locale);
    assert.deepEqual(Object.keys(diagnostics).sort(), codes, locale);
    // Interface keys are the French text, so they carry the expected slots.
    for (const [key, value] of Object.entries(messages))
      assert.deepEqual(slots(value), slots(key), `${locale}: ${key}`);
  }
});
test("every interface text in the source is present in all catalogs", () => {
  const sourceFiles = (directory) =>
    readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
      const child = new URL(
        entry.name + (entry.isDirectory() ? "/" : ""),
        directory,
      );
      if (entry.isDirectory())
        return entry.name === "locales" ? [] : sourceFiles(child);
      return /\.tsx?$/.test(entry.name) ? [child] : [];
    });
  // Source text is French: an accent or a typographic apostrophe betrays a
  // text that never goes through a literal `t("…")` call.
  const french = /[àâçéèêëîïôùûüœÀÂÇÉÈÊËÎÏÔÙÛÜŒ’]/;
  const shown = new Set([
    "label",
    "title",
    "description",
    "category",
    "variantGroup",
    "heading",
    "status",
    "message",
  ]);
  let checked = 0;
  for (const root of [
    "packages/react/src/",
    "packages/libraries/src/",
    "packages/core/src/",
    "apps/demo/src/",
  ])
    for (const file of sourceFiles(new URL("../" + root, import.meta.url))) {
      const source = ts.createSourceFile(
        file.pathname,
        readFileSync(file, "utf8"),
        ts.ScriptTarget.Latest,
        true,
        file.pathname.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
      );
      const declared = new Map();
      const isText = (node) =>
        ts.isStringLiteralLike(node) || ts.isTemplateExpression(node);
      // `Texte ${value}` is translated through the key "Texte {0}".
      const textOf = (node) =>
        ts.isTemplateExpression(node)
          ? node.head.text +
            node.templateSpans
              .map((span, index) => `{${index}}` + span.literal.text)
              .join("")
          : node.text;
      function check(node) {
        const key = textOf(node);
        if (!/\p{L}{2}/u.test(key.replace(/\{\d+\}/g, ""))) return;
        if (neutral.has(key) || languageNames.has(key)) return;
        checked++;
        const { line } = source.getLineAndCharacterOfPosition(
          node.getStart(source),
        );
        for (const [locale, { messages }] of Object.entries(catalogs))
          assert.ok(
            Object.hasOwn(messages, key),
            `Missing ${locale} text: "${key}" (${root}${file.pathname.split("/" + root)[1]}:${line + 1})`,
          );
      }
      /** Texts a `t()` argument can evaluate to, through ?:, ?? and constants. */
      function checkArgument(node, seen = new Set()) {
        if (isText(node)) return check(node);
        if (ts.isConditionalExpression(node)) {
          checkArgument(node.whenTrue, seen);
          checkArgument(node.whenFalse, seen);
        } else if (ts.isBinaryExpression(node)) {
          checkArgument(node.left, seen);
          checkArgument(node.right, seen);
        } else if (
          ts.isParenthesizedExpression(node) ||
          ts.isAsExpression(node) ||
          ts.isNonNullExpression(node) ||
          ts.isElementAccessExpression(node)
        )
          checkArgument(node.expression, seen);
        else if (ts.isObjectLiteralExpression(node))
          for (const property of node.properties)
            property.initializer && checkArgument(property.initializer, seen);
        else if (ts.isIdentifier(node) && !seen.has(node.text)) {
          seen.add(node.text);
          const value = declared.get(node.text);
          if (value) checkArgument(value, seen);
        }
      }
      function declare(node) {
        if (
          ts.isVariableDeclaration(node) &&
          ts.isIdentifier(node.name) &&
          node.initializer
        )
          declared.set(node.name.text, node.initializer);
        ts.forEachChild(node, declare);
      }
      function visit(node) {
        // Diagnostics are translated by code; their own test covers them.
        if (
          (ts.isCallExpression(node) || ts.isNewExpression(node)) &&
          /^(ModelingError|diagnostic)$/.test(node.expression.getText(source))
        )
          return;
        if (
          ts.isCallExpression(node) &&
          node.expression.getText(source) === "t" &&
          node.arguments[0]
        )
          checkArgument(node.arguments[0]);
        if (ts.isJsxText(node)) {
          const text = node.text.trim().replace(/\s+/g, " ");
          assert.ok(
            !Object.hasOwn(en, text) && !french.test(text),
            "UI message bypasses translation: " + text,
          );
        }
        if (
          root !== "apps/demo/src/" &&
          (ts.isPropertyAssignment(node) || ts.isJsxAttribute(node)) &&
          shown.has(node.name.getText(source)) &&
          node.initializer &&
          isText(node.initializer)
        )
          check(node.initializer);
        if (isText(node) && french.test(textOf(node)) && !sample(node, source))
          check(node);
        ts.forEachChild(node, visit);
      }
      declare(source);
      visit(source);
    }
  assert.ok(checked > 500, `Only ${checked} texts were scanned`);
});
test("regional tags, fallback, overrides and diagnostics are deterministic without changing content", () => {
  assert.equal(resolveModelingLocale("es-MX"), "es");
  assert.equal(resolveModelingLocale("EN_gb"), "en");
  for (const tag of ["de", "de-DE", "de-AT", "de_CH"])
    assert.equal(resolveModelingLocale(tag), "de");
  assert.equal(resolveModelingLocale("it"), "fr");
  assert.equal(
    createModelingTranslator("de-CH")("Ajouter {0}", { 0: "Aufgabe" }),
    "Aufgabe hinzufügen",
  );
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
    "Escriba la orden de forzado como G2{8}, G2{*}, G2{} o G2{INIT}.",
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

test("every engine and codec diagnostic has a stable code translated in every language", () => {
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
  assert.ok(templates.size > 150);
  for (const [code, french] of templates)
    for (const [locale, { diagnostics }] of Object.entries(catalogs)) {
      assert.ok(
        Object.hasOwn(diagnostics, code),
        `Missing ${locale} diagnostic: ${code}`,
      );
      assert.deepEqual(
        slots(diagnostics[code]),
        slots(french),
        `${locale}: ${code}`,
      );
    }
  for (const { diagnostics } of Object.values(catalogs))
    for (const code of Object.keys(diagnostics))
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
