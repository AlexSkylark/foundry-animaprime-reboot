# Changelog

## 0.9.0 — 2026-12-24

The first public version of the rewrite for Foundry 14, for a first session at the table. It replaces the system "animaprime" for Foundry 11; worlds of that system are [converted](https://github.com/AlexSkylark/foundry-animaprime-reboot/blob/main/tools/converter-package/README.md).

### New

- Sheets, combat tracker, dialogs and chat cards made anew, with a colour of one's own in the settings.
- Turns taken unit by unit, two sides in alternation, with the tracker to take, end, cancel and rewind them.
- A row above the hotbar with the basic actions of the unit whose turn it is.
- Automation of cards from blocks: requirements, effects before and after the roll, choices, durations, and cards that fire by themselves. It takes the place of the scripts of the old system.
- The text of a card written from its automation, in the language of its GM, and a recommended cost. Both can be replaced by hand.
- One type for all NPCs: friendly, hostile, or neutral until a fight asks for a side.
- Tools for GMs: a roll without an actor, a change of a card for one use, and sheets unlocked for their players.
- Everybody reads interface, cards and conditions in their own language.

### Changed

- The numbers of enemies are never shown to players; words say how they are doing.
- What a card does is worked out by the GM's client alone. A Gamemaster has to be connected to use one.
- No other module is needed.
