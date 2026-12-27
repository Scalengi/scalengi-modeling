import { useRef, useState } from "react";
import {
  addNode,
  applyTransaction,
  connectNodes,
  createDocument,
  createRegistryFromLibraries,
  type DiagramDocument,
  type DiagramTransaction,
} from "@scalengi/modeling-core";
import { bundledLibraries } from "@scalengi/modeling-libraries";
import { DiagramWorkbench, exportDiagramSvg } from "@scalengi/modeling-react";

const registry = createRegistryFromLibraries(bundledLibraries);
const LONG = "Un texte bien trop long pour tenir dans sa forme ".repeat(6);

function fixture(content: string | null): DiagramDocument {
  let document = createDocument("Gestes d’édition");
  if (content === "empty") return document;
  if (content === "many") {
    for (let i = 0; i < 600; i++)
      document = addNode(
        document,
        registry,
        "core:activity",
        { x: (i % 30) * 220, y: Math.floor(i / 30) * 120 },
        `Étape ${i}`,
      );
    for (let i = 1; i < 600; i++)
      document = connectNodes(
        document,
        document.nodes[i - 1]!.id,
        document.nodes[i]!.id,
      );
    return document;
  }
  // Far from the origin; "near" leaves a narrow gap between the shapes, and a
  // distant third one opens the diagram at a low zoom.
  const near = content === "near";
  const { width } = registry.get("core:activity")!.defaultSize;
  const shapes: [string, number, number, string][] = near
    ? [
        ["core:activity", 2000, 1500, "Un"],
        ["core:activity", 2000 + width + 10, 1500, "Deux"],
        ["core:activity", 6400, 3300, "Loin"],
      ]
    : [
        ["core:activity", 2000, 1500, content === "long" ? LONG : "Un"],
        ["core:activity", 2320, 1500, "Deux"],
        ["core:activity", 2640, 1500, "Trois"],
      ];
  for (const [shape, x, y, label] of shapes)
    document = addNode(document, registry, shape, { x, y }, label);
  if (near) return document;
  const [a, b, c] = document.nodes.map((node) => node.id);
  document = connectNodes(connectNodes(document, a!, b!), b!, c!);
  if (content !== "outside") return document;
  // A bend point above the shapes, and a text slid to the left of them.
  document.edges[0]!.waypoints = [{ x: 2230, y: 1200 }];
  document = addNode(
    document,
    registry,
    "bpmn:end-event",
    { x: 2000, y: 1700 },
    "À gauche",
  );
  document.nodes.at(-1)!.labelOffset = { x: -300, y: 0 };
  return document;
}

/**
 * Host that keeps its own current document and applies each transaction to it,
 * as a collaborative host does: two changes computed from the same render are
 * two transactions, and the second must still make sense after the first.
 */
export function EditingScenario() {
  const [document, setDocument] = useState(() =>
    fixture(new URLSearchParams(location.search).get("content")),
  );
  const current = useRef(document);
  const [changes, setChanges] = useState(0);
  const [refused, setRefused] = useState(0);
  const [size, setSize] = useState("");
  const root = useRef<HTMLDivElement>(null);
  function receive(_next: DiagramDocument, transaction: DiagramTransaction) {
    try {
      current.current = applyTransaction(
        { revision: 0, document: current.current },
        transaction,
        registry,
      ).document;
    } catch {
      setRefused((n) => n + 1);
      return false;
    }
    setDocument(current.current);
    setChanges((n) => n + 1);
    return true;
  }
  return (
    <div className="studio-shell" ref={root}>
      <header className="studio-header">
        <strong>Gestes d’édition</strong>
        <p>Texte de la page autour de l’éditeur</p>
        <button
          onClick={async () => {
            const url = await exportDiagramSvg(root.current!, document);
            const svg = decodeURIComponent(url.slice(url.indexOf(",") + 1));
            root.current!.dataset.image = url;
            setSize(
              /width="([\d.]+)" height="([\d.]+)"/
                .exec(svg)!
                .slice(1)
                .join("x"),
            );
          }}
        >
          Mesurer l’image
        </button>
        <output aria-label="Image">{size}</output>
        <output aria-label="Changements">{changes}</output>
        <output aria-label="Refus">{refused}</output>
        <output aria-label="Liens">{document.edges.length}</output>
      </header>
      <div className="canvas-wrap">
        <DiagramWorkbench
          document={document}
          registry={registry}
          onChange={receive}
        />
      </div>
    </div>
  );
}
