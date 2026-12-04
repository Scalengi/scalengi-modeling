import { ModelingError, type ModelingDiagnostic } from "./diagnostics.js";
import { exportDocument, importDocument } from "./portable.js";
import type { DiagramDocument, DiagramNode, ShapeRegistry } from "./model.js";
export type CodecResult<T> = { value: T; warnings: ModelingDiagnostic[] };
export interface DiagramCodec {
  id: string;
  title: string;
  extensions: readonly string[];
  mimeType: string;
  decode?: (
    source: string,
    registry: ShapeRegistry,
  ) => Promise<CodecResult<DiagramDocument>>;
  encode?: (
    document: DiagramDocument,
    registry: ShapeRegistry,
  ) => Promise<CodecResult<string>>;
  /**
   * Nodes this format can carry on export. Absent means every node: the
   * format is a full copy of the document. See `projectForCodec`.
   */
  carries?: (node: DiagramNode, registry: ShapeRegistry) => boolean;
}
export type CodecProjection = {
  /** Document restricted to the nodes the format carries and the links between them. */
  document: DiagramDocument;
  excludedNodeIds: string[];
  excludedEdgeIds: string[];
};
/**
 * Keep only what a format can carry. Kept nodes nested in a dropped container
 * move to the nearest kept ancestor that accepts them (coordinates are
 * absolute, so nothing moves on screen); links survive only when both ends do.
 * The caller shows the exclusions before encoding the projection.
 */
export function projectForCodec(
  document: DiagramDocument,
  registry: ShapeRegistry,
  codec: Pick<DiagramCodec, "carries">,
): CodecProjection {
  const carries = codec.carries;
  if (!carries) return { document, excludedNodeIds: [], excludedEdgeIds: [] };
  const byId = new Map(document.nodes.map((n) => [n.id, n]));
  const kept = new Set(
    document.nodes.filter((n) => carries(n, registry)).map((n) => n.id),
  );
  const parentFor = (node: DiagramNode): string | undefined => {
    const seen = new Set([node.id]);
    let current = node.parentId ? byId.get(node.parentId) : undefined;
    while (current && !seen.has(current.id)) {
      seen.add(current.id);
      if (
        kept.has(current.id) &&
        registry.get(current.shapeId)?.container?.accepts.includes(node.shapeId)
      )
        return current.id;
      current = current.parentId ? byId.get(current.parentId) : undefined;
    }
    return undefined;
  };
  const nodes = document.nodes
    .filter((n) => kept.has(n.id))
    .map((n) => {
      if (!n.parentId || kept.has(n.parentId)) return n;
      const { parentId: _dropped, ...rest } = n;
      const parentId = parentFor(n);
      return parentId ? { ...rest, parentId } : rest;
    });
  const edges = document.edges.filter(
    (e) => kept.has(e.sourceNodeId) && kept.has(e.targetNodeId),
  );
  const keptEdges = new Set(edges.map((e) => e.id));
  return {
    document: { ...document, nodes, edges },
    excludedNodeIds: document.nodes
      .filter((n) => !kept.has(n.id))
      .map((n) => n.id),
    excludedEdgeIds: document.edges
      .filter((e) => !keptEdges.has(e.id))
      .map((e) => e.id),
  };
}
export function createCodecRegistry(
  codecs: readonly DiagramCodec[],
): ReadonlyMap<string, DiagramCodec> {
  const result = new Map<string, DiagramCodec>();
  for (const codec of codecs) {
    if (result.has(codec.id))
      throw new ModelingError(
        "core.duplicate-format",
        "Format dupliqué : {id}",
        { id: codec.id },
      );
    result.set(codec.id, codec);
  }
  return result;
}
export const jsonCodec: DiagramCodec = {
  id: "json",
  title: "Scalengi JSON",
  extensions: ["scalengi.json", "json"],
  mimeType: "application/json",
  decode: async (source, registry) => ({
    value: importDocument(source, registry),
    warnings: [],
  }),
  encode: async (document, registry) => ({
    value: exportDocument(document, registry),
    warnings: [],
  }),
};
