---
name: imitated-server-for-writes
description: WP-014 ran a whole query-to-documents channel on Foundry's own client classes in Node; what it needed and what it is good for before Foundry is free
metadata:
  type: reference
---

The harness is described in lead-quality's memory `foundry-client-in-node.md` (`.claude/agent-memory/lead-quality/`). WP-014 (2026-12-22) used it for writes.

- `foundry.documents.modifyBatch` with unlinked copies (ActorDelta), effect update and delete, and message creation runs there, with the expected numbers coming out of the real models.
- Needed besides the harness: a `ui.chat` stub, and the GM as the asking user, because `startAnswering` listens only there.
- Write the Foundry probe script first and run the same script in this harness. The expected table in the package then comes from a run, not from arithmetic by hand.
- Tests with fake synthetic actors need `parent: token`, or they are taken for the world actor.

It settles nothing about the server, permissions, several clients or the screen. Related: [[foundry-common-runs-in-node]], [[token-actor-identity-v14]]
