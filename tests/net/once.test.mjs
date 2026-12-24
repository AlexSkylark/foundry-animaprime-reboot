import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ONCE } from "../../src/documents/once.mjs";
import { readChange } from "../../src/net/change-logic.mjs";
import * as t from "../scripting/helpers.mjs";
import {
  GM,
  PLAYER,
  addFight,
  addItem,
  ask,
  cardOf,
  documents,
  expectRefusal,
  faces,
  fight,
  hero,
  play,
  power,
  setUp,
  slash,
  step,
  take,
  tokens,
  use,
} from "./play-world.mjs";

const { describeCard } = await import("../../src/net/beings.mjs");

// The two tools of the GM (WP-040): a card changed for its next use alone, and a roll for somebody without a sheet.

beforeEach(setUp);
afterEach(() => vi.restoreAllMocks());

const change = (item, values, as = GM) => ask("changeCard", { item: item.uuid, change: values }, { as });
const byOrder = (one, other) => ONCE.indexOf(one) - ONCE.indexOf(other);
const entry = (item, values) => ({ item: item.uuid, ...values });

describe("what may be changed", () => {
  const strike = { cost: 2, roll: "2d", sdl: 3, targets: 1 };

  it("leaves out what is as on the card, and what the card does not have", () => {
    expect(readChange(strike, { cost: 2, roll: "3d+1", sdl: null, targets: 99 })).toEqual({
      ...{ change: { roll: "3d+1", targets: 99 }, wrong: [] },
    });
    expect(readChange({ cost: 2 }, { cost: 0, roll: "3d", targets: 2 })).toEqual({ change: { cost: 0 }, wrong: [] });
  });

  it("reads words, faces and who is reached", () => {
    const gain = { r1: 0, r2: 0, r3: 1, r4: 1, r5: 1, r6: 2 };
    const card = { damage: "Fire", range: "short", targetSide: "any", raisesFallen: false, gain };
    const same = { damage: "Fire", range: "short", targetSide: "any", raisesFallen: false, gain: "001112" };
    expect(readChange(card, same)).toEqual({ change: {}, wrong: [] });
    const other = { damage: "Ice", range: "long", targetSide: "hostile", raisesFallen: true, gain: "222222" };
    expect(readChange(card, other)).toEqual({ change: other, wrong: [] });
    const wrong = { damage: 3, range: "far", targetSide: "all", raisesFallen: "yes", gain: "00111" };
    expect(readChange(card, wrong)).toEqual({ change: {}, wrong: Object.keys(wrong).toSorted(byOrder) });
    // Aimed at no unit, so at nobody who is knocked out.
    expect(readChange({ cost: 1 }, { raisesFallen: true })).toEqual({ change: {}, wrong: [] });
  });

  it("names what makes no sense", () => {
    const wrong = { cost: -1, roll: "many", sdl: 1.5, targets: 0 };
    expect(readChange(strike, wrong)).toEqual({ change: {}, wrong: ["cost", "roll", "sdl", "targets"] });
    expect(readChange(strike, { cost: NaN, targets: 100, roll: "999d" }).wrong).toEqual(["cost", "roll", "targets"]);
  });
});

describe("a card changed for one use", () => {
  it("is used with the new values once, and then as it is on the sheet", async () => {
    await change(slash, { cost: 2, roll: "3d+1", targets: 1 });
    expect(slash.system).toMatchObject({ cost: 0, roll: "2d", targets: 2 });
    await expectRefusal(use(slash, { targets: [tokens.a1, tokens.a2] }), "Target.tooMany", { most: 1 });
    expect(fight.system.once).toHaveLength(1);

    const first = cardOf(await use(slash, { targets: [tokens.a1] })).system;
    expect([first.charge, first.targets[0].faces.length, first.targets[0].modifier]).toEqual([2, 3, 1]);
    expect(first.once).toEqual({ cost: 2, roll: "3d+1", targets: 1 });
    expect(hero.system.chargeDice).toBe(4);
    expect(fight.system.once).toEqual([]);

    const second = cardOf(await use(slash, { targets: [tokens.a1, tokens.a2] })).system;
    expect([second.charge, second.targets[0].faces.length, second.once]).toEqual([0, 2, undefined]);
  });

  it("goes by the changed damage, side, gain and reach", async () => {
    slash.system.targetSide = "any";
    await change(slash, { damage: "Ice", targetSide: "friendly" });
    expect(describeCard(slash)).toMatchObject({ damage: "Ice", targetSide: "friendly" });
    await expectRefusal(use(slash, { targets: [tokens.a1] }), "Target.only.friendly");
    // As it is stored: null for what is as on the card.
    const stored = { cost: null, roll: null, damage: null, targetSide: null, gain: "000002", raisesFallen: true };
    expect(describeCard(slash, stored)).toMatchObject({
      ...{ cost: 0, roll: { dice: 2 }, targetSide: "any", raisesFallen: true },
      gain: { 1: 0, 5: 0, 6: 2 },
    });
  });

  it("keeps the change through the wait of an opened card, whose use it was", async () => {
    slash.system.script = t.script({ before: [t.pool("self", "add", 1, "strike")] });
    await change(slash, { roll: "4d", sdl: 0 });
    const opened = await play(slash, { targets: [tokens.a1] });
    expect(cardOf(opened).system.targets[0].faces).toHaveLength(4);
    expect(fight.system.once).toEqual([]);
  });

  it("is written over by another change, and taken back by none", async () => {
    await change(slash, { cost: 2 });
    await change(slash, { sdl: 1 });
    expect(fight.system.once).toEqual([entry(slash, { sdl: 1 })]);
    await change(power, { cost: 0 });
    await change(slash, null);
    expect(fight.system.once).toEqual([entry(power, { cost: 0 })]);
    await change(power, { cost: 2 });
    expect(fight.system.once).toEqual([]);
  });

  it("holds for a boost, which then costs that", async () => {
    await change(power, { cost: 1 });
    await use(power);
    expect([hero.system.chargeDice, fight.system.boosts[0].charge, fight.system.once]).toEqual([5, 1, []]);
  });

  it("comes back with a cancelled turn, when it was there before the turn", async () => {
    await step("endTurn");
    await change(slash, { cost: 1 });
    // The round is on the other side now, and comes back to the hero in the next one.
    await step("nextRound");
    await take(tokens.h1);
    await use(slash, { targets: [tokens.a1] });
    expect(fight.system.once).toEqual([]);
    await step("cancelTurn");
    expect(fight.system.once).toEqual([entry(slash, { cost: 1 })]);
  });

  it("is only for a GM, a card that is used by hand, and a running fight", async () => {
    await expectRefusal(change(slash, { cost: 1 }, PLAYER), "Turn.OnlyGM");
    await expectRefusal(change(slash, { cost: -1 }), "Refusal.BadChoice");
    await expectRefusal(change(addItem(hero, "Alarm", "power", { fires: "struck" }), { cost: 1 }), "Query.NotFound");
    fight.system.members = [];
    addFight("other", [tokens.h1]);
    await expectRefusal(change(slash, { cost: 1 }), "Once.NoFight");
  });
});

describe("a roll without a sheet", () => {
  const roll = { who: "Guard", name: "Hear steps", dice: 3, difficulty: 4 };

  it("is a check on nobody's card, that waits for nothing", async () => {
    faces.push(1, 4, 6);
    const answer = await ask("rollFree", roll, { as: GM, id: "f".repeat(16) });
    const { speaker, system, whisper, type } = cardOf(answer);
    expect([type, speaker, whisper]).toEqual(["skill", { alias: "Guard" }, []]);
    expect(system).toMatchObject({ state: "committed", unit: null, item: null, name: "Hear steps", faces: [1, 4, 6] });
    expect(system.outcome).toBe("success");
    // The answer got lost on the way.
    await ask("rollFree", roll, { as: GM, id: "f".repeat(16) });
    expect([...documents.values()].filter(({ documentName }) => documentName === "ChatMessage")).toHaveLength(1);
  });

  it("can be for the GMs alone", async () => {
    expect(cardOf(await ask("rollFree", { ...roll, mode: "gm" }, { as: GM })).whisper).toEqual(["gm"]);
  });

  it("is refused to players and with numbers that make no sense", async () => {
    await expectRefusal(ask("rollFree", roll), "Turn.OnlyGM");
    for (const wrong of [{ dice: 0 }, { dice: 51 }, { dice: 1.5 }, { difficulty: 2 }, { name: null }])
      await expectRefusal(ask("rollFree", { ...roll, ...wrong }, { as: GM }), "Refusal.BadChoice");
  });
});
