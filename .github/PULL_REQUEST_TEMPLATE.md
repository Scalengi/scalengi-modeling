## Change

What the change does, why, and which modules it touches.

## Evidence

For a fix, the test that shows it: the command, the line that failed before, the
line that passes after.

## Checks

- [ ] Imported XML, JSON and files stay bounded and validated.
- [ ] Host responsibilities (identity, permissions, storage, network) stay in the host.
- [ ] No secret, token, customer data or unauthorised third-party asset enters the repository.
- [ ] Added dependencies and their licences were checked.
- [ ] Public contracts, formats and migrations are documented; `tests/api-surface.json` is updated on purpose if exports changed.
- [ ] The relevant tests and browser scenarios were run; anything not verified is listed below.
- [ ] CHANGELOG.md has a line for any change a host or a user can notice.

Write "not applicable" and the reason for any box that does not apply.

## Not verified

What was not run or looked at: a browser, a language, a touch screen, a host…

## Choices made without asking

What the request did not say and was decided along the way, so that it can be
changed. "None" is an answer.
