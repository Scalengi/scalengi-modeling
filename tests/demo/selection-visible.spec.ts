import { test, expect } from "@playwright/test";

test.use({ viewport: { width: 1280, height: 800 } });

test("selecting the last step keeps it and its quick-add arrow clear of the properties panel", async ({
  page,
}, info) => {
  test.skip(info.project.name === "mobile", "Desktop layout only.");
  await page.goto("/");
  const node = page.locator(".react-flow__node", {
    hasText: "Réponse envoyée",
  });
  await node.click();
  const panel = page.getByRole("complementary", {
    name: "Propriétés de l’élément",
  });
  await expect(panel).toBeVisible();
  const arrow = node.getByRole("button", {
    name: "Ajout rapide Droite",
    exact: true,
  });
  // The canvas pans just enough: the shape and its arrow end left of the panel.
  await expect(async () => {
    const edge = (await panel.boundingBox())!.x;
    const shape = (await node.boundingBox())!;
    expect(shape.x + shape.width).toBeLessThan(edge);
  }).toPass({ timeout: 5_000 });
  // Hovering during the pan would leave the pointer behind the moving arrow.
  const viewport = page.locator(".react-flow__viewport");
  let previous: string | null = null;
  await expect(async () => {
    const current = await viewport.getAttribute("style");
    const still = current === previous;
    previous = current;
    expect(still).toBe(true);
  }).toPass({ intervals: [100], timeout: 5_000 });
  // The arrow shows when the pointer comes near that side.
  await arrow.hover({ force: true });
  await expect(async () => {
    const edge = (await panel.boundingBox())!.x;
    const button = (await arrow.boundingBox())!;
    expect(button.x + button.width).toBeLessThan(edge);
  }).toPass({ timeout: 5_000 });
  await arrow.click();
  await expect(node.locator(".sd-quick-palette")).toBeVisible();
});

test("selecting a shape that is already visible does not move the canvas", async ({
  page,
}, info) => {
  test.skip(info.project.name === "mobile", "Desktop layout only.");
  await page.goto("/");
  const viewport = page.locator(".react-flow__viewport");
  const before = await viewport.getAttribute("style");
  await page
    .locator(".react-flow__node", { hasText: "Comprendre le besoin" })
    .click();
  await expect(
    page.getByRole("complementary", { name: "Propriétés de l’élément" }),
  ).toBeVisible();
  await page.waitForTimeout(400);
  expect(await viewport.getAttribute("style")).toBe(before);
});
