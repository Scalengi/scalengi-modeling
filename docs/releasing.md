# Releasing Scalengi Modeling

A release is a GitHub release with the archive `@scalengi/modeling` (`.tgz`)
and its `SHA256SUMS`. Nothing is published to a package registry. The tag
workflow (`.github/workflows/publish.yml`) refuses to run unless the licence
metadata dates the version's first public distribution.

## Dependency updates

Dependabot pull requests are merged as they come, once every check is green;
merging one never publishes anything. Minor and patch updates arrive grouped.
A major update arrives alone and is treated as a change of its own: read its
release notes and adapt the code in that pull request. Production dependencies
end up in the archive: the release pull request lists their new versions in
`CHANGELOG.md`. They ship with the next release.

## How a release is made

1. **Prepare on a branch.** Move the changes listed under "Unreleased" in
   `CHANGELOG.md` to a section `<version> (YYYY-MM-DD)`, run
   `pnpm notices` (the licence texts of the dependencies in the archive) and
   `pnpm version:set <version>` (a breaking change of `tests/api-surface.json`
   needs a new major version), and record the version's first public release
   date and its change date, four years later, in `licensing/policy.json`.
   Write the release notes in English in `docs/release-notes/<version>.md`:
   what the version brings for users and hosts, breaking changes, how to
   install and check the archive. They are the text of the GitHub release;
   the changelog stays the detailed list.
   `node scripts/check-release-policy.mjs` confirms the dates and the notes.
2. **Merge** the pull request into `main` once every check is green.
3. **Tag** `v<version>` on that commit of `main` and push the tag. The release
   workflow checks that the tag matches `package.json`, that the commit is on
   `main`, that the licence metadata is dated and that the release notes
   exist. It then runs every check, builds and hashes the archive, signs a
   provenance attestation and publishes the release with the notes, the
   `.tgz` and `SHA256SUMS`. Release assets and `v*` tags are immutable; only
   the text of the release can still be corrected.
4. **Update the hosts.** Download the release assets, check them with
   `sha256sum -c SHA256SUMS` and
   `gh attestation verify <file> -R Scalengi/scalengi-modeling`, then replace
   the vendored archive.

Version 1.0.0 was first distributed on 2026-12-04 and converts to
AGPL-3.0-only on 2030-12-04; version 1.0.1 on 2026-12-09 and 2030-12-09;
version 1.1.0 on 2026-12-12 and 2030-12-12; version 1.2.0 on 2026-12-15 and
2030-12-15; version 1.3.0 on 2026-12-24 and 2030-12-24; version 1.4.0 on 2026-12-27 and
2030-12-27. These dates belong to that version
forever: rebuilding it later keeps them, and a new version never moves the
change date of an earlier one.
