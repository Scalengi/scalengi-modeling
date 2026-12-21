# Scalengi Modeling

An embeddable diagram editor for React applications. One package brings the
document engine, shape libraries, the editing interface and file converters.
Documents stay independent of the renderer. Identity, storage, permissions and
collaboration transport belong to the application that embeds the editor.

**Licence: source-available.** Business Source License 1.1, converting to
AGPL-3.0-only four years after the first public distribution of each version.
Internal business use, producing diagrams for clients and professional
services are allowed; see [LICENSE](LICENSE) and [the licence notes](docs/licensing.md).

## What is included

| Area | Content |
| --- | --- |
| Notations | Generic shapes, BPMN 2.0, flowchart, ArchiMate 4, UML 2.5.1 class diagrams, GRAFCET (IEC 60848), organisation charts, business capabilities, SIPOC, C4 |
| Editing | Drag and drop palette, quick-add arrows, links with bend points, pools and lanes, alignment guides, property panels, favourites, personal undo and redo |
| Exchange | Native JSON (lossless), BPMN 2.0 XML, ArchiMate Open Exchange, UML XMI, simple diagram XML, PNG and SVG export. Limits are listed in [formats](docs/formats.md) |
| Collaboration | Optimistic sessions with per-field preconditions, presence and live gesture previews; the transport is the host's |
| Languages | French, English, Spanish and German, switched by the host at runtime; engine messages carry [stable codes](docs/diagnostics.md) |

## Use it in an application

Releases are GitHub releases with a `.tgz` archive and its `SHA256SUMS`;
nothing is published to a package registry. Install the archive, or vendor it
in your repository:

```sh
pnpm add ./vendor/scalengi-modeling-1.0.0.tgz
```

```tsx
import { useState } from "react";
import {
  bundledLibraries,
  createDocument,
  createRegistryFromLibraries,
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

React and React DOM 19 are peer dependencies. More in the
[package guide](docs/package-readme.md) and the
[integration guide](docs/integration.md).

## Work on the code

Node 22.13 or later and pnpm 10.17.0:

```sh
pnpm install --frozen-lockfile
pnpm typecheck      # builds every module, then checks types
pnpm lint           # React Hooks rules and module boundaries
pnpm test:unit
pnpm test:e2e       # studio scenarios in Chromium
pnpm test:demo      # demo build, desktop and mobile
```

`pnpm dev` starts the development studio; `pnpm demo` starts the browser-only
preview, which keeps documents in memory and sends nothing to a server.
[CONTRIBUTING.md](CONTRIBUTING.md) describes the checks a change must pass,
and [the architecture guide](docs/architecture.md) where each kind of change goes.

| Module | Responsibility |
| --- | --- |
| `packages/core` | Native document, validation, operations, transactions, sessions, history, diagnostics |
| `packages/libraries` | Shape libraries and notation rules |
| `packages/react` | Canvas, palette, properties, public commands and compositions |
| `packages/bpmn`, `archimate`, `uml`, `diagram-xml` | File converters |
| `packages/layout` | Automatic layout of BPMN diagrams, offered to the editor by the host |
| `apps/demo` | Static browser preview |
| `apps/studio` | Development and regression scenarios |

The eight modules ship as one archive, `@scalengi/modeling`, with subpaths
such as `@scalengi/modeling/bpmn` for targeted loading.

## Security

Report vulnerabilities privately: see [SECURITY.md](SECURITY.md). Imported
files are treated as untrusted; the limits applied to them are listed in
[formats](docs/formats.md). Third-party licences: [notices](THIRD_PARTY_NOTICES.txt).
