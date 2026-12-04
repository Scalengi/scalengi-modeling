import { useRef, useState } from "react";
import { DiagramWorkbench, exportDiagramSvg } from "@scalengi/modeling-react";
import type {
  ElementDecoration,
  ElementDecorationSource,
} from "@scalengi/modeling-react";
import {
  addNode,
  createDocument,
  createRegistryFromLibraries,
} from "@scalengi/modeling-core";
import { bundledLibraries } from "@scalengi/modeling-libraries";
const registry = createRegistryFromLibraries(bundledLibraries);
const placements = [
  "top-left",
  "top-right",
  "bottom-left",
  "bottom-right",
] as const;
const empty: readonly ElementDecoration[] = Object.freeze([]);
export function DecorationsScenario() {
  const [initial] = useState(() => {
    let doc = createDocument("Décorations génériques");
    const count = Math.min(
      1000,
      Math.max(
        2,
        Number(new URLSearchParams(location.search).get("count")) || 2,
      ),
    );
    for (let i = 0; i < count; i++)
      doc = addNode(
        doc,
        registry,
        "core:activity",
        { x: (i % 40) * 220, y: Math.floor(i / 40) * 120 },
        `Objet ${i}`,
      );
    return doc;
  });
  const [doc, setDoc] = useState(initial),
    [commits, setCommits] = useState(0),
    [clicks, setClicks] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const [exported, setExported] = useState("");
  const [source] = useState(() => {
    const listeners = new Map<string, Set<() => void>>(),
      values = new Map<string, readonly ElementDecoration[]>(),
      renders = new Map<string, number>();
    function Probe({ id, label }: { id: string; label: string }) {
      const count = (renders.get(id) ?? 0) + 1;
      renders.set(id, count);
      return (
        <button
          data-renders={count}
          aria-label={label}
          style={{
            color: "#2563eb",
            background: "white",
            border: "1px solid #2563eb",
            borderRadius: 5,
            padding: 0,
            width: 24,
            height: 24,
          }}
          onClick={() => setClicks((n) => n + 1)}
        >
          ●
        </button>
      );
    }
    for (const node of initial.nodes)
      values.set(
        node.id,
        placements.map((placement) => ({
          id: placement,
          placement,
          content: (
            <Probe
              id={`${node.id}:${placement}`}
              label={`${node.label} ${placement}`}
            />
          ),
        })),
      );
    const api: ElementDecorationSource & {
      update: () => void;
      overflow: () => void;
    } = {
      getSnapshot: (ref) => values.get(ref.elementId) ?? empty,
      subscribe: (ref, fn) => {
        const group = listeners.get(ref.elementId) ?? new Set();
        group.add(fn);
        listeners.set(ref.elementId, group);
        return () => {
          group.delete(fn);
          if (!group.size) listeners.delete(ref.elementId);
        };
      },
      update: () => {
        const node = initial.nodes[0]!;
        values.set(node.id, [
          {
            id: "updated",
            placement: "top-left",
            content: <Probe id="updated" label="Mis à jour" />,
          },
        ]);
        for (const fn of listeners.get(node.id) ?? []) fn();
      },
      overflow: () => {
        const node = initial.nodes[0]!;
        values.set(
          node.id,
          Array.from({ length: 12 }, (_, i) => ({
            id: String(i),
            placement: "top-left",
            content: <span>{i}</span>,
          })),
        );
        for (const fn of listeners.get(node.id) ?? []) fn();
      },
    };
    return api;
  });
  return (
    <div className="studio-shell">
      <header className="studio-header">
        <button onClick={source.update}>Actualiser un objet</button>
        <button onClick={source.overflow}>Beaucoup de badges</button>
        <button
          onClick={() => {
            if (root.current)
              void exportDiagramSvg(root.current, doc).then(setExported);
          }}
        >
          Exporter le scénario SVG
        </button>
        <textarea
          aria-label="Export SVG du scénario"
          hidden
          readOnly
          value={exported}
        />
        <output aria-label="Compteurs">
          {commits} commits, {clicks} clics
        </output>
      </header>
      <div className="canvas-wrap" ref={root}>
        <DiagramWorkbench
          document={doc}
          registry={registry}
          decorations={source}
          onChange={(next) => {
            setDoc(next);
            setCommits((n) => n + 1);
          }}
        />
      </div>
    </div>
  );
}
