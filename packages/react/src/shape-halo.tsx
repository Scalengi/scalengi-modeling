import type { ReactNode } from "react";
import type { Size } from "@scalengi/modeling-core";
/** Separate SVG lets image export omit interaction without changing semantic artwork. */
export function ShapeHalo({
  selected,
  size,
  children,
}: {
  selected: boolean;
  size: Size;
  children: ReactNode;
}) {
  if (!selected) return null;
  return (
    <svg
      className="sd-shape-visual sd-selection-outline"
      viewBox={`0 0 ${size.width} ${size.height}`}
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}
