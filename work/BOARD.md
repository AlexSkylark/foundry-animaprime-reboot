# Board

Single source of truth for status. Updated by the orchestrator at the end of every session and whenever a package changes state. Details of each package: [ROADMAP.md](ROADMAP.md); briefs and results: [packages/](packages/).

States: `ready` (can start now) · `blocked` (says on what) · `in progress` · `in gate` · `done`

_Last updated: 2026-12-22. Ten teams at work; the state of each package is in the tables. The system has loaded in Foundry 14.371._

## Waiting on the owner

| # | Need | Asked | Answer |
| --- | --- | --- | --- |
| O1 | A Foundry v14 to test in | yes | 2026-12-22: 14.371 desktop build on this machine; paths in WP-001 |
| O2 | Copy of a legacy world | yes | 2026-12-22: copied to `.local/legacy-world/` (gitignored); core 11.315, system 0.2-rc5 |
| O3 | Visual proofs | yes | 2026-12-22: received, a PDF in `.local/provas/` (stays out of git) |
| O4 | Keep id `animaprime`? (ADR-0002) | yes | 2026-12-22: no. New id `animaprime-reboot`; legacy worlds need a converter (WP-053) |
| O5 | Script language (ADR-0005) | yes | 2026-12-22: visual blocks with control flow, GM only |
| O6 | Rule questions Q1–Q28 | yes | 2026-12-22: Q13–Q16, Q18–Q22, Q24, Q28 answered; Q26 and Q27 left as they are. Q1–Q6, Q10–Q12, Q25 and Q29 answered; Q8, Q17 and Q23 confirmed 2026-12-24. Not brought: Q7, Q9 |
| O7 | Icon source / licence | yes | 2026-12-22: the owner supplied 13 icons for the basic actions, made with ChatGPT (`assets/actions/`). The 18 condition icons were thought to be made with GPT too (owner, 2026-12-24), but are drawings of game-icons.net under CC BY 3.0, compared on 2026-12-24; they are credited in `CREDITS.md` |
| O8 | Hosting for releases | yes | 2026-12-22: GitHub, `FoundryVTT-AnimaPrimeReboot`; private; first push 2026-12-22 (`9916ef7`), full history. Since 2026-12-24 public as `foundry-animaprime-reboot`, made by the owner; the private one stays as it was. First release 0.9.0, for the owner to play on The Forge |
| O10 | Conversion questions from WP-003 and WP-053 | in part | 2026-12-22: several sets of basic cards become one present set; pictures on The Forge are not fetched. The others as built, not brought: they concern no case the owner has to settle now |
| O9 | Standing permission to commit | yes | 2026-12-22: yes, each accepted package, and pushing it to the private repository |

## Phase 1 — Ground truth

| WP | Title | Lead | State | Notes |
| --- | --- | --- | --- | --- |
| 001 | Boot and API verification in v14 | quality | done | [WP-001](packages/WP-001-boot-and-api-verification.md) |
| 002 | Owner decisions, round 1 | orchestrator | in progress | O4, O5 and O9 answered; O6 in part; O7 and O8 open |
| 003 | Legacy world survey | engine | done | [WP-003](packages/WP-003-legacy-world-survey.md) |

## Phase 2 — Engine

| WP | Title | Lead | State | Notes |
| --- | --- | --- | --- | --- |
| 010 | Strike and achievement rules | engine | done | [WP-010](packages/WP-010-strike-and-achievement-rules.md) |
| 011 | Turn-order state machine | engine | done | [WP-011](packages/WP-011-turn-order.md) |
| 012 | Data hardening, compendium normalisation | engine | done | [WP-012](packages/WP-012-data-hardening.md) |
| 013 | Query layer | engine | done | [WP-013](packages/WP-013-query-layer.md) |
| 014 | Action pipeline, reroll, commit | engine | done | [WP-014](packages/WP-014-action-pipeline.md); K1–K17 pass in Foundry but K7, which waits for WP-044 |
| 015 | Chat message sub-types | engine | done | [WP-015](packages/WP-015-chat-message-types.md); J1–J5 observed |
| 016 | Combat and Combatant documents | engine | done | [WP-016](packages/WP-016-combat-documents.md); all of the owner's answers built (`887b24a`); C1 and C3–C14 observed; passed in Foundry in the round of 2026-12-24 (C8 with two GMs, C9; C2 by hand and without a goal) |
| 017 | Actor and token lifecycle | engine | done | [WP-017](packages/WP-017-actor-token-lifecycle.md); L1 to L8 passed in Foundry on 2026-12-24, but for one half of L4: that the cards come when a GM joins later was not seen |
| 018 | Script blocks: format, interpreter, converter | engine | done | [WP-018](packages/WP-018-script-blocks.md) |
| 019 | Boosts and condition effects | engine | gate | [WP-019](packages/WP-019-boosts.md); built, N10–N14 observed |
| 019b | A sign for a unit that has a boost armed | interface | gate | approved by the owner from pictures; in the owner's Foundry since 2026-12-24, no smoke round of ours |
| 020 | Apply the owner's turn-order decisions | engine | done | [WP-020](packages/WP-020-owner-turn-order-decisions.md) |
| 021 | Apply the owner's strike decisions | engine | done | [WP-021](packages/WP-021-owner-strike-decisions.md) |
| 022 | Scripts in the action pipeline | engine | done | [WP-022](packages/WP-022-scripts-in-the-pipeline.md); N1 to N9 passed in Foundry on 2026-12-24 |
| 022b | GM-only fields on unlinked tokens | engine | done | [WP-022b](packages/WP-022b-gm-only-fields-on-tokens.md); the ways to a script of one's own were refused again on 2026-12-24 (N6) |
| 022c | First change of an unlinked token | engine | done | [WP-022c](packages/WP-022c-first-change-on-tokens.md); built; passes in Foundry (N18b) |
| 023 | Apply the owner's rule decisions, round 3 | engine | done | [WP-023](packages/WP-023-rule-decisions.md); not run in Foundry |
| 024 | More script blocks, from the effect catalogue | engine | done | [WP-024](packages/WP-024-more-script-blocks.md); not run in Foundry |
| 025 | Tokens, actors and sides | engine | done | [WP-025](packages/WP-025-tokens-actors-and-sides.md); I1–I3 observed |
| 026 | Recovering from a lost connection | engine | done | [WP-026](packages/WP-026-connection-recovery.md); third gate passed; not tried on The Forge |
| 027 | Cards that fire by themselves, last, ask, or change turns | engine | done | [WP-027](packages/WP-027-triggers-durations-choices-turns.md); N26 to N31 passed in Foundry on 2026-12-24 |
| 027b | A player cannot give their token more turns | engine | done | [WP-027b](packages/WP-027b-forged-turns.md); built, with the time of chat cards and the small findings of the reading gate; passed in Foundry; the question about forged turns went with 027d |
| 027c | Burning, bleeding and poisoned have no time | engine | done | [WP-027c](packages/WP-027c-no-time-for-rolls.md); built after Q68; passes in Foundry |
| 027d | No unit has more than one turn in a round | engine | done | [WP-027d](packages/WP-027d-one-turn.md); decided by the owner on 2026-12-24 (Q72); in the owner's Foundry since 2026-12-24; passed in Foundry in the round of 2026-12-24 (by the script of N26 and two rounds by hand) |
| 028 | Recommended cost | engine | done | [WP-028](packages/WP-028-recommended-cost.md); shown by WP-035 and 042; three open points in [the design](../docs/recommended-cost.md) §6 |
| 029 | A cancelled turn is undone | engine | gate | [WP-029](packages/WP-029-undo-a-turn.md); passed the reading gate; small points go with 027b; N19–N25 left |
| 029b | The GM goes back to an earlier turn | engine | done | [WP-029b](packages/WP-029b-rewind.md); merged 2026-12-23 after two reading gates; its button is WP-036l; passes in Foundry (round 7); not run: N43 with two GMs, N46; replaced by WP-029e |
| 029c | A strength the GM changed by hand stays when going back | engine | done | merged 2026-12-23; passes in Foundry (round 7); replaced by WP-029e |
| 029d | A chat message when the GM goes back to a turn | engine | dropped | built, never merged (branch wp/029d-chat-notice): on 2026-12-23 the owner wanted going back much simpler |
| 029e | Turns back and forward: a plain undo and redo within the round, in place of 029b and 029c | engine | done | [WP-029e](packages/WP-029e-undo-redo.md); passed the reading gate, its five findings are fixed; merged 2026-12-23; passes in Foundry (round 8); not run: two GMs (N44) |

## Phase 3 — Interface

| WP | Title | Lead | State | Notes |
| --- | --- | --- | --- | --- |
| 030 | Design system from proofs | interface | done | [WP-030](packages/WP-030-design-system.md); gap proposals pre-approved; not yet seen on a screen |
| 031 | Shared components | interface | done | [WP-031](packages/WP-031-shared-components.md); gate passed, D1–D6 go with WP-032; `game["animaprime-reboot"].gallery()` |
| 032 | Character sheet | interface | done | [WP-032](packages/WP-032-character-sheet.md); gate passed; E1 goes to WP-035, E3 to E5 to WP-033 |
| 033 | Adversity, ally, vehicle sheets | interface | gate | [WP-033](packages/WP-033-034-other-sheets.md); built; section O of the smoke checklist passes, but for what needs a second GM |
| 034 | Goal sheet | interface | gate | [WP-034](packages/WP-033-034-other-sheets.md); built; section O of the smoke checklist passes, but for what needs a second GM |
| 035 | Item sheets | interface | gate | [WP-035](packages/WP-035-item-sheets.md); 20 steps run in Foundry; Escape and a lost click are being fixed with WP-042d |
| 036 | Combat tracker | interface | gate | [WP-036](packages/WP-036-combat-tracker.md); 16 steps pass in Foundry; the retry after a failed load is being fixed with WP-036c |
| 036c | Turns and times on the screens | interface | done | [WP-036c](packages/WP-036c-turns-on-screens.md); built; passes in Foundry |
| 036d | A denser combat tracker | interface | done | [WP-036d](packages/WP-036d-denser-tracker.md); built, pictures sent to the owner; passes in Foundry |
| 036e | Room in the windows of a player | interface | done | [WP-036e](packages/WP-036e-room.md); 81.8 of 85 kB; passes in Foundry |
| 036f | Sheets and tracker after the third Foundry round | interface | done | [WP-036f](packages/WP-036f-round-three.md); built with variant A of the row; passes in Foundry (round 4); the row is redrawn in WP-036h |
| 036g | Tracker: the stage word always there | interface | done | [WP-036g](packages/WP-036g-stage-word.md); passes in Foundry; the tooltip of a cut name for the mouse goes with WP-036h |
| 036h | Tracker row: a mix of both variants | interface | done | [WP-036h](packages/WP-036h-mixed-row.md); approved by the owner on 2026-12-23: rows tinted by side, line and space between them, two lists with a maximum height, no line of who acts; passes in Foundry as far as WP-036j does not replace it |
| 036i | Tracker: no line while a side chooses | interface | done | [WP-036i](packages/WP-036i-no-choosing-line.md); asked by the owner on 2026-12-23; passes in Foundry (round 6) |
| 036j | Tracker: a queue of the turns taken | interface | done | [WP-036j](packages/WP-036j-turn-queue.md); approved by the owner on 2026-12-23, with a lit border for the current turn, white names and the circles of the sheet; passes in Foundry (round 6) but for two findings in the lower line, which go with WP-036k |
| 036k | Tracker: portraits, the queue in grey, a line beside the sidebar | interface | done | wishes of the owner of 2026-12-23; portraits of 40 px with a border in the colour of the side; approved by the owner and merged 2026-12-23; passes in Foundry (round 7) but for the title in the light scheme, which goes with WP-036m |
| 036l | Tracker: the GM's button to go back to a turn, in the queue | interface | done | uses `rewindBlocker` and `rewindTo` of WP-029b; approved by the owner and merged 2026-12-23; passes in Foundry (round 7) but for the focus after "Yes" (WP-036m); not run: touch, two GMs; replaced by WP-036o |
| 036m | Tracker: findings of the seventh Foundry round | interface | done | title in Foundry's light scheme, focus after a question, a token's new picture, words of the question; merged 2026-12-23; passes in Foundry (round 8) but for a late portrait, which goes with WP-036s |
| 036n | Tracker: a calmer cell: threat and stage as one label further left, more air, smaller type | interface | done | [WP-036n](packages/WP-036n-calmer-cell.md); approved by the owner and merged 2026-12-23; passes in Foundry (round 8) |
| 036o | Tracker: two buttons for it, in place of the clocks and the question | interface | done | [WP-036o](packages/WP-036o-undo-buttons.md); on top of WP-036n; approved by the owner and merged 2026-12-23; passes in Foundry (round 8) |
| 036p | Tracker: groups with headings in their own colour, the turn buttons at the bottom | interface | done | in the file of WP-036o; approved by the owner and merged 2026-12-23; passes in Foundry (round 8) |
| 036q | Tracker: no gap between groups, padding in tight buttons, the power scale as a plate on the portrait, for players too (Q46) | interface | done | in the file of WP-036o; approved by the owner and merged 2026-12-23; passes in Foundry (round 8); three low findings go with WP-036s; not run: screen at 125% and 150%, an adversary of a player |
| 036r | Players see an enemy's power scale in the reduced window and the strike dialog; the reduced window with circles for wounds and the defense beside the threat | interface | done | in the file of WP-036o; approved by the owner on 2026-12-23; passes in Foundry (round 9) |
| 036s | Tracker: findings of the eighth Foundry round | interface | done | the spoken line names allies who may not act; "pode agir" cuts long names on a player's page; a late portrait of a unit without a token; in the file of WP-036o; also a video that cannot be read; merged 2026-12-23; passes in Foundry (round 9) |
| 036t | An open dialog of an action follows changes of its targets | interface | done | finding of the ninth Foundry round: wounds, stage, total and scale stay as they were when it opened; only what is read, the roll uses the present numbers; built, passed the reading gate, whose finding is closed; merged 2026-12-23; passes in Foundry (round 10) but for what goes with WP-036u |
| 036u | Dialogs of an action: findings of the tenth Foundry round | interface | done | the focus counter goes while a focus die is chosen; a new token picture comes late; the maneuver dialog opens in the corner (a field named `style`); the focus of the keyboard leaves a style refused for a moment; built, and 1,229 B freed in the windows of a player by the build; merged 2026-12-23; passes in Foundry (round 11) |
| 022d | A target hidden while a card waits for its choice counts as gone (Q58) | engine | done | [WP-022d](packages/WP-022d-hidden-target.md); finding of the tenth Foundry round, decided by the owner on 2026-12-23: cancelled, with the charge back; merged 2026-12-23; passes in Foundry (round 11); a reroll at a target hidden after the roll stays as it is (Q71) |
| 022e | A paid maneuver that needs a target, its only one hidden, says "mark one first", though a paid card takes no new target | engine | done | words only, in dialog and refusal; tests only, not run in Foundry |
| 037 | Roll dialogs | interface | gate | [WP-037](packages/WP-037-038-dialogs-and-chat-cards.md); built and reviewed; seen in use in Foundry on 2026-12-24, section P not run step by step |
| 038 | Chat cards | interface | gate | [WP-038](packages/WP-037-038-dialogs-and-chat-cards.md); built and reviewed; seen in use in Foundry on 2026-12-24, section P not run step by step |
| 038b | Dialogs and chat after the second Foundry round | interface | done | [WP-038b](packages/WP-038b-round-two.md); built; P28–P34 pass in Foundry; the windows of a player have 0.2 kB of styles left |
| 038c | Chat and windows after the fourth Foundry round | interface | done | [WP-038c](packages/WP-038c-round-four.md); passes in Foundry (round 5); two wrong notices go with WP-038d |
| 038d | Notices when a unit is gone | interface | done | [WP-038d](packages/WP-038d-notices.md); passes in Foundry (round 6) |
| 038e | Dice that give threat, lines between maneuver styles, level of traits | interface | gate | wishes of the owner; in the owner's Foundry since 2026-12-24, no smoke round of ours |
| 038f | The trait window takes the level | interface | done | wish of the owner; the dice are still what is stored; in the owner's Foundry since 2026-12-24; passed in Foundry in the round of 2026-12-24 |
| 038g | A card that cannot be used keeps the colour of its type, weaker | interface | done | wish of the owner of 2026-12-24; passed in Foundry in the round of 2026-12-24 |
| 038h | Pictures of the trait and luck rolls | interface | done | supplied by the owner on 2026-12-24; passed in Foundry in the round of 2026-12-24 |
| 039 | Cards on the hotbar, row of basic actions | interface | done | [WP-039](packages/WP-039-hotbar-actions.md); M1–M10 observed in Foundry; not seen: a second player, a cancelled turn of a character |
| 039b | The own actions of the acting unit in a row above the basic ones | interface | done | wish of the owner of 2026-12-24, as in the old system; passed in Foundry in the round of 2026-12-24 |
| 040 | GM tools: a card changed for one use, a roll without a sheet | interface | done | [WP-040](packages/WP-040-gm-tools.md); passed in Foundry in the round of 2026-12-24 (R1, R2 and R4; of R3 only a script that runs at once, none before the roll) |
| 045 | One type for NPCs: adversity and ally are roles that the side gives | engine | done | [WP-045](packages/WP-045-npc.md); passed in Foundry in the round of 2026-12-24 (S3 to S7; S1 and S2 but for the notice and the step with F5 alone) |
| 042j | The text of the automation by default, own words on request | interface | done | [WP-042j](packages/WP-042j-own-text.md); passed in Foundry in the round of 2026-12-24 (Q33, a player's own words too) |
| 042k | The recommended cost by default, another one when the GM types it | interface | done | [WP-042k](packages/WP-042k-own-cost.md); passed in Foundry in the round of 2026-12-24 (Q34) |
| 040b | Names to choose from while a trait is named | interface | done | the owner's list and the names in the world; same brief; passed in Foundry in the round of 2026-12-24 (R5 and R6; not popped out) |
| 040c | A base colour for each user | interface | done | same brief; passed in Foundry in the round of 2026-12-24 (R7; not popped out, not reloaded) |
| 040d | − and + beside typed numbers, one size for the window of a card, counters in line | interface | done | wishes of the owner of 2026-12-24; clicks and keys tried in Chrome with the script editor alone; passed in Foundry in the round of 2026-12-24 (counters and level; R9 not at 125%) |
| 040e | Numbers in the dialogs of the GM in the frame of a counter | interface | done | wish of the owner of 2026-12-24; passed in Foundry in the round of 2026-12-24 |
| 040f | Damage, range, side of the targets, gain and reach in the change for one use | interface | done | wish of the owner of 2026-12-24; passed in Foundry in the round of 2026-12-24 (R1, its player sees it) |
| 042g | Text of a card: blocks that change the same pool in one box, joined with ", then" and "and" | interface | gate | wish of the owner of 2026-12-24; not run in Foundry |
| 041 | Settings and localization completion | interface | done | colour setting (040f); no text outside of `lang/` found; Portuguese approved by the owner, 2026-12-24 |
| 042 | Visual script editor | interface | gate | built, doubts of the reading gate fixed; section Q of the smoke checklist left |
| 042d | Turns and warnings in the script editor | interface | done | [WP-042d](packages/WP-042d-turns-and-warnings.md); built; the editor has 340 B left; passes in Foundry |
| 042e | Editor: arrows beside numbers, words for places | interface | done | [WP-042e](packages/WP-042e-round-two.md); built; Q27–Q31 pass in Foundry; the editor has 74 B of styles left |
| 042b | One list of effects for cards that roll nothing | interface | gate | approved by the owner; in the owner's Foundry since 2026-12-24, no smoke round of ours |
| 042f | The text of a card, made from its automation | interface | gate | [WP-042f](packages/WP-042f-card-text.md); approved by the owner, who says it seems to work |
| 042g | A block that transfers a pool | engine | gate | approved by the owner; in the owner's Foundry since 2026-12-24, no smoke round of ours |
| 042h | Cards define whose side their target is on | engine | gate | approved by the owner, others are refused; in the owner's Foundry since 2026-12-24, no smoke round of ours |
| 042i | The recommended cost in the tab of the automation | interface | gate | wish of the owner of 2026-12-24; not run in Foundry |
| 043 | Multi-language support | interface | done | conditions in the reader's own language, `check:i18n` for plurals and placeholders, [guide](../docs/translating.md), a third language tried in the check. Texts 40% longer hold in sheets, cards, editor and dialog (seen in Foundry). A third language was not loaded in Foundry |

## Phase 4 — Release

| WP | Title | Lead | State | Notes |
| --- | --- | --- | --- | --- |
| 050 | Smoke suite and playtest script | quality | done | smoke rounds of 2026-12-24; [script for the owner's session](playtest.pt-BR.md). Of the checklist, the steps without a mark have not been run one by one |
| 051 | Budget and API-hygiene audit | quality | done | 2026-12-24, release build: everyone 58.6 / 40.0 kB, GM's queries 26.3, scripting 32.9, windows of a player 87.2 / 33.0, back office 75.7 / 15.8, cost 27.1: all within the limits. No deprecation warning in browser or server, no address outside of the system, no `eval`, two uses of HTML that are escaped, no known weakness in the packages. Rights of the queries read once more and tried as a player (N6, L7) |
| 052 | CI and release pipeline | quality | in progress | a rehearsal of the release ran on GitHub without publishing; [how to release](../docs/releasing.md); a tag and the public repository are the owner's |
| 053 | World converter | engine | in gate | [WP-053](packages/WP-053-world-converter.md); packaged for GMs, runs on Foundry's own program; left: the owner's world through the package |
| 054 | User documentation | interface | done | README and guide in both languages, changelog, credits, guide for the converter |

## Gates

| Gate | Condition (orchestration.md §6) | State |
| --- | --- | --- |
| G1 | Loads clean in 14.371; open API questions settled; ADR-0002 decided | closed 2026-12-22; V8 (hot reload) and V12 (legacy world, WP-053) stay open, nothing planned depends on them |
| G2 | Every action type and a full round playable; rules fully tested | open |
| G3 | Every surface replaced and approved; both languages; budgets | open |
| G4 | Installable release; legacy world upgrades; owner played a session | open |

## Follow-ups and findings

_Add here anything a gate or a lead reports that is not yet a package._

- `npm install` prints a warning that install scripts of `esbuild` and `classic-level` were not run (npm 11 default). Both work from prebuilt binaries; no action taken.
- One `npm run build` at a time: two builds share `dist/.packs-build` (WP-001).
- Hot reload is off in the owner's Foundry; turning it on closes V8 and smoke step A13. Optional.
- Local builds have no manifest URL, so the server logs `Failed to parse URL from undefined` when a GM joins: WP-052.
- Owner to know: hidden enemy numbers can be kept out of the page, not out of the browser console (ADR-0008).
- Markdown, JSON and Handlebars files are not covered by Prettier (`format` only targets `.mjs` and `.css`).
- `.github/workflows/*.yml` are drafts that have never run (no remote exists yet) — WP-052.
- `npm run test` failed or passed depending on how the shell spelled the drive letter; fixed by `tools/test.mjs`. Calling `npx vitest` directly from `e:\` still fails.
- The private values in the compendium sources of the first nine commits were taken out of the history on 2026-12-24, as the owner asked. Every commit id changed; those cited in this repository were corrected. GitHub may still serve the old commits to who knows their ids: before the repository becomes public, make it anew from this history or have GitHub clear them.
- Turn order: three small behaviours lack a test (F4 of the WP-020 gate). Add them when WP-016 opens the test file.
