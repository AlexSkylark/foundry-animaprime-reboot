import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { actionsAllowed } from "../../src/rules/turn-order.mjs";
import * as t from "../scripting/helpers.mjs";
import {
  GM,
  addFight,
  addItem,
  ask,
  cardOf,
  expectRefusal,
  fight,
  foe,
  hero,
  loadGM,
  mate,
  play,
  power,
  setUp,
  step,
  take,
  tokens,
  use,
  warnings,
  written,
} from "./play-world.mjs";

// Cards that give and take turns, as a whole. The order itself is in tests/rules/turn-order.test.mjs, what a step of the
// fight does with cards that fire and with durations in fight.test.mjs.

beforeEach(setUp);
afterEach(() => vi.restoreAllMocks());

const { changeTurns, forEach, pool, when } = t;
const turn = (of = fight) => of.system.turn;
const idOf = (token) => token.actor.uuid;
const end = () => step("endTurn");
/** Each of these units takes its turn and ends it. */
async function pass(...order) {
  for (const token of order) {
    await take(token);
    await end();
  }
}

describe("a turn that is taken away", () => {
  let senseless;
  beforeEach(() => {
    senseless = addItem(hero, "Knock Senseless", "power", {
      ...{ cost: 1, slots: { after: [changeTurns("target", "lost")] } },
    });
  });

  it("is written with the card, and the turn in progress goes on", async () => {
    const before = fight.system.step;
    const answer = await use(senseless, { targets: [tokens.a1] });
    expect(answer).toMatchObject({ state: "committed", notices: [] });
    expect([written.length, hero.system.chargeDice]).toEqual([1, 5]);
    expect(turn()).toMatchObject({ acting: idOf(tokens.h1), lost: [idOf(tokens.a1)] });
    expect(fight.system.step).toBe(before);
    await end();
    await expectRefusal(take(tokens.a1), "Turn.Blocked.lostTurn");
    await pass(tokens.a2, tokens.m1);
    expect([fight.system.round, turn().lost]).toEqual([2, []]);
    await pass(tokens.h1);
    await take(tokens.a1);
    expect(fight.actingUnit.id).toBe(idOf(tokens.a1));
  });

  it("outlives a reload of the GM's page", async () => {
    await use(senseless, { targets: [tokens.a1] });
    await loadGM();
    await end();
    await expectRefusal(take(tokens.a1), "Turn.Blocked.lostTurn");
  });

  it("of everybody leaves the fight able to go on", async () => {
    senseless.system.script = t.script({ after: [t.forEachUnit("everyone", changeTurns("unit", "lost"))] });
    await use(senseless);
    await end();
    // The three others lost theirs in this round, which ended with that turn. The hero loses the next one.
    expect([fight.system.round, turn().lost]).toEqual([2, [idOf(tokens.h1)]]);
    expect(fight.unitsToGo).toEqual([mate.uuid]);
    await pass(tokens.m1, tokens.a1, tokens.a2);
    expect([fight.system.round, turn().lost]).toEqual([3, []]);
    expect(fight.unitsToGo).toEqual([hero.uuid, mate.uuid]);
  });

  it("counts in every running fight the unit is in, and in no other", async () => {
    const other = addFight("g", [tokens.a1, tokens.m1]);
    const waiting = addFight("w", [tokens.a1]);
    await step("startFight", other);
    written.length = 0;
    await use(senseless, { targets: [tokens.a1] });
    expect([turn().lost, turn(other).lost, turn(waiting).lost]).toEqual([[idOf(tokens.a1)], [idOf(tokens.a1)], []]);
    expect(written).toHaveLength(1);
  });
});

it("no unit has a second turn in a round, whatever its actor says (owner, 2026-12-24)", async () => {
  hero.system.turns = 3;
  await end();
  await pass(tokens.a1);
  await expectRefusal(take(tokens.h1), "Turn.Blocked.alreadyActed");
  await pass(tokens.m1, tokens.a2);
  expect(fight.system.round).toBe(2);
});

describe("a boost still armed as a turn ends (Q62)", () => {
  it("is taken back with the turn, and can be armed again in the next one", async () => {
    power.system.useLimit = { times: 1, per: "fight" };
    const first = await use(power);
    await end();
    expect([fight.system.boosts, fight.system.uses, hero.system.chargeDice]).toEqual([[], [], 6]);
    expect(cardOf(first).system.state).toBe("cancelled");
    await step("nextRound");
    await take(tokens.h1);
    const second = await use(power);
    expect(fight.system.uses).toMatchObject([{ round: 2, turn: hero.uuid }]);
    await end();
    expect([fight.system.boosts, fight.system.uses, hero.system.chargeDice]).toEqual([[], [], 6]);
    expect(cardOf(second).system.state).toBe("cancelled");
  });
});

describe("one more action", () => {
  it("is for the turn in progress, and gone with the round", async () => {
    const surge = addItem(hero, "Surge", "extra", {
      slots: { after: [changeTurns("self", "more"), changeTurns("target", "more")] },
    });
    const answer = await use(surge, { targets: [tokens.m1] });
    expect(answer.state).toBe("committed");
    expect([turn().more, actionsAllowed(turn())]).toEqual([[hero.uuid], 2]);
    // The mate does not have the turn, which the GM is told.
    expect(warnings).toHaveLength(1);
    await step("nextRound");
    await take(tokens.h1);
    expect(actionsAllowed(turn())).toBe(1);
  });
});

describe("cards that fire as a turn starts or a round ends", () => {
  const addPassive = (actor, fires, blocks, more) =>
    addItem(actor, `On ${fires}`, "extra", { ...{ fires, sort: 0, slots: { after: blocks } }, ...more });

  it("take turns and give actions with the step, in one write that says one thing", async () => {
    addPassive(mate, "roundEnd", [t.forEachUnit("enemies", changeTurns("unit", "lost"))]);
    addPassive(hero, "turnStart", [changeTurns("self", "more")]);
    await step("nextRound");
    expect(turn()).toMatchObject({ acting: null, lost: [idOf(tokens.a1), idOf(tokens.a2)] });
    await take(tokens.h1);
    expect(turn()).toMatchObject({ acting: hero.uuid, more: [hero.uuid] });
    expect(written).toHaveLength(2);
  });
});

describe("a card with a roll", () => {
  it("takes turns before the roll at once, and after it with the outcome", async () => {
    const swing = addItem(hero, "Swing", "strike", {
      slots: {
        before: [changeTurns("self", "lost")],
        after: [forEach(when({ type: "roll", result: "hit" }, [changeTurns("target", "lost", t.n(2))]))],
      },
    });
    const answer = await play(swing, { targets: [tokens.a1] });
    expect(turn().lost[0]).toBe(hero.uuid);
    if (answer.state === "pending") await ask("commitCard", { message: answer.message, rerolls: 0, answers: [] });
    expect(cardOf(answer).system.state).toBe("committed");
    expect(turn()).toMatchObject({ lost: [hero.uuid, idOf(tokens.a1), idOf(tokens.a1)] });
  });

  it("whose boost and script both do adds them up", async () => {
    const slots = { after: [changeTurns("target", "lost")] };
    const boost = addItem(hero, "Stun", "boost", { actionTypes: ["strike"], slots });
    const swing = addItem(hero, "Swing", "strike", {
      slots: { after: [...slots.after, pool("self", "add", 1, "guard")] },
    });
    await use(boost);
    const answer = await play(swing, { targets: [tokens.a1] });
    if (answer.state === "pending") await ask("commitCard", { message: answer.message, rerolls: 0, answers: [] });
    expect(turn().lost).toEqual([idOf(tokens.a1), idOf(tokens.a1)]);
  });
});

it("a round that nobody can act in is ended by hand", async () => {
  await end();
  await pass(tokens.a1, tokens.m1);
  await take(tokens.a2);
  const doom = addItem(tokens.a2.actor, "Doom", "power", {
    slots: { after: [t.forEachUnit("everyone", changeTurns("unit", "lost"))] },
  });
  await use(doom, { unit: tokens.a2, as: GM });
  await end();
  expect([fight.system.round, fight.choosingSide, fight.unitsToGo]).toEqual([2, null, []]);
  await end();
  expect([fight.system.round, turn().lost, fight.unitsToGo]).toEqual([3, [], [hero.uuid, mate.uuid]]);
});

it("a card that fires on a wound takes turns in the write of what set it off", async () => {
  addItem(tokens.a1.actor, "Second Wind", "extra", {
    ...{ fires: "wounded", sort: 0, slots: { after: [changeTurns("cause", "lost")] } },
  });
  const cut = addItem(hero, "Cut", "power", { slots: { after: [pool("target", "add", 1, "wounds")] } });
  await use(cut, { targets: [tokens.a1] });
  expect(written).toHaveLength(1);
  expect(turn()).toMatchObject({ lost: [hero.uuid] });
  expect(foe.system.health.value).toBe(0);
});
