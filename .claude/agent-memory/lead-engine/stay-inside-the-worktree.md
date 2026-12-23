---
name: stay-inside-the-worktree
description: A redirect like `> ../../../nul` from .local/wt/NNN writes a real file into the main project folder; use /dev/null in Git Bash, and keep memory notes in the worktree's copy
metadata:
  type: feedback
---

When a package gives you a working copy, nothing of yours may land in the main folder, side effects of commands included.

**Why:** in WP-027 I wrote `> ../../../nul` in Git Bash. There `nul` is an ordinary file name, and three levels up from `.local/wt/027` is the main folder, so an untracked file appeared in it. The orchestrator commits from there.

**How to apply:** discard output with `/dev/null` in Git Bash. Use no relative path that climbs out of the working copy. After a long session look at `git status` of the main folder, read only. Agent memory is tracked by git: write it in the working copy, so that it arrives with the package. Related: [[shared-scratchpad]]
