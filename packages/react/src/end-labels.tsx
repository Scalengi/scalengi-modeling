import type { CSSProperties } from "react";
import type { Point, RelationVisual } from "@scalengi/modeling-core";

/** Gap between the outline and an end adornment, and from the line. */
const ALONG = 14;
const BESIDE = 6;

type Placed = {
  x: number;
  y: number;
  anchor: "start" | "middle" | "end";
  baseline: "auto" | "hanging" | "central";
};
/**
 * Places the two texts of one end just outside the shape, one on each side
 * of the line, extending away from the shape so neither is hidden by it.
 */
function placement(from: Point, toward: Point): [Placed, Placed] {
  const dx = toward.x - from.x,
    dy = toward.y - from.y;
  const length = Math.hypot(dx, dy) || 1;
  const ux = dx / length,
    uy = dy / length;
  if (Math.abs(ux) >= Math.abs(uy)) {
    const x = from.x + ux * ALONG;
    const anchor = ux >= 0 ? "start" : "end";
    return [
      { x, y: from.y - BESIDE, anchor, baseline: "auto" },
      { x, y: from.y + BESIDE, anchor, baseline: "hanging" },
    ];
  }
  const y = from.y + uy * (ALONG + 6);
  return [
    { x: from.x + BESIDE, y, anchor: "start", baseline: "central" },
    { x: from.x - BESIDE, y, anchor: "end", baseline: "central" },
  ];
}

/**
 * Role names and multiplicities beside each end: the primary text on one
 * side of the line, the secondary on the other, as UML draws them.
 */
export function EndLabels({
  points,
  labels,
  style,
}: {
  points: readonly Point[];
  labels: NonNullable<RelationVisual["endLabels"]>;
  style?: CSSProperties;
}) {
  if (points.length < 2) return null;
  const ends = [
    ["source", points[0]!, points[1]!],
    ["target", points.at(-1)!, points.at(-2)!],
  ] as const;
  return (
    <g className="sd-end-labels" aria-hidden="true">
      {ends.map(([side, from, toward]) => {
        const label = labels[side];
        if (!label) return null;
        const places = placement(from, toward);
        return [label.primary, label.secondary].map((text, index) => {
          if (!text) return null;
          const { x, y, anchor, baseline } = places[index as 0 | 1];
          return (
            <text
              key={`${side}-${index}`}
              x={x}
              y={y}
              textAnchor={anchor}
              dominantBaseline={baseline}
              data-end-label={`${side}-${index === 0 ? "primary" : "secondary"}`}
              style={{ ...style, pointerEvents: "none" }}
              fontSize={style?.fontSize ?? 11.5}
            >
              {text}
            </text>
          );
        });
      })}
    </g>
  );
}
