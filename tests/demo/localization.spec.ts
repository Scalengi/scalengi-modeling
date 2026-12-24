import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
const terms = {
  en: {
    language: "Language",
    properties: "Properties",
    label: "Label",
    types: "Element type",
    user: "User",
    library: "Library",
    add: "Add Task",
    search: "Find a shape",
    new: "New",
    export: "Export",
    format: "Export format",
    docs: "Documentation",
    title: "Activity · BPMN 2.0",
    timer: "Timer",
    trigger: "Trigger",
    position: "Event position",
    style: "Style",
    person: "A person",
    close: "Close properties",
  },
  es: {
    language: "Idioma",
    properties: "Propiedades",
    label: "Etiqueta",
    types: "Tipo de elemento",
    user: "Usuario",
    library: "Biblioteca",
    add: "Añadir Tarea",
    search: "Buscar una forma",
    new: "Nuevo",
    export: "Exportar",
    format: "Formato de exportación",
    docs: "Documentación",
    title: "Actividad · BPMN 2.0",
    timer: "Temporizador",
    trigger: "Desencadenante",
    position: "Posición del evento",
    style: "Estilo",
    person: "Una persona",
    close: "Cerrar propiedades",
  },
  de: {
    language: "Sprache",
    properties: "Eigenschaften",
    label: "Beschriftung",
    types: "Elementtyp",
    user: "Benutzer",
    library: "Bibliothek",
    add: "Aufgabe hinzufügen",
    search: "Form suchen",
    new: "Neu",
    export: "Exportieren",
    format: "Exportformat",
    docs: "Dokumentation",
    title: "Aktivität · BPMN 2.0",
    timer: "Timer",
    trigger: "Auslöser",
    position: "Position des Ereignisses",
    style: "Stil",
    person: "Eine Person",
    close: "Eigenschaften schließen",
  },
};
for (const language of ["en", "es", "de"] as const)
  test(`the ${language} editor changes language live and preserves document data`, async ({
    page,
  }, info) => {
    await page.goto("/");
    await page.context().setOffline(true);
    const originalIds = await page
      .locator(".react-flow__node")
      .evaluateAll((nodes) =>
        nodes.map((node) => node.getAttribute("data-id")),
      );
    const originalTitle = await page
      .getByRole("textbox", { name: "Nom du document" })
      .inputValue();
    await page
      .locator(".react-flow__node")
      .nth(1)
      .locator(".sd-card-content")
      .click();
    const label = page.getByRole("textbox", { name: "Libellé", exact: true });
    await label.fill("Commande <client> — 日本語");
    await page.getByRole("combobox", { name: "Langue" }).selectOption(language);
    const t = terms[language];
    expect(
      await page
        .locator(".react-flow__node")
        .evaluateAll((nodes) =>
          nodes.map((node) => node.getAttribute("data-id")),
        ),
    ).toEqual(originalIds);
    await expect(
      page.getByRole("tab", {
        name: t.style,
        exact: true,
      }),
    ).toBeVisible();
    await expect(
      page.getByRole("tabpanel").getByText(t.title, { exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("textbox", { name: t.label, exact: true }),
    ).toHaveValue("Commande <client> — 日本語");
    await expect(
      page
        .getByRole("group", { name: t.types, exact: true })
        .getByRole("button", { name: t.user, exact: true }),
    ).toBeVisible();
    await page
      .getByRole("group", { name: t.types, exact: true })
      .getByRole("button", { name: t.user, exact: true })
      .focus();
    await expect(page.getByRole("tooltip")).toContainText(t.person);
    await page.keyboard.press("Escape");
    await page.screenshot({
      path: info.outputPath(`modeling-${language}-properties.png`),
      animations: "disabled",
    });
    await page.getByRole("combobox", { name: t.format }).selectOption("json");
    const pending = page.waitForEvent("download");
    await page.getByRole("button", { name: t.export, exact: true }).click();
    const doc = JSON.parse(
      await readFile((await (await pending).path())!, "utf8"),
    );
    expect(doc.title).toBe(originalTitle);
    expect(doc.nodes[1].label).toBe("Commande <client> — 日本語");
    expect(doc.nodes[1].shapeId).toBe("bpmn:task");
    await page
      .getByRole("button", {
        name: t.close,
      })
      .click();
    await page.getByRole("button", { name: t.library, exact: true }).click();
    await expect(
      page.getByRole("button", { name: t.add, exact: true }),
    ).toBeVisible();
    await page.getByRole("combobox", { name: t.language }).selectOption("fr");
    await expect(
      page.getByRole("button", {
        name: "Ajouter Tâche",
        exact: true,
      }),
    ).toBeVisible();
    await page
      .getByRole("button", { name: "Bibliothèque", exact: true })
      .click();
    await page
      .locator(".react-flow__node")
      .nth(1)
      .locator(".sd-card-content")
      .click();
    await expect(
      page.getByRole("textbox", { name: "Libellé", exact: true }),
    ).toHaveValue("Commande <client> — 日本語");
  });
test("event property previews keep distinct rings with room around their symbols", async ({
  page,
}, info) => {
  await page.goto("/");
  await page
    .locator(".react-flow__node")
    .last()
    .locator(".sd-card-content")
    .click();
  const properties = page.locator("[data-diagram-inspector]");
  const end = properties
    .getByRole("group", { name: "Position de l’événement", exact: true })
    .getByRole("button", { name: "Fin", exact: true });
  const start = properties
    .getByRole("group", { name: "Position de l’événement", exact: true })
    .getByRole("button", { name: "Début", exact: true });
  expect(
    await end
      .locator("ellipse")
      .first()
      .evaluate((el) => parseFloat(getComputedStyle(el).strokeWidth)),
  ).toBe(1.8);
  expect(
    await start
      .locator("ellipse")
      .first()
      .evaluate((el) => parseFloat(getComputedStyle(el).strokeWidth)),
  ).toBe(1);
  await page.screenshot({
    path: info.outputPath("event-property-preview.png"),
    animations: "disabled",
  });
  await page.getByRole("combobox", { name: "Langue" }).selectOption("es");
  await expect(
    properties
      .getByRole("group", { name: "Posición del evento", exact: true })
      .getByRole("button", { name: "Fin", exact: true }),
  ).toBeVisible();
});

test("quick-add search matches the active language", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("combobox", { name: "Langue" }).selectOption("es");
  const node = page.locator(".react-flow__node").nth(1);
  await node.locator(".sd-card-content").click();
  const arrow = node.getByRole("button", {
    name: "Adición rápida Derecha",
    exact: true,
  });
  await arrow.hover({ force: true });
  await arrow.click();
  const palette = node.locator(".sd-quick-palette");
  await palette
    .getByRole("button", { name: "Toda la biblioteca", exact: true })
    .click();
  await palette
    .getByRole("textbox", { name: "Buscar una forma", exact: true })
    .fill("datos");
  await expect(
    palette.getByRole("button", { name: /Añadir .*datos/i }).first(),
  ).toBeVisible();
  await expect(
    palette.getByRole("button", { name: "Añadir Tarea", exact: true }),
  ).toHaveCount(0);
});

test("the address and the browser language choose the first language", async ({
  browser,
}) => {
  for (const [locale, query, expected, label, sample] of [
    ["fr-FR", "?lang=en", "en", "Document name", "My first process"],
    ["en-US", "?lang=es", "es", "Nombre del documento", "Mi primer proceso"],
    ["es-MX", "", "es", "Nombre del documento", "Mi primer proceso"],
    ["de-DE", "", "de", "Dokumentname", "Mein erster Prozess"],
    ["it-IT", "", "fr", "Nom du document", "Mon premier processus"],
    ["en-GB", "?lang=xx", "en", "Document name", "My first process"],
  ] as const) {
    const context = await browser.newContext({ locale });
    const page = await context.newPage();
    await page.goto("/" + query);
    await expect(page.getByRole("textbox", { name: label })).toHaveValue(
      sample,
    );
    await expect(page.locator("html")).toHaveAttribute("lang", expected);
    await context.close();
  }
});
