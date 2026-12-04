import type { CompartmentLayout } from "@scalengi/modeling-core";

/**
 * Name band, then one band per list, separated by the shape's outline colour.
 * Text only: lines come from the occurrence and are never read as markup.
 */
export function CompartmentView({
  layout,
  label,
  stroke,
}: {
  layout: CompartmentLayout;
  label: string;
  stroke?: string;
}) {
  return (
    <div className="sd-compartments" style={{ borderColor: stroke }}>
      <div className="sd-compartment-name">
        {layout.keywords?.length ? (
          <span className="sd-compartment-keyword">
            «{layout.keywords.join(", ")}»
          </span>
        ) : null}
        <span
          className="sd-compartment-title"
          style={{
            fontStyle: layout.italicName ? "italic" : undefined,
            textDecoration: layout.underlineName ? "underline" : undefined,
          }}
        >
          {label}
        </span>
      </div>
      {layout.sections.map((section) => (
        <div
          key={section.key}
          className="sd-compartment"
          data-compartment={section.key}
          style={{ borderTopColor: stroke }}
        >
          {section.title && (
            <span className="sd-compartment-heading">{section.title}</span>
          )}
          {section.lines.map((line, index) => (
            <span
              key={index}
              className="sd-compartment-line"
              style={{
                fontStyle: line.italic ? "italic" : undefined,
                textDecoration: line.underline ? "underline" : undefined,
              }}
            >
              {line.text}
            </span>
          ))}
        </div>
      ))}
    </div>
  );
}
