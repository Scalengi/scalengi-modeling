import { useMemo, useRef, useState } from "react";
import {
  createRegistryFromLibraries,
  semanticIssues,
  type DiagramDocument,
  type DiagramEdge,
  type DiagramNode,
  type Point,
  type PropertyValue,
} from "@scalengi/modeling-core";
import {
  bundledLibraries,
  grafcetDiagnostics,
} from "@scalengi/modeling-libraries";
import { DiagramWorkbench, exportDiagramSvg } from "@scalengi/modeling-react";

const registry = createRegistryFromLibraries(bundledLibraries);

/**
 * Realistic GRAFCET (IEC 60848) for the test bench: an automatic drilling
 * station, its safety grafcet forcing the production grafcet, and the
 * expansion of the reject macro-step.
 */
export function grafcetFixture(): DiagramDocument {
  const nodes: DiagramNode[] = [];
  const edges: DiagramEdge[] = [];
  const add = (
    id: string,
    type: string,
    label: string,
    position: Point,
    properties: Record<string, PropertyValue> = {},
    extra: Partial<DiagramNode> = {},
  ) => {
    const shape = registry.get(`grafcet:${type}`)!;
    nodes.push({
      id,
      shapeId: shape.id,
      label,
      position,
      size: { ...shape.defaultSize },
      properties,
      ...extra,
    });
  };
  const node = (id: string) => nodes.find((n) => n.id === id)!;
  /** Vertical link, both ends on the column of the narrower element. */
  const down = (from: string, to: string) => {
    const a = node(from),
      b = node(to);
    const narrow = a.size.width <= b.size.width ? a : b;
    const x = narrow.position.x + narrow.size.width / 2;
    edges.push({
      id: `${from}-${to}`,
      sourceNodeId: from,
      targetNodeId: to,
      sourceAnchor: { x: (x - a.position.x) / a.size.width, y: 1 },
      targetAnchor: { x: (x - b.position.x) / b.size.width, y: 0 },
      kind: "default",
      label: "",
      properties: {},
    });
  };
  /** Action box on the right of its step. */
  const act = (step: string, id: string) =>
    edges.push({
      id: `${step}-${id}`,
      sourceNodeId: step,
      targetNodeId: id,
      sourceAnchor: { x: 1, y: 0.5 },
      targetAnchor: { x: 0, y: 0.5 },
      kind: "default",
      label: "",
      properties: {},
    });
  /** Upward link (loop back): drawn on the left, with its arrow. */
  const back = (from: string, to: string, x: number) => {
    const a = node(from),
      b = node(to);
    const ax = a.position.x + a.size.width / 2,
      bx = b.position.x + b.size.width / 2;
    const below = a.position.y + a.size.height + 16,
      above = b.position.y - 16;
    edges.push({
      id: `${from}-${to}`,
      sourceNodeId: from,
      targetNodeId: to,
      sourceAnchor: { x: 0.5, y: 1 },
      targetAnchor: { x: 0.5, y: 0 },
      waypoints: [
        { x: ax, y: below },
        { x, y: below },
        { x, y: above },
        { x: bx, y: above },
      ],
      // GRAFCET links keep square corners.
      style: { routing: "straight" },
      kind: "default",
      label: "",
      properties: {},
    });
  };
  const n = (value: number) => ({ "grafcet:number": String(value) });

  // Production grafcet G1, main column centred on x = 270.
  add("g1", "partial-grafcet", "G1", { x: 20, y: 0 }, {});
  node("g1").size = { width: 600, height: 940 };
  const inG1 = { parentId: "g1" };
  add("x1", "initial-step", "1", { x: 246, y: 40 }, {}, inG1);
  add("a1", "action", "PRÊT", { x: 318, y: 40 }, {}, inG1);
  add("t1", "transition", "dcy · pp", { x: 250, y: 112 }, n(1), inG1);
  add("x2", "step", "2", { x: 246, y: 160 }, {}, inG1);
  add("a2", "action", "SERRER", { x: 318, y: 160 }, {}, inG1);
  add(
    "a2b",
    "activation-action",
    "Cpt := Cpt + 1",
    { x: 450, y: 160 },
    {},
    inG1,
  );
  add("t2", "transition", "s1", { x: 250, y: 232 }, n(2), inG1);
  add("and1", "and-junction", "", { x: 96, y: 272 }, {}, inG1);
  node("and1").size = { width: 348, height: 24 };
  add("x3", "step", "3", { x: 96, y: 312 }, {}, inG1);
  add(
    "a3",
    "conditional-action",
    "LUBRIFIER",
    { x: 168, y: 312 },
    { "grafcet:condition": "huile" },
    inG1,
  );
  add("x5", "step", "5", { x: 396, y: 312 }, {}, inG1);
  add("a5", "action", "ASPIRER", { x: 468, y: 312 }, {}, inG1);
  add("t3", "transition", "↑b", { x: 100, y: 384 }, n(3), inG1);
  add("x4", "step", "4", { x: 96, y: 432 }, {}, inG1);
  add("a4", "action", "MONTER", { x: 168, y: 432 }, {}, inG1);
  add("and2", "and-junction", "", { x: 96, y: 496 }, {}, inG1);
  node("and2").size = { width: 348, height: 24 };
  add("t4", "transition", "h · 2s/X5", { x: 250, y: 536 }, n(4), inG1);
  add("x6", "step", "6", { x: 246, y: 584 }, {}, inG1);
  add("a6", "action", "DESSERRER", { x: 318, y: 584 }, {}, inG1);
  add("or1", "or-junction", "", { x: 96, y: 646 }, {}, inG1);
  node("or1").size = { width: 348, height: 24 };
  add("t5", "transition", "¬s1 · ¬rebut", { x: 100, y: 684 }, n(5), inG1);
  add("t6", "transition", "¬s1 · rebut", { x: 400, y: 684 }, n(6), inG1);
  add("m7", "macro-step", "M7", { x: 396, y: 732 }, {}, inG1);
  add("t7", "transition", "1", { x: 400, y: 804 }, n(7), inG1);
  add("r1", "outgoing-reference", "1", { x: 408, y: 852 }, {}, inG1);
  for (const [a, b] of [
    ["x1", "t1"],
    ["t1", "x2"],
    ["x2", "t2"],
    ["t2", "and1"],
    ["and1", "x3"],
    ["and1", "x5"],
    ["x3", "t3"],
    ["t3", "x4"],
    ["x4", "and2"],
    ["x5", "and2"],
    ["and2", "t4"],
    ["t4", "x6"],
    ["x6", "or1"],
    ["or1", "t5"],
    ["or1", "t6"],
    ["t6", "m7"],
    ["m7", "t7"],
    ["t7", "r1"],
  ] as const)
    down(a, b);
  for (const [s, a] of [
    ["x1", "a1"],
    ["x2", "a2"],
    ["x2", "a2b"],
    ["x3", "a3"],
    ["x5", "a5"],
    ["x4", "a4"],
    ["x6", "a6"],
  ] as const)
    act(s, a);
  back("t5", "x1", 48);

  // Expansion of macro-step M7: entry E7, exit S7.
  add("m7x", "macro-expansion", "M7", { x: 660, y: 300 }, {});
  node("m7x").size = { width: 280, height: 250 };
  const inM7 = { parentId: "m7x" };
  add("e7", "entry-step", "E7", { x: 700, y: 330 }, {}, inM7);
  add("ae7", "action", "ÉJECTER", { x: 772, y: 330 }, {}, inM7);
  add("t8", "transition", "évacuée", { x: 704, y: 402 }, n(8), inM7);
  add("s7", "exit-step", "S7", { x: 700, y: 450 }, {}, inM7);
  down("e7", "t8");
  down("t8", "s7");
  act("e7", "ae7");

  // Safety grafcet: the emergency stop forces G1 into its initial situation.
  add("x20", "initial-step", "20", { x: 700, y: 620 });
  add("t9", "transition", "AU", { x: 704, y: 692 }, n(9));
  add("x21", "step", "21", { x: 700, y: 740 });
  add("f21", "forcing-order", "G1{INIT}", { x: 772, y: 740 });
  add("t10", "transition", "¬AU · réarm", { x: 704, y: 812 }, n(10));
  down("x20", "t9");
  down("t9", "x21");
  down("x21", "t10");
  act("x21", "f21");
  back("t10", "x20", 668);

  add("c1", "comment", "Poste de perçage automatique", { x: 660, y: 40 });
  node("c1").size = { width: 260, height: 48 };

  return {
    schemaVersion: 1,
    id: "grafcet-drilling-station",
    title: "GRAFCET · poste de perçage",
    nodes,
    edges,
  };
}

export function GrafcetScenario() {
  const [document, setDocument] = useState(grafcetFixture);
  const [exported, setExported] = useState("");
  const root = useRef<HTMLDivElement>(null);
  const blocking = useMemo(
    () => semanticIssues(document, registry),
    [document],
  );
  const advice = useMemo(
    () => grafcetDiagnostics(document, registry),
    [document],
  );
  return (
    <div
      ref={root}
      style={{ height: "100dvh", display: "flex", flexDirection: "column" }}
    >
      <nav
        style={{ display: "flex", gap: 12, padding: 8, flexWrap: "wrap" }}
        aria-label="Recette GRAFCET"
      >
        <strong>{document.title}</strong>
        <output data-testid="grafcet-rules">
          {blocking.length} règle(s) enfreinte(s)
        </output>
        <output
          data-testid="grafcet-advice"
          title={advice.map((a) => a.message).join("\n")}
        >
          {advice.length} conseil(s)
        </output>
        <button
          onClick={async () => {
            const svg = await exportDiagramSvg(root.current!, document);
            const payload = decodeURIComponent(svg.slice(svg.indexOf(",") + 1));
            setExported(
              payload.includes('data-shape-frame="initial-step"') &&
                payload.includes("G1{INIT}")
                ? "GRAFCET exporté"
                : "Erreur",
            );
          }}
        >
          Vérifier export
        </button>
        <output>{exported}</output>
      </nav>
      <div style={{ flex: 1, minHeight: 0 }}>
        <DiagramWorkbench
          document={document}
          registry={registry}
          onChange={setDocument}
          paletteLibraryIds={["grafcet"]}
        />
      </div>
    </div>
  );
}
