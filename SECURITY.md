# Security policy

Report a vulnerability privately, through GitHub private vulnerability
reporting on this repository or by email to corentin@scalengi.com. Never put
real data or credentials in a public issue, even in a reproduction.

## What the package does and does not own

The package edits and converts documents in the browser or in Node. The host
application owns identity, permissions, storage and network collaboration, and
must validate every change on its server.

Imported files are untrusted. JSON documents follow a closed contract; XML
converters refuse DTDs and entities and bound size, nesting and element count
before parsing. The limits are listed in [formats](docs/formats.md).

The browser preview keeps documents in memory only. Its production build is
checked for no external request, no browser storage write, and refused imports
that leave the open document untouched. Static hosts may still keep technical
access logs; they never receive diagram content.

## Supported versions

Only the latest release of each active major version receives fixes. No LTS
label and no absence of vulnerabilities are claimed. The checks that actually
run, and their limits, are described in
[.github/SECURITY_PIPELINE.md](.github/SECURITY_PIPELINE.md).
