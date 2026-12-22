---
name: legacy-rolls-as-oracle
description: The legacy v11 roll files run unmodified in Node with a few stubbed globals, so new rules can be compared with them over many cases
metadata:
  type: reference
---

Copy `reference/legacy-v11/src/dice-rolls/*.js` and `AnimaPrimeScriptEngine.js` to a scratch folder with
`{"type":"module"}` and call `attackRoll(item, false, dialogOptions)`: passing `dialogOptions` skips the dialog.
Stub `game`, `ui`, `ChatMessage`, `duplicate`, a global `length` (legacy assigns it undeclared), and a `Roll` whose
`evaluate` returns chosen faces and whose `render` captures `flavor.targetData` and throws to stop before the chat.

**Why:** in WP-010 this confirmed about 180,000 cases and exposed two legacy accidents hand tracing can miss (a crash and
a negative dice count).
**How to apply:** use it as a second check after hand-traced tests, for maneuver, reroll or script work (WP-014, WP-018).
Keep it in the scratchpad: the repository must never import from `reference/`.
