# 0002 — New package id `animaprime-reboot`, legacy field names kept

Status: **accepted** — decided by the owner, 2026-12-22. Replaces the founding session's proposal to keep the id
`animaprime`.

## Context
A Foundry world is bound to its system's id, and modules declare the systems they support by id. Keeping `animaprime`
would have let legacy worlds open directly in the new system. It would also have made the two systems indistinguishable
to modules: one written for the original Anima Prime system would be offered for the reboot, whose code it does not
match. The owner prefers to avoid that conflict.

## Decision
The package id is `animaprime-reboot`. In code it appears only as `SYSTEM_ID` (`src/config/constants.mjs`) and in
`system.json`; template paths, asset paths, setting scopes and query names are built from it.

Stored field names stay as in the legacy system (`actionDice`, `health.value` = wounds taken, …), and `migrateData`
repairs old shapes: converted legacy documents go through the same models.

Internal names that are not the package id keep the shorter form: `animaprime.mjs`, `animaprime.css`, the `animaprime`
CSS class and layers, the `ANIMAPRIME.*` localization root.

## Consequences
- The legacy and new systems can be installed side by side.
- A legacy world does not open in the new system by itself. It needs a conversion step, always run on a copy, that
  rebinds the world to the new id and rewrites references to the old one (compendium links, flags, asset paths).
  WP-003 lists those references; WP-053 builds and rehearses the conversion. The method is not chosen or tested yet.
- Some names stay historically odd (`actionDice` is Focus). The UI uses the right words; the data keeps the old key.
- Changing the id again after a public release would strand every world created with it.
