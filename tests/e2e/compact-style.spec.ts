import { test, expect } from "@playwright/test";
import { docScreenshot } from "./doc-screenshot";
test("style controls use square colors and paired rows without changing saved styles", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto("/?scenario=atelier");
  const task = page
    .locator(".react-flow__node")
    .filter({ hasText: "Comprendre le besoin" });
  await task.click();
  await page.getByRole("tab", { name: "Style", exact: true }).click();
  const fill = page.getByLabel("Remplissage", { exact: true }),
    stroke = page.getByLabel("Contour", { exact: true });
  const a = (await fill.boundingBox())!,
    b = (await stroke.boundingBox())!;
  const preset = (await page
    .getByRole("group", { name: "Palettes Scalengi", exact: true })
    .getByRole("button")
    .first()
    .boundingBox())!;
  expect(preset.width).toBe(28);
  expect(preset.height).toBe(28);
  expect(a.width).toBe(28);
  expect(a.height).toBe(28);
  expect(Math.abs(a.y - b.y)).toBeLessThan(2);
  expect(b.x).toBeGreaterThan(a.x);
  await fill.fill("#abcdef");
  await expect(
    task.locator(".sd-shape-visual:not(.sd-selection-outline) > rect"),
  ).toHaveAttribute("fill", "#abcdef");
  await page.screenshot({
    path: docScreenshot("style-compact-desktop.png"),
    animations: "disabled",
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({
    path: docScreenshot("style-compact-mobile.png"),
    animations: "disabled",
  });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page
    .getByRole("button", { name: "Lecture seule", exact: true })
    .click();
  await expect(fill).toBeDisabled();
});
