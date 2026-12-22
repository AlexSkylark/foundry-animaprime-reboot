---
name: foundry-common-runs-in-node
description: Foundry 14.371's own common library can be imported in plain Node to test src/data models against real cleaning and validation, without launching Foundry
metadata:
  type: reference
---

`<Foundry install>/resources/app/common/server.mjs` imports in Node 24 and
sets `globalThis.foundry`. Import it first, then `src/data/*.mjs`. Before constructing documents, stub:
`CONFIG = { Token: { movement: { defaultAction, actions } }, Actor: { dataModels }, Item: { dataModels } }` and
`game = { release: { version, generation }, system: { id, version, documentTypes }, model: { <Doc>: { <type>: {} } }, modules: new Map() }`.
Then `new foundry.documents.BaseItem(data, { strict: true })` runs migrate, clean and validate. Used in WP-003 (2026-12-22).

Seen there: cleaning casts numeric strings, clamps to `min`, and replaces null in non-nullable fields, without migrateData.
`ActorDelta#system` is a raw ObjectField. Non-object flag values are cleaned to `{}`. Construction mutates its input: clone first.

**How to apply:** use it for migration tests (WP-012) and API doubts. It covers `common` only, not client or server code, so it
is not the same claim as "works in Foundry". See [[legacy-world-privacy]].
