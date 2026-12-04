import { test, expect } from "@playwright/test";
test("one frame preserves its width and tab when selection or host content changes", async ({
  page,
}) => {
  await page.goto("/?scenario=inspector");
  await page
    .getByRole("button", { name: "Inspecter Alpha", exact: true })
    .click();
  const panel = page.locator("[data-diagram-inspector]");
  const frame = await panel.elementHandle();
  expect(frame).not.toBeNull();
  const separator = panel.getByRole("separator", {
    name: "Largeur du panneau",
  });
  await separator.focus();
  for (let i = 0; i < 3; i++) await separator.press("ArrowLeft");
  await expect(panel).toHaveCSS("width", "400px");
  await panel.getByRole("tab", { name: "Style", exact: true }).click();
  await page
    .getByRole("button", { name: "Inspecter Beta", exact: true })
    .click();
  expect(
    await frame!.evaluate(
      (element) =>
        element === document.querySelector("[data-diagram-inspector]"),
    ),
  ).toBe(true);
  await expect(panel).toHaveCount(1);
  await expect(panel).toHaveCSS("width", "400px");
  await expect(
    panel.getByRole("tab", { name: "Style", exact: true }),
  ).toHaveAttribute("aria-selected", "true");
  await panel
    .getByRole("button", { name: "Appliquer la palette Sauge", exact: true })
    .click();
  await expect(
    page
      .locator(".react-flow__node")
      .filter({ hasText: "Beta" })
      .locator(".sd-shape-visual:not(.sd-selection-outline)>rect"),
  ).toHaveAttribute("fill", "#eef8f3");
  await expect(
    page
      .locator(".react-flow__node")
      .filter({ hasText: "Alpha" })
      .locator(".sd-shape-visual:not(.sd-selection-outline)>rect"),
  ).toHaveAttribute("fill", "#ffffff");
  await page
    .getByRole("button", { name: "Inspecter le lien", exact: true })
    .click();
  await panel.getByRole("tab", { name: "Propriétés", exact: true }).click();
  await expect(
    panel.getByRole("textbox", { name: "Libellé", exact: true }),
  ).toHaveValue("");
  await page
    .getByRole("button", { name: "Fiche du processus", exact: true })
    .click();
  expect(
    await frame!.evaluate(
      (element) =>
        element === document.querySelector("[data-diagram-inspector]"),
    ),
  ).toBe(true);
  await expect(panel).toHaveCSS("width", "400px");
  await expect(
    panel.getByText("Informations métier du host", { exact: true }),
  ).toBeVisible();
  await expect(
    panel.getByRole("textbox", { name: "Libellé", exact: true }),
  ).toHaveCount(0);
  await page
    .getByRole("button", { name: "Inspecter Alpha", exact: true })
    .click();
  expect(
    await frame!.evaluate(
      (element) =>
        element === document.querySelector("[data-diagram-inspector]"),
    ),
  ).toBe(true);
  await expect(
    panel.getByRole("textbox", { name: "Libellé", exact: true }),
  ).toHaveValue("Alpha");
  await page
    .getByRole("button", { name: "Lecture seule", exact: true })
    .click();
  await expect(
    panel.getByRole("textbox", { name: "Libellé", exact: true }),
  ).toBeDisabled();
});
