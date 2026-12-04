import { useModelingLocale } from "./i18n.js";
import { ShapeHalo } from "./shape-halo.js";
import { resolveShapeAppearance } from "@scalengi/modeling-core";
import { NotationVisual, NotationSymbol } from "./notation.js";
import { ShapeConceptIcon } from "./visual-icon.js";
import {
  neutralClassName,
  neutralCss,
  neutralRoles,
  type NeutralRoles,
} from "./neutral-theme.js";
import type {
  ElementStyle,
  ShapeDefinition,
  DiagramNode,
} from "@scalengi/modeling-core";
import {
  Settings,
  UserRound,
  Hand,
  Code,
  Table2,
  Clock3,
  Triangle,
  Zap,
  ArrowUp,
  CircleStop,
  ListFilter,
  Link2,
  ChevronsLeft,
  Asterisk,
  Pentagon,
  RotateCcw,
  Columns3,
  Rows3,
} from "lucide-react";
export function ShapeGlyph({ shape }: { shape: ShapeDefinition }) {
  const appearance = resolveShapeAppearance(shape);
  if (shape.visual)
    return (
      <span
        className="sd-notation-glyph"
        style={{
          color: neutralRoles(shape).stroke
            ? neutralCss.stroke
            : appearance.stroke,
        }}
      >
        <NotationVisual shape={shape} />
        {shape.visual.symbol && (
          <span className="sd-notation-glyph-symbol">
            <NotationSymbol symbol={shape.visual.symbol} />
          </span>
        )}
        {shape.visual.icon && (
          <span className="sd-notation-glyph-symbol">
            <ShapeConceptIcon shape={shape} size={12} />
          </span>
        )}
      </span>
    );
  return (
    <span
      className="sd-glyph-wrap"
      data-event={shape.family === "event" ? shape.semanticType : undefined}
    >
      <ShapeVisual shape={shape} />
      <span className="sd-glyph-marker">
        <ShapeMarker shape={shape} />
      </span>
    </span>
  );
}
/** Symbols made of open lines only: filling them gives a shapeless blot. */
const LINE_SYMBOLS = new Set(["link"]);
export function ShapeMarker({ shape }: { shape: ShapeDefinition }) {
  const { t } = useModelingLocale();
  const symbols = {
    manual: Hand,
    script: Code,
    rule: Table2,
    timer: Clock3,
    signal: Triangle,
    error: Zap,
    escalation: ArrowUp,
    terminate: CircleStop,
    conditional: ListFilter,
    link: Link2,
    compensation: ChevronsLeft,
    complex: Asterisk,
    "event-based": Pentagon,
  };
  const Icon =
    shape.marker && shape.marker in symbols
      ? symbols[shape.marker as keyof typeof symbols]
      : undefined;
  if (shape.marker === "send" || shape.marker === "receive")
    // Thrown messages are a solid envelope whose flap takes the shape's
    // background, so it stays readable instead of a black block.
    return (
      <svg
        width="14"
        height="14"
        viewBox="0 0 20 20"
        fill="none"
        strokeWidth="1.6"
        strokeLinejoin="round"
      >
        <rect
          x="2"
          y="4.5"
          width="16"
          height="11"
          rx="1.5"
          fill={shape.markerFilled ? "currentColor" : "none"}
          stroke="currentColor"
        />
        <path
          d="M2.8 5.4 L10 10.8 L17.2 5.4"
          stroke={
            shape.markerFilled ? "var(--shape-fill, #fff)" : "currentColor"
          }
        />
      </svg>
    );
  if (shape.marker === "terminate")
    return (
      <svg width="16" height="16" viewBox="0 0 16 16">
        <circle cx="8" cy="8" r="6" fill="currentColor" />
      </svg>
    );
  if (shape.marker === "subprocess")
    return (
      <svg
        width="14"
        height="14"
        viewBox="0 0 14 14"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.4"
        aria-label={t("Sous-processus réduit")}
      >
        <rect x="1.5" y="1.5" width="11" height="11" rx="1.5" />
        <path d="M7 4.2 V9.8 M4.2 7 H9.8" />
      </svg>
    );
  if (shape.marker === "event-based")
    return (
      <svg
        width="20"
        height="20"
        viewBox="0 0 20 20"
        fill="none"
        stroke="currentColor"
      >
        <circle cx="10" cy="10" r="9" />
        <circle cx="10" cy="10" r="7" />
        <path d="M10 5 L15 9 L13 15 H7 L5 9 Z" />
      </svg>
    );
  if (Icon) {
    // Line-only symbols cannot be filled: they get a bolder stroke instead.
    const filled = shape.markerFilled && !LINE_SYMBOLS.has(shape.marker!);
    return (
      <Icon
        size={14}
        fill={filled ? "currentColor" : "none"}
        strokeWidth={shape.markerFilled && !filled ? 2.4 : 1.6}
      />
    );
  }
  if (shape.marker === "user") return <UserRound size={14} />;
  if (shape.marker === "service") return <Settings size={14} />;
  // Gateway symbols are drawn, not typed: thick strokes that scale with the diamond.
  if (shape.marker === "exclusive")
    return (
      <svg
        width="20"
        height="20"
        viewBox="0 0 20 20"
        fill="none"
        stroke="currentColor"
        strokeWidth="3.2"
        strokeLinecap="round"
      >
        <path d="M5 5 L15 15 M15 5 L5 15" />
      </svg>
    );
  if (shape.marker === "parallel")
    return (
      <svg
        width="20"
        height="20"
        viewBox="0 0 20 20"
        fill="none"
        stroke="currentColor"
        strokeWidth="3.2"
        strokeLinecap="round"
      >
        <path d="M10 3 V17 M3 10 H17" />
      </svg>
    );
  if (shape.marker === "inclusive")
    return (
      <svg
        width="20"
        height="20"
        viewBox="0 0 20 20"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.6"
      >
        <circle cx="10" cy="10" r="6.5" />
      </svg>
    );
  return null;
}
export function ShapeVisual({
  shape,
  style = {},
  size,
  selected = false,
  neutral,
}: {
  shape: ShapeDefinition;
  style?: ElementStyle;
  size?: { width: number; height: number };
  selected?: boolean;
  /** Set when `style` also carries colors that are not the occurrence's own. */
  neutral?: NeutralRoles;
}) {
  if (shape.visual)
    return (
      <NotationVisual
        shape={shape}
        style={style}
        size={size}
        selected={selected}
        neutral={neutral}
      />
    );
  const appearance = resolveShapeAppearance(shape, style);
  const { width: w, height: h } = size ?? shape.defaultSize;
  const sw = appearance.strokeWidth,
    inset = sw / 2;
  const shared = {
    className: neutralClassName(neutral ?? neutralRoles(shape, style)),
    fill: appearance.fill,
    stroke: appearance.stroke,
    strokeWidth: sw,
    strokeDasharray: style.dashed ? "5 4" : undefined,
    strokeLinejoin: "round" as const,
    vectorEffect: "non-scaling-stroke" as const,
  };
  const cut = Math.min(18, w * 0.18, h * 0.3);
  const outline =
    shape.kind === "ellipse" ? (
      <ellipse
        cx={w / 2}
        cy={h / 2}
        rx={w / 2 - inset}
        ry={h / 2 - inset}
        {...shared}
      />
    ) : shape.kind === "diamond" ? (
      <path
        d={`M${w / 2} ${inset} L${w - inset} ${h / 2} L${w / 2} ${h - inset} L${inset} ${h / 2}Z`}
        {...shared}
      />
    ) : shape.kind === "note" ? (
      <path
        d={`M${inset} ${inset} H${w - cut} L${w - inset} ${cut} V${h - inset} H${inset}Z`}
        {...shared}
      />
    ) : (
      <rect
        x={inset}
        y={inset}
        width={w - sw}
        height={h - sw}
        rx={shape.container ? 0 : Math.min(appearance.cornerRadius, h / 3)}
        {...shared}
      />
    );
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
      >
        {outline}
        {(shape.semanticType?.startsWith("bpmn:Intermediate") ||
          shape.semanticType === "bpmn:BoundaryEvent") && (
          <ellipse
            cx={w / 2}
            cy={h / 2}
            rx={Math.max(1, w / 2 - 6)}
            ry={Math.max(1, h / 2 - 6)}
            {...shared}
            fill="none"
          />
        )}
        {shape.kind === "note" && (
          <path
            d={`M${w - cut} ${inset} V${cut} H${w - inset}`}
            {...shared}
            fill="none"
          />
        )}
      </svg>
    </>
  );
}

/** Marker descriptors are supplied by the library, not by the studio or host. */
export function ShapeParameterMarkers({
  shape,
  node,
}: {
  shape: ShapeDefinition;
  node: DiagramNode;
}) {
  const { t } = useModelingLocale();
  const markers =
    shape.propertyMarkers?.filter((m) => node.properties[m.key] === m.value) ??
    [];
  if (!markers.length) return null;
  const icons = {
    loop: RotateCcw,
    parallel: Columns3,
    sequential: Rows3,
    compensation: ChevronsLeft,
  };
  return (
    <div
      className="sd-parameter-markers"
      aria-label={t("Marqueurs de comportement")}
    >
      {markers.map((m) => {
        const Icon = icons[m.icon];
        return (
          <span key={m.key} role="img" aria-label={m.label} title={m.label}>
            {m.icon === "parallel" ? (
              <svg
                width="14"
                height="14"
                viewBox="0 0 14 14"
                stroke="currentColor"
                strokeWidth="1.6"
              >
                <path d="M3 2 V12 M7 2 V12 M11 2 V12" />
              </svg>
            ) : m.icon === "sequential" ? (
              <svg
                width="14"
                height="14"
                viewBox="0 0 14 14"
                stroke="currentColor"
                strokeWidth="1.6"
              >
                <path d="M2 3 H12 M2 7 H12 M2 11 H12" />
              </svg>
            ) : m.icon === "compensation" ? (
              <svg
                width="16"
                height="14"
                viewBox="0 0 16 14"
                stroke="currentColor"
                fill="none"
              >
                <path d="M7 2 L1 7 L7 12 Z M14 2 L8 7 L14 12 Z" />
              </svg>
            ) : (
              <Icon size={14} />
            )}
          </span>
        );
      })}
    </div>
  );
}
