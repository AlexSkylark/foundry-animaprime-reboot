# WP-033, WP-034 · Sheets of adversity, ally, vehicle and goal

|                 |                                                     |
| --------------- | --------------------------------------------------- |
| **Lead**        | lead-interface                                      |
| **State**       | built, not yet seen in Foundry                      |
| **Base commit** | the first commit of the branch                      |
| **Branch**      | `wp/033-other-sheets`, in a working copy of its own |
| **Depends on**  | WP-025, 031, 032 (done) · **Blocks** 041, 053       |

## Goal

Every kind of actor has its real sheet, and a player who opens somebody else's learns no more than the rules allow.

## Read first

- `work/ROADMAP.md` WP-033, WP-034 · `docs/visual-identity.md` G11 to G20, G24 to G27, G38 to G44 · rules-spec §4 to §6 (goals) and §8 (what players see), Q5 · Result and Gate of WP-032 · WP-025 ("For the next packages") · WP-023 (goal fields) · WP-017 (`restoreBasics`)
- Mockups `AdversidadeJogador`, `ObjetivoMestre`, `ObjetivoJogador`, `ObjetivoConcluido`; the board _Fichas_ in `.local/maquetes/sheets.mjs`

## Scope

**In:**

- WP-033 first: adversity, ally and vehicle for whoever plays them (G25), built on `UnitSheet` and its `parts`. The GM sees and rolls an adversity's traits and skills; the owner decided so.
- The reduced window for everybody else (G26), with a context of its own that never holds a number the reader may not know, for hostile units in words (G24). It replaces the character sheet's refusal for such readers as well. The side is the token's (`sideOnSheet`); when tokens disagree, the numbers stay secret.
- Changing the side, by the query of WP-025. "Restore basic actions" where there are any.
- WP-034: the goal sheet (G27): progress, defense or difficulty as the rules name it, one-time or repeatable, completed, reopen, countdown. A player sees a hostile goal's percentage only, never the numbers in the page.
- From the gate of WP-032: E3 (long words), E4 (a template that cannot be loaded), E5 (tests for the guards); E2 only as a sentence in the documents that claim more. E6 is accepted.

**Out:** item sheets (WP-035, which settles E1), the tracker (WP-036), migration (WP-053).

**Files:** `src/apps/unit-sheet.mjs`, `unit-parts.mjs`, `windows.mjs`, new sheet files in `src/apps`, `templates/sheets`, `styles/windows`, own tests and own keys in `lang/`, and the lines that register them in `src/animaprime.mjs` and `tools/build.mjs`. Shared components only when they lack something, with the gallery updated.

## Acceptance

- [x] `npm run check` passes in your copy
- [x] For each type, a test as a player who looks at a hostile, a friendly and an undecided unit: no secret number in the context or the page, tooltips and spoken names included
- [x] Locked and open, GM, owner, observer and "limited", linked and unlinked tokens: what is offered is what is accepted
- [x] One change draws only its part
- [ ] Keyboard, long Portuguese words, the smallest and a large size
- [x] Budgets: at most 12 kB more code and 6 kB more styles for a player's windows; next to nothing in the entry
- [ ] Steps for Foundry with the expected result; then screenshots in Portuguese in `.local/wp-033/`

## Decisions and context

- You work in a copy of the project of your own (`.local/wt/033`, branch `wp/033-other-sheets`): run the whole `npm run check` and builds there. The orchestrator commits and merges.
- Foundry and the browser are shared, and the owner uses the test world too. Build and test without them, write the steps for Foundry into the Result, and say when you are ready to look.
- Until WP-022 is merged, `src/apps/play.mjs`, the options dialog, the chat cards, `src/net`, `src/data`, `src/scripting` and `src/gm.mjs` are changing: do not edit them. What you need there goes into the Result.
- New windows are files of their own (ADR-0009). Measures, colours and proposals follow `docs/visual-identity.md`; the mockups in `.local/maquetes/project/` of the main folder (read only, `e:\Projetos\animaprime-reboot`) show them, and the owner had no objections. Their character art is not for the repository.

---

## Plan

Written before building, 2026-12-22. Done by the lead: the pieces share one base and one question (who may read what), so a brief would be as long as the code.

| # | Piece | Files | Outcome that can be checked |
| --- | --- | --- | --- |
| 1 | Who gets which window, asked in one place | `src/apps/actor-view.mjs` | a table of reader, type, side and rights, tested |
| 2 | What all windows of an actor share, taken out of `UnitSheet`: drawing after changes of tokens, the queue of − and +, name, portrait, side, and handing over to the other window when the reader's rights or the side change while it is open | `src/apps/actor-window.mjs` | the tests of the character sheet still pass |
| 3 | Adversity, ally, vehicle | one small file each, `unit-parts.mjs`, three layouts | what each has and lacks (G25) |
| 4 | The reduced window | `brief-sheet.mjs`, `brief-parts.mjs`, `styles/windows/small-sheet.css` | no secret number in what its templates get |
| 5 | The goal | `goal-sheet.mjs`, `goal-parts.mjs`, the same styles | the same, and the GM's controls |
| 6 | One of two, to choose from (side; later the difficulties of a trait check) | component `choice`, with the gallery | shared by 3 and 5 |
| 7 | E3, E4, E5, E2 | styles, `windows.mjs`, tests, one sentence in `docs/foundry-migration.md` | a test for each guard |
| 8 | See it in Foundry when it is free | — | screenshots in `.local/wp-033/` |

**Decisions of the lead**

- **Full window:** the GM; for characters whoever may observe (as WP-032 built it); for adversity, ally and vehicle their owner. **Never a player while the side is hostile or its tokens disagree**, the owner included (rules-spec §4, WP-025). Everybody else with at least "limited" gets the reduced one.
- The full window looks at this itself before each drawing and hands over, so the entry learns nothing new.
- The goal has one window for all. What a reader may not know is not in its context.

## Result

2026-12-22, lead-interface. **Built and tested without Foundry. Nothing of it has been seen in Foundry or in a browser yet**: keyboard, sizes, long words and the look are open, and so are the two boxes above that are not ticked.

### What exists

- **Full sheets of adversity, ally and vehicle** (`adversity-sheet.mjs`, `ally-sheet.mjs`, `vehicle-sheet.mjs`), on `UnitSheet`. The GM sees and rolls an adversity's traits. Kind and side stand in the header; the GM changes the side there by the query `changeSide`, and is told when a token did not follow. The vehicle has charge with its maximum, rerolls, only the luck roll, and refuses a trait with a text.
- **The reduced window** (`brief-sheet.mjs`, `brief-parts.mjs`), for characters too. Its title is the name of the token.
- **The window of a goal** (`goal-sheet.mjs`, `goal-parts.mjs`): progress, difficulty, rounds left, more than once, completions, side, completed, reopen. "Mark as completed" uses `goalAfterAchievement`.
- **One place that knows who may see what**: `actor-view.mjs` (`viewOf`, `mayReadNumbers`, `nameForReader`). `actor-window.mjs` holds what all these windows share. An open window hands over to the other one when side or rights change, and closes when the reader may see nothing any more; Foundry would leave the old numbers.
- **Component `choice`**, with a sample in the gallery.
- **From the gate of WP-032**: E3 (the three texts break inside a word), E4 (`openWindow` waits for `prepare` of a module, which fetches its templates, and shows the same message), E5 (every guard named there has a test), E2 (a sentence in `docs/foundry-migration.md` and at the test).

### Checked

- `npm run check` passes in this copy: 55 files, 2396 tests.
- 128 tests of the windows (`tests/apps/actor-windows.test.mjs`): who gets which window by right, side and token; no secret number in context and title for hostile and undecided units, in both languages, for "limited", observer and owner; every action called as GM, owner, observer and "limited", locked and open, linked and unlinked; one change, one part.
- 37 guards taken out one at a time: each made a test fail.
- All templates filled once with Foundry's own Handlebars, outside Foundry, by a script that is not kept: 112 pages, tags balanced, no "undefined", no secret number in the page.

| Production build, bytes     | Before | Now              | Limit   |
| --------------------------- | ------ | ---------------- | ------- |
| Everyone, code              | 59,531 | 59,627           | 60,000  |
| Everyone, styles            | 37,985 | 38,541           | 40,000  |
| Windows of a player, code   | 25,246 | 35,975 (+10,729) | +12,000 |
| Windows of a player, styles | 11,589 | 17,558 (+5,969)  | +6,000  |

The styles have 31 bytes left of what this package was given: corrections after the first look may go over it.

### To do in Foundry

`work/smoke-checklist.md`, section O (O1 to O11), and E1 to E10 for the new sheets. Then screenshots in Portuguese in `.local/wp-033/`.

### Read in the plainest way, for the owner

1. **A player who owns a hostile unit, or one whose tokens are on different sides, gets the reduced window** and cannot play it from there. Rules-spec §4 hides the numbers from the owner too.
2. The category of an adversity (common, boss…, G25) is not shown: no field stores it.
3. A hostile goal that can be repeated says so to players, without the count. The rounds left are shown to them, as in the old system.
4. A vehicle has no generic roll, as in the old system, and no traits.
5. Players see the power scale of a friendly unit in the reduced window, as in the old system.
6. G45 to G49 in `docs/visual-identity.md` are ours.

### Files outside the list

`styles/tokens.css` (one token), `styles/components/controls.css`, `components.mjs`, the gallery, `docs/visual-identity.md`, `docs/architecture.md` (sizes), `docs/foundry-migration.md`, `work/smoke-checklist.md`, `tests/data/packs.test.mjs` (a comment).

### For the next packages

- **Merge with WP-022:** `actor-window.mjs`, `unit-sheet.mjs` and the mock in `tests/apps/actor-windows.test.mjs` take `request` from `play.mjs`; it moves to `request.mjs`. `WINDOWS` in `tools/build.mjs` and the sums in `docs/architecture.md` §6 will conflict. The entry has 373 bytes left here: measure again after the merge.
- **lead-engine:** a field `category` on `AdversityModel` ("", common, sub-boss, boss, major boss; the GM's), if the owner wants G25 as written. `GoalModel.looming` is read by nothing; only `loomingTurns` counts.
- **WP-035:** `PlaceholderActorSheet` is no longer used and goes with `placeholder-sheet.mjs`. A module of a window may export `prepare`.
- **WP-036, 038:** ask `mayReadNumbers(actor)` instead of the side. **WP-037:** `choice` for the difficulties; the dialog has no `prepare` yet, so a missing template of it still says nothing.
- Tests of windows find fakes of actors and Foundry's sheet in `tests/apps/sheet-fakes.mjs`.
