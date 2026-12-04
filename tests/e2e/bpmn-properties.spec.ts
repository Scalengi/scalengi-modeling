import { test, expect } from "@playwright/test";
test("BPMN visual choices respect read-only access and locks", async ({
  page,
}) => {
  await page.goto("/?scenario=access-geometry&notation=bpmn");
  await page.getByText("Cible", { exact: true }).click();
  const parallel = page
    .getByRole("group", { name: "Type de l’élément", exact: true })
    .getByRole("button", { name: "Parallèle", exact: true });
  await expect(parallel).toBeDisabled();
  await page
    .getByRole("checkbox", { name: "Lecture seule", exact: true })
    .uncheck();
  await expect(parallel).toBeEnabled();
  await page
    .getByRole("checkbox", { name: "Cible verrouillée", exact: true })
    .check();
  await expect(parallel).toBeDisabled();
  await page
    .getByRole("checkbox", { name: "Cible verrouillée", exact: true })
    .uncheck();
  await parallel.click();
  await expect(parallel).toHaveAttribute("aria-pressed", "true");
  await page
    .getByRole("checkbox", { name: "Lecture seule", exact: true })
    .check();
  await expect(parallel).toBeDisabled();
});
