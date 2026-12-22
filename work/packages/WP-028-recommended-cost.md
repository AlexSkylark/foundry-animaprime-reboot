# WP-028 · Recommended cost

| | |
|---|---|
| **Lead** | lead-engine |
| **State** | in progress |
| **Base commit** | `5557e3f` |
| **Branch** | shared working tree on `main`; the orchestrator commits |
| **Depends on** | WP-024 (done) · **Blocks** the cost part of WP-035 and WP-042 |

## Goal

Beside a card's cost the GM sees a recommended cost and the list of lines behind it. The owner asked for it and approved the design. This package builds the calculation and the data it needs; WP-035 and WP-042 show it.

## Read first

- `docs/recommended-cost.md`, whole: it is the specification
- `docs/card-effects.md` for the example cards · `docs/gm-guide-abilities.md` for what the GM is told
- `src/scripting/README.md`, `registry.mjs`, `summarize.mjs`, `target-need.mjs` · `docs/architecture.md` §6

## Scope

**In**

1. A pure function: a card (type, fields, script), the GM's additions and corrections, and the owner's category in; the recommended cost, the number before the category discount, the lines and the advice lines out.
2. The reading of scripts (section 3), limitations, targets, enhancements, the catalogue of section 2.8, categories (section 4).
3. The shape in which the GM's additions and corrections are stored, and the category of an adversity.
4. Texts for every line and advice, in both languages, under keys of their own.

**Out:** any sheet or editor (WP-035, 042); writing the cost field; WP-053.

**Files:** new files in `src/scripting/` (for example `cost/`), its README, `tests/scripting/` (new files), own keys in `lang/`.
**Not yet** `src/data/item-models.mjs` and `actor-models.mjs`: WP-014 is working in `src/data`. Hand in the fields as a proposal; they are added when WP-014 is in.

## Acceptance

- [ ] `npm run check` passes
- [ ] Tests: the thirteen shipped cards come out as in section 5.1, and the example cards of section 5.2 as in its table
- [ ] Any valid script gives a finite whole number of 0 or more, without an exception, damaged ones included (property test)
- [ ] Every block of the registry is either priced or named as "not read"; a new block without either fails a test
- [ ] The prices are in one table that the owner can have changed without touching the logic
- [ ] The entry does not grow: this code is loaded with the scripting file, and its size is reported

## Decisions and context

- **Advice only** (owner): nothing is refused, changed or marked wrong. Never call a card "wrong" or "unbalanced" in a text.
- **Only the GM sees it.** Power scale is no input (Q36).
- Owner, 2026-12-22: the flat category discount −1 / −2 / −3, taken last, both numbers shown; reactions priced as powers without the free points; the 3 free points of a power; basic actions that take the turn are the zero.
- If the document contradicts itself or leaves a case open, take the reading that matches the tables of section 5, write it down, and tell the orchestrator. The numbers themselves are the owner's.
- Where the shipped cards have their effect only as text, test them with the script they should have (as `effects.test.mjs` does for *Attack Support*), and say so.

---
