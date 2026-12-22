---
name: foundry-api
description: Look up a Foundry VTT v14 API fact (class, method signature, hook, config shape, release-note change) from the official documentation instead of from memory. Use before writing or reviewing any Foundry API call that docs/foundry-migration.md does not already settle.
argument-hint: <question, e.g. "signature of CombatTracker#_prepareTurnContext">
context: fork
agent: scout
---

Answer this question about the Foundry VTT API, for **version 14** (target build 14.371):

$ARGUMENTS

1. Check `docs/foundry-migration.md` first. If it answers with a ✔ mark, quote it and stop.
2. Otherwise read the official sources:
   - API reference: `https://foundryvtt.com/api/` (v14). Class pages are at
     `https://foundryvtt.com/api/classes/<dotted.namespace.ClassName>.html`, e.g.
     `foundry.applications.sidebar.tabs.CombatTracker`; typedefs under `/api/interfaces/` or `/api/types/`.
   - Release notes: `https://foundryvtt.com/releases/<build>` (e.g. `14.371`, `13.341`).
   - For what changed since v11, compare with `https://foundryvtt.com/api/v11/`.
3. Reply with: the answer; the exact signature or sentence that supports it, with its URL; the Foundry version the
   page is for; and what remains uncertain. If the documentation does not say, reply "not found" and list the pages
   read — do not answer from memory, and say that the fact needs observing in a running Foundry.
