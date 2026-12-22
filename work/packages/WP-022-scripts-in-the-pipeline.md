# WP-022 · Scripts in the action pipeline

|                 |                                                                   |
| --------------- | ----------------------------------------------------------------- |
| **Lead**        | lead-engine                                                       |
| **State**       | in progress                                                       |
| **Base commit** | `ba91f4c`                                                         |
| **Branch**      | shared working tree on `main`; the orchestrator commits           |
| **Depends on**  | WP-014, 016, 018, 024 · **Blocks** WP-019 (partly), 027, 035, 042 |

## Goal

What a card says in its script happens when it is used: once, on the GM's client, and told in the chat.

## Read first

- `work/ROADMAP.md`, WP-022 · ADR-0005, ADR-0008 · rules-spec §4 ("Order of an action"), §7, §8, Q31, Q37 to Q39, Q47 to Q50 · architecture §3 and §6 · `src/scripting/README.md`, "Using it" · `src/net/README.md` · `docs/card-effects.md` §3.3
- "WP-022" in the results of WP-014 (its Plan says where `before` and `after` go), WP-016, 018, 023, 024 and 025

## Scope

**In:**

- The script field with its three slots on every type of action, always written whole, and in `gmOnlyFields`. A script that is not valid does not run, and the GM is told; the card's costs are then not taken.
- `requirements` before the dialog and again on the GM's client, `before` and `after` in the order of rules-spec §4. A card with a `before` pays and runs it in a request of its own, then waits for the player's choice. That state survives a reload, and closing the dialog or losing the connection never costs a player anything silently.
- Reroll and commit with scripts: the same faces give the same result, a repeat changes nothing, and `after` runs once.
- Dice of scripts (`needsRoll`) rolled on the GM's client and kept with the action.
- Conditions given and taken, for `self`, for two tokens of one actor, for unlinked tokens; durations in rounds, or by a count of our own (WP-016 D5).
- Healing and bringing back the knocked out: `raised` written in the same request as the wounds.
- Notes and what was `skipped`: names and numbers of hidden or hostile units never reach a player. A total limit on the notes in one message.
- `src/scripting` as a file of its own, loaded on demand by the GM's client only.
- The shipped cards: Focus Mind, Tactical Assist and Power Strike, as in the legacy system; Attack Support as WP-024 describes; Ramming with **1** threat on its user (Q39).

**Out:** arming boosts and what they add (WP-019; leave the place for it, with the sums of Q31), triggers, choices and changed turns (WP-027), the editor (WP-042), converting old worlds (WP-053), looks of notes (WP-038).

**Files:** `src/scripting`, `src/net`, `src/data`, `src/documents`, `src/rules`, `src/gm.mjs`, `packs-src/`, the `Item` part of `system.json`, own tests and own keys in `lang/`. In `src/apps` only `play.mjs`, `options-dialog.mjs`, `chat-cards.mjs` and `chat-card-context.mjs`, and only for what the new state needs. **Not** the other files of `src/apps`, `styles/`, `templates/sheets`, `tools/build.mjs`, `src/animaprime.mjs` or the `Actor` part of `system.json`: WP-032 is working there. If you need a line in one of them, say so in the Result.

## Acceptance

- [ ] The parts of `npm run check` pass on the package's files; mutations of the new code against a passing control
- [ ] The shipped cards behave as in the legacy system, each deviation listed with its reason
- [ ] Every block of the registry is run through the pipeline once in a test, not only in the interpreter
- [ ] Repeats, two windows of a GM, a lost connection and a reload between `before` and the choice: nothing twice, nothing lost
- [ ] Nothing a player's client receives tells a hidden unit's name, a defense or a resistance
- [ ] Steps for Foundry with script and expected output, among them: a player cannot write a script by update, creation, duplication or import, not even on an own card
- [ ] Sizes: `gm.mjs` ≤ 25 kB (22.5 now), scripting ≤ 30 kB, every client ≤ 60 kB (58.8 now)

## Decisions and context

- Nothing is blocked for balance. Only the GM writes scripts. Texts of cards are not translated.
- A rule the documents leave open is not yours to decide: build the plainest reading, pin it with a test, list it for the owner.
- If `gm.mjs` gets too full, the actor queries and their watch (about 4 kB, WP-017) may move to a file of their own; nobody waits for them.
- The quality lead is reviewing `931ce7d` in the same folders. Its findings on WP-016 and WP-017 may reach you through the orchestrator while you work.
- Foundry, the browser and `dist/` belong to WP-032 now. Write the steps for Foundry into the Result.
- The scratchpad is shared: use a subfolder of your own and delete only what is yours.
