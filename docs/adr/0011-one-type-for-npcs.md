# 0011 — Adversities and allies are one type, and the side says the rest

Status: **accepted** (2026-12-24, WP-045; decided by the owner). Tried with Foundry 14.371's own classes in Node; not yet seen in a running Foundry.

## Context

The old system had the actor types adversity and ally. Since a unit may change sides (rules-spec Q34) the type no longer told where it fights, and the rules never told the two apart: they had the same fields, and what players may see goes by the side. A turned adversity was still called one on its sheet.

## Decision

- **One type, `npc`**, with one sheet. Ally and adversity remain as roles that `roleOf` in `src/rules/sides.mjs` gives from the side.
- **The side is the disposition of the token**, as before. An NPC may also be neutral, and starts so, with unlinked tokens. The rules know two sides: neutral and secret count as hostile.
- **Nothing waits for the GM to choose.** Who puts neutral NPCs into a fight is asked in a window that may be closed.
- **Vehicles stay a type.** They have fields and basic cards that others do not.
- **The old types stay in `system.json` as retired ones**, with the same model and sheet, or Foundry would refuse the documents. They are not offered for new actors. When a GM's page is ready it changes every such actor of the world with the update that already settled actors: the type, with `system` replaced by itself, as Foundry demands for a change of type. Cards, pictures, category and tokens stay. An ally whose token was neutral or secret becomes friendly, since that is where it fought.
- The converter of old worlds writes `npc` at once.
- **Scripts that asked for the type adversity or ally ask for the side** (owner, 2026-12-24): an ally is who is on the side of the card's user, an adversity who is not. So they hold for every unit of that side, characters and vehicles too, and on a card of an enemy the sides are seen from there. Asked of the user, who is always on their own side, the question becomes whether it is an NPC.

## Consequences

- **The server reads the types from `system.json` when it starts.** After this update Foundry has to be closed and opened again. On a server that was not, nothing is converted and the actors work as before; it happens at the first start after.
- An older version of the system cannot read a world that was converted. The GM makes a backup first.
- Compendiums of a world are not converted; their actors keep working, and are converted once they are in the world.
- The retired types can go when no world has them any more.
