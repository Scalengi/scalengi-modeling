import test from "node:test";
import assert from "node:assert/strict";
import {
  DiagramHistory,
  DiagramSession,
  createDocument,
  createRegistryFromLibraries,
  basicLibrary,
  addNode,
  moveNode,
  renameNode,
  removeNode,
  setElementStyle,
  connectElements,
  createTransaction,
  applyTransaction,
  invertTransaction,
} from "../packages/core/dist/index.js";
const registry = createRegistryFromLibraries([basicLibrary]);
let sequence = 0;
const snapshot = () => ({
  revision: 0,
  document: addNode(
    createDocument("History"),
    registry,
    "core:activity",
    { x: 0, y: 0 },
    "Seed",
  ),
});
const tx = (before, after, revision = 0) =>
  createTransaction(before, after, {
    id: "history-" + ++sequence,
    baseRevision: revision,
  });
const edit = (s, operation, options) => {
  const state = s.getSnapshot();
  const transaction = tx(
    state.document,
    operation(state.document),
    state.revision,
  );
  s.submit(transaction, options);
  return transaction;
};
const add = (doc, label) =>
  addNode(doc, registry, "core:activity", { x: 300, y: 0 }, label);
function authority(initial, clients) {
  let server = initial;
  return (transaction) => {
    server = applyTransaction(server, transaction, registry);
    for (const client of clients)
      client.receive({ revision: server.revision, transaction });
    return server;
  };
}
const state = (s) => s.getHistoryState();

test("local undo/redo are ordinary inverse transactions and preserve IDs", () => {
  const s = new DiagramSession(snapshot(), registry);
  const original = edit(s, (doc) => add(doc, "Alice"));
  const id = original.mutations[0].element.id;
  assert.equal(state(s).undoCount, 1);
  assert.equal(s.undo(), true);
  assert.deepEqual(
    s.getSnapshot().document.nodes.map((n) => n.label),
    ["Seed"],
  );
  assert.equal(state(s).redoCount, 1);
  assert.equal(s.redo(), true);
  assert.equal(s.getSnapshot().document.nodes.at(-1).id, id);
  assert.equal(s.getSnapshot().pending.length, 3);
  assert.equal(s.getSnapshot().pending[1].mutations[0].type, "remove");
  assert.equal(s.getSnapshot().pending[2].mutations[0].type, "add");
});
test("remote additions never enter local history and survive undo and redo", () => {
  const initial = snapshot(),
    alice = new DiagramSession(initial, registry),
    bob = new DiagramSession(initial, registry);
  const commit = authority(initial, [alice, bob]);
  commit(edit(alice, (doc) => add(doc, "Alice")));
  commit(edit(bob, (doc) => add(doc, "Bob")));
  assert.equal(state(alice).undoCount, 1);
  assert.equal(state(bob).undoCount, 1);
  alice.undo();
  commit(alice.getSnapshot().pending[0]);
  assert.deepEqual(
    bob.getSnapshot().document.nodes.map((n) => n.label),
    ["Seed", "Bob"],
  );
  assert.equal(state(bob).undoCount, 1);
  alice.redo();
  commit(alice.getSnapshot().pending[0]);
  assert.deepEqual(
    new Set(bob.getSnapshot().document.nodes.map((n) => n.label)),
    new Set(["Seed", "Alice", "Bob"]),
  );
});
test("undo of a movement keeps a remote label on the same object", () => {
  const initial = snapshot(),
    s = new DiagramSession(initial, registry),
    commit = authority(initial, [s]),
    id = initial.document.nodes[0].id;
  commit(edit(s, (doc) => moveNode(doc, id, { x: 100, y: 50 })));
  const server = s.getSnapshot();
  commit(
    tx(
      server.document,
      renameNode(server.document, id, "Bob"),
      server.revision,
    ),
  );
  s.undo();
  assert.equal(s.getSnapshot().document.nodes[0].label, "Bob");
  assert.deepEqual(s.getSnapshot().document.nodes[0].position, { x: 0, y: 0 });
});
test("undo does not overwrite a later remote change of the same field", () => {
  const initial = snapshot(),
    s = new DiagramSession(initial, registry),
    commit = authority(initial, [s]),
    id = initial.document.nodes[0].id;
  commit(edit(s, (doc) => moveNode(doc, id, { x: 100, y: 0 })));
  const server = s.getSnapshot();
  commit(
    tx(
      server.document,
      moveNode(server.document, id, { x: 200, y: 0 }),
      server.revision,
    ),
  );
  const before = s.getSnapshot();
  assert.throws(() => s.undo(), /Modification concurrente/);
  assert.equal(s.getSnapshot(), before);
  assert.equal(state(s).undoCount, 1);
});
test("undo refuses to remove a node modified or connected by someone else", () => {
  for (const kind of ["rename", "connect"]) {
    const initial = snapshot(),
      s = new DiagramSession(initial, registry),
      commit = authority(initial, [s]);
    commit(edit(s, (doc) => add(doc, "Alice")));
    const server = s.getSnapshot(),
      created = server.document.nodes.at(-1).id;
    const changed =
      kind === "rename"
        ? renameNode(server.document, created, "Bob")
        : connectElements(server.document, {
            sourceNodeId: server.document.nodes[0].id,
            targetNodeId: created,
            kind: "default",
          });
    commit(tx(server.document, changed, server.revision));
    const before = s.getSnapshot();
    assert.throws(() => s.undo());
    assert.equal(s.getSnapshot(), before);
    assert.equal(state(s).undoCount, 1);
  }
});
test("new local edits clear redo, remote edits do not", () => {
  const initial = snapshot(),
    s = new DiagramSession(initial, registry),
    commit = authority(initial, [s]);
  commit(edit(s, (doc) => add(doc, "Alice")));
  s.undo();
  commit(s.getSnapshot().pending[0]);
  const server = s.getSnapshot();
  commit(tx(server.document, add(server.document, "Bob"), server.revision));
  assert.equal(state(s).canRedo, true);
  edit(s, (doc) => add(doc, "New action"));
  assert.equal(state(s).canRedo, false);
});
test("a continuous field edit is one action, and a remote commit ends its capture", () => {
  const initial = snapshot(),
    s = new DiagramSession(initial, registry),
    id = initial.document.nodes[0].id;
  for (const label of ["A", "Al", "Alice"])
    edit(s, (doc) => renameNode(doc, id, label), { historyGroup: "label" });
  assert.equal(state(s).undoCount, 1);
  s.undo();
  assert.equal(s.getSnapshot().document.nodes[0].label, "Seed");
  s.redo();
  assert.equal(s.getSnapshot().document.nodes[0].label, "Alice");
  const t = new DiagramSession(initial, registry),
    commit = authority(initial, [t]);
  commit(
    edit(t, (doc) => renameNode(doc, id, "A"), { historyGroup: "same-focus" }),
  );
  const server = t.getSnapshot();
  commit(
    tx(
      server.document,
      setElementStyle(server.document, id, { fill: "#ff0000" }),
      server.revision,
    ),
  );
  edit(t, (doc) => renameNode(doc, id, "AB"), { historyGroup: "same-focus" });
  assert.equal(state(t).undoCount, 2);
  t.undo();
  assert.equal(t.getSnapshot().document.nodes[0].label, "A");
  assert.equal(t.getSnapshot().document.nodes[0].style.fill, "#ff0000");
});
test("returning to the original field value does not leave an empty undo action", () => {
  const initial = snapshot(),
    s = new DiagramSession(initial, registry),
    id = initial.document.nodes[0].id;
  edit(s, (doc) => renameNode(doc, id, "A"), { historyGroup: "label" });
  edit(s, (doc) => renameNode(doc, id, "Seed"), { historyGroup: "label" });
  assert.equal(state(s).canUndo, false);
});
test("rejected local actions invalidate queued undo even when remote values would satisfy its inverse", () => {
  const initial = snapshot(),
    s = new DiagramSession(initial, registry),
    id = initial.document.nodes[0].id;
  edit(s, (doc) => renameNode(doc, id, "Alice"));
  s.undo();
  const remote = tx(
    initial.document,
    renameNode(initial.document, id, "Alice"),
  );
  s.receive({ revision: 1, transaction: remote });
  assert.equal(s.getSnapshot().document.nodes[0].label, "Alice");
  assert.equal(s.getSnapshot().pending.length, 0);
  assert.equal(s.getSnapshot().conflicts.length, 2);
  assert.equal(state(s).canUndo, false);
  assert.equal(state(s).canRedo, false);
});
test("a rejected undo restores undo; a rejected redo restores redo", () => {
  const initial = snapshot(),
    s = new DiagramSession(initial, registry),
    commit = authority(initial, [s]);
  commit(edit(s, (doc) => add(doc, "Alice")));
  s.undo();
  s.reject(s.getSnapshot().pending[0].id, "Permission changed");
  assert.equal(state(s).canUndo, true);
  assert.equal(state(s).canRedo, false);
  assert.equal(s.getSnapshot().document.nodes.at(-1).label, "Alice");
  s.undo();
  commit(s.getSnapshot().pending[0]);
  s.redo();
  s.reject(s.getSnapshot().pending[0].id, "Locked");
  assert.equal(state(s).canRedo, true);
  assert.equal(state(s).canUndo, false);
  assert.equal(s.getSnapshot().document.nodes.length, 1);
});
test("rejecting an undo preserves independent newer edits and their histories", () => {
  const initial = snapshot(),
    s = new DiagramSession(initial, registry),
    commit = authority(initial, [s]);
  commit(edit(s, (doc) => add(doc, "Alice")));
  s.undo();
  const undo = s.getSnapshot().pending[0];
  edit(s, (doc) => add(doc, "Independent"));
  s.reject(undo.id, "Refused");
  assert.deepEqual(
    s.getSnapshot().document.nodes.map((n) => n.label),
    ["Seed", "Alice", "Independent"],
  );
  assert.equal(state(s).undoCount, 2);
  assert.equal(state(s).canRedo, false);
});
test("multiple pending undos roll back only the rejected intent", () => {
  const initial = snapshot(),
    s = new DiagramSession(initial, registry),
    commit = authority(initial, [s]);
  commit(edit(s, (doc) => add(doc, "A")));
  commit(edit(s, (doc) => add(doc, "B")));
  s.undo();
  const first = s.getSnapshot().pending[0];
  s.undo();
  s.reject(first.id, "B locked");
  assert.deepEqual(
    s.getSnapshot().document.nodes.map((n) => n.label),
    ["Seed", "B"],
  );
  assert.equal(s.getSnapshot().pending.length, 1);
  assert.equal(state(s).undoCount, 1);
  assert.equal(state(s).redoCount, 1);
});
test("resynchronization follows durable accepted/rejected/unseen outcomes", () => {
  const initial = snapshot(),
    s = new DiagramSession(initial, registry);
  const first = edit(s, (doc) => add(doc, "Alice"));
  s.undo();
  const undo = s.getSnapshot().pending[1];
  const server = applyTransaction(initial, first, registry);
  s.synchronize(server, [
    { id: first.id, status: "accepted" },
    { id: undo.id, status: "rejected", message: "Locked" },
  ]);
  assert.equal(state(s).canUndo, true);
  assert.equal(state(s).canRedo, false);
  assert.equal(s.getSnapshot().document.nodes.at(-1).label, "Alice");
});
test("reload forgets undo history but preserves causality of queued compensations", () => {
  const initial = snapshot(),
    s = new DiagramSession(initial, registry),
    id = initial.document.nodes[0].id;
  const local = edit(s, (doc) => renameNode(doc, id, "Alice"));
  s.undo();
  const checkpoint = JSON.parse(JSON.stringify(s.checkpoint()));
  assert.equal(checkpoint.historyDependencies.length, 1);
  const restored = DiagramSession.restore(checkpoint, registry);
  assert.equal(state(restored).canUndo, false);
  assert.equal(state(restored).canRedo, false);
  const remote = tx(
    initial.document,
    renameNode(initial.document, id, "Alice"),
  );
  restored.receive({ revision: 1, transaction: remote });
  assert.equal(restored.getSnapshot().document.nodes[0].label, "Alice");
  assert.equal(restored.getSnapshot().pending.length, 0);
  assert.throws(
    () =>
      DiagramSession.restore(
        {
          ...checkpoint,
          historyDependencies: [{ id: local.id, dependsOn: local.id }],
        },
        registry,
      ),
    /Dépendances/,
  );
});
test("history bounds retained actions, abandoned redo and payloads", () => {
  const initial = snapshot(),
    s = new DiagramSession(initial, registry, {}, { limit: 2 });
  for (const label of ["A", "B", "C"]) edit(s, (doc) => add(doc, label));
  assert.equal(state(s).undoCount, 2);
  s.undo();
  s.undo();
  assert.equal(s.undo(), false);
  assert.deepEqual(
    s.getSnapshot().document.nodes.map((n) => n.label),
    ["Seed", "A"],
  );
  const tiny = new DiagramHistory({ maxBytes: 10 });
  tiny.record(tx(initial.document, add(initial.document, "Large action")));
  assert.equal(tiny.getSnapshot().canUndo, false);
  const disabled = new DiagramSession(initial, registry, {}, false);
  edit(disabled, (doc) => add(doc, "A"));
  assert.equal(disabled.undo(), false);
});
test("authorization, no-ops and immutability hold for undo/redo", () => {
  const initial = snapshot(),
    s = new DiagramSession(initial, registry);
  assert.equal(s.undo(), false);
  const original = edit(s, (doc) => add(doc, "Alice"));
  const before = JSON.stringify(original);
  assert.throws(
    () =>
      s.undo(() => {
        throw new Error("Read only");
      }),
    /Read only/,
  );
  assert.equal(state(s).canUndo, true);
  const inverse = invertTransaction(original, {
    id: "inverse",
    baseRevision: 0,
  });
  assert.equal(JSON.stringify(original), before);
  assert.notEqual(inverse.id, original.id);
  assert.equal(
    inverse.mutations[0].element.id,
    original.mutations[0].element.id,
  );
  s.clearHistory();
  assert.equal(state(s).canUndo, false);
  assert.equal(s.getSnapshot().document.nodes.length, 2);
});

test("inverse transactions restore deletions, links, properties, styles and title atomically", () => {
  const original = snapshot();
  let doc = add(original.document, "Connected");
  const id = doc.nodes[0].id;
  doc = connectElements(doc, {
    sourceNodeId: id,
    targetNodeId: doc.nodes[1].id,
    kind: "default",
  });
  doc.nodes[0].properties = { comment: "original" };
  doc = setElementStyle(doc, id, { fill: "#ff0000", bold: true });
  const s = new DiagramSession({ revision: 0, document: doc }, registry);
  edit(s, (before) => ({ ...removeNode(before, id), title: "Changed title" }));
  s.undo();
  const restored = s.getSnapshot().document;
  assert.equal(restored.title, doc.title);
  assert.deepEqual(
    [...restored.nodes].sort((a, b) => a.id.localeCompare(b.id)),
    [...doc.nodes].sort((a, b) => a.id.localeCompare(b.id)),
  );
  assert.deepEqual(restored.edges, doc.edges);
  s.redo();
  assert.equal(s.getSnapshot().document.title, "Changed title");
  assert.equal(s.getSnapshot().document.edges.length, 0);
});
