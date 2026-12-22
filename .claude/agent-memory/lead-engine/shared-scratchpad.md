---
name: shared-scratchpad
description: The session scratchpad is shared by all agents of a session; work in an own subfolder and never clear a name in its root
metadata:
  type: feedback
---

Make one subfolder of the scratchpad per package (`wp016/`), and put, overwrite and delete things only in there.

**Why:** on 2026-12-22 I ran `rm -rf head` in the scratchpad's root to extract a commit there, and probably replaced another agent's extract that its scripts referred to. **How to apply:** before writing to any name outside the own subfolder, look whether it exists. Copy over an old copy, or make a new folder, instead of deleting.
