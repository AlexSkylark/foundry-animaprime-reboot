---
name: static-page-of-foundry
description: How to look at chat and dialog styles without Foundry, and what in Foundry's chat strip beside a closed sidebar resists plain CSS
metadata:
  type: project
---

Styles of chat cards and dialogs can be judged before the browser is free: a static page with the markup of Foundry's own templates (`templates/sidebar/`), Foundry's `foundry2.css` by a file address, ours by `@import ... layer(system)`, the bodies drawn from our templates with Foundry's Handlebars, and headless Chrome with a temporary profile for pictures before and after (2026-12-23, WP-038b).

**Why:** findings of the round in Foundry come without a picture; the page shows which place they mean.

**How to apply:** beside a closed sidebar the whole strip `#chat-notifications` fades as one, its scroll bar is hidden, and Foundry's animation holds the opacity of each message, so an own fade needs `filter`. Transitions, pointer and focus still have to be seen in Foundry. See [[testing-width-and-drag]].
