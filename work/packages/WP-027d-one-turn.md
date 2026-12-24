# WP-027d · One turn in each round

|  |  |
| --- | --- |
| **State** | gate |
| **Asked by** | the owner, 2026-12-24: take out of the project everything by which a unit can have more than one turn in a round |

## What went

- The number of turns on every fighting unit (`system.turns`), its chip on the sheet, and its place among the fields that only a GM may write.
- "More this round" of the block `changeTurns`, with its words and its price. The block is now "Take turns or give actions".
- `extra` in the record of the round, `turnKey` (the id of the unit tells its turn), and the question to the GM about turns that a player gave their own token.
- In the tracker: turns left, turns after this one, extra turns, "acts again", and the short second row of a unit.
- In the recommended cost: the lower category for several turns.

## What stays

- Turns that a card takes away (`lost`), and one more action in the turn in progress (`more`, Q65). Neither gives a second turn. Told to the owner.

## Stored data

Foundry leaves out `system.turns` and `turn.extra` as it loads a document, for the data models have no such field. A card that gives extra turns would be told as a card with a problem. A look through the owner's two worlds found none, and no unit with another number than one.
