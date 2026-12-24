# Rules specification

The game rules **as the legacy system implements them**, written so they can be re-implemented as pure functions in `src/rules/` and verified by unit tests. Where the legacy code and the author's README disagree, or the code looks unintentional, the item is listed under [Open questions](#10-open-questions) and must be settled with the game's author before it is implemented. Until then, port the legacy behaviour and mark the test `// legacy behaviour, see Qn`.

Status column: ✅ implemented and tested in `src/rules` · ⬜ not yet.

Terminology: _unit_ = character, NPC or vehicle. An _ally_ is an NPC on the side of the players, an _adversity_ any other NPC (Q73). _Owner_ = the unit using an action. A die **succeeds** on 3+ unless stated otherwise. **Focus dice** are called `actionDice` in the data.

---

## 1. Dice pools on a unit

| Pool | Field | Gained | Spent / lost |
| --- | --- | --- | --- |
| Strike | `strikeDice` | maneuvers (strike gains); supportive style from an ally | added to strikes/achievements, up to the action's SDL; reset to 0 when the unit is wounded (Q37) |
| Charge | `chargeDice` | maneuvers (charge gains); vehicles start combat at `chargeDiceMax` | action `cost` |
| Focus | `actionDice` (characters only) | refills to `actionDiceMax` at combat start and by _Focus Mind_ | up to 2 per strike/achievement |
| Threat | `threatDice` | being struck without being wounded; several conditions and styles | reset to 0 when the unit is wounded, and at combat start/end |
| Rerolls | `reroll` (characters, vehicles) | granted by the GM | one per reroll |
| Edge | `edgeDice` | cards | **all** of it goes into the unit's next maneuver, strike or advancing achievement; reset to 0 when wounded (Q37) and when the fight ends |
| Guard | `guardDice` | cards | **all** of it removes dice from the next strike against the unit; reset to 0 when wounded (Q37) and when the fight ends |
| Counter | `counter.value` | whatever the GM's cards count; the GM names it (`counter.name`) | cards; reset to 0 when wounded (Q37) and when the fight ends. The name stays |

**A wound takes all momentum** (Q37), whatever causes it, a strike or a card, and whatever the type of the unit: threat and strike dice go to 0, every condition ends (Q3), and the counter, edge dice and guard dice go to 0 too. Charge, focus and rerolls stay. The strike that wounds first uses up the victim's guard dice, as any strike does. What a card gives after the wound, in the same action, stays. The unit that wounds loses nothing by it. ✅ `wounds.mjs`, applied by strikes and by the scripts of cards.

**Edge and guard dice** (Q40) exist only through cards: units start without any and no action of the basic packs but _Attack Support_ gives some. Neither is chosen by the player: the next roll that takes them takes them all, wanted or not. Skill checks do not take edge dice, and a hampering achievement neither uses nor spends them (Q38). Guard dice are used up by one strike even if there were fewer dice to remove. In a strike at several targets each target uses its own.

Goals have `progressDice` against `difficulty` in the role threat plays against defense.

## 2. Skill checks ✅ `skill.mjs`

- Pool: the trait's `rating`; **2 dice** if the character has no fitting trait (Generic Roll); **+1** with help.
- The GM sets the difficulty: 3 regular, 4 hard, 5 very hard, 6 near impossible. A die succeeds at `>= difficulty`.
- Outcome: 0 successes failure · 1 partial · 2+ success · **three or more sixes** critical (see Q1).
- No turn, combat or resource requirement.

**Roll without a sheet** ✅ `src/net/check-logic.mjs` (owner, 2026-12-24; WP-040): a GM names who rolls, for what, 1 to 50 dice and the difficulty. The outcome is that of a check; it changes nothing and cannot be rolled again.

**Luck roll** ✅ `luck.mjs` (owner, 2026-12-22; new, the old system had none; Q41): for events that come purely from chance. One die: **1 to 3 is negative, 4 to 6 positive**. It costs nothing and changes nothing on any sheet; nothing adds dice to it, it cannot be rolled again, and it needs no turn. Units roll it, goals do not.

## 3. Maneuvers ✅ `maneuver.mjs`

- Notation `"<N>d"`. Pool = N, **+2** reckless style, **+1** quickened, **+1** supported, plus bonus dice from scripts and boosts, plus all the owner's edge dice, rolled in this order. For quickened, supported and dazed, 1 is the rules' own strength (§6). The limit of 200 dice holds here too (§4).
- Each die is looked up in the action's gain table (`r1`…`r6` → fail / strike / charge). There is no 3+ rule here.
- Owner gains the tallied strike and charge dice. Cost is paid when the maneuver is rolled.
- **Only the basic maneuver has styles** (owner, 2026-12-22; a rule the legacy never implemented). Specialized maneuver cards are always _regular_: the choice of style is what keeps the basic maneuver worth using next to them. The system marks that card specifically: one maneuver in each basic pack (_Basic Maneuver_, _Offensive Maneuvers_) carries its own marker. Neither the card's name nor the general `system.basic` flag decides it. ✅ `availableStyles`, field `basicManeuver`. Vehicles do not choose styles, not even with their marked card (Q28).
- **Styles** (characters only; everyone else always uses _regular_):

| Style | Effect | Target required |
| --- | --- | --- |
| regular | — | — |
| aggressive | +1 strike gain | — |
| defensive | one strike gain is voided; owner −1 threat (min 0) | — |
| reckless | +2 dice; owner +1 threat | — |
| cunning | target +1 threat | exactly one adversity or vehicle |
| methodical | goal ±1 progress: + if the goal is on the owner's side, − otherwise (min 0) | exactly one goal |
| supportive | target +1 strike die | exactly one **other** character, ally or vehicle; never the owner itself (Q42) |

- **Dazed** voids one successful die, strike or charge. Dazed and defensive each take the first eligible die in roll order that is not voided yet, dazed first: base dice, then reckless, quickened, supported, bonus and edge ones, which are eligible too (Q2).
- **Supported** is consumed by the roll.

## 4. Strikes ✅ `strike.mjs`, `targets.mjs`

Notation `"<N>d+<M>"`: N ability dice, M flat **success modifier**. M is never negative: a minus is ignored. The legacy dialog lets the player change M for each target when rolling.

**Targets.** Units only, at most `targets` of them (99 is used for "all"), all of one side: characters and allies together, or adversities only, or vehicles only. Ally and adversity are roles that the side gives (Q34, Q73). Several tokens of one linked actor are one target; unlinked copies are each their own.

**Whose side the target is on** (owner, 2026-12-23). ✅ `targets.mjs#isOnWrongSide`. A maneuver, strike, power, reaction or extra defines whether its target is friendly, hostile, or either (`targetSide`; either, unless the GM says so), seen from the unit that uses it, which is friendly to itself. Aimed at anybody else, the card is refused before anything is paid; a goal is on neither side. A maneuver asks for it only when it has a script, as it has no use for a target without one. An achievement is on a goal, and a boost has the targets of the action it goes with. A card that fires by itself is about whoever set it off and does not ask.

**Pool**, built per target and rolled as a single set, in this order:

| Kind | Count |
| --- | --- |
| ability | N, **doubled** if the target is weak to the strike; a script may name another factor, and the larger of the two counts |
| strike | chosen, ≤ min(owner `strikeDice`, action `sdl`) |
| focus | chosen, ≤ min(2, owner `actionDice`); characters only |
| threat | **all** of the target's `threatDice` — always, never optional |
| bonus | chosen in the dialog, plus any from scripts/boosts |
| edge | **all** of the owner's `edgeDice` |
| condition | 1 if the owner is empowered (its strength, §6) |

With several targets, strike and focus dice are one budget shared across them. Edge dice are not shared: they are bonus dice, and bonus dice count for each target, so all of them are rolled against each one and spent once.

**Resistance.** If the target has a resistance item whose _name_ occurs in the strike's damage type (case-insensitive), remove `rating` dice from the **end** of the pool before rolling — i.e. condition dice first, then edge, bonus, threat, focus, strike and ability dice last. Only the first matching resistance counts. It never removes more dice than the pool holds (Q14). A script may ignore points of it, never below 0.

**Guard.** Then the target's `guardDice` remove as many dice from the end of what is left, whatever the damage type (Q40).

**At most 200 dice** are rolled against one target; more are cut from the end after resistance and guard, and the GM is told. This is no rule of the game but a technical limit (`MAX_POOL_DICE`): it keeps a script that multiplies dice from freezing the table. For the same reason the pool lists at most 200 dice removed by resistance and 200 by guard, though all are counted.

**Modifier.** What scripts add goes to M before scaling. A negative sum counts as 0.

**Successes** = dice showing 3+, **−1** if the owner is weakened (its strength, §6; minimum 0), then scaled:

- `scale = 2 ^ (owner.powerScale − target.powerScale)`.
- `successes = floor(successes × scale)`; `modifier = floor(M × scale)`.

**Voided successes.** The successes lost on the way are voided on specific dice, always the last unvoided success in the pool, so natural dice (ability, strike, focus) go last:

1. weakened voids one, or as many as its strength;
2. then, when `scale < 1`, the lower scale voids successes until `floor(remaining × scale)` are left.

So up to equal scale the unvoided successes are exactly `successes`. A higher scale voids nothing.

**Outcome.** With `total = successes + modifier`:

- `total > target.defense` → **hit**: the target takes `1` wound — or `floor(total / defense)` wounds when `scale > 1` — plus the extra wounds of scripts, and loses its threat, strike dice, conditions, counter, edge and guard dice, as after any wound (§1, Q3, Q37).
- otherwise → the target gains **threat** equal to the unvoided successes on natural dice — multiplied by `scale` when `scale > 1` — capped at `floor((abilityDice + 1) × scale)`. `abilityDice` is the number of ability dice rolled: it includes the weakness doubling, excludes resisted dice, and is not lowered by voided successes (Q16). The cap is never below 1, so an unvoided success on a natural die always causes threat, however low the scale (Q25). Threat, bonus, edge and condition dice never generate threat. `defense` is the effective one, with shielded and unguarded (§6). At a higher scale against defense 0 the wounds are without limit; they stop at the unit's maximum.
- No hit and zero `successes` → the strike is a **miss**, and causes no threat (Q13).

Example: a weakened owner rolls ability dice 5, 5, 1 at equal scale and does not hit. The second 5 is voided; the target gains 1 threat.

**Costs:** the strike, focus and edge dice used, and `cost` charge (+1 if hexed). All are paid by the time the roll is made, not when it is applied (Q9).

**Order of an action** (decided by the orchestrator, 2026-12-22; Q9, Q37). Every step works on what the one before it left. ✅ `src/net/action-logic.mjs`; steps 2 and 6 in `src/net/scripted-action.mjs`, the boost's part from `boosts.mjs`.

1. The owner pays the card's charge. Whether it is hexed is read here.
2. What happens _before_ the roll: the boost's part first, then the action's. The player chooses dice from the pools as this leaves them, so a strike die gained here can be used at once.
3. The player chooses. The strike and focus dice chosen, and all edge dice, are paid when the roll is made, so the same dice are never on two pending rolls. For the same reason supported ends now, and the guard dice of each target are used up now. ✅ `payment.mjs` for the pools.
4. The roll, for all targets at once. Everything the outcome depends on is fixed now and kept: dice by kind, scale, modifier, weakened, supported, hampering and so on, and the outcome for each target. What happens to a unit later does not change a roll that is already made. Only the defense, or a goal's difficulty, is not kept, because every player receives the message. A reroll replaces the faces, reads the target's defense again and adds what conditions had changed in it at the first roll. ✅ `roll-record.mjs`.
5. On commit: the outcomes in the card are applied as they are, for all targets, to the pools as they are at that time, wounds included. Wounds stop at the unit's maximum. A goal that was completed while the roll was pending takes nothing from it, and nothing is refunded.
6. What happens _after_ the roll: the boost's part first, then the action's.

So a unit wounded in its own action, or while its roll is pending, loses what it kept and gained until then, owes nothing for what it had spent, and keeps what it gains afterwards. The dice that a script rolls by itself are rolled when it runs, shown on the card, and never again: a reroll is about the dice of the roll.

A card whose script does something _before_ the roll is paid, used up and applied as far as that when it is used. It then waits in the chat until its player has chosen, however long that takes; closing the dialog gives nothing back and loses nothing. Whether the unit may act is not asked again. Targets that are gone by then are left out; with none left the card is cancelled and its charge comes back (Q58). A target that is hidden from the one who chooses counts as gone, a goal too, and nothing tells the two apart; a GM sees it and may roll. A maneuver needs no target: it is rolled without one. The card is also cancelled when its fight ends or its unit is knocked out (Q57). ✅ `src/net/scripted-action.mjs`, `src/net/waiting-cards.mjs`

A script that says no, or has a mistake in it, stops the whole action before anything is spent. After a roll the roll stands, and only what the script would have done _after_ it is left out.

Nothing is refused after a die, whatever the reason, the dice of scripts included: refused and unpaid, a card could be tried until the die is good. What can be known before is refused before, also that the armed boost of an action without a target needs one. After that, a part of a script that needs a target and finds none does nothing; the card goes on, is paid and says so.

A choice that a card asks for (`src/scripting/README.md`) never comes after dice of a script that fall in the same step, for the same reason. In one script validation sees to it. An armed boost that rolls dice of its own cannot be used with an action that would ask after them; that is refused before anything is rolled, and the boost stays armed. Dice of a step before, such as those of `before` or of the roll itself, are on the card already and stay. A choice that is missing is never left out: the card waits for it. ✅ `scripted-action.mjs`

A card that waits for its choice can no longer be rolled once its unit or its item is gone. A GM can end it. The basic actions of an actor are not restored while one of them waits.

**A card changed for one use** ✅ `src/documents/once.mjs`, `src/net/change-logic.mjs` (owner, 2026-12-24; WP-040). A GM may give a card another cost, roll, strike dice limit, number of targets, damage, range, side of its targets, gain for each face, or leave to aim at who is knocked out, for its next use alone, as far as its type has them, while its unit is in a running fight. The sheet keeps its values and shows both, the old one struck out or in words beside the new one. The change goes with the use, also when the roll then comes to nothing, or with the fight; going back a turn brings back what stood before that turn. A card that fires by itself cannot be changed, and takes no notice of a change.

**An enemy's defense is always secret** (owner, 2026-12-22). No player ever sees the defense of a hostile unit, nor the total needed to hit it: not in dialogs, chat cards, tooltips, the tracker or a sheet, and it is not stored in the chat message. The GM may see both. It goes by the side alone (Q34): an NPC that turned friendly shows its defense, an NPC or vehicle that turned hostile hides it, and that of a neutral NPC is as secret as an enemy's (Q73). While a defense is secret, threat stays a coarse readout too: exact threat next to it would give the defense away. Of the wounds a player reads the number suffered, never the maximum (Q69). One exception (owner, 2026-12-22): a strike card shows every die rolled, the target's threat dice among them, though they can be counted. Chat cards also go on telling the threat a unit gains, from a strike or a condition, and the dice its guard or resistance removed, for enemies too. Known limit: a player's browser still receives the number, and the console can show it (ADR-0008).

Players may see an enemy's **power scale**, on every surface: it is no secret (owner, 2026-12-23). So the dialog of a strike tells them what each success counts, which follows from the two scales alone. They may not see how strong _shielded_ or _unguarded_ is on it (owner, 2026-12-22; Q46). Its defense, the total needed to hit it, its threat as a number and how many wounds it can take stay secret too. The card of a strike goes on saying that scale changed its result.

**A hidden unit is not named to players** (owner, 2026-12-22; Q44). A card on which it acts or is aimed at calls it "Unknown"; the GM, and an owner of the unit, read the name. This holds for every unit whose token was hidden when the card was made, except characters (confirmed by the owner), and it stays so after the unit is revealed. The name is not in the message at all. Known limit: the message names the token by its id, and from the console that id leads to the name in the player's own copy of the world.

**A damage type the player changed** for a target is shown on the card, for that target (owner, 2026-12-22; Q43).

## 5. Achievements ✅ `strike.mjs`, `targets.mjs`, `goals.mjs`

Same machinery as strikes against a **goal**: progress dice instead of threat, `difficulty` instead of defense. Differences:

- Exactly one target, a goal.
- Completion needs `total >= difficulty` (a strike needs strictly more than defense — Q4).
- No weakness, damage type, resistance, power scale, empowered or weakened.
- All the owner's edge dice are rolled after the bonus dice. Guard dice, extra wounds, ignored resistance and a factor for the ability dice do nothing here.
- **Supported** adds one bonus die, or as many as its strength, and is consumed. Hampering consumes it without adding a die.
- **Advancing vs. hampering** (`isHampering` in `sides.mjs`): a unit advances the goals of its own side and hampers those of the other. Sides are compared, not raw dispositions: a goal with a neutral or secret token is hostile (Q34).
  - same → advancing: on completion progress resets to 0 (Q5); otherwise progress += gain.
  - different → **hampering**: only natural dice are rolled; the goal can never be completed by this roll; progress −= gain, minimum 0. Bonus dice do not count, whatever gives them, nor do edge dice, which are not spent on it (Q38).
- A goal is **one-time** (the default) or **repeatable** (Q5). Completing a one-time goal marks it completed: it can no longer be a target of any action, the methodical style included, until the GM reopens it. Completing a repeatable goal leaves it open and counts the completion.

## 6. Conditions ✅ data + DoT/cost in `conditions.mjs` · strike and achievement effects in `strike.mjs` · maneuver effects in `maneuver.mjs` · start of the turn ✅ `resolveTurnStart`, `src/net/fight.mjs`

| Condition | Effect at the rules' own strength | Own strength |
| --- | --- | --- |
| burning | At the start of the unit's turn roll 1d6: on **6** it ends; otherwise +1 threat | 1 threat |
| bleeding | Same, ends on **2** | 1 threat |
| poisoned | Same, ends on **1** | 1 threat |
| doomed | +2 threat at the start of the unit's turn | 2 threat |
| dazed | Maneuvers lose one successful die | 1 die |
| quickened | Maneuvers roll +1 die | 1 die |
| empowered | Strikes roll +1 die | 1 die |
| weakened | Strikes lose one success | 1 success |
| hexed | Actions with a charge cost cost +1 | 1 charge |
| shielded | +2 defense | 2 defense |
| unguarded | −2 defense (Q40) | 2 defense |
| supported | The next maneuver or achievement rolls +1 die, then the condition ends | 1 die |
| diseased, immobilized, marked | No automation | none |

**Strength** (Q40). A card may give a condition another strength than the rules' own, always a whole number above 0; below 1 the condition is not added. The strength replaces the number in the last column, nothing else: the die that ends a burn and the face it ends on stay. If several effects give a unit the same condition, they do not add up: the strongest counts. Shielded and unguarded are two conditions, and both count at once. Effective defense is never below 0. ✅ `conditionStrength`, `heldConditions`

**A time** (WP-027). A card may give a condition for so many rounds, the one in progress included, or for so many turns of its bearer, without the turn it is in. It then ends by itself as the last of them ends. Without a time it lasts until something ends it, as before. Burning, bleeding and poisoned never have a time: the roll at the start of the turn ends them (Q68). ✅ `src/rules/durations.mjs`, `src/net/durations.mjs`. Built the plainest way, for the owner to confirm (Result of WP-027):

- A turn that the bearer loses counts too, or a dazed unit would stay dazed the longer for it.
- Given again, the longer time counts, whichever it came with: the new strength (above) then lasts as long as that. No time is the longest. Turns and rounds cannot be compared: there the new one counts.
- A condition that ended with a turn does not come back when that turn is cancelled, and a turn that is cancelled and ended again counts once.
- A unit in no running fight is not counted down; for one in two fights, the rounds of both count.

A wound removes every condition of the unit, good and bad (Q3, Q37); one that comes with an item stays as long as the item does. ✅ All temporary effects are removed when combat ends.

## 7. Powers, boosts, reactions, extras ✅

- No roll. The owner confirms, pays `cost` (+1 if hexed), and the card is posted. Effects are text unless scripted: a script can refuse the card (_requirements_), and act _before_ and _after_ the roll, or once when there is none (§4).
- **Reactions** may be used on someone else's turn. An **extra** works like a power, but neither it nor a boost takes the turn (Q64). Everything but reactions requires it to be the owner's turn. While a side is choosing, nobody has the turn and nothing can be used, reactions included. **Cards are used in a fight only** (Q48): a unit that is in no running fight cannot use any; what is settled outside a fight is settled with traits and skills. Skill checks and the luck roll need neither fight nor turn. A unit that is knocked out uses no card, not even a reaction (Q49). ✅ `src/net/turn-gate.mjs`
- A **boost** stays armed for its owner until their next action resolves, and never beyond the turn in progress (Q62). While armed, only actions of the boost's `actionTypes` may be used; the boost's before-resolve effect is combined with that action's. Cancelling the turn, or retracting the boost, disarms it (Q6: the charge is refunded). ✅ `turn-gate.mjs`, `boosts.mjs`. The points below were not settled; they are built the plainest way, each pinned by a test, and wait for the owner (Result of WP-019):
  - One armed boost for each unit. A boost that names no type goes with any action. The unit's own extras are actions too: they are restricted, and they use the boost up. A reaction is restricted by no boost, and uses up only one that is for it (Q63).
  - It is used up when the next action is rolled (opened, for a card that acts before the roll). Until then it lasts to the end of the turn in progress at most (Q62), and a cancelled turn takes everything back (Q55). For a unit in two running fights, that is the end of a turn in either of them (ours, WP-029).
  - If the card of an armed boost is deleted, no action can be used until the boost is taken back or the turn ends. Reactions go on, and leave it armed (Q63).
  - With a maneuver its bonus dice count once. With an action that has no roll all of the boost happens at once, except the dice.
  - Taken away by an enemy's card, its charge is lost. A wound does not take it. The end of the fight ends it.
  - Whoever takes it back gets a limited use of it back as well.
- **Use limit.** The GM may limit how often a unit can use a card: so many times per turn, per round or per fight (`useLimit`). Without a number there is no limit, and no shipped card has one. It is a tool, not a rule of balance (Q35). ✅ `use-limits.mjs`. The turn is the one in progress, whoever takes it; uses count for each unit and card; a cancelled turn gives its uses back, as it takes back everything else the cards did (Q55).

### 7a. Cards that fire by themselves, and cards that ask ✅ (WP-027)

**Cards that fire.** The GM may set on a power, reaction or extra what sets it off (`fires`): the unit's own turn starts, the round ends, the unit is struck, wounded or knocked out, an ally is wounded or knocked out. It then fires after the event, once for it, and nobody uses it by hand. ✅ `triggers.mjs`, `chain.mjs`, `src/net/fired-cards.mjs`. "Struck" is any strike that was aimed at the unit, hit or not. "Wounded" is every rise of a unit's wounds by a card, by the outcome of a strike or by a script; what one card gives and heals again at once is none. Built the plainest way, for the owner to confirm (Result of WP-027):

- It pays its charge and counts for its use limit. If its requirements are not met or the charge is not there, nothing happens and nobody is told: that is how it waits for its moment.
- Its target is who did it, or for an ally's event that ally; "who set it off" names the first.
- A unit that is knocked out sets off nothing but its own "is knocked out". One that has just joined, or takes part in no running fight, fires nothing.
- Cards that set each other off go on for 20 of them at most; then the chain is cut and the GM is told.
- At the start of a turn the conditions come first (burning and the like), then the cards.
- A healing card set off by the last wound ("Ward") brings its unit back only if it may raise the knocked out, and does not undo what the fall has set off already.
- What a GM changes by hand is no event, wounds and the defeat mark included.
- One event after the other: first that units were struck, in the order of the strike's card, then, unit by unit, that they were wounded and knocked out. For one event the units go in the order in which the fight has them stored, which is not that of the tracker, and the cards of one unit in the order of its sheet. Each card works on what the one before it left; what it sets off itself comes after everything that was there before.
- The card of a player's unit does not fire for a hidden unit, and does not reach or name a hidden one that struck its own (Q56).
- The card of a hidden unit is told to the GM alone.

**Cards that ask.** A script may let the user of the card choose: some of a list, or a number. The user always chooses, also when the card says that the opponent does: they ask at the table. The GM's client refuses what the card does not offer. While the question is open nothing is spent, before the roll; after it, the roll stands and waits. When the question has changed meanwhile, or whom it is about, it is asked again: an answer counts only for the question it was given to. A card that fires cannot ask. A choice cannot follow dice the script itself rolled in the same part, for those are rolled again with the answer.

When a fight ends, every card that still waits, for a choice, a reroll or to be accepted, is cancelled with it (Q57, Q66), and the GM is told before how many there are. The same for a unit that was taken out of the fight before, whose card waits until then. A unit that is also in another running fight keeps its cards. ✅ `waitingIn`

## 8. Turn structure ✅ `turn-order.mjs`, `roster.mjs` and readouts ✅ `readouts.mjs`

The legacy version is described in [legacy-analysis.md §4](legacy-analysis.md#4-turn-order-f3); the owner's decisions Q18–Q22 replace parts of it. A unit **can still act** if it has a turn left this round and is neither defeated nor hidden. It has one turn in a round unless said otherwise (below).

1. The friendly side opens each round. If no friendly can act, the hostile side does (Q19).
2. When a side chooses, any of its units that can still act may take the turn; one of them does. An **ally** may only once no other friendly can still act (Q18, Q24).
3. After a turn the other side goes if it has a unit that can still act; otherwise the same side goes again. A side with only fallen units is passed over (Q18).
4. When no unit can still act, ending the turn ends the round. Looming goals lose one turn; at 0 they expire. The countdown of a completed goal stands still (Q5).
5. Falling, being revived, hidden, revealed or removed, and changing side take effect at once, without interrupting another unit's turn. A unit that joins may act from the next round on (Q51): until then it takes no turn and uses no card, reactions included, but it can be aimed at. One that its player takes out and puts back is no newcomer: it is as it was (`roster.mjs`). A player alone brings no second unit of one actor into a running fight, whether its tokens are linked or not; a GM may add as many as they like. A unit that comes to the choosing side and can still act may go right away; on the other side it waits for that side's next go. If nobody on the choosing side can act any more, the other side stands in and chooses, until the first side has somebody who can act again. If nobody at all can, the round is ended by hand with End Turn (Q27).
6. A unit that **changes side** before acting still acts this round, on its new side; one that has acted does not act again (Q20). If it changes side during its own turn, the side opposite its new one goes next.
7. **Hiding or removing the acting unit** ends its turn, and rule 3 follows. Revealing it does not give the turn back. A unit hidden after acting acts again from the next round on, like any other (Q21). A unit that falls during its own turn keeps the turn until it is ended.
8. **Cancel** during a turn, by the owner of its unit or a GM: the unit has not acted and its side chooses again. All that happened since the turn was taken is undone, see below. A turn that has ended cannot be cancelled; the **GM** may go back over the turns of the round in progress one by one, and forward again (Q70, see below). The opening of a round cannot be taken back.
9. Start-of-turn conditions (doomed, poisoned, burning, bleeding) apply once for each turn of a unit, however often that turn is taken and cancelled (Q22): cancelling undoes them, and they come again with the same dice. So do cards that fire as the turn starts.

**One turn in each round** (Q72). ✅ `turn-order.mjs`. No unit has more than one turn in a round: neither a number on the unit nor a card gives it another. A card may take turns (`changeTurns`, WP-027):

- A **lost turn** is the next one the unit would have had, in this round or a later one. It waits while the unit is knocked out, hidden or has just joined. The turn in progress is not taken away.
- If everybody left has lost their turn, the round ends as after the last turn; if nobody has one in the next round either, that round is ended by hand (Q27).
- They count in every running fight the unit takes part in.
- A card may also give the unit whose turn it is **one action more** in that turn (Q65). For another unit it does nothing.

**One action in each turn** (Q65). ✅ `turn-actions.mjs`, `turn-gate.mjs`. A unit uses one maneuver, strike, achievement or power in its turn; another is refused, for the units of a GM too. A card may give it one more in the turn in progress (above). It counts from when it is paid or opened, also while it waits. It is there again when the turn is cancelled, or when nobody was left to roll against and the charge came back (Q58). A boost is refused after the action of the turn when no card it is for can still be used.

**Back and forward over the turns** (Q70). ✅ `turn-states.mjs` in `src/rules` and `src/net`. A plain undo and redo, within the round in progress.

- **Back** goes over one turn: everything is as it was just before the latest turn was taken, whether that turn is over or still in progress, and its side chooses again. Once more, and it is the turn before, down to the start of the round. **Forward** brings the turn that was gone back over again, as it was then, also one by one.
- Restored are the pools, wounds and conditions of all units in the fight, who is marked as defeated, conflict goals, armed boosts, uses, the action of the turn, the turn order, and the cards in the chat. A card of an undone turn is cancelled until forward brings it back; one of an earlier turn that was accepted since waits again.
- What was changed by hand in between goes back with the rest, and comes again with it. Nothing tells a hand from a card.
- Something new ends the way forward: a turn that is taken, a card that is used, rolled again or accepted. A new round and the end of the fight end both ways. The only reason for a refusal is that there is no turn to go to.
- **Cancelling** a turn in progress is one step back that the owner of its unit may take too. They may also go forward when the next turn is one of a unit of theirs. Every other step is the GM's.
- After the GM went back everything is rolled anew. **After cancelling, the dice come again** (Q55, `known-dice.mjs`): the same unit with the same card gets the faces it had, whatever it chooses or aims at. With more dice the known faces come first and new ones after them, with fewer the first ones count. The same for a reroll, the dice of scripts, of cards that fire and of the start of the turn. They wait until the round is over or the GM goes back. Another card has dice of its own (Q61).
- Left as they are: who is in the fight, hidden or on which side; skill checks and the luck roll; units outside the fight, also when a card was aimed at them; the turn order and the uses in another running fight that shares a unit. What is gone from the world is passed over, and so is the copy a token stood for once it is linked. Going back past the moment somebody joined leaves them as they are, waiting for the next round.
- In a fight that ran while the system was updated, there is nothing to go back to until the next turn is taken, and the turn then in progress cannot be cancelled.

**Beginning and ending a fight** ✅ `fight.mjs`, `roster.mjs`. As it begins, characters get their action dice and vehicles their charge dice up to the maximum, and every unit loses its strike and threat dice; the other pools stay. The same happens to a unit that joins a running fight (Q54), once in that fight: leaving and coming back refills nothing, whoever did it, nor does linking or unlinking its token. A different actor on the token is somebody new. Who is in another running fight at that moment keeps what it has. As the fight ends, every pool of every unit goes to 0, and all conditions and other temporary effects end; a counter keeps its name. The progress and the countdown of goals are not touched; temporary effects on them end like all others. A unit that is also in another running fight keeps its pools and conditions. Ending a fight that never began changes nothing.

**Knocked out** (fallen, KO; not dead) is a unit with all its wounds taken, or with Foundry's defeat mark (Q49). ✅ `fallen.mjs`, `interpret.mjs` · ✅ `src/net/writes.mjs` for the marks

- It takes no turn and uses no card.
- It can be aimed at, but only by a card that can bring back the knocked out. Any other card, whatever its type, is refused before anything is spent; the same for a maneuver style that needs a target.
- Its wounds cannot be healed by a card without that ability. A card with it heals as it says, which brings the unit back, and takes the defeat mark away.
- The ability is a tick on the card, `raisesFallen`, set by the GM. So it also works for cards without a script.
- A unit knocked out while a roll at it still waits takes nothing more from that roll (`skipped` on the card).
- The GM can always correct wounds and mark by hand, on the sheet and in the tracker.

What players see of **hostile** units is a coarse readout, not numbers:

- Threat ÷ defense: 0 guarded · ≤0.2 cautious · ≤0.6 exposed · ≤0.85 vulnerable · ≤1.1 defenseless · above, fatal opening.
- Wounds: how many the unit has suffered, never how many it can take (Q69). A knocked-out one is only said to be so, as its wounds would tell the maximum. The words for the health of the old system (untouched, grazed, injured, wounded, critical) are gone, since beside the number they would tell it too.
- Power scale: the number itself, it is no secret (§4, Q46).
- Hostile goals show progress as a percentage of difficulty only. The progress dice a roll adds to one or takes from it stay visible on the chat card, one by one (owner, 2026-12-22; Q45), though both together give the difficulty away.

## 9. Rerolls ✅ `rerolls.mjs`, `src/net/waiting-logic.mjs`

- A character or vehicle with `reroll > 0` resolves rolls in two steps: the roll is shown, then the player either **commits** it or spends a reroll to roll again with the same choices. No result is applied before the commit; what the roll cost is paid already (§4).
- A reroll rolls the same pool again, as it was fixed at the first roll, against the defense or difficulty of now (§4, step 4). The dice in it stay paid and are not paid again (§4, Q9).
- Units without rerolls commit immediately. So does a roll whose reroll was the last one.
- A reroll is refused, and spends nothing, when a target is gone or its goal was completed meanwhile. The roll can still be committed.

## 10. Open questions

For the game's author. Each has a recommendation, or the owner's decision once there is one.

| # | Question | Legacy behaviour | Recommendation |
| --- | --- | --- | --- |
| Q1 | Skill critical: README says "4+ successes"; the chat card says 3+ **sixes**. | 3+ sixes | **Decided 2026-12-22:** three or more sixes. Implemented. |
| Q2 | Should dazed/defensive be able to void a bonus die (reckless, quickened, supported)? | Base dice only; if none succeeded, nothing is voided even when a bonus die did | **Decided 2026-12-22:** yes, they may void bonus dice too; the legacy limit was a bug. Implemented. |
| Q3 | Does a wound clear the target's conditions? | Code _tries_ to (`effects.clear()`) but it has no lasting effect | **Decided 2026-12-22:** yes: a wound removes every condition of the target, good and bad. Implemented. |
| Q4 | Strike hits on `total > defense`, goal completes on `total >= difficulty`. Intentional asymmetry? | As stated | **Decided 2026-12-22:** intentional, keep it. A strike must beat the defense, an achievement must reach the difficulty; the interface shows the total needed where the reader may know it (§4). Implemented. |
| Q5 | On completing a goal, progress resets to 0 and nothing else marks it complete. | As stated | **Decided 2026-12-22:** some goals can be completed once, others repeatedly; a field on the goal says which (§5). Implemented. |
| Q6 | A cancelled or retracted boost keeps the charge it cost. | No refund | **Decided 2026-12-22:** refund the charge on cancel or retract. ✅ `boosts.mjs`. |
| Q7 | The shift-click "difficult" flag on skill rolls is accepted and ignored. | No effect | Drop it. |
| Q8 | Vehicles get rerolls; NPCs never do. | As stated | **Confirmed 2026-12-24.** |
| Q9 | Maneuver cost is paid at roll time, strike cost at commit time. | As stated | **Decided 2026-12-22** (orchestrator, told to the owner): every action is paid at the roll, not when its result is applied (§4). Implemented. |
| Q10 | The EXP economy in the README (costs, fragments → rerolls) has data fields but no automation. | Manual | **Decided 2026-12-22:** EXP is outside the system in this first version. |
| Q11 | `range` is stored and shown but never used. Zones are not modelled. | Display only | **Decided 2026-12-22:** range becomes _short_ (the owner's own zone) or _long_ (adjacent zones and beyond). The fight uses zones, not squares; the system still does not model them, so range informs the players and blocks nothing. Implemented: 0 became short, 1 or more long. |
| Q12 | Resistance is matched by substring of the item **name** against free-text damage type. | As stated | **Decided 2026-12-22:** keep. Damage types and resistances are free text and may be anything; they are matched as text. |
| Q13 | A weakened owner whose only success is voided "misses", but the target still gains threat from that die. | Depends on dice order: the voided die still causes threat only if the next die in the pool is an ability, strike or focus die | **Decided 2026-12-22:** the target gains no threat; the strike is a miss. No voided success causes threat, whatever voided it. Implemented. |
| Q14 | Resistance larger than the whole pool. | Rolls the difference as dice, which can hit (inferred, not observed) | **Decided 2026-12-22:** no dice are rolled; only the flat modifier can still hit. Implemented. |
| Q15 | Resistance on a target of higher power scale. | The strike fails with an error | **Decided 2026-12-22:** remove the resisted dice, then scale. Implemented. |
| Q16 | Should the threat cap shrink when a higher-scale target takes ability successes away? | Yes | **Decided 2026-12-22:** the cap does not shrink; it counts the ability dice rolled. Implemented. |
| Q17 | Should a minus in the roll notation ("3d-1") cost a success? | The minus is ignored | **Decided 2026-12-24:** no, it stays ignored. |
| Q18 | May an ally act when every character is down? Is a side with only fallen units passed over? | Nobody can act; the fight locks | **Decided 2026-12-22:** yes to both. Implemented. |
| Q19 | Who opens a round when no friendly is in the fight? | Nobody; the fight never starts, and a friendly who joins it cannot act before the next round | **Decided 2026-12-22:** the hostile side opens. Implemented. |
| Q20 | A vehicle changes side before acting, and its new side has already finished. Does it still act this round? | It loses its turn, or takes over the turn in progress | **Decided 2026-12-22:** it still acts this round, on its new side. Implemented. |
| Q21 | Does a unit hidden after acting and revealed in the next round act in it? Does hiding or deleting the acting unit end its turn? | It misses that round. The previous unit gets the turn back, and if there is none the fight locks until the next round; deleting the only unit still to go does the same. A unit hidden while waiting and revealed during a turn stops that turn | **Decided 2026-12-22:** yes to both: a revealed unit acts normally, and hiding or deleting the acting unit ends its turn; the fight goes on. Implemented. |
| Q22 | Taking a turn, cancelling and retaking it applies doomed, poisoned, burning and bleeding twice. | As stated | **Decided 2026-12-22:** once per round. Implemented. Since Q70 (2026-12-23) cancelling undoes the start of the turn as well, and it comes again with the same dice. |
| Q23 | Should a goal be able to resist achievements with a resistance item, as units resist strikes? | A resistance whose name occurs in "physical" removes dice; no goal sheet shows such an item | **Decided 2026-12-24:** no. Implemented. |
| Q24 | Must an ally wait until every character of its team has acted? The owner describes the order within a team as free. | Yes: an ally gets the turn only when no other friendly is waiting | **Decided 2026-12-22:** yes; allies and helping NPCs act only after the human players. Implemented. |
| Q25 | On a target of much higher power scale, may a strike that keeps a success cause no threat? Two steps below, the cap can round down to 0: 2 ability and 2 strike dice, all successes, no hit. | Yes, 0 threat | **Decided 2026-12-22:** at least 1 threat whenever an unvoided success on a natural die remains and the strike does not hit. Implemented. |
| Q26 | A unit changes side during its own turn. Which side goes next? And if that turn is cancelled, which side chooses again? | The side opposite its _new_ one; on cancel, its new side | Told to the owner 2026-12-22, who left it as is. |
| Q27 | The last unit able to act falls, is hidden or removed while its side chooses. Does the round end by itself? | The fight locked | It ends when someone presses End Turn, so a wrong click can be undone (implemented). |
| Q28 | The vehicles' basic maneuver is marked too. May a vehicle choose a style with it? | No: only characters choose styles | **Decided 2026-12-22:** no, characters only. |
| Q29 | An action that needs a target is used without one. | Not refused consistently | **Decided 2026-12-22:** refuse it with a warning; nothing is spent. Implemented. |
| Q30 | May a card raise Focus above its maximum? | Yes, never checked | **Decided 2026-12-22:** yes. Golden rule: a card may do anything and break the rules of the system, unless that is unreasonable. The engine stops only what makes no sense (a pool below 0, an endless script). |
| Q31 | A boost and the boosted action both give bonus dice. | The action's own are lost | **Decided 2026-12-22:** they add up; of two factors for the ability dice the larger counts. ✅ `scripted-action.mjs`, `boosts.mjs`. |
| Q32 | A card says "the target" and several are targeted. | Only the first one is changed | **Decided 2026-12-22:** keep; "for each target" is a block of its own. |
| Q33 | May scripts heal, wound or grant rerolls? | No surveyed card does | Yes, by the golden rule of Q30 (orchestrator's reading, told to the owner). Which effects to build comes from the catalogue in `docs/card-effects.md`. WP-024. |
| Q34 | Who may change sides during a fight? | No: its type decides in the tracker, its token for achievements | **Decided 2026-12-22:** adversities, allies, vehicles and goals, by the disposition of their token. Characters never. A friendly adversity counts as an ally wherever sides matter (goals, targets, acting after the human players), and a hostile ally as an adversity (orchestrator's reading). A defense is secret while its unit is hostile and may be shown while it is friendly, whatever the type; allies are controlled by the GM only. WP-025. |
| Q35 | Should the system enforce balance limits on cards (uses per turn, highest amounts, no lost turns)? | None | **Decided 2026-12-22:** no. Nothing is blocked; a guide for the GM teaches balance, and every number in an effect is variable. Limits exist only as tools the GM may set on a card. WP-024, WP-027. |
| Q36 | Is one step of power scale meant to be as strong as it is, and does it count in the recommended cost? | Doubles or halves successes | **Decided 2026-12-22:** it is meant so: a step is an order of magnitude of power. Fights are balanced at equal scale and unbalanced on purpose when scales differ. It has no influence on the recommended cost. Used in play twice: a party at 0 with one ally at 1 against a colossus at 1, and several corvettes at 1 against a battleship at 2. Only the difference between striker and target counts, so units of different scales may share a side. |
| Q37 | What does a wound take besides threat and conditions? | Nothing | **Decided 2026-12-22**, a new rule: the wounded unit loses all momentum, so also all its strike dice, and its counter goes to 0; for every type of unit, wounded by a strike or by a card. Edge and guard dice go to 0 as well (Fable's recommendation, which the owner asked to follow, same day). Charge, focus and rerolls stay, and so does what a card gives after the wound in the same action. Implemented, for strikes and for cards. |
| Q38 | Do bonus dice count when hampering a goal? | No | **Decided 2026-12-22:** no, as it is. Edge dice do not count either and are not spent there. Implemented. |
| Q39 | _Ramming_ was stronger than _Basic Attack_ at the same cost of 0. | 2d+1, dice limit 4, 2 threat on the rammer | **Decided 2026-12-22:** 2d, limit 3, 1 threat on the rammer. The owner's principle: basic actions must cost nothing and be balanced. Implemented in the shipped card; its script gives the threat. Three shipped cards marked basic keep their cost (_Power Strike_ 2, _Supercharge Engine_ 2, _Attack Support_ 1; owner, same day): the principle is about basic actions that take the turn. |
| Q40 | New with the effect catalogue: edge dice, guard dice, _unguarded_ and the strength of conditions. | None of them exists | **Decided 2026-12-22** by the orchestrator, following the owner's wish that every number be variable: edge goes into the next roll with a pool, maneuvers included, and counts for each target of a strike, as bonus dice do; guard takes dice from the end of the next strike's pool; _unguarded_ is −2 defense and adds up with _shielded_; all three pools end with the fight. Implemented in the rules. **To confirm:** skill checks do not take edge dice, and of several effects with the same condition the strongest counts. |
| Q41 | The luck roll of the proofs (_Roll Luck_). | It does not exist | **Decided 2026-12-22**, a new rule: one die, 1 to 3 negative, 4 to 6 positive, for events that come purely from chance (§2). Implemented. |
| Q42 | May a unit use the supportive style on itself? | Not checked | **Decided 2026-12-22:** no. It is refused and nothing is spent. Any token of the same linked unit counts as itself. Implemented. |
| Q43 | A player changes the damage type of a strike in the dialog. Do the others learn it? | Not shown | **Decided 2026-12-22:** yes, on the card. Implemented. |
| Q44 | Does the card of a hidden enemy give its name? | Yes | **Decided 2026-12-22:** no, players read "Unknown" (§4). Implemented for every hidden unit but characters, hidden allies included (confirmed by the owner, same day). |
| Q45 | A roll at a hostile goal shows its progress dice one by one, while the goal itself shows a percentage. | Shown | **Decided 2026-12-22:** they stay visible. |
| Q46 | May players see an enemy's power scale, and how strong _shielded_ or _unguarded_ is on it? | Not settled | **Decided 2026-12-22:** no, neither. **Changed by the owner on 2026-12-23** for the power scale: yes. Asked about the reduced window and the dialog of a strike, the owner said that it is no secret information, so it is shown everywhere (visual-identity G38). How strong the two conditions are stays secret. |
| Q47 | May a reaction be used while a side is choosing who goes? | No | **Decided 2026-12-22:** no, as in the legacy. Implemented. |
| Q48 | May cards be used outside a fight? | No | **Decided 2026-12-22:** no. Disputes outside a fight are settled with traits and skills. Implemented. |
| Q49 | What can a unit do, and what can be done to it, with all its wounds taken? | Only the GM's mark counted; it took no turn | **Decided 2026-12-22:** it is knocked out, not dead: it cannot be healed or come back unless a card has that very ability. It can be aimed at, but only with such a card; everything else fails. Implemented. |
| Q50 | What does a use limit "per turn" count, and what does cancelling a turn give back? | No limits | **Decided 2026-12-22:** the turn in progress, whoever has it; cancelling gives the uses back, what the cards did stays. Implemented; replaced by Q55 on the same day. |
| Q51 | When may a unit act that joins a fight already running? | At once, if its side could go | **Decided 2026-12-22:** from the next round on. The owner said "next turn"; read as the next round, for otherwise a unit could act twice in one round by leaving and coming back. ✅ `turn-order.mjs`, `roster.mjs`. |
| Q52 | Does a token follow when its actor is renamed? | The prototype took the new name | **Decided 2026-12-22:** it depends on whether it is linked to the actor. A linked token takes the actor's name; an unlinked one keeps a name of its own. Implemented. |
| Q53 | Is anybody told when a player changes a number on a sheet released to them? | A chat message of 5 seconds | **Decided 2026-12-22:** yes, a notice on the screen of the GM alone, not in the chat. Implemented. |
| Q54 | Which dice has a unit that joins a fight already running? | Those it had | **Decided 2026-12-22:** the same as one that is there at the start, but only the first time it takes part in that fight. Who is in another running fight keeps what it has. ✅ `roster.mjs`, `fight.mjs`. |
| Q55 | What happens to the cards used in a turn that is cancelled? | They stay as they are | **Decided 2026-12-22**, in place of the second half of Q50: everything they did is taken back. When the unit uses the same card again, it is not rolled again: the same dice count and the same effect is applied, so cancelling is no way to better dice. ✅ §8. Since Q70 (2026-12-23) cancelling also undoes what was changed by hand in the turn, and dice are kept after cancelling only, not when the GM goes back. |
| Q56 | Does a card for "every enemy" reach or count units that are hidden? | Not settled | **Decided 2026-12-22:** no, or the number of dice would give them away. Asked about cards that players use; those of a GM's units reach all, as recommended to the owner. |
| Q57 | How long may a card that is paid wait for its player's choice? | It never waited | **Decided 2026-12-22:** beyond the end of its turn, but it is cancelled when the fight ends or its unit is knocked out. |
| Q58 | All targets of such a card are gone before the choice. Is the charge lost? | It never waited | **Decided 2026-12-22:** no, it comes back. **Decided 2026-12-23:** the same when the targets are not gone but were hidden from the one who chooses: cancelled (owner: "cancelada"), with all that comes back for a target that is gone. Implemented; judged at the choice, by who makes it. A card that is already rolled is not meant. |
| Q59 | Is the passion of a character free text? | Yes | **Decided 2026-12-22:** no, it is one of the owner's list of 16 (`PASSIONS`; texts and triggers in `lang/`). Its trigger is not automatic: the table keeps an eye on it, and the dice are added by hand. For whom a _Love_ is has no field of its own (owner, same day). An old text that names none of them stays until another is chosen. Implemented. |
| Q60 | What is the background? | Free text | **Decided 2026-12-22:** two words at most that say what the character is. The sheet refuses more; an old, longer one stays until it is changed. Implemented. |
| Q61 | A player sees a bad roll, cancels the turn and uses another card. Is that allowed? | Yes | **Decided 2026-12-22:** yes. Only the same card gives the same dice (Q55). |
| Q62 | What may a unit do while a boost is armed, and how long does it stay armed? | Only actions it is for; it stayed armed over the end of a turn (WP-019) | **Decided 2026-12-22** (an answer given earlier that day, to a question put unclearly, is withdrawn): only actions the boost is for may be used, extras included, or the boost is taken back. Reactions are apart: see Q63. **It is never kept for another turn.** Ours, told to the owner: a boost still armed when the turn in progress ends is taken back like by hand, and its charge returns. ✅ `turn-gate.mjs`, `boosts.mjs`. |
| Q63 | Does the system watch whether a reaction may be used now? | Its trigger is text; a boost restricted it (WP-019) | **Decided 2026-12-22:** no. The GM decides at the table whether a reaction may be used, and the system keeps no track of it. Read so: its trigger is told, never checked, and an armed boost that is not for it neither refuses it nor is used up by it; a boost that is for reactions goes with it. What stays: somebody else must have the turn or the unit itself (Q47, Q51), the cost, use limits, and knocked-out units (Q49). A card fires by itself only where a GM has set that on the card (WP-027). ✅ `turn-gate.mjs`. |
| Q64 | What are extras, and what takes the turn? | Extras are cards of text; nothing ends the turn by itself | **Confirmed 2026-12-22:** an extra and a boost do not take the turn. An extra works like a power and may do all sorts of things. As built: both have the same fields and may have any script, and the recommended cost counts extras as cards that take no turn. How many actions a turn has: Q65. |
| Q65 | May a unit use two cards that take the turn in one turn? | Not checked | **Decided 2026-12-22:** no, the second is refused. Maneuvers, strikes, achievements and powers take the turn; extras, boosts and reactions do not (Q64). It holds for the units of the GM as well. Cancelling the turn frees it again (Q55), and a card may give another action (WP-027). The turn itself still ends by its button. ✅ §8. |
| Q66 | What becomes of a card that is rolled but not accepted when its fight ends? | It could still be accepted, into pools already reset | **Ours, after Q57, told to the owner 2026-12-22:** it is cancelled with the end of the fight, whether it waits for a reroll or for a choice. The GM accepts or ends what matters first; the dialog that ends a fight says how many cards still wait. |
| Q67 | May players see how long a condition on an enemy still lasts? | Not shown | **Decided 2026-12-22:** yes. How strong it is stays secret (Q46). |
| Q68 | May a card give burning, bleeding or poisoned for a time? | It could, for rounds or turns | **Decided 2026-12-22:** no. The three do not end with time: they end with the roll that is made when the unit takes its turn. A time in a script or on an effect is ignored for them. What else ends them stays: a wound, a card that takes them away, the end of the fight. |
| Q69 | What does the tracker tell of wounds and threat? | Circles for the wounds taken and left; for enemies seen by players, words and marks | **Decided 2026-12-23, changed the same day:** all names are white, and the line below the name has the colour of the unit's threat stage (first the name had it); no marks for the stages. The wounds are the circles of the character sheet, after a drop that is always red; where they have no room, the number alone. The GM sees the wounds suffered and the maximum, and beside the word of the stage the threat with the effective defense; a player only those suffered, of enemies too, whose maximum stays secret: no empty circle, gap or width tells it. In dialogs the number suffered, in the reduced window circles and number, stand instead of a word such as injured or critical, which together with the number would give the maximum away. The word of an enemy's threat stage stays for players. |
| Q70 | May the GM go back further than the last turn, and what happens to what was done since? | Only the last ended turn can be taken up again, and nothing is taken back | **Decided 2026-12-23**, in place of the first answer of that day, whose rewind had become too complex: a control that goes back and forward over the turns, one by one, blocking nothing. If the GM lets a player go for better dice that way, that is up to them. The limit is the round in progress. The player has "cancel turn" and "redo turn" for their own. "Resume last turn" goes: back and forward are enough. ✅ §8. |
| Q71 | May a player reroll a card whose target was hidden after the roll? The new result tells whether it still beats the defense of now. | Yes | **Decided 2026-12-23:** yes, as it is. The dice have fallen and the hit counts; no number is told. |
| Q72 | May a unit have more than one turn in a round? | Yes: a number on the unit, and cards that give turns (WP-027) | **Decided 2026-12-24:** no. Everything that gave a unit a second turn in a round is taken out: the number on the sheet, the extra turns of cards, and what the tracker and the recommended cost made of them. Cards that take a turn away, and cards that give one more action in the turn in progress (Q65), stay. ✅ §8. |
| Q73 | Are adversity and ally two kinds of actor? | Yes: two types | **Decided 2026-12-24:** no, the rules do not tell them apart. Both are an NPC, and its side decides what players see and where it fights. An NPC starts neutral, with copies of its own. A fight has two sides and no third: there a neutral or secret NPC counts as an enemy, with its numbers hidden, until the GM chooses; whoever puts one into a fight is asked and need not answer. Any NPC may have a category. A vehicle stays a type of its own (rerolls, a maximum of charge, basic cards of its own). WP-045, ADR-0011. |
