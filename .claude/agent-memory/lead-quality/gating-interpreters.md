---
name: gating-interpreters
description: How to gate a data-driven format with interpreter and legacy converter (WP-018) - second interpreter, vm oracle, grow the registry, assemble the sentences
metadata:
  type: feedback
---

For a stored format, write a second interpreter from the README, evaluate self-made texts in a `vm` against the converter,
and *use* the documented way to grow: add an optional field of every kind in a scratch registry and rerun saved scripts.

**Why:** in WP-018 (2026-12-22) 235,000 random scripts showed no fault, but adding an optional `value` field, which the README
allows, made saved scripts throw. The lead's evolution test added only a text field. Assembled pt-BR sentences read "de o alvo",
which no key-by-key review shows.
**How to apply:** treat "can be extended" as a claim to run. Build whole sentences from the localization templates. Ask on which
client a legacy script ran: `before` ran on the roller's, and target changes were kept only for a GM. See [[gating-pure-rules]].

For "saved scripts keep their meaning" (WP-024): generate the scripts from the *old* registry in a `git archive` copy, run old
and new, and give the context the *new* data too (strengths, sides, round). Only that showed the remove-then-add difference.
Then probe what fuzzing from a registry never makes: fields left behind after an edit, values above their maximum, and stored
context that is `null` or the wrong type. All three gave findings where 1.1 million random runs gave none.
