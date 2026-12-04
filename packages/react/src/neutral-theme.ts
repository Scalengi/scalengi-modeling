import {
  resolveShapeAppearance,
  scalengiPalette,
  type ElementStyle,
  type ShapeDefinition,
} from "@scalengi/modeling-core";

const { slate } = scalengiPalette;

/** Canvas-only values; documents and exports keep the resolved neutral colors. */
export const neutralCss = {
  fill: `var(--sd-neutral-fill, ${slate.fill})`,
  stroke: `var(--sd-neutral-stroke, ${slate.stroke})`,
  text: `var(--sd-neutral-text, ${slate.textColor})`,
};

/**
 * Which colors of an occurrence are presentation defaults that follow the host
 * theme. `explicit` holds only the occurrence's saved choices. Text follows the
 * theme with its surface, so a chosen light fill never receives light text.
 */
export function neutralRoles(
  shape: ShapeDefinition,
  explicit: ElementStyle = {},
) {
  const neutral = shape.appearance?.colorPolicy !== "notation";
  const fill =
    neutral &&
    explicit.fill === undefined &&
    resolveShapeAppearance(shape, explicit).fill !== "transparent";
  return {
    fill,
    stroke: neutral && explicit.stroke === undefined,
    text: fill && explicit.textColor === undefined,
  };
}
export type NeutralRoles = ReturnType<typeof neutralRoles>;

/** Stylesheet classes, so interaction rules such as the selection halo still win. */
export function neutralClassName(roles: NeutralRoles) {
  return (
    [roles.fill ? "sd-themed-fill" : "", roles.stroke ? "sd-themed-stroke" : ""]
      .filter(Boolean)
      .join(" ") || undefined
  );
}
