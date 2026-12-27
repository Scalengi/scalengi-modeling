# Contributing to Scalengi Modeling

Thank you for taking the time. This guide says what a change must pass and
where to start; [the architecture guide](docs/architecture.md) explains how the
modules fit together.

## Before you start

- **Changes start as an issue.** Describe the problem or the idea first, with
  the [issue forms](https://github.com/Scalengi/scalengi-modeling/issues/new/choose).
  Only maintainers can open pull requests for now.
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
| `python3 -m unittest discover -s tests/pipeline` | The guard for AI assistants, `scripts/guard.py` |
| `pnpm test:unit` | Engine, converters, translations and the public API snapshot |
| `pnpm test:packed` and `pnpm test:release` | The archive installs and works outside the repository |
| `pnpm test:bpmn-xsd` | BPMN exports against the OMG schemas (needs `xmllint`) |
| `pnpm test:layout-reference <folder>` | Automatic layout on a folder of BPMN files, such as the OMG interchange test models (not kept here) |
| `pnpm test:e2e` and `pnpm test:demo` | Browser behaviour, desktop and mobile |

Tests must leave the working tree unchanged. Documentation screenshots are
refreshed on purpose with `pnpm docs:screenshots`.

## Rules worth knowing

The public API and saved documents, imported files, and tests and CI each have a
one-page sheet in [`docs/rules`](docs/rules): read it before touching the area.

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

## Definition of done

A change is finished when each point holds, or the pull request says why it does
not apply:

1. The need is met and was checked in the studio or the preview, not only by
   compiling.
2. Tests cover the behaviour and fail without the change.
3. The checks above that cover it were run.
4. Errors have a stable code, and input from outside is bounded.
5. Documents saved by earlier versions still open, and the public API changes
   only on purpose.
6. Interface text exists in the four languages.
7. The documentation, the ADRs and `CHANGELOG.md` say what the code now does.
8. What was not checked is written in the pull request.

## Releases

Maintainers follow [the release procedure](docs/releasing.md).

## Pull requests

Keep one subject per pull request. Describe the behaviour before and after,
how you checked it, and anything not verified (for example Safari or iOS). Add
a line to [CHANGELOG.md](CHANGELOG.md) under "Unreleased" for any change a host
or a user can notice. For a fix, show the test that failed before and passes after;
say also what you decided without asking.
