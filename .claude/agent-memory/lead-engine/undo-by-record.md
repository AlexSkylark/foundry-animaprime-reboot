---
name: undo-by-record
description: What building "back to any turn" (WP-029b) taught - growing records keyed by number, which faults only the real classes showed, how to test undoing
metadata:
  type: project
---

Undoing a turn and going back in the round (WP-029, WP-029b, 2026-12-23) work by a record of changes in the fight, not by snapshots.

- A record that grows with each card belongs in a `TypedObjectField` keyed by a running number: an update of one key sends that entry only, an array goes to every client whole each time.
- **The Foundry probe script on the real classes found two faults that about 1100 tests on fake documents passed over:** a query that `gm-fights.mjs` did not hand on, and new dice for a card opened before it had rolled. The fakes call the module directly and always roll at once.
- What proves an undo is a random round: compare state and cards after going back with a copy taken then, play the same again, compare dice. Fixed cases alone missed combinations such as a commit in a later turn.

- The gate found what 1500 random rounds had passed over: a fake server that accepts a create with an id that exists hides a write the real one refuses whole. **Make the fake at least as strict as the server** before trusting many random runs; one of 80 rounds then failed at once.

**Why:** the owner wants undoing without better dice, and the same mistakes are near when a new kind of write joins the cards. **How to apply:** when a card changes something new, add it to the random rounds in `tests/net/turn-undo.test.mjs` first. Run the probe in Node before calling a query done. See [[imitated-server-for-writes]], [[foundry-server-database-in-node]].
