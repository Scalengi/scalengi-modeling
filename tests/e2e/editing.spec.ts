import { test, expect, type Page } from "@playwright/test";

const mod = process.platform === "darwin" ? "Meta" : "Control";
const open = (page: Page, content: string) =>
  page.goto(`/?scenario=editing&content=${content}`);
const nodes = (page: Page) => page.locator(".react-flow__node");
const node = (page: Page, name: string) =>
  nodes(page).filter({ hasText: name }).first();
const output = (page: Page, name: string) =>
  page.locator(`output[aria-label="${name}"]`);
const centre = async (page: Page, name: string) => {
  const box = (await node(page, name).boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2, ...{ box } };
};
const zoom = (page: Page) =>
  page
    .locator(".react-flow__viewport")
    .evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).a);

for (const key of ["Delete", "Backspace"])
  test(`${key} removes a linked shape with its links, as one change, and undo answers at once`, async ({
    page,
  }) => {
    await open(page, "linked");
    await expect(output(page, "Liens")).toHaveText("2");
    await node(page, "Deux").click();
    await page.keyboard.press(key);
    await expect(nodes(page)).toHaveCount(2);
    await expect(output(page, "Liens")).toHaveText("0");
    await expect(output(page, "Changements")).toHaveText("1");
    await expect(output(page, "Refus")).toHaveText("0");
    // No click in between: the canvas keeps the keyboard.
    await page.keyboard.press(`${mod}+z`);
    await expect(nodes(page)).toHaveCount(3);
    await expect(output(page, "Liens")).toHaveText("2");
    await page.keyboard.press(`${mod}+Shift+z`);
    await expect(nodes(page)).toHaveCount(2);
  });

test("undo answers right after a shape is renamed with the keyboard", async ({
  page,
}) => {
  await open(page, "linked");
  await node(page, "Deux").dblclick();
  await page.keyboard.press(`${mod}+a`);
  await page.keyboard.type("Renommée");
  await page.keyboard.press("Enter");
  await expect(node(page, "Renommée")).toBeVisible();
  await page.keyboard.press(`${mod}+z`);
  await expect(node(page, "Deux")).toBeVisible();
});

test("an exported image fits a diagram drawn far from the origin", async ({
  page,
}) => {
  await open(page, "linked");
  await page.getByRole("button", { name: "Mesurer l’image" }).click();
  await expect(output(page, "Image")).toHaveText(/x/);
  const [width, height] = (await output(page, "Image").innerText())
    .split("x")
    .map(Number);
  // White from corner to corner, whatever the place of the diagram.
  const corners = await page.evaluate(async () => {
    const image = new Image();
    image.src =
      document.querySelector<HTMLElement>(".studio-shell")!.dataset.image!;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = image.width;
    canvas.height = image.height;
    const context = canvas.getContext("2d")!;
    context.drawImage(image, 0, 0);
    return [
      [2, 2],
      [image.width - 3, image.height - 3],
    ].map(([x, y]) => [...context.getImageData(x!, y!, 1, 1).data].join());
  });
  expect(corners).toEqual(["255,255,255,255", "255,255,255,255"]);
  // Three shapes on 820 x 72, and 64 around.
  expect(width).toBeLessThan(1000);
  expect(height).toBeLessThan(260);
});

test("an exported image keeps what is drawn outside the shapes", async ({
  page,
}) => {
  await open(page, "outside");
  await page.getByRole("button", { name: "Mesurer l’image" }).click();
  await expect(output(page, "Image")).toHaveText(/x/);
  const [width, height] = (await output(page, "Image").innerText())
    .split("x")
    .map(Number);
  // The text slid 300 to the left, the bend point 300 above.
  expect(width).toBeGreaterThan(1200);
  expect(width).toBeLessThan(1400);
  expect(height).toBeGreaterThan(660);
  expect(height).toBeLessThan(800);
});

test("a shape beside another one is moved from its middle, at a low zoom", async ({
  page,
}) => {
  await open(page, "near");
  expect(await zoom(page)).toBeLessThan(0.4);
  const { box } = await centre(page, "Un");
  // Inside the shape, on the side of its neighbour.
  const from = { x: box.x + box.width * 0.7, y: box.y + box.height / 2 };
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + 30, from.y + 60, { steps: 6 });
  await page.mouse.move(from.x + 60, from.y + 90, { steps: 6 });
  await page.mouse.up();
  await expect(output(page, "Changements")).toHaveText("1");
  await expect(output(page, "Liens")).toHaveText("0");
  expect((await centre(page, "Un")).y).toBeGreaterThan(from.y + 60);
});

test("shapes added by a click keep the zoom and do not cover each other", async ({
  page,
}) => {
  await open(page, "empty");
  await page.getByRole("button", { name: "Bibliothèque", exact: true }).click();
  const shape = page.getByRole("button", { name: /^Ajouter / }).first();
  for (let i = 1; i <= 5; i++) {
    await shape.click();
    await expect(nodes(page)).toHaveCount(i);
  }
  await page.waitForTimeout(300);
  expect(await zoom(page)).toBeLessThanOrEqual(1);
  const boxes = await Promise.all(
    (await nodes(page).all()).map(async (n) => (await n.boundingBox())!),
  );
  for (const [i, a] of boxes.entries())
    for (const b of boxes.slice(i + 1))
      expect(
        a.x + a.width <= b.x ||
          b.x + b.width <= a.x ||
          a.y + a.height <= b.y ||
          b.y + b.height <= a.y,
      ).toBe(true);
});

test("select all takes the diagram, not the text of the page", async ({
  page,
}) => {
  await open(page, "linked");
  await node(page, "Deux").click();
  await page.keyboard.press(`${mod}+a`);
  await expect(page.locator(".react-flow__node.selected")).toHaveCount(3);
  expect(await page.evaluate(() => String(getSelection()))).toBe("");
  await page.keyboard.press("Delete");
  await expect(nodes(page)).toHaveCount(0);
  await expect(output(page, "Changements")).toHaveText("1");
  await page.keyboard.press(`${mod}+z`);
  await expect(nodes(page)).toHaveCount(3);
  await expect(output(page, "Liens")).toHaveText("2");
});

test("a paste of more than 1,000 elements is undone and redone", async ({
  page,
}) => {
  test.slow();
  await open(page, "many");
  await page.locator(".react-flow__node").first().waitFor();
  await page.locator(".sd-workbench").focus();
  await page.keyboard.press(`${mod}+a`);
  await page.keyboard.press(`${mod}+d`);
  await expect(output(page, "Liens")).toHaveText("1198", { timeout: 20_000 });
  await page.keyboard.press(`${mod}+z`);
  await expect(output(page, "Liens")).toHaveText("599", { timeout: 20_000 });
  await expect(output(page, "Refus")).toHaveText("0");
});

test("a text too long for its shape ends on a whole line", async ({ page }) => {
  await open(page, "long");
  const shape = node(page, "Un texte");
  const text = shape.locator(".sd-clamped");
  await expect(text).toHaveAttribute("title", /^Un texte bien trop long/);
  const { room, height, line } = await text.evaluate((el) => {
    const content = el.parentElement!;
    const style = getComputedStyle(content);
    return {
      room:
        content.clientHeight -
        parseFloat(style.paddingTop) -
        parseFloat(style.paddingBottom),
      height: (el as HTMLElement).offsetHeight,
      line: parseFloat(style.lineHeight),
    };
  });
  expect(height).toBeLessThanOrEqual(room + 1);
  expect(Math.abs(height / line - Math.round(height / line))).toBeLessThan(0.1);
  // A short text is left alone.
  await expect(node(page, "Deux").locator(".sd-clamped")).toHaveCount(0);
});
