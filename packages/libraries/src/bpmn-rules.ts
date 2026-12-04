import type {
  DiagramDocument,
  DiagramNode,
  ShapeRegistry,
  SemanticIssue,
} from "@scalengi/modeling-core";
const dataTypes = new Set([
  "bpmn:DataObjectReference",
  "bpmn:DataStoreReference",
]);
/** Links touching data or artifacts are associations, not sequence/message flows. */
export const bpmnArtifactTypes = new Set([
  ...dataTypes,
  "bpmn:TextAnnotation",
  "bpmn:Group",
]);
export function bpmnLinkKind(
  sourceType: string,
  targetType: string,
  declared: string,
  samePool: boolean,
  sourceEventDefinition?: string,
): "sequence" | "message" | "association" | "data" | "compensation" {
  if (dataTypes.has(sourceType) || dataTypes.has(targetType)) return "data";
  // A compensation boundary event reaches its compensation activity through
  // a directed association, never a sequence flow (BPMN 2.0 §10.5.4).
  if (
    sourceType === "bpmn:BoundaryEvent" &&
    sourceEventDefinition === "bpmn:CompensateEventDefinition"
  )
    return "compensation";
  if (bpmnArtifactTypes.has(sourceType) || bpmnArtifactTypes.has(targetType))
    return "association";
  if (declared === "message" || declared === "sequence") return declared;
  return samePool ? "sequence" : "message";
}
const activity = (type: string) =>
  type.endsWith("Task") ||
  type === "bpmn:SubProcess" ||
  type === "bpmn:CallActivity";
/** `calledElement` is an XML QName; Scalengi writes unprefixed names only. */
export const bpmnCalledElementPattern = /^[A-Za-z_][\w.-]*$/;
/** Distance under which a centre counts as lying on an outline. */
const OUTLINE_TOLERANCE = 1.5;
/** Native rules, expressed from BPMN concepts. Deliberately distinct from presentation. */
export function bpmnIssues(
  doc: DiagramDocument,
  registry: ShapeRegistry,
): SemanticIssue[] {
  const issues: SemanticIssue[] = [];
  const nodes = new Map(doc.nodes.map((n) => [n.id, n]));
  const definition = (n: DiagramNode) => registry.get(n.shapeId);
  const type = (n: DiagramNode) => definition(n)?.semanticType ?? "";
  const pool = (node: DiagramNode): string => {
    let n: DiagramNode | undefined = node;
    const seen = new Set<string>();
    while (n && !seen.has(n.id)) {
      seen.add(n.id);
      if (type(n) === "bpmn:Participant") return n.id;
      n = n.parentId ? nodes.get(n.parentId) : undefined;
    }
    return "free-process";
  };
  // Flow scope: the nearest expanded sub-process holding the node, else its
  // pool. A sequence flow never crosses a sub-process boundary (§10.3.5).
  const scope = (node: DiagramNode): string => {
    let n = node.parentId ? nodes.get(node.parentId) : undefined;
    const seen = new Set<string>();
    while (n && !seen.has(n.id)) {
      seen.add(n.id);
      if (type(n) === "bpmn:SubProcess" && definition(n)?.container)
        return n.id;
      n = n.parentId ? nodes.get(n.parentId) : undefined;
    }
    return pool(node);
  };
  const add = (code: string, elementId: string, message: string) =>
    issues.push({ code, elementId, message });
  for (const edge of doc.edges) {
    const a = nodes.get(edge.sourceNodeId),
      b = nodes.get(edge.targetNodeId);
    if (!a || !b) continue;
    const at = type(a),
      bt = type(b);
    if (!at.startsWith("bpmn:") || !bt.startsWith("bpmn:")) continue;
    const kind = bpmnLinkKind(
      at,
      bt,
      edge.kind,
      pool(a) === pool(b),
      definition(a)?.eventDefinition,
    );
    if (kind === "compensation") {
      if (!activity(bt) || b.properties["bpmn:isForCompensation"] !== true)
        add(
          "compensation-target",
          edge.id,
          "Reliez la compensation à une activité de compensation.",
        );
      continue;
    }
    if (kind === "data") {
      const data = dataTypes.has(at) ? bt : at;
      if (dataTypes.has(at) && dataTypes.has(bt))
        add(
          "data-data",
          edge.id,
          "Deux données ne se relient pas directement.",
        );
      else if (!activity(data) && !data.endsWith("Event"))
        add(
          "data-endpoint",
          edge.id,
          "Une donnée se relie à une activité ou à un événement.",
        );
      // BPMN 2.0: catch events only produce data, throw events only consume it.
      else if (
        dataTypes.has(at) &&
        [
          "bpmn:StartEvent",
          "bpmn:IntermediateCatchEvent",
          "bpmn:BoundaryEvent",
        ].includes(bt)
      )
        add(
          "data-catch-input",
          edge.id,
          "Un événement de début ou récepteur produit des données : orientez le lien vers la donnée.",
        );
      else if (
        dataTypes.has(bt) &&
        ["bpmn:EndEvent", "bpmn:IntermediateThrowEvent"].includes(at)
      )
        add(
          "data-throw-output",
          edge.id,
          "Un événement de fin ou émetteur consomme des données : orientez le lien depuis la donnée.",
        );
      continue;
    }
    if (kind === "association") {
      if (at === "bpmn:Group" || bt === "bpmn:Group")
        add(
          "group-link",
          edge.id,
          "Le groupe entoure les éléments. Reliez son contenu.",
        );
      continue;
    }
    if (at === "bpmn:Lane" || bt === "bpmn:Lane")
      add("lane-endpoint", edge.id, "Reliez une activité, pas le couloir.");
    if (kind === "sequence") {
      if (
        pool(a) !== pool(b) ||
        at === "bpmn:Participant" ||
        bt === "bpmn:Participant"
      )
        add(
          "sequence-scope",
          edge.id,
          "Placez les deux éléments dans le même pool.",
        );
      else if (scope(a) !== scope(b))
        add(
          "sequence-subprocess",
          edge.id,
          "Un flux de séquence reste dans son sous-processus.",
        );
      if (at === "bpmn:EndEvent")
        add("end-outgoing", edge.id, "Un événement de fin reçoit des liens.");
      if (bt === "bpmn:BoundaryEvent")
        add(
          "boundary-incoming",
          edge.id,
          "Un événement attaché ne reçoit pas de flux de séquence.",
        );
      if (
        at === "bpmn:BoundaryEvent" &&
        doc.edges.find(
          (e) =>
            e.sourceNodeId === a.id &&
            e.kind !== "message" &&
            !bpmnArtifactTypes.has(type(nodes.get(e.targetNodeId)!)),
        )?.id !== edge.id
      )
        add(
          "boundary-outgoing",
          edge.id,
          "Un événement attaché a un seul flux sortant.",
        );
      if (bt === "bpmn:StartEvent")
        add(
          "start-incoming",
          edge.id,
          "Un événement de début est le point de départ.",
        );
      if (
        definition(a)?.eventDefinition === "bpmn:LinkEventDefinition" &&
        at === "bpmn:IntermediateThrowEvent"
      )
        add(
          "link-throw-outgoing",
          edge.id,
          "Reliez ce flux à un événement lien récepteur.",
        );
      if (
        definition(b)?.eventDefinition === "bpmn:LinkEventDefinition" &&
        bt === "bpmn:IntermediateCatchEvent"
      )
        add(
          "link-catch-incoming",
          edge.id,
          "Utilisez un événement lien émetteur comme source.",
        );
      if (
        a.properties["bpmn:isForCompensation"] === true ||
        b.properties["bpmn:isForCompensation"] === true
      )
        add(
          "compensation-sequence",
          edge.id,
          "Utilisez une association pour la compensation.",
        );
      if (
        at === "bpmn:EventBasedGateway" &&
        !(
          bt === "bpmn:ReceiveTask" ||
          (bt === "bpmn:IntermediateCatchEvent" &&
            [
              "bpmn:MessageEventDefinition",
              "bpmn:TimerEventDefinition",
              "bpmn:ConditionalEventDefinition",
              "bpmn:SignalEventDefinition",
            ].includes(definition(b)?.eventDefinition ?? ""))
        )
      )
        add(
          "event-gateway-target",
          edge.id,
          "Reliez une tâche de réception ou un événement récepteur.",
        );
    } else if (kind === "message") {
      if (pool(a) === pool(b))
        add(
          "message-scope",
          edge.id,
          "Utilisez un flux de séquence dans ce pool.",
        );
      const sourceAllowed =
        activity(at) ||
        at === "bpmn:Participant" ||
        (["bpmn:EndEvent", "bpmn:IntermediateThrowEvent"].includes(at) &&
          definition(a)?.eventDefinition === "bpmn:MessageEventDefinition");
      const targetAllowed =
        activity(bt) ||
        bt === "bpmn:Participant" ||
        ([
          "bpmn:StartEvent",
          "bpmn:IntermediateCatchEvent",
          "bpmn:BoundaryEvent",
        ].includes(bt) &&
          definition(b)?.eventDefinition === "bpmn:MessageEventDefinition");
      if (!sourceAllowed || !targetAllowed)
        add(
          "message-endpoints",
          edge.id,
          "Reliez le message à une activité ou à un événement de message.",
        );
    }
    if (
      edge.properties["bpmn:condition"] ||
      edge.properties["bpmn:default"] === true
    ) {
      if (
        kind !== "sequence" ||
        !(
          activity(at) ||
          [
            "bpmn:ExclusiveGateway",
            "bpmn:InclusiveGateway",
            "bpmn:ComplexGateway",
          ].includes(at)
        )
      )
        add(
          "conditional-source",
          edge.id,
          "Placez la condition après une activité ou une passerelle de choix.",
        );
      if (
        edge.properties["bpmn:condition"] &&
        edge.properties["bpmn:default"] === true
      )
        add(
          "default-condition",
          edge.id,
          "Choisissez une condition ou un flux par défaut.",
        );
    }
  }
  for (const node of doc.nodes) {
    const t = type(node);
    if (t === "bpmn:CallActivity") {
      const called = node.properties["bpmn:calledElement"];
      if (
        typeof called === "string" &&
        called &&
        !bpmnCalledElementPattern.test(called)
      )
        add(
          "call-element-name",
          node.id,
          "Le processus appelé est un identifiant BPMN : lettres, chiffres, « _ », « - » ou « . », sans espace.",
        );
    }
    if (t === "bpmn:BoundaryEvent") {
      const host = node.attachedToId ? nodes.get(node.attachedToId) : undefined;
      if (!host || !activity(type(host)))
        add(
          "boundary-host",
          node.id,
          "Déposez l’événement sur le contour d’une activité.",
        );
      else {
        const cx = node.position.x + node.size.width / 2,
          cy = node.position.y + node.size.height / 2;
        const { x, y } = host.position,
          { width, height } = host.size;
        const inside =
          cx >= x - OUTLINE_TOLERANCE &&
          cx <= x + width + OUTLINE_TOLERANCE &&
          cy >= y - OUTLINE_TOLERANCE &&
          cy <= y + height + OUTLINE_TOLERANCE;
        const edge = Math.min(
          Math.abs(cx - x),
          Math.abs(cx - x - width),
          Math.abs(cy - y),
          Math.abs(cy - y - height),
        );
        if (!inside || edge > OUTLINE_TOLERANCE)
          add(
            "boundary-outline",
            node.id,
            "Un événement attaché se place sur le contour de son activité.",
          );
      }
      const definitionType = definition(node)?.eventDefinition;
      if (
        node.properties["bpmn:cancelActivity"] === "false" &&
        (definitionType === "bpmn:ErrorEventDefinition" ||
          definitionType === "bpmn:CompensateEventDefinition")
      )
        add(
          "boundary-interrupting",
          node.id,
          "Une erreur ou une compensation interrompt toujours l’activité.",
        );
    }
    const defaults = doc.edges.filter(
      (e) =>
        e.sourceNodeId === node.id && e.properties["bpmn:default"] === true,
    );
    if (defaults.length > 1)
      add("duplicate-default", node.id, "Gardez un seul flux par défaut.");
  }
  return issues;
}
