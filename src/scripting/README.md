# src/scripting

Action scripts (ADR-0005): trees of blocks the GM assembles. Pure: no Foundry globals. May import from `rules` and `config` only.

| File                               | What                                                                                                                                      |
| ---------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `registry.mjs`                     | `SLOTS`, `BLOCKS`, `VALUES`, `TESTS` described as data, `LIMITS`; `isOffered`, `createNode`, `defaultOf`, `completeBlocks`, `emptyScript` |
| `validate.mjs`                     | `validateScript(script, { actionType })`: every problem with its path and a localization key                                              |
| `interpret.mjs`                    | `runScript(script, slot, context)`: what should happen; `advance(context, result)`: the context after it                                  |
| `convert.mjs`                      | `convertLegacyScripts(card)`: legacy text to blocks, or what was not understood                                                           |
| `summarize.mjs`                    | `summarize(script, slot, format)`: a valid script as a sentence                                                                           |
| `operators.mjs`, `target-need.mjs` | Used by `interpret.mjs`: comparing and calculating; whether a script is certain to need a target                                          |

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

**How it evolves.** Without a new version: new blocks, values, tests, choices, slots for a block, and new fields that are `optional`,
whose default must mean what scripts without them did. The default is the field's `initial`, or else that of its kind (`defaultOf`); it may not hold a
node that needs the same default again. A block with a new way through its blocks also needs a case in `target-need.mjs`. An id is never removed or given another meaning. Anything else takes
`version: 2` and a function that brings version 1 up to date. A block or field that this version does not know is a problem, not
something to skip: a script does all it says or nothing. `tests/scripting/saved-v1.json` holds scripts that must stay valid.

## What a script means

- "The target" is the one at hand inside `forEachTarget`, elsewhere the first one. Without one, the run is `refused`.
- The requirements refuse a card without targets when `before` or `after` is certain to need one, whatever way it takes. Only typed-in
  numbers and the number of targets are known by then. If it depends on a unit's numbers, conditions or type, or on the roll, the
  requirements let it pass and `before` or `after` answers `refused` if it gets there, which may be when the cost is spent. So may a
  target needed in every case but by tests that only exclude each other ("if marked" and later "if not marked"). A GM who writes such
  a card adds a `require`.
- Later blocks see what earlier ones changed. The same unit id is the same unit, even as self and target.
- Pools never go below 0. There is no upper limit, not even the focus maximum.
- A number the unit does not have (focus of an adversity) makes a comparison false, and a pool change is `skipped`.
- `addDice` inside `forEachTarget` is for the roll against that target, elsewhere for every roll. The total is never below 0.
- `stop` ends the slot; what was done before it stays, and in the requirements the action is allowed.
- `refused` and `failed` runs return no changes at all.

## Using it

- Give `runScript` the units as they are at that moment, with whatever the pipeline itself intends already applied: the values in
  `changes` are final and replace the pipeline's own. `advance` does this between two scripts, as with a boost and the action it boosts.
- Unit ids are the caller's: use one that is equal for tokens that share an actor.
- `message` and the texts of `notes` may be a localization key: pass them through `localize`. They are plain text: escape them.
- `skipped` is for telling the GM; nothing needs to be done about it.

## Sentences

`summarize` writes a slot out. Texts are separate for each case instead of inflected: no text agrees in number or gender with
what is put into it ("dados de foco do alvo: perder 1"), so a translation must keep that up. The two `Who` words are bare
nouns; the texts around them hold the article ("do {who}").

- A node reads as its `summary`. A field with a `clause` that is not empty adds that text at the end: the message of a `require`, the
  `else` of an `if`, the text of a `note`.
- Lists, under `ANIMAPRIME.Script.Phrase`: `sequence` puts two blocks or branches together, `branch` and `nextBranch` are the cases of
  an `if`, `nothing` stands for no blocks. Inside a block, several blocks, or one that holds blocks itself, go in a `group`.
- `all` and `any` put their tests together with their own `join`.

## Adding a block

Describe it in `registry.mjs`, execute it in `interpret.mjs`, add its texts to `lang/`. The tests fail until all three are done.
