import { test, expect, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";

async function exported(page: Page) {
  await page
    .getByRole("combobox", { name: "Format d’export" })
    .selectOption("json");
  const pending = page.waitForEvent("download");
  await page.getByRole("button", { name: "Exporter", exact: true }).click();
  const path = await (await pending).path();
  return JSON.parse((await readFile(path!)).toString()) as {
    nodes: {
      id: string;
      label?: string;
      position: { x: number; y: number };
      properties: Record<string, unknown>;
    }[];
    edges: { id: string }[];
  };
}
const order = [
  "Request received",
  "Qualify the request",
  "Simple?",
  "Answer the customer",
  "Answer sent",
];

test("« Mettre en forme » lays an imported process out, in one undoable change", async ({
  page,
}) => {
  await page.goto("/");
  await page.locator('input[type="file"]').setInputFiles({
    name: "unordered.bpmn",
    mimeType: "application/xml",
    buffer: await readFile("tests/fixtures/layout-unordered.bpmn"),
  });
  await expect(page.locator(".react-flow__node")).toHaveCount(10);
  const before = await exported(page);
  const xs = (doc: typeof before, axis: "x" | "y" = "x") =>
    order.map(
      (label) => doc.nodes.find((n) => n.label === label)!.position[axis],
    );
  expect(xs(before)).not.toEqual([...xs(before)].sort((a, b) => a - b));

  // The button sits next to the library choice, for libraries with an engine.
  await page.getByRole("button", { name: "Bibliothèque", exact: true }).click();
  const layout = page.getByRole("button", { name: "Mettre en forme" });
  await expect(layout).toBeVisible();
  await page.getByRole("button", { name: "Choisir une bibliothèque" }).click();
  await page.getByRole("menuitemradio", { name: "Favoris" }).click();
  await expect(layout).toHaveCount(0);
  await page.getByRole("button", { name: "Choisir une bibliothèque" }).click();
  await page.getByRole("menuitemradio", { name: "BPMN 2.0" }).click();
  await layout.click();
  await page.getByRole("menuitem", { name: "De gauche à droite" }).click();
  await expect
    .poll(async () => {
      const doc = await exported(page);
      return xs(doc).join() === [...xs(doc)].sort((a, b) => a - b).join();
    })
    .toBe(true);
  const after = await exported(page);
  expect(after.nodes.map((n) => n.id)).toEqual(before.nodes.map((n) => n.id));
  expect(after.edges.map((e) => e.id)).toEqual(before.edges.map((e) => e.id));

  await layout.click();
  await page.getByRole("menuitem", { name: "De haut en bas" }).click();
  await expect
    .poll(async () => {
      const doc = await exported(page);
      const ys = xs(doc, "y");
      return ys.join() === [...ys].sort((a, b) => a - b).join();
    })
    .toBe(true);
  const vertical = await exported(page);
  expect(
    vertical.nodes.find((n) => n.label === "Customer service")!.properties[
      "bpmn:isHorizontal"
    ],
  ).toBe(false);

  // One undo returns to the left-to-right layout.
  await page.getByRole("button", { name: "Annuler l’action" }).click();
  await expect
    .poll(async () => (await exported(page)).nodes)
    .toEqual(after.nodes);
});
