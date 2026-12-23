---
name: mutation-exit-codes
description: Record the names of the failing tests in a mutation run, and run the control several times; an exit code hides flakes
metadata:
  type: feedback
---

A mutation run must print which tests failed, and run its control several times before it.

**Why:** On 2026-12-22 a control failed once and then passed in every later run. The harness kept only exit codes, so every "caught" was worthless and the cause of the failure could not be found.

**How to apply:** Strip colours, collect the `FAIL` lines, and check that the test named is the one meant for the mutation. See [[mutation-runs-need-a-control]].
