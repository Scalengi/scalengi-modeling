import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import test from "node:test";

const script = new URL(
  "../scripts/check-release-approval.mjs",
  import.meta.url,
);
const run = (input) =>
  spawnSync(process.execPath, [script.pathname], {
    input: typeof input === "string" ? input : JSON.stringify(input),
    encoding: "utf8",
  });
const release = {
  name: "release",
  can_admins_bypass: false,
  protection_rules: [
    { type: "required_reviewers", reviewers: [{ type: "User" }] },
    { type: "branch_policy" },
  ],
};

test("a release goes on only when a reviewer must approve it", () => {
  assert.equal(run(release).status, 0);
});

test("a release stops when the approval is missing or can be bypassed", () => {
  const cases = [
    ["", /does not exist/],
    [{ message: "Not Found", status: "404" }, /does not exist/],
    [{ ...release, protection_rules: [] }, /no reviewer/],
    [
      {
        ...release,
        protection_rules: [{ type: "required_reviewers", reviewers: [] }],
      },
      /no reviewer/,
    ],
    [{ ...release, can_admins_bypass: true }, /bypass/],
    [{ ...release, can_admins_bypass: undefined }, /bypass/],
  ];
  for (const [input, message] of cases) {
    const result = run(input);
    assert.equal(result.status, 1);
    assert.match(result.stderr, message);
  }
});
