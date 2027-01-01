# Changelog

All notable changes for hosts and users. Versions follow semantic versioning
from 1.0.0: a breaking change of the public API needs a new major version.

## 1.4.1 (2027-01-01)

### Fixed

- In the dark theme, the header of the properties panel is dark like the rest of
  the panel instead of a white band. The panel is dark too when the host does
  not set `--sidebar-background`.
- A pool with lanes has square corners where its lanes cover it, so a
  see-through lane no longer shows a rounded corner inside a square one.
- A link's text released after a move no longer flashes at its previous place.

## 1.4.0 (2026-12-27)

### Added

- Ctrl A (Cmd on Mac) selects the whole diagram instead of the text of the
  page around the editor.

### Fixed

- Delete on a linked shape removed its links and left the shape when the host
  applies each change to its own current document. A deletion is now one change,
  undone in one step.
- Undo and the other shortcuts answer right after a deletion or a text typed in
  place, without a click on the canvas.
- PNG and SVG images no longer keep an empty area between the diagram and the
  origin of the canvas. Links and texts drawn outside the shapes are included.
- Close to another shape, above all at a low zoom, dragging a shape drew a link
  from its neighbour instead of moving it.
- The first shape added to an empty diagram no longer zooms the canvas in, and
  shapes added by a click take a free place instead of covering each other.
- A text too long for its shape ends on a whole line with an ellipsis; the
  complete text is in the tooltip.

## 1.3.0 (2026-12-24)

### Added

- German interface and diagnostics: `locale="de"`, with `de-AT` and `de-CH`.
  `modelingLocales` lists it, and the preview opens in German for a browser
  set to German.

### Fixed

- English and Spanish titles of intermediate events with a trigger showed
  French words.
- The SIPOC relation from a process to an output read "Product" instead of
  "Produces": it shared its text with the ArchiMate shape.
- "Script" and "Iris" were not translated.
- The minimap drew a pool, a lane or a group as a solid block that hid the
  shapes inside. Containers now get a light tint and an outline.
- The Spanish interface addresses the user formally (*usted*), like the rest
  of Scalengi.

## 1.2.0 (2026-12-15)

### Added

- Copy, cut, paste and duplicate on the canvas: Ctrl C, X, V and D, Cmd on
  Mac. A copy takes the contents of pools, lanes and groups, attached shapes
  and the links between copied shapes, and can be pasted in another diagram.
  Shapes land under the pointer and join the pool, lane or group there; a lane
  becomes the last lane of the pool. Each paste is one change that can be
  undone (#34).
- `controller.copySelection()`, `pasteFragment()` and `duplicateSelection()`
  for host buttons, and in `core` `copyElements`, `pasteFragment`,
  `exportFragment`, `importFragment` and `fragmentText`. A copy holds diagram
  content only, never what a host attaches to an element.
- The error code `core.invalid-fragment`.

### Changed

- The canvas runs on React Flow 13 (`@xyflow/react` 13.1.0, from 12.12.0) and
  the icons on lucide-react 1.90.0. The public API does not change. React
  Flow's own styles now live in the CSS layer `xyflow`: a host style outside
  any layer that targets `.react-flow` elements, or every `button` or `svg`,
  now wins over them.
- `viewportRequest.onComplete` also runs when the user interrupts the move,
  instead of never running.

## 1.1.0 (2026-12-12)

### Added

- Automatic layout. The new `layout` module lays a BPMN diagram out again,
  pools, lanes and sub-processes included, left to right or top to bottom,
  keeping every element and link. A host gives each library its engine with
  the editor's `autoLayout` prop (`{ bpmn: bpmnAutoLayout }`); the palette then
  shows « Mettre en forme » next to the library choice, and
  `controller.autoLayout("bpmn")` lets the host run it after an import. The
  result is one change that can be undone. Diagrams that break BPMN rules are
  laid out too. The engine is adapted from
  bpmn-auto-layout (MIT) (#25).
- The `bpmn` module exports `bpmnModelOf` and `decodeBpmnModel`, which give the
  BPMN model of a document and read one back without going through XML
  (#25).

## 1.0.1 (2026-12-09)

### Added

- When the properties panel opens over the selected shape, or narrows the
  canvas so that it is hidden, the canvas pans just enough to show the shape
  and its quick-add arrows. It never zooms or recentres, and does nothing
  while the shape is visible (#14).

### Fixed

- The BPMN schema check runs offline from the OMG schemas kept in
  `tests/schemas/omg-bpmn`, still pinned by SHA-256: omg.org now refuses the
  download, which failed CI (#18).
- Preview: the open diagram is saved in this browser and restored after a
  reload. "New" forgets it after confirmation, and the footer says to export
  the diagram to keep it elsewhere (#12).
- While a link is drawn or its end is moved, a pool, group or package is a
  target only near its outline: inside it, the shapes it holds keep the
  highlight and a sequence flow no longer ends on the pool (#13).
- `import "@scalengi/modeling/style.css"` type-checks with TypeScript 6 and
  `noUncheckedSideEffectImports`: the archive declares types for the
  stylesheet entry point.

## 1.0.0 (2026-12-04)

First stable version. Compared with 0.1.0-alpha.27:

### Breaking changes

- The archive is named `@scalengi/modeling` and is distributed as a GitHub
  release asset with `SHA256SUMS`, not through a package registry.
- Engine and converter errors are `ModelingError { code, message, params }`;
  `message` keeps the French default text. `CodecResult.warnings` is
  `ModelingDiagnostic[]` instead of `string[]`. Diagnostics are translated and
  overridden by code; see [the list of codes](docs/diagnostics.md).
- The diagram XML converter is `diagramXmlCodec` only, with id `diagram-xml`,
  extension `.xml` and subpath `/diagram-xml`. Its former aliases are removed.
- `DiagramController.notice` is a string or a `ModelingDiagnostic`.
- Native JSON documents are a closed contract: a field outside the document,
  node, edge, position or size is refused at import. Business data goes in
  `properties`.

### Added

- English and Spanish interface, switched by the host (`locale`, `messages`).
- Personal undo and redo, also in collaboration, with limits by count and size.
- Visual BPMN properties: event, task, gateway and pool choices as previews.
- `translateDiagnostic`, `assertXmlInput` and `utf8ByteLength`.
- Keyboard navigation of the library switcher and quick-add palettes,
  following the WAI-ARIA menu button pattern.
- Browser-only preview application (`apps/demo`).
- A double-click anywhere on a shape or a link types its text, wherever the
  text is drawn; `renameEdge`.
- Text outside a symbol (events, gateways, data items) slides on its own
  (`DiagramNode.labelOffset`, `moveNodeLabel`). A link's text sits at the
  start, middle or end, over or beside the line, and slides by hand
  (`DiagramEdge.labelPosition`, `placeLinkLabel`, `linkLabelCenter`). BPMN
  reads and writes both as `BPMNLabel` bounds.
- A link's text goes to the next line past 160 px (`wrapLinkLabel`,
  `LINK_LABEL_MAX_WIDTH`).
- BPMN reads and writes shape, link and text colors with the OMG's
  non-normative « BPMN in Color » attributes; the older `bioc` attributes
  are read too.
- A shape dragged from the library is drawn on the canvas, at the canvas
  zoom, exactly where it will land.

### Fixed

- A small JSON file with a deeply nested unknown field could pass import and
  then break export and sessions.
- The ArchiMate converter measured its 5 MB limit in characters, not bytes.
- XML converters bound the nesting and element count of the whole file before
  building the DOM, unused parts included.
- Escape now closes the library switcher and returns the focus.
- Cancelling a lane resize no longer announces the next move as a resize.
- BPMN import: square routes stay orthogonal instead of becoming straight
  lines; text annotations grow to show their whole text; data items and
  annotations drawn inside a lane or pool now move with it.
- BPMN import no longer reports what belongs to the tool that wrote the file
  (execution platform, extensions, declared XML types, executable flag):
  nothing of the drawing is lost. Their four diagnostic codes are removed.
- Text annotations read as running text (left, regular weight, close to the
  bracket), so imported notes keep about their original height.
- A shape moved inside a pool, lane or group no longer draws an alignment
  guide to that frame.
- Changing library no longer flashes a scrollbar; favourites are starred in
  the large library only.

### Internal

- Lint with React Hooks rules and module import boundaries; no suppressions.
- Public API snapshot test; BPMN exports validated against the OMG schemas.
- The canvas is split into modules with explicit inputs; the projection is
  tested without a browser.

## 0.1.0-alpha.1 to 0.1.0-alpha.27

Pre-releases used by Scalengi while the engine, libraries, converters,
collaboration contract and editor interface were built.
