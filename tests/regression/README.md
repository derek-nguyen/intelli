# Factory regression tests

For an Intelli Factory bug fix that needs a new regression test, include one new
`tests/regression/<slug>.ts` in the approved files. The slug uses lowercase
letters, digits and hyphens. Register one top-level `node:test` named `factory
regression` and use `factory regression` as the message on the assertion that
detects the bug. Use synthetic inputs and imports available on both revisions.

The Factory pull request job copies the same file onto its base revision and
runs the test in both checkouts. The base must fail at the marked assertion and
the candidate must pass. Setup errors, skipped tests and unrelated exceptions
do not establish the original failure. Other CI checks continue to run normally.

For a missing rejection use `await assert.rejects(promise, expected, 'factory regression')`.
The runner accepts Node's exact missing-rejection message only for the
`rejects` operator. An unexpected exception must still fail verification.
