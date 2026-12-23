import fs from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as t from "../scripting/helpers.mjs";
import { applyUpdate, operators } from "./operators.mjs";

// Who may move a fight, what each step writes, and that it is one write. The order itself is in rules/turn-order.test.mjs.
// Foundry's documents are plain objects here; its real classes were run by hand, see the Result of WP-016.

const written = vi.hoisted(() => []);
vi.mock("../../src/net/documents.mjs", async (original) => ({
  ...(await original()),
  async applyChanges(changes, others = []) {
    written.push({ changes, others });
    for (const { document, update } of changes) document.apply(update);
    for (const { action, documentName, parent, ids } of others) {
      if (action !== "delete") continue;
      if (documentName === "Combat") documents.delete(`Combat.${ids[0]}`);
      else parent.effects = parent.effects.filter(({ id }) => !ids.includes(id));
    }
  },
}));

const refreshed = [];
let registryWork;
const told = [];
class ActiveEffect {
  static registry = {
    refresh: async (event) => {
      refreshed.push(event);
      await registryWork;
    },
  };
  static implementation = ActiveEffect;
}
class BaseCombat {
  prepareDerivedData() {}
  async _manageTurnEvents() {
    told.push([this.previous, this.current].map(({ round, turn }) => [round, turn]));
  }
}
class BaseCombatant {
  get isDefeated() {
    return this.defeated;
  }
  get visible() {
    return this.isOwner || !this.hidden;
  }
}
const fields = new Proxy({}, { get: () => class {} });
const documents = new Map();
let faces;
const readPath = (object, path) => path.split(".").reduce((value, key) => value?.[key], object);
vi.stubGlobal("foundry", {
  abstract: { TypeDataModel: class {} },
  data: { fields, operators },
  dice: {
    terms: {
      Die: class {
        randomFace = () => faces.shift();
      },
    },
  },
  documents: { Combat: BaseCombat, Combatant: BaseCombatant, ActiveEffect, ChatMessage: { getSpeaker: () => ({}) } },
  utils: {
    ...{ fromUuidSync: (uuid) => documents.get(uuid) ?? null, getProperty: readPath },
    randomID: () => `card${(lastId += 1)}`,
  },
});
const { fightQueries, needsSettling } = await import("../../src/net/fight.mjs");
const { mayActNow } = await import("../../src/net/turn-gate.mjs");
const { recordUse } = await import("../../src/net/turn-log.mjs");
const { AnimaPrimeCombat } = await import("../../src/documents/combat.mjs");
const { AnimaPrimeCombatant } = await import("../../src/documents/combatant.mjs");
const { unitOfCombatant } = await import("../../src/documents/units.mjs");

const GM = { id: "gm", isGM: true };
const PLAYER = { id: "player", isGM: false };
const MATE = { id: "mate", isGM: false };

function applyTo(update) {
  applyUpdate(this, update);
}
const permission = (owners) => (user) => user.isGM || owners.includes(user.id);

const effectOf = (id) => ({ id, active: true, statuses: new Set([id]), flags: {}, toObject: () => ({ _id: id }) });
const scene = { id: "s", tokens: [] };
function addActor(id, type, { owners = [], system, statuses = [] } = {}) {
  const pools = { strikeDice: 5, chargeDice: 4, threatDice: 3, edgeDice: 1, guardDice: 1, reroll: 2 };
  const goal = { loomingTurns: 2, completed: false, progressDice: 1 };
  const actor = {
    ...{ id, uuid: `Actor.${id}`, documentName: "Actor", type, name: id, pack: null, isToken: false, items: [] },
    prototypeToken: { disposition: type === "character" ? 1 : -1 },
    system: {
      ...(type === "goal" ? goal : { ...pools, health: { value: 0, max: 3 }, counter: { value: 2 } }),
      ...system,
    },
    effects: statuses.map(effectOf),
    ...{ testUserPermission: permission(owners), apply: applyTo, getDependentTokens: () => [] },
    get _source() {
      return this;
    },
    get appliedEffects() {
      return this.effects;
    },
    get statuses() {
      return new Set(this.effects.flatMap((effect) => [...effect.statuses]));
    },
  };
  documents.set(actor.uuid, actor);
  return actor;
}

let fight;
let lastId;
function addCombatant(actor, { hidden = false, side } = {}) {
  const id = `c${(lastId += 1)}`;
  const { disposition } = actor.prototypeToken;
  const token = {
    ...{ id, uuid: `Scene.s.Token.${id}`, documentName: "Token", name: actor.name, parent: scene, hidden: false },
    ...{ actor, baseActor: actor, disposition: side ?? disposition },
  };
  scene.tokens.push(token);
  documents.set(token.uuid, token);
  const combatant = Object.assign(new AnimaPrimeCombatant(), {
    ...{ id, uuid: `Combat.f.Combatant.${id}`, documentName: "Combatant", tokenId: id, token, actor, parent: fight },
    ...{ hidden, defeated: false, testUserPermission: actor.testUserPermission },
  });
  documents.set(combatant.uuid, combatant);
  fight.combatants.push(combatant);
  return combatant;
}

/** What a player may do to an own token: it stands for a copy now, with pools of its own. Gives back the old state. */
function unlink({ token }) {
  const { actor } = token;
  const uuid = `${token.uuid}.Actor.${actor.id}`;
  const system = structuredClone(actor.system);
  token.actor = Object.defineProperties({}, Object.getOwnPropertyDescriptors(actor));
  Object.assign(token.actor, { uuid, isToken: true, token, system });
  documents.set(uuid, token.actor);
  return () => (token.actor = actor);
}

function addFight(id = "f") {
  const combatants = [];
  Object.defineProperty(combatants, "contents", { get: () => [...combatants] });
  fight = Object.assign(new AnimaPrimeCombat(), {
    ...{ id, uuid: `Combat.${id}`, documentName: "Combat", combatants },
  });
  const turn = { side: "friendly", acting: null, acted: [], started: [], joined: [], extra: [], lost: [], more: [] };
  const system = {
    ...{
      round: 0,
      turn,
      uses: [],
      actions: [],
      boosts: [],
      timeline: {},
      rolls: {},
      step: "",
      members: [],
      tokens: [],
      entered: [],
    },
    get hasBegun() {
      return this.round > 0;
    },
  };
  Object.assign(fight, { system, round: 0, turn: null, apply: applyTo });
  Object.defineProperty(fight, "_source", { get: () => fight });
  documents.set(fight.uuid, fight);
  globalThis.game.combats.contents.push(fight);
  return fight;
}

const nextId = () => `request${(lastId += 1)}`;
const seen = () => ({ combat: fight.uuid, step: fight.system.step });
const ask = (query, user = GM, data = seen(), requestId = nextId()) => fightQueries[query](data, { user, requestId });
const take = (combatant, user = GM, id) => ask("takeTurn", user, { combatant: combatant.uuid }, id);
const refusal = (key) => ({ key: `ANIMAPRIME.Turn.${key}` });
const NOT_OWNER = { key: "ANIMAPRIME.Query.NotOwner" };
const threat = (actor) => actor.system.threatDice;

let hero;
let mate;
let foe;
let heroIn;
let mateIn;
let foeIn;
let warnings;
let warn;

beforeEach(() => {
  documents.clear();
  scene.tokens = [];
  written.length = 0;
  refreshed.length = 0;
  lastId = 0;
  faces = [];
  warnings = [];
  const users = [GM, PLAYER, MATE, { id: "gm2", isGM: true }];
  vi.stubGlobal("game", {
    ...{ user: GM, users, combats: { contents: [] }, system: { documentTypes: {} } },
    i18n: { localize: (key, data) => [key, data?.name, data?.count].join(" ") },
    messages: { filter: () => [] },
  });
  warn = vi.fn((text) => warnings.push(text));
  vi.stubGlobal("ui", { notifications: { warn } });
  vi.stubGlobal("CONFIG", { sounds: { dice: "dice.wav" }, specialStatusEffects: { DEFEATED: "dead" } });
  addFight();
  registryWork = undefined;
  told.length = 0;
  hero = addActor("hero", "character", { owners: ["player"], system: { actionDice: 0, actionDiceMax: 2 } });
  mate = addActor("mate", "character", { owners: ["mate"], system: { actionDice: 1, actionDiceMax: 2 } });
  foe = addActor("foe", "adversity");
  [heroIn, mateIn, foeIn] = [hero, mate, foe].map((actor) => addCombatant(actor));
});
afterEach(() => vi.restoreAllMocks());

describe("beginning a fight", () => {
  it("sets the pools of every unit and opens the round, in one write", async () => {
    const van = addActor("van", "vehicle", { system: { chargeDice: 1, chargeDiceMax: 8 } });
    const goal = addActor("goal", "goal");
    for (const actor of [van, goal, hero]) addCombatant(actor);
    await ask("startFight");
    expect(written).toHaveLength(1);
    expect(hero.system).toMatchObject({ actionDice: 2, strikeDice: 0, threatDice: 0, chargeDice: 4, edgeDice: 1 });
    expect(van.system).toMatchObject({ chargeDice: 8, strikeDice: 0 });
    expect(foe.system).toMatchObject({ chargeDice: 4, strikeDice: 0, threatDice: 0 });
    expect(goal.system).toEqual({ loomingTurns: 2, completed: false, progressDice: 1 });
    expect([fight.system.round, fight.round, fight.turn, fight.choosingSide]).toEqual([1, 1, null, "friendly"]);
  });

  it("is for a GM, and happens once", async () => {
    await expect(ask("startFight", PLAYER)).rejects.toMatchObject(refusal("OnlyGM"));
    await expect(take(heroIn, PLAYER)).rejects.toMatchObject(refusal("NotBegun"));
    expect(written).toHaveLength(0);
    const first = seen();
    await ask("startFight", GM, first, "begin");
    // The GM's client was reloaded and forgot the request; the other GM pressed the button at the same moment.
    expect(await ask("startFight", GM, first, "begin")).toEqual({ notices: [] });
    await expect(ask("startFight", GM, first)).rejects.toMatchObject(refusal("MovedOn"));
    await expect(ask("startFight")).rejects.toMatchObject(refusal("HasBegun"));
    expect(written).toHaveLength(1);
  });
});

describe("a turn", () => {
  beforeEach(async () => {
    await ask("startFight");
    written.length = 0;
  });

  it("goes to a unit of the asker's own, when the order allows it", async () => {
    await expect(take(mateIn, PLAYER)).rejects.toMatchObject(NOT_OWNER);
    await expect(take(foeIn)).rejects.toMatchObject(refusal("Blocked.wrongSide"));
    expect(written).toHaveLength(0);
    await take(heroIn, PLAYER);
    expect([fight.actingUnit.id, fight.turn, fight.choosingSide]).toEqual([hero.uuid, 0, null]);
    await expect(take(mateIn, MATE)).rejects.toMatchObject(refusal("Blocked.turnInProgress"));
    // Asked again by itself: it has the turn.
    await take(heroIn, PLAYER);
    expect(written).toHaveLength(1);
  });

  it("is ended and cancelled by its owner or a GM, and between turns by a GM", async () => {
    await take(heroIn, PLAYER);
    for (const query of ["endTurn", "cancelTurn"]) {
      await expect(ask(query, MATE)).rejects.toMatchObject(NOT_OWNER);
    }
    await ask("endTurn", PLAYER);
    expect(fight.choosingSide).toBe("hostile");
    for (const query of ["endTurn", "cancelTurn", "nextRound"]) {
      await expect(ask(query, PLAYER)).rejects.toMatchObject(refusal("OnlyGM"));
    }
    await expect(ask("endTurn")).rejects.toMatchObject(refusal("sideStillChoosing"));
    await ask("cancelTurn");
    expect(fight.actingUnit.id).toBe(hero.uuid);
  });

  it("is not ended by a click on an older state, nor twice by one", async () => {
    await take(heroIn, PLAYER);
    const before = seen();
    await ask("endTurn", PLAYER, before, "end");
    await take(foeIn);
    const { length } = written;
    await expect(ask("endTurn", GM, before)).rejects.toMatchObject(refusal("MovedOn"));
    await expect(ask("cancelTurn", GM, { combat: fight.uuid })).rejects.toMatchObject(refusal("MovedOn"));
    expect(written).toHaveLength(length);
    const now = seen();
    await ask("endTurn", GM, now, "again");
    await ask("endTurn", GM, now, "again");
    expect(written).toHaveLength(length + 1);
  });

  it("is one for each being, also when it is taken out and put back", async () => {
    addCombatant(hero);
    await take(heroIn, PLAYER);
    await ask("endTurn", PLAYER);
    fight.combatants.splice(fight.combatants.indexOf(heroIn), 1);
    await expect(take(addCombatant(hero), PLAYER)).rejects.toMatchObject(refusal("Blocked.alreadyActed"));
  });

  it("is not for who has all wounds, until healed", async () => {
    hero.system.health.value = 3;
    hero.system.isDefeated = true;
    await expect(take(heroIn, PLAYER)).rejects.toMatchObject(refusal("Blocked.defeated"));
    hero.system.isDefeated = false;
    await take(heroIn, PLAYER);
  });
});

describe("the start of a turn", () => {
  const afflict = (actor, ...statuses) => {
    actor.effects = statuses.map(effectOf);
  };
  beforeEach(() => ask("startFight"));

  it("brings what the conditions do and a card, with the turn in one write", async () => {
    afflict(hero, "burning", "doomed", "bleeding", "shielded");
    faces = [6, 4];
    written.length = 0;
    await take(heroIn, PLAYER, "the-turn");
    expect(written).toHaveLength(1);
    expect(threat(hero)).toBe(3);
    expect(hero.effects.map(({ id }) => id)).toEqual(["doomed", "bleeding", "shielded"]);
    const [card] = written[0].others.find(({ action }) => action === "create").data;
    expect(card).toMatchObject({ _id: "the-turn", type: "condition", author: "gm", whisper: [], sound: "dice.wav" });
    expect(card.system).toMatchObject({ state: "committed", user: "player", unit: heroIn.token.uuid });
    expect(card.system.conditions.map(({ id, ended }) => [id, ended])).toEqual([
      ["doomed", false],
      ["burning", true],
      ["bleeding", false],
    ]);
  });

  it("happens once a round, however often the turn is taken", async () => {
    afflict(hero, "doomed");
    await take(heroIn);
    await ask("cancelTurn");
    await take(heroIn);
    expect(threat(hero)).toBe(2);
    await ask("nextRound");
    await take(heroIn);
    expect(threat(hero)).toBe(4);
  });

  it("makes no card and no roll without such a condition", async () => {
    afflict(hero, "shielded");
    await take(heroIn);
    expect(written.at(-1).others).toEqual([]);
  });

  it("tells only the GMs of a unit that players do not see, without its name", async () => {
    await take(heroIn);
    await ask("endTurn");
    afflict(foe, "doomed");
    foeIn.token.hidden = true;
    await take(foeIn);
    const [card] = written.at(-1).others[0].data;
    expect(card).toMatchObject({ whisper: ["gm", "gm2"], speaker: { alias: "" }, sound: null });
    expect(JSON.stringify({ ...card, system: { ...card.system, actor: "", unit: "" } })).not.toContain("foe");
  });
});

describe("the end of a round", () => {
  it("counts each looming goal down once, and tells the GM", async () => {
    const goal = addActor("goal", "goal");
    const done = addActor("done", "goal", { system: { completed: true } });
    for (const actor of [goal, goal, done]) addCombatant(actor);
    await ask("startFight");
    foeIn.defeated = mateIn.defeated = true;
    await take(heroIn);
    written.length = 0;
    // The last unit that can act: its end closes the round.
    await ask("endTurn", PLAYER);
    expect(written).toHaveLength(1);
    expect([fight.system.round, fight.round, fight.turn]).toEqual([2, 2, null]);
    expect([goal, done].map(({ system }) => system.loomingTurns)).toEqual([1, 2]);
    await ask("nextRound");
    await ask("nextRound");
    expect(goal.system.loomingTurns).toBe(0);
    expect(warnings).toEqual(["ANIMAPRIME.Turn.Looming goal 1", "ANIMAPRIME.Turn.Expired goal 0"]);
    // Not in the console, where a warning means that something is wrong.
    for (const [, options] of warn.mock.calls) expect(options).toMatchObject({ console: false });
  });
});

describe("ending a fight", () => {
  it("empties the pools, takes the conditions and deletes it, once for each being", async () => {
    addCombatant(hero);
    hero.effects = [
      { id: "burning", active: true, statuses: new Set(["burning"]), flags: {} },
      { id: "short", active: true, isTemporary: true, statuses: new Set(), flags: {} },
      { id: "lasting", active: true, isTemporary: false, statuses: new Set(), flags: {} },
      { id: "off", active: false, statuses: new Set(["dazed"]), flags: {} },
    ];
    await ask("startFight");
    await expect(ask("endFight", PLAYER)).rejects.toMatchObject(refusal("OnlyGM"));
    written.length = 0;
    await ask("endFight");
    expect(written).toHaveLength(1);
    expect(written[0].others.map(({ documentName, ids }) => [documentName, ids])).toEqual([
      ["ActiveEffect", ["burning", "short"]],
      ["Combat", ["f"]],
    ]);
    const none = { strikeDice: 0, chargeDice: 0, threatDice: 0, edgeDice: 0, guardDice: 0, counter: { value: 0 } };
    expect(hero.system).toMatchObject({ ...none, actionDice: 0, reroll: 2 });
    expect(foe.system).toMatchObject(none);
    expect(foe.system).not.toHaveProperty("actionDice");
  });

  it("leaves the pools and conditions of a unit that is in another running fight", async () => {
    hero.effects = [{ id: "burning", active: true, statuses: new Set(["burning"]), flags: {} }];
    await ask("startFight");
    const first = fight;
    addFight("g").system.members.push(hero.uuid);
    addCombatant(hero);
    fight = first;
    hero.system.strikeDice = 4;
    // The other one has not begun, so nothing in it can need them.
    globalThis.game.combats.contents[1].system.round = 1;
    await ask("endFight");
    expect([hero.system.strikeDice, hero.effects.length, mate.system.chargeDice]).toEqual([4, 1, 0]);
    fight = globalThis.game.combats.contents[1];
    globalThis.game.combats.contents.shift();
    await ask("endFight");
    expect([hero.system.strikeDice, hero.effects.length]).toEqual([0, 0]);
  });

  it("empties whom its player has taken out of the fight too, but nobody a GM has", async () => {
    await ask("startFight");
    hero.effects = [{ id: "burning", active: true, statuses: new Set(["burning"]), flags: {} }];
    for (const one of [heroIn, mateIn]) fight.combatants.splice(fight.combatants.indexOf(one), 1);
    await ask("settleFight", GM, { combat: fight.uuid, touched: [mate.uuid] });
    await ask("endFight");
    expect([hero.system.chargeDice, hero.effects.length, mate.system.chargeDice]).toEqual([0, 0, 4]);
  });

  it("does not stumble over a member that is gone", async () => {
    await ask("startFight");
    fight.combatants.splice(fight.combatants.indexOf(heroIn), 1);
    documents.delete(hero.uuid);
    await ask("endFight");
    expect(documents.has(fight.uuid)).toBe(false);
  });

  it("empties a unit whose other fight has not begun", async () => {
    await ask("startFight");
    const first = fight;
    addFight("g");
    addCombatant(hero);
    fight = first;
    hero.system.strikeDice = 4;
    await ask("endFight");
    expect(hero.system.strikeDice).toBe(0);
  });

  it("changes nobody when it had not begun", async () => {
    await ask("endFight");
    expect(written).toEqual([
      { changes: [], others: [{ action: "delete", documentName: "Combat", parent: null, ids: ["f"] }] },
    ]);
  });
});

describe("a change by the GM", () => {
  beforeEach(async () => {
    await ask("startFight");
    await take(heroIn);
    written.length = 0;
  });
  const settle = (touched) => ask("settleFight", GM, { combat: fight.uuid, touched });

  it("ends the turn of a unit that is hidden, for good", async () => {
    expect(needsSettling(fight)).toBe(false);
    const before = seen();
    heroIn.hidden = true;
    expect(needsSettling(fight)).toBe(true);
    await settle();
    await settle();
    expect(written).toHaveLength(1);
    heroIn.hidden = false;
    expect([fight.actingUnit, fight.turn, fight.choosingSide]).toEqual([null, null, "hostile"]);
    await expect(ask("cancelTurn", GM, before)).rejects.toMatchObject(refusal("MovedOn"));
  });

  it.each([{ round: 7, turn: 2 }, { round: 7 }, { turn: 2 }])(
    "puts Foundry's own round and turn right, which any player can write: %o",
    async (wrong) => {
      Object.assign(fight, wrong);
      expect(needsSettling(fight)).toBe(true);
      expect(fight.actingUnit.id).toBe(hero.uuid);
      const { step } = fight.system;
      await settle();
      expect([fight.round, fight.turn, fight.system.step]).toEqual([1, 0, step]);
    },
  );

  it("puts them right before the fight has begun too", async () => {
    addFight("g");
    addCombatant(addActor("late", "character"));
    expect(needsSettling(fight)).toBe(false);
    fight.round = 3;
    expect(needsSettling(fight)).toBe(true);
    await settle();
    expect([fight.round, fight.system.round, fight.system.members]).toEqual([0, 0, []]);
    expect(needsSettling(fight)).toBe(false);
  });

  it("follows a unit that changes side in its turn, though Foundry's numbers stay", async () => {
    heroIn.token.disposition = -1;
    hero.type = "adversity";
    expect([fight.isInStep, needsSettling(fight)]).toEqual([true, true]);
    await settle();
    expect([fight.system.turn.side, needsSettling(fight)]).toEqual(["hostile", false]);
  });

  it("lets in who comes, whoever it was, and takes out whose last combatant a GM takes out", async () => {
    const all = [hero, mate, foe].map(({ uuid }) => uuid);
    expect(fight.system.members).toEqual(all);
    expect(fight.system.tokens).toEqual(
      [heroIn, mateIn, foeIn].map(({ token }, i) => ({ token: token.uuid, unit: all[i] })),
    );
    const [late, goal] = [addActor("late", "adversity"), addActor("goal", "goal")];
    const goalIn = addCombatant(goal);
    expect(needsSettling(fight)).toBe(false);
    const lateIn = addCombatant(late);
    expect(needsSettling(fight)).toBe(true);
    const { step } = fight.system;
    await settle();
    // Who looks at the fight as it was may still end the turn.
    expect([fight.system.members, fight.system.step]).toEqual([[...all, late.uuid], step]);
    expect([needsSettling(fight), fight.actingUnit.id]).toEqual([false, hero.uuid]);
    await settle([goal.uuid]);
    expect(goalIn.parent.system.members).not.toContain(goal.uuid);

    const second = addCombatant(late);
    fight.combatants.splice(fight.combatants.indexOf(lateIn), 1);
    await settle([late.uuid]);
    expect(fight.system.members).toContain(late.uuid);
    fight.combatants.splice(fight.combatants.indexOf(second), 1);
    // Its player took it out.
    await settle();
    expect(fight.system.members).toContain(late.uuid);
    await settle([late.uuid]);
    expect(fight.system.members).toEqual(all);
  });

  it("gives who comes a turn from the next round on", async () => {
    const late = addActor("late", "character", { owners: ["player"] });
    const lateIn = addCombatant(late);
    await settle();
    await ask("endTurn");
    await take(foeIn);
    await ask("endTurn");
    expect(fight.unitsToGo).toEqual([mate.uuid]);
    await expect(take(lateIn, PLAYER)).rejects.toMatchObject(refusal("Blocked.joined"));
    await take(mateIn);
    await ask("endTurn");
    expect([fight.system.round, fight.system.turn.joined]).toEqual([2, []]);
    expect(fight.unitsToGo).toContain(late.uuid);
    await take(lateIn, PLAYER);
    expect(fight.actingUnit.id).toBe(late.uuid);
  });

  it("gives who comes for the first time the pools of a beginning, in the same write", async () => {
    const statuses = ["burning"];
    const system = { actionDice: 0, actionDiceMax: 2, health: { value: 1, max: 3 } };
    const late = addActor("late", "character", { owners: ["player"], system, statuses });
    const van = addActor("van", "vehicle", { system: { chargeDice: 1, chargeDiceMax: 6 } });
    const lateIn = addCombatant(late);
    addCombatant(van);
    addCombatant(addActor("goal", "goal"));
    hero.system.strikeDice = 4;
    await settle();
    expect(written).toHaveLength(1);
    const kept = { chargeDice: 4, edgeDice: 1, guardDice: 1, counter: { value: 2 }, health: { value: 1 } };
    expect(late.system).toMatchObject({ strikeDice: 0, threatDice: 0, actionDice: 2, ...kept });
    expect([late.effects.length, van.system.chargeDice, hero.system.strikeDice]).toEqual([1, 6, 4]);

    // Neither its player's nor a GM's taking it out and adding it does that again, nor making it a copy.
    Object.assign(late.system, { strikeDice: 3, actionDice: 0 });
    fight.combatants.splice(fight.combatants.indexOf(lateIn), 1);
    await settle();
    const again = addCombatant(late);
    await settle();
    fight.combatants.splice(fight.combatants.indexOf(again), 1);
    await settle([late.uuid]);
    expect(fight.system.members).not.toContain(late.uuid);
    const third = addCombatant(late);
    await settle([late.uuid]);
    unlink(third);
    const copied = third.token.actor;
    await settle([copied.uuid]);
    expect(fight.system.members).toContain(copied.uuid);
    for (const one of [late, copied]) expect(one.system).toMatchObject({ strikeDice: 3, actionDice: 0 });
  });

  it.each([[[true, false]], [[false, true]], [[true, true]]])(
    "gives a player one unit of an actor that comes late, the rest when a GM adds them: unlinked %o",
    async (unlinked) => {
      const late = addActor("late", "character", { owners: ["player"], system: { actionDice: 0, actionDiceMax: 2 } });
      const [first, second] = unlinked.map((isUnlinked) => {
        const combatant = addCombatant(late);
        if (isUnlinked) unlink(combatant);
        return combatant;
      });
      await settle();
      const [one, other] = [first, second].map(({ token }) => token.actor);
      expect(fight.system.turn.joined).toEqual([one.uuid]);
      expect([one.system.actionDice, other.system.actionDice, needsSettling(fight)]).toEqual([2, 0, false]);
      await ask("nextRound");
      await take(first, PLAYER);
      await ask("endTurn");
      await take(foeIn);
      await ask("endTurn");
      await expect(take(second, PLAYER)).rejects.toMatchObject(refusal("Blocked.unknownCombatant"));

      await settle([other.uuid]);
      expect(fight.system.turn.joined).toEqual([other.uuid]);
    },
  );

  it("lets in a combatant without a token", async () => {
    const late = addActor("late", "character", { system: { actionDice: 0, actionDiceMax: 2 } });
    Object.assign(addCombatant(late), { token: null, tokenId: null });
    await settle();
    expect([fight.system.turn.joined, late.system.actionDice]).toEqual([[late.uuid], 2]);
  });

  it("knows a token that is linked again to be no first time", async () => {
    const mob = addActor("mob", "adversity");
    const mobIn = addCombatant(mob);
    const relink = unlink(mobIn);
    await settle();
    expect(mobIn.token.actor.system.strikeDice).toBe(0);
    relink();
    await settle([mob.uuid]);
    expect(fight.system.members).toContain(mob.uuid);
    expect(mob.system.strikeDice).toBe(5);
  });

  it("leaves the pools of a unit that is in another running fight", async () => {
    addFight("g");
    addCombatant(addActor("other", "adversity"));
    await ask("startFight");
    hero.system.strikeDice = 4;
    addCombatant(hero);
    await settle([hero.uuid]);
    expect([fight.system.turn.joined, hero.system.strikeDice]).toEqual([[hero.uuid], 4]);
  });

  it("ends a round in which only newcomers are left, when asked to", async () => {
    await ask("endTurn");
    for (const one of [mateIn, foeIn]) one.hidden = true;
    addCombatant(addActor("late", "character"));
    await settle();
    expect([fight.choosingSide, fight.unitsToGo]).toEqual([null, []]);
    await ask("endTurn");
    expect([fight.system.round, fight.unitsToGo]).toEqual([2, [hero.uuid, "Actor.late"]]);
  });

  it("records a step only when the turn is another one", async () => {
    const { step } = fight.system;
    addCombatant(addActor("late", "character"));
    heroIn.hidden = true;
    await settle();
    expect([fight.system.step === step, fight.actingUnit, fight.system.turn.joined]).toEqual([
      false,
      null,
      ["Actor.late"],
    ]);
    expect(written).toHaveLength(1);
  });

  it("lets nobody in before the fight has begun, which does so by itself", async () => {
    addFight("g");
    const late = addActor("late", "character");
    addCombatant(late);
    written.length = 0;
    expect(needsSettling(fight)).toBe(false);
    await settle([late.uuid]);
    expect(written).toEqual([]);
    await ask("startFight");
    expect([fight.system.members, fight.system.turn.joined]).toEqual([[late.uuid], []]);
  });

  it("is not for players to ask for", async () => {
    await expect(ask("settleFight", PLAYER, { combat: fight.uuid })).rejects.toMatchObject(refusal("OnlyGM"));
  });
});

it("tells effects with a duration what Foundry's own turn does not", async () => {
  await ask("startFight");
  await take(heroIn);
  await ask("endTurn");
  await take(foeIn);
  await ask("cancelTurn");
  await ask("nextRound");
  expect(refreshed).toEqual(["combatStart", "turnStart", "turnEnd", "turnStart"]);
});

describe("what comes after the write", () => {
  it("does not keep the asker waiting", async () => {
    registryWork = new Promise(() => {});
    await ask("startFight");
    await take(heroIn);
    await ask("endTurn");
    expect(refreshed).toHaveLength(3);
  });

  it("does not turn a step that is done into a failure", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    registryWork = Promise.reject(new Error("a module's effect"));
    registryWork.catch(() => {});
    await ask("startFight");
    await take(heroIn);
    await ask("endTurn");
    await Promise.resolve();
    expect([fight.actingUnit, warn.mock.calls.length]).toEqual([null, 3]);
  });
});

describe("the turn events of Foundry", () => {
  /** What Foundry does with a new round and turn before it calls the method. */
  async function write(numbers) {
    const prior = fight.current;
    Object.assign(fight, numbers);
    fight.current = { round: fight.round, turn: fight.turn };
    for (const key in fight.previous) delete fight.previous[key];
    Object.assign(fight.previous, prior);
    await fight._manageTurnEvents();
  }
  const follow = () => write(fight.mirrorOf(fight.system));

  beforeEach(async () => {
    fight.current = { round: 0, turn: null };
    fight.previous = { ...fight.current };
    await ask("startFight");
    await follow();
    await take(heroIn);
    await follow();
  });

  it("come with each step", () => {
    expect(told).toEqual([
      [
        [0, null],
        [1, null],
      ],
      [
        [1, null],
        [1, 0],
      ],
    ]);
  });

  it("do not come from numbers that somebody else wrote, nor from putting them right", async () => {
    told.length = 0;
    for (const wrong of [{ round: 1e9 }, { round: 1, turn: 2 }, { round: 0, turn: null }]) await write(wrong);
    expect(told).toEqual([]);
    await follow();
    // From the same to the same, which is no event for Foundry.
    expect(told).toEqual([
      [
        [1, 0],
        [1, 0],
      ],
    ]);
  });

  it("do not come either when the page was loaded in the middle of the fight", async () => {
    const loaded = addFight("g");
    addCombatant(hero);
    await ask("startFight");
    fight.current = { round: 1, turn: null };
    fight.previous = { ...fight.current };
    told.length = 0;
    await write({ round: 1e9 });
    await follow();
    expect([loaded.isInStep, told]).toEqual([
      true,
      [
        [
          [1, null],
          [1, null],
        ],
      ],
    ]);
  });

  it("come once for a step that also puts them right", async () => {
    told.length = 0;
    await write({ round: 1e9 });
    await ask("endTurn");
    await follow();
    expect(told).toEqual([
      [
        [1, 0],
        [1, null],
      ],
    ]);
  });

  it("leave effects alone while the numbers are wrong", async () => {
    refreshed.length = 0;
    fight.apply = function (update) {
      applyTo.call(this, update);
      // A player's own write comes right after.
      this.round = 1e9;
    };
    await ask("endTurn");
    expect([fight.actingUnit, refreshed]).toEqual([null, []]);
  });
});

describe("cards that fire by themselves", () => {
  const { n, pool, script } = t;
  /** `slots` is what its script does. */
  function addPassive(actor, fires, slots, useLimit = { times: null, per: "fight" }) {
    const uuid = `${actor.uuid}.Item.${fires}`;
    const system = { fires, useLimit, cost: 0, script: script(slots) };
    const item = { ...{ uuid, name: fires, img: "i.webp", type: "extra", sort: 0, system }, _source: { system } };
    actor.items.push(item);
    return item;
  }
  const chat = ({ others }) =>
    others.filter(({ documentName }) => documentName === "ChatMessage").flatMap(({ data }) => data);
  const moreStrike = { after: [pool("self", "add", 1, "strike")] };
  beforeEach(async () => {
    await ask("startFight");
    written.length = 0;
  });

  it("do so as the turn starts, after what conditions do, in one write", async () => {
    hero.effects = [{ id: "doomed", active: true, statuses: new Set(["doomed"]), flags: {} }];
    addPassive(hero, "turnStart", { after: [pool("self", "remove", 1, "threat")] });
    await take(heroIn, PLAYER, "the-turn");
    expect(written).toHaveLength(1);
    expect(threat(hero)).toBe(1);
    const cards = chat(written[0]);
    expect(cards.map(({ type, system }) => [type, system.fired])).toEqual([
      ["condition", undefined],
      ["action", "turnStart"],
    ]);
    expect(cards[0]._id).toBe("the-turn");
  });

  it("do so once a round, however often the turn is taken, and keep their use when it is cancelled", async () => {
    const item = addPassive(hero, "turnStart", moreStrike, { times: 1, per: "fight" });
    await take(heroIn);
    await ask("cancelTurn");
    await take(heroIn);
    expect(hero.system.strikeDice).toBe(1);
    expect(fight.system.uses).toEqual([{ item: item.uuid, round: 1, turn: `start ${hero.uuid}` }]);
    await ask("nextRound");
    await take(heroIn);
    expect(hero.system.strikeDice).toBe(1);
  });

  it("do so at the end of the round, whoever ends it, for all who still stand", async () => {
    for (const actor of [hero, mate, foe]) addPassive(actor, "roundEnd", moreStrike);
    mate.system.health.value = 3;
    mate.system.isDefeated = true;
    await ask("nextRound", GM, seen(), "the-round");
    expect(written).toHaveLength(1);
    expect([hero, mate, foe].map(({ system }) => system.strikeDice)).toEqual([1, 0, 1]);
    expect(fight.system.round).toBe(2);
    // By the end of the last turn.
    foeIn.defeated = true;
    await take(heroIn);
    await ask("endTurn", PLAYER);
    expect([hero, mate, foe].map(({ system }) => system.strikeDice)).toEqual([2, 0, 1]);
    expect(fight.system.round).toBe(3);
  });

  it("leave a step without them as it was, and one that is asked again does nothing", async () => {
    const item = addPassive(hero, "roundEnd", moreStrike);
    const before = seen();
    await ask("nextRound", GM, before, "once");
    await ask("nextRound", GM, before, "once");
    expect([hero.system.strikeDice, written.length]).toEqual([1, 1]);
    hero.items.splice(hero.items.indexOf(item), 1);
    await ask("nextRound");
    expect(chat(written[1])).toEqual([]);
  });

  it("tell the GM of a script that does not work, and the turn goes on", async () => {
    addPassive(hero, "turnStart", { after: [pool("cause", "add", 1, "threat")] });
    await take(heroIn);
    expect(fight.actingUnit.id).toBe(hero.uuid);
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toContain("ScriptStopped turnStart");
  });

  it("can knock out who starts its turn, whose turn can still be ended", async () => {
    addPassive(hero, "turnStart", { after: [pool("self", "add", n(3), "wounds")] });
    await take(heroIn);
    expect(hero.system.health.value).toBe(3);
    hero.system.isDefeated = true;
    await ask("endTurn");
    expect(fight.choosingSide).toBe("hostile");
  });

  it("give and take turns in the round they open, in the write that opens it", async () => {
    const everyEnemy = t.forEachUnit("enemies", t.changeTurns("unit", "lost"));
    addPassive(foe, "roundEnd", { after: [everyEnemy, t.changeTurns("self", "extra")] });
    await ask("nextRound");
    expect(written).toHaveLength(1);
    expect(fight.system.turn).toMatchObject({ extra: [foe.uuid], lost: [hero.uuid, mate.uuid] });
    expect([fight.choosingSide, fight.unitsToGo]).toEqual(["hostile", [foe.uuid]]);
    await expect(take(heroIn)).rejects.toMatchObject(refusal("Blocked.lostTurn"));
  });

  it("start the turn of a unit that loses its next one, or gets one more", async () => {
    addPassive(hero, "turnStart", { after: [t.changeTurns("self", "extra")] }, { times: 1, per: "round" });
    await take(heroIn);
    expect(fight.system.turn).toMatchObject({ acting: hero.uuid, extra: [hero.uuid] });
    for (const one of [foeIn, mateIn]) {
      await ask("endTurn");
      await take(one);
    }
    await ask("endTurn");
    expect([fight.system.round, fight.unitsToGo]).toEqual([1, [hero.uuid]]);
    // It starts anew, and the card is used up for this round.
    await take(heroIn);
    expect(fight.system.turn).toMatchObject({ acting: hero.uuid, extra: [hero.uuid] });
    await ask("endTurn");
    expect(fight.system.round).toBe(2);
  });

  it("are used by nobody", () => {
    const item = addPassive(hero, "turnStart", moreStrike);
    expect(mayActNow(unitOfCombatant(heroIn), item)).toMatchObject(refusal("FiresAlone"));
  });
});

describe("a condition that lasts for a time", () => {
  const effect = (id, lasts) => ({
    ...{ id, active: true, statuses: new Set([id]), apply: applyTo },
    flags: { "animaprime-reboot": { ...(lasts && { lasts }) } },
    toObject: () => ({ _id: id }),
  });
  const left = (actor) =>
    Object.fromEntries(actor.effects.map(({ id, flags }) => [id, flags["animaprime-reboot"].lasts ?? null]));
  const markOf = (actor, round = 1) => `f ${round} ${actor.uuid}`;
  const settle = () => ask("settleFight", GM, { combat: fight.uuid });
  beforeEach(async () => {
    await ask("startFight");
    written.length = 0;
  });

  it("ends with the turns of its bearer, not with those of others, in the write that ends the turn", async () => {
    hero.effects = [effect("dazed", { turns: 1 }), effect("hexed", { turns: 2 }), effect("marked")];
    foe.effects = [effect("dazed", { turns: 1 })];
    await take(heroIn);
    expect(Object.keys(left(hero))).toEqual(["dazed", "hexed", "marked"]);
    written.length = 0;
    await ask("endTurn", PLAYER);
    expect(written).toHaveLength(1);
    expect(left(hero)).toEqual({ hexed: { turns: 1, last: markOf(hero) }, marked: null });
    expect(left(foe)).toEqual({ dazed: { turns: 1 } });
  });

  it("counts a turn once, also when it is cancelled after its end and ends again", async () => {
    hero.effects = [effect("hexed", { turns: 2 })];
    await take(heroIn);
    await ask("endTurn");
    await ask("cancelTurn");
    await ask("endTurn");
    expect(left(hero)).toEqual({ hexed: { turns: 1, last: markOf(hero) } });
    await ask("nextRound");
    await take(heroIn);
    // A turn that is taken back has not ended.
    await ask("cancelTurn");
    expect(Object.keys(left(hero))).toEqual(["hexed"]);
    await take(heroIn);
    await ask("endTurn");
    expect(left(hero)).toEqual({});
  });

  it("does not count the turn it was given in", async () => {
    await take(heroIn);
    hero.effects = [effect("dazed", { turns: 1, last: fight.turnOf().mark })];
    await ask("endTurn");
    expect(Object.keys(left(hero))).toEqual(["dazed"]);
    await ask("nextRound");
    await take(heroIn);
    await ask("endTurn");
    expect(left(hero)).toEqual({});
  });

  it("ends with the round, for all who take part, whoever closes it", async () => {
    for (const actor of [hero, foe]) actor.effects = [effect("dazed", { rounds: 1 }), effect("hexed", { rounds: 2 })];
    mate.effects = [effect("marked", { turns: 1 })];
    // Its player has taken it out, which takes it out of nothing.
    fight.combatants.splice(fight.combatants.indexOf(foeIn), 1);
    await ask("nextRound");
    for (const actor of [hero, foe]) expect(left(actor)).toEqual({ hexed: { rounds: 1 } });
    expect(left(mate)).toEqual({ marked: { turns: 1 } });
    await ask("nextRound");
    for (const actor of [hero, foe]) expect(left(actor)).toEqual({});
  });

  it("does not end one that ends by its roll, whatever time it holds", async () => {
    const mixed = { ...effect("marked", { rounds: 1 }), statuses: new Set(["marked", "poisoned"]) };
    hero.effects = [effect("burning", { turns: 1 }), effect("bleeding", { rounds: 1 }), mixed];
    foe.effects = [effect("poisoned", { rounds: 1 }), effect("dazed", { rounds: 1 })];
    const all = left(hero);
    await take(heroIn);
    await ask("endTurn");
    await ask("nextRound");
    expect(left(hero)).toEqual(all);
    expect(Object.keys(left(foe))).toEqual(["poisoned"]);
  });

  it("counts the turn that a closed round cuts short", async () => {
    hero.effects = [effect("dazed", { turns: 1 }), effect("hexed", { rounds: 1 })];
    await take(heroIn);
    await ask("nextRound");
    expect(left(hero)).toEqual({});
  });

  it("counts a turn that ends because its unit was hidden or taken out, once", async () => {
    hero.effects = [effect("hexed", { turns: 2 })];
    await take(heroIn);
    heroIn.hidden = true;
    await settle();
    expect(left(hero)).toEqual({ hexed: { turns: 1, last: markOf(hero) } });
    await settle();
    await ask("nextRound");
    expect(left(hero)).toEqual({ hexed: { turns: 1, last: markOf(hero) } });
    heroIn.hidden = false;
    await take(heroIn);
    fight.combatants.splice(fight.combatants.indexOf(heroIn), 1);
    await settle();
    expect(left(hero)).toEqual({});
  });

  it("goes on without a unit that is gone", async () => {
    await take(heroIn);
    documents.delete(hero.uuid);
    fight.combatants.splice(fight.combatants.indexOf(heroIn), 1);
    heroIn.token.actor = heroIn.actor = heroIn.token.baseActor = null;
    await settle();
    expect(fight.choosingSide).toBe("hostile");
    await ask("nextRound");
    expect(fight.system.round).toBe(2);
  });

  it("is left alone when it is switched off, comes from elsewhere or is damaged", async () => {
    const off = { ...effect("dazed", { rounds: 1 }), active: false };
    hero.effects = [off, effect("hexed", { rounds: "1" }), effect("marked", { rounds: 0 })];
    await ask("nextRound");
    expect(hero.effects).toHaveLength(3);
  });

  it("does not stop a GM from starting again with nothing but what is stored", async () => {
    hero.effects = [effect("hexed", { turns: 2 })];
    await take(heroIn);
    await ask("endTurn");
    vi.resetModules();
    const fresh = await import("../../src/net/fight.mjs");
    const onNewPage = (query, data) =>
      fresh.fightQueries[query](data ?? seen(), { user: { id: "gm2", isGM: true }, requestId: nextId() });
    await onNewPage("cancelTurn");
    await onNewPage("endTurn");
    expect(left(hero)).toEqual({ hexed: { turns: 1, last: markOf(hero) } });
    await onNewPage("nextRound");
    await onNewPage("takeTurn", { combatant: heroIn.uuid });
    await onNewPage("endTurn");
    expect(left(hero)).toEqual({});
  });

  it("counts every turn of a unit that has several, and those it loses", async () => {
    hero.system.turns = 2;
    hero.effects = [effect("hexed", { turns: 5 })];
    foe.effects = [effect("hexed", { turns: 3 }), effect("dazed", { turns: 1 }), effect("marked", { rounds: 2 })];
    mate.effects = [effect("hexed", { turns: 3 })];
    foe.system.turns = 3;
    fight.system.turn.lost = [foe.uuid, mate.uuid, foe.uuid];
    await take(heroIn);
    await ask("endTurn");
    expect(left(hero)).toEqual({ hexed: { turns: 4, last: markOf(hero) } });
    await take(foeIn);
    await ask("endTurn");
    expect(left(foe)).toMatchObject({ hexed: { turns: 2 }, marked: { rounds: 2 } });
    await take(heroIn);
    expect(fight.turnOf().mark).toBe(`${markOf(hero)}#2`);
    written.length = 0;
    // Its second turn, the one the mate has lost and the two of the foe end in one write.
    await ask("endTurn");
    expect(written).toHaveLength(1);
    expect(fight.system).toMatchObject({ round: 2, turn: { lost: [] } });
    expect(left(hero)).toMatchObject({ hexed: { turns: 3 } });
    expect(left(mate)).toMatchObject({ hexed: { turns: 2 } });
    expect(left(foe)).toEqual({ marked: { rounds: 1 } });
  });

  it("ends with the last turn and a lost one of the same unit, once", async () => {
    hero.system.turns = 2;
    hero.effects = [effect("hexed", { turns: 3 }), effect("dazed", { turns: 2 })];
    fight.system.turn.lost = [hero.uuid];
    foeIn.defeated = mateIn.defeated = true;
    await take(heroIn);
    await ask("endTurn");
    expect(fight.system.round).toBe(2);
    expect(left(hero)).toMatchObject({ hexed: { turns: 1 } });
    expect(Object.keys(left(hero))).toEqual(["hexed"]);
  });

  it("that a card gives as the round ends lasts through the next one", async () => {
    const { n, script, condition } = t;
    const again = { ...condition("self", "add", "dazed"), lasts: "rounds", length: n(1) };
    const system = {
      ...{ fires: "roundEnd", useLimit: { times: null, per: "fight" }, cost: 0 },
      script: script({ after: [again] }),
    };
    hero.items.push({ uuid: "Item.x", name: "x", img: "", type: "extra", sort: 0, system, _source: { system } });
    vi.stubGlobal("CONST", { ACTIVE_EFFECT_SHOW_ICON: { ALWAYS: 2 } });
    globalThis.CONFIG.statusEffects = { dazed: { name: "Dazed", img: "" } };
    hero.effects = [effect("dazed", { rounds: 1 })];
    await ask("nextRound");
    // The old one went, once, and the new one was not counted.
    const { others } = written.at(-1);
    const effects = others.filter(({ documentName }) => documentName === "ActiveEffect");
    expect(effects.map(({ action, ids }) => [action, ids])).toEqual([
      ["delete", ["dazed"]],
      ["create", undefined],
    ]);
    expect(effects[1].data[0].flags).toEqual({ "animaprime-reboot": { lasts: { rounds: 1 } } });
  });
});

describe("using a card in a fight", () => {
  const card = (actor, type = "power", times = null, per = "turn") => ({
    ...{ uuid: `${actor.uuid}.Item.${type}`, name: type, type, system: { useLimit: { times, per } } },
  });
  const unit = (combatant) => unitOfCombatant(combatant);
  const may = (combatant, item) => mayActNow(unit(combatant), item);
  const use = (combatant, item) => {
    expect(may(combatant, item)).toBeNull();
    for (const { document, update } of recordUse(unit(combatant), item)) document.apply(update);
  };

  it("needs the turn, a reaction only that somebody has it", async () => {
    await ask("startFight");
    expect(may(heroIn, card(hero))).toEqual(refusal("NobodyActs"));
    expect(may(heroIn, card(hero, "reaction"))).toEqual(refusal("NobodyActs"));
    await take(mateIn);
    expect(may(heroIn, card(hero))).toEqual(refusal("SomebodyElse"));
    expect(may(heroIn, card(hero, "reaction"))).toBeNull();
    expect(may(mateIn, card(mate))).toBeNull();
  });

  it("needs a fight that has begun, and the unit in it", async () => {
    expect(may(heroIn, card(hero, "reaction"))).toEqual(refusal("NoFight"));
    await ask("startFight");
    const bystander = addActor("bystander", "character");
    const being = { id: bystander.uuid, actor: bystander };
    expect(mayActNow(being, card(bystander, "power", 1))).toEqual(refusal("NoFight"));
  });

  it("is not for the knocked out, by wounds or by either mark, not even in their own turn", async () => {
    await ask("startFight");
    await take(heroIn);
    const all = () => ["power", "reaction"].map((type) => may(heroIn, card(hero, type)));
    const refused = Array(2).fill(refusal("KnockedOut"));
    hero.system.isDefeated = true;
    expect(all()).toEqual(refused);
    hero.system.isDefeated = false;
    heroIn.defeated = true;
    expect(all()).toEqual(refused);
    heroIn.defeated = false;
    hero.effects = [{ id: "dead", active: true, statuses: new Set(["dead"]), flags: {} }];
    expect(all()).toEqual(refused);
    hero.effects = [];
    // The mark on somebody else.
    mateIn.defeated = true;
    expect(all()).toEqual([null, null]);
  });

  it("counts up to the limit", async () => {
    await ask("startFight");
    await take(heroIn);
    const [limited, reaction] = [card(hero, "power", 1, "fight"), card(mate, "reaction", 1, "round")];
    use(heroIn, limited);
    use(mateIn, reaction);
    const usedUp = { key: "ANIMAPRIME.Turn.UsedUp.fight", data: { name: "power", times: 1 } };
    expect(may(heroIn, limited)).toEqual(usedUp);
    await ask("endTurn");
    await take(foeIn);
    expect(may(mateIn, reaction)).toMatchObject({ key: "ANIMAPRIME.Turn.UsedUp.round" });
    await ask("nextRound");
    await take(mateIn);
    use(mateIn, reaction);
    await ask("nextRound");
    await take(heroIn);
    expect(may(heroIn, limited)).toEqual(usedUp);
    await ask("cancelTurn");
    expect(may(heroIn, limited)).toEqual(refusal("NobodyActs"));
    expect(fight.system.uses.filter(({ item }) => item === limited.uuid)).toHaveLength(1);
  });

  it("loses no use when what is cancelled is the choice of a side", async () => {
    await ask("startFight");
    await take(heroIn);
    use(heroIn, card(hero, "power", 1, "fight"));
    await ask("endTurn");
    const { uses } = fight.system;
    await ask("cancelTurn");
    expect(uses).toHaveLength(1);
    expect(fight.system.uses).toEqual(uses);
  });

  it("needs every fight the unit is in to let it, and counts in all of them", async () => {
    const limited = card(hero, "power", 1, "fight");
    await ask("startFight");
    await take(mateIn);
    const first = fight;
    // A second one, where the hero acts.
    const second = addFight("g");
    const heroInSecond = addCombatant(hero);
    await ask("startFight");
    // The text says why: the player sees a turn in progress.
    const several = refusal("SeveralFights");
    expect(may(heroIn, card(hero, "reaction"))).toEqual(several);
    await take(heroInSecond);
    expect(may(heroIn, limited)).toEqual(several);
    globalThis.game.combats.contents.reverse();
    expect(may(heroIn, limited)).toEqual(several);
    expect(may(mateIn, card(mate))).toBeNull();

    fight = first;
    await ask("endTurn");
    await ask("nextRound");
    await take(heroIn);
    use(heroIn, limited);
    expect([first, second].map(({ system }) => system.uses.length)).toEqual([1, 1]);
    expect(may(heroIn, limited)).toMatchObject({ key: "ANIMAPRIME.Turn.UsedUp.fight" });
  });

  it("knows a unit whose player has taken it out of the fight", async () => {
    const limited = card(hero, "power", 1, "fight");
    await ask("startFight");
    await take(heroIn);
    use(heroIn, limited);
    await ask("endTurn");
    await take(foeIn);
    const being = unit(heroIn);
    fight.combatants.splice(fight.combatants.indexOf(heroIn), 1);
    await ask("settleFight", GM, { combat: fight.uuid });
    expect(mayActNow(being, limited)).toEqual(refusal("SomebodyElse"));
    expect(mayActNow(being, card(hero, "reaction"))).toBeNull();
    // Back in and at turn, it still has used its card.
    const again = addCombatant(hero);
    await ask("endTurn");
    await ask("nextRound");
    await take(again);
    expect(may(again, limited)).toMatchObject({ key: "ANIMAPRIME.Turn.UsedUp.fight" });
  });

  it("is nothing for who has joined in this round, not even a reaction", async () => {
    await ask("startFight");
    const late = addActor("late", "character");
    const lateIn = addCombatant(late);
    await ask("settleFight", GM, { combat: fight.uuid });
    const cards = ["power", "reaction"].map((type) => card(late, type));
    const all = () => cards.map((item) => may(lateIn, item));
    const joined = refusal("Blocked.joined");
    expect(all()).toEqual([joined, joined]);
    await take(mateIn);
    expect(all()).toEqual([joined, joined]);
    expect(may(heroIn, card(hero, "reaction"))).toBeNull();
    await ask("nextRound");
    expect(all()).toEqual([refusal("NobodyActs"), refusal("NobodyActs")]);
    await take(mateIn);
    expect(all()).toEqual([refusal("SomebodyElse"), null]);
  });

  it("gives no second turn and no fresh limits to a token that its player makes another being", async () => {
    const limited = card(hero, "power", 1);
    await ask("startFight");
    await take(heroIn);
    use(heroIn, limited);
    const relink = unlink(heroIn);
    const out = refusal("Blocked.unknownCombatant");
    // In the turn it had, which is over with that.
    expect([may(heroIn, limited), may(heroIn, card(hero, "reaction"))]).toEqual([out, out]);
    expect(fight.actingUnit).toBeNull();
    await ask("settleFight", GM, { combat: fight.uuid });
    await take(foeIn);
    await ask("endTurn");
    expect(fight.unitsToGo).toEqual([mate.uuid]);
    await expect(take(heroIn, PLAYER)).rejects.toMatchObject(out);
    // Nor when the player takes the combatant out and adds it again.
    fight.combatants.splice(fight.combatants.indexOf(heroIn), 1);
    heroIn.id = "again";
    fight.combatants.push(heroIn);
    await ask("settleFight", GM, { combat: fight.uuid });
    await expect(take(heroIn, PLAYER)).rejects.toMatchObject(out);
    expect(may(heroIn, limited)).toEqual(out);
    // Nor with a copy that was not in the fight yet.
    const second = addCombatant(hero);
    unlink(second);
    expect(needsSettling(fight)).toBe(false);
    await expect(take(second, PLAYER)).rejects.toMatchObject(out);
    relink();
    await expect(take(heroIn, PLAYER)).rejects.toMatchObject(refusal("Blocked.alreadyActed"));
  });

  it("does not mind that a player joins another running fight and leaves it", async () => {
    await ask("startFight");
    await take(heroIn);
    const first = fight;
    addFight("g");
    addCombatant(foe);
    await ask("startFight");
    const joined = addCombatant(hero);
    await ask("settleFight", GM, { combat: fight.uuid });
    expect(may(heroIn, card(hero))).toBeNull();
    await expect(take(joined, PLAYER)).rejects.toMatchObject(refusal("Blocked.unknownCombatant"));
    fight.combatants.pop();
    expect(may(heroIn, card(hero))).toBeNull();
    fight = first;
    await ask("endTurn");
    expect(may(heroIn, card(hero))).toEqual(refusal("NobodyActs"));
  });

  it("lets a unit in when its other fight is over", async () => {
    await ask("startFight");
    const first = fight;
    addFight("g");
    addCombatant(foe);
    await ask("startFight");
    addCombatant(mate);
    const second = fight;
    expect(needsSettling(second)).toBe(false);
    fight = first;
    await ask("endFight");
    globalThis.game.combats.contents.shift();
    expect(needsSettling(second)).toBe(true);
    fight = second;
    await ask("settleFight", GM, { combat: fight.uuid });
    expect([fight.system.members, fight.system.turn.joined]).toEqual([[foe.uuid, mate.uuid], [mate.uuid]]);
    // It takes part here for the first time, with the dice of a beginning.
    expect([mate.system.actionDice, mate.system.chargeDice]).toEqual([2, 0]);
  });

  it("writes nothing down for a card without a limit that does not take the turn", async () => {
    await ask("startFight");
    await take(heroIn);
    expect(recordUse(unit(heroIn), { ...card(hero), type: "extra" }, "c")).toEqual([]);
  });
});

describe("the tracker", () => {
  it("lists who has acted first, then characters, allies, the hostile side and goals", async () => {
    const ally = addCombatant(addActor("pal", "ally"), { side: 1 });
    const goal = addCombatant(addActor("goal", "goal"));
    const late = addCombatant(addActor("late", "character"));
    await ask("startFight");
    await take(mateIn);
    await ask("endTurn");
    await take(foeIn);
    fight.turns = fight.combatants.contents;
    fight.prepareDerivedData();
    expect(fight.turns).toEqual([mateIn, foeIn, heroIn, late, ally, goal]);
    expect(fight.turns[fight.turn]).toBe(foeIn);
  });

  it("tells nobody that they are next, which only the side decides", () => {
    expect(fight.nextCombatant).toBeNull();
  });

  it("marks a combatant that players see, when the unit has a hidden one too", async () => {
    heroIn.hidden = true;
    const second = addCombatant(hero);
    await ask("startFight");
    await take(second);
    expect(fight.combatants.contents.sort(fight._sortCombatants)[fight.turn]).toBe(second);
  });

  it("shows players no unit whose token is hidden, characters aside", () => {
    for (const combatant of [heroIn, foeIn]) combatant.token.hidden = true;
    expect([heroIn.visible, foeIn.visible]).toEqual([true, false]);
    foeIn.isOwner = true;
    expect(foeIn.visible).toBe(true);
    heroIn.hidden = true;
    expect(heroIn.visible).toBe(false);
  });

  it("asks for each step with the fight as it is seen, and never writes itself", async () => {
    const asked = [];
    AnimaPrimeCombat.ask = async (query, data) => void asked.push([query, data]);
    for (const control of ["startCombat", "nextTurn", "previousTurn", "nextRound"]) await fight[control]();
    expect(asked).toEqual(["startFight", "endTurn", "cancelTurn", "nextRound"].map((query) => [query, seen()]));
    await fight.previousRound();
    await fight.rollInitiative(["c1"]);
    expect(asked).toHaveLength(4);
    expect(written).toHaveLength(0);
  });
});

it("every refusal of the turn order has a text in both languages", async () => {
  const source = fs.readFileSync("src/rules/turn-order.mjs", "utf8");
  const codes = [...source.matchAll(/(?:return|reject\(turn,) "(\w+)"/g)].map(([, code]) => code);
  const inTernary = [...source.matchAll(/\? "(\w+)" : null/g)].map(([, code]) => code);
  for (const lang of ["en", "pt-BR"]) {
    const { Turn } = JSON.parse(fs.readFileSync(`lang/${lang}.json`, "utf8")).ANIMAPRIME;
    for (const code of [...codes, ...inTernary]) expect(Turn[code] ?? Turn.Blocked[code], code).toBeTruthy();
  }
  expect(codes).toHaveLength(10);
});

it("every reason not to go back to a turn has a text in both languages", () => {
  const source = fs.readFileSync("src/rules/turn-record.mjs", "utf8");
  const codes = new Set([...source.matchAll(/(?:return|\?) "(\w+)"/g)].map(([, code]) => code));
  expect([...codes].sort()).toEqual(["gone", "hidden", "joined", "unknown"]);
  for (const lang of ["en", "pt-BR"]) {
    const { Rewind } = JSON.parse(fs.readFileSync(`lang/${lang}.json`, "utf8")).ANIMAPRIME.Turn;
    for (const code of codes) expect(Rewind[code], code).toBeTruthy();
  }
});

it("every query about fights is known to the page, to the GM's part and to the file that part loads", () => {
  for (const file of ["animaprime", "gm", "gm-fights"]) {
    const words = new Set(fs.readFileSync(`src/${file}.mjs`, "utf8").match(/\w+/g));
    expect(
      Object.keys(fightQueries).filter((name) => !words.has(name)),
      file,
    ).toEqual([]);
  }
});
