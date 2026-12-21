# Browser-only preview

`pnpm demo` starts the preview for development. `pnpm build:demo` then
`pnpm preview:demo` serves the production build on http://127.0.0.1:4180.
`apps/demo/dist` holds every file a static host needs: no Node runtime and no
data server are required in production.

The studio, this preview and the Scalengi platform drive the same package
through its public API. The preview has no test scenario and no access to a
platform API. The converters are bundled with the application, so imports and
exports keep working offline once the page has loaded.

## Behaviour

- **BPMN modelling is free:** the preview turns off the BPMN rule guidance
  through the public API. Hosts choose their own setting.
- **Accent colour:** the preview uses an orange accent for its commands and the
  reinforced selection outline. Shape colours, and the colours of exported
  files, stay those of the document.
- **Motion:** the preview asks for full animations with `data-motion="full"`
  on its shell, even when the system reduces motion. This is the preview's own
  choice; hosts keep their motion preference.
- **Quick-add arrows** appear only on a selected, editable shape. Hovering them
  opens nothing: click an arrow to choose. Deselecting or moving closes the
  choices. Drawing a link from a shape's outline works without selecting it
  first.
- **Getting-started tip:** a bubble at the bottom right on arrival, which goes
  away at the first action (click, touch, keyboard or wheel navigation). It
  does not move the canvas and stores no preference. On mobile it sits above
  the commands so it never covers them.
- **BPMN properties** show symbols from the same registry as the canvas:
  variants, positions, triggers and repetition are visual choices; the family
  is only shown. Documentation and advanced options are folded, with a marker
  when they hold content. A pool offers horizontal or vertical orientation, and
  its lanes follow it. BPMN expressions are model data and are never executed in
  the browser.
- **Language:** the footer offers Français, English, Español and Deutsch. The choice
  lives in the tab's memory, without storage or network request. It updates the
  editor and its properties; text already typed or imported into the diagram is
  kept. Hosts set the same option with `locale` on `DiagramProvider` or
  `DiagramWorkbench` (see [integration](integration.md)).
- **Undo and redo** are in the toolbar and on the keyboard shortcuts. The
  document history lives in memory (100 actions or 10 MiB by default), is reset
  when the document is replaced or imported, and is lost on reload. Text fields
  keep their native undo. On mobile the buttons stay reachable above the
  properties. The package adds no persistence.
- **Copy, cut, paste and duplicate** are on the keyboard shortcuts: Ctrl C, X, V
  and D, Cmd on Mac. Copied shapes go through the system clipboard, only when
  the person copies.

## Data

Documents, favourites, selection and messages stay in memory. Nothing is
written to localStorage, sessionStorage, IndexedDB or cookies. Favourites are
controlled by the application, so the package does not read its own stored
preference. There is no service worker and no document cache.

Closing or reloading the page loses changes that were not exported; any change
turns on the browser's leave-page warning. New and Import ask for confirmation
before replacing modified work. JSON is the complete copy; partial notation
exports ask for confirmation and say how many items they leave out.

## Hosting

The 1.0.0 preview is served at https://scalengi.com/modeling/. The `_headers`
file is provided for hosts that apply it; elsewhere, copy these headers into
the host's real configuration and check the HTTP response after deployment.
The HTML content security policy complements this configuration but does not
replace the HTTP `frame-ancestors` directive. A static host may log access to
the files; it never receives documents, which are never sent to it. The preview
is `noindex`.

## Checks

`pnpm test:demo` runs against the static production build, in desktop and
mobile Chromium. It checks that no external request is made and no storage is
touched, editing and export offline, BPMN re-import, JSON identities, that a
refused import leaves the open document untouched, the diagram XML converter
and the confirmations before losing work. It does not replace the network tests
of a host's collaboration.
