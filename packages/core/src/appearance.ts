import type { ElementStyle, ShapeDefinition } from "./model.js";

/** Scalengi's shared drawing vocabulary. Data only: reusable without React or a browser. */
export const scalengiPalette = Object.freeze({
  slate: Object.freeze({
    label: "Neutre",
    fill: "#ffffff",
    stroke: "#000000",
    textColor: "#404040",
  }),
  indigo: Object.freeze({
    label: "Iris",
    fill: "#f3f5ff",
    stroke: "#6e7daf",
    textColor: "#34426d",
  }),
  mint: Object.freeze({
    label: "Sauge",
    fill: "#eef8f3",
    stroke: "#5b8875",
    textColor: "#315b4b",
  }),
  amber: Object.freeze({
    label: "Sable",
    fill: "#fff7e9",
    stroke: "#a8834e",
    textColor: "#71562e",
  }),
  rose: Object.freeze({
    label: "Terre rose",
    fill: "#fff2ef",
    stroke: "#a87265",
    textColor: "#774d44",
  }),
  violet: Object.freeze({
    label: "Lavande",
    fill: "#f7f2fc",
    stroke: "#9577ad",
    textColor: "#604773",
  }),
});
export type ScalengiTone = keyof typeof scalengiPalette;
export const scalengiDesignTokens = Object.freeze({
  name: "Scalengi Atelier",
  accent: "#596ed6",
  ink: "#404040",
  cornerRadius: 10,
  strokeWidth: 1.5,
  fontSize: 12.5,
  fontWeight: 550,
  lineHeight: 1.4,
  edgeColor: "#000000",
  edgeWidth: 1.5,
  shadow: "0 2px 7px #0000000b",
});
export type ShapeAppearance = Pick<
  ElementStyle,
  "fill" | "stroke" | "textColor" | "strokeWidth"
> & {
  /** Color is opt-in for a documented notation, never a decorative default. */
  colorPolicy?: "neutral" | "notation";
  tone?: ScalengiTone;
  cornerRadius?: number;
};
/** Instance choices always take precedence; defaults never rewrite a saved document. */
export function resolveShapeAppearance(
  shape: ShapeDefinition,
  style: ElementStyle = {},
) {
  const appearance = shape.appearance;
  const notation = appearance?.colorPolicy === "notation";
  const tone =
    notation && appearance?.tone ? scalengiPalette[appearance.tone] : undefined;
  const neutral = scalengiPalette.slate;
  const transparent =
    (appearance?.fill ?? shape.visual?.fill) === "transparent";
  return {
    fill: transparent
      ? "transparent"
      : notation
        ? (appearance?.fill ?? tone?.fill ?? shape.visual?.fill ?? neutral.fill)
        : neutral.fill,
    stroke: notation
      ? (appearance?.stroke ?? tone?.stroke ?? shape.color)
      : neutral.stroke,
    textColor: notation
      ? (appearance?.textColor ?? tone?.textColor ?? neutral.textColor)
      : neutral.textColor,
    strokeWidth:
      appearance?.strokeWidth ??
      (shape.semanticType === "bpmn:EndEvent"
        ? 3.5
        : scalengiDesignTokens.strokeWidth),
    cornerRadius: appearance?.cornerRadius ?? scalengiDesignTokens.cornerRadius,
    fontSize: scalengiDesignTokens.fontSize,
    ...style,
  };
}
