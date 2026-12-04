import { reducedMotion } from "./motion.js";
import {
  cloneElement,
  isValidElement,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type HTMLAttributes,
  type ComponentPropsWithRef,
} from "react";

/** Short presence and size transitions; closed content immediately stops receiving input. */
export function AnimatedSurface({
  open = true,
  asChild = false,
  layoutKey,
  className = "",
  children,
  ...attributes
}: HTMLAttributes<HTMLDivElement> & {
  open?: boolean;
  layoutKey?: string;
  asChild?: boolean;
}) {
  const [retained, setRetained] = useState(open);
  const ref = useRef<HTMLDivElement>(null);
  const previous = useRef<{
    open: boolean;
    width: number;
    height: number;
  } | null>(null);
  const interrupted = useRef<{
    width: number;
    height: number;
    opacity: string;
    transform: string;
  } | null>(null);
  useEffect(() => {
    if (open) setRetained(true);
  }, [open]);
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const { width, height } = element.getBoundingClientRect();
    const before = previous.current;
    const current = interrupted.current;
    interrupted.current = null;
    previous.current = { open, width, height };
    if (reducedMotion(element)) {
      if (!open) setRetained(false);
      return;
    }
    const frames: Keyframe[] = !open
      ? [
          {
            opacity: current?.opacity ?? 1,
            transform: current?.transform ?? "translateY(0) scale(1)",
          },
          {
            opacity: current?.opacity ?? 0,
            transform: current?.transform ?? "translateY(8px) scale(.95)",
          },
        ]
      : !before?.open
        ? [
            { opacity: 0, transform: "translateY(8px) scale(.95)" },
            { opacity: 1, transform: "translateY(0) scale(1)" },
          ]
        : [
            {
              width: `${current?.width ?? before.width}px`,
              height: `${current?.height ?? before.height}px`,
            },
            { width: `${width}px`, height: `${height}px` },
          ];
    const resizing =
      open &&
      before?.open &&
      (before.width !== width || before.height !== height);
    if (resizing) element.dataset.resizing = "";
    const animation = element.animate(frames, {
      duration: open ? 300 : 200,
      easing: "cubic-bezier(.25,.1,.25,1)",
    });
    animation.onfinish = () => {
      delete element.dataset.resizing;
      if (!open) setRetained(false);
    };
    return () => {
      if (animation.playState === "running") {
        const bounds = element.getBoundingClientRect();
        const appearance = getComputedStyle(element);
        interrupted.current = {
          width: bounds.width,
          height: bounds.height,
          opacity: appearance.opacity,
          transform: appearance.transform,
        };
      }
      animation.cancel();
      delete element.dataset.resizing;
    };
  }, [open, layoutKey]);
  if (!open && !retained) return null;
  const motion = {
    ...attributes,
    ref,
    inert: !open,
    "aria-hidden": !open || undefined,
  } as const;
  if (asChild) {
    if (
      !isValidElement<ComponentPropsWithRef<"div">>(children) ||
      children.type !== "div"
    )
      throw new Error("AnimatedSurface asChild attend un unique div.");
    return cloneElement(children, {
      ...motion,
      className: `sd-animated-surface ${children.props.className ?? ""} ${className}`,
    });
  }
  return (
    <div {...motion} className={`sd-animated-surface ${className}`}>
      {children}
    </div>
  );
}
