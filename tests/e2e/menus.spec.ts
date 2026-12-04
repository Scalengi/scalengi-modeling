import { expect, test } from "@playwright/test";

test("public inspector preserves selection and menu feedback respects keyboard and reduced motion", async ({
  page,
}) => {
  await page.goto("/?scenario=menus");
  const node = page.locator(".react-flow__node").first();
  await node.click();
  await expect(page.getByLabel("Libellé", { exact: true })).toBeVisible();
  const menu = page.getByLabel("Navigation de recette");
  const first = menu.getByRole("button", {
    name: "Fiche de recette",
    exact: true,
  });
  await first.hover();
  const highlight = menu.locator(".sd-menu-highlight");
  await expect(highlight).toHaveCSS("opacity", "1");
  await first.click();
  await expect(
    page.getByRole("complementary", { name: "Fiche de recette" }),
  ).toBeVisible();
  await expect(page.getByLabel("Libellé", { exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Fermer la fiche" }).click();
  await expect(page.getByLabel("Libellé", { exact: true })).toBeVisible();
  await menu.getByRole("button", { name: "Interdit" }).hover();
  await expect(highlight).toHaveCSS("opacity", "0");
  await first.focus();
  await expect(highlight).toHaveCSS("opacity", "1");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(highlight).toHaveCSS("transition-duration", "0s");
  await expect(node.getByText("Activity", { exact: true })).toBeVisible();
});
