---
name: random-tests-count-distinct
description: Random (fuzz) checks must use a sound seeded generator and report how many DISTINCT inputs were tried
metadata:
  type: feedback
---

Report the number of different inputs, not of iterations, and use a generator made of `Math.imul` steps (mulberry32), not
`(seed * 1103515245 + 12345) & 0x7fffffff`.

**Why:** in WP-018 (2026-12-22) that formula lost precision in JavaScript numbers and fell into a short cycle: "150,000 random scripts" were 106.
The claim had already been reported. It showed only when ten printed examples turned out identical.
**How to apply:** put every input in a `Set` and print its size next to the count. Print a few examples and read them. See [[legacy-rolls-as-oracle]].

To prove that stored data keeps its meaning, unpack the last commit in the scratchpad (`git archive HEAD src | tar -x`), run both versions on random data of the old format and compare strictly. In WP-024 it caught an `undefined` key that `toEqual` does not see.
