import { bpmnIssues, bpmnLinkKind } from "./bpmn-rules.js";
import {
  type DiagramLibrary,
  type ShapeDefinition,
  type PropertyField,
  type DiagramDocument,
  type DiagramEdge,
  type DiagramNode,
  type ShapeRegistry,
  type RelationVisual,
} from "@scalengi/modeling-core";
const documentation: PropertyField = {
  key: "bpmn:documentation",
  label: "Documentation BPMN",
  type: "textarea",
};
const taskFields: PropertyField[] = [
  documentation,
  {
    key: "bpmn:isForCompensation",
    label: "Tâche de compensation",
    type: "boolean",
  },
  {
    key: "bpmn:loop",
    label: "Répétition",
    type: "select",
    options: [
      { value: "", label: "Aucune" },
      { value: "standard", label: "Boucle standard" },
      { value: "parallel", label: "Multi-instance parallèle" },
      { value: "sequential", label: "Multi-instance séquentielle" },
    ],
  },
  {
    key: "bpmn:loopExpression",
    label: "Condition / cardinalité de boucle",
    type: "text",
  },
  {
    key: "bpmn:testBefore",
    label: "Tester la condition avant la boucle",
    type: "boolean",
  },
];
const shape = (
  id: string,
  title: string,
  kind: ShapeDefinition["kind"],
  marker?: ShapeDefinition["marker"],
  semanticType?: string,
): ShapeDefinition => ({
  id,
  title,
  category: id.startsWith("bpmn:") ? "BPMN 2.0" : "Organigramme",
  kind,
  marker,
  semanticType,
  edgePropertyFields: semanticType
    ? [
        documentation,
        {
          key: "$kind",
          label: "Type de flux",
          type: "select",
          options: [
            { value: "default", label: "Automatique selon les pools" },
            { value: "sequence", label: "Flux de séquence" },
            { value: "message", label: "Flux de message" },
          ],
        },
        ...(semanticType.endsWith("Task") ||
        [
          "bpmn:ExclusiveGateway",
          "bpmn:InclusiveGateway",
          "bpmn:CallActivity",
        ].includes(semanticType)
          ? [
              {
                key: "bpmn:condition",
                label: "Condition du flux",
                type: "textarea" as const,
              },
              {
                key: "bpmn:conditionLanguage",
                label: "Langage de condition",
                type: "text" as const,
              },
              {
                key: "bpmn:default",
                label: "Flux par défaut",
                type: "boolean" as const,
              },
            ]
          : []),
      ]
    : undefined,
  propertyFields: semanticType
    ? semanticType.endsWith("Task")
      ? taskFields
      : semanticType.endsWith("Gateway")
        ? [
            documentation,
            {
              key: "bpmn:gatewayDirection",
              label: "Direction de la passerelle",
              type: "select",
              options: ["Unspecified", "Converging", "Diverging", "Mixed"].map(
                (value) => ({ value, label: value }),
              ),
            },
          ]
        : [documentation]
    : undefined,
  edgeVisual: bpmnEdgeVisual,
  color: "#64748b",
  appearance: { cornerRadius: 12 },
  defaultSize:
    kind === "ellipse"
      ? { width: 56, height: 56 }
      : kind === "diamond"
        ? { width: 64, height: 64 }
        : { width: 140, height: 72 },
});
const bpmnDraft: DiagramLibrary = {
  id: "bpmn",
  title: "BPMN 2.0",
  version: "0.2.0",
  shapes: [
    shape(
      "bpmn:start-event",
      "Événement de début",
      "ellipse",
      undefined,
      "bpmn:StartEvent",
    ),
    shape("bpmn:task", "Tâche", "rounded", undefined, "bpmn:Task"),
    shape(
      "bpmn:exclusive-gateway",
      "Passerelle exclusive",
      "diamond",
      "exclusive",
      "bpmn:ExclusiveGateway",
    ),
    shape(
      "bpmn:end-event",
      "Événement de fin",
      "ellipse",
      "end",
      "bpmn:EndEvent",
    ),
    shape(
      "bpmn:user-task",
      "Tâche utilisateur",
      "rounded",
      "user",
      "bpmn:UserTask",
    ),
    shape(
      "bpmn:service-task",
      "Tâche de service",
      "rounded",
      "service",
      "bpmn:ServiceTask",
    ),
    shape(
      "bpmn:parallel-gateway",
      "Passerelle parallèle",
      "diamond",
      "parallel",
      "bpmn:ParallelGateway",
    ),
    shape(
      "bpmn:inclusive-gateway",
      "Passerelle inclusive",
      "diamond",
      "inclusive",
      "bpmn:InclusiveGateway",
    ),
  ],
};

const flowShapes = bpmnDraft.shapes.map((s) => s.id);
bpmnDraft.shapes = [
  ...bpmnDraft.shapes,
  {
    ...shape(
      "bpmn:pool",
      "Pool / participant",
      "custom",
      undefined,
      "bpmn:Participant",
    ),
    defaultSize: { width: 720, height: 320 },
    container: {
      accepts: [...flowShapes, "bpmn:lane"],
      headerSize: 96,
      partitionShapeId: "bpmn:lane",
      // BPMN DI `isHorizontal="false"`: title on top, lanes side by side.
      vertical: { key: "bpmn:isHorizontal", value: false, headerSize: 32 },
    },
    propertyFields: [
      documentation,
      { key: "bpmn:processName", label: "Nom du processus", type: "text" },
      {
        key: "bpmn:processDocumentation",
        label: "Documentation du processus",
        type: "textarea",
      },
    ],
  },
  {
    ...shape("bpmn:lane", "Couloir (lane)", "custom", undefined, "bpmn:Lane"),
    paletteHidden: true,
    defaultSize: { width: 640, height: 140 },
    container: {
      accepts: flowShapes,
      headerSize: 32,
      vertical: { key: "bpmn:isHorizontal", value: false, headerSize: 32 },
    },
    requiredParent: ["bpmn:pool"],
    propertyFields: [documentation],
  },
];

// Native Scalengi catalogue. BPMN terminology comes from the OMG specification;
// The notation vocabulary and behaviour are implemented directly in this package.
const taskVariants = [
  ["manual-task", "Tâche manuelle", "ManualTask", "manual"],
  ["script-task", "Tâche script", "ScriptTask", "script"],
  ["business-rule-task", "Tâche règle métier", "BusinessRuleTask", "rule"],
  ["send-task", "Tâche d’envoi", "SendTask", "send"],
  ["receive-task", "Tâche de réception", "ReceiveTask", "receive"],
] as const;
const extraShapes: ShapeDefinition[] = taskVariants.map(
  ([id, title, type, marker]) => ({
    ...shape(`bpmn:${id}`, title, "rounded", marker, `bpmn:${type}`),
    propertyFields: [
      ...taskFields,
      ...(type === "ScriptTask"
        ? [
            {
              key: "bpmn:scriptFormat",
              label: "Langage du script",
              type: "text" as const,
            },
            {
              key: "bpmn:script",
              label: "Script (donnée, jamais exécutée dans l’éditeur)",
              type: "textarea" as const,
            },
          ]
        : []),
    ],
  }),
);
extraShapes.push(
  shape(
    "bpmn:complex-gateway",
    "Passerelle complexe",
    "diamond",
    "complex",
    "bpmn:ComplexGateway",
  ),
  shape(
    "bpmn:event-based-gateway",
    "Passerelle événementielle",
    "diamond",
    "event-based",
    "bpmn:EventBasedGateway",
  ),
);
const triggers = [
  ["message", "Message", "MessageEventDefinition", "send"],
  ["timer", "Minuterie", "TimerEventDefinition", "timer"],
  ["signal", "Signal", "SignalEventDefinition", "signal"],
  ["conditional", "Condition", "ConditionalEventDefinition", "conditional"],
  ["error", "Erreur", "ErrorEventDefinition", "error"],
  ["escalation", "Escalade", "EscalationEventDefinition", "escalation"],
  ["compensation", "Compensation", "CompensateEventDefinition", "compensation"],
  ["link", "Lien", "LinkEventDefinition", "link"],
  ["terminate", "Terminaison", "TerminateEventDefinition", "terminate"],
] as const;
const boundaryTriggers: readonly string[] = [
  "message",
  "timer",
  "signal",
  "conditional",
  "error",
  "escalation",
  "compensation",
];
const eventPositions = [
  {
    id: "start",
    label: "Début",
    type: "StartEvent",
    allowed: ["message", "timer", "signal", "conditional"],
  },
  {
    id: "catch",
    label: "Intermédiaire · réception",
    type: "IntermediateCatchEvent",
    allowed: ["message", "timer", "signal", "conditional", "link"],
  },
  {
    id: "throw",
    label: "Intermédiaire · émission",
    type: "IntermediateThrowEvent",
    allowed: ["message", "signal", "escalation", "compensation", "link"],
  },
  {
    id: "end",
    label: "Fin",
    type: "EndEvent",
    allowed: [
      "message",
      "signal",
      "error",
      "escalation",
      "compensation",
      "terminate",
    ],
  },
];
extraShapes.push({
  ...shape(
    "bpmn:intermediate-event",
    "Intermédiaire sans déclencheur",
    "ellipse",
    "intermediate",
    "bpmn:IntermediateThrowEvent",
  ),
  // The palette's intermediate event dropped on an activity outline becomes
  // a timer boundary event; its trigger is then chosen in the properties.
  attachment: { hosts: ["activity"], attachedShapeId: "bpmn:boundary-timer" },
});
for (const position of eventPositions)
  for (const [id, label, type, marker] of triggers) {
    if (!position.allowed.includes(id)) continue;
    const fields: PropertyField[] = [documentation];
    if (id === "timer")
      fields.push(
        {
          key: "bpmn:timerKind",
          label: "Expression temporelle",
          type: "select",
          options: [
            { value: "timeDuration", label: "Durée" },
            { value: "timeDate", label: "Date" },
            { value: "timeCycle", label: "Cycle" },
          ],
        },
        { key: "bpmn:expression", label: "Valeur / expression", type: "text" },
      );
    if (id === "conditional")
      fields.push({
        key: "bpmn:expression",
        label: "Condition",
        type: "textarea",
      });
    if (id === "link")
      fields.push({
        key: "bpmn:linkName",
        label: "Nom du lien BPMN",
        type: "text",
      });
    extraShapes.push({
      ...shape(
        `bpmn:${position.id}-${id}`,
        `${position.label} — ${label}`,
        "ellipse",
        marker,
        `bpmn:${position.type}`,
      ),
      eventDefinition: `bpmn:${type}`,
      variantGroup: position.label,
      propertyFields: fields,
      // A catching event dropped on an activity outline becomes the matching
      // boundary event (BPMN 2.0 §10.5.4).
      ...(position.id === "catch" && boundaryTriggers.includes(id)
        ? {
            attachment: {
              hosts: ["activity"],
              attachedShapeId: `bpmn:boundary-${id}`,
            },
          }
        : {}),
    });
  }
// Boundary events (BPMN 2.0 §10.5.4): catching events attached to an
// activity. They interrupt it unless `cancelActivity` is false, which BPMN
// draws with a dashed double outline. Error and compensation always
// interrupt, so they offer no choice.
for (const [id, label, type, marker] of triggers) {
  if (!boundaryTriggers.includes(id)) continue;
  const fields: PropertyField[] = [documentation];
  if (!["error", "compensation"].includes(id))
    fields.push({
      key: "bpmn:cancelActivity",
      label: "Interrompt l’activité",
      type: "select",
      options: [
        { value: "", label: "Oui (interruptif)" },
        { value: "false", label: "Non (non interruptif)" },
      ],
    });
  if (id === "timer")
    fields.push(
      {
        key: "bpmn:timerKind",
        label: "Expression temporelle",
        type: "select",
        options: [
          { value: "timeDuration", label: "Durée" },
          { value: "timeDate", label: "Date" },
          { value: "timeCycle", label: "Cycle" },
        ],
      },
      { key: "bpmn:expression", label: "Valeur / expression", type: "text" },
    );
  if (id === "conditional")
    fields.push({
      key: "bpmn:expression",
      label: "Condition",
      type: "textarea",
    });
  const catching = eventPositions[1]!.allowed.includes(id);
  extraShapes.push({
    ...shape(
      `bpmn:boundary-${id}`,
      `Attaché à l’activité — ${label}`,
      "ellipse",
      marker,
      "bpmn:BoundaryEvent",
    ),
    defaultSize: { width: 40, height: 40 },
    eventDefinition: `bpmn:${type}`,
    variantGroup: "Attaché à l’activité",
    propertyFields: fields,
    attachment: {
      hosts: ["activity"],
      required: true,
      // Moved off every outline, it goes back to a free event.
      detachedShapeId: catching
        ? `bpmn:catch-${id}`
        : "bpmn:intermediate-event",
    },
    dashedWhen: { key: "bpmn:cancelActivity", value: "false" },
  });
}
// Event sub-process (BPMN 2.0 §10.3.5): started by its own start event, drawn
// with a dotted outline, open or collapsed.
const subProcessFields: PropertyField[] = [
  ...taskFields,
  {
    key: "bpmn:triggeredByEvent",
    label: "Sous-processus événementiel",
    type: "boolean",
  },
];
const eventSubProcess = { key: "bpmn:triggeredByEvent", value: true } as const;
// Collapsed sub-process: an activity whose detail lives elsewhere.
extraShapes.push({
  ...shape(
    "bpmn:sub-process",
    "Sous-processus",
    "rounded",
    "subprocess",
    "bpmn:SubProcess",
  ),
  propertyFields: subProcessFields,
  dashedWhen: eventSubProcess,
});
// Expanded sub-process (BPMN DI `isExpanded="true"`): the same activity drawn
// open, holding its own flow. Its content belongs to the sub-process.
extraShapes.push({
  ...shape(
    "bpmn:expanded-sub-process",
    "Sous-processus déplié",
    "rounded",
    "subprocess",
    "bpmn:SubProcess",
  ),
  defaultSize: { width: 360, height: 200 },
  container: { accepts: [], headerSize: 0 },
  propertyFields: subProcessFields,
  dashedWhen: eventSubProcess,
});
// Call activity (BPMN 2.0 §10.3.6): invokes a global process or task named
// by `calledElement`. BPMN draws it with a thick outline.
extraShapes.push({
  ...shape(
    "bpmn:call-activity",
    "Activité d’appel",
    "rounded",
    undefined,
    "bpmn:CallActivity",
  ),
  propertyFields: [
    ...taskFields,
    {
      key: "bpmn:calledElement",
      label: "Processus appelé (identifiant BPMN)",
      type: "text",
    },
  ],
  appearance: { cornerRadius: 12, strokeWidth: 4 },
});
// Data and artifacts (BPMN 2.0 §10.4 and §8.4). They are linked by
// associations, never by sequence or message flows; see `bpmn-rules.ts`.
const associationFields: PropertyField[] = [documentation];
const artifact = (
  id: string,
  title: string,
  semanticType: string,
  frame: "document" | "cylinder" | "annotation" | "group",
  size: { width: number; height: number },
): ShapeDefinition => ({
  ...shape(`bpmn:${id}`, title, "custom", undefined, semanticType),
  propertyFields: [documentation],
  edgePropertyFields: associationFields,
  defaultSize: size,
  visual: {
    frame,
    fill:
      frame === "annotation" || frame === "group" ? "transparent" : "#ffffff",
  },
  ...(frame === "document" || frame === "cylinder"
    ? { markerPosition: "center" as const }
    : {}),
});
extraShapes.push(
  artifact(
    "data-object",
    "Objet de données",
    "bpmn:DataObjectReference",
    "document",
    {
      width: 44,
      height: 56,
    },
  ),
  artifact(
    "data-store",
    "Dépôt de données",
    "bpmn:DataStoreReference",
    "cylinder",
    {
      width: 60,
      height: 56,
    },
  ),
  artifact("annotation", "Annotation", "bpmn:TextAnnotation", "annotation", {
    width: 160,
    height: 64,
  }),
  artifact("group", "Groupe", "bpmn:Group", "group", {
    width: 320,
    height: 200,
  }),
);
/**
 * Creation choices: one entry per object. Event, activity and gateway variants
 * (end event, sub-process, parallel gateway…) are the same object: they are
 * chosen afterwards in « Type de l’élément ».
 */
const paletteEntries = new Set([
  "bpmn:start-event",
  "bpmn:task",
  "bpmn:exclusive-gateway",
  "bpmn:data-object",
  "bpmn:data-store",
  "bpmn:annotation",
  "bpmn:group",
  "bpmn:pool",
]);
const paletteOrder = [...paletteEntries];
const allShapes = [...bpmnDraft.shapes, ...extraShapes].sort((a, b) => {
  const rank = (id: string) =>
    paletteEntries.has(id) ? paletteOrder.indexOf(id) : paletteOrder.length;
  return rank(a.id) - rank(b.id);
});
// Flow content, expanded sub-processes included: they nest in pools, lanes
// and in each other.
const content = allShapes
  .filter((s) => !s.container || s.semanticType === "bpmn:SubProcess")
  .map((s) => s.id);
export const bpmnLibrary: DiagramLibrary = {
  ...bpmnDraft,
  shapes: allShapes.map((s) => {
    const family =
      s.semanticType?.endsWith("Task") ||
      s.semanticType === "bpmn:SubProcess" ||
      s.semanticType === "bpmn:CallActivity"
        ? "activity"
        : s.semanticType?.endsWith("Gateway")
          ? "gateway"
          : s.semanticType?.endsWith("Event")
            ? "event"
            : undefined;
    return {
      ...s,
      family,
      validateSemantics: bpmnIssues,
      markerPosition:
        s.markerPosition ??
        (family === "event" || family === "gateway" ? "center" : "corner"),
      markerFilled:
        s.semanticType === "bpmn:EndEvent" ||
        s.semanticType === "bpmn:IntermediateThrowEvent" ||
        s.semanticType === "bpmn:SendTask",
      propertyMarkers:
        family === "activity"
          ? [
              {
                key: "bpmn:loop",
                value: "standard",
                icon: "loop",
                label: "Boucle standard",
              },
              {
                key: "bpmn:loop",
                value: "parallel",
                icon: "parallel",
                label: "Multi-instance parallèle",
              },
              {
                key: "bpmn:loop",
                value: "sequential",
                icon: "sequential",
                label: "Multi-instance séquentielle",
              },
              {
                key: "bpmn:isForCompensation",
                value: true,
                icon: "compensation",
                label: "Activité de compensation",
              },
            ]
          : undefined,
      paletteHidden: s.paletteHidden || !paletteEntries.has(s.id),
      // The palette's only event, dropped on an activity outline, becomes a
      // timer boundary event like the hidden intermediate one did.
      ...(s.id === "bpmn:start-event"
        ? {
            attachment: {
              hosts: ["activity"],
              attachedShapeId: "bpmn:boundary-timer",
            },
          }
        : {}),
      // Neutral colours stay; a slightly heavier outline keeps BPMN symbols
      // legible at overview zoom. End events keep their thick border.
      appearance: {
        ...s.appearance,
        ...(s.semanticType === "bpmn:EndEvent" ||
        s.semanticType === "bpmn:CallActivity" ||
        s.visual
          ? {}
          : { strokeWidth: 2 }),
      },
      ...(s.container
        ? {
            container: {
              ...s.container,
              accepts:
                s.id === "bpmn:pool" ? [...content, "bpmn:lane"] : content,
            },
          }
        : {}),
    };
  }),
};

function bpmnEdgeVisual(
  document: DiagramDocument,
  edge: DiagramEdge,
  registry: ShapeRegistry,
  nodesById: ReadonlyMap<string, DiagramNode> = new Map(
    document.nodes.map((node) => [node.id, node]),
  ),
): RelationVisual {
  function pool(id: string): string {
    const seen = new Set<string>();
    let node = nodesById.get(id);
    while (node && !seen.has(node.id)) {
      seen.add(node.id);
      if (registry.get(node.shapeId)?.semanticType === "bpmn:Participant")
        return node.id;
      node = node.parentId ? nodesById.get(node.parentId) : undefined;
    }
    return "free-process";
  }
  const typeOf = (id: string) => {
    const node = nodesById.get(id);
    return (node && registry.get(node.shapeId)?.semanticType) ?? "";
  };
  const source = nodesById.get(edge.sourceNodeId);
  const kind = bpmnLinkKind(
    typeOf(edge.sourceNodeId),
    typeOf(edge.targetNodeId),
    edge.kind,
    pool(edge.sourceNodeId) === pool(edge.targetNodeId),
    source && registry.get(source.shapeId)?.eventDefinition,
  );
  if (kind === "data" || kind === "compensation")
    return { line: "dotted", end: "arrow" };
  if (kind === "association") return { line: "dotted", end: "none" };
  return kind === "message"
    ? { line: "dashed", start: "circle", end: "arrow" }
    : { line: "solid", end: "filled-arrow" };
}
