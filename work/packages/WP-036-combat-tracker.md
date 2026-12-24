# WP-036 · Combat tracker

|                 |                                                       |
| --------------- | ----------------------------------------------------- |
| **Lead**        | lead-interface                                        |
| **State**       | ready to look                                         |
| **Base commit** | the first commit of the branch                        |
| **Branch**      | `wp/036-combat-tracker`, in a working copy of its own |
| **Depends on**  | WP-016, 025, 031, 032 (built) · **Blocks** 041        |

## Goal

The list everybody watches during a fight shows two teams and who may go, and starts, ends and cancels turns.

## Read first

- `work/ROADMAP.md` WP-036 with the owner's words · `docs/visual-identity.md` G23, G24, G38 · rules-spec §8 and Q18 to Q24, Q47 to Q51 · ADR-0008 · architecture §3 · `src/net/README.md`, "Moving a fight" · Result of WP-016 · WP-025 (F5, F6), WP-011 (F5 of its gate) · `src/documents/combat.mjs`, `units.mjs`, `src/apps/turn-controls.mjs` · legacy-analysis on the tracker
- Foundry's own `client/applications/sidebar/tabs/combat-tracker.mjs` and its templates, in the installed 14.371

## Scope

**In:**

- Our tracker in the sidebar and popped out, in place of `turn-controls.mjs`: who acts now, the two teams by name and sign and not by colour alone, allies last "after the players", goals in a list of their own with their countdown.
- A row is one unit, not one combatant, called as its token is (`nameOf`). States in words: may go, has acted, knocked out, hidden (GM), acts from the next round on (Q51), takes no part (a player changed whom its token stands for).
- Take, end and cancel a turn, next round, begin and end the fight, each for whom the rules allow, through the queries that exist.
- Friendly units with their numbers, hostile ones for players only in words (G24). Hidden units are not in a player's page at all, not even as a count.
- What Foundry's tracker offers besides stays: choosing among fights, pan and select on a click, hover, the menu of a row, but nothing about initiative, neither value nor roll nor reset, in the tracker, its menus, or the fight's settings.
- WP-039 follows Foundry's hook `renderCombatTracker` to know which fight is looked at: it must go on firing.

**Out:** rules of the turn order, `src/net/fight.mjs`, `turn-gate.mjs`, `turn-watch.mjs`, `src/documents` (WP-016 is changing them now for Q51: ask `turnUnits` and `fightsOf`, and say in the Result what you miss there).

**Files:** new tracker files in `src/apps`, `templates/combat`, `styles`, own tests and own keys in `lang/`, the lines that register them in `src/animaprime.mjs` and `tools/build.mjs`; `turn-controls.mjs` goes.

## Acceptance

- [x] `npm run check` passes in your copy
- [x] A test as a player: no hidden unit, no hostile number, no power scale of an enemy, in the context or the page
- [x] A change of one unit draws its row, not the tracker; a change that is not shown draws nothing
- [x] Two fights at once, a unit with two tokens, no fight, a fight not begun, 30 units
- [ ] Keyboard and spoken names; the narrow sidebar with long Portuguese names
- [x] Budgets: at most 5 kB more in what every client loads (WP-022 makes room; say what you measure) and 1.5 kB in `animaprime.css`; the rest on demand
- [ ] Steps for Foundry with the expected result; then screenshots in Portuguese in `.local/wp-036/`

## Decisions and context

- No initiative at all, no curtain, no timers.
- You work in a copy of the project of your own (`.local/wt/036`, branch `wp/036-combat-tracker`): run the whole `npm run check` and builds there. The orchestrator commits and merges.
- Foundry and the browser are shared, and the owner uses the test world too. Build and test without them, write the steps for Foundry into the Result, and say when you are ready to look.
- Until WP-022 is merged, `src/apps/play.mjs`, the options dialog, the chat cards, `src/net`, `src/data`, `src/scripting` and `src/gm.mjs` are changing: do not edit them. What you need there goes into the Result.
- New windows are files of their own (ADR-0009). Measures, colours and proposals follow `docs/visual-identity.md`; the mockups in `.local/maquetes/project/` of the main folder (read only, `e:\Projetos\animaprime-reboot`) show them, and the owner had no objections. Their character art is not for the repository.

## Plan

Written before building. I build it myself; the pieces depend on each other.

1. **A window of its own** (ADR-0009): `src/apps/tracker.mjs` in the entry stands in for the tracker as `CONFIG.ui.combat` and draws nothing. At its first drawing it loads `windows/combat-tracker.mjs` with its styles and puts the real tracker in its place. Outcome: the entry gets smaller, `animaprime.css` stays as it is.
2. **What is shown, as plain data:** `src/apps/tracker-parts.mjs`, no Foundry and no DOM. Outcome: tests that a player's content holds no hidden unit, no number and no scale of an enemy.
3. **The tracker:** `src/apps/combat-tracker.mjs`, a subclass of Foundry's with its part names (`header`, `tracker`, `footer`) plus `now` and the bands of the teams. The rows are drawn one by one: a changed row is replaced, the others are not touched. One function, `standingsIn`, asks where a unit stands in the round (Q51).
4. **Templates** in `templates/combat`, **styles** in `styles/windows/combat-tracker.css`, texts in both languages.
5. **No initiative:** own header without the group rolls, two entries of the row's menu and one of the fight's menu left out, the field taken out of Foundry's window for one combatant.
6. `turn-controls.mjs` goes. Tests, sizes, steps for Foundry.

## Result

Built and tested without Foundry. **Nothing has been seen in Foundry or a browser yet**: the look, the keyboard and the popped-out tab are unverified until the steps below are done. Ready to look.

**What exists**

| File | What |
| --- | --- |
| `src/apps/tracker.mjs` | In the entry. Stands in for Foundry's tracker, is never drawn, loads the real one and gives it its place |
| `src/apps/combat-tracker.mjs` | The tracker: a subclass of Foundry's. Reads the fight, draws row by row, asks through the existing queries |
| `src/apps/tracker-parts.mjs` | What each part and row shows, as plain data. No Foundry, no DOM |
| `templates/combat/`, `styles/windows/combat-tracker.css` | Six templates and the styles, loaded with the tracker |
| `ANIMAPRIME.Tracker` in both languages | Its texts |
| `tests/apps/tracker-parts.test.mjs`, `combat-tracker.test.mjs` | 35 tests |

`turn-controls.mjs` is gone. No file outside the list was changed.

**How it works**

- `standingsIn(fight)` is the one place that asks the record where a unit stands. It reads `turn.joined` (Q51) if it is there; this branch does not have it yet, `main` does.
- A row stands for all combatants of its unit: hiding, marking and removing act on all of them.
- What a player may not know is left out before the parts are described. When an unseen unit acts, when only unseen units may go, and when nobody can act, a player reads the same "Waiting for the Gamemaster".
- Rows are kept by key. A changed row is replaced, the others are not touched, and only what changes its place is moved.
- Foundry's hooks fire by class name, so `renderCombatTracker` should go on firing for WP-039. To be seen.

**Checks**

| Check | Result |
| --- | --- |
| `npm run check` in this copy | pass, 2292 tests |
| `npm run check` on a scratch copy of `main` (04d3f48) with this package joined | pass, 2523 tests |
| As a player | No hidden unit or goal, neither name nor id, in anything given to templates; no number and no scale of an enemy, in both languages, for all wounds from 0 to 4 and threat from 0 to 12 |
| Drawing | With 30 units, a renamed one draws one row; a change that is not shown draws nothing |
| Cases | Two fights, a unit with two tokens, no fight, a fight not begun, joined late, takes no part, changing sides |
| Initiative | None in the two menus, the templates and the two settings windows. The names of the entries and fields in the tests are copied from Foundry's source |

The tests use a small fake of Foundry's tracker and page. They do not show that Foundry's real classes behave the same.

**Sizes** (production, bytes)

|                         | Here, before | Here, after | `main`, before | `main` with this joined |
| ----------------------- | ------------ | ----------- | -------------- | ----------------------- |
| Everyone, js            | 59,531       | 59,429      | 53,142         | 52,764                  |
| `animaprime.css`        | 37,985       | 37,985      | 37,988         | 37,988                  |
| A player's windows, js  | 25,246       | 36,219      | 35,506         | 46,509                  |
| A player's windows, css | 11,589       | 15,902      | 11,589         | 15,902                  |

**Steps for Foundry** (Portuguese; GM and a player at once; pictures into `.local/wp-036/`)

| # | Do | Expected |
| --- | --- | --- |
| 1 | Open the world without a fight, open the tab | "no fight" in our style, no error in the console |
| 2 | Create a fight with two characters, an ally, two enemies, a goal of each side; one enemy hidden, one with two tokens | Two bands by name and sign, the ally under "after the players", goals below. One row for the two tokens. The hidden enemy only on the GM's page |
| 3 | Look into the player's page (elements, not only the picture) | No name or id of the hidden enemy; enemies in words; no scale |
| 4 | Begin the fight; the player takes, cancels, takes and ends a turn | Button only at own units that may go; the top names who acts; GM and player agree |
| 5 | The hidden enemy's token is made visible, then hidden again | Its row comes and goes for the player |
| 6 | The GM takes a turn with an enemy whose token is hidden | GM: "invisível no mapa". Player: waiting for the GM |
| 7 | Add a unit to the running fight | "acts from the next round on", no button until the next round (needs `main`) |
| 8 | The last unit that can act ends its turn. In another round, hide it or let it fall while its side is choosing (Q27) | The next round begins by itself. In the other case nobody can act: the GM has next round and resume, a player waits for the GM |
| 9 | Wounds, threat, condition, name and side change | Only that row changes (watch the elements) |
| 10 | Click, double click, hover on row and token, right click | Pan and select, sheet, both light up, menu without initiative |
| 11 | Settings of the fight and of a combatant | Nothing about initiative |
| 12 | Tab, Enter and Space through all buttons; take and end a turn that way | Ring visible, the focus is not lost, the map and the pause do not react |
| 13 | Narrowest sidebar, long names, 30 units | Nothing runs over, bands stay in sight, scrolling stays where it was |
| 14 | Pop out; change fights with two of them | Both trackers agree, styles are there |
| 15 | Start with the file missing, then slow | A message, and the tab loads it at the next click |
| 16 | `Hooks.on("renderCombatTracker", …)` in the console, and the row of WP-039 | Fires; the row follows the fight looked at |

**Readings, for the owner**

1. The teams are called "Time azul" and "Time vermelho".
2. Nobody moves in the list by acting: the order is that of joining, allies last.
3. Who owns an enemy unit also reads it in words. Its sheet has the numbers.
4. Players see the progress of enemy goals in percent, and their countdown.
5. The resource Foundry can show in its tracker, and "skip defeated", are gone from its settings: neither means anything here.
6. A round cannot be taken back. The GM can resume the turn that ended last.
7. Only the GM chooses among fights, with numbered buttons.

**Known limit:** a combatant whose actor was deleted from the sidebar has no row. Removing its token removes it.

**For the merge**

- `src/animaprime.mjs`: keep `request` from `./apps/request.mjs` and replace the import of `turn-controls.mjs` by `import { connectTracker } from "./apps/tracker.mjs";`.
- `tools/build.mjs`: add `"combat-tracker"` to `code` and `styles` of `main`'s `play`, where `playing` has replaced `options-dialog` in `code`.
- Everything else joins by itself. Afterwards `turn.joined?.` can lose its question mark, and the sizes in `docs/architecture.md` §6 need the new numbers.

**After the first look (036b)**

- Ending a fight could leave "Combat id […] does not exist". The pools that go back are written together with the deletion and draw the tracker. Foundry's `Combat#_onDelete` then asks it to look at another fight and goes on with `viewed` at once, but a request waits while a drawing is in progress. The tracker now looks at the other fight when it is asked to, and only the drawing waits; the stand-in does the same. Foundry still chooses the fight.
- The countdown of a goal no longer goes to the console.
- Both have tests that failed before. Not seen in Foundry again yet.

**For the next packages**

- `goalsInFight` returns the first token of a goal only, so the tracker looks for the others itself (`goalsOf`). A list of all tokens would be better in `units.mjs`.
- WP-041: `unitRow` and `goalRow` are plain data and can serve the HUD.
