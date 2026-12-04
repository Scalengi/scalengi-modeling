import { ShapeHalo } from "./shape-halo.js";
import { resolveShapeAppearance } from "@scalengi/modeling-core";
import {
  neutralClassName,
  neutralCss,
  neutralRoles,
  type NeutralRoles,
} from "./neutral-theme.js";
import type { CSSProperties } from "react";
import type {
  DiagramNode,
  ElementStyle,
  ShapeDefinition,
  Size,
  VisualCaption,
} from "@scalengi/modeling-core";
import { sequentialFrame } from "./sequential-notation.js";

/** Original fixed vector vocabulary. Packs select symbols; documents cannot supply SVG. */
const symbols: Record<string, string> = {
  actor:
    "M12 2a3 3 0 1 0 0 6a3 3 0 0 0 0-6 M12 8v7 M5 11h14 M12 15l-6 7 M12 15l6 7",
  role: "M5 7a5 5 0 0 0 0 10h12a5 5 0 0 0 0-10Z M5 7a5 5 0 0 1 0 10",
  collaboration:
    "M3 12a6 6 0 1 0 12 0a6 6 0 0 0-12 0 M9 12a6 6 0 1 0 12 0a6 6 0 0 0-12 0",
  interface: "M12 3a5 5 0 1 0 0 10a5 5 0 0 0 0-10 M12 13v8 M6 21h12",
  service: "M7 6h10a6 6 0 0 1 0 12H7A6 6 0 0 1 7 6Z",
  process: "M2 7h12V3l8 9l-8 9v-4H2Z",
  function: "M3 20V4h18v16l-9-6Z",
  event: "M3 5h13l6 7l-6 7H3a9 9 0 0 0 0-14Z",
  path: "M3 7h18 M3 17h18 M7 3L3 7l4 4 M17 13l4 4l-4 4",
  location: "M5 3h14v18l-7-6l-7 6Z",
  object: "M3 3h18v18H3Z M3 8h18",
  product: "M3 3h18v18H3Z M3 8h8V3",
  component: "M7 3h14v18H7V17 M7 7V3 M3 7h8v4H3Z M3 13h8v4H3Z",
  node: "M2 7l5-5h15v15l-5 5H2Z M2 7h15v15 M17 7l5-5",
  device: "M2 3h20v14H2Z M12 17v4 M6 21h12",
  software: "M3 3h18v18H3Z M8 8l-3 4l3 4 M16 8l3 4l-3 4",
  equipment: "M3 7h18v14H3Z M7 7V3h10v4 M7 12h3 M14 12h3",
  facility: "M3 21V8l6-5v7l6-5v5l6-5v16Z",
  network: "M2 12h20 M6 7v10 M12 7v10 M18 7v10",
  distribution: "M12 2v8 M3 22v-8h18v8 M12 14v8",
  artifact: "M4 2h11l5 5v15H4Z M15 2v5h5",
  material: "M2 7l10-5l10 5l-10 5Z M2 12l10 5l10-5 M2 17l10 5l10-5",
  stakeholder:
    "M4 4h16v16H4Z M12 6a3 3 0 1 0 0 6a3 3 0 0 0 0-6 M7 18v-2a5 5 0 0 1 10 0v2",
  driver: "M12 2a10 10 0 1 0 0 20a10 10 0 0 0 0-20 M8 16l3-7l5-1l-3 7Z",
  assessment: "M4 3h16v18H4Z M8 8h8 M8 12h8 M8 16h5",
  goal: "M12 2a10 10 0 1 0 0 20a10 10 0 0 0 0-20 M12 7a5 5 0 1 0 0 10a5 5 0 0 0 0-10",
  outcome: "M3 12l6 6L21 4",
  principle: "M3 3h18v18H3Z M8 7h8 M8 12h8 M12 7v11",
  requirement: "M3 3h18v18H3Z M7 8h10 M7 12h10 M7 16h10",
  meaning: "M4 4h16v12H10l-6 5Z",
  value: "M6 3h12l4 7l-10 12L2 10Z M2 10h20 M6 3l6 19l6-19",
  resource: "M3 6h18v15H3Z M8 6V3h8v3 M3 10h18",
  capability: "M6 3h12l5 9l-5 9H6l-5-9Z",
  "value-stream": "M2 4h14l7 8l-7 8H2l7-8Z",
  "course-of-action": "M2 19L18 3 M11 3h7v7 M2 12h6v7h7v3",
  "work-package": "M3 7h18v14H3Z M8 7V3h8v4 M3 12h18",
  deliverable: "M3 6l9-4l9 4v14H3Z M3 6h18 M12 6v14",
  plateau: "M2 7h7V2h6v5h7v15H2Z",
};
export function NotationSymbol({ symbol }: { symbol?: string }) {
  const path = symbol && symbols[symbol];
  return path ? (
    <svg viewBox="0 0 24 24" aria-hidden="true" data-notation-symbol={symbol}>
      <path
        d={path}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
    </svg>
  ) : null;
}

const SYMBOL_MARGIN = 5;
/**
 * Where the notation symbol sits (top/right, in pixels) so it stays inside the
 * silhouette instead of overlapping its outline: clear of rounded ends,
 * pointed sides, cut corners, a cube's depth, a folded corner or stacked
 * layers. Mirrors the geometry drawn by NotationVisual; undefined keeps the
 * stylesheet's placement (plain rectangles, ellipses, compartments).
 */
export function symbolPlacement(
  frame: string | undefined,
  w: number,
  h: number,
): { top: number; right: number } | undefined {
  const cut = Math.min(22, w / 7);
  const top = 7;
  switch (frame) {
    case "pill": {
      const r = h / 2;
      const room = (r - SYMBOL_MARGIN) ** 2 - (r - top) ** 2;
      return {
        top,
        right: Math.max(8, Math.ceil(r - Math.sqrt(Math.max(room, 0)))),
      };
    }
    case "event":
    case "chevron":
      // The right side slants from (right - cut, 0) to (right, h / 2).
      return {
        top,
        right: Math.ceil(cut - (cut * top) / (h / 2) + SYMBOL_MARGIN + 2),
      };
    case "octagon":
      return {
        top,
        right: Math.ceil(Math.max(8, cut - top + SYMBOL_MARGIN * 1.5)),
      };
    case "cube":
      // Top right of the front face, below the depth band; the stylesheet
      // shrinks it and starts the label under it.
      return { top: Math.ceil(cut + 4), right: Math.ceil(cut + 5) };
    case "document":
      return { top, right: Math.ceil(cut + SYMBOL_MARGIN) };
    case "stack":
      return { top: 12 + SYMBOL_MARGIN + 2, right: 12 + SYMBOL_MARGIN + 3 };
    default:
      return undefined;
  }
}
export function NotationVisual({
  shape,
  style = {},
  size,
  selected = false,
  neutral: neutralOverride,
}: {
  shape: ShapeDefinition;
  style?: ElementStyle;
  size?: Size;
  selected?: boolean;
  neutral?: NeutralRoles;
}) {
  const visual = shape.visual!;
  // The annotation's wide default would shrink its bracket to a dot in the palette.
  const { width: w, height: h } =
    size ??
    (visual.frame === "annotation"
      ? { width: 40, height: 32 }
      : shape.defaultSize);
  const appearance = resolveShapeAppearance(shape, style);
  const { stroke, fill, strokeWidth: sw } = appearance;
  const neutral = neutralOverride ?? neutralRoles(shape, style);
  const strokeClass = neutralClassName({ ...neutral, fill: false });
  const x = sw / 2,
    y = sw / 2,
    right = w - x,
    bottom = h - y;
  const r = Math.min(12, h / 5),
    cut = Math.min(22, w / 7);
  const shared = {
    className: neutralClassName(neutral),
    fill,
    stroke,
    strokeWidth: sw,
    strokeDasharray:
      style.dashed || visual.frame === "group" ? "6 4" : undefined,
    vectorEffect: "non-scaling-stroke" as const,
  };
  let outline;
  let detail;
  const sequential = sequentialFrame(visual.frame, w, h, sw, shared, !size);
  if (sequential) ({ outline, detail } = sequential);
  else
    switch (visual.frame) {
      case "actor": {
        const head = Math.min(w * 0.14, h * 0.19);
        const neck = head * 2 + 8;
        outline = (
          <>
            <circle cx={w / 2} cy={head + y} r={head - y} {...shared} />
            <path
              d={`M${x} ${bottom} V${neck + r} Q${x} ${neck} ${w * 0.28} ${neck} H${w * 0.72} Q${right} ${neck} ${right} ${neck + r} V${bottom}Z`}
              {...shared}
            />
          </>
        );
        break;
      }
      case "ellipse":
        outline = (
          <ellipse
            cx={w / 2}
            cy={h / 2}
            rx={w / 2 - x}
            ry={h / 2 - y}
            {...shared}
          />
        );
        break;
      case "annotation": {
        // BPMN text annotation: an open bracket; the text stays on the right.
        const arm = Math.min(14, w / 4);
        outline = (
          <path
            d={`M${arm} ${y} H${x} V${bottom} H${arm}`}
            {...shared}
            fill="transparent"
          />
        );
        break;
      }
      case "pill":
        outline = (
          <rect
            x={x}
            y={y}
            width={w - sw}
            height={h - sw}
            rx={(h - sw) / 2}
            {...shared}
          />
        );
        break;
      case "cylinder": {
        const ry = Math.min(18, h / 7);
        outline = (
          <path
            d={`M${x} ${ry + y} A${w / 2 - x} ${ry} 0 0 1 ${right} ${ry + y} V${bottom - ry} A${w / 2 - x} ${ry} 0 0 1 ${x} ${bottom - ry}Z`}
            {...shared}
          />
        );
        detail = <ellipse cx={w / 2} cy={ry + y} rx={w / 2 - x} ry={ry} />;
        break;
      }
      case "chevron":
        outline = (
          <path
            d={`M${x} ${y} H${right - cut} L${right} ${h / 2} L${right - cut} ${bottom} H${x} L${cut} ${h / 2}Z`}
            {...shared}
          />
        );
        break;
      case "parallelogram":
        outline = (
          <path
            d={`M${cut} ${y} H${right} L${right - cut} ${bottom} H${x}Z`}
            {...shared}
          />
        );
        break;
      case "hexagon":
        outline = (
          <path
            d={`M${cut} ${y} H${right - cut} L${right} ${h / 2} L${right - cut} ${bottom} H${cut} L${x} ${h / 2}Z`}
            {...shared}
          />
        );
        break;
      case "octagon":
        outline = (
          <path
            d={`M${cut} ${y} H${right - cut} L${right} ${cut} V${bottom - cut} L${right - cut} ${bottom} H${cut} L${x} ${bottom - cut} V${cut}Z`}
            {...shared}
          />
        );
        break;
      case "event":
        outline = (
          <path
            d={`M${x} ${y} H${right - cut} L${right} ${h / 2} L${right - cut} ${bottom} H${x} Q${cut} ${h / 2} ${x} ${y}Z`}
            {...shared}
          />
        );
        break;
      case "flag":
        outline = (
          <path
            d={`M${x} ${y} H${right} L${right - cut} ${h / 2} L${right} ${bottom} H${x}Z`}
            {...shared}
          />
        );
        break;
      case "component":
        outline = (
          <>
            <rect x={12} y={y} width={w - 12 - x} height={h - sw} {...shared} />
            <rect
              x={x}
              y={h * 0.25}
              width={22}
              height={Math.min(15, h * 0.18)}
              {...shared}
            />
            <rect
              x={x}
              y={h * 0.6}
              width={22}
              height={Math.min(15, h * 0.18)}
              {...shared}
            />
          </>
        );
        break;
      case "cube":
        outline = (
          <path
            d={`M${x} ${cut} L${cut} ${y} H${right} V${bottom - cut} L${right - cut} ${bottom} H${x}Z`}
            {...shared}
          />
        );
        detail = (
          <path
            d={`M${x} ${cut} H${right - cut} V${bottom} M${right - cut} ${cut} L${right} ${y}`}
          />
        );
        break;
      case "document":
        outline = (
          <path
            d={`M${x} ${y} H${right - cut} L${right} ${cut} V${bottom} H${x}Z`}
            {...shared}
          />
        );
        detail = <path d={`M${right - cut} ${y} V${cut} H${right}`} />;
        break;
      case "wave-document":
        outline = (
          <path
            d={`M${x} ${y} H${right} V${bottom - 8} C${w * 0.65} ${bottom - 24} ${w * 0.35} ${bottom + 8} ${x} ${bottom - 8}Z`}
            {...shared}
          />
        );
        break;
      case "package":
        outline = (
          <path
            d={`M${x} ${bottom} V${y} H${w * 0.42} V${Math.min(20, h * 0.22)} H${right} V${bottom}Z`}
            {...shared}
          />
        );
        detail = <path d={`M${x} ${Math.min(20, h * 0.22)} H${w * 0.42}`} />;
        break;
      case "stack":
        outline = (
          <>
            <rect
              x={12}
              y={y}
              width={w - 12 - x}
              height={h - 12 - y}
              {...shared}
            />
            <rect
              x={6}
              y={6}
              width={w - 12 - x}
              height={h - 12 - y}
              {...shared}
            />
            <rect
              x={x}
              y={12}
              width={w - 12 - x}
              height={h - 12 - y}
              {...shared}
            />
          </>
        );
        break;
      default:
        outline = (
          <rect
            x={x}
            y={y}
            width={w - sw}
            height={h - sw}
            rx={visual.frame === "group" ? 12 : appearance.cornerRadius}
            {...shared}
          />
        );
        if (visual.frame === "compartment")
          detail = <path d={`M${x} ${Math.min(24, h * 0.3)} H${right}`} />;
    }
  return (
    <>
      <ShapeHalo selected={selected} size={{ width: w, height: h }}>
        {outline}
      </ShapeHalo>
      <svg
        className="sd-shape-visual"
        viewBox={`0 0 ${w} ${h}`}
        preserveAspectRatio={size ? "none" : "xMidYMid meet"}
        aria-hidden="true"
        data-shape-frame={visual.frame}
        style={
          {
            "--notation-stroke": neutral.stroke ? neutralCss.stroke : stroke,
          } as CSSProperties
        }
      >
        {outline}
        {detail && (
          <g
            className={strokeClass}
            fill="none"
            stroke={stroke}
            strokeWidth={sw}
            vectorEffect="non-scaling-stroke"
          >
            {detail}
          </g>
        )}
        {visual.layout === "column" && (
          <path
            className={strokeClass}
            d={`M${x} ${Math.min(42, h * 0.3)} H${right}`}
            stroke={stroke}
            strokeWidth={sw}
            vectorEffect="non-scaling-stroke"
          />
        )}
      </svg>
    </>
  );
}

/** Occurrence properties drawn beside the shape, as declared by its pack. */
export function NotationCaptions({
  captions,
  node,
}: {
  captions?: readonly VisualCaption[];
  node: DiagramNode;
}) {
  const shown = (captions ?? []).flatMap((caption) => {
    const value = node.properties[caption.key];
    const text =
      typeof value === "boolean"
        ? value
          ? (caption.whenTrue ?? "")
          : ""
        : value === null || value === undefined
          ? ""
          : String(value).trim();
    return text
      ? [
          {
            caption,
            text: `${caption.prefix ?? ""}${text}${caption.suffix ?? ""}`,
          },
        ]
      : [];
  });
  if (!shown.length) return null;
  return (
    <>
      {shown.map(({ caption, text }) => (
        <span
          key={caption.key}
          className={`sd-notation-caption sd-caption-${caption.placement}`}
          data-caption={caption.key}
          aria-label={caption.label ? `${caption.label} : ${text}` : undefined}
        >
          {text}
        </span>
      ))}
    </>
  );
}
