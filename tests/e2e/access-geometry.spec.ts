import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

async function geometry(page: Page) {
  return page.evaluate(() => {
    const edge = document.querySelector<SVGPathElement>(
      ".react-flow__edge-path",
    )!;
    const shapes = [
      document.querySelector(".react-flow__node:nth-child(1)")!,
      document.querySelector(".react-flow__node:nth-child(2)")!,
    ];
    const matrix = edge.getScreenCTM()!;
    return shapes.map((shape, index) => {
      const rect = shape.getBoundingClientRect();
      const point = edge.getPointAtLength(
        index === 0 ? 0 : edge.getTotalLength(),
      );
      const end = new DOMPoint(point.x, point.y).matrixTransform(matrix);
      // Distance from the link end to the outline of its shape.
      const dx = Math.max(rect.left - end.x, 0, end.x - rect.right);
      const dy = Math.max(rect.top - end.y, 0, end.y - rect.bottom);
      const inside = dx === 0 && dy === 0;
      return {
        width: rect.width,
        height: rect.height,
        error: inside
          ? Math.min(
              end.x - rect.left,
              rect.right - end.x,
              end.y - rect.top,
              rect.bottom - end.y,
            )
          : Math.hypot(dx, dy),
      };
    });
  });
}

test("links stay attached to both outlines when access changes", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto("/?scenario=access-geometry");
  const readOnly = page.getByRole("checkbox", { name: "Lecture seule" });
  await expect(readOnly).toBeChecked();
  await expect(page.locator(".react-flow__edge-path")).toBeVisible();
  const assertAttached = async () => {
    await expect
      .poll(async () =>
        (await geometry(page)).every(
          (port) => port.width > 0 && port.height > 0 && port.error < 1,
        ),
      )
      .toBe(true);
  };
  await assertAttached();
  await expect(page.locator(".sd-handle").first()).toHaveCSS(
    "visibility",
    "hidden",
  );
  await readOnly.uncheck();
  await assertAttached();
  await page.getByRole("checkbox", { name: "Cible verrouillée" }).check();
  await page.getByText("Cible", { exact: true }).click();
  await expect(page.getByRole("textbox", { name: "Libellé" })).toBeDisabled();
  await page.getByRole("button", { name: "Fermer les propriétés" }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  await page
    .getByRole("toolbar", { name: "Outils de l’éditeur" })
    .getByRole("button", { name: "Ajuster le diagramme" })
    .click();
  await assertAttached();
  await page.getByRole("checkbox", { name: "Cible verrouillée" }).uncheck();
  await readOnly.check();
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page
    .getByRole("toolbar", { name: "Outils de l’éditeur" })
    .getByRole("button", { name: "Ajuster le diagramme" })
    .click();
  await assertAttached();
});
