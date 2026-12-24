# Architecture decision records

One file per decision that is expensive to reverse. Format: context, decision, consequences — short. Status is `accepted`, `proposed` (needs the owner's confirmation before work depends on it) or `superseded by NNNN`.

Add a record when you choose between real alternatives and someone later would otherwise ask "why not X?". Do not record what the code already makes obvious.

| # | Decision | Status |
| --- | --- | --- |
| [0001](0001-target-foundry-v14.md) | Target Foundry v14 only | accepted |
| [0002](0002-system-id.md) | New package id `animaprime-reboot`, legacy field names kept | accepted |
| [0003](0003-toolchain.md) | Plain JS + esbuild + native CSS | accepted |
| [0004](0004-gm-authority.md) | Privileged changes go through queries to the GM, who recomputes | accepted |
| [0005](0005-action-scripts.md) | Action scripts are blocks the GM assembles, not code | accepted |
| [0006](0006-conditions.md) | Conditions are statuses; their mechanics live in the rules, not in Active Effect changes | accepted |
| [0007](0007-chat-cards.md) | Chat cards are ChatMessage sub-types holding ids and outcomes | accepted |
| [0008](0008-gm-rolls-and-owns-the-record.md) | The GM client rolls the dice and owns the record | accepted |
| [0009](0009-windows-load-on-demand.md) | Each window is loaded when it is first opened | accepted |
| [0010](0010-converting-old-worlds.md) | A world of the old system is converted as a folder, before the new Foundry opens it | accepted |
| [0011](0011-one-type-for-npcs.md) | Adversities and allies are one type, and the side says the rest | accepted |
