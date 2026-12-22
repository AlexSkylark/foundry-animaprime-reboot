# 0004 — Privileged changes go through queries to the GM, who recomputes

Status: accepted (2026-12-22); amended by [0008](0008-gm-rolls-and-owns-the-record.md): the GM client also rolls the dice

## Context
Players cannot update other actors, combats or goals, yet their actions must change them. The legacy system applied
results on the GM client from whatever a chat message's flags said (legacy-analysis D1), and ran a separate socket
protocol for turn control with a manual lock and a UI curtain (D5).

## Decision
- Every privileged operation is a named query in `CONFIG.queries` (`src/net/`), invoked with `User#query` on the
  active GM and awaited by the caller.
- A query carries **references and choices** (message UUID, combatant id), never outcomes. The handler re-derives the
  outcome with `src/rules` from recorded dice faces and current document state, checks that the sender owns the acting
  unit and that the turn state allows it, then applies everything in batched updates.
- Handlers are serialised on the GM client (one at a time), which replaces the legacy lock.
- Nothing is applied from chat, render or document-creation hooks.

## Consequences
- Players can roll honestly-recorded dice but cannot choose results; a forged request is rejected or merely applies the rules.
- No GM connected ⇒ actions stay pending instead of half-applying. Acceptable: the game needs a GM.
- Latency is one round-trip; UI awaits a promise, so no timers or curtains.
- Handler signature and GM addressing: confirmed in 14.371 (foundry-migration.md §3.1).
