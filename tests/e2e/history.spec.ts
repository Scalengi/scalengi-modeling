import { test, expect } from "@playwright/test";
test("each collaborative participant undoes only their own additions, including pending actions", async ({
  page,
}, info) => {
  await page.goto("/?scenario=collaboration");
  const alice = page.locator("section").nth(0),
    bob = page.locator("section").nth(1);
  const add = async (client: typeof alice) => {
    await client
      .getByRole("button", { name: "Bibliothèque", exact: true })
      .click();
    await client
      .getByRole("button", { name: "Ajouter Début / fin", exact: true })
      .click();
    await client
      .getByRole("button", { name: "Bibliothèque", exact: true })
      .click();
  };
  // The initial palette is BPMN: select the flowchart pack, independently for each client.
  for (const client of [alice, bob]) {
    await client
      .getByRole("button", { name: "Bibliothèque", exact: true })
      .click();
    await client
      .getByRole("button", { name: "Choisir une bibliothèque", exact: true })
      .click();
    await client
      .getByRole("menuitemradio", { name: "Organigramme", exact: true })
      .click();
    await client
      .getByRole("button", { name: "Bibliothèque", exact: true })
      .click();
  }
  await add(alice);
  await expect(bob.locator(".react-flow__node")).toHaveCount(2);
  await add(bob);
  await expect(alice.locator(".react-flow__node")).toHaveCount(3);
  const bobId = await bob
    .locator(".react-flow__node")
    .last()
    .getAttribute("data-id");
  await alice
    .getByRole("button", { name: "Annuler l’action", exact: true })
    .click();
  await expect(bob.locator(".react-flow__node")).toHaveCount(2);
  await expect(
    bob.locator(`.react-flow__node[data-id="${bobId}"]`),
  ).toBeVisible();
  await expect(
    bob.getByRole("button", { name: "Annuler l’action", exact: true }),
  ).toBeEnabled();
  await alice
    .getByRole("button", { name: "Rétablir l’action", exact: true })
    .click();
  await expect(bob.locator(".react-flow__node")).toHaveCount(3);
  await page.screenshot({
    path: info.outputPath("personal-collaborative-history.png"),
    animations: "disabled",
  });
  await bob.getByRole("checkbox", { name: "Lecture seule" }).check();
  await expect(
    bob.getByRole("button", { name: "Annuler l’action", exact: true }),
  ).toBeDisabled();
});

test("direct DiagramEditor supports scoped shortcuts, disabled history and access changes", async ({
  page,
}) => {
  for (const disabled of [false, true]) {
    await page.goto(
      "/?scenario=access-geometry&direct=true" +
        (disabled ? "&history=off" : ""),
    );
    await page.getByRole("checkbox", { name: "Lecture seule" }).uncheck();
    const node = page.locator(".react-flow__node").first();
    const before = await node.evaluate((el) => el.style.transform);
    const box = (await node.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(
      box.x + box.width / 2 + 80,
      box.y + box.height / 2 + 30,
      { steps: 8 },
    );
    await page.mouse.up();
    const moved = await node.evaluate((el) => el.style.transform);
    expect(moved).not.toBe(before);
    await page.locator(".sd-workbench").focus();
    await page.keyboard.press("Control+z");
    await expect
      .poll(() => node.evaluate((el) => el.style.transform))
      .toBe(disabled ? moved : before);
    if (!disabled) {
      await page.keyboard.press("Control+y");
      await expect
        .poll(() => node.evaluate((el) => el.style.transform))
        .toBe(moved);
      await page.getByRole("checkbox", { name: "Lecture seule" }).check();
      await page.locator(".sd-workbench").focus();
      await page.keyboard.press("Control+z");
      await expect
        .poll(() => node.evaluate((el) => el.style.transform))
        .toBe(moved);
    }
  }
});
