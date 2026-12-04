import { expect, test } from "@playwright/test";

test("sparse collaborative overlays stay present on a large canvas", async ({
  page,
}) => {
  await page.goto("/?scenario=performance&nodes=10000&presence=on");
  await page
    .getByRole("button", { name: "Zone de travail", exact: true })
    .click();
  await expect(page.locator(".sd-peer-selection")).toHaveCount(1);
  await expect(page.locator(".sd-edge-peer")).toHaveCount(2);
  await expect(page.locator(".sd-edge-peer").first()).toHaveText(
    "Collaborateur",
  );
  await expect(page.locator(".sd-edge-peer").last()).toContainText(
    "Responsable",
  );
});

test("explicit routes retain the full renderer so detours cannot disappear", async ({
  page,
}) => {
  await page.goto("/?scenario=performance&nodes=300&routes=manual");
  await page
    .getByRole("button", { name: "Zone de travail", exact: true })
    .click();
  await expect(page.locator(".react-flow__node")).toHaveCount(300);
  await expect(page.locator(".react-flow__edge")).toHaveCount(299);
});

test("bends inside the box around both shapes keep partial rendering", async ({
  page,
}) => {
  await page.goto("/?scenario=performance&nodes=300&routes=inside");
  await page
    .getByRole("button", { name: "Zone de travail", exact: true })
    .click();
  await expect
    .poll(() => page.locator(".react-flow__node").count())
    .toBeLessThan(300);
  await expect(page.locator('.react-flow__edge[data-id="e0"]')).toHaveCount(1);
});

test("10,000 shapes stay addressable while offscreen DOM is bounded", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/?scenario=performance&nodes=10000");
  await page
    .getByRole("button", { name: "Zone de travail", exact: true })
    .click();
  const first = page.locator('.react-flow__node[data-id="n0"]');
  await expect(first).toBeVisible();
  await expect
    .poll(() => page.locator(".react-flow__node").count())
    .toBeLessThan(100);
  await expect(page.locator("marker")).toHaveCount(1);
  const before = (await first.boundingBox())!;
  await page.mouse.move(
    before.x + before.width / 2,
    before.y + before.height / 2,
  );
  await page.mouse.down();
  await page.mouse.move(
    before.x + before.width / 2 + 85,
    before.y + before.height / 2 + 45,
    { steps: 8 },
  );
  await page.mouse.up();
  await expect(page.getByLabel("Révision", { exact: true })).toHaveText("1");
  await page
    .getByRole("button", { name: "Dernier élément", exact: true })
    .click();
  await expect(
    page.locator('.react-flow__node[data-id="n9999"]'),
  ).toBeVisible();
  await expect(first).toHaveCount(0);
  await page
    .getByRole("button", { name: "Zone de travail", exact: true })
    .click();
  await expect(first).toBeVisible();
  expect((await first.boundingBox())!.x).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});

test("image export includes offscreen shapes and restores partial rendering", async ({
  page,
}) => {
  await page.goto("/?scenario=performance&nodes=300");
  await page
    .getByRole("button", { name: "Zone de travail", exact: true })
    .click();
  await expect
    .poll(() => page.locator(".react-flow__node").count())
    .toBeLessThan(300);
  await page
    .getByRole("button", { name: "Vérifier l’export complet", exact: true })
    .click();
  await expect(page.getByLabel("Export complet", { exact: true })).toHaveText(
    "300 formes, 299 liens",
  );
  await expect
    .poll(() => page.locator(".react-flow__node").count())
    .toBeLessThan(300);
});
