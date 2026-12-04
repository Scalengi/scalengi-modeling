import { test, expect, type Page } from "@playwright/test";
import { docScreenshot } from "./doc-screenshot";

const node = (page: Page, label: string) =>
  page.locator(".react-flow__node").filter({
    has: page.locator(".sd-card-content > span", {
      hasText: new RegExp(`^${label}$`),
    }),
  });

test.describe("GRAFCET (IEC 60848)", () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.goto("/?scenario=grafcet");
    await expect(node(page, "PRÊT")).toBeVisible();
  });

  test("the drilling station reads as a standard grafcet", async ({ page }) => {
    await expect(page.getByTestId("grafcet-rules")).toHaveText(
      "0 règle(s) enfreinte(s)",
    );
    await expect(page.getByTestId("grafcet-advice")).toHaveText("0 conseil(s)");
    const frames = (frame: string) =>
      page.locator(`.react-flow__node svg[data-shape-frame="${frame}"]`);
    await expect(frames("initial-step")).toHaveCount(2);
    await expect(frames("macro-step")).toHaveCount(1);
    await expect(frames("double-junction")).toHaveCount(2);
    await expect(frames("single-junction")).toHaveCount(1);
    await expect(frames("forcing-order")).toHaveCount(1);
    await expect(frames("activation-action")).toHaveCount(1);
    await expect(frames("conditional-action")).toHaveCount(1);
    // Transition number on the left, receptivity on the right of the bar.
    const transition = node(page, "dcy · pp");
    const bar = (await transition.boundingBox())!;
    const receptivity = (await transition
      .locator(".sd-card-content")
      .boundingBox())!;
    const number = (await transition
      .locator('[data-caption="grafcet:number"]')
      .boundingBox())!;
    await expect(
      transition.locator('[data-caption="grafcet:number"]'),
    ).toHaveText("(1)");
    expect(receptivity.x).toBeGreaterThanOrEqual(bar.x + bar.width);
    expect(number.x + number.width).toBeLessThanOrEqual(bar.x);
    // The condition reads above its action.
    const condition = page.locator('[data-caption="grafcet:condition"]');
    await expect(condition).toHaveText("huile");
    const action = (await node(page, "LUBRIFIER").boundingBox())!;
    expect((await condition.boundingBox())!.y).toBeLessThan(action.y);
    // An upward link carries its arrow; the others do not.
    await expect(
      page.locator(".react-flow__edge path[marker-end]"),
    ).not.toHaveCount(0);
    await page.screenshot({
      path: docScreenshot("grafcet-desktop.png"),
      animations: "disabled",
    });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({
      path: docScreenshot("grafcet-mobile.png"),
      animations: "disabled",
    });
  });

  test("palette: one entry per object, numbered steps, variants in the type", async ({
    page,
  }) => {
    await page
      .getByRole("button", { name: "Bibliothèque", exact: true })
      .click();
    const tools = page.locator(".sd-shape-tools");
    for (const title of [
      "Étape",
      "Transition",
      "Action continue",
      "Divergence / convergence en OU",
      "Renvoi vers une étape",
      "Grafcet partiel (encapsulation)",
      "Commentaire",
    ])
      await expect(
        tools.getByRole("button", { name: `Ajouter ${title}`, exact: true }),
      ).toBeVisible();
    await expect(
      tools.getByRole("button", { name: "Ajouter Étape initiale" }),
    ).toHaveCount(0);
    await tools
      .getByRole("button", { name: "Ajouter Étape", exact: true })
      .click();
    // Steps 1 to 6 exist: the new one takes the first free number.
    const added = node(page, "7");
    await expect(added).toHaveCount(1);
    await added.click();
    const type = page.getByLabel("Type de l’élément");
    await expect(type).toHaveValue("grafcet:step");
    await type.selectOption("grafcet:encapsulating-step");
    await expect(
      added.locator('svg[data-shape-frame="encapsulating-step"]'),
    ).toBeVisible();
    // A step name is unique: renaming to an existing one is refused.
    await added.locator(".sd-card-content").dblclick();
    const label = page.getByLabel("Libellé du diagramme", { exact: true });
    await label.fill("2");
    await label.press("Enter");
    await expect(page.locator(".sd-canvas-notice")).toContainText(
      "déjà utilisé",
    );
    await expect(node(page, "7")).toHaveCount(1);
  });

  test("the SVG export keeps the GRAFCET symbols", async ({ page }) => {
    await page.getByRole("button", { name: "Vérifier export" }).click();
    await expect(page.getByText("GRAFCET exporté")).toBeVisible();
  });
});
