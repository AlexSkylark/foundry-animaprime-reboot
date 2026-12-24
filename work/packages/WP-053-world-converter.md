# WP-053 · Converting a world of the old system

|                 |                                                                           |
| --------------- | ------------------------------------------------------------------------- |
| **Lead**        | lead-engine for the converter; the rehearsal in Foundry is lead-quality's |
| **State**       | built, for review; the rehearsal in Foundry is open                       |
| **Base commit** | the first commit of the branch                                            |
| **Branch**      | `wp/053-world-converter`, in a working copy of its own                    |
| **Depends on**  | WP-003, 012, 017, 018 (done), WP-022 (being finished) · **Blocks** 054    |

## Goal

A GM takes a copy of a world of the old system and gets one that opens in the new system with every actor and card, and a list of whatever could not be taken over.

## Read first

- `work/ROADMAP.md` WP-053 · ADR-0002, ADR-0005 · Result of WP-003 (§6, §7 and its questions) · O10 in `work/BOARD.md` · rules-spec §3 and the decisions in §10 · `src/data/*` with its migrations · `src/scripting/convert.mjs` · notes for WP-053 in the results of WP-012, 017, 018, 023, 024, 025, 028

## Scope

**In, now:**

- Settle the method with a small experiment on made-up data, and write it down as an ADR draft: what runs where, how a GM starts it, and why it can never write to the original.
- The converter: it reads a copy, writes a new world folder, rebinds the system id, rewrites the references WP-003 lists, converts old scripts, marks old copies of the basic maneuver, and applies the owner's decisions on each field. It can be run twice.
- A report in words, English and Portuguese: what was changed, what could not be read, and what the GM should look at, with the name of the document.
- Tests on fixtures you make up, among them every case the roadmap names.
- The open points of O10 with a recommendation for each, for the owner.

**Out, for later:** the rehearsal in Foundry and the guide for GMs.

**Files:** a new folder in `tools/` with its tests, `docs/adr/`, own keys where the report needs them. Not `src/`: a migration missing there goes into the Result.

## Acceptance

- [x] `npm run check` passes in your copy; no new runtime dependency
- [x] The source is opened for reading only, and the tool refuses to write into it or into a folder that already has something in it
- [x] Every converted document of the fixtures is valid for the present models
- [x] What is not carried over is in the report, never dropped in silence
- [x] A dry run on `.local/legacy-world/` gives only counts and kinds of problems in what you write down

## Decisions and context

- `.local/legacy-world/` in the main folder (`e:\Projetos\animaprime-reboot`) is a copy of the owner's world. Read it only; what you write goes into your scratchpad subfolder. Do not read its `users`, `settings` and `journal` databases: when the tool is run on it, leave those three out. No name or text from it goes into the repository, the report to the orchestrator or any fixture. The original outside the project is not to be touched.
- Old worlds stay in the old Foundry until converted; both systems can be installed side by side.
- You work in a copy of the project of your own (`.local/wt/053`). The orchestrator commits and merges. No Foundry, browser or changes to Foundry's data folder.

## Plan

Asked for before building; written down only at the end, so it is what was done, in its order. Done without workers: the parts lean on each other, and most of the effort was finding out how Foundry stores and updates a world.

1. **Experiment** on made-up databases: what opening a database does to its folder; what Foundry 14 makes of an old world with only the id changed, through its own server classes in Node. Then ADR-0010.
2. **Files:** the checks before anything is written, the copy, reading and writing databases.
3. **Documents:** one converter for each kind, reading the fields from `src/data`; addresses; notes for the GM.
4. **Sets of basic cards**, reports in two languages, the command.
5. **Tests** on a made-up world; a dry run on a scratch copy of the owner's world; its result through Foundry's server classes and the strict models; each safeguard broken on purpose.

## Result

**Method** ([ADR-0010](../../docs/adr/0010-converting-old-worlds.md), proposed): a program in Node copies the folder of the old world, changes the copy before any Foundry 14 has opened it, and writes a report beside it. With only the id changed the made-up world opens too, but two boosts are refused, no script works, no basic maneuver has styles, and unreadable values are replaced without a word.

### What exists

- `tools/convert-world/`: `node tools/convert-world/index.mjs <old world> <empty folder> [--id <id>] [--keep-basic-sets]`. It changes nothing in `src/` or `lang/`, but reads both, and `packs-src/` and the list of `assets/`; a package for GMs needs all four.
- `tests/convert-world/`: 147 tests on a made-up world.
- The report as a page in English and Portuguese, in three parts: have a look at these, not taken over, changed.

What it does to each kind of document:

| Data | Conversion |
| --- | --- |
| Actors, cards, changes of unlinked tokens | Migrations and fields of `src/data`; every value that is lost or says something else afterwards is reported with its old text |
| Passion (Q59) | The id of the list, known by its English or Portuguese name in `lang/`, whatever its capitals, accents, spaces and hyphens. Any other text stays and is reported |
| Background (Q60) | Stays; one of more than two words is reported |
| Scripts | Blocks, by `src/scripting/convert.mjs`. What it does not know is reported with its text; the old text stays on the card |
| Several sets of basic cards | One present set instead, unless `--keep-basic-sets` is given. Every card marked as basic goes, as with the button on the sheet; the report names the units, and the cards that no present one replaces |
| Basic maneuver | Marked, found by its source or its name. A basic maneuver that is neither is reported |
| Shielded | Its change of `system.defense` goes, in both shapes; the condition stays. Conditions known only by name get their status |
| Side (Q34) | The disposition stays; tokens and prototypes that change sides by it are reported, and linked actors with tokens on two sides |
| Unlinked tokens without a delta | Get an empty one, `{ _id: <token's id>, system: {}, items: [], effects: [], flags: {} }`, in databases and adventures |
| Fights | Fighters stay; round and turn go, since who acted is not stored |
| Chat | Stays to be read. Hidden data and dead buttons go |
| Goals | Open, with their progress. Which ones were completed was never stored |
| Addresses | System files, also those in new places; cards of the system's compendiums; files in the world's folder; The Forge's copies of Foundry's own pictures and sounds become local |
| Settings | Those of the old system and its choice of sheets go |
| Users, journals, macros, folders, tables | As they were, apart from addresses. Script macros are listed |

### Checked

| Check | Result |
| --- | --- |
| `node tools/test.mjs tests/convert-world` | 147 pass |
| The same against `main` at `2bf1f5e`, with WP-022's cards and scripts | 129 pass |
| 54 safeguards, notes and conversions broken on purpose, one at a time, between two green runs | 47 noticed by the tests; for the other 7 six tests were added, and all 7 are noticed now |
| `npm run check` in this copy | passes, 3,366 tests, build included |
| The original, file by file, before and after a conversion | the same (test), write-protected too |
| The fixture and the owner's world, converted, through the database classes of Foundry 14.371's server and then the strict models, in Node; the owner's world again after the additions below, with and without `--keep-basic-sets` | every document valid, all scripts valid, and Foundry changes no value on loading. The one refused document is the fixture's foreign type, which is reported |

### Dry run on a copy of the owner's world

Without `users`, `settings` and `journal`; about 3 seconds. Valid afterwards: 91 actors (77 in compendiums), 67 loose cards, 45 unlinked tokens with changes, 1,838 messages, 15 scenes, 1 fight, 13 folders, 3 macros.

| To look at                                                                    | Count                   |
| ----------------------------------------------------------------------------- | ----------------------- |
| Values that say something else now, fields without a place, missing files     | 0                       |
| Scripts not understood                                                        | 0 (28 cards translated) |
| Script parts that never ran, left out                                         | 1                       |
| Passions that are not on the list                                             | 1                       |
| Backgrounds of more than two words                                            | 1                       |
| Two maximums of focus                                                         | 3                       |
| Units whose several sets of basic cards became one                            | 54                      |
| Of these, units that lost basic cards under other names than the present ones | 54                      |
| Units with one set that differs from the present cards                        | 11                      |
| Tokens / prototypes that change sides                                         | 20 / 14                 |
| Linked actors with tokens on two sides                                        | 0                       |
| Fights that were on                                                           | 1                       |
| Goals to check                                                                | 26                      |
| Script macros                                                                 | 1                       |
| Tokens without an actor, as before                                            | 13                      |
| Pictures on other websites                                                    | 388                     |

Of the 5 characters, 4 have a passion that was recognised by its name. Changed without need to look: 171 basic maneuvers marked; 37 addresses of system files, 6 of the world's folder (thumbnails of scenes, not in WP-003's list), 3,336 of Foundry's own files from The Forge; 10,744 pieces of hidden data and 33 dead buttons in old chat cards; 933 leftovers. With `--keep-basic-sets` the 54 units keep their cards, and all documents are valid as well.

### Questions for the owner (O10), each with a recommendation

1. **Three characters have an older focus maximum of 3 beside the 2 the sheet shows.** Keep 2, what they played with. The report names them, so a 3 is quickly set. _Built so._
2. **A card takes a strike die, by its script twice.** Take 1, as it always did: one of the two parts never ran. The report shows it. _Built so._
3. **Cards that act on a target, used without one.** Settled by Q29: refused.
4. **Units with several sets of basic cards.** **Answered 2026-12-22:** one present set, by default. The old wording and any change made to those cards are lost; `--keep-basic-sets` keeps them. _Built so._
5. **The old chat log.** Keep it to be read, without buttons. _Built so._
6. **Pictures on The Forge.** **Answered 2026-12-22:** not fetched; the owner's old world is a test world. The report still lists the addresses. _Built so._

New, for the owner:

7. **A boost whose list names no action** helped nothing in the old system; an empty list now means all actions, and there is no way to store "none". The tool stores that and reports the card. Names written with capitals, which the old system did not recognise, are read as meant and reported. Recommended: keep it; the owner's world has neither case.

### Added after the first hand-back (2026-12-22)

Passion (Q59), background (Q60), and the owner's answers to questions 4 and 6, all worked into the tables above. The report has four new entries: passions that are not on the list, backgrounds of more than two words, units that got one set (now among the things to look at), and basic cards under other names, which went with their sets. Broken on purpose, each part of it is noticed by the tests.

### Unlinked tokens without a delta (2026-12-22)

On the real server the first change of a token whose stored `delta` is null is lost. Reproduced in Node with Foundry 14.371's own server classes, by two writes in a row to the token's actor and reading the database again. It needs the server's memory of scenes: when the scene is read anew between the writes, both survive.

| Stored delta                                                             | First write | Second write |
| ------------------------------------------------------------------------ | ----------- | ------------ |
| null, or no such field; Foundry's update of a v11 world leaves both null | **lost**    | kept         |
| Under the token's id                                                     | kept        | kept         |
| Under an id of its own, as Foundry 11 stored them                        | kept        | kept         |
| None before, given one by the converter                                  | kept        | kept         |

In the copy of the owner's world **no token is affected**: 8 unlinked tokens in the world's scenes and 43 in compendiums, all with a delta, before and after Foundry's update, converted or not. On the 8, two writes in a row both survive, and what was there stays. Another world may have such tokens, so the converter gives them one.

Not covered: tokens made later in Foundry. That is WP-017's.

### Not verified

- **Nothing ran in Foundry.** The checks in Node use its database classes and models, not its server, client or canvas.
- Users, settings, journals: tested on made-up data only. So are vehicles, shielded units, conditions known by name, damaged records and adventures; the copy of the owner's world has none or they were left out.
- Whether an open world is noticed outside Windows, and starting the tool with Foundry's own program instead of Node.
- A world that is still on The Forge, downloaded and uploaded again.
- Script macros and what modules stored.

### For others

- **Files outside the list:** two in `.claude/agent-memory/lead-engine/` (a note and its line in the index).
- **`package.json`:** `classic-level` is there only through `@foundryvtt/foundryvtt-cli`. Better listed as a development dependency of its own.
- **`src/`:** no migration is missing. This branch started before WP-022's `script` field; the tool passes with it.
- **Interface:** the report names "Restore basic actions" and choosing a side on the sheet. WP-033 and 034 must offer both on the sheets of all units.
- **`docs/foundry-migration.md` §5**, proposed. Instead of "A v11/v13 world must be opened by Foundry v14 itself first": "Foundry 14's server updates its own part of a v11 world when it opens it, for each document by `_stats.coreVersion` (read, and run in Node with its own classes, WP-053). So a world is converted before v14 opens it, and `_stats` and the world's `coreVersion` stay. Opening a LevelDB, even to read, rewrites its files." V12: "In Node every document of a converted copy is valid; in Foundry still open."
- **The rehearsal (lead-quality):** convert a copy that includes users, settings and journals. In it: the world is listed and opens, Foundry's own update runs, users can log in, scenes with thumbnails and tokens, a fight started again, a translated script, an old chat card, a unit that got one set, and `--keep-basic-sets` on a copy of its own.
- **Next packages:** packaging the tool for GMs without the project (ADR-0010, Consequences); the rehearsal; the guide for GMs.

## First opening in Foundry (2026-12-23)

A converted copy of the owner's world, with users, settings and journals, was opened in Foundry 14.371.

- **Found and fixed:** the server started the world, but every page stayed blank after login. 14 compendium folders had a colour of eight digits (`#rrggbbaa`). Foundry 14 takes only `#rrggbb`; building such a folder throws in `Game#initializePacks`. The converter now cuts off the last two digits and turns any other text into no colour. The installed copy was mended by hand the same way, not converted again.
- **Seen after that:** a GM logs in, the scene shows its tokens, all 14 actor sheets and 22 card sheets render, all 5 packs load every document, no document is invalid, and the console shows no warning or error.
- **Once, not explained:** one start of the world stood still for about three minutes while the server opened the system's packs, then went on.
- **Not done yet:** a player's login, a fight started again, a translated script, an old chat card looked at, `--keep-basic-sets`.
