# WP-022c · The first change on an unlinked token is lost

|                 |                                                                       |
| --------------- | --------------------------------------------------------------------- |
| **Lead**        | lead-engine                                                           |
| **State**       | built, gate                                                           |
| **Base commit** | `bb0f1b7`                                                             |
| **Branch**      | `wp/022b-delta-fields`, in a working copy of its own                  |
| **Depends on**  | WP-017, 022b; found on the real server. WP-053 does it for old worlds |

## Goal

A number that a fight, a sheet or a script writes on an unlinked token is still there after a reload.

## The defect

Seen on the 14.371 server: an unlinked token whose stored `delta` is empty (`null`) loses the first change of its actor with the second. Every open page stays right until it is loaded again. In a fight, two enemies had their 5 strike dice back after F5. It is a fault of Foundry; we can only keep out of its way.

## Scope

**In:** worlds that hold such tokens already, a token that is unlinked, a scene that brings its tokens, on whichever way the actor is changed afterwards. No write for tokens that are in order. The same stored shape as the world converter (WP-053).

**Out:** old worlds (WP-053 gives the delta while converting). Bringing back what was lost before.

**Files:** `src/net/token-deltas.mjs` and its test, one line in `actor-watch.mjs`, `docs/foundry-migration.md` §3.8, `src/net/README.md`, the smoke checklist.

## Acceptance

- [x] The loss is reproduced with Foundry's own server classes, and its condition known
- [x] Each way to such a token keeps both changes, with a control that loses the first
- [x] Nothing is written for tokens in order, and nothing twice
- [x] What is stored equals the converter's
- [x] `npm run check` passes in this copy; the limits of architecture §6
- [x] A step for Foundry with the expected result

## Plan

1. Foundry's client classes and its server classes together in Node, the server with its real scene cache.
2. Find the change that makes such a token safe and that the client really sends.
3. One place that looks after it, on the active GM's page: at the start, and when such a token appears. Not in `applyChanges`: sheets, conditions and Foundry's own windows change actors too.
4. Tests, mutations with a control, documents, sizes.

## Result

**Built.** `src/net/token-deltas.mjs`, in `gm-actors.mjs`: the active GM's page gives an empty delta to each unlinked token that has an actor and no delta. At the start on all scenes; after `createScene`, `createToken`, and an `updateToken` that changes the link or the actor; when a user joins or leaves, in case the active GM left before it was done. One request for each scene that needs it, sent before anything else this page writes. `applyChanges` is unchanged.

**Why this change.** `token.update({ delta: {} })` never leaves the page: the client has built itself a delta by then and finds no difference. With `diff: false` it is sent, and the server fills in the rest. Giving the delta in the same update that unlinks the token does not work: the client cuts it down to its `_id`, and the server refuses it.

**The cause.** The server keeps scenes in memory. When a token there has no delta, the first change of its actor is saved, but the token in memory does not take it over (`ActorDeltaField#_updateCommit`, "Handle null -> delta"); the second starts from nothing again and is saved over it. From the second on all is well. The condition was run; the place in the code was only read.

**Run in Node** with the client's and the server's classes of 14.371, `strikeDice: 0`, then `guardDice: 0`, then read again from the database:

| Token                                                          | Before     | Now       | Extra requests        |
| -------------------------------------------------------------- | ---------- | --------- | --------------------- |
| the world holds it without a delta (`null` or missing)         | first lost | both kept | 1 for its scene, once |
| made linked, then unlinked                                     | first lost | both kept | 1                     |
| unlinked and written on at once by the same page               | first lost | both kept | 1                     |
| gets its actor later                                           | first lost | both kept | 1                     |
| comes with a new scene, or a copied one                        | first lost | both kept | 1                     |
| number, card, number; two batches; a write by another user     | first lost | both kept | 1                     |
| made unlinked on an existing scene; unlinked, linked, unlinked | both kept  | both kept | none                  |

The stored delta is, field by field, that of a token which came with the converter's shape. Giving it twice, or again after changes, harms nothing. Ctrl+Z on the canvas does not see it (read in the code).

**Not covered:** while no GM is connected nobody can do this. If a player changes such a token first, and that is not followed by a restart of the world, the change is lost with the next one. It needs a token that no GM's page has seen since this was built. No page can tell that it happened.

**Changed by WP-027b:** a batch of tokens is one request again; each used to ask for all of them.

**Unverified in Foundry:** all of it. Step N18b of the smoke checklist.
