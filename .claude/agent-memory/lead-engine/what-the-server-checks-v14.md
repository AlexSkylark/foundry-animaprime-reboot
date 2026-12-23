---
name: what-the-server-checks-v14
description: The v14 server checks gmOnlyFields only for keys an update names, and there is no GM-only storage in a world
metadata:
  type: reference
---

Read in 14.371's `dist/database/sanitization.mjs`, not observed: `_sanitizeObject` walks the keys present in the change. An update that replaces `system` as a whole and leaves a GM-only field out is not refused for that field, so a hand-made request can probably erase it. The step that would show it is N6 of the smoke checklist (`wp022.rights()`, WP-022).

Whispers, actors, settings and user flags reach every client whole. A number that players must not learn cannot be kept in the world's data without encryption.

**How to apply:** `gmOnlyFields` stops setting a field, not reading it and perhaps not erasing it. Say so when a field is called secret. See [[gm-only-fields-and-effects-v14]].
