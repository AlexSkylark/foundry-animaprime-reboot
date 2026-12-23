# src/scripting

Action scripts (ADR-0005): trees of blocks the GM assembles. Pure: no Foundry globals. May import from `rules` and `config` only.

| File | What |
| --- | --- |
| `registry.mjs` | `SLOTS`, `BLOCKS`, `VALUES`, `TESTS` described as data, `LIMITS`; `isOffered`, `createNode`, `defaultOf`, `completeBlocks`, `emptyScript` |
| `validate.mjs` | `validateScript(script, { actionType, fires })`: every problem with its path and a localization key |
| `interpret.mjs` | `runScript(script, slot, context)`: what should happen; `advance(context, result)`: the context after it |
| `convert.mjs` | `convertLegacyScripts(card)`: legacy text to blocks, or what was not understood |
| `summarize.mjs` | `summarize(script, slot, format)`: a valid script as a sentence |
| `questions.mjs` | Whether a script asks its user or rolls dice, without running it; a choice that comes too late; the id of a question |
| `warnings.mjs` | `findWarnings(script, { actionType, fires })`: what the GM should know about a script that is valid. For the editor |
| `operators.mjs`, `target-need.mjs` | Used by `interpret.mjs`: comparing and calculating; whether a script is certain to need a target |
| `cost/` | The recommended cost of a card, for the GM. Below: "The recommended cost" |

## The format

```js
{
  version: 1,
  requirements: [{ type: "require", test: { type: "compare", … }, message: "Not enough Focus." }],
  before: [{ type: "forEachTarget", blocks: [{ type: "addDice", amount: { type: "number", number: 2 } }] }],
  after: [],
}
```

Every block, value and test is `{ type, …fields }`, and `type` is its id in the registry. A missing slot is an empty one.

**How it evolves.** Without a new version: new blocks, values, tests, choices, slots for a block, and new fields that are `optional`, whose default must mean what scripts without them did. The default is the field's `initial`, or else that of its kind (`defaultOf`); it may not hold a node that needs the same default again. With `initial: null` the field is absent from new nodes and absence has a meaning of its own ("no condition", "the strength of the rules"); a stored `null` is a problem. A block with a new way through its blocks also needs a case in `target-need.mjs`. An id is never removed or given another meaning. Anything else takes `version: 2` and a function that brings version 1 up to date. A block or field that this version does not know is a problem, not something to skip: a script does all it says or nothing. `tests/scripting/saved-v1.json` holds scripts that must stay valid.

## What a script means

- A card that rolls nothing itself has one list of effects for the GM, "Effects" (`slotOf`, `isSlotShown`; owner, 2026-12-23). For a power, extra or reaction it is stored in `after` and runs at once; for a boost in `before`, so it runs before the roll of the action it goes with. A boost with an `after` still runs it; the editor shows it but offers none.
- `transferPool` moves only what the giver has: asked for 2 and holding 1, it hands over 1, and the other gains 1. Two `changePool` blocks, a loss and a gain, give the full amount whatever the loser had. Both are wanted (owner, 2026-12-23).
- "The target" is the one at hand inside `forEachTarget`, elsewhere the first one. Without one, a requirement refuses. Later nothing does, or a player could try a card again until its die is good: a block that needs a target and finds none does nothing, the rest goes on, and `lacksTarget` is true. An `if` or a repeat whose test or number needs one is left out whole. The card says that a part was left out.
- The requirements refuse a card without targets when `before` or `after` is certain to need one, whatever way it takes. Only typed-in numbers and the number of targets are known by then. If it depends on a unit's numbers, conditions or type, or on the roll, the requirements let it pass, and the part that needs a target is left out. So is a target needed in every case but by tests that only exclude each other ("if marked" and later "if not marked"). A GM who writes such a card adds a `require`.
- A boost is asked for its need of a target not when it is armed but with the action it is used with (`boosted` in the context).
- Later blocks see what earlier ones changed. The same unit id is the same unit, even as self and target.
- Pools never go below 0. There is no upper limit, not even the focus maximum.
- A number the unit does not have (focus of an adversity) makes a comparison false, and a pool change is `skipped`.
- `addDice`, shown as "Change this roll", inside `forEachTarget` is for the roll against that target, elsewhere for every roll. Amounts add up; bonus dice, ignored resistance and extra wounds are never below 0 in total. Of the factors for the ability dice the largest counts. A maneuver has one roll whoever its targets are.
- "The unit in question" exists only inside `forEachUnit`, which goes through a group as it is when the loop begins, seen from the user's side. "Allies" are the others on that side, without the user. The fallen are in no group and no count. "The target" keeps its meaning in there.
- Wounds stop at the unit's maximum. When they go up, the unit loses what any wound takes (rules-spec Q3, Q37, `wounds.mjs`): threat, strike dice, the counter, edge and guard dice go to 0 and every condition is cleared, good and bad. A pool it does not have is skipped. `keep` saves only what it names: `nothing` (the default), `threat`, `conditions`, `both` of these, or `everything`, which takes nothing else at all. What a later block adds stays, what an earlier one added is lost. Healing touches nothing else. **A unit that is knocked out** (all wounds taken, or `isFallen` because of the GM's mark) is healed only if the card has `raisesFallen`; otherwise the healing is `skipped`. With it, the unit is in `raised` as soon as it is below its maximum, and stands again for the blocks that follow. At the maximum nothing goes up, so there is no wound and all stays. Wounds already above it (the maximum was lowered) stay too, until something lowers them.
- A condition added without a strength has the number the rules give it. With one, it takes that number, also if it was there; below 1 nothing is added. `conditionStrength` is 0 without the condition, the rules' own number when none is stored, and unknown for a condition without a number (marked, diseased, immobilized).
- `divide` rounds down, also below 0 (−7 by 2 is −4). A division by 0 is an unknown number, like one the unit does not have.
- When hampering a goal, bonus dice and edge dice do nothing (Q38): the script runs and answers, the roll leaves them out.
- The `counter` is one number for each unit. The GM names it on the unit's sheet; scripts do not know the name.
- `rollDice` rolls dice of its own and `dice` is the total of the last ones, so that several branches can look at one roll.
- `choose` and `chooseNumber` ask the user of the card. What was chosen from a list runs in the order of the script, whatever the order of the answer, and its name becomes a note on the card. Nothing is asked when one answer only is possible. `least` and `most` count at that moment, in the middle of what the script does; where the least is more than the most, the most counts. `chosen` is the last number that was chosen in this slot. An option needs a name (`noName`). A card that fires by itself cannot ask (`nobodyChooses`). Where the block finds no target for its numbers, or stands in one that is left out for lack of a target, nothing is asked, and `chosen` is unknown.
- A condition with `lasts` ends by itself after `length` rounds, the one in progress included, or turns of its bearer without the one it is in. Below 1 the condition is not added. One that ends by its roll (`endsByRoll`: burning, bleeding, poisoned) has no time, and one that is stored is ignored. What this means over time is in `rules/durations.mjs`; the interpreter only says it, in `conditions` of the change.
- `changeTurns` gives extra turns, takes the next ones, or gives one more action in the turn in progress. The interpreter works out no turn order: the answer has `turns: [{ unit, extra, lost, more }]`, added up, for `giveTurns` of `rules/turn-order.mjs`. Goals, unknown amounts, and `more` for a unit whose turn it is not are `skipped`.
- **A card that fires** (`fires` in the context of `validateScript`) has a `cause`, who set it off, and `eventWounds`, the wounds of that event. Both are offered only where the trigger has them (`events` in the registry). It may not ask (`choose`), for nobody is there to answer.
- A choice may not come after `rollDice` in the same slot, nor in a loop with it: nothing is kept while the user thinks, so they would choose by dice that do not count. Validation refuses it (`choiceAfterDice`). Between two scripts that run in one step, as those of a boost and its action, `src/net/scripted-action.mjs` sees to it before anything is rolled.
- `stop` ends the slot; what was done before it stays, and in the requirements the action is allowed.
- `refused` and `failed` runs return no changes at all. Only the requirements refuse. A script that fails after it has rolled a die of its own (a limit) stops nothing: the card goes on as if the script were empty, keeps those dice, and the GM is told.

## Using it

- `src/net/scripted-action.mjs` does all of this for an action. The order is in rules-spec §4: charge, `before`, the player's choice, payment and roll, then the results and `after`.
- Give `runScript` the units as they are at that moment, with whatever the pipeline itself intends already applied: the values in `changes` are final and replace the pipeline's own. `advance` does this between two scripts, as with a boost and the action it boosts.
- Unit ids are the caller's: use one that is equal for tokens that share an actor.
- `message` and the texts of `notes` may be a localization key: pass them through `localize`. They are plain text: escape them.
- `needsRoll` means that the script rolls dice: roll what `roll` says, put the faces in `faces[roll.index]` and run it again with the same context until the answer is another. Keep `faces` with the action: the same faces give the same result. Nothing is random in here. Each slot of each card has a list of its own. Faces that are damaged or do not fit are asked for again.
- `needsChoice` means that the user has to choose: put `{ id, chosen }` in `answers[choice.index]`, with the `id` of `choice`, and run it again. Give `card` in the context, or two cards with the same script and user ask the same question. What does not fit is asked for again with `isWrong`, so answers may come from anywhere. `asked` is how many a run has used, also one that was refused or failed: the next script goes on with the rest.
- Of a boost and its action, add up `dice`, `modifier`, `ignoredResistance` and `extraWounds`, and take the larger `abilityFactor`. A boost needs `boosted`, the type of the action.
- `units` is everyone in the fight without the goals, the user included; `side` is needed on every unit, goals included. Without `units` there are no groups.
- `raised` has to be written beside the wounds in `changes`, in the same `applyChanges`: Foundry's defeat mark goes from the unit's combatants and its actor (`src/net/writes.mjs`). Without it the wounds are gone and the unit still lies there. Give `isFallen` of `describeBeing` with each unit, and `raisesFallen` of the card.
- `skipped` is for telling the GM; nothing needs to be done about it.

## Sentences

`summarize` writes a slot out. Texts are separate for each case instead of inflected: no text agrees in number or gender with what is put into it ("dados de foco do alvo: perder 1"), so a translation must keep that up. The two `Who` words are bare nouns; the texts around them hold the article ("do {who}").

- A node reads as its `summary`. A field with a `clause` stands at its place in it as that text, or as nothing when it is empty or does not matter: the message of a `require`, the `else` of an `if`, what a wound does. The texts bring their own space.
- A field with `when` matters only while other fields hold certain choices (`matters`). The editor hides it otherwise; what it holds is ignored: `completeBlocks` puts the default there, and `validateScript` finds no problem in it. With `instead` the editor says why in its place.
- Lists, under `ANIMAPRIME.Script.Phrase`: `sequence` puts two blocks or branches together, `branch` and `nextBranch` are the cases of an `if`, `nothing` stands for no blocks. Inside a block, several blocks, or one that holds blocks itself, go in a `group`.
- `all` and `any` put their tests together with their own `join`.

## Adding a block

Describe it in `registry.mjs`, with `asks`, `rolls`, `loops` or `isOneOf` if it does so; execute it in `interpret.mjs`, add its texts to `lang/`. The tests fail until all three are done.

Then give it a price in `cost/prices.mjs` and a reader in `cost/read.mjs`, or `null` there if it cannot be priced. A test fails until one of them is done.

## The recommended cost

What `docs/recommended-cost.md` describes: advice beside a card's cost, never a judgement. Nothing here refuses or changes a card. **Only the GM may see it.**

| File | What |
| --- | --- |
| `cost/prices.mjs` | Every number of the document and nothing else. To change a price, change it here and in the table of the tests. |
| `cost/read.mjs` | A valid script as items: who gets what, how much, under which tests. Knows no prices. |
| `cost/price.mjs` | Items as lines: which side one helps, what it is worth, what a drawback pays back, which way of an `if` counts. |
| `cost/recommend.mjs` | `recommendCost({ type, system, script, costing }, { category, turns })`: the seven steps of section 1. |
| `cost/describe.mjs` | `describeCost(recommendation, format)`: a text for each line and piece of advice, and for each factor in it. `numberText(value, format)` writes any other number as the language does. |

- **Whatever it is given, it answers** with a whole number of 0 or more. A script that would not run is left out and said so (`badScript`).
- `recommended` is before the category discount, `cost` after it. Show both. `points` is the exact number.
- **Lines** come in the order they count: gains, the free points of a turn, the factors of the whole card with the `total` after each, drawbacks. A gain has its own factors in it already. `isTypical` marks an amount only known in play, which deserves the GM's look. `isCounted: false` is a gain of which another one happens instead.
- **What the GM says** is in `costing`, stored as `system.costing` of every card (`src/data/item-models.mjs`): `added` lines, `corrected` ones, `ticked` enhancements and limitations (offer those with `isTicked` that fit the type), the `moment` of a reaction, and `targets` for a card whose field and requirements do not tell. Unknown ids are ignored and kept, so an old card stays readable. The category is `system.category` of an adversity. Only a GM can write the two (`gmOnlyFields`); they are hidden from players, but not secret.
- **A correction names a line by what it says**, `target.threat` or `needs.self.marked`, not by its place, so moving blocks does not matter. If two lines are about the same thing the second is `target.threat#2`, and adding another before it does shift them. A correction that fits nothing any more is advice (`unused`), and is never dropped.
- Amounts have the sign of the change: `self.threat` at −3 loses three. For a condition the amount is its strength.

Readings of cases the document leaves open:

- A test that only asks whether the card can do its work is no limitation: there is as much as it takes, room for what it gives, the numbers it moves are not in order yet, a goal for a change of progress. So "wounds of at least 1" costs a heal nothing, and "4 threat or more" limits a card that sheds 2.
- A card without a word about how many targets it may have is taken to reach all of them where it says "for each target". Bonus dice of a strike are for every one of its rolls, in a loop or not.
- The basic die of a strike is free against one target only: with more, it counts for each of them. What the card gives up counts once.
- What happens to the user inside a loop happens once for each round of it, drawbacks too.
- If a requirement asks for the target's side, that decides whether a line is a gain. A loop over allies or enemies does the same.
- What follows an `if` that may `stop` is read as its other way. A requirement inside an `if` is not read as a limitation.
- What the document gives no credit for pays back half its price.
- The surest drawbacks fill a ceiling first, so the order of the blocks does not change the cost.
