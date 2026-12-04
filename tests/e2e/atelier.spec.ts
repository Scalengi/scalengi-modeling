import { test, expect } from "@playwright/test";
import { docScreenshot } from "./doc-screenshot";
test("shared Scalengi identity, personal palette, semantic markers and read-only controls", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto("/?scenario=atelier");
  await expect(page.locator(".react-flow__node")).toHaveCount(8);
  expect(
    await page
      .locator(".sd-central-symbol .sd-card-content")
      .first()
      .evaluate((el) => el.clientWidth),
  ).toBeGreaterThanOrEqual(128);
  await page.screenshot({
    path: docScreenshot("atelier-desktop.png"),
    animations: "disabled",
  });
  const task = page
    .locator(".react-flow__node")
    .filter({ hasText: "Comprendre le besoin" });
  await expect(
    task.locator(".sd-shape-visual:not(.sd-selection-outline) > rect"),
  ).toHaveAttribute("fill", "#ffffff");
  await expect(
    page
      .locator(
        ".sd-ellipse .sd-shape-visual:not(.sd-selection-outline) > ellipse",
      )
      .first(),
  ).toHaveAttribute("fill", "#ffffff");
  await expect(page.locator(".react-flow__minimap-node").first()).toHaveCSS(
    "fill",
    "rgb(0, 0, 0)",
  );
  await task.click();
  await expect(task.locator(".sd-selection-outline")).toHaveCount(1);
  await page.getByRole("tab", { name: "Style", exact: true }).click();
  await page
    .getByRole("button", { name: "Appliquer la palette Sauge", exact: true })
    .click();
  await expect(
    task.locator(".sd-shape-visual:not(.sd-selection-outline) > rect"),
  ).toHaveAttribute("fill", "#eef8f3");
  await page.screenshot({
    path: docScreenshot("atelier-personalisation.png"),
    animations: "disabled",
  });
  await page.getByRole("button", { name: "Vérifier le rendu exporté" }).click();
  await expect(page.getByLabel("Export Atelier")).toHaveText("true");
  await page
    .getByRole("button", { name: "Lecture seule", exact: true })
    .click();
  await expect(
    page.getByRole("button", {
      name: "Appliquer la palette Iris",
      exact: true,
    }),
  ).toBeDisabled();
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(task.locator(".sd-shape-layer")).toHaveCSS(
    "transition-duration",
    "0s",
  );
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({
    path: docScreenshot("atelier-mobile.png"),
    animations: "disabled",
  });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});
