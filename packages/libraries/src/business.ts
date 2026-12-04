import type {
  DiagramLibrary,
  ShapeDefinition,
  RelationDefinition,
  PropertyField,
} from "@scalengi/modeling-core";

const documentation: PropertyField = {
  key: "description",
  label: "Description",
  type: "textarea",
};
function relation(
  id: string,
  title: string,
  targets: string[],
  acyclic = false,
): RelationDefinition {
  return { id, title, targets, acyclic, visual: { end: "arrow" } };
}
type Visual = NonNullable<ShapeDefinition["visual"]>;
const presentations: Record<
  string,
  { visual: Omit<Visual, "fill">; size?: ShapeDefinition["defaultSize"] }
> = {
  "organization:unit": {
    visual: { frame: "package" },
    size: { width: 200, height: 96 },
  },
  "organization:team": {
    visual: { frame: "stack" },
    size: { width: 190, height: 96 },
  },
  "organization:role": {
    visual: { frame: "ellipse" },
    size: { width: 170, height: 80 },
  },
  "organization:person": {
    visual: { frame: "actor" },
    size: { width: 160, height: 140 },
  },
  "capabilities:capability": {
    visual: { frame: "compartment", symbol: "capability" },
  },
  "capabilities:objective": {
    visual: { frame: "ellipse", symbol: "goal" },
    size: { width: 180, height: 100 },
  },
  "capabilities:initiative": { visual: { frame: "flag" } },
  "capabilities:value-stream": {
    visual: { frame: "chevron" },
    size: { width: 210, height: 80 },
  },
  ...Object.fromEntries(
    ["supplier", "input", "process", "output", "customer"].map((id, i) => [
      `sipoc:${id}`,
      {
        visual: {
          frame: "rectangle",
          layout: "column",
          heading: [
            "S · Fournisseurs",
            "I · Entrées",
            "P · Processus",
            "O · Sorties",
            "C · Clients",
          ][i],
        },
        size: { width: 180, height: 220 },
      },
    ]),
  ),
  ...Object.fromEntries(
    ["person", "system", "container", "component", "data-store"].map(
      (id, i) => [
        `c4:${id}`,
        {
          visual: {
            frame: [
              "actor",
              "rectangle",
              "compartment",
              "component",
              "cylinder",
            ][i],
            layout: id === "person" ? "actor" : "architecture",
            heading: [
              "Personne",
              "Système logiciel",
              "Conteneur",
              "Composant",
              "Base de données",
            ][i],
            detailFields:
              id === "person" ? ["description"] : ["technology", "description"],
            externalProperty: "external",
          },
          size: { width: 210, height: id === "person" ? 176 : 132 },
        },
      ],
    ),
  ),
  "c4:boundary": { visual: { frame: "group" } },
} as Record<
  string,
  { visual: Omit<Visual, "fill">; size?: ShapeDefinition["defaultSize"] }
>;
function concept(
  id: string,
  title: string,
  _icon: string,
  color: string,
  fill: string,
  relations: RelationDefinition[],
  fields: PropertyField[] = [],
): ShapeDefinition {
  return {
    id,
    title,
    category: id.split(":")[0]!,
    kind: "custom",
    semanticType: id,
    defaultSize: presentations[id]?.size ?? { width: 180, height: 80 },
    color,
    visual: { ...presentations[id]!.visual, fill },
    relations,
    propertyFields: [documentation, ...fields],
    edgePropertyFields: relations.length
      ? [
          {
            key: "$kind",
            label: "Relation",
            type: "select",
            options: [
              { value: "default", label: "Automatique selon les éléments" },
              ...relations.map((r) => ({ value: r.id, label: r.title })),
            ],
          },
        ]
      : [],
  };
}
const org = (
  id: string,
  title: string,
  icon: string,
  relations: RelationDefinition[],
) =>
  concept(`organization:${id}`, title, icon, "#475569", "#f8fafc", relations);
const units = ["organization:unit", "organization:team"];
const actors = ["organization:role", "organization:person"];
export const organizationLibrary: DiagramLibrary = {
  id: "organization",
  title: "Organisation",
  version: "0.1.0",
  shapes: [
    org("unit", "Unité organisationnelle", "building", [
      relation("reports-to", "Rattaché à", units, true),
    ]),
    org("team", "Équipe", "users", [
      relation("reports-to", "Rattachée à", units, true),
    ]),
    org("role", "Rôle", "badge", [
      relation("member-of", "Appartient à", units),
      relation("reports-to", "Rattaché à", actors, true),
    ]),
    org("person", "Personne", "user", [
      relation("member-of", "Appartient à", units),
      relation("holds-role", "Occupe le rôle", ["organization:role"]),
      relation("reports-to", "Rattachée à", ["organization:person"], true),
    ]),
  ],
};
const cap = (
  id: string,
  title: string,
  icon: string,
  relations: RelationDefinition[],
) =>
  concept(`capabilities:${id}`, title, icon, "#7c3aed", "#faf5ff", relations);
export const capabilitiesLibrary: DiagramLibrary = {
  id: "capabilities",
  title: "Capacités métier",
  version: "0.1.0",
  shapes: [
    cap("capability", "Capacité métier", "boxes", [
      relation(
        "decomposes",
        "Se décompose en",
        ["capabilities:capability"],
        true,
      ),
      relation("contributes-to", "Contribue à", [
        "capabilities:objective",
        "capabilities:value-stream",
      ]),
    ]),
    cap("objective", "Objectif", "target", [
      relation(
        "contributes-to",
        "Contribue à",
        ["capabilities:objective"],
        true,
      ),
    ]),
    cap("initiative", "Initiative", "flag", [
      relation("develops", "Développe", ["capabilities:capability"]),
      relation("achieves", "Réalise", ["capabilities:objective"]),
    ]),
    cap("value-stream", "Chaîne de valeur", "route", [
      relation("requires", "Mobilise", ["capabilities:capability"]),
    ]),
  ],
};
const sipocTypes = ["supplier", "input", "process", "output", "customer"];
const sipocTitles = ["Fournisseur", "Entrée", "Processus", "Sortie", "Client"];
const sipocIcons = ["building", "file", "workflow", "package", "user"];
export const sipocLibrary: DiagramLibrary = {
  id: "sipoc",
  title: "SIPOC",
  version: "0.1.0",
  shapes: sipocTypes.map((id, i) =>
    concept(
      `sipoc:${id}`,
      sipocTitles[i]!,
      sipocIcons[i]!,
      "#0369a1",
      "#f0f9ff",
      i < 4
        ? [
            relation(
              "supplies",
              ["Fournit", "Alimente", "Produit", "Destiné à"][i]!,
              [`sipoc:${sipocTypes[i + 1]}`],
            ),
          ]
        : [],
    ),
  ),
};
const c4Ids = ["person", "system", "container", "component", "data-store"].map(
  (id) => `c4:${id}`,
);
const c4 = (id: string, title: string, icon: string) =>
  concept(
    `c4:${id}`,
    title,
    icon,
    "#1d4ed8",
    "#eff6ff",
    [relation("uses", "Utilise / communique avec", c4Ids)],
    [
      { key: "technology", label: "Technologie", type: "text" },
      { key: "external", label: "Élément externe", type: "boolean" },
    ],
  );
export const c4Library: DiagramLibrary = {
  id: "c4",
  title: "Architecture C4",
  version: "0.1.0",
  shapes: [
    c4("person", "Personne / acteur", "user"),
    c4("system", "Système logiciel", "monitor"),
    c4("container", "Conteneur applicatif", "server"),
    c4("component", "Composant", "component"),
    c4("data-store", "Stockage de données", "database"),
    {
      ...concept("c4:boundary", "Périmètre", "boxes", "#64748b", "#f8fafc", []),
      defaultSize: { width: 600, height: 320 },
      visual: { frame: "group", fill: "transparent" },
      appearance: { fill: "transparent", cornerRadius: 12 },
      container: { accepts: c4Ids, headerSize: 40 },
    },
  ],
};
