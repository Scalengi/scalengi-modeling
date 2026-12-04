import { useEffect, useRef, useState } from "react";
import type { ComponentProps, CSSProperties } from "react";

/** Shared menu feedback; leaves item geometry, icons and click behavior untouched. */
export function AnimatedMenu({
  children,
  className = "",
  ...props
}: Omit<
  ComponentProps<"div">,
  | "onPointerOver"
  | "onPointerLeave"
  | "onFocusCapture"
  | "onBlurCapture"
  | "onScrollCapture"
>) {
  const root = useRef<HTMLDivElement>(null);
  const active = useRef<HTMLElement | null>(null);
  const [highlight, setHighlight] = useState<CSSProperties>({ opacity: 0 });
  function measure() {
    const container = root.current;
    const item = active.current;
    if (
      !container ||
      !item ||
      !container.contains(item) ||
      item.matches(":disabled, [aria-disabled=true]")
    ) {
      setHighlight((previous) => ({ ...previous, opacity: 0 }));
      return;
    }
    const bounds = container.getBoundingClientRect();
    const target = item.getBoundingClientRect();
    setHighlight({
      opacity: 1,
      width: target.width,
      height: target.height,
      borderRadius: getComputedStyle(item).borderRadius,
      transform: `translate(${target.left - bounds.left - container.clientLeft + container.scrollLeft}px, ${target.top - bounds.top - container.clientTop + container.scrollTop}px)`,
    });
  }
  function select(target: EventTarget | null) {
    const item =
      target instanceof Element
        ? target.closest<HTMLElement>("[data-menu-item]")
        : null;
    active.current = item && root.current?.contains(item) ? item : null;
    measure();
  }
  useEffect(() => {
    const container = root.current;
    if (!container) return;
    const observer = new ResizeObserver(measure);
    observer.observe(container);
    return () => observer.disconnect();
  }, []);
  return (
    <div
      {...props}
      ref={root}
      className={`sd-animated-menu ${className}`}
      onPointerOver={(event) => {
        if (event.pointerType !== "touch") select(event.target);
      }}
      onPointerLeave={() => select(document.activeElement)}
      onFocusCapture={(event) => select(event.target)}
      onBlurCapture={(event) => select(event.relatedTarget)}
      onScrollCapture={measure}
    >
      <span
        className="sd-menu-highlight"
        aria-hidden="true"
        style={highlight}
      />
      {children}
    </div>
  );
}
