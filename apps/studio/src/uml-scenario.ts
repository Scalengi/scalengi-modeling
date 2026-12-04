import type { DiagramDocument } from "@scalengi/modeling-core";

/** UML 2.5.1 class diagram used by the studio scenario and the browser tests. */
export function umlScenarioDocument(): DiagramDocument {
  const node = (
    id: string,
    shapeId: string,
    label: string,
    x: number,
    y: number,
    properties: DiagramDocument["nodes"][number]["properties"] = {},
    size = { width: 220, height: 128 },
    parentId?: string,
  ): DiagramDocument["nodes"][number] => ({
    id,
    shapeId,
    label,
    position: { x, y },
    size,
    properties,
    ...(parentId ? { parentId } : {}),
  });
  const edge = (
    id: string,
    sourceNodeId: string,
    targetNodeId: string,
    properties: DiagramDocument["edges"][number]["properties"],
    label = "",
  ): DiagramDocument["edges"][number] => ({
    id,
    sourceNodeId,
    targetNodeId,
    kind: "default",
    label,
    properties,
  });
  return {
    schemaVersion: 1,
    id: "uml-scenario",
    title: "UML — diagramme de classes",
    nodes: [
      node(
        "sales",
        "uml:package",
        "Ventes",
        40,
        40,
        {},
        { width: 820, height: 470 },
      ),
      node(
        "order",
        "uml:class",
        "Commande",
        80,
        90,
        {
          "uml:isAbstract": true,
          "uml:attributes":
            "-id : Integer {readOnly, id}\n+date : String [0..1]\nstatic -count : Integer = 0",
          "uml:operations":
            "+addLine(product : Produit, qty : Integer = 1) : Ligne\nabstract +validate() : Boolean {query}",
        },
        { width: 300, height: 150 },
        "sales",
      ),
      node(
        "line",
        "uml:class",
        "Ligne",
        580,
        90,
        { "uml:attributes": "+quantity : Integer" },
        { width: 240, height: 110 },
        "sales",
      ),
      node(
        "status",
        "uml:enumeration",
        "Statut",
        80,
        320,
        { "uml:literals": "Ouverte\nValidée\nAnnulée" },
        { width: 200, height: 140 },
        "sales",
      ),
      node(
        "product",
        "uml:class",
        "Produit",
        580,
        330,
        {},
        { width: 240, height: 110 },
        "sales",
      ),
      node(
        "payable",
        "uml:interface",
        "Payable",
        440,
        -200,
        { "uml:operations": "+pay(amount : Real) : Boolean" },
        { width: 240, height: 110 },
      ),
      node(
        "base",
        "uml:class",
        "Document",
        80,
        -200,
        {},
        { width: 240, height: 100 },
      ),
      node(
        "note",
        "uml:comment",
        "Le total est calculé à la validation.",
        800,
        -190,
        {},
        { width: 220, height: 80 },
      ),
    ],
    edges: [
      edge(
        "composition",
        "order",
        "line",
        {
          "uml:relationship": "Composition",
          "uml:targetRole": "lignes",
          "uml:targetMultiplicity": "1..*",
          "uml:sourceMultiplicity": "1",
          "uml:targetNavigable": true,
        },
        "contient",
      ),
      edge("assoc", "line", "product", {
        "uml:relationship": "Association",
        "uml:targetRole": "produit",
        "uml:targetMultiplicity": "1",
        "uml:targetNavigable": true,
      }),
      edge("aggregation", "order", "status", {
        "uml:relationship": "Aggregation",
      }),
      edge("implements", "order", "payable", {
        "uml:relationship": "Realization",
      }),
      edge("inherits", "order", "base", {
        "uml:relationship": "Generalization",
      }),
      edge("uses", "payable", "base", { "uml:relationship": "Usage" }),
      edge("annotates", "note", "payable", {}),
    ],
  };
}
