import { toSvg, toPng } from "html-to-image";
import { prepareExportRendering } from "./export-rendering.js";
import type { DiagramDocument } from "@scalengi/modeling-core";
function options(document: DiagramDocument) {
  const nodes = document.nodes;
  const x = Math.min(0, ...nodes.map((n) => n.position.x)) - 64;
  const y = Math.min(0, ...nodes.map((n) => n.position.y)) - 64;
  const width =
    Math.max(100, ...nodes.map((n) => n.position.x + n.size.width)) - x + 64;
  const height =
    Math.max(100, ...nodes.map((n) => n.position.y + n.size.height)) - y + 64;
  if (width * height > 32_000_000 || width > 16384 || height > 16384)
    throw new Error("Diagramme trop grand pour un export image unique.");
  return {
    width,
    height,
    pixelRatio: 1,
    backgroundColor: "#ffffff",
    style: { transform: `translate(${-x}px, ${-y}px) scale(1)` },
    filter: (node: HTMLElement) =>
      !node.classList?.contains("sd-element-decorations") &&
      !node.classList?.contains("sd-selection-outline") &&
      !node.classList?.contains("react-flow__handle") &&
      !node.classList?.contains("sd-quick-zone") &&
      !node.classList?.contains("sd-quick-palette") &&
      !node.classList?.contains("sd-resize-control"),
  };
}
function viewport(root: HTMLElement): HTMLElement {
  const element = root.querySelector<HTMLElement>(".react-flow__viewport");
  if (!element) throw new Error("Canevas introuvable");
  return element;
}
const pending = new WeakMap<HTMLElement, number>();
async function capture(
  root: HTMLElement,
  document: DiagramDocument,
  format: "svg" | "png",
) {
  // Check image bounds before mounting a potentially very large document.
  const imageOptions = options(document);
  const element = viewport(root);
  const restoreRendering = await prepareExportRendering(element);
  pending.set(element, (pending.get(element) ?? 0) + 1);
  element.classList.add("sd-exporting");
  try {
    return await (format === "svg" ? toSvg : toPng)(element, imageOptions);
  } finally {
    restoreRendering();
    const count = (pending.get(element) ?? 1) - 1;
    if (count === 0) {
      pending.delete(element);
      element.classList.remove("sd-exporting");
    } else pending.set(element, count);
  }
}
/** Exports the actual package rendering, including host custom renderers. SVG uses foreignObject. */
export function exportDiagramSvg(root: HTMLElement, document: DiagramDocument) {
  return capture(root, document, "svg");
}
export function exportDiagramPng(root: HTMLElement, document: DiagramDocument) {
  return capture(root, document, "png");
}
