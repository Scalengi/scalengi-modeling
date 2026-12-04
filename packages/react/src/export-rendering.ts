import { flushSync } from "react-dom";

type Renderer = { set: (exporting: boolean) => void; pending: number };
const renderers = new WeakMap<HTMLElement, Renderer>();

export function registerExportRenderer(
  root: HTMLElement,
  set: Renderer["set"],
) {
  const renderer = { set, pending: 0 };
  renderers.set(root, renderer);
  return () => {
    if (renderers.get(root) === renderer) renderers.delete(root);
  };
}

/** Image capture temporarily mounts the entire canvas, including offscreen nodes. */
export async function prepareExportRendering(viewport: HTMLElement) {
  const root = viewport.closest<HTMLElement>(".sd-editor");
  const renderer = root && renderers.get(root);
  if (!renderer) return () => {};
  renderer.pending++;
  flushSync(() => renderer.set(true));
  // Let ResizeObserver measure mounted shapes and their handles before cloning.
  await new Promise<void>((resolve) =>
    requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
  );
  return () => {
    renderer.pending--;
    if (renderer.pending === 0) renderer.set(false);
  };
}
