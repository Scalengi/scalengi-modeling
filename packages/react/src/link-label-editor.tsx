import {
  createContext,
  useCallback,
  useContext,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
} from "react";
import { EdgeLabelRenderer } from "@xyflow/react";
import type { Point } from "@scalengi/modeling-core";
import { useModelingLocale } from "./i18n.js";

/**
 * Which link has its text open for typing. Kept outside React state so that
 * opening the editor repaints only that link.
 */
export class LinkLabelStore {
  private edgeId: string | null = null;
  private listeners = new Set<() => void>();
  /** Saves the typed text; set by the canvas, which owns the document. */
  commit: (edgeId: string, label: string) => void = () => {};
  get = () => this.edgeId;
  set(edgeId: string | null) {
    if (this.edgeId === edgeId) return;
    this.edgeId = edgeId;
    for (const listener of this.listeners) listener();
  }
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };
}
export const LinkLabelContext = createContext<LinkLabelStore | null>(null);

/** Whether this link's text is being typed. */
export function useLinkLabelEditing(edgeId: string) {
  const store = useContext(LinkLabelContext);
  const get = useCallback(() => store?.get() === edgeId, [store, edgeId]);
  const subscribe = useCallback(
    (listener: () => void) => store?.subscribe(listener) ?? (() => false),
    [store],
  );
  return useSyncExternalStore(subscribe, get, get);
}

/** Text field drawn where the link's text sits, opened by a double-click. */
export function LinkLabelEditor({
  edgeId,
  label,
  at,
  style,
}: {
  edgeId: string;
  label: string;
  at: Point;
  style?: CSSProperties;
}) {
  const store = useContext(LinkLabelContext);
  const { t } = useModelingLocale();
  const [draft, setDraft] = useState(label);
  // Enter or Escape closes the field, and its removal may blur it again.
  const closed = useRef(false);
  if (!store) return null;
  const close = (save: boolean) => {
    if (closed.current) return;
    closed.current = true;
    if (save && draft !== label) store.commit(edgeId, draft);
    store.set(null);
  };
  return (
    <EdgeLabelRenderer>
      <div
        className="sd-link-label-editor nodrag nopan"
        style={{
          transform: `translate(-50%, -50%) translate(${at.x}px, ${at.y}px)`,
          fontSize: style?.fontSize,
          fontWeight: style?.fontWeight,
        }}
      >
        <input
          autoFocus
          aria-label={t("Libellé du lien")}
          maxLength={300}
          value={draft}
          size={Math.max(8, draft.length + 1)}
          onChange={(event) => setDraft(event.target.value)}
          onBlur={() => close(true)}
          onKeyDown={(event) => {
            event.stopPropagation();
            if (event.key === "Enter") close(true);
            if (event.key === "Escape") close(false);
          }}
        />
      </div>
    </EdgeLabelRenderer>
  );
}
