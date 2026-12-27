import { InspectorScenario } from "./inspector-scenario";
import { PerformanceScenario } from "./performance-scenario";
import { AtelierScenario } from "./atelier-scenario";
import { NotationScenario } from "./notation-scenario";
import { GrafcetScenario } from "./grafcet-scenario";
import { RelationScenario } from "./relation-scenario";
import { CompositionScenario } from "./composition-scenario";
import { ViewportScenario } from "./viewport-scenario";
import { DecorationsScenario } from "./decorations-scenario";
import { MenuScenario } from "./menu-scenario";
import { CollaborationScenario } from "./collaboration-scenario";
import { EditingScenario } from "./editing-scenario";
import { AccessGeometryScenario } from "./access-geometry-scenario";
import { umlScenarioDocument } from "./uml-scenario";
import { useEffect, useRef, useState, type ChangeEvent } from "react";
import {
  addNode,
  addPartition,
  connectElements,
  renameNode,
  resizeContainer,
  resizePartition,
  createRegistryFromLibraries,
  createDocument,
  exportDocument,
  importDocument,
  type DiagramDocument,
  type ModelingDiagnostic,
} from "@scalengi/modeling-core";
import {
  DiagramWorkbench,
  exportDiagramSvg,
  exportDiagramPng,
} from "@scalengi/modeling-react";
import { bundledLibraries } from "@scalengi/modeling-libraries";
import { bpmnAutoLayout } from "@scalengi/modeling-layout";
const basicShapes = createRegistryFromLibraries(bundledLibraries);

const isMarkerScenario =
  new URLSearchParams(location.search).get("scenario") === "bpmn-markers";
const isLaneScenario =
  new URLSearchParams(location.search).get("scenario") === "bpmn-lanes";
const isArchimateScenario =
  new URLSearchParams(location.search).get("scenario") === "archimate-visuals";
const isBoundaryScenario =
  new URLSearchParams(location.search).get("scenario") === "bpmn-boundary";
const isSubProcessScenario =
  new URLSearchParams(location.search).get("scenario") === "bpmn-subprocess";
const isVerticalScenario =
  new URLSearchParams(location.search).get("scenario") === "bpmn-vertical";
const isUmlScenario =
  new URLSearchParams(location.search).get("scenario") === "uml-class";
// Preserve local studio documents created before the product rename.
const STORAGE_KEY = "scalengi-diagram.studio.document.v3";

function starterDocument(): DiagramDocument {
  let document = addNode(
    createDocument("Architecture de départ"),
    basicShapes,
    "core:activity",
    { x: 50, y: 130 },
    "Une idée",
  );
  document = addNode(
    document,
    basicShapes,
    "core:decision",
    { x: 370, y: 110 },
    "Une décision",
  );
  return document;
}

function loadDocument(): DiagramDocument {
  if (isUmlScenario) return umlScenarioDocument();
  if (isArchimateScenario) {
    let doc = createDocument("ArchiMate 4 — objets et icônes");
    for (const [shapeId, label, x, y] of [
      ["archimate:business-actor", "Équipe", 30, 25],
      ["archimate:business-process", "Traiter la demande", 265, 25],
      ["archimate:business-object", "Commande", 500, 25],
      ["archimate:application-component", "Portail", 30, 160],
      ["archimate:application-service", "API", 265, 160],
      ["archimate:data-object", "Données client", 500, 160],
      ["archimate:node", "Serveur", 30, 295],
      ["archimate:goal", "Qualité", 265, 295],
      ["archimate:work-package", "Déploiement", 500, 295],
    ] as const) {
      doc = addNode(doc, basicShapes, shapeId, { x, y }, label);
    }
    return doc;
  }
  if (isLaneScenario) {
    let doc = addNode(
      createDocument("Gestion des lanes — scénario de développement"),
      basicShapes,
      "bpmn:pool",
      { x: 0, y: 0 },
      "Commande",
    );
    const poolId = doc.nodes[0]!.id;
    doc = addPartition(doc, basicShapes, poolId);
    doc = renameNode(doc, doc.nodes.at(-1)!.id, "Commercial");
    doc = addNode(
      doc,
      basicShapes,
      "bpmn:user-task",
      { x: 156, y: 60 },
      "Préparer",
    );
    const prepare = doc.nodes.at(-1)!.id;
    doc = addPartition(doc, basicShapes, poolId);
    doc = renameNode(doc, doc.nodes.at(-1)!.id, "Logistique");
    doc = addNode(
      doc,
      basicShapes,
      "bpmn:service-task",
      { x: 156, y: 360 },
      "Expédier",
    );
    // A flow crossing the lane divider, to check stacking and dividers.
    return connectElements(doc, {
      sourceNodeId: prepare,
      targetNodeId: doc.nodes.at(-1)!.id,
    });
  }
  if (isSubProcessScenario) {
    // An expanded sub-process holding its own flow, inside a lane.
    let doc = addNode(
      createDocument("Sous-processus déplié — scénario de développement"),
      basicShapes,
      "bpmn:pool",
      { x: 0, y: 0 },
      "Commande",
    );
    const poolId = doc.nodes[0]!.id;
    doc = resizeContainer(doc, basicShapes, poolId, {
      width: 1040,
      height: 360,
    });
    doc = addPartition(doc, basicShapes, poolId);
    doc = renameNode(doc, doc.nodes.at(-1)!.id, "Logistique");
    doc = addNode(doc, basicShapes, "bpmn:start-event", { x: 170, y: 162 });
    const start = doc.nodes.at(-1)!.id;
    doc = addNode(
      doc,
      basicShapes,
      "bpmn:expanded-sub-process",
      { x: 270, y: 80 },
      "Préparer la livraison",
    );
    const sub = doc.nodes.at(-1)!.id;
    doc = resizeContainer(doc, basicShapes, sub, { width: 520, height: 200 });
    for (const [shapeId, label, x, y] of [
      ["bpmn:start-event", "", 300, 162],
      ["bpmn:task", "Emballer", 380, 140],
      ["bpmn:task", "Étiqueter", 560, 140],
      ["bpmn:end-event", "", 730, 162],
      ["bpmn:end-event", "", 900, 162],
    ] as const)
      doc = addNode(doc, basicShapes, shapeId, { x, y }, label);
    const [inStart, pack, label, inEnd, end] = doc.nodes
      .slice(-5)
      .map((n) => n.id);
    for (const [from, to] of [
      [start, sub],
      [inStart, pack],
      [pack, label],
      [label, inEnd],
      [sub, end],
    ] as const)
      doc = connectElements(doc, { sourceNodeId: from!, targetNodeId: to! });
    return doc;
  }
  if (isVerticalScenario) {
    // A vertical pool (BPMN isHorizontal="false"): lanes side by side.
    let doc = addNode(
      createDocument("Pool verticale — scénario de développement"),
      basicShapes,
      "bpmn:pool",
      { x: 0, y: 0 },
      "Commande",
    );
    const poolId = doc.nodes[0]!.id;
    doc.nodes[0]!.properties = { "bpmn:isHorizontal": false };
    doc = resizeContainer(doc, basicShapes, poolId, {
      width: 300,
      height: 560,
    });
    doc = addPartition(doc, basicShapes, poolId);
    doc = renameNode(doc, doc.nodes.at(-1)!.id, "Commercial");
    doc = addPartition(doc, basicShapes, poolId);
    doc = renameNode(doc, doc.nodes.at(-1)!.id, "Logistique");
    // Side by side, a lane is resized across the pool: its width.
    doc = resizePartition(doc, basicShapes, doc.nodes.at(-1)!.id, 260);
    const [sales, logistics] = doc.nodes.slice(-2);
    doc = addNode(doc, basicShapes, "bpmn:start-event", {
      x: sales!.position.x + 102,
      y: 90,
    });
    const start = doc.nodes.at(-1)!.id;
    doc = addNode(
      doc,
      basicShapes,
      "bpmn:user-task",
      { x: sales!.position.x + 60, y: 190 },
      "Préparer",
    );
    const prepare = doc.nodes.at(-1)!.id;
    doc = addNode(
      doc,
      basicShapes,
      "bpmn:service-task",
      { x: logistics!.position.x + 60, y: 330 },
      "Expédier",
    );
    const ship = doc.nodes.at(-1)!.id;
    for (const [from, to] of [
      [start, prepare],
      [prepare, ship],
    ] as const)
      doc = connectElements(doc, { sourceNodeId: from!, targetNodeId: to! });
    return doc;
  }
  if (isBoundaryScenario) {
    // Attached events and a call activity; drop an intermediate event on an
    // activity outline to attach another one.
    let doc = createDocument("Événements attachés — scénario de développement");
    for (const [shapeId, label, x, y] of [
      ["bpmn:start-event", "", 60, 128],
      ["bpmn:call-activity", "Vérifier le crédit", 200, 120],
      ["bpmn:user-task", "Encaisser", 440, 120],
      ["bpmn:end-event", "", 680, 128],
      ["bpmn:end-event", "Refusé", 400, 300],
      ["bpmn:end-event", "Relancé", 640, 300],
    ] as const)
      doc = addNode(doc, basicShapes, shapeId, { x, y }, label);
    const [start, call, pay, end, refused, reminded] = doc.nodes.map(
      (n) => n.id,
    );
    doc.nodes[1]!.properties = { "bpmn:calledElement": "Process_Credit" };
    // Dropped with their centre on the bottom outlines (y = 120 + 72).
    doc = addNode(doc, basicShapes, "bpmn:catch-timer", { x: 262, y: 164 });
    const error = doc.nodes.at(-1)!;
    doc = {
      ...doc,
      nodes: doc.nodes.map((n) =>
        n.id === error.id ? { ...n, shapeId: "bpmn:boundary-error" } : n,
      ),
    };
    doc = addNode(
      doc,
      basicShapes,
      "bpmn:catch-timer",
      { x: 502, y: 164 },
      "48 h",
    );
    const timer = doc.nodes.at(-1)!;
    timer.properties = {
      "bpmn:cancelActivity": "false",
      "bpmn:timerKind": "timeDuration",
      "bpmn:expression": "PT48H",
    };
    for (const [from, to] of [
      [start, call],
      [call, pay],
      [pay, end],
      [error.id, refused],
      [timer.id, reminded],
    ] as const)
      doc = connectElements(doc, { sourceNodeId: from!, targetNodeId: to! });
    return doc;
  }
  if (isMarkerScenario) {
    let doc = createDocument("Marqueurs BPMN — scénario de développement");
    for (const [index, shapeId] of [
      "bpmn:user-task",
      "bpmn:service-task",
      "bpmn:script-task",
      "bpmn:start-message",
      "bpmn:catch-timer",
      "bpmn:end-signal",
      "bpmn:exclusive-gateway",
      "bpmn:parallel-gateway",
      "bpmn:event-based-gateway",
      "bpmn:end-message",
      "bpmn:end-error",
      "bpmn:end-escalation",
      "bpmn:end-compensation",
      "bpmn:throw-link",
      "bpmn:send-task",
    ].entries()) {
      doc = addNode(doc, basicShapes, shapeId, {
        x: 80 + (index % 3) * 240,
        y: 80 + Math.floor(index / 3) * 180,
      });
    }
    doc.nodes[0]!.properties = { "bpmn:loop": "parallel" };
    doc.nodes[1]!.properties = {
      "bpmn:loop": "standard",
      "bpmn:isForCompensation": true,
    };
    doc.nodes[2]!.properties = { "bpmn:loop": "sequential" };
    return doc;
  }
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved ? importDocument(saved, basicShapes) : starterDocument();
  } catch {
    return starterDocument();
  }
}

export function StudioApp() {
  if (new URLSearchParams(location.search).get("scenario") === "performance")
    return <PerformanceScenario />;
  if (new URLSearchParams(location.search).get("scenario") === "inspector")
    return <InspectorScenario />;
  if (new URLSearchParams(location.search).get("scenario") === "atelier")
    return <AtelierScenario />;
  if (new URLSearchParams(location.search).get("scenario") === "notations")
    return <NotationScenario />;
  if (new URLSearchParams(location.search).get("scenario") === "grafcet")
    return <GrafcetScenario />;
  if (new URLSearchParams(location.search).get("scenario") === "relations")
    return <RelationScenario />;
  if (new URLSearchParams(location.search).get("scenario") === "composition")
    return <CompositionScenario />;
  if (new URLSearchParams(location.search).get("scenario") === "decorations")
    return <DecorationsScenario />;
  if (new URLSearchParams(location.search).get("scenario") === "viewport")
    return <ViewportScenario />;
  if (new URLSearchParams(location.search).get("scenario") === "editing")
    return <EditingScenario />;
  if (new URLSearchParams(location.search).get("scenario") === "menus")
    return <MenuScenario />;
  if (
    new URLSearchParams(location.search).get("scenario") === "access-geometry"
  )
    return <AccessGeometryScenario />;
  return new URLSearchParams(location.search).get("scenario") ===
    "collaboration" ? (
    <CollaborationScenario />
  ) : (
    <StandardStudio />
  );
}
function StandardStudio() {
  const [document, setDocument] = useState(loadDocument);
  const canvasRef = useRef<HTMLDivElement>(null);
  const [format, setFormat] = useState("json");
  const [busy, setBusy] = useState(false);
  const [bpmnWarning, setBpmnWarning] = useState<{
    nodes: number;
    edges: number;
  } | null>(null);
  useEffect(() => setBpmnWarning(null), [document, format]);
  const hasBpmn = document.nodes.some((n) =>
    basicShapes.get(n.shapeId)?.semanticType?.startsWith("bpmn:"),
  );
  const hasArchimate = document.nodes.some((n) =>
    n.shapeId.startsWith("archimate:"),
  );
  const hasUml = document.nodes.some((n) => n.shapeId.startsWith("uml:"));
  const [message, setMessage] = useState(
    isMarkerScenario ||
      isLaneScenario ||
      isArchimateScenario ||
      isBoundaryScenario ||
      isSubProcessScenario ||
      isVerticalScenario ||
      isUmlScenario
      ? "Scénario de test · sans sauvegarde locale"
      : "Sauvegarde locale activée",
  );
  const importRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (
      isMarkerScenario ||
      isLaneScenario ||
      isArchimateScenario ||
      isBoundaryScenario ||
      isSubProcessScenario ||
      isVerticalScenario ||
      isUmlScenario
    )
      return;
    try {
      localStorage.setItem(STORAGE_KEY, exportDocument(document, basicShapes));
    } catch {
      setMessage("Sauvegarde locale impossible : exportez votre document.");
    }
  }, [document]);

  async function exportFile(allowMixed = false) {
    setBusy(true);
    let objectUrl: string | undefined;
    try {
      let url: string;
      let warnings: ModelingDiagnostic[] = [];
      if (format === "svg" || format === "png") {
        url = await (format === "svg" ? exportDiagramSvg : exportDiagramPng)(
          canvasRef.current!,
          document,
        );
      } else {
        let content: string;
        if (format === "diagram-xml") {
          const { diagramXmlCodec } =
            await import("@scalengi/modeling-diagram-xml");
          const result = await diagramXmlCodec.encode!(document, basicShapes);
          content = result.value;
          warnings = result.warnings;
        } else if (format === "bpmn") {
          const { bpmnCodec, prepareBpmnExport } =
            await import("@scalengi/modeling-bpmn");
          const projection = prepareBpmnExport(document, basicShapes);
          if (!projection.document.nodes.length)
            throw new Error("Aucun élément BPMN dans cette vue.");
          if (
            (projection.excludedNodeIds.length ||
              projection.excludedEdgeIds.length) &&
            !allowMixed
          ) {
            setBpmnWarning({
              nodes: projection.excludedNodeIds.length,
              edges: projection.excludedEdgeIds.length,
            });
            return;
          }
          const result = await bpmnCodec.encode!(
            projection.document,
            basicShapes,
          );
          setBpmnWarning(null);
          content = result.value;
          warnings = result.warnings;
        } else if (format === "archimate") {
          const { archimateCodec } =
            await import("@scalengi/modeling-archimate");
          const result = await archimateCodec.encode!(document, basicShapes);
          content = result.value;
          warnings = result.warnings;
        } else if (format === "xmi") {
          const { umlXmiCodec } = await import("@scalengi/modeling-uml");
          const result = await umlXmiCodec.encode!(document, basicShapes);
          content = result.value;
          warnings = result.warnings;
        } else content = exportDocument(document, basicShapes);
        objectUrl = URL.createObjectURL(
          new Blob([content], {
            type: ["bpmn", "archimate", "diagram-xml", "xmi"].includes(format)
              ? "application/xml"
              : "application/json",
          }),
        );
        url = objectUrl;
      }
      const link = window.document.createElement("a");
      link.href = url;
      link.download = `${document.title.trim().replace(/[^a-z0-9-_]+/gi, "-") || "diagramme"}.${format === "json" ? "scalengi.json" : format === "archimate" ? "archimate.xml" : format}`;
      link.click();
      setMessage(
        `Export ${format.toUpperCase()} téléchargé. ${warnings.map((w) => w.message).join(" ")}`,
      );
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Export impossible");
    } finally {
      if (objectUrl) {
        const url = objectUrl;
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
      setBusy(false);
    }
  }

  async function importFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      if (file.size > 5_000_000) throw new Error("Fichier trop grand");
      const source = await file.text();
      if (/<mxfile|<mxGraphModel/.test(source)) {
        const { diagramXmlCodec } =
          await import("@scalengi/modeling-diagram-xml");
        const result = await diagramXmlCodec.decode!(source, basicShapes);
        setDocument(result.value);
        setMessage(
          `XML importé. ${result.warnings.map((w) => w.message).join(" ")}`,
        );
      } else if (
        /http:\/\/www\.opengroup\.org\/xsd\/archimate\/3\.0\//.test(source)
      ) {
        const { archimateCodec } = await import("@scalengi/modeling-archimate");
        const result = await archimateCodec.decode!(source, basicShapes);
        setDocument(result.value);
        setMessage(
          `ArchiMate importé. ${result.warnings.map((w) => w.message).join(" ")}`,
        );
      } else if (
        /\.(xmi|uml)$/i.test(file.name) ||
        /<(?:[\w-]+:)?XMI\b|xmlns:uml="[^"]*(?:omg\.org\/spec\/UML|eclipse\.org\/uml2)/.test(
          source,
        )
      ) {
        const { umlXmiCodec } = await import("@scalengi/modeling-uml");
        const result = await umlXmiCodec.decode!(source, basicShapes);
        setDocument(result.value);
        setMessage(
          `UML XMI importé. ${result.warnings.map((w) => w.message).join(" ")}`,
        );
      } else if (/\.(bpmn|xml)$/i.test(file.name)) {
        const { bpmnCodec } = await import("@scalengi/modeling-bpmn");
        const result = await bpmnCodec.decode!(source, basicShapes);
        setDocument(result.value);
        setMessage(
          `BPMN importé. ${result.warnings.map((w) => w.message).join(" ")}`,
        );
      } else {
        setDocument(importDocument(source, basicShapes));
        setMessage("Document JSON importé.");
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Import impossible");
    } finally {
      event.target.value = "";
    }
  }

  return (
    <div className="studio-shell">
      <header className="studio-header">
        <div className="brand">
          <div className="brand-mark">S</div>
          <div>
            <strong>
              Scalengi <em>Diagram</em>
            </strong>
            <small>Banc de développement · Package intégrable</small>
          </div>
        </div>
        <div className="header-actions">
          <span className="local-badge">
            <span />{" "}
            {isMarkerScenario ||
            isLaneScenario ||
            isArchimateScenario ||
            isBoundaryScenario ||
            isSubProcessScenario ||
            isVerticalScenario ||
            isUmlScenario
              ? "Scénario de test"
              : "Enregistré dans ce navigateur"}
          </span>
          <input
            ref={importRef}
            type="file"
            accept=".json,.bpmn,.xml,.xmi,.uml,application/json,application/xml"
            hidden
            onChange={importFile}
          />
          <button
            className="header-button"
            onClick={() => importRef.current?.click()}
          >
            Importer
          </button>
          <select
            className="header-button"
            aria-label="Format d’export"
            value={format}
            onChange={(e) => setFormat(e.target.value)}
          >
            <option value="json">JSON natif</option>
            <option value="bpmn" disabled={!hasBpmn}>
              BPMN 2.0
            </option>
            <option value="archimate" disabled={!hasArchimate}>
              ArchiMate Open Exchange 3.x (Archi)
            </option>
            <option value="xmi" disabled={!hasUml}>
              UML 2.5.1 XMI
            </option>
            <option value="diagram-xml">XML de diagramme simple</option>
            <option value="svg">SVG</option>
            <option value="png">PNG</option>
          </select>
          <button
            className="header-button primary"
            disabled={busy || (format === "bpmn" && !hasBpmn)}
            onClick={() => void exportFile()}
          >
            Exporter une copie
          </button>
        </div>
      </header>
      {bpmnWarning && (
        <div className="bpmn-export-warning" role="alert">
          <div>
            <strong>Exporter uniquement le contenu BPMN 2.0 ?</strong>
            <p>
              Seuls les éléments de la bibliothèque BPMN seront exportés. Les
              autres notes et dessins ne sont pas inclus : {bpmnWarning.nodes}{" "}
              élément(s) et {bpmnWarning.edges} lien(s) seront exclus. La vue et
              sa sauvegarde JSON restent inchangées.
            </p>
          </div>
          <button disabled={busy} onClick={() => void exportFile(true)}>
            Exporter uniquement le BPMN
          </button>
          <button onClick={() => setBpmnWarning(null)}>Annuler</button>
        </div>
      )}
      <main className="studio-main">
        <div className="canvas-toolbar">
          <div>
            <span className="crumb">Studio /</span>{" "}
            <input
              aria-label="Nom du document"
              value={document.title}
              maxLength={300}
              onChange={(event) =>
                setDocument({ ...document, title: event.target.value })
              }
            />
          </div>
          <div className="toolbar-counts">
            <span>{document.nodes.length} formes</span>
            <span>{document.edges.length} liens</span>
          </div>
        </div>
        <div ref={canvasRef} className="canvas-wrap">
          <DiagramWorkbench
            document={document}
            registry={basicShapes}
            onChange={setDocument}
            autoLayout={{ bpmn: bpmnAutoLayout }}
            alignmentGuides={
              new URLSearchParams(location.search).get("guides") !== "off"
            }
          />
        </div>
        <div className="canvas-bottom">
          <span>{message}</span>
          <span>Studio de test · Sauvegarde locale et copie JSON</span>
        </div>
      </main>
    </div>
  );
}
