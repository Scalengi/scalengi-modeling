import test from "node:test";
import assert from "node:assert/strict";
import {
  createDocument,
  addNode,
  connectNodes,
  moveNode,
  renameNode,
  removeNode,
  setElementStyle,
  createRegistryFromLibraries,
  createTransaction,
  applyTransaction,
  parseTransaction,
  DiagramSession,
  transactionElementIds,
  addPartition,
  reorderPartition,
} from "../packages/core/dist/index.js";
import { bundledLibraries } from "../packages/libraries/dist/index.js";
const registry = createRegistryFromLibraries(bundledLibraries);
const fixture = () => {
  let doc = addNode(
    createDocument(),
    registry,
    "core:activity",
    { x: 0, y: 0 },
    "A",
  );
  doc = addNode(doc, registry, "core:activity", { x: 300, y: 0 }, "B");
  return { doc, a: doc.nodes[0].id, b: doc.nodes[1].id };
};
let sequence = 0;
const tx = (before, after, revision = 0) =>
  createTransaction(before, after, {
    id: `test-${++sequence}`,
    baseRevision: revision,
  });

test("two clients merge independent fields and style keys without losing edits", () => {
  const { doc, a } = fixture();
  const snapshot = { revision: 0, document: doc };
  const alice = new DiagramSession(snapshot, registry),
    bob = new DiagramSession(snapshot, registry);
  const ta = tx(doc, renameNode(doc, a, "Alice")),
    tb = tx(doc, setElementStyle(doc, a, { fill: "#ff0000" }));
  alice.submit(ta);
  bob.submit(tb);
  let server = applyTransaction(snapshot, ta, registry);
  for (const client of [alice, bob])
    client.receive({ revision: 1, transaction: ta });
  server = applyTransaction(server, tb, registry);
  for (const client of [alice, bob])
    client.receive({ revision: 2, transaction: tb });
  assert.deepEqual(alice.getSnapshot().document, server.document);
  assert.deepEqual(bob.getSnapshot().document, server.document);
  assert.equal(bob.getSnapshot().document.nodes[0].label, "Alice");
  assert.equal(bob.getSnapshot().document.nodes[0].style.fill, "#ff0000");
  assert.equal(bob.getSnapshot().pending.length, 0);
  const x = tx(
    server.document,
    setElementStyle(server.document, a, { bold: true }),
    2,
  );
  const y = tx(
    server.document,
    setElementStyle(server.document, a, { italic: true }),
    2,
  );
  const result = applyTransaction(
    applyTransaction(server, x, registry),
    y,
    registry,
  );
  assert.deepEqual(result.document.nodes[0].style, {
    fill: "#ff0000",
    bold: true,
    italic: true,
  });
});

test("same-field conflict is explicit, atomic and retains the rejected user intent", () => {
  const { doc, a, b } = fixture();
  const snapshot = { revision: 0, document: doc };
  const client = new DiagramSession(snapshot, registry);
  const local = tx(
    doc,
    renameNode(renameNode(doc, a, "Local"), b, "Other edit"),
  );
  const remote = tx(doc, renameNode(doc, a, "Remote"));
  client.submit(local);
  client.receive({ revision: 1, transaction: remote });
  assert.equal(client.getSnapshot().conflicts.length, 1);
  assert.equal(client.getSnapshot().conflicts[0].transaction.id, local.id);
  assert.equal(client.getSnapshot().document.nodes[1].label, "B");
  const server = applyTransaction(snapshot, remote, registry),
    before = structuredClone(server);
  assert.throws(() => applyTransaction(server, local, registry), /concurrente/);
  assert.deepEqual(server, before);
});

test("deletion versus new remote connection cannot create an orphan or silently remove the link", () => {
  const { doc, a, b } = fixture(),
    snapshot = { revision: 0, document: doc };
  const deletion = tx(doc, removeNode(doc, a));
  const connection = tx(doc, connectNodes(doc, a, b));
  const linked = applyTransaction(snapshot, connection, registry);
  assert.throws(() => applyTransaction(linked, deletion, registry), /orphelin/);
  const deleted = applyTransaction(snapshot, deletion, registry);
  assert.throws(
    () => applyTransaction(deleted, connection, registry),
    /orphelin/,
  );
});

test("ordered delivery, duplicates and gaps have predictable behavior", () => {
  const { doc, a } = fixture(),
    snapshot = { revision: 0, document: doc };
  const client = new DiagramSession(snapshot, registry),
    edit = tx(doc, renameNode(doc, a, "new"));
  const before = client.getSnapshot();
  assert.throws(
    () => client.receive({ revision: 2, transaction: edit }),
    /manquante/,
  );
  assert.strictEqual(client.getSnapshot(), before);
  client.receive({ revision: 1, transaction: edit });
  const accepted = client.getSnapshot();
  client.receive({ revision: 1, transaction: edit });
  assert.strictEqual(client.getSnapshot(), accepted);
});

test("reconnect after lost acknowledgement uses receipts and preserves offline changes", () => {
  const { doc, a, b } = fixture(),
    snapshot = { revision: 0, document: doc };
  let client = new DiagramSession(snapshot, registry);
  const first = tx(doc, renameNode(doc, a, "Saved"));
  client.submit(first);
  const second = tx(
    client.getSnapshot().document,
    renameNode(client.getSnapshot().document, b, "Offline"),
  );
  client.submit(second);
  client = DiagramSession.restore(
    JSON.parse(JSON.stringify(client.checkpoint())),
    registry,
  );
  const server = applyTransaction(snapshot, first, registry);
  assert.throws(() => client.synchronize(server, []), /manquants/);
  client.synchronize(server, [
    { id: first.id, status: "accepted" },
    { id: second.id, status: "unseen" },
  ]);
  assert.equal(client.getSnapshot().pending.length, 1);
  assert.equal(client.getSnapshot().document.nodes[1].label, "Offline");
  const final = applyTransaction(server, second, registry);
  client.receive({ revision: 2, transaction: second });
  assert.deepEqual(client.getSnapshot().document, final.document);
});

test("rejected operation rolls back dependents but preserves independent later edits", () => {
  const { doc, a, b } = fixture(),
    client = new DiagramSession({ revision: 0, document: doc }, registry);
  const first = tx(doc, renameNode(doc, a, "First"));
  client.submit(first);
  const second = tx(
    client.getSnapshot().document,
    renameNode(client.getSnapshot().document, a, "Dependent"),
  );
  client.submit(second);
  const third = tx(
    client.getSnapshot().document,
    renameNode(client.getSnapshot().document, b, "Independent"),
  );
  client.submit(third);
  client.reject(first.id, "Droit retiré");
  assert.equal(client.getSnapshot().document.nodes[0].label, "A");
  assert.equal(client.getSnapshot().document.nodes[1].label, "Independent");
  assert.equal(client.getSnapshot().pending.length, 1);
  assert.equal(client.getSnapshot().conflicts.length, 2);
});

test("lane reorder is one atomic transaction, preserving children and stable references", () => {
  let doc = addNode(createDocument(), registry, "bpmn:pool", { x: 0, y: 0 });
  const pool = doc.nodes[0].id;
  doc = addPartition(doc, registry, pool);
  doc = addPartition(doc, registry, pool);
  const lanes = doc.nodes.filter((n) => n.shapeId === "bpmn:lane");
  const edit = tx(
    doc,
    reorderPartition(doc, registry, lanes[1].id, lanes[0].id, "before"),
  );
  const result = applyTransaction(
    { revision: 0, document: doc },
    edit,
    registry,
  );
  assert.deepEqual(
    result.document,
    reorderPartition(doc, registry, lanes[1].id, lanes[0].id, "before"),
  );
});

test("wire protocol rejects unsafe paths, duplicate writes and malformed payloads", () => {
  const { doc, a } = fixture(),
    good = tx(doc, renameNode(doc, a, "new"));
  assert.throws(
    () =>
      parseTransaction({
        ...good,
        mutations: [
          {
            type: "set",
            kind: "node",
            id: a,
            path: ["properties", "__proto__"],
            before: { exists: false },
            after: { exists: true, value: 1 },
          },
        ],
      }),
    /Champ/,
  );
  assert.throws(
    () =>
      parseTransaction({
        ...good,
        mutations: [...good.mutations, ...good.mutations],
      }),
    /dupliquée/,
  );
  assert.throws(
    () => parseTransaction({ ...good, baseRevision: -1 }),
    /invalide/,
  );
  assert.throws(
    () => parseTransaction({ ...good, protocolVersion: 2 }),
    /invalide/,
  );
  assert.throws(
    () =>
      applyTransaction(
        { revision: 0, document: doc },
        { ...good, documentId: "other" },
        registry,
      ),
    /incompatible/,
  );
});

test("many clients converge under delayed delivery of independent edits", () => {
  let doc = createDocument();
  for (let i = 0; i < 20; i++)
    doc = addNode(doc, registry, "core:activity", { x: i * 200, y: 0 });
  let server = { revision: 0, document: doc };
  const clients = doc.nodes.map(() => new DiagramSession(server, registry));
  const transactions = doc.nodes.map((node, i) =>
    tx(doc, renameNode(doc, node.id, `User ${i}`)),
  );
  transactions.forEach((t, i) => clients[i].submit(t));
  const commits = [];
  for (const transaction of transactions.toReversed()) {
    server = applyTransaction(server, transaction, registry);
    commits.push({ revision: server.revision, transaction });
  }
  for (const client of clients)
    for (const commit of commits) {
      client.receive(commit);
      client.receive(commit);
    }
  for (const client of clients) {
    assert.deepEqual(client.getSnapshot().document, server.document);
    assert.equal(client.getSnapshot().pending.length, 0);
    assert.equal(client.getSnapshot().conflicts.length, 0);
  }
});

test("lock targets include connection endpoints; session data cannot be mutated by host consumers", () => {
  const { doc, a, b } = fixture();
  const connection = tx(doc, connectNodes(doc, a, b));
  assert.ok(transactionElementIds(connection).includes(a));
  assert.ok(transactionElementIds(connection).includes(b));
  const client = new DiagramSession({ revision: 0, document: doc }, registry);
  assert.throws(() => {
    client.getSnapshot().document.nodes[0].label = "oops";
  }, TypeError);
  doc.nodes[0].label = "external";
  assert.equal(client.getSnapshot().document.nodes[0].label, "A");
});
