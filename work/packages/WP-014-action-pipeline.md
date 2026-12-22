# WP-014 · Action pipeline: roll, reroll, commit

| | |
|---|---|
| **Lead** | lead-engine |
| **State** | in progress |
| **Base commit** | `5d552d1` |
| **Branch** | shared working tree on `main`; the orchestrator commits |
| **Depends on** | WP-010, 013, 023, 024 (done); WP-015, 025 (code in, Foundry part open) · **Blocks** WP-016 (partly), 019, 022, 032, 037, 039, 040 |

## Goal

A unit uses a card and the result lands on the sheets. One path for skill checks and all seven action types, for the GM and for players: the player's
client sends choices, the GM's client checks, rolls, pays, posts the card and applies it. It is the first time that the rules, the query channel and the
chat cards work together, and nearly everything left in the engine and the interface waits for it.

## Read first

- `docs/rules-spec.md` §1 to §7 and §9, above all "Order of an action" in §4; Q3, Q9, Q28, Q29, Q37, Q38, Q40
- `docs/architecture.md` §2 and §6 · ADR-0007, ADR-0008 · `src/net/README.md`
- What other packages left for this one: WP-010 "For WP-014"; WP-015 "For other packages"; WP-023 "Order for WP-014"; WP-024 second half, "Open" items 13 to 20; WP-025 "What later packages call"
- Legacy: `reference/legacy-v11/` rolls and dialogs as cited in those files and in `docs/legacy-analysis.md` D1 to D6, D18

## Scope

**In**

1. Queries on the GM's client: use an action, make a skill check, reroll, commit. Entry point in `src/net` (for example `use-action.mjs`).
2. Checks before anything is spent: a GM's or owner's request; the item belongs to the unit; charge; dice within budget; targets (none, too many, wrong kind, over `MOST_TARGETS`); completed goals; styles.
3. The field that marks *the* basic maneuver, set on one card in each basic pack, and the rule on styles in `src/rules/maneuver.mjs` (ROADMAP, WP-014).
4. Payment at the roll, the card as `pending` or `committed`, reroll, commit, wounds and all they take.
5. An injected `chooseOptions(context)`, with a minimal DialogV2 until WP-037. It shows no player an enemy's defense or the total needed.
6. A way to start an action before there are sheets: a function on the system's API, enough for the console and for WP-032, 036 and 039 to call. Reroll and commit buttons on a pending card, plain, for whoever may press them.

**Out:** running scripts (WP-022), arming boosts and what they add (WP-019), the turn (WP-016), looks (WP-037, 038), 3D dice (WP-044), GM tools to undo or cancel (WP-040).

**Files:** `src/net` (new files, `queries.mjs`, `documents.mjs`), `src/documents`, `src/rules`, `src/data`, `src/apps`, `templates/`, `src/animaprime.mjs`, `packs-src`, their tests, own keys in `lang/`.
**Not** `src/net/connection.mjs`, `logic.mjs`, `README.md`, `tests/net/logic.test.mjs` nor `ANIMAPRIME.Connection.*` while WP-026 is open; hand in text for the README instead.

## Acceptance

- [ ] `npm run check` passes
- [ ] For fixed faces, each action type and the skill check gives exactly the outcome of the rules, and what is written matches rules-spec §4 step by step (tests on plain data, with the cases of WP-023)
- [ ] A repeated request, reroll or commit changes nothing the second time, also after the GM's memory of ids is lost (test, and observed)
- [ ] At most one write for each affected document and one message, in one `applyChanges` call (test, and observed)
- [ ] Refusals spend nothing and say why, in both languages
- [ ] Observed in Foundry as GM and as player: each action type; a strike at several targets; reroll and commit; a wound that takes all momentum; a player cannot commit or reroll for a unit that is not theirs, nor through a message of their own

## Decisions and context

By the orchestrator, 2026-12-22:

- **One request while there are no scripts.** With no `before`, paying the charge together with the roll gives the same result as rules-spec §4, so nothing is written until the player has chosen, and closing the dialog costs
  nothing. Describe, without building it, how WP-022 adds a first request for cards that have a `before`, and shape the code so that it fits.
- **The turn** is one injected check, "may this unit act now", that says yes until WP-016 fills it. The same for "which boost is armed" (none, until WP-019). No placeholder rules beyond that.
- **Use limits** are counted from WP-016 on, because they need the turn, the round and the fight. Leave the place for the check.
- **Boosts, reactions, extras and powers** pay and post their card here. The text on the card is their effect until WP-022.
- **A pending card** may be rerolled or committed by the owner of its unit and by the GM, so a player who leaves does not block it.
- A goal completed while a roll on it is pending takes nothing from it, without a refund (told to the owner).
- Edge dice are rolled against each target and paid once (Q40). The GM is told when dice are cut by the technical limit.
- Read the target's defense again at a reroll. Store `settleStrike` records as soon as no reroll can follow. A card counts only if `message.author.isGM`.
- The entry stays under 60 kB and does not import `src/scripting` (architecture §6).
- The owner has not yet answered whether threat dice may show on a strike card. Leave them as they are.

---
