import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { withoutUse } from "../../src/rules/use-limits.mjs";
import * as t from "../scripting/helpers.mjs";
import {
  GM,
  OTHER,
  PLAYER,
  addEffect,
  addFight,
  addItem,
  asDocument,
  ask,
  cardOf,
  documents,
  expectRefusal,
  faces,
  fight,
  hero,
  loadGM,
  mate,
  newId,
  play,
  power,
  scene,
  setUp,
  slash,
  step,
  take,
  tokens,
  use,
  warnings,
  written,
} from "./play-world.mjs";

// The life of a boost, from the click that arms it to whatever ends it.

beforeEach(setUp);
afterEach(() => vi.restoreAllMocks());

const messages = () => [...documents.values()].filter(({ documentName }) => documentName === "ChatMessage");
/** What a page knows a boost by. */
const armedId = (of = fight) => of.system.boosts[0]?.id;
const retract = (boost, options) => ask("retractBoost", { boost }, options);
const poolOf = (answer, i = 0) => cardOf(answer).system.targets[i].pool;

describe("arming a boost", () => {
  it("pays it, posts its card and writes it down with the fight, in one go", async () => {
    const answer = await use(power);
    expect(answer).toMatchObject({ state: "pending", notices: [] });
    expect(written).toHaveLength(1);
    expect(hero.system.chargeDice).toBe(4);
    const { id, system, type } = cardOf(answer);
    expect([type, system.actionType, system.state, system.charge]).toEqual(["action", "boost", "pending", 2]);
    expect(fight.system.boosts).toEqual([{ id, unit: hero.uuid, item: power.uuid, charge: 2, round: 1 }]);
  });

  it("does nothing of its script yet", async () => {
    power.system.script = t.script({
      before: [t.pool("self", "add", 3, "strike")],
      after: [t.pool("self", "add", 3, "guard"), { type: "note", text: "Later" }],
    });
    const { system } = cardOf(await use(power));
    expect([hero.system.strikeDice, hero.system.guardDice, system.notes]).toEqual([5, 0, undefined]);
  });

  it("is refused by its requirements, which are not asked again for the action", async () => {
    const least = t.need(t.compare(t.stat("self", "charge"), "atLeast", t.n(5)));
    power.system.script.requirements = [least];
    await use(power);
    expect(hero.system.chargeDice).toBe(4);
    expect((await play(slash, { targets: [tokens.a1] })).state).toBe("committed");
    await expect(use(power)).rejects.toMatchObject({ code: "refused" });
    expect(fight.system.boosts).toEqual([]);
  });

  it("happens once, also when the GM's page forgot the request", async () => {
    const id = newId();
    const answer = await use(power, { id });
    await loadGM();
    expect(await use(power, { id })).toEqual(answer);
    expect(written).toHaveLength(1);
    expect(fight.system.boosts).toHaveLength(1);
  });

  it("costs one more while hexed, and that comes back too", async () => {
    addEffect(hero, "hexed");
    await use(power);
    expect(hero.system.chargeDice).toBe(3);
    await retract(armedId());
    expect(hero.system.chargeDice).toBe(6);
  });

  it("is only for the turn of its unit", async () => {
    const own = addItem(mate, "Own", "boost");
    await expectRefusal(use(own, { unit: tokens.m1, as: OTHER }), "Turn.SomebodyElse");
  });

  it("is refused when what looks after boosts cannot be loaded, with nothing spent", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.doMock("../../src/net/scripted-action.mjs", () => {
      throw new Error("Failed to fetch");
    });
    await loadGM();
    await expectRefusal(use(addItem(hero, "Plain", "boost")), "Query.NotLoaded");
    vi.doUnmock("../../src/net/scripted-action.mjs");
    await loadGM();
    await use(power);
    expect(fight.system.boosts).toHaveLength(1);
  });

  it("is not forgotten when the card becomes one while the request is read", async () => {
    await loadGM();
    const card = addItem(hero, "Changing", "power");
    let reads = 0;
    Object.defineProperty(card.system, "hasScripts", { get: () => (reads += 1) > 1 });
    await expectRefusal(use(card), "Query.NotLoaded");
  });
});

describe("while a boost is armed", () => {
  beforeEach(() => use(power));

  it("only what it is for can be used, and the refusal names it", async () => {
    for (const type of ["maneuver", "achievement", "power", "extra"]) {
      const item = addItem(hero, type, type);
      await expectRefusal(use(item), "Boost.NotFor", { name: "Power Strike" });
      await expectRefusal(use(item, { open: true }), "Boost.NotFor", { name: "Power Strike" });
    }
    expect(fight.system.boosts).toHaveLength(1);
  });

  // Q62.
  it("a reaction it is not for can be used, and leaves it armed and out of the reaction", async () => {
    const dodge = addItem(hero, "Dodge", "reaction", { slots: { after: [t.pool("self", "add", 1, "strike")] } });
    const armed = fight.system.boosts;
    const [{ id }] = armed;
    for (const open of [undefined, true]) await use(dodge, { open });
    const { system } = cardOf(await use(dodge));
    expect(system.boost ?? null).toBeNull();
    expect(system.state).toBe("committed");
    expect(fight.system.boosts).toEqual(armed);
    expect(documents.get(`ChatMessage.${id}`).system.state).toBe("pending");
    // The action it is for has it still.
    faces.push(1, 1, 1, 1);
    expect(cardOf(await play(slash, { targets: [tokens.a1] })).system.boost.name).toBe("Power Strike");
    expect(fight.system.boosts).toEqual([]);
  });

  it("anything can be used when it names no type, but never a second boost", async () => {
    power.system.actionTypes = new Set();
    const second = addItem(hero, "Second", "boost");
    await expectRefusal(use(second), "Boost.OnlyOne", { name: "Power Strike" });
    // Not even one that a boost says it is for: the first would be lost.
    power.system.actionTypes = new Set(["boost"]);
    await expectRefusal(use(second), "Boost.OnlyOne", { name: "Power Strike" });
    power.system.actionTypes = new Set();
    await use(addItem(hero, "Rest", "extra"));
    expect(fight.system.boosts).toEqual([]);
  });

  it("a reaction of its own unit is an action like any other", async () => {
    power.system.actionTypes = new Set(["reaction"]);
    const dodge = addItem(hero, "Dodge", "reaction");
    await step("endTurn");
    await take(tokens.a1);
    const { system } = cardOf(await use(dodge));
    expect(system.boost.name).toBe("Power Strike");
    expect(fight.system.boosts).toEqual([]);
  });

  it("nothing can be used once its card is deleted, until it is taken back", async () => {
    hero.items.splice(hero.items.indexOf(power), 1);
    documents.delete(power.uuid);
    await expectRefusal(use(slash, { targets: [tokens.a1] }), "Boost.CardGone");
    // Nobody knows any more whether it was for reactions.
    await expectRefusal(use(addItem(hero, "Dodge", "reaction")), "Boost.CardGone");
    await retract(armedId());
    expect(hero.system.chargeDice).toBe(6);
    expect((await use(slash, { targets: [tokens.a1] })).state).toBe("committed");
  });

  it("a skill check is no action", async () => {
    await ask("rollLuck", { unit: tokens.h1.uuid });
    expect(fight.system.boosts).toHaveLength(1);
  });

  it("outlives the turn and the round, a reload and a change of GM", async () => {
    await step("endTurn");
    await step("nextRound");
    await loadGM();
    await take(tokens.h2);
    expect(poolOf(await play(slash, { targets: [tokens.a1] })).bonus).toBe(2);
  });
});

describe("the next action", () => {
  it("Power Strike adds 2 bonus dice against every target of one strike, and is spent with it", async () => {
    const armed = cardOf(await use(power));
    const opened = await use(slash, { open: true, targets: [tokens.a1, tokens.a2] });
    expect(opened.state).toBe("choosing");
    // Spent as the card is opened: a second strike cannot have it too.
    expect([fight.system.boosts, armed.system.state]).toEqual([[], "committed"]);
    const chosen = { message: opened.message, targets: [{ strikeDice: 1 }, { bonusDice: 1 }] };
    const answer = await ask("useAction", chosen);
    expect([poolOf(answer), poolOf(answer, 1)]).toEqual([
      { ability: 2, strike: 1, bonus: 2 },
      { ability: 2, bonus: 3 },
    ]);
    expect(cardOf(answer).system.boost).toEqual({ item: power.uuid, name: "Power Strike" });
    expect(hero.system.chargeDice).toBe(4);
    expect(written).toHaveLength(3);
    // The one after it is without.
    expect(poolOf(await use(slash, { targets: [tokens.a1] }))).not.toHaveProperty("bonus");
  });

  it("cannot be rolled past the boost by a request that does not open the card", async () => {
    await use(power);
    await expectRefusal(use(slash, { targets: [tokens.a1] }), "Refusal.CardChanged");
    expect(fight.system.boosts).toHaveLength(1);
  });

  it("adds the boost's part to its own, the boost's first (Q31)", async () => {
    power.system.script = t.script({
      before: [t.changeRoll("dice", 2), t.changeRoll("abilityFactor", 3), t.pool("self", "set", 4, "guard")],
      after: [t.pool("self", "add", 1, "guard"), { type: "note", text: "Boost" }],
    });
    slash.system.script = t.script({
      before: [t.changeRoll("dice", t.stat("self", "guard")), t.changeRoll("abilityFactor", 2)],
      after: [t.pool("self", "set", t.math(t.stat("self", "guard"), "multiply", t.n(2)), "guard")],
    });
    await use(power);
    const answer = await play(slash, { targets: [tokens.a1] });
    expect(poolOf(answer)).toEqual({ ability: 6, bonus: 6 });
    expect(hero.system.guardDice).toBe(10);
    expect(cardOf(answer).system.notes).toEqual([{ text: "Boost", target: null }]);
  });

  it("is played without a script of the boost, which is on its card and spent", async () => {
    power.system.script = t.script();
    await use(power);
    const answer = await use(slash, { targets: [tokens.a1] });
    expect(cardOf(answer).system).toMatchObject({ boost: { name: "Power Strike" }, state: "committed" });
    expect(fight.system.boosts).toEqual([]);
  });

  it("is not told of a deleted boost that had nothing more to do", async () => {
    hero.type = "vehicle";
    hero.system.reroll = 1;
    slash.system.script = t.script({ after: [t.pool("self", "add", 1, "edge")] });
    await use(power);
    const { uuid, system } = cardOf(await play(slash, { targets: [tokens.a1] }));
    expect(system).toMatchObject({ state: "pending", boost: { name: "Power Strike" } });
    hero.items.splice(hero.items.indexOf(power), 1);
    expect((await ask("commitCard", { message: uuid, rerolls: 0 })).notices).toEqual([]);
  });

  it("does not spend the boost when it is refused", async () => {
    await use(power);
    slash.system.cost = 9;
    await expectRefusal(use(slash, { open: true, targets: [tokens.a1] }), "Refusal.Charge", { cost: 9, held: 4 });
    slash.system.cost = 0;
    slash.system.script.requirements = [t.need(t.never)];
    await expect(use(slash, { open: true, targets: [tokens.a1] })).rejects.toMatchObject({ code: "refused" });
    expect(fight.system.boosts).toHaveLength(1);
  });

  it("gives a maneuver the dice once, whatever it is aimed at", async () => {
    power.system.actionTypes = new Set(["maneuver"]);
    power.system.script = t.script({ before: [t.changeRoll("dice", 2)] });
    await use(power);
    const { system } = cardOf(await play(addItem(hero, "Move", "maneuver")));
    expect(system.pool).toEqual({ base: 3, bonus: 2 });
  });

  // What a boost does on a card without a roll is for the owner to confirm: see the Result of WP-019.
  it("without a roll does all of the boost at once, but for the dice", async () => {
    power.system.actionTypes = new Set(["power"]);
    power.system.script = t.script({
      before: [t.changeRoll("dice", 2), t.pool("self", "add", 1, "edge"), { type: "note", text: "Before" }],
      after: [t.pool("self", "add", t.stat("self", "edge"), "guard"), { type: "note", text: "After" }],
    });
    await use(power);
    const focus = addItem(hero, "Focus", "power", { slots: { after: [t.pool("self", "add", 1, "guard")] } });
    expect(await use(focus, { open: true })).toMatchObject({ message: null });
    const { system } = cardOf(await use(focus));
    expect([hero.system.edgeDice, hero.system.guardDice]).toEqual([1, 2]);
    expect(system.notes.map(({ text }) => text)).toEqual(["Before", "After"]);
    expect([system.state, fight.system.boosts]).toEqual(["committed", []]);
  });

  it("without a roll is refused as a whole when the boost says no", async () => {
    power.system.actionTypes = new Set(["power"]);
    power.system.script = t.script({ before: [t.pool("target", "add", 1, "threat")] });
    await use(power);
    const focus = addItem(hero, "Focus", "power", { cost: 1 });
    await expectRefusal(use(focus), "Script.Result.noTarget");
    expect([hero.system.chargeDice, fight.system.boosts.length]).toEqual([4, 1]);
    await use(focus, { targets: [tokens.a1] });
    expect(tokens.a1.actor.system.threatDice).toBe(1);
  });

  describe("that waits for a reroll", () => {
    let waiting;
    const commit = () => ask("commitCard", { message: waiting.uuid, rerolls: waiting.system.rerolls });
    beforeEach(async () => {
      hero.system.reroll = 2;
      power.system.script = t.script({
        before: [t.changeRoll("dice", 2)],
        after: [t.pool("self", "add", { type: "roll", result: "successes" }, "guard")],
      });
      await use(power);
      waiting = cardOf(await play(slash, { targets: [tokens.a1] }));
    });

    it("does the boost's part after the roll once, with the last faces, also after a reload", async () => {
      expect(waiting.system).toMatchObject({ state: "pending", boost: { scripted: true } });
      faces.push(1, 1, 5, 5);
      await loadGM();
      await ask("rerollCard", { message: waiting.uuid, rerolls: 0 });
      expect(hero.system.guardDice).toBe(0);
      await commit();
      await commit();
      expect(hero.system.guardDice).toBe(2);
    });

    it("leaves room for a new boost, which has nothing to do with it", async () => {
      await use(power);
      const [{ id }] = fight.system.boosts;
      await commit();
      expect(armedId()).toBe(id);
      expect(hero.system.guardDice).toBe(4);
    });

    it("goes on without the boost whose card was deleted, and tells who", async () => {
      slash.system.script = t.script({ after: [t.pool("self", "add", 1, "edge")] });
      hero.items.splice(hero.items.indexOf(power), 1);
      const { notices } = await commit();
      expect([hero.system.guardDice, hero.system.edgeDice]).toEqual([0, 1]);
      const left = { key: "ANIMAPRIME.Action.ScriptLeftOut", data: { name: "Power Strike" } };
      expect(notices).toEqual([left]);
      expect(warnings.at(-1)).toContain("Power Strike");
    });

    it("is taken back with the boost, when both were used in the cancelled turn", async () => {
      await step("cancelTurn");
      expect([hero.system.chargeDice, hero.system.guardDice, waiting.system.state]).toEqual([6, 0, "cancelled"]);
      await expectRefusal(commit(), "Refusal.NotPending");
    });
  });
});

describe("whose boost it is", () => {
  it("two units have one each, and use their own", async () => {
    await use(power);
    await step("endTurn");
    await take(tokens.a1);
    const claws = addItem(tokens.a1.actor, "Claws", "strike");
    const rage = addItem(tokens.a1.actor, "Rage", "boost", { slots: { before: [t.changeRoll("dice", 5)] } });
    await use(rage, { unit: tokens.a1, as: GM });
    expect(fight.system.boosts.map(({ unit }) => unit)).toEqual([hero.uuid, tokens.a1.actor.uuid]);
    const answer = await play(claws, { unit: tokens.a1, targets: [tokens.m1], as: GM });
    expect(poolOf(answer).bonus).toBe(5);
    expect(fight.system.boosts.map(({ unit }) => unit)).toEqual([hero.uuid]);
  });

  it("two tokens of a linked actor share it, two copies do not (F3 of WP-025)", async () => {
    await use(power);
    expect(poolOf(await play(slash, { unit: tokens.h2, targets: [tokens.a1] })).bonus).toBe(2);
    await step("endTurn");
    await take(tokens.a1);
    await use(addItem(tokens.a1.actor, "Rage", "boost"), { unit: tokens.a1, as: GM });
    await step("endTurn");
    await take(tokens.m1);
    await step("endTurn");
    await take(tokens.a2);
    const claws = addItem(tokens.a2.actor, "Claws", "strike");
    const answer = await use(claws, { unit: tokens.a2, targets: [tokens.m1], as: GM });
    expect(cardOf(answer).system.boost).toBeNull();
    expect(fight.system.boosts).toHaveLength(1);
  });

  it("a reaction of somebody else in between leaves it", async () => {
    await use(power);
    const parry = addItem(mate, "Parry", "reaction");
    written.length = 0;
    expect(cardOf(await use(parry, { unit: tokens.m1, as: OTHER })).system.boost).toBeNull();
    // And its fight is not written to, for all to draw again.
    expect(JSON.stringify(written)).not.toContain('"system.boosts"');
    expect(fight.system.boosts).toHaveLength(1);
    expect(poolOf(await play(slash, { targets: [tokens.a1] })).bonus).toBe(2);
  });
});

describe("taking a boost back", () => {
  let id;
  beforeEach(async () => {
    id = cardOf(await use(power)).id;
    written.length = 0;
  });
  const isBack = () => {
    expect(hero.system.chargeDice).toBe(6);
    expect(fight.system.boosts).toEqual([]);
    expect(documents.get(`ChatMessage.${id}`).system.state).toBe("cancelled");
  };

  it("gives its charge back, once, however often it is asked for", async () => {
    const request = newId();
    await retract(id, { id: request });
    expect(written).toHaveLength(1);
    isBack();
    await retract(id, { id: request });
    await loadGM();
    await retract(id, { id: request });
    await retract(id);
    await Promise.all([retract(id), retract(id, { as: GM })]);
    expect(written).toHaveLength(1);
    isBack();
  });

  it("is for its owner and the GM", async () => {
    await expectRefusal(retract(id, { as: OTHER }), "Query.NotOwner");
    await retract(id, { as: GM });
    isBack();
  });

  it("works for its owner when it is somebody else's turn", async () => {
    await step("endTurn");
    await take(tokens.a1);
    await retract(id);
    isBack();
  });

  it("happens with the turn that is cancelled, and not again by hand", async () => {
    await step("cancelTurn", fight, PLAYER);
    expect(written).toHaveLength(1);
    isBack();
    await retract(id);
    expect(hero.system.chargeDice).toBe(6);
  });

  it("cancelling the turn after it gives nothing more", async () => {
    await retract(id);
    await step("cancelTurn");
    expect(hero.system.chargeDice).toBe(6);
  });

  it("leaves the boosts of others, and their card", async () => {
    await step("endTurn");
    await take(tokens.a1);
    const other = cardOf(await use(addItem(tokens.a1.actor, "Rage", "boost"), { unit: tokens.a1, as: GM }));
    written.length = 0;
    await retract(id);
    expect(fight.system.boosts.map((boost) => boost.id)).toEqual([other.id]);
    expect(other.system.state).toBe("pending");
    // Nor is anything written that stays as it is.
    expect(JSON.stringify(written)).not.toContain("system.uses");
  });

  it("gives the use of the round back in which it was armed", async () => {
    await retract(id);
    power.system.useLimit = { times: 2, per: "fight" };
    await use(power);
    await step("nextRound");
    await take(tokens.h1);
    await play(slash, { targets: [tokens.a1] });
    await use(power);
    expect(fight.system.boosts).toMatchObject([{ round: 2 }]);
    expect(fight.system.uses.map(({ round }) => round)).toEqual([1, 2]);
    await step("nextRound");
    await retract(armedId());
    expect(fight.system.uses.map(({ round }) => round)).toEqual([1]);
  });

  it("does not happen to the boosts of others when a turn is cancelled", async () => {
    await step("endTurn");
    await take(tokens.a1);
    await step("cancelTurn");
    expect(armedId()).toBe(id);
    expect(hero.system.chargeDice).toBe(4);
  });

  // For the owner to confirm: see the Result of WP-019.
  it("does not happen when a side is choosing and the turn before resumes", async () => {
    await step("endTurn");
    await step("cancelTurn");
    expect(fight.actingUnit.id).toBe(hero.uuid);
    expect(armedId()).toBe(id);
  });

  it("does not happen with a turn that only found it armed", async () => {
    await step("nextRound");
    await take(tokens.h1);
    await step("cancelTurn");
    expect([hero.system.chargeDice, armedId()]).toEqual([4, id]);
    expect(documents.get(`ChatMessage.${id}`).system.state).toBe("pending");
  });

  it("gives its limited use back, in every fight, but no other", async () => {
    await retract(id);
    power.system.useLimit = { times: 2, per: "fight" };
    const second = addFight("g", [tokens.h1, tokens.a1]);
    await ask("startFight", { combat: second.uuid, step: "" }, { as: GM });
    hero.system.chargeDice = 6;
    await take(tokens.h1, second);
    for (let i = 0; i < 3; i += 1) {
      await use(power);
      if (i !== 1) await play(slash, { targets: [tokens.a1] });
      else await retract(armedId());
    }
    const one = { item: power.uuid, round: 1, turn: hero.uuid };
    for (const { system } of [fight, second]) expect([system.boosts, system.uses]).toEqual([[], [one, one]]);
    expect(hero.system.chargeDice).toBe(2);
    await expect(use(power)).rejects.toMatchObject({ code: "refused" });

    await step("cancelTurn", second);
    expect([fight.system.uses, second.system.uses]).toEqual([[], []]);
  });

  it("is refused once it was used, and to who names what is no boost", async () => {
    const strike = cardOf(await play(slash, { targets: [tokens.a1] }));
    const before = written.length;
    for (const wrong of [id, strike.id, "x", null, 5, {}, undefined, "constructor"])
      await expectRefusal(retract(wrong), "Boost.NotArmed");
    await expectRefusal(ask("retractBoost", null), "Boost.NotArmed");
    expect(written).toHaveLength(before);
    expect(hero.system.chargeDice).toBe(4);
  });

  it("does not cancel a roll that waits", async () => {
    hero.type = "vehicle";
    hero.system.reroll = 1;
    const strike = cardOf(await play(slash, { targets: [tokens.a1] }));
    expect(strike.system.state).toBe("pending");
    await expectRefusal(retract(strike.id), "Boost.NotArmed");
    expect(strike.system.state).toBe("pending");
  });

  it("works without its card in the chat", async () => {
    documents.delete(`ChatMessage.${id}`);
    await retract(id);
    expect([hero.system.chargeDice, fight.system.boosts]).toEqual([6, []]);
    await expectRefusal(retract(id), "Boost.NotArmed");
  });

  it("only ends the card when the fight was deleted behind the system's back", async () => {
    globalThis.game.combats.contents = [];
    await expectRefusal(retract(id, { as: OTHER }), "Query.NotOwner");
    expect(await retract(id)).toEqual({ notices: [{ key: "ANIMAPRIME.Boost.NotArmed" }] });
    expect(documents.get(`ChatMessage.${id}`).system.state).toBe("cancelled");
    expect(hero.system.chargeDice).toBe(4);
  });
});

describe("a player's hand-made request", () => {
  it("does not arm for others, twice for one price, or for nothing", async () => {
    await expectRefusal(use(power, { as: OTHER }), "Query.NotOwner");
    await expectRefusal(use(power, { unit: tokens.m1, as: OTHER }), "Refusal.NotItsCard");
    hero.system.chargeDice = 1;
    await expectRefusal(use(power), "Refusal.Charge", { cost: 2, held: 1 });
    expect(fight.system.boosts).toEqual([]);
  });

  it("does not keep a boost for later, or bring one along", async () => {
    await use(power);
    const answer = await use(slash, { targets: [tokens.a1], open: true, boost: null, armed: null });
    expect(fight.system.boosts).toEqual([]);
    await ask("useAction", { message: answer.message, targets: [{}] });
    const other = await use(slash, { targets: [tokens.a1], boost: { item: power.uuid, name: "Mine" } });
    expect(cardOf(other).system.boost).toBeNull();
  });

  it("gets back what was paid, whatever the card says by then", async () => {
    const { id } = cardOf(await use(power));
    power.system.cost = 50;
    await ask("retractBoost", { boost: id, charge: 50, unit: tokens.a1.uuid });
    expect(hero.system.chargeDice).toBe(6);
  });

  it("cannot commit, reroll or roll the card of a boost", async () => {
    const { uuid } = cardOf(await use(power));
    await expectRefusal(ask("commitCard", { message: uuid, rerolls: 0 }), "Query.NotFound");
    await expectRefusal(ask("rerollCard", { message: uuid, rerolls: 0 }), "Query.NotFound");
    await expectRefusal(ask("useAction", { message: uuid, targets: [] }), "Query.NotFound");
  });

  it("cannot forge a card that gives charge", async () => {
    const system = { actionType: "boost", state: "pending", charge: 9, unit: tokens.h1.uuid };
    const forged = { author: PLAYER, system, owners: ["player"] };
    asDocument("ChatMessage", "ChatMessage.forged", forged);
    await expectRefusal(retract("forged"), "Boost.NotArmed");
    expect(hero.system.chargeDice).toBe(6);
  });
});

describe("what happens to a unit whose boost is armed", () => {
  let card;
  beforeEach(async () => (card = cardOf(await use(power))));
  const disarm = { after: [t.forEach({ type: "disarmBoost", who: "target" })] };

  // Whether the charge comes back is for the owner: see the Result of WP-019.
  it("an enemy takes it away, in the write of its card, and what was paid is lost", async () => {
    await step("endTurn");
    await take(tokens.a1);
    const roar = addItem(tokens.a1.actor, "Roar", "power", { slots: disarm });
    written.length = 0;
    // Aimed at one without a boost too, who loses nothing.
    await use(roar, { unit: tokens.a1, targets: [tokens.h2, tokens.m1], as: GM });
    expect(written).toHaveLength(1);
    expect([fight.system.boosts, card.system.state, hero.system.chargeDice]).toEqual([[], "cancelled", 4]);
    await retract(card.id);
    expect(hero.system.chargeDice).toBe(4);
  });

  it("an enemy takes it away with the commit of a roll", async () => {
    await step("endTurn");
    await take(tokens.a1);
    const bite = addItem(tokens.a1.actor, "Bite", "strike", { slots: disarm });
    tokens.a1.actor.type = "vehicle";
    tokens.a1.actor.system.reroll = 1;
    const answer = await use(bite, { unit: tokens.a1, targets: [tokens.h1], as: GM });
    expect([answer.state, fight.system.boosts.length]).toEqual(["pending", 1]);
    await ask("commitCard", { message: answer.message, rerolls: 0 }, { as: GM });
    expect([fight.system.boosts, card.system.state]).toEqual([[], "cancelled"]);
  });

  it("a script that disarms its own user cannot undo what the boost was used for", async () => {
    slash.system.script = t.script({ after: [{ type: "disarmBoost", who: "self" }] });
    const answer = await play(slash, { targets: [tokens.a1] });
    expect(poolOf(answer).bonus).toBe(2);
    expect(card.system.state).toBe("committed");
  });

  it("nor when it does so in the write that uses it", async () => {
    power.system.actionTypes = new Set();
    await use(addItem(hero, "Vent", "power", { slots: { after: [{ type: "disarmBoost", who: "self" }] } }));
    expect(card.system.state).toBe("committed");
  });

  // A wound takes the momentum that Q37 lists, and an armed boost is not on the list.
  it("a wound does not take it", async () => {
    await step("endTurn");
    await take(tokens.a1);
    const bite = addItem(tokens.a1.actor, "Bite", "strike");
    await use(bite, { unit: tokens.a1, targets: [tokens.h1], as: GM });
    expect([hero.system.health.value, hero.system.strikeDice]).toEqual([1, 0]);
    expect(fight.system.boosts).toHaveLength(1);
  });

  it("who is knocked out cannot use it, but take it back", async () => {
    hero.system.health.value = 3;
    await expectRefusal(use(slash, { open: true, targets: [tokens.a1] }), "Turn.KnockedOut");
    expect(fight.system.boosts).toHaveLength(1);
    await retract(card.id);
    expect(hero.system.chargeDice).toBe(6);
  });

  it("who is taken out by a GM can still take it back", async () => {
    fight.combatants.length = 0;
    await ask("settleFight", { combat: fight.uuid, touched: [hero.uuid] }, { as: GM });
    expect(fight.system.members).not.toContain(hero.uuid);
    await expect(use(slash, { open: true, targets: [tokens.a1] })).rejects.toMatchObject({ code: "refused" });
    await retract(card.id);
    expect(hero.system.chargeDice).toBe(6);
  });

  it("a linked actor keeps it without its token, and a copy takes it along", async () => {
    await step("endTurn");
    await take(tokens.a1);
    const rage = addItem(tokens.a1.actor, "Rage", "boost", { cost: 1 });
    const { id } = cardOf(await use(rage, { unit: tokens.a1, as: GM }));
    for (const { uuid, actor } of [tokens.a1, tokens.h1, tokens.h2]) {
      documents.delete(uuid);
      if (actor.isToken) documents.delete(actor.uuid);
    }
    scene.tokens = scene.tokens.filter((token) => documents.has(token.uuid));
    await retract(card.id);
    expect(hero.system.chargeDice).toBe(6);
    // Nobody is left to ask for it or to pay back.
    await expectRefusal(retract(id), "Turn.OnlyGM");
    await retract(id, { as: GM });
    expect(fight.system.boosts).toEqual([]);
  });

  it("the end of the fight ends it, and its card says so", async () => {
    await step("endFight");
    expect([card.system.state, hero.system.chargeDice]).toEqual(["cancelled", 0]);
    expect(globalThis.game.combats.contents).toEqual([]);
    await retract(card.id);
    expect(hero.system.chargeDice).toBe(0);
  });
});

describe("in two fights at once", () => {
  let second;
  beforeEach(async () => {
    second = addFight("g", [tokens.h1, tokens.a2]);
    await ask("startFight", { combat: second.uuid, step: "" }, { as: GM });
    await take(tokens.h1, second);
  });

  it("it is one boost: used, taken back or cancelled in both", async () => {
    const { id } = cardOf(await use(power));
    expect([armedId(), armedId(second)]).toEqual([id, id]);
    await play(slash, { targets: [tokens.a1] });
    expect([armedId(), armedId(second)]).toEqual([undefined, undefined]);
    await use(power);
    await step("cancelTurn", second);
    expect([armedId(), armedId(second)]).toEqual([undefined, undefined]);
    expect(hero.system.chargeDice).toBe(6);
  });

  it("it goes on in the one that is left", async () => {
    const card = cardOf(await use(power));
    await step("endFight");
    expect([armedId(second), card.system.state, hero.system.chargeDice]).toEqual([card.id, "pending", 4]);
    expect(poolOf(await play(slash, { targets: [tokens.a2] })).bonus).toBe(2);
  });

  it("who joined the other fight later gets the charge back as the first one ends", async () => {
    const card = cardOf(await use(power));
    second.system.boosts = [];
    await step("endFight");
    expect([card.system.state, hero.system.chargeDice]).toEqual(["cancelled", 6]);
  });
});

describe("withoutUse", () => {
  const use1 = { item: "a", round: 1, turn: "u" };
  it("takes the last of its kind, and leaves a list without one as it is", () => {
    const uses = [use1, { ...use1, round: 2 }, { ...use1 }, { ...use1, turn: "v" }, { ...use1, item: "b" }];
    expect(withoutUse(uses, use1)).toEqual([uses[0], uses[1], uses[3], uses[4]]);
    expect(uses).toHaveLength(5);
    expect(withoutUse(uses, { ...use1, round: 9 })).toBe(uses);
  });
});

it("every boost leaves one card, and no more", async () => {
  await use(power);
  await retract(armedId());
  expect(messages()).toHaveLength(1);
});
