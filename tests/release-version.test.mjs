import assert from "node:assert/strict";
import { test } from "node:test";
import { assertReleaseVersion } from "../scripts/release-version.mjs";

test("stable and alpha release versions are accepted", () => {
  assert.equal(assertReleaseVersion("1.0.0"), "1.0.0");
  assert.equal(assertReleaseVersion("0.1.0-alpha.0"), "0.1.0-alpha.0");
});

test("malformed or unsupported tags cannot reach publication", () => {
  for (const version of [
    "1.0",
    "01.0.0",
    "1.0.0-beta.1",
    "1.0.0-alpha.01",
    "1.0.0+metadata",
  ]) {
    assert.throws(() => assertReleaseVersion(version));
  }
});
