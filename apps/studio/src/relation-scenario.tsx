import { useRef, useState } from "react";
import {
  addNode,
  createDocument,
  createRegistryFromLibraries,
  type DiagramEdge,
} from "@scalengi/modeling-core";
import { bundledLibraries } from "@scalengi/modeling-libraries";
import { DiagramEditor, exportDiagramSvg } from "@scalengi/modeling-react";
const registry = createRegistryFromLibraries(bundledLibraries);
function fixture() {
  let document = createDocument("Flux de message natif");
  for (const [shape, x, y, label] of [
    ["bpmn:pool", 0, 0, "Émetteur"],
    ["bpmn:pool", 0, 400, "Destinataire"],
    ["bpmn:send-task", 160, 100, "Envoyer"],
    ["bpmn:receive-task", 160, 500, "Recevoir"],
  ] as const)
    document = addNode(document, registry, shape, { x, y }, label);
  document.nodes[2]!.parentId = document.nodes[0]!.id;
  document.nodes[3]!.parentId = document.nodes[1]!.id;
  const edge: DiagramEdge = {
    id: "native-message",
    sourceNodeId: document.nodes[2]!.id,
    targetNodeId: document.nodes[3]!.id,
    sourcePort: "bottom",
    targetPort: "top",
    kind: "default",
    label: "Demande",
    properties: {},
  };
  return { ...document, edges: [edge] };
}
export function RelationScenario() {
  const [document] = useState(fixture);
  const [exported, setExported] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  return (
    <div ref={root} style={{ height: "100dvh" }}>
      <button
        onClick={async () => {
          const result = await exportDiagramSvg(root.current!, document);
          const payload = decodeURIComponent(
            result.slice(result.indexOf(",") + 1),
          );
          setExported(
            payload.includes('data-relation-marker="circle"') &&
              payload.includes('data-relation-marker="arrow"'),
          );
        }}
      >
        Vérifier l’export des marqueurs
      </button>
      <output aria-label="Marqueurs exportés">{String(exported)}</output>
      <div style={{ height: "calc(100% - 30px)" }}>
        <DiagramEditor
          document={document}
          registry={registry}
          access={{ readOnly: true }}
          mode="pan"
          onChange={() => false}
        />
      </div>
    </div>
  );
}
