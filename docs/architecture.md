# Architecture

How Scalengi Modeling is organised today, and where to start for each kind of
change. Decisions and their reasons are in the [ADRs](adr/README.md).

## Principles

- **The document is the source of truth.** `DiagramDocument` (in `core`) is
  plain JSON: nodes, edges, geometry, properties, styles. The renderer never
  stores state of its own in it, so documents can be saved, converted and
  shared without React.
- **Every change is a transaction.** Operations compute a new document; the
  editor turns the difference into a transaction with per-field preconditions.
  The same path serves a single user, undo and redo, and collaboration.
- **The host owns the outside world.** Identity, permissions, storage and the
  collaboration transport are the embedding application's. The package
  exposes callbacks and data, never network calls.
- **Imported files are untrusted.** Sizes are bounded, XML is pre-scanned, and
  every converter ends with `validateDocument`.

## Modules

The eight modules ship in one archive, `@scalengi/modeling`. `pnpm lint`
enforces who may import whom.

```mermaid
flowchart TD
  Host[Host application] --> React[react: provider, canvas, panels]
  Host --> Codecs[bpmn, archimate, uml, diagram-xml]
  React --> Core[core: document, operations, transactions]
  React --> Libraries[libraries: shapes and rules]
  Libraries --> Core
  Codecs --> Core
  UML[uml] --> Libraries
  Host --> Layout[layout: automatic layout]
  Layout --> Codecs
```

| Module | May import | Holds |
| --- | --- | --- |
| `core` | nothing outside itself | Document model and validation, operations, containment and lanes, routing, transactions, sessions, history, diagnostics, XML entry guard |
| `libraries` | `core` | Shape definitions per notation and their rules (`bpmn-rules.ts`, `grafcet.ts`, `uml-notation.ts`…) |
| `bpmn`, `archimate`, `diagram-xml` | `core`, `@xmldom/xmldom` | Converters to and from their formats |
| `uml` | `core`, `libraries`, `@xmldom/xmldom` | UML XMI converter |
| `layout` | `core`, `bpmn` | Automatic BPMN layout, adapted from bpmn-auto-layout (MIT); the host passes it to the editor by library, `autoLayout={{ bpmn: bpmnAutoLayout }}` |
| `react` | `core`, React, React Flow, `lucide-react`, `html-to-image` | Canvas, palette, properties, compositions, image export |

## From a gesture to a saved document

1. **Projection.** `react/src/canvas-projection.ts` turns the document into
   React Flow cards and links. It is a pure function, tested without a browser
   in `tests/canvas-projection.test.mjs`.
2. **Gesture.** While a shape moves or resizes, `CanvasGesture`
   (`canvas-gesture.ts`) holds the previewed geometry. Peers see it as
   interactions; the document does not change yet.
3. **Change.** At the end of the gesture, `node-changes.ts` computes the edited
   document with the `core` operations (`moveNode`, `adoptNode`,
   `resizeContainer`, `followMovedNodes`) and calls `onChange` once.
4. **Transaction.** `provider.tsx` checks access, turns the change into a
   transaction (`createTransaction`), applies it with `applyTransaction`
   (validation and notation rules), records it in the personal history and
   hands it to the host.
5. **Collaboration.** `DiagramSession` keeps the confirmed snapshot and the
   pending transactions, rebases them on remote changes and reports conflicts.

## Where to start

| Change | Start in | Check with |
| --- | --- | --- |
| A new shape | `libraries/src/<notation>.ts`, type `ShapeDefinition` in `core/src/model.ts` | `pnpm test:unit` (translations of titles and fields), the notation scenario in the studio |
| A notation rule | `validateSemantics` on the shape, e.g. `libraries/src/bpmn-rules.ts`; issues are `SemanticIssue` | Rule tests in `tests/*.test.mjs`; a rule may never let an edit add a new defect |
| A document operation | `core/src/operations.ts`, `partitions.ts`, `containment.ts` | `tests/contracts.test.mjs`, then the affected browser scenario |
| A canvas interaction | `react/src/node-changes.ts`, `canvas-links.ts`, `partition-gestures.ts`, `node.tsx` | `tests/e2e/relations.spec.ts`, `bpmn-containers.spec.ts`, `history.spec.ts` |
| A menu, palette or panel | `controls.tsx`, `quick-drop.tsx`, `properties.tsx`, `domain-properties.tsx`; keyboard behaviour in `menu-keyboard.ts` | `tests/demo/keyboard-menus.spec.ts`, desktop and mobile |
| A file format | A `DiagramCodec` (`core/src/codecs.ts`) in its module; call `assertXmlInput` first and `validateDocument` last | `tests/import-boundaries.test.mjs` (hostile corpus), the format's tests, `pnpm test:bpmn-xsd` for BPMN |
| An error or warning | `new ModelingError(code, frenchTemplate, params)` or `diagnostic(…)`; texts in `react/src/locales/diagnostics.{en,es}.ts` | `tests/localization.test.mjs` |
| Interface text | French in the source, `react/src/locales/{en,es}.ts` | `tests/localization.test.mjs` |
| A public export | `packages/*/src/index.ts` | `tests/api-surface.test.mjs`; refresh with `UPDATE_API_SURFACE=1` |
| Distribution | `scripts/prepare-release.mjs`, `scripts/test-release.mjs` | `pnpm test:packed`, `pnpm test:release` |

## The canvas in more detail

`react/src/editor.tsx` composes the canvas from modules with explicit inputs:

| File | Role |
| --- | --- |
| `canvas-projection.ts` | Cards and links from the document; lanes, depths, link culling |
| `canvas-cards.ts` | Cards shown: projection merged with the gesture in progress and the selection |
| `canvas-gesture.ts` | Gesture state and interaction announcements to peers |
| `node-changes.ts` | React Flow changes to document changes; alignment snap; selection and presence |
| `partition-gestures.ts` | Lane add, live divider preview, commit and cancel |
| `canvas-links.ts` | Connect tool, outline press, quick-add grips, palette after a released link |
| `canvas-overlays.tsx`, `canvas-flow.ts`, `quick-add-tracking.ts` | Overlays, React Flow settings and labels, quick-add hover |

Large canvases render only the visible part when every link stays inside the
box of its two shapes ([ADR 0018](adr/0018-performances-grands-canevas.md)).
`pnpm benchmark:canvas`, with the studio running on port 4187, measures 1,000
to 10,000 shapes.

## Languages

Interface labels are French in the source and translated at render time.
Engine and converter messages carry stable codes
([ADR 0026](adr/0026-diagnostics-codes.md)); the full list is in
[diagnostics.md](diagnostics.md). Document content is never translated
([ADR 0024](adr/0024-langues-editeur.md)).

## What is not here

Accounts, storage, server validation, permissions and network transport are the
host's. The development studio and research material are not distributed in
the archive.
