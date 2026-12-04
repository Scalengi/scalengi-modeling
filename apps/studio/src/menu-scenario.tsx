import { useState } from "react";
import {
  addNode,
  createDocument,
  createRegistryFromLibraries,
} from "@scalengi/modeling-core";
import { bundledLibraries } from "@scalengi/modeling-libraries";
import { AnimatedMenu, DiagramWorkbench } from "@scalengi/modeling-react";

const registry = createRegistryFromLibraries(bundledLibraries);
/** Public integration contract fixture; no host routes, persistence or copied UI. */
export function MenuScenario() {
  const [document, setDocument] = useState(() =>
    addNode(
      createDocument("Inspector fixture"),
      registry,
      "core:activity",
      { x: 180, y: 120 },
      "Activity",
    ),
  );
  const [inspector, setInspector] = useState(false);
  return (
    <div style={{ height: "100dvh" }}>
      <AnimatedMenu
        aria-label="Navigation de recette"
        style={{ display: "flex", gap: 8, padding: 8 }}
      >
        <button data-menu-item="" onClick={() => setInspector(true)}>
          Fiche de recette
        </button>
        <button data-menu-item="" onClick={() => setInspector(false)}>
          Retour à la sélection
        </button>
        <button data-menu-item="" disabled>
          Interdit
        </button>
      </AnimatedMenu>
      <div style={{ height: "calc(100% - 50px)" }}>
        <DiagramWorkbench
          document={document}
          registry={registry}
          onChange={setDocument}
          inspector={
            inspector ? (
              <aside
                aria-label="Fiche de recette"
                style={{ width: 300, padding: 16 }}
              >
                <button onClick={() => setInspector(false)}>
                  Fermer la fiche
                </button>
              </aside>
            ) : null
          }
        />
      </div>
    </div>
  );
}
