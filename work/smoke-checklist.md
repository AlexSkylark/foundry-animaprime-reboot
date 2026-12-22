# Smoke checklist

Manual checks run in a real Foundry v14 by `qa-tester` (or by the owner). Unit tests cover the rules; this covers what
only a running Foundry can show. Owned by `lead-quality`; every package that adds a user-visible behaviour adds or
updates steps here, and WP-050 completes it for release.

**For every step** record: done / failed / blocked, what was seen, and any console message from `systems/animaprime-reboot`
(errors **and** deprecation warnings count as failures). Never record a step you did not execute.

**Environment to note in every report:** Foundry build, browser, world name, `game.system.version`, modules enabled
(none, unless the step says otherwise), user role.

Section status: **A** is testable now. **B–H** describe what must be covered; their steps get written by the package
named next to each, when the feature exists.

---

## A. Boot and data  (testable now · WP-001)

Setup: `npm run check` → `npm run build` → `npm run link` → start Foundry → create a world on *Anima Prime: REBOOT*
with no modules → log in as GM, console open.

| # | Step | Expect |
|---|---|---|
| A1 | Load the world | No error or warning mentioning `animaprime`. `game.system.id === "animaprime-reboot"`, `game.system.version` equals `package.json` version |
| A2 | `Object.keys(CONFIG.Actor.dataModels)` and `Object.keys(CONFIG.Item.dataModels)` in the console | 5 actor types, 9 item types, as in `system.json` |
| A3 | Create an actor of each type from the sidebar | Type names localized; each opens the placeholder sheet without error |
| A4 | For each: `actor.system.toObject()` | Defaults as in `src/data/actor-models.mjs` (units: defense 5, health 0 of 2 …) |
| A5 | Create an item of each type | Default icon per type; opens; `item.system.toObject()` matches `src/data/item-models.mjs` |
| A6 | Open both compendia; open every entry (7 + 6) | All open; names, icons, `system` fields present; no validation warnings |
| A7 | Drag *Basic Maneuver* from the compendium onto a character | Item appears on the actor; `system.gain.r1…r6` are numbers |
| A8 | Place a character token; open the Token HUD status palette | 14 system conditions + core's *Dead* and *Unconscious*, with icons and English names |
| A9 | Toggle *Poisoned* on, then off | `actor.statuses.has("poisoned")` true then false; icon on the token |
| A10 | Token configuration → resource bar | `health` is offered as a bar attribute |
| A11 | Switch the client language to Português (Brasil), reload | Actor/item type names and conditions in Portuguese; no raw `ANIMAPRIME.*` keys visible |
| A12 | Switch core theme light ↔ dark with a placeholder sheet open | Sheet readable in both |
| A13 | Edit `styles/placeholder.css` while `npm run dev` runs | Change appears without a full reload. Needs the server option **hotReload** on (Foundry's application configuration, off by default); without it the step is blocked |
| A14 | Log in as a player (second browser profile) owning one character | Loads clean; can open the owned sheet; cannot open an unowned adversity |

## B. Actions, as GM and as a player  (WP-014, 018, 019)

One step group per action type — skill check, maneuver (each style), strike (single target, multi-target, vs
resistance/weakness, vs a different power scale), achievement (friendly and hostile goal), power, boost, reaction,
extra — each asserting: gate messages when not allowed; the pool offered; the chat card; the documents changed and by
how much; exactly one update per document (count with a temporary `Hooks.on("updateActor")` counter).
Plus: reroll then commit; commit without reroll; a player attempting to commit a tampered message.

## C. Combat round  (WP-016, 036)

Start with 2 characters, 1 ally, 2 adversities, 1 goal. Take / end / cancel turn from each side; alternation; side
continuing alone; ally last; defeated unit skipped; unit joining mid-round; token disposition flipped mid-combat;
round rollover; looming goal countdown; combat end resets pools. Verify on the GM **and** a player client that the
tracker agrees after every step.

## D. Conditions  (WP-016, 019)

For each of the 14: apply, observe the mechanical effect of rules-spec §6 in play, observe removal/expiry. DoT
conditions roll at start of turn and can cleanse.

## E. Sheets and HUDs  (WP-031 … 040)

Every surface of legacy-analysis §8: opens, edits persist, edit lock respected, drag/drop and sorting, popped-out
window, both themes, both languages, narrow width. Screenshots attached.

## F. Information asymmetry  (WP-033, 034, 036, 038)

As a player, for hostile units and goals: only coarse readouts are visible; search the page DOM for the exact threat /
health / progress numbers and confirm they are absent (`document.body.innerHTML.includes(...)`), on sheets, tracker,
chat cards and tooltips.

## G. Multi-client and authority  (WP-013, 014, 016)

Two GMs connected: lifecycle effects (basic actions granted, start-of-turn rolls) happen once. No GM connected: a
player's action fails with a clear message and changes nothing. Player without ownership cannot act for a unit.

## H. Legacy world and release  (WP-053, 052)

A **copy** of a legacy world opened by Foundry v14, then by this system: actors and items load without validation
errors, scripts are converted or reported, old chat messages render. Clean install from the manifest URL into an
empty user-data folder.
