import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// What this client asks for, and what it tells the user. Foundry and the channel are replaced.

vi.stubGlobal("foundry", {
  abstract: { TypeDataModel: class {} },
  data: { fields: new Proxy({}, { get: () => class {} }) },
});
vi.mock("../../src/apps/choice-dialog.mjs", () => ({ chooseFor: vi.fn() }));
vi.mock("../../src/net/queries.mjs", () => ({
  askGM: vi.fn(),
  QueryError: class extends Error {
    constructor(code, message) {
      super(message);
      this.code = code;
    }
  },
}));
const { QueryError, askGM } = await import("../../src/net/queries.mjs");
const { chooseFor } = await import("../../src/apps/choice-dialog.mjs");
const { createPlay } = await import("../../src/apps/play.mjs");
const { request } = await import("../../src/apps/request.mjs");

const ANSWER = { message: "ChatMessage.a", state: "committed", notices: [] };

let told;
let isAgain;
let setTargets;
let chooseOptions;
let rollOpened;
let play;

function actorOf(id, type) {
  const system = { strikeDice: 5, actionDice: 2, chargeDice: 1, health: { value: 0, max: 2 }, defense: 99 };
  const actor = {
    ...{ id, uuid: `Actor.${id}`, documentName: "Actor", name: id, type, isToken: false, pack: null },
    ...{ prototypeToken: { disposition: 1, actorLink: true }, items: [], appliedEffects: [], statuses: new Set() },
    ...{ system, _source: { system }, getDependentTokens: () => [] },
  };
  return actor;
}
const tokenOf = (actor) => ({
  ...{ documentName: "Token", uuid: `Token.${actor.id}`, name: actor.name, disposition: -1, actor, baseActor: actor },
  _source: { texture: { src: null } },
});
const itemOf = (actor, type, system = {}) => ({
  ...{ uuid: `${actor.uuid}.Item.${type}`, name: type, img: "", type, actor, parent: actor },
  ...{ isAction: type !== "skill" && type !== "resistance" },
  system: {
    cost: 0,
    roll: "2d",
    parsedRoll: { dice: 2, modifier: 0 },
    sdl: 3,
    targets: 1,
    damage: "",
    useLimit: { times: null },
    ...system,
  },
});

/** By what name `fromUuidSync` finds a document. */
const documents = new Map();
let hero;
let foe;
beforeEach(() => {
  documents.clear();
  told = [];
  isAgain = false;
  setTargets = vi.fn();
  hero = actorOf("hero", "character");
  foe = tokenOf(actorOf("foe", "adversity"));
  foe.actor.getDependentTokens = () => [foe];
  for (const document of [hero, foe]) documents.set(document.uuid, document);
  const tell = (text) => told.push(text);
  let ids = 0;
  vi.stubGlobal("foundry", {
    applications: { api: { DialogV2: { confirm: async () => isAgain } } },
    utils: {
      randomID: () => `id${(ids += 1)}`,
      fromUuidSync: (uuid) => documents.get(uuid) ?? null,
      getProperty: (object, path) => path.split(".").reduce((value, key) => value?.[key], object),
    },
  });
  vi.stubGlobal("ui", { notifications: { warn: tell, info: tell } });
  vi.stubGlobal("canvas", { tokens: { setTargets } });
  vi.stubGlobal("CONFIG", { specialStatusEffects: { DEFEATED: "dead" } });
  const turn = { acting: hero.uuid, acted: [hero.uuid], joined: [] };
  const fight = {
    system: { hasBegun: true, turn, uses: [], actions: [], boosts: [], once: [], members: [hero.uuid] },
    actingUnit: { id: hero.uuid },
  };
  vi.stubGlobal("game", {
    user: { isGM: false, targets: new Set([{ document: foe }]) },
    settings: { get: (scope, key) => `${scope}.${key}` },
    combats: { contents: [{ ...fight, combatants: [{ tokenId: null, actor: hero }] }] },
    i18n: { localize: (key) => key },
  });
  askGM.mockReset().mockResolvedValue(ANSWER);
  chooseOptions = vi.fn(async () => ({ targets: [{ strikeDice: 1 }] }));
  rollOpened = vi.fn(async () => "rolled");
  play = createPlay(chooseOptions, rollOpened);
});
afterEach(() => vi.unstubAllGlobals());

describe("useItem", () => {
  it("asks the user, then the GM's client, and lets go of the targets", async () => {
    const strike = itemOf(hero, "strike");
    expect(await play.useItem(strike)).toBe(ANSWER);
    expect(chooseOptions).toHaveBeenCalledOnce();
    expect(JSON.stringify(chooseOptions.mock.calls[0][0]())).not.toContain("99");
    const targets = [{ unit: foe.uuid, strikeDice: 1 }];
    const data = {
      unit: hero.uuid,
      item: strike.uuid,
      style: undefined,
      targets,
      mode: "core.messageMode",
      answers: [],
    };
    expect(askGM).toHaveBeenCalledExactlyOnceWith("useAction", data, { id: "id1" });
    expect(setTargets).toHaveBeenCalledExactlyOnceWith([]);
  });

  it("gives the dialog what tells a choice that cannot be, with the reason", async () => {
    await play.useItem(itemOf(hero, "strike"));
    const [, check] = chooseOptions.mock.calls[0];
    expect(check({ targets: [{ strikeDice: 0 }] })).toBeNull();
    expect(check({ targets: [{ strikeDice: 98 }] }).key).toBe("ANIMAPRIME.Refusal.Budget");
  });

  it("looks again at the pools and the turn when the choice is made, for the dialog may be open for long", async () => {
    await play.useItem(itemOf(hero, "strike", { cost: 1 }));
    const [, check] = chooseOptions.mock.calls[0];
    const chosen = { targets: [{ strikeDice: 2 }] };
    expect(check(chosen)).toBeNull();
    hero.system.strikeDice = 1;
    expect(check(chosen).key).toBe("ANIMAPRIME.Refusal.Budget");
    hero.system.chargeDice = 0;
    expect(check(chosen).key).toBe("ANIMAPRIME.Refusal.Charge");
    const [fight] = globalThis.game.combats.contents;
    Object.assign(fight, { actingUnit: null }).system.turn = { joined: [] };
    expect(check(chosen).key).toMatch(/^ANIMAPRIME\.Turn\./);
  });

  it("does not ask a player about somebody who was marked and is hidden since, nor lets it pass in the dialog", async () => {
    await play.useItem(itemOf(hero, "strike"));
    const [, check] = chooseOptions.mock.lastCall;
    expect(check({ targets: [{ strikeDice: 1 }] })).toBeNull();
    foe.hidden = true;
    expect(check({ targets: [{ strikeDice: 1 }] }).key).toBe("ANIMAPRIME.Query.NotFound");
    await play.useItem(itemOf(hero, "strike"));
    expect(chooseOptions).toHaveBeenCalledOnce();
    expect(told).toEqual(["ANIMAPRIME.Query.NotFound"]);
    globalThis.game.user.isGM = true;
    await play.useItem(itemOf(hero, "strike"));
    expect(chooseOptions).toHaveBeenCalledTimes(2);
  });

  it("shows a player the numbers of friends only, and the picture on the map", async () => {
    const friend = tokenOf(actorOf("friend", "ally"));
    Object.assign(friend, { disposition: 1, _source: { texture: { src: "friend.webp" } } });
    friend.actor.getDependentTokens = () => [friend];
    foe._source = { texture: { src: "foe.webm" } };
    foe.actor.img = "secret-portrait.webp";
    const targets = [foe, friend];
    for (const token of targets) documents.set(token.uuid, token);
    const seen = async (type) => {
      for (const target of targets) await play.useItem(itemOf(hero, type), { targets: [target] });
      return chooseOptions.mock.calls.splice(0).map(([look]) => look().targets[0]);
    };
    const [enemy, ally] = await seen("power");
    expect([enemy.seen.defense, enemy.image, ally.seen.defense, ally.image]).toEqual([
      ...[undefined, "", 99, "friend.webp"],
    ]);
    globalThis.game.user.isGM = true;
    expect((await seen("power")).map((target) => target.seen.defense)).toEqual([99, 99]);
  });

  it("shows the picture that is stored, or that of an effect, while Foundry still fades from the old one", async () => {
    Object.assign(foe, { texture: { src: "old.webp" }, _source: { texture: { src: "new.webp" } } });
    await play.useItem(itemOf(hero, "strike"));
    const image = () => chooseOptions.mock.lastCall[0]().targets[0].image;
    expect(image()).toBe("new.webp");
    foe.overrides = { texture: { src: "wolf.webp" } };
    expect(image()).toBe("wolf.webp");
    foe.overrides = { texture: { tint: "red" } };
    expect(image()).toBe("new.webp");
  });

  it("reads the options of an open dialog again with the same reader, so that the secrets stay out", async () => {
    foe._source = { texture: { src: "foe.webp" } };
    await play.useItem(itemOf(hero, "strike"));
    const [look] = chooseOptions.mock.lastCall;
    const { system } = foe.actor;
    const target = () => look().targets[0];
    expect(target().seen).toEqual({ kind: "unit", wounds: 0, threat: expect.any(String), factor: 1 });
    Object.assign(system, {
      defense: 4321,
      threatDice: 77,
      strikeDice: 88,
      health: { value: 1, max: 9191 },
      powerScale: 1,
    });
    expect(target().seen).toMatchObject({ wounds: 1, factor: 0.5 });
    expect(JSON.stringify(look())).not.toMatch(/4321|9191|77|88/);
    // It goes to the side of the players, and back.
    foe.disposition = 1;
    expect(target().seen).toMatchObject({ defense: 4321, maxWounds: 9191 });
    foe.disposition = -1;
    expect(JSON.stringify(look())).not.toMatch(/4321|9191|77|88/);
    // It is gone. By its prototype it would be a friend.
    documents.delete(foe.uuid);
    foe.actor.getDependentTokens = () => [];
    expect(target()).toMatchObject({ name: "foe", seen: { wounds: 1 } });
    expect(JSON.stringify(look())).not.toMatch(/4321|9191|77|88/);
    foe.hidden = true;
    expect(target()).toMatchObject({ image: "", seen: null });
  });

  it("follows the trait of a skill check", async () => {
    chooseOptions.mockResolvedValue(null);
    const trait = itemOf(hero, "skill", { rating: 2 });
    await play.useItem(trait);
    const [look] = chooseOptions.mock.lastCall;
    expect(look().dice).toBe(2);
    trait.system.rating = 4;
    trait.name = "Stealth";
    expect(look()).toMatchObject({ dice: 4, name: "Stealth" });
  });

  it("goes by who is marked when the user has chosen, not by who was when the dialog opened", async () => {
    const other = tokenOf(actorOf("other", "adversity"));
    other.actor.getDependentTokens = () => [other];
    for (const document of [other, other.actor]) documents.set(document.uuid, document);
    const { targets } = globalThis.game.user;
    const mark = (...tokens) => {
      targets.clear();
      for (const document of tokens) targets.add({ document });
    };
    chooseOptions.mockImplementation(async (look, check) => {
      const names = () => look().targets.map(({ name }) => name);
      expect([names(), look().refusal]).toEqual([["foe"], null]);
      mark(foe, other);
      expect([names(), look().refusal.key]).toEqual([["foe", "other"], "ANIMAPRIME.Target.tooMany"]);
      mark();
      expect([names(), look().refusal.key, check({ targets: [] }).key]).toEqual([
        [],
        "ANIMAPRIME.Target.none",
        "ANIMAPRIME.Target.none",
      ]);
      mark(other);
      expect(check({ targets: [{ strikeDice: 1 }] })).toBeNull();
      return { targets: [{ strikeDice: 1 }] };
    });
    await play.useItem(itemOf(hero, "strike"));
    expect(askGM.mock.lastCall[1].targets).toEqual([{ unit: other.uuid, strikeDice: 1 }]);
    // Named by whoever called, they stay.
    chooseOptions.mockImplementation(async (look) => {
      mark();
      expect(look().targets.map(({ name }) => name)).toEqual(["foe"]);
      return { targets: [{ strikeDice: 1 }] };
    });
    await play.useItem(itemOf(hero, "strike"), { targets: [foe] });
    expect(askGM.mock.lastCall[1].targets[0].unit).toBe(foe.uuid);
  });

  it("rolls a maneuver without styles at once", async () => {
    await play.useItem(itemOf(hero, "maneuver", { basicManeuver: false, gainTable: {} }));
    expect(chooseOptions).not.toHaveBeenCalled();
    expect(askGM).toHaveBeenCalledOnce();
  });

  it("acts with the token it is told, or the one that is in a fight", async () => {
    const [one, two] = ["a", "b"].map((id) => ({ ...tokenOf(hero), uuid: `Token.${id}` }));
    hero.getDependentTokens = () => [one, two];
    const unitAsked = () => askGM.mock.lastCall[1].unit;
    await play.useItem(itemOf(hero, "strike"));
    expect(unitAsked()).toBe("Token.a");
    await play.useItem(itemOf(hero, "strike"), { token: two });
    expect(unitAsked()).toBe("Token.b");
    globalThis.game.combats.contents.push({ system: { hasBegun: false, boosts: [] }, combatants: [{ token: two }] });
    await play.useItem(itemOf(hero, "strike"));
    expect(unitAsked()).toBe("Token.b");
  });

  it("asks nobody when the dialog is closed, and keeps the targets", async () => {
    chooseOptions.mockResolvedValue(null);
    expect(await play.useItem(itemOf(hero, "strike"))).toBeNull();
    expect(askGM).not.toHaveBeenCalled();
    expect(setTargets).not.toHaveBeenCalled();
    expect(told).toEqual([]);
  });

  it("says at once what cannot be, without a dialog", async () => {
    globalThis.game.user.targets.clear();
    expect(await play.useItem(itemOf(hero, "strike"))).toBeNull();
    expect(await play.useItem(itemOf(hero, "power", { cost: 9 }))).toBeNull();
    expect(await play.useItem(itemOf(hero, "resistance"))).toBeNull();
    expect(await play.useItem({ ...itemOf(hero, "strike"), actor: null })).toBeNull();
    expect(told).toEqual([
      ...["ANIMAPRIME.Target.none", "ANIMAPRIME.Refusal.Charge"],
      ...["ANIMAPRIME.Refusal.NoAction", "ANIMAPRIME.Refusal.NoUnit"],
    ]);
    expect([chooseOptions, askGM].map(({ mock }) => mock.calls.length)).toEqual([0, 0]);
  });

  it("says without a dialog that cards are for a fight, and that who is knocked out uses none", async () => {
    hero.system.isDefeated = true;
    expect(await play.useItem(itemOf(hero, "reaction"))).toBeNull();
    globalThis.game.combats.contents.length = 0;
    for (const type of ["strike", "reaction"]) expect(await play.useItem(itemOf(hero, type))).toBeNull();
    expect(told).toEqual(["KnockedOut", "NoFight", "NoFight"].map((key) => `ANIMAPRIME.Turn.${key}`));
    expect([chooseOptions, askGM].map(({ mock }) => mock.calls.length)).toEqual([0, 0]);
    chooseOptions.mockResolvedValue({ difficulty: 4, help: false });
    expect(await play.useItem(itemOf(hero, "skill"))).toBe(ANSWER);
    expect(await play.rollLuck(hero)).toBe(ANSWER);
  });

  it("says without a dialog that the target is knocked out", async () => {
    foe.actor.system.isDefeated = true;
    expect(await play.useItem(itemOf(hero, "strike"))).toBeNull();
    expect(told).toEqual(["ANIMAPRIME.Target.fallen"]);
    expect(await play.useItem(itemOf(hero, "strike", { raisesFallen: true }))).toBe(ANSWER);
  });

  it("takes targets and choices from a macro instead, and leaves the user's targets alone", async () => {
    const choices = { targets: [{ focusDice: 2 }] };
    await play.useItem(itemOf(hero, "strike"), { targets: [foe], choices });
    expect(chooseOptions).not.toHaveBeenCalled();
    expect(askGM.mock.lastCall[1].targets).toEqual([{ unit: foe.uuid, focusDice: 2 }]);
    expect(setTargets).not.toHaveBeenCalled();
  });

  it("with a trait makes a skill check, and checkSkill does without one", async () => {
    chooseOptions.mockResolvedValue({ difficulty: 4, help: true });
    const skill = itemOf(hero, "skill");
    await play.useItem(skill);
    expect(askGM.mock.lastCall.slice(0, 2)).toEqual([
      "checkSkill",
      { unit: hero.uuid, item: skill.uuid, difficulty: 4, help: true, mode: "core.messageMode" },
    ]);
    await play.checkSkill(hero);
    expect(askGM.mock.lastCall[1].item).toBeNull();
    expect(setTargets).not.toHaveBeenCalled();
  });
});

describe("a card with a script", () => {
  const OPENED = { message: "ChatMessage.b", state: "choosing", notices: [] };
  const NOT_OPENED = { message: null, state: null, notices: [] };
  let strike;
  beforeEach(() => (strike = itemOf(hero, "strike", { hasScripts: true })));

  it("is opened by the GM's client before anything is chosen, and then chosen for", async () => {
    askGM.mockResolvedValueOnce(OPENED);
    expect(await play.useItem(strike)).toBe("rolled");
    const data = { open: true, unit: hero.uuid, item: strike.uuid, targets: [{ unit: foe.uuid }] };
    expect(askGM).toHaveBeenCalledExactlyOnceWith(
      "useAction",
      { ...data, mode: "core.messageMode", answers: [] },
      { id: "id1" },
    );
    expect(rollOpened).toHaveBeenCalledExactlyOnceWith({
      ...{ uuid: OPENED.message, item: strike, choices: undefined },
      unit: expect.objectContaining({ id: hero.uuid }),
      targets: [expect.objectContaining({ token: foe })],
    });
    // It is paid and knows whom it is aimed at.
    expect(setTargets).toHaveBeenCalledExactlyOnceWith([]);
    expect(chooseOptions).not.toHaveBeenCalled();
  });

  it("asks as ever when it does nothing before the roll, and costs nothing when that dialog is closed", async () => {
    askGM.mockResolvedValueOnce(NOT_OPENED);
    expect(await play.useItem(strike)).toBe(ANSWER);
    expect(askGM.mock.calls.map(([, { open }]) => open)).toEqual([true, undefined]);
    expect(rollOpened).not.toHaveBeenCalled();
    askGM.mockReset().mockResolvedValueOnce(NOT_OPENED);
    setTargets.mockReset();
    chooseOptions.mockResolvedValue(null);
    expect(await play.useItem(strike)).toBeNull();
    expect(askGM).toHaveBeenCalledOnce();
    expect(setTargets).not.toHaveBeenCalled();
  });

  it("shows no dialog when its requirements refuse it, or nobody answered", async () => {
    askGM.mockRejectedValueOnce(new QueryError("refused", "Needs a friend"));
    expect(await play.useItem(strike)).toBeNull();
    askGM.mockRejectedValueOnce(new QueryError("noAnswer", "Silence"));
    expect(await play.useItem(strike)).toBeNull();
    expect(told).toEqual(["Needs a friend"]);
    expect([chooseOptions, rollOpened, setTargets].map(({ mock }) => mock.calls.length)).toEqual([0, 0, 0]);
  });

  it("goes on by itself with a roll that waits only for what its script asks", async () => {
    const card = { uuid: "ChatMessage.w", type: "strike", visible: true, system: { state: "pending", rerolls: 0 } };
    Object.assign(card.system, { unit: hero.uuid });
    const { fromUuidSync } = globalThis.foundry.utils;
    globalThis.foundry.utils.fromUuidSync = (uuid) => (uuid === card.uuid ? card : fromUuidSync(uuid));
    const waits = { message: card.uuid, state: "pending", notices: [] };
    askGM.mockResolvedValueOnce(NOT_OPENED).mockResolvedValueOnce(waits);
    expect(await play.useItem(strike)).toBe(ANSWER);
    expect(askGM.mock.calls.map(([name]) => name)).toEqual(["useAction", "useAction", "commitCard"]);
    expect(askGM.mock.lastCall[1]).toEqual({ message: card.uuid, rerolls: 0, answers: [] });
  });

  describe("that asks before it does anything", () => {
    const ASK = { index: 0, id: "q", kind: "number", least: 0, most: 2 };
    const number = (value) => ({ type: "number", number: value });
    const question = { type: "chooseNumber", text: "", least: number(0), most: number(2) };
    const cardWith = (...after) =>
      itemOf(hero, "power", { hasScripts: true, script: { version: 1, requirements: [], before: [], after } });
    beforeEach(() => {
      chooseFor.mockReset().mockResolvedValue(1);
      askGM.mockResolvedValueOnce(NOT_OPENED).mockResolvedValueOnce({ ...NOT_OPENED, ask: ASK });
    });

    it("goes straight to that question", async () => {
      expect(await play.useItem(cardWith(question))).toBe(ANSWER);
      expect(chooseOptions).not.toHaveBeenCalled();
      expect(chooseFor).toHaveBeenCalledExactlyOnceWith(ASK);
      expect(askGM.mock.lastCall[1].answers).toEqual([{ id: "q", chosen: 1 }]);
    });

    it("costs nothing when the question is closed", async () => {
      chooseFor.mockResolvedValue(null);
      expect(await play.useItem(cardWith(question))).toBeNull();
      expect(askGM.mock.calls.map(([, { answers }]) => answers)).toEqual([[], []]);
      expect(setTargets).not.toHaveBeenCalled();
      expect(told).toEqual([]);
    });

    it("is confirmed as ever when this page cannot be certain", async () => {
      await play.useItem(cardWith({ type: "stop" }, question));
      expect(chooseOptions).toHaveBeenCalledOnce();
      const boost = itemOf(hero, "boost", { actionTypes: new Set(["power"]) });
      hero.items.push(boost);
      const armed = { id: "b1", unit: hero.uuid, item: boost.uuid, charge: 0, round: 1 };
      globalThis.game.combats.contents[0].system.boosts.push(armed);
      askGM.mockReset().mockResolvedValue(NOT_OPENED);
      await play.useItem(cardWith(question));
      expect(chooseOptions).toHaveBeenCalledTimes(2);
    });
  });

  it("passes the choices of a macro on, and leaves the user's targets alone", async () => {
    askGM.mockResolvedValueOnce(OPENED);
    const choices = { targets: [{ strikeDice: 2 }] };
    await play.useItem(strike, { targets: [foe], choices });
    expect(rollOpened.mock.lastCall[0].choices).toBe(choices);
    expect(setTargets).not.toHaveBeenCalled();
  });
});

describe("an armed boost", () => {
  let boost;
  const arm = (unit = hero.uuid) =>
    globalThis.game.combats.contents[0].system.boosts.push({ id: "b1", unit, item: boost.uuid, charge: 1, round: 1 });
  beforeEach(() => {
    boost = itemOf(hero, "boost", { actionTypes: new Set(["strike"]), name: "Surge" });
    hero.items.push(boost);
  });

  it("makes every card one to be opened, for only the GM's client knows what the boost does before the roll", async () => {
    const strike = itemOf(hero, "strike");
    arm("Token.other");
    await play.useItem(strike);
    expect(askGM.mock.lastCall[1].open).toBeUndefined();
    arm();
    askGM.mockReset().mockResolvedValueOnce({ message: "ChatMessage.b", state: "choosing", notices: [] });
    expect(await play.useItem(strike)).toBe("rolled");
    expect(askGM.mock.calls.map(([, { open }]) => open)).toEqual([true]);
  });

  it("refuses what it is not for without a question to anybody", async () => {
    arm();
    expect(await play.useItem(itemOf(hero, "maneuver"))).toBeNull();
    expect(told).toEqual(["ANIMAPRIME.Boost.NotFor"]);
    expect([chooseOptions, askGM].map(({ mock }) => mock.calls.length)).toEqual([0, 0]);
  });

  it("is taken back by retractBoost, for the token it is told or finds", async () => {
    expect(await play.retractBoost(hero)).toBeNull();
    expect(await play.retractBoost(hero, { token: { baseActor: null } })).toBeNull();
    expect(told).toEqual(["ANIMAPRIME.Boost.NotArmed", "ANIMAPRIME.Refusal.NoUnit"]);
    expect(askGM).not.toHaveBeenCalled();
    arm();
    expect(await play.retractBoost(hero)).toBe(ANSWER);
    expect(askGM.mock.lastCall.slice(0, 2)).toEqual(["retractBoost", { boost: "b1" }]);
  });
});

it("rollLuck asks for one, with the token it is told or finds", async () => {
  await play.rollLuck(hero);
  expect(askGM.mock.lastCall.slice(0, 2)).toEqual(["rollLuck", { unit: hero.uuid, mode: "core.messageMode" }]);
  await play.rollLuck(hero, { token: { ...tokenOf(hero), uuid: "Token.b" } });
  expect(askGM.mock.lastCall[1].unit).toBe("Token.b");
  expect(chooseOptions).not.toHaveBeenCalled();
  expect(await play.rollLuck(hero, { token: { baseActor: null } })).toBeNull();
  expect(told).toEqual(["ANIMAPRIME.Refusal.NoUnit"]);
});

describe("request", () => {
  it("offers to ask again under the same id when nobody answered", async () => {
    askGM.mockRejectedValueOnce(new QueryError("noAnswer", "Silence")).mockResolvedValueOnce(ANSWER);
    isAgain = true;
    expect(await request("commitCard", {})).toBe(ANSWER);
    expect(askGM.mock.calls.map(([, , { id }]) => id)).toEqual(["id1", "id1"]);
    askGM.mockRejectedValueOnce(new QueryError("noAnswer", "Silence"));
    isAgain = false;
    expect(await request("commitCard", {})).toBeNull();
    expect(askGM).toHaveBeenCalledTimes(3);
  });

  it("shows why not, and what the answer adds", async () => {
    askGM.mockRejectedValueOnce(new QueryError("refused", "No reroll left"));
    expect(await request("rerollCard", {})).toBeNull();
    askGM.mockResolvedValueOnce({ ...ANSWER, notices: [{ key: "Gone", data: { name: "foe" } }] });
    await request("commitCard", {});
    expect(told).toEqual(["No reroll left", "Gone"]);
  });

  it("does not hide a mistake in the code", async () => {
    askGM.mockRejectedValueOnce(new TypeError("Oops"));
    await expect(request("commitCard", {})).rejects.toThrow("Oops");
  });
});

it("has a text in both languages for every reason and notice", () => {
  const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
  const source = [
    "net/action-checks.mjs",
    "net/action-logic.mjs",
    "net/use-action.mjs",
    "net/on-demand.mjs",
    "net/scripted-action.mjs",
    "apps/play.mjs",
    "apps/request.mjs",
  ].map((path) => read(`src/${path}`));
  const named = [...source.join("").matchAll(/refusal\("(\w+)"/g)].map(([, key]) => `Refusal.${key}`);
  const reasons = ["none", "wrongType", "mixedSides", "tooMany", "completed", "self"].map(
    (reason) => `Target.${reason}`,
  );
  const whole = [...source.join("").matchAll(/"ANIMAPRIME\.(\w+\.\w+)"/g)].map(([, key]) => key);
  expect(named.length).toBeGreaterThan(5);
  const actions = ["UnitGone", "UnknownGone", "GoalCompleted", "UnknownCompleted"].map((key) => `Action.${key}`);
  expect(whole).toEqual(expect.arrayContaining(["Query.NotLoaded", "Action.Blind", "Query.NotFound"]));
  for (const language of ["en", "pt-BR"]) {
    const texts = JSON.parse(read(`lang/${language}.json`)).ANIMAPRIME;
    for (const key of [...named, ...reasons, ...whole, ...actions]) {
      const [group, name] = key.split(".");
      expect(texts[group][name], `${language} ${key}`).toBeTruthy();
    }
  }
});
