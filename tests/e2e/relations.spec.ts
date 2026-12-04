import { expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

const saved = (page: Page) =>
  page.evaluate(
    () =>
      JSON.parse(
        localStorage.getItem("scalengi-diagram.studio.document.v3") ?? "{}",
      ) as {
        nodes: {
          label: string;
          position: { x: number; y: number };
          size: { width: number; height: number };
        }[];
        edges: {
          sourceAnchor?: { x: number; y: number };
          targetAnchor?: { x: number; y: number };
          waypoints?: { x: number; y: number }[];
        }[];
      },
  );

async function box(locator: Locator) {
  const b = await locator.boundingBox();
  if (!b) throw new Error("Forme invisible");
  return b;
}

async function drag(
  page: Page,
  from: { x: number; y: number },
  to: { x: number; y: number },
) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move((from.x + to.x) / 2, (from.y + to.y) / 2, {
    steps: 6,
  });
  await page.mouse.move(to.x, to.y, { steps: 6 });
  await page.mouse.up();
}

/** Draws a link the way a person does: press just outside the source's right edge, slide. */
async function linkByOutline(page: Page, from: Locator, to: Locator) {
  const a = await box(from),
    b = await box(to);
  await drag(
    page,
    { x: a.x + a.width + 2, y: a.y + 14 },
    { x: b.x + b.width / 2, y: b.y + b.height / 2 },
  );
}

/** Moves to where a side's quick-add arrow sits: approaching that side shows it. */
async function approach(node: Locator, side: string) {
  if (!(await node.getAttribute("class"))?.includes("selected"))
    await node.click();
  const arrow = node.getByRole("button", {
    name: `Ajout rapide ${{ right: "Droite", left: "Gauche", top: "Haut", bottom: "Bas" }[side]}`,
  });
  await arrow.hover({ force: true });
  await expect(node.locator(".sd-quick-zone.is-shown")).toHaveClass(
    new RegExp(`sd-quick-${side}`),
  );
  return arrow;
}

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => localStorage.clear());
  await page.reload();
});

test("sliding from an outline links two shapes, Alt pins a precise point", async ({
  page,
}) => {
  const idea = page.locator(".react-flow__node", { hasText: "Une idée" });
  const decision = page.locator(".react-flow__node", {
    hasText: "Une décision",
  });
  const a = await box(idea),
    b = await box(decision);
  await page.mouse.move(a.x + a.width + 2, a.y + 14);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 8 });
  // The preview line runs toward a highlighted target that floats.
  await expect(page.locator(".sd-connection-preview")).toBeVisible();
  await expect(
    page.locator('.sd-link-tool .sd-attach-preview[data-precise="false"]'),
  ).toHaveCount(2);
  await page.mouse.up();
  await expect(page.locator(".react-flow__edge-path")).toHaveCount(1);
  const floating = (await saved(page)).edges[0]!;
  expect(floating.sourceAnchor).toBeUndefined();
  expect(floating.targetAnchor).toBeUndefined();

  // With Alt, the link leaves from that precise outline point.
  await page.mouse.click(10, 10);
  const a2 = await box(idea),
    b2 = await box(decision);
  await page.keyboard.down("Alt");
  await drag(
    page,
    { x: a2.x + a2.width * 0.3, y: a2.y + a2.height + 2 },
    { x: b2.x + 40, y: b2.y + b2.height / 2 },
  );
  await page.keyboard.up("Alt");
  await expect(page.locator(".react-flow__edge-path")).toHaveCount(2);
  const precise = (await saved(page)).edges[1]!;
  expect(precise.sourceAnchor?.y).toBe(1);
});

test("a selected link moves its ends, bends and returns to the automatic route", async ({
  page,
}) => {
  const idea = page.locator(".react-flow__node", { hasText: "Une idée" });
  const decision = page.locator(".react-flow__node", {
    hasText: "Une décision",
  });
  await linkByOutline(page, idea, decision);
  await expect(page.locator(".react-flow__edge-path")).toHaveCount(1);
  const path = await box(page.locator(".react-flow__edge-path").first());
  await page.mouse.click(path.x + path.width / 2, path.y + path.height / 2);
  await expect(page.locator(".sd-link-end")).toHaveCount(2);

  // Orthogonal link: drag its middle segment down.
  const segment = await box(page.locator(".sd-link-segment").first());
  await drag(
    page,
    { x: segment.x + segment.width / 2, y: segment.y + segment.height / 2 },
    { x: segment.x + segment.width / 2, y: segment.y + 60 },
  );
  await expect
    .poll(async () => (await saved(page)).edges[0]?.waypoints?.length ?? 0)
    .toBeGreaterThan(0);

  // Target end dropped on the top of the decision: precise point.
  const end = await box(page.locator('.sd-link-end[data-end="target"]'));
  const target = await box(decision);
  await drag(
    page,
    { x: end.x + end.width / 2, y: end.y + end.height / 2 },
    { x: target.x + target.width / 2, y: target.y + 2 },
  );
  // Near the top vertex of the diamond, projected on its outline.
  await expect
    .poll(async () => {
      const anchor = (await saved(page)).edges[0]?.targetAnchor;
      return !!anchor && Math.abs(anchor.x - 0.5) < 0.02 && anchor.y < 0.02;
    })
    .toBe(true);

  await page.getByRole("tab", { name: "Style" }).click();
  await page.getByRole("button", { name: "Tracé automatique" }).click();
  const reset = (await saved(page)).edges[0]!;
  expect(reset.waypoints).toBeUndefined();
  expect(reset.targetAnchor).toBeUndefined();
});

test("centre alignment guides snap a moved shape; the host can switch them off", async ({
  page,
}) => {
  const idea = page.locator(".react-flow__node", { hasText: "Une idée" });
  await expect(
    page.getByRole("button", { name: "Lignes d’alignement" }),
  ).toHaveCount(0);
  const before = await saved(page);
  const ideaNode = before.nodes.find((n) => n.label === "Une idée")!;
  const decision = before.nodes.find((n) => n.label === "Une décision")!;
  const zoom = await page.evaluate(() => {
    const transform = document.querySelector<HTMLElement>(
      ".react-flow__viewport",
    )!.style.transform;
    return Number(/scale\(([\d.]+)\)/.exec(transform)![1]);
  });
  // Bring the idea within a few pixels of the decision's centre line.
  const gap =
    decision.position.y +
    decision.size.height / 2 -
    (ideaNode.position.y + ideaNode.size.height / 2);
  const a = await box(idea);
  const start = { x: a.x + a.width / 2, y: a.y + a.height / 2 };
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(start.x + 20, start.y + (gap + 1.2) * zoom, {
    steps: 10,
  });
  await expect(page.locator(".sd-alignment-guides line")).toHaveCount(1);
  await page.mouse.up();
  await expect(page.locator(".sd-alignment-guides line")).toHaveCount(0);
  await expect
    .poll(async () => {
      const node = (await saved(page)).nodes.find(
        (n) => n.label === "Une idée",
      )!;
      return node.position.y + node.size.height / 2;
    })
    .toBe(decision.position.y + decision.size.height / 2);

  // Turned off by the integration (a profile preference in Scalengi).
  await page.goto("/?guides=off");
  const b = await box(idea);
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width / 2 + 10, b.y + b.height / 2 + zoom, {
    steps: 6,
  });
  await expect(page.locator(".sd-alignment-guides line")).toHaveCount(0);
  await page.mouse.up();
});

test("bends follow dragged shapes live and the resize grip hides while dragging", async ({
  page,
}) => {
  const idea = page.locator(".react-flow__node", { hasText: "Une idée" });
  const decision = page.locator(".react-flow__node", {
    hasText: "Une décision",
  });
  await linkByOutline(page, idea, decision);
  await expect(page.locator(".react-flow__edge-path")).toHaveCount(1);
  const path = await box(page.locator(".react-flow__edge-path").first());
  await page.mouse.click(path.x + path.width / 2, path.y + path.height / 2);
  await page.getByRole("tab", { name: "Style" }).click();
  await page.getByLabel("Tracé").selectOption("straight");
  // Bend the straight link by dragging its middle grip.
  const insert = await box(page.locator(".sd-link-insert").first());
  await drag(
    page,
    { x: insert.x + insert.width / 2, y: insert.y + insert.height / 2 },
    { x: insert.x + insert.width / 2, y: insert.y + insert.height / 2 + 80 },
  );
  await expect
    .poll(async () => (await saved(page)).edges[0]?.waypoints?.length ?? 0)
    .toBe(1);
  const bend = (await saved(page)).edges[0]!.waypoints![0]!;

  // One end moves: mid-gesture the grip is gone and the bend already follows.
  await idea.click();
  await expect(idea.locator(".sd-resize-control")).toHaveCount(1);
  const pathBefore = await page
    .locator(".react-flow__edge-path")
    .first()
    .getAttribute("d");
  const start = await box(idea);
  await page.mouse.move(start.x + start.width / 2, start.y + start.height / 2);
  await page.mouse.down();
  await page.mouse.move(
    start.x + start.width / 2 - 120,
    start.y + start.height / 2 + 60,
    { steps: 8 },
  );
  await expect(idea.locator(".sd-resize-control")).toHaveCount(0);
  await expect(idea.locator(".sd-quick-zone").first()).toBeHidden();
  await page.mouse.up();
  await expect(idea.locator(".sd-resize-control")).toHaveCount(1);
  await expect
    .poll(async () => (await saved(page)).edges[0]!.waypoints![0]!.x)
    .toBeLessThan(bend.x - 1);
  expect(
    await page.locator(".react-flow__edge-path").first().getAttribute("d"),
  ).not.toBe(pathBefore);

  // Both ends move together: the bend translates live, before the release.
  const moved = (await saved(page)).edges[0]!.waypoints![0]!;
  const zoom = await page.evaluate(() => {
    const transform = document.querySelector<HTMLElement>(
      ".react-flow__viewport",
    )!.style.transform;
    return Number(/scale\(([\d.]+)\)/.exec(transform)![1]);
  });
  const viewport = await box(page.locator(".react-flow__pane"));
  const flowToScreen = await page.evaluate(() => {
    const t = document.querySelector<HTMLElement>(".react-flow__viewport")!
      .style.transform;
    const m = /translate\(([-\d.]+)px, ([-\d.]+)px\)/.exec(t)!;
    return { x: Number(m[1]), y: Number(m[2]) };
  });
  const bendOnScreen = () => ({
    x: viewport.x + flowToScreen.x + moved.x * zoom,
    y: viewport.y + flowToScreen.y + moved.y * zoom,
  });
  const ideaBox = await box(idea),
    decisionBox = await box(decision);
  // Rubber-band select both shapes from an empty corner of the canvas.
  const left = Math.min(ideaBox.x, decisionBox.x) - 20,
    top = Math.min(ideaBox.y, decisionBox.y, bendOnScreen().y) - 20;
  const right =
      Math.max(ideaBox.x + ideaBox.width, decisionBox.x + decisionBox.width) +
      20,
    bottom =
      Math.max(
        ideaBox.y + ideaBox.height,
        decisionBox.y + decisionBox.height,
        bendOnScreen().y,
      ) + 20;
  await page.keyboard.down("Shift");
  await drag(page, { x: left, y: top }, { x: right, y: bottom });
  await page.keyboard.up("Shift");
  await expect(page.locator(".react-flow__node.selected")).toHaveCount(2);
  const grab = await box(idea);
  await page.mouse.move(grab.x + grab.width / 2, grab.y + grab.height / 2);
  await page.mouse.down();
  await page.mouse.move(
    grab.x + grab.width / 2,
    grab.y + grab.height / 2 + 100,
    {
      steps: 8,
    },
  );
  // Mid-gesture the bend sits under the moved shapes (guides may snap a few units).
  const bendY = (d: string) => {
    const numbers = [...d.matchAll(/-?\d+(?:\.\d+)?/g)].map(Number);
    for (let i = 0; i + 1 < numbers.length; i += 2)
      if (Math.abs(numbers[i]! - moved.x) < 1.5) return numbers[i + 1]!;
    return Number.NaN;
  };
  const live = bendY(
    (await page.locator(".react-flow__edge-path").first().getAttribute("d"))!,
  );
  expect(live - moved.y).toBeGreaterThan(50 / zoom);
  await page.mouse.up();
  await expect
    .poll(async () => (await saved(page)).edges[0]!.waypoints![0]!.y)
    .toBeCloseTo(live, 1);
});

test("sliding from a quick-add arrow draws a link without switching tools", async ({
  page,
}) => {
  const idea = page.locator(".react-flow__node", { hasText: "Une idée" });
  const decision = page.locator(".react-flow__node", {
    hasText: "Une décision",
  });
  const arrow = await box(await approach(idea, "right"));
  const b = await box(decision);
  await drag(
    page,
    { x: arrow.x + arrow.width / 2, y: arrow.y + arrow.height / 2 },
    { x: b.x + b.width / 2, y: b.y + b.height / 2 },
  );
  await expect.poll(async () => (await saved(page)).edges.length).toBe(1);
  await expect(page.locator(".sd-quick-palette")).toHaveCount(0);

  // Dropped on empty canvas: choose the shape to create, already linked.
  const nodes = (await saved(page)).nodes.length;
  const again = await box(await approach(idea, "bottom"));
  const pane = await box(page.locator(".react-flow__pane"));
  await drag(
    page,
    { x: again.x + again.width / 2, y: again.y + again.height / 2 },
    {
      x: again.x + again.width / 2,
      y: Math.min(again.y + 180, pane.y + pane.height - 120),
    },
  );
  const palette = page.getByRole("dialog", { name: "Créer un élément relié" });
  await expect(palette).toBeVisible();
  // Keyboard: arrows move between shapes, Escape closes without creating.
  const shapes = palette.locator(".sd-quick-shapes [data-menu-item]");
  await shapes.first().focus();
  await page.keyboard.press("ArrowRight");
  await expect(shapes.nth(1)).toBeFocused();
  await page.keyboard.press("ArrowLeft");
  await expect(shapes.first()).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(palette).toHaveCount(0);
  expect((await saved(page)).nodes.length).toBe(nodes);
  const retry = await box(await approach(idea, "bottom"));
  await drag(
    page,
    { x: retry.x + retry.width / 2, y: retry.y + retry.height / 2 },
    {
      x: retry.x + retry.width / 2,
      y: Math.min(retry.y + 180, pane.y + pane.height - 120),
    },
  );
  await expect(palette).toBeVisible();
  await palette.locator(".sd-quick-shapes button").first().click();
  await expect(palette).toHaveCount(0);
  await expect
    .poll(async () => (await saved(page)).nodes.length)
    .toBe(nodes + 1);
  await expect.poll(async () => (await saved(page)).edges.length).toBe(2);

  // A plain click on the arrow still opens the quick-add choices.
  await (await approach(idea, "right")).click();
  await expect(idea.locator(".sd-quick-palette")).toBeVisible();
});

test("two-finger scroll pans the canvas, Ctrl + wheel zooms", async ({
  page,
}) => {
  const transform = () =>
    page.evaluate(
      () =>
        document.querySelector<HTMLElement>(".react-flow__viewport")!.style
          .transform,
    );
  const pane = await box(page.locator(".react-flow__pane"));
  await page.mouse.move(pane.x + 40, pane.y + 40);
  const before = await transform();
  const scale = (t: string) => /scale\(([\d.]+)\)/.exec(t)![1];
  await page.mouse.wheel(0, 120);
  await expect.poll(transform).not.toBe(before);
  expect(scale(await transform())).toBe(scale(before));
  const panned = await transform();
  await page.keyboard.down("Control");
  await page.mouse.wheel(0, -200);
  await page.keyboard.up("Control");
  await expect
    .poll(async () => scale(await transform()))
    .not.toBe(scale(panned));
});

test("pressing on a shape's outline draws a link, its middle still moves it", async ({
  page,
}) => {
  const idea = page.locator(".react-flow__node", { hasText: "Une idée" });
  const decision = page.locator(".react-flow__node", {
    hasText: "Une décision",
  });
  const a = await box(idea),
    b = await box(decision);
  const edge = { x: a.x + a.width + 2, y: a.y + 14 };
  await page.mouse.move(edge.x, edge.y);
  await expect(page.locator(".sd-border-hover")).toHaveCount(1);
  await expect(page.locator(".sd-editor")).toHaveAttribute(
    "data-border",
    "true",
  );
  // A click on the outline selects the shape, it draws nothing.
  await page.mouse.click(edge.x, edge.y);
  await expect(idea).toHaveClass(/selected/);
  expect((await saved(page)).edges).toHaveLength(0);

  const before = (await saved(page)).nodes.find(
    (n) => n.label === "Une idée",
  )!.position;
  // The properties panel opened: measure again, aim at the visible part.
  const a2 = await box(idea),
    b2 = await box(decision);
  const from = { x: a2.x + a2.width + 2, y: a2.y + 14 };
  await drag(page, from, { x: b2.x + 40, y: b2.y + b2.height / 2 });
  await expect.poll(async () => (await saved(page)).edges.length).toBe(1);
  expect(
    (await saved(page)).nodes.find((n) => n.label === "Une idée")!.position,
  ).toEqual(before);

  // Away from the outline the dot disappears and a slide moves the shape.
  const middle = { x: a2.x + a2.width / 2 + 30, y: a2.y + a2.height / 2 };
  await page.mouse.move(middle.x, middle.y);
  await expect(page.locator(".sd-border-hover")).toHaveCount(0);
  await drag(page, middle, { x: middle.x, y: middle.y + 90 });
  await expect
    .poll(
      async () =>
        (await saved(page)).nodes.find((n) => n.label === "Une idée")!.position
          .y,
    )
    .toBeGreaterThan(before.y + 10);
  expect((await saved(page)).edges).toHaveLength(1);
});

test("a selected shape shows its resize grip under the pointer, one quick-add arrow per approached side", async ({
  page,
}) => {
  const idea = page.locator(".react-flow__node", { hasText: "Une idée" });
  await idea.click();
  await expect(idea).toHaveClass(/selected/);
  const grip = idea.locator(".sd-resize-control");
  const shown = idea.locator(".sd-quick-zone.is-shown");
  await expect(grip).toHaveCount(1);
  const pane = await box(page.locator(".react-flow__pane"));
  await page.mouse.move(pane.x + 20, pane.y + pane.height - 20);
  await expect(grip).toHaveCSS("opacity", "0");
  await expect(shown).toHaveCount(0);
  await idea.hover();
  await expect(grip).toHaveCSS("opacity", "1");

  const a = await box(idea);
  const midY = a.y + a.height / 2;
  // Near the right edge, inside or a little outside: the right arrow alone.
  for (const x of [a.x + a.width - 12, a.x + a.width + 8]) {
    await page.mouse.move(x, midY);
    await expect(shown).toHaveCount(1);
    await expect(shown).toHaveClass(/sd-quick-right/);
    await expect(shown).toHaveCSS("opacity", "1");
  }
  await expect(idea.locator(".sd-quick-zone:not(.is-shown)")).toHaveCount(3);
  // Approaching the top edge swaps to the top arrow.
  await page.mouse.move(a.x + a.width / 2, a.y + 6, { steps: 4 });
  await expect(shown).toHaveCount(1);
  await expect(shown).toHaveClass(/sd-quick-top/);

  // Beside the right arrow, not on it, it stays; it lingers briefly when the
  // pointer drifts away, then hides.
  await page.mouse.move(a.x + a.width + 20, midY, { steps: 4 });
  await expect(shown).toHaveClass(/sd-quick-right/);
  const arrow = await box(
    idea.getByRole("button", { name: "Ajout rapide Droite" }),
  );
  await page.mouse.move(arrow.x + arrow.width + 20, arrow.y - 16, {
    steps: 4,
  });
  await expect(shown).toHaveClass(/sd-quick-right/);
  await page.mouse.move(arrow.x + arrow.width + 140, arrow.y - 120);
  await expect(shown).toHaveCount(1);
  await expect(shown).toHaveCount(0);
});

test("a press anywhere near the outline, not just on it, draws a link", async ({
  page,
}) => {
  const idea = page.locator(".react-flow__node", { hasText: "Une idée" });
  const decision = page.locator(".react-flow__node", {
    hasText: "Une décision",
  });
  const a = await box(idea),
    b = await box(decision);
  // A few pixels inside the outline: the dot shows and a slide links.
  const inside = { x: a.x + a.width - 12, y: a.y + 14 };
  await page.mouse.move(inside.x, inside.y);
  await expect(page.locator(".sd-border-hover")).toHaveCount(1);
  await drag(page, inside, { x: b.x + 40, y: b.y + b.height / 2 });
  await expect.poll(async () => (await saved(page)).edges.length).toBe(1);
  // A little outside, above the shape.
  const above = { x: a.x + 30, y: a.y - 11 };
  await page.mouse.move(above.x, above.y);
  await expect(page.locator(".sd-border-hover")).toHaveCount(1);
  // Released on empty canvas: the palette offers the shape to create, linked.
  const pane = await box(page.locator(".react-flow__pane"));
  await drag(page, above, {
    x: above.x,
    y: Math.max(pane.y + 40, above.y - 160),
  });
  await expect(
    page.getByRole("dialog", { name: "Créer un élément relié" }),
  ).toBeVisible();
});

for (const side of ["right", "bottom"] as const) {
  test(`clicking the ${side} arrow opens choices that stay available while the pointer crosses the gap`, async ({
    page,
  }) => {
    const idea = page.locator(".react-flow__node", { hasText: "Une idée" });
    const nodes = (await saved(page)).nodes.length;
    const arrow = await box(await approach(idea, side));
    await page.mouse.move(
      arrow.x + arrow.width / 2,
      arrow.y + arrow.height / 2,
    );
    const palette = idea.locator(".sd-quick-palette");
    await expect(palette).toHaveCount(0);
    await page.mouse.click(
      arrow.x + arrow.width / 2,
      arrow.y + arrow.height / 2,
    );
    await expect(palette).toBeVisible();
    await expect(palette).not.toHaveClass(/is-expanded/);
    // Pause in the gap between the arrow and the list, as a hand does, then
    // travel to a visible choice and linger.
    const list = await box(palette);
    const gap =
      side === "right"
        ? { x: (arrow.x + arrow.width + list.x) / 2, y: arrow.y + 4 }
        : { x: arrow.x + 4, y: (arrow.y + arrow.height + list.y) / 2 };
    await page.mouse.move(gap.x, gap.y, { steps: 3 });
    await page.waitForTimeout(150);
    const choices = palette.locator(".sd-quick-shapes button");
    const last = await box(choices.nth(2));
    await page.mouse.move(last.x + last.width / 2, last.y + last.height / 2, {
      steps: 25,
    });
    await page.waitForTimeout(600);
    await expect(palette).toBeVisible();
    await expect(idea.locator(".sd-quick-zone.is-shown")).toHaveClass(
      new RegExp(`sd-quick-${side}`),
    );
    await page.mouse.down();
    await page.mouse.up();
    await expect
      .poll(async () => (await saved(page)).nodes.length)
      .toBe(nodes + 1);
    await expect.poll(async () => (await saved(page)).edges.length).toBe(1);
  });
}

test("quick choices require selection and a click, then close on deselection", async ({
  page,
}) => {
  const idea = page.locator(".react-flow__node", { hasText: "Une idée" });
  await idea.hover();
  await expect(idea.locator(".sd-quick-zone")).toHaveCount(0);
  const arrow = await box(await approach(idea, "right"));
  const decision = page.locator(".react-flow__node", {
    hasText: "Une décision",
  });
  await decision.hover();
  await expect(decision.locator(".sd-quick-zone")).toHaveCount(0);
  await page.mouse.move(arrow.x + arrow.width / 2, arrow.y + arrow.height / 2);
  const palette = idea.locator(".sd-quick-palette");
  await expect(palette).toHaveCount(0);
  await page.mouse.click(arrow.x + arrow.width / 2, arrow.y + arrow.height / 2);
  await expect(palette).toBeVisible();
  const a = await box(idea);
  await page.mouse.move(a.x + a.width / 2, a.y + 6);
  await expect(idea.locator(".sd-quick-zone.is-shown")).toHaveCount(1);
  await expect(idea.locator(".sd-quick-zone.is-shown")).toHaveClass(
    /sd-quick-right/,
  );
  const pane = await box(page.locator(".react-flow__pane"));
  await page.mouse.move(pane.x + 20, pane.y + pane.height - 20);
  await expect(palette).toBeVisible();
  await page.mouse.click(pane.x + 20, pane.y + pane.height - 20);
  await expect(palette).toHaveCount(0);
  await expect(idea.locator(".sd-quick-zone")).toHaveCount(0);
  await idea.click();
  await expect(palette).toHaveCount(0);
});

test("dragging a selected shape closes its choices and hides the arrows", async ({
  page,
}) => {
  const idea = page.locator(".react-flow__node", { hasText: "Une idée" });
  await (await approach(idea, "top")).click();
  await expect(idea.locator(".sd-quick-palette")).toBeVisible();
  const a = await box(idea);
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(a.x + a.width / 2 - 40, a.y + a.height / 2 + 30, {
    steps: 6,
  });
  await expect(idea.locator(".sd-quick-zone, .sd-quick-palette")).toHaveCount(
    0,
  );
  await page.mouse.up();
  await expect(idea.locator(".sd-quick-palette")).toHaveCount(0);
});

test.describe("touch screen", () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

  test("a tap shows one quick-add arrow, a tap on it opens the choices", async ({
    page,
  }) => {
    const idea = page.locator(".react-flow__node", { hasText: "Une idée" });
    const a = await box(idea);
    await page.touchscreen.tap(a.x + a.width - 10, a.y + a.height / 2);
    await expect(idea).toHaveClass(/selected/);
    await expect(idea.locator(".sd-quick-palette")).toHaveCount(0);
    const arrow = await box(
      idea.getByRole("button", { name: "Ajout rapide Droite" }),
    );
    await page.touchscreen.tap(
      arrow.x + arrow.width / 2,
      arrow.y + arrow.height / 2,
    );
    await expect(idea.locator(".sd-quick-palette")).toBeVisible();
  });
});

test("keyboard selection exposes quick-add buttons and Enter opens the choices", async ({
  page,
}) => {
  const idea = page.locator(".react-flow__node", { hasText: "Une idée" });
  await idea.focus();
  await page.keyboard.press("Enter");
  await expect(idea).toHaveClass(/selected/);
  await page.keyboard.press("Tab");
  const arrow = idea.getByRole("button", { name: "Ajout rapide Haut" });
  await expect(arrow).toBeFocused();
  await expect(arrow).toBeVisible();
  await expect(idea.locator(".sd-quick-palette")).toHaveCount(0);
  await page.keyboard.press("Enter");
  await expect(idea.locator(".sd-quick-palette")).toBeVisible();
  // The keyboard enters the choices; arrows move, Escape gives the focus back.
  const choices = idea.locator(".sd-quick-shapes [data-menu-item]");
  await expect(choices.first()).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(choices.nth(1)).toBeFocused();
  await page.keyboard.press("End");
  await expect(choices.last()).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(choices.first()).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(idea.locator(".sd-quick-palette")).toHaveCount(0);
  await expect(arrow).toBeFocused();
  // A second Escape leaves the selection, as before.
  await page.keyboard.press("Escape");
  await expect(idea.locator(".sd-quick-zone, .sd-quick-palette")).toHaveCount(
    0,
  );
});
