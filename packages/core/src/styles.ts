import { ModelingError } from "./diagnostics.js";
import type { DiagramDocument, ElementStyle } from "./model.js";
const colors = new Set(["fill", "stroke", "textColor"]);
export function validateStyle(value: unknown): asserts value is ElementStyle {
  if (typeof value !== "object" || value === null || Array.isArray(value))
    throw new ModelingError("core.invalid-style", "Style invalide");
  for (const [key, entry] of Object.entries(value)) {
    if (colors.has(key)) {
      if (typeof entry !== "string" || !/^#[0-9a-f]{6}$/i.test(entry))
        throw new ModelingError("core.invalid-color", "Couleur invalide");
    } else if (
      key === "strokeWidth" ||
      key === "fontSize" ||
      key === "opacity"
    ) {
      const limits =
        key === "opacity" ? [0, 1] : key === "fontSize" ? [8, 96] : [0, 12];
      if (
        typeof entry !== "number" ||
        !Number.isFinite(entry) ||
        entry < limits[0]! ||
        entry > limits[1]!
      )
        throw new ModelingError(
          "core.invalid-style-value",
          "Valeur de style invalide",
        );
    } else if (["dashed", "bold", "italic", "animated"].includes(key)) {
      if (typeof entry !== "boolean")
        throw new ModelingError(
          "core.invalid-boolean-style",
          "Style booléen invalide",
        );
    } else if (key === "textAlign") {
      if (!["left", "center", "right"].includes(String(entry)))
        throw new ModelingError(
          "core.invalid-alignment",
          "Alignement invalide",
        );
    } else if (key === "routing") {
      if (!["smoothstep", "straight", "default"].includes(String(entry)))
        throw new ModelingError("core.invalid-routing", "Tracé invalide");
    } else
      throw new ModelingError("core.unknown-style", "Style inconnu : {key}", {
        key,
      });
  }
}
export function setElementStyle(
  document: DiagramDocument,
  id: string,
  patch: ElementStyle,
): DiagramDocument {
  validateStyle(patch);
  return {
    ...document,
    nodes: document.nodes.map((n) =>
      n.id === id ? { ...n, style: { ...n.style, ...patch } } : n,
    ),
    edges: document.edges.map((e) =>
      e.id === id ? { ...e, style: { ...e.style, ...patch } } : e,
    ),
  };
}
