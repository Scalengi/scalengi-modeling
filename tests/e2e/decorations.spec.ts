import { expect, test } from "@playwright/test";
test("four native anchors, independent updates, bounded overflow and no canvas edit on badge click", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/?scenario=decorations");
  await expect(page.locator(".react-flow__node")).toHaveCount(2);
  for (const corner of ["top-left", "top-right", "bottom-left", "bottom-right"])
    await expect(
      page.getByRole("button", { name: `Objet 0 ${corner}`, exact: true }),
    ).toBeVisible();
  const second = page.getByRole("button", {
    name: "Objet 1 top-left",
    exact: true,
  });
  const node = await page.locator(".react-flow__node").first().boundingBox();
  expect(node).not.toBeNull();
  for (const corner of [
    "top-left",
    "top-right",
    "bottom-left",
    "bottom-right",
  ]) {
    const badge = await page
      .getByRole("button", { name: `Objet 0 ${corner}`, exact: true })
      .boundingBox();
    expect(badge).not.toBeNull();
    expect(
      Math.abs(
        badge!.x +
          badge!.width / 2 -
          (node!.x + (corner.endsWith("right") ? node!.width : 0)),
      ),
    ).toBeLessThan(2);
    expect(
      Math.abs(
        badge!.y +
          badge!.height / 2 -
          (node!.y + (corner.startsWith("bottom") ? node!.height : 0)),
      ),
    ).toBeLessThan(2);
  }
  await page
    .getByRole("button", { name: "Exporter le scénario SVG", exact: true })
    .click();
  const exported = page.getByLabel("Export SVG du scénario", { exact: true });
  await expect(exported).not.toHaveValue("");
  const contents = await exported.evaluate((element) => {
    const svg = new DOMParser().parseFromString(
      decodeURIComponent(
        (element as HTMLTextAreaElement).value.split(",").slice(1).join(","),
      ),
      "image/svg+xml",
    );
    return {
      badges: svg.querySelectorAll(".sd-element-decorations").length,
      nodes: svg.querySelectorAll(".react-flow__node").length,
      text: svg.documentElement.textContent,
    };
  });
  expect(contents.badges).toBe(0);
  expect(contents.nodes).toBe(2);
  expect(contents.text).toContain("Objet 0");
  const renders = await second.getAttribute("data-renders");
  await page
    .getByRole("button", { name: "Objet 0 bottom-left", exact: true })
    .click();
  await expect(page.getByLabel("Compteurs")).toHaveText("0 commits, 1 clics");
  await page
    .getByRole("button", { name: "Actualiser un objet", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Mis à jour", exact: true }),
  ).toBeVisible();
  expect(await second.getAttribute("data-renders")).toBe(renders);
  await page
    .getByRole("button", { name: "Beaucoup de badges", exact: true })
    .click();
  await expect(page.locator(".sd-decoration-overflow")).toHaveText("+8");
  await expect(
    page.locator(".react-flow__node").first().locator(".sd-decoration-content"),
  ).toHaveCount(4);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator(".sd-decoration-overflow")).toBeVisible();
  expect(errors).toEqual([]);
});
test("changing one decoration source leaves 999 other occurrence snapshots alone", async ({
  page,
}) => {
  await page.goto("/?scenario=decorations&count=1000");
  await expect(page.locator(".react-flow__node")).toHaveCount(1000);
  const before = await page
    .locator(".sd-decoration-content button")
    .evaluateAll((items) =>
      items.slice(4).map((item) => item.getAttribute("data-renders")),
    );
  await page
    .getByRole("button", { name: "Actualiser un objet", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Mis à jour", exact: true }),
  ).toHaveCount(1);
  const after = await page
    .locator(".sd-decoration-content button")
    .evaluateAll((items) =>
      items.slice(1).map((item) => item.getAttribute("data-renders")),
    );
  expect(after).toEqual(before);
});
