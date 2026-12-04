import { useModelingLocale } from "./i18n.js";
import { DiagramColorPresets } from "./color-presets.js";
import {
  resolveShapeAppearance,
  scalengiDesignTokens,
} from "@scalengi/modeling-core";
import { DomainProperties } from "./domain-properties.js";
import { PartitionProperties } from "./partition-properties.js";
import {
  elementContext,
  type ElementPropertiesExtension,
} from "./host-extension.js";
import { type ReactNode, useEffect, useRef, useState } from "react";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  Italic,
  Paintbrush,
  SlidersHorizontal,
  X,
} from "lucide-react";
import {
  moveNode,
  isPartition,
  resizeContainer,
  setElementStyle,
  updateEdgeRoute,
  moveNodeLabel,
  placeLinkLabel,
  type LinkLabelPosition,
  type DiagramDocument,
  type DiagramNode,
  type DiagramEdge,
  type ElementStyle,
  type ShapeRegistry,
} from "@scalengi/modeling-core";

export type TextExtension = (context: {
  element: DiagramNode | DiagramEdge;
  document: DiagramDocument;
  onChange: (document: DiagramDocument) => void;
}) => ReactNode;

export { PropertySection } from "./property-section.js";
import { PropertySection } from "./property-section.js";
import { bpmnElementTitle } from "./bpmn-properties.js";

export function InspectorPanel({
  title,
  label,
  closeLabel,
  id,
  onClose,
  children,
  topInset = 0,
}: {
  title: ReactNode;
  label: string;
  closeLabel: string;
  id?: string;
  onClose: () => void;
  children: ReactNode;
  topInset?: number;
}) {
  const { t } = useModelingLocale();
  const [width, setWidth] = useState(340);
  return (
    <aside
      className="sd-properties"
      style={{ width, paddingTop: topInset }}
      aria-label={label}
      id={id}
      data-diagram-inspector=""
    >
      <div
        className="sd-panel-resizer"
        role="separator"
        aria-label={t("Largeur du panneau")}
        aria-orientation="vertical"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === "ArrowLeft") setWidth((w) => Math.min(600, w + 20));
          if (e.key === "ArrowRight") setWidth((w) => Math.max(280, w - 20));
        }}
        onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
        onPointerMove={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) {
            const parent =
              e.currentTarget.parentElement!.parentElement!.getBoundingClientRect();
            setWidth(Math.max(280, Math.min(600, parent.right - e.clientX)));
          }
        }}
        onPointerUp={(e) => e.currentTarget.releasePointerCapture(e.pointerId)}
      />
      <header>
        <button type="button" aria-label={closeLabel} onClick={onClose}>
          <X size={18} />
        </button>
        <span>{title}</span>
      </header>
      <div className="sd-inspector-content">{children}</div>
    </aside>
  );
}

export function ElementPropertiesContent({
  document,
  id,
  registry,
  onChange,
  readOnly = false,
  renderTextProperties,
  renderElementProperties,
}: {
  document: DiagramDocument;
  id: string;
  registry: ShapeRegistry;
  onChange: (document: DiagramDocument) => void;
  readOnly?: boolean;
  renderTextProperties?: TextExtension;
  renderElementProperties?: ElementPropertiesExtension;
}) {
  const { t } = useModelingLocale();
  const [tab, setTab] = useState<"style" | "properties">("properties");
  const bodyRef = useRef<HTMLDivElement>(null);
  const switchTab = (next: "style" | "properties") => {
    setTab(next);
    bodyRef.current?.scrollTo({ top: 0 });
  };
  useEffect(() => {
    bodyRef.current?.scrollTo({ top: 0 });
  }, [id]);
  const node = document.nodes.find((n) => n.id === id);
  const edge = document.edges.find((e) => e.id === id);
  const element = node ?? edge;
  if (!element) return null;
  const definition = node
    ? registry.get(node.shapeId)
    : registry.get(
        document.nodes.find((n) => n.id === edge?.sourceNodeId)?.shapeId ?? "",
      );
  const fields = node
    ? definition?.propertyFields
    : definition?.edgePropertyFields;
  const style = element.style ?? {};
  const defaults =
    node && definition ? resolveShapeAppearance(definition, style) : style;
  const patch = (value: ElementStyle) =>
    onChange(setElementStyle(document, id, value));
  const number = (
    label: string,
    value: number,
    min: number,
    max: number,
    change: (n: number) => void,
    step = 1,
  ) => (
    <label className="sd-field sd-field-stacked">
      <span>{label}</span>
      <input
        aria-label={label}
        type="number"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => {
          const n = e.target.valueAsNumber;
          if (Number.isFinite(n) && n >= min && n <= max) change(n);
        }}
      />
    </label>
  );
  const color = (
    label: string,
    key: "fill" | "stroke" | "textColor",
    fallback: string,
  ) => (
    <label className="sd-field sd-color-field">
      <span>{label}</span>
      <input
        type="color"
        aria-label={label}
        value={style[key] ?? fallback}
        onChange={(e) => patch({ [key]: e.target.value })}
      />
    </label>
  );
  const changeLabel = (label: string) =>
    onChange({
      ...document,
      nodes: document.nodes.map((n) => (n.id === id ? { ...n, label } : n)),
      edges: document.edges.map((e) => (e.id === id ? { ...e, label } : e)),
    });
  return (
    <>
      <div
        className="sd-property-tabs"
        role="tablist"
        aria-label={t("Propriétés")}
      >
        <button
          type="button"
          role="tab"
          aria-selected={tab === "properties"}
          onClick={() => switchTab("properties")}
        >
          <SlidersHorizontal size={15} /> {t("Propriétés")}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "style"}
          onClick={() => switchTab("style")}
        >
          <Paintbrush size={15} /> {t("Style")}
        </button>
      </div>
      {readOnly && (
        <p className="sd-access-notice" role="status">
          {t("Lecture seule · élément protégé")}
        </p>
      )}
      <div ref={bodyRef} className="sd-property-body" role="tabpanel">
        <fieldset
          key={id}
          className="sd-property-fields"
          data-tab={tab}
          disabled={readOnly}
        >
          {tab === "properties" && (
            <>
              {definition?.semanticType?.startsWith("bpmn:") && (
                <p className="sd-property-kind">
                  {node ? t(bpmnElementTitle(definition)) : t("Relation")} ·
                  BPMN 2.0
                </p>
              )}
              <label className="sd-text-field sd-main-label">
                <span>{t("Libellé")}</span>
                {node ? (
                  <input
                    aria-label={t("Libellé")}
                    value={element.label}
                    maxLength={300}
                    onChange={(e) => changeLabel(e.target.value)}
                  />
                ) : (
                  <textarea
                    aria-label={t("Libellé")}
                    value={element.label}
                    maxLength={300}
                    onChange={(e) => changeLabel(e.target.value)}
                  />
                )}
              </label>
              {definition &&
              (fields?.length ||
                (node && definition.container?.partitionShapeId)) ? (
                definition.semanticType?.startsWith("bpmn:") ? (
                  <DomainProperties
                    document={document}
                    element={element}
                    fields={fields ?? []}
                    registry={registry}
                    onChange={onChange}
                  />
                ) : (
                  <PropertySection
                    title={t("Configuration {0}", {
                      "0": t(definition.category),
                    })}
                  >
                    <DomainProperties
                      document={document}
                      element={element}
                      fields={fields ?? []}
                      registry={registry}
                      onChange={onChange}
                    />
                  </PropertySection>
                )
              ) : null}
              {node && definition?.container?.partitionShapeId && (
                <PropertySection
                  title={t("Couloirs · {0}", {
                    "0": document.nodes.filter(
                      (n) =>
                        n.parentId === node.id &&
                        n.shapeId === definition.container?.partitionShapeId,
                    ).length,
                  })}
                  defaultOpen={false}
                >
                  <PartitionProperties
                    document={document}
                    registry={registry}
                    poolId={node.id}
                    onChange={onChange}
                    renderElementProperties={renderElementProperties}
                  />
                </PropertySection>
              )}
              {renderTextProperties && (
                <PropertySection title={t("Informations")}>
                  <div className="sd-property-host">
                    {renderTextProperties({ element, document, onChange })}
                  </div>
                </PropertySection>
              )}
              {/* Host sections carry their own headings: no generic wrapper title. */}
              {renderElementProperties && (
                <div className="sd-property-host sd-property-host-sections">
                  {renderElementProperties(
                    elementContext(document, element, registry),
                  )}
                </div>
              )}
            </>
          )}
          {tab === "style" && (
            <>
              <PropertySection title={t("Apparence")}>
                {node && (
                  <DiagramColorPresets
                    compact
                    value={defaults}
                    onChange={patch}
                    disabled={readOnly}
                  />
                )}
                {node &&
                  color(t("Remplissage"), "fill", defaults.fill ?? "#ffffff")}
                {color(
                  t("Contour"),
                  "stroke",
                  defaults.stroke ?? scalengiDesignTokens.edgeColor,
                )}
                <div className="sd-style-metrics">
                  {number(
                    t("Épaisseur"),
                    defaults.strokeWidth ?? scalengiDesignTokens.strokeWidth,
                    0,
                    12,
                    (n) => patch({ strokeWidth: n }),
                    0.5,
                  )}
                  <label className="sd-field">
                    <span>{t("Pointillés")}</span>
                    <input
                      type="checkbox"
                      checked={style.dashed ?? false}
                      onChange={(e) => patch({ dashed: e.target.checked })}
                    />
                  </label>
                  {number(
                    t("Opacité (%)"),
                    (style.opacity ?? 1) * 100,
                    0,
                    100,
                    (n) => patch({ opacity: n / 100 }),
                  )}
                </div>
              </PropertySection>
              <PropertySection title={t("Texte")}>
                {color(
                  t("Couleur du texte"),
                  "textColor",
                  defaults.textColor ?? scalengiDesignTokens.ink,
                )}
                {number(
                  t("Taille du texte"),
                  defaults.fontSize ?? scalengiDesignTokens.fontSize,
                  8,
                  96,
                  (n) => patch({ fontSize: n }),
                )}
                <div className="sd-field sd-field-stacked sd-text-tools">
                  <span>{t("Format")}</span>
                  <div role="group" aria-label={t("Format du texte")}>
                    <button
                      type="button"
                      aria-label={t("Gras")}
                      aria-pressed={!!style.bold}
                      onClick={() => patch({ bold: !style.bold })}
                    >
                      <Bold size={16} />
                    </button>
                    <button
                      type="button"
                      aria-label={t("Italique")}
                      aria-pressed={!!style.italic}
                      onClick={() => patch({ italic: !style.italic })}
                    >
                      <Italic size={16} />
                    </button>
                  </div>
                </div>
                {node && (
                  <div className="sd-field sd-field-stacked sd-text-tools">
                    <span>{t("Alignement")}</span>
                    <div role="group" aria-label={t("Alignement du texte")}>
                      {(
                        [
                          ["left", AlignLeft, t("Gauche")],
                          ["center", AlignCenter, t("Centré")],
                          ["right", AlignRight, t("Droite")],
                        ] as const
                      ).map(([value, Icon, label]) => (
                        <button
                          type="button"
                          key={value}
                          aria-label={label}
                          aria-pressed={(style.textAlign ?? "center") === value}
                          onClick={() => patch({ textAlign: value })}
                        >
                          <Icon size={16} />
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </PropertySection>
              <PropertySection title={t("Organiser")} defaultOpen={false}>
                {node ? (
                  <>
                    {!isPartition(document, registry, node) &&
                      number(
                        t("Position X"),
                        node.position.x,
                        -100000,
                        100000,
                        (x) =>
                          onChange(
                            moveNode(document, id, { ...node.position, x }),
                          ),
                      )}
                    {!isPartition(document, registry, node) &&
                      number(
                        t("Position Y"),
                        node.position.y,
                        -100000,
                        100000,
                        (y) =>
                          onChange(
                            moveNode(document, id, { ...node.position, y }),
                          ),
                      )}
                    {!isPartition(document, registry, node) &&
                      number(t("Largeur"), node.size.width, 40, 8192, (width) =>
                        onChange(
                          resizeContainer(document, registry, id, {
                            ...node.size,
                            width,
                          }),
                        ),
                      )}
                    {number(
                      t("Hauteur"),
                      node.size.height,
                      40,
                      8192,
                      (height) =>
                        onChange(
                          resizeContainer(document, registry, id, {
                            ...node.size,
                            height,
                          }),
                        ),
                    )}
                  </>
                ) : (
                  <p>
                    {t(
                      "Glisser une extrémité pour la déplacer : près du bord, elle garde ce point précis ; à l’intérieur, elle suit la forme. Tirer un segment pour plier le lien.",
                    )}
                  </p>
                )}
              </PropertySection>
              {edge && (
                <PropertySection title={t("Tracé")}>
                  <label className="sd-field sd-field-stacked">
                    <span>{t("Style de chemin")}</span>
                    <select
                      aria-label={t("Tracé")}
                      value={style.routing ?? "smoothstep"}
                      onChange={(e) =>
                        patch({
                          routing: e.target.value as ElementStyle["routing"],
                        })
                      }
                    >
                      <option value="smoothstep">{t("Orthogonal")}</option>
                      <option value="straight">{t("Droit")}</option>
                      <option value="default">{t("Courbe")}</option>
                    </select>
                  </label>
                  <label className="sd-field">
                    <span>{t("Animer le lien")}</span>
                    <input
                      type="checkbox"
                      checked={style.animated ?? false}
                      onChange={(e) => patch({ animated: e.target.checked })}
                    />
                  </label>
                  {(edge.waypoints?.length ||
                    edge.sourceAnchor ||
                    edge.targetAnchor ||
                    edge.sourcePort ||
                    edge.targetPort) && (
                    <button
                      type="button"
                      className="sd-route-reset"
                      onClick={() =>
                        onChange(
                          updateEdgeRoute(document, edge.id, {
                            waypoints: null,
                            sourceAnchor: null,
                            targetAnchor: null,
                          }),
                        )
                      }
                    >
                      {t("Tracé automatique")}
                    </button>
                  )}
                  <label className="sd-field sd-field-stacked">
                    <span>{t("Position du texte")}</span>
                    <select
                      aria-label={t("Position du texte")}
                      value={
                        edge.labelPosition
                          ? `${edge.labelPosition.along}-${edge.labelPosition.beside ? "beside" : "on"}`
                          : "middle-on"
                      }
                      onChange={(e) => {
                        const [along, side] = e.target.value.split("-") as [
                          LinkLabelPosition["along"],
                          string,
                        ];
                        // A new place drops what was slid by hand.
                        onChange(
                          placeLinkLabel(document, edge.id, {
                            along,
                            beside: side === "beside",
                          }),
                        );
                      }}
                    >
                      <option value="middle-on">
                        {t("Au milieu, sur le trait")}
                      </option>
                      <option value="start-beside">
                        {t("Au début, à côté du trait")}
                      </option>
                      <option value="middle-beside">
                        {t("Au milieu, à côté du trait")}
                      </option>
                      <option value="end-beside">
                        {t("À la fin, à côté du trait")}
                      </option>
                    </select>
                  </label>
                </PropertySection>
              )}
              {node?.labelOffset && (
                <PropertySection title={t("Texte")}>
                  <button
                    type="button"
                    className="sd-route-reset"
                    onClick={() =>
                      onChange(moveNodeLabel(document, node.id, null))
                    }
                  >
                    {t("Replacer le texte sous la forme")}
                  </button>
                </PropertySection>
              )}
            </>
          )}
        </fieldset>
      </div>
    </>
  );
}
