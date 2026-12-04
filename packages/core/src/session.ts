import { ModelingError, type DiagnosticParams } from "./diagnostics.js";
import {
  DiagramHistory,
  type DiagramHistoryOptions,
  type DiagramHistoryState,
  type DiagramHistoryDirection,
} from "./history.js";
import {
  applyTransaction,
  parseTransaction,
  type DiagramSnapshot,
  type DiagramTransaction,
  type DiagramCommit,
} from "./transactions.js";
import type { SemanticPolicy } from "./semantics.js";
import { validateDocument } from "./portable.js";
import type { DiagramDocument, ShapeRegistry } from "./model.js";

export type TransactionConflict = {
  transaction: DiagramTransaction;
  /** French default text, or the host's own message for a server refusal. */
  message: string;
  /** Present when the engine refused the change: stable translation key. */
  code?: string;
  params?: DiagnosticParams;
};
export type TransactionResolution = {
  id: string;
  status: "accepted" | "rejected" | "unseen";
  message?: string;
};
export type DiagramCheckpoint = {
  protocolVersion: 1;
  confirmed: DiagramSnapshot;
  pending: readonly DiagramTransaction[];
  conflicts: readonly TransactionConflict[];
  /** Causality of pending undo/redo delivery, not a persistent undo log. */
  historyDependencies?: readonly { id: string; dependsOn: string }[];
};
export type DiagramSessionState = {
  revision: number;
  document: DiagramDocument;
  pending: readonly DiagramTransaction[];
  conflicts: readonly TransactionConflict[];
};
function immutable<T>(input: T): T {
  const value = structuredClone(input);
  function freeze(v: unknown) {
    if (v && typeof v === "object") {
      Object.values(v).forEach(freeze);
      Object.freeze(v);
    }
  }
  freeze(value);
  return value;
}
/** Transport-free optimistic client. Scalengi sends pending[0] and supplies server-ordered commits. */
export class DiagramSession {
  private confirmed: DiagramSnapshot;
  private state: DiagramSessionState;
  private listeners = new Set<() => void>();
  private history: DiagramHistory;
  private historyDependencies = new Map<string, string>();
  constructor(
    snapshot: DiagramSnapshot,
    private readonly registry: ShapeRegistry,
    private readonly policy: SemanticPolicy = {},
    history?: DiagramHistoryOptions | false,
  ) {
    this.history = new DiagramHistory(history);
    this.checkSnapshot(snapshot);
    this.confirmed = immutable(snapshot);
    this.state = immutable({
      ...snapshot,
      document: snapshot.document,
      pending: [],
      conflicts: [],
    });
  }
  private checkSnapshot(snapshot: DiagramSnapshot) {
    if (!Number.isSafeInteger(snapshot.revision) || snapshot.revision < 0)
      throw new ModelingError("core.invalid-revision", "Révision invalide");
    validateDocument(snapshot.document, this.registry);
  }
  checkpoint(): DiagramCheckpoint {
    const historyDependencies = [...this.historyDependencies]
      .filter(([, dependsOn]) =>
        this.state.pending.some((tx) => tx.id === dependsOn),
      )
      .map(([id, dependsOn]) => ({ id, dependsOn }));
    return immutable({
      protocolVersion: 1,
      confirmed: this.confirmed,
      pending: this.state.pending,
      conflicts: this.state.conflicts,
      ...(historyDependencies.length ? { historyDependencies } : {}),
    });
  }
  static restore(
    checkpoint: DiagramCheckpoint,
    registry: ShapeRegistry,
    policy: SemanticPolicy = {},
  ): DiagramSession {
    if (
      checkpoint.protocolVersion !== 1 ||
      !Array.isArray(checkpoint.pending) ||
      !Array.isArray(checkpoint.conflicts)
    )
      throw new ModelingError("core.invalid-checkpoint", "Checkpoint invalide");
    const session = new DiagramSession(checkpoint.confirmed, registry, policy);
    // Checkpoints restore delivery, never an undo log from a previous browser session.
    const pending = checkpoint.pending.map(parseTransaction);
    if (new Set(pending.map((t) => t.id)).size !== pending.length)
      throw new ModelingError(
        "core.duplicate-transactions",
        "Transactions dupliquées",
      );
    const conflicts = checkpoint.conflicts.map((c) => ({
      transaction: parseTransaction(c.transaction),
      message: String(c.message).slice(0, 1000),
    }));
    const dependencies = checkpoint.historyDependencies ?? [];
    const pendingOrder = new Map(pending.map((tx, i) => [tx.id, i]));
    if (!Array.isArray(dependencies) || dependencies.length > pending.length)
      throw new ModelingError(
        "core.invalid-history-dependencies",
        "Dépendances d’historique invalides",
      );
    for (const dependency of dependencies) {
      if (
        !dependency ||
        !pendingOrder.has(dependency.id) ||
        !pendingOrder.has(dependency.dependsOn) ||
        pendingOrder.get(dependency.dependsOn)! >=
          pendingOrder.get(dependency.id)! ||
        session.historyDependencies.has(dependency.id)
      )
        throw new ModelingError(
          "core.invalid-history-dependencies",
          "Dépendances d’historique invalides",
        );
      session.historyDependencies.set(dependency.id, dependency.dependsOn);
    }
    session.publish(pending, conflicts);
    return session;
  }
  getSnapshot = (): DiagramSessionState => this.state;
  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
  private publish(
    pending: readonly DiagramTransaction[],
    conflicts: readonly TransactionConflict[],
  ) {
    const invalid = new Set(
      this.history.reject(conflicts.map((c) => c.transaction.id)),
    );
    let view = this.confirmed;
    const retained: DiagramTransaction[] = [],
      failed = [...conflicts];
    for (const tx of pending) {
      try {
        if (invalid.has(this.historyDependencies.get(tx.id) ?? ""))
          invalid.add(tx.id);
        if (invalid.has(tx.id))
          throw new ModelingError(
            "core.action-depends-on-rejected-change",
            "Action dépendante d’une modification refusée",
          );
        view = applyTransaction(view, tx, this.registry, this.policy);
        retained.push(tx);
      } catch (error) {
        invalid.add(tx.id);
        failed.push({
          transaction: tx,
          message: error instanceof Error ? error.message : "Conflit",
          ...(error instanceof ModelingError
            ? { code: error.code, params: error.params }
            : {}),
        });
      }
    }
    this.history.reject([...invalid]);
    const retainedIds = new Set(retained.map((tx) => tx.id));
    for (const id of this.historyDependencies.keys())
      if (!retainedIds.has(id)) this.historyDependencies.delete(id);
    this.state = immutable({
      revision: this.confirmed.revision,
      document: view.document,
      pending: retained,
      conflicts: failed,
    });
    for (const listener of this.listeners) listener();
  }
  getHistoryState(): DiagramHistoryState {
    return this.history.getSnapshot();
  }
  configureHistory(options?: DiagramHistoryOptions | false) {
    if (this.history.configure(options))
      this.publish(this.state.pending, this.state.conflicts);
  }
  clearHistory() {
    this.history.clear();
    this.publish(this.state.pending, this.state.conflicts);
  }
  undo(authorize?: (transaction: DiagramTransaction) => void): boolean {
    return this.moveHistory("undo", authorize);
  }
  redo(authorize?: (transaction: DiagramTransaction) => void): boolean {
    return this.moveHistory("redo", authorize);
  }
  private moveHistory(
    direction: DiagramHistoryDirection,
    authorize?: (transaction: DiagramTransaction) => void,
  ): boolean {
    const intent = this.history.prepare(direction, {
      id: crypto.randomUUID(),
      baseRevision: this.confirmed.revision,
    });
    if (!intent) return false;
    authorize?.(intent.transaction);
    this.checkSubmission(intent.transaction);
    this.history.commit(direction, intent.transaction);
    if (this.state.pending.some((tx) => tx.id === intent.dependsOn))
      this.historyDependencies.set(intent.transaction.id, intent.dependsOn);
    this.publish(
      [...this.state.pending, intent.transaction],
      this.state.conflicts,
    );
    return true;
  }
  submit(
    input: DiagramTransaction,
    options?: { historyGroup?: string; recordHistory?: boolean },
  ) {
    const tx = this.checkSubmission(input);
    if (options?.recordHistory === false) this.history.stopCapturing();
    const dependsOn =
      options?.recordHistory === false
        ? undefined
        : this.history.record(tx, options?.historyGroup);
    if (dependsOn && this.state.pending.some((p) => p.id === dependsOn))
      this.historyDependencies.set(tx.id, dependsOn);
    this.publish([...this.state.pending, tx], this.state.conflicts);
  }
  private checkSubmission(input: DiagramTransaction): DiagramTransaction {
    const tx = parseTransaction(input);
    if (tx.baseRevision !== this.confirmed.revision)
      throw new ModelingError(
        "core.local-edit-based-on-outdated-revision",
        "Édition locale basée sur une révision périmée",
      );
    if (
      this.state.pending.some((p) => p.id === tx.id) ||
      this.state.conflicts.some((p) => p.transaction.id === tx.id)
    )
      throw new ModelingError(
        "core.transaction-identifier-reused",
        "Identifiant de transaction réutilisé",
      );
    applyTransaction(
      { revision: this.state.revision, document: this.state.document },
      tx,
      this.registry,
      this.policy,
    );
    return tx;
  }
  receive(commit: DiagramCommit) {
    if (!Number.isSafeInteger(commit.revision) || commit.revision < 1)
      throw new ModelingError("core.invalid-revision", "Révision invalide");
    if (commit.transaction.documentId !== this.confirmed.document.id)
      throw new ModelingError(
        "core.incompatible-document",
        "Document incompatible",
      );
    if (commit.revision <= this.confirmed.revision) return; // duplicate delivery from the authenticated host stream
    if (commit.revision !== this.confirmed.revision + 1)
      throw new ModelingError(
        "core.missing-revision-resynchronization-required",
        "Révision manquante : resynchronisation requise",
      );
    const accepted = applyTransaction(
      this.confirmed,
      commit.transaction,
      this.registry,
      this.policy,
    );
    if (!this.state.pending.some((tx) => tx.id === commit.transaction.id))
      this.history.stopCapturing();
    this.confirmed = immutable(accepted);
    this.publish(
      this.state.pending.filter((t) => t.id !== commit.transaction.id),
      this.state.conflicts,
    );
  }
  reject(id: string, message: string) {
    const tx = this.state.pending.find((t) => t.id === id);
    if (!tx) return;
    this.publish(
      this.state.pending.filter((t) => t.id !== id),
      [...this.state.conflicts, { transaction: tx, message }],
    );
  }
  /** Host must query durable receipts for EVERY pending ID at the same consistent snapshot. */
  synchronize(
    snapshot: DiagramSnapshot,
    resolutions: readonly TransactionResolution[],
  ) {
    this.checkSnapshot(snapshot);
    if (
      snapshot.document.id !== this.confirmed.document.id ||
      snapshot.revision < this.confirmed.revision
    )
      throw new ModelingError(
        "core.incompatible-snapshot",
        "Snapshot incompatible",
      );
    const outcomes = new Map(resolutions.map((r) => [r.id, r]));
    if (
      outcomes.size !== resolutions.length ||
      this.state.pending.some((t) => !outcomes.has(t.id))
    )
      throw new ModelingError(
        "core.missing-or-duplicate-results-for-pending",
        "Résultats manquants ou dupliqués pour les transactions en attente",
      );
    const pending: DiagramTransaction[] = [],
      conflicts = [...this.state.conflicts];
    for (const tx of this.state.pending) {
      const result = outcomes.get(tx.id)!;
      if (result.status === "unseen") pending.push(tx);
      else if (result.status === "rejected")
        conflicts.push({
          transaction: tx,
          message: result.message ?? "Modification refusée",
        });
      else if (result.status !== "accepted")
        throw new ModelingError(
          "core.invalid-transaction-result",
          "Résultat de transaction invalide",
        );
    }
    this.confirmed = immutable(snapshot);
    this.publish(pending, conflicts);
  }
  dismissConflict(id: string) {
    this.publish(
      this.state.pending,
      this.state.conflicts.filter((c) => c.transaction.id !== id),
    );
  }
}
