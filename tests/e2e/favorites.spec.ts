import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await page.evaluate(() => localStorage.clear());
  await page.reload();
});

test("favourites replace the Essentials library and are kept for the person", async ({
  page,
}) => {
  await page.getByRole("button", { name: "Bibliothèque", exact: true }).click();
  await page.getByRole("button", { name: "Choisir une bibliothèque" }).click();
  const options = page.locator(".sd-library-options [role='menuitemradio']");
  await expect(options.first()).toHaveText(/Favoris/);
  await expect(options.filter({ hasText: /^Essentiel$/ })).toHaveCount(0);
  await options.first().click();

  // Nothing starred yet: an invitation to browse the libraries in large view.
  await expect(page.locator(".sd-favorites-empty")).toBeVisible();
  await page
    .getByRole("button", { name: "Parcourir les bibliothèques" })
    .click();
  await expect(page.locator(".sd-library-content")).toHaveAttribute(
    "data-size",
    "large",
  );
  const first = page.locator(".sd-shape-item").first();
  const title = (await first.locator("button").first().getAttribute("title"))!;
  await first.hover();
  await page
    .getByRole("button", { name: `Ajouter ${title} aux favoris` })
    .click();
  await expect(
    page.getByRole("button", { name: `Retirer ${title} des favoris` }),
  ).toHaveAttribute("aria-pressed", "true");

  await page.getByRole("button", { name: "Choisir une bibliothèque" }).click();
  await options.first().click();
  await expect(page.locator(".sd-shape-item")).toHaveCount(1);
  const before = await page.locator(".react-flow__node").count();
  await page
    .getByRole("button", { name: `Ajouter ${title}`, exact: true })
    .click();
  await expect(page.locator(".react-flow__node")).toHaveCount(before + 1);

  // Kept for this person: the palette opens on the favourites next time.
  await page.reload();
  await page.getByRole("button", { name: "Bibliothèque", exact: true }).click();
  await expect(page.locator(".sd-library-name")).toHaveText("Favoris");
  await expect(page.locator(".sd-shape-item")).toHaveCount(1);
});

test("stars are offered in the large library only", async ({ page }) => {
  await page.getByRole("button", { name: "Bibliothèque", exact: true }).click();
  const content = page.locator(".sd-library-content");
  if ((await content.getAttribute("data-size")) === "large")
    await page.getByRole("button", { name: "Réduire la bibliothèque" }).click();
  await expect(page.locator(".sd-shape-item").first()).toBeVisible();
  await expect(page.locator(".sd-favorite")).toHaveCount(0);
  await page.getByRole("button", { name: "Agrandir la bibliothèque" }).click();
  await expect(content).toHaveAttribute("data-size", "large");
  expect(await page.locator(".sd-favorite").count()).toBeGreaterThan(0);
});

test("a dragged library shape is drawn where it will land", async ({
  page,
}) => {
  await page.getByRole("button", { name: "Bibliothèque", exact: true }).click();
  const item = page.locator(".sd-shape-tools button[draggable='true']").first();
  await expect(item).toBeVisible();
  const before = await page.locator(".react-flow__node").count();
  const pane = page.locator(".react-flow__pane");
  const box = (await pane.boundingBox())!;
  const at = { x: Math.round(box.x + 300), y: Math.round(box.y + 220) };
  const transfer = await page.evaluateHandle(() => new DataTransfer());
  await item.dispatchEvent("dragstart", { dataTransfer: transfer });
  await pane.dispatchEvent("dragover", {
    dataTransfer: transfer,
    clientX: at.x,
    clientY: at.y,
  });
  // The preview is the shape itself, centred on the pointer, taking no input.
  const preview = page.locator(".react-flow__node.sd-drop-preview");
  await expect(preview).toHaveCount(1);
  await expect(preview).toHaveCSS("pointer-events", "none");
  const shown = (await preview.boundingBox())!;
  expect(Math.abs(shown.x + shown.width / 2 - at.x)).toBeLessThan(1);
  expect(Math.abs(shown.y + shown.height / 2 - at.y)).toBeLessThan(1);

  await pane.dispatchEvent("drop", {
    dataTransfer: transfer,
    clientX: at.x,
    clientY: at.y,
  });
  await item.dispatchEvent("dragend", { dataTransfer: transfer });
  await expect(preview).toHaveCount(0);
  const nodes = page.locator(".react-flow__node");
  await expect(nodes).toHaveCount(before + 1);
  // Landed exactly where the preview was, at the same size.
  const placed = (await nodes.last().boundingBox())!;
  expect(Math.abs(placed.x - shown.x)).toBeLessThan(1);
  expect(Math.abs(placed.y - shown.y)).toBeLessThan(1);
  expect(Math.abs(placed.width - shown.width)).toBeLessThan(1);
});
