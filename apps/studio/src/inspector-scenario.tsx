import { useState } from "react";
import {
  addNode,
  connectNodes,
  createDocument,
  createRegistryFromLibraries,
} from "@scalengi/modeling-core";
import { bundledLibraries } from "@scalengi/modeling-libraries";
import {
  DiagramProvider,
  DiagramCanvas,
  DiagramInspector,
} from "@scalengi/modeling-react";
const registry = createRegistryFromLibraries(bundledLibraries);
function fixture() {
  let document = createDocument("Inspecteur partagé");
  document = addNode(
    document,
    registry,
    "bpmn:user-task",
    { x: 0, y: 0 },
    "Alpha",
  );
  document = addNode(
    document,
    registry,
    "bpmn:user-task",
    { x: 300, y: 0 },
    "Beta",
  );
  return connectNodes(document, document.nodes[0]!.id, document.nodes[1]!.id);
}
export function InspectorScenario() {
  const [document, setDocument] = useState(fixture);
  const [selection, setSelection] = useState<readonly string[]>([]);
  const [custom, setCustom] = useState(false);
  const [readOnly, setReadOnly] = useState(false);
  function select(ids: readonly string[]) {
    setCustom(false);
    setSelection(ids);
  }
  return (
    <div style={{ height: "100dvh", display: "flex", flexDirection: "column" }}>
      <header>
        {document.nodes.map((node) => (
          <button key={node.id} onClick={() => select([node.id])}>
            Inspecter {node.label}
          </button>
        ))}
        <button onClick={() => select([document.edges[0]!.id])}>
          Inspecter le lien
        </button>
        <button onClick={() => setCustom(true)}>Fiche du processus</button>
        <button onClick={() => setReadOnly(!readOnly)}>Lecture seule</button>
      </header>
      <div style={{ flex: 1, minHeight: 0 }}>
        <DiagramProvider
          document={document}
          registry={registry}
          onChange={setDocument}
          selectedElementIds={selection}
          onSelectionChange={select}
          access={{ readOnly }}
        >
          <DiagramCanvas />
          <DiagramInspector
            {...(custom
              ? {
                  panel: {
                    title: "Fiche du processus",
                    label: "Fiche du processus",
                    closeLabel: "Fermer la fiche",
                    onClose: () => setCustom(false),
                    content: <p>Informations métier du host</p>,
                  },
                }
              : {})}
          />
        </DiagramProvider>
      </div>
    </div>
  );
}
