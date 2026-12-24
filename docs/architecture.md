# Architecture

Target design of the reboot. Decisions with lasting consequences have an ADR in [`adr/`](adr/); this file is the map.

## Goals, in priority order

1. **Correct rules**, provably: every rule is a pure function with unit tests.
2. **Light**: small bundle, few database writes, no work on clients that do not need it. Budgets in §6.
3. **Current**: Foundry v14 APIs only, nothing on a deprecation path.
4. **Restylable**: the look is specified in `visual-identity.md` and may change; structure and behaviour must not depend on it.
5. **Safe**: players cannot make the GM client do anything the rules do not allow.

## 1. Layers

```
src/
  animaprime.mjs      entry point: registration only
  gm.mjs              second entry point: what only the GM's client runs, loaded on demand
  gm-fights.mjs, gm-actors.mjs   parts of it: fights and turns; new and renamed actors, checks without a card
                      loaded by them when needed: scripts, cards that wait, cards that fire (net/)
  rules/              pure game rules. No Foundry, no DOM. Numbers and plain objects in, plain objects out.
  config/             constants, status-effect and setting registration
  data/               TypeDataModels: the only definition of stored data; migrations
  scripting/          the action-script interpreter (ADR-0005)
  documents/          Actor, Item, Combat, Combatant, ChatMessage, ActiveEffect classes: thin, delegate to rules
  net/                queries: everything that must run with GM authority; the connection watchdog, sole user of game.socket
  apps/               ApplicationV2 UI: sheets, tracker, HUDs, dialogs, chat card rendering
styles/               CSS: tokens → base → components → apps, in cascade layers
templates/            Handlebars, logic-free
lang/                 en.json (source), pt-BR.json
packs-src/            compendium documents as JSON
```

A layer may import only from layers **above it in this list** (plus itself): `rules` ← `config` ← `data`, `scripting` ← `documents` ← `net` ← `apps`. `npm run check:boundaries` enforces it; ESLint additionally gives `src/rules` no globals at all.

Why the split is worth it: the rules are the part that must be exactly right and the part hardest to test inside Foundry. Kept pure, they are tested in milliseconds in Node, by any agent, with no Foundry licence or browser.

## 2. Using an action

One pipeline for every action type, replacing the legacy split between roller, chat hooks and GM appliers (legacy-analysis D1–D6).

```
  player client (src/apps/play.mjs)                active GM client (src/net/use-action.mjs)
  ─────────────────────────────────                ─────────────────────────────────────────
  1 check       what speaks against it before
                anything is chosen (action-checks)
  2 options     chooseOptions: style, dice for
                each target
  3 ask ──────── query "useAction" { unit, item, style, targets } ──▶ 4 look     the message of this request, if there is one
                                                                      5 verify   owner, card of the unit, turn; then as in 1
                                                                      6 decide   action-logic.mjs: numbers + choices → dice to roll
                                                                      7 roll     all targets at once
                                                                      8 decide   faces → card record + changes for each being (pure)
                                                                      9 write    message, actors and effects in one request
  10 reroll or commit, if it waits ── query { message, rerolls } ───▶ 11 the same, from what the card holds
```

- The player's client sends choices only. Dice, outcome and message are made on the GM client, because a player can edit any message they author (ADR-0008).
- The acting token and every target are named by token uuid from the first step to the last. A linked actor's item does not say which of its tokens acts, and an unlinked copy shares its `actor.id` with all the others (WP-025).
- A unit without rerolls has the result applied in step 9. With rerolls the card waits, and only what the roll cost is written.
- A GM using an action takes the same path, on their own client.
- A reroll (rules-spec §9) replaces the pending message's faces after spending the reroll. No result was applied yet, so there is none to restore (D18 disappears).
- The order of payment, scripts, roll and results is in rules-spec §4: the charge is paid and `before` runs ahead of the player's choice, the dice are paid when the roll is made, and a commit resolves from what the roll fixed, never from current numbers. Without scripts there is nothing to do before the choice, so the charge is paid with the roll and closing the dialog costs nothing.
- **A card with a script** gets a request of its own ahead of step 2: `useAction` with `open: true`. The GM's client checks everything, `requirements` included. Without a `before` it writes nothing and the rest goes as above. With one, it pays the charge, runs `before` and writes a card in the state `choosing`, all in one request. The player then chooses and asks `useAction` with `{ message, style, targets }`, which rolls that card. The card has a button for it, so a reload, a lost connection or a closed dialog loses nothing.
- Scripts run on the GM's client only, on the numbers as they are at that moment, and their changes are written with those of the action. The card keeps their notes and the dice they rolled. What went wrong or was skipped is told to the GM, for it may name a hidden unit.
- **An armed boost** is an entry in `combat.system.boosts` (§3), and its card waits in the state `pending`. While there is one, the player's client asks with `open` for every card, scripts or not, because only the GM's client reads the boost's script. The entry goes in the write that rolls or opens the next action; that action's card then names the boost, which is how its `after` still runs at the commit. The entry decides, never the card: a card in the chat may be deleted.
- **A script that asks its user** (`choose`, `chooseNumber`) never makes the GM's client wait. It runs until the question, writes nothing and answers `{ ask }`; the same request comes back with the answers so far, is worked out from the start, and every answer is checked against what the card offers at that moment. It names the question by an `id` made from the card, its script, the user, the unit or target and the bounds, so it cannot count for another one. So the player's client decides nothing but the choice. If the question comes after the roll, the dice must be kept, so the card waits in the state `pending` even without rerolls and the answers come with the commit. The protocol for the interface: `src/net/README.md`.
- **Cards that fire by themselves** (rules-spec §7a) are worked out between step 8 and step 9, and in the steps of a fight before their write (`src/net/aftermath.mjs`). What happened is read by comparing the units before and after; the cards run on the numbers as they are then, one after another, with those they set off in turn, and all of it goes into the same write. So the event and what follows are there together or not at all, and a repeated request finds both. Each fired card is a chat card of its own with `system.fired`.
- **What only a GM may write** (scripts, `fires`, `raisesFallen`, `basicManeuver`, a sheet unlocked) is not guarded by the server on an unlinked token (`foundry-migration.md` §3.8). The GM's client goes by it only when it is as on the world actor, or on record in a flag of the scene, which each GM's page writes along with its own changes (`src/net/gm-only.mjs`, `gm-only-watch.mjs`; WP-022b). Otherwise the card is refused before anything is paid, or does not fire, and the GM is asked. How many turns a unit has holds nothing up: in doubt, those of the world actor count, on every page (`trustedValue` in `src/documents/trust.mjs`; WP-027b). No effect changes such a field, whoever made it (`src/documents/active-effect.mjs`). ESLint, which reads the fields from `system.json`, refuses to read one in `src/net`, `src/documents` and `src/gm*.mjs` without a comment that says who has asked.
- What a player may aim at: tokens that are not hidden, all on one scene, which is active, or which they have permission to see, or which they view while one of their tokens is on it. What walls, light and fog hide is not checked: only the player's own client works that out. Of a card that waits for its choice, a target whose token was hidden since is `null` to the logic, like one that is gone, unless a GM chooses (rules-spec Q58).
- The card is shown to whom the asker chose in the chat (`messageMode`, sent as `mode`). The GM who writes it always sees it. Nobody but a GM can reroll or commit a card they are not shown, so a blind roll that waits is decided by the GM.
- A card names each unit by its token and, unless it is a copy, by its world actor, which stands in when the token is gone.
- A unit whose token is hidden, characters aside, has no name in the message, the speaker included. `nameOnCard` finds it for the GM and its owners; others read "Unknown".
- The luck roll (rules-spec §2) is a query of its own, `rollLuck`, like the skill check: verify, roll, write one message.
- What a commit could not apply, because the being is gone or the goal was completed meanwhile, is marked on the card (`skipped`), and the card says so. A refund must look at it.
- A roll is named by its message and by how often it was rolled again. So a reroll or commit asked twice is recognised, and nobody commits a roll they have not seen.
- Handlers run one at a time and tolerate repeats: a query that timed out may still have been applied.
- If no GM is connected, step 3 fails with a clear message and nothing changes.

## 3. Turn engine

`rules/turn-order.mjs` is a pure state machine. The record of the round, `{ side, acting, acted[], joined[], lost[], more[] }`, is stored whole in `combat.system`, which players cannot write (ADR-0008). Facts about the units, `{ id, faction, isAlly, defeated, hidden }[]`, are read from the documents at every call. The transitions `start`, `takeTurn`, `endTurn`, `nextRound` and `settle` each return the new record, the effects to carry out (`startOfTurn`, `turnLost`, `roundEnded`) and, when not allowed, a `rejected` code. Whose turn it is and who may go is always worked out from both, so nothing the GM does to a combatant can lock the fight. The Combat document exposes the transitions, players reach them through queries, and the tracker only renders.

Each transition is one query with one write on the GM's client (`src/net/fight.mjs`): the record, what the start of the turn does to the unit and its card, the countdown of goals, the pools at the start and end of the fight. So it happens once, however many GMs are connected. It does not hang off Foundry's lifecycle callbacks (`_onStartTurn` and the like): `round` and `turn`, which set them off, can be written by any player.

- `combat.system` also holds `step`, the request that moved the fight last, and `uses`, one entry for each use of a card with a limit in this fight: `{ item, round, turn }`. Nothing is ever reset; a new turn or round simply does not count the old entries.
- **One turn in each round** for every unit (Q72). `acted` holds the ids of those who took theirs, `lost` the turns a card took, once for each, which stay until they are used up. `more` holds the id of the acting unit once for each action more that a card gave it. Ask `takeTurnBlocker` whether a unit may go: `acted` alone does not know of lost turns. The id of the unit tells its turn from the others of the round: use limits and one action for each turn (Q65) go by it, `actionsAllowed` says how many actions the turn in progress has.
- A step that moves the turn and changes units (a card that fires as the turn starts and takes turns) writes one record: `writesFor` puts turns lost and actions given into every running fight of the unit, except the one that is moving, whose new record takes them in (`src/net/fight.mjs`).
- `boosts` holds what is armed, at most one for each unit: `{ id, unit, item, charge, round }`. `id` is the request that armed it, and so its card in the chat. A unit in several running fights has the same entry in each. Whatever ends a boost takes the entry out and ends its card in one write with the refund, if there is one, so nothing is given back twice (`src/net/boosts.mjs`).
- `actions` names the cards that took the action of a turn in this round, `{ turn, card }`; `mayActNow` counts those of the turn in progress (rules-spec §8, Q65). It is emptied with the round, not with the turn.
- `once` holds what a GM changed on cards for their next use, `{ item, cost, roll, sdl, targets }`, null for what is as on the card. `describeCard` reads it, so the dialog, the checks and the roll agree; the write of the use takes it out, and the chat card keeps it as `system.once` for a card that is opened first.
- `states`, `cards` and `dice` serve going back and forward over the turns, and cancelling, which is the same step back (rules-spec §8, Q70). `states[n]` is what everything in the fight was like after n turns of the round: pools, wounds, effects, goals, the cards of the chat, and of the fight the turn order, uses, actions and boosts. One is written as a turn is taken, in the write of that step, and one for the present when a step leaves it. So back and forward are only going to another number, and nobody asks what changed a value. A state holds only what differs from the one before (`src/rules/turn-states.mjs`), as JSON text, for Foundry would read the paths in it as its own; and `states` is a `TypedObjectField`, of which Foundry sends the new entry alone and not the whole. `cards` names the cards made since the last state. `dice` holds the faces that came, for the same unit and card after a turn was cancelled (Q55). All are emptied with the round. Every client can read them, as it can read everything (docs/foundry-migration.md), so no die is ever rolled ahead: what is remembered was on a card. Whatever a card learns to change on a unit is covered if it is stored in a field that `valuesOf` in `src/net/turn-states.mjs` reads.
- `combat.system.members` names who takes part, by `unit.id`, and only the GM's client writes it. Who gets a combatant in a running fight takes part, whoever added it, and acts from the next round on (`turn.joined`). Foundry lets a player delete and create the combatants of their own units, and write `actorLink` and `actorId` of their own tokens, which makes a token another being; without a record each of these would be a way around the turn. So who a player takes out stays a member, `tokens` remembers for whom each token has stood, and `entered` who has ever taken part, for the dice of the beginning come only once (Q54). Three things count only when a GM does them: making a token another unit, adding a second unit of an actor, linked or a copy, and adding a unit that is in another running fight. When a player does, that unit has a combatant but neither turn nor cards, and the GM is told. The rule is `src/rules/roster.mjs`. Ask `turnUnits` and `fightsOf`, never the combatants.
- Units are named by `unit.id` (`src/documents/units.mjs`), not by combatant: a being with two combatants has one turn, and keeps it when one is deleted and put back.
- Foundry's `round` and `turn` follow the record, for its tracker, the marker on the token and effects with a duration. `turn` is null while a side chooses. Written by somebody else, they are put right (`turn-watch.mjs`), and nothing reads them. Meanwhile the Combat document keeps Foundry's turn events back (`_manageTurnEvents`), or effects with a duration would end by a false number.
- The active GM's client watches for units that are hidden, deleted or change side, and asks for `settle` like for any other step.
- `mayActNow` (`turn-gate.mjs`) is asked before the dialog and again by the GM's client. A unit that is in no running fight uses no card (rules-spec Q48); one that is in two needs both to allow it.

## 4. Data

- Stored data is declared only in `src/data/*.mjs`. Field names are kept from the legacy system (ADR-0002) and old shapes are repaired in `migrateData`.
- Repairs of old shapes are pure functions in `src/data/migrations.mjs`; the models only call them.
- Derived values are getters on the model (`isDefeated`, `progressPercent`, `gainTable`), never stored.
- How long a condition lasts that a card gave for a time is a flag on its effect, `lasts: { turns, last } | { rounds }`, counted down in the write of the step that ends the turn or round (`src/net/durations.mjs`). Not by Foundry's durations: they follow `round` and `turn`, which players can write. Since the effect holds it, a reload or another GM changes nothing, and `last` keeps the turn in which it was given from counting.
- Combat-time state lives in `Combat.system`, not in flags or initiative. Core creates combats and combatants without a type (`base`): register our models for `base` too.
- Chat cards are ChatMessage sub-types with a schema (ADR-0007). A card holds what the roll fixed and its outcome; `src/data/roll-record.mjs` reads the rest back through the rules. Never the defense, the difficulty or the total needed: every client receives every message. Counts and lists have limits, and a card is drawn only if a GM made it. Sizes: §6.

## 5. User interface

- Every window is an ApplicationV2 with `PARTS`, so a change re-renders the smallest part that shows it.
- Templates contain no logic beyond `if`/`each` over a context prepared in the class, and no `<script>`.
- Events are `data-action` attributes handled by the class. No listeners on `document`.
- CSS: components consume design tokens (`styles/tokens.css`) only. Re-skinning is editing tokens and component files, not templates. Layer order: `animaprime.tokens, animaprime.base, animaprime.components, animaprime.apps`.
- Our windows look the same in both core themes (light, dark), and must be legible in both.
- Works popped out (`this.element.ownerDocument`, never the global `document`).
- No remote resources: fonts and images ship in `assets/`.

## 6. Budgets

Checked by `lead-quality` before every release (WP-051). A budget may be raised only with a reason recorded here.

| Measure | Budget | Legacy |
| --- | --- | --- |
| What every client loads, production build: `animaprime.mjs` and the chunk it shares with `gm.mjs` | ≤ 60 kB (57.7 kB on 2026-12-24 with WP-045, which moved the change of a side to the GM's files; 59.1 kB on 2026-12-23 with WP-042f, which adds 0.1 kB: the entry names two more files that it shares with the text of a card. 56.7 kB after WP-029e took the rewind out) | ~180 kB unminified, 27 requests |
| `gm.mjs`, loaded on demand by the GM's client | ≤ 27 kB (26.2 kB on 2026-12-24. Raised from 25 with WP-045: the code of the sides left the entry, which every player loads, for a file that only the GM loads. For a GM the sum of both is about the same. 23.9 kB on 2026-12-23; beside it `gm-fights.mjs` 21.0 with going back and forward, `waiting-cards.mjs` 13.0, `gm-actors.mjs` 12.6 and, for cards that fire, 5.7 kB) | in the above |
| `scripted-action.mjs`: the interpreter and what runs scripts in an action, loaded on demand by the GM's client; without the chunks that `gm.mjs` and `gm-fights.mjs` load anyway (measure and limit changed with WP-027, see below) | ≤ 35 kB (32.9 kB on 2026-12-23) | in the above |
| Cards that wait (`waiting-cards.mjs`) and cards that fire (`aftermath.mjs`), each loaded with the first of them | counted, no limit yet (13.0 and 5.8 kB on 2026-12-23) | in the above |
| The recommended cost (`src/scripting/cost`), a file of its own, loaded when a GM edits a card | ≤ 30 kB (27.2 kB on 2026-12-23) | not there |
| The text of a card (`src/scripting/text`), a file of its own, loaded when a GM opens a card with automation that can be changed, or the script editor | counted, no limit yet (29.8 kB on 2026-12-23, WP-042f). Its excerpts are in `lang/`, which every client loads: 25.8 kB in English and 26.9 kB in Portuguese | not there |
| `animaprime.css`, production build | ≤ 40 kB (39.9 kB on 2026-12-23) | 88 kB |
| Windows a player can open, each a file loaded at its first opening (ADR-0009), all together | ≤ 88 kB code, ≤ 33 kB styles (87.3 and 33.0 kB on 2026-12-24: from 87 for what a card says when the GM changed its damage, gain, side or reach for one use, and for the own actions of the unit above the basic ones, both asked for by the owner. Before that 85.8 and 33.0 kB on 2026-12-23 with WP-036u, which took 1.4 kB of imports for nothing out of the files, see below; WP-036m took out 0.5 and 0.6 kB of what was there twice; before it WP-036e took 3.9 kB of code that was there twice or was only imports and exports; all built up to WP-038b and 036f, with the passions, WP-029 and the choices of step 3 of WP-027. Raised that day from 60 and 25 kB to 75 and 32: with the sheets of all five types of actor, the tracker and the dialogs built, nobody opens them all, and the entry is well below its own limit. Then the code to 77 kB: the drawing of the chat cards moved here from the entry, which every client loads, and no feature was to be cut for some hundred bytes. To 80 kB for what the dialog and the cards say about boosts and cards that fire, and to 85 kB for the dialog in which a card asks for a choice and for the cards the GM ends without a roll. To 87 and 33 for the queue of the turns in the tracker, which the owner asked for: a third list with its own rows and rules of what a player may see, and for the wounds as circles in it) | in the above |
| Back office and gallery, the same way, without scripting, cost and the text of a card | ≤ 76 kB code, ≤ 16 kB styles (75.7 and 15.8 kB on 2026-12-24. The code to 76 for the recommended cost as what a card costs by itself, 1.4 kB, asked for by the owner (WP-042k); to 75 for the text of the automation as what a card says by itself, 1.2 kB, asked for by the owner (WP-042j); before that from 72 to 74 for the window that asks on which side neutral NPCs fight, 1.1 kB, asked for by the owner (WP-045). Before it 72.0 and 15.7, of which 1.1 and 0.7 are the − and + in the boxes of the numbers, for which the styles went from 15.5 to 16. Raised before that day from 60 and 15 for four things the owner asked for: the two GM tools of WP-040 take 4.0 kB, the names of traits to choose from with their list 4.6 and 0.5, the base colour 1.4; each is a file or part that only its own window loads. Before: 59.3 and 14.5 kB on 2026-12-23 with WP-042f, which takes 3.6 and 0.5 kB for the text below the boxes of a card and under "In words"; 55.3 and 14.0 kB before it: the gallery, the windows of cards and traits, and the script editor, which is 24.9 and 5.9 kB of it) | in the above |
| Runtime npm dependencies | 0 | 0 (plus 2 modules) |
| External network requests | 0 | Google Fonts |
| Database writes to resolve one action | ≤ 1 per affected document + 1 message | 4–10 sequential |
| Stored size of one roll message | ordinary strike at up to 5 targets ≤ 2 kB; everything at once at 3 targets about 2 kB | tens of kB |
| Stored for the round in progress (`states` and `dice` of a fight) | none set; 127 and 10 kB for 20 units with two conditions each and 20 turns with a strike that gives one more, gone with the round. On the wire that is 34 kB of the fight as the first turn of a round is taken, 3 to 8 kB for each later one, up to 2.4 kB for a card, 10 to 22 kB for a step back or forward (WP-029e; Foundry's own classes in Node). The differences of WP-029b took 46 kB for 24 turns of a smaller fight, with twice the code | not there |
| Timers used for sequencing | 0 | 5 |
| Re-render on an unrelated actor update | none | whole tracker and HUD |

**The GM's part is a file of its own** (2026-12-22, WP-014). With the action pipeline in it, the entry had 19 bytes left. Handlers of queries run on the GM's client only, so `src/gm.mjs` holds them and nothing the entry imports may import them statically (a test guards it). What both need is in a chunk that esbuild makes, and counts for everyone. `npm run build:prod` prints both sums. How it is loaded, and what happens when it is not: `src/net/README.md`. `src/rules` as a whole is not offered to macros: nothing used it, and it cost the GM's file 2.5 kB.

**Scripting is a file of its own** (2026-12-22). With all of `src/scripting` in it, the entry measured 61.9 kB before there was a pipeline, a sheet or a tracker; without it, 37.8 kB. Scripts run on the GM's client only (ADR-0008) and only the GM edits them, so players never need this code. `src/net/use-action.mjs` loads it with a dynamic `import()` when a card with a script is used, and nothing the entry imports may import `src/scripting` statically.

**Playing a card is loaded on demand too** (2026-12-22, WP-022). `src/apps/playing.mjs` holds the checks before a card is used, its dialog and what goes on with a card that waits for a choice. With scripts and the hotbar the entry measured 60.6 kB with it, 52.8 without. What it shares with the GM's client then counts for `gm.mjs`, which had no room for it, so fights and their turns became `gm-fights.mjs`, as actors became `gm-actors.mjs`. Both are loaded with `gm.mjs`, and nothing waits for them. With armed boosts (WP-019) skill checks and the luck roll moved from `gm.mjs` to `gm-actors.mjs`: it was 316 bytes over the limit with them.

**Imports for nothing are taken out** (2026-12-23, WP-036u). esbuild names in every entry point each file below it, also those it takes nothing from. `tools/bundle.mjs` drops such a statement when the entry has loaded that file anyway, so that nothing is fetched later than before, and when the files run in the same order without it. The rest stays, because it lets the browser fetch in parallel. The development build does the same, so that what is tried in Foundry is loaded like what is released. A test loads the files of both builds, as esbuild makes them and as they are written, and compares what runs, in which order, and what it gives.

**The measure for scripting changed** (2026-12-22, WP-027; accepted by the orchestrator). Until then the 30 kB counted every chunk that `scripted-action.mjs` imports, some of which every GM's page has loaded already with `gm-fights.mjs`: code was counted that no card with a script makes anybody load. Now only what comes on top counts. Two parts left that file for the same reason, that they are needed only now and then: cards that wait for a choice, a reroll or a commit (`waiting-cards.mjs`, `waiting-logic.mjs`), and cards that fire by themselves (`aftermath.mjs`, `fired-cards.mjs`, `chain.mjs`). The limit itself was raised from 30 to 35 kB on the same day, by the orchestrator: with choices and turns 0.3 kB were left, only GMs load it, and only once a card has a script.

**Chat cards are drawn by a file on demand** (2026-12-22, WP-038). `chat-cards.mjs`, in the entry, only hangs onto the hooks of the chat; `windows/chat-card.mjs` and its styles come with the first card. Foundry puts a message into the log when it is ready, so nothing jumps. With it the entry got about 5 kB smaller, and what a player can open larger by that much and the new dialogs.

The converter of old scripts stays out of all of these, and is loaded only when a world is converted (WP-053).

## 7. Tooling

- `npm run build` — esbuild bundles JS and CSS into `dist/`, copies static files, compiles packs. `npm run dev` watches.
- `npm run link` — junction from the Foundry data folder to `dist/`.
- `npm run check` — lint, layer boundaries, i18n completeness, unit tests, build. **The definition of "it builds".**
- Plain JavaScript modules with JSDoc types; no TypeScript, no Sass (ADR-0003).

## 8. Testing

| Level | What | How |
| --- | --- | --- |
| Unit | `src/rules/**` — every rule, every edge in rules-spec.md | Vitest, in `tests/rules/`. Required with every rules change. |
| Unit | Script interpreter, data `migrateData` (pure parts) | Vitest |
| Unit | `src/net/logic.mjs`: queue, repeat guard, grouping of updates | Vitest |
| Smoke | System boots; one action of each type resolves; a full round of combat; migration of a legacy world | In a real Foundry v14, driven through the browser by `qa-tester` following `work/smoke-checklist.md` |
| Review | Every work package | `code-reviewer`, against the package's acceptance criteria |

There is no mocked-Foundry test layer on purpose: mocks of an API we are still verifying would encode our guesses.
