# 0010 — A world of the old system is converted as a folder, before the new Foundry opens it

Status: **accepted** (2026-12-22, WP-053). Built in `tools/convert-world/` and run in Node; not yet seen in a running Foundry.

## Context

A world is bound to the id of its system, and ours is new ([ADR-0002](0002-system-id.md)). What has to change is spread over all databases of a world and its compendiums, some of it inside texts: the id, addresses of pictures and cards, card scripts ([ADR-0005](0005-action-scripts.md)), the mark of the basic maneuver, the hidden data of old chat cards.

Tried on made-up worlds, with Foundry 14.371's own database classes run in Node:

- **With only the id changed, a world opens, and is wrong without a word.** Two of its boosts were refused as invalid, no script worked, no basic maneuver had styles. Values the new fields cannot hold were replaced while loading, so nobody could tell afterwards what they had said.
- **Foundry 14 updates its own part of a Foundry 11 world**: chat messages, effects, scenes, tokens, the source of a card. It tells from the version stored on each document and on the world which ones still need it.
- **LevelDB changes the files of a database when it is opened only to read it.** A copy without its lock and log files opens and leaves the original as it was.

## Decision

- **A program in Node takes the folder of the old world and writes a new folder**, before any Foundry 14 has seen the data. It has to come first, because the raw words are still there then, and can be reported.
- **It cannot write to the original.** Files of the original are only copied; databases are opened in the copy alone. It refuses a target that is inside the old world, contains it, or is the same folder under another name, a target that is not empty, and a world that is open.
- **It changes only what belongs to our system.** Foundry's own fields and version marks stay as they are, and Foundry 14 updates them when it opens the world. The GM does not have to open the world in Foundry 14 with the old system first.
- **It has no rules of its own about fields.** It reads the fields and migrations from `src/data`, the script patterns from `src/scripting/convert.mjs`, the sides and conditions from `src/rules`, the names of the passions from `lang`, and the cards from `packs-src`.
- **What it cannot take over it reports by document name**, in a page in English and one in Portuguese. They lie beside the new world, not in it: Foundry serves the files of a world to every player. The console shows only counts.
- **Units with several sets of basic cards get one present set** (owner, 2026-12-22). What was changed on their basic cards is lost. The report names the units, and the cards that have no successor; `--keep-basic-sets` keeps them all.
- **An unlinked token without a delta gets an empty one.** Foundry 14's update leaves such a token as it is, and its server then loses the first change of the token's actor (seen on the server, and in Node with its classes).
- **Pictures on other websites are not fetched** (owner, 2026-12-22). The report lists their addresses.
- **`world.json` is written last.** Foundry does not see a world that was not finished. After an error the unfinished folder is removed.
- Converting again, from the original into another empty folder, gives the same world. A document that was converted already passes through unchanged; a converted world is refused.

How a GM starts it today, with Foundry closed and the project at hand:

```
node tools/convert-world/index.mjs <folder of the old world> <empty folder>
```

The new folder is then moved into `Data/worlds`. The old world stays where it was, and both systems can be installed together.

## Alternatives

- **Change the id, and convert inside Foundry when the world is first opened.** Nothing to install, and it would work on The Forge. But the models have replaced unreadable values before any of our code runs, a failure in the middle leaves a world half converted, and the converter would have to stay in the system for good.
- **Export from the old world with a macro and import into a new one.** Also without Node. It loses users and who owns what, settings, the files in the world's folder and every place in a scene that is found by its id.
- **A module for the old Foundry that converts there.** Would have to be written for an API this project has left behind.

## Consequences

- A GM needs neither Node nor the project (WP-053, 2026-12-24): `npm run converter:package` puts the tool, what it reads and `classic-level` into one folder, with a file to start it. It runs on the Node inside of Foundry's own program (`ELECTRON_RUN_AS_NODE=1`), tried on Windows with 14.371; on macOS and Linux it has not been tried. A release has it as `animaprime-world-converter.zip`.
- A world hosted on The Forge has to be downloaded, converted and uploaded again. Not tried either. Pictures its GM uploaded there stay there.
- A new field in `src/data` is known to the converter at once. A new kind of field stops it with a message until `models.mjs` has a rule for it.
- `classic-level` comes with `@foundryvtt/foundryvtt-cli`, a development dependency; the system itself ships nothing new.
- Whether a world is open can be told by its lock only on Windows. Elsewhere the tool notices only files that change while it copies.
