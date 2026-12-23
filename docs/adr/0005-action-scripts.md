# 0005 — Action scripts are blocks the GM assembles, not code

Status: **accepted** — decided by the owner, 2026-12-22

## Context

Legacy action cards carry three JavaScript snippets (legacy-analysis §6). They run through `new Function` on the GM client with full access to the page, so any player who can edit an item they own can run code as the GM (D3). The snippets also mutate whole `system` objects that are written back blindly (D4).

The owner's intent was always a _simple_ script language that only the GM can open and edit. Asked to choose, they prefer ready-made operations assembled visually, with control flow, if that is feasible; a script language otherwise.

WP-003 surveyed a real legacy world: 43 scripts in nine patterns, with loops over targets and simple conditions as the only control flow. All of them can be expressed as below.

## Decision

A script is a tree of blocks, stored as plain data on the action and interpreted by `src/scripting/` (pure, unit-tested). There is no text language and no `eval`; the GM edits the tree in a visual editor (WP-042).

- **Three slots**, as in the legacy: _requirements_ (may the action be used?), _before the roll_, _after the roll_.
- **Control flow:** `if / else if / else`, `for each target`, `repeat N times`, `stop`. Blocks nest.
- **Operations:** change or set a pool on self or a target, add dice to the roll, add or remove a condition, require something or refuse with a message, show a note on the card. A new need is a new operation in the registry.
- **Values:** a number, a pool or stat of self or the target, the number of targets, a result of the roll (after the roll only), or simple arithmetic on those. **Tests:** comparisons, "has condition", "is of type", joined with and / or / not.
- **Bounded:** limits on nesting, repetitions and total steps, so a script always ends.
- **A registry describes every block** (its fields, allowed values and slots). The interpreter, validation and the editor all read it, so an operation is defined once.
- The interpreter changes nothing. It returns a list of intended changes, which the action pipeline applies with everything else on the GM client (ADR-0004, 0008). Pools never go below 0.

**Only the GM.** The script fields are declared in `gmOnlyFields` of the manifest. The v14 server enforces that for world actors, their items and world items; on creation it drops the value instead, so a player's copy of a card has no script. For the cards that an unlinked token holds of its own it does not (`docs/foundry-migration.md` §3.8), so the GM's client asks `src/net/gm-only.mjs` before it goes by a script or another such value on a token (WP-022b, 2026-12-22): it must be as on the world actor, or on record as a GM's work, in a flag of the scene, which players cannot write. Otherwise the card is refused, nothing is paid, and the GM decides. Players get no script UI. A player's client still receives the item's data, so a script can be read from the browser console.

Legacy script text is kept untouched in its old fields. A converter turns the known patterns into blocks and lists the rest for the GM.

## Alternatives

- **A text script language:** more flexible to type, but a parser, error messages and an editor to maintain, and the GM has to learn it. The owner's fallback if blocks prove unworkable.
- **Keep JavaScript, GM only:** full power, but arbitrary code, and a mistake in a card can damage a world.

## Consequences

- Scripts are safe, validatable, localizable and testable; the three shipped ones convert one to one.
- The editor is a real piece of interface. It must fit the budget with no dependency (architecture §6).
