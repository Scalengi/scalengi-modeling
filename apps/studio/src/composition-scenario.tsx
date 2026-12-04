import { useEffect, useState } from "react";
import {
  createDocument,
  addNode,
  createRegistryFromLibraries,
  DiagramSession,
  applyTransaction,
} from "@scalengi/modeling-core";
import { bundledLibraries } from "@scalengi/modeling-libraries";
import {
  CollaborativeDiagramProvider,
  DiagramCanvas,
  DiagramInspector,
  useDiagramEditor,
  ShapeGlyph,
} from "@scalengi/modeling-react";
const registry = createRegistryFromLibraries(bundledLibraries);
function HostMenu() {
  const editor = useDiagramEditor();
  return (
    <aside
      aria-label="Menu personnalisé"
      style={{
        width: 220,
        flexShrink: 0,
        padding: 12,
        background: "white",
        borderRight: "1px solid #ddd",
      }}
    >
      <h2>Mon application</h2>
      <button onClick={() => editor.setMode("select")}>Sélection</button>
      <button onClick={() => editor.setMode("pan")}>Déplacement</button>
      <button onClick={editor.fitView}>Cadrer</button>
      <button
        onClick={() =>
          editor.rename(editor.selectedElementIds[0]!, "Nom personnalisé")
        }
      >
        Renommer la sélection
      </button>
      <button onClick={editor.removeSelection}>Supprimer la sélection</button>
      {(
        [
          "organization:unit",
          "capabilities:capability",
          "sipoc:input",
          "c4:system",
        ] as const
      ).map((id) => (
        <button
          key={id}
          draggable={!editor.readOnly}
          onDragStart={(event) => editor.startShapeDrag(event, id)}
          aria-label={`Créer ${registry.get(id)!.title}`}
          onClick={() => editor.addShape(id)}
        >
          <ShapeGlyph shape={registry.get(id)!} />
          {registry.get(id)!.title}
        </button>
      ))}
      <output aria-label="Sélection locale">
        {editor.selectedElementIds.length}
      </output>
      <output aria-label="Mode actif">{editor.mode}</output>
    </aside>
  );
}
/** A complete consumer with no renderer import or renderer-owned menu. */
export function CompositionScenario() {
  const [session] = useState(
    () =>
      new DiagramSession(
        {
          revision: 0,
          document: addNode(
            createDocument("Composition publique"),
            registry,
            "core:activity",
            { x: 100, y: 100 },
            "Activité initiale",
          ),
        },
        registry,
      ),
  );
  const [readOnly, setReadOnly] = useState(false);
  useEffect(
    () =>
      session.subscribe(() => {
        const state = session.getSnapshot();
        const tx = state.pending[0];
        if (tx) {
          const result = applyTransaction(
            session.checkpoint().confirmed,
            tx,
            registry,
          );
          queueMicrotask(() =>
            session.receive({ revision: result.revision, transaction: tx }),
          );
        }
      }),
    [session],
  );
  return (
    <div style={{ height: "100dvh", display: "flex", flexDirection: "column" }}>
      <button onClick={() => setReadOnly((value) => !value)}>
        {readOnly ? "Autoriser l’édition" : "Passer en lecture seule"}
      </button>
      <div style={{ flex: 1, minHeight: 0 }}>
        <CollaborativeDiagramProvider
          session={session}
          registry={registry}
          controls={false}
          minimap={false}
          background={false}
          quickAdd={false}
          access={{ readOnly }}
        >
          <HostMenu />
          <DiagramCanvas />
          <DiagramInspector />
        </CollaborativeDiagramProvider>
      </div>
    </div>
  );
}
