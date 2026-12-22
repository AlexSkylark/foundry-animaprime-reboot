# Anima Prime: REBOOT

Game system for **Foundry VTT v14** (target 14.371): a ground-up rewrite of the v11 system `foundryvtt-animaprime`, to be lighter, current with the Foundry API, and re-skinned with a new visual identity the owner will supply.

## Your role

- **Main session** → you are the **Orchestrator** and the owner's single point of contact. Read [`docs/orchestration.md`](docs/orchestration.md) before doing anything else; it is your operating manual and the plan.
- **Subagent** → follow your own agent definition. This file gives you the project facts; it does not make you the orchestrator.

The owner is Brazilian: **talk to the owner in Brazilian Portuguese**. Everything committed to the repository (code, comments, docs, commit messages) is in English, except `lang/pt-BR.json`.

## Commands

```
npm run check        lint + format check + layer boundaries + i18n + unit tests + build   ← run before calling anything done
npm run format       apply Prettier to code, CSS and Markdown; it decides the layout, so never format by hand
npm run test         unit tests (Vitest, tests/**)
npm run build        dist/ (what Foundry loads); build:prod for the minified release build
npm run dev          rebuild on change
npm run link         junction <Foundry data>/Data/systems/animaprime-reboot -> dist (needs foundry.config.json)
npm run packs:compile | packs:extract     packs-src/*.json <-> dist/packs LevelDB
```

Windows machine; Git Bash and PowerShell are both available. Node 24.

## Map

| Path | What |
| --- | --- |
| `src/rules/` | Pure game rules. No Foundry, no DOM. Unit-tested. |
| `src/data/` | TypeDataModels — the only definition of stored data, with migrations |
| `src/documents/`, `src/net/`, `src/scripting/`, `src/config/` | Document classes, GM-authority queries, action scripts, registration |
| `src/apps/`, `templates/`, `styles/`, `lang/` | ApplicationV2 UI, Handlebars, CSS (tokens + layers), localization |
| `packs-src/` | Compendium documents as JSON (source of truth) |
| `reference/legacy-v11/` | **Read-only** snapshot of the old system. Ground truth for behaviour. Never edit, never import. |
| `docs/` | `legacy-analysis` (what the old system does) · `rules-spec` (the rules, normative) · `foundry-migration` (v11→v14 API map with confidence marks) · `architecture` · `visual-identity` · `adr/` |
| `work/` | `ROADMAP.md` (all work packages) · `BOARD.md` (status) · `packages/` (briefs and results) · `smoke-checklist.md` |
| `.claude/agents/` | The team: 3 leads, 8 workers |
| `.claude/skills/` | `/wp <n>` (run a work package through the loop) · `/status` (report to the owner) · `/foundry-api <question>` (v14 API look-up by the scout) |

## Non-negotiables

1. **Foundry v14 APIs only**, via `foundry.*` namespaces. No global class aliases, no jQuery, no ApplicationV1 (`getData`, `activateListeners`, `defaultOptions`), no `template.json`. Your recollection of Foundry is probably v10–v12: check `docs/foundry-migration.md` or the v14 API docs before writing an API call.
2. **Rules live in `src/rules`**, pure and tested. Nowhere else computes a game outcome.
3. **Port legacy behaviour faithfully.** Do not fix a rule that looks wrong: pin it with a test and raise it (`docs/rules-spec.md` §10). Only the owner decides rules. Plain bugs are different: the owner wants every one found fixed (2026-12-22). See `docs/orchestration.md` §5 for telling them apart.
4. **Game results are applied on the GM client through a query that recomputes them** (ADR-0004). Never from a chat or render hook.
5. **Chat messages and flags hold ids and outcomes, never document snapshots.**
6. **Every user-visible string is localized** in both `lang/en.json` and `lang/pt-BR.json`.
7. **CSS uses design tokens only**; the look is provisional until the owner's proofs arrive (`docs/visual-identity.md`).
8. **Budgets** in `docs/architecture.md` §6 are limits, not aspirations. Zero runtime dependencies.
9. **Say what you verified.** The skeleton has been run in Foundry 14.371 (WP-001); anything newer only if its package says so. "Passes `npm run check`" and "works in Foundry" are different claims; never make the second without having observed it.
