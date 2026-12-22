# 0002 — Keep the package id `animaprime` and legacy field names

Status: **proposed — confirm with the owner before the first public release**

## Context
A Foundry world is bound to its system's id. Worlds created with the legacy system (there are playtest worlds) can only
be opened by a system whose id is `animaprime`. The repository is called `animaprime-reboot`, and an earlier abandoned
attempt used that as the id.

## Decision
Keep `id: "animaprime"`. Keep stored field names (`actionDice`, `health.value` = wounds taken, …) and repair old shapes
in `migrateData`, so existing actors and items load unchanged. The id appears in code only as `SYSTEM_ID`
(`src/config/constants.mjs`), in `system.json`, and in template/asset paths built from it.

## Consequences
- Existing worlds and compendia carry over.
- The legacy and new systems cannot be installed side by side in one Foundry data folder; `npm run link` refuses to
  overwrite a real `systems/animaprime` folder.
- Some names stay historically odd (`actionDice` is Focus). The UI uses the right words; the data keeps the old key.

## If the owner prefers a clean break
Change `id` in `system.json`, `SYSTEM_ID`, and the `system` of each pack; legacy worlds then need an export/import tool.
Cheap now, expensive after release.
