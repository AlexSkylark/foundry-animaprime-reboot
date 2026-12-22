# Recommended cost

Written by Fable at the owner's request, 2026-12-22. A proposal for the author to approve, then the brief for WP-028.
Companions: `card-effects.md` (the catalogue it prices) and `gm-guide-abilities.md` (the short version for a GM).

**What it is.** Beside the cost field of a card the system shows a *recommended cost* in charge, with the list of lines
that produced it. Every effect on the card can raise it, every limitation lowers it, and it never goes below 0. **It is
advice.** The GM writes whatever cost they want; nothing is refused, changed or marked wrong.

**Where it comes from.** The skeleton and most numbers are the author's own calculator (`animaprime-action-maker`), which I
read and did not run or change. Its numbers come from years of play, so I treat them as evidence. Every number below says
where it is from:

- **T**: the author's tool, unchanged.
- **C**: my calculation or simulation (method in `card-effects.md` 1.1: three characters with the basic cards against
  defense 5, 40,000 fights a line).
- **J**: my judgement, with no number behind it.

Where T and C disagree, both are shown, with the one I would trust.

**Power scale is not an input** (rules-spec Q36). Everything here assumes user and target have the same scale. There is no
surcharge, no discount, and the enemy categories of section 4 do not stand in for it.

**Can the balance of the old tool be improved?** Yes: 5.3 lists ten faults, and all can be mended while keeping its shape
and most of its prices. The largest: drawbacks can no longer pay for a whole card, each condition has its own price, and a power
gets credit for the turn it takes. All figures in this document were computed with one scratch model of the method, so
they agree with each other; none was tried at a table.

---

## 1. How it works

A card's price has a part for **what it gives** and a part for **what it costs its user**. They are kept apart to the end.

1. **The card's own numbers** (2.1): the dice and modifier of its roll, its strike-dice limit, its range, its gain table.
   The basic cards come out at 0. A result below 0 (a 4-dice maneuver) counts as a drawback.
2. **One line per effect**, read from the script (section 3) or added by hand by the GM from the lists in section 2:

   line = price of one × amount × targets × "only when…" × how it is delivered

   A line is either a **gain** (good for the user's side) or a **drawback** (bad for the user).
3. **The turn pays for part of a power**: on a power, the first 3 points of resources given to the user's own side are free
   (2.4).
4. **Gains** = the card's numbers + the gain lines. Multiply by (1 + enhancements), by the limitations (never below × 0.2
   together) and, for a reaction, by how often its moment comes.
5. **Subtract the drawbacks.** They are never multiplied. If the result is below 0, it is 0.
6. **Multiply by the category** of the adversity that owns the card (section 4).
7. **Round** to hundredths, then to a whole number: .50 and above goes up, the rest down.

What the GM sees is the list. For *Unleash* in the hands of a boss (`card-effects.md`, example 7):

| Line | Points |
|---|---|
| Roll 3d+1: two dice above the basic strike, modifier +1 | 3.5 |
| 3 bonus dice | 3 |
| Against every target: × 3 | 19.5 |
| Needs a condition that the user's own card applies: × 0.4 | 7.8 |
| Boss: × 0.5 | 3.9 |
| **Recommended cost** | **4** |

And for *Shake It Off* (an extra: lose your harmful conditions, pay 1 strike die):

| Line | Points |
|---|---|
| Removes a list of conditions | 3 |
| On an extra: × 1.4 | 4.2 |
| Only on yourself: × 0.65 | 2.73 |
| You pay 1 strike die | −0.6 |
| **Recommended cost** (2.13) | **2** |

The breakdown may also carry **advice lines**. They change nothing:

- "Drawbacks pay for more than half of this card." A card that is mostly drawback is a gamble; check that the drawback
  really hurts whoever will use it.
- "Limitations were held at × 0.2." More conditions than that make a card rare, not free.
- "A free card at cost 0 can be used without end in a turn. Consider a use limit."
- "This card gives the pool it costs." The only loop the system can see by itself.
- "Not read: a note." The system cannot price text; add its worth by hand.

---

## 2. Tables

### 2.1 The card's own numbers

| Card type | Points | Source |
|---|---|---|
| Maneuver | (dice − 6) × 0.7, plus 1 for each blank face fewer than two (minus 1 for each more) | T |
| | Each charge face beyond one +0.5; no charge face −0.5 | J. The tool does not look at what the faces give |
| Strike, achievement | (dice − 1) × 1 | T. C says 1.6 for the second die at defense 5 and about 1 for each after; close enough to keep |
| | Flat modifier × **1.5** | **C; the tool says 0.7.** See below |
| | Strike-dice limit: +0.4 for each point above 3, −0.2 for each below | T. C agrees: +0.2 to +0.4 a point above, −0.2 below |
| | Long range +0.4 | T |
| Power, extra, boost, reaction | 0: only their lines count | T |

**The flat modifier is the one price where I would overrule the tool.** One point of modifier is one sure success, and a
die succeeds two times in three, so a point is worth 1.5 dice by plain arithmetic. The simulation gives 1.42 to 1.54 at
defenses 4 to 6, and 2.96 for +2. It stays that stable because it does not depend on the fight. At 0.7 a 1d+2 strike costs
1 and beats a 3d strike that costs 2. I trust the calculation; the cost of trusting it is that the shipped *Ramming*
moves from 0 to 1 (5.1). Open question 1.

### 2.2 Gains

Price of one. "Own side" means the user or an ally; **R** marks a resource the turn can pay for (2.4).

| Effect | Price | Source |
|---|---|---|
| 1 strike die to the own side **R** | 0.7 | J; the tool says 1. A strike die is held back by the strike-dice limit and a charge is not, and the tool's own maneuver die costs 0.7 |
| 1 charge to the own side **R** | 1 | T |
| 1 focus to the own side **R** | 1.5 | J, between the tool (1) and C (2: Focus Mind trades a turn for 2 focus, and focus ignores the limit) |
| 1 threat off the own side **R** | 1 | T |
| An enemy loses 1 strike die, charge or focus | 1 | T |
| Threat on an enemy | 1, 2, 3.5, 5, 6.5, 8, 10, 12, 14, 16 for 1 to 10; +2.5 each after | T, smoothed. The tool gives 1, 2, 2, 5, 5, 8, 8, 12, 12, 16: the same bands, but 3 costs as 2 and 5 as 4 |
| Progress moved on a goal, either way | as threat | J |
| 1 bonus die on the card's own roll, or on the roll a boost rides on | 1 | T (as an ability die) |
| 1 more maneuver die | 0.7 | T |
| 1 edge die, 1 guard die | 1 | C: each is one die in one roll |
| 1 reroll | 3 | T |
| Heal 1 wound | 4 | T |
| Bring back a defeated unit, per wound healed | 6 | J. The tool says 2, less than a heal; I read that as a slip |
| 1 wound with no roll | 10 | J, from C: a wound is 7 team actions |
| A lost turn; an extra turn (**R** when it goes to an ally) | 6 | J |
| 1 point on a counter | 1 | J: it becomes a die later |
| Removes one named condition; a list of them | 1.5; 3 | J |
| Ignores resistance; counts the target as weak | 1; 2 | J; T (weakness 2) |
| Gives a weakness, or a resistance, to one damage type (by hand) | 2 | T |
| Another card costs 1 less | 1 | C: a charge is a charge. The tool says 0.4, which sells charge at a discount |
| A boost may ride on one more type of action | 0.4 | J; the tool says 1, and prices the shipped *Supercharge Engine* at 3 where the author printed 2 |
| A boost changes the damage type; raises the strike-dice limit by 2 | 1; 1 | T |
| Disarms an armed boost | 2 | J: a typical boost |
| A looming goal's countdown moves one round | 3 | J |

**Conditions**, on an enemy when harmful and on the own side when helpful. The tool charges 2 for any of them; that is
right for the middle ones and wrong at both ends.

| Condition | Price | Source |
|---|---|---|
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
|---|---|---|
| Threat on the user | 1, 1, 0.5, 0.5, then nothing (3 at most) | T for the first (1 each, without end); the curve is C: past 4, threat changes little |
| The user loses a strike die | 0.6 each, 3 dice at most | T; the ceiling is J |
| Charge paid inside the script | 1 each | C: it is cost under another name |
| Focus paid | 1 each; 0.4 on a boost | T |
| A harmful condition on the user | half its price | J |
| Gives up a condition that works for the user (its own shielded, a mark or a burning on the enemy) | half its price | J |
| The user takes a wound | 4, once | J |
| An ally takes a wound | 2 | J |
| A point of a counter spent | 1 | J |

Two rules keep a card from paying for itself. **The same pool on the same unit is netted first**: a card that gives 2
threat and removes 2 has no line. **Every drawback has a ceiling**, as above: the tenth point of threat on yourself buys
nothing. In the old tool a 4d+2 strike that gave its user 10 threat cost 0; here it costs 3.

### 2.4 How a line is delivered

| Where the line sits | Factor | Source |
|---|---|---|
| On a maneuver, strike or achievement, beside the roll | × 1.4 | T ("additional effects") |
| On an extra | × 1.4 | J: the tool has no extras; like a rider, it comes on top of a turn |
| On a boost | × 1.4, but dice for the boosted roll × 1 | T |
| On a power | × 1, and **the first 3 points of R lines are free** | C. See below |
| On a reaction | × how often (2.7) | T |

**The turn allowance.** A power takes the turn, and a turn spent on the Basic Maneuver gives 3 strike dice and 1 charge:
3.1 points at the prices above. A power that gives its own side no more than that is a maneuver in other clothes. The tool
gives powers no credit for the turn, so it prices *Focus Mind* at 2 and *Defensive Maneuvers* at 1; the author printed
both at 0. With the allowance both come out at 0. It covers only **R** lines: the turn does not pay for harm to the enemy.

### 2.5 Targets and enhancements

**Targets** multiply each line that reaches every target: the card's roll always does; a script line does when it sits
inside "for each target".

| Targets | Enemies | Own side |
|---|---|---|
| 2 | × 1.5 | × 2 |
| 3 | × 2 | × 3 |
| 4 or more, or all | × 3 | × the number (3 when unknown) |

The enemy column is T. The own-side column is J: a gift to three allies is three gifts, with no wasted hits. A boost has
no targets of its own, so its "for each target" counts once (T: *Power Strike* costs 2).

**Enhancements** are added together and multiply the gains. All T; the GM ticks them, as the system cannot read them.

| Enhancement | Adds |
|---|---|
| Its damage type finds any weakness | +0.5 |
| It does not set off hostile reactions | +0.25 |
| A power that reaches a long range | +0.2 |

### 2.6 Limitations

Each multiplies the gains it applies to. Together they never go below **× 0.2** (J: the tool has no floor, and three of
its limitations make × 0.05).

| Limitation | Factor | Source | Read from |
|---|---|---|---|
| Only on a hit, on a miss, on completing: depends on the roll | 0.75 | T | a test on the roll |
| Needs a condition that only the user's own cards apply | 0.4 | T | a condition test; the GM says whose |
| Needs a condition that anyone may apply | 0.7 | T | a condition test (the default) |
| Needs a state that is sometimes true (wounded, 4 threat, 2 charge or less) | 0.75 | J | a comparison |
| Needs a state that is seldom true (the last wound, round 5) | 0.5 | J | the GM |
| A "limit break": hardly ever available | 0.2 | T | the GM |
| Only on the user, for an effect that could go to others (heal, cleanse, a good condition) | 0.65 | T | who the line names |
| Only on one kind of target (vehicles, goals) | 0.65 | T | a type test |
| Cannot target the user | 0.6 | T | the GM |
| A strike that leaves no threat | 0.6 | T, and C: it halves a strong card | the GM |
| A maneuver other than the basic one (no styles) | 0.75 | T | the card |
| Does not set off friendly reactions | 0.75 | T | the GM |
| Defeats its user; is made into an object | 0.5 | T | the GM |
| Its focus is paid by someone else | 0.8 | T | the GM |
| A boost for one damage type only | 0.7 | T | the GM |
| Once per fight (a use limit) | 0.6 | J | the card's use limit |
| The effect comes later (a fuse); lasts one turn only | 0.75; 0.5 | J | the GM, until WP-027 |

### 2.7 How often a reaction comes up

T, unchanged. The GM chooses; the system starts from "often".

| Its moment comes | Factor |
|---|---|
| Often: most rounds | 0.9 |
| Sometimes | 0.75 |
| Rarely: once a fight | 0.5 |

A card that fires by itself (WP-027) is priced per firing in the same way. If it charges nothing, read the figure as its
weight: a way to compare two passives, not a bill.

### 2.8 The catalogue

How each of the 47 effects of `card-effects.md` is read, and what it comes to at its suggested values with no category.
The sources are those of the lines used (2.1 to 2.7). Changing a variable changes the amount of its line and nothing else.

| Effect | Read as | Cost |
|---|---|---|
| A1 Trick Maneuver | The maneuver's numbers for D dice, plus a rider: X charge on a roll test, Y threat on N targets, or Z focus | 0 |
| A2 Pay for Power | A gain of X, mostly **R**, less a drawback of Y | 0; Overclock 2, Ramming 1, Recalibrate 3 |
| A3 Hand-off | X dice or charge to an ally, less the same paid by the user | 0 |
| A4 Rally | (X of a pool + Y threat off) × N allies, on a power | Rally 2, Cheer 0, Command 1, Orders! 1 |
| A5 Building Rage | A counter point as a rider; later M bonus dice less M points | +1 on the builder; 0 |
| B1 Hunter's Strike | X bonus dice × the limitation of its test | 1 or 2 |
| B2 Unload | X bonus dice, less the charge paid or Y threat on the user | Unload 0, Afterburner 1, Supercharge 2, Second Gear 1 |
| B3 Rending Strike | A condition or a pool loss, on a roll test, as a rider | Rending 2; the others 1 |
| B4 Relentless | X threat on a roll test, as a rider; Twin Wound: a wound, also needing a condition | 2; 7 |
| B5 Breakthrough | X of a pool to the user on a roll test, as a rider; Y threat on the user in the other branch | Chain Kill 1, Breakthrough 3, Double or Nothing 1 |
| B6 Opportunist | The roll's numbers × 0.75 for its requirement | 2; 4 at 3d+2 |
| B7 Piercing | Ignores resistance, or weakness | 1; 2 |
| B8 Critical | A condition on a roll test marked "seldom", as a rider | 1 |
| B9 Open the Line | X edge dice on a reaction | 2; Attack Support 1 |
| C1 Brand | The condition's price × targets | Doomed 4, marked 1, burning 2, Spread 3, unguarded 4, Flash 2 |
| C2 Cash In | Bonus dice or threat × 0.7, less half the price of the condition given up | Cash In 3, Detonate 1, Drop Guard 0, Critical Mass 1 |
| C3 Return to Sender | A cleanse plus the condition on the enemy; or X threat off (**R**) plus X on the enemy | 3; Pass the Threat 2, Turn the Tables 4 |
| C4 Burn Bright | Good conditions on the user × 0.65, less half of the bad one | 0; the plain stance 2 |
| C5 Silence by Convention | A free flag; its meaning by hand | 1; 4 by hand |
| C6 Purge | A list of conditions removed; Y threat off | 3; Shake It Off and Shrug Off 2 |
| C7 Mounting Dread | The pool change per firing, as a reaction that comes often | Dread 3, Regeneration 1, Withering 3 |
| C8 Slow Fuse | X threat × 0.75 for the delay | 4 |
| D1 Parry | Y threat off or on the attacker, less X strike dice paid | 0 |
| D2 Take the Heat | X threat off an ally, less X on the user | 0 |
| D3 Disarm | X of a pool lost by each target, Y kept, a condition or Z threat | Power 2, extra 4, Roar 4, Tax the Caster 3 |
| D4 Said in Words | Not read: by hand | — |
| D5 Brace | X guard dice on a reaction | 2 |
| D6 Break Concentration | A boost disarmed, on a reaction that comes sometimes | 2 |
| D7 Knock Senseless | A lost turn | 6 |
| E1 Bloodied Fury | Bonus dice at the typical wounds taken (1); Cornered × 0.5 | 1; 2 |
| E2 Second Form | A requirement: a limitation on the whole card | Wrath 3 |
| E3 Avenge | X strike dice and Y focus on a reaction that comes rarely | 2 |
| E4 Blood Price | X charge (**R**) or threat, less the user's wound | 0 |
| E5 Gambler's Die | The average gain, less the average loss | 1 |
| E6 Grit Your Teeth | A heal; × 0.65 on the user; a revival 6 | Self 3, ally 4, revive 6, Ward 3, Devour 1 |
| F1 Rising Tempo | Bonus dice at a typical round (3); Enrage Timer × 0.5 | 2; 1 |
| F2 Swarm | Bonus dice at the typical count (2) | 2 |
| F3 Gather the Storm, Unleash | The strike's numbers and dice × all targets × 0.4 | 8; boss 4, major boss 2 |
| F4 Act Again | An extra turn for an ally (**R**) | Baton Pass 3 |
| G1 Tribute or Wrath | X strike dice lost: the dearer of its two branches | 2 |
| G2 Tall Poppies | X threat × targets × 0.75 for its test | 3 |
| G3 Dilemma | The cheaper branch, since the opponent chooses | 2 |
| G4 Bristling Hide | X threat per firing | 1; 0 for a boss |
| H1 Move the Goal | X progress; a round of countdown 3 | 2; Buy Time 3 |
| H2 Never Zero | X progress on a roll test, as a rider | 1 |
| H3 Study the Mechanism | Strike dice at the typical progress (2), on a roll test, as a rider | 1 on 1d, 2 on 2d |
| H4 Weak Point | A condition removed from every enemy, on a roll test, as a rider | 5 |

---

## 3. Reading a script

The system builds the lines by itself from the card's fields and blocks. Every line it builds can be corrected by the GM:
which side it lands on, how much it is on average, how often its condition holds.

**Who is helped.** A script says "the user" or "the target", not "friend" or "enemy", so the side is inferred. On the
user: a pool gained, threat lost or a helpful condition is a gain; the opposite is a drawback. On a target: strike dice,
charge or focus added, threat removed or a helpful condition make it an ally; threat added, dice removed or a harmful
condition make it an enemy. Removing a condition from a target is read as a gain (a cleanse, or stripping an enemy). When
it is the cost of the card (C2), the GM flips the line.

**`if`.** The lines inside take the limitation of its test (2.6): a test on the roll 0.75, on a condition 0.7, on a
unit's type 0.65, on a number 0.75. "Not" changes nothing; "all" multiplies; "any" takes the mildest. When the "otherwise"
also holds a gain, only one of the two ever happens: the dearer gain counts, at full price. A drawback keeps the factor of
its own branch. A test on the number of
targets is no limitation.

**"May be used if".** A requirement limits the whole card, its roll included, with the same factors.

**"For each target".** The lines inside take the targets factor (2.5). Lines outside it count once.

**"Repeat N".** The lines inside count N times, also when each round first checks that the user can pay ("up to N").

**A formula.** An amount that is a stat or a number of the roll uses a typical value: strike dice held 3, charge 2, focus
1, threat 2, wounds taken 1, successes 3, progress made 2, a maneuver's gain 3 strike dice and 1 charge, targets 1, round
3, standing allies 2 (C for the maneuver and the pools after it; J for the rest). Sums and products are worked out on
those. The GM may replace the typical value on any line. "Set a pool to…" is priced as the difference from the typical
value, and flagged for the GM to check.

**A die roll** (when WP-024 adds it) counts at its average, and a test on it at its chance.

**What it cannot read.** Notes, the trigger text of a reaction, how often anything happens at this table, what a free
flag means in this world. The GM adds those from the lists of section 2, each as a line with an amount.

---

## 4. Enemy categories

An adversity carries a category. It multiplies the recommended cost of every card that unit owns, after everything else.

| Category | Stands for | Factor |
|---|---|---|
| Common | One unit among several | × 1 |
| Sub-boss | Rather more than one unit: the leader of a group | × 0.75 |
| Boss | Half its side | × 0.5 |
| Major boss | Its whole side, alone against the party | × 0.25 |

These four factors are J. The reason behind them is C. Charge comes from maneuvers: one a turn on average from the Basic
Maneuver, and a unit that alternates maneuvers and strikes earns about half a charge per turn. A party of four earns 2
charge a round, and so do four common enemies. A boss with two minions earns 1.5 for its side, of which 0.5 is its own. A
unit alone earns 0.5. The discount gives a unit the buying power of the units it replaces: the factor is about one over
the number of units it stands for, in quarters.

**What the discount can balance.** How often a lone unit uses its strong cards, and above all its **free cards**: extras,
boosts and reactions are the only way a unit with one turn does more than one thing in a round, and charge is all that
holds them back.

**What it cannot balance.**

- **Actions.** A boss with one turn a round still acts once while four players act four times. In the model, a defense-6,
  six-wound solo with one turn loses to three basic characters 59% of the time; with two turns it almost never loses. The
  number of turns decides more than any card, and no price changes it. A boss that has more than one turn a round
  (WP-027) should step one category back towards common for each extra turn, since each turn brings its own charge.
- **Staying power.** Wounds and defense are set on the sheet: about 1.5 team actions per point of defense, for each wound.
- **A card nobody can afford.** A discount on a cost of 8 still leaves 2, which is four turns of a major boss's income.
- **Power scale.** A category is not a small step of scale. A boss meant to be hard but fair stays at the party's scale.

**With limitations and drawbacks.** The category comes last: after the × 0.2 floor of the limitations, and after the
drawbacks are subtracted. So a major boss's most limited card costs a twentieth of its gains, and a drawback is worth to a
boss the same share as everything else. A free card that rounds to 0 gets the advice line about use limits.

**Everyone else.** Characters: × 1, always; the prices are built on their income. Allies: × 1; they are run by the GM and
are one unit among several. Vehicles: × 1; a vehicle starts with 10 charge and its maneuver makes none, so its costs are a
budget for the whole fight, and the GM tunes the starting charge, not the cards. A unit that changed sides (Q34) keeps its
category. Minions are common: a minion's card may well recommend a cost it will never pay, because a card is priced for
what it does, and a minion is made weak by its sheet (one wound, defense 1 or 2).

---

## 5. Calibration

### 5.1 The shipped cards

| Card | Printed | Old tool | New | |
|---|---|---|---|---|
| Basic Maneuver, Basic Attack, Confront Challenge, Perform Task | 0 | 0 | 0 | |
| Offensive Maneuvers (6 dice, no charge face) | 0 | 0 | 0 | −0.5 for the missing charge face |
| Movement (extra) | 0 | no such type | 0 | Nothing to price |
| Power Strike (boost: 2 bonus dice per target) | 2 | 2 | 2 | |
| Focus Mind (power: focus to its maximum) | 0 | 2 | 0 | The turn allowance |
| Tactical Assist (reaction: pay 1 focus, the target is supported) | 0 | 0 or 1 | 0 | The tool depends on whether "supported" is entered as a status or a die |
| Attack Support (reaction: a friend's strike gains 1 die) | 1 | 1 | 1 | |
| Defensive Maneuvers (power: up to 2 strike dice for 1 threat each) | 0 | 1 | 0 | The turn allowance |
| Supercharge Engine (boost: 2 dice, strikes and achievements) | 2 | 3 | 2 | "One more type of action" at 0.4 instead of 1 |
| Ramming (2d+1, limit 4, then 2 threat on the user) | 0 | 0 | **1** | The modifier at 1.5. With the tool's 0.7 the new method also gives 0 |

The new method matches twelve of the thirteen printed costs. The old tool matches nine of the twelve it can price,
taking the kinder reading of *Tactical Assist*. *Ramming* is the one I move away from a printed cost, knowingly (2.1).

### 5.2 The example cards of the catalogue

"First" is the cost I printed in the first version of `card-effects.md`, by feel, before this method existed.

| Card | First | Old tool | New | |
|---|---|---|---|---|
| Take the Heat (reaction: move 2 threat from an ally to yourself) | 1 | 0 | 0 | Conserved: both methods see a gain and an equal drawback |
| Grit Your Teeth (power: heal yourself) | 3 | 3 | 3 | |
| Turn the Tables (power: 3 threat moves from you to an enemy) | 3 | 5 | 4 | The allowance pays for the threat you shed. Moving 4: tool 9, new 6; the tool's jump from 5 to 9 is its step at 4 threat |
| Study the Mechanism (2d achievement; progress made becomes strike dice) | 0 | 3 | 2 | Strike dice at 0.7; the 2d roll alone is 1 |
| Afterburner (boost: 3 dice, 2 threat on the user) | 1 | 0 | 1 | The tool multiplies the drawback by 1.4 |
| Brace (reaction: 2 guard dice) | 1 | 2 | 2 | |
| Unleash (3d+1 on all, 3 more dice, needs the user's own flag) | 2 | 8 | 8 | 4 for a boss, 2 for a major boss: the category does what my guess did |
| Tribute or Wrath (power: the target loses 2 strike dice, or gains threat) | 1 | 2 | 2 | |
| Pack Tactics (minion's 1d strike, limit 2, about 2 bonus dice) | 0 | 3 | 2 | The tool adds the dice as riders (× 1.4). See "minions" in section 4 |
| Bristling Hide (fires alone: the attacker gains 1 threat) | 0 | 1 | 1 | 0 for a boss or a major boss |

The two methods agree with each other far better than either agrees with my first guesses, which were too low on free
cards. I take that as a point for the tool's numbers.

### 5.3 Faults I found in the old tool

1. **A total below 0 is multiplied like any other.** With a net drawback, an enhancement makes the card *cheaper* and a
   limitation makes it *dearer*. Gains and drawbacks are now kept apart.
2. **Drawbacks have no ceiling.** Ten threat on yourself pays for any card. Now each has one (2.3).
3. **Limitations multiply without a floor.** Limit break, own condition and only-on-self together give × 0.05. Now × 0.2.
4. **Every status costs 2**: doomed as much as marked. Now each has its price (2.2).
5. **The threat price moves in steps**: 3 threat costs as 2, and 4 costs 5. Now smooth, through the same points.
6. **"Lower a cost by 1" costs 0.4**, so a boost can sell charge for less than charge. Now 1.
7. **Reviving (2) costs less than healing (4).** Now 6.
8. **A power gets no credit for the turn**, so no power that gives its user dice is ever worth printing. Now the allowance.
9. **The flat modifier at 0.7** (2.1).
10. **It knows no extras** and does not look at what a maneuver's faces give.

A doubt I did not act on: a reaction is free of the turn and still cheaper than the same power (× 0.9 to × 0.5). Logic
says it should cost more; years of play say it works, and a reaction's moment is not in its user's hands. Open question 3.

### 5.4 What changed, plainly

- **Improved**: points 1 to 9 above, and the enemy categories, which the tool did not have.
- **Kept as they were**: the shape (numbers, plus lines, times enhancements, times limitations, rounded); the price of a
  die, of charge, of removing dice and threat, of healing, of a reroll; the strike-dice limit and range; riders at × 1.4;
  the targets multipliers against enemies; every limitation factor; how often a reaction comes up; the rounding.
- **Only different, not better**: the system reads the card by itself, so the lists are shorter and the GM corrects
  instead of entering; strike dice at 0.7 and focus at 1.5 instead of 1 each; gifts to several allies counted in full;
  "one more type of action" at 0.4. These four are judgement, and I would give way on any of them.

---

## 6. Open questions for the author

| # | Question | Recommendation |
|---|---|---|
| 1 | **The flat modifier: 0.7 or 1.5 a point?** At your table, were cards with +1 or +2 stronger than their cost said? | 1.5. It is arithmetic and holds at every defense. It moves *Ramming* to 1; you may well leave that card at 0 |
| 2 | **The four discounts: × 1, × 0.75, × 0.5, × 0.25.** Are these the sizes you had in mind, and should a boss with two turns a round get the discount of the category below? | Yes to both. If your bosses usually fight with minions, × 0.5 is the one that matters most |
| 3 | **Reactions cheaper than powers**, as in your tool? | Keep it. If reactions prove too good, price them as extras (× 1.4 before the frequency) |
| 4 | **The turn allowance of 3 points for powers.** It is new, and it is what makes *Focus Mind* and *Defensive Maneuvers* come out at their printed 0 | Keep it, for resources to the own side only |
| 5 | **Three entries of your tool I kept without being sure what they meant at your table**: "limit break" (I read it as "hardly ever available"), "made into an object", and "action dice" (I read them as focus) | Tell me if any reading is wrong; each is one line to correct |
