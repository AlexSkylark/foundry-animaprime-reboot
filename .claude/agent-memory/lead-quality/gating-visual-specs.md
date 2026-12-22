---
name: gating-visual-specs
description: How to gate a design document, tokens or fonts against the owner's PDF proofs without a browser or extra libraries
metadata:
  type: reference
---

The proofs PDF is vector at 1 unit = 1 CSS px, so compare numbers, not pixels. No PDF or font library is installed, but both formats fall to the
standard library: Python `zlib` + `base64.a85decode` for the content streams (track `cm`, colours, paths, shadings, ToUnicode), Node
`zlib.brotliDecompressSync` for `woff2` tables (name, fvar, cmap, hmtx; hmtx against `/Widths` of the PDF proves the instance).

**Why:** in WP-030 all numbers were right; the defects were in the words. Component specs that did not repeat the exception for enemies, a dialog spec
older than the dialog's code, colours described ("one step lighter") instead of named.

**How to apply:** check the numbers by script quickly, then read each component spec as an engineer who reads only that one: does it show a hidden
number, leave out a field the code already asks for, or need a guessed colour? When a screen is built, check it against the follow-ups F1 to F6 of the
WP-030 gate. See [[driving-foundry-v14]].
