import { expect, test } from "@playwright/test";
import { docScreenshot } from "./doc-screenshot";

test("host menus use the public controller, session and canvas without renderer controls", async ({
  page,
}) => {
  await page.goto("/?scenario=composition");
  const first = page.locator(".react-flow__node").first();
  await first.click();
  await expect(page.getByLabel("Sélection locale")).toHaveText("1");
  await page.getByRole("button", { name: "Renommer la sélection" }).click();
  await expect(first).toContainText("Nom personnalisé");
  await expect(
    page.locator(
      ".react-flow__controls, .react-flow__minimap, .react-flow__background, .sd-quick-zone",
    ),
  ).toHaveCount(0);
  await page
    .getByRole("button", { name: "Créer Système logiciel", exact: true })
    .click();
  await expect(page.locator(".react-flow__node")).toHaveCount(2);
  await page.getByRole("button", { name: "Passer en lecture seule" }).click();
  await page
    .getByRole("button", { name: "Créer Unité organisationnelle", exact: true })
    .click();
  await expect(page.locator(".sd-canvas-notice")).toContainText("interdite");
  await expect(page.locator(".react-flow__node")).toHaveCount(2);
  await page.getByRole("button", { name: "Autoriser l’édition" }).click();
  await page
    .getByRole("button", { name: "Créer Unité organisationnelle", exact: true })
    .click();
  await expect(page.locator(".react-flow__node")).toHaveCount(3);
  await page.getByRole("button", { name: "Déplacement", exact: true }).click();
  await expect(page.getByLabel("Mode actif")).toHaveText("pan");
  await page.getByRole("button", { name: "Cadrer", exact: true }).click();
});

test("semantic message markers render and survive image export", async ({
  page,
}) => {
  await page.goto("/?scenario=relations");
  const path = page.locator(".react-flow__edge-path");
  await expect(path).toHaveAttribute(
    "marker-start",
    /^url\(['"]?#[^()]+['"]?\)$/,
  );
  await expect(path).toHaveAttribute(
    "marker-end",
    /^url\(['"]?#[^()]+['"]?\)$/,
  );
  expect(
    await path.evaluate((element) => {
      const id = element
        .getAttribute("marker-start")
        ?.match(/#([^'"()]+)/)?.[1];
      return (
        !!id &&
        document.getElementById(id)?.getAttribute("data-relation-marker") ===
          "circle"
      );
    }),
  ).toBe(true);
  await expect(path).toHaveCSS("stroke-dasharray", "5px, 4px");
  await expect(
    page.locator('marker[data-relation-marker="circle"]'),
  ).toHaveCount(1);
  await page
    .getByRole("button", { name: "Vérifier l’export des marqueurs" })
    .click();
  await expect(page.getByLabel("Marqueurs exportés")).toHaveText("true");
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.screenshot({
    path: docScreenshot("bpmn-native-message.png"),
    animations: "disabled",
  });
});
