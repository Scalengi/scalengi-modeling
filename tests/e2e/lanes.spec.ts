import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

const lane = (page: Page, label: string) =>
  page.locator(".react-flow__node").filter({
    has: page.locator(".sd-lane", { hasText: label }),
  });

async function box(page: Page, label: string) {
  const b = await lane(page, label).boundingBox();
  if (!b) throw new Error(`Lane ${label} invisible`);
  return b;
}

test.beforeEach(async ({ page }) => {
  await page.goto("/?scenario=bpmn-lanes");
  await expect(lane(page, "Commercial")).toBeVisible();
});

test("stacked lanes share one divider", async ({ page }) => {
  const widths = await page.evaluate(() =>
    [...document.querySelectorAll(".sd-lane .sd-container-outline")].map(
      (outline) => {
        const s = getComputedStyle(outline);
        return [
          s.borderTopWidth,
          s.borderRightWidth,
          s.borderBottomWidth,
          s.borderLeftWidth,
        ];
      },
    ),
  );
  // Upper lane: no bottom edge; last lane closes the pool.
  expect(widths).toEqual([
    ["2px", "2px", "0px", "0px"],
    ["2px", "2px", "2px", "0px"],
  ]);
});

test("a selected lane stays behind the flows crossing it", async ({ page }) => {
  const commercial = await box(page, "Commercial");
  await page.mouse.click(
    commercial.x + commercial.width * 0.7,
    commercial.y + commercial.height / 2,
  );
  await expect(lane(page, "Commercial").locator(".sd-lane")).toHaveClass(
    /is-selected/,
  );
  const stacking = await page.evaluate(() => ({
    lanes: [...document.querySelectorAll(".react-flow__node")]
      .filter((n) => n.querySelector(".sd-lane"))
      .map((n) => Number((n as HTMLElement).style.zIndex)),
    edges: [...document.querySelectorAll(".react-flow__edges svg")].map((s) =>
      Number((s as SVGElement).style.zIndex),
    ),
  }));
  expect(Math.max(...stacking.lanes)).toBeLessThan(Math.min(...stacking.edges));
});

test("dragging a divider down moves the lanes below live", async ({ page }) => {
  const before = await box(page, "Logistique");
  const separator = lane(page, "Commercial").locator(".sd-lane-separator");
  const handle = await separator.boundingBox();
  if (!handle) throw new Error("Séparateur invisible");
  const start = {
    x: handle.x + handle.width / 2,
    y: handle.y + handle.height / 2,
  };
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(start.x, start.y + 15, { steps: 5 });
  // Mid-gesture: the lane below follows the pointer.
  const during = await box(page, "Logistique");
  expect(Math.abs(during.y - (before.y + 15))).toBeLessThan(3);
  // Further down, it stops at its content and the divider stays on top.
  await page.mouse.move(start.x, start.y + 200, { steps: 8 });
  const clamped = await box(page, "Logistique");
  const live = await separator.boundingBox();
  expect(Math.abs(live!.y + live!.height - clamped.y)).toBeLessThan(3);
  const hit = await page.evaluate(
    ({ x, y }) =>
      document.elementFromPoint(x, y)?.classList.contains("sd-lane-separator"),
    { x: start.x, y: live!.y + live!.height / 2 },
  );
  expect(hit).toBe(true);
  await page.mouse.up();
  const after = await box(page, "Logistique");
  expect(Math.abs(after.y - clamped.y)).toBeLessThan(3);
  await expect(page.getByText("Déposez ce couloir")).toHaveCount(0);
});

test("a double-click on a lane title renames it", async ({ page }) => {
  const id = await lane(page, "Commercial").getAttribute("data-id");
  const node = page.locator(`.react-flow__node[data-id="${id}"]`);
  await node.locator(".sd-card-content").dblclick();
  const input = node.locator(".sd-card-content input");
  await expect(input).toBeFocused();
  await input.fill("Ventes");
  await input.press("Enter");
  await expect(lane(page, "Ventes")).toBeVisible();
});

test("a flow being drawn never takes the pool or lane as its target, only the pool's outline", async ({
  page,
}) => {
  const task = page.locator(".react-flow__node", { hasText: "Préparer" });
  const t = await task.boundingBox();
  const commercial = await box(page, "Commercial");
  if (!t) throw new Error("Task invisible");
  const targets = page.locator(".sd-link-tool .sd-attach-preview");
  await page.mouse.move(t.x + t.width + 2, t.y + 14);
  await page.mouse.down();
  // Empty area of the lane: only the source is highlighted.
  const empty = {
    x: commercial.x + commercial.width * 0.75,
    y: commercial.y + commercial.height / 2,
  };
  await page.mouse.move(empty.x, empty.y, { steps: 8 });
  await expect(page.locator(".sd-connection-preview")).toBeVisible();
  await expect(targets).toHaveCount(1);
  // On the pool's outer outline, the pool is an end (as for a message flow).
  const right = commercial.x + commercial.width;
  await page.mouse.move(right + 2, empty.y, { steps: 4 });
  await expect(targets).toHaveCount(2);
  // Back inside and released: no link to the pool or the lane.
  await page.mouse.move(empty.x, empty.y, { steps: 4 });
  await expect(targets).toHaveCount(1);
  await page.mouse.up();
  await expect(page.locator(".react-flow__edge-path")).toHaveCount(1);
});

for (const theme of ["light", "dark"] as const)
  test(`${theme} minimap: lanes stay light so the shapes inside show`, async ({
    page,
  }) => {
    await page.goto(`/?scenario=bpmn-lanes&theme=${theme}`);
    await expect(lane(page, "Commercial")).toBeVisible();
    const nodes = page.locator(".react-flow__minimap-node");
    await expect(nodes.first()).toBeVisible();
    // Resolve each computed color to RGBA through a canvas, whatever its syntax.
    const shapes = await nodes.evaluateAll((elements) => {
      const context = document.createElement("canvas").getContext("2d")!;
      const rgba = (color: string) => {
        context.clearRect(0, 0, 1, 1);
        context.fillStyle = color;
        context.fillRect(0, 0, 1, 1);
        return [...context.getImageData(0, 0, 1, 1).data];
      };
      return elements.map((element) => {
        const style = getComputedStyle(element);
        const box = (element as SVGGraphicsElement).getBBox();
        return {
          area: box.width * box.height,
          fill: rgba(style.fill),
          stroke: rgba(style.stroke),
        };
      });
    });
    shapes.sort((a, b) => b.area - a.area);
    const [container] = shapes;
    const smallest = shapes.at(-1)!;
    // The pool is tinted, not solid, and keeps a visible outline.
    expect(container!.fill[3]).toBeLessThan(64);
    expect(container!.stroke[3]).toBe(255);
    // A task inside keeps its solid fill and no outline.
    expect(smallest.fill[3]).toBe(255);
    expect(smallest.stroke[3]).toBe(0);
  });

for (const [scenario, radius] of [
  ["bpmn-lanes", "16px 0px 0px 16px"],
  ["bpmn-vertical", "16px 16px 0px 0px"],
] as const)
  test(`${scenario}: the pool has square corners under its lanes, seen or not`, async ({
    page,
  }) => {
    await page.goto(`/?scenario=${scenario}`);
    await expect(lane(page, "Commercial")).toBeVisible();
    const pool = page
      .locator(".react-flow__node")
      .filter({ has: page.locator(".sd-pool") });
    // The minimap can sit over a corner.
    await page.addStyleTag({
      content: ".react-flow__minimap { display: none }",
    });
    const solid = await pool.screenshot({ animations: "disabled" });
    // White lanes on a white pool: see-through, they must look the same.
    await page.addStyleTag({
      content:
        ".sd-lane .sd-container-outline { background: transparent !important }",
    });
    const seeThrough = await pool.screenshot({ animations: "disabled" });
    // Line edges blend a little differently at a fractional zoom; a line
    // drawn on one side only differs by the full contrast.
    const lines = await page.evaluate(
      async (images) => {
        const [a, b] = await Promise.all(
          images.map(async (data) => {
            const image = new Image();
            image.src = `data:image/png;base64,${data}`;
            await image.decode();
            const canvas = document.createElement("canvas");
            canvas.width = image.width;
            canvas.height = image.height;
            const context = canvas.getContext("2d")!;
            context.drawImage(image, 0, 0);
            return context.getImageData(0, 0, image.width, image.height).data;
          }),
        );
        return a!.filter((value, i) => Math.abs(value - b![i]!) > 128).length;
      },
      [solid, seeThrough].map((image) => image.toString("base64")),
    );
    expect(lines).toBe(0);
    // The corners beside the title stay rounded.
    await expect(pool.locator(".sd-container-outline")).toHaveCSS(
      "border-radius",
      radius,
    );
  });

test("a lane that holds lanes itself stays square", async ({ page }) => {
  // No bundled library nests lanes, but one from a host can.
  const card = page.locator(".sd-lane", { hasText: "Commercial" });
  for (const classes of ["sd-partitioned", "sd-partitioned sd-vertical"]) {
    await card.evaluate((el, names) => {
      el.classList.add(...names.split(" "));
    }, classes);
    await expect(card.locator(".sd-container-outline")).toHaveCSS(
      "border-radius",
      "0px",
    );
  }
});
