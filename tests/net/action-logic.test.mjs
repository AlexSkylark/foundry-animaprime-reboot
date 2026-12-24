import { describe, expect, it } from "vitest";
import { checkAction, checkAimed, checkChoices } from "../../src/net/action-checks.mjs";
import { checkUse, prepareAction, targetsOf } from "../../src/net/action-logic.mjs";
import { commitCard, prepareReroll } from "../../src/net/waiting-logic.mjs";
import { prepareLuckRoll, prepareSkillCheck } from "../../src/net/check-logic.mjs";
import { CONDITIONS } from "../../src/rules/conditions.mjs";
import { MANEUVER_STYLES } from "../../src/rules/maneuver.mjs";
import { achievementCard, goal, maneuverCard, otherCard, strikeCard, unit } from "./action-helpers.mjs";

const HIT = 5;
const FAIL = 1;

/** Uses a card, with the faces given, or as many of one face as there are dice. */
function use(card, owner, targets = [], { style, faces = HIT, chosen = [] } = {}) {
  const choices = { style, targets: targets.map((_, i) => chosen[i]) };
  const { refused, roll } = prepareAction({ card, owner, targets, choices });
  if (refused) return { refused };
  const rolled = Array.isArray(faces) ? faces : roll.dice.map((dice) => Array(dice).fill(faces));
  return { dice: roll.dice, cut: roll.cut, ...roll.finish(rolled) };
}

/** What a being has after changes, as the documents would. */
function after(being, { changes }) {
  const change = changes.find(({ id }) => id === being.id);
  if (!change) return being;
  const conditions = Object.fromEntries(Object.entries(being.conditions).filter(([id]) => !change.ended.includes(id)));
  return { ...being, pools: { ...being.pools, ...change.pools }, conditions };
}

const changeOf = (being, { changes }) => changes.find(({ id }) => id === being.id);
const waiting = ({ type, system }, owner, targets) => ({
  type,
  system: { rerolls: 0, ...system },
  owner,
  targets,
});

describe("what a strike costs and does", () => {
  it("takes charge, the dice chosen and all edge dice at the roll, and the guard dice of the target", () => {
    const owner = unit("hero", { pools: { edgeDice: 2, reroll: 1 } });
    const target = unit("foe", { type: "adversity", pools: { guardDice: 1, threatDice: 2 } });
    const chosen = [{ strikeDice: 3, focusDice: 1, bonusDice: 1 }];
    const result = use(strikeCard({ cost: 3 }), owner, [target], { chosen, faces: FAIL });
    // 2 ability, 3 strike, 1 focus, 2 threat, 1 bonus and 2 edge dice, one less for the guard die.
    expect(result.dice).toEqual([10]);
    expect(result.system).toMatchObject({ state: "pending", charge: 3, unit: "Token.hero", item: "Item.strike" });
    expect(result.system.targets[0].pool).toEqual({ ability: 2, strike: 3, focus: 1, threat: 2, bonus: 1, edge: 2 });
    expect(result.changes).toEqual([
      { id: "hero", pools: { strikeDice: 2, chargeDice: 1, edgeDice: 0, actionDice: 1 }, ended: [] },
      { id: "foe", pools: { guardDice: 0 }, ended: [] },
    ]);
  });

  it("wounds: all momentum and every condition go, charge, focus and rerolls stay", () => {
    const owner = unit("foe", { type: "adversity" });
    const conditions = Object.fromEntries(CONDITIONS.map(({ id }) => [id, true]));
    const target = unit("hero", {
      ...{ defense: 1, conditions: { ...conditions, dead: true } },
      pools: { threatDice: 3, edgeDice: 1, guardDice: 1, counter: 4, reroll: 2 },
    });
    const result = use(strikeCard(), owner, [target], { faces: 4 });
    expect(result.system.state).toBe("committed");
    expect(changeOf(target, result)).toEqual({
      id: "hero",
      pools: { strikeDice: 0, threatDice: 0, edgeDice: 0, guardDice: 0, counter: 0, wounds: 1 },
      ended: CONDITIONS.map(({ id }) => id),
    });
  });

  it("gives threat for natural successes when it does not hit", () => {
    const conditions = { marked: true };
    const target = unit("foe", { type: "adversity", conditions, pools: { threatDice: 1 } });
    const chosen = [{ strikeDice: 1 }];
    const result = use(strikeCard(), unit("hero"), [target], { chosen, faces: [[4, 1, 3, 6]] });
    expect(result.system.targets[0].outcome).toEqual({ threatGain: 2 });
    expect(changeOf(target, result)).toEqual({ id: "foe", pools: { threatDice: 3 }, ended: [] });
  });

  it("reads defense, its conditions, power scale, resistance, weakness and what the owner is under", () => {
    const owner = unit("hero", { powerScale: 1, conditions: { empowered: 2, weakened: true } });
    const target = unit("foe", {
      ...{ type: "adversity", defense: 4, conditions: { shielded: true, unguarded: 1 } },
      resistances: [{ name: "Fire", rating: 1 }],
    });
    const chosen = [{ weakness: true, damage: "holy fire", modifier: 1 }];
    const result = use(strikeCard(), owner, [target], { chosen, faces: [[3, 3, 1, 1, 6]] });
    // 4 ability and 2 condition dice, the last one resisted. 3 successes, 1 lost, doubled, and the modifier doubled: 6
    // against 4 + 2 - 1.
    expect(result.system.targets[0]).toMatchObject({
      ...{ pool: { ability: 4, condition: 2 }, resisted: 1, modifier: 1, scale: 2, weakened: 1, secret: true },
      outcome: { wounds: 1 },
    });
  });

  it("does not hit with a total that equals the effective defense", () => {
    const target = unit("foe", { type: "adversity", defense: 0, conditions: { shielded: true } });
    expect(use(strikeCard(), unit("hero"), [target]).system.targets[0].outcome).toEqual({ threatGain: 2 });
  });

  it("uses the damage type and modifier of the card unless others are chosen", () => {
    const target = unit("foe", { type: "adversity", resistances: [{ name: "physical", rating: 2 }] });
    const card = strikeCard({ roll: { dice: 2, modifier: 2 } });
    expect(use(card, unit("hero"), [target])).toMatchObject({ dice: [0], system: { targets: [{ modifier: 2 }] } });
    const [record] = use(card, unit("hero"), [target], { chosen: [{ damage: "", modifier: 0 }] }).system.targets;
    expect([record.faces.length, record.modifier]).toEqual([2, undefined]);
    // A minus on the card costs nothing (Q17).
    expect(use(strikeCard({ roll: { dice: 2, modifier: -1 } }), unit("hero"), [target]).refused).toBeUndefined();
  });

  it("at several targets shares the dice chosen, rolls edge dice against each and pays them once (Q40)", () => {
    const owner = unit("hero", { pools: { edgeDice: 2 } });
    const foes = ["a", "b"].map((id) => unit(id, { type: "adversity", defense: 3, pools: { guardDice: 1 } }));
    const chosen = [{ strikeDice: 1 }, { strikeDice: 2, focusDice: 1 }];
    const card = strikeCard({ maxTargets: 2 });
    const faces = [Array(4).fill(FAIL), Array(6).fill(HIT)];
    const result = use(card, owner, foes, { chosen, faces });
    expect(result.dice).toEqual([4, 6]);
    expect(changeOf(owner, result).pools).toEqual({ strikeDice: 2, edgeDice: 0, actionDice: 1 });
    expect(changeOf(foes[0], result).pools).toEqual({ guardDice: 0 });
    expect(changeOf(foes[1], result).pools).toEqual({ guardDice: 0, strikeDice: 0, wounds: 1 });
  });

  it("without limit against defense 0 from a higher scale stops at the unit's maximum", () => {
    const target = unit("foe", { type: "adversity", defense: 0, pools: { wounds: 1 } });
    const result = use(strikeCard(), unit("hero", { powerScale: 1 }), [target]);
    expect(changeOf(target, result).pools.wounds).toBe(3);
    expect(JSON.parse(JSON.stringify(result.system))).toEqual(result.system);
  });

  it("does not heal a unit that has more wounds than its maximum", () => {
    const target = unit("foe", { type: "adversity", defense: 0, pools: { wounds: 9 } });
    expect(changeOf(target, use(strikeCard(), unit("hero"), [target])).pools).not.toHaveProperty("wounds");
  });

  it("at itself works on one set of numbers", () => {
    const owner = unit("hero", { defense: 1, pools: { threatDice: 1, guardDice: 1, edgeDice: 1 } });
    const chosen = [{ strikeDice: 2 }];
    const wounded = use(strikeCard({ cost: 1 }), owner, [owner], { chosen });
    expect(wounded.changes).toEqual([
      {
        id: "hero",
        pools: { strikeDice: 0, chargeDice: 3, threatDice: 0, edgeDice: 0, guardDice: 0, wounds: 1 },
        ended: [],
      },
    ]);
    const held = use(
      strikeCard(),
      { ...owner, defense: 99 },
      [owner].map((one) => ({ ...one, defense: 99 })),
      { chosen },
    );
    // Paid 2 of 5 strike dice, and gained 3 threat of its own dice, the most two ability dice allow.
    expect(held.changes[0].pools).toEqual({ strikeDice: 3, threatDice: 4, edgeDice: 0, guardDice: 0 });
  });

  it("marks as secret what is hostile, and only that", () => {
    const foe = unit("foe", { type: "adversity", role: "ally", side: "friendly" });
    expect(use(strikeCard(), unit("hero"), [foe]).system.targets[0].secret).toBe(false);
  });

  it("never writes the defense, nor what conditions change in it once no reroll can follow", () => {
    const target = unit("foe", { type: "adversity", defense: 4321, conditions: { shielded: true } });
    const settled = use(strikeCard(), unit("hero"), [target]);
    const pending = use(strikeCard(), unit("hero", { pools: { reroll: 1 } }), [target]);
    expect(JSON.stringify([settled.system, pending.system])).not.toContain("4321");
    expect(settled.system.targets[0]).not.toHaveProperty("defenseChange");
    expect(pending.system.targets[0].defenseChange).toBe(2);
  });
});

describe("what an achievement costs and does", () => {
  it("adds progress, or completes, and ends supported", () => {
    const owner = unit("hero", { conditions: { supported: true, dazed: true }, pools: { edgeDice: 1 } });
    const target = goal("ritual", { pools: { progressDice: 2 } });
    const chosen = [{ strikeDice: 1 }];
    const card = achievementCard({ cost: 2 });
    const short = use(card, owner, [target], { chosen, faces: [[3, 1, 3, 3, 3, 3, 1]] });
    expect(short.system.target.pool).toEqual({ ability: 2, strike: 1, progress: 2, bonus: 1, edge: 1 });
    expect(short.changes).toEqual([
      { id: "hero", pools: { strikeDice: 4, chargeDice: 2, edgeDice: 0 }, ended: ["supported"] },
      { id: "ritual", pools: { progressDice: 4 }, ended: [] },
    ]);
    // Reaching the difficulty is enough (Q4).
    const done = use(card, owner, [target], { chosen, faces: [[3, 3, 3, 3, 3, 3, 1]] });
    expect(changeOf(target, done).pools).toEqual({ progressDice: 0, completed: true });
  });

  it("counts the completions of a repeatable goal", () => {
    const target = goal("ritual", { difficulty: 1, repeatable: true, pools: { completions: 2 } });
    expect(changeOf(target, use(achievementCard(), unit("hero"), [target])).pools).toEqual({ completions: 3 });
  });

  it("hampers a goal of the other side with natural dice only, and keeps the edge dice (Q38)", () => {
    const owner = unit("hero", { conditions: { supported: true }, pools: { edgeDice: 3 } });
    const target = goal("doom", { side: "hostile", difficulty: 1, pools: { progressDice: 1 } });
    const result = use(achievementCard(), owner, [target], { chosen: [{ bonusDice: 4 }] });
    expect(result.dice).toEqual([2]);
    expect(result.changes).toEqual([
      { id: "hero", pools: {}, ended: ["supported"] },
      { id: "doom", pools: { progressDice: 0 }, ended: [] },
    ]);
  });
});

describe("what a maneuver costs and does", () => {
  it("adds the gains after the cost, without a limit, and spends edge dice and supported", () => {
    const owner = unit("hero", {
      ...{ conditions: { supported: true, quickened: true, dazed: true } },
      pools: { edgeDice: 1, chargeDice: 4 },
    });
    const result = use(maneuverCard({ cost: 4 }), owner, [], { faces: [[3, 6, 6, 1, 4, 6]] });
    expect(result.system).toMatchObject({
      style: "regular",
      target: null,
      outcome: { strike: 1, charge: 3 },
      dazed: 1,
    });
    expect(result.changes).toEqual([
      { id: "hero", pools: { strikeDice: 6, chargeDice: 3, edgeDice: 0 }, ended: ["supported"] },
    ]);
  });

  it.each([
    ["aggressive", { strikeDice: 6 }],
    ["defensive", { threatDice: 0 }],
    ["reckless", { threatDice: 2 }],
  ])("%s changes the owner", (style, pools) => {
    const owner = unit("hero", { pools: { threatDice: 1 } });
    expect(changeOf(owner, use(maneuverCard(), owner, [], { style, faces: FAIL })).pools).toEqual(pools);
  });

  it.each([
    ["cunning", unit("foe", { type: "adversity" }), { threatDice: 1 }],
    ["supportive", unit("friend"), { strikeDice: 6 }],
    ["methodical", goal("ritual", { difficulty: 1 }), { progressDice: 1 }],
    ["methodical", goal("doom", { side: "hostile", pools: { progressDice: 2 } }), { progressDice: 1 }],
  ])("%s changes its target", (style, target, pools) => {
    const result = use(maneuverCard(), unit("hero"), [target], { style, faces: FAIL });
    expect(result.changes).toEqual([{ id: target.id, pools, ended: [] }]);
    expect(result.system.target).toEqual({
      ...{ unit: target.unit, name: target.id },
      hampering: target.side === "hostile" && target.type === "goal",
    });
  });

  it("supportive is refused for the unit itself, whichever of its tokens is aimed at", () => {
    const owner = unit("hero");
    for (const target of [owner, { ...owner, unit: "Token.other" }]) {
      expect(use(maneuverCard(), owner, [target], { style: "supportive" }).refused.key).toBe("ANIMAPRIME.Target.self");
    }
    expect(use(maneuverCard(), owner, [owner], { style: "aggressive" }).refused).toBeUndefined();
  });

  it("ignores what is targeted when the style needs nobody", () => {
    const foes = [unit("a", { type: "adversity" }), goal("b", { pools: { completed: true } })];
    const result = use(maneuverCard(), unit("hero"), foes, { style: "aggressive" });
    expect(result.system.target).toBeNull();
    expect(result.changes.map(({ id }) => id)).toEqual(["hero"]);
  });

  it("only the marked card has styles, and only for characters", () => {
    const other = maneuverCard({ isBasicManeuver: false });
    for (const style of MANEUVER_STYLES.slice(1)) {
      expect(use(other, unit("hero"), [], { style }).refused.key).toBe("ANIMAPRIME.Refusal.Style");
      expect(use(maneuverCard(), unit("car", { type: "vehicle" }), [], { style }).refused.key).toBe(
        "ANIMAPRIME.Refusal.Style",
      );
    }
    expect(use(maneuverCard(), unit("hero"), [], { style: "wild" }).refused.key).toBe("ANIMAPRIME.Refusal.Style");
    expect(use(other, unit("hero")).refused).toBeUndefined();
  });
});

describe("actions without a roll", () => {
  it.each(["power", "boost", "reaction", "extra"])("a %s is paid and posted", (type) => {
    const owner = unit("hero", { conditions: { hexed: true }, pools: { reroll: 3 } });
    const target = unit("foe", { type: "adversity" });
    const result = use(otherCard(type, { cost: 2 }), owner, [target]);
    expect(result).toMatchObject({ type: "action", dice: [], notices: [] });
    expect(result.system).toEqual({
      ...{ state: "committed", unit: "Token.hero", item: `Item.${type}`, name: `The ${type}`, img: "card.webp" },
      ...{ charge: 3, actionType: type, targets: [{ unit: "Token.foe", name: "foe" }] },
    });
    expect(result.changes).toEqual([{ id: "hero", pools: { chargeDice: 1 }, ended: [] }]);
  });

  it("changes nothing when it is free", () => {
    expect(use(otherCard("extra"), unit("hero", { conditions: { hexed: true } })).changes).toEqual([]);
  });
});

describe("refusals", () => {
  const hero = unit("hero");
  const foe = unit("foe", { type: "adversity" });
  const done = goal("ritual", { pools: { completed: true } });
  const key = (card, targets, options, owner = hero) =>
    use(card, owner, targets, options).refused?.key.split(".").pop();

  it("charge, hexed included", () => {
    expect(use(strikeCard({ cost: 5 }), hero, [foe]).refused).toEqual({
      key: "ANIMAPRIME.Refusal.Charge",
      data: { cost: 5, held: 4 },
    });
    expect(key(strikeCard({ cost: 4 }), [foe])).toBeUndefined();
    expect(key(strikeCard({ cost: 4 }), [foe], {}, unit("hero", { conditions: { hexed: true } }))).toBe("Charge");
  });

  it("targets", () => {
    expect(key(strikeCard(), [])).toBe("none");
    expect(key(strikeCard(), [done])).toBe("wrongType");
    expect(key(strikeCard({ maxTargets: 9 }), [foe, hero])).toBe("mixedSides");
    expect(use(strikeCard(), hero, [foe, unit("b", { type: "adversity" })]).refused).toEqual({
      key: "ANIMAPRIME.Target.tooMany",
      data: { most: 1 },
    });
    expect(key(achievementCard(), [])).toBe("none");
    expect(key(achievementCard(), [foe])).toBe("wrongType");
    expect(key(achievementCard(), [done])).toBe("completed");
    expect(key(maneuverCard(), [], { style: "cunning" })).toBe("none");
    expect(key(maneuverCard(), [hero], { style: "cunning" })).toBe("wrongType");
    expect(key(maneuverCard(), [done], { style: "methodical" })).toBe("completed");
    for (const type of ["power", "boost", "reaction", "extra"]) {
      expect(key(otherCard(type), [foe, done])).toBe("completed");
      expect(key(otherCard(type), [])).toBeUndefined();
    }
  });

  it("more targets than a card can record, whatever the action allows", () => {
    const crowd = Array.from({ length: 101 }, (_, i) => unit(`f${i}`, { type: "adversity" }));
    expect(key(strikeCard({ maxTargets: 500 }), crowd)).toBe("tooMany");
    expect(key(otherCard("power"), crowd)).toBe("tooMany");
    expect(key(strikeCard({ maxTargets: 500 }), crowd.slice(1))).toBeUndefined();
  });

  it("dice beyond the budget, all targets together", () => {
    const pair = [foe, unit("b", { type: "adversity" })];
    const card = strikeCard({ maxTargets: 2 });
    expect(use(card, hero, pair, { chosen: [{ strikeDice: 2 }, { strikeDice: 2 }] }).refused).toEqual({
      key: "ANIMAPRIME.Refusal.Budget",
      data: { strikeDice: 3, focusDice: 2 },
    });
    expect(key(card, pair, { chosen: [{ focusDice: 2 }, { focusDice: 1 }] })).toBe("Budget");
    expect(key(strikeCard(), [hero], { chosen: [{ focusDice: 1 }] }, foe)).toBe("Budget");
    expect(key(card, pair, { chosen: [{ strikeDice: 3 }, { focusDice: 2 }] })).toBeUndefined();
  });

  it.each([
    [{ strikeDice: -1 }],
    [{ strikeDice: 0.5 }],
    [{ strikeDice: "1" }],
    [{ focusDice: NaN }],
    [{ bonusDice: 100 }],
    [{ bonusDice: Infinity }],
    [{ modifier: -1 }],
    [{ modifier: 1000 }],
    [{ weakness: "yes" }],
    [{ damage: 5 }],
    [{ damage: "x".repeat(201) }],
  ])("a choice no dialog sends: %j", (choice) => {
    expect(key(strikeCard(), [foe], { chosen: [choice] })).toBe("BadChoice");
  });

  it("takes no choice at all as the card's own", () => {
    for (const choice of [undefined, null, {}]) expect(key(strikeCard(), [foe], { chosen: [choice] })).toBeUndefined();
  });

  it("a goal that acts, and a roll that cannot be read", () => {
    expect(key(strikeCard(), [foe], {}, goal("ritual"))).toBe("GoalsDoNotAct");
    expect(key(strikeCard({ roll: null }), [foe])).toBe("BadRoll");
  });

  it("says before the choice whatever can be said by then", () => {
    expect(checkAction({ card: strikeCard(), owner: hero, targets: [] }).key).toBe("ANIMAPRIME.Target.none");
    expect(checkAction({ card: strikeCard(), owner: hero, targets: [foe] })).toBeNull();
    expect(checkAction({ card: maneuverCard(), owner: hero, targets: [] })).toBeNull();
  });

  it("asks for the side that the card defines, seen from the unit that uses it", () => {
    const [own, other] = [
      { ...hero, side: "friendly" },
      { ...foe, side: "hostile" },
    ];
    const asked = (targetSide, target, by = own, type = "power") => {
      const card = type === "strike" ? strikeCard({ targetSide }) : otherCard(type, { targetSide });
      return checkAction({ card, owner: by, targets: target ? [target] : [] })?.key;
    };
    for (const type of ["power", "reaction", "extra", "strike"]) {
      expect(asked("hostile", other, own, type)).toBeUndefined();
      expect(asked("friendly", other, own, type)).toBe("ANIMAPRIME.Target.only.friendly");
      expect(asked("hostile", other, { ...other, id: "x" }, type)).toBe("ANIMAPRIME.Target.only.hostile");
      expect(asked("any", other, own, type)).toBeUndefined();
    }
    // A unit is its own friend, and a power without any target is not refused for that.
    expect(asked("friendly", own)).toBeUndefined();
    expect(asked("hostile", null)).toBeUndefined();
    // A maneuver has no use for its target but with a script.
    const maneuver = { card: maneuverCard({ targetSide: "hostile" }), owner: own, targets: [own] };
    expect(checkUse(maneuver)).toBeNull();
    expect(checkAimed(maneuver)?.key).toBe("ANIMAPRIME.Target.only.hostile");
  });
});

describe("whom a card names", () => {
  const of = (being) => ({ ...being, actor: `Actor.${being.id}` });
  const [hero, foe, gate] = [unit("hero"), unit("foe", { type: "adversity" }), goal("gate")].map(of);

  it.each([
    ["strike", strikeCard(), foe],
    ["achievement", achievementCard(), gate],
    ["maneuver", maneuverCard(), gate, "methodical"],
    ["power", otherCard("power"), foe],
  ])("%s: the world actor too, of those that are one", (_type, card, target, style) => {
    const aimedAt = ({ system }) => system.targets?.[0] ?? system.target;
    const result = use(card, hero, [target], { style });
    expect(result.system).toMatchObject({ unit: hero.unit, actor: hero.actor });
    expect(aimedAt(result)).toMatchObject({ unit: target.unit, actor: target.actor, name: target.name });
    const copies = use(card, { ...hero, actor: null }, [{ ...target, actor: null }], { style });
    for (const record of [copies.system, aimedAt(copies)]) expect(record).not.toHaveProperty("actor");
  });

  it("a skill check: the same", () => {
    const { roll } = prepareSkillCheck({ owner: hero, skill: null, difficulty: 3 });
    expect(roll.finish([[1, 1]]).system).toMatchObject({ unit: hero.unit, actor: hero.actor });
  });
});

describe("a being that players do not see", () => {
  const foe = unit("foe", { type: "adversity", isHidden: true });

  it("is not named on any card", () => {
    const gate = goal("gate", { isHidden: true });
    const hero = unit("hero", { pools: { reroll: 1 } });
    const cards = [
      use(strikeCard(), hero, [foe]),
      use(achievementCard(), hero, [gate]),
      use(maneuverCard(), hero, [foe], { style: "cunning" }),
      use(otherCard("power"), hero, [foe]),
    ];
    for (const { system } of cards) {
      const target = system.targets?.[0] ?? system.target;
      expect(target.name).toBe("");
      expect(target.unit).toMatch(/^Token\./);
    }
  });

  it("is told of without a name when it is gone, or completed", () => {
    const hero = unit("hero", { pools: { reroll: 1 } });
    const rolled = use(strikeCard(), hero, [foe]);
    expect(commitCard(waiting(rolled, hero, [null])).notices).toEqual([{ key: "ANIMAPRIME.Action.UnknownGone" }]);
    const gate = goal("gate", { isHidden: true });
    const aimed = use(achievementCard(), hero, [gate]);
    const done = { ...gate, pools: { ...gate.pools, completed: true } };
    expect(commitCard(waiting(aimed, hero, [done])).notices).toEqual([{ key: "ANIMAPRIME.Action.UnknownCompleted" }]);
  });
});

describe("the damage type on the card", () => {
  const foe = unit("foe", { type: "adversity" });
  const written = (damage, card = strikeCard({ damage: "Fire" })) =>
    use(card, unit("hero"), [foe], { chosen: [{ damage }] }).system.targets[0];

  it("is there only when another was chosen", () => {
    expect(written("ice").damage).toBe("ice");
    expect(written("").damage).toBe("");
    for (const same of [undefined, "Fire", " fire "]) expect(written(same)).not.toHaveProperty("damage");
    expect(written("", strikeCard({ damage: undefined }))).not.toHaveProperty("damage");
  });

  it("stays through reroll and commit", () => {
    const hero = unit("hero", { pools: { reroll: 2 } });
    const rolled = use(strikeCard(), hero, [foe], { chosen: [{ damage: "ice" }], faces: FAIL });
    const again = prepareReroll(waiting(rolled, hero, [foe])).roll.finish([[1, 1]]);
    expect(again.system.targets[0].damage).toBe("ice");
    expect(commitCard(waiting(rolled, hero, [foe])).system.targets[0].damage).toBe("ice");
  });
});

describe("a luck roll", () => {
  it("is one die, whatever the unit has, and changes nothing", () => {
    const owner = unit("hero", {
      actor: "Actor.hero",
      conditions: { empowered: true, supported: true, hexed: true },
      pools: { reroll: 3, edgeDice: 2, chargeDice: 0 },
    });
    const { roll } = prepareLuckRoll({ owner });
    expect(roll).toMatchObject({ dice: [1], cut: 0 });
    const card = (face, outcome) => ({
      type: "luck",
      system: { state: "committed", unit: "Token.hero", actor: "Actor.hero", face, outcome },
      changes: [],
      notices: [],
    });
    expect(roll.finish([[3]])).toEqual(card(3, "negative"));
    expect(roll.finish([[4]])).toEqual(card(4, "positive"));
  });

  it("is not for goals", () => {
    expect(prepareLuckRoll({ owner: goal("gate") }).refused.key).toBe("ANIMAPRIME.Refusal.GoalsDoNotAct");
  });
});

describe("the technical limit", () => {
  it("tells how many dice were left out, all targets together", () => {
    const foes = ["a", "b"].map((id) => unit(id, { type: "adversity", pools: { threatDice: 300 } }));
    const result = use(strikeCard({ maxTargets: 2 }), unit("hero"), foes, { faces: FAIL });
    expect([result.dice, result.cut]).toEqual([[200, 200], 204]);
  });
});

describe("commit", () => {
  const hero = unit("hero", { pools: { reroll: 1 } });
  const foe = unit("foe", { type: "adversity", defense: 3 });

  it("applies the outcome to the numbers of now", () => {
    const rolled = use(strikeCard(), hero, [foe], { faces: [[5, 5]] });
    expect(changeOf(foe, rolled)).toBeUndefined();
    const now = { ...foe, defense: 0, pools: { ...foe.pools, threatDice: 7 } };
    const result = commitCard(waiting(rolled, after(hero, rolled), [now]));
    expect(result.changes).toEqual([{ id: "foe", pools: { threatDice: 9 }, ended: [] }]);
    expect(result.system.state).toBe("committed");
  });

  it("leaves a unit wounded meanwhile what the roll gains it, and takes nothing it had paid", () => {
    const rolled = use(maneuverCard(), hero, [], { faces: [[3, 3, 6]] });
    const paid = after(hero, rolled);
    const wounded = { ...paid, pools: { ...paid.pools, strikeDice: 0, wounds: 1 } };
    expect(commitCard(waiting(rolled, wounded, [])).changes).toEqual([
      { id: "hero", pools: { strikeDice: 2, chargeDice: 5 }, ended: [] },
    ]);
  });

  it("works out two pending rolls in either order", () => {
    const owner = unit("hero", { conditions: { supported: true }, pools: { reroll: 1, edgeDice: 2 } });
    const target = { ...foe, pools: { ...foe.pools, guardDice: 2 } };
    const first = use(maneuverCard(), owner, [], { faces: [[3, 3, 3, 3, 3, 3]] });
    const between = after(owner, first);
    expect([between.pools.edgeDice, between.conditions]).toEqual([0, {}]);
    const second = use(strikeCard(), between, [target], { chosen: [{ strikeDice: 3 }], faces: FAIL });
    expect(second.system.targets[0]).toMatchObject({ pool: { ability: 2, strike: 3 }, guarded: 2 });
    const ends = [
      [first, second],
      [second, first],
    ].map((order) => {
      let [h, t] = [after(between, second), after(target, second)];
      for (const rolled of order) {
        const result = commitCard(waiting(rolled, h, rolled === second ? [t] : []));
        [h, t] = [after(h, result), after(t, result)];
      }
      return [h, t];
    });
    expect(ends[0]).toEqual(ends[1]);
    expect(ends[0][0].pools.strikeDice).toBe(5 - 3 + 6);
  });

  it("takes nothing from a goal completed meanwhile, and says so", () => {
    const open = goal("ritual");
    const done = goal("ritual", { pools: { completed: true } });
    for (const [card, options] of [
      [achievementCard(), {}],
      [maneuverCard(), { style: "methodical", faces: FAIL }],
    ]) {
      const result = commitCard(waiting(use(card, hero, [open], options), hero, [done]));
      expect(result.changes).toEqual([]);
      expect(result.system.state).toBe("committed");
      expect(result.notices).toEqual([{ key: "ANIMAPRIME.Action.GoalCompleted", data: { name: "ritual" } }]);
    }
  });

  it("skips a target that is gone, and still reaches the others", () => {
    const other = unit("b", { type: "adversity", defense: 0 });
    const rolled = use(strikeCard({ maxTargets: 2 }), hero, [foe, other]);
    const result = commitCard(waiting(rolled, hero, [null, other]));
    expect(result.changes.map(({ id }) => id)).toEqual(["b"]);
    expect(result.notices).toEqual([{ key: "ANIMAPRIME.Action.UnitGone", data: { name: "foe" } }]);
  });

  it("without its owner still reaches the target", () => {
    const rolled = use(maneuverCard(), hero, [foe], { style: "cunning" });
    expect(commitCard(waiting(rolled, null, [foe])).changes).toEqual([
      { id: "foe", pools: { threatDice: 1 }, ended: [] },
    ]);
  });

  it("settles the records of a strike, and has nothing to apply for a skill check", () => {
    const shielded = { ...foe, conditions: { shielded: true } };
    const rolled = use(strikeCard(), hero, [shielded]);
    expect(commitCard(waiting(rolled, hero, [shielded])).system.targets[0]).not.toHaveProperty("defenseChange");
    const { roll } = prepareSkillCheck({ owner: hero, skill: null, difficulty: 3 });
    expect(commitCard(waiting(roll.finish([[1, 1]]), hero, []))).toEqual({
      system: { state: "committed" },
      forGM: [],
      changes: [],
      notices: [],
    });
  });
});

describe("rolling again", () => {
  const hero = unit("hero", { pools: { reroll: 2 } });
  const foe = unit("foe", { type: "adversity", defense: 3, conditions: { shielded: true } });

  function again(card, faces) {
    const { refused, roll } = prepareReroll(card);
    return refused ? { refused } : { dice: roll.dice, ...roll.finish(faces) };
  }

  it("replaces all faces for one reroll, against the defense of now with the conditions of then", () => {
    const rolled = use(strikeCard(), hero, [foe], { chosen: [{ strikeDice: 2 }], faces: FAIL });
    const owner = after(hero, rolled);
    // 4 successes against 1 + 2 hit, against 2 + 2 they do not. It is no longer shielded, which changes nothing.
    const now = (defense) => ({ ...foe, defense, conditions: {}, pools: { ...foe.pools, threatDice: 9 } });
    const hit = again(waiting(rolled, owner, [now(1)]), [[3, 4, 5, 6]]);
    expect(hit.system).toMatchObject({ rerolls: 1, targets: [{ faces: [3, 4, 5, 6], outcome: { wounds: 1 } }] });
    expect(hit.system).not.toHaveProperty("state");
    expect(hit.changes).toEqual([{ id: "hero", pools: { reroll: 1 }, ended: [] }]);
    expect(again(waiting(rolled, owner, [now(2)]), [[3, 4, 5, 6]]).system.targets[0].outcome).toEqual({
      threatGain: 3,
    });
  });

  it("counts the rerolls", () => {
    const { type, system } = use(maneuverCard(), hero);
    const card = { type, system: { ...system, rerolls: 4 }, owner: hero, targets: [] };
    expect(again(card, [[1, 1, 1]]).system.rerolls).toBe(5);
  });

  it("applies the result at once when it was the last one", () => {
    const owner = unit("hero", { pools: { reroll: 1 } });
    const rolled = use(strikeCard(), owner, [foe], { chosen: [{ strikeDice: 2 }], faces: FAIL });
    const result = again(waiting(rolled, after(owner, rolled), [{ ...foe, defense: 1 }]), [[3, 4, 5, 6]]);
    expect(result.system.state).toBe("committed");
    expect(result.system.targets[0]).not.toHaveProperty("defenseChange");
    expect(result.changes).toEqual([
      { id: "hero", pools: { reroll: 0 }, ended: [] },
      { id: "foe", pools: { strikeDice: 0, wounds: 1 }, ended: ["shielded"] },
    ]);
  });

  it("of a strike at itself pays and applies on one set of numbers", () => {
    const owner = unit("hero", { defense: 1, pools: { reroll: 1 } });
    const rolled = use(strikeCard(), owner, [owner], { faces: FAIL });
    const now = after(owner, rolled);
    expect(again(waiting(rolled, now, [now]), [[5, 5]]).changes).toEqual([
      { id: "hero", pools: { reroll: 0, strikeDice: 0, wounds: 1 }, ended: [] },
    ]);
  });

  it("works for every kind of roll", () => {
    const ritual = goal("ritual", { difficulty: 2 });
    const harder = { ...ritual, difficulty: 9 };
    const tried = use(achievementCard(), hero, [ritual], { faces: FAIL });
    expect(again(waiting(tried, hero, [harder]), [[5, 5]]).system).toEqual({
      ...{ rerolls: 1, target: { ...tried.system.target, faces: [5, 5] } },
      ...{ target: { ...tried.system.target, faces: [5, 5], outcome: { completed: false, progressDelta: 2 } } },
    });
    const gained = use(maneuverCard(), hero, [], { style: "defensive", faces: FAIL });
    expect(again(waiting(gained, hero, []), [[3, 3, 6]]).system).toEqual({
      ...{ rerolls: 1, faces: [3, 3, 6], outcome: { strike: 1, charge: 1 } },
    });
    const { roll } = prepareSkillCheck({ owner: hero, skill: null, difficulty: 5 });
    const checked = roll.finish([[1, 4]]);
    expect(checked.system).toMatchObject({ state: "pending", outcome: "failure" });
    expect(again(waiting(checked, hero, []), [[5, 4]])).toMatchObject({
      ...{ dice: [2], system: { rerolls: 1, faces: [5, 4], outcome: "partial" } },
    });
  });

  it("does not need the target of a style", () => {
    const rolled = use(maneuverCard(), hero, [foe], { style: "cunning" });
    expect(again(waiting(rolled, hero, [null]), [[1, 1, 1]]).refused).toBeUndefined();
  });

  it("is refused, and spends nothing, without a reroll, a unit, a target or an open goal", () => {
    const rolled = use(strikeCard(), hero, [foe]);
    const key = (owner, targets, card = rolled) => again(waiting(card, owner, targets)).refused.key;
    expect(key(unit("hero"), [foe])).toBe("ANIMAPRIME.Refusal.NoReroll");
    expect(key(unit("hero", { type: "adversity", pools: { reroll: 5 } }), [foe])).toBe("ANIMAPRIME.Refusal.NoReroll");
    expect(key(null, [foe])).toBe("ANIMAPRIME.Refusal.OwnerGone");
    expect(key(hero, [null])).toBe("ANIMAPRIME.Action.UnitGone");
    const tried = use(achievementCard(), hero, [goal("ritual")]);
    expect(key(hero, [goal("ritual", { pools: { completed: true } })], tried)).toBe("ANIMAPRIME.Target.completed");
  });
});

describe("the knocked out (decided by the owner, see Q49)", () => {
  const FALLEN = "ANIMAPRIME.Target.fallen";
  const hero = unit("hero", { pools: { reroll: 2 } });
  const [foe, other] = ["a", "b"].map((id) => unit(id, { type: "adversity", defense: 1 }));
  const friend = unit("friend");
  const down = (being) => ({ ...being, isFallen: true });
  const ability = { raisesFallen: true };

  it("are no target of any card without the ability, and one of them bars the whole action", () => {
    const strike = strikeCard({ maxTargets: 2 });
    expect(use(strike, hero, [foe, down(other)]).refused).toEqual({ key: FALLEN });
    expect(use(strikeCard({ maxTargets: 2, ...ability }), hero, [foe, down(other)]).refused).toBeUndefined();
    for (const type of ["power", "boost", "reaction", "extra"]) {
      expect(use(otherCard(type), hero, [down(friend)]).refused, type).toEqual({ key: FALLEN });
      expect(use(otherCard(type, ability), hero, [down(friend)]).refused, type).toBeUndefined();
    }
  });

  it("bar the styles that need a target, and no other", () => {
    for (const [style, target, isBarred] of [
      ["supportive", friend, true],
      ["cunning", foe, true],
      ["aggressive", foe, false],
    ]) {
      const action = { card: maneuverCard(), owner: hero, targets: [down(target)] };
      expect(checkAction(action)).toBeNull();
      expect(checkChoices(action, { style })).toEqual(isBarred ? { key: FALLEN } : null);
      expect(use(maneuverCard(), hero, [down(target)], { style }).refused).toEqual(
        isBarred ? { key: FALLEN } : undefined,
      );
      expect(use(maneuverCard(ability), hero, [down(target)], { style }).refused).toBeUndefined();
    }
  });

  it("take nothing from a roll that waited, while the others and the owner do", () => {
    const strike = use(strikeCard({ maxTargets: 2 }), hero, [foe, other]);
    const committed = commitCard(waiting(strike, hero, [down(foe), other]));
    expect(committed.system.targets.map(({ skipped }) => skipped)).toEqual(["fallen", undefined]);
    expect(committed.notices).toEqual([{ key: "ANIMAPRIME.Action.UnitFallen", data: { name: "a" } }]);
    expect(committed.changes.map(({ id }) => id)).toEqual(["b"]);

    const style = use(maneuverCard(), hero, [friend], { style: "supportive" });
    const after = commitCard(waiting(style, hero, [down(friend)]));
    expect(after.system.target.skipped).toBe("fallen");
    expect(after.changes.map(({ id }) => id)).toEqual(["hero"]);
    const hidden = use(maneuverCard(), hero, [unit("x", { type: "adversity", isHidden: true })], { style: "cunning" });
    expect(commitCard(waiting(hidden, hero, [down(foe)])).notices).toEqual([
      { key: "ANIMAPRIME.Action.UnknownFallen" },
    ]);
  });

  it("take all of it from a card with the ability", () => {
    const strike = use(strikeCard(ability), hero, [foe]);
    expect(strike.system.raisesFallen).toBe(true);
    const { system, changes } = commitCard(waiting(strike, hero, [down(foe)]));
    expect(system.targets[0]).not.toHaveProperty("skipped");
    expect(changes.map(({ id }) => id)).toEqual(["a"]);
    expect(use(strikeCard(), hero, [foe]).system).not.toHaveProperty("raisesFallen");
  });

  it("are not rolled at again when nobody else is left, which spends nothing", () => {
    const again = (rolled, targets) => prepareReroll(waiting(rolled, hero, targets));
    const strike = use(strikeCard({ maxTargets: 2 }), hero, [foe, other]);
    expect(again(strike, [down(foe), down(other)]).refused.key).toBe("ANIMAPRIME.Action.UnitFallen");
    expect(again(strike, [down(foe), other]).refused).toBeUndefined();
    const last = prepareReroll(waiting(strike, unit("hero", { pools: { reroll: 1 } }), [down(foe), other]));
    const { system } = last.roll.finish(last.roll.dice.map((dice) => Array(dice).fill(HIT)));
    expect(system.targets.map(({ skipped }) => skipped)).toEqual(["fallen", undefined]);
    const style = use(maneuverCard(), hero, [friend], { style: "supportive" });
    expect(again(style, [down(friend)]).refused).toBeUndefined();
  });
});

describe("a card that is committed says who took nothing, and why", () => {
  const hero = unit("hero", { pools: { reroll: 1 } });
  const foes = ["a", "b", "c"].map((id) => unit(id, { type: "adversity" }));
  const open = goal("ritual");
  const done = goal("ritual", { pools: { completed: true } });

  it("for each target of a strike", () => {
    const rolled = use(strikeCard({ maxTargets: 3 }), hero, foes);
    const { system } = commitCard(waiting(rolled, hero, [foes[0], null, foes[2]]));
    expect(system.targets.map(({ skipped }) => skipped)).toEqual([undefined, "gone", undefined]);
    expect(system.targets[1]).toEqual({ ...rolled.system.targets[1], skipped: "gone" });
    expect(Object.keys(system)).toEqual(["state", "targets"]);
  });

  it("for the target of an achievement and of a style, and keeps the rest of its record", () => {
    for (const [card, options] of [
      [achievementCard(), {}],
      [maneuverCard(), { style: "methodical" }],
    ]) {
      const rolled = use(card, hero, [open], options);
      const targetAfter = (now) => commitCard(waiting(rolled, hero, [now])).system.target;
      expect(targetAfter(null)).toEqual({ ...rolled.system.target, skipped: "gone" });
      expect(targetAfter(done)).toEqual({ ...rolled.system.target, skipped: "completed" });
    }
  });

  it("for who made a maneuver", () => {
    const rolled = use(maneuverCard(), hero, [foes[0]], { style: "cunning" });
    expect(commitCard(waiting(rolled, null, [foes[0]])).system).toEqual({ state: "committed", skipped: "gone" });
    // The others give their owner nothing.
    const strike = use(strikeCard(), hero, [foes[0]]);
    expect(commitCard(waiting(strike, null, [foes[0]])).system).not.toHaveProperty("skipped");
  });

  it("when the last reroll commits it", () => {
    const rolled = use(maneuverCard(), hero, [open], { style: "methodical" });
    const { roll } = prepareReroll(waiting(rolled, after(hero, rolled), [done]));
    expect(roll.finish([[1, 1, 1]]).system).toMatchObject({ rerolls: 1, target: { skipped: "completed" } });
  });

  it("and not a word more when all took theirs", () => {
    for (const owner of [hero, unit("hero")]) {
      for (const [card, aimed, options] of [
        [strikeCard({ maxTargets: 3 }), foes, {}],
        [achievementCard(), [open], {}],
        [maneuverCard(), [open], { style: "methodical" }],
        [maneuverCard(), [foes[0]], {}],
      ]) {
        const rolled = use(card, owner, aimed, options);
        const { system } = commitCard(waiting(rolled, owner, rolled.type === "strike" ? foes : aimed));
        expect(JSON.stringify([rolled.system, system])).not.toContain("skipped");
        if (rolled.type !== "strike") expect(system).toEqual({ state: "committed" });
      }
    }
  });
});

describe("choices, while they can still be corrected", () => {
  const owner = unit("hero");
  const [a, b] = ["a", "b"].map((id) => unit(id, { type: "adversity" }));
  const key = (card, targets, chosen) => checkChoices({ card, owner, targets }, chosen)?.key.split(".").pop();

  it("may not take more dice than there are, all targets together", () => {
    const card = strikeCard({ maxTargets: 2, strikeDiceLimit: 3 });
    const share = (...dice) => ({ targets: dice.map((strikeDice) => ({ strikeDice })) });
    expect(key(card, [a, b], share(2, 1))).toBeUndefined();
    expect(key(card, [a, b], share(2, 2))).toBe("Budget");
    expect(checkChoices({ card, owner, targets: [a, b] }, share(2, 2)).data.strikeDice).toBe(3);
    expect(key(achievementCard(), [goal("ritual")], share(99))).toBe("Budget");
    expect(key(card, [a, b], share(1.5, 0))).toBe("BadChoice");
  });

  it("must be a style that goes with the targets", () => {
    expect(key(maneuverCard(), [a], { style: "cunning" })).toBeUndefined();
    expect(key(maneuverCard(), [a], { style: "supportive" })).toBe("wrongType");
    expect(key(maneuverCard(), [a], {})).toBeUndefined();
  });

  it("are none for the other actions", () => {
    expect(checkChoices({ card: otherCard("power"), owner, targets: [a] }, {})).toBeNull();
  });
});

describe("who waits", () => {
  it("characters and vehicles with a reroll, others never (Q8)", () => {
    const state = (type, reroll) => use(maneuverCard(), unit("x", { type, pools: { reroll } })).system.state;
    expect(["character", "vehicle", "ally", "adversity"].map((type) => state(type, 1))).toEqual([
      ...["pending", "pending", "committed", "committed"],
    ]);
    expect([state("character", 0), state("vehicle", 0)]).toEqual(["committed", "committed"]);
  });
});

describe("skill checks", () => {
  const skill = { uuid: "Item.stealth", name: "Stealth", img: "s.webp", rating: 4 };

  it("rolls the rating, one more with help, two when untrained, and costs nothing", () => {
    const check = (options) => prepareSkillCheck({ owner: unit("hero"), difficulty: 4, ...options }).roll;
    expect([check({ skill }), check({ skill, help: true }), check({ skill: null })].map(({ dice }) => dice)).toEqual([
      [4],
      [5],
      [2],
    ]);
    expect(check({ skill }).finish([[4, 3, 5, 1]])).toEqual({
      type: "skill",
      system: {
        ...{ state: "committed", unit: "Token.hero", item: "Item.stealth", name: "Stealth", img: "s.webp" },
        ...{ help: false, difficulty: 4, faces: [4, 3, 5, 1], outcome: "success" },
      },
      changes: [],
      notices: [],
    });
    expect(check({ skill: { ...skill, rating: 500 } })).toMatchObject({ dice: [200], cut: 300 });
  });

  it("refuses a goal, another difficulty and help that is not yes or no", () => {
    const key = (options) =>
      prepareSkillCheck({ owner: unit("hero"), skill, difficulty: 3, ...options })
        .refused?.key.split(".")
        .pop();
    expect(key({ owner: goal("ritual") })).toBe("GoalsDoNotAct");
    for (const difficulty of [2, 7, "3", undefined, null]) expect(key({ difficulty })).toBe("BadChoice");
    expect(key({ help: 1 })).toBe("BadChoice");
    expect(key({})).toBeUndefined();
  });
});

it("names the beings a card is aimed at, in its order", () => {
  const foes = ["a", "b"].map((id) => unit(id, { type: "adversity" }));
  const strike = use(strikeCard({ maxTargets: 2 }), unit("hero"), foes);
  expect(targetsOf("strike", strike.system).map(({ unit }) => unit)).toEqual(["Token.a", "Token.b"]);
  expect(targetsOf("maneuver", use(maneuverCard(), unit("hero")).system)).toEqual([]);
  expect(targetsOf("skill", {})).toEqual([]);
});
