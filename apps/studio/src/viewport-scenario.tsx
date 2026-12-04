import { useState } from "react";
import { DiagramEditor } from "@scalengi/modeling-react";
import type { DiagramViewportRequest } from "@scalengi/modeling-react";
import {
  addNode,
  createDocument,
  createRegistryFromLibraries,
} from "@scalengi/modeling-core";
import { bundledLibraries } from "@scalengi/modeling-libraries";
const registry = createRegistryFromLibraries(bundledLibraries);
const document = addNode(
  addNode(
    createDocument("Présentation"),
    registry,
    "core:activity",
    { x: 0, y: 100 },
    "Premier",
  ),
  registry,
  "core:activity",
  { x: 1900, y: 100 },
  "Deuxième",
);
/** Camera contract fixture: read-only document, no network or mutation. */
export function ViewportScenario() {
  const [request, setRequest] = useState<DiagramViewportRequest>();
  const [settled, setSettled] = useState("");
  const [started, setStarted] = useState("");
  return (
    <div className="studio-shell">
      <header className="studio-header">
        <button
          onClick={() =>
            setRequest({
              key: Date.now(),
              nodeId: document.nodes[1]!.id,
              duration: 0,
            })
          }
        >
          Cadrer la cible
        </button>
        <button onClick={() => setRequest({ key: Date.now(), duration: 0 })}>
          Vue d’ensemble
        </button>
        <button
          onClick={() =>
            setRequest({ key: Date.now(), nodeId: "absent", duration: 0 })
          }
        >
          Cible absente
        </button>
        <button
          onClick={() => {
            setSettled("");
            setRequest({
              key: Date.now(),
              nodeId: document.nodes[1]!.id,
              effect: "dive",
              duration: 200,
              onComplete: () => setSettled("dive"),
            });
          }}
        >
          Plonger
        </button>
        <button
          onClick={() => {
            setSettled("");
            setRequest({
              key: Date.now(),
              nodeId: document.nodes[0]!.id,
              effect: "arrive",
              duration: 200,
              onStart: () => setStarted("arrive"),
              onComplete: () => setSettled("arrive"),
            });
          }}
        >
          Arriver
        </button>
        <button
          onClick={() => {
            setSettled("");
            setRequest({
              key: Date.now(),
              effect: "rise",
              duration: 200,
              onComplete: () => setSettled("rise"),
            });
          }}
        >
          Remonter
        </button>
        <button
          onClick={() => {
            setSettled("");
            setRequest({
              key: Date.now(),
              nodeId: document.nodes[1]!.id,
              effect: "emerge",
              duration: 200,
              onStart: () => setStarted("emerge"),
              onComplete: () => setSettled("emerge"),
            });
          }}
        >
          Ressortir
        </button>
        <output aria-label="Caméra">{settled}</output>
        <output aria-label="Départ">{started}</output>
      </header>
      <div className="canvas-wrap" style={{ position: "relative" }}>
        <DiagramEditor
          document={document}
          registry={registry}
          mode="pan"
          access={{ readOnly: true }}
          onChange={() => {
            throw new Error("Viewport navigation must never mutate");
          }}
          {...(request ? { viewportRequest: request } : {})}
        />
      </div>
    </div>
  );
}
