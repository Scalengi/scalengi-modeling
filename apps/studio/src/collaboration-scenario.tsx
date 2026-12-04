import { useEffect, useState, useSyncExternalStore } from "react";
import {
  addNode,
  applyTransaction,
  createDocument,
  createRegistryFromLibraries,
  DiagramSession,
  transactionElementIds,
  type DiagramInteraction,
  type DiagramCommit,
} from "@scalengi/modeling-core";
import {
  CollaborativeDiagramWorkbench,
  type DiagramPresence,
  type LocalPresence,
  type RemoteDiagramInteraction,
  type DiagramAccess,
} from "@scalengi/modeling-react";
import { bundledLibraries } from "@scalengi/modeling-libraries";
const registry = createRegistryFromLibraries(bundledLibraries);

/** Test-only authority. Production authentication, receipts and persistence belong to Scalengi. */
function laboratory() {
  const document = addNode(
    createDocument("Collaboration"),
    registry,
    "core:activity",
    { x: 150, y: 150 },
    "Élément partagé",
  );
  let snapshot = { revision: 0, document };
  const sessions = [
    new DiagramSession(snapshot, registry),
    new DiagramSession(snapshot, registry),
  ];
  const locks = new Map<string, number>();
  const readOnly = [false, false];
  const receipts = new Map<string, DiagramCommit>();
  const inflight = new Set<string>();
  const timers = new Set<ReturnType<typeof setTimeout>>();
  const pump = () =>
    sessions.forEach((session, clientIndex) => {
      const tx = session.getSnapshot().pending[0];
      if (!tx || inflight.has(tx.id)) return;
      inflight.add(tx.id);
      const timer = setTimeout(() => {
        timers.delete(timer);
        try {
          let commit = receipts.get(tx.id);
          if (!commit) {
            if (
              readOnly[clientIndex] ||
              transactionElementIds(tx).some(
                (id) => locks.has(id) && locks.get(id) !== clientIndex,
              )
            )
              throw new Error("Élément verrouillé par un autre utilisateur");
            snapshot = applyTransaction(snapshot, tx, registry);
            commit = { revision: snapshot.revision, transaction: tx };
            receipts.set(tx.id, commit);
          }
          sessions.forEach((peer) => peer.receive(commit!));
        } catch (error) {
          session.reject(
            tx.id,
            error instanceof Error ? error.message : "Refus",
          );
        } finally {
          inflight.delete(tx.id);
          pump();
        }
      }, 350);
      timers.add(timer);
    });
  return {
    sessions,
    locks,
    readOnly,
    select(index: number, ids: readonly string[]) {
      for (const [id, owner] of locks)
        if (owner === index && !ids.includes(id)) locks.delete(id);
      if (!readOnly[index])
        for (const id of ids) if (!locks.has(id)) locks.set(id, index);
    },
    start() {
      const unsub = sessions.map((s) => s.subscribe(pump));
      pump();
      return () => {
        unsub.forEach((fn) => fn());
        timers.forEach(clearTimeout);
        timers.clear();
        inflight.clear();
      };
    },
  };
}
function Client({
  session,
  name,
  presence,
  onPresenceChange,
  onInteractionChange,
  interactions,
  locks,
  onReadOnlyChange,
}: {
  session: DiagramSession;
  name: string;
  presence: DiagramPresence[];
  onPresenceChange: (value: LocalPresence) => void;
  onInteractionChange: (value: DiagramInteraction) => void;
  interactions: readonly RemoteDiagramInteraction[];
  locks: DiagramAccess["locks"];
  onReadOnlyChange: (readOnly: boolean) => void;
}) {
  const state = useSyncExternalStore(session.subscribe, session.getSnapshot);
  const [readOnly, setReadOnly] = useState(false);
  return (
    <section
      style={{
        minWidth: 0,
        display: "flex",
        flexDirection: "column",
        height: "100%",
      }}
    >
      <header
        style={{
          padding: 12,
          display: "flex",
          gap: 16,
          alignItems: "center",
          background: "white",
        }}
      >
        <strong>{name}</strong>
        <span>
          Révision {state.revision} · {state.pending.length} en attente
        </span>
        <label>
          <input
            type="checkbox"
            checked={readOnly}
            onChange={(e) => {
              setReadOnly(e.target.checked);
              onReadOnlyChange(e.target.checked);
            }}
          />{" "}
          Lecture seule
        </label>
      </header>
      <div style={{ flex: 1, minHeight: 0 }}>
        <CollaborativeDiagramWorkbench
          session={session}
          registry={registry}
          access={{ readOnly, locks }}
          interactions={interactions}
          onInteractionChange={onInteractionChange}
          presence={presence}
          onPresenceChange={onPresenceChange}
        />
      </div>
    </section>
  );
}
export function CollaborationScenario() {
  const [lab] = useState(laboratory);
  const [interactions, setInteractions] = useState<
    (DiagramInteraction | undefined)[]
  >([]);
  const [lockVersion, setLockVersion] = useState(0);
  const [presence, setPresence] = useState<LocalPresence[]>([
    { selectedElementIds: [] },
    { selectedElementIds: [] },
  ]);
  useEffect(() => lab.start(), [lab]);
  const names = ["Alice", "Bob"];
  return (
    <div style={{ height: "100vh", display: "flex", flexDirection: "column" }}>
      <header style={{ padding: 12, background: "#eef2ff" }}>
        Banc de développement · deux sessions indépendantes · latence simulée
        350 ms · serveur en mémoire, sans sauvegarde
      </header>
      <div
        style={{
          flex: 1,
          minHeight: 0,
          display: "grid",
          gridTemplateColumns: "1fr 1fr",
          gap: 2,
        }}
      >
        {lab.sessions.map((session, i) => (
          <Client
            key={i}
            session={session}
            name={names[i]!}
            locks={[...lab.locks]
              .filter(([, owner]) => owner !== i)
              .map(([elementId, owner]) => ({
                elementId,
                ownerSessionId: String(owner),
                ownerName: names[owner]!,
                color: owner === 0 ? "#2563eb" : "#a855f7",
              }))}
            onReadOnlyChange={(value) => {
              lab.readOnly[i] = value;
              if (value) lab.select(i, []);
              setLockVersion(lockVersion + 1);
            }}
            interactions={
              interactions[1 - i]
                ? [
                    {
                      interaction: interactions[1 - i]!,
                      sessionId: String(1 - i),
                      name: names[1 - i]!,
                      color: i === 0 ? "#a855f7" : "#2563eb",
                    },
                  ]
                : []
            }
            onInteractionChange={(value) =>
              setInteractions((previous) => {
                const next = [...previous];
                next[i] = value;
                return next;
              })
            }
            presence={[
              {
                ...presence[1 - i]!,
                sessionId: String(1 - i),
                name: names[1 - i]!,
                color: i === 0 ? "#a855f7" : "#2563eb",
              },
            ]}
            onPresenceChange={(value) => {
              lab.select(i, value.selectedElementIds);
              setPresence((previous) =>
                previous.map((p, j) => (j === i ? value : p)),
              );
            }}
          />
        ))}
      </div>
    </div>
  );
}
