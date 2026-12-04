/** Public host preference wins locally; standalone consumers still follow their system. */
export function reducedMotion(element?: Element | null): boolean {
  const preference = (element ?? document.documentElement)
    .closest("[data-motion]")
    ?.getAttribute("data-motion");
  if (preference === "full") return false;
  if (preference === "reduced") return true;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}
