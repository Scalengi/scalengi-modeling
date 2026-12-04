import { scalengiDesignTokens } from "@scalengi/modeling-core";
import {
  edgeVisual,
  type DiagramDocument,
  type ShapeRegistry,
  type RelationVisual,
} from "@scalengi/modeling-core";
type Marker = {
  id: string;
  side: "start" | "end";
  type: Exclude<
    NonNullable<RelationVisual["start"] | RelationVisual["end"]>,
    "none"
  >;
  color: string;
};
/** Reuse identical SVG definitions, including their side and explicit colour. */
export function createRelationMarkers(
  document: DiagramDocument,
  registry: ShapeRegistry,
  prefix: string,
  nodesById: ReadonlyMap<string, import("@scalengi/modeling-core").DiagramNode>,
) {
  const definitions = new Map<string, Marker>();
  const edges = new Map<
    string,
    { visual: RelationVisual | undefined; start?: string; end?: string }
  >();
  for (const edge of document.edges) {
    const visual = edgeVisual(document, edge, registry, nodesById);
    const refs: {
      visual: RelationVisual | undefined;
      start?: string;
      end?: string;
    } = { visual };
    const color =
      edge.style?.stroke ??
      `var(--sd-edge-stroke, ${scalengiDesignTokens.edgeColor})`;
    for (const side of ["start", "end"] as const) {
      const type = visual?.[side];
      if (!type || type === "none") continue;
      const key = JSON.stringify([side, type, color]);
      let marker = definitions.get(key);
      if (!marker) {
        marker = {
          id: `${prefix}-relation-${definitions.size}`,
          side,
          type,
          color,
        };
        definitions.set(key, marker);
      }
      refs[side] = marker.id;
    }
    edges.set(edge.id, refs);
  }
  return { definitions: [...definitions.values()], edges };
}
export function RelationMarkers({
  definitions,
}: {
  definitions: readonly Marker[];
}) {
  return (
    <svg
      aria-hidden="true"
      width={0}
      height={0}
      style={{ position: "absolute", pointerEvents: "none" }}
    >
      <defs>
        {definitions.map(({ id, side, type, color }) => (
          <marker
            key={id}
            id={id}
            viewBox="0 0 10 10"
            // Diamonds touch the outline with their tip (UML aggregation);
            // circles keep their centred start, arrows their tip.
            refX={
              type === "diamond" || type === "filled-diamond"
                ? 9.5
                : side === "start" &&
                    (type === "circle" || type === "filled-circle")
                  ? 5
                  : 9
            }
            refY={5}
            markerWidth={8}
            markerHeight={8}
            orient="auto-start-reverse"
            markerUnits="strokeWidth"
            data-relation-marker={type}
          >
            <MarkerShape type={type} color={color} />
          </marker>
        ))}
      </defs>
    </svg>
  );
}
function MarkerShape({
  type,
  color,
}: {
  type: NonNullable<RelationVisual["start"] | RelationVisual["end"]>;
  color: string;
}) {
  if (type === "circle" || type === "filled-circle")
    return (
      <circle
        cx={5}
        cy={5}
        r={3.5}
        fill={type === "circle" ? "white" : color}
        stroke={color}
        strokeWidth={1}
      />
    );
  if (type === "diamond" || type === "filled-diamond")
    return (
      <path
        d="M0.5 5 L5 2 L9.5 5 L5 8 Z"
        fill={type === "diamond" ? "white" : color}
        stroke={color}
        strokeWidth={1}
      />
    );
  return (
    <path
      d={type === "arrow" ? "M1 1 L9 5 L1 9" : "M1 1 L9 5 L1 9 Z"}
      fill={type === "arrow" ? "none" : type === "triangle" ? "white" : color}
      stroke={color}
      strokeWidth={1}
    />
  );
}
