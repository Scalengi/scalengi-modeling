import { useRef, useState } from "react";
import {
  addNode,
  connectNodes,
  createDocument,
  createRegistryFromLibraries,
} from "@scalengi/modeling-core";
import { bundledLibraries } from "@scalengi/modeling-libraries";
import { DiagramWorkbench, exportDiagramSvg } from "@scalengi/modeling-react";
const registry = createRegistryFromLibraries(bundledLibraries);
function fixture() {
  let doc = createDocument("Parcours client · Scalengi Atelier");
  for (const [shape, label, x, y] of [
    ["bpmn:start-event", "Demande reçue", 50, 100],
    ["bpmn:user-task", "Comprendre le besoin", 180, 88],
    ["bpmn:exclusive-gateway", "Dossier complet ?", 410, 92],
    ["bpmn:service-task", "Préparer la réponse", 565, 88],
    ["bpmn:end-event", "Réponse envoyée", 800, 100],
    ["organization:team", "Équipe relation client", 40, 340],
    ["capabilities:value-stream", "Accompagner le client", 310, 340],
    ["c4:data-store", "Référentiel client", 610, 320],
  ] as const)
    doc = addNode(doc, registry, shape, { x, y }, label);
  for (let i = 0; i < 4; i++)
    doc = connectNodes(doc, doc.nodes[i]!.id, doc.nodes[i + 1]!.id);
  doc.nodes[7]!.properties = {
    technology: "PostgreSQL",
    description: "Historique et demandes",
  };
  return doc;
}
export function AtelierScenario() {
  const [document, setDocument] = useState(fixture);
  const [readOnly, setReadOnly] = useState(false);
  const [exported, setExported] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  return (
    <div
      ref={root}
      style={{ height: "100dvh", display: "flex", flexDirection: "column" }}
    >
      <header
        style={{
          padding: "16px 24px",
          display: "flex",
          gap: 16,
          alignItems: "center",
          background: "#fff",
          borderBottom: "1px solid #edf0f5",
          flexWrap: "wrap",
        }}
      >
        <strong style={{ color: "#303e54", fontSize: 15 }}>
          Scalengi Atelier
        </strong>
        <span style={{ color: "#7e899c", fontSize: 12 }}>
          Un même langage graphique, plusieurs bibliothèques
        </span>
        <button onClick={() => setReadOnly(!readOnly)}>
          {readOnly ? "Autoriser l’édition" : "Lecture seule"}
        </button>
        <button
          onClick={async () => {
            const svg = await exportDiagramSvg(root.current!, document);
            const text = decodeURIComponent(svg.slice(svg.indexOf(",") + 1));
            setExported(
              text.includes("#eef8f3") &&
                text.includes("#000000") &&
                !text.includes("sd-selection-outline"),
            );
          }}
        >
          Vérifier le rendu exporté
        </button>
        <output aria-label="Export Atelier">{String(exported)}</output>
      </header>
      <div style={{ flex: 1, minHeight: 0 }}>
        <DiagramWorkbench
          document={document}
          registry={registry}
          access={{ readOnly }}
          onChange={setDocument}
        />
      </div>
    </div>
  );
}
