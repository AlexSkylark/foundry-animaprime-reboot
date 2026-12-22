---
name: gating-pure-rules
description: What found real gaps when gating a src/rules package whose code and tests were already green (WP-010)
metadata:
  type: feedback
---

For a rules package, do three things beyond running its tests: write an independent legacy oracle, mutate the code, and
implement the `docs/rules-spec.md` section from its text alone and compare that with the code.

**Why:** in WP-010 (2026-12-22) the code matched the legacy in every comparable case, yet the spec text gave other
results for weakened with a lower power scale, and 4 of 39 mutations survived although the lead had reported 23 of 24
caught. One survivor: weakness "doubling" was tested only with 2 dice, where doubling equals adding 2.
**How to apply:** look for test inputs where the wrong formula gives the same number (N = 2, scale 1, defense 1), and
for combinations of two conditions that the spec describes only one at a time. Mutate in a scratch copy, never in the tree.
