---
name: foundry-windows-in-node
description: Foundry's real ApplicationV2 classes run in Node with jsdom, to test a window before the browser is free
metadata:
  type: reference
---

Before Foundry or the browser may be used, a window can be run on Foundry's own classes: bundle `client/applications/sheets/item-sheet.mjs`, `api/handlebars-application.mjs`, `common/utils`, `common/constants` and `common/primitives` of the installed client with esbuild, resolving `@common/` and `@client/`, and leaving out file picker, context menu, active effect, secret block and `../ux/_module.mjs`. Its Handlebars is in Foundry's `node_modules`; jsdom goes into the scratchpad only, never into the project.

**Why:** it shows what stand-ins written by us hide: tab changes put off by the semaphore, `_toggleDisabled` on every control of the form, parts replaced, FormDataExtended on submit. WP-042 did it on 2026-12-22. **How to apply:** jsdom lacks `FormDataEvent` and layout. It proves logic only; say "not seen" until it was. Its times are many times those of a browser, so compare before and after, never with a budget. See [[partial-redraw-traps]].
