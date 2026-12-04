import { useRef, useState } from "react";
import {
  addNode,
  createDocument,
  createRegistryFromLibraries,
  type DiagramDocument,
} from "@scalengi/modeling-core";
import { bundledLibraries } from "@scalengi/modeling-libraries";
import { DiagramWorkbench, exportDiagramSvg } from "@scalengi/modeling-react";
const registry = createRegistryFromLibraries(bundledLibraries);
const family = new URLSearchParams(location.search).get("family") ?? "c4";
function fixture(): DiagramDocument {
  const library = bundledLibraries.find((pack) => pack.id === family)!;
  let document = createDocument(`Notation · ${library.title}`);
  const columns = family === "archimate" ? 7 : family === "sipoc" ? 5 : 3;
  for (const [i, shape] of library.shapes.entries()) {
    document = addNode(
      document,
      registry,
      shape.id,
      { x: (i % columns) * 260, y: Math.floor(i / columns) * 230 },
      shape.title,
    );
    const node = document.nodes.at(-1)!;
    if (shape.id === "c4:boundary") {
      node.position = { x: 240, y: -50 };
      node.size = { width: 540, height: 470 };
    }
    if (family === "c4" && !shape.container)
      node.properties = {
        technology: "HTTP / TypeScript",
        description: "Responsabilité du système",
      };
    if (family === "sipoc")
      node.label = [
        "Partenaires\nService achats",
        "Demande validée\nInformations client",
        "Recevoir\nContrôler\nTraiter",
        "Commande préparée\nConfirmation",
        "Client final\nService commercial",
      ][i]!;
  }
  if (family === "c4")
    for (const node of document.nodes)
      if (["c4:container", "c4:component"].includes(node.shapeId))
        node.parentId = document.nodes.find(
          (n) => n.shapeId === "c4:boundary",
        )!.id;
  return document;
}
export function NotationScenario() {
  const [document, setDocument] = useState(fixture);
  const [exported, setExported] = useState("");
  const root = useRef<HTMLDivElement>(null);
  return (
    <div
      ref={root}
      style={{ height: "100dvh", display: "flex", flexDirection: "column" }}
    >
      <nav
        style={{ display: "flex", gap: 12, padding: 8, flexWrap: "wrap" }}
        aria-label="Recette des notations"
      >
        <strong>{document.title}</strong>
        <button
          onClick={() =>
            setDocument((doc) => ({
              ...doc,
              nodes: doc.nodes.map((n) => ({ ...n, label: "" })),
            }))
          }
        >
          Sans libellés
        </button>
        <button
          onClick={() =>
            setDocument((doc) => ({
              ...doc,
              nodes: doc.nodes.map((n) =>
                registry.get(n.shapeId)?.container
                  ? n
                  : { ...n, size: { width: 180, height: 80 } },
              ),
            }))
          }
        >
          Format historique
        </button>
        <button
          onClick={() =>
            setDocument((doc) => ({
              ...doc,
              nodes: doc.nodes.map((n) => ({
                ...n,
                properties: { ...n.properties, external: true },
              })),
            }))
          }
        >
          Éléments externes
        </button>
        <button
          onClick={async () => {
            const svg = await exportDiagramSvg(root.current!, document);
            const payload = decodeURIComponent(svg.slice(svg.indexOf(",") + 1));
            setExported(
              payload.includes("data-shape-frame") &&
                !payload.includes("sd-concept-icon")
                ? "Notation exportée"
                : "Erreur",
            );
          }}
        >
          Vérifier export
        </button>
        <output>{exported}</output>
      </nav>
      <div style={{ flex: 1, minHeight: 0 }}>
        <DiagramWorkbench
          document={document}
          registry={registry}
          onChange={setDocument}
        />
      </div>
    </div>
  );
}
