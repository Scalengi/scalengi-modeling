import { useState } from "react";
import {
  DiagramEditor,
  exportDiagramSvg,
  type DiagramViewportRequest,
} from "@scalengi/modeling-react";
import {
  createRegistryFromLibraries,
  type DiagramDocument,
} from "@scalengi/modeling-core";
import { bundledLibraries } from "@scalengi/modeling-libraries";

const registry = createRegistryFromLibraries(bundledLibraries);
const params = new URLSearchParams(location.search);
const count = Math.max(
  1,
  Math.min(10_000, Number(params.get("nodes")) || 1000),
);
const links = Math.max(1, Math.min(3, Number(params.get("links")) || 1));
const columns = Math.ceil(Math.sqrt(count));
// Build directly: measuring thousands of separate add commands would measure
// fixture construction instead of opening a document. No user data or storage.
const initial: DiagramDocument = {
  schemaVersion: 1,
  id: "performance",
  title: "Évaluation du canevas",
  nodes: Array.from({ length: count }, (_, i) => ({
    id: `n${i}`,
    shapeId: "bpmn:task",
    label: `Activité ${i + 1}`,
    position: { x: (i % columns) * 240, y: Math.floor(i / columns) * 150 },
    size: { width: 140, height: 80 },
    properties: {},
  })),
  edges: Array.from({ length: (count - 1) * links }, (_, i) => ({
    id: `e${i}`,
    sourceNodeId: `n${i % (count - 1)}`,
    targetNodeId: `n${((i % (count - 1)) + 1 + Math.floor(i / (count - 1))) % count}`,
    kind: "default",
    label: "",
    properties: {},
    ...(params.get("routes") === "manual" && i === 0
      ? {
          waypoints: [
            { x: 180, y: -200 },
            { x: 300, y: -200 },
          ],
        }
      : params.get("routes") === "inside" && i === 0
        ? {
            // An elbow kept inside the box around both shapes, as most
            // imported BPMN routes are.
            waypoints: [
              { x: 190, y: 40 },
              { x: 190, y: 60 },
            ],
            style: { routing: "straight" as const },
          }
        : {}),
  })),
};

export function PerformanceScenario() {
  const [document, setDocument] = useState(initial);
  const [request, setRequest] = useState<DiagramViewportRequest>();
  const [mode, setMode] = useState<"select" | "pan">("select");
  const [revision, setRevision] = useState(0);
  const [exported, setExported] = useState("");
  return (
    <div className="studio-shell">
      <header className="studio-header">
        <output aria-label="Éléments">
          {document.nodes.length} formes · {document.edges.length} liens
        </output>
        <output aria-label="Révision">{revision}</output>
        <button
          onClick={() =>
            setRequest({ key: Date.now(), nodeId: "n0", duration: 0 })
          }
        >
          Zone de travail
        </button>
        <button
          onClick={() =>
            setRequest({
              key: Date.now(),
              nodeId: `n${count - 1}`,
              duration: 0,
            })
          }
        >
          Dernier élément
        </button>
        <button onClick={() => setRequest({ key: Date.now(), duration: 0 })}>
          Vue d’ensemble
        </button>
        <button onClick={() => setMode(mode === "select" ? "pan" : "select")}>
          Main / sélection
        </button>
        <button
          onClick={async () => {
            const root =
              window.document.querySelector<HTMLElement>(".canvas-wrap")!;
            try {
              const uri = await exportDiagramSvg(root, document);
              const svg = new DOMParser().parseFromString(
                decodeURIComponent(uri.split(",").slice(1).join(",")),
                "image/svg+xml",
              );
              setExported(
                `${svg.querySelectorAll(".react-flow__node").length} formes, ${svg.querySelectorAll(".react-flow__edge").length} liens`,
              );
            } catch (error) {
              setExported(error instanceof Error ? error.message : "Échec");
            }
          }}
        >
          Vérifier l’export complet
        </button>
        <output aria-label="Export complet">{exported}</output>
      </header>
      <div className="canvas-wrap" style={{ position: "relative" }}>
        <DiagramEditor
          document={document}
          registry={registry}
          mode={mode}
          minimap={params.get("minimap") !== "off"}
          {...(params.get("presence") === "on"
            ? {
                presence: [
                  {
                    sessionId: "remote",
                    name: "Collaborateur",
                    color: "#6366f1",
                    selectedElementIds: ["n0", "e0"],
                  },
                ],
                access: {
                  locks: [
                    {
                      elementId: "e1",
                      ownerSessionId: "other",
                      ownerName: "Responsable",
                      color: "#338855",
                    },
                  ],
                },
              }
            : {})}
          {...(request ? { viewportRequest: request } : {})}
          onChange={(next) => {
            setDocument(next);
            setRevision((r) => r + 1);
          }}
        />
      </div>
    </div>
  );
}
