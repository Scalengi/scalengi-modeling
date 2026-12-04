import { expect, test } from "@playwright/test";

test("two editors show a live drag, a named lock, and one committed move", async ({
  page,
}) => {
  await page.goto("/?scenario=collaboration");
  const alice = page.locator("section").nth(0);
  const bob = page.locator("section").nth(1);
  const aliceNode = alice.locator(".react-flow__node").first();

  await aliceNode.click();
  await expect(bob.getByText("Alice · édition verrouillée")).toBeVisible();
  await bob.locator(".react-flow__node").first().click();
  await expect(bob.getByRole("textbox", { name: "Libellé" })).toBeDisabled();

  const box = await aliceNode.boundingBox();
  expect(box).not.toBeNull();
  const start = { x: box!.x + box!.width / 2, y: box!.y + box!.height / 2 };
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(start.x + 120, start.y + 70, { steps: 12 });
  await expect(bob.getByLabel("Déplacement de Alice")).toBeVisible();
  await expect(alice.getByText(/Révision 0/)).toBeVisible();
  await page.mouse.up();
  await expect(alice.getByText(/Révision 1 · 0 en attente/)).toBeVisible();
  await expect(bob.getByText(/Révision 1 · 0 en attente/)).toBeVisible();
});

test("a read-only participant cannot move or edit an element", async ({
  page,
}) => {
  await page.goto("/?scenario=collaboration");
  const bob = page.locator("section").nth(1);
  await bob.getByRole("checkbox", { name: "Lecture seule" }).check();
  await bob.locator(".react-flow__node").first().click();
  await expect(bob.getByRole("textbox", { name: "Libellé" })).toBeDisabled();
  await expect(bob.locator('.sd-card[data-editable="false"]')).toBeVisible();
  await expect(bob.getByText(/Révision 0 · 0 en attente/)).toBeVisible();
});
