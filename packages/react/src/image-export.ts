import { toSvg, toPng } from "html-to-image";
import { prepareExportRendering } from "./export-rendering.js";
import type { DiagramDocument } from "@scalengi/modeling-core";
type Box = { left: number; top: number; right: number; bottom: number };
/** White space around the diagram. */
const MARGIN = 64;
/** Smallest side of the content, for an empty or tiny diagram. */
const SMALLEST = 100;

const around = (boxes: readonly Box[]): Box | undefined =>
  boxes.length
    ? boxes.reduce((a, b) => ({
        left: Math.min(a.left, b.left),
        top: Math.min(a.top, b.top),
        right: Math.max(a.right, b.right),
        bottom: Math.max(a.bottom, b.bottom),
      }))
    : undefined;

/** Shapes and bend points, known before anything is drawn. */
function documentBox(document: DiagramDocument): Box | undefined {
  return around([
    ...document.nodes.map(({ position, size }) => ({
      left: position.x,
      top: position.y,
      right: position.x + size.width,
      bottom: position.y + size.height,
    })),
    ...document.edges.flatMap((edge) =>
      (edge.waypoints ?? []).map(({ x, y }) => ({
        left: x,
        top: y,
        right: x,
        bottom: y,
      })),
    ),
  ]);
}

/** Drawn outside the shapes: links, their texts, and texts moved by hand. */
const OUTSIDE =
  ".sd-card-content, .sd-notation-caption, .react-flow__edge-path, .react-flow__edge-textwrapper, .sd-end-labels";

/** What the canvas really draws, in diagram coordinates. */
function drawnBox(element: HTMLElement): Box | undefined {
  // The layer starts at the diagram's origin and carries the zoom.
  const origin = element.getBoundingClientRect();
  const scale = origin.width / element.offsetWidth;
  if (!scale || !Number.isFinite(scale)) return undefined;
  return around(
    [...element.querySelectorAll(OUTSIDE)].flatMap((part) => {
      const box = part.getBoundingClientRect();
      if (!box.width && !box.height) return [];
      return {
        left: (box.left - origin.left) / scale,
        top: (box.top - origin.top) / scale,
        right: (box.right - origin.left) / scale,
        bottom: (box.bottom - origin.top) / scale,
      };
    }),
  );
}

function options(content: Box | undefined) {
  const box = content ?? { left: 0, top: 0, right: 0, bottom: 0 };
  const x = Math.floor(box.left) - MARGIN;
  const y = Math.floor(box.top) - MARGIN;
  const width =
    Math.max(SMALLEST, Math.ceil(box.right) - x - MARGIN) + 2 * MARGIN;
  const height =
    Math.max(SMALLEST, Math.ceil(box.bottom) - y - MARGIN) + 2 * MARGIN;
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
/**
 * White behind the whole SVG. The background of the captured layer moves with
 * its content, so it does not cover the image; PNG gets its own from the canvas.
 */
function onWhite(url: string): string {
  const end = encodeURIComponent(">");
  const start = url.indexOf(end) + end.length;
  const rect = '<rect width="100%" height="100%" fill="#ffffff"/>';
  return url.slice(0, start) + encodeURIComponent(rect) + url.slice(start);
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
  const planned = documentBox(document);
  options(planned);
  const element = viewport(root);
  const restoreRendering = await prepareExportRendering(element);
  pending.set(element, (pending.get(element) ?? 0) + 1);
  element.classList.add("sd-exporting");
  try {
    const drawn = drawnBox(element);
    const imageOptions = options(
      around([planned, drawn].filter((box) => box !== undefined)),
    );
    return format === "svg"
      ? onWhite(await toSvg(element, imageOptions))
      : await toPng(element, imageOptions);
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
