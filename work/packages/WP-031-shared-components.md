# WP-031 · Shared components

|                 |                                                         |
| --------------- | ------------------------------------------------------- |
| **Lead**        | lead-interface                                          |
| **State**       | in progress                                             |
| **Base commit** | `dd01aaf`                                               |
| **Branch**      | shared working tree on `main`; the orchestrator commits |
| **Depends on**  | WP-030 (done) · **Blocks** WP-032 to 040                |

## Goal

The pieces every screen is built from, looking as the proofs do, and a gallery to view them. It is the first time the design is seen on a screen.

## Read first

- `docs/visual-identity.md` · the proofs in `.local/provas/pages/` · `work/ROADMAP.md` WP-031 · architecture §5 and §6 · the Gate of WP-030 ("to look at in the first styled package")

## Scope

**In:** partials and CSS components: action card, die pip, pool counter with ±, wound track with defense, condition chip, readout indicator, chat card frame, buttons, tabs; a dev-only gallery. **Out:** sheets, tracker, HUD, restyling the dialogs and chat cards built so far (WP-037, 038). **Files:** `styles/`, `templates/components/`, new component modules and the gallery in `src/apps`, own keys in `lang/`. The entry point only for registering the gallery. Not `src/documents`, `src/data`, `src/net` (WP-016), nor the options dialog and card context (WP-014 fixes).

## Acceptance

- [ ] `npm run check` passes; budgets of architecture §6 kept, the gallery not loaded by players
- [ ] Observed in Foundry: every component in every state, in both languages, with screenshots; fonts load, also in a popped-out window
- [ ] Tokens only; no information by colour alone; keyboard focus visible

## Decisions and context

The owner pre-approved the gap proposals and adjusts later. No art from the proofs in the repository. Nothing shows a player an enemy's numbers.

---
