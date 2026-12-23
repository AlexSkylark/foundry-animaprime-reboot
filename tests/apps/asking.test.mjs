import { beforeEach, describe, expect, it, vi } from "vitest";
import pack from "../../packs-src/basic-vehicle-actions/defensive-maneuvers.json";
import * as t from "../scripting/helpers.mjs";
import { languages } from "./language.mjs";
import { addItem, ask, cardOf, documents, faces, hero, setUp, tokens, written } from "../net/play-world.mjs";

// Cards that ask, from the page of a player on: requests go to the real handlers of the GM's client, only the dialog is
// replaced. What it draws is in choice-dialog.test.mjs.

const chooseFor = vi.hoisted(() => vi.fn());
vi.mock("../../src/apps/choice-dialog.mjs", () => ({ chooseFor }));
vi.mock("../../src/apps/request.mjs", async (original) => ({
  ...(await original()),
  request: vi.fn((name, data) => ask(name, data)),
}));
const { request } = await import("../../src/apps/request.mjs");
const { commitCard, goOnWith, requestWithChoices, rerollCard } = await import("../../src/apps/asking.mjs");

const en = languages.en.ANIMAPRIME;
const { choose, chooseNumber, chosen, n, pool } = t;
const gain = (name, amount = 1) => pool("self", "add", amount, name);
const ways = { Rage: [gain("strike", 2)], Calm: [gain("guard", 2)] };
const data = (item, targets = []) => ({
  ...{ unit: tokens.h1.uuid, item: item.uuid },
  targets: targets.map((token) => ({ unit: token.uuid })),
});
const askingStrike = () => addItem(hero, "Moody Slash", "strike", { slots: { after: [choose(ways)] } });

let told;
beforeEach(async () => {
  await setUp();
  chooseFor.mockReset();
  request.mockClear();
  told = [];
  globalThis.ui.notifications.info = (words) => told.push(words);
  const find = (uuid) => documents.get(uuid) ?? null;
  // Every user sees these cards.
  globalThis.foundry.utils.fromUuidSync = (uuid) => {
    const found = find(uuid);
    if (found?.documentName === "ChatMessage") found.visible ??= true;
    return found;
  };
});

describe("a card that asks", () => {
  it("Defensive Maneuvers: takes the number that was chosen, in one write", async () => {
    Object.assign(hero.system, { strikeDice: 5, threatDice: 3 });
    const card = addItem(hero, pack.name, "power", { slots: pack.system.script });
    chooseFor.mockResolvedValue(2);
    expect(await requestWithChoices("useAction", data(card))).toMatchObject({ state: "committed" });
    expect(chooseFor.mock.lastCall[0]).toMatchObject({ kind: "number", least: 0, most: 2, name: pack.name });
    expect(hero.system).toMatchObject({ strikeDice: 3, threatDice: 1 });
    expect(written).toHaveLength(1);
    const { id } = chooseFor.mock.lastCall[0];
    expect(id).toEqual(expect.any(String));
    expect(request.mock.lastCall[1].answers).toEqual([{ id, chosen: 2 }]);
  });

  it("costs nothing when its dialog is closed, the second one too", async () => {
    const card = addItem(hero, "Two", "power", { cost: 1, slots: { after: [choose(ways), choose(ways)] } });
    chooseFor.mockResolvedValueOnce([0]).mockResolvedValueOnce(null);
    expect(await requestWithChoices("useAction", data(card))).toBeNull();
    expect(chooseFor.mock.calls.map(([{ index }]) => index)).toEqual([0, 1]);
    expect([written, hero.system.chargeDice]).toEqual([[], 6]);
  });

  it("asks again, saying so, when the numbers have changed meanwhile", async () => {
    const slots = { after: [chooseNumber(n(0), { type: "stat", who: "self", stat: "strike" }), gain("guard", chosen)] };
    const card = addItem(hero, "All in", "power", { slots });
    chooseFor.mockImplementationOnce(async () => {
      hero.system.strikeDice = 3;
      return 5;
    });
    chooseFor.mockResolvedValueOnce(3);
    await requestWithChoices("useAction", data(card));
    expect(chooseFor.mock.calls.map(([{ most, isWrong }]) => [most, isWrong])).toEqual([
      [5, false],
      [3, true],
    ]);
    expect(hero.system.guardDice).toBe(3);
  });

  it("asks what comes after a changed choice again too, instead of keeping the old answer to it", async () => {
    const all = chooseNumber(n(0), { type: "stat", who: "self", stat: "strike" });
    const card = addItem(hero, "All in", "power", { slots: { after: [all, choose(ways)] } });
    chooseFor.mockResolvedValueOnce(5).mockImplementationOnce(async () => {
      hero.system.strikeDice = 3;
      return [0];
    });
    chooseFor.mockResolvedValueOnce(3).mockResolvedValueOnce([1]);
    await requestWithChoices("useAction", data(card));
    expect(chooseFor.mock.calls.map(([{ index }]) => index)).toEqual([0, 1, 0, 1]);
    expect(hero.system).toMatchObject({ strikeDice: 3, guardDice: 2 });
  });
});

describe("a roll whose script asks", () => {
  const rolled = async () => goOnWith(await requestWithChoices("useAction", data(askingStrike(), [tokens.a1])));

  it("is asked about and accepted at once when it cannot be repeated", async () => {
    faces.push(6, 6);
    chooseFor.mockResolvedValue([0]);
    const answer = await rolled();
    expect([answer.state, cardOf(answer).system.state]).toEqual(["committed", "committed"]);
    expect(request.mock.calls.map(([name]) => name)).toEqual(["useAction", "commitCard", "commitCard"]);
    expect(hero.system.strikeDice).toBe(7);
  });

  it("goes on waiting with the same dice when that dialog is closed, and its button asks again", async () => {
    faces.push(6, 1);
    chooseFor.mockResolvedValueOnce(null);
    const answer = await rolled();
    const card = cardOf(answer);
    expect([answer.state, card.system.state]).toEqual(["pending", "pending"]);
    expect(told).toEqual([en.Action.AwaitsChoice]);
    const { faces: fallen } = card.system.targets[0];
    chooseFor.mockResolvedValueOnce([1]);
    expect(await commitCard(card, { rerolls: 0 })).toMatchObject({ state: "committed" });
    expect(card.system.targets[0].faces).toEqual(fallen);
    expect(hero.system.guardDice).toBe(2);
  });

  it("waits for the player while a reroll is left, and goes on by itself after the last one", async () => {
    hero.system.reroll = 1;
    chooseFor.mockResolvedValue([0]);
    const card = cardOf(await rolled());
    expect([card.system.state, chooseFor.mock.calls.length]).toEqual(["pending", 0]);
    expect(await rerollCard(card, { rerolls: 0 })).toMatchObject({ state: "committed" });
    expect(card.system).toMatchObject({ state: "committed", rerolls: 1 });
  });

  it("tells whose choice came too late, and answers with the state the card has", async () => {
    faces.push(6, 6);
    chooseFor.mockImplementationOnce(async () => {
      // The same player in another window.
      chooseFor.mockResolvedValueOnce([1]);
      await commitCard([...documents.values()].find(({ documentName }) => documentName === "ChatMessage"));
      return [0];
    });
    expect(await rolled()).toMatchObject({ state: "committed" });
    expect(hero.system).toMatchObject({ guardDice: 2, strikeDice: 5 });
    expect(told).toEqual([en.Action.Decided]);
  });

  it("answers with nothing when the card was deleted meanwhile, and as before when it is not here yet", async () => {
    chooseFor.mockImplementationOnce(async ({ name }) => {
      for (const [uuid, one] of documents)
        if (one.system?.name === name && uuid.startsWith("Chat")) documents.delete(uuid);
      return null;
    });
    expect(await rolled()).toBeNull();
    expect(told).toEqual([]);
    const early = { message: "ChatMessage.unknown", state: "pending" };
    expect(await goOnWith(early)).toBe(early);
  });

  it("is left to the GM when this user is not shown it, and an armed boost to its action", async () => {
    const strike = await requestWithChoices("useAction", data(askingStrike(), [tokens.a1]));
    cardOf(strike).visible = false;
    expect(await goOnWith(strike)).toBe(strike);
    const armed = { message: strike.message, state: "pending" };
    Object.assign(cardOf(strike), { visible: true, type: "action" });
    expect(await goOnWith(armed)).toBe(armed);
    expect(await goOnWith(null)).toBeNull();
    expect(request).toHaveBeenCalledOnce();
  });
});
