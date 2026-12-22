# WP-033, WP-034 · Sheets of adversity, ally, vehicle and goal

|                 |                                                     |
| --------------- | --------------------------------------------------- |
| **Lead**        | lead-interface                                      |
| **State**       | in progress                                         |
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

- [ ] `npm run check` passes in your copy
- [ ] For each type, a test as a player who looks at a hostile, a friendly and an undecided unit: no secret number in the context or the page, tooltips and spoken names included
- [ ] Locked and open, GM, owner, observer and "limited", linked and unlinked tokens: what is offered is what is accepted
- [ ] One change draws only its part
- [ ] Keyboard, long Portuguese words, the smallest and a large size
- [ ] Budgets: at most 12 kB more code and 6 kB more styles for a player's windows; next to nothing in the entry
- [ ] Steps for Foundry with the expected result; then screenshots in Portuguese in `.local/wp-033/`

## Decisions and context

- You work in a copy of the project of your own (`.local/wt/033`, branch `wp/033-other-sheets`): run the whole `npm run check` and builds there. The orchestrator commits and merges.
- Foundry and the browser are shared, and the owner uses the test world too. Build and test without them, write the steps for Foundry into the Result, and say when you are ready to look.
- Until WP-022 is merged, `src/apps/play.mjs`, the options dialog, the chat cards, `src/net`, `src/data`, `src/scripting` and `src/gm.mjs` are changing: do not edit them. What you need there goes into the Result.
- New windows are files of their own (ADR-0009). Measures, colours and proposals follow `docs/visual-identity.md`; the mockups in `.local/maquetes/project/` of the main folder (read only, `e:\Projetos\animaprime-reboot`) show them, and the owner had no objections. Their character art is not for the repository.
