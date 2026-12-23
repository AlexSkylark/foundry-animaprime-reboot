---
name: trimming-windows
description: How the byte budget of the player windows was brought down (WP-036e) and how "same output" was proven without Foundry
metadata:
  type: feedback
---

When the windows of a player get near their code limit, look at files first, not at code: every file esbuild makes costs 250 to 1,200 B of imports and exports. Merging windows that are nearly the same code gave 3 kB; removing real duplicates gave under 1 kB; a separate file for scattered GM code would cost more than it gives.

**Why:** the coordinator asked for room without golfing and without bytes moved into the entry (2026-12-22).

**How to apply:** group esbuild's metafile by which entry points load each chunk before choosing. Prove "nothing changed" by rendering old (`git archive`) and new contexts in plain Node: `registerHooks` maps `vitest` to a small fake, so `tests/apps/sheet-fakes.mjs` gives the actors; Handlebars comes from the Foundry install in `AppData/Local/Programs`. See [[foundry-windows-in-node]].
