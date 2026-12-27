# Security pipeline

What runs, when, and whether a finding **blocks** the change or only
**reports** it. A configuration is not proof that a check ran: the run history
on GitHub is.

| Layer | What | When | Result |
| --- | --- | --- | --- |
| Rules | `AGENTS.md`, `PUBLICATION.md`, pull request template | While a change is written | Shapes the change; the maintainer reviews it |
| Guard for AI assistants | `scripts/guard.py`, the same rules for every assistant, called by the assistant's settings before each action. Refuses skipped hooks, pushes to `main`, moved or deleted tags, releases made by hand, an approval given on someone's behalf, comments on GitHub, and hand edits of generated files | Each action of an assistant opened in this repository | Blocks locally; it catches mistakes and can be worked around, the locks are the CI and the rules of `main` |
| Local hooks | Publication policy and Gitleaks on staged files, policy on the commit message, formatting and lint before push | Each commit and push | Blocks locally |
| Publication | `scripts/check-publication.mjs` on every file and on the pull request's commit messages; Gitleaks on the full history | Each pull request and push to `main` | **Blocks** |
| Dependencies | Dependency review on new dependencies (high and critical); `pnpm audit --audit-level high` | Each pull request; daily audit | **Blocks**; the daily audit reports |
| Fresh packages | `minimumReleaseAge` in `pnpm-workspace.yaml`: pnpm does not add a version published less than three days ago; Dependabot waits seven days, except for security updates | Each dependency change | **Blocks** when the version is resolved; an install from the lockfile does not check the age again |
| Code | CodeQL default setup (JavaScript, TypeScript, Actions), configured in the repository settings | Each pull request and weekly | **Blocks** a merge on a new high or critical security alert, except for Dependabot; the rest is reported in the Security tab |
| Build and tests | Format, lint, types, unit, packed archive, BPMN XSD, browser tests, tests leave the tree clean | Each pull request and push to `main` | **Blocks** |
| Workflows | `scripts/check-security.mjs`: actions pinned to a commit, top-level permissions declared, no `pull_request_target`, a job that can write waits in the `release` environment; zizmor looks for weaknesses in the workflows and the Dependabot settings | Each pull request | **Blocks** |
| Push protection | GitHub secret scanning with push protection | Each push | **Blocks** the push |
| Release | Tag on `main` only, version match, release policy, all checks again, SHA-256, then a maintainer's approval in the `release` environment, signed build provenance, immutable release | Each `v*.*.*` tag | **Blocks** the release |
| Updates | Dependabot security updates; weekly npm updates (minor and patch grouped, each major apart, no major of `@types/node`) and grouped monthly action updates | Weekly, monthly | Opens pull requests; the checks decide |

`main` takes changes only through pull requests with every required check
green, with no bypass. Releases are immutable once published: a tag cannot be
moved and assets cannot be replaced.

## Verifying a release

```sh
sha256sum -c SHA256SUMS
gh attestation verify scalengi-modeling-<version>.tgz -R Scalengi/scalengi-modeling
```

## Exceptions

Accepted findings and policy exceptions carry a written reason, the narrowest
scope possible, and are reviewed every quarter.
