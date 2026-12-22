# WP-016 · Combat and Combatant documents

|                 |                                                         |
| --------------- | ------------------------------------------------------- |
| **Lead**        | lead-engine                                             |
| **State**       | in progress                                             |
| **Base commit** | `dd01aaf`                                               |
| **Branch**      | shared working tree on `main`; the orchestrator commits |
| **Depends on**  | WP-011, 013, 014, 025 · **Blocks** WP-019, 027, 036     |

## Goal

A fight runs: two sides take turns, start-of-turn and end-of-round effects happen once, and cards can only be used when the turn allows it.

## Read first

- `work/ROADMAP.md`, WP-016 · rules-spec §6, §7, §8 · ADR-0008 · `src/net/README.md` · architecture §3 and §6
- "For WP-016" in the results of WP-011, 020, 023, 025 and 014; "Open" item 22 of WP-024

## Scope

**In:** the roadmap entry, plus: `mayActNow` passed to the action queries (turn gate) and use limits; plain controls to start a fight, take and end a turn (the real tracker is WP-036). **Out:** boosts (WP-019), scripts (WP-022), the tracker's look (WP-036). **Files:** `src/documents`, `src/data` (combat), `src/net`, `src/rules`, their tests, own keys in `lang/`, `system.json`. Not `styles/`, `templates/` of components, nor new component files in `src/apps` (WP-031), nor `src/net/action-checks.mjs`, the options dialog and card context while WP-014's D1 to D3 are being fixed.

## Acceptance

- [ ] `npm run check` passes; the entry stays within budget (the GM part loads on demand)
- [ ] A scripted two-sided round in Foundry with correct state on every client; no initiative-range encoding
- [ ] Lifecycle work happens once with two GMs connected
- [ ] Refusals out of turn spend nothing and say why, in both languages

## Decisions and context

Allies act only after the human players (owner). A hidden unit is never named to players (Q44). Players see no enemy numbers (visual-identity G38).

---
