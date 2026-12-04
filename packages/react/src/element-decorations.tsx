import { useModelingLocale } from "./i18n.js";
import { memo, useMemo, useSyncExternalStore } from "react";
import type {
  ElementDecorationSource,
  ElementReference,
} from "./host-extension.js";
const placements = [
  "top-left",
  "top-right",
  "bottom-left",
  "bottom-right",
] as const;
/** This subscription is separate from node geometry and the diagram session. */
export const ElementDecorations = memo(function ElementDecorations({
  source,
  documentId,
  elementId,
}: {
  source: ElementDecorationSource;
  documentId: string;
  elementId: string;
}) {
  const { t } = useModelingLocale();
  const reference = useMemo<ElementReference>(
    () => ({ documentId, elementId, kind: "node" }),
    [documentId, elementId],
  );
  const subscribe = useMemo(
    () => (listener: () => void) => source.subscribe(reference, listener),
    [source, reference],
  );
  const snapshot = useMemo(
    () => () => source.getSnapshot(reference),
    [source, reference],
  );
  const items = useSyncExternalStore(subscribe, snapshot, snapshot);
  if (!items.length) return null;
  return (
    <div
      className="sd-element-decorations nodrag nopan nowheel"
      onPointerDown={(event) => event.stopPropagation()}
      onClick={(event) => event.stopPropagation()}
      onDoubleClick={(event) => event.stopPropagation()}
      onKeyDown={(event) => event.stopPropagation()}
    >
      {placements.map((placement) => {
        const group = items.filter((item) => item.placement === placement);
        return group.length ? (
          <div
            key={placement}
            className={`sd-decoration-anchor sd-decoration-${placement}`}
          >
            {group.slice(0, 4).map((item) => (
              <span key={item.id} className="sd-decoration-content">
                {item.content}
              </span>
            ))}
            {group.length > 4 && (
              <span
                className="sd-decoration-overflow"
                title={t("{0} indicateurs supplémentaires", {
                  "0": group.length - 4,
                })}
                aria-label={t("{0} indicateurs supplémentaires", {
                  "0": group.length - 4,
                })}
              >
                +{group.length - 4}
              </span>
            )}
          </div>
        ) : null;
      })}
    </div>
  );
});
