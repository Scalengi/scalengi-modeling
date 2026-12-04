import { useEffect, useState } from "react";
import {
  DiagramHistory,
  type DiagramDocument,
  type DiagramTransaction,
  type DiagramHistoryOptions,
  type DiagramHistoryState,
  type DiagramHistoryDirection,
} from "@scalengi/modeling-core";

/** Adapter for controlled hosts. Collaborative compositions supply the session-owned implementation. */
export type DiagramHistoryController = DiagramHistoryState & {
  undo: (authorize?: (transaction: DiagramTransaction) => void) => boolean;
  redo: (authorize?: (transaction: DiagramTransaction) => void) => boolean;
  clearHistory: () => void;
};
export type DiagramHistoryProps = {
  history?: DiagramHistoryOptions | false;
  /** Increment when replacing a document under the same ID. Remote updates must not change this key. */
  historyKey?: string | number;
  historyController?: DiagramHistoryController;
};
export function useLocalHistory(
  document: DiagramDocument,
  props: DiagramHistoryProps,
) {
  const [, refresh] = useState(0);
  // The history reads only these two numbers; `false` means 0 and 0.
  const limit = props.history === false ? 0 : props.history?.limit;
  const maxBytes = props.history === false ? 0 : props.history?.maxBytes;
  // A new document or history key starts a new stack; option changes do not.
  const key = `${document.id}\n${String(props.historyKey)}`;
  const [created, setCreated] = useState(() => ({
    key,
    history: new DiagramHistory({ limit, maxBytes }),
  }));
  let local = created.history;
  if (created.key !== key) {
    local = new DiagramHistory({ limit, maxBytes });
    setCreated({ key, history: local });
  }
  useEffect(() => {
    if (local.configure({ limit, maxBytes })) refresh((n) => n + 1);
  }, [local, limit, maxBytes]);
  const state =
    props.history === false
      ? { canUndo: false, canRedo: false, undoCount: 0, redoCount: 0 }
      : (props.historyController ?? local.getSnapshot());
  return {
    ...state,
    record(transaction: DiagramTransaction, group?: string) {
      if (!props.historyController && props.history !== false) {
        local.record(transaction, group);
        refresh((n) => n + 1);
      }
    },
    run(
      direction: DiagramHistoryDirection,
      revision: number,
      authorize: (transaction: DiagramTransaction) => void,
      apply: (transaction: DiagramTransaction) => boolean,
    ): boolean {
      if (props.history === false) return false;
      if (props.historyController)
        return props.historyController[direction](authorize);
      const intent = local.prepare(direction, {
        id: crypto.randomUUID(),
        baseRevision: revision,
      });
      if (!intent) return false;
      authorize(intent.transaction);
      if (!apply(intent.transaction)) return false;
      local.commit(direction, intent.transaction);
      refresh((n) => n + 1);
      return true;
    },
    clearHistory() {
      local.clear();
      props.historyController?.clearHistory();
      refresh((n) => n + 1);
    },
  };
}
/** Keep browser text undo inside native editors, including host-provided fields. */
export function nativeTextTarget(target: EventTarget | null): boolean {
  return (
    target instanceof Element &&
    !!target.closest(
      'input:not([type="checkbox"]):not([type="radio"]):not([type="button"]):not([type="submit"]):not([type="range"]):not([type="color"]),textarea,[contenteditable]:not([contenteditable="false"]),[role="textbox"]',
    )
  );
}
