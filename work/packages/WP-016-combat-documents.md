# WP-016 · Combat and Combatant documents

|                 |                                                         |
| --------------- | ------------------------------------------------------- |
| **Lead**        | lead-engine                                             |
| **State**       | in progress                                             |
| **Base commit** | `9d41357`                                               |
| **Branch**      | shared working tree on `main`; the orchestrator commits |
| **Depends on**  | WP-011, 013, 014, 025 · **Blocks** WP-019, 027, 036     |

## Goal

A fight runs: two sides take turns, start-of-turn and end-of-round effects happen once, and cards can only be used when the turn allows it.

## Read first

- `work/ROADMAP.md`, WP-016 · rules-spec §6, §7, §8 · ADR-0008 · `src/net/README.md` · architecture §3 and §6
- "For WP-016" in the results of WP-011, 020, 023, 025 and 014; "Open" item 22 of WP-024

## Scope

**In:** the roadmap entry, plus: `mayActNow` passed to the action queries (turn gate) and use limits; plain controls to start a fight, take and end a turn (the real tracker is WP-036). **Out:** boosts (WP-019), scripts (WP-022), the tracker's look (WP-036). **Files:** `src/documents`, `src/data` (combat), `src/net`, `src/rules`, their tests, own keys in `lang/`, `system.json`. Not `styles/`, `templates/` of components, nor new component files in `src/apps` (WP-031), nor `src/net/action-checks.mjs`, the options dialog and card context while WP-014's D1 to D3 are being fixed.

## Acceptance

- [ ] `npm run check` passes; the entry stays within budget (the GM part loads on demand)
- [ ] A scripted two-sided round in Foundry with correct state on every client; no initiative-range encoding
- [ ] Lifecycle work happens once with two GMs connected
- [ ] Refusals out of turn spend nothing and say why, in both languages

## Decisions and context

Allies act only after the human players (owner). A hidden unit is never named to players (Q44). Players see no enemy numbers (visual-identity G38).

---

## Plan

One hand (the lead), in this order. Everything a fight does is one query and one write on the GM's client; nothing hangs on Foundry's own turn callbacks, because `round` and `turn` that set them off can be written by any player (ADR-0008).

1. **Rules, test-first:** `conditions.mjs` (start of a turn), `fight.mjs` (pools at start and end), `use-limits.mjs`; the three missing tests of `turn-order.mjs` (F4 of the WP-020 gate).
2. **Data:** `src/data/combat-models.mjs`, for `base`: `round`, `turn` (the `TurnState`, by `unit.id`), `uses` (one entry for each use of a limited card), `step` (the request that last moved the round: recognises repeats, and refuses who acts on an older view).
3. **Documents:** `combat.mjs` (order, mirror into Foundry's `round` and `turn`, Foundry's own buttons lead to our queries), `combatant.mjs` (visible, defeated).
4. **GM's queries:** `src/net/fight.mjs`, in `gm.mjs`: `startFight`, `takeTurn`, `endTurn`, `cancelTurn`, `nextRound`, `endFight`, `settleFight`.
5. **Every client:** `src/net/turn-gate.mjs` (may this unit use this card now; asked before the dialog and again by the GM), `src/net/turn-watch.mjs` (asks for `settleFight`), `src/apps/turn-controls.mjs` (a "Take turn" button in Foundry's tracker, until WP-036).
6. A scripted round on the installed client classes in Node, then the steps for Foundry.

---

## Result

### What there is

- **A fight** is `Combat` with `system` = `{ round, turn, members, tokens, entered, uses, step }`. For the interface: `actingUnit`, `choosingSide`, `unitsToGo` (ids), `findUnit(id)`; it moves through Foundry's own methods, `startCombat`, `nextTurn` (end), `previousTurn` (cancel), `nextRound`, `endCombat`, and the query `takeTurn` `{ combatant }`. Seven queries in `src/net/fight.mjs`, each with one write.
- **Plain controls:** Foundry's tracker with its own buttons, and "Take turn" where the initiative would stand.
- **The turn gate:** `mayActNow` before the dialog and again on the GM's client; `recordUse` writes a use together with the card, in the same request.
- **Knocked out** (Q49): `isFallen(unit)` in `src/documents/units.mjs`; `raisesFallen` on every type of action, for the GM alone (`gmOnlyFields`); the third `skipped`, `"fallen"`.
- How it works: architecture §3, `src/net/README.md` "Moving a fight", rules-spec §6 to §8.

### Decisions on the way

- **Units by `unit.id`,** not by combatant as ADR-0008 words it, so that a being with two combatants has one turn. The ADR needs that word changed (orchestrator).
- **Nothing on Foundry's lifecycle callbacks:** a player can set them off by writing `round`.
- **A hidden unit's start-of-turn card** goes to the GMs only, for nobody asked for it and it would tell that somebody unseen acts. Refusals never name the acting unit. Countdown notices go to the GM alone.
- **`game["animaprime-reboot"].rules`** is gone (orchestrator, at acceptance): nothing in the code used it, and it cost 4 kB in the entry, then 2.5 kB in `gm.mjs`.
- **`members`: who takes part, by `unit.id`, where no player can write.** Everybody there at the start does; afterwards whoever gets a combatant, by a GM or a player, but only a GM takes one out. Who joins acts from the next round on (Q51, `turn.joined`). `tokens` remembers for whom each token has stood in this fight: it becomes another being only by a GM's doing. When a player does that (`actorLink`, `actorId`, also with the combatant taken out and added in between), it has a row but neither turn nor cards. `entered` names all who have ever taken part: only the first time does joining set the pools as a beginning does (Q54), in the request that lets the unit in. The rule is `updateRoster` in `src/rules/roster.mjs`. In two running fights, each has to allow the card, and a use counts in both.
- **Foundry's turn events only for true numbers:** `_manageTurnEvents` does nothing while Foundry's `round` or `turn` differ from the record, and the way back from a wrong number is no event either.
- **What is not settled by the text of Q47 to Q50 and was built in the plainest way** is listed under "Readings".
- **No expiry on the conditions** themselves: outside a fight Foundry would end them when world time moves. `endFight` removes them.

### Size

Production bundle in memory, not in `dist/`, with the work of WP-017 and WP-031 of that moment in the tree: every client 59,953 bytes (limit 60,000), `gm.mjs` 24,962 (limit 25,000, about 4 kB of it from WP-017). WP-017 then added 135 bytes to the latter: 25,097, over the limit. With WP-032's windows loaded on demand, in the tree since, it is 58,817 and 24,835. The watch over the turn order moved to `gm.mjs`, for only the GM's client needs it (560 bytes less for everyone). The members (D1) cost every client 45 bytes, the turn events (D2) 150, `nextCombatant` (D4) 32.

After the second look (E1 to E5), on top of `967ff4f` without the work of others: every client 59,186 bytes (201 more), `gm.mjs` 22,914 (513 more).

Joining from the next round on (Q51), on top of `b844db2` without the work of others: every client 58,906 bytes (345 more), `gm.mjs` 23,827 (830 more). With everybody's work of that moment: 50,394 and 23,226. The dice on joining (Q54) cost every client 19 bytes more; the rest is in `gm-fights.mjs`, 8,084 bytes with everything about fights.

### Verified

After Q51:

- `npm run lint`, `format:check`, `check:boundaries`, `check:i18n`, `npm test`: see the report.
- 60 mutations of the new code against a passing control in a scratch copy. Six went unnoticed: one showed code that did nothing, which is gone; four got a test and are caught now; one changes nothing that can be seen (`isElsewhere` is only looked at for who does not take part here).
- For one unit of an actor (D3): every sequence of up to four moves of a player with two tokens (link or unlink, in or out, another actor), from five beginnings, the GM's page seeing each move or only the outcome of several: never two units or the dice twice. 12 mutations, none missed. The two scripts of the gate show it no more.
- For Q54, 21 more of its code. Three went unnoticed: one showed code that did nothing, which is gone, two got a test. None is missed now.
- With the client classes of 14.371 in Node: C12 to C14 as the player and as the GM, the dice of a late character, set once and not again after each way of leaving and coming back, and a unit that its player adds, takes out, adds again and unlinks, and that a GM unlinks and links again. The table below is unchanged and equals the output of the script.

After the second look:

- `npm run lint`, `check:boundaries`, `npm test`: see the report.
- 45 mutations of the new code against a passing control in a scratch copy, none missed. In a first run 3 of 47 were: two showed code that did nothing, which is gone, one got a test.
- With the client classes of 14.371 in Node: a player who unlinks a token, takes the combatant out and adds it, links it again, gives the token the actor of another member and of a spare character, unlinks it in the own turn; a GM who unlinks one; joining and leaving a second running fight as a player and as a GM; the end of a fight with two members without a combatant and one that no longer exists. The table below is unchanged and equals the output of the script again.

Before it:

- `npm run lint`, `format:check`, `check:boundaries`, `check:i18n`, `npm test`: see the report.
- Mutations of the follow-up's code against a passing control in a scratch copy: 76, of which 5 went unnoticed at first. Tests were added and those 5 run again: none is missed now. The four of D7 are among the 76 or have a test of their own.
- **With the installed client classes of 14.371 in Node**, an imitation server in place of the real one: the script below, whose rows are the table (it now includes a wrong round of a thousand million, which neither blocks nor ends the effect "lasting"), and cases beyond it: a player's own unit taken out and put back and the same by a GM, a second running fight, effects with each kind of expiry, a change of side by an effect that starts and expires, a unit that joins, the sidebar actor deleted during a turn, a request on an older state.

### Not verified

- Anything in Foundry: the tracker and its buttons, a second page, a second GM, permissions of the server, Portuguese on screen (C1 to C14).
- Foundry's hooks `combatStart`, `combatTurn` and `combatRound` are not called, and world time does not move with the rounds, since our queries replace the methods that do it. `combatTurnChange` still is. A module that listens to the first three hears nothing.

### For other packages

- **WP-019:** cancelling a turn (`cancelTurn` in `src/net/fight.mjs`) must disarm a boost and refund it. The gate is `gmQueries()` in `src/gm.mjs`: pass `armedBoost` there.
- **WP-022, 027:** `fight.system.round` and `turnUnits(fight)`; never `fight.round`.
- **WP-022, durations:** in rounds only, or an own count. Foundry counts a duration in turns by rows of the tracker: it jumps over the second token of a being and goes back while a side chooses, so 3 turns may last 2 (D5).
- **WP-022, bringing back:** the interpreter answers with `raised`, the units whose mark has to go. What to write is in `src/scripting/README.md`. Nothing writes it yet, so a card with `raisesFallen` can be aimed at a knocked-out unit but does not heal it by itself.
- **WP-017:** a player who copies a card loses `raisesFallen`, as with `isBasicManeuver`.
- **WP-035:** the card's sheet shows the mark `raisesFallen` to the GM.
- **WP-036:** replace `src/apps/turn-controls.mjs`. A row is one unit, not one combatant. `AnimaPrimeCombatant#visible` hides units whose token is hidden from players.
- **WP-040:** a refunded action should also remove its entry in `uses`.

### Readings

The owner has answered the four questions (rules-spec Q47 to Q50). What the text left open was built like this:

1. A reroll is refused, and spends nothing, only when everybody aimed at would take nothing. With one left, it goes on.
2. Who is knocked out while an own roll waits may still reroll and commit it, and gains what it brings.
3. A card with `raisesFallen` goes on working if its target falls while it waits.
4. A knocked-out unit may still make skill checks and luck rolls.
5. Who falls in the own turn keeps the turn until it is ended, but can use nothing in it.
6. A unit with the GM's mark but wounds left counts as knocked out too, and such a card takes the mark away. Foundry's status "dead" counts as the mark.
7. A player can take the mark off the own combatant, as they can change the wounds on their own sheet: Foundry allows the owner to.
8. A unit that is in another running fight keeps its pools and conditions when one ends. Beginning a second fight still sets its pools, as beginning any fight does.
9. A combatant that a GM takes out, or a token that a GM makes another being, while the active GM's page is still loading, or whose request fails, changes nothing in who takes part: do it once more. A unit that is added is let in as soon as a GM's page is there, but of several units of one actor only the first, and nobody is told: add the others once more. When a new round has begun by then, it waits for the one after.
10. Decided by the owner (Q51): a unit that joins, whoever adds it, takes part and acts from the next round on. This replaces the reading that a GM has to let it in.
11. A GM who changes whom a token stands for lets the new being in, from the next round on. The one before is out, unless another of its tokens is in the fight: it has no turn, and its pools are not emptied at the end.
12. Three cases still need a GM, who is told: a token that a player makes another being; a second unit of one actor, in whatever order and whether linked or a copy (`D3` of the gate of Q51 and Q54); a unit that a player adds while it takes part in another running fight, for otherwise the player could lock it out of its turn there (E2). The last one is let in by itself when the other fight is over, and the second when a GM takes out the first. The second also stays out when a GM had brought the first or it was there at the start. So a player cannot add a second unlinked goblin either, for the two cases cannot be told apart.
13. Who is taken out by a GM and added again also waits for the next round, though it had not acted yet.
14. Decided by the owner (Q54): joining sets the pools as beginning a fight does, the first time in that fight. What the text leaves open is built like this:
    - A copy counts as somebody who took part when the actor it was made from did, with whatever token: a new token of that actor cannot be told from one that was unlinked. So a late unlinked goblin gets no new dice if the linked token of the same actor was in the fight. Copies of one actor do not count for each other, and an actor and its copy that join together both get them.
    - A token that is linked again brings no new dice either.
    - A unit that a GM lets in while it is in another running fight has had its first time with that, and gets none later. One that a player added there gets them when it is let in, after the other fight.
    - Beginning a second fight still sets the pools of a unit that is in a running one (reading 8).

### What became of the gate's findings

- **D1:** settled both ways, with tests of both routes. **D2:** settled as suggested. **D3:** nobody waits for it, and an error is a warning in the console. **D4:** fixed. **D5:** see WP-022 above. **D6:** the text of rules-spec §8 is corrected, and see reading 8. **D7:** tests for all four.

### What became of the gate of Q51 and Q54

- **D3:** by a player's doing alone, one unit of an actor joins, whatever the order (orchestrator, 2026-12-22). See reading 12. The notice for the GM (`Turn.NotLetIn`) names the new reason.

### What became of the second look

- **E1:** the fight's record decides who takes part, on every client and also when no GM was there to see the change. Since Q51 it also remembers for whom each token stood. Nothing is put back: linked again, the token is who it was, with the turn it had. `actorId` is the same case.
- **E2:** a player's own joining does not count while the unit is in another running fight, so there is nothing to be stuck in. When a GM has put a unit into two running fights, the refusal says so and names both ways out (`Turn.SeveralFights`).
- **E3:** `endFight` goes by the combatants and by `members`. **E5:** only the active GM's page takes notes. **E4:** accepted as it is.

### Steps for Foundry (C1 to C14)

A world with this system, a GM, one player, and if possible a second GM and a second player, in separate browser profiles. `npm run build`, restart the world, paste the script on every page, again after each reload. English first.

1. GM: `await wp016.setup(game.users.getName("<player>").id)`, with a second player's id as second argument if there is one. Expect the first row of the table: state only. Open the combat tracker on every page.
2. **C1:** on every page `wp016.watch()`; GM: `rows = await wp016.rounds()`. Expect the table: name of the step, state, what the page saw written, what it said. Then compare `JSON.stringify(wp016.watched)` of all pages: a page may see a state in between that another skips, but the last ten must agree. Then GM: `await wp016.end()`: the last lines. No console error or deprecation warning from the system.
3. **C2:** with a second GM connected, `cleanup()`, `setup()` and C1 again. `game.messages` has two cards of type `condition`, one for each goblin, and `G1` goes 2, 1, 0. Then the active GM logs out in the middle of a turn; the other ends it and takes the next.
4. **C3:** `cleanup()`, `setup()`; the GM starts the fight with the tracker's button. Player: "Take turn" stands at H1 and H2 (and M1 if owned), nowhere else. Take it, end it with Foundry's button, and see the GM's page agree. During the GM's turn for A1 the player's buttons are gone or refused with a text. Cancel one's own turn. With a second player: `wp016.take("M1")` as the first is refused ("You may not act for this document").
5. **C4:** during A1's turn, player: `wp016.use("H1", "power")` is refused, `wp016.use("H1", "react")` works once and is refused the second time. The same with the client in Portuguese.
6. **C5:** GM: `wp016.token("A2").update({ name: "Zorvath", hidden: true })`, then `wp016.take("A2")` when the hostile side goes. Player: no "Zorvath" in tracker, chat or `document.body.innerHTML`; no card. GM: the card with the name. Player: `wp016.use("H1", "power")` says that it is another unit's turn, without a name.
7. **C6:** in a running turn reload each page and compare `wp016.state()`. On the GM's page: `const q = "animaprime-reboot.endTurn", id = foundry.utils.randomID(), data = { combat: wp016.fight.uuid, step: wp016.fight.system.step }; await game.user.query(q, { id, data })`; note `id` and `data`, reload, ask the same again: an answer with `value`, state as before.
8. **C7:** player: `wp016.fight.update({ round: 1e9, turn: 3 })`: no page hangs, `wp016.state()` on every page is as before within a moment, and A1 still has its effect "WP016 lasting". `wp016.fight.update({ "system.round": 9 })`: an error of missing permission.
9. **C8:** two GMs with the tracker open press _End turn_ as close together as they can, several times: never two turns ended by one pair; the later one reads "The fight has moved on in the meantime".
10. **C10, knocked out:** GM: `wp016.token("M1").actor.update({ "system.health.value": 3 })`. In H1's turn, player: `wp016.use("H1", "power", "M1")` is refused, `wp016.use("H1", "raise", "M1")` works; `wp016.use("M1", "react")` is refused. The same in Portuguese ("a nocaute").
11. **C11, leaving a fight:** in a turn of the GM's, player: `rows = await wp016.leave()`. Expect: "power" refused as another unit's turn, "react" works. The GM's `wp016.fight.system.members` still has five entries at the end. Then the GM runs `wp016.leave()`: "power" and "react" are refused, for cards are used in a fight only. Added again by the GM, H1 and H2 act from the next round on.
12. **C12, another being:** in a running fight, after H1 has acted, player: `await wp016.token("H1").update({ actorLink: false })`. The GM reads that H1 takes no part. Player: `wp016.take("H1")`, `wp016.use("H1", "turn")` and `wp016.use("H1", "react")` are refused with that reason, and the tracker has no button at H1. The same after `await wp016.combatant("H1").delete()` and `await wp016.join("H1")`. `await wp016.token("H1").update({ actorLink: true })`: `wp016.take("H1")` says that it has already acted. With a second character of the player's, `update({ actorId })` to it and back: the same. GM: `await wp016.combatant("M1").delete()`, then `await wp016.join("M1")`: M1 is gone from those who may go, and back in the next round. No console error.
13. **C13, a second fight:** GM: a second encounter with A1 in it, begun with the tracker's button. Player: adds H1 to it with the token's own controls, or `game.combats.get("<id>").createEmbeddedDocuments("Combatant", [{ tokenId: wp016.id("H1"), sceneId: wp016.id("scene"), actorId: wp016.id("hero") }])`. In H1's turn in the first fight `wp016.use("H1", "power")` works, before and after the player takes it out of the second. In the second `game.combats.get("<id>").system.members` has only A1, and the GM reads that H1 takes no part.
14. **C14, a late unit:** a new `setup()`, with the player's id in both places, so that M1 is the player's, and the GM starts the fight. GM: `await wp016.combatant("M1").delete()`. Player, in H1's turn: `await wp016.join("M1")`. No notice for the GM, whose `wp016.fight.system.turn.joined` names M1. The turn goes on, and H1 can end it. Player: `wp016.take("M1")` between turns and `wp016.use("M1", "react")` in A1's turn are refused, for it acts from the next round on; `wp016.use("H1", "power", "M1")` in H1's turn works. After `nextRound` by the GM, `wp016.take("M1")` works. The refusal once more in Portuguese. Then the dice: a character of the player's that has not been in this fight, with 5 strike dice and no action dice; the player adds its token to the fight. Its action dice are at the maximum and its strike dice at 0, on every page. Spend an action die; the player, then the GM, takes the combatant out and adds it again: nothing comes back. Last, another such character with two linked tokens: the player unlinks one and adds it, then adds the other. Only the first takes part, and the GM reads that the other does not. The GM takes the other out and adds it: now it does.
15. **C9:** end the fight with Foundry's button: it asks. `wp016.nums("A1")` is all 0, its effect "WP016 rest" is still there, the conditions are not.
16. Deleted token (I19): GM deletes the token of A2 during its turn. The turn ends, on every page; note whether Foundry removes the combatant by itself.
17. GM: `await wp016.cleanup()`.

The state reads: round, who acts or which side chooses; who may go; order; Foundry's round, turn and combatant.

```
0 nobody chooses; free ; order H1,H2,M1,AL,A1,A2,G1,G2; core 0 null -
H1 power | 0 nobody chooses; free ; order H1,H2,M1,AL,A1,A2,G1,G2; core 0 null - | Cards are used in a fight only. Outside one, use traits and skills.
H1 luck | 0 nobody chooses; free ; order H1,H2,M1,AL,A1,A2,G1,G2; core 0 null - | createChatMessage 1
startCombat | 1 friendly chooses; free H1,H2,M1; order H1,H2,M1,AL,A1,A2,G1,G2; core 1 null - | updateActor 5 | updateCombat 1
H1: 0 4 2 0 1 1 0 | A1: 0 4 - 0 1 1 0 burning doomed | G1: 2
H1 power | 1 friendly chooses; free H1,H2,M1; order H1,H2,M1,AL,A1,A2,G1,G2; core 1 null - | Nobody has taken the turn yet. A unit has to take it first.
take A1 | 1 friendly chooses; free H1,H2,M1; order H1,H2,M1,AL,A1,A2,G1,G2; core 1 null - | The other side goes now.
take AL | 1 friendly chooses; free H1,H2,M1; order H1,H2,M1,AL,A1,A2,G1,G2; core 1 null - | Allies go after the players' characters.
take H2 | 1 H1 acts; free ; order H1,H2,M1,AL,A1,A2,G1,G2; core 1 0 H1 | updateCombat 1
H1 power | 1 H1 acts; free ; order H1,H2,M1,AL,A1,A2,G1,G2; core 1 0 H1 | createChatMessage 1
H1 turn | 1 H1 acts; free ; order H1,H2,M1,AL,A1,A2,G1,G2; core 1 0 H1 | createChatMessage 1 | updateCombat 1
H1 turn | 1 H1 acts; free ; order H1,H2,M1,AL,A1,A2,G1,G2; core 1 0 H1 | WP016 turn was already used in this turn as often as it may be: 1.
H1 fight | 1 H1 acts; free ; order H1,H2,M1,AL,A1,A2,G1,G2; core 1 0 H1 | createChatMessage 1 | updateCombat 1
M1 power | 1 H1 acts; free ; order H1,H2,M1,AL,A1,A2,G1,G2; core 1 0 H1 | It is another unit's turn. Only reactions can be used now.
previousTurn | 1 friendly chooses; free H1,H2,M1; order H1,H2,M1,AL,A1,A2,G1,G2; core 1 null - | updateCombat 1
take H1 | 1 H1 acts; free ; order H1,H2,M1,AL,A1,A2,G1,G2; core 1 0 H1 | updateCombat 1
H1 turn | 1 H1 acts; free ; order H1,H2,M1,AL,A1,A2,G1,G2; core 1 0 H1 | createChatMessage 1 | updateCombat 1
nextTurn | 1 hostile chooses; free A1,A2; order H1,H2,M1,AL,A1,A2,G1,G2; core 1 null - | updateCombat 1
take A1 | 1 A1 acts; free ; order H1,H2,A1,M1,AL,A2,G1,G2; core 1 2 A1 | createChatMessage 1 | deleteActiveEffect 1 | updateActor 1 | updateCombat 1
A1: 0 4 - 2 1 1 0 doomed | A2: 0 4 - 0 1 1 0 burning doomed
H1 react | 1 A1 acts; free ; order H1,H2,A1,M1,AL,A2,G1,G2; core 1 2 A1 | createChatMessage 1 | updateCombat 1
H1 react | 1 A1 acts; free ; order H1,H2,A1,M1,AL,A2,G1,G2; core 1 2 A1 | WP016 react was already used in this round as often as it may be: 1.
previousTurn | 1 hostile chooses; free A1,A2; order H1,H2,M1,AL,A1,A2,G1,G2; core 1 null - | updateCombat 1
take A1 | 1 A1 acts; free ; order H1,H2,A1,M1,AL,A2,G1,G2; core 1 2 A1 | updateCombat 1
A1: 0 4 - 2 1 1 0 doomed
hide A1 | 1 friendly chooses; free M1; order H1,H2,A1,M1,AL,A2,G1,G2; core 1 null - | updateCombat 1
reveal A1 | 1 friendly chooses; free M1; order H1,H2,A1,M1,AL,A2,G1,G2; core 1 null -
take M1 | 1 M1 acts; free ; order H1,H2,A1,M1,AL,A2,G1,G2; core 1 3 M1 | updateCombat 1
nextTurn | 1 hostile chooses; free A2; order H1,H2,A1,M1,AL,A2,G1,G2; core 1 null - | updateCombat 1
take A2 | 1 A2 acts; free ; order H1,H2,A1,M1,A2,AL,G1,G2; core 1 4 A2 | createChatMessage 1 | updateActor 1 | updateCombat 1
A2: 0 4 - 3 1 1 0 burning doomed
A2 friendly | 1 A2 acts; free ; order H1,H2,A1,M1,A2,AL,G1,G2; core 1 4 A2 | updateCombat 1
nextTurn | 1 friendly chooses; free AL; order H1,H2,A1,M1,A2,AL,G1,G2; core 1 null - | updateCombat 1
take AL | 1 AL acts; free ; order H1,H2,A1,M1,A2,AL,G1,G2; core 1 5 AL | updateCombat 1
nextTurn | 2 friendly chooses; free H1,H2,M1; order H1,H2,M1,A2,AL,A1,G1,G2; core 2 null - | updateActor 1 | updateCombat 1 | The goal G1 is looming. Rounds left: 1.
G1: 1
A2 hostile | 2 friendly chooses; free H1,H2,M1; order H1,H2,M1,A2,AL,A1,G1,G2; core 2 null -
M1 falls | 2 friendly chooses; free H1,H2; order H1,H2,M1,A2,AL,A1,G1,G2; core 2 null - | updateActor 1
nextRound | 3 friendly chooses; free H1,H2; order H1,H2,M1,AL,A1,A2,G1,G2; core 3 null - | updateActor 1 | updateCombat 1 | The looming goal G1 has expired.
G1: 0
previousRound | 3 friendly chooses; free H1,H2; order H1,H2,M1,AL,A1,A2,G1,G2; core 3 null - | ANIMAPRIME.Turn.NoWayBack
take H1 | 3 H1 acts; free ; order H1,H2,M1,AL,A1,A2,G1,G2; core 3 0 H1 | updateCombat 1
H1 power M1 | 3 H1 acts; free ; order H1,H2,M1,AL,A1,A2,G1,G2; core 3 0 H1 | A target is knocked out. Only a card that can bring back the knocked out can be aimed at it.
H1 raise M1 | 3 H1 acts; free ; order H1,H2,M1,AL,A1,A2,G1,G2; core 3 0 H1 | createChatMessage 1
M1 react | 3 H1 acts; free ; order H1,H2,M1,AL,A1,A2,G1,G2; core 3 0 H1 | This unit is knocked out, so it cannot use cards.
H1 strike A2 | 3 H1 acts; free ; order H1,H2,M1,AL,A1,A2,G1,G2; core 3 0 H1 | createChatMessage 1 | updateActor 2
A2 falls | 3 H1 acts; free ; order H1,H2,M1,AL,A1,A2,G1,G2; core 3 0 H1 | updateActor 1
commit | 3 H1 acts; free ; order H1,H2,M1,AL,A1,A2,G1,G2; core 3 0 H1 | A2 was knocked out in the meantime and takes nothing from this roll. | fallen
wrong round and turn | 3 H1 acts; free ; order H1,H2,M1,AL,A1,A2,G1,G2; core 3 0 H1 | updateCombat 2
A1 effects: WP016 doom,WP016 rest,WP016 lasting
[
  'H1: 0 0 0 0 0 0 0; effects 0',
  'M1: 0 0 0 0 0 0 3; effects 0',
  'A1: 0 0 - 0 0 0 0; effects 1',
  'A2: 0 0 - 0 0 0 3; effects 1'
]
```

```js
globalThis.wp016 = {
  id: (name) => `wp016${name}`.padEnd(16, "0"),
  names: ["H1", "H2", "M1", "AL", "A1", "A2", "G1", "G2"],
  /** GM. The ids of the players that own the hero and the mate. Ids are fixed, so every page finds what is made here. */
  async setup(first, second = first) {
    const { id } = this,
      img = "icons/svg/sword.svg";
    const card = (name, type, times = null, per = "turn", more = {}) => ({
      _id: id(name),
      name: `WP016 ${name}`,
      type,
      img,
      system: { cost: 0, useLimit: { times, per }, ...more },
    });
    const system = {
      defense: 3,
      strikeDice: 5,
      chargeDice: 4,
      threatDice: 1,
      edgeDice: 1,
      guardDice: 1,
      health: { value: 0, max: 3 },
      counter: { value: 2, name: "Rage" },
    };
    const effect = (name, statuses = []) => ({ _id: id(name), name: `WP016 ${name}`, img, statuses });
    const lasting = { ...effect("lasting"), duration: { value: 5, units: "rounds" } };
    const actor = (name, type, more, actorLink = true, disposition = 1) => ({
      _id: id(name),
      name: `WP016 ${name}`,
      type,
      img,
      system,
      prototypeToken: { actorLink, disposition },
      ...more,
    });
    const token = (name, of, x, actorLink = true, disposition = 1) => ({
      _id: id(name),
      name,
      actorId: id(of),
      actorLink,
      disposition,
      x: 100 * x,
      y: 100,
      texture: { src: img },
    });
    await Actor.implementation.createDocuments(
      [
        actor("hero", "character", {
          ownership: { default: 0, [first]: 3 },
          system: { ...system, actionDice: 0, actionDiceMax: 2, reroll: 1 },
          items: [
            card("power", "power"),
            card("turn", "power", 1),
            card("fight", "power", 1, "fight"),
            card("react", "reaction", 1, "round"),
            card("strike", "strike"),
            card("raise", "power", null, "turn", { raisesFallen: true }),
          ],
        }),
        actor("mate", "character", {
          ownership: { default: 0, [second]: 3 },
          items: [card("power", "power"), card("react", "reaction")],
        }),
        actor("pal", "ally"),
        actor(
          "gob",
          "adversity",
          {
            items: [card("power", "power")],
            effects: [effect("burn", ["burning"]), effect("doom", ["doomed"]), effect("rest"), lasting],
          },
          false,
          -1,
        ),
        actor("gate", "goal", { system: { difficulty: 4, progressDice: 1, looming: true, loomingTurns: 2 } }),
      ],
      { keepId: true },
    );
    const tokens = [
      token("H1", "hero", 1),
      token("H2", "hero", 2),
      token("M1", "mate", 3),
      token("AL", "pal", 4),
      token("A1", "gob", 5, false, -1),
      token("A2", "gob", 6, false, -1),
      token("G1", "gate", 7),
      token("G2", "gate", 8),
    ];
    await Scene.implementation.createDocuments([{ _id: id("scene"), name: "WP016", active: true, tokens }], {
      keepId: true,
      keepEmbeddedIds: true,
    });
    return this.gather();
  },
  /** GM: a new fight with everybody in it, not begun. */
  async gather() {
    await Combat.implementation.create({ _id: this.id("combat"), active: true }, { keepId: true });
    await this.join(...this.names);
    return this.state();
  },
  get fight() {
    return game.combats.get(this.id("combat"));
  },
  token(name) {
    return game.scenes.get(this.id("scene")).tokens.get(this.id(name));
  },
  combatant(name) {
    return this.fight.combatants.get(this.id(name));
  },
  /** GM: every die shows this; without a number, chance again. */
  face(value) {
    this.chance ??= CONFIG.Dice.randomUniform;
    CONFIG.Dice.randomUniform = value ? () => 1 - (value - 0.5) / 6 : this.chance;
  },
  /** Round, who acts or which side chooses, who may go, the order, and Foundry's own round, turn and combatant. */
  state() {
    const { fight } = this;
    if (!fight) return "no fight";
    const { actingUnit, choosingSide, round, turn, turns, combatant } = fight;
    const free = this.names.filter((name) =>
      fight.unitsToGo.includes(fight.combatants.get(this.id(name)) && this.unitId(name)),
    );
    const now = actingUnit ? `${actingUnit.token.name} acts` : `${choosingSide ?? "nobody"} chooses`;
    return `${fight.system.round} ${now}; free ${free.join()}; order ${turns.map(({ token }) => token.name).join()}; core ${round} ${turn} ${combatant?.token.name ?? "-"}`;
  },
  unitId(name) {
    const { actor, actorLink } = this.token(name);
    return actorLink ? game.actors.get(actor.id).uuid : actor.uuid;
  },
  /** Strike, charge, focus, threat, edge, guard, wounds, conditions; of the goal the rounds left. */
  nums(name) {
    const { type, system: s, statuses } = this.token(name).actor;
    if (type === "goal") return `${s.loomingTurns}`;
    return [
      s.strikeDice,
      s.chargeDice,
      s.actionDice ?? "-",
      s.threatDice,
      s.edgeDice,
      s.guardDice,
      s.health.value,
      ...statuses,
    ].join(" ");
  },
  /** One step: what it said, what this page saw being written, and the state after it. */
  async step(name, run) {
    const seen = {},
      said = [],
      hooks = [],
      { warn, info } = ui.notifications;
    for (const hook of ["updateCombat", "updateActor", "createChatMessage", "deleteActiveEffect"])
      hooks.push([
        hook,
        Hooks.on(hook, () => {
          seen[hook] = (seen[hook] ?? 0) + 1;
        }),
      ]);
    for (const [kind, tell] of Object.entries({ warn, info }))
      ui.notifications[kind] = function (text, ...rest) {
        said.push(text);
        return tell.call(this, text, ...rest);
      };
    try {
      await run();
      await new Promise((resolve) => setTimeout(resolve, 300));
    } finally {
      Object.assign(ui.notifications, { warn, info });
      for (const [hook, number] of hooks) Hooks.off(hook, number);
    }
    const row = [
      name,
      this.state(),
      ...Object.entries(seen)
        .map((one) => one.join(" "))
        .sort(),
      ...said,
    ].join(" | ");
    console.log(row);
    return row;
  },
  take(name) {
    return this.step(`take ${name}`, () =>
      this.fight.constructor.ask("takeTurn", { combatant: this.combatant(name).uuid }),
    );
  },
  /** startCombat, nextTurn (ends the turn), previousTurn (cancels it) or nextRound, as Foundry's own buttons do. */
  press(button) {
    return this.step(button, () => this.fight[button]());
  },
  use(name, card, ...aimed) {
    const token = this.token(name),
      targets = aimed.map((one) => this.token(one)),
      choices = { targets: aimed.map(() => ({})) };
    return this.step([name, card, ...aimed].join(" "), () =>
      game["animaprime-reboot"].useItem(token.actor.items.get(this.id(card)), { token, targets, choices }),
    );
  },
  luck(name) {
    const token = this.token(name);
    return this.step(`${name} luck`, () => game["animaprime-reboot"].rollLuck(token.actor, { token }));
  },
  /** Commits the last card that waits, as its button does, and tells what became of its first target. */
  async commit() {
    const message = game.messages.contents.findLast(({ system }) => system.state === "pending"),
      { uuid, system } = message;
    const row = await this.step("commit", () =>
      this.fight.constructor.ask("commitCard", { message: uuid, rerolls: system.rerolls }),
    );
    return `${row} | ${message.system.targets[0].skipped ?? "applied"}`;
  },
  /** A player, in a fight: takes the own hero out, tries its cards, and brings it back. */
  async leave() {
    const names = ["H1", "H2"],
      rows = [];
    rows.push(
      await this.step("leave", () =>
        this.fight.deleteEmbeddedDocuments(
          "Combatant",
          names.map((name) => this.id(name)),
        ),
      ),
    );
    for (const card of ["power", "react"]) rows.push(await this.use("H1", card));
    rows.push(await this.step("return", () => this.join(...names)));
    return rows;
  },
  join(...names) {
    const combatants = names.map((name) => ({
      _id: this.id(name),
      tokenId: this.id(name),
      sceneId: this.id("scene"),
      actorId: this.token(name).actorId,
    }));
    return this.fight.createEmbeddedDocuments("Combatant", combatants, { keepId: true });
  },
  /** GM: two rounds. Compare the rows with the table. */
  async rounds() {
    const rows = [],
      add = async (row) => rows.push(await row),
      note = (...names) => rows.push(names.map((name) => `${name}: ${this.nums(name)}`).join(" | "));
    await add(this.use("H1", "power"));
    await add(this.luck("H1"));
    await add(this.press("startCombat"));
    note("H1", "A1", "G1");
    await add(this.use("H1", "power"));
    for (const name of ["A1", "AL", "H2"]) await add(this.take(name));
    for (const card of ["power", "turn", "turn", "fight"]) await add(this.use("H1", card));
    await add(this.use("M1", "power"));
    await add(this.press("previousTurn"));
    await add(this.take("H1"));
    await add(this.use("H1", "turn"));
    await add(this.press("nextTurn"));
    this.face(6);
    await add(this.take("A1"));
    note("A1", "A2");
    await add(this.use("H1", "react"));
    await add(this.use("H1", "react"));
    await add(this.press("previousTurn"));
    await add(this.take("A1"));
    note("A1");
    await add(this.step("hide A1", () => this.combatant("A1").update({ hidden: true })));
    await add(this.step("reveal A1", () => this.combatant("A1").update({ hidden: false })));
    await add(this.take("M1"));
    await add(this.press("nextTurn"));
    this.face(3);
    await add(this.take("A2"));
    note("A2");
    await add(this.step("A2 friendly", () => this.token("A2").update({ disposition: 1 })));
    await add(this.press("nextTurn"));
    await add(this.take("AL"));
    await add(this.press("nextTurn"));
    note("G1");
    await add(this.step("A2 hostile", () => this.token("A2").update({ disposition: -1 })));
    await add(this.step("M1 falls", () => this.token("M1").actor.update({ "system.health.value": 3 })));
    await add(this.press("nextRound"));
    note("G1");
    await add(this.press("previousRound"));
    await add(this.take("H1"));
    for (const [card, ...aimed] of [
      ["power", "M1"],
      ["raise", "M1"],
    ])
      await add(this.use("H1", card, ...aimed));
    await add(this.use("M1", "react"));
    await add(this.use("H1", "strike", "A2"));
    await add(this.step("A2 falls", () => this.token("A2").actor.update({ "system.health.value": 3 })));
    await add(this.commit());
    await add(this.step("wrong round and turn", () => this.fight.update({ round: 1e9, turn: 5 })));
    rows.push(
      `A1 effects: ${this.token("A1")
        .actor.effects.map(({ name }) => name)
        .join()}`,
    );
    this.face();
    return rows;
  },
  /** GM: ends the fight without Foundry's question. */
  async end() {
    await this.step("end", () =>
      this.fight.constructor.ask("endFight", { combat: this.fight.uuid, step: this.fight.system.step }),
    );
    return ["H1", "M1", "A1", "A2"].map(
      (name) => `${name}: ${this.nums(name)}; effects ${this.token(name).actor.effects.size}`,
    );
  },
  /** Every page: writes down each state of the fight that it sees. `watched` has to be the same on all pages. */
  watch() {
    this.watched = [];
    for (const [hook, number] of this.hooks ?? []) Hooks.off(hook, number);
    this.hooks = ["updateCombat", "updateCombatant", "deleteCombatant"].map((hook) => [
      hook,
      Hooks.on(hook, () => {
        this.watched.push(this.state());
      }),
    ]);
  },
  /** GM. */
  async cleanup() {
    this.face();
    await this.fight?.delete();
    await ChatMessage.implementation.deleteDocuments(
      game.messages.filter(({ system }) => String(system?.unit).includes("wp016")).map(({ id }) => id),
    );
    await game.scenes.get(this.id("scene"))?.delete();
    await Actor.implementation.deleteDocuments(["hero", "mate", "pal", "gob", "gate"].map(this.id));
  },
};
```

---

## Gate

**Verdict on the code of `7514867`: pass with follow-ups** (lead-quality, 2026-12-22). D1 and D2 have to be settled before the package is accepted; they fit into the follow-up commit. C1 to C9 are open: nothing here was seen in Foundry. The owner's four questions are not counted, nor the two behaviours being changed after Q47 to Q50 (cards outside a fight, units with all wounds taken).

**Checks run**, in a scratch clone of `7514867`

| Check | Result |
| --- | --- |
| `npm run check` and `build:prod` | pass; 59,598 bytes for everyone (limit 60,000), `gm.mjs` 19,181 (limit 25,000) |
| Installed client classes of 14.371 in Node, imitation server: 2 × 1,200 random steps by a GM and two players, with units hidden, removed, put back, defeated, healed, changing side, and Foundry's `round` and `turn` written at random | no unit acts twice in a round, nobody moves another's turn, no refusal writes, the fight is always settled, the marker always on the acting unit, at most 2 requests for one step: no loop. A fault put in on purpose is seen |
| Every query twice through the bare handlers, past the memory of ids | the second time nothing is written; `endFight` is refused, as documented |
| Use limits: refused, waiting, rerolled, committed, cancelled, used by the other token, three at once | counted once, never for a refusal; per turn, round and fight right |
| Hidden acting unit | no name in the card, card for the GMs only, no row for the player, refusals name nobody |
| Reload in a running turn | order, marker and turn as before |
| 25 mutations | 4 not noticed, see D7 |

**Defects**

- **D1 (medium): a player can take their unit out of the fight, and with it out of the turn gate.** `src/net/turn-gate.mjs:12`, `mayActNow`. Foundry lets an owner delete and create a combatant (`common/documents/combatant.mjs`, `OWNER`; the server asks nothing more). Player, in the console: deletes the own combatants, uses any card out of turn and a "once per turn" card twice, puts them back, and takes the turn as usual. Reproduced. The new rule "cards only in a fight" should close this way: to be checked with the follow-up. It leaves a narrower one: with a second fight running, the player adds the own unit there, takes its turn there, and the gate passes, because one fight that allows it is enough. Reproduced too. Suggestion: write down in `combat.system`, which players cannot change, who is in the fight; or refuse as soon as one running fight says no.
- **D2 (medium): what a player writes into `round` has lasting effects before it is put right.** `src/animaprime.mjs` (`expiryAction = "delete"`) and `src/documents/combat.mjs`, which keeps Foundry's `_manageTurnEvents`. Player: `combat.update({ round: 9 })`. The numbers are right again at once, but the GM's client has already walked through the rounds and **deleted every effect with a duration in rounds or turns**, on both sides. Reproduced with a 3-round effect. A large number also keeps the GM's page busy: 100,000 took 4.5 s, and it grows with the number. Suggestion: override `_manageTurnEvents` and do nothing while `round` and `turn` are not those of `mirrorOf`.
- **D3 (low): `tellEffects` waits for the server without a deadline, after the move is written.** `src/net/fight.mjs`, `finishTurn`, `startFight`, `takeTurn`. If it fails, the asker reads "failed" though the turn was taken; if it never answers, the queue stands still for everybody, which README.md rules out for anything but `applyChanges`. Both reproduced with a registry that throws or hangs. Suggestion: do not wait for it, and catch.
- **D4 (low): Foundry's "next up" sound goes by the list.** `Combat#nextCombatant` takes the first row while a side chooses: whoever acted first is told "next up" after every turn. Only with a combat theme chosen; the default is none. Suggestion: `nextCombatant` answers null.
- **D5 (low): durations in turns count rows, not turns.** The index jumps over second tokens and goes back while a side chooses: an effect of 3 turns given in H1's turn went from 3 to 1, back to 3, and ended as the second turn after it began. For WP-022: rounds only, or an own count.
- **D6 (low): the end of a fight and beings outside of it.** Effects on goals are deleted, though rules-spec §8 says that goals are not touched (the old system deleted them too: change the text or the code). A unit that is also in another running fight loses its pools and conditions there.
- **D7 (tests):** not noticed are: cancelling while a side chooses forgets all uses; the watch ignores `actorId` and `actorLink`; a wrong `round` alone is not put right; `useItem` no longer asks `mayActNow` before the dialog.

**Not verified:** everything in Foundry (C1 to C9, and K15 to K17 of WP-014): real permissions of the server, a second GM and page, tracker and buttons, sound, Portuguese on screen. Two GMs were only read in the code: the step refuses the later one.

### Second look, at `43a5e86`

**Verdict: pass with follow-ups** (lead-quality, 2026-12-22). D1 to D7 are settled, and Q47 to Q50 are built as the specification says. E1 is a new way around the turn order, of the kind of D1, that I missed at the first gate; it was there already. C1 to C11 are open.

| Checked again | Result |
| --- | --- |
| **D1, first route:** the player takes out both combatants, while a side chooses, during another's turn and in the own turn | cards out of turn refused, the reaction works once per round, "once per turn" does not work again, no second turn after coming back |
| **D1, second route:** the player joins a second running fight and takes the turn there | refused in the first fight |
| **D2:** `round` 9, 2, 0 and a thousand million, `turn` wrong | put right at once, no effect lost, and durations in rounds still end when they should |
| **D3, D4, D6, D7** | the turn is taken and the queue goes on when the effects fail or hang; no "next up"; the running fight keeps its pools; the four mutations are caught |
| Random fights, 3 × 1,200 steps, players now taking out their own combatants | no alarm, `members` right after every step |
| Q47 to Q50: a second implementation of the numbers with knocked-out targets, 2 × 20,000 runs, against `action-logic.mjs` | equal. Two faults put in on purpose are seen |
| 30 mutations of the follow-up | all caught, but for `watchTurns()` in the entry (F4 of WP-017) |

**Defects**

- **E1 (medium): a player unlinks the own token and gets another turn.** `src/documents/units.mjs`, `makeUnit`: the unit's id is the uuid of the token's actor. `token.update({ actorLink: false })` makes it another being: it has not acted in this round, its limits per turn start again, and its pools are a fresh copy. Linking it again brings the old one back. Reproduced: H1 acts, unlinks, takes a second turn in round 1 and uses a "once per turn" card a second time. An owner may write that field: Foundry's server asks nothing more (`dist/database/documents/token.mjs`, read), and for trusted players it is a tick in the token's window. `actorId` should do the same with a second actor of the player's, not tried. Suggestion: a being that appears because a token changed takes over the turn and the uses of the one before, or the GM's client puts the field back during a fight when no GM changed it.
- **E2 (low): who leaves a second fight by themselves is stuck.** A player adds the own unit to a second running fight and takes it out again. It stays a member there, so its cards are refused in its own turn in the first fight, with the text that nobody has the turn. The GM sees no row to remove: they have to add the unit there and take it out. Reproduced. At least the text should name the other fight.
- **E3 (low): the end of a fight forgets members without a combatant.** `endFight` goes by `beingsIn(fight)`, not by `members`: a unit whose player took it out keeps all its pools (3 edge dice, seen) and, by the code, its conditions.
- **E4 (low): the defeat mark is a shield now.** A player may write `defeated` on the own combatant. Since Q49 every card aimed at it is then refused; taken off before the own turn, it costs nothing. Reproduced. Reading 7 names only the taking off. It is no more than a player can do with the wounds on the own sheet, so a sentence for the GM may be enough.
- **E5 (low): a second GM's page remembers removed units for ever.** `src/net/turn-watch.mjs`, `taken`: filled on every GM's page, emptied only by the active one. When that page takes over, units removed long ago are struck from `members`, also one that a GM has put back and whose player has taken it out since. Reproduced. Suggestion: note them only where `isActiveGM`.

**Not verified:** everything in Foundry (C1 to C11, K15 to K17 of WP-014). Deleting "as a player" was imitated by the user id in the server's answer.
