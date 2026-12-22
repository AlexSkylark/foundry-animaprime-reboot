# WP-025 · Tokens, actors and sides

| | |
|---|---|
| **Lead** | lead-engine |
| **State** | in progress |
| **Base commit** | `4e4c189` |
| **Branch** | shared working tree on `main`; the orchestrator commits |
| **Depends on** | WP-012 (done) · **Blocks** WP-014, 016, 017 |

## Goal

The owner's most recurrent trouble with the old system (2026-12-22): bugs from the difference between token and actor, between actors that are
unique and shared by all their tokens (player characters) and actors with independent copies (adversities), and goals that did
not behave according to the side they belong to. Decide each of these once, in one tested place, before the pipeline and the combat are written on top.

## What went wrong in the legacy (read by the orchestrator, not run)

Paths under `reference/legacy-v11/src/`.

| # | Defect | Where |
|---|---|---|
| T1 | "Is it my turn?" compares `actor.id`. Every unlinked copy has the id of its base actor, so any copy may act in the turn of another | `AnimaPrimeItem.js:77`, `dice-rolls/dice-rolls.js:172-176` |
| T2 | The acting token is guessed as `getActiveTokens()[0]`: the wrong one, or none, when the actor has several tokens or is on another scene | `AnimaPrimeItem.js:84`, `dice-rolls/maneuver-roll.js:129`, `:166` |
| T3 | Tokens are looked up in the scene the GM is *viewing*, or the *active* one, not the scene of the fight | `AnimaPrime.js:238`, `:286`, `:350`; `AnimaPrimeCombat.js:39`, `:188`; `AnimaPrimeScriptEngine.js:20`, `:120` |
| T4 | The boost restriction compares an actor id or a token id with an id of the other kind, so it may never match for an unlinked unit | `AnimaPrimeItem.js:96`, `AnimaPrime.js:404` |
| T5 | Two tokens of one shared actor count as two units: two turns, two hits by one strike | `AnimaPrime.js:282-300` |
| T6 | Results overwrite the whole `system` with values read earlier | `AnimaPrime.js:299`, `:317`; `AnimaPrimeScriptEngine.js:47`, `:51` |
| T7 | Renaming one actor renames tokens on every client, by splitting names; an unlinked copy shares the id that is searched for | `AnimaPrime.js:141-166` |
| G1 | The side of a linked vehicle is changed on the prototype only, so the token already on the map keeps the old side | `sheets/AnimaPrimeVehicleSheet.js:25` |
| G2 | The side of a goal is changed on `this.token`, which does not exist when the sheet is opened from the sidebar: error, nothing changes | `sheets/AnimaPrimeGoalSheet.js:28`, `:56` |
| G3 | Methodical maneuvers read the owner's side from the prototype for linked actors, achievements from the token: they can disagree | `AnimaPrimeActor.js:25`, `AnimaPrime.js:303`, `:356` |
| G4 | Sides are compared as raw dispositions, so with a neutral or secret token *everyone* hampers the goal | `dice-rolls/attack-roll.js:250`, `AnimaPrime.js:314` |
| G5 | A looming goal counts down once per token, on the active scene, so a goal with two tokens loses two rounds; a token without actor stops the loop | `AnimaPrimeCombat.js:39-52` |
| G6 | Goals in the tracker are recognised by "GOAL" in the name | `Handlebars.js:73` |

**Already copied into the new code:** `AnimaPrimeActor#disposition` repeats G3, and `isHampering` repeats G4.

## Rules of this package

**Identity**

- *Which being* is `actor.uuid`: the world actor when linked, the token's own actor when not. Never compare `actor.id`.
- *Which place* is the token's uuid. An action names the acting token and each target token by uuid, from the click to the commit.
- Never `getActiveTokens()`, `scenes.viewed`, `scenes.active`, or a name to find a unit. The scene of a fight is that of its combatants.
- Several tokens of one linked actor are one being: one turn per round, one target of an action, one countdown. Unlinked copies are all distinct.
- A change goes to the being, field by field, from values read when it is written.

**Side** is `friendly` or `hostile`, worked out in one pure function:

- character, ally: friendly. Adversity: hostile (as in the legacy tracker; the owner is being asked about adversities that change sides).
- vehicle, goal: by the disposition of **the token in play**; friendly only when it is friendly, otherwise hostile. Without a token, the prototype's.
- Changing the side of a linked vehicle or goal changes the prototype and all its tokens; of an unlinked one, only that token.

**Goals**

| | friendly unit | hostile unit |
|---|---|---|
| friendly goal | advances | hampers |
| hostile goal | hampers | advances |

Methodical maneuvers and achievements use this same table. Players see a hostile goal as a percentage only, in every place.

## Scope

**In:** `src/rules/sides.mjs` (new), `isHampering` in `src/rules/strike.mjs`, `src/rules/index.mjs`, `src/documents/` (identity and side of a unit; the
change of side; remove the misleading getter), their tests, a test matrix for Foundry in `work/smoke-checklist.md`, this file.

**Out:** the pipeline, combat, lifecycle and sheets. This package gives them the functions; their roadmap entries require their use.

## Acceptance

- [ ] Every row of T1–T5 and G1–G5 has a test of the new behaviour, or a line in the smoke matrix naming the package that must run it.
- [ ] Side and hampering: all actor types × all four dispositions × both owners' sides.
- [ ] Observed in Foundry: a linked actor with two tokens, three unlinked copies of one adversity, an unlinked copy on a scene nobody is viewing; a
      linked and an unlinked goal and vehicle changing sides from the sidebar and from the token.
- [ ] A lint rule or test forbids the patterns above in `src`.

---

## Plan

## Result

## Gate

## Acceptance by the orchestrator
