# Scalengi Modeling

One package to embed the diagram editor: document engine, native format, shape
libraries, React interface, transport-free collaboration, and BPMN, UML XMI,
ArchiMate and simple diagram XML converters.

This archive comes from a GitHub release of
[Scalengi/scalengi-modeling](https://github.com/Scalengi/scalengi-modeling).
Check it against the release's `SHA256SUMS`, then install it or vendor it:

```sh
pnpm add ./vendor/scalengi-modeling-1.0.0.tgz
```

Provide React and React DOM 19 in the application.

```tsx
import { useState } from "react";
import {
  createDocument,
  createRegistryFromLibraries,
  bundledLibraries,
  DiagramWorkbench,
} from "@scalengi/modeling";
import "@scalengi/modeling/style.css";

const registry = createRegistryFromLibraries(bundledLibraries);

export function Editor() {
  const [document, setDocument] = useState(() => createDocument("My diagram"));
  return (
    <div style={{ height: "100vh" }}>
      <DiagramWorkbench
        locale="en"
        document={document}
        registry={registry}
        onChange={setDocument}
      />
    </div>
  );
}
```

## Languages and messages

French, English, Spanish and German are included. Pass `locale={applicationLanguage}`
to `DiagramWorkbench`, `DiagramProvider` or `DiagramEditor`; changing it does
not remount the editor and never changes the text of a diagram.
`ModelingLocaleProvider`, `useModelingLocale`, `modelingLocales` and
`createModelingTranslator` are public. `messages` adds or overrides texts in
the active language: interface labels by their French source text, engine and
converter diagnostics by their stable code (`core.node-not-found`). Errors are
`ModelingError` and converter warnings are `ModelingDiagnostic`, both
`{ code, message, params }`; `translateDiagnostic(t, value)` shows them in the
active language.

## Modules and subpaths

Every public API of the eight modules is available from the main entry. Subpaths
of **the same package** load a part on demand: `/core`, `/libraries`, `/react`,
`/bpmn`, `/layout`, `/diagram-xml`, `/archimate`, `/uml`.

```ts
const { bpmnCodec } = await import("@scalengi/modeling/bpmn");
const result = await bpmnCodec.decode!(xml, registry);
// Show result.warnings before adopting result.value.
```

`CollaborativeDiagramWorkbench`, `DiagramSession`, business property extensions
and PNG/SVG exports are part of the same package. Identity, permissions,
storage and network transport belong to the host application. The studio's
top bar is not part of the package: the host keeps its own navigation.

## Custom menus and layout

No React Flow import is needed. `DiagramProvider` and
`CollaborativeDiagramProvider` compose with `DiagramCanvas`,
`DiagramInspector`, `DiagramPalette`, `DiagramToolbar` and `DiagramToolDock`.
`useDiagramEditor` connects your own buttons to the same commands as the
workbench, and `ShapeGlyph` draws palette previews.

```tsx
function FitButton() {
  const editor = useDiagramEditor();
  return <button onClick={editor.fitView}>Fit diagram</button>;
}

<DiagramProvider document={document} registry={registry} onChange={save}>
  <FitButton />
  <DiagramCanvas />
  <DiagramInspector />
</DiagramProvider>;
```

`save(nextDocument, transaction)` is your function. In collaboration the
provider receives a `session` instead of `document` and `onChange`; the
transport stays yours.

## Undo and redo

Personal history in memory: Ctrl Z and Ctrl Y (Cmd on Mac) and translated
buttons. `useDiagramEditor()` exposes `undo`, `redo`, `canUndo`, `canRedo` and
`clearHistory`. Configure it with `history={{ limit: 100, maxBytes: 10485760 }}`
or turn it off with `history={false}`; `historyKey` starts a new stack when a
document is replaced under the same id. In collaboration only local intentions
are undone, sent as ordinary transactions with their preconditions.

## Copy and paste

Ctrl C, X, V and D (Cmd on Mac) copy, cut, paste and duplicate the selected
shapes with their contents and inner links, in the same diagram or another one.
`useDiagramEditor()` exposes `copySelection`, `pasteFragment` and
`duplicateSelection`. A copy never holds what your application attaches to an
element.

## Scope

Converters cover the documented formats; no complete compatibility with every
BPMN, ArchiMate, UML or diagram XML producer is claimed. Imported files are
limited to 5 MB and validated before they replace a document.

## Licence

Source-available: Business Source License 1.1, converting to AGPL-3.0-only four
years after the first public distribution of each version. See `LICENSE`,
`NOTICE` and `release-license.json` in this archive.
