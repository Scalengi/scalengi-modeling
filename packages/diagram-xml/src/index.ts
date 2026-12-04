import { DOMParser } from "@xmldom/xmldom";
import {
  diagnostic,
  ModelingError,
  createDocument,
  validateDocument,
  assertXmlInput,
  type DiagramCodec,
  type ElementStyle,
  uniqueDiagnostics,
  type ModelingDiagnostic,
} from "@scalengi/modeling-core";
const esc = (v: string | number) =>
  String(v).replace(
    /[&<>"']/g,
    (c) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&apos;",
      })[c]!,
  );
const styleKeys = new Set([
  "rounded",
  "shape",
  "ellipse",
  "rhombus",
  "whiteSpace",
  "html",
  "fillColor",
  "strokeColor",
  "strokeWidth",
  "dashed",
  "opacity",
  "fontColor",
  "fontSize",
  "fontStyle",
  "align",
  "edgeStyle",
  "endArrow",
]);
export const diagramXmlCodec: DiagramCodec = {
  id: "diagram-xml",
  title: "XML de diagramme (formes simples)",
  extensions: ["xml"],
  mimeType: "application/xml",
  // Simple shapes only: notations and containers have their own formats.
  carries: (node, registry) => {
    const shape = registry.get(node.shapeId);
    return Boolean(
      shape &&
        !shape.semanticType &&
        shape.kind !== "custom" &&
        !shape.container,
    );
  },
  async decode(source, registry) {
    assertXmlInput(source);
    const errors: string[] = [];
    const xml = new DOMParser({
      onError: (_level, message) => {
        errors.push(message);
      },
    }).parseFromString(source, "application/xml");
    if (errors.length)
      throw new ModelingError(
        "diagram-xml.invalid-diagram",
        "XML de diagramme invalide",
      );
    const models = xml.getElementsByTagName("mxGraphModel");
    if (models.length !== 1)
      throw new ModelingError(
        "diagram-xml.import-supports-single-uncompressed",
        "Import XML : un seul diagramme XML non compressé est pris en charge.",
      );
    const graph = models.item(0)!;
    const doc = createDocument(
      xml.getElementsByTagName("diagram").item(0)?.getAttribute("name") ||
        "Diagramme importé",
    );
    const warnings: ModelingDiagnostic[] = [];
    const cells = Array.from(graph.getElementsByTagName("mxCell"));
    const idMap = new Map<string, string>();
    for (const cell of cells) {
      if (
        cell.getAttribute("vertex") !== "1" &&
        cell.getAttribute("edge") !== "1"
      )
        continue;
      const sourceId = cell.getAttribute("id");
      if (!sourceId || idMap.has(sourceId))
        throw new ModelingError(
          "diagram-xml.duplicate-or-missing-identifier",
          "Identifiant XML dupliqué ou absent",
        );
      idMap.set(sourceId, cell.getAttribute("sdId") || sourceId);
    }
    for (const cell of cells) {
      const vertex = cell.getAttribute("vertex") === "1";
      const edge = cell.getAttribute("edge") === "1";
      if (!vertex && !edge) continue;
      if (cell.parentNode?.nodeName !== "root")
        throw new ModelingError(
          "diagram-xml.enriched-objects-not-supported-yet",
          "Les objets XML enrichis ne sont pas encore pris en charge.",
        );
      const entries = (cell.getAttribute("style") || "")
        .split(";")
        .filter(Boolean)
        .map((pair) => {
          const i = pair.indexOf("=");
          return i === -1 ? [pair, "1"] : [pair.slice(0, i), pair.slice(i + 1)];
        });
      const style = Object.fromEntries(entries) as Record<string, string>;
      if (style.html === "1")
        throw new ModelingError(
          "diagram-xml.html-diagram-labels-require-dedicated-conversion",
          "Les libellés HTML du diagramme nécessitent une conversion dédiée.",
        );
      const unknown = Object.keys(style).filter((k) => !styleKeys.has(k));
      if (unknown.length)
        warnings.push(
          diagnostic(
            "diagram-xml.styles-not-retained",
            "Styles non repris : {unknown}",
            { unknown: unknown.join(", ") },
          ),
        );
      const converted: ElementStyle = {};
      for (const [from, to] of [
        ["fillColor", "fill"],
        ["strokeColor", "stroke"],
        ["fontColor", "textColor"],
      ] as const)
        if (style[from]) {
          if (/^#[0-9a-f]{6}$/i.test(style[from]!)) converted[to] = style[from];
          else
            warnings.push(
              diagnostic(
                "diagram-xml.special-color-not-retained",
                "Couleur spéciale non reprise : {value0}",
                { value0: style[from] },
              ),
            );
        }
      if (style.strokeWidth) converted.strokeWidth = Number(style.strokeWidth);
      if (style.fontSize) converted.fontSize = Number(style.fontSize);
      if (style.opacity) converted.opacity = Number(style.opacity) / 100;
      if (style.dashed) converted.dashed = style.dashed === "1";
      if (style.fontStyle) {
        converted.bold = Boolean(Number(style.fontStyle) & 1);
        converted.italic = Boolean(Number(style.fontStyle) & 2);
      }
      if (style.align && ["left", "center", "right"].includes(style.align))
        converted.textAlign = style.align as ElementStyle["textAlign"];
      const id = idMap.get(cell.getAttribute("id")!)!;
      const label = cell.getAttribute("value") || "";
      if (vertex) {
        const geometry = cell.getElementsByTagName("mxGeometry").item(0);
        if (!geometry || geometry.getAttribute("relative") === "1")
          throw new ModelingError(
            "diagram-xml.relative-geometry-not-supported",
            "Géométrie relative non prise en charge",
          );
        const parent = cell.getAttribute("parent");
        if (parent && idMap.has(parent))
          throw new ModelingError(
            "diagram-xml.groups-require-container-support",
            "Les groupes XML nécessitent le support des conteneurs.",
          );
        const kind =
          style.shape ??
          (style.ellipse ? "ellipse" : style.rhombus ? "rhombus" : "rectangle");
        const mapped: Record<string, string> = {
          rectangle: "core:activity",
          ellipse: "core:event",
          rhombus: "core:decision",
          note: "core:note",
        };
        const shapeId = cell.getAttribute("sdShape") || mapped[kind];
        if (!shapeId || !registry.has(shapeId))
          throw new ModelingError(
            "diagram-xml.unsupported-shape",
            "Forme XML non prise en charge : {kind}",
            { kind },
          );
        doc.nodes.push({
          id,
          shapeId,
          label,
          position: {
            x: Number(geometry.getAttribute("x") || 0),
            y: Number(geometry.getAttribute("y") || 0),
          },
          size: {
            width: Number(geometry.getAttribute("width")),
            height: Number(geometry.getAttribute("height")),
          },
          properties: {},
          style: converted,
        });
      } else {
        const sourceId = idMap.get(cell.getAttribute("source") || "");
        const targetId = idMap.get(cell.getAttribute("target") || "");
        if (!sourceId || !targetId)
          throw new ModelingError(
            "diagram-xml.link-without-endpoint",
            "Lien XML sans extrémité",
          );
        converted.routing =
          style.edgeStyle === "orthogonalEdgeStyle" ? "smoothstep" : "straight";
        doc.edges.push({
          id,
          sourceNodeId: sourceId,
          targetNodeId: targetId,
          kind: "default",
          label,
          properties: {},
          style: converted,
        });
        warnings.push(
          diagnostic(
            "diagram-xml.link-waypoints-and-markers-recalculated",
            "Points de passage et marqueurs des liens recalculés.",
          ),
        );
      }
    }
    validateDocument(doc, registry);
    return { value: doc, warnings: uniqueDiagnostics(warnings) };
  },
  async encode(document, registry) {
    validateDocument(document, registry);
    if (
      document.nodes.some(
        (n) => n.parentId || registry.get(n.shapeId)?.container,
      )
    )
      throw new ModelingError(
        "diagram-xml.containers-not-supported-by-this",
        "Les conteneurs ne sont pas pris en charge par cet export XML ; utilisez JSON ou BPMN.",
      );
    const ids = new Map(document.nodes.map((n, i) => [n.id, `n${i}`]));
    function styles(s: ElementStyle = {}) {
      return `html=0;whiteSpace=wrap;fillColor=${s.fill ?? "#ffffff"};strokeColor=${s.stroke ?? "#64748b"};strokeWidth=${s.strokeWidth ?? 2};dashed=${s.dashed ? 1 : 0};opacity=${(s.opacity ?? 1) * 100};fontColor=${s.textColor ?? "#334155"};fontSize=${s.fontSize ?? 12};fontStyle=${(s.bold ? 1 : 0) + (s.italic ? 2 : 0)};align=${s.textAlign ?? "center"};`;
    }
    const nodes = document.nodes.map((n) => {
      const shape = registry.get(n.shapeId)!;
      if (shape.semanticType || shape.kind === "custom")
        throw new ModelingError(
          "diagram-xml.export-only-covers-simple-shape",
          "Export XML : seuls les packs de formes simples sont couverts. Utiliser BPMN XML pour BPMN.",
        );
      const kind =
        shape.kind === "diamond"
          ? "rhombus"
          : shape.kind === "ellipse"
            ? "ellipse"
            : shape.kind === "note"
              ? "note"
              : "rectangle";
      return `<mxCell id="${ids.get(n.id)}" sdId="${esc(n.id)}" sdShape="${esc(n.shapeId)}" value="${esc(n.label)}" vertex="1" parent="1" style="${styles({ ...n.style, stroke: n.style?.stroke ?? shape.color })}shape=${kind};rounded=1;"><mxGeometry x="${n.position.x}" y="${n.position.y}" width="${n.size.width}" height="${n.size.height}" as="geometry"/></mxCell>`;
    });
    const edges = document.edges.map(
      (e, i) =>
        `<mxCell id="e${i}" sdId="${esc(e.id)}" value="${esc(e.label)}" edge="1" parent="1" source="${ids.get(e.sourceNodeId)}" target="${ids.get(e.targetNodeId)}" style="${styles(e.style)}edgeStyle=${e.style?.routing === "straight" ? "none" : "orthogonalEdgeStyle"};endArrow=classic;"><mxGeometry relative="1" as="geometry"/></mxCell>`,
    );
    return {
      value: `<mxfile><diagram name="${esc(document.title)}"><mxGraphModel><root><mxCell id="0"/><mxCell id="1" parent="0"/>${nodes.join("")}${edges.join("")}</root></mxGraphModel></diagram></mxfile>`,
      warnings: [
        diagnostic(
          "diagram-xml.simple-shape-export-business-properties",
          "Export XML de formes simples : propriétés métier, animations et tracés personnalisés non conservés.",
        ),
      ],
    };
  },
};
