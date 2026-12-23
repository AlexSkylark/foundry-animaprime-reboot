---
name: testing-width-and-drag
description: How to check width classes, mouse clicks and drags in the owner's Foundry through the browser tool without false results
metadata:
  type: reference
---

Learned in WP-039 (2026-12-22), beside `.claude/agent-memory/lead-quality/driving-foundry-v14.md`.

- **Width class of Foundry's bar:** `resize_window` does nothing here and Foundry cannot be framed. Override `innerWidth` only for the one call of `ui.hotbar._onResize()` and put back a getter for `document.documentElement.clientWidth`; left in place, the canvas is drawn cut off. Report it as "pretended width".
- **A click can arrive 2 s late** when the page is busy: a picture taken after 1 s shows no notice. Read the notice from the DOM before calling it a defect.
- **Drags with the mouse** land about one time in three. Four tries, then a scripted drop, reported as such.
- **Two origins in one batch:** a call to the other tab is refused once and must be repeated unchanged. Work in one tab for long, then change.
- **A sheet taller than the window** for a picture: `setPosition({ scale: 0.8 })`, then `style.maxHeight = "none"` and a height.

Pointer on what is inside a button (2026-12-23): Foundry has `button > * { pointer-events: none }`, so a tooltip or listener on a child of a button never fires for the mouse, though Tab and jsdom say it works. Put it on the button, and probe with a real pointer on a page that has Foundry's CSS. Measure rows with a scroll bar as well: it takes 10 px, enough to make numbers touch.
