# Anima Prime: REBOOT

[Português](README.pt-BR.md)

An unofficial game system for [Foundry Virtual Tabletop](https://foundryvtt.com) **14**, for _Anima Prime: REBOOT_: AlexionStar's version of _Anima Prime_ made for the virtual table.

- **Cards that play themselves.** Costs, dice, wounds, threat and conditions are worked out and applied when a card is used.
- **Automation without code.** A GM builds what a card does from blocks. Its text is written from them, and a cost is recommended.
- **Secrets stay secret.** Players see how an enemy is doing, never its numbers.
- **Turns that can be taken back.** The GM steps back and forward through the round, with everything that happened in it.
- **English and Brazilian Portuguese,** each at the table in their own language. [Others can be added](docs/translating.md).

## Installation

In Foundry's setup, open _Game Systems_, _Install System_, and paste this address into _Manifest URL_:

```
https://github.com/AlexSkylark/FoundryVTT-AnimaPrimeReboot/releases/latest/download/system.json
```

Foundry 14 is needed. No other module is.

## At the table

- [Guide for players and GMs](docs/user-guide.md)
- [Making abilities that work at the table](docs/gm-guide-abilities.md)
- [Bringing over a world of the old system](tools/converter-package/README.md): download `animaprime-world-converter.zip` from the [latest release](https://github.com/AlexSkylark/FoundryVTT-AnimaPrimeReboot/releases/latest)
- [What has changed](CHANGELOG.md)

Found a mistake? [Open an issue](https://github.com/AlexSkylark/FoundryVTT-AnimaPrimeReboot/issues) with what you did, what happened, and the version of Foundry and of the system.

## Development

Requires Node 24.

```
npm install
npm run check        # lint, formatting, layer boundaries, languages, unit tests, build
npm run dev          # rebuild dist/ on change
```

To load the build in Foundry, copy `foundry.config.example.json` to `foundry.config.json`, set `dataPath` to your Foundry user-data folder, and run `npm run link` once: it links `dist/` as `Data/systems/animaprime-reboot`.

| Path | Contents |
| --- | --- |
| `src/` | The system: `rules` (pure game rules) · `data` (data models) · `documents` · `net` · `scripting` · `apps` · `config` |
| `templates/`, `styles/`, `lang/`, `assets/` | Handlebars templates, CSS, localization, images |
| `packs-src/` | Compendium content as JSON; compiled into `dist/packs` by the build |
| `tests/` | Unit tests (Vitest) |
| `tools/` | Build, packs, checks, and the [converter of old worlds](docs/adr/0010-converting-old-worlds.md) |
| `docs/` | [Architecture](docs/architecture.md) · [rules specification](docs/rules-spec.md) · [decision records](docs/adr/README.md) · [translating](docs/translating.md) · [releasing](docs/releasing.md) · [Foundry v11→v14 notes](docs/foundry-migration.md) · [analysis of the legacy system](docs/legacy-analysis.md) · [visual identity](docs/visual-identity.md) |
| `work/` | [Roadmap](work/ROADMAP.md), [status board](work/BOARD.md), work packages, [smoke checklist](work/smoke-checklist.md) |
| `reference/legacy-v11/` | Read-only snapshot of the v11 system's sources, kept as the reference for behaviour |

The project is developed with Claude Code by a team of agents defined in `.claude/agents/`; the process is described in [docs/orchestration.md](docs/orchestration.md).

## Licence

The code is under the MIT licence, see [LICENSE](LICENSE). Pictures and fonts have their own terms: [CREDITS.md](CREDITS.md).
