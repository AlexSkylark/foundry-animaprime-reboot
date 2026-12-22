---
name: wp
description: Run one work package through the project's loop — open its brief, dispatch it to the owning lead, send it through the quality gate, accept it. Use when the orchestrator starts or resumes a package, e.g. "/wp 010".
argument-hint: <package number>
disable-model-invocation: true
---

Run work package **WP-$ARGUMENTS** through the loop of `docs/orchestration.md` §4. You are the orchestrator.

1. **Locate.** Read the package's entry in `work/ROADMAP.md` and its row in `work/BOARD.md`. If it is `blocked`,
   check whether the blocker is really still there; if it is, stop and say what is missing (and from whom).
2. **Resume or open.** If `work/packages/WP-$ARGUMENTS-*.md` exists, read it and continue from the first empty
   section. Otherwise copy `work/TEMPLATE.md` to `work/packages/WP-$ARGUMENTS-<slug>.md` and fill Goal, Read first,
   Scope, Acceptance, Decisions and context. Record the base commit (`git rev-parse --short HEAD`). Set the board to
   `in progress`.
3. **Dispatch** to the owning lead (Agent tool, `subagent_type` = the lead's name). The brief: the package file path,
   the base commit, decisions made since the roadmap was written, the constraints that matter most here, and the
   report you want back (what changed, how verified, what is not verified, open questions).
4. **Read the hand-back as a claim.** Run `npm run check` yourself. Open the diff. Check that every "verified" names a
   command or an observation.
5. **Gate.** Set the board to `in gate`; send the package id and base commit to `lead-quality`.
6. **Resolve.** `fail` → return the findings verbatim to the lead and repeat from 4. `pass with follow-ups` → add
   each follow-up to `work/ROADMAP.md` and `work/BOARD.md`.
7. **Accept.** Mark `done` on the board, fill "Acceptance by the orchestrator" in the package file, unblock the
   packages that depended on it. Commit only if the owner has allowed it (orchestration.md §7); otherwise ask.
8. **Tell the owner** in Brazilian Portuguese, in plain language: what now exists, what you could not verify, what
   you need from them, what starts next.
