import { useState } from "react";
import {
  addNode,
  connectNodes,
  createDocument,
  createRegistryFromLibraries,
} from "@scalengi/modeling-core";
import { bundledLibraries } from "@scalengi/modeling-libraries";
import { DiagramWorkbench, DiagramEditor } from "@scalengi/modeling-react";

const registry = createRegistryFromLibraries(bundledLibraries);
function fixture() {
  const bpmn = new URLSearchParams(location.search).get("notation") === "bpmn";
  let document = addNode(
    createDocument("Ports et accès"),
    registry,
    bpmn ? "bpmn:task" : "core:activity",
    { x: 100, y: 180 },
    "Source",
  );
  document = addNode(
    document,
    registry,
    bpmn ? "bpmn:exclusive-gateway" : "core:decision",
    { x: 450, y: 100 },
    "Cible",
  );
  return connectNodes(
    document,
    document.nodes[0]!.id,
    document.nodes[1]!.id,
    "right",
    "left",
  );
}

/** Deterministic browser fixture; no network or user document persistence. */
export function AccessGeometryScenario() {
  const [document, setDocument] = useState(fixture);
  const [readOnly, setReadOnly] = useState(true);
  const [locked, setLocked] = useState(false);
  const options = new URLSearchParams(location.search);
  const Editor =
    options.get("direct") === "true" ? DiagramEditor : DiagramWorkbench;
  return (
    <div className="studio-shell">
      <header className="studio-header">
        <strong>Banc de géométrie des accès</strong>
        <label>
          <input
            type="checkbox"
            checked={readOnly}
            onChange={(event) => setReadOnly(event.target.checked)}
          />{" "}
          Lecture seule
        </label>
        <label>
          <input
            type="checkbox"
            checked={locked}
            onChange={(event) => setLocked(event.target.checked)}
          />{" "}
          Cible verrouillée
        </label>
      </header>
      <div className="canvas-wrap">
        <Editor
          document={document}
          registry={registry}
          onChange={setDocument}
          history={options.get("history") === "off" ? false : undefined}
          access={{
            readOnly,
            lockedElementIds: locked ? [document.nodes[1]!.id] : [],
          }}
        />
      </div>
    </div>
  );
}
