import type { Bounds } from "@scalengi/modeling-core";

/** One guide: a vertical line at `x` or a horizontal line at `y`, spanning the aligned shapes. */
export type AlignmentGuide =
  | { axis: "x"; at: number; from: number; to: number }
  | { axis: "y"; at: number; from: number; to: number };
export type AlignmentSnap = {
  dx: number;
  dy: number;
  guides: AlignmentGuide[];
};

// Centres only: snapping to edges too fired on almost every move.
const linesX = (b: Bounds) => [b.x + b.width / 2];
const linesY = (b: Bounds) => [b.y + b.height / 2];

/**
 * Snaps the moving bounds to the nearest centre line of the other shapes within
 * `threshold`, and returns the guides to draw for every shape on the chosen lines.
 */
export function alignmentSnap(
  moving: Bounds,
  others: readonly Bounds[],
  threshold: number,
): AlignmentSnap {
  let bestX: { delta: number; at: number } | undefined;
  let bestY: { delta: number; at: number } | undefined;
  for (const other of others) {
    for (const at of linesX(other))
      for (const own of linesX(moving)) {
        const delta = at - own;
        if (
          Math.abs(delta) <= threshold &&
          (!bestX || Math.abs(delta) < Math.abs(bestX.delta))
        )
          bestX = { delta, at };
      }
    for (const at of linesY(other))
      for (const own of linesY(moving)) {
        const delta = at - own;
        if (
          Math.abs(delta) <= threshold &&
          (!bestY || Math.abs(delta) < Math.abs(bestY.delta))
        )
          bestY = { delta, at };
      }
  }
  const dx = bestX?.delta ?? 0,
    dy = bestY?.delta ?? 0;
  const snapped = {
    x: moving.x + dx,
    y: moving.y + dy,
    width: moving.width,
    height: moving.height,
  };
  const guides: AlignmentGuide[] = [];
  const near = (a: number, b: number) => Math.abs(a - b) < 0.5;
  if (bestX) {
    const at = bestX.at;
    const aligned = [
      snapped,
      ...others.filter((o) => linesX(o).some((v) => near(v, at))),
    ];
    guides.push({
      axis: "x",
      at,
      from: Math.min(...aligned.map((b) => b.y)),
      to: Math.max(...aligned.map((b) => b.y + b.height)),
    });
  }
  if (bestY) {
    const at = bestY.at;
    const aligned = [
      snapped,
      ...others.filter((o) => linesY(o).some((v) => near(v, at))),
    ];
    guides.push({
      axis: "y",
      at,
      from: Math.min(...aligned.map((b) => b.x)),
      to: Math.max(...aligned.map((b) => b.x + b.width)),
    });
  }
  return { dx, dy, guides };
}

export function AlignmentGuides({
  guides,
  zoom,
}: {
  guides: readonly AlignmentGuide[];
  zoom: number;
}) {
  if (!guides.length) return null;
  const pad = 12 / zoom;
  return (
    <svg className="sd-alignment-guides" aria-hidden="true">
      {guides.map((g) =>
        g.axis === "x" ? (
          <line
            key={`x-${g.at}`}
            x1={g.at}
            x2={g.at}
            y1={g.from - pad}
            y2={g.to + pad}
            strokeWidth={1 / zoom}
          />
        ) : (
          <line
            key={`y-${g.at}`}
            y1={g.at}
            y2={g.at}
            x1={g.from - pad}
            x2={g.to + pad}
            strokeWidth={1 / zoom}
          />
        ),
      )}
    </svg>
  );
}
