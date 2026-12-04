import { ModelingError } from "./diagnostics.js";
import { validateDocument, MAX_DOCUMENT_BYTES } from "./portable.js";
import { assertSemanticChange, type SemanticPolicy } from "./semantics.js";
import type {
  DiagramDocument,
  DiagramNode,
  DiagramEdge,
  ShapeRegistry,
} from "./model.js";

export type FieldValue = { exists: false } | { exists: true; value: unknown };
export type ElementKind = "node" | "edge";
export type DiagramMutation =
  | { type: "add"; kind: ElementKind; element: DiagramNode | DiagramEdge }
  | { type: "remove"; kind: ElementKind; element: DiagramNode | DiagramEdge }
  | {
      type: "set";
      kind: ElementKind;
      id: string;
      path: readonly string[];
      before: FieldValue;
      after: FieldValue;
    }
  | { type: "title"; before: string; after: string };
export type DiagramTransaction = {
  protocolVersion: 1;
  id: string;
  documentId: string;
  baseRevision: number;
  mutations: readonly DiagramMutation[];
};
export type DiagramSnapshot = { revision: number; document: DiagramDocument };
export type DiagramCommit = {
  revision: number;
  transaction: DiagramTransaction;
};
export class DiagramConflict extends Error {
  constructor(
    message: string,
    public readonly transactionId: string,
  ) {
    super(message);
    this.name = "DiagramConflict";
  }
}
const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value));
function canonical(value: unknown): string {
  if (value === undefined) return "undefined";
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  return `{${Object.keys(value)
    .sort()
    .map(
      (k) =>
        `${JSON.stringify(k)}:${canonical((value as Record<string, unknown>)[k])}`,
    )
    .join(",")}}`;
}
const equal = (a: unknown, b: unknown) => canonical(a) === canonical(b);
const state = (value: unknown): FieldValue =>
  value === undefined ? { exists: false } : { exists: true, value };
const nodeFields = new Set([
  "shapeId",
  "label",
  "position",
  "size",
  "parentId",
  "attachedToId",
  "labelOffset",
]);
const edgeFields = new Set([
  "sourceNodeId",
  "targetNodeId",
  "sourcePort",
  "targetPort",
  "sourceAnchor",
  "targetAnchor",
  "waypoints",
  "kind",
  "label",
  "labelPosition",
]);
const unsafe = new Set(["__proto__", "prototype", "constructor"]);
function validPath(kind: ElementKind, path: readonly string[]): boolean {
  return (
    Array.isArray(path) &&
    path.every(
      (k) =>
        typeof k === "string" &&
        k.length > 0 &&
        k.length <= 80 &&
        !unsafe.has(k),
    ) &&
    ((path.length === 1 &&
      (kind === "node" ? nodeFields : edgeFields).has(path[0]!)) ||
      (path.length === 2 && ["style", "properties"].includes(path[0]!)))
  );
}
function read(
  element: Record<string, unknown>,
  path: readonly string[],
): unknown {
  return path.length === 1
    ? element[path[0]!]
    : (element[path[0]!] as Record<string, unknown> | undefined)?.[path[1]!];
}
function write(
  element: Record<string, unknown>,
  path: readonly string[],
  value: FieldValue,
) {
  const target =
    path.length === 1
      ? element
      : ((element[path[0]!] ??= {}) as Record<string, unknown>);
  const key = path.at(-1)!;
  if (value.exists) target[key] = clone(value.value);
  else delete target[key];
  if (
    path.length === 2 &&
    path[0] === "style" &&
    Object.keys(target).length === 0
  )
    delete element.style;
}
/** JSON-wire validation before any mutation; no executable paths or arbitrary document fields. */
export function parseTransaction(raw: unknown): DiagramTransaction {
  const encoded = JSON.stringify(raw);
  if (
    !encoded ||
    new TextEncoder().encode(encoded).byteLength > MAX_DOCUMENT_BYTES
  )
    throw new ModelingError(
      "core.transaction-too-large-or-missing",
      "Transaction trop grande ou absente",
    );
  const tx = JSON.parse(encoded) as DiagramTransaction;
  if (
    tx?.protocolVersion !== 1 ||
    typeof tx.id !== "string" ||
    !tx.id ||
    tx.id.length > 120 ||
    typeof tx.documentId !== "string" ||
    !tx.documentId ||
    tx.documentId.length > 120 ||
    !Number.isSafeInteger(tx.baseRevision) ||
    tx.baseRevision < 0 ||
    !Array.isArray(tx.mutations) ||
    !tx.mutations.length ||
    tx.mutations.length > 100_000
  )
    throw new ModelingError("core.invalid-transaction", "Transaction invalide");
  const seen = new Set<string>();
  const whole = new Set<string>();
  const fields = new Set<string>();
  for (const m of tx.mutations) {
    if (!m || typeof m !== "object")
      throw new ModelingError("core.invalid-mutation", "Mutation invalide");
    let key: string;
    if (m.type === "title") {
      if (typeof m.before !== "string" || typeof m.after !== "string")
        throw new ModelingError("core.invalid-title", "Titre invalide");
      key = "title";
    } else {
      if (m.kind !== "node" && m.kind !== "edge")
        throw new ModelingError(
          "core.invalid-element-type",
          "Type d’élément invalide",
        );
      if (m.type === "set") {
        if (typeof m.id !== "string" || !m.id || !validPath(m.kind, m.path))
          throw new ModelingError("core.invalid-field", "Champ invalide");
        for (const v of [m.before, m.after])
          if (
            !v ||
            typeof v.exists !== "boolean" ||
            (v.exists && !Object.hasOwn(v, "value"))
          )
            throw new ModelingError(
              "core.invalid-precondition",
              "Précondition invalide",
            );
        const entity = `${m.kind}:${m.id}`;
        if (whole.has(entity))
          throw new ModelingError(
            "core.conflicting-mutations",
            "Mutations contradictoires",
          );
        fields.add(entity);
        key = `${entity}:${JSON.stringify(m.path)}`;
      } else if (m.type === "add" || m.type === "remove") {
        if (!m.element || typeof m.element.id !== "string" || !m.element.id)
          throw new ModelingError("core.invalid-element", "Élément invalide");
        const entity = `${m.kind}:${m.element.id}`;
        if (fields.has(entity))
          throw new ModelingError(
            "core.conflicting-mutations",
            "Mutations contradictoires",
          );
        whole.add(entity);
        key = entity;
      } else
        throw new ModelingError("core.unknown-mutation", "Mutation inconnue");
    }
    if (seen.has(key))
      throw new ModelingError("core.duplicate-mutation", "Mutation dupliquée");
    seen.add(key);
  }
  return tx;
}
/** Derives field-level intent from a local edit; complex edits remain one atomic transaction. */
export function createTransaction(
  before: DiagramDocument,
  after: DiagramDocument,
  metadata: { id: string; baseRevision: number },
): DiagramTransaction | null {
  if (before.id !== after.id || before.schemaVersion !== after.schemaVersion)
    throw new ModelingError(
      "core.change-cannot-replace-document-identity",
      "Un changement ne remplace pas l’identité du document",
    );
  const mutations: DiagramMutation[] = [];
  if (before.title !== after.title)
    mutations.push({ type: "title", before: before.title, after: after.title });
  for (const kind of ["node", "edge"] as const) {
    const old = new Map(
      (kind === "node" ? before.nodes : before.edges).map((e) => [e.id, e]),
    );
    const next = new Map(
      (kind === "node" ? after.nodes : after.edges).map((e) => [e.id, e]),
    );
    for (const [id, element] of old)
      if (!next.has(id)) mutations.push({ type: "remove", kind, element });
    for (const [id, element] of next) {
      const previous = old.get(id);
      if (!previous) {
        mutations.push({ type: "add", kind, element });
        continue;
      }
      const a = previous as unknown as Record<string, unknown>,
        b = element as unknown as Record<string, unknown>;
      for (const key of [
        ...(kind === "node" ? nodeFields : edgeFields),
        "properties",
        "style",
      ]) {
        const paths = ["properties", "style"].includes(key)
          ? [
              ...new Set([
                ...Object.keys((a[key] ?? {}) as object),
                ...Object.keys((b[key] ?? {}) as object),
              ]),
            ].map((k) => [key, k])
          : [[key]];
        for (const path of paths)
          if (!equal(read(a, path), read(b, path)))
            mutations.push({
              type: "set",
              kind,
              id,
              path,
              before: state(read(a, path)),
              after: state(read(b, path)),
            });
      }
    }
  }
  return mutations.length
    ? parseTransaction({
        protocolVersion: 1,
        ...metadata,
        documentId: before.id,
        mutations,
      })
    : null;
}
/** Pure atomic reducer. Host must authenticate, authorize and persist revision+receipt in one DB transaction. */
export function applyTransaction(
  snapshot: DiagramSnapshot,
  input: DiagramTransaction,
  registry: ShapeRegistry,
  policy: SemanticPolicy = {},
): DiagramSnapshot {
  if (!Number.isSafeInteger(snapshot.revision) || snapshot.revision < 0)
    throw new ModelingError("core.invalid-revision", "Révision invalide");
  const tx = parseTransaction(input);
  if (
    snapshot.document.id !== tx.documentId ||
    tx.baseRevision > snapshot.revision
  )
    throw new DiagramConflict("Document ou révision incompatible", tx.id);
  const next = clone(snapshot.document);
  for (const m of tx.mutations) {
    if (m.type === "title") {
      if (next.title !== m.before)
        throw new DiagramConflict("Le titre a changé", tx.id);
      next.title = m.after;
      continue;
    }
    const list = (m.kind === "node" ? next.nodes : next.edges) as (
      | DiagramNode
      | DiagramEdge
    )[];
    const id = m.type === "set" ? m.id : m.element.id;
    const index = list.findIndex((e) => e.id === id);
    if (m.type === "add") {
      if (
        index !== -1 ||
        [...next.nodes, ...next.edges].some((e) => e.id === id)
      )
        throw new DiagramConflict("Identifiant déjà présent", tx.id);
      list.push(clone(m.element));
    } else if (m.type === "remove") {
      if (index < 0 || !equal(list[index], m.element))
        throw new DiagramConflict("L’élément supprimé a changé", tx.id);
      list.splice(index, 1);
    } else {
      if (index < 0) throw new DiagramConflict("Élément supprimé", tx.id);
      const element = list[index] as unknown as Record<string, unknown>;
      if (!equal(state(read(element, m.path)), m.before))
        throw new DiagramConflict(
          `Modification concurrente : ${m.path.join(".")}`,
          tx.id,
        );
      write(element, m.path, m.after);
    }
  }
  validateDocument(next, registry);
  assertSemanticChange(snapshot.document, next, registry, policy);
  if (!Number.isSafeInteger(snapshot.revision + 1))
    throw new ModelingError("core.revision-out-range", "Révision hors limite");
  return { revision: snapshot.revision + 1, document: next };
}
/** Includes linked/parent nodes so a host can enforce locks on dependencies as well as targets. */
export function transactionElementIds(
  tx: DiagramTransaction,
): readonly string[] {
  const ids = new Set<string>();
  for (const m of tx.mutations) {
    if (m.type === "title") continue;
    if (m.type === "set") {
      ids.add(m.id);
      if (
        ["parentId", "attachedToId", "sourceNodeId", "targetNodeId"].includes(
          m.path[0]!,
        )
      )
        for (const value of [m.before, m.after])
          if (value.exists && typeof value.value === "string")
            ids.add(value.value);
    } else {
      ids.add(m.element.id);
      if (m.kind === "edge") {
        const e = m.element as DiagramEdge;
        ids.add(e.sourceNodeId);
        ids.add(e.targetNodeId);
      } else {
        const node = m.element as DiagramNode;
        if (node.parentId) ids.add(node.parentId);
        if (node.attachedToId) ids.add(node.attachedToId);
      }
    }
  }
  return [...ids];
}
