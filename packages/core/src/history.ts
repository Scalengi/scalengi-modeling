import { ModelingError } from "./diagnostics.js";
import {
  parseTransaction,
  type DiagramMutation,
  type DiagramTransaction,
} from "./transactions.js";

export type DiagramHistoryOptions = {
  /** Maximum number of local actions retained. Default: 100. */
  limit?: number;
  /** UTF-8 payload budget, including redo and grouping metadata. Default: 10 MiB. */
  maxBytes?: number;
};
export type DiagramHistoryState = {
  canUndo: boolean;
  canRedo: boolean;
  undoCount: number;
  redoCount: number;
};
export type DiagramHistoryDirection = "undo" | "redo";
type Edit = {
  type: "edit";
  id: string;
  entryId: string;
  transaction: DiagramTransaction;
  group?: string;
  dependsOn?: string;
};
type Move = {
  type: DiagramHistoryDirection;
  id: string;
  entryId: string;
  dependsOn: string;
};
type Event = Edit | Move;
type Entry = {
  id: string;
  transaction: DiagramTransaction;
  latestId: string;
  group?: string;
};
export type DiagramHistoryIntent = {
  transaction: DiagramTransaction;
  dependsOn: string;
};
const canonical = (value: unknown): string => {
  if (value === undefined) return "undefined";
  if (!value || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  return `{${Object.keys(value)
    .sort()
    .map(
      (key) =>
        `${JSON.stringify(key)}:${canonical((value as Record<string, unknown>)[key])}`,
    )
    .join(",")}}`;
};
/** Inversion preserves the original field preconditions; never derives intent from a full old snapshot. */
export function invertTransaction(
  transaction: DiagramTransaction,
  metadata: { id: string; baseRevision: number },
): DiagramTransaction {
  const tx = parseTransaction(transaction);
  return parseTransaction({
    ...tx,
    ...metadata,
    mutations: [...tx.mutations]
      .reverse()
      .map((m) =>
        m.type === "add"
          ? { ...m, type: "remove" }
          : m.type === "remove"
            ? { ...m, type: "add" }
            : { ...m, before: m.after, after: m.before },
      ),
  });
}
const pathKey = (m: DiagramMutation) =>
  m.type === "set" ? JSON.stringify([m.kind, m.id, m.path]) : "";
/** Only a continuous edit of the same fields may be grouped. Gestures already arrive atomically. */
function combine(
  a: DiagramTransaction,
  b: DiagramTransaction,
): DiagramTransaction | undefined {
  if (
    a.documentId !== b.documentId ||
    a.mutations.length !== b.mutations.length ||
    a.mutations.some((m) => m.type !== "set") ||
    b.mutations.some((m) => m.type !== "set")
  )
    return;
  const next = new Map(b.mutations.map((m) => [pathKey(m), m]));
  const mutations: DiagramMutation[] = [];
  for (const m of a.mutations) {
    const n = next.get(pathKey(m));
    if (
      m.type !== "set" ||
      n?.type !== "set" ||
      canonical(m.after) !== canonical(n.before)
    )
      return;
    mutations.push({ ...m, after: n.after });
  }
  return { ...a, mutations };
}
/** In-memory intent log. No document snapshots, transport, storage, clock or identity service. */
export class DiagramHistory {
  private events: Event[] = [];
  private undoStack: Entry[] = [];
  private redoStack: Entry[] = [];
  private limit = 100;
  private maxBytes = 10 * 1024 * 1024;
  private enabled = true;
  private documentId?: string;
  private capture?: { group: string; entryId: string };
  constructor(options?: DiagramHistoryOptions | false) {
    this.configure(options);
  }
  configure(options?: DiagramHistoryOptions | false): boolean {
    const limit = options === false ? 0 : (options?.limit ?? 100);
    const maxBytes =
      options === false ? 0 : (options?.maxBytes ?? 10 * 1024 * 1024);
    if (
      !Number.isSafeInteger(limit) ||
      limit < 0 ||
      !Number.isSafeInteger(maxBytes) ||
      maxBytes < 0
    )
      throw new ModelingError(
        "core.invalid-history-limits",
        "Limites d’historique invalides",
      );
    const changed = this.limit !== limit || this.maxBytes !== maxBytes;
    this.limit = limit;
    this.maxBytes = maxBytes;
    this.enabled = limit > 0 && maxBytes > 0;
    if (changed) this.prune();
    return changed;
  }
  getSnapshot(): DiagramHistoryState {
    return Object.freeze({
      canUndo: this.undoStack.length > 0,
      canRedo: this.redoStack.length > 0,
      undoCount: this.undoStack.length,
      redoCount: this.redoStack.length,
    });
  }
  stopCapturing() {
    this.capture = undefined;
  }
  clear() {
    this.events = [];
    this.undoStack = [];
    this.redoStack = [];
    this.documentId = undefined;
    this.stopCapturing();
  }
  /** Returns the previous local transaction required by a grouped edit, if any. */
  record(input: DiagramTransaction, group?: string): string | undefined {
    const transaction = parseTransaction(input);
    if (this.documentId !== transaction.documentId) this.clear();
    this.documentId = transaction.documentId;
    if (!this.enabled) return;
    const top = this.undoStack.at(-1);
    const merge =
      group &&
      top &&
      this.capture?.group === group &&
      this.capture.entryId === top.id &&
      combine(top.transaction, transaction);
    const entryId = merge && top ? top.id : transaction.id;
    const dependsOn = merge && top ? top.latestId : undefined;
    this.events.push({
      type: "edit",
      id: transaction.id,
      entryId,
      transaction,
      group,
      dependsOn,
    });
    this.capture = group ? { group, entryId } : undefined;
    this.rebuild();
    this.prune();
    return dependsOn;
  }
  prepare(
    direction: DiagramHistoryDirection,
    metadata: { id: string; baseRevision: number },
  ): DiagramHistoryIntent | null {
    const entry = (direction === "undo" ? this.undoStack : this.redoStack).at(
      -1,
    );
    if (!entry) return null;
    const transaction =
      direction === "undo"
        ? invertTransaction(entry.transaction, metadata)
        : parseTransaction({ ...entry.transaction, ...metadata });
    return { transaction, dependsOn: entry.latestId };
  }
  /** Call only after applying/accepting the prepared intent locally. */
  commit(direction: DiagramHistoryDirection, transaction: DiagramTransaction) {
    const entry = (direction === "undo" ? this.undoStack : this.redoStack).at(
      -1,
    );
    const prepared = this.prepare(direction, transaction);
    if (
      !entry ||
      !prepared ||
      canonical(prepared.transaction) !==
        canonical(parseTransaction(transaction))
    )
      throw new ModelingError(
        "core.history-changed-during-action",
        "Historique modifié pendant l’action",
      );
    this.events.push({
      type: direction,
      id: transaction.id,
      entryId: entry.id,
      dependsOn: entry.latestId,
    });
    this.stopCapturing();
    this.rebuild();
    this.prune();
  }
  /** A rejected edit/undo/redo invalidates only its dependent history intentions. */
  reject(ids: readonly string[]): readonly string[] {
    const rejected = new Set(ids);
    for (const event of this.events)
      if (event.dependsOn && rejected.has(event.dependsOn))
        rejected.add(event.id);
    const retained = this.events.filter((event) => !rejected.has(event.id));
    if (retained.length !== this.events.length) {
      this.events = retained;
      this.stopCapturing();
      this.rebuild();
    }
    return [...rejected];
  }
  private rebuild() {
    const entries = new Map<string, Entry>();
    this.undoStack = [];
    this.redoStack = [];
    for (const event of this.events) {
      if (event.type === "edit") {
        const previous = entries.get(event.entryId);
        const transaction = previous
          ? combine(previous.transaction, event.transaction)
          : event.transaction;
        if (!transaction) continue;
        const entry: Entry = {
          id: event.entryId,
          transaction,
          latestId: event.id,
          group: event.group,
        };
        entries.set(entry.id, entry);
        this.undoStack = this.undoStack.filter((e) => e.id !== entry.id);
        // A new local edit clears redo; remote commits never enter this log.
        this.redoStack = [];
        if (
          transaction.mutations.some(
            (m) =>
              m.type !== "set" || canonical(m.before) !== canonical(m.after),
          )
        )
          this.undoStack.push(entry);
      } else {
        const from = event.type === "undo" ? this.undoStack : this.redoStack;
        const to = event.type === "undo" ? this.redoStack : this.undoStack;
        const index = from.findIndex((entry) => entry.id === event.entryId);
        if (index < 0) continue;
        const [entry] = from.splice(index, 1);
        const updated = { ...entry!, latestId: event.id };
        entries.set(updated.id, updated);
        to.push(updated);
      }
    }
  }
  private prune() {
    if (!this.enabled) {
      this.clear();
      return;
    }
    let ids = [...new Set(this.events.map((event) => event.entryId))];
    // Prune entire logical actions, including abandoned redo, to bound retained payloads.
    while (
      ids.length &&
      (ids.length > this.limit ||
        new TextEncoder().encode(JSON.stringify(this.events)).byteLength >
          this.maxBytes)
    ) {
      const oldest = ids.shift()!;
      this.events = this.events.filter((event) => event.entryId !== oldest);
      if (this.capture?.entryId === oldest) this.stopCapturing();
    }
    this.rebuild();
  }
}
