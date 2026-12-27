# Rules: tests and CI

Read this before touching `tests/`, `.githooks`, `.github/workflows` or a script they run. Background: [the checks](../../CONTRIBUTING.md#checks-a-change-must-pass), [security pipeline](../../.github/SECURITY_PIPELINE.md), [releases](../releasing.md).

| Rule | Why | Checked by |
| --- | --- | --- |
| A fix starts with a test that fails because of the defect. | A test written after the fix may pass without it, and the defect returns unseen. | review, with the evidence below |
| A test never replaces the check it is about with a success. | It would pass with the check removed. | review |
| Never remove, skip or loosen a test, a limit or a check to get a green result. If one is wrong, say so and let the person decide. | Green would no longer mean anything. | review |
| No added retry or longer wait to hide a test that fails now and then: find the cause. | The cause is often a real race, that users meet too. | review |
| Wait for a state, not for a duration. | A fixed delay is too long here and too short in CI. | review |
| A gesture on the canvas is tested with the real mouse or keyboard, in the browser. | Calling the function skips the part that breaks. | review |
| A new test file runs in CI: `tests/*.test.mjs`, `tests/e2e`, `tests/demo` or `tests/pipeline`. | A test nobody runs protects nothing. | review |
| Actions are pinned to a commit and permissions are declared; no failure is masked. | A workflow holds the project's keys. | `scripts/check-security.mjs` for the first two |
| A version tag is pushed only when the person asked for that release. | The tag starts the publication, and a published version never changes. | `scripts/guard.py` for how it is pushed |

## Show that the test proves the fix

1. Write the test and run it on the code as it is. It fails, for the reason in the report and not for a typo.
2. Fix. Run it again: it passes. Unit tests read `dist`, so run `pnpm build` in between.
3. Put both results in the pull request: the command, the line that failed, the line that passed.

If the fix came first, undo it for a moment (`git restore --source=origin/main -- <fixed files>` once the work is committed), build, run the test, then bring it back.

When a defect cannot be reproduced by a test, say why in the pull request and describe how it was checked.
