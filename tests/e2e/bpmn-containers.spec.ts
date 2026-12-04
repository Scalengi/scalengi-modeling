import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

const node = (page: Page, label: string) =>
  page.locator(".react-flow__node").filter({
    has: page.locator(".sd-card-content", { hasText: label }),
  });

async function box(page: Page, label: string) {
  const b = await node(page, label).last().boundingBox();
  if (!b) throw new Error(`${label} invisible`);
  return b;
}

test.describe("expanded sub-process", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/?scenario=bpmn-subprocess");
    await expect(node(page, "Préparer la livraison")).toBeVisible();
  });

  test("draws an open frame with its title at the top left", async ({
    page,
  }) => {
    const frame = node(page, "Préparer la livraison");
    await expect(frame.locator(".sd-card")).toHaveClass(/sd-expanded/);
    await expect(frame.locator(".sd-card")).toHaveClass(/sd-container/);
    // No collapsed "+" marker on an open sub-process.
    await expect(frame.locator(".sd-marker-subprocess")).toBeHidden();
    const outer = await box(page, "Préparer la livraison");
    const title = await frame.locator(".sd-card-content span").boundingBox();
    expect(title!.y - outer.y).toBeLessThan(16);
    expect(title!.x - outer.x).toBeLessThan(20);
  });

  test("its content moves with it", async ({ page }) => {
    const frame = await box(page, "Préparer la livraison");
    const before = await box(page, "Emballer");
    const start = { x: frame.x + frame.width / 2, y: frame.y + 12 };
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    await page.mouse.move(start.x + 20, start.y + 30, { steps: 6 });
    await page.mouse.up();
    const movedFrame = await box(page, "Préparer la livraison");
    const after = await box(page, "Emballer");
    expect(movedFrame.y - frame.y).toBeGreaterThan(5);
    expect(
      Math.abs(after.x - before.x - (movedFrame.x - frame.x)),
    ).toBeLessThan(1);
    expect(
      Math.abs(after.y - before.y - (movedFrame.y - frame.y)),
    ).toBeLessThan(1);
  });

  test("an occupied frame refuses to collapse", async ({ page }) => {
    const frame = await box(page, "Préparer la livraison");
    await page.mouse.click(frame.x + frame.width / 2, frame.y + 12);
    const type = page.getByRole("group", {
      name: "Type de l’élément",
      exact: true,
    });
    await expect(
      type.getByRole("button", { name: "Sous-processus déplié", exact: true }),
    ).toHaveAttribute("aria-pressed", "true");
    await page
      .getByRole("button", { name: "Sous-processus", exact: true })
      .click();
    await expect(page.getByRole("alert")).toContainText("Videz ce conteneur");
    await expect(
      node(page, "Préparer la livraison").locator(".sd-card"),
    ).toHaveClass(/sd-container/);
  });
});

test.describe("vertical pool", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/?scenario=bpmn-vertical");
    await expect(node(page, "Logistique")).toBeVisible();
  });

  test("titles sit on top and lanes stand side by side", async ({ page }) => {
    const pool = await box(page, "Commande");
    const sales = await box(page, "Commercial");
    const logistics = await box(page, "Logistique");
    // Lanes start under the pool title band, next to each other.
    expect(sales.y).toBeGreaterThan(pool.y + 10);
    expect(Math.abs(sales.y - logistics.y)).toBeLessThan(1);
    expect(Math.abs(sales.x + sales.width - logistics.x)).toBeLessThan(1);
    // Titles read horizontally, in a band at the top.
    for (const label of ["Commande", "Commercial", "Logistique"]) {
      const content = node(page, label).last().locator(".sd-card-content");
      await expect(content).toHaveCSS("writing-mode", "horizontal-tb");
      const band = await content.boundingBox();
      const outer = await box(page, label);
      expect(Math.abs(band!.y - outer.y)).toBeLessThan(1);
      expect(band!.height).toBeLessThan(outer.height / 4);
    }
    // Side by side lanes share their dividers: left edge each, last closes.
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
    expect(widths).toEqual([
      ["0px", "0px", "2px", "2px"],
      ["0px", "2px", "2px", "2px"],
    ]);
  });

  test("dragging a divider right widens the lane", async ({ page }) => {
    const before = await box(page, "Commercial");
    const separator = node(page, "Commercial").locator(".sd-lane-separator");
    await expect(separator).toHaveAttribute("aria-orientation", "vertical");
    const handle = await separator.boundingBox();
    const start = {
      x: handle!.x + handle!.width / 2,
      y: handle!.y + handle!.height / 2,
    };
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    await page.mouse.move(start.x + 40, start.y, { steps: 6 });
    await page.mouse.up();
    const after = await box(page, "Commercial");
    const logistics = await box(page, "Logistique");
    expect(after.width - before.width).toBeGreaterThan(20);
    expect(Math.abs(after.height - before.height)).toBeLessThan(1);
    expect(Math.abs(after.x + after.width - logistics.x)).toBeLessThan(1);
  });
});

test.describe("double-click writes the text of what is under the pointer", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/?scenario=bpmn-subprocess");
    await expect(node(page, "Préparer la livraison")).toBeVisible();
  });

  test("on an event's symbol, not only on its caption", async ({ page }) => {
    // The start event, left of the sub-process, has no caption yet.
    const end = page
      .locator(".react-flow__node")
      .filter({ has: page.locator(".sd-central-symbol") })
      .first();
    const symbol = await end.boundingBox();
    await page.mouse.dblclick(
      symbol!.x + symbol!.width / 2,
      symbol!.y + symbol!.height / 2,
    );
    const field = page.getByLabel("Libellé du diagramme", { exact: true });
    await expect(field).toBeVisible();
    await field.fill("Livré");
    await field.press("Enter");
    await expect(end).toContainText("Livré");
  });

  test("on a link, typed where its text is drawn", async ({ page }) => {
    const link = page.locator(".react-flow__edge").last();
    const path = await link.locator(".react-flow__edge-path").boundingBox();
    await page.mouse.dblclick(
      path!.x + path!.width / 2,
      path!.y + path!.height / 2,
    );
    const field = page.getByLabel("Libellé du lien", { exact: true });
    await expect(field).toBeVisible();
    await field.fill("Oui");
    await field.press("Enter");
    await expect(field).toBeHidden();
    await expect(link.locator(".react-flow__edge-text")).toHaveText("Oui");
    // Escape leaves the text as it was.
    await page.mouse.dblclick(
      path!.x + path!.width / 2,
      path!.y + path!.height / 2,
    );
    await field.fill("Non");
    await field.press("Escape");
    await expect(link.locator(".react-flow__edge-text")).toHaveText("Oui");
  });
});

test.describe("text outside a symbol or along a link moves on its own", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/?scenario=bpmn-subprocess");
    await expect(node(page, "Préparer la livraison")).toBeVisible();
  });

  test("an event's caption slides, the event stays", async ({ page }) => {
    const end = page
      .locator(".react-flow__node")
      .filter({ has: page.locator(".sd-central-symbol") })
      .first();
    const symbol = (await end.boundingBox())!;
    await page.mouse.dblclick(
      symbol.x + symbol.width / 2,
      symbol.y + symbol.height / 2,
    );
    const field = page.getByLabel("Libellé du diagramme", { exact: true });
    await field.fill("Livré");
    await field.press("Enter");
    // Right after typing, the event is selected and the pointer comes down
    // from its symbol: no quick-add arrow covers the caption.
    await end.click();
    const caption = end.locator(".sd-card-content");
    const before = (await caption.boundingBox())!;
    const from = {
      x: before.x + before.width / 2,
      y: before.y + before.height / 2,
    };
    await page.mouse.move(from.x, from.y, { steps: 8 });
    // The bottom quick-add arrow, if shown, sits below the caption.
    const arrow = end.locator(".sd-quick-bottom button");
    if (await arrow.isVisible())
      expect((await arrow.boundingBox())!.y).toBeGreaterThanOrEqual(
        before.y + before.height - 1,
      );
    await page.mouse.down();
    await page.mouse.move(from.x + 30, from.y + 20, { steps: 6 });
    await page.mouse.move(from.x + 60, from.y + 40, { steps: 6 });
    await page.mouse.up();
    const after = (await caption.boundingBox())!;
    expect(after.x - before.x).toBeGreaterThan(50);
    expect(after.y - before.y).toBeGreaterThan(30);
    expect(await end.boundingBox()).toEqual(symbol);
    // No link was drawn from the event.
    await expect(page.locator(".react-flow__edge")).toHaveCount(5);
    // The properties panel puts it back.
    await page.mouse.click(
      symbol.x + symbol.width / 2,
      symbol.y + symbol.height / 2,
    );
    await page.getByRole("tab", { name: "Style" }).click();
    await page
      .getByRole("button", { name: "Replacer le texte sous la forme" })
      .click();
    const home = (await caption.boundingBox())!;
    expect(Math.abs(home.x - before.x)).toBeLessThan(2);
    expect(Math.abs(home.y - before.y)).toBeLessThan(2);
  });

  test("a link's text goes beside the line, then slides by hand", async ({
    page,
  }) => {
    const link = page.locator(".react-flow__edge").first();
    const path = (await link.locator(".react-flow__edge-path").boundingBox())!;
    const middle = { x: path.x + path.width / 2, y: path.y + path.height / 2 };
    await page.mouse.dblclick(middle.x, middle.y);
    const field = page.getByLabel("Libellé du lien", { exact: true });
    await field.fill("Oui");
    await field.press("Enter");
    // A selected link is drawn in another layer: found again by its text.
    const text = page.locator(".react-flow__edge-text", { hasText: "Oui" });
    const centre = async () => {
      const b = (await text.boundingBox())!;
      return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
    };
    // Over the line by default.
    expect(Math.abs((await centre()).y - middle.y)).toBeLessThan(3);
    await page.mouse.click(middle.x, middle.y);
    await page.getByRole("tab", { name: "Style" }).click();
    await page
      .getByLabel("Position du texte", { exact: true })
      .selectOption("middle-beside");
    const beside = await centre();
    expect(middle.y - beside.y).toBeGreaterThan(10);
    // Slid by hand from its outline on the selected link.
    const grip = page.locator(".sd-link-label-grip");
    const g = (await grip.boundingBox())!;
    const from = { x: g.x + 3, y: g.y + g.height / 2 };
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(from.x, from.y - 20, { steps: 5 });
    await page.mouse.move(from.x, from.y - 40, { steps: 5 });
    await page.mouse.up();
    const slid = await centre();
    expect(beside.y - slid.y).toBeGreaterThan(30);
  });
});
