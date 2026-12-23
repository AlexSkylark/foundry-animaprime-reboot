---
name: empty-objects-in-matchers
description: Vitest's toMatchObject takes {} for any object, so "nothing changed" was never tested; use toEqual
metadata:
  type: feedback
---

To test that nothing happened, compare with `toEqual`, never `toMatchObject({ pools: {} })`: an empty object in it matches every object. An empty list does not match a filled one, which hides the difference.

**Why:** in WP-027 (2026-12-22) six tests of cards that must not fire said `pools: {}` and passed with the charge gone. Only a mutation run showed it. **How to apply:** when a test expects "nothing", put the fault in once and see it fail. See [[mutation-runs-need-a-control]].
