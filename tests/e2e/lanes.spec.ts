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
