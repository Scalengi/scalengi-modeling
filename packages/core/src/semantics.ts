import type { DiagramDocument, ShapeRegistry, SemanticIssue } from "./model.js";
export type SemanticPolicy = { bpmnRules?: boolean };
export class SemanticChangeError extends Error {
  constructor(readonly issues: readonly SemanticIssue[]) {
    super(issues[0]?.message ?? "Vérifiez cette connexion.");
    this.name = "SemanticChangeError";
  }
}
export function semanticIssues(
  document: DiagramDocument,
  registry: ShapeRegistry,
  policy: SemanticPolicy = {},
): readonly SemanticIssue[] {
  const rules = new Set(
    document.nodes
      .map((n) => registry.get(n.shapeId))
      .filter(
        (shape) =>
          policy.bpmnRules !== false ||
          !shape?.semanticType?.startsWith("bpmn:"),
      )
      .map((shape) => shape?.validateSemantics)
      .filter((r) => !!r),
  );
  return [
    ...declaredRelationIssues(document, registry),
    ...[...rules].flatMap((rule) => rule!(document, registry)),
  ];
}
/** Legacy defects can be repaired incrementally; unrelated edits cannot add new defects. */
export function assertSemanticChange(
  before: DiagramDocument,
  after: DiagramDocument,
  registry: ShapeRegistry,
  policy: SemanticPolicy = {},
): void {
  const key = (issue: SemanticIssue) => `${issue.code}:${issue.elementId}`;
  const existing = new Set(semanticIssues(before, registry, policy).map(key));
  const introduced = semanticIssues(after, registry, policy).filter(
    (issue) => !existing.has(key(issue)),
  );
  if (introduced.length) throw new SemanticChangeError(introduced);
}

/** Declarative pack constraints are also exported to the host Rust validator. */
export function declaredRelationIssues(
  document: DiagramDocument,
  registry: ShapeRegistry,
): readonly SemanticIssue[] {
  const nodes = new Map(document.nodes.map((node) => [node.id, node]));
  const issues: SemanticIssue[] = [];
  const resolved = document.edges.map((edge) => {
    const source = nodes.get(edge.sourceNodeId),
      target = nodes.get(edge.targetNodeId);
    const choices = source && registry.get(source.shapeId)?.relations;
    const relation =
      edge.kind === "default"
        ? choices?.find((r) => target && r.targets.includes(target.shapeId))
        : choices?.find(
            (r) =>
              r.id === edge.kind &&
              target &&
              r.targets.includes(target.shapeId),
          );
    return { edge, choices, relation };
  });
  const adjacency = new Map<string, Map<string, string[]>>();
  for (const { edge, relation } of resolved) {
    if (!relation?.acyclic) continue;
    const graph = adjacency.get(relation.id) ?? new Map<string, string[]>();
    const targets = graph.get(edge.sourceNodeId) ?? [];
    targets.push(edge.targetNodeId);
    graph.set(edge.sourceNodeId, targets);
    adjacency.set(relation.id, graph);
  }
  for (const { edge, choices, relation } of resolved) {
    if (!choices) continue;
    if (!relation) {
      issues.push({
        code: "pack-relation",
        elementId: edge.id,
        message: "Cette relation n’est pas permise entre ces types d’éléments.",
      });
      continue;
    }
    if (!relation.acyclic) continue;
    const visited = new Set<string>();
    const pending = [edge.targetNodeId];
    const graph = adjacency.get(relation.id)!;
    while (pending.length) {
      const id = pending.pop()!;
      if (id === edge.sourceNodeId) {
        issues.push({
          code: "pack-cycle",
          elementId: edge.id,
          message: "Cette relation hiérarchique ne peut pas former un cycle.",
        });
        break;
      }
      if (visited.has(id)) continue;
      visited.add(id);
      pending.push(...(graph.get(id) ?? []));
    }
  }
  return issues;
}
