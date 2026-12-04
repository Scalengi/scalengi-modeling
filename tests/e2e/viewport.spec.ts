import { expect, test } from "@playwright/test";
test("public camera intents focus a node, fit the document and ignore a missing target", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/?scenario=viewport");
  const viewport = page.locator(".react-flow__viewport");
  await expect(page.locator(".react-flow__node")).toHaveCount(2);
  await page
    .getByRole("button", { name: "Vue d’ensemble", exact: true })
    .click();
  await expect
    .poll(async () => await viewport.getAttribute("style"))
    .toContain("transform");
  const overview = await viewport.getAttribute("style");
  await page
    .getByRole("button", { name: "Cadrer la cible", exact: true })
    .click();
  await expect
    .poll(async () => await viewport.getAttribute("style"))
    .not.toBe(overview);
  const focused = await viewport.getAttribute("style");
  const box = await page.locator(".react-flow__node").nth(1).boundingBox();
  expect(box).not.toBeNull();
  expect(box!.x).toBeGreaterThan(0);
  expect(box!.x + box!.width).toBeLessThan(1440);
  await page
    .getByRole("button", { name: "Cible absente", exact: true })
    .click();
  expect(await viewport.getAttribute("style")).toBe(focused);
  await page
    .getByRole("button", { name: "Vue d’ensemble", exact: true })
    .click();
  await expect
    .poll(async () => await viewport.getAttribute("style"))
    .not.toBe(focused);
  expect(errors).toEqual([]);
});
test("dive and arrive effects settle the camera and report completion", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/?scenario=viewport");
  await expect(page.locator(".react-flow__node")).toHaveCount(2);
  const camera = page.getByLabel("Caméra");
  const target = page.locator(".react-flow__node").nth(1);
  await page.getByRole("button", { name: "Plonger", exact: true }).click();
  await expect(camera).toHaveText("dive");
  // The dived element overflows the view.
  const dived = await target.boundingBox();
  const size = page.viewportSize()!;
  expect(dived!.width).toBeGreaterThan(size.width * 0.5);
  await page.getByRole("button", { name: "Arriver", exact: true }).click();
  await expect(page.getByLabel("Départ")).toHaveText("arrive");
  await expect(camera).toHaveText("arrive");
  const first = await page.locator(".react-flow__node").first().boundingBox();
  expect(first!.y).toBeGreaterThan(0);
  expect(first!.y + first!.height).toBeLessThan(size.height);
  expect(errors).toEqual([]);
});
test("reduced motion makes dive and arrive instant", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/?scenario=viewport");
  await expect(page.locator(".react-flow__node")).toHaveCount(2);
  const camera = page.getByLabel("Caméra");
  await page.getByRole("button", { name: "Plonger", exact: true }).click();
  await expect(camera).toHaveText("dive");
  await page.getByRole("button", { name: "Arriver", exact: true }).click();
  await expect(camera).toHaveText("arrive");
});
test("rise zooms out of the view, emerge comes out of an element until it is framed", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/?scenario=viewport");
  await expect(page.locator(".react-flow__node")).toHaveCount(2);
  const camera = page.getByLabel("Caméra");
  const target = page.locator(".react-flow__node").nth(1);
  await page
    .getByRole("button", { name: "Cadrer la cible", exact: true })
    .click();
  await expect
    .poll(async () => (await target.boundingBox())!.width)
    .toBeGreaterThan(100);
  const framed = (await target.boundingBox())!.width;
  await page.getByRole("button", { name: "Remonter", exact: true }).click();
  await expect(camera).toHaveText("rise");
  expect((await target.boundingBox())!.width).toBeLessThan(framed * 0.5);
  await page.getByRole("button", { name: "Ressortir", exact: true }).click();
  await expect(page.getByLabel("Départ")).toHaveText("emerge");
  await expect(camera).toHaveText("emerge");
  const out = (await target.boundingBox())!;
  const size = page.viewportSize()!;
  expect(out.width).toBeLessThan(size.width * 0.5);
  expect(out.x).toBeGreaterThan(0);
  expect(out.x + out.width).toBeLessThan(size.width);
  expect(errors).toEqual([]);
});
