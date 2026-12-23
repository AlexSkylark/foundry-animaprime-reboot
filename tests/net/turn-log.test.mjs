import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as t from "../scripting/helpers.mjs";
import {
  GM,
  OTHER,
  addActor,
  addItem,
  addToken,
  ask,
  cardOf,
  documents,
  expectRefusal,
  faces,
  fight,
  hero,
  loadGM,
  mate,
  play,
  setUp,
  slash,
  step,
  take,
  tokens,
  use,
  written,
} from "./play-world.mjs";

// Q55: a cancelled turn is no way to better dice.

beforeEach(setUp);
afterEach(() => vi.restoreAllMocks());

const messages = () => [...documents.values()].filter(({ documentName }) => documentName === "ChatMessage");
/** Of cards, not of the start of a turn. */
const dice = () => Object.values(fight.system.dice).filter(({ item }) => item !== "turnStart");
const commit = (answer, rerolls = 0) => ask("commitCard", { message: answer.message, rerolls }, { as: GM });
const reroll = (answer, rerolls = 0) => ask("rerollCard", { message: answer.message, rerolls }, { as: GM });
const facesOf = (answer) => {
  const { targets, target, faces: own } = cardOf(answer).system;
  return own ?? targets?.map((one) => one.faces) ?? target.faces;
};
/** Cancels the hero's turn and takes it again. */
async function again() {
  await step("cancelTurn");
  await take(tokens.h1);
}
/** Its cards wait. In a turn of its own, for with the turn it would go back to what it was before. */
async function waits() {
  hero.type = "vehicle";
  hero.system.reroll = 3;
  await step("nextRound");
  await take(tokens.h1);
}

describe("the dice of a cancelled turn", () => {
  const roll = (...values) => faces.splice(0, faces.length, ...values);

  it("come again for the same card, first those that are known, whatever is aimed at", async () => {
    roll(1, 2, 3, 4);
    expect(facesOf(await use(slash, { targets: [tokens.a1, tokens.a2] }))).toEqual([
      [1, 2],
      [3, 4],
    ]);
    await again();
    roll(6, 6, 6);
    const choice = [{ unit: tokens.m1.uuid, strikeDice: 2 }];
    const more = await ask("useAction", { unit: tokens.h1.uuid, item: slash.uuid, targets: choice });
    expect(facesOf(more)).toEqual([[1, 2, 6, 6]]);
    await again();
    hero.system.edgeDice = 0;
    roll();
    expect(facesOf(await use(slash, { targets: [tokens.a2, tokens.a1] }))).toEqual([
      [1, 2],
      [3, 4],
    ]);
    await again();
    const all = [{ unit: tokens.a1.uuid, strikeDice: 3 }];
    roll(4);
    expect(facesOf(await ask("useAction", { unit: tokens.h1.uuid, item: slash.uuid, targets: all }))).toEqual([
      [1, 2, 6, 6, 4],
    ]);
  });

  it("come again after a reload, for a maneuver in another style and for an achievement", async () => {
    const maneuver = addItem(hero, "Move", "maneuver");
    const goal = addActor("goal", "goal", {
      system: { progressDice: 0, difficulty: 9, completed: false, completions: 0 },
    });
    const token = addToken("g1", goal);
    const win = addItem(hero, "Win", "achievement");
    roll(1, 2, 3, 4, 4);
    const first = [await use(maneuver, { style: "regular" }), await use(win, { targets: [token] })].map(facesOf);
    await again();
    await loadGM();
    roll(6, 6, 6, 6, 6, 6);
    const second = [await use(maneuver, { style: "reckless" }), await use(win, { targets: [token] })].map(facesOf);
    expect(second).toEqual([[...first[0], 6, 6], first[1]]);
  });

  it("come again for each use of a card in its order", async () => {
    roll(1, 1);
    await use(slash, { targets: [tokens.a1] });
    roll(2, 2);
    await use(slash, { targets: [tokens.a1] });
    await again();
    roll(6, 6, 6);
    const three = [];
    for (let i = 0; i < 3; i += 1) three.push(facesOf(await use(slash, { targets: [tokens.a1] }))[0]);
    expect(three).toEqual([
      [1, 1],
      [2, 2],
      [6, 6],
    ]);
  });

  it("are not those of another card or another unit", async () => {
    roll(1, 1);
    await use(slash, { targets: [tokens.a1] });
    await again();
    roll(6, 6);
    expect(facesOf(await use(addItem(hero, "Stab", "strike"), { targets: [tokens.a1] }))).toEqual([[6, 6]]);
  });

  it("of rerolls come again, each its own", async () => {
    await waits();
    roll(1, 1, 2, 2, 3, 3);
    const one = await use(slash, { targets: [tokens.a1] });
    await reroll(one);
    await reroll(one, 1);
    expect(facesOf(one)).toEqual([[3, 3]]);
    await again();
    expect(hero.system.reroll).toBe(3);
    roll(6, 6, 6, 6, 6, 6);
    const two = await use(slash, { targets: [tokens.a1] });
    const seen = [facesOf(two)];
    await reroll(two);
    seen.push(facesOf(two));
    await reroll(two, 1);
    seen.push(facesOf(two));
    await reroll(two, 2);
    seen.push(facesOf(two));
    expect(seen).toEqual([[[1, 1]], [[2, 2]], [[3, 3]], [[6, 6]]]);
  });

  it("of the second reroll stay those of the second, also when fewer dice are rolled", async () => {
    await waits();
    const strike = (strikeDice) =>
      ask("useAction", { unit: tokens.h1.uuid, item: slash.uuid, targets: [{ unit: tokens.a1.uuid, strikeDice }] });
    const play = async (strikeDice) => {
      const answer = await strike(strikeDice);
      const seen = [facesOf(answer)];
      for (const rerolls of [0, 1]) {
        await reroll(answer, rerolls);
        seen.push(facesOf(answer));
      }
      return seen;
    };
    roll(1, 1, 1, 2, 2, 3, 3, 4, 4);
    const [all, first, second] = (await play(1)).map(([one]) => one);
    await again();
    roll();
    expect(await play(0)).toEqual([all, first, second].map((one) => [one.slice(0, 2)]));
  });

  it("of a script that broke after its die come again: the card counts all the same", async () => {
    const tooMuch = t.repeat(t.math(t.stat("self", "strike"), "multiply", t.n(99)), t.pool("self", "add", 1, "edge"));
    const slots = { after: [t.rollDice(1, 6), t.when(t.compare(t.total, "equal", t.n(1)), [tooMuch])] };
    const gamble = addItem(hero, "Gamble", "power", { cost: 1, slots });
    const run = async () => cardOf(await use(gamble)).system.scriptDice;
    roll(1);
    expect(await run()).toEqual([expect.objectContaining({ faces: [1] })]);
    expect(hero.system.chargeDice).toBe(5);
    await again();
    expect(hero.system.chargeDice).toBe(6);
    roll(5);
    expect(await run()).toEqual([expect.objectContaining({ faces: [1] })]);
  });

  it("come again whatever is chosen the second time: the card asks anew, and nothing is noted until it is answered", async () => {
    await waits();
    const blocks = [
      t.choose({ Guard: [t.pool("self", "add", 1, "guard")], Edge: [t.pool("self", "add", 1, "edge")] }),
      t.rollDice(2, 6),
    ];
    slash.system.script = t.script({ after: blocks });
    const run = async (choice) => {
      const { message } = await use(slash, { targets: [tokens.a1] });
      const { states, dice: known } = structuredClone(fight.system);
      const { length } = written;
      const question = await ask("commitCard", { message, rerolls: 0, answers: [] });
      expect(question.ask).toMatchObject({ options: ["Guard", "Edge"] });
      expect([fight.system.states, fight.system.dice, written.length]).toEqual([states, known, length]);
      const answers = [{ id: question.ask.id, chosen: [choice] }];
      expect(await ask("commitCard", { message, rerolls: 0, answers })).toMatchObject({ state: "committed" });
      return [facesOf({ message }), cardOf({ message }).system.scriptDice];
    };
    roll(2, 3, 4, 5);
    const first = await run(0);
    expect(first).toEqual([[[2, 3]], [expect.objectContaining({ faces: [4, 5] })]]);
    expect(hero.system).toMatchObject({ guardDice: 1, edgeDice: 0 });
    await again();
    roll(6, 6, 6, 6);
    expect(await run(1)).toEqual(first);
    expect(hero.system).toMatchObject({ guardDice: 0, edgeDice: 1 });
  });

  it("of cards that fire at the commit of one that waited come again", async () => {
    await waits();
    const slots = { after: [t.rollDice(2, 6), t.pool("self", "add", t.total, "guard")] };
    addItem(tokens.a1.actor, "Guard up", "reaction", { fires: "struck", slots });
    const run = async () => {
      await commit(await use(slash, { targets: [tokens.a1] }));
      const fired = messages().filter(({ type, system }) => type === "action" && system.state === "committed");
      expect(fired).toHaveLength(1);
      return fired[0].system.scriptDice;
    };
    roll(1, 1, 3, 5);
    const once = await run();
    expect(once).toEqual([expect.objectContaining({ faces: [3, 5] })]);
    await again();
    roll(6, 6, 6, 6);
    expect(await run()).toEqual(once);
  });

  it("of scripts come again, before the roll and after it, each kind of die its own", async () => {
    await waits();
    slash.system.script = t.script({
      before: [t.rollDice(2, 8), t.rollDice(1, 6)],
      after: [t.rollDice(1, 8), t.rollDice(2, 4)],
    });
    const run = async () => {
      const answer = await play(slash, { targets: [tokens.a1] });
      await commit(answer);
      return cardOf(answer).system.scriptDice.map(({ sides, faces: own }) => [sides, own]);
    };
    roll(1, 2, 3, 4, 4, 5, 1, 2);
    const first = await run();
    expect(first).toEqual([
      [8, [1, 2]],
      [6, [3]],
      [8, [5]],
      [4, [1, 2]],
    ]);
    await again();
    await loadGM();
    roll(...Array(20).fill(6));
    expect(await run()).toEqual(first);
  });

  it("come again for a card that was opened before it rolled anything", async () => {
    slash.system.script = t.script({ before: [t.pool("self", "add", 1, "edge")] });
    roll(1, 2);
    const first = facesOf(await play(slash, { targets: [tokens.a1] }));
    await again();
    roll(6, 6, 6, 6);
    expect([first, facesOf(await play(slash, { targets: [tokens.a1] }))]).toEqual([[[1, 2, 5]], [[1, 2, 5]]]);
  });

  it("of one kind are never those of another, whatever the card rolls the second time", async () => {
    const [eight, six] = [t.rollDice(1, 8), t.rollDice(1, 6)];
    const omen = addItem(hero, "Omen", "power", { slots: { after: [eight, six] } });
    roll(8, 3);
    await use(omen);
    await again();
    omen.system.script = t.script({ after: [six, eight] });
    roll(1, 1);
    expect(cardOf(await use(omen)).system.scriptDice.map((one) => one.faces)).toEqual([[3], [8]]);
  });

  it("wait until the round is over, also when the turn ends without the card", async () => {
    const parry = addItem(mate, "Parry", "reaction", { slots: { after: [t.rollDice(1, 6)] } });
    const react = async () => cardOf(await use(parry, { unit: tokens.m1, as: OTHER })).system.scriptDice[0].faces;
    roll(1, 1, 2);
    await use(slash, { targets: [tokens.a1] });
    expect(await react()).toEqual([2]);
    await again();
    await step("endTurn");
    expect(dice().map(({ unit, card }) => [unit, card])).toEqual([
      [hero.uuid, ""],
      [mate.uuid, ""],
    ]);
    await take(tokens.a1);
    roll(6);
    expect(await react()).toEqual([2]);
    await step("endTurn");
    await take(tokens.m1);
    roll(3);
    expect(await react()).toEqual([3]);
    await step("cancelTurn");
    expect(dice()).toHaveLength(3);
    await step("nextRound");
    expect([fight.system.states, fight.system.dice]).toEqual([{}, {}]);
  });

  it("were all on a card: nothing is rolled ahead", async () => {
    roll(1, 2, 3);
    const answer = await use(slash, { targets: [tokens.a1] });
    const known = JSON.parse(dice()[0].rolls);
    expect(Object.values(known).map((one) => one.faces)).toEqual(facesOf(answer));
  });
});

it("refuses every card, with nothing spent, when it cannot be loaded", async () => {
  await loadGM();
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.doMock("../../src/net/turn-log.mjs", () => {
    throw new Error("Failed to fetch");
  });
  vi.resetModules();
  await expectRefusal(use(slash, { targets: [tokens.a1] }), "Query.NotLoaded");
  vi.doUnmock("../../src/net/turn-log.mjs");
  await loadGM();
  await use(slash, { targets: [tokens.a1] });
  expect(dice()).toHaveLength(1);
});
