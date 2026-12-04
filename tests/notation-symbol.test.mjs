import test from "node:test";
import assert from "node:assert/strict";
import { symbolPlacement } from "../packages/react/dist/notation.js";

test("notation symbols stay inside rounded, pointed and cut silhouettes", () => {
  for (const [w, h] of [
    [140, 70],
    [200, 120],
  ]) {
    // Pill: the symbol's outer corner stays inside the rounded end.
    const pill = symbolPlacement("pill", w, h);
    const r = h / 2;
    const corner = { x: w - pill.right, y: pill.top };
    assert.ok(Math.hypot(corner.x - (w - r), corner.y - r) <= r - 3);
    // Event and chevron: left of the slanted right side at the symbol's top.
    const cut = Math.min(22, w / 7);
    for (const frame of ["event", "chevron"]) {
      const p = symbolPlacement(frame, w, h);
      const edge = w - cut + (cut * p.top) / (h / 2);
      assert.ok(w - p.right <= edge - 3, frame);
    }
    // Octagon: below the cut corner's diagonal.
    const oct = symbolPlacement("octagon", w, h);
    assert.ok(w - oct.right <= w - cut + oct.top - 3);
    // Cube: on the front face, below the depth band and left of the side face.
    const cube = symbolPlacement("cube", w, h);
    assert.ok(cube.top >= cut && cube.right >= cut);
    // Document: left of the folded corner.
    assert.ok(symbolPlacement("document", w, h).right >= cut + 3);
  }
  assert.equal(symbolPlacement("rectangle", 140, 70), undefined);
});
