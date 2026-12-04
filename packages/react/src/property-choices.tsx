import { useStableCallbacks } from "./stable-callbacks.js";
import { useModelingLocale } from "./i18n.js";
import { useId, useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

export type PropertyChoice = {
  value: string;
  label: string;
  description: string;
  glyph?: ReactNode;
};
function Choice({
  option,
  selected,
  onChange,
}: {
  option: PropertyChoice;
  selected: boolean;
  onChange: () => void;
}) {
  const { t, locale } = useModelingLocale();
  const id = useId();
  const ref = useRef<HTMLButtonElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [position, setPosition] = useState<{
    left: number;
    top: number;
    below: boolean;
    backgroundColor: string;
    color: string;
    borderColor: string;
  } | null>(null);
  useEffect(() => () => clearTimeout(timer.current), []);
  const open = position !== null;
  // Stable, so the listeners below follow `open` only.
  const { reposition } = useStableCallbacks({ reposition: () => show() });
  useEffect(() => {
    if (!open) return;
    const dismiss = () => setPosition(null);
    const onScroll = () => {
      if (window.document.activeElement === ref.current) reposition();
      else dismiss();
    };
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", dismiss);
    return () => {
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", dismiss);
    };
  }, [open, reposition]);
  function hide() {
    clearTimeout(timer.current);
    setPosition(null);
  }
  function show() {
    clearTimeout(timer.current);
    const b = ref.current?.getBoundingClientRect();
    if (!b) return;
    if (b.bottom < 0 || b.top > window.innerHeight) {
      setPosition(null);
      return;
    }
    const theme = getComputedStyle(
      ref.current!.closest(".sd-workbench") ?? ref.current!,
    );
    setPosition({
      backgroundColor: theme.backgroundColor,
      color: theme.color,
      borderColor: theme.getPropertyValue("--sd-border"),
      left: Math.max(
        8,
        Math.min(window.innerWidth - 248, b.x + b.width / 2 - 120),
      ),
      top: b.top < 90 ? b.bottom + 8 : b.top - 8,
      below: b.top < 90,
    });
  }
  return (
    <>
      <button
        ref={ref}
        type="button"
        aria-label={t(option.label)}
        aria-pressed={selected}
        aria-describedby={id}
        onMouseEnter={() => {
          timer.current = setTimeout(show, 300);
        }}
        onMouseLeave={() => {
          if (window.document.activeElement !== ref.current) hide();
        }}
        onFocus={show}
        onBlur={hide}
        onKeyDown={(event) => {
          if (event.key === "Escape" && position) {
            event.stopPropagation();
            hide();
          }
        }}
        onClick={() => {
          hide();
          onChange();
        }}
      >
        {option.glyph && (
          <span className="sd-property-choice-glyph" aria-hidden="true">
            {option.glyph}
          </span>
        )}
        <span className="sd-property-choice-name">{t(option.label)}</span>
        <span id={id} className="sd-sr-only">
          {t(option.description)}
        </span>
      </button>
      {position &&
        createPortal(
          <div
            className="sd-property-tooltip"
            role="tooltip"
            lang={locale}
            data-below={position.below}
            style={{
              left: position.left,
              top: position.top,
              color: position.color,
              backgroundColor: position.backgroundColor,
              borderColor: position.borderColor,
            }}
          >
            <strong>{t(option.label)}</strong>
            {t(option.description)}
          </div>,
          window.document.body,
        )}
    </>
  );
}
export function PropertyChoices({
  label,
  value,
  options,
  onChange,
  compact = false,
  columns,
  iconOnly = false,
}: {
  label: string;
  value: string;
  options: readonly PropertyChoice[];
  onChange: (value: string) => void;
  compact?: boolean;
  columns?: number;
  iconOnly?: boolean;
}) {
  const { t } = useModelingLocale();
  return (
    <div
      className={`sd-property-choices${compact ? " is-compact" : ""}${iconOnly ? " is-icon-only" : ""}`}
      role="group"
      style={{
        gridTemplateColumns: `repeat(${Math.min(options.length, columns ?? (compact ? 4 : 3))}, minmax(0, 1fr))`,
      }}
      aria-label={t(label)}
      onKeyDown={(event) => {
        if (
          ![
            "ArrowLeft",
            "ArrowRight",
            "ArrowUp",
            "ArrowDown",
            "Home",
            "End",
          ].includes(event.key)
        )
          return;
        const buttons = [
          ...event.currentTarget.querySelectorAll<HTMLButtonElement>(
            "button:not(:disabled)",
          ),
        ];
        const index = buttons.indexOf(event.target as HTMLButtonElement);
        if (index < 0 || !buttons.length) return;
        event.preventDefault();
        const next =
          event.key === "Home"
            ? 0
            : event.key === "End"
              ? buttons.length - 1
              : (index +
                  (["ArrowLeft", "ArrowUp"].includes(event.key) ? -1 : 1) +
                  buttons.length) %
                buttons.length;
        buttons[next]?.focus();
      }}
    >
      {options.map((option) => (
        <Choice
          key={option.value}
          option={option}
          selected={option.value === value}
          onChange={() => onChange(option.value)}
        />
      ))}
    </div>
  );
}
