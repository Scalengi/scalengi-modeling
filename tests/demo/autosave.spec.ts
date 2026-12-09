import { test, expect } from "@playwright/test";

const KEY = "scalengi-modeling-demo:document:v1";
const title = (page: import("@playwright/test").Page) =>
  page.getByRole("textbox", { name: "Nom du document" });

test("the open diagram is saved in this browser and restored on reload", async ({
  page,
}) => {
  await page.goto("/");
  await expect(
    page.getByText(
      "Enregistré dans ce navigateur uniquement. Exportez votre diagramme pour le conserver.",
    ),
  ).toBeVisible();
  await title(page).fill("Mon processus gardé");
  await page.getByRole("button", { name: "Bibliothèque", exact: true }).click();
  await page.locator('[draggable="true"]').first().click();
  await expect(page.locator(".react-flow__node")).toHaveCount(5);
  await expect
    .poll(() => page.evaluate((key) => localStorage.getItem(key), KEY))
    .toContain("Mon processus gardé");
  await page.reload();
  await expect(title(page)).toHaveValue("Mon processus gardé");
  await expect(page.locator(".react-flow__node")).toHaveCount(5);
  // "New" replaces earlier work only after confirmation, then forgets the copy.
  await page.getByRole("button", { name: "Nouveau", exact: true }).click();
  await expect(page.getByRole("dialog")).toContainText("Remplacer le document");
  await page.getByRole("button", { name: "Continuer", exact: true }).click();
  await expect(page.locator(".react-flow__node")).toHaveCount(0);
  expect(
    await page.evaluate((key) => localStorage.getItem(key), KEY),
  ).toBeNull();
  await page.reload();
  await expect(page.locator(".react-flow__node")).toHaveCount(4);
  await expect(title(page)).toHaveValue("Mon premier processus");
});

test("an invalid saved copy is discarded and the sample opens", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.addInitScript((key) => {
    if (!sessionStorage.getItem("seeded")) {
      sessionStorage.setItem("seeded", "1");
      localStorage.setItem(
        key,
        JSON.stringify({
          schemaVersion: 1,
          id: "x",
          title: "Altéré",
          nodes: [{ id: "a", shapeId: "unknown:shape" }],
          edges: [],
        }),
      );
    }
  }, KEY);
  await page.goto("/");
  await expect(page.locator(".react-flow__node")).toHaveCount(4);
  await expect(title(page)).toHaveValue("Mon premier processus");
  await expect(page.getByRole("status")).toContainText(
    "La copie enregistrée dans ce navigateur n’a pas pu être ouverte.",
  );
  expect(
    await page.evaluate((key) => localStorage.getItem(key), KEY),
  ).toBeNull();
  expect(errors).toEqual([]);
});
