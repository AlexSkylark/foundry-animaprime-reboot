import { beforeEach, describe, expect, it } from "vitest";
import * as t from "../scripting/helpers.mjs";
import {
  addEffect,
  addItem,
  cardOf,
  expectRefusal,
  faces,
  hero,
  play,
  setUp,
  slash,
  step,
  take,
  tokens,
  use,
} from "./play-world.mjs";

// Each condition of rules-spec §6 as an effect on an actor, seen from what an action makes of it: from the click to what is
// written. The numbers by themselves are in tests/rules, what a wound takes in use-action.test.mjs.

let foe;
beforeEach(async () => {
  await setUp();
  foe = tokens.a1.actor;
});

/** The rules' own strength, and one that a card gave. */
const STRENGTHS = [
  ["by itself", undefined],
  ["with a strength of 3", 3],
];

describe.each(STRENGTHS)("a condition %s", (_words, strength) => {
  const isOn = (actor, id) => addEffect(actor, id, strength);
  const strike = async () => cardOf(await use(slash, { targets: [tokens.a1] })).system.targets[0];

  it("empowered: strikes roll more dice", async () => {
    isOn(hero, "empowered");
    expect((await strike()).pool).toEqual({ ability: 2, condition: strength ?? 1 });
  });

  it("weakened: strikes lose successes", async () => {
    slash.system.parsedRoll = { dice: 4, modifier: 0 };
    foe.system.defense = 9;
    isOn(hero, "weakened");
    await strike();
    expect(foe.system.threatDice).toBe(4 - (strength ?? 1));
  });

  it("shielded and unguarded: more and less defense, both at once", async () => {
    // 6 successes: a hit up to defense 5.
    slash.system.parsedRoll = { dice: 6, modifier: 0 };
    foe.system.health.max = 99;
    const isHitAt = async (defense) => {
      const before = foe.system.health.value;
      foe.system.defense = defense;
      const effects = foe.effects;
      await strike();
      // A hit takes the conditions away.
      foe.effects = effects;
      return foe.system.health.value > before;
    };
    const by = strength ?? 2;
    expect([await isHitAt(5), await isHitAt(6)]).toEqual([true, false]);
    isOn(foe, "shielded");
    expect([await isHitAt(5 - by), await isHitAt(6 - by)]).toEqual([true, false]);
    isOn(foe, "unguarded");
    expect([await isHitAt(5), await isHitAt(6)]).toEqual([true, false]);
    foe.effects = foe.effects.slice(1);
    expect([await isHitAt(5 + by), await isHitAt(6 + by)]).toEqual([true, false]);
  });

  it("hexed: every type of card with a cost costs more, and a free one nothing", async () => {
    isOn(hero, "hexed");
    const more = strength ?? 1;
    for (const type of ["maneuver", "strike", "achievement", "power", "reaction", "extra", "boost"]) {
      const targets = type === "strike" ? [tokens.a1] : [];
      const isPlayable = type !== "achievement";
      const item = addItem(hero, `Hexed ${type}`, type, { cost: 2 });
      hero.system.chargeDice = 1 + more;
      await expectRefusal(use(item, { targets }), "Refusal.Charge", { cost: 2 + more, held: 1 + more });
      if (!isPlayable) continue;
      hero.system.chargeDice = 10;
      await use(item, { targets });
      expect([type, hero.system.chargeDice]).toEqual([type, 8 - more]);
      if (type === "boost") return;
      item.system.cost = 0;
      await use(item, { targets });
      expect([type, hero.system.chargeDice]).toEqual([type, 8 - more]);
    }
  });

  it("quickened and dazed: maneuvers roll more dice, and lose gains", async () => {
    isOn(hero, "quickened");
    isOn(hero, "dazed");
    const { system } = cardOf(await use(addItem(hero, "Move", "maneuver")));
    const by = strength ?? 1;
    expect([system.pool, system.dazed, system.outcome]).toEqual([
      { base: 3, quickened: by },
      by,
      { strike: 3, charge: 0 },
    ]);
  });

  it("supported: the next maneuver has more dice, a strike before it none, and then it ends", async () => {
    isOn(hero, "supported");
    expect((await strike()).pool).toEqual({ ability: 2 });
    expect(hero.effects).toHaveLength(1);
    const move = addItem(hero, "Move", "maneuver");
    expect(cardOf(await use(move)).system.pool).toEqual({ base: 3, supported: strength ?? 1 });
    expect(hero.effects).toEqual([]);
    expect(cardOf(await use(move)).system.pool).toEqual({ base: 3 });
  });

  it("doomed: threat at the start of the turn; burning, bleeding, poisoned: a die each", async () => {
    foe.system.defense = 9;
    await step("endTurn");
    for (const id of ["doomed", "poisoned", "burning", "bleeding"]) isOn(foe, id);
    // In the order poisoned, burning, bleeding: only the second ends.
    faces.push(3, 6, 3);
    await take(tokens.a1);
    expect(foe.system.threatDice).toBe((strength ?? 2) + 2 * (strength ?? 1));
    expect(foe.effects.map(({ statuses }) => [...statuses][0])).toEqual(["doomed", "poisoned", "bleeding"]);
  });

  it("diseased, immobilized, marked: nothing", async () => {
    for (const id of ["diseased", "immobilized", "marked"]) for (const actor of [hero, foe]) isOn(actor, id);
    foe.system.defense = 5;
    expect(await strike()).toMatchObject({ pool: { ability: 2 }, outcome: { threatGain: 2 } });
    expect(cardOf(await use(addItem(hero, "Move", "maneuver"))).system.pool).toEqual({ base: 3 });
  });
});

it("a condition that a script gives before the roll counts for it, but not for the charge", async () => {
  slash.system.cost = 1;
  slash.system.script = t.script({
    before: [t.condition("self", "add", "empowered", t.n(2)), t.condition("self", "add", "hexed")],
  });
  const answer = await play(slash, { targets: [tokens.a1] });
  expect(cardOf(answer).system.targets[0].pool).toEqual({ ability: 2, condition: 2 });
  expect(hero.system.chargeDice).toBe(5);
});

it("a boost costs more by a hex, and the action it is used with by what the hex is then", async () => {
  const boost = addItem(hero, "Rage", "boost", { cost: 1 });
  slash.system.cost = 1;
  addEffect(hero, "hexed", 2);
  await use(boost);
  expect(hero.system.chargeDice).toBe(3);
  hero.effects = [];
  await use(slash, { targets: [tokens.a1] });
  expect(hero.system.chargeDice).toBe(2);
});
