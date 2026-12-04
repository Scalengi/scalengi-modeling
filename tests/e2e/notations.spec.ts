import { test, expect } from "@playwright/test";
import { docScreenshot } from "./doc-screenshot";
for (const family of [
  "organization",
  "capabilities",
  "sipoc",
  "c4",
  "archimate",
]) {
  test(`${family}: native silhouettes in canvas, palette and SVG without logo badges`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.goto(`/?scenario=notations&family=${family}`);
    const nodes = page.locator(".react-flow__node");
    await expect(nodes.first()).toBeVisible();
    await expect(page.locator(".sd-concept-icon")).toHaveCount(0);
    expect(
      await page.locator(".react-flow__node svg[data-shape-frame]").count(),
    ).toBe(await nodes.count());
    await page.screenshot({
      path: docScreenshot(`notation-${family}-desktop.png`),
      animations: "disabled",
    });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({
      path: docScreenshot(`notation-${family}-mobile.png`),
      animations: "disabled",
    });
    await page.setViewportSize({ width: 1920, height: 1080 });
    await page
      .getByRole("button", { name: "Bibliothèque", exact: true })
      .click();
    await page
      .getByRole("button", { name: "Choisir une bibliothèque" })
      .click();
    const title = {
      organization: "Organisation",
      capabilities: "Capacités métier",
      sipoc: "SIPOC",
      c4: "Architecture C4",
      archimate: "ArchiMate 4",
    }[family]!;
    await page.getByRole("menuitemradio", { name: title, exact: true }).click();
    await expect(
      page
        .locator(".sd-shape-tools .sd-notation-glyph svg[data-shape-frame]")
        .first(),
    ).toBeVisible();
    await page
      .getByRole("button", { name: "Bibliothèque", exact: true })
      .click();
    if (family === "sipoc") {
      await nodes.first().locator(".sd-card-content").dblclick();
      const label = page.getByLabel("Libellé du diagramme", { exact: true });
      await label.fill("Premier fournisseur\nDeuxième fournisseur");
      await label.press("Control+Enter");
      await expect(nodes.first()).toContainText("Deuxième fournisseur");
    }
    if (family === "c4") {
      await expect(
        page.getByText("[Base de données]", { exact: true }),
      ).toBeVisible();
      await expect(
        page.locator('.sd-card[data-frame="group"] svg'),
      ).toHaveAttribute("data-shape-frame", "group");
      await page.getByRole("button", { name: "Éléments externes" }).click();
      await expect(
        page.getByText("[Système logiciel · externe]", { exact: true }),
      ).toBeVisible();
      await expect(page.locator('[data-external="true"]')).toHaveCount(5);
    }
    if (family === "sipoc")
      await expect(page.locator(".sd-notation-heading")).toHaveCount(5);
    if (family === "archimate") {
      expect(await page.locator(".sd-notation-symbol svg").count()).toBe(
        await page.locator(".sd-notation-symbol").count(),
      );
      await expect(page.locator('[data-notation-symbol="actor"]')).toHaveCount(
        1,
      );
      await expect(
        page.locator('[data-notation-symbol="role"]').first(),
      ).toBeVisible();
    }
    await page.getByRole("button", { name: "Vérifier export" }).click();
    await expect(
      page.getByText("Notation exportée", { exact: true }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Format historique" }).click();
    if (family === "sipoc") {
      // Legacy 180×80 blocks must retain a readable first line below their heading.
      expect(
        await nodes
          .first()
          .locator(".sd-card-content")
          .evaluate((element) => {
            const text = element.querySelector("span");
            if (!text?.firstChild) return false;
            const line = document.createRange();
            line.setStart(text.firstChild, 0);
            line.setEnd(text.firstChild, "Premier fournisseur".length);
            const content = element.getBoundingClientRect(),
              bounds = line.getBoundingClientRect();
            return bounds.top >= content.top && bounds.bottom <= content.bottom;
          }),
      ).toBe(true);
    }
    await page.getByRole("button", { name: "Sans libellés" }).click();
    await expect(page.locator(".sd-concept-icon")).toHaveCount(0);
    const frames = await page
      .locator(".react-flow__node svg[data-shape-frame]")
      .evaluateAll((elements) => [
        ...new Set(elements.map((el) => el.getAttribute("data-shape-frame"))),
      ]);
    if (family !== "sipoc") expect(frames.length).toBeGreaterThan(2);
    await page.setViewportSize({ width: 390, height: 844 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  });
}
