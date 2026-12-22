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
  net/                queries: everything that must run with GM authority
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
  3 roll        evaluate one Roll per target (dice animation)
  4 resolve     rules/*: faces + context → outcome (pure)
  5 post        ChatMessage sub-type with ids, choices, faces, outcome, state "pending" | "committed"
  6 commit ───────────── query "animaprime.commitAction" { messageUuid } ─────────────▶ 7 verify
     (immediately, or when the player presses Commit instead of Reroll)                    recompute outcome from the message's
                                                                                           faces with rules/*; check turn, owner,
                                                                                           resources; reject on mismatch
                                                                                         8 apply
                                                                                           one batched update per document;
                                                                                           mark message committed
  9 ◀──────────────────────────────── resolves ─────────────────────────────────────────
```

- Steps 1–5 need no privileges: a player may create their own chat message and roll their own dice.
- The GM client **never trusts the outcome in the message**: it recomputes it from the recorded faces and the current
  state of the documents. A forged message can at most make the GM apply the rules.
- A GM using an action runs 7–8 locally; no query.
- A reroll (rules-spec §9) replaces the pending message's faces after spending the reroll through a query. Nothing was
  applied yet, so there is nothing to restore (D18 disappears).
- If no GM is connected, step 6 fails visibly and the message stays pending; it can be committed later.

## 3. Turn engine

`rules/turn-order.mjs` (WP-011) is a pure state machine over
`{ id, faction, isAlly, defeated, hidden, state: "idle" | "waiting" | "acted", actedOrder }[]` with transitions
`start`, `takeTurn(id)`, `endTurn`, `cancelTurn`, `join(id)`, `changeFaction(id)`, each returning the new list and the
side-effects to perform (`startOfTurn(id)`, `roundEnded`). The Combat document persists that state in
`combatant.system` and exposes the transitions; players reach them through queries; the tracker only renders it.

Start-of-turn conditions and looming goals hang off the Combat lifecycle callbacks, which Foundry runs once on one GM.

## 4. Data

- Stored data is declared only in `src/data/*.mjs`. Field names are kept from the legacy system (ADR-0002) and old
  shapes are repaired in `migrateData`.
- Derived values are getters on the model (`isDefeated`, `progressPercent`, `gainTable`), never stored.
- Combat-time state lives in `Combatant.system` and `Combat.system`, not in flags or initiative.
- Chat cards are ChatMessage sub-types with a schema (ADR-0007). Target size: under 2 kB per message.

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
| `animaprime.mjs`, production build | ≤ 60 kB | ~180 kB unminified, 27 requests |
| `animaprime.css`, production build | ≤ 40 kB | 88 kB |
| Runtime npm dependencies | 0 | 0 (plus 2 modules) |
| External network requests | 0 | Google Fonts |
| Database writes to resolve one action | ≤ 1 per affected document + 1 message | 4–10 sequential |
| Stored size of one roll message | ≤ 2 kB | tens of kB |
| Timers used for sequencing | 0 | 5 |
| Re-render on an unrelated actor update | none | whole tracker and HUD |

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
| Smoke | System boots; one action of each type resolves; a full round of combat; migration of a legacy world | In a real Foundry v14, driven through the browser by `qa-tester` following `work/smoke-checklist.md` |
| Review | Every work package | `code-reviewer`, against the package's acceptance criteria |

There is no mocked-Foundry test layer on purpose: mocks of an API we are still verifying would encode our guesses.
