# src/net

GM-authority layer (ADR-0004): named queries registered in `CONFIG.queries`, the `askGM` helper, sender validation,
the serial apply queue and batched document updates. The only place allowed to perform privileged writes on behalf of
another user. May import from `rules`, `config`, `data`, `scripting`, `documents`; never from `apps`.

Empty until WP-013.
