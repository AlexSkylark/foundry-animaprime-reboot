# Anima Prime: REBOOT

Game system for [Foundry Virtual Tabletop](https://foundryvtt.com) **v14**, implementing _Anima Prime: REBOOT_ — AlexionStar's virtual-tabletop-oriented version of _Anima Prime_.

This repository is a ground-up rewrite of the earlier Foundry v11 system (`foundryvtt-animaprime`): current Foundry APIs, a much smaller footprint, and a new visual identity.

> **Status: pre-alpha.** The foundation is in place (tooling, data models, first rules, compendia, documentation); the system loads in Foundry 14.371, but the game is not playable yet. See [work/BOARD.md](work/BOARD.md).

## Development

Requires Node 24.

```
npm install
npm run check        # lint, layer boundaries, i18n, unit tests, build
npm run dev          # rebuild dist/ on change
```

To load the build in Foundry, copy `foundry.config.example.json` to `foundry.config.json`, set `dataPath` to your Foundry user-data folder, and run `npm run link` once: it links `dist/` as `Data/systems/animaprime-reboot`.

| Path | Contents |
| --- | --- |
| `src/` | The system: `rules` (pure game rules) · `data` (data models) · `documents` · `net` · `scripting` · `apps` · `config` |
| `templates/`, `styles/`, `lang/`, `assets/` | Handlebars templates, CSS, localization (English, Português do Brasil), images |
| `packs-src/` | Compendium content as JSON; compiled into `dist/packs` by the build |
| `tests/` | Unit tests (Vitest) |
| `tools/` | Build, pack, link and check scripts |
| `docs/` | [Architecture](docs/architecture.md) · [rules specification](docs/rules-spec.md) · [Foundry v11→v14 migration notes](docs/foundry-migration.md) · [analysis of the legacy system](docs/legacy-analysis.md) · [decision records](docs/adr/README.md) · [visual identity](docs/visual-identity.md) |
| `work/` | [Roadmap](work/ROADMAP.md), [status board](work/BOARD.md), work packages, [smoke checklist](work/smoke-checklist.md) |
| `reference/legacy-v11/` | Read-only snapshot of the v11 system's sources, kept as the reference for behaviour |

The project is developed with Claude Code by a team of agents defined in `.claude/agents/`; the process is described in [docs/orchestration.md](docs/orchestration.md).

## Licence

MIT — see [LICENSE](LICENSE). The icons of the basic actions were made with ChatGPT for the owner ([details](assets/actions/README.md)); those of the trait and luck rolls were supplied by the owner too ([details](assets/rolls/README.md)). The other icon credits will be listed here before the first release.
