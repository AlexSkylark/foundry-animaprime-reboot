---
name: gating-state-machines
description: How to gate a pure state machine ported from the legacy (WP-011) - run the unmodified legacy classes, search exhaustively, probe the test's exclusions
metadata:
  type: feedback
---

For a state machine, run the unmodified legacy classes in Node with stubbed Foundry globals (and its `.hbs`, with the Handlebars that ships in the Foundry install), then search every short sequence exhaustively and sort the dead ends.

**Why:** in WP-011 (2026-12-22) the code equalled the legacy, but the exhaustive search found a lock-up the lead had not listed: the first unit of a round hidden or deleted during its turn. The property test could not show it, because it skipped every dead end without asserting its cause and never deleted a combatant. **How to apply:** read a generated test's skip conditions as claims, loosen them in a scratch copy and count what they hide; check that every everyday GM action (delete, hide, defeat, change side) is among the operations. See also [[gating-pure-rules]].

Write the spec's text as a machine that keeps its own history, even if the code derives everything from current facts: in WP-020 that was the only check that found a difference (who chooses after a side loses and regains its last unit). Keep an own ledger of who acted, taken from the reported results, never from the module's state.

Undo and redo (WP-029e, 2026-12-23): walk at random with a model that keeps a full snapshot per position (units, effects, fight, every chat card), and compare after each step. It found what the package's own rounds did not: cards forgotten once a turn is taken again after a step back. Compare chat cards too, not only pools. Newcomers, and tokens linked or unlinked meanwhile, need cases of their own: harness fights often list every unit as a member from the start. An imitated server must refuse unknown field paths as the real one does, or a bad key passes.
