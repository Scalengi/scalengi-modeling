import { useEffect, type RefObject } from "react";

/**
 * The browser drops the focus when the focused element disappears: a deleted
 * shape, a text field closed by Enter. The editor then takes it back, so its
 * shortcuts (undo first) go on working without a click on the canvas. It never
 * takes the focus from another element.
 */
export function useKeepFocus(root: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const element = root.current;
    if (!element) return;
    const page = element.ownerDocument;
    let focused: Element | null = null;
    const inside = (event: Event) =>
      event.composedPath().includes(element)
        ? (event.composedPath()[0] as Element)
        : null;
    const onFocus = (event: Event) => (focused = inside(event));
    // A click elsewhere on the page also leaves the editor.
    const onPress = (event: Event) => {
      if (!inside(event)) focused = null;
    };
    page.addEventListener("focusin", onFocus, true);
    page.addEventListener("pointerdown", onPress, true);
    const observer = new MutationObserver(() => {
      if (!focused || focused.isConnected) return;
      focused = null;
      if (!page.activeElement || page.activeElement === page.body)
        element.focus({ preventScroll: true });
    });
    observer.observe(element, { childList: true, subtree: true });
    return () => {
      observer.disconnect();
      page.removeEventListener("focusin", onFocus, true);
      page.removeEventListener("pointerdown", onPress, true);
    };
  }, [root]);
}
