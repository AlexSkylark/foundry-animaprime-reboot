---
name: gating-components
description: How to gate UI components in a running Foundry - extreme contexts from the package's own functions, contrast, overflow and leak probes, and the traps in those probes
metadata:
  type: feedback
---

Make contexts in Node with the package's own functions (markup, 75-letter words, long Portuguese names, 0, 10 and 200), save them as JSON in `dist/`, and draw them through `Handlebars.partials` in Foundry. The gallery shows only what its author thought of.

**Why:** in WP-031 all 608 texts of the gallery were fine. Every defect came from outside it: focus after a limit (Tab then selects a token on the canvas), the ring on another surface, "0 / 12", words without a space.

**How to apply:**

- Contrast by script against the worst stop of each gradient, with a control: make some texts pale first. With a CSS transition the computed colour is still the old one, so set `transition: none`, or the control fails for the wrong reason.
- Leaks: selectors outside `.animaprime` by script over the built CSS is the proof. Live, switch our stylesheet off and compare about 40 properties; all properties of all elements froze the page.
- After every press by keyboard look at `document.activeElement`, also at both limits.
- Contexts that need `isHostileToReader` fail open: check each new screen (WP-033, 036, 038) as a player looking at an enemy.

See [[driving-foundry-v14]], [[gating-visual-specs]].

When a window starts to follow changes live (WP-036t, 2026-12-23), test secrets by comparison: hide the target first, change it then, and compare what the player gets before and after. Numbers stayed out there, but a disabled maneuver style with its reason told that a hidden enemy was knocked out. Real presses need the browser protocol (mouse down, change, mouse up); `click()` hides a lost press.
