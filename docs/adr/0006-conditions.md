# 0006 — Conditions are statuses; their mechanics live in the rules

Status: accepted (2026-12-22)

## Context
Conditions change how rolls resolve (extra die, lost success, surcharge) rather than changing stored numbers. In the
legacy system only *shielded* used an Active Effect change; the rest were name look-ups. Active Effects were redesigned
in v14 (changes relocated, modes renamed, phases added) and the exact shape is still unverified for us.

## Decision
- Each condition is a status id registered in `CONFIG.statusEffects` and toggled with `Actor#toggleStatusEffect`.
- Rule functions receive plain booleans (`{ quickened, dazed, … }`) read from `actor.statuses` by the caller.
- *Shielded* is applied the same way: effective defense is computed where a strike is resolved, not by an effect change.
- Durations ("until end of combat", "until next maneuver") use v14 effect expiry events (V3, observed). `CONFIG.ActiveEffect.expiryAction` must be
  `"delete"`: with the default, a condition that expired once cannot be applied again.

## Consequences
- No dependency on Active Effect change semantics; rules stay pure and testable.
- The sheet must show *effective* defense alongside the base value.
- GMs can still add their own Active Effects; ours do not interfere.
