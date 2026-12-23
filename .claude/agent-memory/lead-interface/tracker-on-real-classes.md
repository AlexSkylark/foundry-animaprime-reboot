---
name: tracker-on-real-classes
description: Running sidebar tabs on Foundry's own classes in a headless browser with layout, and the traps in that harness
metadata:
  type: project
---

Scrolling, focus and heights need layout, which jsdom lacks. For WP-036h (2026-12-23) esbuild bundled Foundry's real `CombatTracker` and ours into a page with made-up documents, driven through the DevTools protocol in headless Edge. It found what unit tests passed: Foundry's `*` rule sets `scrollbar-color` on every element, so ours must be on the element that scrolls; `.active` in a selector also matches the open tab itself.

**Why:** a browser with the owner's session is seldom free, and these faults cannot be seen in a static picture.

**How to apply:** in such a harness `active` must not be in the options of the tab, or the popped-out window gets it too and has no height. Take pictures at 2x with `--force-device-scale-factor=2`: an emulated scale or a scaled clip draws a dark block over scroll bars that is not there. Set pointer, focus and turns by real events. See [[foundry-windows-in-node]], [[static-page-of-foundry]].
