import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as t from "../scripting/helpers.mjs";
import {
  GM,
  OTHER,
  PLAYER,
  addItem,
  ask,
  cardOf,
  documents,
  expectRefusal,
  faces,
  fight,
  hero,
  loadGM,
  newId,
  setUp,
  slash,
  tokens,
  use,
  warnings,
  written,
} from "./play-world.mjs";
import { LIMITS } from "../../src/scripting/registry.mjs";
import pack from "../../packs-src/basic-vehicle-actions/defensive-maneuvers.json";

// Cards that ask their user for a choice, as a whole: what the page of a player gets and sends, and that nothing is written
// before all is answered. What a script does with an answer is in tests/scripting/choices.test.mjs.

beforeEach(setUp);
afterEach(() => vi.restoreAllMocks());

const { choose, chooseNumber, chosen, forEach, n, pool, rollDice } = t;
const gain = (name, amount = 1) => pool("self", "add", amount, name);
const ways = { Rage: [gain("strike", 2)], Calm: [gain("guard", 2)] };
const threat = (token) => token.actor.system.threatDice;
const answerTo = ({ ask: { path, id } }, value) => ({ path, id, chosen: value });
const texts = (answer) => cardOf(answer).system.notes.map(({ text }) => text);

/** Sends a request until nothing is asked any more, as a page does. `choices` are what its user picks, in order. */
async function talk(name, data, choices, options) {
  const answers = [];
  for (;;) {
    const answer = await ask(name, { ...data, answers }, options);
    if (!answer.ask) return answer;
    answers.splice(answer.ask.index, Infinity, answerTo(answer, choices[answer.ask.index]));
  }
}
const data = (item, targets = [], unit = tokens.h1) => ({
  ...{ unit: unit.uuid, item: item.uuid },
  targets: targets.map((token) => ({ unit: token.uuid })),
});

describe("a card without a roll", () => {
  let card;
  beforeEach(() => {
    card = addItem(hero, "Mood", "power", { cost: 1, slots: { after: [choose(ways, { text: "Which?" })] } });
  });

  it("answers with the question, and nothing is written, paid or told", async () => {
    const answer = await ask("useAction", { ...data(card), answers: [] });
    expect(answer).toEqual({
      ...{ message: null, state: null, notices: [] },
      ask: {
        ...{ name: "Mood", about: null, index: 0, path: ["after", 0], kind: "options", text: "Which?" },
        id: expect.any(String),
        ...{ options: ["Rage", "Calm"], least: 1, most: 1, target: null, unit: null, isWrong: false },
      },
    });
    expect([written, warnings, hero.system.chargeDice]).toEqual([[], [], 6]);
  });

  it("is used in one write once it is answered, and says what was chosen", async () => {
    const answer = await talk("useAction", data(card), [[1]]);
    expect(answer).toMatchObject({ state: "committed", notices: [] });
    expect(answer.ask).toBeUndefined();
    expect(hero.system).toMatchObject({ chargeDice: 5, strikeDice: 5, guardDice: 2 });
    expect([texts(answer), written.length]).toEqual([["Calm"], 1]);
  });

  it("is answered by a GM's page that has just been loaded, and used once however often it is asked", async () => {
    const question = await ask("useAction", { ...data(card), answers: [] });
    await loadGM();
    const request = { ...data(card), answers: [answerTo(question, [0])] };
    const id = newId();
    const answer = await ask("useAction", request, { id });
    await loadGM();
    expect(await ask("useAction", request, { id })).toEqual(answer);
    expect([hero.system.strikeDice, written.length]).toEqual([7, 1]);
  });

  it.each([[[2]], [[0, 1]], [[]], ["0"], [null], [{ length: 1 }]])(
    "is asked about again for a choice it does not offer: %j",
    async (wrong) => {
      const question = await ask("useAction", { ...data(card), answers: [] });
      const answer = await ask("useAction", { ...data(card), answers: [answerTo(question, wrong)] });
      expect(answer).toMatchObject({ message: null, ask: { index: 0, isWrong: true } });
      expect(written).toEqual([]);
    },
  );

  it.each(["x", null, { 0: 1 }, 7])("takes answers that are no list for none: %j", async (answers) => {
    expect(await ask("useAction", { ...data(card), answers })).toMatchObject({ ask: { isWrong: false } });
  });

  it("is refused to a page that cannot choose", async () => {
    await expectRefusal(use(card), "Refusal.NeedsChoice", { name: "Mood" });
  });

  it("asks only who may use it, and when it can be used", async () => {
    await expectRefusal(ask("useAction", { ...data(card), answers: [] }, { as: OTHER }), "Query.NotOwner");
    hero.system.chargeDice = 0;
    const refused = ask("useAction", { ...data(card), answers: [] });
    await expect(refused).rejects.toMatchObject({ code: "refused" });
  });

  it("names whom it asks about, a hidden one to the GM", async () => {
    card.system.script = t.script({
      after: [forEach(choose({ Hit: [pool("target", "add", 1, "threat")], Spare: [] }))],
    });
    const request = { ...data(card, [tokens.a1, tokens.a2]), answers: [] };
    const first = await ask("useAction", request);
    expect(first.ask).toMatchObject({ target: 0, about: "foe a1" });
    tokens.a1.hidden = true;
    expect((await ask("useAction", request, { as: GM })).ask).toMatchObject({ target: 0, about: "foe a1" });
    tokens.a1.hidden = false;
    await talk("useAction", request, [[1], [0]]);
    expect([threat(tokens.a1), threat(tokens.a2)]).toEqual([0, 1]);
  });
});

describe("a card with a roll", () => {
  const unload = [
    chooseNumber(0, t.pick("smaller", n(4), t.stat("self", "charge"))),
    pool("self", "remove", chosen, "charge"),
    t.changeRoll("dice", chosen),
  ];

  it("asks before it is opened, and rolls with what was chosen", async () => {
    const card = addItem(hero, "Unload", "strike", { slots: { before: unload } });
    const opened = await talk("useAction", { ...data(card, [tokens.a1]), open: true }, [3]);
    expect([opened.state, hero.system.chargeDice]).toEqual(["choosing", 3]);
    // Two of the card and three that were paid for.
    faces.push(...Array(5).fill(1));
    const answer = await ask("useAction", { message: opened.message, targets: [{}] });
    expect(answer.state).toBe("committed");
    expect(cardOf(answer).system.targets[0].faces).toHaveLength(5);
    expect(written).toHaveLength(2);
  });

  it("keeps the dice that fell while it asks what comes after them, also without a reroll", async () => {
    const card = addItem(hero, "Dilemma", "strike", {
      slots: { after: [choose({ Tribute: [pool("target", "remove", 2, "strike")], Wrath: [gain("strike")] })] },
    });
    faces.push(6, 6, 6);
    const answer = await use(card, { targets: [tokens.a1] });
    expect(answer.state).toBe("pending");
    const seen = structuredClone(cardOf(answer).system.targets[0].faces);
    const commit = { message: answer.message, rerolls: 0 };
    expect(tokens.a1.actor.system.health.value).toBe(0);
    written.length = 0;
    await expectRefusal(ask("commitCard", commit), "Refusal.NeedsChoice", { name: "Dilemma" });
    const question = await ask("commitCard", { ...commit, answers: [] });
    expect(question).toMatchObject({
      message: answer.message,
      state: "pending",
      ask: { options: ["Tribute", "Wrath"] },
    });
    expect(written).toEqual([]);
    await loadGM();
    await ask("commitCard", { ...commit, answers: [answerTo(question, [1])] });
    const { system } = cardOf(answer);
    expect([system.state, system.targets[0].faces, texts(answer)]).toEqual(["committed", seen, ["Wrath"]]);
    expect([hero.system.strikeDice, written.length]).toEqual([6, 1]);
    expect(tokens.a1.actor.system.health.value).toBeGreaterThan(0);
    // Again, by somebody who saw it waiting.
    expect(await ask("commitCard", { ...commit, answers: [] })).toMatchObject({ state: "committed" });
    expect(written).toHaveLength(1);
  });

  it("is committed without a question when the outcome leaves none", async () => {
    const card = addItem(hero, "If it hits", "strike", {
      slots: { after: [t.when({ type: "roll", result: "hit" }, [choose(ways)])] },
    });
    faces.push(1, 1);
    const { state, message } = await use(card, { targets: [tokens.a1] });
    expect(state).toBe("pending");
    expect(await ask("commitCard", { message, rerolls: 0, answers: [] })).toMatchObject({ state: "committed" });
  });
});

const pay = (most) => [chooseNumber(0, most), pool("self", "remove", chosen, "charge")];

describe("an answer to another question does not count", () => {
  const fate = choose({ Hurt: [pool("target", "add", 5, "threat")], Spare: [] });

  /** A strike at two units that is rolled and hits neither. */
  async function strikeAtBoth(slots) {
    for (const { actor } of [tokens.a1, tokens.a2]) actor.system.defense = 9;
    faces.push(...Array(8).fill(1));
    const card = addItem(hero, "Fate", "strike", { slots });
    const { message, state } = await use(card, { targets: [tokens.a1, tokens.a2] });
    expect(state).toBe("pending");
    written.length = 0;
    return { message, rerolls: 0 };
  }

  it("when the target it was about has fallen meanwhile", async () => {
    const commit = await strikeAtBoth({ after: [forEach(fate)] });
    const first = await ask("commitCard", { ...commit, answers: [] });
    expect(first.ask).toMatchObject({ index: 0, about: "foe a1" });
    tokens.a1.actor.system.health.value = 3;
    const answers = [answerTo(first, [0])];
    const second = await ask("commitCard", { ...commit, answers });
    expect(second.ask).toMatchObject({ index: 0, about: "foe a2", isWrong: true });
    expect(written).toEqual([]);
    await ask("commitCard", { ...commit, answers: [answerTo(second, [1])] });
    expect(threat(tokens.a2)).toBe(0);
  });

  it("when it was to the boost, which was taken back meanwhile", async () => {
    const armed = await use(addItem(hero, "Fuel", "boost", { slots: { before: pay(5) } }));
    const card = addItem(hero, "Burn", "strike", { slots: { before: pay(5) } });
    const request = { ...data(card, [tokens.a1]), open: true };
    const first = await ask("useAction", { ...request, answers: [] });
    expect(first.ask.name).toBe("Fuel");
    await ask("retractBoost", { boost: cardOf(armed).id });
    written.length = 0;
    const second = await ask("useAction", { ...request, answers: [answerTo(first, 5)] });
    expect(second.ask).toMatchObject({ name: "Burn", index: 0, isWrong: true });
    expect([written, hero.system.chargeDice]).toEqual([[], 6]);
  });

  it("when the GM has changed the script meanwhile: the order, what a way does, or what follows", async () => {
    const good = [gain("guard", 2)];
    const bad = [gain("threat", 2)];
    const after = [choose({ Good: good, Bad: bad })];
    const card = addItem(hero, "Mood", "power", { slots: { after } });
    const question = await ask("useAction", { ...data(card), answers: [] });
    const request = { ...data(card), answers: [answerTo(question, [0])] };
    for (const changed of [
      [choose({ Bad: bad, Good: good })],
      [choose({ Good: bad, Bad: good })],
      [...after, gain("threat")],
    ]) {
      card.system.script = t.script({ after: changed });
      expect((await ask("useAction", request)).ask).toMatchObject({ index: 0, isWrong: true });
    }
    expect(written).toEqual([]);
    card.system.script = t.script({ after });
    expect(await ask("useAction", request)).toMatchObject({ state: "committed" });
  });

  it("names a unit that was hidden meanwhile to the GM only", async () => {
    const commit = await strikeAtBoth({ after: [forEach(fate)] });
    tokens.a1.hidden = true;
    const about = async (as) => (await ask("commitCard", { ...commit, answers: [] }, { as })).ask.about;
    expect([await about(GM), await about(PLAYER)]).toEqual(["foe a1", ""]);
  });
});

describe("a boost that asks", () => {
  it("and then fails has used its answer up, and the card asks its own question", async () => {
    const broken = [chooseNumber(0, 5), t.repeat(LIMITS.repeats + 1, gain("edge"))];
    await use(addItem(hero, "Broken", "boost", { slots: { after: broken } }));
    const card = addItem(hero, "Pay", "strike", { slots: { after: pay(5) } });
    const { message, state } = await use(card, { targets: [tokens.a1] });
    expect(state).toBe("pending");
    const commit = (...answers) => ask("commitCard", { message, rerolls: 0, answers });
    const first = await commit();
    expect(first.ask).toMatchObject({ name: "Broken", index: 0 });
    const second = await commit(answerTo(first, 5));
    expect(second.ask).toMatchObject({ name: "Pay", index: 1, isWrong: false });
    const done = await commit(answerTo(first, 5), answerTo(second, 1));
    expect([done.state, hero.system.chargeDice]).toEqual(["committed", 5]);
  });

  it("does so with the action it is used with, together with what that one asks", async () => {
    const boost = addItem(hero, "Mood", "boost", { slots: { before: [choose(ways)], after: [rollDice(1, 6)] } });
    const armed = await use(boost);
    expect(armed.state).toBe("pending");
    const card = addItem(hero, "Pay", "power", {
      slots: { after: [chooseNumber(0, 3), pool("self", "remove", chosen, "strike")] },
    });
    written.length = 0;
    const answers = [];
    const first = await ask("useAction", { ...data(card), answers });
    expect(first.ask).toMatchObject({ name: "Mood", index: 0, path: ["before", 0] });
    answers.push(answerTo(first, [0]));
    const second = await ask("useAction", { ...data(card), answers });
    expect(second.ask).toMatchObject({ name: "Pay", index: 1, path: ["after", 0], most: 3 });
    expect([written, fight.system.boosts.length]).toEqual([[], 1]);
    answers.push(answerTo(second, 3));
    const answer = await ask("useAction", { ...data(card), answers });
    expect(answer.state).toBe("committed");
    // 5 and 2 of the boost, less 3.
    expect([hero.system.strikeDice, written.length, fight.system.boosts]).toEqual([4, 1, []]);
    expect(cardOf(armed).system.state).toBe("committed");
  });

  it("before a strike when that is opened, after it at its commit", async () => {
    const slots = { before: [choose(ways)], after: [choose({ More: [gain("edge")], Less: [] })] };
    await use(addItem(hero, "Both", "boost", { slots }));
    const opened = await talk("useAction", { ...data(slash, [tokens.a1]), open: true }, [[1]]);
    expect([opened.state, hero.system.guardDice]).toEqual(["choosing", 2]);
    const rolled = await ask("useAction", { message: opened.message, targets: [{}] });
    expect(rolled.state).toBe("pending");
    const done = await talk("commitCard", { message: opened.message, rerolls: 0 }, [[0]]);
    expect([done.state, hero.system.edgeDice, texts(done)]).toEqual(["committed", 1, ["Calm", "More"]]);
  });
});

it("Defensive Maneuvers, as it is shipped: up to 2 strike dice go, and as much threat", async () => {
  const card = addItem(hero, pack.name, pack.type, { cost: pack.system.cost });
  card.system.script = pack.system.script;
  Object.assign(hero.system, { strikeDice: 5, threatDice: 3 });
  const question = await ask("useAction", { ...data(card), answers: [] });
  expect(question.ask).toMatchObject({ kind: "number", least: 0, most: 2 });
  await talk("useAction", data(card), [2]);
  expect(hero.system).toMatchObject({ strikeDice: 3, threatDice: 1 });
  hero.system.strikeDice = 0;
  expect(documents.size).toBeGreaterThan(0);
  const answer = await ask("useAction", { ...data(card), answers: [] });
  expect([answer.state, hero.system.threatDice]).toEqual(["committed", 1]);
});
