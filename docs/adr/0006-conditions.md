# 0006 — Conditions are statuses; their mechanics live in the rules

Status: accepted (2026-12-22)

## Context

Conditions change how rolls resolve (extra die, lost success, surcharge) rather than changing stored numbers. In the legacy system only _shielded_ used an Active Effect change; the rest were name look-ups. Active Effects were redesigned in v14 (changes relocated, modes renamed, phases added) and the exact shape is still unverified for us.

## Decision

- Each condition is a status id registered in `CONFIG.statusEffects` and toggled with `Actor#toggleStatusEffect`.
- Rule functions receive each condition as false, true (held with the rules' own strength) or a whole number above 0 (a strength given by a card), read from the actor's applied effects by `conditionsOf`. (Until WP-024: plain booleans.)
- _Shielded_ and _unguarded_ are applied the same way: effective defense is computed where a strike is resolved, not by an effect change.
- Durations ("until end of combat", "until next maneuver") use v14 effect expiry events (V3, observed). `CONFIG.ActiveEffect.expiryAction` must be `"delete"`: with the default, a condition that expired once cannot be applied again.

Added with WP-027 (2026-12-22): a time that a _card_ gives a condition, in turns of the bearer or rounds, is counted by the system in a flag on the effect, not by Foundry's durations. Those follow `round` and `turn` of the combat, which any player can write, and know nothing of units with several or lost turns. The effect stays an ordinary Active Effect, and `expiryAction` stays `"delete"`.

## Consequences

- No dependency on Active Effect change semantics; rules stay pure and testable.
- The sheet must show _effective_ defense alongside the base value.
- GMs can still add their own Active Effects; ours do not interfere.
