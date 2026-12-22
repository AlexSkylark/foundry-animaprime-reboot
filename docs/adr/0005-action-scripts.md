# 0005 — Replace free-form JS action scripts with a declarative effect language

Status: **proposed — needs the owner's decision (see alternatives)**

## Context
Action cards can carry three JavaScript snippets (legacy-analysis §6). They run through `new Function` on the GM
client with full access to the page. Any player who can edit an item they own can therefore run code as the GM (D3).
Foundry itself moved the same way in 14.371: player-authored script macros now need GM approval before anyone else
runs them. The snippets also mutate whole `system` objects that are written back blindly (D4).

All known scripts (three, in the basic-actions compendium) do one of five things: compare a pool to a number, set or
change a pool on self or a target, add bonus dice to the roll, add a condition, require a number of targets.
WP-003 surveyed a real legacy world (`work/packages/WP-003-legacy-world-survey.md`, section 4): 43 scripts, 35 of them
the shipped cards, falling into nine patterns. All nine fit the format below once it has these additions: `targets.length` in checks;
pool changes in `before`; results clamped at 0; plain-text messages beside localization keys; an add operation.

## Decision (proposed)
A small declarative format stored as JSON on the action, interpreted by `src/scripting/` (pure, unit-tested):

```json
{
  "requires": [{ "check": "self.actionDice < self.actionDiceMax", "message": "ANIMAPRIME.Script.FocusFull" }],
  "before":   [{ "op": "addDice", "kind": "bonus", "amount": 2, "to": "eachTarget" }],
  "after":    [{ "op": "set", "path": "self.actionDice", "value": "self.actionDiceMax" },
               { "op": "addCondition", "target": "target", "condition": "supported" }]
}
```

Expressions are parsed by our own tiny evaluator (numbers, comparisons, arithmetic, whitelisted paths) — never `eval`.
Operations produce a list of intended changes that go through the same GM-side validation as everything else.
The editor is a form plus a `<code-mirror language="json">` fallback.

Legacy script text is kept in the existing fields untouched; a converter handles the recognised patterns and flags the
rest for manual rewrite.

## Alternatives
- **Keep JS, GM-authored only**: run a script only if the item's last editor was a GM (mirrors core's macro approval).
  Least work, keeps full power, still executes arbitrary code and still needs the whole-object write-back replaced.
- **Keep JS as-is**: rejected — it is a privilege escalation.

## Consequences
- Scripts become safe, validatable, localisable and testable; the three shipped ones convert 1:1.
- Power is limited to the operation set; new needs mean new operations (cheap) rather than ad-hoc code.
- Until this is decided, WP-018 is blocked and scripted actions show their text but do not auto-apply.
