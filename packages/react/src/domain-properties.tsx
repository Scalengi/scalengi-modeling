import { useModelingLocale, translateDiagnostic } from "./i18n.js";
import { useState } from "react";
import { BpmnProperties } from "./bpmn-properties.js";
import { DomainField } from "./property-field.js";
import {
  assignContainer,
  isPartition,
  replaceShape,
  descendants,
  type DiagramDocument,
  type DiagramNode,
  type DiagramEdge,
  type ShapeRegistry,
  type PropertyField,
  type PropertyValue,
} from "@scalengi/modeling-core";
export function DomainProperties({
  document,
  element,
  fields,
  registry,
  onChange,
}: {
  document: DiagramDocument;
  element: DiagramNode | DiagramEdge;
  fields: readonly PropertyField[];
  registry: ShapeRegistry;
  onChange: (doc: DiagramDocument) => void;
}) {
  const { t } = useModelingLocale();
  const [error, setError] = useState("");
  const node = "shapeId" in element ? element : undefined;
  const definition = node
    ? registry.get(node.shapeId)
    : registry.get(
        document.nodes.find(
          (n) => "sourceNodeId" in element && n.id === element.sourceNodeId,
        )?.shapeId ?? "",
      );
  const variants = definition?.family
    ? [...registry.values()].filter(
        (s) =>
          s.family === definition.family &&
          s.id.split(":")[0] === definition.id.split(":")[0] &&
          // An attached shape only changes into another attached variant,
          // and a free one never into a variant that needs a host.
          !!node?.attachedToId === !!s.attachment?.required,
      )
    : [];
  const variantGroups = [
    ...new Set(variants.map((s) => s.variantGroup ?? t("Types"))),
  ];
  const forbidden = node ? descendants(document, node.id) : new Set<string>();
  const parents = node
    ? document.nodes.filter(
        (p) =>
          p.id !== node.id &&
          !forbidden.has(p.id) &&
          registry.get(p.shapeId)?.container?.accepts.includes(node.shapeId),
      )
    : [];
  function patch(key: string, value: PropertyValue) {
    const update = <T extends DiagramNode | DiagramEdge>(item: T): T =>
      item.id !== element.id
        ? item
        : key === "$kind"
          ? { ...item, kind: String(value) }
          : { ...item, properties: { ...item.properties, [key]: value } };
    onChange({
      ...document,
      nodes: document.nodes.map(update),
      edges: document.edges.map(update),
    });
  }
  function changeType(id: string) {
    try {
      onChange(replaceShape(document, registry, node!.id, id));
      setError("");
    } catch (e) {
      setError(translateDiagnostic(t, e, "Changement de forme impossible"));
    }
  }
  const containerControl = node &&
    !isPartition(document, registry, node) &&
    (parents.length > 0 || node.parentId) && (
      <label className="sd-text-field">
        {definition?.semanticType?.startsWith("bpmn:")
          ? t("Pool / couloir")
          : t("Conteneur")}
        <select
          aria-label={
            definition?.semanticType?.startsWith("bpmn:")
              ? t("Pool / couloir")
              : t("Conteneur")
          }
          value={node.parentId ?? ""}
          onChange={(e) => {
            try {
              onChange(
                assignContainer(
                  document,
                  registry,
                  node.id,
                  e.target.value || undefined,
                ),
              );
              setError("");
            } catch (e) {
              setError(translateDiagnostic(t, e, "Déplacement impossible"));
            }
          }}
        >
          <option value="">{t("Hors conteneur")}</option>
          {parents.map((p) => (
            <option key={p.id} value={p.id}>
              {p.label || t(registry.get(p.shapeId)?.title ?? "")}
            </option>
          ))}
        </select>
      </label>
    );
  if (definition?.semanticType?.startsWith("bpmn:"))
    return (
      <>
        <BpmnProperties
          document={document}
          element={element}
          fields={fields}
          registry={registry}
          variants={variants}
          changeType={changeType}
          patch={patch}
          onChange={onChange}
          container={containerControl}
          onError={setError}
        />
        {error && <p role="alert">{t(error)}</p>}
      </>
    );
  return (
    <>
      {node && variants.length > 1 && (
        <label className="sd-text-field">
          {t("Type de l’élément")}
          <select
            aria-label={t("Type de l’élément")}
            value={node.shapeId}
            onChange={(e) => {
              // Keep the same occurrence, label, links and styles on replacement.
              try {
                onChange(
                  replaceShape(document, registry, node.id, e.target.value),
                );
                setError("");
              } catch (error) {
                setError(
                  translateDiagnostic(
                    t,
                    error,
                    "Changement de forme impossible",
                  ),
                );
              }
            }}
          >
            {variantGroups.map((group) => (
              <optgroup key={group} label={t(group)}>
                {variants
                  .filter((s) => (s.variantGroup ?? t("Types")) === group)
                  .map((s) => (
                    <option key={s.id} value={s.id}>
                      {t(s.title)}
                    </option>
                  ))}
              </optgroup>
            ))}
          </select>
        </label>
      )}
      {containerControl}
      {fields.map((field) => (
        <DomainField
          key={field.key}
          field={field}
          value={
            field.key === "$kind" && "kind" in element
              ? element.kind
              : element.properties[field.key]
          }
          onChange={(value) => patch(field.key, value)}
        />
      ))}
      {error && <p role="alert">{t(error)}</p>}
    </>
  );
}
