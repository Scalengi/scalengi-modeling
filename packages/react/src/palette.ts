import type { ShapeRegistry } from "@scalengi/modeling-core";

/** Undefined preserves the standalone editor; [] deliberately offers no creation family. */
export function paletteLibraries(
  registry: ShapeRegistry,
  selected?: readonly string[],
): string[] {
  const available = [
    ...new Set(
      [...registry.values()]
        .filter((shape) => !shape.paletteHidden)
        .map((shape) => shape.id.split(":")[0])
        .filter((id): id is string => Boolean(id)),
    ),
  ];
  return selected === undefined
    ? available
    : available.filter((id) => selected.includes(id));
}

/** Creation choices; shape definitions and the rendering registry remain unchanged. */
export function paletteShapes(
  registry: ShapeRegistry,
  selected?: readonly string[],
) {
  const libraries = paletteLibraries(registry, selected);
  return [...registry.values()].filter((shape) =>
    libraries.includes(shape.id.split(":")[0] ?? ""),
  );
}
