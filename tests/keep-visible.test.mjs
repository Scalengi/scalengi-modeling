import test from "node:test";
import assert from "node:assert/strict";
import {
  coveredBy,
  panelShadow,
  revealOffset,
  visibleCanvasArea,
} from "../packages/react/dist/keep-visible.js";

const rect = (left, top, right, bottom) => ({ left, top, right, bottom });
const canvas = rect(0, 0, 1280, 800);

test("a shape already visible with its margin does not move the canvas", () => {
  const visible = visibleCanvasArea(canvas, [rect(940, 0, 1280, 800)]);
  assert.deepEqual(revealOffset(rect(400, 300, 540, 380), visible, 40), {
    x: 0,
    y: 0,
  });
});

test("a panel on the right trims the visible area to its left edge", () => {
  assert.deepEqual(visibleCanvasArea(canvas, [rect(940, 0, 1280, 800)]), {
    left: 0,
    top: 0,
    right: 940,
    bottom: 800,
  });
  // A bottom sheet on a phone trims the bottom instead.
  assert.deepEqual(
    visibleCanvasArea(rect(0, 0, 390, 700), [rect(0, 434, 390, 700)]),
    { left: 0, top: 0, right: 390, bottom: 434 },
  );
  // A panel outside the canvas (beside it) changes nothing.
  assert.deepEqual(
    visibleCanvasArea(canvas, [rect(1280, 0, 1620, 800)]),
    canvas,
  );
});

test("a shape hidden by the panel gets the smallest pan that shows it with its margin", () => {
  const visible = visibleCanvasArea(canvas, [rect(940, 0, 1280, 800)]);
  // Right edge 1000 + margin 40 must end at 940: move left by 100, not recentre.
  assert.deepEqual(revealOffset(rect(900, 300, 1000, 360), visible, 40), {
    x: -100,
    y: 0,
  });
  // Cut at the top of the canvas: move down only as far as needed.
  assert.deepEqual(revealOffset(rect(200, -30, 300, 40), visible, 20), {
    x: 0,
    y: 50,
  });
  // Cut on the left: move right.
  assert.deepEqual(revealOffset(rect(-50, 300, 50, 360), visible, 10), {
    x: 60,
    y: 0,
  });
});

test("a shape larger than the visible area shows as much as possible, or stays put", () => {
  const visible = rect(0, 0, 940, 800);
  // Its start is visible, its end runs under the panel: bring it to the left edge.
  assert.deepEqual(revealOffset(rect(300, 100, 1500, 300), visible, 20), {
    x: -280,
    y: 0,
  });
  // Its end is visible, its start is off to the left: bring the end to the right edge.
  assert.deepEqual(revealOffset(rect(-900, 100, 400, 300), visible, 20), {
    x: 520,
    y: 0,
  });
  // It already spans the whole visible width: nothing moves.
  assert.deepEqual(revealOffset(rect(-100, 100, 1200, 300), visible, 20), {
    x: 0,
    y: 0,
  });
});

test("an empty visible area and sub-pixel corrections never pan", () => {
  assert.deepEqual(
    revealOffset(rect(0, 0, 10, 10), rect(100, 0, 100, 800), 10),
    { x: 0, y: 0 },
  );
  assert.deepEqual(
    revealOffset(rect(100, 100, 900.4, 200), rect(0, 0, 940, 800), 40),
    { x: 0, y: 0 },
  );
});

test("only a panel over the shape or its quick-add margin is a reason to move", () => {
  const panel = rect(940, 0, 1280, 800);
  // Far from the panel, even when cut by the canvas edge: not covered.
  assert.equal(coveredBy(rect(200, -30, 300, 40), panel, 20), false);
  // Its quick-add arrow on the right reaches under the panel: covered.
  assert.equal(coveredBy(rect(850, 300, 920, 360), panel, 40), true);
  // The shape itself under the panel: covered.
  assert.equal(coveredBy(rect(1000, 300, 1100, 360), panel, 10), true);
});

test("a panel beside the canvas hides what is pushed past that edge, not the other edges", () => {
  const narrowed = rect(0, 0, 940, 800);
  const shadow = panelShadow(narrowed, rect(940, 0, 1280, 800));
  assert.equal(coveredBy(rect(900, 300, 1000, 360), shadow, 10), true);
  assert.equal(coveredBy(rect(200, -30, 300, 40), shadow, 10), false);
  // A bottom sheet hides what lies below its top edge.
  const sheet = panelShadow(rect(0, 0, 390, 700), rect(0, 434, 390, 700));
  assert.equal(coveredBy(rect(100, 420, 200, 480), sheet, 10), true);
  assert.equal(coveredBy(rect(100, 100, 200, 160), sheet, 10), false);
});
