import type {
  DiagramDocument,
  DiagramEdge,
  DiagramLibrary,
  DiagramNode,
  PropertyField,
  PropertyValue,
  RelationVisual,
  SemanticIssue,
  ShapeDefinition,
  ShapeRegistry,
  VisualCaption,
} from "@scalengi/modeling-core";

/**
 * GRAFCET, the specification language of IEC 60848:2013 (NF EN 60848).
 * Scope, simplifications and the PLC export decision: ADR 0019.
 *
 * Steps, transitions, actions, junctions and references are separate
 * occurrences joined by links. A step is named by its label (its number),
 * a transition shows its receptivity as label and its number on the left.
 */
type Role =
  | "step"
  | "transition"
  | "junction"
  | "action"
  | "reference"
  | "frame"
  | "comment";

type Size = { width: number; height: number };
const STEP: Size = { width: 48, height: 48 };

const comment: PropertyField = {
  key: "grafcet:comment",
  label: "Commentaire",
  type: "textarea",
};
const stepFields: PropertyField[] = [
  {
    key: "grafcet:activatedByEncapsulation",
    label: "Active à l’activation de l’étape encapsulante (*)",
    type: "boolean",
  },
  comment,
];
const stepCaptions: VisualCaption[] = [
  {
    key: "grafcet:activatedByEncapsulation",
    placement: "left",
    whenTrue: "*",
    label: "Activée par encapsulation",
  },
];

/** Numbers already used by this kind of occurrence, read from their label. */
function nextName(
  document: DiagramDocument,
  registry: ShapeRegistry,
  role: Role,
  prefix: string,
  read: (node: DiagramNode) => string = (node) => node.label,
): string {
  const used = new Set(
    document.nodes
      .filter((node) => roleOf(registry, node) === role)
      .map((node) => read(node).trim()),
  );
  let n = 1;
  while (used.has(`${prefix}${n}`)) n += 1;
  return `${prefix}${n}`;
}

function shape(
  id: string,
  title: string,
  role: Role,
  type: string,
  frame: NonNullable<ShapeDefinition["visual"]>["frame"],
  size: Size,
  extra: Partial<ShapeDefinition> = {},
): ShapeDefinition {
  const { visual, ...rest } = extra;
  return {
    id: `grafcet:${id}`,
    title,
    category: "GRAFCET",
    kind: "custom",
    semanticType: `grafcet:${type}`,
    ...(role === "comment" ? {} : { family: role }),
    color: "#64748b",
    defaultSize: size,
    // Neutral outline: GRAFCET gives no meaning to colour. Steps, actions and
    // frames keep the square corners of the standard.
    appearance: { cornerRadius: 0 },
    edgeVisual: grafcetEdgeVisual,
    validateSemantics: grafcetIssues,
    ...rest,
    visual: {
      frame,
      fill: role === "step" || role === "action" ? "#ffffff" : "transparent",
      ...visual,
    },
  };
}

const step = (
  id: string,
  title: string,
  type: string,
  frame: NonNullable<ShapeDefinition["visual"]>["frame"],
  prefix: string,
  group: string,
) =>
  shape(id, title, "step", type, frame, STEP, {
    variantGroup: group,
    propertyFields: stepFields,
    visual: { frame, fill: "#ffffff", captions: stepCaptions },
    initialContent: (document, registry) => ({
      label: nextName(document, registry, "step", prefix),
    }),
  });

const transitionNumber: VisualCaption = {
  key: "grafcet:number",
  placement: "left",
  prefix: "(",
  suffix: ")",
  label: "Transition",
};
const transition = (id: string, title: string, type: string, frame: string) =>
  shape(
    id,
    title,
    "transition",
    type,
    frame as "transition",
    {
      width: 40,
      height: 24,
    },
    {
      variantGroup: "Transitions",
      propertyFields: [
        {
          key: "grafcet:number",
          label: "Numéro de la transition",
          type: "text",
        },
        comment,
      ],
      visual: {
        frame: frame as "transition",
        fill: "transparent",
        captions: [transitionNumber],
      },
      initialContent: (document, registry) => ({
        label: "",
        properties: {
          "grafcet:number": nextName(
            document,
            registry,
            "transition",
            "",
            (node) => String(node.properties["grafcet:number"] ?? ""),
          ),
        },
      }),
    },
  );

const action = (
  id: string,
  title: string,
  type: string,
  frame: string,
  captions: VisualCaption[] = [],
  fields: PropertyField[] = [],
) =>
  shape(
    id,
    title,
    "action",
    type,
    frame as "action",
    {
      width: 132,
      height: 48,
    },
    {
      variantGroup: "Actions",
      propertyFields: [...fields, comment],
      visual: { frame: frame as "action", fill: "#ffffff", captions },
    },
  );

const shapes: ShapeDefinition[] = [
  step("step", "Étape", "Step", "step", "", "Étapes"),
  transition("transition", "Transition", "Transition", "transition"),
  action("action", "Action continue", "ContinuousAction", "action"),
  shape(
    "or-junction",
    "Divergence / convergence en OU",
    "junction",
    "OrJunction",
    "single-junction",
    { width: 200, height: 24 },
    { variantGroup: "Liaisons", kind: "bar" },
  ),
  shape(
    "outgoing-reference",
    "Renvoi vers une étape",
    "reference",
    "OutgoingReference",
    "reference",
    { width: 24, height: 32 },
    {
      variantGroup: "Renvois",
      propertyFields: [comment],
    },
  ),
  shape(
    "partial-grafcet",
    "Grafcet partiel (encapsulation)",
    "frame",
    "PartialGrafcet",
    "frame",
    { width: 360, height: 400 },
    {
      variantGroup: "Cadres",
      propertyFields: [
        {
          key: "grafcet:encapsulatingStep",
          label: "Étape encapsulante",
          type: "text",
        },
        comment,
      ],
      visual: {
        frame: "frame",
        fill: "transparent",
        captions: [
          {
            key: "grafcet:encapsulatingStep",
            placement: "top",
            label: "Étape encapsulante",
          },
        ],
      },
      initialContent: (document, registry) => ({
        label: nextName(document, registry, "frame", "G"),
      }),
    },
  ),
  shape("comment", "Commentaire", "comment", "Comment", "quotation", {
    width: 200,
    height: 48,
  }),
  // Variants, offered in “Type de l’élément”.
  step(
    "initial-step",
    "Étape initiale",
    "InitialStep",
    "initial-step",
    "",
    "Étapes",
  ),
  step(
    "macro-step",
    "Macro-étape",
    "MacroStep",
    "macro-step",
    "M",
    "Structuration",
  ),
  step(
    "entry-step",
    "Étape d’entrée de macro-étape",
    "EntryStep",
    "step",
    "E",
    "Structuration",
  ),
  step(
    "exit-step",
    "Étape de sortie de macro-étape",
    "ExitStep",
    "step",
    "S",
    "Structuration",
  ),
  step(
    "encapsulating-step",
    "Étape encapsulante",
    "EncapsulatingStep",
    "encapsulating-step",
    "",
    "Structuration",
  ),
  step(
    "initial-encapsulating-step",
    "Étape encapsulante initiale",
    "InitialEncapsulatingStep",
    "initial-encapsulating-step",
    "",
    "Structuration",
  ),
  transition(
    "source-transition",
    "Transition source",
    "SourceTransition",
    "source-transition",
  ),
  transition(
    "sink-transition",
    "Transition puits",
    "SinkTransition",
    "sink-transition",
  ),
  action(
    "conditional-action",
    "Action conditionnelle",
    "ConditionalAction",
    "conditional-action",
    [{ key: "grafcet:condition", placement: "top", label: "Condition" }],
    [
      {
        key: "grafcet:condition",
        label: "Condition d’assignation",
        type: "text",
      },
    ],
  ),
  action(
    "activation-action",
    "Action mémorisée à l’activation",
    "ActivationAction",
    "activation-action",
  ),
  action(
    "deactivation-action",
    "Action mémorisée à la désactivation",
    "DeactivationAction",
    "deactivation-action",
  ),
  action(
    "event-action",
    "Action sur événement",
    "EventAction",
    "event-action",
    [{ key: "grafcet:event", placement: "top", label: "Événement" }],
    [{ key: "grafcet:event", label: "Événement (↑a, ↓b…)", type: "text" }],
  ),
  action("forcing-order", "Ordre de forçage", "ForcingOrder", "forcing-order"),
  shape(
    "and-junction",
    "Divergence / convergence en ET",
    "junction",
    "AndJunction",
    "double-junction",
    { width: 200, height: 24 },
    { variantGroup: "Liaisons", kind: "bar" },
  ),
  shape(
    "incoming-reference",
    "Renvoi depuis une transition",
    "reference",
    "IncomingReference",
    "reference",
    { width: 24, height: 32 },
    { variantGroup: "Renvois", propertyFields: [comment] },
  ),
  shape(
    "macro-expansion",
    "Expansion de macro-étape",
    "frame",
    "MacroExpansion",
    "frame",
    { width: 300, height: 400 },
    { variantGroup: "Cadres", propertyFields: [comment] },
  ),
];

const paletteEntries = new Set([
  "grafcet:step",
  "grafcet:transition",
  "grafcet:action",
  "grafcet:or-junction",
  "grafcet:outgoing-reference",
  "grafcet:partial-grafcet",
  "grafcet:comment",
]);
const content = shapes.map((s) => s.id);

export const grafcetLibrary: DiagramLibrary = {
  id: "grafcet",
  title: "GRAFCET",
  version: "0.1.0",
  shapes: shapes.map((s) => ({
    ...s,
    paletteHidden: !paletteEntries.has(s.id),
    ...(s.family === "frame"
      ? { container: { accepts: content, headerSize: 0 } }
      : {}),
  })),
};

const ROLES: Record<string, Role> = {};
for (const s of shapes)
  ROLES[s.id] = (s.family as Role | undefined) ?? "comment";

function roleOf(
  registry: ShapeRegistry,
  node: DiagramNode | undefined,
): Role | undefined {
  if (!node || !node.shapeId.startsWith("grafcet:")) return undefined;
  return registry.has(node.shapeId) ? ROLES[node.shapeId] : undefined;
}
const typeOf = (node: DiagramNode) => node.shapeId.slice("grafcet:".length);
const initialSteps = new Set(["initial-step", "initial-encapsulating-step"]);

/** Links carry no arrow from top to bottom; going up, the arrow is required. */
export function grafcetEdgeVisual(
  document: DiagramDocument,
  edge: DiagramEdge,
  registry: ShapeRegistry,
  nodesById: ReadonlyMap<string, DiagramNode> = new Map(
    document.nodes.map((node) => [node.id, node]),
  ),
): RelationVisual {
  const source = nodesById.get(edge.sourceNodeId);
  const target = nodesById.get(edge.targetNodeId);
  const roles = [roleOf(registry, source), roleOf(registry, target)];
  if (
    !source ||
    !target ||
    roles.includes("action") ||
    roles.includes("comment")
  )
    return { line: "solid", end: "none" };
  const bottom = (n: DiagramNode) => n.position.y + n.size.height;
  const upward =
    target.position.y + target.size.height / 2 <
    bottom(source) - source.size.height / 2 - 1;
  return { line: "solid", end: upward ? "arrow" : "none" };
}

const text = (value: PropertyValue | undefined) =>
  value === null || value === undefined ? "" : String(value).trim();

function duplicates(
  nodes: readonly DiagramNode[],
  name: (node: DiagramNode) => string,
  code: string,
  message: (value: string) => string,
): SemanticIssue[] {
  const byName = new Map<string, DiagramNode[]>();
  for (const node of nodes) {
    const value = name(node);
    if (!value) continue;
    byName.set(value, [...(byName.get(value) ?? []), node]);
  }
  return [...byName]
    .filter(([, list]) => list.length > 1)
    .flatMap(([value, list]) =>
      list.map((node) => ({
        code,
        elementId: node.id,
        message: message(value),
      })),
    );
}

/**
 * Structural rules of IEC 60848. They block the change that would break
 * them: steps and transitions alternate, junctions keep one kind on each
 * side, actions hang from one step, and names stay unique.
 */
export function grafcetIssues(
  document: DiagramDocument,
  registry: ShapeRegistry,
): SemanticIssue[] {
  const issues: SemanticIssue[] = [];
  const nodes = new Map(document.nodes.map((n) => [n.id, n]));
  const grafcet = document.nodes.filter((n) => roleOf(registry, n));
  const role = (id: string) => roleOf(registry, nodes.get(id));
  const upstream = new Map<string, DiagramNode[]>();
  const downstream = new Map<string, DiagramNode[]>();
  for (const edge of document.edges) {
    const rs = role(edge.sourceNodeId),
      rt = role(edge.targetNodeId);
    if (!rs || !rt) continue;
    const source = nodes.get(edge.sourceNodeId)!,
      target = nodes.get(edge.targetNodeId)!;
    upstream.set(target.id, [...(upstream.get(target.id) ?? []), source]);
    downstream.set(source.id, [...(downstream.get(source.id) ?? []), target]);
    const pair = `${rs}>${rt}`;
    const allowed = new Set([
      "step>transition",
      "step>junction",
      "step>action",
      "transition>step",
      "transition>junction",
      "junction>step",
      "junction>transition",
    ]);
    const outgoing = typeOf(target) === "outgoing-reference";
    const incoming = typeOf(source) === "incoming-reference";
    let message = "";
    if (rs === "reference" || rt === "reference") {
      if (!(rs === "transition" && outgoing) && !(incoming && rt === "step"))
        message =
          "Un renvoi vers une étape suit une transition ; un renvoi depuis une transition précède une étape.";
    } else if (pair === "step>step")
      message =
        "Deux étapes sont toujours séparées par une transition (IEC 60848).";
    else if (pair === "transition>transition")
      message =
        "Deux transitions sont toujours séparées par une étape (IEC 60848).";
    else if (rs === "action" || rt === "action") {
      if (pair !== "step>action")
        message =
          "Une action est rattachée à une étape, par une liaison partant de l’étape.";
    } else if (rs === "comment" || rt === "comment")
      message = "Un commentaire se place à côté de l’élément, sans liaison.";
    else if (!allowed.has(pair))
      message = "Cette liaison n’existe pas en GRAFCET.";
    if (message)
      issues.push({ code: "grafcet-link", elementId: edge.id, message });
  }
  for (const node of grafcet) {
    const kind = typeOf(node);
    const ups = upstream.get(node.id) ?? [];
    const downs = downstream.get(node.id) ?? [];
    if (kind === "source-transition" && ups.length)
      issues.push({
        code: "grafcet-source",
        elementId: node.id,
        message: "Une transition source n’a aucune étape en amont.",
      });
    if (kind === "sink-transition" && downs.length)
      issues.push({
        code: "grafcet-sink",
        elementId: node.id,
        message: "Une transition puits n’a aucune étape en aval.",
      });
    if (roleOf(registry, node) === "action" && ups.length > 1)
      issues.push({
        code: "grafcet-action",
        elementId: node.id,
        message: "Une action est associée à une seule étape.",
      });
    if (roleOf(registry, node) !== "junction") continue;
    const above = new Set(ups.map((n) => roleOf(registry, n)));
    const below = new Set(downs.map((n) => roleOf(registry, n)));
    const mixed =
      above.size > 1 ||
      below.size > 1 ||
      [...above].some((r) => below.has(r)) ||
      above.has("junction") ||
      below.has("junction");
    const steps = above.has("step") ? ups : below.has("step") ? downs : [];
    const transitions = above.has("transition")
      ? ups
      : below.has("transition")
        ? downs
        : [];
    if (mixed)
      issues.push({
        code: "grafcet-junction",
        elementId: node.id,
        message:
          "Une divergence ou une convergence relie des étapes d’un côté et des transitions de l’autre.",
      });
    else if (kind === "or-junction" && steps.length > 1)
      issues.push({
        code: "grafcet-junction",
        elementId: node.id,
        message:
          "Plusieurs étapes vers une transition forment une convergence en ET : choisir la double ligne.",
      });
    else if (kind === "and-junction" && transitions.length > 1)
      issues.push({
        code: "grafcet-junction",
        elementId: node.id,
        message:
          "Plusieurs transitions vers une étape forment une convergence en OU : choisir la ligne simple.",
      });
  }
  issues.push(
    ...duplicates(
      grafcet.filter((n) => roleOf(registry, n) === "step"),
      (n) => n.label.trim(),
      "grafcet-step-name",
      (value) => `Le nom d’étape ${value} est déjà utilisé.`,
    ),
    ...duplicates(
      grafcet.filter((n) => roleOf(registry, n) === "transition"),
      (n) => text(n.properties["grafcet:number"]),
      "grafcet-transition-number",
      (value) => `Le numéro de transition ${value} est déjà utilisé.`,
    ),
    ...duplicates(
      grafcet.filter((n) => typeOf(n) === "partial-grafcet"),
      (n) => n.label.trim(),
      "grafcet-partial-name",
      (value) => `Le grafcet partiel ${value} existe déjà.`,
    ),
  );
  return issues;
}

/** Names of the step variables (X5, XM2…) written in a receptivity. */
const stepVariables = (value: string) =>
  [...value.matchAll(/(?<![\p{L}\p{N}_])X([\p{L}\p{N}_]+)/gu)].map(
    (m) => m[1]!,
  );

/**
 * Advice that does not block editing, for a host to present: a grafcet
 * under construction is often incomplete.
 */
export function grafcetDiagnostics(
  document: DiagramDocument,
  registry: ShapeRegistry,
): SemanticIssue[] {
  const issues: SemanticIssue[] = [];
  const nodes = new Map(document.nodes.map((n) => [n.id, n]));
  const grafcet = document.nodes.filter((n) => roleOf(registry, n));
  const steps = grafcet.filter((n) => roleOf(registry, n) === "step");
  const names = new Set(steps.map((n) => n.label.trim()).filter(Boolean));
  const linked = (id: string, side: "source" | "target") =>
    document.edges
      .filter(
        (e) => (side === "source" ? e.targetNodeId : e.sourceNodeId) === id,
      )
      .map((e) =>
        nodes.get(side === "source" ? e.sourceNodeId : e.targetNodeId),
      )
      .filter((n): n is DiagramNode => !!roleOf(registry, n));
  const frameOf = (node: DiagramNode): DiagramNode | undefined => {
    const seen = new Set<string>();
    let parent = node.parentId ? nodes.get(node.parentId) : undefined;
    while (parent && !seen.has(parent.id)) {
      seen.add(parent.id);
      if (roleOf(registry, parent) === "frame") return parent;
      parent = parent.parentId ? nodes.get(parent.parentId) : undefined;
    }
    return undefined;
  };
  const roots = steps.filter((n) => !frameOf(n));
  if (roots.length && !roots.some((n) => initialSteps.has(typeOf(n))))
    issues.push({
      code: "grafcet-initial",
      elementId: roots[0]!.id,
      message:
        "Aucune étape initiale : la situation de départ du grafcet n’est pas définie.",
    });
  for (const node of steps)
    if (!node.label.trim())
      issues.push({
        code: "grafcet-step-unnamed",
        elementId: node.id,
        message: "Cette étape n’a pas de numéro.",
      });
  for (const node of grafcet) {
    const kind = typeOf(node);
    const r = roleOf(registry, node);
    if (r === "transition") {
      if (!node.label.trim())
        issues.push({
          code: "grafcet-receptivity",
          elementId: node.id,
          message:
            "Réceptivité vide : écrire 1 pour une réceptivité toujours vraie.",
        });
      if (kind !== "source-transition" && !linked(node.id, "source").length)
        issues.push({
          code: "grafcet-dangling",
          elementId: node.id,
          message: "Cette transition n’a pas d’étape en amont.",
        });
      if (kind !== "sink-transition" && !linked(node.id, "target").length)
        issues.push({
          code: "grafcet-dangling",
          elementId: node.id,
          message: "Cette transition n’a pas d’étape en aval.",
        });
    }
    if (r === "action" && !linked(node.id, "source").length)
      issues.push({
        code: "grafcet-action-orphan",
        elementId: node.id,
        message: "Cette action n’est rattachée à aucune étape.",
      });
    if (r === "reference" && !names.has(node.label.trim()))
      issues.push({
        code: "grafcet-reference",
        elementId: node.id,
        message: "Ce renvoi ne désigne aucune étape existante.",
      });
    if (kind === "forcing-order") {
      const order = /^(G[\p{L}\p{N}_.-]*)\s*\{([^{}]*)\}$/u.exec(
        node.label.trim(),
      );
      const partials = new Set(
        grafcet
          .filter((n) => typeOf(n) === "partial-grafcet")
          .map((n) => n.label.trim()),
      );
      if (!order)
        issues.push({
          code: "grafcet-forcing",
          elementId: node.id,
          message:
            "Écrire l’ordre de forçage sous la forme G2{8}, G2{*}, G2{} ou G2{INIT}.",
        });
      else if (!partials.has(order[1]!))
        issues.push({
          code: "grafcet-forcing",
          elementId: node.id,
          message: `Le grafcet partiel ${order[1]} n’est pas dessiné.`,
        });
    }
    const written = [
      node.label,
      text(node.properties["grafcet:condition"]),
      text(node.properties["grafcet:event"]),
    ].join(" ");
    if (r === "transition" || r === "action")
      for (const name of stepVariables(written))
        if (!names.has(name))
          issues.push({
            code: "grafcet-variable",
            elementId: node.id,
            message: `X${name} désigne une étape absente du grafcet.`,
          });
    if (kind === "partial-grafcet") {
      const inside = steps.filter((n) => frameOf(n)?.id === node.id);
      const encapsulating = text(node.properties["grafcet:encapsulatingStep"]);
      if (
        encapsulating &&
        !steps.some(
          (n) =>
            n.label.trim() === encapsulating &&
            typeOf(n).includes("encapsulating"),
        )
      )
        issues.push({
          code: "grafcet-encapsulation",
          elementId: node.id,
          message: `L’étape ${encapsulating} n’est pas une étape encapsulante.`,
        });
      if (
        encapsulating &&
        !inside.some(
          (n) => n.properties["grafcet:activatedByEncapsulation"] === true,
        )
      )
        issues.push({
          code: "grafcet-encapsulation",
          elementId: node.id,
          message:
            "Marquer d’un astérisque au moins une étape activée avec l’étape encapsulante.",
        });
    }
    if (kind === "macro-expansion") {
      const inside = steps.filter((n) => frameOf(n)?.id === node.id);
      const count = (type: string) =>
        inside.filter((n) => typeOf(n) === type).length;
      if (count("entry-step") !== 1 || count("exit-step") !== 1)
        issues.push({
          code: "grafcet-expansion",
          elementId: node.id,
          message:
            "L’expansion d’une macro-étape a une seule étape d’entrée et une seule étape de sortie.",
        });
    }
  }
  return issues;
}
