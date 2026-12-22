# Architecture

Target design of the reboot. Decisions with lasting consequences have an ADR in [`adr/`](adr/); this file is the map.

## Goals, in priority order

1. **Correct rules**, provably: every rule is a pure function with unit tests.
2. **Light**: small bundle, few database writes, no work on clients that do not need it. Budgets in §6.
3. **Current**: Foundry v14 APIs only, nothing on a deprecation path.
4. **Restylable**: a new visual identity is coming; structure and behaviour must not depend on today's look.
5. **Safe**: players cannot make the GM client do anything the rules do not allow.

## 1. Layers

```
src/
  animaprime.mjs      entry point: registration only
  rules/              pure game rules. No Foundry, no DOM. Numbers and plain objects in, plain objects out.
  config/             constants, status-effect and setting registration
  data/               TypeDataModels: the only definition of stored data; migrations
  scripting/          the action-script interpreter (ADR-0005)
  documents/          Actor, Item, Combat, Combatant, ChatMessage classes: thin, delegate to rules
  net/                queries: everything that must run with GM authority; the connection watchdog, sole user of game.socket
  apps/               ApplicationV2 UI: sheets, tracker, HUDs, dialogs, chat card rendering
styles/               CSS: tokens → base → components → apps, in cascade layers
templates/            Handlebars, logic-free
lang/                 en.json (source), pt-BR.json
packs-src/            compendium documents as JSON
```

A layer may import only from layers **above it in this list** (plus itself):
`rules` ← `config` ← `data`, `scripting` ← `documents` ← `net` ← `apps`.
`npm run check:boundaries` enforces it; ESLint additionally gives `src/rules` no globals at all.

Why the split is worth it: the rules are the part that must be exactly right and the part hardest to test inside
Foundry. Kept pure, they are tested in milliseconds in Node, by any agent, with no Foundry licence or browser.

## 2. Using an action

One pipeline for every action type, replacing the legacy split between roller, chat hooks and GM appliers
(legacy-analysis D1–D6).

```
  player client                                   active GM client
  ─────────────                                   ────────────────
  1 gate        can this unit act now? has it the charge? script validations
  2 options     dialog: style / dice to add / per-target allocation
  3 ask ──── query "animaprime-reboot.useAction" { token, item, choices } ──▶ 4 verify   sender owns the unit; turn, resources, budget
                                                                         5 roll     one Roll per target
                                                                         6 resolve  rules/*: faces + context → outcome (pure)
                                                                         7 post     ChatMessage by the GM: ids, choices, faces,
                                                                                    outcome, state "pending" | "committed"
  8 reroll or commit, if the unit has rerolls ──── query { message } ──▶ 9 apply    one batched update per document
```

- The player's client sends choices only. Dice, outcome and message are made on the GM client, because a player can edit
  any message they author (ADR-0008).
- The acting token and every target are named by token uuid from the first step to the last. A linked actor's item does not say which of its
  tokens acts, and an unlinked copy shares its `actor.id` with all the others (WP-025).
- A unit without rerolls goes from 7 straight to 9 in the same query.
- A GM using an action takes the same path, on their own client.
- A reroll (rules-spec §9) replaces the pending message's faces after spending the reroll. No result was applied yet, so
  there is none to restore (D18 disappears).
- The order of payment, scripts, roll and results is in rules-spec §4: the charge is paid and `before` runs ahead of the player's choice, the dice are
  paid when the roll is made, and a commit resolves from what the roll fixed, never from current numbers. The diagram above is older than that
  decision; WP-014 redraws it when it has settled how the first two steps reach the GM's client.
- Handlers run one at a time and tolerate repeats: a query that timed out may still have been applied.
- If no GM is connected, step 3 fails with a clear message and nothing changes.

## 3. Turn engine

`rules/turn-order.mjs` is a pure state machine. The record of the round, `{ side, acting, acted[], started[] }`, is stored whole
in `combat.system`, which players cannot write (ADR-0008). Facts about the units, `{ id, faction, isAlly, defeated, hidden }[]`,
are read from the documents at every call. The transitions `start`, `takeTurn`, `endTurn`, `cancelTurn`, `nextRound` and `settle` each
return the new record, the effects to carry out (`startOfTurn`, `roundEnded`) and, when not allowed, a `rejected` code.
Whose turn it is and who may go is always worked out from both, so nothing the GM does to a combatant can lock the fight.
The Combat document exposes the transitions, players reach them through queries, and the tracker only renders.

Start-of-turn conditions and looming goals hang off the Combat lifecycle callbacks, which Foundry runs once on one GM.

## 4. Data

- Stored data is declared only in `src/data/*.mjs`. Field names are kept from the legacy system (ADR-0002) and old
  shapes are repaired in `migrateData`.
- Repairs of old shapes are pure functions in `src/data/migrations.mjs`; the models only call them.
- Derived values are getters on the model (`isDefeated`, `progressPercent`, `gainTable`), never stored.
- Combat-time state lives in `Combat.system`, not in flags or initiative. Core creates combats and combatants without a
  type (`base`): register our models for `base` too.
- Chat cards are ChatMessage sub-types with a schema (ADR-0007). A card holds what the roll fixed and its outcome; `src/data/roll-record.mjs`
  reads the rest back through the rules. Never the defense, the difficulty or the total needed: every client receives every message. Counts and
  lists have limits, and a card is drawn only if a GM made it. Sizes: §6.

## 5. User interface

- Every window is an ApplicationV2 with `PARTS`, so a change re-renders the smallest part that shows it.
- Templates contain no logic beyond `if`/`each` over a context prepared in the class, and no `<script>`.
- Events are `data-action` attributes handled by the class. No listeners on `document`.
- CSS: components consume design tokens (`styles/tokens.css`) only. Re-skinning is editing tokens and component
  files, not templates. Layer order: `animaprime.tokens, animaprime.base, animaprime.components, animaprime.apps`.
- Both core themes (light, dark) must be legible until the identity says otherwise.
- Works popped out (`this.element.ownerDocument`, never the global `document`).
- No remote resources: fonts and images ship in `assets/`.

## 6. Budgets

Checked by `lead-quality` before every release (WP-051). A budget may be raised only with a reason recorded here.

| Measure | Budget | Legacy |
|---|---|---|
| `animaprime.mjs`, production build, the file every client loads | ≤ 60 kB | ~180 kB unminified, 27 requests |
| `src/scripting` as its own file, loaded on demand by the GM's client | ≤ 30 kB | in the above |
| `animaprime.css`, production build | ≤ 40 kB | 88 kB |
| Runtime npm dependencies | 0 | 0 (plus 2 modules) |
| External network requests | 0 | Google Fonts |
| Database writes to resolve one action | ≤ 1 per affected document + 1 message | 4–10 sequential |
| Stored size of one roll message | ordinary strike at up to 5 targets ≤ 2 kB; everything at once at 3 targets about 2 kB | tens of kB |
| Timers used for sequencing | 0 | 5 |
| Re-render on an unrelated actor update | none | whole tracker and HUD |

**Scripting is a file of its own** (2026-12-22). With all of `src/scripting` in it, the entry measured 61.9 kB before there was a pipeline, a
sheet or a tracker; without it, 37.8 kB. Scripts run on the GM's client only (ADR-0008) and only the GM edits them, so players never need this code.
WP-022 loads it with a dynamic `import()`, and nothing the entry imports may import `src/scripting` statically. The converter of old scripts
stays out of it too, and is loaded only when a world is converted (WP-053).

## 7. Tooling

- `npm run build` — esbuild bundles JS and CSS into `dist/`, copies static files, compiles packs. `npm run dev` watches.
- `npm run link` — junction from the Foundry data folder to `dist/`.
- `npm run check` — lint, layer boundaries, i18n completeness, unit tests, build. **The definition of "it builds".**
- Plain JavaScript modules with JSDoc types; no TypeScript, no Sass (ADR-0003).

## 8. Testing

| Level | What | How |
|---|---|---|
| Unit | `src/rules/**` — every rule, every edge in rules-spec.md | Vitest, in `tests/rules/`. Required with every rules change. |
| Unit | Script interpreter, data `migrateData` (pure parts) | Vitest |
| Unit | `src/net/logic.mjs`: queue, repeat guard, grouping of updates | Vitest |
| Smoke | System boots; one action of each type resolves; a full round of combat; migration of a legacy world | In a real Foundry v14, driven through the browser by `qa-tester` following `work/smoke-checklist.md` |
| Review | Every work package | `code-reviewer`, against the package's acceptance criteria |

There is no mocked-Foundry test layer on purpose: mocks of an API we are still verifying would encode our guesses.
