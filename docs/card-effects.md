# Card effects: design notes and catalogue

Written by Fable at the owner's request, 2026-12-22; reworked the same day after the owner's answers. It is written for the game's author first, and serves as a brief for the engineers (WP-024, WP-027). Two companions: `recommended-cost.md` (what a card should cost) and `gm-guide-abilities.md` (the short version for a GM at home).

**Nothing in this document is a limit of the system** (rules-spec Q35). Every "watch" and every range is advice. Every number in an effect is the GM's: written here as a letter (X, Y…) with a suggested value and, in brackets, the range inside which I would expect it to play well. All balance advice assumes both sides have the **same power scale** (see 1.1).

**The labels.** Every effect carries one of three marks:

- **today**: the blocks in `src/scripting/registry.mjs` can already express it.
- **small**: it needs a new block, value, test, pool or slot of a kind the registry already has (WP-024).
- **engine**: it needs new machinery: something that fires by itself, lasts a set time, waits, asks for a choice, or changes the turn order (WP-027).

The marks say what each effect needed when this was written. Since then all of it was built: _small_ with WP-024, armed boosts with WP-019, _engine_ with WP-027. The effects of items 5, 11, 12 and 13 are scripts in the tests: `tests/net/fired-cards.test.mjs`, `choices.test.mjs`, `turns.test.mjs` and `tests/scripting/effects.test.mjs`.

**What was checked, and what was not.**

- Before the merge, every effect marked _today_ was written as a real script and passed the repository's `validateScript` for its card type (69 scripts for 64 effects, none refused, against the committed code), and the 19 trickiest were run through `runScript` and gave the result described. The merge changed no script: a merged effect is the same blocks with other numbers. Three things I call _small_ were confirmed to be refused today: bonus dice on a maneuver, a boost that reacts to the hit, and healing a wound. The scripts were throwaway and are not in the repository.
- Numbers marked **[c]** were calculated or simulated (method in 1.1). _Cost_ lines are the recommended cost at the suggested values, with no category discount, worked out by the method of `recommended-cost.md`.
- Nothing here was run in Foundry. _Today_ means "the blocks can say it". The part that runs scripts during an action is built since (WP-022, armed boosts with WP-019); what _today_ expects of it is in 3.3.
- Which numbers can _not_ be variable with today's blocks is listed in 3.4.

**Words used here that are not in the rules yet** (all planned in WP-024 or WP-027):

- **Edge dice**: bonus dice a unit holds for its own next roll, then they are gone. A wound takes them (Q37).
- **Guard dice**: dice taken out of the next strike against a unit, then they are gone. A wound takes them (Q37).
- **Counter**: an extra number on a unit, with a name the GM chooses ("Rage", "Heat", "Combo"). A wound empties it (Q37).
- **Use limit**: an optional field on a card: so many times per turn, round or fight. Empty means unlimited.
- **Trigger**: an event that makes a card fire by itself ("when this unit is wounded", "at the end of the round").
- **Unguarded**: a new condition, the mirror of shielded: defense −2. (The first version called it "exposed", which is already a level of the threat readout.)

---

## 1. Design notes

### 1.1 The fight in numbers

A turn is one action: a maneuver, a strike, an achievement or a power. Extras, boosts and reactions do not end the turn, so their charge cost, and a use limit if the GM sets one, are all that holds them back.

A die succeeds two times in three. The Basic Maneuver (6 dice) gives 3 strike dice and 1 charge on average **[c]**: one action is worth about four dice. That is the yardstick for everything below.

A Basic Attack against defense 5 needs 6 successes. With every die a fresh character can add (1 ability, 3 strike, 2 focus) that is 6 dice, and all six must succeed: 9% **[c]**. So nobody is wounded from nothing. A strike that fails leaves threat behind, at most 2 for the Basic Attack (1.9 on average with 3 strike dice, 1.3 with one, 0.7 with none **[c]**), and that threat is rolled again by every later strike until the wound lands. The whole fight is this loop: build dice, pile threat, cash in.

Chance of a hit, by the size of the pool and the successes needed **[c]**:

| Dice in the pool | need 3 | need 4 | need 5 | need 6 | need 7 | need 8 |
| ---------------- | ------ | ------ | ------ | ------ | ------ | ------ |
| 4                | 59%    | 20%    | 0      | 0      | 0      | 0      |
| 6                | 90%    | 68%    | 35%    | 9%     | 0      | 0      |
| 8                | 98%    | 91%    | 74%    | 47%    | 20%    | 4%     |
| 10               | 100%   | 98%    | 92%    | 79%    | 56%    | 30%    |
| 12               | 100%   | 100%   | 98%    | 93%    | 82%    | 63%    |

"Need" is defense + 1, minus the card's flat modifier. Two more dice move a pool one row down: near the middle of the table that is 25 to 35 points of hit chance.

**The simulation behind the rest.** Three characters with only the basic cards attack one target. Each maneuvers until it holds 3 strike dice, then uses the Basic Attack with all three, and spends its 2 focus dice the first time they raise the hit chance by 15 points or more. 40,000 fights per line; defense 5, 2 wounds, 2 focus. The author's real characters and enemies will differ, so trust the ratios more than the absolute numbers. In these figures the target does not fight back, so the wound rule of Q37 (1.3) changes none of them; the figures for fights with two sides (the solo boss, the mirror fights) were run again with it.

| Target's defense                           | 3   | 4   | 5   | 6   | 7    |
| ------------------------------------------ | --- | --- | --- | --- | ---- |
| Team actions until the first wound **[c]** | 5.0 | 5.8 | 7.4 | 8.8 | 10.6 |
| Team actions per wound after that **[c]**  | 4.0 | 5.6 | 7.1 | 8.7 | 10.2 |

The pace hardly depends on the size of the team: about **1.5 team actions per point of defense** for two to five characters **[c]**. Adversities, who have no focus, are a little slower: three of them need 9.4 actions for the first wound on a defense-5 character **[c]**.

Four things the numbers say that may surprise. I am reporting them, not proposing to change them:

1. **Threat stops mattering after about 4.** A target that starts with 4 threat is wounded in 4.9 actions, with 6 threat in 4.85 **[c]**. Effects that dump a lot of threat are less dangerous than they look; a little threat on a _fresh_ target is worth more than it looks.
2. **Sitting on strike dice does not pay.** A character who loads 5 dice before each strike needs 7.8 actions per wound against 7.4 **[c]**, because the threat cap wastes the extra successes. And a wound takes the dice held (Q37): about 2 on average, half a turn **[c]**. In a mirror fight of three against three, the side that strikes as soon as it holds one die beats a side that waits for three 64% of the time, where it was 58% before the rule **[c]**. A card with a limit of 5 is still an edge for units without focus, but the rule halves it: 62% of mirror fights, 68% before, against 56% for the plain card **[c]**.
3. **Hampering a hard goal is very strong.** One enemy hampering once a round raises a difficulty-8 goal from 10.0 to 14.1 team actions, and a difficulty-10 goal from 12.8 to 21.2 **[c]**.
4. **One step of power scale is an order of magnitude, and it is meant to be** (Q36). A unit one step above a party hits a defense-5 character 95% of the time with a 2d+1 strike and 3 strike dice, for 1.5 wounds on average; the party needs 12 successes instead of 6 and about 27 actions per wound instead of 7, whatever its size **[c]**. That is the design: fights are balanced at equal scale and unbalanced on purpose when scales differ. No card is priced or held back because of scale.
5. **The wound rule falls hardest on a unit alone.** A solo is wounded six times where a character is wounded twice, and loses its dice each time. A defense-6, six-wound solo with one turn a round loses to three basic characters 79% of the time; before the rule it was 60%. A seventh wound brings it back to even (51%) **[c]**.

### 1.2 What things are worth in play

In dice or in team actions against a defense-5 target. The prices in charge are in `recommended-cost.md`.

| Thing | Worth | Basis |
| --- | --- | --- |
| 1 strike die | ⅔ of a success, a quarter of an action | A maneuver gives 3, plus 1 charge **[c]** |
| 1 charge | 1 bonus die; in time, one maneuver turn | Power Strike sells 2 dice for 2 charge; the Basic Maneuver earns 1 per turn **[c]** |
| 1 focus | 2 dice | Focus Mind spends an action for 2 focus. Focus ignores the strike-dice limit |
| +2 bonus dice on one strike | 47% instead of 9% on a full fresh pool | Table above **[c]** |
| +2 bonus dice on every strike | 5.6 actions per wound instead of 7.4 | Simulated **[c]** |
| +1 flat modifier on every strike | 5.8 instead of 7.4; about 1.5 dice per strike | Simulated **[c]**. A modifier is scaled with the successes when power scales differ |
| 1 threat on a fresh enemy | 1.2 team actions for the first, 0.6, 0.45, 0.2, then nothing | Simulated **[c]** |
| 1 wound | 7 team actions, about 28 dice; and it takes about 2 strike dice from the victim (Q37) | Simulated **[c]** |
| A lost turn | One action; for a unit alone on its side, the side's whole round | See 1.4, row 2 |
| Burning, bleeding or poisoned | 0.83 threat per turn, 2.1 over three turns, 5 if never removed | The three are the same in the maths **[c]** |
| Doomed | 2 threat per turn | **[c]**. Worth far more when the attackers are few |
| Weakened / dazed | 27% / 25% more actions per wound for the sufferer | Simulated **[c]** |
| Empowered / quickened | 16% / 7% fewer actions; together 21% | Simulated **[c]** |
| Shielded | Attackers need 45% more actions (10.0 instead of 6.9) | **[c]**. The strongest condition in the game |
| Unguarded (proposed) | Attackers need 3.7 actions instead of 6.9 | Simulated **[c]** |
| 1 reroll | A 47% roll becomes 72%, a 26% roll 45% | Calculated **[c]** |
| 2 guard dice | A pool of 10 falls from 79% to 47%, a pool of 8 from 47% to 9% | Calculated **[c]** |
| +2 progress on a goal | 2.3 team actions on a difficulty-8 goal | Simulated **[c]** |

### 1.3 Five facts of the game that work as design tools

1. **A wound wipes the slate** (Q3, Q37). The victim loses all its momentum: threat goes to 0, every condition goes, good and bad, and so do all its strike dice, its counter, and its edge and guard dice. Only charge, focus, rerolls and the wounds themselves stay. This holds for every unit, whoever or whatever causes the wound. What a card gives _after_ the wound, in the same action, stays. So every condition already means "until wounded"; stances, curses, wind-ups and counters can use the wound as their clock; "wound it to break it" is a tactic; and strike dice are for spending, not for keeping.
2. **Conditions are on or off.** The same one never stacks. A card that needs to grow uses threat, or a counter.
3. **Three conditions do nothing by themselves**: marked, immobilized, diseased. A script can test for them, so they are three free flags. A world gives each a meaning ("silenced", "charging") and enforces it with requirements on cards.
4. **Extras, boosts and reactions are free actions.** Anything they give should cost something they cannot give back.
5. **Adversities and allies have no focus, no rerolls and no maneuver styles.** Cards are the only way to give them the play that characters get from styles.

Many effects need no script at all, only the card's numbers: the dice and flat modifier of the roll, the strike-dice limit, the number of targets, the cost, the damage type, which actions a boost may ride on, and the **gain table of a maneuver** (A1). A minion is mostly numbers too: with 4 dice a Basic Attack drops a one-wound enemy 89% of the time at defense 1, 59% at defense 2 and 20% at defense 3 **[c]**.

### 1.4 Where a card breaks the game

The golden rule says a card may break the rules of the system. These are the ways a card breaks the _game_ instead, and what I would do about each. **All of it is advice; the system refuses none of it.** The GM guide teaches the same list.

| # | What breaks | Why | What I recommend |
| --- | --- | --- | --- |
| 1 | **Free loops.** A free card that pays for itself, or two cards that feed each other | Nothing ends the turn, so it repeats until the pools reach the technical ceiling | A free card costs a resource it cannot produce. A conversion loses about half and goes one way (A2). Otherwise set a use limit: it is the tool made for this |
| 2 | **Turn denial** | Against a unit alone on its side it removes that side's round. In the model, a two-turn solo that loses every other round goes from a 9% to an 82% chance of losing the fight; one lost round moves it to 16% **[c]** | Use it as a rare event with a cost of 6, once per fight per target. On players it is no fun. Soft denial is nearly as good: take strike dice (D3), daze, hex |
| 3 | **Locks with no exit.** Conditions never expire by themselves | Weakened, dazed, hexed and shielded last until the next wound. On a unit that is hard to wound, that is the whole fight | Whoever suffers a lasting condition should have an exit: the wound, a cleansing card in reach (C6), a price, or a duration. Whenever shielded is in a fight, so is a way to strip it |
| 4 | **Wounds without a roll** | One wound is seven team actions. Two-wound units die to two cards | One wound per use, on one target, taking the turn; price it at 10. A wound paid as a cost should not be the user's last |
| 5 | **Threat floods** | The first two threat on a fresh target are worth two actions | Without a roll, about 2 threat on one target or 1 each on several. Lasting effects together: about 2 threat a turn on one unit |
| 6 | **Dice floods.** Bonus dice ignore the strike-dice limit | Four extra dice take a full fresh pool from 9% to 79% **[c]** | +2 dice for 2 charge is the baseline. More asks for a drawback, a condition the enemy can remove, or resources paid one for one. Give anything that scales a ceiling near +3 |
| 7 | **Flat modifiers** | Each point is worth 1.5 dice and never fails | +1, rarely +2. The modifier is multiplied with the successes when the striker's power scale is above the target's: that is how the rule works, and part of why a step of scale is so large |
| 8 | **Defense shifts** | Two points of defense are a 45% swing in the time to wound **[c]** | Through conditions (shielded, unguarded), so that they cannot stack and a wound clears them |
| 9 | **Healing races** | A heal undoes about seven enemy actions for one action | One wound per use, taking the turn, cost 3 or 4. A use limit keeps a fight from stalling |
| 10 | **Focus and rerolls** | Focus is the best die; a reroll is 20 to 25 points on a close roll **[c]** | Focus may pass its maximum (Q30); two above is plenty. One reroll at a time. Adversities and allies can use neither |
| 11 | **Goal skipping** | Two free progress are already 2.3 actions | About 2 progress without a roll. A reward for completing a _repeatable_ goal should be worth less than the actions spent |
| 12 | **Extra actions** | One action is four dice; chained, it is a second team | One extra action per unit per round, not from a free card |
| 13 | **First-turn bursts** | Vehicles start a fight with 10 charge | Give "spend all your charge" effects a ceiling (X in B2) |
| 14 | **Leaking a secret defense** | A hostile unit's defense is secret (Q34). A requirement that refuses, or a note that only sometimes shows, tells the player something about it | On players' cards, test conditions or the readout, not an enemy's exact numbers. A unit that turned friendly may show its defense |
| 15 | **Winning harder** | Rewards for hitting that make the next hit easier let the side ahead pull away. The wound rule already gives one: every wound costs the victim half a turn of dice | A reward on a hit returns less than the strike spent (B5), or goes to someone else. Put the big bonuses on being behind (group E) |

---

## 2. The catalogue

**Forty-seven effects: 29 today, 12 small, 6 engine.** The first version had one hundred; effects that differed only by their numbers, by who pays, by how many targets, or by which pool or condition they name are now one effect, and the old ideas live on as **presets** (2.9 maps old ids to new ones). "Both" means players and adversaries. A † marks a number that today's blocks cannot make variable (3.4).

### A. Building up

**A1 · Trick Maneuver** — both · maneuver · **today** A maneuver of D dice that gives up part of the basic gain for something else: a prize of X when it rolls T or more strike dice, Y threat on each of N targets, Z focus, or a gain table† of its own. _Variables:_ D 5 (3–6); T 3; X 1 charge (1–2); Y 1 (1–2); N 2 (1–3); Z 1. _Presets:_ **Momentum** (5 dice; 3 or more strike dice give 1 charge: half the time **[c]**); **Harrying** (4 dice, 1 threat on each of 2 targets); **Catch Your Breath** (3 dice, 1 focus if below the maximum); **Gather Power** (6 dice, faces 4–6 give charge and nothing gives strike dice; the user gains 1 threat). _Fun:_ the most common action in the game becomes a decision, and units without styles get one. _Watch:_ a prize above 1 charge is a charge engine; threat on a fresh target is worth a whole action each. _Cost:_ 0 for all four.

**A2 · Pay for Power** — both · power, extra or strike · **today** Gain X of one thing by paying Y of another that hurts: strike dice, threat on yourself, a harmful condition, the turn. _Variables:_ X 3 (1–5); Y 2 (1–4); a test that gates it. _Presets:_ **Burn the Reserve** (extra: lose 2 strike dice, gain 1 charge); **Feint of Weakness** (power: gain 5 strike dice and 2 threat); **Overclock** (power: focus becomes its maximum plus 2, the user is hexed); **Emergency Reserves** (power: with 2 charge or less, gain 3); **Ramming** (the shipped card: a 2d strike, then 1 threat on the user); **Recalibrate** (_small_: gain 1 reroll). _Fun:_ the price is the decision, and the other side can punish it. _Watch:_ row 1: never print a conversion and its reverse. _Cost:_ 0, except Overclock 1 and Recalibrate 3.

**A3 · Hand-off** — player, ally · reaction, extra or maneuver, one target · **today** Give the target up to X of your own strike dice or charge; as a maneuver, everything the roll gains goes to the target. _Variables:_ X 2 (1–3); which pool. _Presets:_ **Hand-off** (reaction, 2 strike dice); **Feed the Engine** (extra, 2 charge to a vehicle); **Fetch and Carry** (an ally's 5-dice maneuver). _Fun:_ one unit is the battery, another the cannon; crews and companions get a job. Since a wound takes the dice held, handing them on in time saves them. _Watch:_ nothing: it is conserved, and the receiver's strike-dice limit caps it. _Cost:_ 0.

**A4 · Rally** — both · power, N allies · **today** Each target gains X of a pool and loses Y threat; a condition may come with it. _Variables:_ N 3 (1–all); X 1 (1–3); Y 1 (0–2). _Presets:_ **Rally** (3 allies: 1 strike die, −1 threat); **Cheer** (2 characters: 1 focus if below the maximum); **Command** (one ally: 3 strike dice and supported); **Orders!** (3 minions: 2 strike dice each). _Fun:_ the leader's turn; "kill the captain first". _Watch:_ row 10 for focus. _Cost:_ Rally 2, Cheer 0, Command 1, Orders! 1.

**A5 · Building Rage** — both · several cards · **small** Some cards add X to a counter (a maneuver, a strike that does not hit, being struck); one card spends up to M points for R bonus dice each. The counter may sit on the user (rage) or on the target (a combo the whole team builds). _Variables:_ X 1; M 4 (2–6); R 1. _Presets:_ **Building Rage**; **Combo Counter**. _Fun:_ a visible meter with a name. _Watch:_ row 6. A wound empties the counter of the unit that takes it (Q37): rage is lost with the wound, and a combo on a target ends when the team lands it. _Cost:_ +1 on each card that builds, 0 on the card that spends. _Needs:_ counters.

### B. The big hit

**B1 · Hunter's Strike** — both · strike or boost · **today** Add X bonus dice when a test about the target holds. _Variables:_ X 2 (1–4); the test. _Presets:_ **Hunter's Strike** (target is marked); **Executioner** (target has taken a wound); **Tank Buster** (target is a vehicle); **Shieldbreaker** (target is shielded). _Fun:_ one player sets up, anyone cashes in; if the whole team carries one, a mark is worth 25% of the time to wound **[c]**. _Watch:_ on adversaries, Executioner chases the weakest character. _Cost:_ 1 or 2.

**B2 · Unload** — both · strike or boost · **today** Before the roll, turn something into bonus dice: up to X charge at R dice each, or a flat X dice with Y threat on the user. _Variables:_ X 4 (2–6); R 1; Y 2 (0–3). _Presets:_ **Unload** (up to 4 charge, 1 die each); **Afterburner** (boost: 3 dice per target, 2 threat on the user); **Supercharge Engine** (the shipped boost: 2 dice, strikes and achievements); **Second Gear** (_small_: 2 more dice on a maneuver). _Fun:_ the all-in turn, and a reason to save. _Watch:_ rows 6 and 13. Today it spends as much as it can; choosing the amount is _engine_ (G3). _Cost:_ Unload 0, Afterburner 1, Supercharge 2, Second Gear 1.

**B3 · Rending Strike** — both · strike · **today** If the strike does not hit but rolled T or more successes, the target takes a lesser harm: a condition, or X of a pool. _Variables:_ T 2 (0–3); X 1 (1–2). _Presets:_ **Rending Strike** (bleeding); **Nip at the Heels** (a minion's 1d strike: −1 strike die); **Fuel Leak** (a vehicle loses 2 charge); **Shield Strip** (the target loses shielded). _Fun:_ the near miss still leaves something behind; ignoring minions costs something. _Watch:_ one harm per card. _Cost:_ 1; Rending Strike and Fuel Leak 2.

**B4 · Relentless** — both · strike · **today** If the strike hits, the target gains X threat after its threat was reset. _Variables:_ X 2 (1–3). _Preset:_ **Twin Wound** (_small_: a hit on a marked target causes W more wounds, W 1, and spends the mark). _Fun:_ keeps the pressure on enemies with many wounds, where each wound normally starts over. _Watch:_ on a boss against two-wound characters 2 threat is close to a death sentence; Twin Wound is row 4. _Cost:_ 2; Twin Wound 7.

**B5 · Breakthrough** — both · strike or achievement · **today** When the roll succeeds, the user gains X of a pool; a version adds a penalty of Y when it fails. _Variables:_ X 2 (1–3); Y 2 (0–3). _Presets:_ **Chain Kill** (1 strike die per target hit); **Breakthrough** (completing a goal gives 2 strike dice and 1 charge); **Double or Nothing** (hit: 3 strike dice; otherwise 2 threat on the user). _Fun:_ success carries into the next turn. _Watch:_ row 15: the refund stays below what the roll spent. _Cost:_ 1; Breakthrough 3.

**B6 · Opportunist** — both · strike · **today** (a readout test would be _small_) · ⚠ touches a secret defense Usable only when the target's threat is more than P/Q of its defense; a strong roll with a low strike-dice limit. _Variables:_ P/Q 3/5 (the point where players see "vulnerable"); roll 3d+1; limit 2. _Fun:_ a card that cannot make an opening and never wastes one. _Watch:_ row 14: the refusal tells the player only what the readout already shows. Today's script compares threat × Q with defense × P and reads the base defense. _Cost:_ 2 (4 at 3d+2).

**B7 · Piercing** — both · strike · **small** This strike ignores the target's resistance, counts the target as weak to it, or adds M to the flat modifier under a condition. _Variables:_ M 1 (1–2). _Fun:_ the specialist's tool. _Watch:_ row 7. _Cost:_ 1 for ignoring resistance, 2 for weakness. _Needs:_ a "change this roll" block; the rules already take all three as inputs.

**B8 · Critical** — both · strike · **small** If the roll shows S or more sixes, something extra happens: a condition, or X threat. _Variables:_ S 2 (1–3); X 1. _Fun:_ luck every big pool can hope for: two sixes come 26% of the time on 6 dice, 46% on 9 **[c]**. _Watch:_ an extra wound here is row 4 with no warning. _Cost:_ 1, with the test marked as seldom true. _Needs:_ "sixes rolled" as a number of the roll.

**B9 · Open the Line** — both · reaction or extra, one target · **small** The target gains X edge dice for its next roll. _Variables:_ X 2 (1–3). _Preset:_ **Attack Support** (the shipped vehicle card: 1 die). _Fun:_ helping a friend's strike, which today nothing allows. _Watch:_ row 6 if several stack on one unit. A wound takes edge dice not yet used. _Cost:_ 2; Attack Support 1, as shipped. _Needs:_ edge dice.

### C. Clocks and conditions

**C1 · Brand** — both · power, extra or strike rider, N targets · **today** The targets gain a condition, at its rule strength†; a test may gate it. _Variables:_ which condition; N 1 (1–3). _Presets:_ **Mark of Doom** (doomed: 2 threat a turn until the wound); **Mark the Prey** (extra: marked, which means what the world says); **Ignite** (burning, bleeding or poisoned); **Spread the Sickness** (if the first target is poisoned, all 3 targets are); **Unguarded** (_small_: defense −2); **Flash** (_engine_: dazed and weakened until the end of the target's next turn). _Fun:_ a visible clock or a visible opening; the victim must cleanse, hide or race. _Watch:_ rows 3, 5 and 8. Doomed from a unit alone on its side is nearly a wound in three rounds. _Cost:_ Mark of Doom 4, Mark the Prey 1, Ignite 2, Spread 3, Unguarded 4, Flash 2.

**C2 · Cash In** — both · strike, extra or power · **today** Remove a condition and get something at once for it. _Variables:_ which condition; X: 4 bonus dice (2–5) or 2 threat (1–3). _Presets:_ **Cash In** (marked target: 4 bonus dice, the mark goes, hit or miss); **Detonate** (extra: end burning, bleeding or poisoned on the target for 2 threat now); **Drop Guard** (lose your own shielded: 3 bonus dice); **Critical Mass** (two of burning, bleeding and poisoned become doomed). _Fun:_ keep the steady benefit or burn it for one big roll. _Watch:_ row 6. _Cost:_ Cash In 3, Detonate 1, Drop Guard 0, Critical Mass 0.

**C3 · Return to Sender** — both · reaction or power, one target · **today** Move something bad from yourself to the target: listed conditions, or up to X threat. _Variables:_ the list; X: all (2–all). _Presets:_ **Return to Sender** (burning, bleeding and poisoned); **Turn the Tables** (swap threat with the target if yours is higher); **Pass the Threat** (move 2). _Fun:_ the biggest swing in the catalogue: your weapon is now your problem. _Watch:_ moving doomed is a swing of four actions; past 4 the threat is mostly wasted on the receiver. _Cost:_ Return to Sender 6 for all three conditions and 2 for one named, Pass the Threat 2, Turn the Tables 4.

**C4 · Burn Bright** — player, boss · power · **today** The user gains good conditions and a bad one that works as their clock. _Variables:_ which conditions. _Presets:_ **Burn Bright** (empowered, quickened and doomed: about a fifth more output **[c]**, and a wound within two or three rounds ends all three); **Stance** (the two good ones, no clock). _Fun:_ a stance with its own timer, built from one rule. _Watch:_ nothing: the wound is the limit. _Cost:_ 0; the plain stance 2.

**C5 · Silence by Convention** — both · power · **today** A card gives its target one of the three free flags; in this world it means "silenced", and the cards it should stop carry the requirement "not diseased". _Variables:_ which flag, which cards. _Fun:_ a hard counter the victim removes by taking a wound or being cleansed. _Watch:_ row 3. It works only on cards that carry the requirement, so it is a convention the GM keeps. _Cost:_ 1 as the system reads it; add it by hand as a strong condition (4) if it really locks a unit.

**C6 · Purge** — both · power or extra, one target or self · **today** The target loses the listed conditions, and a version also X threat. _Variables:_ the list; X 0 (0–2). _Presets:_ **Purge** (the harmful ones, from an ally); **Strip Away** (shielded, empowered, quickened and supported, from an enemy); **Shake It Off** (extra, self only, costs 1 strike die); **Shrug Off** (a boss loses every harmful condition and 2 threat). _Fun:_ the exit row 3 asks for; a boss that spends its turn undoing the players' work gives them a window. _Watch:_ if every unit carries it, conditions stop mattering; as a free action on a boss it erases every clock in this group. _Cost:_ 3; Shake It Off and Shrug Off 2.

**C7 · Mounting Dread** — adversary mostly · passive · **engine** At the start of a turn or the end of a round, a pool moves by X on the bearer, on one unit, or on every enemy. _Variables:_ X 1 (1–2); when; who; how many times. _Presets:_ **Mounting Dread** (end of round: every enemy gains 1 threat; the team is wounded 20% sooner **[c]**); **Regeneration** (start of its turn: the boss loses 1 threat; the party needs 8.2 actions per wound instead of 6.9, and 10.8 at 2 a turn **[c]**); **Withering** (the target loses 1 strike die each turn until wounded). _Fun:_ nobody is safe at the back; burst beats patience. _Watch:_ row 5; give Regeneration 2 a way to be switched off (H4). _Cost:_ per firing: Dread 3, Regeneration 1, Withering 1. _Needs:_ turn and round triggers.

**C8 · Slow Fuse** — both · power · **engine** The target gets a fuse of F. It counts down at the start of the user's turn; at 0 the target gains X threat. A wound or a cleanse removes it. _Variables:_ F 2 (1–3); X 4 (2–5). _Fun:_ everyone sees it coming and has F rounds to answer. _Watch:_ past 4 threat it is wasted anyway. _Cost:_ 4. _Needs:_ a turn trigger and a counter.

### D. Protection and counterplay

**D1 · Parry** — both · reaction · **today** After a strike against you fails to wound: pay X strike dice, and lose Y threat or give the attacker Y threat. _Variables:_ X 1 (1–2); Y 1 (1–2). _Presets:_ **Parry**; **Riposte**; **Defensive Maneuvers** (the shipped vehicle power: up to 2 strike dice, 1 threat off for each). _Fun:_ spending offense on defense is a real decision. _Watch:_ at 2 threat a use, two careful fighters stall for ever; a use limit helps. _Cost:_ 0. Firing by itself is _engine_.

**D2 · Take the Heat** — player, ally · reaction, one target · **today** Move up to X threat from an ally to yourself. _Variables:_ X 2 (1–3). _Fun:_ tanking in a game with no taunt: the sturdy character drinks the danger. _Watch:_ nothing, as threat is conserved. _Cost:_ 0.

**D3 · Disarm** — both · extra or power, N targets · **today** The targets lose X of a pool; the user may keep Y of it; a condition or Z threat may come with it. _Variables:_ X 2 (1–3); Y 1 (0–1); N 1 (1–all); Z 0 (0–1). _Presets:_ **Disarm** (take 1 strike die, the target loses 1 more); **Roar** (each target loses 1 strike die and gains 1 threat); **Tax the Caster** (hexed and −1 charge). _Fun:_ the soft version of a stun; a whole-party effect that is not damage. _Watch:_ two dice are two thirds of a maneuver, and an extra repeats. Against the unit about to be wounded it is wasted: the wound takes its dice anyway. _Cost:_ as a power 2, as an extra 4; Roar 4; Tax the Caster 3.

**D4 · Said in Words** — both · any card · **today, as text** The card shows a note and the table applies it. _Presets:_ **Bodyguard** ("the strike is aimed at me instead"; the script gives the user 1 threat); **Challenge** (the target is marked: "strike the challenger next or gain 2 threat"); **Zones and Reinforcements** ("whoever ends a turn in the lower zone starts burning"; "two guards arrive next round"); **Object on the Field** (the effect lives in a token the GM places, such as a drone, and ends when the enemies destroy it: half price, see `recommended-cost.md` 2.6). _Fun:_ the fight moves, and no machinery is needed. _Watch:_ the system does not enforce a note, and cannot price it: the GM adds its worth by hand. Numbers in a note are text†. _Cost:_ by hand.

**D5 · Brace** — both · reaction · **small** Gain X guard dice, or give them to an ally in your zone. _Variables:_ X 2 (1–3). _Fun:_ a defense chosen at the right moment, which the attacker can bait out. Braced against every second strike, a unit takes 8.1 actions to wound instead of 6.9 **[c]**. _Watch:_ braced against every strike it is 9.8 **[c]**: a use limit of once a round keeps it a choice. Guard dice are used up by the strike they weaken; a wound from anything else takes them too. _Cost:_ 2. _Needs:_ guard dice.

**D6 · Break Concentration** — both · reaction, one target · **small** The target's armed boost is disarmed; R of its cost comes back. _Variables:_ R 0 (0–all). _Fun:_ the boost is declared before the action, which is exactly the window a counter needs. _Watch:_ it wastes the victim's charge. _Cost:_ 2. _Needs:_ one new block.

**D7 · Knock Senseless** — both · power or strike rider · **engine** The target loses its next T turns. _Variables:_ T 1. _Fun:_ for whoever plays it. _Watch:_ row 2, the most dangerous effect in the catalogue against a unit alone on its side. _Cost:_ 6. _Needs:_ turn-order operations.

### E. Risk and comebacks

**E1 · Bloodied Fury** — both · strike or boost · **today** X bonus dice per wound the user has taken, up to M; or a flat bonus when the wounds left are W or fewer. _Variables:_ X 1; M 3 (2–4)†; W 1. _Presets:_ **Bloodied Fury** (1 per wound); **Cornered** (boost: 3 dice per target on the last wound). _Fun:_ a boss that gets worse as it loses; the last stand. _Watch:_ row 6. _Cost:_ 1; Cornered 2.

**E2 · Second Form** — both · any card · **today** A requirement keyed to the user's own state: wounds taken, threat carried, a condition. Cards unlock or lock when it changes. _Variables:_ the threshold T. _Presets:_ **Second Form** (cards that unlock at 3 wounds, others that lock); **Last Breath** (_Último Suspiro_: usable only while one more wound would defeat the user and its threat is at or above its defense; the old tool's "limit break"); **Wrath** (usable only with 4 or more threat: a 2d+1 strike with limit 4 that then sheds 2 threat). _Fun:_ the fight changes shape halfway; being battered is the resource. _Watch:_ Wrath at 3d+1 hits 86% from nothing **[c]**. _Cost:_ a requirement lowers the cost, Last Breath to a fifth; Wrath 3 with its requirement marked as seldom true (1 without the shedding).

**E3 · Avenge** — both · reaction · **today** (by hand; firing by itself is _engine_) When an ally is wounded or defeated: gain X strike dice and Y focus. _Variables:_ X 3 (2–4); Y 1 (0–1); which event. _Presets:_ **Avenge**; **Loyal Beast** (an ally: its master is wounded; with WP-027 it may also act early). _Fun:_ a loss becomes a beat in the story. With the trigger "when I am wounded" it is the comeback the wound rule asks for: what it gives arrives after the wound has cleared the rest, so it stays. _Watch:_ row 12 for the early turn. _Cost:_ 2.

**E4 · Blood Price** — player, boss, minion · power or extra · **small** Take W wounds and get X of something. _Variables:_ W 1; X 4 charge (2–5) or 3 threat on a target (2–4). _Presets:_ **Blood Price** (4 charge); **Sacrificial Lunge** (a minion spends its last wound: the target gains 3 threat). _Fun:_ the most dramatic cost there is. _Watch:_ row 4. A card's wound is a full wound by default: it clears the user's threat and conditions, a strong cleanse, and takes its strike dice, counter, edge and guard dice (Q37). So it is played after striking, not before. Charge stays, which is why the preset pays in charge. _Cost:_ 0. _Needs:_ wounds as something a script may change.

**E5 · Gambler's Die** — both · extra · **small** Roll a die: on a low face lose L, on a middle face gain X, on a 6 gain J. _Variables:_ L all your strike dice; X 2; J 4; the faces. _Fun:_ pure table noise. At the suggested values it pays while the user holds fewer than 5 dice **[c]**. _Watch:_ row 1 if it has no cost. _Cost:_ 1. _Needs:_ a die roll as a value.

**E6 · Grit Your Teeth** — player, ally, boss · power · **small** Heal W wounds on yourself or an ally; or bring back a defeated ally with W healed; or pay for it with another unit's wound. _Variables:_ W 1. _Presets:_ **Grit Your Teeth** (self); **Mend** (an ally); **Back on Your Feet** (revive); **Devour** (the boss wounds one of its minions and heals itself); **Ward** (_engine_: the next wound the target takes is undone). _Fun:_ the save; a reason to clear the minions first. _Watch:_ row 9. Healing touches nothing but the wound. _Cost:_ self 3, an ally 4, revive 6, Ward 3, Devour 1. _Needs:_ healing.

### F. Escalation

**F1 · Rising Tempo** — both · strike or boost · **small** X bonus dice per round after round R, up to M; or the card changes from round R on. _Variables:_ X 1; R 1 (1–5); M 3†. _Presets:_ **Rising Tempo**; **Enrage Timer** (from round 5: 2 more dice, or a second target). _Fun:_ the fight speeds up without anyone doing anything; a deadline the GM never announces twice. _Watch:_ tell the players at the start. _Cost:_ 2; Enrage Timer 1. _Needs:_ the round number as a value.

**F2 · Swarm** — both · strike or boost · **small** X bonus dice per standing ally of a kind, or per enemy beyond the number of allies, up to M. _Variables:_ X 1; M 3 (2–4)†. _Presets:_ **Swarm** (per other standing minion); **Underdog** (per enemy beyond your side's number). _Fun:_ each minion killed weakens the rest; the last one standing gets dangerous. _Watch:_ row 6. _Cost:_ 2. _Needs:_ a count of units.

**F3 · Gather the Storm, then Unleash** — adversary · power, then strike on all · **today** A power marks the user as charging (a free flag) with a note for the table. A strong strike is usable only while charging, removes the mark and adds X dice against every target. _Variables:_ X 3 (2–4); the strike 3d+1, limit 3. _Fun:_ a wound clears conditions and strike dice, so wounding the boss in between cancels the storm: the rules already do the interrupt. An unprepared character is wounded 35% of the time, one already under 2 threat 74% **[c]**. _Watch:_ row 6. _Cost:_ the pair 9; with a use limit of once per fight 5, which the category discount takes to 4, 3 or 2.

**F4 · Act Again** — both · power, or a number on the unit · **engine** A unit takes another turn. _Variables:_ who; T turns per round. _Presets:_ **Baton Pass** (an ally who has acted this round acts again); **Many Limbs** (a boss takes 2 or 3 turns every round). _Fun:_ the team decides who gets the moment; a solo keeps up with the table. _Watch:_ row 12. In the model, a defense-6, six-wound solo with one turn a round loses to three basic characters 79% of the time; with two turns it almost never loses **[c]**. The action count decides more than any card. _Cost:_ Baton Pass 3; Many Limbs is not a card. _Needs:_ turn-order operations. **Taken out on 2026-12-24** (owner; rules-spec Q72): no unit has more than one turn in a round. What is left is one more action in the turn in progress.

### G. Choices for the opponent

**G1 · Tribute or Wrath** — both · power, one target · **today** The target loses X strike dice; for each die it cannot lose, it gains 1 threat. _Variables:_ X 2 (1–3). _Fun:_ the opponent chooses in advance, by what they hold. _Watch:_ row 5 on a target with no dice, which is what a unit just wounded is. _Cost:_ 2.

**G2 · Tall Poppies** — both · power, N targets · **today** Each target holding T or more of a pool gains X threat. _Variables:_ T 4 strike dice (3–5); X 2 (1–2); N 3. _Fun:_ it punishes hoarding, so its mere presence changes how the other side plays: the opposite pull of G1. The wound rule punishes hoarding too; this card does it before the wound. _Cost:_ 3.

**G3 · Dilemma** — both · power or strike rider · **engine** The user asks the opponent at the table, then picks the answer when the card is used: one of two harms. _Variables:_ the two branches (lose 2 strike dice, or start burning). _Fun:_ the opponent takes part in your turn. _Watch:_ both branches should be worth about the same. _Cost:_ 2: the cheaper branch. _Needs:_ a choice when the card is used; the same piece lets a user choose an amount (B2) or which conditions (C6).

**G4 · Bristling Hide** — adversary, player tank · passive reaction · **engine** Whoever strikes this unit and fails to wound it, or defeats it, gains X threat. _Variables:_ X 1 (1–2); which event; how often. _Presets:_ **Bristling Hide**; **Death Rattle** (on defeat: the killer gains 1 threat, or every other minion 1 strike die). _Fun:_ "who attacks it?" becomes a question; killing in the right order matters. _Watch:_ row 5. _Cost:_ 1 per firing; with a use limit, 0 for a sub-boss or above. _Needs:_ a trigger on being struck or defeated, and "the unit that did it".

### H. Goals

**H1 · Move the Goal** — both · power, target a goal · **today** A goal gains or loses X progress with no roll. _Variables:_ X 2 (1–3). _Presets:_ **Ritual** (a hostile goal advances); **Sabotage** (it loses progress); **Buy Time / Hasten** (_small_: a looming goal's countdown moves by R rounds, R 1). _Fun:_ a second clock the players must split up to stop. _Watch:_ row 11, and remember how strong hampering already is (1.1). _Cost:_ 2; Buy Time 3.

**H2 · Never Zero** — both · achievement · **today** (safe only on your own side's goals) If the roll made no progress and did not complete the goal, it gains X anyway. _Variables:_ X 1. _Fun:_ no wasted turn. _Watch:_ used to hamper, today's script would _add_ to the enemy's goal; a "same side" test (_small_) fixes that. _Cost:_ 1.

**H3 · Study the Mechanism** — player · achievement · **today** Gain X strike dice for each progress die the roll added. _Variables:_ X 1. _Fun:_ work on the goal feeds the fight, so the goal-runner is not out of it. _Cost:_ 1 on a 1d roll, 2 on 2d.

**H4 · Weak Point** — player · achievement · **small** On completing the goal every enemy loses a condition, or gains one. _Variables:_ which condition. _Fun:_ the goal is part of the boss. _Watch:_ row 8. _Cost:_ 5; the goal's difficulty is the real price. _Needs:_ "every enemy".

### 2.9 Old ids to new

The first version's ids, for WP-024 and anything else that cites them. An old effect with two halves went to two places.

| Old group | Where each old effect went                                                                             |
| --------- | ------------------------------------------------------------------------------------------------------ |
| A         | A1–A4 → A1 · A5 → A2 · A6 → B2                                                                         |
| B         | B1 → B1 · B2 → B2 · B3 → B3 · B4, B10 → B4 · B5 → B5 · B6 → B1 and B3 · B7 → B6 · B8 → B7 · B9 → B8    |
| C         | C1, C3, C6, C9 → C1 · C2, C4 → C2 · C5 → C3 · C7 → C7 · C8 → C8                                        |
| D         | D1 → C1 · D2 → B1 · D3 → C2 · D4 → A3 · D5 → C5 · D6 → A5 · D7 → B9 · D8 → F4                          |
| E         | E1, E4 → D1 · E2 → D2 · E3 → D4 · E5, E6 → C6 · E7, E8 → D3 · E9 → D5 · E10 → D6 · E11 → E6 · E12 → D7 |
| F         | F1 → B5 · F2 → C4 · F3 → A2 · F4 → C2 · F5 → E4 · F6 → E5                                              |
| G         | G1 → E1 · G2 → E2 · G3 → C3 · G4 → E3 · G5 → A4 · G6 → F2 · G7 → E6                                    |
| H         | H1 → H1 · H2 → E1 · H3, H4 → F1 · H5 → A5 · H6 → C7                                                    |
| I         | I1 → G1 · I2 → D4 · I3 → G2 · I4 → A2 · I5 → G3 · I6 → G4                                              |
| J         | J1 → B5 · J2 → H2 · J3, J5 → H1 · J4 → H3 · J6 → H4                                                    |
| K         | K1, K6 → A2 · K2 → A3 · K3 → B1 and B3 · K4 → A2, B2 and D1 · K5 → B2 · K7 → B9                        |
| L         | L1 → A3 · L2, L3 → A4 · L4 → E3                                                                        |
| M         | M1 → C6 · M2 → E2 · M3 → F3 · M4 → D3 · M5 → D4 · M6 → E6 · M7 → C7 · M8 → F4                          |
| N         | N1 → B3 · N2 → A4 · N3 → F2 · N4 → E4 · N5 → G4                                                        |

---

## 3. What to build

### 3.1 Ranked

Item numbers are unchanged from the first version, since WP-024 (items 2, 3, 4, 6, 7, 8, 9, 10) and WP-027 (items 5, 11, 12, 13) cite them. "Unlocks" uses the new ids; an effect that needs two items is listed under the later one. Every new number takes a value block.

| # | What | Kind | Unlocks | Notes |
| --- | --- | --- | --- | --- |
| 1 | **Use limits on a card**: so many times per turn, round or fight. A field on the card; the count lives in the fight's record | engine, light | The GM's answer to rows 1, 2 and 9; useful on A2, C1, D1, D3, D5, E6, F4 | WP-024, second half. An optional tool: empty means unlimited for every type, and nothing sets it by default (Q35) |
| 2 | **Wounds and rerolls as pools** a script may change: heal, wound, grant a reroll | small | E4, E6; the presets Twin Wound (B4) and Recalibrate (A2) | A card's wound is a full wound by default; the block lets the GM keep threat or conditions. Q37 adds strike dice, counter, edge and guard dice to what a wound takes, and "keep" gets a further choice that keeps everything |
| 3 | **Edge dice and guard dice**: two numbers on every unit, used up by the next roll | small | B9 (a shipped card), D5 | One field each and one line in the pool builder; guard removes dice from the end of the pool, as resistance does. A wound sets both to 0, after the strike that causes it has used the guard dice |
| 4 | **Other units**: a block "for each unit" (allies, enemies, everyone; optionally with a condition), and the count as a value | small | F2, H4. A4, D3 and C7 no longer need the user to target everybody | The script must be given the units in the fight, with their sides as WP-025 defines them |
| 5 | **Triggers on a card**: start of the owner's turn, end of the round, when the owner is struck, wounded or defeated, when an ally is wounded or defeated. The card fires after the event | engine | C7, G4; with item 7, C8; D1 and E3 by themselves; the preset Ward (E6) | WP-027. Start with the first two triggers: the fight already does this for burning and doomed |
| 6 | **A pack of values and tests**: round number, a die roll, sixes rolled, **divide (rounded down)**, the smaller or larger of two numbers, "on my side", the threat readout, a looming goal's countdown | small | F1, E5, B8, the preset Buy Time (H1); makes H2 and B6 safe; makes every ceiling (M) and every "one per N" a plain value | Each is one entry in the registry. Divide and smaller/larger are new in this version: without them a ceiling needs a ladder of `if` blocks (3.4) |
| 7 | **Counters** on a unit, with a name the GM writes | small | A5; with item 5, C8 | WP-024 decides how many; one covers rage, heat, combos and fuses. A wound sets it to 0 (Q37) |
| 8 | **A boost's "after the roll"**, and **bonus dice on maneuvers** | small | The preset Second Gear (B2); boost versions of B3, B4, B5 | Both are refused today |
| 9 | **A "change this roll" block**: ignore resistance, count as weakness, flat modifier, and the roll's other numbers | small | B7 | The rules already take these as inputs. This is also what would let a script change a card's own numbers (3.4, point 2) |
| 10 | **Unguarded** (defense −2), a **"disarm the boost"** block, and the **optional strength of a condition** on the card that applies it | small | The preset Unguarded (C1), D6; a variable strength for every condition that carries a number | Without a strength, the rule's number |
| 11 | **Durations on conditions**: until the end of the round, or of the bearer's next turn, or for N turns | engine | The preset Flash (C1); an exit for row 3 | WP-027 |
| 12 | **A choice when the card is used**: one of several branches, an amount, or some of a list | engine | G3; a chosen amount for B2; "any X of these" for C6 | WP-027. The user chooses, also when the card says the opponent does: they ask at the table |
| 13 | **Turn-order operations**: act again, lose a turn, turns per round | engine | D7, F4 | WP-027: built, since the owner wants nothing withheld; rows 2 and 12 say why they are dangerous. Act again and turns per round were taken out on 2026-12-24 (rules-spec Q72) |

**How items 5, 11, 12 and 13 were built** (WP-027; the rules are in rules-spec §6 to §8): triggers are a field of the card, "What sets this card off"; a time is part of the block that gives a condition; choices are two blocks, "Choose from a list" and "Choose a number", with the value "the number chosen"; turns are one block for lost turns and one more action (extra turns were taken out, rules-spec Q72). A fuse (C8) is a counter and a card that fires as the turn starts. Not built: a choice made by the opponent on their own screen; the user asks at the table.

Mind the weight: the scripting code already takes about a quarter of the 60 kB budget (WP-018 gate). Items 2, 3, 6, 7, 9 and 10 are entries in tables; items 4, 5 and 12 are code.

### 3.2 What is not planned

For technical reasons, not for balance:

- **Interrupting another player's roll.** A reaction that stops a roll and waits for a decision needs a paused roll and a second player's answer; the query layer is built on not waiting for people. Reactions played before the roll (D4, D5) and cards that fire after it (item 5) cover the play.
- **Creating tokens, actors or items from a script**, which also rules out "gain a resistance". The GM places the token; the card carries a note (D4).
- **Zones on the map.** A zone effect stays text or a marker.

Three things I still advise against, and that nobody has asked for: cards that edit a sheet for good (defense, maximum wounds, power scale), since shielded, unguarded and guard dice do the job and end by themselves; cards that play other cards, which inherit every problem of every other card; and extra wounds from luck or scaling ("one more wound per 3 successes").

### 3.3 What "today" expects of the part that runs scripts (WP-022)

Assumptions I made from `src/scripting/README.md`; the effects named depend on them.

1. "After the roll" sees the units once the outcome is applied: threat already reset by a hit; conditions, strike dice, counter, edge and guard dice already cleared by a wound (Q3, Q37). So what "after the roll" gives to a unit just wounded stays (B4, B3's Shield Strip).
2. Pool and condition changes made "before the roll" are part of the action, and happen once however many rerolls there are (B2, C2, F3). **Built otherwise than assumed here:** they are applied at once, with the charge, before the player chooses and rolls (rules-spec §4), so a strike die gained there can be used in the same roll, and they stay when the card is cancelled.
3. Maneuvers, powers, extras and reactions are given the user's targeted tokens as targets (A1, A3, D2 and most powers).
4. No effect here needs a change made "before the roll" to alter the dice of that same roll, other than bonus dice.
5. What a boost does with a maneuver or a power: **built** with WP-019, for the owner to confirm. With a maneuver its bonus dice count once. With a power, extra or reaction its "before" and "after" both happen, except the dice.

### 3.4 Numbers that cannot be variable with today's blocks

Today a value block (a number, a unit's stat, the count of targets, a number of the roll, or sums and products of those) is accepted in four places: the amount of a pool change, the amount of bonus dice, the count of a repeat, and both sides of a comparison. Everything the catalogue marks _today_ uses only those, so its amounts and thresholds are already the GM's. What is left, for the engineers:

1. **The strength of a condition**: shielded 2, doomed 2, burning, bleeding and poisoned 1, empowered, quickened, weakened, dazed, hexed and supported 1. Fixed in the rules (item 10).
2. **A card's own numbers as formulas**: roll dice, flat modifier, strike-dice limit, number of targets, cost. The GM types any number, but no formula, and no script changes them for one use (item 9).
3. **The gain of a maneuver face**: nothing, one strike die or one charge. Not two, not both, not another pool.
4. **Division and limits**: "half", "one per N", "at most M". There is no divide and no smaller-or-larger-of. A ceiling works today only as a ladder of `if` blocks or as "repeat M times: if it can pay" (B2); E1, F1 and F2 carry a † for this (item 6).
5. **Numbers inside notes and refusal messages**: they are text.
6. **A count of conditions**: "remove any X of these" needs a choice (item 12).
7. **Constants of the rules**: the threat cap (ability dice + 1), 2 focus dice per roll, the faces that end burning, bleeding and poisoned. Rule decisions, not card numbers; I list them only so the list is complete.
8. **Things that do not exist yet** must take value blocks when they are built: wounds, rerolls, edge and guard dice, counters, the round number, counts of units, uses per turn, round or fight, durations, turns, a fuse's length.
9. **Technical ceilings stay**: a literal number up to 999, 99 dice in a roll, 100 repeats, 1,000 steps. They are not balance limits.

---

## 4. Ten example cards

Each is written as its card fields, then its script slot by slot in plain words, one step per line, as the block editor would read it. **[new]** marks a piece that does not exist yet. Costs are the recommended ones; every number in a step is a value block the GM can change.

### 1. Take the Heat (D2) — player · today

Reaction · cost 0 · range short · trigger: "An ally in your zone has just gained threat."

- **May be used if:** the number of targets is 1. Otherwise refuse with "Choose one ally."
- **After the roll:**
  - Repeat 2 times:
    - If the target's threat dice are at least 1:
      - the target loses 1 threat die;
      - the user gains 1 threat die.

### 2. Grit Your Teeth (E6) — player · small

Power · cost 3 · use limit, if the GM wants one: once per fight

- **May be used if:** the user's wounds taken are at least 1. Otherwise refuse with "You are not wounded."
- **After the roll:**
  - **[new]** the user loses 1 wound taken;
  - show the note "Back in the fight."

The user's threat and conditions stay as they are.

### 3. Turn the Tables (C3) — player or boss · today

Power · cost 4 · range long

- **May be used if:**
  - the number of targets is 1;
  - the user's threat dice are more than the target's threat dice. Otherwise refuse with "You have nothing to hand over."
- **After the roll:** (three steps that swap two numbers without a third)
  - set the target's threat dice to (the target's threat dice plus the user's threat dice);
  - set the user's threat dice to (the target's threat dice minus the user's threat dice);
  - set the target's threat dice to (the target's threat dice minus the user's threat dice).

Checked with the interpreter: a user with 5 and a target with 1 end with 1 and 5.

### 4. Study the Mechanism (H3) — player · today

Achievement · roll 2d · strike-dice limit 3 · cost 2

- **After the roll:**
  - If the progress made by the roll is at least 1:
    - the user gains strike dice equal to the progress made by the roll.

Nothing happens when the roll hampers a goal: the progress made is then negative.

### 5. Afterburner (B2) — vehicle · today

Boost for strikes and achievements · cost 1

- **Before the roll:**
  - For each target: add 3 bonus dice.
  - The user gains 2 threat dice.

### 6. Brace (D5) — both · small

Reaction · cost 2 · range short · trigger: "You or an ally in your zone is about to be struck."

- **May be used if:** the number of targets is at most 1.
- **After the roll:**
  - If the number of targets is 1: **[new]** the target gains 2 guard dice.
  - Otherwise: **[new]** the user gains 2 guard dice.

**[new]** The next strike against a unit with guard dice loses that many dice from the end of its pool, and the guard dice are gone.

### 7. Gather the Storm and Unleash (F3) — solo adversary · today

**Gather the Storm** · power · cost 0

- **May be used if:** the user is not immobilized. Otherwise refuse with "The storm is already gathering."
- **After the roll:**
  - the user gains immobilized;
  - show the note "It is gathering power. A wound will break it."

**Unleash** · strike · roll 3d+1 · strike-dice limit 3 · targets all · range long · use limit: once per fight · cost 2 (recommended 5, less 3 for a major boss)

- **May be used if:** the user is immobilized. Otherwise refuse with "Nothing has been gathered."
- **Before the roll:**
  - the user loses immobilized;
  - For each target: add 3 bonus dice.

In this world immobilized on this boss means "charging". If the players wound it between the two cards, the rules remove the condition, and its strike dice with it, and Unleash is refused.

### 8. Tribute or Wrath (G1) — adversary · today

Power · cost 2 · range long

- **May be used if:** the number of targets is 1.
- **After the roll:**
  - Repeat 2 times:
    - If the target's strike dice are at least 1: the target loses 1 strike die.
    - Otherwise: the target gains 1 threat die.

### 9. Pack Tactics (F2) — minion · small

Strike · roll 1d · strike-dice limit 2 · targets 1 · range short · damage "physical" · cost 0 (recommended 2: see `recommended-cost.md`, 5.2)

- **Before the roll:**
  - add bonus dice equal to **[new]** the smaller of 3 and (**[new]** the number of standing adversities on the user's side, minus 1).

Three minions strike with 2 bonus dice each; the last one left strikes with none.

### 10. Bristling Hide (G4) — solo adversary · engine

Reaction · cost 0 (recommended 1, less 3 for a major boss) · **[new]** trigger: "this unit was struck and not wounded", fires by itself · use limit: twice per round

- **After the roll:**
  - **[new]** the unit that struck gains 1 threat die;
  - show the note "The spines find their mark."

---

## 5. The author's answers

The first version ended with seven questions. They are answered; this is the record.

| # | Question | Answer |
| --- | --- | --- |
| 1 | Is a wound caused by a card a full wound? | Yes by default: it resets threat, clears conditions and can defeat. The block lets the GM keep threat or conditions. Healing touches nothing but the wound (WP-024) |
| 2 | Should the system enforce use limits, and what is the default? | No. A use limit is a tool the GM may set on any card; empty means unlimited, for every type (Q35) |
| 3 | Edge dice, guard dice and the condition _unguarded_? | To be built (WP-024, second half), with counters and the strength of conditions |
| 4 | Cards that fire by themselves: only after the event? | Yes (built, WP-027), after the event. Interrupting another player's roll is not planned, for technical reasons |
| 5 | Lost turns and extra turns? | Lost turns are built (WP-027). Extra turns were too, and were taken out by the owner on 2026-12-24 (rules-spec Q72). Several tokens of one actor remain one being with one turn (WP-025) |
| 6 | The secret defense? | Secrecy goes by side alone (Q34): hidden while the unit is hostile, and it may be shown while friendly. Scripts may read it; row 14 is advice for whoever writes them |
| 7 | One spare pool or a system of counters? | Counters (WP-024) |
| — | Should the system block anything for balance? | No (Q35). Every limit in this document is advice, and every number is variable |
| — | Is a step of power scale meant to be so large, and does it count in a card's cost? | It is meant so: an order of magnitude. It has no influence on the recommended cost (Q36) |
| — | Two effects that overlap once their numbers are variable? | Merged into one; the catalogue went from 100 effects to 47 |
| — | What does a wound take? | All momentum (Q37): threat, conditions, every strike die, the counter. Edge and guard dice go too: the owner left that to me. Charge, focus and rerolls stay. A card's wound may keep any of it, or everything |
| — | What must a basic action cost? | Nothing, and the basic actions are balanced against each other: a card that beats them must cost something. _Ramming_ was changed to a 2d strike with 1 threat on the user to fit |
| — | How do enemy categories lower a cost? | A flat discount, taken last: sub-boss −1, boss −2, major boss −3 (`recommended-cost.md`, section 4) |
