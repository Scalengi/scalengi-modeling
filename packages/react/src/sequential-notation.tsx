import type { ReactNode, SVGProps } from "react";
import type { ShapeDefinition } from "@scalengi/modeling-core";

type Frame = NonNullable<ShapeDefinition["visual"]>["frame"];
type Shared = SVGProps<SVGPathElement> & SVGProps<SVGRectElement>;

/** Filled marks (arrowheads) take the resolved outline colour. */
const filled = { style: { fill: "var(--notation-stroke)" }, stroke: "none" };

/**
 * GRAFCET symbols (IEC 60848:2013), drawn from the node bounds.
 *
 * - Step: a square; initial step: double square; macro-step: top and bottom
 *   edges doubled; encapsulating step: the four corners cut by a diagonal.
 * - Transition: a bar across the vertical link, which crosses the whole node
 *   so the links above and below meet it without a gap.
 * - Junctions: one line (OR) or two parallel lines (AND).
 * - Action: a rectangle, with its qualifier drawn outside the box: a
 *   condition line on top, an arrow for stored actions, a marked line for
 *   actions on event, a double frame for a forcing order.
 */
export function sequentialFrame(
  frame: Frame,
  w: number,
  h: number,
  sw: number,
  shared: Shared,
  /** Palette pictogram: frames with no outline get a recognisable mark. */
  glyph = false,
): { outline: ReactNode; detail?: ReactNode } | undefined {
  const x = sw / 2,
    y = sw / 2,
    right = w - x,
    bottom = h - y;
  const box = (inset = 0) => (
    <rect
      x={x + inset}
      y={y + inset}
      width={Math.max(1, w - sw - inset * 2)}
      height={Math.max(1, h - sw - inset * 2)}
      {...shared}
      fill={inset ? "none" : shared.fill}
    />
  );
  // Inner frame of the initial step and of the forcing order.
  const gap = Math.max(3, Math.min(6, Math.min(w, h) * 0.1));
  const corners = (inset: number) => {
    const c = Math.max(5, Math.min(w, h) * 0.24);
    const l = x + inset,
      t = y + inset,
      r = right - inset,
      b = bottom - inset;
    return (
      <path
        d={`M${l + c} ${t} L${l} ${t + c} M${r - c} ${t} L${r} ${t + c} M${l + c} ${b} L${l} ${b - c} M${r - c} ${b} L${r} ${b - c}`}
      />
    );
  };
  // Qualifier line drawn above or below the action box, near its left edge.
  const stem = Math.min(14, w / 4);
  const rise = 16;
  switch (frame) {
    case "step":
      return { outline: box() };
    case "initial-step":
      return { outline: box(), detail: box(gap) };
    case "macro-step":
      return {
        outline: box(),
        detail: (
          <path d={`M${x} ${gap} H${right} M${x} ${h - gap} H${right}`} />
        ),
      };
    case "encapsulating-step":
      return { outline: box(), detail: corners(0) };
    case "initial-encapsulating-step":
      return {
        outline: box(),
        detail: (
          <>
            {box(gap)}
            {corners(gap)}
          </>
        ),
      };
    case "transition":
    case "source-transition":
    case "sink-transition": {
      const top = frame === "source-transition" ? h / 2 : 0;
      const end = frame === "sink-transition" ? h / 2 : h;
      return {
        outline: (
          <path
            d={`M${w / 2} ${top} V${end}`}
            {...shared}
            fill="none"
            strokeDasharray={undefined}
          />
        ),
        detail: (
          <path
            d={`M${x} ${h / 2} H${right}`}
            strokeWidth={Math.max(3, sw * 2)}
            strokeLinecap="butt"
          />
        ),
      };
    }
    case "single-junction":
      return {
        outline: <path d={`M${0} ${h / 2} H${w}`} {...shared} fill="none" />,
      };
    case "double-junction":
      return {
        outline: (
          <path
            d={`M${0} ${h / 2 - 2.5} H${w} M${0} ${h / 2 + 2.5} H${w}`}
            {...shared}
            fill="none"
          />
        ),
      };
    case "action":
      return { outline: box() };
    case "forcing-order":
      return { outline: box(), detail: box(gap) };
    case "conditional-action":
      return {
        outline: box(),
        detail: <path d={`M${stem} ${y} V${-rise}`} />,
      };
    case "event-action":
      // The line carries a filled mark: the action is stored on an event.
      return {
        outline: box(),
        detail: (
          <>
            <path d={`M${stem} ${y} V${-rise}`} />
            <path d={`M${stem} ${-rise} l-6 3.5 l6 3.5Z`} {...filled} />
          </>
        ),
      };
    case "activation-action":
      // Stored on activation of the step: an arrow pointing up.
      return {
        outline: box(),
        detail: (
          <>
            <path d={`M${stem} ${y} V${-rise + 6}`} />
            <path d={`M${stem} ${-rise} l-4 7 h8Z`} {...filled} />
          </>
        ),
      };
    case "deactivation-action":
      // Stored on deactivation: an arrow pointing down, under the box.
      return {
        outline: box(),
        detail: (
          <>
            <path d={`M${stem} ${bottom} V${h + rise - 6}`} />
            <path d={`M${stem} ${h + rise} l-4 -7 h8Z`} {...filled} />
          </>
        ),
      };
    case "reference": {
      // Renvoi: the oriented link ends on an arrow named after the step.
      const head = Math.min(10, h / 3);
      return {
        outline: (
          <path d={`M${w / 2} 0 V${h - head}`} {...shared} fill="none" />
        ),
        detail: (
          <path
            d={`M${w / 2 - head * 0.6} ${h - head} H${w / 2 + head * 0.6} L${w / 2} ${h}Z`}
            {...filled}
          />
        ),
      };
    }
    case "frame":
      return { outline: box() };
    case "quotation":
      return {
        detail: glyph ? (
          <path
            d={`M${w * 0.3} ${h * 0.3} l-6 ${h * 0.2} l6 ${h * 0.2} M${w * 0.38} ${h * 0.3} l-6 ${h * 0.2} l6 ${h * 0.2} M${w * 0.62} ${h * 0.3} l6 ${h * 0.2} l-6 ${h * 0.2} M${w * 0.7} ${h * 0.3} l6 ${h * 0.2} l-6 ${h * 0.2}`}
          />
        ) : undefined,
        outline: (
          <rect
            x={0}
            y={0}
            width={w}
            height={h}
            fill="transparent"
            stroke="none"
          />
        ),
      };
    default:
      return undefined;
  }
}
