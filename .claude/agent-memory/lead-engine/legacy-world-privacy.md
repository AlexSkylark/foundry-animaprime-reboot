---
name: legacy-world-privacy
description: Limits on using the owner's private legacy world copy in .local/legacy-world
metadata:
  type: project
---

`.local/legacy-world/` is the owner's private game. Never open its databases in place: copy the needed ones to scratch. Do not read `users`, `settings` or `journal`; from `messages` report flag names, types and sizes only. No names or text in the repository.

**Why:** LevelDB writes on open, and the owner lent real player data (WP-003, 2026-12-22). **How to apply:** any package that needs real data (WP-012, WP-053) repeats these limits in its worker briefs. Print shapes, not values, and delete the scratch copy afterwards. See [[foundry-common-runs-in-node]].
