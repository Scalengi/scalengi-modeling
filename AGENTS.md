# Working on Scalengi Modeling

Instructions for AI coding assistants and for people. Read
[PUBLICATION.md](PUBLICATION.md) first: everything here is public.

## Ground rules

- **Never write on GitHub on the user's behalf.** No comment, review, reply,
  label or issue edit. The only GitHub text an assistant writes is the title and
  description of a pull request the user asked for, once. Anything else is said
  to the user, who posts it if they want.
- Run `pnpm install` once, so the Git hooks in `.githooks` are active. Never
  skip them (`--no-verify`) and never push to `main`: open a pull request.
- Before you say a change works, run the checks listed in
  [CONTRIBUTING.md](CONTRIBUTING.md) that cover it, and say what you did not run.
- **A fix starts with a test that fails without it**, and the pull request shows
  both results.
- A version tag starts a publication: push one only when the person asked for that
  release. Never move or delete a tag, and never force-push a branch somebody
  else uses.
- Never describe a vulnerability in a branch name, commit, issue or pull request
  before its fix is released: tell the person privately.
- `scripts/guard.py` refuses the actions that are never right here. When it stops
  you, do what it says or ask the person; do not look for another way through.

## Before you touch a sensitive area

Each sheet is one page. Read it first, even for a small change:

| You are about to change | Read |
| --- | --- |
| a public export, the saved document, a transaction, an identifier | [docs/rules/contract.md](docs/rules/contract.md) |
| a converter, the clipboard, anything read from outside | [docs/rules/imported-files.md](docs/rules/imported-files.md) |
| a test, a Git hook, a workflow | [docs/rules/tests-and-ci.md](docs/rules/tests-and-ci.md) |

Before a merge, a session that did not write the code reviews it with
[docs/rules/review.md](docs/rules/review.md). Work is finished when it meets the
[definition of done](CONTRIBUTING.md#definition-of-done).

A new rule goes in one of these sheets with its reason, for every assistant and
for people. If a machine can check it, write the check instead of the rule.

## Architecture

- `packages/core` stays independent of React, the browser and any database.
  `packages/react` is the embeddable interface; `apps/studio` is only its
  development bench; `apps/demo` is the browser-only preview.
- The host application owns identity, permissions, business data and network
  collaboration. Never import a host route or API into a package, and never put
  an editor feature only in the studio.
- `tests/api-surface.json` is the 1.x public contract. Change it only on purpose
  (`UPDATE_API_SURFACE=1 pnpm test:unit`) and say so in the pull request.
- Errors are `ModelingError` with a stable code; a new code needs its English,
  Spanish and German texts. Interface labels are French in the source and
  translated in `packages/react/src/locales/{en,es,de}.ts`.

## Security

Read [SECURITY.md](SECURITY.md) and
[.github/SECURITY_PIPELINE.md](.github/SECURITY_PIPELINE.md) before changing
imports, dependencies or workflows. Imported XML, JSON and files are untrusted:
call `assertXmlInput` before parsing and `validateDocument` before returning a
document. Keep every action pinned to a commit and every workflow's permissions
minimal.

## Notations and visuals

- BPMN follows the OMG specification (`pnpm test:bpmn-xsd`). Study other tools'
  behaviour if useful, but never copy their code, shapes or icons. The one
  exception is code the maintainers chose to adapt under a permissive licence,
  kept in its own folder with its licence and listed in
  `scripts/third-party-notices.mjs` (today: `packages/layout/src/bpmn-auto-layout`).
- Read `docs/design` before any visual change. A new library reuses
  `ShapeDefinition.appearance` and the public tokens. White fill and neutral
  outlines by default; automatic colours only with
  `appearance.colorPolicy = "notation"` and a documented convention. A user's
  explicit style always wins, and interaction halos never reach exports.
