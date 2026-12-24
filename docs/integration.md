# Integrating Scalengi Modeling

One package with public subpaths. React and React DOM 19 are peer
dependencies. The host application provides its navigation, permissions,
storage and network transport; the package owns the canvas and its gestures.

```tsx
import { useState } from "react";
import { createDocument, createRegistryFromLibraries } from "@scalengi/modeling/core";
import { bpmnLibrary, flowchartLibrary, basicLibrary } from "@scalengi/modeling/libraries";
import { DiagramWorkbench } from "@scalengi/modeling/react";
import "@scalengi/modeling/style.css";

const registry = createRegistryFromLibraries([basicLibrary, bpmnLibrary, flowchartLibrary]);
export function Editor() {
  const [document, setDocument] = useState(() => createDocument("My diagram"));
  return (
    <div style={{ height: "100dvh" }}>
      <DiagramWorkbench document={document} registry={registry} onChange={setDocument} />
    </div>
  );
}
```

## Composing the interface

`DiagramProvider`, `DiagramCanvas`, `DiagramInspector`, `DiagramToolDock`,
`DiagramPalette`, `DiagramToolbar` and `useDiagramEditor` compose the same
features without importing renderer objects. Do not reimplement canvas
interactions in the host application.

The controller exposes selection, shape creation, renaming, links, styles,
removal, framing and the library panel. The right panel accepts business
content through `DiagramInspector.panel`, and properties can receive
`renderElementProperties`. The host keeps its business data by occurrence id;
the package imports no host route.

The host picks the libraries with `createRegistryFromLibraries`.
`paletteLibraryIds` limits the palette and the creation commands, not the
licence. Uncontrolled favourites are kept in the browser; pass
`favoriteShapeIds` and `onFavoriteShapeIdsChange` to keep them in memory or in
the host's user profile instead, with no access to the package's local storage.

## Documents and files

The v1 JSON document is independent of rendering objects. Keep the ids of the
document, shapes and links across edits and saves. Importing a notation is a
conversion: do not match business links by label.

`validateDocument`, `importDocument`, `exportDocument` and the converters
validate untrusted data. Bound the file size before `file.text()`. A refused
import leaves the current document untouched. `projectForCodec` lists the ids
a partial export leaves out; the application asks for confirmation.

The `/bpmn`, `/archimate`, `/uml` and `/diagram-xml` subpaths expose the
converters; the last one exports `diagramXmlCodec`. See
[formats and limits](formats.md).

## Automatic layout

The editor lays nothing out by itself: the host gives each library its engine.
The `layout` module holds the one for BPMN.

```tsx
import { bpmnAutoLayout } from "@scalengi/modeling/layout";

<DiagramEditor autoLayout={{ bpmn: bpmnAutoLayout }} /* … */ />;
```

The palette then shows a layout button next to the library choice, hidden when
the active library has no engine for the open diagram. After an import, the
host can run it itself with `controller.autoLayout("bpmn", "horizontal")` (or
`"vertical"`): every element and link keeps its id, and the result is one
change that can be undone. A diagram that breaks BPMN rules, which an export
would refuse, is laid out too. `layoutDiagram(document, registry, { direction })`
does the same on a document, without the editor. Load the module with
`import()` to keep it out of the first download.

## Collaboration

`DiagramSession`, transactions, and `CollaborativeDiagramProvider` or
`CollaborativeDiagramWorkbench` carry the optimistic state, revisions and
presence display. The host provides permissions, locks and transport. A local
command never replaces server validation and authorisation. Test two accounts,
reconnection, a refused command and id preservation.

## Look and deployment

Public tokens and `ShapeDefinition.appearance` define the shared look; styles
saved on an occurrence take precedence. Do not override the canvas's private
classes from the host application. PNG and SVG exports use the same renderer
without its interactive controls.

The [browser preview](demo.md) is an example of a single-user host without
persistence; it does not change the package's collaborative features. See also
[the licence notes](licensing.md) and [the package guide](package-readme.md).

## Language controlled by the host

```tsx
import { DiagramWorkbench } from "@scalengi/modeling";

<DiagramWorkbench
  locale={applicationLanguage} // "fr", "en", "es", "de"; also "en-GB", "de-AT"…
  document={document}
  registry={registry}
  onChange={onChange}
/>;
```

The same option exists on `DiagramProvider`, `DiagramEditor` and the
collaborative compositions. The language changes at runtime: the host updates
its prop. The default is French; no diagram content is translated or rewritten.

For controls mounted separately, wrap their tree in
`<ModelingLocaleProvider locale="es">`. `useModelingLocale()` gives
`{ locale, t }` to menus the host builds itself, and `modelingLocales` lists the
supported choices. No language picker is imposed on the host.

`createModelingTranslator("en")` gives the same translation outside React.
`messages={{ "Nom de mon pack": "My pack" }}` adds or replaces interface labels
in the active language; their keys are the French source text, with `{0}`,
`{1}` parameters. Custom packs keep their original text when no translation is
given.

Engine and converter errors are `ModelingError`, and converter warnings are
`ModelingDiagnostic`: `{ code, message, params }`. `code` is stable
(`core.node-not-found`); `message` is the French default text.
`translateDiagnostic(t, errorOrWarning, fallback)` shows the text in the active
language. To replace a diagnostic, pass its code in `messages`:
`{ "core.node-not-found": "Element {id} is missing" }`. See
[the list of codes](diagnostics.md).

## Copy, paste and duplicate

Ctrl C, X, V and D (Cmd on Mac) work when the focus is in the editor; text
fields keep their own clipboard. Copied shapes travel in the system clipboard
under a Scalengi format, so they can be pasted in another diagram or tab of the
same browser. Other applications receive the labels as plain text. Any other
clipboard content is ignored.

```tsx
const { copySelection, pasteFragment, duplicateSelection } = useDiagramEditor();
const fragment = copySelection(); // null when no shape is selected
if (fragment) pasteFragment(fragment, { x: 400, y: 200 }); // position optional
```

Pasted shapes have new ids and arrive in one transaction of `add` mutations.
The clipboard is untrusted: its size and content are checked like an imported
document, and the rules, rights and palette libraries of the editor apply. A
fragment holds only what the document holds. Links to business objects,
responsibilities or comments that the host keeps by element id are not copied;
the host decides what a new element receives.

## Personal history and shortcuts

`DiagramWorkbench`, `DiagramProvider`, `DiagramEditor` and their collaborative
compositions include the local history. Set
`history={{ limit: 100, maxBytes: 10 * 1024 * 1024 }}` or turn it off with
`history={false}`. Default: 100 actions or 10 MiB, kept in memory only.

```tsx
const { undo, redo, canUndo, canRedo, clearHistory } = useDiagramEditor();
// Commands return true when an action was applied or submitted.
```

Ctrl Z undoes; Ctrl Y or Ctrl Shift Z redoes. On Mac: Cmd Z and Cmd Shift Z.
The focus must be in the editor; text fields keep their native history. The
toolbar buttons do the same on touch screens.

Only local changes enter the stack. A document update received from the host
is not an action of the person. Inverses keep their preconditions: a conflict,
a lock or a structural dependency blocks the action without overwriting remote
work. Complex operations stay atomic.

After an import or a replacement under the same id, change `historyKey` or call
`clearHistory()`. Do not reset the stack on every collaborative update. A new
user needs a new session or an explicit reset.

`CollaborativeDiagramProvider` and `CollaborativeDiagramWorkbench` use the
history of `DiagramSession`. Host imports and commands that call
`session.submit(tx)` take part too; `{ recordHistory: false }` submits a local
intention outside the stack. Continuous typing can pass
`{ historyGroup: "focus-id" }` as the second argument of `submit`. The
provider's `onChange(next, tx, context)` receives this context as an optional
third argument; older two-argument callbacks keep working.

A collaborative undo or redo follows the queue, permissions and server receipts
like any change. The stack is not persisted, but keeping the full checkpoint
given by the session preserves the delivery dependencies of pending
compensations, also after a reload. No server endpoint or history engine is
added. A custom adapter can call `session.undo(authorize)` and
`session.redo(authorize)` for its own controls; server validation stays the
authority. Pure API: `DiagramHistory`, `invertTransaction`, `getHistoryState()`.
