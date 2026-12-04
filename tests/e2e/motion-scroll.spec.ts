import { test, expect } from "@playwright/test";

test("trackpad scroll stays inside the complete quick-add list", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto("/?scenario=archimate-visuals");
  const node = page.locator(".react-flow__node").first();
  await node.click();
  const arrow = node.getByRole("button", {
    name: "Ajout rapide Droite",
    exact: true,
  });
  // The arrow shows once the pointer approaches the right side.
  await arrow.hover({ force: true });
  await arrow.click();
  await node.getByRole("button", { name: "Toute la bibliothèque" }).click();
  const list = node.locator(".sd-quick-palette.is-expanded .sd-quick-shapes");
  await expect(list).toBeVisible();
  expect(await list.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(
    true,
  );
  const viewport = page.locator(".react-flow__viewport");
  const before = await viewport.getAttribute("style");
  await list.hover();
  await page.mouse.wheel(0, 280);
  await expect
    .poll(() => list.evaluate((el) => el.scrollTop))
    .toBeGreaterThan(0);
  expect(await viewport.getAttribute("style")).toBe(before);
  await list.evaluate((el) => {
    el.scrollTop = el.scrollHeight;
  });
  await page.mouse.wheel(0, 400);
  expect(await viewport.getAttribute("style")).toBe(before);
  await page.screenshot({
    path: test.info().outputPath("quick-add-trackpad.png"),
    animations: "disabled",
  });
});

test("library enters, resizes and exits, with immediate reduced motion", async ({
  page,
}) => {
  await page.goto("/?scenario=bpmn-markers");
  const toggle = page.getByRole("button", {
    name: "Bibliothèque",
    exact: true,
  });
  const palette = page.locator(".sd-library-content");
  await toggle.click();
  await expect(palette).toBeVisible();
  await expect
    .poll(() => palette.evaluate((el) => el.getAnimations().length))
    .toBeGreaterThan(0);
  await expect
    .poll(() => palette.evaluate((el) => el.getAnimations().length))
    .toBe(0);
  const compact = (await palette.boundingBox())!;
  await page.getByRole("button", { name: "Agrandir la bibliothèque" }).click();
  await expect(palette).toHaveAttribute("data-size", "large");
  await expect
    .poll(async () => (await palette.boundingBox())!.height)
    .toBeGreaterThan(compact.height);
  await expect
    .poll(() => palette.evaluate((el) => el.getAnimations().length))
    .toBe(0);
  await page.getByRole("button", { name: "Réduire la bibliothèque" }).click();
  await expect
    .poll(() => palette.evaluate((el) => el.getAnimations().length))
    .toBe(0);
  await toggle.click();
  await expect(palette).toHaveCount(0);
  await page.evaluate(() => {
    const toggle = document.querySelector<HTMLButtonElement>(
      '[aria-label="Bibliothèque"]',
    )!;
    toggle.click();
    setTimeout(() => toggle.click(), 60);
    setTimeout(() => toggle.click(), 120);
  });
  await expect(palette).toHaveCount(1);
  await expect(palette).not.toHaveAttribute("inert");
  await expect
    .poll(() => palette.evaluate((el) => el.getAnimations().length))
    .toBe(0);
  await toggle.click();
  await expect(palette).toHaveCount(0);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await toggle.click();
  expect(await palette.evaluate((el) => el.getAnimations().length)).toBe(0);
  await toggle.click();
  await expect(palette).toHaveCount(0);
});

test("default links and semantic arrowheads are black and follow the dark theme", async ({
  page,
}) => {
  await page.goto("/?scenario=relations");
  const edge = page.locator(".react-flow__edge-path");
  await expect(edge).toHaveCSS("stroke", "rgb(0, 0, 0)");
  await expect(
    page.locator('marker[data-relation-marker="arrow"] path'),
  ).toHaveCSS("stroke", "rgb(0, 0, 0)");
  await page.locator("body").evaluate((el) => {
    el.setAttribute("data-theme", "dark");
    el.style.setProperty("--foreground", "0 0% 98%");
  });
  await expect(edge).toHaveCSS("stroke", "rgb(250, 250, 250)");
});

test("explicit host motion works independently from the operating system", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/?scenario=bpmn-markers");
  await page
    .locator("html")
    .evaluate((el) => el.setAttribute("data-motion", "full"));
  const toggle = page.getByRole("button", {
    name: "Bibliothèque",
    exact: true,
  });
  const palette = page.locator(".sd-library-content");
  await toggle.click();
  await expect
    .poll(() => palette.evaluate((el) => el.getAnimations().length))
    .toBeGreaterThan(0);
  await expect
    .poll(() => palette.evaluate((el) => el.getAnimations().length))
    .toBe(0);
  await toggle.click();
  await expect(palette).toHaveCount(0);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page
    .locator("html")
    .evaluate((el) => el.setAttribute("data-motion", "reduced"));
  await toggle.click();
  expect(await palette.evaluate((el) => el.getAnimations().length)).toBe(0);
  await expect(page.locator(".sd-shape-layer").first()).toHaveCSS(
    "transition-duration",
    "0s",
  );
});
