import { test, expect, type Locator, type Page } from "@playwright/test";

const mod = process.platform === "darwin" ? "Meta" : "Control";
test.use({ permissions: ["clipboard-read", "clipboard-write"] });

/** A quiet place of the canvas, away from shapes and toolbars. */
async function emptyPoint(page: Page, root: Locator) {
  const pane = (await root.locator(".react-flow__pane").boundingBox())!;
  for (let y = pane.y + 90; y < pane.y + pane.height - 90; y += 30)
    for (let x = pane.x + 120; x < pane.x + pane.width - 220; x += 30) {
      const free = await page.evaluate(
        ([px, py]) =>
          [-100, 0, 100].every((dx) =>
            [-60, 0, 60].every((dy) =>
              document
                .elementFromPoint(px! + dx, py! + dy)
                ?.classList.contains("react-flow__pane"),
            ),
          ),
        [x, y],
      );
      if (free) return { x, y };
    }
  throw new Error("No free place on the canvas");
}

test("shapes are copied, pasted under the pointer, duplicated and cut", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/?scenario=access-geometry&direct=true");
  await page.getByRole("checkbox", { name: "Lecture seule" }).uncheck();
  const root = page.locator(".sd-workbench");
  const nodes = root.locator(".react-flow__node");
  const selected = root.locator(".react-flow__node.selected");
  const count = await nodes.count();
  await nodes.first().click();
  await expect(selected).toHaveCount(1);
  const original = await selected.getAttribute("data-id");

  await page.keyboard.press(`${mod}+c`);
  const place = await emptyPoint(page, root);
  await page.mouse.move(place.x, place.y);
  await page.keyboard.press(`${mod}+v`);
  await expect(nodes).toHaveCount(count + 1);
  // The copy is selected, under the pointer, and is a new element.
  await expect(selected).toHaveCount(1);
  expect(await selected.getAttribute("data-id")).not.toBe(original);
  const box = (await selected.boundingBox())!;
  expect(Math.abs(box.x + box.width / 2 - place.x)).toBeLessThan(3);

  // Pasted again without moving: shifted, so both stay visible.
  await page.keyboard.press(`${mod}+v`);
  await expect(nodes).toHaveCount(count + 2);
  expect((await selected.boundingBox())!.x).toBeGreaterThan(box.x + 5);

  await page.keyboard.press(`${mod}+d`);
  await expect(nodes).toHaveCount(count + 3);
  await page.keyboard.press(`${mod}+x`);
  await expect(nodes).toHaveCount(count + 2);
  await page.keyboard.press(`${mod}+v`);
  await expect(nodes).toHaveCount(count + 3);
  // Each step is one change.
  for (const left of [2, 3, 2, 1, 0]) {
    await page.keyboard.press(`${mod}+z`);
    await expect(nodes).toHaveCount(count + left);
  }
  expect(errors).toEqual([]);
});

test("read-only diagrams can be copied, never changed; foreign text is ignored", async ({
  page,
}) => {
  await page.goto("/?scenario=access-geometry&direct=true");
  const readOnly = page.getByRole("checkbox", { name: "Lecture seule" });
  await readOnly.uncheck();
  const root = page.locator(".sd-workbench");
  const nodes = root.locator(".react-flow__node");
  const count = await nodes.count();
  await nodes.first().click();
  await readOnly.check();
  await root.focus();
  await page.keyboard.press(`${mod}+c`);
  for (const key of ["v", "d", "x"]) await page.keyboard.press(`${mod}+${key}`);
  await expect(nodes).toHaveCount(count);

  await readOnly.uncheck();
  await root.focus();
  await page.keyboard.press(`${mod}+v`);
  await expect(nodes).toHaveCount(count + 1);

  await page.evaluate(() => navigator.clipboard.writeText('{"nodes":[]}'));
  await root.focus();
  await page.keyboard.press(`${mod}+v`);
  await expect(nodes).toHaveCount(count + 1);
});

test("a copy goes to another editor and reaches its peers", async ({
  page,
}) => {
  await page.goto("/?scenario=collaboration");
  const alice = page.locator("section").nth(0),
    bob = page.locator("section").nth(1);
  const count = await alice.locator(".react-flow__node").count();
  await alice.locator(".react-flow__node").first().click();
  await page.keyboard.press(`${mod}+c`);
  await bob.locator(".sd-workbench").focus();
  await page.keyboard.press(`${mod}+v`);
  for (const peer of [alice, bob])
    await expect(peer.locator(".react-flow__node")).toHaveCount(count + 1);
  await expect(bob.locator(".react-flow__node.selected")).toHaveCount(1);
});
