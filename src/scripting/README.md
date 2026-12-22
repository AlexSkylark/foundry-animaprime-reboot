# src/scripting

Action scripts (ADR-0005): the interpreter for the per-action validate / before-resolve / after-resolve hooks and the
converter for legacy scripts. Pure — no Foundry globals at module scope. May import from `rules` and `config` only.

Empty until WP-018 (blocked on the owner's decision recorded in ADR-0005).
