# Recommended cost

Written by Fable at the owner's request, 2026-12-22. Approved by the author the same day; the brief for WP-028. Companions: `card-effects.md` (the catalogue it prices) and `gm-guide-abilities.md` (the short version for a GM).

**What it is.** Beside the cost field of a card the system shows a _recommended cost_ in charge, with the list of lines that produced it. Every effect on the card can raise it, every limitation lowers it, and it never goes below 0. **It is advice.** The GM writes whatever cost they want; nothing is refused, changed or marked wrong.

**Where it comes from.** The skeleton and most numbers are the author's own calculator (`animaprime-action-maker`), which I read and did not run or change. Its numbers come from years of play, so I treat them as evidence. Every number below says where it is from:

- **T**: the author's tool, unchanged.
- **C**: my calculation or simulation (method in `card-effects.md` 1.1: three characters with the basic cards against defense 5, 40,000 fights a line).
- **J**: my judgement, with no number behind it.

Where T and C disagree, both are shown, with the one I would trust.

**Power scale is not an input** (rules-spec Q36). Everything here assumes user and target have the same scale. There is no surcharge, no discount, and the enemy categories of section 4 do not stand in for it.

**Decided by the author so far:** the flat modifier at 1.5 a point; enemy categories as a flat discount (section 4); what Last Breath and "made into an object" mean (2.6); reactions priced as powers (2.7); _Ramming_ changed so that every basic action is honestly worth 0 (5.1); and the wound rule of Q37, which takes the victim's strike dice. The 3 free points of a power (2.4) were approved the same day, and so were the last three answers (section 6): the basic die of a strike counts for each target, and the typical focus maximum and number of enemies. Nothing is open.

**Can the balance of the old tool be improved?** Yes: 5.3 lists twelve faults, and all can be mended while keeping its shape and most of its prices. The largest: drawbacks can no longer pay for a whole card, each condition has its own price, and a power gets credit for the turn it takes. All figures in this document were computed with one scratch model of the method, so they agree with each other; none was tried at a table.

---

## 1. How it works

A card's price has a part for **what it gives** and a part for **what it costs its user**. They are kept apart to the end.

1. **The card's own numbers** (2.1): the dice and modifier of its roll, its strike-dice limit, its range, its gain table. The basic cards come out at 0. A result below 0 (a 4-dice maneuver) counts as a drawback.
2. **One line per effect**, read from the script (section 3) or added by hand by the GM from the lists in section 2:

   line = price of one × amount × targets × "only when…" × how it is delivered

   A line is either a **gain** (good for the user's side) or a **drawback** (bad for the user).

3. **The turn pays for part of a power**: on a power, the first 3 points of resources given to the user's own side are free (2.4).
4. **Gains** = the card's numbers + the gain lines. Multiply by (1 + enhancements), by the limitations (never below × 0.2 together); a reaction whose moment seldom comes counts as one of them (2.7).
5. **Subtract the drawbacks.** They are never multiplied. If the result is below 0, it is 0.
6. **Round** to hundredths, then to a whole number: .50 and above goes up, the rest down. This is the recommended cost.
7. **Take off the category discount** of the adversity that owns the card: 1, 2 or 3 charge (section 4). Both numbers are shown.

What the GM sees is the list. For _Unleash_ in the hands of a boss (`card-effects.md`, example 7):

| Line                                                                                             | Points |
| ------------------------------------------------------------------------------------------------ | ------ |
| Roll 3d+1 against every target: 4.5 for the dice and the modifier, × 3, less 1 for the basic die | 12.5   |
| 3 bonus dice against every target: 3 × 3                                                         | 9      |
| _Together_                                                                                       | 21.5   |
| Needs a condition that the user's own card applies: × 0.4                                        | 8.6    |
| Once per fight: × 0.6                                                                            | 5.16   |
| **Recommended cost**                                                                             | **5**  |
| Boss: −2                                                                                         | **3**  |

And for _Shake It Off_ (an extra: lose your harmful conditions, pay 1 strike die):

| Line                         | Points |
| ---------------------------- | ------ |
| Removes a list of conditions | 3      |
| On an extra: × 1.4           | 4.2    |
| Only on yourself: × 0.65     | 2.73   |
| You pay 1 strike die         | −0.6   |
| **Recommended cost** (2.13)  | **2**  |

The breakdown may also carry **advice lines**. They change nothing:

- "Drawbacks pay for more than half of this card." A card that is mostly drawback is a gamble; check that the drawback really hurts whoever will use it.
- "Limitations were held at × 0.2." More conditions than that make a card rare, not free.
- "A free card at cost 0 can be used without end in a turn. Consider a use limit." For this reason the category discount stops at 1 on a free card that has none (section 4).
- "This card gives the pool it costs." The only loop the system can see by itself.
- "Not read: a note." The system cannot price text; add its worth by hand.

Advice is a reminder, never a verdict, so it also shows on sound cards: _Tactical Assist_ and _Take the Heat_ get the lines about use limits and about drawbacks. The author wants it so.

---

## 2. Tables

### 2.1 The card's own numbers

| Card type | Points | Source |
| --- | --- | --- |
| Maneuver | (dice − 6) × 0.7, plus 1 for each blank face fewer than two (minus 1 for each more) | T |
|  | Each charge face beyond one +0.5; no charge face −0.5 | J. The tool does not look at what the faces give |
| Strike, achievement | (dice − 1) × 1 | T. C says 1.6 for the second die at defense 5 and about 1 for each after; close enough to keep |
|  | Flat modifier × **1.5** | **C; the tool says 0.7.** See below |
|  | Strike-dice limit: +0.4 for each point above 3, −0.2 for each below | T. C agrees: +0.2 to +0.4 a point above, −0.2 below |
|  | Long range +0.4 | T |
|  | A strike on several targets: (what stands above + the basic die) × targets (2.5), less 1 for the basic die | Decided by the author. See below |
| Power, extra, boost, reaction | 0: only their lines count | T |

**The flat modifier is the one price where I would overrule the tool.** One point of modifier is one sure success, and a die succeeds two times in three, so a point is worth 1.5 dice by plain arithmetic. The simulation gives 1.42 to 1.54 at defenses 4 to 6, and 2.96 for +2. It stays that stable because it does not depend on the fight. At 0.7 a 1d+2 strike costs 1 and beats a 3d strike that costs 2. The author agreed (2026-12-22). _Ramming_ as first shipped then came out at 1 instead of its printed 0, and the author changed the card (5.1).

**The basic die counts for each target.** One die against one target is the _Basic Attack_, worth 0. The same die against several targets is more than that, so it is multiplied like the others, and only one basic die is taken off: a plain 1d strike comes to 0.5 at two targets, 1 at three and 2 at four or more, which recommends 1, 1 and 2. What a strike gives up (a strike-dice limit below 3) counts once, whatever the number of targets.

### 2.2 Gains

Price of one. "Own side" means the user or an ally; **R** marks a resource the turn can pay for (2.4).

| Effect | Price | Source |
| --- | --- | --- |
| 1 strike die to the own side **R** | 0.7 | J; the tool says 1. A strike die is held back by the strike-dice limit and is lost at a wound (Q37); a charge is neither. The tool's own maneuver die costs 0.7 |
| 1 charge to the own side **R** | 1 | T |
| 1 focus to the own side **R** | 1.5 | J, between the tool (1) and C (2: Focus Mind trades a turn for 2 focus, and focus ignores the limit) |
| 1 threat off the own side **R** | 1 | T |
| An enemy loses 1 strike die, charge or focus | 1 | T |
| Threat on an enemy | 1, 2, 3.5, 5, 6.5, 8, 10, 12, 14, 16 for 1 to 10; +2.5 each after | T, smoothed. The tool gives 1, 2, 2, 5, 5, 8, 8, 12, 12, 16: the same bands, but 3 costs as 2 and 5 as 4 |
| Progress moved on a goal, either way | as threat | J |
| 1 bonus die on the card's own roll, or on the roll a boost rides on | 1 | T (as an ability die) |
| 1 more maneuver die | 0.7 | T |
| 1 edge die, 1 guard die | 1 | C: each is one die in one roll. A wound takes those not yet used |
| 1 reroll | 3 | T |
| Heal 1 wound | 4 | T |
| Bring back a unit that is knocked out, per wound healed; all healing of wounds on a card with `raisesFallen` | 6 | J. The tool says 2, less than a heal; I read that as a slip |
| 1 wound with no roll | 10 | J, from C: a wound is 7 team actions, and takes about 2 strike dice from the victim (Q37) |
| A lost turn; an extra turn, or one more action in the turn (**R** when it goes to the own side) | 6 | J |
| 1 point on a counter | 1 | J: it becomes a die later |
| Removes one named condition; a list of them | 1.5; 3 | J |
| Ignores resistance; counts the target as weak | 1; 2 | J; T (weakness 2) |
| Gives a weakness, or a resistance, to one damage type (by hand) | 2 | T |
| Another card costs 1 less | 1 | C: a charge is a charge. The tool says 0.4, which sells charge at a discount |
| A boost may ride on one more type of action | 0.4 | J; the tool says 1, and prices the shipped _Supercharge Engine_ at 3 where the author printed 2. A boost that names no type counts as four types |
| A boost changes the damage type; raises the strike-dice limit by 2 | 1; 1 | T |
| Disarms an armed boost | 2 | J: a typical boost |
| A looming goal's countdown moves one round | 3 | J |

**Conditions**, on an enemy when harmful and on the own side when helpful. The tool charges 2 for any of them; that is right for the middle ones and wrong at both ends.

| Condition | Price | Source |
| --- | --- | --- |
| Burning, bleeding, poisoned | 2 | T, and C: about 2 threat over three turns |
| Weakened, dazed | 2 | T, and C: the sufferer needs a quarter more actions |
| Hexed | 2 | T |
| Empowered | 2 | T, and C: 16% fewer actions |
| Doomed | 4 | C: 2 threat every turn, twice a burning that never ends |
| Shielded; the proposed defense −2 condition ("unguarded" in the catalogue) | 4 | C: two points of defense are a 45% swing |
| Quickened, supported | 1 | C: 7% fewer actions; one die, once |
| Marked, immobilized, diseased | 0.5 | J: flags with no effect of their own. A world that gives one a strong meaning adds it by hand |

When WP-024 lets a card set a condition's strength, the price follows it: twice the strength, twice the price.

### 2.3 Drawbacks

Credit for one. Never multiplied by anything but "only when…".

| Drawback | Credit | Source |
| --- | --- | --- |
| Threat on the user | 1, 1, 0.5, 0.5, then nothing (3 at most) | T for the first (1 each, without end); the curve is C: past 4, threat changes little |
| The user loses a strike die | 0.6 each, 3 dice at most | T; the ceiling is J |
| Charge paid inside the script | 1 each | C: it is cost under another name |
| Focus paid | 1 each; 0.4 on a boost | T |
| A harmful condition on the user | half its price | J |
| Gives up a condition that works for the user (its own shielded, a mark or a burning on the enemy) | half its price | J |
| The user takes a wound | 4, once | J. It also takes the user's strike dice, counter, edge and guard dice (Q37); the credit stays, since the user picks the moment |
| An ally takes a wound | 2 | J |
| A point of a counter spent | 1 | J |

Two rules keep a card from paying for itself. **The same pool on the same unit is netted first**: a card that gives 2 threat and removes 2 has no line. **Every drawback has a ceiling**, as above: the tenth point of threat on yourself buys nothing. In the old tool a 4d+2 strike that gave its user 10 threat cost 0; here it costs 3.

### 2.4 How a line is delivered

| Where the line sits | Factor | Source |
| --- | --- | --- |
| On a maneuver, strike or achievement, beside the roll | × 1.4 | T ("additional effects") |
| On an extra | × 1.4 | J: the tool has no extras; like a rider, it comes on top of a turn |
| On a boost | × 1.4, but dice for the boosted roll × 1 | T |
| On a power | × 1, and **the first 3 points of R lines are free** | C. See below |
| On a reaction | × 1, with no free points | Decided by the author; the tool gave × 0.9 |

**The turn allowance.** A power takes the turn, and a turn spent on the Basic Maneuver gives 3 strike dice and 1 charge: 3.1 points at the prices above. A power that gives its own side no more than that is a maneuver in other clothes. The tool gives powers no credit for the turn, so it prices _Focus Mind_ at 2 and _Defensive Maneuvers_ at 1; the author printed both at 0. With the allowance both come out at 0. It covers only **R** lines: the turn does not pay for harm to the enemy.

### 2.5 Targets and enhancements

**Targets** multiply each line that reaches every target: the card's roll always does; a script line does when it sits inside "for each target". The factor stands on the line, not on the card, as in the _Unleash_ example of section 1. The roll of a strike counts its basic die too (2.1). A card that says "for each target" and nowhere how many is read as reaching all of them; the GM can give the number.

| Targets           | Enemies | Own side                      |
| ----------------- | ------- | ----------------------------- |
| 2                 | × 1.5   | × 2                           |
| 3                 | × 2     | × 3                           |
| 4 or more, or all | × 3     | × the number (3 when unknown) |

The enemy column is T. The own-side column is J: a gift to three allies is three gifts, with no wasted hits. A boost has no targets of its own, so its "for each target" counts once (T: _Power Strike_ costs 2).

**Enhancements** are added together and multiply the gains. All T; the GM ticks them, as the system cannot read them.

| Enhancement                           | Adds  |
| ------------------------------------- | ----- |
| Its damage type finds any weakness    | +0.5  |
| It does not set off hostile reactions | +0.25 |
| A power that reaches a long range     | +0.2  |

### 2.6 Limitations

Each multiplies the gains it applies to. Together they never go below **× 0.2** (J: the tool has no floor, and three of its limitations make × 0.05).

| Limitation | Factor | Source | Read from |
| --- | --- | --- | --- |
| Only on a hit, on a miss, on completing: depends on the roll | 0.75 | T | a test on the roll |
| Needs a condition that only the user's own cards apply | 0.4 | T | a condition test; the GM says whose |
| Needs a condition that anyone may apply | 0.7 | T | a condition test (the default) |
| Needs a state that is sometimes true (wounded, 2 charge or less, 3 strike dice held) | 0.75 | J | a comparison: the system reads every one as this |
| Needs a state that is seldom true (the last wound, 4 or more threat on the user, round 5) | 0.5 | J | the GM, who marks the comparison as seldom |
| **Last Breath**: only while one more wound would defeat the user **and** its threat is at or above its defense (the old tool called it "limit break") | 0.2 | T | two comparisons in "may be used if" |
| Only on the user, for an effect that could go to others (heal, cleanse, a good condition) | 0.65 | T | who the line names |
| Only on one kind of target (vehicles, goals) | 0.65 | T | a type test |
| Cannot target the user | 0.6 | T | the GM |
| A strike that leaves no threat | 0.6 | T, and C: it halves a strong card | the GM |
| A maneuver other than the basic one (no styles) | 0.75 | T | the card |
| Does not set off friendly reactions | 0.75 | T | the GM |
| Defeats its user | 0.5 | T | the GM |
| A power made into an object (see below) | 0.5 | T | the GM |
| Its focus is paid by someone else | 0.8 | T | the GM |
| A boost for one damage type only | 0.7 | T | the GM |
| Once per fight (a use limit) | 0.6 | J | the card's use limit |
| The effect comes later (a fuse); lasts one turn only | 0.75; 0.5 | J | the GM; for a condition with a time of one turn or round, the time itself |

**Made into an object.** The power's effect does not sit on a unit: it lives in a token the GM places in the fight, such as a drone launched by a boss, and it ends when that token is destroyed. Half price, because the enemies can end it. The object needs wounds, a defense and a side, like any unit; the system does not create it, so the card says in a note what to place. The discount is **not earned** when nobody can reach or hurt the token, or when it is so tough that nobody would spend the actions: as a guide, one wound, and a defense no higher than that of the unit that made it. An object that acts by itself is more than this limitation covers: price what it does each round as a card that fires by itself (2.7).

### 2.7 Reactions

A reaction is priced as a power: its lines at × 1. It gets none of the free 3 points, since it gives up no turn. A reaction whose moment does not come every round takes a limitation, like a power that needs a condition:

| Its moment comes     | Factor | Source                                     |
| -------------------- | ------ | ------------------------------------------ |
| Often: most rounds   | none   | Decided by the author; the tool gave × 0.9 |
| Sometimes            | 0.75   | T                                          |
| Rarely: once a fight | 0.5    | T                                          |

The GM chooses; the system starts from "often", because it cannot read a trigger written as text. In a model fight Last Breath comes up on about one turn in twenty, which is why it has its own factor (2.6). A card that fires by itself is priced per firing in the same way, whatever its type, and the GM says how often its moment comes. If it charges nothing, read the figure as its weight: a way to compare two passives, not a bill.

**Cards that ask.** Where the user chooses among branches, the dearest count, as many of them as may be chosen: it is their choice, so they take the best (accepted by the orchestrator, WP-027). Where a card says that the opponent chooses, the GM corrects the line to the cheaper branch (G3). A number that is chosen counts as the highest one offered.

### 2.8 The catalogue

How each of the 47 effects of `card-effects.md` is read, and what it comes to at its suggested values with no category. The sources are those of the lines used (2.1 to 2.7). Changing a variable changes the amount of its line and nothing else.

| Effect | Read as | Cost |
| --- | --- | --- |
| A1 Trick Maneuver | The maneuver's numbers for D dice, plus a rider: X charge on a roll test, Y threat on N targets, or Z focus | 0 |
| A2 Pay for Power | A gain of X, mostly **R**, less a drawback of Y | 0; Overclock 1, Recalibrate 3 |
| A3 Hand-off | X dice or charge to an ally, less the same paid by the user | 0 |
| A4 Rally | (X of a pool + Y threat off) × N allies, on a power | Rally 2, Cheer 0, Command 1, Orders! 1 |
| A5 Building Rage | A counter point as a rider; later M bonus dice less M points | +1 on the builder; 0 |
| B1 Hunter's Strike | X bonus dice × the limitation of its test | 1 or 2 |
| B2 Unload | X bonus dice, less the charge paid or Y threat on the user | Unload 0, Afterburner 1, Supercharge 2, Second Gear 1 |
| B3 Rending Strike | A condition or a pool loss, on two roll tests (not a hit, and at least T successes), as a rider | Rending Strike and Fuel Leak 2; Nip at the Heels and Shield Strip 1 |
| B4 Relentless | X threat on a roll test, as a rider; Twin Wound: a wound, also needing a condition | 2; 7 |
| B5 Breakthrough | X of a pool to the user on a roll test, as a rider; Y threat on the user in the other branch | Chain Kill 1, Breakthrough 3, Double or Nothing 1 |
| B6 Opportunist | The roll's numbers × 0.75 for its requirement | 2; 4 at 3d+2 |
| B7 Piercing | Ignores resistance, or weakness | 1; 2 |
| B8 Critical | A condition on a roll test marked "seldom", as a rider | 1 |
| B9 Open the Line | X edge dice on a reaction | 2; Attack Support 1 |
| C1 Brand | The condition's price × targets | Doomed 4, marked 1, burning 2, Spread 3, unguarded 4, Flash 2 |
| C2 Cash In | Bonus dice or threat × 0.7 for each condition asked for, less half the price of each condition given up | Cash In 3, Detonate 1, Drop Guard 0, Critical Mass 0 |
| C3 Return to Sender | For each condition named, a cleanse plus that condition on the enemy, each as if it were there; or X threat off (**R**) plus X on the enemy | 6 for all three conditions, 2 for one named; Pass the Threat 2, Turn the Tables 4 |
| C4 Burn Bright | Good conditions on the user × 0.65, less half of the bad one | 0; the plain stance 2 |
| C5 Silence by Convention | A free flag; its meaning by hand | 1; 4 by hand |
| C6 Purge | A list of conditions removed; Y threat off | 3; Shake It Off and Shrug Off 2 |
| C7 Mounting Dread | The pool change per firing, as a reaction that comes often | A firing: Dread 3, Regeneration 1, Withering 1 |
| C8 Slow Fuse | X threat × 0.75 for the delay | 4 |
| D1 Parry | Y threat off or on the attacker, less X strike dice paid | 0 |
| D2 Take the Heat | X threat off an ally, less X on the user | 0 |
| D3 Disarm | X of a pool lost by each target, Y kept, a condition or Z threat | Power 2, extra 4, Roar 4, Tax the Caster 3 |
| D4 Said in Words | Not read: by hand | — |
| D5 Brace | X guard dice on a reaction | 2 |
| D6 Break Concentration | A boost disarmed, on a reaction that comes sometimes | 2 |
| D7 Knock Senseless | A lost turn | 6 |
| E1 Bloodied Fury | Bonus dice at the typical wounds taken (1); Cornered × 0.5 | 1; 2 |
| E2 Second Form | A requirement: a limitation on the whole card | Wrath 3 with its requirement marked seldom; 4 as first read |
| E3 Avenge | X strike dice and Y focus on a reaction that comes rarely | 2 |
| E4 Blood Price | X charge (**R**) or threat, less the user's wound | 0 |
| E5 Gambler's Die | The average gain, less the average loss | 1 |
| E6 Grit Your Teeth | A heal; × 0.65 on the user; a revival 6 | Self 3, ally 4, revive 6, Ward 3, Devour 1 |
| F1 Rising Tempo | Bonus dice at a typical round (3); Enrage Timer × 0.5 | 2; 1 |
| F2 Swarm | Bonus dice at the typical count (2) | 2 |
| F3 Gather the Storm, Unleash | The strike's numbers and dice × all targets × 0.4 | 9; 5 with a use limit of once per fight |
| F4 Act Again | An extra turn for an ally (**R**) | Baton Pass 3 |
| G1 Tribute or Wrath | X strike dice lost: the dearer of its two branches | 2 |
| G2 Tall Poppies | X threat × targets × 0.75 for its test | 3 |
| G3 Dilemma | The cheaper branch, since the opponent chooses | 2 |
| G4 Bristling Hide | X threat per firing | 1 |
| H1 Move the Goal | X progress; a round of countdown 3 | 2; Buy Time 3 |
| H2 Never Zero | X progress on a roll test, as a rider | 1 |
| H3 Study the Mechanism | Strike dice at the typical progress (2), on a roll test, as a rider | 1 on 1d, 2 on 2d |
| H4 Weak Point | A condition removed from every enemy, on a roll test, as a rider | 5 |

---

## 3. Reading a script

The system builds the lines by itself from the card's fields and blocks. Every line it builds can be corrected by the GM: which side it lands on, how much it is on average, how often its condition holds.

**Who is helped.** A script says "the user" or "the target", not "friend" or "enemy", so the side is inferred. On the user: a pool gained, threat lost or a helpful condition is a gain; the opposite is a drawback. On a target: strike dice, charge or focus added, threat removed or a helpful condition make it an ally; threat added, dice removed or a harmful condition make it an enemy. Removing a condition from a target is read as a gain (a cleanse, or stripping an enemy). When it is the cost of the card (C2), the GM flips the line. A requirement that asks for the target's side settles it. Taking a free flag off the user is neither gain nor drawback: there the flag is the card's own switch, as in _Unleash_.

**`if`.** The lines inside take the limitation of its test (2.6): a test on the roll 0.75, on a condition 0.7, on a unit's type 0.65, on a number 0.75. "Not" changes nothing; "all" multiplies; "any" takes the mildest. So a near miss is two tests, "did not hit" and "at least 2 successes": × 0.75 twice. A card that asks for two conditions takes × 0.7 twice. When the "otherwise" also holds a gain, only one of the two ever happens: the dearer gain counts, at full price. A drawback keeps the factor of its own branch. A test on the number of targets is no limitation.

**"May be used if".** A requirement limits the whole card, its roll included, with the same factors. One pair is recognised as a whole: "one more wound would defeat the user" together with "the user's threat is at least its defense" is the × 0.2 of 2.6, not two factors of 0.75.

A requirement that only asks whether the card can do its work is **no limitation**: that there is a wound to heal, enough of a pool to pay or to move, room for what the card gives, a goal for a change of progress. So "at least 1 wound taken" costs _Grit Your Teeth_ nothing, and "more threat than the target" costs _Turn the Tables_ nothing. A requirement that asks for more than the card uses is one: "4 or more threat" on a card that sheds 2.

**"For each target".** The lines inside take the targets factor (2.5). Lines outside it count once. What happens to the user inside it happens once for each target, drawbacks too.

**"Repeat N".** The lines inside count N times, also when each round first checks that the user can pay ("up to N").

**A formula.** An amount that is a stat or a number of the roll uses a typical value (C for a maneuver's gain and the pools held; J for the rest):

| Of | Typical value |
| --- | --- |
| A unit | strike dice held 3, charge 2, focus 1, threat 2, wounds taken 1, counter 2, rerolls 1, edge and guard dice 0; maximum wounds 2, defense 5, focus maximum 2, that of a new character |
| A goal | difficulty 8, countdown 3 |
| A roll | 4.5 dice, 3 successes, 2 progress, 1 wound; a maneuver gains 3 strike dice and 1 charge |
| The fight | targets 1, round 3; beside the user 2 allies, so 3 on a side; 4 enemies, 7 units in all; 1 unit of a group under any named condition |

The count of enemies (4) is for cards that count units; the targets factor of 2.5 is a factor, not a count. Sums and products are worked out on those. The GM may replace the typical value on any line. "Set a pool to…" is priced as the difference from the typical value, and flagged for the GM to check.

**A die roll** (when WP-024 adds it) counts at its average, and a test on it at its chance.

**What it cannot read.** Notes, the trigger text of a reaction, how often anything happens at this table, what a free flag means in this world. The GM adds those from the lists of section 2, each as a line with an amount.

---

## 4. Enemy categories

An adversity carries a category. It takes a flat number of charge off the recommended cost of every card that unit owns. This is how the author played it; the tool itself has no categories.

| Category   | The unit is                             | Discount |
| ---------- | --------------------------------------- | -------- |
| Common     | one unit among several                  | none     |
| Sub-boss   | the leader of a group                   | −1       |
| Boss       | half its side                           | −2       |
| Major boss | its whole side, alone against the party | −3       |

**Where it sits.** Last: after enhancements, limitations and drawbacks, and after rounding. The breakdown shows both numbers: "Recommended 4 · boss 2".

**The floor.** A card that takes the turn (maneuver, strike, achievement, power) may reach 0. A free card (extra, boost, reaction) stops at 1, unless it has a use limit: then it may reach 0 as well. A free card at 0 with no use limit can be played without end in one turn; with "once per round" it is one more thing the unit does each round, which is what the discount is for. Like everything here it is advice: the GM may write 0 anyway.

**Several turns a round.** The number is on the unit (`turns`). A unit with two turns a round takes the discount of the category below (a major boss −2, a boss −1, a sub-boss none); with three turns, two below. Each turn brings its own charge and the action that the free cards stood in for.

**Easy to tune.** Three numbers, one floor and one step per extra turn, kept together as constants.

**Why a discount at all (C).** Charge comes from maneuvers: one a turn on average from the Basic Maneuver, and a unit that alternates maneuvers and strikes earns about half a charge per turn. A party of four earns 2 charge a round; a unit alone earns 0.5, and acts once while the party acts four times.

**What a flat discount does.** Costs after the discount, and in brackets the rounds of saving for one use, at half a charge a round:

| Cost for a common unit | 1     | 2     | 3     | 4     | 6      | 8      |
| ---------------------- | ----- | ----- | ----- | ----- | ------ | ------ |
| Common                 | 1 (2) | 2 (4) | 3 (6) | 4 (8) | 6 (12) | 8 (16) |
| Sub-boss               | 0*    | 1 (2) | 2 (4) | 3 (6) | 5 (10) | 7 (14) |
| Boss                   | 0*    | 0*    | 1 (2) | 2 (4) | 4 (8)  | 6 (12) |
| Major boss             | 0*    | 0*    | 0*    | 1 (2) | 3 (6)  | 5 (10) |

\* Every round; a free card with no use limit is recommended at 1 instead.

- **It frees the small free cards**, and those are what a lone unit lacks: with three free cards at 0, each once a round, a major boss does four things a round, like the party.
- **It leaves big cards out of reach.** 8 becomes 5, ten rounds of income. A signature card needs the tool made for it: a use limit of once per fight (× 0.6, 2.6). _Unleash_ is then 5 before the discount and 4, 3 or 2 after it.
- **Everything at or below the discount costs the same**, and an effect cut into two cards of 3 costs a major boss nothing where one card of 6 costs 3. The GM should look at the common cost as well, which is why both are shown.

**What no discount can balance.**

- **Actions.** In the model, a defense-6, six-wound solo with one turn loses to three basic characters 79% of the time; with two turns it almost never loses. The number of turns decides more than any card.
- **Staying power.** Wounds and defense are set on the sheet: about 1.5 team actions per point of defense, for each wound. A unit alone also loses its strike dice at each of its many wounds (Q37): a seventh wound makes that model fight even.
- **Power scale.** A category is not a small step of scale. A boss meant to be hard but fair stays at the party's scale.

**Everyone else.** Characters: no discount, ever; the prices are built on their income. Allies: none; they are run by the GM and are one unit among several. Vehicles: none; a vehicle starts with 10 charge and its maneuver makes none, so its costs are a budget for the whole fight, and the GM tunes the starting charge, not the cards. A unit that changed sides (Q34) keeps its category. Minions are common: a minion's card may well recommend a cost it will never pay, because a card is priced for what it does, and a minion is made weak by its sheet (one wound, defense 1 or 2).

---

## 5. Calibration

### 5.1 The shipped cards

| Card | Printed | Old tool | New |  |
| --- | --- | --- | --- | --- |
| Basic Maneuver, Basic Attack, Confront Challenge, Perform Task | 0 | 0 | 0 |  |
| Offensive Maneuvers (6 dice, no charge face) | 0 | 0 | 0 | −0.5 for the missing charge face |
| Movement (extra) | 0 | no such type | 0 | Nothing to price |
| Power Strike (boost: 2 bonus dice per target) | 2 | 2 | 2 |  |
| Focus Mind (power: focus to its maximum) | 0 | 2 | 0 | The turn allowance |
| Tactical Assist (reaction: pay 1 focus, the target is supported) | 0 | 0 or 1 | 0 | The tool depends on whether "supported" is entered as a status or a die |
| Attack Support (reaction: a friend's strike gains 1 die) | 1 | 1 | 1 |  |
| Defensive Maneuvers (power: up to 2 strike dice for 1 threat each) | 0 | 1 | 0 | The turn allowance |
| Supercharge Engine (boost: 2 dice, strikes and achievements) | 2 | 3 | 2 | "One more type of action" at 0.4 instead of 1 |
| Ramming (2d, limit 3, then 1 threat on the user) | 0 | 0 | 0 | The second die 1, the threat −1. As first shipped (2d+1, limit 4, 2 threat) it came out at 1 |

The new method matches all thirteen printed costs. The old tool matches nine of the twelve it can price, taking the kinder reading of _Tactical Assist_.

**The basic actions are the zero of the method.** The author's rule is that basic actions cost nothing and are balanced against each other; a recommended 0 should therefore mean "no better than a basic card". _Ramming_ as first shipped (2d+1, limit 4, 2 threat on the user) did not meet it: it came out at 1, and in a duel of two vehicles it beat the Basic Attack 70% of the time, where the Basic Attack against itself wins 55% for whoever acts first **(C)**. The card is now 2d, limit 3, 1 threat on the user: 0 by the method, and 56% in the same duel. Three shipped cards do cost charge today: _Power Strike_ 2, _Supercharge Engine_ 2 and _Attack Support_ 1.

### 5.2 The example cards of the catalogue

"First" is the cost I printed in the first version of `card-effects.md`, by feel, before this method existed.

| Card | First | Old tool | New |  |
| --- | --- | --- | --- | --- |
| Take the Heat (reaction: move 2 threat from an ally to yourself) | 1 | 0 | 0 | Conserved: both methods see a gain and an equal drawback |
| Grit Your Teeth (power: heal yourself) | 3 | 3 | 3 |  |
| Turn the Tables (power: 3 threat moves from you to an enemy) | 3 | 5 | 4 | The allowance pays for the threat you shed. Moving 4: tool 9, new 6; the tool's jump from 5 to 9 is its step at 4 threat |
| Study the Mechanism (2d achievement; progress made becomes strike dice) | 0 | 3 | 2 | Strike dice at 0.7; the 2d roll alone is 1 |
| Afterburner (boost: 3 dice, 2 threat on the user) | 1 | 0 | 1 | The tool multiplies the drawback by 1.4 |
| Brace (reaction: 2 guard dice) | 1 | 2 | 2 |  |
| Unleash (3d+1 on all, 3 more dice, needs the user's own flag) | 2 | 8 | 9 | The basic die counts for each target (2.1). 5 with a use limit of once per fight, and 2 for a major boss: limit and category together do what my guess did |
| Tribute or Wrath (power: the target loses 2 strike dice, or gains threat) | 1 | 2 | 2 |  |
| Pack Tactics (minion's 1d strike, limit 2, about 2 bonus dice) | 0 | 3 | 2 | The tool adds the dice as riders (× 1.4). See "minions" in section 4 |
| Bristling Hide (fires alone: the attacker gains 1 threat) | 0 | 1 | 1 | 0 for a sub-boss or above, since it has a use limit |

The two methods agree with each other far better than either agrees with my first guesses, which were too low on free cards. I take that as a point for the tool's numbers.

### 5.3 Faults I found in the old tool

1. **A total below 0 is multiplied like any other.** With a net drawback, an enhancement makes the card _cheaper_ and a limitation makes it _dearer_. Gains and drawbacks are now kept apart.
2. **Drawbacks have no ceiling.** Ten threat on yourself pays for any card. Now each has one (2.3).
3. **Limitations multiply without a floor.** Its rarest limitation, own condition and only-on-self together give × 0.05. Now × 0.2.
4. **Every status costs 2**: doomed as much as marked. Now each has its price (2.2).
5. **The threat price moves in steps**: 3 threat costs as 2, and 4 costs 5. Now smooth, through the same points.
6. **"Lower a cost by 1" costs 0.4**, so a boost can sell charge for less than charge. Now 1.
7. **Reviving (2) costs less than healing (4).** Now 6.
8. **A power gets no credit for the turn**, so no power that gives its user dice is ever worth printing. Now the allowance.
9. **The flat modifier at 0.7** (2.1).
10. **It knows no extras** and does not look at what a maneuver's faces give.

11. **A reaction is cheaper than the same power** (× 0.9) though it is free of the turn. Now it costs the same; no cost of a shipped or catalogue card moved.
12. **A 1-die strike on every target costs 0**, though it beats the Basic Attack: 0 points times any number is 0. Now the basic die is multiplied too (2.1), and such a strike costs 1 or 2.

### 5.4 What changed, plainly

- **Improved**: points 1 to 9, 11 and 12 above. **Added**: the enemy categories, which the author applied by hand as a flat discount and the tool did not have.
- **Kept as they were**: the shape (numbers, plus lines, times enhancements, times limitations, rounded); the price of a die, of charge, of removing dice and threat, of healing, of a reroll; the strike-dice limit and range; riders at × 1.4; the targets multipliers against enemies; every limitation factor, the two for reactions that come seldom included; the rounding.
- **Only different, not better**: the system reads the card by itself, so the lists are shorter and the GM corrects instead of entering; strike dice at 0.7 and focus at 1.5 instead of 1 each; gifts to several allies counted in full; "one more type of action" at 0.4. These four are judgement, and I would give way on any of them.

---

## 6. Decided

**Decided by the author, 2026-12-22**

| Matter | Decision |
| --- | --- |
| Flat modifier | 1.5 a point (2.1) |
| Enemy categories | A flat discount, −1 / −2 / −3, taken last, with the floor and the rule for several turns of section 4 |
| Reactions | Priced as a power, without the free 3 points. "Sometimes" × 0.75 and "rarely" × 0.5 stay, as limitations; the tool's × 0.9 is gone (2.7) |
| Basic actions | Those that take the turn cost nothing and are balanced against each other: they are the zero of this method. _Ramming_ was changed to fit (5.1). _Power Strike_, _Supercharge Engine_ and _Attack Support_ take no turn and keep their cost |
| "Action dice" in the tool | They are focus dice: the program had kept the old name |
| Last Breath (_Último Suspiro_) | The new name of the tool's rarest limitation (2.6): usable only while one more wound would defeat the user and its threat is at or above its defense. × 0.2 |
| "Made into an object" | The effect lives in a token the enemies can destroy; × 0.5 (2.6) |
| A wound (Q37) | Takes threat, conditions, strike dice, the counter, edge and guard dice. Charge, focus and rerolls stay. A card's wound may keep any of it, or everything (WP-024) |
| The turn of a power | Its first 3 points of resources to the own side are free (2.4) |
| A strike on several targets | Its basic die counts for each target: dice × targets, less 1. A 1d strike costs 1 at two or three targets and 2 at all; _Unleash_ went from 8 to 9, still 5 with its use limit (2.1) |
| Typical focus maximum | 2, the number of a new character. _Overclock_ went from 2 to 1 (section 3) |
| Typical number of enemies | 4, for cards that count them, such as _Underdog_ (section 3) |

None of the numbers has been tested at a table yet.
