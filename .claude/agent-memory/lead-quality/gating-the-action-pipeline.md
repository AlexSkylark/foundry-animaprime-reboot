---
name: gating-the-action-pipeline
description: What was worth trying when gating code that turns player requests into writes (WP-014) - self-contained commit check, spec-only sequence model, forged requests on real client classes
metadata:
  type: feedback
---

For a package that spends and applies things, four checks gave the evidence (2026-12-22); the package's own tests were already green and well mutated.

- **Spec-only model over random _sequences_** (waiting cards, changes between, deletions), comparing the whole world after each step, not single rolls.
- **Forged requests on the installed client classes** (see [[foundry-client-in-node]]): dump all documents before and after, assert that any refusal leaves both the dump and the request count alone.
- **Each request twice through the bare handlers**, past the memory of ids: equals a reload of the GM.
- **Commit check:** `git archive HEAD` plus only the package's files and language keys, then the whole `npm run check` there, build included, without touching `dist/`. Remove the `node_modules` junction with `rmdir` before deleting the copy.

**Why:** the logic was right everywhere; the real findings came from asking what a _valid_ uuid may point to (a token on a scene the player may not see), and which core setting the legacy obeyed through a helper (`Roll#toMessage` follows the chat's visibility mode). **How to apply:** for every uuid a player may send, list where such a document can live: other scene, hidden, compendium, copy. For every legacy call into core, ask which user settings it read.

My random generator (an LCG beyond 2^53) had a short cycle: nearly equal counts for different seeds gave it away. Use mulberry32 and compare counts between seeds. Related: [[gating-pure-rules]], [[gating-networked-code]]

Scripts in the pipeline (WP-022, 2026-12-22). 7,500 random scripted actions on the real client classes against a model of the spec's order found no fault. The findings came from three questions instead:

- **What does a _count_ on the public card give away?** One script die per enemy shows how many are hidden, though no name is written.
- **What is refused _after_ dice were rolled?** Nothing is written then, so the player asks again until the dice are good.
- **Is a rule about order also kept in the other order?** The roster refused the copy of a member, but let the member in after its copy. A search over all short sequences of player moves (15 lines) found it at once.

Harness traps: a die that ignores its number of sides makes the script loop run for ever; wait for Foundry's own follow-ups (a deleted token deletes its combatant) before the next `boot`.

Cards that fire and durations (WP-027, 2026-12-22):

- **Secrets by comparison:** play the same random fight with and without the hidden unit and compare what players get. 1,000 runs cost minutes and need no idea of where a leak might be. Give each run its own request ids, or the second one is answered from memory and looks empty; sort cards by timestamp; cards of enemies do count hidden units, so leave them out.
- **Data that hangs on an effect** (strength, how long it lasts) is lost where the effect is made anew for another reason. Vary each of them alone, longer and shorter, higher and lower: the only defect was "other strength, shorter time".
- **Before reporting, run the reproductions on the newest `main` too:** two of three findings had been fixed there meanwhile.
