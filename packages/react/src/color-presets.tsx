import { useModelingLocale } from "./i18n.js";
import { Check } from "lucide-react";
import { scalengiPalette, type ElementStyle } from "@scalengi/modeling-core";

/** Controlled public component, also usable in a host-owned inspector. */
export function DiagramColorPresets({
  value,
  onChange,
  disabled = false,
  compact = false,
}: {
  value: ElementStyle;
  onChange: (style: ElementStyle) => void;
  disabled?: boolean;
  compact?: boolean;
}) {
  const { t } = useModelingLocale();
  return (
    <div
      className="sd-color-presets"
      data-compact={compact || undefined}
      role="group"
      aria-label={t("Palettes Scalengi")}
    >
      {Object.entries(scalengiPalette).map(([id, palette]) => {
        const active =
          value.fill === palette.fill &&
          value.stroke === palette.stroke &&
          value.textColor === palette.textColor;
        return (
          <button
            type="button"
            key={id}
            aria-label={t("Appliquer la palette {0}", {
              "0": t(palette.label),
            })}
            aria-pressed={active}
            title={t(palette.label)}
            disabled={disabled}
            style={{
              background: palette.fill,
              color: palette.textColor,
              borderColor: palette.stroke,
            }}
            onClick={() =>
              onChange({
                fill: palette.fill,
                stroke: palette.stroke,
                textColor: palette.textColor,
              })
            }
          >
            <span aria-hidden="true">
              {active ? <Check size={15} /> : compact ? null : "Aa"}
            </span>
            {!compact && <span>{t(palette.label)}</span>}
          </button>
        );
      })}
    </div>
  );
}
