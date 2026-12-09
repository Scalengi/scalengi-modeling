import { test, expect, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
const undo = (page: Page) =>
  page.getByRole("button", { name: "Annuler l’action", exact: true });
const redo = (page: Page) =>
  page.getByRole("button", { name: "Rétablir l’action", exact: true });
async function save(page: Page) {
  const pending = page.waitForEvent("download");
  await page
    .getByRole("combobox", { name: "Format d’export" })
    .selectOption("json");
  await page.getByRole("button", { name: "Exporter", exact: true }).click();
  return JSON.parse(await readFile((await (await pending).path())!, "utf8"));
}
async function add(page: Page) {
  await page.getByRole("button", { name: "Bibliothèque", exact: true }).click();
  await page
    .getByRole("button", { name: "Ajouter Tâche", exact: true })
    .click();
  await page.getByRole("button", { name: "Bibliothèque", exact: true }).click();
}
async function focusCanvas(page: Page) {
  await page.locator(".sd-workbench").focus();
}
test("undo/redo shortcuts restore only local actions and retain native identities", async ({
  page,
}, info) => {
  await page.goto("/");
  await expect(undo(page)).toBeDisabled();
  await expect(redo(page)).toBeDisabled();
  const before = await save(page);
  await add(page);
  await expect(page.locator(".react-flow__node")).toHaveCount(5);
  const added = await save(page);
  const newId = added.nodes.find(
    (n: { id: string }) =>
      !before.nodes.some((b: { id: string }) => b.id === n.id),
  ).id;
  await focusCanvas(page);
  await page.keyboard.press("Control+z");
  await expect(page.locator(".react-flow__node")).toHaveCount(4);
  await expect(redo(page)).toBeEnabled();
  await page.keyboard.press("Control+y");
  await expect(page.locator(".react-flow__node")).toHaveCount(5);
  expect(
    (await save(page)).nodes.some((n: { id: string }) => n.id === newId),
  ).toBe(true);
  await focusCanvas(page);
  await page.keyboard.press("Meta+z");
  await expect(page.locator(".react-flow__node")).toHaveCount(4);
  await page.keyboard.press("Meta+Shift+z");
  await expect(page.locator(".react-flow__node")).toHaveCount(5);
  await page.screenshot({
    path: info.outputPath("history-controls.png"),
    animations: "disabled",
  });
});
test("properties entered continuously form one action; native text undo stays inside the input", async ({
  page,
}, info) => {
  await page.goto("/");
  const node = page.locator(".react-flow__node").nth(1);
  await node.locator(".sd-card-content").click();
  const field = page.getByRole("textbox", { name: "Libellé", exact: true });
  const original = await field.inputValue();
  await field.fill("");
  await field.pressSequentially("Une seule modification");
  await focusCanvas(page);
  await page.keyboard.press("Control+z");
  await expect(field).toHaveValue(original);
  await expect(undo(page)).toBeDisabled();
  await redo(page).click();
  await expect(field).toHaveValue("Une seule modification");
  await page.screenshot({
    path: info.outputPath("history-properties-controls.png"),
    animations: "disabled",
  });
  // Draft text edits must not consume a canvas action.
  await field.focus();
  await field.press("End");
  await field.pressSequentially(" ABC");
  await field.press("Control+z");
  await expect(page.locator(".react-flow__node")).toHaveCount(4);
  await expect(redo(page)).toBeDisabled();
});
test("one drag is one action, and a new action clears redo", async ({
  page,
}) => {
  await page.goto("/");
  const node = page.locator(".react-flow__node").nth(1);
  const original = await save(page);
  const box = (await node.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(
    box.x + box.width / 2 + 80,
    box.y + box.height / 2 + 30,
    { steps: 10 },
  );
  await page.mouse.up();
  const moved = await save(page);
  expect(moved.nodes[1].position).not.toEqual(original.nodes[1].position);
  await undo(page).click();
  expect((await save(page)).nodes[1].position).toEqual(
    original.nodes[1].position,
  );
  await expect(undo(page)).toBeDisabled();
  await expect(redo(page)).toBeEnabled();
  await add(page);
  await expect(redo(page)).toBeDisabled();
});
test("reloading or replacing a document resets its in-memory history", async ({
  page,
}) => {
  await page.goto("/");
  await add(page);
  await expect(undo(page)).toBeEnabled();
  await page.reload();
  // The diagram comes back from this browser's copy; its history does not.
  await expect(page.locator(".react-flow__node")).toHaveCount(5);
  await expect(undo(page)).toBeDisabled();
  const doc = await save(page);
  await add(page);
  await page.locator('input[type="file"]').setInputFiles({
    name: "same-document.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(doc)),
  });
  await page.getByRole("button", { name: "Continuer", exact: true }).click();
  await expect(undo(page)).toBeDisabled();
  await expect(redo(page)).toBeDisabled();
});
test("history controls are translated and touch-accessible", async ({
  page,
}) => {
  await page.goto("/");
  await add(page);
  await page.getByRole("combobox", { name: "Langue" }).selectOption("es");
  const button = page.getByRole("button", { name: "Deshacer", exact: true });
  await expect(button).toBeEnabled();
  await button.click();
  await expect(page.locator(".react-flow__node")).toHaveCount(4);
  await page.getByRole("button", { name: "Rehacer", exact: true }).click();
  await expect(page.locator(".react-flow__node")).toHaveCount(5);
});
