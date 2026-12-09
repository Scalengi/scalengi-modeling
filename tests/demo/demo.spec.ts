import { test, expect, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";

async function exported(page: Page, format = "json") {
  await page
    .getByRole("combobox", { name: "Format d’export" })
    .selectOption(format);
  const pending = page.waitForEvent("download");
  await page.getByRole("button", { name: "Exporter", exact: true }).click();
  const download = await pending;
  const path = await download.path();
  return { download, content: await readFile(path!) };
}

test("the public palette adds shapes through the same editor commands", async ({
  page,
}) => {
  await page.goto("/");
  const hint = page.getByRole("note", { name: "Prise en main" });
  await expect(hint).toBeVisible();
  await expect(
    page.getByText("BPMN et Logigramme", { exact: true }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Bibliothèque", exact: true }).click();
  await expect(hint).toHaveCount(0);
  await page.locator('[draggable="true"]').first().click();
  await expect(page.locator(".react-flow__node")).toHaveCount(5);
  const copy = JSON.parse((await exported(page)).content.toString());
  expect(copy.nodes).toHaveLength(5);
  expect(
    copy.nodes.every((node: { shapeId: string }) =>
      /^(core|bpmn|flowchart):/.test(node.shapeId),
    ),
  ).toBe(true);
  expect(
    await page.evaluate(
      () =>
        window.visualViewport!.width >=
        document.documentElement.scrollWidth - 1,
    ),
  ).toBe(true);
});

test("the introductory hint dismisses on keyboard action and returns on a fresh visit", async ({
  page,
}, info) => {
  await page.goto("/");
  const hint = page.getByRole("note", { name: "Prise en main" });
  await expect(hint).toBeVisible();
  await page.screenshot({
    path: info.outputPath("intro-help.png"),
    animations: "disabled",
  });
  await page.keyboard.press("Tab");
  await expect(hint).toHaveCount(0);
  await page.reload();
  await expect(hint).toBeVisible();
});

test("quick add requires selection and a click, and its choices stay above existing links", async ({
  page,
}, info) => {
  await page.goto("/");
  const node = page.locator(".react-flow__node", {
    hasText: "Comprendre le besoin",
  });
  await node.hover();
  await expect(page.locator(".sd-quick-zone")).toHaveCount(0);
  await node.click();
  const arrow = node.getByRole("button", {
    name: "Ajout rapide Droite",
    exact: true,
  });
  await arrow.hover({ force: true });
  await expect(node.locator(".sd-quick-palette")).toHaveCount(0);
  await arrow.click();
  const palette = node.locator(".sd-quick-palette");
  await expect(palette).toBeVisible();
  await expect(palette).not.toHaveClass(/is-expanded/);
  await page.screenshot({
    path: info.outputPath("quick-add-menu.png"),
    animations: "disabled",
  });
  // The first choice lies on the existing outgoing link: it must receive the click.
  await palette.locator(".sd-quick-shapes button").first().click();
  await expect(page.locator(".react-flow__node")).toHaveCount(5);
  await expect(page.locator(".react-flow__edge-path")).toHaveCount(4);
  await expect(page.locator(".sd-quick-palette")).toHaveCount(0);
  const document = JSON.parse((await exported(page)).content.toString());
  expect(document.nodes).toHaveLength(5);
  expect(document.edges).toHaveLength(4);
  await page.locator(".react-flow__pane").click({ position: { x: 20, y: 20 } });
  await expect(page.locator(".sd-quick-zone")).toHaveCount(0);
});

test("production demo edits and exchanges files offline, without external requests, even when browser storage is refused", async ({
  page,
  context,
}, info) => {
  const external: string[] = [];
  const errors: string[] = [];
  page.on("request", (request) => {
    if (
      /^https?:/.test(request.url()) &&
      !request.url().startsWith("http://127.0.0.1:4190/")
    )
      external.push(request.url());
  });
  page.on("pageerror", (error) => errors.push(error.message));
  await page.addInitScript(() => {
    // The browser copy is optional: a refused storage must not break editing.
    const accesses: string[] = [];
    Object.assign(window, { demoStorageAccesses: accesses });
    Storage.prototype.getItem = () => {
      throw new Error("Storage refused");
    };
    Storage.prototype.setItem = () => {
      throw new Error("Storage refused");
    };
    indexedDB.open = () => {
      accesses.push("database");
      throw new Error("Unexpected database access");
    };
  });
  await page.goto("/?scenario=collaboration");
  await expect(page.locator(".react-flow__node")).toHaveCount(4);
  await expect(page.getByText("Alice", { exact: true })).toHaveCount(0);
  await expect(page.getByText("Aperçu", { exact: true })).toBeVisible();
  await context.setOffline(true);
  await page
    .getByRole("textbox", { name: "Nom du document" })
    .fill("Mon processus local");
  const json = JSON.parse((await exported(page)).content.toString());
  expect(json.title).toBe("Mon processus local");
  expect((await exported(page, "png")).download.suggestedFilename()).toMatch(
    /\.png$/,
  );
  expect((await exported(page, "svg")).download.suggestedFilename()).toMatch(
    /\.svg$/,
  );
  const bpmn = (await exported(page, "bpmn")).content;
  await page.locator('input[type="file"]').setInputFiles({
    name: "processus.bpmn",
    mimeType: "application/xml",
    buffer: bpmn,
  });
  await expect(page.locator(".react-flow__node")).toHaveCount(4);
  await expect(page.getByRole("status")).not.toContainText("Import impossible");
  expect(external).toEqual([]);
  expect(errors).toEqual([]);
  expect(
    await page.evaluate(() => Reflect.get(window, "demoStorageAccesses")),
  ).toEqual([]);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: info.outputPath("demo.png"),
    animations: "disabled",
  });
});

test("native documents retain identities; rejected imports preserve the open document", async ({
  page,
}) => {
  await page.goto("/");
  const original = JSON.parse((await exported(page)).content.toString());
  original.title = "Document conservé";
  await page.locator('input[type="file"]').setInputFiles({
    name: "mon-document.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(original)),
  });
  await expect(
    page.getByRole("textbox", { name: "Nom du document" }),
  ).toHaveValue(original.title);
  const roundtrip = JSON.parse((await exported(page)).content.toString());
  expect(roundtrip).toEqual(original);
  for (const file of [
    {
      name: "entites.bpmn",
      mimeType: "application/xml",
      buffer: Buffer.from(
        '<!DOCTYPE x [<!ENTITY a "x">]><definitions xmlns="http://www.omg.org/spec/BPMN/20100524/MODEL"/>',
      ),
    },
    {
      name: "trop-grand.json",
      mimeType: "application/json",
      buffer: Buffer.alloc(5_000_001, "x"),
    },
    {
      name: "inconnu.json",
      mimeType: "application/json",
      buffer: Buffer.from(
        JSON.stringify({
          ...original,
          nodes: [{ ...original.nodes[0], shapeId: "uml:class" }],
        }),
      ),
    },
    {
      // About 20 KB: valid JSON, but a nested field outside the contract.
      name: "champ-inconnu.json",
      mimeType: "application/json",
      buffer: Buffer.from(
        JSON.stringify(original).slice(0, -1) +
          ',"extra":' +
          "[".repeat(10_000) +
          "0" +
          "]".repeat(10_000) +
          "}",
      ),
    },
    {
      name: "profond.xml",
      mimeType: "application/xml",
      buffer: Buffer.from(
        "<mxfile>" +
          "<unused>".repeat(2_000) +
          "</unused>".repeat(2_000) +
          "</mxfile>",
      ),
    },
  ]) {
    await page.locator('input[type="file"]').setInputFiles(file);
    await expect(page.getByRole("status")).not.toBeEmpty();
    await expect(
      page.getByRole("textbox", { name: "Nom du document" }),
    ).toHaveValue(original.title);
    expect(JSON.parse((await exported(page)).content.toString())).toEqual(
      original,
    );
  }
});

test("legacy XML converter remains available and can export offline", async ({
  page,
  context,
}) => {
  await page.goto("/");
  await context.setOffline(true);
  const xml =
    '<mxfile><diagram name="Diagramme historique"><mxGraphModel><root><mxCell id="0"/><mxCell id="1" parent="0"/><mxCell id="a" value="Activité historique" vertex="1" parent="1"><mxGeometry x="80" y="80" width="140" height="72" as="geometry"/></mxCell></root></mxGraphModel></diagram></mxfile>';
  await page.locator('input[type="file"]').setInputFiles({
    name: "historique.xml",
    mimeType: "application/xml",
    buffer: Buffer.from(xml),
  });
  await expect(page.locator(".react-flow__node")).toHaveCount(1);
  await expect(page.locator(".react-flow__node")).toContainText(
    "Activité historique",
  );
  const copy = await exported(page, "diagram-xml");
  expect(copy.content.toString()).toContain("mxGraphModel");
  expect(copy.download.suggestedFilename()).toMatch(/\.xml$/);
});

test("replacing edited work and exporting a partial notation require confirmation", async ({
  page,
}) => {
  await page.goto("/");
  const original = JSON.parse((await exported(page)).content.toString());
  original.nodes[0].shapeId = "flowchart:process";
  await page.locator('input[type="file"]').setInputFiles({
    name: "mixte.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(original)),
  });
  await page
    .getByRole("combobox", { name: "Format d’export" })
    .selectOption("bpmn");
  await page.getByRole("button", { name: "Exporter", exact: true }).click();
  await expect(page.getByRole("dialog")).toContainText("exclura");
  await page.getByRole("button", { name: "Annuler", exact: true }).click();
  await expect(page.locator(".react-flow__node")).toHaveCount(4);
  await page.getByRole("textbox", { name: "Nom du document" }).fill("À garder");
  await page.getByRole("button", { name: "Nouveau", exact: true }).click();
  await expect(page.getByRole("dialog")).toContainText("Remplacer le document");
  await page.keyboard.press("Escape");
  await expect(
    page.getByRole("textbox", { name: "Nom du document" }),
  ).toHaveValue("À garder");
  await page.getByRole("button", { name: "Nouveau", exact: true }).click();
  await page.getByRole("button", { name: "Continuer", exact: true }).click();
  await expect(page.locator(".react-flow__node")).toHaveCount(0);
});
