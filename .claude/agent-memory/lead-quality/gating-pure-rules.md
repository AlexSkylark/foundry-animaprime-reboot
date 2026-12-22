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

To gate an *order of steps* that is only written down (WP-023), build a small pipeline from the text with the real rules, and try: a wait between roll and commit,
a unit that is owner and target, several targets of which one is the owner. The wait gave the counterexamples: dice paid twice, a pool that no longer fits its faces.

My mutation script fooled me twice there: copies without `assets/` fail unchanged, so every mutation looked caught; and a pattern that also occurs in a JSDoc line
changes only the comment. Run the unchanged copy first and refuse a pattern that occurs twice.

For a calculation from tables (WP-028): work out ~50 cards by hand before running, then try the same card with its independent blocks in every order (a ceiling filled in script order
gave two costs), and compare the lead's "n of m match" with every figure of the document: the ones left out of the tests were the ones that did not match.
