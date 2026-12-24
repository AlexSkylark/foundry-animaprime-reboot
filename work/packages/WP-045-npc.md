# WP-045 · One type for NPCs

Asked by the owner on 2026-12-24: units may change sides, so "adversity" and "ally" as types say nothing any more; the rules do not tell them apart. Decision and reasons: [ADR-0011](../../docs/adr/0011-one-type-for-npcs.md), rules-spec Q73.

- One type and one sheet, "NPC". Every NPC has a category. The side is chosen on the sheet: of the party, neutral, of the enemies.
- A new NPC is neutral, its tokens are copies. In a fight neutral and secret count as hostile, numbers hidden.
- A GM who puts neutral NPCs into a fight is asked for their side, all in one window. It may be closed.
- Existing adversities and allies become NPCs by themselves on the GM's page, and a notice tells how many. The converter of old worlds writes NPCs.
- "Is of type" in a script offers character, NPC, vehicle and goal. A script that asked for one of the old types asks for the side now: on the user's side, or not (owner, 2026-12-24).

The side stands on a sheet as a label after "NPC", then the category, and is a choice only while the GM edits the sheet (045b, owner).

## Result

Lint, format, i18n, boundaries and tests pass. The change of type was tried with Foundry 14.371's own document classes in Node: cards, stored values and the prototype token are the same after it. Two limits of architecture.md §6 were raised, with the reasons there. Windows drawn offline with the real templates and styles. **Not run in Foundry**: section S of the smoke checklist, on a copy of a world first. The server reads the types when it starts, so Foundry has to be closed and opened after the update.
