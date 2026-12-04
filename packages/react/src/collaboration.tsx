import { translateDiagnostic, useModelingLocale } from "./i18n.js";
import { ModelingLocaleProvider } from "./i18n.js";
import { CanvasNotice } from "./canvas-notice.js";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type {
  DiagramSession,
  DiagramInteraction,
  Point,
  DiagramHistoryOptions,
} from "@scalengi/modeling-core";
import { DiagramProvider, type DiagramProviderProps } from "./provider.js";
import { DiagramWorkbench, type DiagramWorkbenchProps } from "./workbench.js";

export type DiagramAccess = {
  readOnly?: boolean;
  lockedElementIds?: readonly string[];
  /** Locks owned by OTHER sessions, supplied by the authenticated host. */
  locks?: readonly {
    elementId: string;
    ownerSessionId: string;
    ownerName: string;
    color: string;
  }[];
};
export type DiagramPresence = {
  sessionId: string;
  name: string;
  color: string;
  cursor?: Point;
  selectedElementIds?: readonly string[];
};
export type RemoteDiagramInteraction = {
  sessionId: string;
  name: string;
  color: string;
  interaction: DiagramInteraction;
};
export type LocalPresence = {
  cursor?: Point;
  selectedElementIds: readonly string[];
};
function useSessionHistory(
  session: DiagramSession,
  options?: DiagramHistoryOptions | false,
  historyKey?: string | number,
) {
  const previousKey = useRef(historyKey);
  useEffect(() => {
    if (previousKey.current !== historyKey) {
      previousKey.current = historyKey;
      session.clearHistory();
    }
  }, [session, historyKey]);
  // The history reads only these two numbers; `false` means 0 and 0.
  const limit = options === false ? 0 : options?.limit;
  const maxBytes = options === false ? 0 : options?.maxBytes;
  const provided = options !== undefined;
  const configured = useRef({ session, controlled: false });
  useEffect(() => {
    if (configured.current.session !== session)
      configured.current = { session, controlled: false };
    if (provided || configured.current.controlled)
      session.configureHistory({ limit, maxBytes });
    configured.current.controlled = provided;
  }, [session, limit, maxBytes, provided]);
  return {
    ...session.getHistoryState(),
    undo: (authorize?: Parameters<DiagramSession["undo"]>[0]) =>
      session.undo(authorize),
    redo: (authorize?: Parameters<DiagramSession["redo"]>[0]) =>
      session.redo(authorize),
    clearHistory: () => session.clearHistory(),
  };
}
/** No network/storage: Scalengi owns the session transport and all credentials. */
export function CollaborativeDiagramWorkbench({
  session,
  ...props
}: Omit<DiagramWorkbenchProps, "document" | "revision" | "onChange"> & {
  session: DiagramSession;
}) {
  const state = useSyncExternalStore(
    session.subscribe,
    session.getSnapshot,
    session.getSnapshot,
  );
  const historyController = useSessionHistory(
    session,
    props.history,
    props.historyKey,
  );
  return (
    <ModelingLocaleProvider locale={props.locale} messages={props.messages}>
      <div className="sd-collaborative-workbench">
        <SessionConflictNotice session={session} />
        <DiagramWorkbench
          {...props}
          document={state.document}
          revision={state.revision}
          historyController={historyController}
          onChange={(_, transaction, context) =>
            session.submit(transaction, {
              historyGroup: context?.historyGroup,
              recordHistory: props.history !== false,
            })
          }
        />
      </div>
    </ModelingLocaleProvider>
  );
}

/** Same session protocol with host-owned menu and panel composition. */
export function CollaborativeDiagramProvider({
  session,
  ...props
}: Omit<DiagramProviderProps, "document" | "revision" | "onChange"> & {
  session: DiagramSession;
}) {
  const state = useSyncExternalStore(
    session.subscribe,
    session.getSnapshot,
    session.getSnapshot,
  );
  const historyController = useSessionHistory(
    session,
    props.history,
    props.historyKey,
  );
  return (
    <DiagramProvider
      {...props}
      document={state.document}
      revision={state.revision}
      historyController={historyController}
      onChange={(_, transaction, context) =>
        session.submit(transaction, {
          historyGroup: context?.historyGroup,
          recordHistory: props.history !== false,
        })
      }
    >
      <SessionConflictNotice session={session} />
      {props.children}
    </DiagramProvider>
  );
}

function SessionConflictNotice({ session }: { session: DiagramSession }) {
  const { t } = useModelingLocale();
  const state = useSyncExternalStore(
    session.subscribe,
    session.getSnapshot,
    session.getSnapshot,
  );
  const last = state.conflicts.at(-1);
  const [dismissed, setDismissed] = useState<string | null>(null);
  if (!last || last.transaction.id === dismissed) return null;
  return (
    <CanvasNotice
      message={t("Modification non enregistrée.")}
      detail={
        last.code
          ? translateDiagnostic(t, {
              code: last.code,
              message: last.message,
              params: last.params ?? {},
            })
          : last.message
      }
      onClose={() => setDismissed(last.transaction.id)}
    />
  );
}
