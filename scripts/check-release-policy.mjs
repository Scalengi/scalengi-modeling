// Run by the release workflow on a version tag: the licence metadata must
// date the first public distribution, the change date must be exactly
// `conversionYears` later, and the version needs its release notes in
// docs/release-notes/<version>.md.
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const policy = JSON.parse(
  readFileSync(resolve(root, "licensing/policy.json"), "utf8"),
);
const day = /^\d{4}-\d{2}-\d{2}$/;
if (policy.status !== "published")
  throw new Error(
    `licensing/policy.json: status is "${policy.status}", expected "published" for a release. See docs/releasing.md.`,
  );
if (
  !day.test(policy.firstPublicRelease ?? "") ||
  !day.test(policy.changeDate ?? "")
)
  throw new Error(
    "licensing/policy.json: firstPublicRelease and changeDate must be YYYY-MM-DD dates.",
  );
const [year, month, date] = policy.firstPublicRelease.split("-").map(Number);
const expected = new Date(
  Date.UTC(year + policy.conversionYears, month - 1, date),
)
  .toISOString()
  .slice(0, 10);
if (policy.changeDate !== expected)
  throw new Error(
    `licensing/policy.json: changeDate ${policy.changeDate} should be ${expected}.`,
  );
console.log(
  `Licence metadata: first public release ${policy.firstPublicRelease}, AGPL-3.0-only from ${policy.changeDate}`,
);

const { version } = JSON.parse(
  readFileSync(resolve(root, "package.json"), "utf8"),
);
const notes = resolve(root, "docs/release-notes", `${version}.md`);
if (!existsSync(notes) || !readFileSync(notes, "utf8").trim())
  throw new Error(
    `docs/release-notes/${version}.md is missing or empty: write the release notes in English before tagging. See docs/releasing.md.`,
  );
console.log(`Release notes: docs/release-notes/${version}.md`);
