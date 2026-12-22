# WP-036 · Combat tracker

|                 |                                                       |
| --------------- | ----------------------------------------------------- |
| **Lead**        | lead-interface                                        |
| **State**       | in progress                                           |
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

- [ ] `npm run check` passes in your copy
- [ ] A test as a player: no hidden unit, no hostile number, no power scale of an enemy, in the context or the page
- [ ] A change of one unit draws its row, not the tracker; a change that is not shown draws nothing
- [ ] Two fights at once, a unit with two tokens, no fight, a fight not begun, 30 units
- [ ] Keyboard and spoken names; the narrow sidebar with long Portuguese names
- [ ] Budgets: at most 5 kB more in what every client loads (WP-022 makes room; say what you measure) and 1.5 kB in `animaprime.css`; the rest on demand
- [ ] Steps for Foundry with the expected result; then screenshots in Portuguese in `.local/wp-036/`

## Decisions and context

- No initiative at all, no curtain, no timers.
- You work in a copy of the project of your own (`.local/wt/036`, branch `wp/036-combat-tracker`): run the whole `npm run check` and builds there. The orchestrator commits and merges.
- Foundry and the browser are shared, and the owner uses the test world too. Build and test without them, write the steps for Foundry into the Result, and say when you are ready to look.
- Until WP-022 is merged, `src/apps/play.mjs`, the options dialog, the chat cards, `src/net`, `src/data`, `src/scripting` and `src/gm.mjs` are changing: do not edit them. What you need there goes into the Result.
- New windows are files of their own (ADR-0009). Measures, colours and proposals follow `docs/visual-identity.md`; the mockups in `.local/maquetes/project/` of the main folder (read only, `e:\Projetos\animaprime-reboot`) show them, and the owner had no objections. Their character art is not for the repository.
