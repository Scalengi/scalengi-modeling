# Licence notes

Scalengi Modeling is licensed under the Business Source License 1.1 (BUSL-1.1).
Each version converts to AGPL-3.0-only four years after its first public
distribution. Third-party dependencies keep their own licences, listed in
`THIRD_PARTY_NOTICES.txt`.

Internal business use, producing diagrams for clients, and professional
services (consulting, installation, integration, training and support) are
allowed under the terms of [LICENSE](../LICENSE). Some competing production
offerings need a commercial licence. The BSL already grants copying,
modification and redistribution: there is no general ban on redistributing
copies.

## Version 1.0.0

Version 1.0.0 has been publicly distributed since 4 December 2026, the day the
public repository was created. It converts to AGPL-3.0-only on
4 December 2030. These dates are recorded in `licensing/policy.json`, checked by
`node scripts/check-release-policy.mjs` on every release tag, and kept for any
rebuild of this version. The AGPL text is provided for that date; it gives no
right to choose the AGPL before it.

## Version 1.0.1

Version 1.0.1 was first publicly distributed on 9 December 2026 and converts
to AGPL-3.0-only on 9 December 2030. Version 1.0.0 keeps its own dates.

## Version 1.1.0

Version 1.1.0 was first publicly distributed on 12 December 2026 and converts
to AGPL-3.0-only on 12 December 2030. Earlier versions keep their own dates.

## Version 1.2.0

Version 1.2.0 was first publicly distributed on 15 December 2026 and converts
to AGPL-3.0-only on 15 December 2030. Earlier versions keep their own dates.

## Version 1.3.0

Version 1.3.0 was first publicly distributed on 24 December 2026 and converts
to AGPL-3.0-only on 24 December 2030. Earlier versions keep their own dates.

## Version 1.4.0

Version 1.4.0 was first publicly distributed on 27 December 2026 and converts
to AGPL-3.0-only on 27 December 2030. Earlier versions keep their own dates.

## Version 1.4.1

Version 1.4.1 was first publicly distributed on 1 January 2027 and converts
to AGPL-3.0-only on 1 January 2031. Earlier versions keep their own dates.

Each new version has its own dates and never moves the change date of a
version already distributed.

## Hosts

The Scalengi platform records the exact Modeling version it embeds and the
SHA-256 of its archive. A Modeling version converts no later than the platform
version that embeds it.

## Distribution

The workspace packages stay private so that no single module is published by
mistake. The release script builds one installable archive, `@scalengi/modeling`,
and copies into it LICENSE, NOTICE, the third-party notices, the future licence
and the conversion metadata. Tests check the real content of the archive and its
entry points, including `/diagram-xml`.

The package `license` field is `BUSL-1.1`, never `BUSL-1.1 OR AGPL-3.0-only`.
Published versions and their archives are never replaced. The licence of the
code grants no right to the Scalengi names or trademarks.
