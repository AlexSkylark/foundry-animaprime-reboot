import { describe, expect, it } from "vitest";
import { DEFAULT_ITEM_ICONS } from "../../src/config/constants.mjs";
import { firstChoices } from "../../src/apps/options-view.mjs";
import { isToAsk, optionsOf, readOptions, skillOptions } from "../../src/apps/action-options.mjs";
import { PREPARE, prepareAction } from "../../src/net/action-logic.mjs";
import { LATER } from "./hidden-target.mjs";
import { achievementCard, goal, maneuverCard, otherCard, strikeCard, unit } from "../net/action-helpers.mjs";

const hero = unit("hero");
const foe = unit("foe", { type: "adversity", defense: 4321, pools: { threatDice: 1234 } });

describe("optionsOf", () => {
  it("shares a budget among the targets of a strike and starts from what the card says", () => {
    const card = strikeCard({ cost: 1, roll: { dice: 2, modifier: 1 }, damage: "fire", maxTargets: 2 });
    const owner = unit("hero", { conditions: { hexed: true } });
    const targets = [foe, unit("b", { type: "adversity" })];
    const options = optionsOf({ card, owner, targets }, { images: ["foe.webp"] });
    expect(options).toMatchObject({
      ...{ name: "The strike", img: "card.webp", type: "strike", cost: 2, dice: 2, styles: [] },
      budget: { strikeDice: 3, focusDice: 2 },
      targets: [
        { name: "foe", image: "foe.webp", bonusCounts: true, modifier: 1, damage: "fire" },
        { name: "b", image: "", bonusCounts: true, modifier: 1, damage: "fire" },
      ],
    });
  });

  it("takes no charge for a card that is paid", () => {
    const action = { card: strikeCard({ cost: 3 }), owner: hero, targets: [foe] };
    expect(optionsOf(action, { isPaid: true })).toMatchObject({ cost: 0, isPaid: true });
  });

  it("offers styles with the marked maneuver only, and says which do not go with the targets", () => {
    const { styles } = optionsOf({ card: maneuverCard(), owner: hero, targets: [foe] });
    const open = styles.filter(({ refusal }) => !refusal).map(({ id }) => id);
    expect(open).toEqual(["regular", "aggressive", "cunning", "defensive", "reckless"]);
    expect(styles.find(({ id }) => id === "methodical").refusal.key).toBe("ANIMAPRIME.Target.wrongType");
    const other = maneuverCard({ isBasicManeuver: false });
    expect(optionsOf({ card: other, owner: hero, targets: [] }).styles).toEqual([]);
    expect(optionsOf({ card: maneuverCard(), owner: unit("car", { type: "vehicle" }), targets: [] }).styles).toEqual(
      [],
    );
  });

  it("offers no bonus dice against a goal it hampers, where they do not count (Q38)", () => {
    const counts = (side) =>
      optionsOf({ card: achievementCard(), owner: hero, targets: [goal("g", { side })] }).targets[0].bonusCounts;
    expect([counts("friendly"), counts("hostile")]).toEqual([true, false]);
  });
});

describe("what the reader may know of a target", () => {
  const numbers = { defense: 4321, powerScale: 1717, maxWounds: 9191 };
  const pools = {
    threatDice: 1234,
    wounds: 8181,
    guardDice: 7171,
    strikeDice: 6161,
    chargeDice: 5151,
    progressDice: 3131,
  };
  // Not the wounds it has suffered (rules-spec Q69).
  const secret = /4321|4322|1717|9191|1234|7171|6161|5151|3131|2121|2122/;
  const cards = [strikeCard({ maxTargets: 5 }), achievementCard(), maneuverCard(), otherCard("power")];
  const enemy = (id) => unit(id, { type: "adversity", ...numbers, pools });
  const enemyGoal = goal("ritual", { side: "hostile", difficulty: 2121, pools });
  const seenBy = (isKnown, card, target, { owner = hero, isGM = isKnown } = {}) =>
    optionsOf({ card, owner, targets: [target] }, { isGM, known: [isKnown] }).targets[0].seen;

  it("is no number of an enemy or its goal for a player, whatever the card and however many they are", () => {
    for (const card of cards)
      for (const targets of [
        [enemy("a")],
        ["a", "b", "c"].map(enemy),
        ["a", "b", "c", "d", "e"].map(enemy),
        [enemyGoal],
      ])
        expect(JSON.stringify(optionsOf({ card, owner: hero, targets }))).not.toMatch(secret);
  });

  it("is the wounds an enemy has suffered and the word of its threat, and of its goal whose it is", () => {
    const enemyWith = (wounds, more) => unit("a", { type: "adversity", pools: { wounds, threatDice: 3 }, ...more });
    const seen = (target) => seenBy(false, strikeCard(), target);
    expect(seen(enemyWith(1))).toEqual({ kind: "unit", wounds: 1, threat: "exposed", factor: 1 });
    // They would be all it can take.
    for (const fallen of [enemyWith(3), enemyWith(1, { isFallen: true })]) expect(seen(fallen).wounds).toBeNull();
    expect(seenBy(false, achievementCard(), enemyGoal)).toEqual({ kind: "goal", isHostile: true });
  });

  it("is what the two power scales make of a strike at an enemy, and nothing else that changes one (Q46)", () => {
    const strikeAt = (target, { from = {}, ...reader } = {}) =>
      optionsOf(
        { card: strikeCard(), owner: unit("hero", from), targets: [unit("a", { type: "adversity", ...target })] },
        reader,
      ).targets[0].seen;
    const factors = [-2, -1, 0, 1, 3].map((powerScale) => strikeAt({ powerScale }).factor);
    expect(factors).toEqual([4, 2, 1, 0.5, 0.125]);
    expect(strikeAt({ powerScale: 3 }, { from: { powerScale: 2 } }).factor).toBe(0.5);
    // With the same word for its threat an enemy reads the same, whatever else it has and whatever else helps or hinders.
    const plain = { powerScale: 1, pools: { wounds: 1 } };
    const others = [
      { defense: 4321, maxWounds: 9191 },
      { conditions: { shielded: 7 } },
      { conditions: { unguarded: 3, weakened: 2 } },
      { pools: { ...pools, wounds: 1, threatDice: 0 } },
    ];
    for (const other of others) expect(strikeAt({ ...plain, ...other })).toEqual(strikeAt(plain));
    const from = { conditions: { empowered: 3, weakened: 2 }, pools: { edgeDice: 4 } };
    const given = { dice: [2], abilityFactor: [3], modifier: [5] };
    expect(strikeAt(plain, { from, given })).toEqual(strikeAt(plain));
    // Nothing of it where the scale does nothing, or of a unit players do not see.
    for (const card of cards.slice(1))
      expect(seenBy(false, card, unit("a", { type: "adversity", ...plain }))).not.toHaveProperty("factor");
    expect(strikeAt({ ...plain, isHidden: true })).toBeNull();
  });

  describe("once it is hidden", () => {
    const given = { dice: [2], abilityFactor: [1], modifier: [3] };
    const aims = [strikeCard(), achievementCard(), maneuverCard(), otherCard("power")].flatMap((card) =>
      ["friendly", "hostile"].flatMap((side) =>
        [unit("a", { type: "adversity", side }), goal("a", { side })].map((target) => [card, target]),
      ),
    );
    const owner = unit("hero", { conditions: { supported: 2 }, pools: { edgeDice: 1 } });
    const read = (card, target, reader) => {
      const { targets, ...options } = optionsOf({ card, owner, targets: [target] }, reader);
      // The window keeps the name that was seen last.
      return { ...options, targets: targets.map((aim) => ({ ...aim, name: "" })) };
    };

    it("is nothing of what happens to it, for a card in the hand and for one that waits", () => {
      for (const reader of [{}, { isPaid: true, given }, { known: [true], images: ["a.webp"] }])
        for (const [card, target] of aims) {
          let hidden = { ...target, isHidden: true };
          const seen = read(card, hidden, reader);
          expect(seen.targets[0].seen).toBeNull();
          expect(seen.styles.every(({ refusal }) => refusal === null)).toBe(true);
          for (const change of LATER) {
            hidden = { ...hidden, ...change };
            expect(read(card, hidden, reader)).toEqual(seen);
          }
          // Not even what it was before.
          for (const [, other] of aims) expect(read(card, { ...other, isHidden: true }, reader)).toEqual(seen);
        }
    });

    it("is all of it for the Gamemaster, as of one that is not hidden", () => {
      const reader = { isGM: true, known: [true], given };
      for (const [card, target] of aims)
        for (const change of [{}, ...LATER]) {
          const now = { ...target, ...change };
          expect(read(card, { ...now, isHidden: true }, reader)).toEqual(read(card, now, reader));
        }
    });
  });

  it("is no number unless it is said that the reader may know it", () => {
    const own = unit("a", { type: "ally", role: "adversity", side: "hostile", ...numbers, pools });
    expect(JSON.stringify(seenBy(false, strikeCard(), own))).not.toMatch(secret);
  });

  it("is everything for the Gamemaster, and for all of a friendly one, with the first total that is enough", () => {
    const target = { defense: 5, powerScale: -1, conditions: { shielded: true }, pools: { wounds: 1, threatDice: 3 } };
    const known = { kind: "unit", wounds: 1, maxWounds: 3, threatDice: 3, defense: 7, needed: 8, factor: 2 };
    expect(seenBy(true, strikeCard(), unit("a", { type: "adversity", ...target }))).toEqual(known);
    expect(seenBy(true, strikeCard(), unit("a", { type: "ally", ...target }), { isGM: false })).toEqual(known);
    const open = { kind: "goal", isHostile: false, progress: 2, difficulty: 6 };
    const ritual = goal("g", { pools: { progressDice: 2 } });
    expect(seenBy(true, achievementCard(), ritual, { isGM: false })).toEqual({ ...open, needed: 6 });
    expect(seenBy(true, otherCard("power"), ritual, { isGM: false })).toEqual(open);
  });

  it("has no total for a goal that is hampered, which cannot be completed that way", () => {
    const enemyOf = goal("g", { side: "hostile" });
    expect(seenBy(true, achievementCard(), enemyOf)).toEqual({
      kind: "goal",
      isHostile: true,
      progress: 0,
      difficulty: 6,
    });
  });

  it("is nothing but the name it is given of a unit players do not see, no picture either", () => {
    const options = optionsOf(
      { card: strikeCard(), owner: hero, targets: [{ ...foe, isHidden: true }] },
      { images: ["foe.webp"] },
    );
    expect(options.targets[0]).toMatchObject({ seen: null, image: "" });
  });
});

describe("dice that are added without being chosen", () => {
  const owner = unit("hero", { conditions: { empowered: true, supported: 2 }, pools: { edgeDice: 3 } });
  const added = (card, target) => optionsOf({ card, owner, targets: [target] }).added;

  it("are those of the owner that the rules put into the pool", () => {
    expect(added(strikeCard(), foe)).toEqual({ edge: 3, condition: 1 });
    expect(added(achievementCard(), goal("g"))).toEqual({ edge: 3, bonus: 2 });
    expect(added(achievementCard(), goal("g", { side: "hostile" }))).toEqual({});
    expect(added(otherCard("power"), foe)).toEqual({});
  });
});

it("tells as many dice as are rolled, with those of scripts and an armed boost", () => {
  const conditions = { empowered: 1, quickened: 2, supported: 3 };
  const owner = unit("hero", { conditions, pools: { edgeDice: 2 } });
  const given = { dice: [2, 5], modifier: [0, 0], ignoredResistance: [], extraWounds: [], abilityFactor: [3, 1] };
  const plain = unit("a", { type: "adversity" });
  const cases = [
    [strikeCard({ maxTargets: 2 }), [plain, unit("b", { type: "adversity" })]],
    [achievementCard(), [goal("g")]],
    [achievementCard(), [goal("g", { side: "hostile" })]],
    [maneuverCard(), []],
  ];
  for (const [card, targets] of cases) {
    const { dice, added, gifts } = optionsOf({ card, owner, targets }, { given });
    const own = Object.values(added).reduce((sum, count) => sum + count, 0);
    const told = gifts.map((gift) => dice * gift.factor + own + gift.dice);
    const { pools } = PREPARE[card.type](card, owner, targets, { targets: targets.map(() => ({})) }, given);
    expect(told, card.type).toEqual(pools.map(({ rolled }) => rolled.length));
  }
});

it("asks about everything but a maneuver without styles, and what its script asks at once", () => {
  const options = (card, owner = hero) => optionsOf({ card, owner, targets: [] });
  expect([strikeCard(), otherCard("power"), maneuverCard()].map((card) => isToAsk(options(card)))).toEqual([
    ...[true, true, true],
  ]);
  expect(isToAsk(options(maneuverCard({ isBasicManeuver: false })))).toBe(false);
  expect(isToAsk(options(maneuverCard(), unit("car", { type: "vehicle" })))).toBe(false);
  expect(isToAsk(skillOptions("Stealth"))).toBe(true);
  expect([otherCard("power"), maneuverCard()].map((card) => isToAsk(options(card), true))).toEqual([false, true]);
});

describe("readOptions", () => {
  it("gives what the GM's client takes, target by target", () => {
    const targets = [foe, unit("b", { type: "adversity" })];
    const card = strikeCard({ maxTargets: 2 });
    const options = optionsOf({ card, owner: hero, targets });
    const form = {
      ...firstChoices(options),
      ...{ "strikeDice.0": 2, "focusDice.0": 1, "modifier.0": 3, "damage.0": "ice", "weakness.0": true },
      ...{ "strikeDice.1": 1, "damage.1": "" },
    };
    const choices = readOptions(options, form);
    expect(choices.targets).toEqual([
      { strikeDice: 2, focusDice: 1, bonusDice: 0, modifier: 3, damage: "ice", weakness: true },
      { strikeDice: 1, focusDice: 0, bonusDice: 0, modifier: 0, damage: "", weakness: false },
    ]);
    expect(prepareAction({ card, owner: hero, targets, choices }).refused).toBeUndefined();
  });

  it("of an achievement has neither weakness nor damage", () => {
    const options = optionsOf({ card: achievementCard(), owner: hero, targets: [goal("ritual")] });
    expect(readOptions(options, firstChoices(options)).targets).toEqual([
      { strikeDice: 0, focusDice: 0, bonusDice: 0, modifier: 0 },
    ]);
  });

  it("gives the style, or nothing when there is nothing to choose", () => {
    const options = optionsOf({ card: maneuverCard(), owner: hero, targets: [] });
    expect(readOptions(options, { styleId: "reckless" })).toEqual({ style: "reckless" });
    expect(readOptions(optionsOf({ card: otherCard("power"), owner: hero, targets: [foe] }), {})).toEqual({});
  });

  it("of a skill check rolls the rating, or the dice of the untrained, and one more with help", () => {
    const dice = (trait) => [skillOptions("Stealth", trait).dice, skillOptions("Stealth", trait).diceWithHelp];
    expect([dice({ rating: 3 }), dice()]).toEqual([
      [3, 4],
      [2, 3],
    ]);
  });

  it("of a skill check has the picture of these rolls, unless its trait was given one of its own", () => {
    const pictures = ["", DEFAULT_ITEM_ICONS.skill, "mine.webp"].map((img) => skillOptions("Stealth", { img }).img);
    const own = "systems/animaprime-reboot/assets/rolls/trait.webp";
    expect([skillOptions("Untrained").img, ...pictures]).toEqual([own, own, own, "mine.webp"]);
  });

  it("of a skill check gives difficulty and help", () => {
    expect(readOptions(skillOptions("Stealth"), { difficulty: "5", help: true })).toEqual({
      difficulty: 5,
      help: true,
    });
  });
});
