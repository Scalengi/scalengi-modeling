import assert from "node:assert/strict";
import { test } from "node:test";
import {
  addNode,
  createDocument,
  createRegistryFromLibraries,
} from "../packages/core/dist/index.js";
import { archimateCodec } from "../packages/archimate/dist/index.js";
import {
  archimateLibrary,
  archimateIssues,
} from "../packages/libraries/dist/index.js";

const registry = createRegistryFromLibraries([archimateLibrary]);
const fixture = `<?xml version="1.0" encoding="UTF-8"?>
<model xmlns="http://www.opengroup.org/xsd/archimate/3.0/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" identifier="model-1">
  <name>Architecture exemple</name>
  <elements>
    <element identifier="actor-1" xsi:type="BusinessActor"><name>Client &amp; partenaire</name></element>
    <element identifier="role-1" xsi:type="BusinessRole"><name>Utilisateur</name></element>
  </elements>
  <relationships><relationship identifier="rel-1" source="actor-1" target="role-1" xsi:type="Assignment"/></relationships>
  <views><diagrams><view identifier="view-1" xsi:type="Diagram">
    <node identifier="occ-actor" elementRef="actor-1" x="10" y="20" w="150" h="68" xsi:type="Element"/>
    <node identifier="occ-role" elementRef="role-1" x="300" y="20" w="150" h="68" xsi:type="Element"/>
    <connection identifier="occ-rel" relationshipRef="rel-1" source="occ-actor" target="occ-role" xsi:type="Relationship"/>
  </view></diagrams></views>
</model>`;

test("Archi Open Exchange imports semantic ids, view occurrences and exports a readable round trip", async () => {
  const imported = await archimateCodec.decode(fixture, registry);
  assert.equal(imported.value.nodes[0].shapeId, "archimate:business-actor");
  assert.equal(imported.value.nodes[1].shapeId, "archimate:role");
  assert.equal(imported.value.nodes[0].label, "Client & partenaire");
  assert.equal(
    imported.value.edges[0].properties["archimate:relationship"],
    "Assignment",
  );
  assert.equal(
    imported.value.edges[0].properties["archimate:relationshipRef"],
    "rel-1",
  );
  const exported = await archimateCodec.encode(imported.value, registry);
  assert.match(exported.value, /xsi:type="BusinessRole"/);
  assert.match(exported.value, /Client &amp; partenaire/);
  const again = await archimateCodec.decode(exported.value, registry);
  assert.deepEqual(
    again.value.nodes.map((node) => node.id),
    imported.value.nodes.map((node) => node.id),
  );
  assert.deepEqual(
    again.value.edges.map((edge) => edge.id),
    imported.value.edges.map((edge) => edge.id),
  );
});

test("unsupported concepts and active XML content fail explicitly", async () => {
  await assert.rejects(
    () =>
      archimateCodec.decode(
        fixture.replace('BusinessRole"', 'Contract"'),
        registry,
      ),
    /non pris en charge/,
  );
  await assert.rejects(
    () =>
      archimateCodec.decode(
        `<!DOCTYPE model [<!ENTITY x "danger">]>${fixture}`,
        registry,
      ),
    /DTD et entités XML interdites/,
  );
});

test("mixed diagrams are not silently exported as ArchiMate", async () => {
  const document = createDocument();
  document.nodes.push({
    id: "core-node",
    shapeId: "core:activity",
    label: "Autre",
    position: { x: 0, y: 0 },
    size: { width: 140, height: 60 },
    properties: {},
  });
  await assert.rejects(
    () =>
      archimateCodec.encode(
        document,
        new Map([
          ...registry,
          [
            "core:activity",
            {
              id: "core:activity",
              title: "Activité",
              category: "Essentiel",
              kind: "rounded",
              defaultSize: { width: 140, height: 60 },
              color: "#000",
            },
          ],
        ]),
      ),
    /non ArchiMate/,
  );
});

test("first semantic rule rejects invalid triggering source", () => {
  const doc = createDocument();
  doc.nodes = ["source", "target"].map((id, i) => ({
    id,
    shapeId: i ? "archimate:event" : "archimate:business-object",
    label: id,
    position: { x: i * 200, y: 0 },
    size: { width: 150, height: 68 },
    properties: {},
  }));
  doc.edges = [
    {
      id: "edge",
      sourceNodeId: "source",
      targetNodeId: "target",
      kind: "archimate",
      label: "",
      properties: { "archimate:relationship": "Triggering" },
    },
  ];
  assert.ok(
    archimateIssues(doc, registry).some(
      (issue) => issue.code === "archimate-trigger-source",
    ),
  );
});

test("ArchiMate 4 palette provides distinct visual objects and exportable concepts", async () => {
  assert.equal(archimateLibrary.shapes.length, 58);
  assert.ok(
    new Set(archimateLibrary.shapes.map((shape) => shape.visual?.frame)).size >=
      7,
  );
  for (const shape of archimateLibrary.shapes) {
    assert.equal(
      shape.visual?.icon,
      undefined,
      `Badge générique : ${shape.id}`,
    );
    assert.ok(
      shape.visual?.symbol || shape.visual?.frame === "group",
      `Notation absente : ${shape.id}`,
    );
    assert.ok(shape.visual?.fill, `Remplissage absent : ${shape.id}`);
    const document = addNode(createDocument(), registry, shape.id, {
      x: 10,
      y: 20,
    });
    const encoded = await archimateCodec.encode(document, registry);
    assert.match(encoded.value, /<element identifier=/);
    const decoded = await archimateCodec.decode(encoded.value, registry);
    assert.equal(
      decoded.value.nodes.length,
      1,
      `Réimport impossible : ${shape.id}`,
    );
  }
});
