import { test, expect, type Page } from "@playwright/test";
import { docScreenshot } from "./doc-screenshot";

const card = "rgb(30, 30, 30)";
const ink = "rgb(250, 250, 250)";

async function openAtelier(page: Page, theme: "light" | "dark") {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto(`/?scenario=atelier&theme=${theme}`);
  await expect(page.locator(".react-flow__node")).toHaveCount(8);
  await page.getByRole("button", { name: "Bibliothèque", exact: true }).click();
  await page.getByRole("button", { name: "Choisir une bibliothèque" }).click();
  await expect(
    page.locator(".sd-library-options [role='menuitemradio']"),
  ).toHaveCount(10);
  await page
    .locator(".sd-library-options")
    .evaluate(
      (menu) =>
        new Promise((resolve) =>
          Promise.all(
            menu.getAnimations({ subtree: true }).map((a) => a.finished),
          ).then(resolve),
        ),
    );
}
const outline = (page: Page) =>
  page
    .locator(".react-flow__node")
    .filter({ hasText: "Comprendre le besoin" })
    .locator(".sd-shape-visual:not(.sd-selection-outline) > rect");

for (const theme of ["light", "dark"] as const)
  test(`${theme} capture of canvas, minimap and library pictograms`, async ({
    page,
  }) => {
    await openAtelier(page, theme);
    await page.locator(".sd-workbench").screenshot({
      path: docScreenshot(`atelier-theme-${theme}.png`),
      animations: "disabled",
    });
  });

test("each bundled library has its own pictogram", async ({ page }) => {
  await openAtelier(page, "light");
  const icons = page.locator(
    ".sd-library-options [role='menuitemradio'] svg[data-library-icon]",
  );
  // Every library but « Essentiel », which « Favoris » replaced.
  await expect(icons).toHaveCount(9);
  const drawings = await icons.evaluateAll((all) =>
    all.map((icon) => icon.innerHTML),
  );
  expect(new Set(drawings).size).toBe(9);
  const ids = await icons.evaluateAll((all) =>
    all.map((icon) => icon.getAttribute("data-library-icon")),
  );
  expect(ids).not.toContain("core");
  await expect(
    page.locator(".sd-library-options [role='menuitemradio']").first(),
  ).toHaveText(/Favoris/);
  // lucide marks the generic fallback; every bundled library must avoid it.
  expect(await page.locator(".sd-library-options svg.lucide-box").count()).toBe(
    0,
  );
  await page
    .locator(".sd-library-options [role='menuitemradio']", { hasText: "SIPOC" })
    .click();
  await expect(
    page.locator('.sd-library-current svg[data-library-icon="sipoc"]'),
  ).toBeVisible();
});

test("light rendering keeps the neutral palette", async ({ page }) => {
  await openAtelier(page, "light");
  await expect(outline(page)).toHaveCSS("fill", "rgb(255, 255, 255)");
  await expect(outline(page)).toHaveCSS("stroke", "rgb(0, 0, 0)");
  await expect(page.locator(".react-flow__attribution")).toHaveCount(0);
  await expect(page.locator(".react-flow__minimap")).toHaveCSS(
    "background-color",
    "rgb(255, 255, 255)",
  );
});

test("dark theme: neutral shapes and minimap follow tokens, explicit styles stay", async ({
  page,
}) => {
  await openAtelier(page, "dark");
  await expect(outline(page)).toHaveCSS("fill", card);
  const content = page
    .locator(".react-flow__node")
    .filter({ hasText: "Comprendre le besoin" })
    .locator(".sd-card-content");
  await expect(content).toHaveCSS("color", ink);
  await expect(page.locator(".react-flow__minimap")).toHaveCSS(
    "background-color",
    card,
  );
  const node = await page
    .locator(".react-flow__minimap-node")
    .first()
    .evaluate((el) => getComputedStyle(el).fill);
  expect(node).not.toBe("rgb(0, 0, 0)");
  // The persisted appearance is unchanged: only the rendered color differs.
  await expect(outline(page)).toHaveAttribute("fill", "#ffffff");

  await page
    .locator(".react-flow__node")
    .filter({ hasText: "Comprendre le besoin" })
    .click();
  await page.getByRole("tab", { name: "Style", exact: true }).click();
  await page
    .getByRole("button", { name: "Appliquer la palette Sauge", exact: true })
    .click();
  await expect(outline(page)).toHaveCSS("fill", "rgb(238, 248, 243)");
  await expect(content).toHaveCSS("color", "rgb(49, 91, 75)");

  await page.getByRole("button", { name: "Vérifier le rendu exporté" }).click();
  await expect(page.getByLabel("Export Atelier")).toHaveText("true");
});

test("dark theme: the image export is drawn on white with light neutrals", async ({
  page,
}) => {
  await openAtelier(page, "dark");
  const colors = await page.evaluate(async () => {
    const viewport = document.querySelector(".react-flow__viewport")!;
    viewport.classList.add("sd-exporting");
    const shape = viewport.querySelector(
      ".sd-shape-visual:not(.sd-selection-outline) > rect",
    )!;
    const { fill, stroke } = getComputedStyle(shape);
    viewport.classList.remove("sd-exporting");
    return { fill, stroke };
  });
  expect(colors).toEqual({
    fill: "rgb(255, 255, 255)",
    stroke: "rgb(0, 0, 0)",
  });
});

test("dark theme: notation colors are preserved", async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  const fills = async (theme: string) => {
    await page.goto(`/?scenario=notations&family=archimate&theme=${theme}`);
    await expect(page.locator(".react-flow__node").first()).toBeVisible();
    return page
      .locator(".react-flow__node svg[data-shape-frame] > *:first-child")
      .evaluateAll((shapes) =>
        shapes.map((shape) => {
          const { fill, stroke } = getComputedStyle(shape);
          return `${fill}/${stroke}`;
        }),
      );
  };
  const light = await fills("light");
  expect(light.length).toBeGreaterThan(0);
  expect(await fills("dark")).toEqual(light);
  await page.locator(".sd-workbench").screenshot({
    path: docScreenshot("notation-archimate-dark.png"),
    animations: "disabled",
  });
});

test("canvas controls stay readable in the dark theme", async ({ page }) => {
  await openAtelier(page, "dark");
  await expect(
    page.locator(".react-flow__controls-button svg").first(),
  ).toHaveCSS("fill", ink);
});

for (const [screen, size] of Object.entries({
  computer: { width: 1440, height: 900 },
  phone: { width: 390, height: 844 },
}))
  for (const sidebar of [null, "0 0% 9%"])
    test(`dark theme: the header of the properties panel is dark and readable (${screen}, ${sidebar ? "sidebar color from the host" : "default sidebar color"})`, async ({
      page,
    }) => {
      await page.setViewportSize(size);
      await page.goto("/?scenario=atelier&theme=dark");
      if (sidebar)
        await page.evaluate(
          (value) =>
            document.documentElement.style.setProperty(
              "--sidebar-background",
              value,
            ),
          sidebar,
        );
      await page
        .locator(".react-flow__node")
        .filter({ hasText: "Comprendre le besoin" })
        .click();
      const panel = page.locator(".sd-properties");
      const close = panel.locator("header button");
      await expect(panel).toBeVisible();
      await close.hover();

      // Luminance of what is drawn: each background over the one behind it.
      const seen = await panel.evaluate((aside) => {
        const context = document.createElement("canvas").getContext("2d")!;
        const luminance = (colors: string[]) => {
          for (const color of colors) {
            context.fillStyle = color;
            context.fillRect(0, 0, 1, 1);
          }
          const [r, g, b] = [...context.getImageData(0, 0, 1, 1).data].map(
            (value) => {
              const c = value / 255;
              return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
            },
          );
          return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
        };
        const style = (selector: string) =>
          getComputedStyle(aside.querySelector(selector)!);
        const back = [
          getComputedStyle(aside).backgroundColor,
          style("header").backgroundColor,
        ];
        const hovered = [...back, style("header button").backgroundColor];
        return {
          panel: luminance(back.slice(0, 1)),
          header: luminance(back),
          hovered: luminance(hovered),
          title: luminance([...back, style("header span").color]),
          icon: luminance([...hovered, style("header button").color]),
        };
      });
      const contrast = (ink: number, back: number) =>
        (Math.max(ink, back) + 0.05) / (Math.min(ink, back) + 0.05);
      expect(seen.panel, "panel").toBeLessThan(0.1);
      expect(seen.header, "header").toBeLessThan(0.1);
      expect(seen.hovered, "hovered button").toBeLessThan(0.1);
      expect(contrast(seen.title, seen.header), "title").toBeGreaterThan(4.5);
      expect(contrast(seen.icon, seen.hovered), "icon").toBeGreaterThan(3);
    });

test.describe("system in dark mode", () => {
  test.use({ colorScheme: "dark" });
  test("the canvas keeps the light theme chosen by the host", async ({
    page,
  }) => {
    await openAtelier(page, "light");
    const canvas = page.locator(".sd-editor .react-flow");
    await expect(canvas).toHaveCSS("color-scheme", "light");
    await expect(canvas).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  });
});
