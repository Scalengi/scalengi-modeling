import test from "node:test";
import assert from "node:assert/strict";
import {
  addNode,
  createDocument,
  createRegistryFromLibraries,
} from "../packages/core/dist/index.js";
import { bundledLibraries } from "../packages/libraries/dist/index.js";
import {
  BORDER_INNER_PX,
  BORDER_OUTER_PX,
  QUICK_ADD_HIDE_DELAY_MS,
  QUICK_ADD_INNER_PX,
  QUICK_ADD_REACH_PX,
  QuickAddHoverStore,
  borderAt,
  QUICK_ADD_ARROW_OFFSET,
  captionBelow,
  quickAddArrowCentre,
  quickAddMargin,
  quickAddSideAt,
} from "../packages/react/dist/hover-zones.js";

const registry = createRegistryFromLibraries(bundledLibraries);
const at = (doc, point, zoom = 1) =>
  borderAt(
    doc,
    registry,
    point,
    BORDER_OUTER_PX / zoom,
    BORDER_INNER_PX / zoom,
  );

test("a press near the outline, inside or outside, starts a link", () => {
  const doc = addNode(createDocument(), registry, "bpmn:task", { x: 0, y: 0 });
  const { width, height } = doc.nodes[0].size;
  // Wider than the former 8 px outside / 6 px inside band.
  assert.ok(at(doc, { x: width + 12, y: height / 2 }));
  assert.ok(at(doc, { x: width - 14, y: height / 2 }));
  assert.ok(at(doc, { x: width / 2, y: -12 }));
  // Too far out, or in the middle: no link, the shape moves.
  assert.equal(
    at(doc, { x: width + BORDER_OUTER_PX + 2, y: height / 2 }),
    undefined,
  );
  assert.equal(at(doc, { x: width / 2, y: height / 2 }), undefined);
  // Zoomed out, the same screen distance is a larger diagram distance.
  assert.ok(at(doc, { x: width + 24, y: height / 2 }, 0.5));
});

test("the centre of a small round shape still moves it", () => {
  const doc = addNode(createDocument(), registry, "bpmn:start-event", {
    x: 0,
    y: 0,
  });
  const { width, height } = doc.nodes[0].size;
  assert.equal(at(doc, { x: width / 2, y: height / 2 }), undefined);
  assert.equal(at(doc, { x: width / 2 + 3, y: height / 2 - 3 }), undefined);
  assert.ok(at(doc, { x: width + 6, y: height / 2 }));
});

test("a container keeps a thin inside band: its frame moves it", () => {
  const doc = addNode(createDocument(), registry, "bpmn:expanded-sub-process", {
    x: 0,
    y: 0,
  });
  const { width } = doc.nodes[0].size;
  assert.equal(at(doc, { x: width / 2, y: 12 }), undefined);
  assert.ok(at(doc, { x: width / 2, y: 4 }));
  assert.ok(at(doc, { x: width / 2, y: -12 }));
});

const task = { x: 0, y: 0, width: 160, height: 80 };

test("only the arrow of the approached side shows", () => {
  assert.equal(quickAddSideAt(task, { x: 155, y: 40 }, 1), "right");
  assert.equal(quickAddSideAt(task, { x: 170, y: 40 }, 1), "right");
  assert.equal(quickAddSideAt(task, { x: 80, y: 4 }, 1), "top");
  assert.equal(quickAddSideAt(task, { x: 80, y: 90 }, 1), "bottom");
  assert.equal(quickAddSideAt(task, { x: -10, y: 40 }, 1), "left");
  // Deep inside a large shape or far away: no arrow.
  const wide = { x: 0, y: 0, width: 300, height: 200 };
  assert.equal(quickAddSideAt(wide, { x: 150, y: 100 }, 1), null);
  assert.equal(
    quickAddSideAt(task, { x: 160 + QUICK_ADD_REACH_PX + 2, y: 5 }, 1),
    null,
  );
  assert.equal(
    quickAddSideAt(wide, { x: 300 - QUICK_ADD_INNER_PX - 2, y: 100 }, 1),
    null,
  );
});

test("pointing beside a hidden arrow shows it, even zoomed in", () => {
  // At zoom 3 the button lies 69 px beyond the edge, past the edge reach.
  const centre = quickAddArrowCentre(task, "bottom");
  assert.equal(
    quickAddSideAt(task, { x: centre.x + 16, y: centre.y }, 3),
    "bottom",
  );
  assert.ok(quickAddMargin(3) >= QUICK_ADD_ARROW_OFFSET + 13);
});

test("zones are measured in screen pixels", () => {
  // 30 diagram units outside is 60 px at zoom 2, 15 px at zoom 0.5.
  assert.equal(quickAddSideAt(task, { x: 190, y: 40 }, 0.5), "right");
  assert.equal(quickAddSideAt(task, { x: 190, y: 0 - 2 }, 2), null);
});

test("a shown arrow stays while the pointer heads to it or hesitates at a corner", () => {
  const arrow = quickAddArrowCentre(task, "right");
  assert.deepEqual(arrow, { x: 183, y: 40 });
  // Just beyond the button, past the reach: still shown once shown.
  assert.equal(quickAddSideAt(task, { x: 220, y: 40 }, 1, "right"), "right");
  assert.equal(quickAddSideAt(task, { x: 220, y: 40 }, 1, null), null);
  // Near the top-right corner, the top edge is only slightly closer.
  const corner = { x: 150, y: 6 };
  assert.equal(quickAddSideAt(task, corner, 1), "top");
  assert.equal(quickAddSideAt(task, corner, 1, "right"), "right");
  // Clearly at the top: the top arrow takes over.
  assert.equal(quickAddSideAt(task, { x: 80, y: 2 }, 1, "right"), "top");
});

test("the hover store hides after a delay and repaints only on change", async () => {
  const store = new QuickAddHoverStore(20);
  let calls = 0;
  store.subscribe(() => calls++);
  store.set({ id: "a", side: "right" });
  store.set({ id: "a", side: "right" });
  assert.equal(calls, 1);
  assert.equal(store.sideFor("a"), "right");
  assert.equal(store.sideFor("b"), null);
  store.set(null);
  assert.equal(store.sideFor("a"), "right");
  // Back before the delay: nothing hid.
  store.set({ id: "a", side: "right" });
  await new Promise((r) => setTimeout(r, 40));
  assert.equal(store.sideFor("a"), "right");
  store.set(null);
  await new Promise((r) => setTimeout(r, 40));
  assert.equal(store.get(), null);
  assert.equal(calls, 2);
  store.set({ id: "a", side: "top" });
  store.clear();
  assert.equal(store.get(), null);
  assert.ok(QUICK_ADD_HIDE_DELAY_MS > 0);
});

test("a tap mid-shape shows the nearest side's arrow, hovering there shows none", () => {
  const wide = { x: 0, y: 0, width: 300, height: 200 };
  assert.equal(quickAddSideAt(wide, { x: 240, y: 100 }, 1), null);
  assert.equal(
    quickAddSideAt(wide, { x: 240, y: 100 }, 1, null, true),
    "right",
  );
});

test("the arrow shows a little earlier than the first single-arrow release", () => {
  // alpha.26 showed it from 36 px inside / 44 px outside an edge.
  assert.ok(QUICK_ADD_REACH_PX > 44 && QUICK_ADD_REACH_PX <= 60);
  assert.ok(QUICK_ADD_INNER_PX > 36 && QUICK_ADD_INNER_PX <= 52);
  const wide = { x: 0, y: 0, width: 300, height: 200 };
  assert.equal(quickAddSideAt(wide, { x: 300 + 48, y: 10 }, 1), "right");
  assert.equal(quickAddSideAt(wide, { x: 150, y: 200 - 40 }, 1), "bottom");
});

test("the bottom arrow sits below the text drawn under a symbol", () => {
  const event = { x: 0, y: 0, width: 56, height: 56 };
  const center = { markerPosition: "center" };
  const node = (label, more = {}) => ({
    label,
    size: { width: 56, height: 56 },
    ...more,
  });
  // One line of text: 12.5 × 1.4 plus 7 px above and below.
  assert.equal(captionBelow(node("Reçue"), center), 32);
  assert.equal(captionBelow(node(""), center), 0);
  assert.equal(
    captionBelow(node("Reçue", { labelOffset: { x: 0, y: -80 } }), center),
    0,
  );
  assert.equal(captionBelow(node("Tâche"), {}), 0);
  const below = 32;
  const arrow = quickAddArrowCentre(event, "bottom", below);
  assert.equal(arrow.y, 56 + below + QUICK_ADD_ARROW_OFFSET);
  // Over the text, an arrow already shown stays while the pointer heads down.
  assert.equal(
    quickAddSideAt(event, { x: 28, y: 70 }, 1, "bottom", false, below),
    "bottom",
  );
  // Without the text, the same point is the arrow's own place.
  assert.equal(
    quickAddArrowCentre(event, "bottom").y,
    56 + QUICK_ADD_ARROW_OFFSET,
  );
});
