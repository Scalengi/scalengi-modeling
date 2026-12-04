import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { DOMParser } from "../packages/uml/node_modules/@xmldom/xmldom/lib/index.js";
import {
  createRegistryFromLibraries,
  edgeVisual,
  validateDocument,
} from "../packages/core/dist/index.js";
import {
  bundledLibraries,
  formatUmlAttribute,
  formatUmlOperation,
  parseUmlAttribute,
  parseUmlMultiplicity,
  parseUmlOperation,
  umlIssues,
  umlLibrary,
} from "../packages/libraries/dist/index.js";
import { umlXmiCodec } from "../packages/uml/dist/index.js";

const registry = createRegistryFromLibraries([umlLibrary]);
const fixture = (name) =>
  readFileSync(new URL(`fixtures/uml/${name}`, import.meta.url), "utf8");

/** A class diagram exercising every construct of the first scope. */
export function sampleDocument() {
  const node = (id, shapeId, label, x, y, properties = {}, extra = {}) => ({
    id,
    shapeId,
    label,
    position: { x, y },
    size: { width: 200, height: 128 },
    properties,
    ...extra,
  });
  const edge = (id, source, target, properties, label = "", extra = {}) => ({
    id,
    sourceNodeId: source,
    targetNodeId: target,
    kind: "default",
    label,
    properties,
    ...extra,
  });
  return {
    schemaVersion: 1,
    id: "doc-orders",
    title: "Commandes",
    nodes: [
      node(
        "sales",
        "uml:package",
        "Ventes",
        0,
        0,
        {},
        {
          size: { width: 760, height: 420 },
        },
      ),
      node(
        "order",
        "uml:class",
        "Commande",
        40,
        60,
        {
          "uml:attributes":
            "-id : Integer {readOnly, id}\n+date : String [0..1]\nstatic -count : Integer = 0\n+/total : Real\n+state : Statut = Ouverte",
          "uml:operations":
            "+addLine(in product : Produit, qty : Integer = 1) : Ligne\nabstract +validate() : Boolean {query}\nstatic +next() : Commande",
          "uml:isAbstract": true,
          "uml:documentation": "Commande d’un client & ses lignes.",
        },
        { parentId: "sales" },
      ),
      node(
        "line",
        "uml:class",
        "Ligne",
        480,
        60,
        { "uml:attributes": "+quantity : Integer [1]" },
        { parentId: "sales", style: { fill: "#fff7e9" } },
      ),
      node(
        "product",
        "uml:class",
        "Produit",
        480,
        260,
        {},
        {
          parentId: "sales",
        },
      ),
      node(
        "status",
        "uml:enumeration",
        "Statut",
        40,
        260,
        { "uml:literals": "Ouverte\nValidée\nAnnulée" },
        { parentId: "sales" },
      ),
      node("payable", "uml:interface", "Payable", 900, 60, {
        "uml:operations": "+pay(amount : Real) : Boolean",
      }),
      node("base", "uml:class", "Document", 900, 300),
      node("money", "uml:data-type", "Montant", 1200, 60, {
        "uml:attributes": "+value : Real\n+currency : String",
      }),
      node(
        "note",
        "uml:comment",
        "Total calculé à la validation",
        1200,
        300,
        {},
        {
          size: { width: 180, height: 80 },
        },
      ),
    ],
    edges: [
      edge(
        "composition",
        "order",
        "line",
        {
          "uml:relationship": "Composition",
          "uml:targetRole": "lines",
          "uml:targetMultiplicity": "1..*",
          "uml:sourceMultiplicity": "1",
          "uml:targetNavigable": true,
        },
        "contient",
      ),
      edge(
        "assoc",
        "line",
        "product",
        {
          "uml:relationship": "Association",
          "uml:targetRole": "-product",
          "uml:targetMultiplicity": "1",
          "uml:sourceMultiplicity": "*",
          "uml:targetNavigable": true,
          "uml:sourceNavigable": true,
        },
        "",
        { waypoints: [{ x: 580, y: 230 }] },
      ),
      edge("aggregation", "order", "status", {
        "uml:relationship": "Aggregation",
        "uml:targetMultiplicity": "0..1",
      }),
      edge("inherits", "order", "base", {
        "uml:relationship": "Generalization",
      }),
      edge(
        "implements",
        "order",
        "payable",
        { "uml:relationship": "Realization" },
        "",
        {
          style: { routing: "straight" },
          sourceAnchor: { x: 1, y: 0.5 },
        },
      ),
      edge(
        "uses",
        "order",
        "money",
        { "uml:relationship": "Usage" },
        "calcule",
      ),
      edge("depends", "line", "money", { "uml:relationship": "Dependency" }),
      edge("annotates", "note", "order", {}),
    ],
  };
}

test("UML notation parses and prints properties, operations and multiplicities (UML 2.5.1 §7.5.4, §9.5.4, §9.6.4)", () => {
  assert.deepEqual(parseUmlMultiplicity("0..*"), { lower: 0, upper: "*" });
  assert.deepEqual(parseUmlMultiplicity("3"), { lower: 3, upper: 3 });
  assert.equal(parseUmlMultiplicity("5..2"), undefined);
  assert.equal(parseUmlMultiplicity("a"), undefined);
  const attribute = parseUmlAttribute(
    "static -/items : Map<String, Integer> [1..*] = vide {ordered, readOnly}",
  );
  assert.deepEqual(attribute, {
    visibility: "private",
    isStatic: true,
    isDerived: true,
    name: "items",
    type: "Map<String, Integer>",
    multiplicity: { lower: 1, upper: "*" },
    defaultValue: "vide",
    modifiers: ["ordered", "readOnly"],
  });
  assert.equal(
    formatUmlAttribute(attribute, { keywords: false }),
    "-/items : Map<String, Integer> [1..*] = vide {ordered, readOnly}",
  );
  const operation = parseUmlOperation(
    "abstract +find(in key : String, out found : Boolean [0..1]) : Item [*] {query}",
  );
  assert.equal(operation.isAbstract, true);
  assert.equal(operation.parameters.length, 2);
  assert.equal(operation.parameters[1].direction, "out");
  assert.equal(
    formatUmlOperation(operation),
    "abstract +find(in key : String, out found : Boolean [0..1]) : Item [*] {query}",
  );
  assert.equal(parseUmlOperation("pas une opération"), undefined);
  assert.equal(parseUmlAttribute("x : [1]"), undefined);
});

test("UML library: one palette entry per concept, variants grouped, neutral colours", () => {
  assert.ok(bundledLibraries.includes(umlLibrary));
  const visible = umlLibrary.shapes
    .filter((s) => !s.paletteHidden)
    .map((s) => s.id);
  assert.deepEqual(visible, [
    "uml:class",
    "uml:interface",
    "uml:enumeration",
    "uml:package",
    "uml:comment",
  ]);
  const classifiers = umlLibrary.shapes.filter(
    (s) => s.family === "classifier",
  );
  assert.equal(classifiers.length, 5);
  assert.ok(classifiers.every((s) => s.variantGroup === "Classificateurs"));
  for (const shape of umlLibrary.shapes) {
    assert.notEqual(shape.appearance?.colorPolicy, "notation");
    assert.equal(shape.visual.fill, "#ffffff");
  }
  const interfaceShape = registry.get("uml:interface");
  const layout = interfaceShape.compartments({
    properties: { "uml:operations": "static +now() : Integer\nabstract +x()" },
  });
  assert.deepEqual(layout.keywords, ["interface"]);
  assert.deepEqual(layout.sections[1].lines, [
    { text: "+now() : Integer", underline: true },
    { text: "+x()", italic: true },
  ]);
});

test("UML relationships draw the normative arrows, diamonds and end adornments", () => {
  const doc = sampleDocument();
  validateDocument(doc, registry);
  const visual = (id) =>
    edgeVisual(
      doc,
      doc.edges.find((e) => e.id === id),
      registry,
    );
  assert.deepEqual(visual("composition"), {
    line: "solid",
    start: "filled-diamond",
    end: "arrow",
    endLabels: {
      source: { secondary: "1" },
      target: { primary: "lines", secondary: "1..*" },
    },
  });
  // Both ends navigable: UML DI's default oneWay notation draws no arrow.
  assert.equal(visual("assoc").end, "none");
  assert.equal(visual("aggregation").start, "diamond");
  assert.deepEqual(visual("inherits"), { line: "solid", end: "triangle" });
  assert.deepEqual(visual("implements"), { line: "dashed", end: "triangle" });
  assert.deepEqual(visual("uses"), {
    line: "dashed",
    end: "arrow",
    keyword: "use",
  });
  assert.deepEqual(visual("depends"), { line: "dashed", end: "arrow" });
  assert.deepEqual(visual("annotates"), {
    line: "dashed",
    start: "none",
    end: "none",
  });
  assert.deepEqual(umlIssues(doc), []);
});

test("UML well-formedness: generalization kinds and cycles, multiplicities, feature syntax", () => {
  const doc = sampleDocument();
  doc.edges.push(
    {
      id: "bad-gen",
      sourceNodeId: "order",
      targetNodeId: "payable",
      kind: "default",
      label: "",
      properties: { "uml:relationship": "Generalization" },
    },
    {
      id: "cycle",
      sourceNodeId: "base",
      targetNodeId: "order",
      kind: "default",
      label: "",
      properties: { "uml:relationship": "Generalization" },
    },
    {
      id: "bad-mult",
      sourceNodeId: "order",
      targetNodeId: "product",
      kind: "default",
      label: "",
      properties: { "uml:targetMultiplicity": "plusieurs" },
    },
  );
  doc.nodes.find((n) => n.id === "product").properties["uml:attributes"] =
    "prix : : Real";
  const codes = umlIssues(doc)
    .map((i) => i.code)
    .sort();
  assert.deepEqual(codes, [
    "uml-feature-syntax",
    "uml-generalization-cycle",
    "uml-generalization-kind",
    "uml-multiplicity",
  ]);
});

const UML = "http://www.omg.org/spec/UML/20161101";
const XMI = "http://www.omg.org/spec/XMI/20131001";
const parse = (xml) =>
  new DOMParser().parseFromString(xml, "application/xml").documentElement;
const byType = (root, type) =>
  Array.from(root.getElementsByTagName("*")).filter(
    (el) => el.getAttributeNS(XMI, "type") === type,
  );

test("XMI export writes OMG UML 2.5.1 semantics and UML DI geometry", async () => {
  const { value: xml } = await umlXmiCodec.encode(sampleDocument(), registry);
  const root = parse(xml);
  assert.equal(root.localName, "XMI");
  assert.equal(root.namespaceURI, XMI);
  assert.equal(root.lookupNamespaceURI("uml"), UML);
  assert.equal(
    root.lookupNamespaceURI("umldi"),
    "http://www.omg.org/spec/UML/20161101/UMLDI",
  );
  const order = byType(root, "uml:Class").find(
    (el) => el.getAttribute("name") === "Commande",
  );
  assert.equal(order.getAttribute("isAbstract"), "true");
  assert.equal(order.parentNode.getAttribute("name"), "Ventes");
  const id = Array.from(order.getElementsByTagName("ownedAttribute")).find(
    (a) => a.getAttribute("name") === "id",
  );
  assert.equal(id.getAttribute("visibility"), "private");
  assert.equal(id.getAttribute("isID"), "true");
  assert.equal(id.getAttribute("isReadOnly"), "true");
  assert.match(
    id.getElementsByTagName("type")[0].getAttribute("href"),
    /PrimitiveTypes\.xmi#Integer$/,
  );
  const state = Array.from(order.getElementsByTagName("ownedAttribute")).find(
    (a) => a.getAttribute("name") === "state",
  );
  // A type of the diagram is a reference to its classifier.
  assert.equal(
    state.getAttribute("type"),
    byType(root, "uml:Enumeration")[0].getAttributeNS(XMI, "id"),
  );
  assert.equal(order.getElementsByTagName("generalization").length, 1);
  assert.equal(
    order
      .getElementsByTagName("interfaceRealization")[0]
      .getAttribute("contract"),
    "payable",
  );
  // Composition: the part end carries aggregation="composite", the navigable
  // end is owned by the whole.
  const composition = byType(root, "uml:Association").find(
    (el) => el.getAttribute("name") === "contient",
  );
  assert.equal(composition.getAttribute("memberEnd").split(" ").length, 2);
  const partEnd = Array.from(order.getElementsByTagName("ownedAttribute")).find(
    (a) =>
      a.getAttribute("association") === composition.getAttributeNS(XMI, "id"),
  );
  assert.equal(partEnd.getAttribute("aggregation"), "composite");
  assert.equal(partEnd.getAttribute("name"), "lines");
  assert.equal(
    partEnd.getElementsByTagName("upperValue")[0].getAttribute("value"),
    "*",
  );
  assert.equal(byType(root, "uml:Usage").length, 1);
  assert.equal(byType(root, "uml:Dependency").length, 1);
  const comment = byType(root, "uml:Comment").find(
    (el) => el.getAttribute("annotatedElement") === "order",
  );
  assert.ok(comment);
  const diagram = byType(root, "umldi:UMLClassDiagram")[0];
  assert.equal(diagram.parentNode, root);
  const shapes = byType(root, "umldi:UMLClassifierShape");
  assert.equal(shapes.length, 7);
  const orderShape = shapes.find(
    (s) => s.getAttribute("modelElement") === "order",
  );
  const bounds = orderShape.getElementsByTagName("bounds")[0];
  assert.deepEqual(
    ["x", "y", "width", "height"].map((k) => bounds.getAttribute(k)),
    ["40", "60", "200", "128"],
  );
  assert.equal(orderShape.parentNode.getAttribute("modelElement"), "sales");
  const edges = byType(root, "umldi:UMLEdge");
  assert.equal(edges.length, 8);
  for (const edge of edges)
    assert.ok(edge.getElementsByTagName("waypoint").length >= 2);
});

test("XMI round trip restores the document without loss", async () => {
  const original = sampleDocument();
  const exported = await umlXmiCodec.encode(original, registry);
  const imported = await umlXmiCodec.decode(exported.value, registry);
  assert.deepEqual(imported.warnings, []);
  assert.deepEqual(imported.value, original);
  const again = await umlXmiCodec.encode(imported.value, registry);
  assert.equal(again.value, exported.value);
});

test("XMI without Scalengi extensions keeps the whole model and layout", async () => {
  const { value } = await umlXmiCodec.encode(sampleDocument(), registry);
  const plain = value.replace(/<xmi:Extension[\s\S]*?<\/xmi:Extension>/g, "");
  const { value: doc } = await umlXmiCodec.decode(plain, registry);
  const original = sampleDocument();
  assert.equal(doc.nodes.length, original.nodes.length);
  assert.equal(doc.edges.length, original.edges.length);
  for (const node of original.nodes) {
    const imported = doc.nodes.find(
      (n) => (n.properties["uml:elementId"] ?? n.id) === node.id,
    );
    assert.ok(imported, node.id);
    assert.equal(imported.label, node.label);
    assert.deepEqual(imported.position, node.position);
    for (const [key, value] of Object.entries(node.properties))
      assert.equal(imported.properties[key], value, `${node.id} ${key}`);
    assert.equal(
      imported.parentId &&
        doc.nodes.find((n) => n.id === imported.parentId).properties[
          "uml:elementId"
        ],
      node.parentId,
    );
  }
  for (const edge of original.edges) {
    const imported = doc.edges.find(
      (e) =>
        (e.properties["uml:elementId"] ?? e.id) === edge.id ||
        (edge.id === "annotates" && e.sourceNodeId.includes("note")),
    );
    assert.ok(imported, edge.id);
    for (const [key, value] of Object.entries(edge.properties))
      assert.equal(imported.properties[key], value, `${edge.id} ${key}`);
  }
});

test("XMI import rejects entities, oversized and malformed files", async () => {
  await assert.rejects(
    umlXmiCodec.decode(
      `<?xml version="1.0"?><!DOCTYPE x [<!ENTITY e SYSTEM "file:///etc/passwd">]><xmi:XMI xmlns:xmi="${XMI}">&e;</xmi:XMI>`,
      registry,
    ),
    /entités/,
  );
  await assert.rejects(
    umlXmiCodec.decode(`<xmi:XMI xmlns:xmi="${XMI}"><uml:Model`, registry),
    /mal formé/,
  );
  await assert.rejects(
    umlXmiCodec.decode("<a/>".padEnd(5_000_001, " "), registry),
    /trop grand/,
  );
  await assert.rejects(
    umlXmiCodec.decode(`<xmi:XMI xmlns:xmi="${XMI}"/>`, registry),
    /aucun modèle/,
  );
  await assert.rejects(
    umlXmiCodec.decode(
      `<xmi:XMI xmlns:xmi="${XMI}" xmlns:uml="${UML}"><uml:Model xmi:id="m"><packagedElement xmi:type="uml:Class" xmi:id="a"/><packagedElement xmi:type="uml:Class" xmi:id="a"/></uml:Model></xmi:XMI>`,
      registry,
    ),
    /dupliqué/,
  );
});

test("XMI export refuses foreign shapes and invalid relationships", async () => {
  const all = createRegistryFromLibraries(bundledLibraries);
  const doc = sampleDocument();
  doc.nodes.push({
    id: "x",
    shapeId: "core:activity",
    label: "",
    position: { x: 0, y: 0 },
    size: { width: 80, height: 40 },
    properties: {},
  });
  await assert.rejects(umlXmiCodec.encode(doc, all), /non UML/);
  assert.equal(umlXmiCodec.carries(doc.nodes.at(-1), all), false);
  const bad = sampleDocument();
  bad.edges.push({
    id: "pkg-assoc",
    sourceNodeId: "sales",
    targetNodeId: "order",
    kind: "default",
    label: "",
    properties: {},
  });
  await assert.rejects(umlXmiCodec.encode(bad, registry), /classificateurs/);
});

test("tolerant import: Eclipse UML2 serialisation with implicit types and no diagram", async () => {
  const { value: doc, warnings } = await umlXmiCodec.decode(
    fixture("eclipse-uml2-style.uml"),
    registry,
  );
  assert.ok(warnings.some((w) => /Aucun diagramme/.test(w.message)));
  assert.ok(warnings.some((w) => /Usecase/.test(w.message)));
  const byLabel = (label) => doc.nodes.find((n) => n.label === label);
  const book = byLabel("Livre");
  assert.equal(book.properties["uml:attributes"], "-isbn : String {id}");
  assert.equal(
    book.properties["uml:operations"],
    "emprunter(jours : Integer) : Boolean",
  );
  assert.equal(
    book.properties["uml:documentation"],
    "Un ouvrage du catalogue.",
  );
  assert.equal(byLabel("Document").properties["uml:isAbstract"], true);
  assert.equal(byLabel("Etat").properties["uml:literals"], "Libre\nEmprunte");
  const generalization = doc.edges.find(
    (e) => e.properties["uml:relationship"] === "Generalization",
  );
  assert.equal(generalization.targetNodeId, byLabel("Document").id);
  const association = doc.edges.find(
    (e) => e.properties["uml:relationship"] === "Association",
  );
  // _authors is owned by Livre: navigable towards Auteur; _written is not.
  const fromBook = association.sourceNodeId === book.id;
  const props = association.properties;
  assert.equal(
    props[fromBook ? "uml:targetRole" : "uml:sourceRole"],
    "auteurs",
  );
  assert.equal(
    props[fromBook ? "uml:targetMultiplicity" : "uml:sourceMultiplicity"],
    "1..*",
  );
  assert.equal(
    props[fromBook ? "uml:targetNavigable" : "uml:sourceNavigable"],
    true,
  );
  assert.equal(
    props[fromBook ? "uml:sourceMultiplicity" : "uml:targetMultiplicity"],
    "*",
  );
  assert.deepEqual(
    umlIssues(doc).filter((i) => i.code !== "uml-name-clash"),
    [],
  );
  // Re-export is valid OMG XMI.
  const { value } = await umlXmiCodec.encode(doc, registry);
  assert.match(
    value,
    /xmlns:uml="http:\/\/www\.omg\.org\/spec\/UML\/20161101"/,
  );
});

test("tolerant import: XMI 2.1 with idref types and composition read from the part end", async () => {
  const { value: doc } = await umlXmiCodec.decode(
    fixture("xmi21-style.xmi"),
    registry,
  );
  const byLabel = (label) => doc.nodes.find((n) => n.label === label);
  assert.equal(byLabel("Roulant").shapeId, "uml:interface");
  assert.equal(
    byLabel("Camion").properties["uml:attributes"],
    '#charge : double = "vide"',
  );
  const composition = doc.edges.find(
    (e) => e.properties["uml:relationship"] === "Composition",
  );
  assert.equal(composition.sourceNodeId, byLabel("Camion").id);
  assert.equal(composition.targetNodeId, byLabel("Moteur").id);
  assert.equal(composition.properties["uml:targetRole"], "moteur");
  assert.equal(composition.properties["uml:targetMultiplicity"], "1");
  const realization = doc.edges.find(
    (e) => e.properties["uml:relationship"] === "Realization",
  );
  assert.equal(realization.targetNodeId, byLabel("Roulant").id);
  assert.ok(
    doc.edges.some((e) => e.properties["uml:relationship"] === "Dependency"),
  );
  assert.equal(doc.title, "Flotte");
});
