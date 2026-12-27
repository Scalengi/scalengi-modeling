// Run by the release workflow with the `release` environment as GitHub
// describes it (JSON on standard input). A job that names an environment that
// does not exist makes GitHub create it without any protection, and the release
// would then go out unapproved: stop unless a reviewer must approve it.
import { readFileSync } from "node:fs";

let environment;
try {
  environment = JSON.parse(readFileSync(0, "utf8"));
} catch {
  environment = {};
}
const reviewers = (environment.protection_rules ?? [])
  .filter((rule) => rule.type === "required_reviewers")
  .flatMap((rule) => rule.reviewers ?? []);
const problems = [];
if (environment.name !== "release")
  problems.push("the environment does not exist or cannot be read");
else {
  if (!reviewers.length) problems.push("no reviewer has to approve");
  if (environment.can_admins_bypass !== false)
    problems.push("administrators can bypass the approval");
}
if (problems.length) {
  console.error(
    `Environment "release": ${problems.join("; ")}. Nothing is published. See docs/releasing.md.`,
  );
  process.exit(1);
}
console.log('Environment "release": a reviewer must approve the release');
