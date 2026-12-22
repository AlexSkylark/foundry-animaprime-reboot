---
name: gating-the-action-pipeline
description: What was worth trying when gating code that turns player requests into writes (WP-014) - self-contained commit check, spec-only sequence model, forged requests on real client classes
metadata:
  type: feedback
---

For a package that spends and applies things, four checks gave the evidence (2026-12-22); the package's own tests were already green and well mutated.

- **Spec-only model over random _sequences_** (waiting cards, changes between, deletions), comparing the whole world after each step, not single rolls.
- **Forged requests on the installed client classes** (see [[foundry-client-in-node]]): dump all documents before and after, assert that any refusal leaves both the dump and the request count alone.
- **Each request twice through the bare handlers**, past the memory of ids: equals a reload of the GM.
- **Commit check:** `git archive HEAD` plus only the package's files and language keys, then the whole `npm run check` there, build included, without touching `dist/`. Remove the `node_modules` junction with `rmdir` before deleting the copy.

**Why:** the logic was right everywhere; the real findings came from asking what a _valid_ uuid may point to (a token on a scene the player may not see), and which core setting the legacy obeyed through a helper (`Roll#toMessage` follows the chat's visibility mode). **How to apply:** for every uuid a player may send, list where such a document can live: other scene, hidden, compendium, copy. For every legacy call into core, ask which user settings it read.

My random generator (an LCG beyond 2^53) had a short cycle: nearly equal counts for different seeds gave it away. Use mulberry32 and compare counts between seeds. Related: [[gating-pure-rules]], [[gating-networked-code]]
