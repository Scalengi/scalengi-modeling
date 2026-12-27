import { useLayoutEffect, type RefObject } from "react";

/**
 * Ends a text too long for its shape on a whole line, with an ellipsis,
 * instead of cutting its last line at the outline. The complete text stays in
 * the tooltip and in the properties. Only texts that may be too long are
 * measured, so a large diagram opens as fast as before.
 */
export function useClampedLabel(
  label: RefObject<HTMLElement | null>,
  {
    text,
    width,
    height,
    fontSize,
    enabled,
  }: {
    text: string;
    width: number;
    height: number;
    fontSize: number;
    enabled: boolean;
  },
) {
  useLayoutEffect(() => {
    const element = label.current;
    const content = element?.parentElement;
    if (!element || !content) return;
    element.classList.remove("sd-clamped");
    element.removeAttribute("title");
    // Upper bound of the space the text may take, one em per character.
    const lines = text
      .split(/\r?\n/)
      .reduce(
        (n, line) =>
          n + Math.max(1, Math.ceil((line.length * fontSize) / width)),
        0,
      );
    if (!enabled || lines * fontSize * 1.4 < height * 0.4) return;
    const style = getComputedStyle(content);
    if (style.overflowY !== "hidden" || !content.clientHeight) return;
    if (content.scrollHeight <= content.clientHeight + 1) return;
    let room =
      content.clientHeight -
      parseFloat(style.paddingTop) -
      parseFloat(style.paddingBottom);
    for (const other of content.children)
      if (other !== element) room -= (other as HTMLElement).offsetHeight;
    const line = parseFloat(style.lineHeight) || fontSize * 1.4;
    element.style.setProperty(
      "--label-lines",
      String(Math.max(1, Math.floor(room / line + 0.05))),
    );
    element.classList.add("sd-clamped");
    element.title = text;
  }, [label, text, width, height, fontSize, enabled]);
}
