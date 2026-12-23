---
name: undo-by-record
description: The rewind by a record of changes was dropped by the owner as too complex; states per turn (WP-029e) replaced it. What both taught, and how to test undoing
metadata:
  type: project
---

**The owner prefers a plain undo and redo over an exact one.** WP-029b undid turns by a record of changes, kept what was changed by hand and refused some turns; four packages of corner cases later the owner stopped it (2026-12-23): "faz só um controle pra retroceder e refazer turnos, sem bloquear coisas". WP-029e keeps states, one for each turn, and restores them whole: half the code, no rules for rare cases.

Still true of both:

- A record that grows with each card belongs in a `TypedObjectField` keyed by a running number: an update of one key sends that entry only, an array goes to every client whole each time.
- **The Foundry probe script on the real classes found two faults that about 1100 tests on fake documents passed over:** a query that `gm-fights.mjs` did not hand on, and new dice for a card opened before it had rolled. The fakes call the module directly and always roll at once.
- What proves an undo is a random round: compare state and cards after going back with a copy taken then, play the same again, compare dice. Fixed cases alone missed combinations such as a commit in a later turn.

- The gate found what 1500 random rounds had passed over: a fake server that accepts a create with an id that exists hides a write the real one refuses whole. **Make the fake at least as strict as the server** before trusting many random runs; one of 80 rounds then failed at once.

- The gate of WP-029e found a break in ordinary play that 100 random rounds had run into and hidden: the rounds swallowed every rejection (`.catch(() => null)`), and the fake accepted a field the model does not have. **A random round may only swallow refusals (`code === "refused"`); a fake drops unknown fields as `cleanData` does.** Rounds must also begin with leftovers of the round before and branch off after going back.

**Why:** the owner wants undoing without better dice, and the same mistakes are near when a new kind of write joins the cards. **How to apply:** for a feature that keeps growing rules, offer the owner the plain version early, with what it does not do. When a card changes something new, add its path to `valuesOf` in `src/net/turn-states.mjs` and to the random rounds of its test. Run the probe in Node before calling a query done. See [[imitated-server-for-writes]], [[foundry-server-database-in-node]].
