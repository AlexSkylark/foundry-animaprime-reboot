---
name: measure-with-the-real-build
description: My own esbuild measurement with fewer entry points said 59.5 kB where the real build said 60.6; what a file on demand moves between the budgets
metadata:
  type: feedback
---

Measure bundle sizes only with `tools/build.mjs --prod --no-packs`, run in a copy in the scratchpad (sources plus a junction to node_modules), never with an own list of entry points.

**Why:** in WP-022 I measured with two entry points. The windows are entry points too, and split the shared code into more chunks. I believed for hours to be under the limit and was 644 bytes over.

**How to apply:** a file that is used by both the entry and gm.mjs counts for everyone, whole, even for one constant. Moving code from the entry to a window can make `gm.mjs` grow, because what both share no longer sits in the entry. Look at both sums after every move.

Related: [[foundry-common-runs-in-node]]
