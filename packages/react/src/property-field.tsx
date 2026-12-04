import { useModelingLocale } from "./i18n.js";
import type { PropertyField, PropertyValue } from "@scalengi/modeling-core";

export function DomainField({
  field,
  value,
  onChange,
}: {
  field: PropertyField;
  value: PropertyValue | undefined;
  onChange: (value: PropertyValue) => void;
}) {
  const { t } = useModelingLocale();
  return (
    <label className={field.type === "boolean" ? "sd-field" : "sd-text-field"}>
      <span>{t(field.label)}</span>
      {field.type === "boolean" ? (
        <input
          type="checkbox"
          checked={value === true}
          onChange={(e) => onChange(e.target.checked)}
        />
      ) : field.type === "select" ? (
        <select
          aria-label={t(field.label)}
          value={String(value ?? field.options?.[0]?.value ?? "")}
          onChange={(e) => onChange(e.target.value)}
        >
          {field.options?.map((o) => (
            <option key={o.value} value={o.value}>
              {t(o.label)}
            </option>
          ))}
        </select>
      ) : field.type === "textarea" ? (
        <textarea
          aria-label={t(field.label)}
          maxLength={1000}
          value={String(value ?? "")}
          onChange={(e) => onChange(e.target.value)}
        />
      ) : (
        <input
          aria-label={t(field.label)}
          maxLength={1000}
          value={String(value ?? "")}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
    </label>
  );
}
