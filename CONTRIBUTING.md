# Contributing to Scalengi Modeling

Thank you for taking the time. This guide says what a change must pass and
where to start; [the architecture guide](docs/architecture.md) explains how the
modules fit together.

## Before you start

- **Changes start as an issue.** Describe the problem or the idea first, with
  the [issue forms](https://github.com/Scalengi/scalengi-modeling/issues/new/choose).
  Pull requests are opened by the maintainers for now; others are closed
  automatically with a pointer here.
- Security problems go through [SECURITY.md](SECURITY.md), never a public issue.
- Everyone follows the [code of conduct](CODE_OF_CONDUCT.md).
- Everything in the repository is public: read [PUBLICATION.md](PUBLICATION.md).
- The project is source-available under the Business Source License 1.1, and
  each version converts to AGPL-3.0-only four years after its release (see
  [LICENSE](LICENSE)).

## Set up

Node 22.13 or later and pnpm 10.17.0.

```sh
pnpm install --frozen-lockfile   # also activates the Git hooks in .githooks
pnpm typecheck
```

The hooks check the publication policy and secrets before each commit, the
commit message itself, and the formatting and lint before each push.

`pnpm dev` opens the development studio with its scenarios
(`?scenario=collaboration`, `?scenario=notations&family=bpmn`, …).
`pnpm demo` opens the browser-only preview.

## Checks a change must pass

Run them in this order; CI runs the same list.

| Command | What it guards |
| --- | --- |
| `node scripts/check-publication.mjs` | Publication policy ([PUBLICATION.md](PUBLICATION.md)) |
| `pnpm format` then `git diff` | Prettier formatting |
| `pnpm lint` | React Hooks rules, and which module may import which |
| `pnpm typecheck` | Strict TypeScript, no unused code |
| `pnpm test:unit` | Engine, converters, translations and the public API snapshot |
| `pnpm test:packed` and `pnpm test:release` | The archive installs and works outside the repository |
| `pnpm test:bpmn-xsd` | BPMN exports against the OMG schemas (needs `xmllint`) |
| `pnpm test:layout-reference <folder>` | Automatic layout on a folder of BPMN files, such as the OMG interchange test models (not kept here) |
| `pnpm test:e2e` and `pnpm test:demo` | Browser behaviour, desktop and mobile |

Tests must leave the working tree unchanged. Documentation screenshots are
refreshed on purpose with `pnpm docs:screenshots`.

## Rules worth knowing

- **Public API.** `tests/api-surface.json` records every export and signature.
  A change there is a change of the 1.x contract: refresh it with
  `UPDATE_API_SURFACE=1 pnpm test:unit` and explain it in the pull request.
- **Diagnostics.** Engine and converter errors are `ModelingError` with a stable
  code, never a plain `Error`. A new code needs its English, Spanish and German
  texts in `packages/react/src/locales/diagnostics.{en,es,de}.ts`. Renaming a code breaks
  hosts.
- **Interface text.** Labels are written in French in the source and translated
  in `packages/react/src/locales/{en,es,de}.ts`; a test fails when one is missing.
- **Imported files are untrusted.** Converters call `assertXmlInput` before
  parsing and `validateDocument` before returning a document.
- **No lint suppressions.** Fix the dependency instead of disabling the rule.
- **Assets.** Any shape, icon or file taken from elsewhere needs its source,
  licence and a test. Do not copy code from other diagram tools.

## Releases

Maintainers follow [the release procedure](docs/releasing.md).

## Pull requests

Keep one subject per pull request. Describe the behaviour before and after,
how you checked it, and anything not verified (for example Safari or iOS). Add
a line to [CHANGELOG.md](CHANGELOG.md) under "Unreleased" for any change a host
or a user can notice.
