import { test, expect, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import type {
  DiagramDocument,
  DiagramNode,
} from "../../packages/core/dist/index.js";
const base = (node: DiagramNode): DiagramDocument => ({
  schemaVersion: 1,
  id: "properties",
  title: "Propriétés",
  nodes: [node],
  edges: [],
});
const activity: DiagramNode = {
  id: "a",
  shapeId: "bpmn:task",
  label: "Traiter la demande",
  position: { x: 100, y: 100 },
  size: { width: 140, height: 72 },
  properties: {
    "bpmn:documentation": "Détail conservé",
    "bpmn:loopExpression": "3",
    "bpmn:testBefore": true,
  },
};
async function open(page: Page, doc = base(activity)) {
  await page.goto("/");
  await page.locator('input[type="file"]').setInputFiles({
    name: "proprietes.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(doc)),
  });
}
async function saved(page: Page): Promise<DiagramDocument> {
  const pending = page.waitForEvent("download");
  await page
    .getByRole("combobox", { name: "Format d’export" })
    .selectOption("json");
  await page.getByRole("button", { name: "Exporter", exact: true }).click();
  return JSON.parse(await readFile((await (await pending).path())!, "utf8"));
}
const inspect = (page: Page, id = "a") =>
  page
    .locator('.react-flow__node[data-id="' + id + '"] .sd-card-content')
    .click();
function pool(): DiagramDocument {
  return {
    schemaVersion: 1,
    id: "pool-properties",
    title: "Pool",
    nodes: [
      {
        id: "p",
        shapeId: "bpmn:pool",
        label: "Service clients",
        position: { x: 0, y: 0 },
        size: { width: 800, height: 400 },
        properties: {
          "bpmn:documentation": "Participant",
          "bpmn:processDocumentation": "Processus",
        },
      },
      {
        id: "l1",
        shapeId: "bpmn:lane",
        label: "Accueil",
        parentId: "p",
        position: { x: 96, y: 0 },
        size: { width: 704, height: 200 },
        properties: {},
      },
      {
        id: "l2",
        shapeId: "bpmn:lane",
        label: "Traitement",
        parentId: "p",
        position: { x: 96, y: 200 },
        size: { width: 704, height: 200 },
        properties: {},
      },
      { ...activity, id: "a", parentId: "l1", position: { x: 140, y: 40 } },
      {
        ...activity,
        id: "b",
        label: "Répondre",
        parentId: "l2",
        position: { x: 140, y: 240 },
      },
    ],
    edges: [
      {
        id: "ab",
        sourceNodeId: "a",
        targetNodeId: "b",
        kind: "sequence",
        label: "",
        properties: {},
      },
    ],
  };
}

test("activity choices are visual and preserve identity, documentation and unrelated fields", async ({
  page,
}, info) => {
  await open(page);
  await inspect(page);
  await expect(
    page.getByText("Activité · BPMN 2.0", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Activité", exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("combobox", { name: "Type de l’élément" }),
  ).toHaveCount(0);
  const types = page.getByRole("group", {
    name: "Type de l’élément",
    exact: true,
  });
  await types.getByRole("button", { name: "Utilisateur", exact: true }).click();
  await expect(
    types.getByRole("button", { name: "Utilisateur", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByLabel("Commentaire", { exact: true })).toBeHidden();
  await page.getByText("Documentation", { exact: true }).click();
  await expect(page.getByLabel("Commentaire", { exact: true })).toHaveValue(
    "Détail conservé",
  );
  await page.getByText("Documentation", { exact: true }).click();
  const copy = await saved(page);
  expect(copy.nodes[0]!.id).toBe(activity.id);
  expect(copy.nodes[0]!.shapeId).toBe("bpmn:user-task");
  expect(copy.nodes[0]!.properties).toEqual(activity.properties);
  expect(copy.nodes[0]!.size).toEqual(activity.size);
  await page.screenshot({
    path: info.outputPath("bpmn-activity-properties.png"),
    animations: "disabled",
  });
});
test("repetition shows only relevant advanced fields and retains existing expressions", async ({
  page,
}) => {
  await open(page);
  await inspect(page);
  await expect(
    page.getByText("Paramètres de répétition", { exact: true }),
  ).toHaveCount(0);
  const repeat = page.getByRole("group", { name: "Répétition", exact: true });
  await repeat.getByRole("button", { name: "Boucle", exact: true }).click();
  await page.getByText("Paramètres de répétition", { exact: true }).click();
  await expect(
    page.getByLabel("Répéter tant que", { exact: true }),
  ).toHaveValue("3");
  await page
    .getByRole("button", { name: "Après l’activité", exact: true })
    .click();
  await repeat
    .getByRole("button", { name: "En parallèle", exact: true })
    .click();
  await expect(
    page.getByLabel("Nombre d’instances", { exact: true }),
  ).toHaveValue("3");
  await expect(
    page.getByRole("button", { name: "Avant l’activité", exact: true }),
  ).toHaveCount(0);
  await page.getByLabel("Nombre d’instances", { exact: true }).fill("5");
  const doc = await saved(page);
  expect(doc.nodes[0]!.properties["bpmn:loopExpression"]).toBe("5");
  expect(doc.nodes[0]!.properties["bpmn:testBefore"]).toBe(false);
});
test("event position and trigger use the existing catalogue without changing the occurrence", async ({
  page,
}, info) => {
  await open(
    page,
    base({
      ...activity,
      shapeId: "bpmn:start-event",
      size: { width: 56, height: 56 },
      properties: { "bpmn:documentation": "Événement documenté" },
    }),
  );
  await inspect(page);
  await page
    .getByRole("group", { name: "Position de l’événement" })
    .getByRole("button", { name: "Fin", exact: true })
    .click();
  const triggers = page.getByRole("group", {
    name: "Déclencheur",
    exact: true,
  });
  await expect(
    triggers.getByRole("button", { name: "Minuterie", exact: true }),
  ).toHaveCount(0);
  await triggers
    .getByRole("button", { name: "Terminaison", exact: true })
    .click();
  const doc = await saved(page);
  expect(doc.nodes[0]!.shapeId).toBe("bpmn:end-terminate");
  expect(doc.nodes[0]!.id).toBe(activity.id);
  expect(doc.nodes[0]!.properties["bpmn:documentation"]).toBe(
    "Événement documenté",
  );
  await page.screenshot({
    path: info.outputPath("bpmn-event-properties.png"),
    animations: "disabled",
  });
});
test("gateways show their symbols and retain an imported direction in advanced options", async ({
  page,
}, info) => {
  await open(
    page,
    base({
      ...activity,
      shapeId: "bpmn:exclusive-gateway",
      size: { width: 64, height: 64 },
      properties: { "bpmn:gatewayDirection": "Converging" },
    }),
  );
  await inspect(page);
  await page
    .getByRole("group", { name: "Type de l’élément", exact: true })
    .getByRole("button", { name: "Parallèle", exact: true })
    .click();
  await expect(
    page.getByRole("group", { name: "Direction de la passerelle" }),
  ).toBeHidden();
  await page.getByText("Options avancées", { exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Réunion", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  const doc = await saved(page);
  expect(doc.nodes[0]!.shapeId).toBe("bpmn:parallel-gateway");
  expect(doc.nodes[0]!.properties["bpmn:gatewayDirection"]).toBe("Converging");
  await page.screenshot({
    path: info.outputPath("bpmn-gateway-properties.png"),
    animations: "disabled",
  });
});
test("pool orientation preserves content and links and lanes inherit it", async ({
  page,
}, info) => {
  const original = pool();
  await open(page, original);
  await inspect(page, "p");
  await expect(page.getByText("Couloirs · 2", { exact: true })).toBeVisible();
  await expect(
    page
      .locator("[data-diagram-inspector]")
      .getByRole("button", { name: "Ajouter une lane" }),
  ).toBeHidden();
  await page
    .getByRole("group", { name: "Orientation", exact: true })
    .getByRole("button", { name: "Verticale", exact: true })
    .click();
  const doc = await saved(page);
  expect(
    doc.nodes.find((n) => n.id === "p")!.properties["bpmn:isHorizontal"],
  ).toBe(false);
  expect(doc.nodes.map((n) => n.id)).toEqual(original.nodes.map((n) => n.id));
  expect(doc.edges).toEqual(original.edges);
  for (const id of ["a", "b"]) {
    expect(doc.nodes.find((n) => n.id === id)!.parentId).toBe(
      original.nodes.find((n) => n.id === id)!.parentId,
    );
    expect(doc.nodes.find((n) => n.id === id)!.size).toEqual(activity.size);
  }
  await page.screenshot({
    path: info.outputPath("bpmn-pool-properties.png"),
    animations: "disabled",
  });
  await page.getByText("Couloirs · 2", { exact: true }).click();
  await expect(
    page
      .locator("[data-diagram-inspector]")
      .getByRole("button", { name: "Ajouter une lane" }),
  ).toBeVisible();
});
test("choice labels stay accessible by keyboard and their explanations appear on focus", async ({
  page,
}) => {
  await open(page);
  await inspect(page);
  const button = page
    .getByRole("group", { name: "Type de l’élément", exact: true })
    .getByRole("button", { name: "Utilisateur", exact: true });
  await button.focus();
  await expect(page.getByRole("tooltip")).toContainText("Une personne");
  await page.keyboard.press("ArrowRight");
  await expect(
    page.getByRole("button", { name: "Service", exact: true }),
  ).toBeFocused();
  await page.keyboard.press("Enter");
  expect((await saved(page)).nodes[0]!.shapeId).toBe("bpmn:service-task");
});

test("attached events keep their host while their trigger and timer settings change", async ({
  page,
}) => {
  const doc = pool();
  doc.nodes.push({
    id: "boundary",
    shapeId: "bpmn:boundary-timer",
    label: "Délai",
    parentId: "l1",
    attachedToId: "a",
    position: { x: 260, y: 56 },
    size: { width: 40, height: 40 },
    properties: { "bpmn:expression": "PT5M" },
  });
  await open(page, doc);
  await inspect(page, "boundary");
  await expect(
    page.getByRole("group", { name: "Position de l’événement" }),
  ).toHaveCount(0);
  await expect(
    page.getByText("Événement attaché à l’activité", { exact: true }),
  ).toBeVisible();
  await page.getByText("Paramètres de la minuterie", { exact: true }).click();
  await expect(
    page.getByLabel("Valeur / expression", { exact: true }),
  ).toHaveValue("PT5M");
  await page
    .getByRole("group", { name: "Déclencheur", exact: true })
    .getByRole("button", { name: "Message", exact: true })
    .click();
  const copy = await saved(page);
  const event = copy.nodes.find((n) => n.id === "boundary")!;
  expect(event.shapeId).toBe("bpmn:boundary-message");
  expect(event.attachedToId).toBe("a");
  expect(event.parentId).toBe("l1");
  expect(event.properties["bpmn:expression"]).toBe("PT5M");
});
