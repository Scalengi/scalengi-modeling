import { useModelingLocale } from "./i18n.js";
import {
  elementContext,
  type ElementPropertiesExtension,
} from "./host-extension.js";
import { useRef, useState, type PointerEvent } from "react";
import { ChevronRight, GripVertical, Plus, Trash2 } from "lucide-react";
import {
  addPartition,
  movePartition,
  partitions,
  reorderPartition,
  removePartition,
  renameNode,
  type DiagramDocument,
  type ShapeRegistry,
} from "@scalengi/modeling-core";

type Placement = "before" | "after";
export function PartitionProperties({
  document,
  registry,
  poolId,
  onChange,
  renderElementProperties,
}: {
  renderElementProperties?: ElementPropertiesExtension;
  document: DiagramDocument;
  registry: ShapeRegistry;
  poolId: string;
  onChange: (doc: DiagramDocument) => void;
}) {
  const { t } = useModelingLocale();
  const [expanded, setExpanded] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);
  const [dragSource, setDragSource] = useState<string | null>(null);
  const gesture = useRef<{
    sourceId: string;
    targetId: string;
    placement: Placement;
  } | null>(null);
  const [dropTarget, setDropTarget] = useState<{
    id: string;
    placement: Placement;
  } | null>(null);
  const lanes = partitions(document, registry, poolId);
  function targetAt(event: PointerEvent<HTMLElement>) {
    const card = window.document
      .elementFromPoint(event.clientX, event.clientY)
      ?.closest(".sd-lane-item");
    if (!card || !event.currentTarget.closest(".sd-lanes-list")?.contains(card))
      return null;
    const id = card.getAttribute("data-lane-id");
    if (!id || id === gesture.current?.sourceId) return null;
    const bounds = card.getBoundingClientRect();
    return {
      id,
      placement:
        event.clientY < bounds.top + bounds.height / 2 ? "before" : "after",
    } as const;
  }
  function finishDrag() {
    gesture.current = null;
    setDragSource(null);
    setDropTarget(null);
  }
  return (
    <div className="sd-lanes" aria-label={t("Lanes de la pool")}>
      {!lanes.length && <p className="sd-lanes-empty">{t("Aucune lane")}</p>}
      <div className="sd-lanes-list">
        {lanes.map((lane, index) => {
          const title = lane.label || t("Lane {0}", { "0": index + 1 });
          return (
            <div
              key={lane.id}
              className={`sd-lane-item${dragSource === lane.id ? " is-dragging" : ""}${dropTarget?.id === lane.id ? ` is-drop-${dropTarget.placement}` : ""}`}
              data-lane-id={lane.id}
            >
              <div className="sd-lane-heading">
                <button
                  type="button"
                  className="sd-lane-grip"
                  title={t("Déplacer {0}", { "0": title })}
                  aria-label={t("Déplacer {0}", { "0": title })}
                  onPointerDown={(event) => {
                    if (event.button !== 0) return;
                    event.currentTarget.setPointerCapture(event.pointerId);
                    gesture.current = {
                      sourceId: lane.id,
                      targetId: lane.id,
                      placement: "before",
                    };
                    setDragSource(lane.id);
                  }}
                  onPointerMove={(event) => {
                    if (
                      !event.currentTarget.hasPointerCapture(event.pointerId) ||
                      !gesture.current
                    )
                      return;
                    const target = targetAt(event);
                    if (target) {
                      gesture.current = {
                        ...gesture.current,
                        targetId: target.id,
                        placement: target.placement,
                      };
                      setDropTarget(target);
                    } else {
                      setDropTarget(null);
                    }
                  }}
                  onPointerUp={(event) => {
                    const target = targetAt(event);
                    const sourceId = gesture.current?.sourceId;
                    finishDrag();
                    if (target && sourceId)
                      onChange(
                        reorderPartition(
                          document,
                          registry,
                          sourceId,
                          target.id,
                          target.placement,
                        ),
                      );
                  }}
                  onPointerCancel={finishDrag}
                  onKeyDown={(event) => {
                    if (
                      !event.altKey ||
                      !["ArrowUp", "ArrowDown"].includes(event.key)
                    )
                      return;
                    event.preventDefault();
                    onChange(
                      movePartition(
                        document,
                        registry,
                        lane.id,
                        event.key === "ArrowUp" ? "up" : "down",
                      ),
                    );
                  }}
                >
                  <GripVertical size={14} />
                </button>
                <button
                  type="button"
                  className="sd-lane-expand"
                  aria-expanded={expanded === lane.id}
                  onClick={() => {
                    setExpanded(expanded === lane.id ? null : lane.id);
                    setConfirm(null);
                  }}
                >
                  <span>{title}</span>
                  <ChevronRight
                    size={13}
                    className={expanded === lane.id ? "is-open" : ""}
                  />
                </button>
                <button
                  type="button"
                  className="sd-lane-delete"
                  title={t("Supprimer la lane")}
                  aria-label={t("Supprimer {0}", { "0": title })}
                  onClick={() => setConfirm(lane.id)}
                >
                  <Trash2 size={13} />
                </button>
              </div>
              {confirm === lane.id && (
                <div className="sd-lane-confirm">
                  <p>
                    {lanes.length > 1
                      ? t(
                          "Supprimer ce couloir ? Les activités et leurs liens seront conservés dans le couloir voisin.",
                        )
                      : t(
                          "Supprimer ce couloir ? Les activités et leurs liens seront conservés dans la pool.",
                        )}
                  </p>
                  <div>
                    <button type="button" onClick={() => setConfirm(null)}>
                      {t("Annuler")}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onChange(removePartition(document, registry, lane.id));
                        setConfirm(null);
                      }}
                    >
                      {t("Confirmer")}
                    </button>
                  </div>
                </div>
              )}
              {expanded === lane.id && (
                <div className="sd-lane-content">
                  <label className="sd-text-field">
                    <span>{t("Nom")}</span>
                    <input
                      aria-label={t("Nom de la lane {0}", { "0": index + 1 })}
                      maxLength={300}
                      value={lane.label}
                      onChange={(event) =>
                        onChange(
                          renameNode(document, lane.id, event.target.value),
                        )
                      }
                    />
                  </label>
                  {renderElementProperties?.(
                    elementContext(document, lane, registry),
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
      <button
        type="button"
        className="sd-lane-add"
        onClick={() => onChange(addPartition(document, registry, poolId))}
      >
        <Plus size={15} /> {t("Ajouter une lane")}
      </button>
    </div>
  );
}
