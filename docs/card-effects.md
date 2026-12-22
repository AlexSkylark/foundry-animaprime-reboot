# Card effects: design guide and catalogue

Written by Fable at the owner's request, 2026-12-22. A proposal: nothing here is a rule or a commitment until the owner
picks from it (WP-024). It is written for the game's author first, and is meant to serve later as a brief for the engineers.

**How to read the labels.** Every effect in the catalogue carries one of three marks:

- **today**: the blocks that exist in `src/scripting/registry.mjs` can already express it.
- **small**: it needs a new block, value, test, pool or slot of a kind the registry already has.
- **engine**: it needs new machinery: something that fires by itself, lasts a set time, waits, asks for a choice, or
  changes the turn order.

**What was checked, and what was not.**

- Every effect marked *today* was written as a real script and passed the repository's own `validateScript` for its card
  type (69 scripts for 64 effects, none refused; 8 variants named in the text as well). The 19 trickiest were also run through
  `runScript` with sample units and gave the result described here. Three things I call *small* were confirmed to be refused
  today: bonus dice on a maneuver, a boost that reacts to the hit, and healing a wound. The scripts were throwaway and are
  not in the repository.
- Numbers marked **[c]** were calculated or simulated for this document (method in 1.1). Every other number is my
  judgement, taken from the price list in 1.2.
- Nothing here was run in Foundry. The part of the system that runs scripts during an action (WP-022) is not built yet, so
  *today* means "the blocks can say it", not "it has been seen working". What *today* expects of that part is listed in 3.3.

**Words used here that are not in the rules yet.** They are proposals, explained in section 3:

- **Edge dice**: bonus dice a unit holds for its own next roll, then they are gone.
- **Guard dice**: dice taken out of the next strike against a unit, then they are gone.
- **Spare pool**: one extra number on each unit, with a name the GM chooses ("Rage", "Heat", "Combo").
- **Use limit**: "once per turn", "once per round" or "once per combat", written on a card and enforced by the system.
- **Trigger**: an event that makes a card fire by itself ("when this unit is wounded", "at the end of the round").

---

## 1. Design guide

### 1.1 The fight in numbers

A turn is one action: a maneuver, a strike, an achievement or a power. Extras, boosts and reactions do not end the turn, so
today their charge cost is the only thing that limits them.

A die succeeds two times in three. The Basic Maneuver (6 dice) gives 3 strike dice and 1 charge on average **[c]**, so one
action is worth about four dice. That is the yardstick for everything below.

A Basic Attack against defense 5 needs 6 successes. With every die a fresh character can add (1 ability, 3 strike, 2 focus)
that is 6 dice, and all six must succeed: 9% **[c]**. So nobody is wounded from nothing. A strike that fails leaves threat
behind, at most 2 for the Basic Attack (1.9 on average with 3 strike dice, 1.3 with one, 0.7 with none **[c]**), and that threat
is rolled again by every later strike until the wound lands. The whole fight is this loop: build dice, pile threat, cash in.

Chance of a hit, by the size of the pool and the successes needed **[c]**:

| Dice in the pool | need 3 | need 4 | need 5 | need 6 | need 7 | need 8 |
|---|---|---|---|---|---|---|
| 4 | 59% | 20% | 0 | 0 | 0 | 0 |
| 6 | 90% | 68% | 35% | 9% | 0 | 0 |
| 8 | 98% | 91% | 74% | 47% | 20% | 4% |
| 10 | 100% | 98% | 92% | 79% | 56% | 30% |
| 12 | 100% | 100% | 98% | 93% | 82% | 63% |

"Need" is defense + 1, minus the card's flat modifier. Two more dice move a pool one row down: near the middle of the table
that is 25 to 35 points of hit chance.

**The simulation behind the rest of this section.** Three characters with only the basic cards attack one target. Each
maneuvers until it holds 3 strike dice, then uses the Basic Attack with all three, and spends its 2 focus dice the first time
they raise the hit chance by 15 points or more. 40,000 fights per line. Starting values are the system's defaults: defense 5,
2 wounds, 2 focus. The author's real characters and enemies will differ, and better play is a little faster (striking as soon
as one strike die is held takes 6.5 actions instead of 7.4), so trust the ratios more than the absolute numbers.

| Target's defense | 3 | 4 | 5 | 6 | 7 |
|---|---|---|---|---|---|
| Team actions until the first wound **[c]** | 5.0 | 5.8 | 7.4 | 8.8 | 10.6 |

After the first wound the pace is 7.0 actions per wound at defense 5 (5.5 at defense 4, 8.6 at defense 6) **[c]**. Three
adversities, who have no focus, need 9.4 actions for the first wound on a defense-5 character; one alone needs 7.7 **[c]**.

Four things the numbers say that may surprise. I am reporting them, not proposing to change them:

1. **Threat stops mattering after about 4.** A target that starts with 4 threat is wounded in 4.9 actions, with 6 threat in
   4.85 **[c]**. The team still has to gather dice and roll. Effects that dump a lot of threat are less dangerous than they
   look; effects that add a little threat to a *fresh* target are worth more than they look.
2. **Waiting to fill a high strike-dice limit is slower, not faster.** Loading 5 strike dice before each strike takes 7.8
   actions per wound against 7.4 **[c]**, because the threat cap wastes the extra successes.
3. **Hampering a hard goal is very strong.** One enemy hampering once a round (3 dice) raises a difficulty-8 goal from 10.0 to
   14.1 team actions, and a difficulty-10 goal from 12.8 to 21.2 **[c]**.
4. **One step of power scale is brutal.** A boss one step above the party, with a 2d+1 strike and 3 strike dice, hits a
   defense-5 character 95% of the time for 1.5 wounds on average. The party needs 15 actions per wound against that boss at
   defense 3, and 26 at defense 5 **[c]**.

### 1.2 Price list

What one of each thing is worth, in dice or in team actions against a defense-5 target.

| Thing | Worth | Basis |
|---|---|---|
| 1 strike die | ⅔ of a success, a quarter of an action | A maneuver gives 3, plus 1 charge **[c]** |
| 1 charge | 1 bonus die. In time: one maneuver turn each | Power Strike sells 2 dice for 2 charge; the Basic Maneuver earns 1 per turn **[c]** |
| 1 focus | 2 dice | Focus Mind spends a whole action for 2 focus. Focus also ignores the strike-dice limit and can cause threat |
| +2 bonus dice on one strike | A hit chance of 47% instead of 9% on a full fresh pool | Table above **[c]** |
| +2 bonus dice on every strike | 5.6 actions per wound instead of 7.4 (25% faster) | Simulated **[c]** |
| +1 flat modifier on every strike | 5.8 instead of 7.4 (22% faster); 1.5 dice per strike | Simulated **[c]**. It is also doubled by each step of power scale |
| 1 threat on a fresh enemy | 1.2 team actions for the first, 0.6 for the second, 0.45, 0.2, then nothing | Simulated **[c]** |
| 1 wound | 7 team actions, about 28 dice. Half of a starting character | Simulated **[c]** |
| A lost turn | One action: 14% of a wound for one of three attackers. For a solo, its side's whole round | See guard rail 2 |
| Burning, bleeding or poisoned | 0.83 threat per turn, 2.1 over three turns, 5 if never removed. About one team action per wound | The three are the same in the maths: each ends on one face of the die **[c]** |
| Doomed | 2 threat per turn. About two team actions per wound | Simulated **[c]**. Worth far more when the attackers are few: it does a solo's work for it |
| Weakened | The weakened attackers need 27% more actions per wound (9.4 instead of 7.4) | Simulated **[c]** |
| Dazed | 25% more actions (9.2); a maneuver gives 2 strike dice instead of 3 | Simulated **[c]** |
| Empowered / quickened | 16% fewer actions (6.2) / 7% fewer (6.9); both together 21% | Simulated **[c]** |
| Shielded | Everyone attacking the unit needs 45% more actions (10.0 instead of 6.9) | Simulated **[c]**. The strongest condition in the game |
| Hexed | 1 charge per paid card | Rule |
| Supported | 1 die, once | Rule |
| 1 reroll | A 47% roll becomes 72%, a 26% roll 45%, a 79% roll 96% | Calculated **[c]** |
| +2 progress on a goal | 2.3 team actions on a difficulty-8 goal (7.7 instead of 10.0) | Simulated **[c]** |

Rules of thumb that follow: a free card (extra, boost, reaction) should give about one die per charge; a card that takes the
turn should give about four dice of value before any cost; one threat is worth about three dice; one wound is worth a whole
round of a full team.

### 1.3 Five facts of the game that work as design tools

1. **A wound wipes the slate** (Q3): threat goes to 0 and every condition goes, good and bad. So every condition already means
   "until wounded". Stances, curses and wind-ups can use that as their clock with no new machinery, and "wound it to break
   it" becomes a tactic.
2. **Conditions are on or off.** The same one never stacks. A card that needs to grow uses threat, or a number.
3. **Three conditions do nothing by themselves**: marked, immobilized, diseased. A script can test for them, so they are three
   free flags. A world can give each a meaning ("silenced", "charging", "off balance") and enforce it with requirements on cards.
4. **Extras, boosts and reactions are free actions.** Anything they give must cost something they cannot give back.
5. **Adversities and allies have no focus, no rerolls and no maneuver styles.** Cards are the only way to give them the
   kind of play that characters get from styles, which makes simple style-like cards valuable on the GM's side.

Many effects need no script at all, only the card's numbers: the dice and flat modifier of the roll, the strike-dice limit,
the number of targets, the cost, the damage type against resistances, which actions a boost may ride on, and above all the
**gain table of a maneuver** (see A4). A minion is mostly numbers too: with 4 dice a Basic Attack drops a one-wound enemy 89%
of the time at defense 1, 59% at defense 2 and 20% at defense 3 **[c]**. A minion should have defense 1 or 2.

### 1.4 Guard rails

The golden rule says a card may break the rules of the system. These are the ways a card breaks the *game* instead, with the
limit I recommend for each. The limits are judgement, built on the numbers above.

| # | What breaks | Why | Recommended limit |
|---|---|---|---|
| 1 | **Free loops.** A free card that pays for itself, or two cards that feed each other | Nothing ends the turn, so it repeats until the pools hit the technical ceiling | A free card always costs a resource it cannot produce. A conversion loses at least half and goes one way only (A5); never print its reverse. Build use limits (3.1, item 1) and give every extra "once per turn" |
| 2 | **Turn denial.** "The target loses its turn" | Against a solo it removes the enemy side's round. In the model, a two-turn solo that loses every other round goes from a 7% to an 82% chance of losing the fight; a single lost round moves it to 15% **[c]** | No lost turns for players (it is no fun) or for solos. Elsewhere once per combat per target, cost 4 or more. Prefer soft denial: take up to 3 strike dice (three quarters of a turn), daze, hex |
| 3 | **Locks with no exit.** Conditions never expire by themselves | Weakened, dazed, hexed and shielded last until the next wound. On a unit that is hard to wound that is the whole fight | At most two conditions per card. Whoever suffers a lasting condition must have an exit: the wound, a cleansing card in reach (E6), or a price. Whenever a card grants shielded, a way to strip it must exist in the same fight (B6, E5) |
| 4 | **Wounds without a roll** | One wound is seven team actions. Two-wound units die to two cards | One wound per use, one target, never to several targets without a roll. It takes the turn, and costs 3 charge or needs a hit first. At equal power scale, no strike causes more than 2 wounds. A wound paid as a cost can never be the user's last |
| 5 | **Threat floods** | The first two threat on a fresh target are worth two actions. On a character, 4 threat is a near-certain wound | Without a roll: at most 2 threat on one target, 1 each on several. From lasting effects: at most 2 per turn on one unit, so doomed alone, or two of burning, bleeding and poisoned |
| 6 | **Dice floods.** Bonus dice ignore the strike-dice limit | Four extra dice take a full fresh pool from 9% to 79% **[c]** | +2 dice for 2 charge is the baseline. +3 needs a drawback or a condition the enemy can remove. +4 only by paying resources one for one. Anything that scales ("per wound", "per ally") stops at +3 or +4 |
| 7 | **Flat modifiers** | 1.5 dice each, and doubled per step of power scale | +1, rarely +2. Never on a unit above the party's scale |
| 8 | **Defense shifts** | Two points of defense are a 45% swing in the time to wound **[c]** | Two points up or down, through conditions only, so they cannot stack and a wound clears them. No card edits defense, maximum wounds or power scale |
| 9 | **Healing races** | A heal undoes about seven enemy actions for one action | One wound per use. Each unit healed once per combat, one revival per side per combat. It takes the turn and 3 charge |
| 10 | **Focus and rerolls** | Focus is the best die; a reroll is 20 to 25 points on a close roll **[c]** | Focus may pass its maximum (Q30), by 2 at most; one focus per turn from anything but Focus Mind. Grant one reroll at a time, hold 2 at most. Adversities and allies cannot use either |
| 11 | **Goal skipping** | Two free progress is already 2.3 actions | No more than 2 progress without a roll, never "complete the goal". A reward for completing a *repeatable* goal must be worth less than the actions spent |
| 12 | **Extra actions** | One action is four dice; chained, it is a second team | One extra action per unit per round, never from a free card, never passed on |
| 13 | **First-turn bursts** | Vehicles start a fight with 10 charge | Any "spend all your charge" effect has a ceiling (4 dice) |
| 14 | **Leaking the secret defense** | A script can read an enemy's defense, and a requirement that refuses, or a note that only sometimes shows, tells the player something about it. The same holds, more mildly, for an enemy's exact threat and wounds, which players also see only as readouts | See open question 6. Effects keyed to "threat against defense" (B7) reveal only what the readout already shows. On players' cards, prefer tests on conditions and on the readout to tests on an enemy's exact numbers |
| 15 | **Winning harder.** Rewards for hitting that make the next hit easier | The side that is ahead pulls away | A reward on a hit returns less than the strike spent (B5), or goes to someone else. Put the big bonuses on being behind (group G) |

---

## 2. The catalogue

One hundred effects, grouped by the kind of play they create. **64 today, 22 small, 14 engine.** Costs are in charge. "Both"
means players and adversaries. A hexed user pays 1 more, as always.

### A. The build-up turn

The maneuver is the most common action in the game and the least interesting. These make it a decision.

**A1 · Momentum** — both · maneuver · **today**
A 5-dice maneuver. If it gains 3 or more strike dice, also gain 1 charge. *Numbers:* no cost; the bonus comes half the time,
for 2.5 strike and 1.33 charge on average against the Basic Maneuver's 3 and 1 **[c]**. *Fun:* a small jackpot hidden in the
routine roll. *Danger and limit:* a bigger prize makes it a charge engine; keep it at 1.

**A2 · Harrying Maneuver** — both, above all adversities and allies · maneuver, one or two targets · **today**
A 4-dice maneuver; each target gains 1 threat. *Numbers:* no cost; gives up 1 strike die and a third of a charge for up to 2
threat on two different enemies. *Fun:* it gives units without styles their own "cunning", and spreads pressure instead of
stacking it. *Danger and limit:* one threat on a fresh target is worth a whole action, so never more than two targets, never
2 threat on one.

**A3 · Catch Your Breath** — player · maneuver · **today**
A 3-dice maneuver; if the user's focus is below its maximum, gain 1 focus. *Numbers:* 1.5 strike, half a charge and 1 focus,
about four dice, the same as any action **[c]**. *Fun:* removes the dead turn of Focus Mind for a player who needs one die.
*Danger and limit:* never above the maximum here, or it replaces Focus Mind.

**A4 · Gather Power** — both · maneuver · **today**
A 6-dice maneuver whose gain table gives charge on 4 to 6 and nothing else; the user gains 1 threat. *Numbers:* 3 charge a
turn, no strike dice. *Fun:* a clear "I am winding up" turn that the other side can read and punish. *Danger and limit:* it
feeds every expensive card, so the threat stays, and no card should turn charge back into strike dice at better than 2 for 1.

**A5 · Burn the Reserve** — both · extra · **today**
Needs 2 strike dice: lose 2, gain 1 charge. *Numbers:* no cost. *Fun:* a way to reach the cost of a power this turn.
*Danger and limit:* guard rail 1. One way, 2 for 1, and no reverse card anywhere in the world.

**A6 · Second Gear** — both · boost for maneuvers · **small**
The boosted maneuver rolls 2 more dice. *Numbers:* cost 1, for 1 strike die and a third of a charge on average. *Fun:* a use
for a stray charge on a turn with nothing to hit. *Danger and limit:* at cost 0 it is a loop. *Needs:* bonus dice on maneuvers.

### B. The big hit

**B1 · Executioner** — both · strike · **today**
Against a target that has already taken a wound, add 2 bonus dice. *Numbers:* no cost; give the card a low strike-dice limit
(2) to pay for it. *Fun:* rewards finishing what the team started. *Danger and limit:* on adversaries it chases the weakest
character; give it to one enemy per fight, not to all.

**B2 · Unload** — both · strike or boost · **today**
Before the roll, spend up to 4 charge; each one is a bonus die. *Numbers:* card cost 0. Four dice take a full fresh pool from
9% to 79% **[c]**. *Fun:* the all-in turn, and a reason to save. *Danger and limit:* guard rails 6 and 13; the ceiling of 4
matters most for vehicles. Today it always spends as much as it can; letting the user choose the amount is engine (I5).

**B3 · Rending Strike** — both · strike · **today**
If the strike does not hit but rolled 2 or more successes, the target starts bleeding. *Numbers:* no cost; bleeding is worth
about 2 threat over three turns **[c]**. *Fun:* the near miss still leaves something behind. *Danger and limit:* one condition per
card; with several targets, cost 2.

**B4 · Relentless** — both · strike · **today**
If the strike hits, the target gains 2 threat after its threat was reset. *Numbers:* cost 2; the next wound comes 1.8 actions
sooner **[c]**. *Fun:* keeps the pressure on enemies with many wounds, where each wound normally starts over. *Danger and
limit:* on a boss against two-wound characters it is a death sentence; 1 threat there.

**B5 · Chain Kill** — both · strike, several targets · **today**
For each target hit, gain 1 strike die. *Numbers:* no cost. *Fun:* mowing through minions carries into the next turn.
*Danger and limit:* guard rail 15: the refund stays below what the strike spent.

**B6 · Shieldbreaker** — both · strike · **today**
Against a shielded target add 2 bonus dice; if the strike still does not hit, the target loses shielded. *Numbers:* cost 1;
shielded is worth about 3 dice to its owner, so this cancels most of it, then all of it. *Fun:* the answer to a turtle.
*Danger and limit:* none to speak of; every world that has shielded needs one of these.

**B7 · Opportunist** — both · strike · **today** (clumsy; a readout test would be *small*) · ⚠ touches the secret defense
Usable only when the target's threat is more than 60% of its defense, the point where players see "vulnerable". A strong roll
(3d+2) with a low strike-dice limit (2). *Numbers:* no cost; at threat 4 against defense 5 it hits 96% of the time **[c]**.
*Fun:* a card that cannot make an opening and never wastes one; it makes the readout matter. *Danger and limit:* the
refusal tells the player only what the readout already shows. Today's script compares threat × 5 with defense × 3, and reads
the base defense without shielded.

**B8 · Piercing** — both · strike · **small**
This strike ignores the target's resistance. Variants with the same block: it counts the target as weak to it, or it adds 1
to the flat modifier under a condition. *Numbers:* cost 1 for ignoring resistance; cost 2 for weakness, which doubles the ability dice.
*Fun:* the specialist's tool. *Danger and limit:* guard rail 7 for the modifier. *Needs:* a "change this roll" block; the rules
already take all three as inputs.

**B9 · Critical** — both · strike · **small**
If the roll shows two or more sixes, something extra happens: the target is dazed, or gains 1 threat above the cap.
*Numbers:* no cost; two sixes come 26% of the time on 6 dice and 46% on 9 **[c]**. *Fun:* a moment of luck that every big pool
can hope for. *Danger and limit:* never an extra wound. *Needs:* "sixes rolled" as a number of the roll.

**B10 · Twin Wound** — both · strike · **small**
If the strike hits a marked target, it causes 1 more wound and the mark is spent. *Numbers:* cost 3. *Fun:* the pay-off of a
whole team's set-up. *Danger and limit:* guard rail 4; 2 wounds is the ceiling at equal scale, and a two-wound character
dies to it, so players only, or bosses with a clear warning. *Needs:* wounds as something a script may change.

### C. Clocks

Effects that make time work for one side.

**C1 · Mark of Doom** — both · power, one target · **today**
The target is doomed. *Numbers:* cost 3 and the turn. Two threat every turn until the wound. *Fun:* a visible clock; the
victim must cleanse, hide behind shielded, or race. *Danger and limit:* guard rail 5. Cast by a solo boss it is nearly a
wound in three rounds. One doomed unit at a time (by text today).

**C2 · Detonate** — both · extra · **today**
Remove burning, bleeding or poisoned from the target (one of them): it gains 2 threat now. *Numbers:* cost 1; that is what the
condition would give over the next three turns **[c]**. *Fun:* let it tick or cash it in now, before a wound clears it.
*Danger and limit:* 2 threat, one condition per use.

**C3 · Spread the Sickness** — both · power, up to three targets · **today**
If the first target is poisoned, every target becomes poisoned. *Numbers:* cost 2. *Fun:* one good hit turns into a problem for
the whole group. *Danger and limit:* three targets at most; one condition.

**C4 · Critical Mass** — both · power · **today**
A target with two of burning, bleeding and poisoned loses all three and is doomed. *Numbers:* cost 1. Two of them give 1.7
threat a turn and fade; doomed gives 2 and does not. *Fun:* two players with different cards build it together. *Danger and
limit:* as C1.

**C5 · Return to Sender** — both · reaction, one target · **today**
Every burning, bleeding or poisoned on the user moves to the target. *Numbers:* cost 2. *Fun:* the best feeling in a
counterplay card: your weapon is now your problem. *Danger and limit:* not for doomed, which would be a swing of four actions.

**C6 · Exposed** — both · power or strike rider · **small**
A new condition, the mirror of shielded: defense −2. *Numbers:* cost 3 as a power. The team wounds an exposed defense-5 enemy in
3.7 actions instead of 6.9 **[c]**. *Fun:* the armour-breaker everyone then piles on. *Danger and limit:* guard rail 8; it is
the strongest debuff, and the wound it causes clears it, which is the right length. *Needs:* one new condition and one line
in the defense rule.

**C7 · Withering** — both · power · **engine**
At the start of each of its turns the target loses 1 strike die, until it is wounded. *Numbers:* cost 2. *Fun:* a slow
strangle that makes "spend it now" the right answer. *Danger and limit:* guard rail 3. *Needs:* a trigger at the start of a turn.

**C8 · Slow Fuse** — both · power · **engine**
The target gets a fuse of 2. At the start of the user's turn it counts down; at 0 the target gains 4 threat. A wound on the
target, or a cleanse, removes it. *Numbers:* cost 2. *Fun:* everyone sees it coming and has two rounds to answer. *Danger and
limit:* 4 threat is the most a delayed effect should do, since past 4 it is wasted anyway. *Needs:* a turn trigger and the spare pool.

**C9 · Flash** — both · power or strike rider · **engine**
The target is dazed and weakened until the end of its next turn. *Numbers:* cost 1. *Fun:* a debuff light enough to hand out
freely. *Danger and limit:* short conditions are the safe ones; this is the form to prefer on players. *Needs:* a duration on a condition.

### D. Set-up and pay-off

Cards that are weak alone and strong together, so that players talk to each other.

**D1 · Mark the Prey** — both · extra, one target · **today**
The target is marked. *Numbers:* cost 1. Worth nothing by itself. *Fun:* the cheapest possible "everyone, this one". *Danger
and limit:* marked is one of only three flags; decide per world what it means.

**D2 · Hunter's Strike** — both · strike · **today**
Add 2 bonus dice against a marked target. *Numbers:* no cost. If the whole team carries such a card, a mark is worth 25% of the
time to wound **[c]**. *Fun:* one player sets up, anyone cashes in. *Danger and limit:* keep the mark's other pay-offs modest.

**D3 · Cash In** — both · strike · **today**
Against a marked target add 4 bonus dice, and the mark is removed, hit or miss. *Numbers:* cost 1. *Fun:* with D2 it is a
real choice: keep the steady +2 for everyone, or burn it for one big roll. *Danger and limit:* guard rail 6; 4 is the ceiling.

**D4 · Hand-off** — player, ally · reaction, one target · **today**
Give the target 2 of your strike dice (a variant gives 2 charge). *Numbers:* no cost. *Fun:* lets one character be the
battery and another the cannon. *Danger and limit:* funnelling is the point; the receiver's strike-dice limit caps it.

**D5 · Silence by convention** — both · power · **today**
A card makes its target diseased; in this world that means "silenced", and every power on the other side carries the
requirement "not diseased". *Numbers:* cost 2. *Fun:* a hard counter the victim removes by taking a wound or being cleansed.
*Danger and limit:* guard rail 3. It works only on cards that carry the requirement, so it is a convention the GM keeps.

**D6 · Combo Counter** — both · strikes · **small**
Every strike that does not hit adds 1 to the target's spare pool; the finisher adds 1 bonus die per point, up to 4, and
empties it. *Numbers:* no cost. *Fun:* visible build-up that belongs to the team. *Danger and limit:* cap 4; a wound should
empty it. *Needs:* the spare pool.

**D7 · Open the Line** — both · reaction or extra, one target · **small**
The target gains 2 edge dice for its next roll. *Numbers:* cost 2. *Fun:* helping a friend's strike, which today only
maneuvers and achievements allow (supported). *Danger and limit:* a unit holds 3 edge dice at most. *Needs:* edge dice.

**D8 · Baton Pass** — player · power · **engine**
An ally who has already acted this round may act again. *Numbers:* cost 3, once per round for the whole side. *Fun:* the team
decides who gets the moment. *Danger and limit:* guard rail 12; never usable on yourself. *Needs:* a turn-order operation and a use limit.

### E. Protection and counterplay

Reactions are played by hand when the event on the card happens. That already works; what is missing is help for the roll
itself (edge and guard dice) and cards that fire alone (triggers).

**E1 · Parry** — both · reaction · **today**
After a strike against you fails to wound: lose 1 strike die and 1 threat. *Numbers:* cost 1. *Fun:* spending offense on
defense is a real decision. *Danger and limit:* removing 2 per use would let two careful fighters stall forever; the charge
cost is its only brake until use limits exist.

**E2 · Take the Heat** — player, ally · reaction, one target · **today**
Move up to 2 threat from an ally to yourself. *Numbers:* cost 1. *Fun:* tanking in a game with no taunt: the sturdy
character drinks the danger. *Danger and limit:* none, as threat is conserved.

**E3 · Bodyguard** — both · reaction · **today, as text**
"The strike is aimed at me instead": the attacker retargets before rolling; the script only shows the note and gives the user
1 threat. *Numbers:* cost 1. *Fun:* the classic. *Danger and limit:* the system does not enforce it; doing so would mean
stopping another player's roll, which I advise against (3.2).

**E4 · Riposte** — both · reaction, target the attacker · **today**
After a strike against you fails to wound: lose 1 strike die, the attacker gains 1 threat. *Numbers:* cost 1. *Fun:* makes
attacking the wrong target feel bad. *Danger and limit:* one per strike, by text today. Firing by itself is *engine*.

**E5 · Strip Away** — both · power, one target · **today**
The target loses shielded, empowered, quickened and supported. *Numbers:* cost 2. *Fun:* the answer to stances and wind-ups.
*Danger and limit:* none.

**E6 · Purge** — both · power, one target · **today**
The target loses burning, bleeding, poisoned, doomed, dazed, weakened and hexed. *Numbers:* cost 2; a self-only version as an
extra, cost 1, that also costs 1 strike die. *Fun:* the exit that guard rail 3 demands. *Danger and limit:* if every character
carries it, conditions stop mattering: one per party.

**E7 · Disarm** — both · extra, one target · **today**
Take 1 strike die from the target, then it loses 1 more. *Numbers:* cost 2. *Fun:* the soft version of a stun. *Danger and
limit:* two dice are two thirds of a maneuver; as an extra it repeats, so the cost must stay at 2.

**E8 · Tax the Caster** — both · power, one target · **today**
The target is hexed and loses 1 charge. *Numbers:* cost 1. *Fun:* starves the enemy that lives on expensive cards. *Danger and
limit:* hexed lasts until a wound; fine on enemies, heavy on a player without E6.

**E9 · Brace** — both · reaction · **small**
Gain 2 guard dice, or give them to an ally in your zone. *Numbers:* cost 1. Against one strike, a pool of 10 falls from 79% to
47%, a pool of 8 from 47% to 9% **[c]**. Braced against every second strike, a unit takes 8.1 actions to wound instead of 6.9
**[c]**. *Fun:* a defense you choose at the right moment, and that the attacker can bait out. *Danger and limit:* hold 3 at
most; once per round. *Needs:* guard dice.

**E10 · Break Concentration** — both · reaction, one target · **small**
The target's armed boost is disarmed, with no refund. *Numbers:* cost 2. *Fun:* the boost is declared before the action, which
is exactly the window a counter needs. *Danger and limit:* it wastes the victim's charge; fair at cost 2. *Needs:* one new block.

**E11 · Ward** — both · power, one target · **engine**
The next wound the target takes is undone at once. *Numbers:* cost 3, once per combat. *Fun:* a promise to a friend. *Danger
and limit:* guard rail 9. The wound still clears threat and conditions. *Needs:* a trigger on being wounded, healing, a use limit.

**E12 · Knock Senseless** — both · strike rider or power · **engine**
The target loses its next turn. *Numbers:* cost 4, once per combat per target. *Fun:* for whoever plays it. *Danger and
limit:* guard rail 2. I would not build it in the first version (3.2).

### F. Risk and reward

**F1 · Double or Nothing** — both · strike · **today**
On a hit gain 3 strike dice; otherwise gain 2 threat. *Numbers:* no cost. *Fun:* both outcomes change the next turn. *Danger
and limit:* use it on a card with a weak roll.

**F2 · Burn Bright** — player, boss · power · **today**
The user becomes empowered, quickened and doomed. *Numbers:* cost 1. About a fifth more output **[c]**, and a wound within
two or three rounds, which ends all three. *Fun:* a stance with its own clock, built from one rule. *Danger and limit:* none:
the wound is the limit. Without doomed and at cost 2 it is the plain stance, "until wounded".

**F3 · Overclock** — player · power · **today**
Focus becomes its maximum plus 2; the user is hexed. *Numbers:* no cost. Four focus instead of Focus Mind's two. *Fun:* the
owner's own example of the golden rule, with a price. *Danger and limit:* guard rail 10.

**F4 · Drop Guard** — both · strike · **today**
Usable only while shielded: lose shielded, add 3 bonus dice. *Numbers:* no cost. *Fun:* turns a defensive turn into a set-up
for an attack. *Danger and limit:* a card that gives shielded freely would make it a loop of free dice; that card must take the turn.

**F5 · Blood Price** — player, boss · power or extra · **small**
Take 1 wound: gain 4 charge. *Numbers:* no cost; not usable on the last wound. *Fun:* the most dramatic cost there is.
*Danger and limit:* guard rail 4. If a card wound is a full wound (open question 1) it also clears the user's threat and
conditions, which makes this a strong cleanse. *Needs:* wounds as something a script may change.

**F6 · Gambler's Die** — both · extra · **small**
Roll a die: on 1 or 2 lose your strike dice, on 3 to 5 gain 2 edge or strike dice, on 6 gain 4. *Numbers:* cost 1. Worth
+1.67 dice minus a third of the dice held, so it pays while holding fewer than 5 **[c]**. *Fun:* pure table noise. *Danger
and limit:* once per turn. *Needs:* a die roll as a value.

### G. Comebacks

Bonuses for the side that is losing keep a fight alive (guard rail 15).

**G1 · Cornered** — both · boost for strikes · **today**
Usable only on the last wound: 3 bonus dice against each target. *Numbers:* cost 1. *Fun:* the last stand. *Danger and limit:*
on a two-wound unit "last wound" is half the fight; fine.

**G2 · Wrath** — both · strike · **today**
Usable only while carrying 4 or more threat; afterwards lose 2 of it. A strong card: 2d+1, strike-dice limit 4. *Numbers:* no
cost. Against a fresh defense-5 target it hits 35% of the time, 74% with 2 focus **[c]**. *Fun:* being battered is the
resource. *Danger and limit:* at 3d+1 it would hit 86% from nothing **[c]**, which is too much.

**G3 · Turn the Tables** — both · power, one target · **today**
Swap your threat with the target's, if yours is higher. *Numbers:* cost 3 and the turn. *Fun:* the biggest swing in the
catalogue. *Danger and limit:* one per fight. Past 4 the threat is mostly wasted on the receiver, which softens it. On an
adversary, show the players the card exists before it is used.

**G4 · Avenge** — both · reaction · **today**
When an ally is defeated: gain 3 strike dice and, for characters, 1 focus. *Numbers:* no cost. *Fun:* a loss becomes a beat in the
story. *Danger and limit:* none. Firing by itself is *engine*.

**G5 · Rally** — both · power, several allies · **today**
Each target loses 1 threat and gains 1 strike die. *Numbers:* cost 2. *Fun:* the leader's turn. *Danger and limit:* 1 each.

**G6 · Underdog** — both · strike or boost · **small**
One bonus die for each standing enemy beyond the number of standing allies, up to 3. *Numbers:* no cost. *Fun:* the last
character standing gets dangerous. *Danger and limit:* cap 3. *Needs:* a count of units.

**G7 · Grit Your Teeth / Back on Your Feet** — player, ally, boss · power · **engine**
Heal 1 wound on yourself; or bring a defeated ally back with one wound healed. *Numbers:* cost 3 and the turn; once per
combat. *Fun:* the save. *Danger and limit:* guard rail 9; without the limit it stalls every fight. *Needs:* healing (small)
and a use limit, which is why it is not *small*.

### H. Escalation across rounds

**H1 · Ritual** — adversary · power, target a goal · **today**
A hostile goal gains 2 progress with no roll. *Numbers:* cost 2. *Fun:* a second clock the players must split up to stop.
*Danger and limit:* guard rail 11. Remember how strong hampering is (1.1): give the goal difficulty 8 or more only if you want
the players able to stall it for good.

**H2 · Bloodied Fury** — both · strike · **today**
One bonus die per wound the user has taken, up to 3. *Numbers:* no cost. *Fun:* a boss that gets worse as it loses. *Danger and
limit:* cap 3.

**H3 · Rising Tempo** — both · strike or boost · **small**
One bonus die per round after the first, up to 3. *Numbers:* no cost. *Fun:* the fight speeds up without anyone doing
anything. *Danger and limit:* cap 3. *Needs:* the round number as a value.

**H4 · Enrage Timer** — adversary · any card · **small**
From round 5 on, the card is stronger: 2 more dice, or a second target. *Numbers:* no cost. *Fun:* a deadline the GM never
has to announce twice. *Danger and limit:* tell the players at the start. *Needs:* the round number.

**H5 · Building Rage** — both · several cards · **small**
Some cards add 1 to the user's spare pool (a maneuver, being struck); one card spends it all for 1 bonus die each, up to 4.
*Numbers:* no cost. *Fun:* a personal meter with a name. *Danger and limit:* cap 4, emptied when the fight ends. *Needs:* the
spare pool.

**H6 · Mounting Dread** — adversary · passive · **engine**
At the end of each round every enemy gains 1 threat. *Numbers:* the team is wounded about 20% sooner (5.6 actions instead of
6.9) **[c]**. *Fun:* nobody is safe at the back. *Danger and limit:* guard rail 5; 1 a round. *Needs:* a round trigger and
"every enemy".

### I. Choices for the opponent

**I1 · Tribute or Wrath** — both · power, one target · **today**
The target loses 2 strike dice; for each die it cannot lose, it gains 1 threat. *Numbers:* cost 1. *Fun:* the opponent chooses
in advance, by what they hold. *Danger and limit:* 2.

**I2 · Challenge** — both · extra, one target · **today, as text**
The target is marked, with the note "strike the challenger with your next strike or gain 2 threat". *Numbers:* cost 1. *Fun:*
a real dilemma for the GM or the player. *Danger and limit:* enforced by the table. Enforcing it in the system needs a trigger.

**I3 · Tall Poppies** — both · power, several targets · **today**
Each target holding 4 or more strike dice gains 2 threat. *Numbers:* cost 2. *Fun:* punishes hoarding, so its mere presence
changes how the other side plays. *Danger and limit:* 2 threat.

**I4 · Feint of Weakness** — both · power · **today**
Gain 5 strike dice and 2 threat. *Numbers:* no cost; one die more than a maneuver, and no charge. *Fun:* an open invitation
the other side may or may not take. *Danger and limit:* useful only with a high strike-dice limit.

**I5 · Dilemma** — both · power or strike rider · **engine**
The user asks the opponent at the table, then picks the answer in the roll window: lose 2 strike dice, or start burning.
*Numbers:* cost 1. *Fun:* the opponent takes part in your turn. *Danger and limit:* both branches must be worth about the
same. *Needs:* a choice in the roll window. The same piece lets a user choose an amount (B2).

**I6 · Bristling Hide** — adversary, player tank · passive reaction · **engine**
Whoever strikes this unit and fails to wound it gains 1 threat. *Numbers:* at most twice a round. *Fun:* "who attacks it?"
becomes a question. *Danger and limit:* guard rail 5. *Needs:* a trigger on being struck, and "the unit that did it".

### J. Goals and races

**J1 · Breakthrough** — both · achievement · **today**
On completing the goal gain 2 strike dice and 1 charge. *Numbers:* no cost. *Fun:* finishing a goal throws you back into the
fight. *Danger and limit:* guard rail 11 on repeatable goals.

**J2 · Never Zero** — both · achievement · **today** (safe only on your own side's goals)
If the roll made no progress and did not complete the goal, it gains 1 anyway. *Numbers:* no cost. *Fun:* no wasted turn.
*Danger and limit:* used to hamper, today's script would *add* to the enemy's goal; a "same side" test (small) fixes that.

**J3 · Sabotage** — both · power, target a goal · **today**
The goal loses 2 progress. *Numbers:* cost 2. *Fun:* the saboteur's role. *Danger and limit:* 2; see 1.1 on hampering.

**J4 · Study the Mechanism** — player · achievement · **today**
Gain 1 strike die for each progress die the roll added. *Numbers:* no cost. *Fun:* work on the goal feeds the fight, so the
goal-runner is not out of it. *Danger and limit:* at most 2 with the basic roll.

**J5 · Buy Time / Hasten** — both · power, target a looming goal · **small**
The goal's countdown gains or loses a round. *Numbers:* cost 2, once per goal. *Fun:* direct play on the clock. *Danger and
limit:* one round. *Needs:* the countdown as something a script may change.

**J6 · Weak Point** — player · achievement · **small**
On completing the goal every enemy loses shielded, or becomes exposed. *Numbers:* no cost; the goal is the cost. *Fun:* the
goal is part of the boss. *Danger and limit:* guard rail 8. *Needs:* "every enemy".

### K. Vehicles and crews

Vehicles start with 10 charge and their maneuver makes none: charge is fuel. They also have rerolls and no styles.

**K1 · Emergency Reserves** — vehicle · power · **today**
With 2 charge or less, gain 3. *Numbers:* no cost; takes the turn. *Fun:* running dry is a moment. *Danger and limit:* the
"2 or less" keeps it from being a pump.

**K2 · Feed the Engine** — player aboard · extra, target a vehicle · **today**
Give the vehicle up to 2 of your charge. *Numbers:* no cost. *Fun:* the crew is the fuel line, which gives passengers a job.
*Danger and limit:* conserved, so none.

**K3 · Tank Buster** — both · strike · **today**
Against a vehicle add 2 bonus dice; if the strike does not hit, the vehicle loses 2 charge. *Numbers:* cost 1. *Fun:* the
fuel leak hurts a unit that cannot refill. *Danger and limit:* 2.

**K4 · The shipped vehicle cards, as scripts** — vehicle · strike, power, boost · **today**
Three shipped cards are text only and can be scripted now: *Ramming* (gain 2 threat after the strike), *Defensive Maneuvers*
(twice: if you hold a strike die, lose it and lose 1 threat) and *Supercharge Engine* (2 bonus dice per target). *Fun:*
they do what they say. *Danger and limit:* none. The fourth, *Attack Support*, is K7.

**K5 · Afterburner** — vehicle · boost for strikes and achievements · **today**
3 bonus dice against each target; the vehicle gains 2 threat. *Numbers:* cost 1, against Supercharge's 2 charge for 2 dice.
*Fun:* cheap power paid in danger. *Danger and limit:* guard rail 6; the threat is the drawback.

**K6 · Recalibrate** — vehicle, player · power · **small**
Gain 1 reroll, holding 2 at most. *Numbers:* cost 2 and the turn. *Fun:* fuel into certainty. *Danger and limit:* guard rail 10.
*Needs:* rerolls as something a script may read and change.

**K7 · Attack Support** — vehicle · reaction, one target · **small**
The shipped card: a friendly unit about to strike gains 1 edge die. *Numbers:* cost 1, as shipped. *Fun:* the vehicle helps
without taking the kill. *Danger and limit:* none. *Needs:* edge dice. Today nothing can add a die to someone else's strike.

### L. Allies

Allies act last and have no focus, rerolls or styles. Their best cards give things to characters.

**L1 · Fetch and Carry** — ally · maneuver, one target · **today**
Everything the maneuver gains goes to the target. *Numbers:* no cost; a 5-dice roll. *Fun:* the players plan the next round
around what the ally hands over. *Danger and limit:* none; it is one action moved to another unit.

**L2 · Cheer** — ally · power, up to two targets · **today**
Each character targeted gains 1 focus if below its maximum. *Numbers:* cost 1. *Fun:* the mascot matters. *Danger and limit:*
two targets; never above the maximum.

**L3 · Command** — player · power, target an ally · **today**
The ally gains 3 strike dice and supported. *Numbers:* cost 1. *Fun:* a player spends a turn to make the ally's turn count.
*Danger and limit:* none.

**L4 · Loyal Beast** — ally · passive reaction · **engine**
When its master is wounded, the ally gains 3 strike dice and may strike before the allies' usual place in the round.
*Numbers:* once per round. *Fun:* the companion has a personality. *Danger and limit:* guard rail 12. Played by hand, without
the early turn, it is *today*. *Needs:* a trigger on another unit's wound.

### M. Solo bosses

A solo has one action against three or four. In the model, a defense-6, six-wound solo with one turn a round loses to three
basic characters 59% of the time; with two turns a round it almost never loses **[c]**. The action count decides, far more
than the cards. These effects are about the rest.

**M1 · Shrug Off** — adversary · power · **today**
Lose every harmful condition and 2 threat. *Numbers:* no cost; it takes the turn. *Fun:* the boss spends its turn undoing the
players' work, which is a window for them. *Danger and limit:* as a free action it would erase every clock in group C.

**M2 · Second Form** — adversary · any card · **today**
Requirements keyed to wounds taken: some cards unlock at 3 wounds, others lock. *Numbers:* none. *Fun:* the fight changes
shape halfway. *Danger and limit:* none.

**M3 · Gather the Storm, then Unleash** — adversary · power, then strike on all · **today**
The power marks the boss as charging (immobilized) with a note for the table. The strike is usable only while charging,
removes the mark and adds 3 dice against every target. *Numbers:* power cost 2; strike 3d+1. An unprepared character is
wounded 35% of the time, one already under 2 threat 74% **[c]**. *Fun:* a wound clears conditions, so wounding the boss in
between cancels the storm. The rules already do the interrupt. *Danger and limit:* guard rail 4 does not apply (it rolls); keep
the strike-dice limit at 3.

**M4 · Roar** — adversary · power, several targets · **today**
Each target loses 1 strike die and gains 1 threat. *Numbers:* cost 2. *Fun:* a whole-party effect that is not damage. *Danger
and limit:* 1 and 1.

**M5 · Zones and reinforcements** — adversary · power · **today, as text**
A note on the card: "the lower zone is burning: whoever ends a turn there gains burning", or "two guards arrive next round".
*Numbers:* none. *Fun:* the fight moves. *Danger and limit:* the GM applies it by hand. The system does not model zones and
should not create tokens (3.2).

**M6 · Devour** — adversary · power, target one of its own minions · **small**
The minion takes a wound; the boss heals one. *Numbers:* cost 2, takes the turn. *Fun:* gives the players a reason to clear
the minions first. *Danger and limit:* guard rail 9; the minions are the limit. *Needs:* wounds as something a script may change.

**M7 · Regeneration** — adversary · passive · **engine**
At the start of its turn the boss loses 1 threat. *Numbers:* the party needs 8.2 actions per wound instead of 6.9; at 2 threat a
turn, 10.8 **[c]**. *Fun:* burst beats patience, which rewards coordination. *Danger and limit:* 1 a turn; 2 only with a way
to switch it off (J6). *Needs:* a trigger at the start of a turn.

**M8 · Many Limbs** — adversary · a number on the unit, not a card · **engine**
The boss takes two or three turns a round. *Numbers:* see the model above. *Fun:* the boss keeps up with the table. *Danger
and limit:* guard rail 12; two turns is already decisive, three is for five or more players. There is no way round the
machinery: WP-025 makes several tokens of one linked actor a single unit with one turn a round, on purpose. *Needs:* a
number on the unit that the turn order reads, and a decision on whether its start-of-turn conditions fire once a round or
once a turn.

### N. Minions and swarms

**N1 · Nip at the Heels** — adversary · strike · **today**
A weak strike (1d, strike-dice limit 1); if it does not hit, the target loses 1 strike die. *Numbers:* no cost. *Fun:*
ignoring the minions costs something. *Danger and limit:* 1.

**N2 · Orders!** — adversary · power, several targets · **today**
Each adversity targeted gains 2 strike dice. *Numbers:* cost 1. *Fun:* "kill the captain first". *Danger and limit:* 2 each.

**N3 · Swarm** — adversary · strike · **small**
One bonus die per other standing minion, up to 3. *Numbers:* no cost. *Fun:* each minion killed weakens the rest. *Danger and
limit:* cap 3. *Needs:* a count of units.

**N4 · Sacrificial Lunge** — adversary · power, one target · **small**
The minion takes its last wound; the target gains 3 threat. *Numbers:* no cost. *Fun:* a minion that is a threat because it
is expendable. *Danger and limit:* guard rail 5 allows 2; the third is paid with the minion's life. *Needs:* wounds as something a script may change.

**N5 · Death Rattle** — adversary · passive · **engine**
When this unit is defeated, whoever did it gains 1 threat, or every other minion gains 1 strike die. *Numbers:* none. *Fun:*
killing in the right order matters. *Danger and limit:* 1. *Needs:* a trigger on being defeated.

---

## 3. What to build

### 3.1 Ranked

The smallest set that unlocks the most. "Unlocks" lists the catalogue effects that become possible; an effect that needs two
items is listed under the later one.

| # | What | Kind | Unlocks | Notes |
|---|---|---|---|---|
| 1 | **Use limits on a card**: once per turn, round or combat. A field on the card; the count lives in the fight's record | engine, light | Makes safe everything free: A5, D1, E1, E4, E7, E9. Required by G7, D8, E11, E12 | The most important guard rail (1). Not a block |
| 2 | **Wounds and rerolls as pools** a script may change: heal, wound, grant a reroll | small | B10, F5, M6, N4, K6; with item 1, G7 | The minimum the owner asked for (Q33). Depends on open question 1 |
| 3 | **Edge dice and guard dice**: two numbers on every unit, used up by the next roll | small | D7, K7 (a shipped card), E9 | One data field each and one line in the pool builder; guard removes dice from the end of the pool as resistance does. They replace most needs for "until the next turn" |
| 4 | **Other units**: a block "for each unit" (allies, enemies, everyone; optionally with a condition), and the count as a value | small | G6, N3, J6. G5, L2, M4 and N2 no longer need the user to target everybody | The script must be given the units in the fight, with their sides as WP-025 defines them |
| 5 | **Triggers on a card**: start of the owner's turn, end of the round, when the owner is struck, wounded or defeated, when an ally is wounded or defeated. The card fires after the event | engine | C7, E11, H6, I6, L4, M7, N5; E4 and G4 by themselves | The largest piece. Build the first two triggers first: the fight already does this for burning and doomed |
| 6 | **A pack of values and tests**: round number, a die roll, sixes rolled, the smaller or larger of two numbers, "on my side", the threat readout, a looming goal's countdown | small | H3, H4, F6, B9, J5; makes J2, J3 and B7 safe and simple | Each is one entry in the registry. "On my side" must use the side rule of WP-025, not the unit's type |
| 7 | **A spare pool** on every unit, with a name the GM writes on the sheet | small | D6, H5; with item 5, C8 | One, not a general system of counters (open question 7) |
| 8 | **A boost's "after the roll"**, and **bonus dice on maneuvers** | small | A6; boost versions of B3, B4, B5, F1, J1 | Both are refused today |
| 9 | **A "change this roll" block**: ignore resistance, count as weakness, flat modifier | small | B8 | The rules already take these as inputs |
| 10 | **Exposed** (a condition: defense −2) and a **"disarm the boost"** block | small | C6, E10 | Exposed is a rule decision (open question 3) |
| 11 | **Durations on conditions**: until the end of the round, or of the bearer's next turn | engine | C9 | Less urgent than it looks: the wound is already the game's duration, and items 3 and 5 cover most of the rest |
| 12 | **A choice in the roll window**: one of several branches, or an amount | engine | I5; a chosen amount for B2 | The user chooses, also when the card says the opponent does: they ask at the table |
| 13 | **Turn-order operations**: act again, lose a turn, turns per round | engine | D8, E12, M8 | See 3.2 and open question 5 |

A first wave of items 1 to 4 and 6 is all *small* except the use limits. It brings 17 more effects and repairs a shipped card. Item 5
brings 7 more, 8 with the spare pool, and is the one real piece of engine work worth doing early.

Mind the weight: the scripting code already takes about a quarter of the 60 kB budget (WP-018 gate). Items 2, 3, 6, 7, 9 and 10
are entries in tables. Items 4, 5 and 12 are code.

### 3.2 What I would not build

- **Interrupts.** A reaction that stops someone else's roll and waits for a decision (cancel that strike, redirect it, change
  its dice after seeing them). It needs a paused roll and a second player's answer, and the query layer is built on not
  waiting for people. Reactions played before the roll (E3, E9) and cards that fire after it (item 5) cover the play.
- **Lost turns** (E12). The numbers in guard rail 2 are the reason. Soft denial is already *today* (E7, I1, M4).
- **Summoning.** No tokens, actors or items created by a script, which also rules out "gain a resistance". The GM places the
  token; the card carries a note (M5).
- **Zones.** The owner settled that the system does not model them. A zone effect stays text or a marker.
- **Cards that edit a unit's sheet**: defense, maximum wounds, power scale, focus maximum. Shielded, exposed and guard dice do
  the job and end by themselves.
- **Cards that play other cards**: copy, repeat, "make a free Basic Attack". One card would then inherit every problem of
  every other.
- **Free variables and text that shows numbers.** The spare pool is the one variable. Numbers in notes are how a secret
  defense leaks.
- **Extra wounds from luck or scaling** ("one more wound per 3 successes"). The power scale rule already does this for
  bosses, and it is the most dangerous number in the game.

### 3.3 What "today" expects of the part that runs scripts (WP-022)

These are assumptions I made from `src/scripting/README.md`; the effects named depend on them.

1. "After the roll" sees the units once the outcome is applied: threat already reset by a hit, conditions already cleared
   by a wound (B4, B6, and Q3 as recorded in WP-014).
2. Pool and condition changes made "before the roll" are part of the action: applied when it is committed, not at all when
   it is cancelled, and once however many rerolls there are (B2, D3, F4, K5, M3).
3. Maneuvers, powers, extras and reactions are given the user's targeted tokens as targets (A2, D4, E2, L1 and most powers).
4. No effect here needs a change made "before the roll" to alter the dice of that same roll, other than bonus dice. Whether
   it would is not settled, so I avoided it.
5. Whether a boost's "before the roll" runs when the boosted action is a maneuver or a power is not settled either. A6 is
   marked *small* for that reason.

---

## 4. Ten example cards

Each is written as its card fields, then its script slot by slot in plain words, one step per line, as the block editor would
read it. **[new]** marks a piece that does not exist yet.

### 1. Take the Heat — player · today

Reaction · cost 1 · range short · trigger: "An ally in your zone has just gained threat."

- **May be used if:** the number of targets is 1. Otherwise refuse with "Choose one ally."
- **After the roll:**
  - Repeat 2 times:
    - If the target's threat dice are at least 1:
      - the target loses 1 threat die;
      - the user gains 1 threat die.

### 2. Grit Your Teeth — player · engine

Power · cost 3 · **[new]** use limit: once per combat

- **May be used if:** the user's wounds taken are at least 1. Otherwise refuse with "You are not wounded."
- **After the roll:**
  - **[new]** the user loses 1 wound taken;
  - show the note "Back in the fight."

The user's threat and conditions stay as they are.

### 3. Turn the Tables — player or boss · today

Power · cost 3 · range long

- **May be used if:**
  - the number of targets is 1;
  - the user's threat dice are more than the target's threat dice. Otherwise refuse with "You have nothing to hand over."
- **After the roll:** (three steps that swap two numbers without a third)
  - set the target's threat dice to (the target's threat dice plus the user's threat dice);
  - set the user's threat dice to (the target's threat dice minus the user's threat dice);
  - set the target's threat dice to (the target's threat dice minus the user's threat dice).

Checked with the interpreter: a user with 5 and a target with 1 end with 1 and 5.

### 4. Study the Mechanism — player · today

Achievement · roll 2d · strike-dice limit 3 · cost 0

- **After the roll:**
  - If the progress made by the roll is at least 1:
    - the user gains strike dice equal to the progress made by the roll.

Nothing happens when the roll hampers a goal: the progress made is then negative.

### 5. Afterburner — vehicle · today

Boost for strikes and achievements · cost 1

- **Before the roll:**
  - For each target: add 3 bonus dice.
  - The user gains 2 threat dice.

### 6. Brace — both · small

Reaction · cost 1 · range short · trigger: "You or an ally in your zone is about to be struck." · **[new]** use limit: once per round

- **May be used if:** the number of targets is at most 1.
- **After the roll:**
  - If the number of targets is 1: **[new]** the target gains 2 guard dice.
  - Otherwise: **[new]** the user gains 2 guard dice.

**[new]** The next strike against a unit with guard dice loses that many dice from the end of its pool, and the guard dice
are gone.

### 7. Gather the Storm and Unleash — solo adversary · today

**Gather the Storm** · power · cost 2

- **May be used if:** the user is not immobilized. Otherwise refuse with "The storm is already gathering."
- **After the roll:**
  - the user gains immobilized;
  - show the note "It is gathering power. A wound will break it."

**Unleash** · strike · roll 3d+1 · strike-dice limit 3 · targets all · range long · cost 0

- **May be used if:** the user is immobilized. Otherwise refuse with "Nothing has been gathered."
- **Before the roll:**
  - the user loses immobilized;
  - For each target: add 3 bonus dice.

In this world immobilized on this boss means "charging". If the players wound it between the two cards, the rules remove the
condition and Unleash is refused.

### 8. Tribute or Wrath — adversary · today

Power · cost 1 · range long

- **May be used if:** the number of targets is 1.
- **After the roll:**
  - Repeat 2 times:
    - If the target's strike dice are at least 1: the target loses 1 strike die.
    - Otherwise: the target gains 1 threat die.

### 9. Pack Tactics — minion · small

Strike · roll 1d · strike-dice limit 2 · targets 1 · range short · damage "physical" · cost 0

- **Before the roll:**
  - add bonus dice equal to **[new]** the smaller of 3 and (**[new]** the number of standing adversities on the user's side, minus 1).

Three minions strike with 2 bonus dice each; the last one left strikes with none.

### 10. Bristling Hide — solo adversary · engine

Reaction · cost 0 · **[new]** trigger: "this unit was struck and not wounded", fires by itself · **[new]** use limit: twice per round

- **After the roll:**
  - **[new]** the unit that struck gains 1 threat die;
  - show the note "The spines find their mark."

---

## 5. Open questions for the author

Each changes what gets built.

| # | Question | Recommendation |
|---|---|---|
| 1 | **Is a wound caused by a card a full wound?** Does it reset the unit's threat, clear its conditions and possibly defeat it, like a wound from a strike? | Yes: one rule for every wound, so nobody has to remember two. Healing touches nothing but the wound. A wound paid as a cost cannot be the user's last. Know that this makes a self-wound a strong cleanse (F5) |
| 2 | **Should the system enforce use limits, and what is the default?** Today an extra with no cost can be used any number of times in a turn | Yes, as a field on every card. New extras default to once per turn, new reactions to once per round, everything else to unlimited. Please confirm how *Movement* is played at your table |
| 3 | **Three additions to the units themselves**: edge dice, guard dice, and the condition *exposed* (defense −2). These are rules, not only script blocks | Yes to all three. Edge and guard dice give reactions a way to matter to a roll without stopping it; exposed is the missing mirror of shielded. All three would be visible to everyone, like conditions |
| 4 | **Cards that fire by themselves: only after the event?** A triggered card could never change the roll that set it off, only answer it | Yes. Without a cost or a choice it fires alone; otherwise its owner gets a button on the chat card. No interrupts (3.2) |
| 5 | **Lost turns and extra turns.** Build them as card effects at all? | No lost turns in the first version. Extra turns not as a card, but as a number on an adversity ("turns per round") for solos (M8), which is your decision as a rule. In the model it matters more than any card: with one turn a round a solo loses to three basic characters more often than not, with two it almost never does. If you say yes, also say whether doomed and burning then hurt it once a round or once a turn; I recommend once a round |
| 6 | **The secret defense.** A GM's script can read an enemy's defense today (and its exact threat and wounds), and a card that is refused, or a note that shows only sometimes, tells the player something. ⚠ Marked ideas: B7 *Opportunist*; and one I did not put in the catalogue, **Appraise**: a power that shows the user the exact threat-against-defense percentage of one enemy, or its defense outright | Allow scripts to read it, since only GMs write them, and add the readout test so that the safe way is also the easy way. No text ever shows the number. I would not make *Appraise*: the coarse readout is a good part of the game's tension. It is yours to decide |
| 7 | **One spare pool per unit, or a general system of named counters?** | One, with a name the GM writes. It covers rage, heat, combos and fuses. Two mechanics that want it on the same unit will collide, and that is the moment to build more, not before |
