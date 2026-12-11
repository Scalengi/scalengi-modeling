import BpmnXmlGraph, { type DiagramColors, type Element } from "./xml-model.js";
import {
  diagnostic,
  ModelingError,
  createDocument,
  nearestOutlinePoint,
  edgeEndAnchor,
  outlineFor,
  routeLink,
  MAX_WAYPOINTS,
  validateDocument,
  semanticIssues,
  projectForCodec,
  assertXmlInput,
  containerHeader,
  isVerticalContainer,
  transposeDocument,
  scalengiDesignTokens,
  containerFor,
  MAX_LABEL_OFFSET,
  estimateLinkLabelBox,
  linkLabelCenter,
  type DiagramCodec,
  type DiagramDocument,
  type DiagramNode,
  type DiagramEdge,
  type ShapeRegistry,
  type PropertyValue,
  uniqueDiagnostics,
  type ModelingDiagnostic,
  type CodecResult,
} from "@scalengi/modeling-core";
const flowTypes = new Set([
  "bpmn:StartEvent",
  "bpmn:EndEvent",
  "bpmn:Task",
  "bpmn:UserTask",
  "bpmn:ServiceTask",
  "bpmn:ExclusiveGateway",
  "bpmn:ParallelGateway",
  "bpmn:InclusiveGateway",
  "bpmn:ManualTask",
  "bpmn:ScriptTask",
  "bpmn:BusinessRuleTask",
  "bpmn:SendTask",
  "bpmn:ReceiveTask",
  "bpmn:ComplexGateway",
  "bpmn:EventBasedGateway",
  "bpmn:IntermediateCatchEvent",
  "bpmn:IntermediateThrowEvent",
  "bpmn:SubProcess",
  "bpmn:CallActivity",
  "bpmn:BoundaryEvent",
  "bpmn:DataObjectReference",
  "bpmn:DataStoreReference",
]);
// Same classification as `bpmn-rules.ts` in the libraries package; the codec
// depends on the core only, so the small table is repeated here on purpose.
const dataTypes = new Set([
  "bpmn:DataObjectReference",
  "bpmn:DataStoreReference",
]);
const artifactTypes = new Set(["bpmn:TextAnnotation", "bpmn:Group"]);
const isActivity = (type: string) =>
  type.endsWith("Task") ||
  type === "bpmn:SubProcess" ||
  type === "bpmn:CallActivity";
/** Same constraint as `bpmn-rules.ts`: `calledElement` is an unprefixed QName. */
const calledElementPattern = /^[A-Za-z_][\w.-]*$/;
const compensation = "bpmn:CompensateEventDefinition";
const poolType = "bpmn:Participant",
  laneType = "bpmn:Lane";
const elements = (el: Element, key: string): Element[] =>
  Array.isArray(el[key]) ? (el[key] as Element[]) : [];
const element = (el: Element, key: string): Element | undefined =>
  typeof el[key] === "object" && el[key] !== null
    ? (el[key] as Element)
    : undefined;
const documentation = (el: Element) =>
  elements(el, "documentation")
    .map((d) => String(d.text ?? ""))
    .join("\n");
/** Standard attributes read but without effect on the drawing, for the import report. */
const ignoredAttributes = new Set<string>();
function supported(el: Element, keys: string[]) {
  // Any flow element may name the group categories it falls under.
  const allowed = new Set([
    "id",
    "name",
    "documentation",
    "categoryValueRef",
    "extensionElements",
    ...keys,
  ]);
  for (const k of Object.keys(el))
    if (!k.startsWith("$") && !allowed.has(k)) ignoredAttributes.add(k);
}
function poolFor(
  doc: DiagramDocument,
  node: DiagramNode,
  registry: ShapeRegistry,
): DiagramNode | undefined {
  let current: DiagramNode | undefined = node;
  while (current) {
    if (registry.get(current.shapeId)?.semanticType === poolType)
      return current;
    current = doc.nodes.find((n) => n.id === current?.parentId);
  }
  return undefined;
}
const exportableTypes = new Set([
  ...flowTypes,
  ...artifactTypes,
  poolType,
  laneType,
]);
/** The caller must surface exclusions and obtain explicit intent before encoding this projection. */
export function prepareBpmnExport(
  document: DiagramDocument,
  registry: ShapeRegistry,
) {
  validateDocument(document, registry);
  return projectForCodec(document, registry, bpmnCodec);
}
function propertiesFrom(el: Element): Record<string, PropertyValue> {
  const props: Record<string, PropertyValue> = {};
  if (documentation(el)) props["bpmn:documentation"] = documentation(el);
  if (el.script !== undefined) props["bpmn:script"] = String(el.script);
  if (el.scriptFormat !== undefined)
    props["bpmn:scriptFormat"] = String(el.scriptFormat);
  for (const definition of elements(el, "eventDefinitions")) {
    supported(definition, [
      "timeDate",
      "timeDuration",
      "timeCycle",
      "condition",
      "messageRef",
      "signalRef",
      "errorRef",
      "escalationRef",
    ]);
    const timerKey = ["timeDate", "timeDuration", "timeCycle"].find(
      (k) => definition[k],
    );
    const expression = element(definition, timerKey ?? "condition");
    if (timerKey) props["bpmn:timerKind"] = timerKey;
    if (expression) {
      supported(expression, ["body", "language"]);
      props["bpmn:expression"] = String(expression.body ?? "");
    }
    if (definition.name) props["bpmn:linkName"] = definition.name;
  }
  if (el.isForCompensation !== undefined)
    props["bpmn:isForCompensation"] = Boolean(el.isForCompensation);
  if (el.gatewayDirection !== undefined)
    props["bpmn:gatewayDirection"] = String(el.gatewayDirection);
  if (el.implementation !== undefined)
    props["bpmn:implementation"] = String(el.implementation);
  if (el.cancelActivity === false) props["bpmn:cancelActivity"] = "false";
  if (el.triggeredByEvent === true) props["bpmn:triggeredByEvent"] = true;
  if (typeof el.calledElement === "string" && el.calledElement)
    props["bpmn:calledElement"] = el.calledElement;
  const loop = element(el, "loopCharacteristics");
  if (loop) {
    if (loop.$type === "bpmn:StandardLoopCharacteristics") {
      supported(loop, ["testBefore", "loopCondition"]);
      if (loop.testBefore === true) props["bpmn:testBefore"] = true;
      props["bpmn:loop"] = "standard";
      const condition = element(loop, "loopCondition");
      if (condition) {
        supported(condition, ["body"]);
        props["bpmn:loopExpression"] = String(condition.body ?? "");
      }
    } else if (loop.$type === "bpmn:MultiInstanceLoopCharacteristics") {
      supported(loop, ["isSequential", "loopCardinality"]);
      props["bpmn:loop"] = loop.isSequential ? "sequential" : "parallel";
      const count = element(loop, "loopCardinality");
      if (count) {
        supported(count, ["body"]);
        props["bpmn:loopExpression"] = String(count.body ?? "");
      }
    } else ignoredAttributes.add("loopCharacteristics");
  }
  return props;
}
/** Where a point sits on a shape, finely enough to redraw it to the pixel. */
function exactAnchor(node: DiagramNode, point: { x: number; y: number }) {
  const at = (v: number, from: number, size: number) =>
    Math.round(Math.min(1, Math.max(0, (v - from) / size)) * 1e6) / 1e6;
  return {
    x: at(point.x, node.position.x, node.size.width),
    y: at(point.y, node.position.y, node.size.height),
  };
}
/**
 * Other modelers let annotation text overflow its box; Scalengi clips it. An
 * imported annotation keeps its width and grows downwards until its text fits,
 * wrapped as the editor wraps it. Text width is estimated, never measured, so
 * the estimate leans wide.
 */
function fitAnnotations(doc: DiagramDocument, registry: ShapeRegistry) {
  // The editor's note padding: 10 px beside the bracket, 8 px on the right,
  // 6 px above and below; its text is regular weight, so narrower.
  const across = 18,
    down = 12;
  for (const node of doc.nodes) {
    if (registry.get(node.shapeId)?.semanticType !== "bpmn:TextAnnotation")
      continue;
    const text = node.label.trim();
    if (!text) continue;
    const lines = wrappedLines(text, node.size.width - across, 0.54);
    const needed = Math.ceil(lines * LINE_HEIGHT + down);
    if (needed > node.size.height) node.size = { ...node.size, height: needed };
  }
}
const LINE_HEIGHT =
  scalengiDesignTokens.fontSize * scalengiDesignTokens.lineHeight;
/** Lines a text takes once wrapped at `width` pixels, estimated as the editor wraps. */
function wrappedLines(text: string, width: number, charRatio = 0.6) {
  const charWidth = scalengiDesignTokens.fontSize * charRatio;
  const perLine = Math.max(1, Math.floor(width / charWidth));
  let lines = 0;
  for (const paragraph of text.split(/\r?\n/)) {
    let used = 0;
    lines++;
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      const length = word.length;
      if (used && used + 1 + length > perLine) {
        lines++;
        used = 0;
      }
      // A word longer than a line breaks anywhere, as the editor does.
      if (length > perLine) {
        lines += Math.ceil(length / perLine) - 1;
        used = length % perLine;
      } else used += (used ? 1 : 0) + length;
    }
  }
  return lines;
}
/** Room above the text drawn under a symbol, and the least width it takes. */
const CAPTION_PADDING = 7;
const CAPTION_MIN_WIDTH = 128;
/** Moves under this many pixels are the source editor's rounding, not a choice. */
const LABEL_TOLERANCE = 4;
const hasOuterCaption = (registry: ShapeRegistry, node: DiagramNode) => {
  const definition = registry.get(node.shapeId);
  return definition?.markerPosition === "center" && !definition.container;
};
/** Where the editor draws the text under a symbol, as BPMN label bounds. */
function captionBounds(node: DiagramNode) {
  const width = Math.max(node.size.width, CAPTION_MIN_WIDTH);
  const offset = node.labelOffset ?? { x: 0, y: 0 };
  const round = (v: number) => Math.round(v * 100) / 100;
  return {
    x: round(node.position.x + node.size.width / 2 - width / 2 + offset.x),
    y: round(node.position.y + node.size.height + CAPTION_PADDING + offset.y),
    width: round(width),
    height: round(wrappedLines(node.label, width) * LINE_HEIGHT),
  };
}
/** A link's route as the editor draws it. */
function edgeRoute(
  registry: ShapeRegistry,
  edge: DiagramEdge,
  source: DiagramNode,
  target: DiagramNode,
) {
  const end = (node: DiagramNode, side: "source" | "target") => ({
    shape: {
      bounds: { ...node.position, ...node.size },
      outline: outlineFor(registry.get(node.shapeId)?.kind),
    },
    anchor: edgeEndAnchor(edge, side),
  });
  return routeLink(
    end(source, "source"),
    end(target, "target"),
    edge.waypoints,
    edge.style?.routing,
  );
}
type LabelBounds = { x: number; y: number; width: number; height: number };
const labelBoundsOf = (di: Element | undefined): LabelBounds | undefined => {
  const bounds = (di?.label as Element | undefined)?.bounds as
    Record<string, unknown> | undefined;
  if (!bounds) return undefined;
  const box = {
    x: Number(bounds.x),
    y: Number(bounds.y),
    width: Number(bounds.width),
    height: Number(bounds.height),
  };
  return Object.values(box).every(Number.isFinite) ? box : undefined;
};
/** A text placed by hand in the file, as an offset the document accepts. */
const keptOffset = (x: number, y: number) =>
  (Math.abs(x) > LABEL_TOLERANCE || Math.abs(y) > LABEL_TOLERANCE) &&
  Math.abs(x) <= MAX_LABEL_OFFSET &&
  Math.abs(y) <= MAX_LABEL_OFFSET
    ? { x: Math.round(x), y: Math.round(y) }
    : undefined;
/**
 * Lanes list flow nodes only, and other modelers often write annotations at
 * collaboration level: data and annotations would stay behind when a lane or
 * a pool moves. Each one drawn entirely inside a lane or a pool is held by it,
 * the rule the editor applies on drop. Only a deeper container of the one the
 * file gave is taken, so the semantic owner never changes; groups, which span
 * lanes on purpose, stay where they are.
 */
function settleArtifacts(doc: DiagramDocument, registry: ShapeRegistry) {
  for (const node of doc.nodes) {
    const type = registry.get(node.shapeId)?.semanticType ?? "";
    if (!dataTypes.has(type) && type !== "bpmn:TextAnnotation") continue;
    const container = containerFor(doc, registry, node);
    if (!container || container.id === node.parentId) continue;
    // The new holder must sit inside the current one.
    let ancestor: DiagramNode | undefined = container;
    while (ancestor && ancestor.id !== node.parentId)
      ancestor = doc.nodes.find((n) => n.id === ancestor!.parentId);
    if (node.parentId && !ancestor) continue;
    node.parentId = container.id;
  }
}
/** Gap (px) under which two route points count as level. */
const ALIGN_TOLERANCE = 2;
/** Smallest shape side the document accepts. */
const MIN_SIZE = 24;
/** Room left between a lane header and the first shape drawn after it. */
const HEADER_MARGIN = 12;
/**
 * Other modelers draw narrower pool and lane headers than Scalengi does. The
 * pool grows to the left, and its lanes with it, until both headers fit
 * before the first shape: no shape or bend point moves. A vertical pool grows
 * upwards the same way: the rule runs on the transposed document.
 */
function fitHeaders(doc: DiagramDocument, registry: ShapeRegistry) {
  const vertical = (n: DiagramNode) => isVerticalContainer(doc, registry, n);
  fitBands(doc, registry, (n) => !vertical(n));
  if (!doc.nodes.some(vertical)) return;
  const flipped = transposeDocument(doc);
  fitBands(flipped, registry, (n) => vertical(n));
  const back = new Map(transposeDocument(flipped).nodes.map((n) => [n.id, n]));
  for (const node of doc.nodes) {
    node.position = back.get(node.id)!.position;
    node.size = back.get(node.id)!.size;
  }
}
function fitBands(
  doc: DiagramDocument,
  registry: ShapeRegistry,
  applies: (pool: DiagramNode) => boolean,
) {
  const children = new Map<string, DiagramNode[]>();
  for (const node of doc.nodes)
    if (node.parentId)
      children.set(node.parentId, [
        ...(children.get(node.parentId) ?? []),
        node,
      ]);
  const within = (id: string): DiagramNode[] =>
    (children.get(id) ?? []).flatMap((n) => [n, ...within(n.id)]);
  for (const pool of doc.nodes) {
    const definition = registry.get(pool.shapeId)?.container;
    if (
      registry.get(pool.shapeId)?.semanticType !== poolType ||
      !definition ||
      !applies(pool)
    )
      continue;
    const config = {
      ...definition,
      headerSize: containerHeader(doc, registry, pool).size,
    };
    const lanes = (children.get(pool.id) ?? []).filter(
      (n) => n.shapeId === config.partitionShapeId,
    );
    const laneHeader = lanes.length
      ? containerHeader(doc, registry, lanes[0]!).size
      : 0;
    const shapes = within(pool.id).filter((n) => !lanes.includes(n));
    const right = pool.position.x + pool.size.width;
    // Where the first band after the pool header must start.
    let start = lanes.length
      ? Math.min(...lanes.map((l) => l.position.x))
      : pool.position.x + config.headerSize;
    if (shapes.length)
      start = Math.min(
        start,
        Math.min(...shapes.map((n) => n.position.x)) -
          laneHeader -
          HEADER_MARGIN,
      );
    const left = Math.min(pool.position.x, start - config.headerSize);
    pool.position = { ...pool.position, x: left };
    pool.size = { ...pool.size, width: right - left };
    for (const lane of lanes) {
      lane.position = { ...lane.position, x: left + config.headerSize };
      lane.size = { ...lane.size, width: right - left - config.headerSize };
    }
  }
}
/**
 * The BPMN model of a document, as the encoder builds it before writing XML:
 * elements linked to each other, with their diagram information. `elements`
 * maps each node and link id to the BPMN element written for it.
 */
function buildModel(
  doc: DiagramDocument,
  registry: ShapeRegistry,
  tolerant = false,
) {
  validateDocument(doc, registry);
  // An export stops at the first thing BPMN forbids; a tolerant model writes
  // what it can and goes on.
  const refuse = (error: ModelingError) => {
    if (!tolerant) throw error;
  };
  if (!doc.nodes.length)
    throw new ModelingError(
      "bpmn.no-elements-to-export",
      "Aucun élément BPMN à exporter",
    );
  const issues = tolerant ? [] : semanticIssues(doc, registry);
  if (issues.length)
    throw new ModelingError("bpmn.export-refused", "Export BPMN : {reason}", {
      reason: issues[0]!.message,
    });
  const moddle = new BpmnXmlGraph();
  const elementOf = new Map<string, Element>();
  const make = (type: string, attrs: Record<string, unknown>) =>
    moddle.create(type, attrs);
  const pools = doc.nodes.filter(
    (n) => registry.get(n.shapeId)?.semanticType === poolType,
  );
  const processes: Element[] = [],
    participants: Element[] = [],
    shapes: Element[] = [],
    byId = new Map<string, Element>(),
    owners = new Map<string, Element>(),
    lanes = new Map<string, Element>();
  const docs = (text: unknown) =>
    typeof text === "string" && text
      ? [make("bpmn:Documentation", { text })]
      : undefined;
  let counter = 0;
  // Colors chosen in Scalengi travel as BPMN in Color; a text color needs
  // the text's own diagram element, written without bounds when the text
  // stays where other modelers put it.
  const colorsOf = (fill?: string, stroke?: string, text?: string) =>
    fill || stroke || text
      ? {
          ...(fill ? { fill } : {}),
          ...(stroke ? { stroke } : {}),
          ...(text ? { text } : {}),
        }
      : undefined;
  const labelDi = (bounds?: Element, text?: string) =>
    bounds || text
      ? make("bpmndi:BPMNLabel", {
          bounds,
          $colors: colorsOf(undefined, undefined, text),
        })
      : undefined;
  const di = (n: DiagramNode, el: Element) =>
    shapes.push(
      make("bpmndi:BPMNShape", {
        id: `Shape_${++counter}`,
        bpmnElement: el,
        // A lane follows its pool's layout.
        isHorizontal: [poolType, laneType].includes(el.$type)
          ? !isVerticalContainer(doc, registry, n)
          : undefined,
        isExpanded:
          el.$type === "bpmn:SubProcess"
            ? !!registry.get(n.shapeId)?.container ||
              n.properties["bpmn:isExpanded"] === true
            : undefined,
        bounds: make("dc:Bounds", { ...n.position, ...n.size }),
        // Text moved from under its symbol says where it sits; otherwise
        // other modelers place it under the symbol, as Scalengi does.
        label: labelDi(
          n.label && n.labelOffset && hasOuterCaption(registry, n)
            ? make("dc:Bounds", captionBounds(n))
            : undefined,
          n.label ? n.style?.textColor : undefined,
        ),
        $colors: colorsOf(n.style?.fill, n.style?.stroke),
      }),
    );
  const makeProcess = (id: string, name: string, documentation?: unknown) => {
    const p = make("bpmn:Process", {
      id,
      name,
      isExecutable: false,
      flowElements: [],
      documentation: docs(documentation),
    });
    processes.push(p);
    return p;
  };
  // With pools, annotations and groups drawn outside them belong to the
  // collaboration; only flow elements need the synthetic participant.
  const free = doc.nodes.filter(
    (n) =>
      ![poolType, laneType].includes(
        registry.get(n.shapeId)?.semanticType ?? "",
      ) &&
      !(
        pools.length &&
        artifactTypes.has(registry.get(n.shapeId)?.semanticType ?? "")
      ) &&
      !poolFor(doc, n, registry),
  );
  const collaborationArtifacts: Element[] = [];
  const categories: Element[] = [];
  const freeProcess =
    !pools.length || free.length
      ? makeProcess("Process_Free", doc.title)
      : undefined;
  for (const [i, pool] of pools.entries()) {
    const process = makeProcess(
      `Process_${i + 1}`,
      String(pool.properties["bpmn:processName"] || pool.label || doc.title),
      pool.properties["bpmn:processDocumentation"],
    );
    owners.set(pool.id, process);
    const participant = make(poolType, {
      id: `Participant_${i + 1}`,
      name: pool.label || undefined,
      processRef: process,
      documentation: docs(pool.properties["bpmn:documentation"]),
    });
    participants.push(participant);
    byId.set(pool.id, participant);
    elementOf.set(pool.id, participant);
    di(pool, participant);
  }
  if (pools.length && freeProcess)
    participants.push(
      make(poolType, {
        id: "Participant_Free",
        name: "Éléments BPMN hors pool",
        processRef: freeProcess,
      }),
    );
  const hostOf = (node: DiagramNode) => {
    const host = doc.nodes.find((n) => n.id === node.attachedToId);
    return isActivity(registry.get(host?.shapeId ?? "")?.semanticType ?? "")
      ? host
      : undefined;
  };
  const placements: { node: DiagramNode; el: Element; artifact: boolean }[] =
    [];
  for (const [i, node] of doc.nodes.entries()) {
    let type = registry.get(node.shapeId)?.semanticType;
    if (type === poolType) continue;
    // An attached event that lost its activity stands alone in the flow.
    if (tolerant && type === "bpmn:BoundaryEvent" && !hostOf(node))
      type = "bpmn:IntermediateCatchEvent";
    if (
      !type ||
      (!flowTypes.has(type) && type !== laneType && !artifactTypes.has(type))
    )
      throw new ModelingError(
        "bpmn.shape-not-exportable-shape",
        "La forme {shapeId} n'est pas une forme BPMN exportable.",
        { shapeId: node.shapeId },
      );
    const pool = poolFor(doc, node, registry);
    const atCollaboration = !pool && pools.length > 0;
    const process = pool ? owners.get(pool.id)! : freeProcess;
    if (process && !(atCollaboration && artifactTypes.has(type)))
      owners.set(node.id, process);
    const attrs: Record<string, unknown> = {
      id: `Node_${i + 1}`,
      name: artifactTypes.has(type) ? undefined : node.label || undefined,
      documentation: docs(node.properties["bpmn:documentation"]),
    };
    if (type === "bpmn:TextAnnotation") attrs.text = node.label;
    if (type === "bpmn:Group" && node.label) {
      // A group's label is the value of the category it stands for.
      const value = make("bpmn:CategoryValue", {
        id: `CategoryValue_${i + 1}`,
        value: node.label,
      });
      categories.push(
        make("bpmn:Category", {
          id: `Category_${i + 1}`,
          categoryValue: [value],
        }),
      );
      attrs.categoryValueRef = value;
    }
    if (type === "bpmn:DataObjectReference") {
      const data = make("bpmn:DataObject", { id: `DataObject_${i + 1}` });
      placements.push({ node, el: data, artifact: false });
      attrs.dataObjectRef = data;
    }
    if (isActivity(type)) {
      if (node.properties["bpmn:isForCompensation"] !== undefined)
        attrs.isForCompensation = Boolean(
          node.properties["bpmn:isForCompensation"],
        );
      if (node.properties["bpmn:implementation"])
        attrs.implementation = String(node.properties["bpmn:implementation"]);
      const loop = node.properties["bpmn:loop"],
        expression = node.properties["bpmn:loopExpression"];
      if (loop === "standard")
        attrs.loopCharacteristics = make("bpmn:StandardLoopCharacteristics", {
          testBefore: Boolean(node.properties["bpmn:testBefore"]),
          loopCondition: expression
            ? make("bpmn:FormalExpression", { body: String(expression) })
            : undefined,
        });
      else if (loop === "parallel" || loop === "sequential")
        attrs.loopCharacteristics = make(
          "bpmn:MultiInstanceLoopCharacteristics",
          {
            isSequential: loop === "sequential",
            loopCardinality: expression
              ? make("bpmn:FormalExpression", { body: String(expression) })
              : undefined,
          },
        );
      else if (loop)
        refuse(
          new ModelingError(
            "bpmn.invalid-loop-type",
            "Type de boucle BPMN invalide",
          ),
        );
    }
    if (type.endsWith("Gateway") && node.properties["bpmn:gatewayDirection"]) {
      const direction = String(node.properties["bpmn:gatewayDirection"]);
      if (
        !["Unspecified", "Converging", "Diverging", "Mixed"].includes(direction)
      )
        refuse(
          new ModelingError(
            "bpmn.invalid-gateway-direction",
            "Direction de passerelle invalide",
          ),
        );
      else attrs.gatewayDirection = direction;
    }
    if (
      type === "bpmn:SubProcess" &&
      node.properties["bpmn:triggeredByEvent"] === true
    )
      attrs.triggeredByEvent = true;
    if (type === "bpmn:CallActivity" && node.properties["bpmn:calledElement"]) {
      const called = String(node.properties["bpmn:calledElement"]);
      if (!calledElementPattern.test(called))
        refuse(
          new ModelingError(
            "bpmn.called-process-invalid-identifier",
            "Processus appelé : identifiant BPMN invalide",
          ),
        );
      else attrs.calledElement = called;
    }
    if (type === "bpmn:BoundaryEvent") {
      if (!node.attachedToId)
        throw new ModelingError(
          "bpmn.boundary-event-must-have-host-activity",
          "Un événement attaché doit avoir une activité hôte",
        );
      // Interrupting is the BPMN default; only the exception is written.
      if (node.properties["bpmn:cancelActivity"] === "false")
        attrs.cancelActivity = false;
    }
    if (type === "bpmn:ScriptTask") {
      if (node.properties["bpmn:scriptFormat"])
        attrs.scriptFormat = String(node.properties["bpmn:scriptFormat"]);
      if (node.properties["bpmn:script"])
        attrs.script = String(node.properties["bpmn:script"]);
    }
    const eventType = registry.get(node.shapeId)?.eventDefinition;
    if (eventType) {
      const definition: Record<string, unknown> = {};
      if (eventType === "bpmn:TimerEventDefinition") {
        const key = String(node.properties["bpmn:timerKind"] || "timeDuration");
        if (!["timeDate", "timeDuration", "timeCycle"].includes(key))
          refuse(
            new ModelingError(
              "bpmn.invalid-time-expression",
              "Expression temporelle invalide",
            ),
          );
        else if (node.properties["bpmn:expression"])
          definition[key] = make("bpmn:FormalExpression", {
            body: String(node.properties["bpmn:expression"]),
          });
      }
      if (eventType === "bpmn:ConditionalEventDefinition")
        definition.condition = make("bpmn:FormalExpression", {
          body: String(node.properties["bpmn:expression"] ?? ""),
        });
      if (eventType === "bpmn:LinkEventDefinition")
        definition.name = String(
          node.properties["bpmn:linkName"] || node.label || "Lien",
        );
      attrs.eventDefinitions = [make(eventType, definition)];
    }
    const el = make(type, attrs);
    byId.set(node.id, el);
    elementOf.set(node.id, el);
    di(node, el);
    if (type === laneType) {
      lanes.set(node.id, el);
      el.flowNodeRef = [];
      if (!elements(process!, "laneSets").length)
        process!.laneSets = [
          make("bpmn:LaneSet", { id: `LaneSet_${i + 1}`, lanes: [] }),
        ];
      elements(elements(process!, "laneSets")[0]!, "lanes").push(el);
    } else placements.push({ node, el, artifact: artifactTypes.has(type) });
  }
  // Content of an expanded sub-process is written inside it; the rest goes
  // to its process, or to the collaboration for artifacts outside pools.
  const subProcessOf = (node: DiagramNode): Element | undefined => {
    const seen = new Set<string>();
    let parent = doc.nodes.find((n) => n.id === node.parentId);
    while (parent && !seen.has(parent.id)) {
      seen.add(parent.id);
      const definition = registry.get(parent.shapeId);
      if (
        definition?.semanticType === "bpmn:SubProcess" &&
        definition.container
      )
        return byId.get(parent.id);
      parent = doc.nodes.find((n) => n.id === parent!.parentId);
    }
    return undefined;
  };
  for (const { node, el, artifact } of placements) {
    const owner = subProcessOf(node) ?? owners.get(node.id);
    if (artifact)
      (owner
        ? ((owner.artifacts ??= []) as Element[])
        : collaborationArtifacts
      ).push(el);
    else ((owner!.flowElements ??= []) as Element[]).push(el);
  }
  for (const node of doc.nodes)
    if (node.attachedToId && (!tolerant || hostOf(node))) {
      const host = byId.get(node.attachedToId);
      if (!host || !isActivity(host.$type))
        throw new ModelingError(
          "bpmn.boundary-event-must-have-host-activity",
          "Un événement attaché doit avoir une activité hôte",
        );
      byId.get(node.id)!.attachedToRef = host;
    }
  // Lanes reference flow nodes only; data and artifacts are not flow nodes.
  for (const node of doc.nodes)
    if (
      node.parentId &&
      lanes.has(node.parentId) &&
      !dataTypes.has(byId.get(node.id)!.$type) &&
      !artifactTypes.has(byId.get(node.id)!.$type)
    )
      elements(lanes.get(node.parentId)!, "flowNodeRef").push(
        byId.get(node.id)!,
      );
  const messageFlows: Element[] = [];
  for (const [i, edge] of doc.edges.entries()) {
    const source = byId.get(edge.sourceNodeId)!,
      target = byId.get(edge.targetNodeId)!;
    const sourceProcess = owners.get(edge.sourceNodeId),
      targetProcess = owners.get(edge.targetNodeId);
    const a = doc.nodes.find((n) => n.id === edge.sourceNodeId)!,
      b = doc.nodes.find((n) => n.id === edge.targetNodeId)!;
    const edgeDi = (el: Element) => {
      elementOf.set(edge.id, el);
      // The drawn route: precise ends, bend points and orthogonal corners.
      const route = edgeRoute(registry, edge, a, b);
      const round = (v: number) => Math.round(v * 100) / 100;
      // A text moved from the middle of the line says where it sits.
      const box =
        edge.label && edge.labelPosition
          ? estimateLinkLabelBox(edge.label)
          : undefined;
      const center = box && linkLabelCenter(route, edge.labelPosition, box);
      shapes.push(
        make("bpmndi:BPMNEdge", {
          id: `Edge_${i + 1}`,
          bpmnElement: el,
          waypoint: route.points.map((point) =>
            make("dc:Point", { x: round(point.x), y: round(point.y) }),
          ),
          label: labelDi(
            box && center
              ? make("dc:Bounds", {
                  x: round(center.x - box.width / 2),
                  y: round(center.y - box.height / 2),
                  width: box.width,
                  height: box.height,
                })
              : undefined,
            edge.label ? edge.style?.textColor : undefined,
          ),
          $colors: colorsOf(undefined, edge.style?.stroke),
        }),
      );
    };
    if (dataTypes.has(source.$type) || dataTypes.has(target.$type)) {
      const reading = dataTypes.has(source.$type);
      const activity = reading ? target : source,
        data = reading ? source : target;
      if (dataTypes.has(activity.$type)) {
        refuse(
          new ModelingError(
            "bpmn.two-data-items-cannot-connect-directly",
            "Deux données ne se relient pas directement",
          ),
        );
        continue;
      }
      // The schema requires a target for an input: a placeholder property
      // of the reading element, as other BPMN modelers write it.
      const placeholder = reading
        ? make("bpmn:Property", {
            id: `Property_${i + 1}`,
            name: "__targetRef_placeholder",
          })
        : undefined;
      if (placeholder)
        ((activity.property ??= []) as Element[]).push(placeholder);
      const association = make(
        reading ? "bpmn:DataInputAssociation" : "bpmn:DataOutputAssociation",
        {
          id: `DataAssociation_${i + 1}`,
          ...(reading
            ? { sourceRef: data, targetRef: placeholder }
            : { targetRef: data }),
        },
      );
      const key = reading ? "dataInputAssociation" : "dataOutputAssociation";
      ((activity[key] ??= []) as Element[]).push(association);
      edgeDi(association);
      continue;
    }
    const compensates =
      source.$type === "bpmn:BoundaryEvent" &&
      registry.get(a.shapeId)?.eventDefinition === compensation;
    if (
      compensates ||
      artifactTypes.has(source.$type) ||
      artifactTypes.has(target.$type)
    ) {
      if (source.$type === "bpmn:Group" || target.$type === "bpmn:Group") {
        refuse(
          new ModelingError(
            "bpmn.group-cannot-connected",
            "Un groupe ne se relie pas",
          ),
        );
        continue;
      }
      if (compensates && target.isForCompensation !== true)
        refuse(
          new ModelingError(
            "bpmn.compensation-connects-to-compensation-activity",
            "Une compensation se relie à une activité de compensation",
          ),
        );
      const association = make("bpmn:Association", {
        id: `Association_${i + 1}`,
        sourceRef: source,
        targetRef: target,
        // The compensation handler is reached in one direction only.
        associationDirection: compensates ? "One" : undefined,
      });
      // Inside one process it stays there; otherwise it is drawn across
      // participants and belongs to the collaboration.
      const inner = subProcessOf(a);
      const owner =
        inner && inner === subProcessOf(b)
          ? inner
          : sourceProcess && sourceProcess === targetProcess
            ? sourceProcess
            : !pools.length
              ? freeProcess!
              : undefined;
      (
        (owner ? (owner.artifacts ??= []) : collaborationArtifacts) as Element[]
      ).push(association);
      edgeDi(association);
      continue;
    }
    const kind =
      edge.kind === "default" || tolerant
        ? sourceProcess !== targetProcess
          ? "message"
          : "sequence"
        : edge.kind;
    if (!["sequence", "message"].includes(kind))
      throw new ModelingError(
        "bpmn.unsupported-link-type",
        "Type de lien BPMN non pris en charge",
      );
    if (source.$type === laneType || target.$type === laneType) {
      refuse(
        new ModelingError(
          "bpmn.lane-cannot-flow-endpoint",
          "Un couloir ne peut pas être une extrémité de flux",
        ),
      );
      continue;
    }
    if (kind === "sequence") {
      if (
        sourceProcess !== targetProcess ||
        source.$type === poolType ||
        target.$type === poolType
      ) {
        refuse(
          new ModelingError(
            "bpmn.sequence-flow-must-stay-in-its",
            "Un flux de séquence doit rester dans son processus ; utilisez un flux de message entre pools.",
          ),
        );
        continue;
      }
      if (subProcessOf(a) !== subProcessOf(b)) {
        refuse(
          new ModelingError(
            "bpmn.sequence-flow-stays-inside-its-sub",
            "Un flux de séquence reste dans son sous-processus.",
          ),
        );
        continue;
      }
      // Refused by the rules above in an export: nothing flows into an
      // attached event, which only its activity starts.
      if (tolerant && target.$type === "bpmn:BoundaryEvent") continue;
      if (
        target.$type === "bpmn:StartEvent" ||
        source.$type === "bpmn:EndEvent"
      )
        refuse(
          new ModelingError(
            "bpmn.invalid-sequence-flow-for-start-or",
            "Flux de séquence invalide pour un événement de début ou de fin",
          ),
        );
    } else if (sourceProcess === targetProcess || !pools.length)
      throw new ModelingError(
        "bpmn.message-flow-must-connect-two-different",
        "Un flux de message doit relier deux participants différents",
      );
    // Conditions say nothing about positions: a tolerant model leaves them out.
    const condition = tolerant ? undefined : edge.properties["bpmn:condition"];
    const isDefault = !tolerant && edge.properties["bpmn:default"] === true;
    if (
      (condition || isDefault) &&
      (kind !== "sequence" ||
        (!isActivity(source.$type) &&
          ![
            "bpmn:ExclusiveGateway",
            "bpmn:InclusiveGateway",
            "bpmn:ComplexGateway",
          ].includes(source.$type)))
    )
      throw new ModelingError(
        "bpmn.condition-default-flow-not-allowed-for",
        "Condition/flux par défaut non autorisé pour cette source",
      );
    if (condition && isDefault)
      throw new ModelingError(
        "bpmn.default-flow-cannot-have-condition",
        "Un flux par défaut ne peut pas avoir de condition",
      );
    const el = make(
      kind === "message" ? "bpmn:MessageFlow" : "bpmn:SequenceFlow",
      {
        id: `Flow_${i + 1}`,
        name: edge.label || undefined,
        sourceRef: source,
        targetRef: target,
        documentation: docs(edge.properties["bpmn:documentation"]),
        ...(condition
          ? {
              conditionExpression: make("bpmn:FormalExpression", {
                body: String(condition),
                language:
                  edge.properties["bpmn:conditionLanguage"] || undefined,
              }),
            }
          : {}),
      },
    );
    if (isDefault) {
      if (source.default)
        throw new ModelingError(
          "bpmn.source-can-only-have-one-default",
          "Une source ne peut avoir qu’un flux par défaut",
        );
      source.default = el;
    }
    if (kind === "message") messageFlows.push(el);
    else {
      ((subProcessOf(a) ?? sourceProcess!).flowElements ??= []).push(el);
      ((source.outgoing ??= []) as Element[]).push(el);
      ((target.incoming ??= []) as Element[]).push(el);
    }
    edgeDi(el);
  }
  const collaboration = pools.length
    ? make("bpmn:Collaboration", {
        id: "Collaboration_1",
        name: doc.title,
        participants,
        messageFlows,
        artifacts: collaborationArtifacts.length
          ? collaborationArtifacts
          : undefined,
      })
    : undefined;
  // A synthetic participant preserves uncontained BPMN nodes when a collaboration also has explicit pools.
  if (pools.length && freeProcess && free.length) {
    const x = Math.min(...free.map((n) => n.position.x)) - 40,
      y = Math.min(...free.map((n) => n.position.y)) - 20;
    shapes.push(
      make("bpmndi:BPMNShape", {
        id: "Shape_Free",
        bpmnElement: participants.at(-1),
        isHorizontal: true,
        bounds: make("dc:Bounds", {
          x,
          y,
          width:
            Math.max(...free.map((n) => n.position.x + n.size.width)) - x + 20,
          height:
            Math.max(...free.map((n) => n.position.y + n.size.height)) - y + 20,
        }),
      }),
    );
  }
  const defs = make("bpmn:Definitions", {
    id: "Definitions_1",
    targetNamespace: "https://scalengi.com/diagram/bpmn",
    rootElements: [
      ...categories,
      ...processes,
      ...(collaboration ? [collaboration] : []),
    ],
    diagrams: [
      make("bpmndi:BPMNDiagram", {
        id: "Diagram_1",
        plane: make("bpmndi:BPMNPlane", {
          id: "Plane_1",
          bpmnElement: collaboration ?? freeProcess,
          planeElement: shapes,
        }),
      }),
    ],
  });
  return {
    defs,
    elementOf,
    warnings: [
      diagnostic(
        "bpmn.descriptive-non-executable-export-scalengi-styles",
        "Export descriptif non exécutable. Les couleurs sont reprises ; les autres styles et les propriétés métier Scalengi ne sont pas inclus.",
      ),
      ...(doc.nodes.some(
        (n) =>
          n.attachedToId &&
          registry.get(n.shapeId)?.eventDefinition !== compensation &&
          !doc.edges.some(
            (e) => e.sourceNodeId === n.id && e.kind !== "message",
          ),
      )
        ? [
            diagnostic(
              "bpmn.boundary-event-without-outgoing-flow",
              "Un événement attaché n’a pas encore de flux sortant : la norme BPMN en demande un.",
            ),
          ]
        : []),
      ...(pools.length && free.length
        ? [
            diagnostic(
              "bpmn.elements-outside-pools-grouped",
              "Les éléments BPMN hors pool sont regroupés dans un participant distinct à l’export.",
            ),
          ]
        : []),
    ],
  };
}
export const bpmnCodec: DiagramCodec = {
  id: "bpmn",
  title: "BPMN 2.0 XML",
  extensions: ["bpmn"],
  mimeType: "application/xml",
  carries: (node, registry) =>
    exportableTypes.has(registry.get(node.shapeId)?.semanticType ?? ""),
  async decode(source, registry) {
    assertXmlInput(source);
    const { rootElement: defs, warnings } = await new BpmnXmlGraph().fromXML(
      source,
    );
    // Editor-specific extensions are dropped; the reader reports them.
    const notes: ModelingDiagnostic[] = [...warnings];
    ignoredAttributes.clear();
    // Elements left out, by BPMN type, and links left out with them.
    const leftOut = new Map<string, number>();
    const leave = (type: string) =>
      leftOut.set(type, (leftOut.get(type) ?? 0) + 1);
    let orphanLinks = 0;
    const roots = elements(defs, "rootElements"),
      processes = roots.filter((e) => e.$type === "bpmn:Process");
    // The main plane shows a collaboration or a process. Others are drill-down
    // planes of collapsed sub-processes, or further diagrams.
    const planes = elements(defs, "diagrams")
      .map((d) => element(d, "plane"))
      .filter((p): p is Element => !!p);
    const plane = planes.find((p) =>
      ["bpmn:Collaboration", "bpmn:Process"].includes(
        p.bpmnElement?.$type ?? "",
      ),
    );
    if (!plane)
      throw new ModelingError(
        "bpmn.di-diagram-required",
        "Un diagramme BPMN DI est requis",
      );
    if (
      planes.some(
        (p) => p !== plane && p.bpmnElement?.$type !== "bpmn:SubProcess",
      )
    )
      notes.push(
        diagnostic(
          "bpmn.only-first-diagram-in-file-imported",
          "Seul le premier diagramme du fichier est importé.",
        ),
      );
    const collaboration =
      plane.bpmnElement?.$type === "bpmn:Collaboration"
        ? plane.bpmnElement
        : undefined;
    const shown = new Map<string, Element>();
    for (const d of elements(plane, "planeElement"))
      if (d.bpmnElement?.id) shown.set(d.bpmnElement.id, d);
    const doc = createDocument(
      String(plane.bpmnElement?.name ?? processes[0]?.name ?? "Processus BPMN"),
    );
    doc.id = String(defs.id ?? doc.id);
    const imported = new Set<string>();
    const add = (el: Element, parentId?: string, as?: string) => {
      const eventDefinitions = elements(el, "eventDefinitions");
      if (eventDefinitions.length > 1)
        notes.push(
          diagnostic(
            "bpmn.events-with-multiple-triggers-only-first",
            "Événements à plusieurs déclencheurs : seul le premier est repris.",
          ),
        );
      const eventType = eventDefinitions[0]?.$type;
      const type = as ?? el.$type;
      const shape =
        [...registry.values()].find(
          (s) => s.semanticType === type && s.eventDefinition === eventType,
        ) ??
        [...registry.values()].find(
          (s) => s.semanticType === type && !s.eventDefinition,
        );
      const bounds = shown.get(el.id)?.bounds;
      if (!shape || !bounds) {
        leave(el.$type);
        return undefined;
      }
      if (eventType && shape.eventDefinition !== eventType)
        notes.push(
          diagnostic(
            "bpmn.event-triggers-without-scalengi-shape-event",
            "Déclencheurs d’événement sans forme Scalengi : l’événement est repris sans déclencheur.",
          ),
        );
      // Shapes drawn smaller than the editor allows grow around their centre.
      const width = Math.max(MIN_SIZE, bounds.width),
        height = Math.max(MIN_SIZE, bounds.height);
      const node: DiagramNode = {
        id: el.id,
        shapeId: shape.id,
        label: String(el.name ?? ""),
        position: {
          x: bounds.x - (width - bounds.width) / 2,
          y: bounds.y - (height - bounds.height) / 2,
        },
        size: { width, height },
        properties: propertiesFrom(el),
        ...(parentId ? { parentId } : {}),
      };
      doc.nodes.push(node);
      imported.add(node.id);
      return node;
    };
    const link = (id: string, source?: Element, target?: Element) => {
      if (!source || !target) return;
      if (!imported.has(source.id) || !imported.has(target.id)) {
        // Data inputs and outputs are not drawn: nothing visible is lost.
        if (shown.has(source.id) && shown.has(target.id)) orphanLinks++;
        return;
      }
      doc.edges.push({
        id,
        sourceNodeId: source.id,
        targetNodeId: target.id,
        kind: "default",
        label: "",
        properties: {},
      });
    };
    const addArtifacts = (owner: Element, parent?: string) => {
      for (const el of elements(owner, "artifacts")) {
        if (el.$type === "bpmn:Association") continue;
        if (!artifactTypes.has(el.$type)) {
          leave(el.$type);
          continue;
        }
        supported(el, ["text", "categoryValueRef", "textFormat"]);
        const node = add(el, parent);
        if (!node) continue;
        if (el.$type === "bpmn:TextAnnotation")
          node.label = String(el.text ?? "");
        const category = element(el, "categoryValueRef");
        if (el.$type === "bpmn:Group" && category?.value !== undefined)
          node.label = String(category.value);
      }
    };
    const linkAssociations = (owner: Element) => {
      for (const el of elements(owner, "artifacts"))
        if (el.$type === "bpmn:Association") {
          supported(el, ["sourceRef", "targetRef", "associationDirection"]);
          link(el.id, el.sourceRef, el.targetRef);
        }
    };
    const processPools = new Map<string, string>();
    if (collaboration) {
      supported(collaboration, ["participants", "messageFlows", "artifacts"]);
      for (const participant of elements(collaboration, "participants")) {
        supported(participant, ["processRef", "participantMultiplicity"]);
        const n = add(participant);
        if (!n) continue;
        const process = element(participant, "processRef");
        // A pool without its own process is a black box: drawn, never filled.
        if (!process || processPools.has(process.id)) continue;
        if (process.name) n.properties["bpmn:processName"] = process.name;
        if (documentation(process))
          n.properties["bpmn:processDocumentation"] = documentation(process);
        processPools.set(process.id, n.id);
      }
    }
    const inPlane = collaboration
      ? processes.filter((p) => processPools.has(p.id))
      : processes.filter((p) => p === plane.bpmnElement);
    if (inPlane.length < processes.length)
      notes.push(
        diagnostic(
          "bpmn.processes-absent-from-main-diagram-not",
          "Processus absents du diagramme principal non importés (sans pool ni dessin).",
        ),
      );
    // Lanes are read down to the leaves: the editor draws one level of lanes.
    const leafLanes = (laneSet: Element | undefined): Element[] =>
      (laneSet ? elements(laneSet, "lanes") : []).flatMap((lane) => {
        const child = element(lane, "childLaneSet");
        if (child && elements(child, "lanes").length) {
          notes.push(
            diagnostic(
              "bpmn.nested-lanes-only-leaf-lanes-retained",
              "Couloirs imbriqués : seuls les couloirs de dernier niveau sont repris.",
            ),
          );
          return leafLanes(child);
        }
        return [lane];
      });
    const flowKeys = [
      "incoming",
      "outgoing",
      "isForCompensation",
      "loopCharacteristics",
      "gatewayDirection",
      "default",
      "implementation",
      "script",
      "scriptFormat",
      "eventDefinitions",
      "dataObjectRef",
      "dataStoreRef",
      "dataInputAssociation",
      "dataOutputAssociation",
      "triggeredByEvent",
      "attachedToRef",
      "cancelActivity",
      "calledElement",
      "categoryValueRef",
    ];
    for (const process of inPlane) {
      supported(process, [
        "flowElements",
        "laneSets",
        "isExecutable",
        "artifacts",
      ]);
      // An executable process is read as the model it draws; its execution
      // settings belong to the engine and were never part of the drawing.
      const parent = processPools.get(process.id);
      const memberships = new Map<string, string>();
      for (const laneSet of elements(process, "laneSets")) {
        if (!parent) {
          notes.push(
            diagnostic(
              "bpmn.lanes-process-without-pool-not-retained",
              "Couloirs d’un processus sans pool non repris : les éléments restent à leur place.",
            ),
          );
          break;
        }
        for (const lane of leafLanes(laneSet)) {
          if (!add(lane, parent)) continue;
          for (const member of elements(lane, "flowNodeRef"))
            if (!memberships.has(member.id))
              memberships.set(member.id, lane.id);
        }
      }
      // Flow elements, including those drawn inside an expanded sub-process,
      // which keep their place in the sub-process frame.
      const flows: Element[] = [];
      // Shape drawing an expanded sub-process: the container variant.
      const expandedShape = [...registry.values()].find(
        (s) => s.semanticType === "bpmn:SubProcess" && s.container,
      );
      const walk = (
        owner: Element,
        ownerParent?: string,
        inSubProcess = false,
      ) => {
        for (const el of elements(owner, "flowElements")) {
          if (el.$type === "bpmn:SequenceFlow") {
            flows.push(el);
            continue;
          }
          if (el.$type === "bpmn:DataObject") continue;
          const container = [
            "bpmn:SubProcess",
            "bpmn:Transaction",
            "bpmn:AdHocSubProcess",
          ].includes(el.$type);
          if (!flowTypes.has(el.$type) && !container) {
            leave(el.$type);
            continue;
          }
          supported(
            el,
            container
              ? [...flowKeys, "flowElements", "artifacts", "laneSets"]
              : flowKeys,
          );
          // Content of a sub-process belongs to it, even when a lane names it.
          const where = inSubProcess
            ? ownerParent
            : (memberships.get(el.id) ?? ownerParent);
          const expanded = container && shown.get(el.id)?.isExpanded === true;
          const node = add(
            el,
            where,
            container ? "bpmn:SubProcess" : undefined,
          );
          if (!node) continue;
          if (expanded) {
            if (expandedShape) node.shapeId = expandedShape.id;
            else node.properties["bpmn:isExpanded"] = true;
          }
          if (container && el.$type !== "bpmn:SubProcess")
            notes.push(
              diagnostic(
                "bpmn.transactions-and-ad-hoc-sub-processes",
                "Transactions et sous-processus ad hoc repris comme sous-processus.",
              ),
            );
          if (el.$type === "bpmn:BoundaryEvent") {
            const host = element(el, "attachedToRef");
            if (host && isActivity(host.$type)) node.attachedToId = host.id;
          }
          const called = node.properties["bpmn:calledElement"];
          if (
            typeof called === "string" &&
            !calledElementPattern.test(called)
          ) {
            // A prefixed name points into a namespace this editor does not keep.
            const local = called.split(":").at(-1) ?? "";
            if (calledElementPattern.test(local))
              node.properties["bpmn:calledElement"] = local;
            else delete node.properties["bpmn:calledElement"];
            notes.push(
              diagnostic(
                "bpmn.call-activity-reference-reduced-to-local",
                "Référence d’activité d’appel ramenée à un identifiant local.",
              ),
            );
          }
          if (!container) continue;
          const inner =
            elements(el, "flowElements").length ||
            elements(el, "artifacts").length;
          if (!inner) continue;
          if (expanded) {
            // Drawn open: its content is drawn inside it and stays its own.
            const inner = expandedShape ? node.id : where;
            walk(el, inner, !!expandedShape || inSubProcess);
            addArtifacts(el, inner);
          } else
            notes.push(
              diagnostic(
                "bpmn.collapsed-sub-process-content-not-imported",
                "Contenu des sous-processus réduits non importé : seul leur cadre est repris.",
              ),
            );
        }
      };
      walk(process, parent);
      addArtifacts(process, parent);
      const owners: Element[] = [];
      const collect = (owner: Element) => {
        owners.push(owner);
        for (const el of elements(owner, "flowElements"))
          if (imported.has(el.id) && elements(el, "flowElements").length)
            collect(el);
      };
      collect(process);
      for (const owner of owners)
        for (const el of elements(owner, "flowElements")) {
          if (!imported.has(el.id)) continue;
          for (const input of elements(el, "dataInputAssociation"))
            link(input.id, element(input, "sourceRef") ?? undefined, el);
          for (const output of elements(el, "dataOutputAssociation"))
            link(output.id, el, element(output, "targetRef") ?? undefined);
        }
      for (const owner of owners) linkAssociations(owner);
      for (const el of flows) {
        supported(el, [
          "sourceRef",
          "targetRef",
          "conditionExpression",
          "isImmediate",
        ]);
        if (
          !el.sourceRef ||
          !el.targetRef ||
          !imported.has(el.sourceRef.id) ||
          !imported.has(el.targetRef.id)
        ) {
          orphanLinks++;
          continue;
        }
        const props = propertiesFrom(el);
        const condition = element(el, "conditionExpression");
        if (condition) {
          supported(condition, ["body", "language"]);
          props["bpmn:condition"] = String(condition.body ?? "");
          if (condition.language)
            props["bpmn:conditionLanguage"] = String(condition.language);
        }
        if (element(el.sourceRef, "default")?.id === el.id)
          props["bpmn:default"] = true;
        doc.edges.push({
          id: el.id,
          sourceNodeId: el.sourceRef.id,
          targetNodeId: el.targetRef.id,
          kind: "sequence",
          label: String(el.name ?? ""),
          properties: props,
        });
      }
    }
    if (collaboration) {
      addArtifacts(collaboration);
      linkAssociations(collaboration);
    }
    for (const el of collaboration
      ? elements(collaboration, "messageFlows")
      : []) {
      supported(el, ["sourceRef", "targetRef", "messageRef"]);
      if (
        !el.sourceRef ||
        !el.targetRef ||
        !imported.has(el.sourceRef.id) ||
        !imported.has(el.targetRef.id)
      ) {
        orphanLinks++;
        continue;
      }
      doc.edges.push({
        id: el.id,
        sourceNodeId: el.sourceRef.id,
        targetNodeId: el.targetRef.id,
        kind: "message",
        label: String(el.name ?? ""),
        properties: propertiesFrom(el),
      });
    }
    // Attached events share their host's container and sit on its outline,
    // whatever rounding the source editor applied. Without a drawn host they
    // cannot be placed.
    doc.nodes = doc.nodes.filter((node) => {
      if (registry.get(node.shapeId)?.semanticType !== "bpmn:BoundaryEvent")
        return true;
      const host = doc.nodes.find((n) => n.id === node.attachedToId);
      if (!host) {
        leave("bpmn:BoundaryEvent");
        imported.delete(node.id);
        return false;
      }
      if (host.parentId) node.parentId = host.parentId;
      else delete node.parentId;
      const point = nearestOutlinePoint(
        { bounds: { ...host.position, ...host.size }, outline: "rect" },
        {
          x: node.position.x + node.size.width / 2,
          y: node.position.y + node.size.height / 2,
        },
      );
      node.position = {
        x: Math.round((point.x - node.size.width / 2) * 100) / 100,
        y: Math.round((point.y - node.size.height / 2) * 100) / 100,
      };
      return true;
    });
    doc.edges = doc.edges.filter((e) => {
      const kept = imported.has(e.sourceNodeId) && imported.has(e.targetNodeId);
      if (!kept) orphanLinks++;
      return kept;
    });
    for (const n of doc.nodes)
      if (
        [poolType, laneType].includes(
          registry.get(n.shapeId)?.semanticType ?? "",
        ) &&
        shown.get(n.id)?.isHorizontal === false
      )
        n.properties["bpmn:isHorizontal"] = false;
    fitHeaders(doc, registry);
    fitAnnotations(doc, registry);
    settleArtifacts(doc, registry);
    // Links keep the route drawn in the file, point for point: both ends sit
    // where the file put them, and the bend points between them stay.
    const byNode = new Map(doc.nodes.map((n) => [n.id, n]));
    for (const edge of doc.edges) {
      const waypoints = shown.get(edge.id)?.waypoint as
        { x?: unknown; y?: unknown }[] | undefined;
      if (!Array.isArray(waypoints) || waypoints.length < 2) continue;
      const points = waypoints
        .map((p) => ({ x: Number(p.x), y: Number(p.y) }))
        .filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y));
      if (points.length !== waypoints.length) continue;
      // A route made only of horizontal and vertical segments stays
      // orthogonal in the editor: bends re-route squarely when shapes move.
      // Rounding by the source editor (a pixel or two) is levelled out.
      const orthogonal = points.every(
        (p, i) =>
          i === 0 ||
          Math.abs(p.x - points[i - 1]!.x) <= ALIGN_TOLERANCE ||
          Math.abs(p.y - points[i - 1]!.y) <= ALIGN_TOLERANCE,
      );
      if (orthogonal)
        for (let i = 1; i < points.length; i++) {
          const previous = points[i - 1]!,
            p = points[i]!;
          if (Math.abs(p.x - previous.x) <= ALIGN_TOLERANCE) p.x = previous.x;
          else p.y = previous.y;
        }
      const source = byNode.get(edge.sourceNodeId)!,
        target = byNode.get(edge.targetNodeId)!;
      edge.sourceAnchor = exactAnchor(source, points[0]!);
      edge.targetAnchor = exactAnchor(target, points.at(-1)!);
      const inner = points.slice(1, -1);
      if (inner.length > MAX_WAYPOINTS)
        notes.push(
          diagnostic(
            "bpmn.links-with-more-than-bends-last",
            "Liens de plus de {MAX_WAYPOINTS} coudes : les derniers coudes sont simplifiés.",
            { MAX_WAYPOINTS },
          ),
        );
      if (inner.length) edge.waypoints = inner.slice(0, MAX_WAYPOINTS);
      if (!orthogonal) edge.style = { ...edge.style, routing: "straight" };
    }
    // Text the source editor placed: under a symbol, kept as its offset from
    // where Scalengi draws it; on a link, as its offset from the middle.
    for (const node of doc.nodes) {
      if (!node.label || !hasOuterCaption(registry, node)) continue;
      const box = labelBoundsOf(shown.get(node.id));
      if (!box) continue;
      const dx = box.x + box.width / 2 - node.position.x - node.size.width / 2;
      // Other modelers start the text right under the symbol, Scalengi a few
      // pixels lower: both are the default place.
      const dy = box.y - node.position.y - node.size.height;
      const offset =
        dy >= -LABEL_TOLERANCE && dy <= CAPTION_PADDING + LABEL_TOLERANCE
          ? keptOffset(dx, 0)
          : keptOffset(dx, dy - CAPTION_PADDING);
      if (offset) node.labelOffset = offset;
    }
    for (const edge of doc.edges) {
      if (!edge.label) continue;
      const box = labelBoundsOf(shown.get(edge.id));
      const source = byNode.get(edge.sourceNodeId),
        target = byNode.get(edge.targetNodeId);
      if (!box || !source || !target) continue;
      const middle = edgeRoute(registry, edge, source, target).label;
      const offset = keptOffset(
        box.x + box.width / 2 - middle.x,
        box.y + box.height / 2 - middle.y,
      );
      if (offset)
        edge.labelPosition = { along: "middle", beside: false, offset };
    }
    // Colors a modeler gave its shapes, links and texts (BPMN in Color).
    for (const element of [...doc.nodes, ...doc.edges]) {
      const di = shown.get(element.id);
      const colors = {
        ...(di?.$colors as DiagramColors | undefined),
      };
      const text = (
        (di?.label as Element | undefined)?.$colors as DiagramColors | undefined
      )?.text;
      const style = {
        ...element.style,
        ...("shapeId" in element && colors.fill ? { fill: colors.fill } : {}),
        ...(colors.stroke ? { stroke: colors.stroke } : {}),
        ...(text ? { textColor: text } : {}),
      };
      if (Object.keys(style).length) element.style = style;
    }
    // Links the BPMN rules forbid would block every later edit: they are
    // left out and named. Other issues stay, for the modeler to settle.
    const refused = new Map<string, number>();
    for (const issue of semanticIssues(doc, registry)) {
      if (!doc.edges.some((e) => e.id === issue.elementId)) continue;
      doc.edges = doc.edges.filter((e) => e.id !== issue.elementId);
      refused.set(issue.message, (refused.get(issue.message) ?? 0) + 1);
    }
    validateDocument(doc, registry);
    if (leftOut.size)
      notes.push(
        diagnostic(
          "bpmn.elements-not-retained",
          "Éléments BPMN non repris : {elements}.",
          {
            elements: [...leftOut]
              .map(([type, n]) => `${type.replace("bpmn:", "")} (${n})`)
              .join(", "),
          },
        ),
      );
    if (orphanLinks)
      notes.push(
        diagnostic(
          "bpmn.links-to-elements-not-imported-omitted",
          "Liens vers des éléments non importés laissés de côté : {orphanLinks}.",
          { orphanLinks },
        ),
      );
    for (const [message, n] of refused)
      notes.push(
        diagnostic(
          "bpmn.links-that-violate-rules-omitted",
          "Liens contraires aux règles BPMN laissés de côté ({n}) : {message}",
          { n, message },
        ),
      );
    if (ignoredAttributes.size)
      notes.push(
        diagnostic(
          "bpmn.attributes-without-effect-ignored",
          "Attributs BPMN sans effet dans le schéma ignorés : {attributes}.",
          { attributes: [...ignoredAttributes].sort().join(", ") },
        ),
      );
    if (!doc.nodes.length)
      throw new ModelingError(
        "bpmn.no-drawn-elements-to-import",
        "Aucun élément BPMN dessiné à importer",
      );
    return {
      value: doc,
      warnings: uniqueDiagnostics(notes),
    };
  },
  async encode(doc, registry) {
    const { defs, warnings } = buildModel(doc, registry);
    const { xml } = await new BpmnXmlGraph().toXML(defs, { format: true });
    return { value: xml, warnings };
  },
};
/** An element of the BPMN model, linked to the elements it references. */
export type BpmnModelElement = Element;
/**
 * The BPMN model of a document as the encoder writes it, without the XML:
 * for tools that read BPMN semantics, such as automatic layout. `elements`
 * maps each node and link id to its BPMN element. Unlike an export, a document
 * that breaks BPMN rules is accepted: it is written as well as possible, and a
 * link BPMN cannot express is absent from `elements`.
 */
export function bpmnModelOf(
  document: DiagramDocument,
  registry: ShapeRegistry,
): {
  definitions: BpmnModelElement;
  elements: ReadonlyMap<string, BpmnModelElement>;
} {
  const { defs, elementOf } = buildModel(document, registry, true);
  return { definitions: defs, elements: elementOf };
}
/**
 * Reads back a BPMN model, such as one `bpmnModelOf` returned with new diagram
 * information, as an imported file, but keeps links the BPMN rules forbid.
 */
export async function decodeBpmnModel(
  definitions: BpmnModelElement,
  registry: ShapeRegistry,
): Promise<CodecResult<DiagramDocument>> {
  const { xml } = await new BpmnXmlGraph().toXML(definitions, {
    format: false,
  });
  const withoutRules: ShapeRegistry = new Map(
    [...registry].map(([id, { validateSemantics: _rules, ...shape }]) => [
      id,
      shape,
    ]),
  );
  return bpmnCodec.decode!(xml, withoutRules);
}
