---
name: actor-creation-and-names-v14
description: Traps in Foundry 14.371 when an actor is created, duplicated, renamed or given items; read in source and seen on client classes in Node, not in a running Foundry (WP-017)
metadata:
  type: reference
---

The facts are in `docs/foundry-migration.md` §3.8. What cost time or was wrong at first:

- "Has a name of its own" says nothing about an unlinked copy: core writes `delta.name` as the token is created whenever its name differs from the base actor's ("Goblin (2)"). A rename must follow there too.
- A duplicate is "Goblin (Copy)" but its prototype token stays "Goblin": following the actor's old name alone never matches.
- `createItem` does not fire for items an actor is created with; `updateActor` fires for unlinked copies, `createActor` never does.
- `_preCreate(data)` sees only what the creator asked for, but `Actor.create(new Actor(...))` brings full data, so defaults set there do nothing.
- A field for GMs only is dropped when a player copies something. The active GM's client must put it back, and a stored mark is needed to do it once.

**Why:** the fakes in the tests encoded my own assumptions and passed; running the Foundry probe script on the installed client classes showed the first point.

**How to apply:** for anything about creation or names, run the probe there before calling it done. Related: [[imitated-server-for-writes]], [[token-actor-identity-v14]]

`ui.notifications.info(key, { format })` escapes the values itself; `game.i18n.localize(key, data)` does not, and its result is only cleaned. Pass names through `format`.
