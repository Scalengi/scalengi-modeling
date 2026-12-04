import type {
  DiagramDocument,
  DiagramEdge,
  DiagramNode,
  RelationVisual,
  ShapeRegistry,
} from "./model.js";
/** Semantic defaults come from trusted packs; documents cannot supply executable rendering code. */
export function edgeVisual(
  document: DiagramDocument,
  edge: DiagramEdge,
  registry: ShapeRegistry,
  nodesById?: ReadonlyMap<string, DiagramNode>,
): RelationVisual | undefined {
  const source = nodesById
    ? nodesById.get(edge.sourceNodeId)
    : document.nodes.find((node) => node.id === edge.sourceNodeId);
  const target = nodesById
    ? nodesById.get(edge.targetNodeId)
    : document.nodes.find((node) => node.id === edge.targetNodeId);
  const definition = source && registry.get(source.shapeId);
  if (!definition) return undefined;
  if (definition.edgeVisual)
    return definition.edgeVisual(document, edge, registry, nodesById);
  return (
    edge.kind === "default"
      ? definition.relations?.find(
          (relation) => target && relation.targets.includes(target.shapeId),
        )
      : definition.relations?.find((relation) => relation.id === edge.kind)
  )?.visual;
}
