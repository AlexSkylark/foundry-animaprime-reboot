import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as t from "../scripting/helpers.mjs";
import {
  GM,
  OTHER,
  addActor,
  addFight,
  addItem,
  addToken,
  ask,
  cardOf,
  documents,
  expectRefusal,
  fight,
  hero,
  loadGM,
  mate,
  play,
  power,
  setUp,
  slash,
  step,
  table,
  take,
  tokens,
  use,
  written,
} from "./play-world.mjs";

// Q65: one card that takes the turn in each turn.

beforeEach(async () => {
  await setUp();
  table.hasOneAction = true;
});
afterEach(() => vi.restoreAllMocks());

const USED = "Turn.ActionUsed";
const again = (options) => use(slash, { targets: [tokens.a1], ...options });
/** One card of each type, and what it is aimed at. */
function cards() {
  const system = { progressDice: 0, difficulty: 9, completed: false, completions: 0 };
  const goal = addToken("g1", addActor("goal", "goal", { system }));
  return {
    strike: [slash, tokens.a1],
    maneuver: [addItem(hero, "Move", "maneuver")],
    achievement: [addItem(hero, "Win", "achievement"), goal],
    power: [addItem(hero, "Storm", "power")],
  };
}
const act = ([item, target], more) => use(item, { targets: target ? [target] : [], ...more });

describe("the action of a turn", () => {
  it.each(["strike", "maneuver", "achievement", "power"])(
    "is used by a %s, for every other card that needs it",
    async (type) => {
      const all = cards();
      await act(all[type]);
      expect(written).toHaveLength(1);
      for (const card of Object.values(all)) {
        await expectRefusal(act(card), USED);
        await expectRefusal(act(card, { open: true, as: GM }), USED);
      }
      await loadGM();
      await expectRefusal(act(all.power), USED);
    },
  );

  it("is not used by extras, boosts, reactions, checks and luck, nor needed for them", async () => {
    power.system.actionTypes = new Set();
    const rest = ["extra", "reaction"].map((type) => addItem(hero, type, type));
    const free = async () => {
      for (const item of rest) await use(item);
      await use(power);
      await use(rest[0]);
      await ask("rollLuck", { unit: tokens.h1.uuid });
      await ask("checkSkill", { unit: tokens.h1.uuid, item: null, difficulty: 3, help: false });
    };
    await free();
    expect(fight.system.actions).toEqual([]);
    const { id } = cardOf(await again());
    expect(fight.system.actions).toEqual([{ turn: hero.uuid, card: id }]);
    await free();
    expect(fight.system.actions).toHaveLength(1);
  });

  it("is not used by a card that fires, and a reaction of somebody else works all the same", async () => {
    const fired = addItem(tokens.a1.actor, "Thorns", "power", { fires: "struck" });
    await again();
    expect([...documents.values()].some(({ system }) => system?.item === fired.uuid)).toBe(true);
    expect(fight.system.actions).toHaveLength(1);
    await use(addItem(mate, "Parry", "reaction"), { unit: tokens.m1, as: OTHER });
  });

  it("holds for the units of a GM, by both tokens of a unit, and is there again in the next turn", async () => {
    await again();
    await expectRefusal(again({ unit: tokens.h2 }), USED);
    await step("endTurn");
    await take(tokens.a1);
    const claws = addItem(tokens.a1.actor, "Claws", "strike");
    const strike = () => use(claws, { unit: tokens.a1, targets: [tokens.m1], as: GM });
    await strike();
    await expectRefusal(strike(), USED);
    await step("nextRound");
    expect(fight.system.actions).toEqual([]);
    await take(tokens.h1);
    await again();
  });

  it("is used from the moment a card is opened, while it waits and once it is rolled or committed", async () => {
    hero.type = "vehicle";
    hero.system.reroll = 1;
    slash.system.script = t.script({ before: [t.pool("self", "add", 1, "edge")] });
    const { message } = await again({ open: true });
    await expectRefusal(again({ open: true }), USED);
    const answer = await ask("useAction", { message, targets: [{}] });
    expect(answer.state).toBe("pending");
    await expectRefusal(again({ open: true }), USED);
    await ask("commitCard", { message, rerolls: 0 });
    await expectRefusal(again({ open: true }), USED);
    expect(fight.system.actions).toHaveLength(1);
  });

  it("is free again when nobody was left to roll against and the charge came back (Q58)", async () => {
    slash.system.cost = 1;
    slash.system.script = t.script({ before: [t.pool("self", "add", 1, "edge")] });
    const { message } = await again({ open: true });
    for (const key of [...documents.keys()]) if (key.startsWith(tokens.a1.uuid)) documents.delete(key);
    written.length = 0;
    expect((await ask("useAction", { message, targets: [{}] })).state).toBe("cancelled");
    expect([written.length, fight.system.actions, hero.system.chargeDice]).toEqual([1, [], 6]);
    await play(slash, { targets: [tokens.a2] });
    await step("cancelTurn");
    expect([fight.system.actions, hero.system.edgeDice, hero.system.chargeDice]).toEqual([[], 0, 6]);
  });

  it("is written beside those of the round, and freed without them", async () => {
    await again();
    const [first] = fight.system.actions;
    await step("endTurn");
    await take(tokens.a1);
    const script = t.script({ before: [t.pool("self", "add", 1, "edge")] });
    const claws = addItem(tokens.a1.actor, "Claws", "strike", { script });
    const { message } = await use(claws, { unit: tokens.a1, targets: [tokens.a2], as: GM, open: true });
    expect(fight.system.actions).toEqual([first, expect.objectContaining({ card: cardOf({ message }).id })]);
    for (const key of [...documents.keys()]) if (key.startsWith(tokens.a2.uuid)) documents.delete(key);
    expect((await ask("useAction", { message, targets: [{}] }, { as: GM })).state).toBe("cancelled");
    expect(fight.system.actions).toEqual([first]);
  });

  it("stays used by a card that ends without its charge, for its unit was knocked out (Q57)", async () => {
    slash.system.script = t.script({ before: [t.pool("self", "add", 1, "edge")] });
    const { message } = await again({ open: true });
    hero.system.health.value = 3;
    expect((await ask("useAction", { message, targets: [{}] })).state).toBe("cancelled");
    expect(fight.system.actions).toHaveLength(1);
  });

  it("is free again after the turn was cancelled, but not in one that ended and is taken up again", async () => {
    await again();
    await step("cancelTurn");
    expect(fight.system.actions).toEqual([]);
    await take(tokens.h1);
    await again();
    await step("endTurn");
    await step("cancelTurn");
    expect(fight.actingUnit.id).toBe(hero.uuid);
    await expectRefusal(again(), USED);
    // What it did was not taken back, so it still counts.
    await step("cancelTurn");
    await take(tokens.h1);
    await expectRefusal(again(), USED);
  });

  it("is that of both fights of a unit: one that says no is enough", async () => {
    const second = addFight("g", [tokens.h1, tokens.a2]);
    await ask("startFight", { combat: second.uuid, step: "" }, { as: GM });
    hero.system.strikeDice = 5;
    await take(tokens.h1, second);
    await again();
    expect(second.system.actions).toEqual(fight.system.actions);
    await step("nextRound");
    await take(tokens.h1);
    expect(fight.system.actions).toEqual([]);
    await expectRefusal(again(), USED);
  });

  it("is written with the uses of a limited card and of the cards it sets off", async () => {
    slash.system.useLimit = { times: 3, per: "fight" };
    addItem(tokens.a1.actor, "Thorns", "reaction", { fires: "struck", useLimit: { times: 1, per: "round" } });
    await again();
    expect([fight.system.uses.length, fight.system.actions.length, written.length]).toEqual([2, 1, 1]);
  });
});

describe("with several turns or actions", () => {
  const surge = () => use(addItem(hero, "Surge", "extra", { slots: { after: [t.changeTurns("self", "more")] } }));

  it("each turn of a unit has one, and cancelling the second frees that one only", async () => {
    hero.system.turns = 2;
    await again();
    await expectRefusal(again(), USED);
    await step("endTurn");
    await take(tokens.a1);
    await step("endTurn");
    await take(tokens.h1);
    await again();
    await expectRefusal(again(), USED);
    expect(fight.system.actions.map((one) => one.turn)).toEqual([hero.uuid, `${hero.uuid}#2`]);
    await step("cancelTurn");
    expect(fight.system.actions.map((one) => one.turn)).toEqual([hero.uuid]);
    await take(tokens.h1);
    await again();
    await expectRefusal(again(), USED);
  });

  it("one more action is one more, for a boost too, and is gone when the turn is cancelled", async () => {
    await again();
    await expectRefusal(use(power), "Boost.TooLate", { name: "Power Strike" });
    await surge();
    await use(power);
    await play(slash, { targets: [tokens.a1] });
    await expectRefusal(again(), USED);
    await step("cancelTurn");
    await take(tokens.h1);
    await again();
    await expectRefusal(again(), USED);
  });

  it("one more action is for the turn it was given in, not for the next of the unit", async () => {
    hero.system.turns = 2;
    await surge();
    await step("endTurn");
    await take(tokens.a1);
    await step("endTurn");
    await take(tokens.h1);
    await again();
    await expectRefusal(again(), USED);
  });
});

describe("a boost after the action of the turn", () => {
  const arm = (...types) => {
    power.system.actionTypes = new Set(types);
    return use(power);
  };

  it("is refused when nothing it is for can still be used, with the reason", async () => {
    await again();
    for (const types of [["strike"], ["maneuver", "power", "achievement"]])
      await expectRefusal(arm(...types), "Boost.TooLate", { name: "Power Strike" });
    expect(fight.system.boosts).toEqual([]);
    await step("cancelTurn");
    await take(tokens.h1);
    await arm("strike");
  });

  it.each([[["strike", "extra"]], [["reaction"]], [[]]])("is armed when it is for %j", async (types) => {
    await again();
    await arm(...types);
    expect(fight.system.boosts).toHaveLength(1);
    await expectRefusal(again(), USED);
  });
});
