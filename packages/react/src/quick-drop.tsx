import { useModelingLocale } from "./i18n.js";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { focusMenuItem, moveMenuFocus } from "./menu-keyboard.js";
import { BookOpen } from "lucide-react";
import type { ShapeDefinition } from "@scalengi/modeling-core";
import { ShapeGlyph } from "./shape.js";

export type QuickDrop = {
  sourceId: string;
  /** Diagram point where the new shape is centred. */
  point: { x: number; y: number };
  /** Same point relative to the editor box, where the palette opens. */
  at: { x: number; y: number };
};

export type QuickPickerClose = "pick" | "escape" | "away" | "button";

/**
 * Short list of shapes of the same family, then the whole library with a
 * search. Shared by the quick-add arrows and by a link released on empty
 * canvas. Arrow keys, Home and End move between shapes, ArrowDown leaves the
 * search for the shapes, Escape closes.
 */
export function QuickShapePicker({
  family,
  shapes,
  onPick,
  onClose,
  className,
  style,
  label,
  focusFirst = false,
  closeOnPressAway = false,
  isolate = false,
}: {
  family: string;
  shapes: readonly ShapeDefinition[];
  onPick: (shapeId: string) => void;
  onClose: (reason: QuickPickerClose) => void;
  className: string;
  style?: CSSProperties;
  label: string;
  /** Opened from the keyboard: the focus goes to the first shape. */
  focusFirst?: boolean;
  closeOnPressAway?: boolean;
  /** Keeps clicks and presses away from the canvas below. */
  isolate?: boolean;
}) {
  const { t } = useModelingLocale();
  const [all, setAll] = useState(false);
  const [query, setQuery] = useState("");
  const root = useRef<HTMLDivElement>(null);
  const group = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (focusFirst) focusMenuItem(group.current, "first");
  }, [focusFirst]);
  useEffect(() => {
    if (!closeOnPressAway) return;
    const away = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) onClose("away");
    };
    window.addEventListener("pointerdown", away, true);
    return () => window.removeEventListener("pointerdown", away, true);
  }, [closeOnPressAway, onClose]);
  const choices = all
    ? shapes.filter(
        (s) =>
          !s.paletteHidden &&
          !s.container &&
          t(s.title).toLocaleLowerCase().includes(query.toLocaleLowerCase()),
      )
    : shapes
        .filter(
          (s) =>
            !s.paletteHidden && !s.container && s.id.startsWith(`${family}:`),
        )
        .slice(0, 4);
  const stop = isolate
    ? (event: { stopPropagation: () => void }) => event.stopPropagation()
    : undefined;
  return (
    <div
      ref={root}
      className={`sd-quick-palette ${className} nodrag nopan nowheel${all ? " is-expanded" : ""}`}
      style={style}
      role="dialog"
      aria-label={label}
      onClick={stop}
      onPointerDown={stop}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.preventDefault();
          e.stopPropagation();
          onClose("escape");
        }
      }}
    >
      {all && (
        <div className="sd-quick-search">
          <input
            aria-label={t("Chercher une forme")}
            placeholder={t("Rechercher une forme…")}
            value={query}
            autoFocus
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                focusMenuItem(group.current, "first");
              }
            }}
          />
          <button
            type="button"
            aria-label={t("Fermer les choix")}
            onClick={() => onClose("button")}
          >
            ×
          </button>
        </div>
      )}
      <div
        ref={group}
        className="sd-quick-shapes"
        role="group"
        aria-label={t("Formes proposées")}
        onKeyDown={(e) => {
          moveMenuFocus(e);
        }}
      >
        {choices.map((shape) => (
          <button
            key={shape.id}
            data-menu-item=""
            type="button"
            title={t(shape.title)}
            aria-label={t("Ajouter {0}", { "0": t(shape.title) })}
            onClick={() => onPick(shape.id)}
          >
            <ShapeGlyph shape={shape} />
          </button>
        ))}
        {!all && (
          <button
            data-menu-item=""
            type="button"
            title={t("Toute la bibliothèque")}
            aria-label={t("Toute la bibliothèque")}
            onClick={() => setAll(true)}
          >
            <BookOpen size={16} />
          </button>
        )}
      </div>
    </div>
  );
}

/** Shapes offered where a link drawn from a shape was released on empty canvas. */
export function QuickDropPalette({
  drop,
  family,
  shapes,
  onPick,
  onClose,
}: {
  drop: QuickDrop;
  family: string;
  shapes: readonly ShapeDefinition[];
  onPick: (shapeId: string) => void;
  onClose: () => void;
}) {
  const { t } = useModelingLocale();
  return (
    <QuickShapePicker
      family={family}
      shapes={shapes}
      onPick={onPick}
      onClose={onClose}
      className="sd-quick-drop"
      style={{ left: drop.at.x, top: drop.at.y }}
      label={t("Créer un élément relié")}
      closeOnPressAway
    />
  );
}
