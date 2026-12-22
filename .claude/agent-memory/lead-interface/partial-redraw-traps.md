---
name: partial-redraw-traps
description: What breaks in Foundry sheets that redraw only changed parts, found only by looking (WP-032)
metadata:
  type: project
---

Sheets here redraw only the parts whose content changed (`src/apps/draw-changes.mjs`). Foundry assumes that everything is redrawn.

**Why:** in WP-032 three faults passed all tests and showed only in Foundry: buttons that core had disabled stayed off after a change of ownership; a redraw inside a `change` event swallowed the focus of the next Tab; a line that grows outwards on hover made a scrolling list scroll sideways and cut the focus ring.

**How to apply:** for WP-033 to WP-037, check on the live sheet: ownership taken and given back while it is open, Tab out of a refused field, hover and focus on the first and last column of a scrolling list. A lost or slow file is easy to test by swapping it in `dist/windows/`. When another package is editing the tree, prove yours with `npm run check` in an export of HEAD plus your own files.
