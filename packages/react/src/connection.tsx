import { useRef, type PointerEvent } from "react";
import type { ConnectionLineComponentProps } from "@xyflow/react";
export function ConnectionPreview({
  fromX,
  fromY,
  toX,
  toY,
  connectionStatus,
}: ConnectionLineComponentProps) {
  const color =
    connectionStatus === "invalid" ? "#ef4444" : "var(--sd-primary)";
  return (
    <g>
      <path
        d={`M${fromX},${fromY} L${toX},${toY}`}
        fill="none"
        stroke={color}
        strokeWidth={2}
        strokeDasharray="4 4"
        className="sd-connection-preview"
      />
      <circle cx={toX} cy={toY} r={3} fill={color} />
    </g>
  );
}
/** Cursor writes only its transform on pointer movement; graph rendering is unaffected. */
export function useLinkCursor() {
  const ref = useRef<SVGSVGElement>(null);
  function move(event: PointerEvent<HTMLDivElement>) {
    const el = ref.current;
    if (!el) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    el.style.transform = `translate(${event.clientX - bounds.left - 3}px, ${event.clientY - bounds.top - 3}px)`;
    el.style.visibility = event.pointerType === "touch" ? "hidden" : "visible";
  }
  return {
    ref,
    move,
    leave: () => {
      if (ref.current) ref.current.style.visibility = "hidden";
    },
  };
}
