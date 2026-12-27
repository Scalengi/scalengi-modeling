# Rules: public API and saved documents

Read this before touching an export of `packages/*/src/index.ts`, `packages/core/src/model.ts`, `portable.ts`, `transactions.ts`, a shape identifier or an error code. Background: [architecture](../architecture.md), [integration](../integration.md), [ADR 0001](../adr/0001-source-de-verite.md), [ADR 0026](../adr/0026-diagnostics-codes.md).

| Rule | Why | Checked by |
| --- | --- | --- |
| In 1.x the public API only grows: a new parameter or field is optional, and nothing is renamed or removed. | Hosts update when they choose, and their code must still compile. | `tests/api-surface.test.mjs` shows the change; review decides |
| `tests/api-surface.json` is refreshed by its command, never by hand, and the pull request explains the difference. | An edited snapshot hides the change it should show. | `scripts/guard.py` |
| A document saved by any 1.x version opens unchanged in the next one. | It is somebody's work, stored by a host we do not see. | `tests/contracts.test.mjs`, review |
| A new field in the saved document is a decision, not a detail: ask first. | The format is closed, so an older version refuses a document that has it. | review |
| A shape identifier, a property name or an error code is never renamed. | Saved documents and hosts refer to it. | review |
| What cannot be kept is reported, never dropped silently. | People find a loss too late, once the original is gone. | the tests of each converter |
| Every change to a document is one transaction that can be undone. | Undo and collaboration depend on it. | `tests/history.test.mjs`, `tests/collaboration.test.mjs` |
| Nothing made for one host enters a package: offer an extension point. | The package serves any application. | `pnpm lint` for imports, review |

## Tests that go with it

1. A document written by the previous release, not by the new code: it opens, and saving it again loses nothing.
2. The change, then undo, then redo: the document is the same as before, then the same as after.
3. The same change with a colleague editing at the same time, when it touches a transaction.
4. `pnpm test:packed` and `pnpm test:release`: the archive works outside the repository.
