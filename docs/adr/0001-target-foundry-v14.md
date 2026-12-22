# 0001 — Target Foundry v14 only

Status: accepted (2026-12-22)

## Context

The legacy system declares v11 and limps along on v13 shims. The owner asked for the newest Foundry. The newest is 14.371; v15 has not started. v13 and v14 differ in exactly the areas we depend on most: Active Effects (V2), the data model requirement (`template.json` deprecated), status-effect config shape, chat visibility modes.

## Decision

`compatibility: { minimum: "14", verified: "14.371" }`. No v13 support, no compatibility branches.

## Consequences

- One code path; we can use Combatant/ChatMessage data models, effect expiry events and pop-outs freely.
- Users must be on v14. Legacy worlds are upgraded by opening a copy in v14 (foundry-migration.md §5).
- When v15 arrives, the lint rule set already forbids what it removes (global aliases).
