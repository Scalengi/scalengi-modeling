import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { docScreenshot } from "./doc-screenshot";

test("UML: palette entries, compartments, normative markers and end adornments", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto("/?scenario=uml-class");
  const nodes = page.locator(".react-flow__node");
  await expect(nodes).toHaveCount(8);
  const order = nodes.filter({ hasText: "Commande" });
  await expect(order.locator(".sd-compartment-title")).toHaveCSS(
    "font-style",
    "italic",
  );
  await expect(
    order.locator('[data-compartment="uml:attributes"]'),
  ).toContainText("-id : Integer {readOnly, id}");
  // Static features are underlined, without the editing keyword.
  const count = order.getByText("-count : Integer = 0", { exact: true });
  await expect(count).toHaveCSS("text-decoration-line", "underline");
  await expect(
    nodes.filter({ hasText: "Payable" }).locator(".sd-compartment-keyword"),
  ).toHaveText("«interface»");
  await expect(page.getByText("«use»", { exact: true })).toBeVisible();
  for (const marker of ["filled-diamond", "diamond", "triangle", "arrow"])
    await expect(
      page.locator(`marker[data-relation-marker="${marker}"]`),
    ).toHaveCount(1);
  await expect(
    page.locator('[data-end-label="target-primary"]', { hasText: "lignes" }),
  ).toBeVisible();
  await expect(
    page.locator('[data-end-label="target-secondary"]', { hasText: "1..*" }),
  ).toBeVisible();
  await page.screenshot({
    path: docScreenshot("uml-class-desktop.png"),
    animations: "disabled",
  });

  await page.getByRole("button", { name: "Bibliothèque", exact: true }).click();
  await page.getByRole("button", { name: "Choisir une bibliothèque" }).click();
  await page
    .getByRole("menuitemradio", { name: "UML 2.5.1", exact: true })
    .click();
  for (const title of [
    "Classe",
    "Interface",
    "Énumération",
    "Paquetage",
    "Commentaire",
  ])
    await expect(
      page.getByRole("button", { name: `Ajouter ${title}`, exact: true }),
    ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Ajouter Type de données", exact: true }),
  ).toHaveCount(0);
  await page
    .getByRole("button", { name: "Ajouter Classe", exact: true })
    .click();
  await expect(nodes).toHaveCount(9);
});

test("UML: variants in the element type, export and re-import as XMI", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/?scenario=uml-class");
  const nodes = page.locator(".react-flow__node");
  await expect(nodes).toHaveCount(8);
  await page
    .getByTestId("rf__node-product")
    .locator(".sd-compartment-title")
    .click();
  const type = page.getByLabel("Type de l’élément", { exact: true });
  await expect(type.locator("option")).toHaveText([
    "Classe",
    "Interface",
    "Énumération",
    "Type de données",
    "Type primitif",
  ]);
  await type.selectOption({ label: "Type de données" });
  await expect(
    page.getByTestId("rf__node-product").locator(".sd-compartment-keyword"),
  ).toHaveText("«dataType»");

  await page.getByLabel("Format d’export").selectOption("xmi");
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Exporter une copie" }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/\.xmi$/);
  const path = await download.path();
  const xml = readFileSync(path!, "utf8");
  expect(xml).toContain('xmlns:uml="http://www.omg.org/spec/UML/20161101"');
  expect(xml).toContain("umldi:UMLClassDiagram");
  expect(xml).toContain('xmi:type="uml:DataType"');
  expect(xml).toContain('aggregation="composite"');

  await page.locator('input[type="file"]').setInputFiles({
    name: "classes.xmi",
    mimeType: "application/xml",
    buffer: Buffer.from(xml),
  });
  await expect(page.getByText(/UML XMI importé/)).toBeVisible();
  await expect(nodes).toHaveCount(8);
  await expect(
    page.getByTestId("rf__node-product").locator(".sd-compartment-keyword"),
  ).toHaveText("«dataType»");
  await expect(
    page.locator('[data-end-label="target-secondary"]', { hasText: "1..*" }),
  ).toBeVisible();
});
