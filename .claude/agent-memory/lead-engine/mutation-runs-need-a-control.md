---
name: mutation-runs-need-a-control
description: A mutation run in a scratch copy reports everything as caught when the copy itself cannot run; run the unchanged copy first
metadata:
  type: feedback
---

Before believing "all mutations caught", run the unchanged scratch copy and see its tests pass.

**Why:** in WP-023 (2026-12-22) nine mutations were "caught" only because Vitest could not start: a copied `vitest.config.mjs` could not resolve `vitest`.

**How to apply:** copy `src`, `tests` and `tools` without the config and call `npx vitest run --root <copy>` from the repository. The pack tool needs its
`@foundryvtt/foundryvtt-cli` import rewritten to an absolute file URL in the copy. `compilePacks` and `extractPacks` take other folders, so they can be
tested without `dist/`. See also [[random-tests-count-distinct]].
