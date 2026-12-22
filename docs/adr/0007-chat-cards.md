# 0007 — Chat cards are ChatMessage sub-types holding ids and outcomes

Status: accepted (2026-12-22); registration confirmed in 14.371 (V5). Amended by [0008](0008-gm-rolls-and-owns-the-record.md): the GM client creates the message

## Context
Legacy roll messages embedded snapshots of the item, its owner and every target in `flags`, plus pre-rendered HTML
(D2). They were heavy, could not be re-rendered in a new style, and were the input the GM client trusted.

## Decision
- One ChatMessage sub-type per card kind, each with a TypeDataModel:
  `actor` and `item` UUIDs, item name and image (so the card survives deletion), the player's choices, per target the
  die faces and the computed outcome, and `state: "pending" | "committed" | "cancelled"`.
- HTML is produced at render time by `ChatMessage#renderHTML` from `message.system` through a template; nothing
  rendered is stored in `content`.
- Reroll and commit buttons act on the message's UUID through queries (ADR-0004).

## Consequences
- Messages are small (budget: 2 kB) and restyle with the rest of the UI.
- Old cards become whatever the current templates render — desirable for a re-skin, and a reason to keep schemas
  backward compatible with `migrateData`.
- Legacy flag-based messages are not migrated; they show as plain text.
