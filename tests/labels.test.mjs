import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  addNode,
  connectElements,
  createDocument,
  createRegistryFromLibraries,
  estimateLinkLabelBox,
  linkLabelCenter,
  moveNodeLabel,
  placeLinkLabel,
  transposeDocument,
  validateDocument,
  wrapLinkLabel,
  LINK_LABEL_MAX_WIDTH,
} from "../packages/core/dist/index.js";
import { bundledLibraries } from "../packages/libraries/dist/index.js";
import { bpmnCodec } from "../packages/bpmn/dist/index.js";

const registry = createRegistryFromLibraries(bundledLibraries);
const fixture = () =>
  readFile(new URL("./fixtures/labels.bpmn", import.meta.url), "utf8");
const byId = (doc, id) =>
  doc.nodes.find((n) => n.id === id) ?? doc.edges.find((e) => e.id === id);

test("text placed by hand in another modeler keeps its place", async () => {
  const { value } = await bpmnCodec.decode(await fixture(), registry);
  // Above the start event, right of the gateway, left of the data store.
  assert.deepEqual(byId(value, "Start").labelOffset, { x: 0, y: -83 });
  assert.deepEqual(byId(value, "Check").labelOffset, { x: 65, y: -70 });
  assert.deepEqual(byId(value, "Archive").labelOffset, { x: -75, y: -39 });
  // Right under its symbol is the default place: nothing is kept.
  assert.equal(byId(value, "Done").labelOffset, undefined);
  assert.equal(byId(value, "Refused").labelOffset, undefined);
  // Link texts keep their offset from the middle of the line.
  assert.deepEqual(byId(value, "Yes").labelPosition, {
    along: "middle",
    beside: false,
    offset: { x: -53, y: -13 },
  });
  assert.equal(byId(value, "F1").labelPosition, undefined);
});

test("moved text is written as BPMN label bounds and read back", async () => {
  const { value } = await bpmnCodec.decode(await fixture(), registry);
  const xml = (await bpmnCodec.encode(value, registry)).value;
  // Only moved text gets label bounds; the rest is left to the reader.
  assert.equal(xml.match(/<bpmndi:BPMNLabel>/g)?.length, 5);
  assert.match(
    xml,
    /<dc:Bounds x="100" y="100" width="36" height="36"\/><bpmndi:BPMNLabel><dc:Bounds /,
  );
  const { value: again } = await bpmnCodec.decode(xml, registry);
  // Export names elements anew: they are found again by their text.
  const named = (doc, label) =>
    doc.nodes.find((n) => n.label === label) ??
    doc.edges.find((e) => e.label === label);
  for (const id of ["Start", "Check", "Archive"])
    assert.deepEqual(
      named(again, byId(value, id).label).labelOffset,
      byId(value, id).labelOffset,
      id,
    );
  for (const id of ["Yes", "No"])
    assert.deepEqual(
      named(again, byId(value, id).label).labelPosition,
      byId(value, id).labelPosition,
      id,
    );
});

test("a link's text sits at the start, middle or end, beside the line", () => {
  const route = {
    points: [
      { x: 0, y: 0 },
      { x: 200, y: 0 },
    ],
    label: { x: 100, y: 0 },
  };
  const box = { width: 40, height: 24 };
  assert.deepEqual(linkLabelCenter(route, undefined, box), { x: 100, y: 0 });
  const above = linkLabelCenter(route, { along: "middle", beside: true }, box);
  assert.ok(above.y <= -12 - 4, JSON.stringify(above));
  const start = linkLabelCenter(route, { along: "start", beside: true }, box);
  assert.ok(start.x - box.width / 2 >= 10 && start.x < 100);
  assert.ok(start.y < 0);
  const end = linkLabelCenter(route, { along: "end", beside: true }, box);
  assert.ok(end.x + box.width / 2 <= 190 && end.x > 100);
  // Upright: the text sits to the right of the line.
  const upright = linkLabelCenter(
    {
      points: [
        { x: 0, y: 0 },
        { x: 0, y: 200 },
      ],
      label: { x: 0, y: 100 },
    },
    { along: "middle", beside: true, offset: { x: 0, y: 5 } },
    box,
  );
  assert.ok(upright.x >= box.width / 2 + 4);
  assert.equal(upright.y, 105);
  assert.deepEqual(estimateLinkLabelBox("", 10), { width: 14, height: 22 });
});

test("text moves are bounded, rounded and settle back home", () => {
  let doc = addNode(createDocument("T"), registry, "bpmn:start-event", {
    x: 0,
    y: 0,
  });
  doc = addNode(doc, registry, "bpmn:end-event", { x: 200, y: 0 });
  doc = connectElements(doc, {
    sourceNodeId: doc.nodes[0].id,
    targetNodeId: doc.nodes[1].id,
  });
  doc.edges[0].label = "Oui";
  const [start] = doc.nodes,
    [link] = doc.edges;
  const moved = moveNodeLabel(doc, start.id, { x: 10.4, y: -30.6 });
  assert.deepEqual(moved.nodes[0].labelOffset, { x: 10, y: -31 });
  // Within two pixels of home, the text is home.
  assert.equal(
    "labelOffset" in moveNodeLabel(moved, start.id, { x: 1, y: -2 }).nodes[0],
    false,
  );
  assert.equal(
    "labelOffset" in moveNodeLabel(moved, start.id, null).nodes[0],
    false,
  );
  assert.throws(
    () => moveNodeLabel(doc, start.id, { x: 5000, y: 0 }),
    /Position du texte invalide/,
  );
  const placed = placeLinkLabel(doc, link.id, { along: "end", beside: true });
  assert.deepEqual(placed.edges[0].labelPosition, {
    along: "end",
    beside: true,
  });
  // Back over the middle of the line: nothing is stored.
  assert.equal(
    "labelPosition" in
      placeLinkLabel(placed, link.id, { along: "middle", beside: false })
        .edges[0],
    false,
  );
  assert.throws(() =>
    placeLinkLabel(doc, link.id, { along: "side", beside: true }),
  );
  // The closed document contract checks both fields.
  validateDocument(moved, registry);
  validateDocument(placed, registry);
  assert.throws(
    () =>
      validateDocument(
        {
          ...placed,
          edges: [{ ...placed.edges[0], labelPosition: { along: "end" } }],
        },
        registry,
      ),
    /Position du texte invalide/,
  );
  // Vertical pools lay out through the transposed document: offsets swap.
  const both = placeLinkLabel(moved, link.id, {
    along: "middle",
    beside: false,
    offset: { x: 3, y: 9 },
  });
  const flipped = transposeDocument(both);
  assert.deepEqual(flipped.nodes[0].labelOffset, { x: -31, y: 10 });
  assert.deepEqual(flipped.edges[0].labelPosition.offset, { x: 9, y: 3 });
  assert.deepEqual(transposeDocument(flipped), both);
});

const colorsFixture = () =>
  readFile(new URL("./fixtures/colors.bpmn", import.meta.url), "utf8");

test("colors from other modelers are read, quietly", async () => {
  const { value, warnings } = await bpmnCodec.decode(
    await colorsFixture(),
    registry,
  );
  assert.deepEqual(warnings, []);
  assert.deepEqual(byId(value, "Check").style, {
    fill: "#bbdefb",
    stroke: "#1e88e5",
    textColor: "#0d47a1",
  });
  // The older vocabulary; #rgb widened.
  assert.deepEqual(byId(value, "Done").style, {
    fill: "#ffccee",
    stroke: "#e53935",
  });
  // Named colors and broken hex values stay with the source tool.
  assert.equal(byId(value, "Start").style, undefined);
  assert.deepEqual(byId(value, "F2").style, {
    stroke: "#43a047",
    textColor: "#1b5e20",
  });
});

test("colors are written as BPMN in Color and read back", async () => {
  const { value } = await bpmnCodec.decode(await colorsFixture(), registry);
  const { value: xml } = await bpmnCodec.encode(value, registry);
  assert.match(
    xml,
    /xmlns:color="http:\/\/www\.omg\.org\/spec\/BPMN\/non-normative\/color\/1\.0"/,
  );
  assert.doesNotMatch(xml, /biocolor|bioc:/);
  assert.match(xml, /color:background-color="#bbdefb"/);
  assert.match(xml, /color:border-color="#43a047"/);
  // The task's text color travels on a label without bounds: its text
  // stays where every modeler puts it.
  assert.match(xml, /<bpmndi:BPMNLabel color:color="#0d47a1"\/>/);
  const { value: again } = await bpmnCodec.decode(xml, registry);
  // Exported identifiers are Scalengi's own: elements are matched by name.
  const named = (doc, label) =>
    [...doc.nodes, ...doc.edges].find((e) => e.label === label);
  for (const label of ["Vérifier", "Close", "Conforme"])
    assert.deepEqual(
      named(again, label).style,
      named(value, label).style,
      label,
    );
  // A diagram without colors declares no color vocabulary.
  const { value: plain } = await bpmnCodec.decode(await fixture(), registry);
  assert.doesNotMatch(
    (await bpmnCodec.encode(plain, registry)).value,
    /xmlns:color/,
  );
});

test("a link's text breaks between words past its width", () => {
  assert.deepEqual(wrapLinkLabel("Oui"), ["Oui"]);
  const lines = wrapLinkLabel(
    "Si la demande est urgente et validée par le client",
  );
  assert.ok(lines.length >= 2);
  assert.equal(
    lines.join(" "),
    "Si la demande est urgente et validée par le client",
  );
  for (const line of lines)
    assert.ok(line.length * 11.5 * 0.6 <= LINK_LABEL_MAX_WIDTH, line);
  // A word longer than a line is cut; typed line breaks are kept.
  assert.ok(wrapLinkLabel("x".repeat(60)).length >= 2);
  assert.deepEqual(wrapLinkLabel("Oui\nNon"), ["Oui", "Non"]);
  // The box grows downwards with the lines.
  const one = estimateLinkLabelBox("Oui");
  const two = estimateLinkLabelBox("Oui\nNon");
  assert.equal(two.width, one.width);
  assert.ok(two.height > one.height);
});
