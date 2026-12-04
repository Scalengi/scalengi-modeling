import assert from "node:assert/strict";
import { test } from "node:test";
import { performance } from "node:perf_hooks";
import {
  assertXmlInput,
  createDocument,
  createRegistryFromLibraries,
  exportDocument,
  importDocument,
  jsonCodec,
  utf8ByteLength,
  DiagramSession,
  MAX_DOCUMENT_BYTES,
  MAX_XML_DEPTH,
  MAX_XML_ELEMENTS,
} from "../packages/core/dist/index.js";
import { bundledLibraries } from "../packages/libraries/dist/index.js";
import { bpmnCodec } from "../packages/bpmn/dist/index.js";
import { archimateCodec } from "../packages/archimate/dist/index.js";
import { umlXmiCodec } from "../packages/uml/dist/index.js";
import { diagramXmlCodec } from "../packages/diagram-xml/dist/index.js";

// One hostile corpus applied to every import boundary. Each refusal must be
// explicit and cheap; the same file minus the attack must still be accepted.
const registry = createRegistryFromLibraries(bundledLibraries);
const empty = createDocument("boundaries", "Frontières");
const node = {
  id: "n1",
  shapeId: "core:activity",
  label: "Étape",
  position: { x: 0, y: 0 },
  size: { width: 120, height: 60 },
  properties: { owner: "Équipe" },
};
const valid = {
  ...empty,
  nodes: [node, { ...node, id: "n2", position: { x: 300, y: 0 } }],
  edges: [
    {
      id: "e1",
      sourceNodeId: "n1",
      targetNodeId: "n2",
      kind: "flow",
      label: "",
      properties: {},
      waypoints: [{ x: 200, y: 30 }],
    },
  ],
};
const json = (value) => JSON.stringify(value);

test("a valid JSON document still round-trips through import, export and session", () => {
  const imported = importDocument(json(valid), registry);
  assert.deepEqual(imported, valid);
  assert.deepEqual(
    importDocument(exportDocument(imported, registry), registry),
    valid,
  );
  new DiagramSession({ revision: 0, document: imported }, registry);
});

test("JSON fields outside the document contract are refused at every level", () => {
  const withEdge = (patch) => ({
    ...valid,
    edges: [{ ...valid.edges[0], ...patch }],
  });
  const cases = [
    [{ ...valid, extra: 1 }, /Champ inconnu : document\.extra/],
    [{ ...valid, nodes: [{ ...node, extra: 1 }] }, /node\.extra/],
    [withEdge({ extra: 1 }), /edge\.extra/],
    [
      { ...valid, nodes: [{ ...node, position: { x: 0, y: 0, z: 1 } }] },
      /Position invalide/,
    ],
    [
      {
        ...valid,
        nodes: [{ ...node, size: { width: 120, height: 60, depth: 1 } }],
      },
      /Dimensions invalides/,
    ],
    [withEdge({ waypoints: [{ x: 0, y: 0, z: 0 }] }), /Points de passage/],
  ];
  for (const [document, error] of cases)
    assert.throws(() => importDocument(json(document), registry), error);
});

test("a small JSON file with a deeply nested unknown field is refused before it can break export", () => {
  const raw =
    json(empty).slice(0, -1) +
    ',"extra":' +
    "[".repeat(10_000) +
    "0" +
    "]".repeat(10_000) +
    "}";
  assert.ok(Buffer.byteLength(raw) < 25_000);
  assert.throws(
    () => importDocument(raw, registry),
    /Champ inconnu : document\.extra/,
  );
});

test("__proto__ and other reserved keys are refused outside and inside properties", async () => {
  const root = json(empty).slice(0, -1) + ',"__proto__":{"polluted":true}}';
  assert.throws(() => importDocument(root, registry), /__proto__/);
  const nested = json(valid).replace(
    '"owner":"Équipe"',
    '"owner":"Équipe","__proto__":"x"',
  );
  assert.throws(() => importDocument(nested, registry), /Propriété invalide/);
  await assert.rejects(() => jsonCodec.decode(root, registry), /__proto__/);
  assert.equal({}.polluted, undefined);
});

test("utf8ByteLength matches the encoder, including surrogate pairs and lone surrogates", () => {
  for (const sample of [
    "",
    "abc",
    "é€",
    "😀a😀",
    "\ud800x",
    "x\udc00",
    "€".repeat(1000),
  ])
    assert.equal(utf8ByteLength(sample), Buffer.byteLength(sample), sample);
  assert.ok(utf8ByteLength("€".repeat(1000), 10) <= 13);
});

test("the XML guard measures bytes, not characters, right at the limit", () => {
  const limit = 30;
  // 4 + 7 × 3 + 5 = 30 bytes.
  const exact = "<a >" + "€".repeat(7) + "</a >";
  assert.equal(Buffer.byteLength(exact), limit);
  assertXmlInput(exact, { maxBytes: limit });
  assert.throws(
    () => assertXmlInput(exact + " ", { maxBytes: limit }),
    /Fichier trop grand/,
  );
  // Fewer characters than the limit, more bytes than the limit.
  const multibyte = "<a>" + "€".repeat(10) + "</a>";
  assert.ok(multibyte.length < limit);
  assert.throws(
    () => assertXmlInput(multibyte, { maxBytes: limit }),
    /Fichier trop grand/,
  );
});

test("the XML guard bounds nesting and element count over the whole file", () => {
  const nested = (depth) => "<a>".repeat(depth) + "</a>".repeat(depth);
  assertXmlInput(nested(MAX_XML_DEPTH));
  assert.throws(
    () => assertXmlInput(nested(MAX_XML_DEPTH + 1)),
    /XML trop profond/,
  );
  // Self-closing siblings count as elements but not as nesting.
  assertXmlInput("<r>" + "<a/>".repeat(999) + "</r>", { maxElements: 1000 });
  assert.throws(
    () =>
      assertXmlInput("<r>" + "<a/>".repeat(1000) + "</r>", {
        maxElements: 1000,
      }),
    /XML trop volumineux/,
  );
  assert.equal(MAX_XML_ELEMENTS, 200_000);
});

test("comments, CDATA, instructions and quoted '>' are not read as tags", () => {
  const tricky =
    '<?xml version="1.0"?><r a="x>y" b=\'<c>\'>' +
    "<!--" +
    "<a>".repeat(1000) +
    "-->" +
    "<![CDATA[" +
    "<a>".repeat(1000) +
    "]]>" +
    "<?pi <a><a>?>" +
    "<x/></r>";
  assertXmlInput(tricky, { maxDepth: 2, maxElements: 2 });
});

test("the XML guard reads a 5 MB file in linear time", () => {
  const unit = '<a k="v">text</a>';
  const source =
    "<r>" +
    unit.repeat(Math.floor((MAX_DOCUMENT_BYTES - 10) / unit.length / 2)) +
    "</r>";
  const start = performance.now();
  assertXmlInput(source);
  assert.ok(performance.now() - start < 1_000);
});

const deep = (depth) => "<unused>".repeat(depth) + "</unused>".repeat(depth);
/** A clean file the codec accepts: one shape it carries, encoded by the codec itself. */
async function cleanFile(codec) {
  for (const shape of registry.values()) {
    if (shape.container) continue;
    const document = {
      ...empty,
      nodes: [{ ...node, shapeId: shape.id, properties: {} }],
    };
    if (codec.carries && !codec.carries(document.nodes[0], registry)) continue;
    try {
      return (await codec.encode(document, registry)).value;
    } catch {
      // Try the next shape: some need a container or properties.
    }
  }
  throw new Error(`No clean file for ${codec.id}`);
}
const injectBeforeRootEnd = (xml, fragment) => {
  const end = xml.lastIndexOf("</");
  return xml.slice(0, end) + fragment + xml.slice(end);
};
for (const codec of [bpmnCodec, archimateCodec, umlXmiCodec, diagramXmlCodec]) {
  test(`${codec.id}: one hostile corpus is refused, the clean file is accepted`, async () => {
    const clean = await cleanFile(codec);
    await codec.decode(clean, registry);
    const attacks = [
      [injectBeforeRootEnd(clean, deep(2_000)), /XML trop profond/],
      [
        injectBeforeRootEnd(clean, "<x/>".repeat(MAX_XML_ELEMENTS + 1)),
        /XML trop volumineux/,
      ],
      [
        injectBeforeRootEnd(clean, "<!--" + "€".repeat(1_700_000) + "-->"),
        /Fichier trop grand/,
      ],
      ['<!DOCTYPE x [<!ENTITY a "b">]>' + clean, /DTD et entités/],
      [42, /Fichier XML invalide/],
    ];
    for (const [source, error] of attacks) {
      const start = performance.now();
      await assert.rejects(() => codec.decode(source, registry), error);
      assert.ok(performance.now() - start < 1_000, `${codec.id} ${error}`);
    }
  });
}
