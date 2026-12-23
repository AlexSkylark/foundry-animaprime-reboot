import fs from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as t from "../scripting/helpers.mjs";
import {
  GM,
  addItem,
  ask,
  cardOf,
  expectRefusal,
  faces,
  fight,
  foe,
  hero,
  mate,
  play,
  scene,
  setUp,
  slash,
  step,
  take,
  tokens,
  use,
  written,
} from "./play-world.mjs";

// What only a GM may write, on an unlinked token, after a player wrote it (WP-022b). The server lets that pass, as seen with
// its own classes: what is left is this check, on the GM's client, where it would act on it.

const { isTrusted } = await import("../../src/net/gm-only.mjs");
const { inDoubt, isSame } = await import("../../src/documents/trust.mjs");
const { turnUnits } = await import("../../src/documents/units.mjs");

const gain = (dice) => t.pool("self", "add", dice, "guard");
const evil = t.script({ after: [gain(9)] });
const doubts = [];
let unit;
let claw;

/** As an update from the console: only what the token holds changes, not the card of its actor. */
const forge = (card, values) => Object.assign(card.system, values);
const refused = (card) => ["GMOnly.Refused", { name: card.name }];
const record = (id, place, values) => {
  const entries = Object.entries(values).map(([field, value]) => [field, JSON.stringify(value)]);
  scene.flags = { "animaprime-reboot": { approved: { [id]: { [place]: Object.fromEntries(entries) } } } };
};

beforeEach(async () => {
  await setUp();
  scene.flags = {};
  scene.testUserPermission = (user, level) => user.isGM || level !== "OWNER";
  doubts.length = 0;
  vi.stubGlobal("Hooks", { callAll: (name, document, isAsked) => doubts.push([name, document, isAsked]) });
  await ask("endTurn", { combat: fight.uuid, step: fight.system.step }, { as: GM });
  await take(tokens.a1);
  unit = tokens.a1;
  claw = addItem(unit.actor, "Claw", "strike", { slots: { after: [gain(1)] } });
  written.length = 0;
});

describe("a card of an unlinked token", () => {
  it("is used while it is as on the actor it was made from", async () => {
    await use(claw, { unit, targets: [tokens.h1], as: GM });
    expect([unit.actor.system.guardDice, doubts]).toEqual([1, []]);
  });

  it.each([
    ["script", evil],
    ["raisesFallen", true],
    ["costing", { added: [] }],
    ["scriptAfterResolve", "x"],
  ])("is refused with another %s, even to a GM, and the GM is told", async (field, value) => {
    forge(claw, { [field]: value });
    await expectRefusal(use(claw, { unit, targets: [tokens.h1], as: GM }), ...refused(claw));
    await expectRefusal(use(claw, { unit, targets: [tokens.h1], as: GM, open: true }), ...refused(claw));
    expect(doubts).toEqual(Array(2).fill(["animaprime-reboot.inDoubt", claw, true]));
    expect([unit.actor.system.guardDice, unit.actor.system.chargeDice]).toEqual([0, 6]);
  });

  it("is refused when a player took its script away", async () => {
    forge(claw, { script: t.script() });
    await expectRefusal(use(claw, { unit, targets: [tokens.h1], as: GM }), ...refused(claw));
  });

  it.each(["basicManeuver", "raisesFallen"])("knows %s on a maneuver", (field) => {
    const move = addItem(unit.actor, "Move", "maneuver", { basicManeuver: false, raisesFallen: false });
    forge(move, { [field]: true });
    expect(inDoubt(move)).toEqual([field]);
  });

  it("does not mind what its owner may change", async () => {
    forge(claw, { cost: 1, description: "x" });
    await use(claw, { unit, targets: [tokens.h1], as: GM });
    expect(unit.actor.system.chargeDice).toBe(5);
  });

  describe("that a player made or that the actor has lost", () => {
    beforeEach(() => {
      foe.items.originals.delete(claw.id);
      const empty = { script: t.script(), costing: undefined };
      claw.system.schema = {
        fields: Object.fromEntries(
          Object.entries(empty).map(([field, value]) => [field, { getInitialValue: () => value }]),
        ),
      };
    });

    it("is good without a script", () => {
      forge(claw, { script: t.script() });
      expect(isTrusted(claw)).toBe(true);
    });

    it("and in doubt with one", () => expect(inDoubt(claw)).toEqual(["script"]));

    it("so is one that has another type there", () => {
      foe.items.originals.set(claw.id, { type: "skill", _source: { system: { script: claw.system.script } } });
      expect(inDoubt(claw)).toEqual(["script"]);
    });
  });
});

describe("what a GM approved", () => {
  beforeEach(() => forge(claw, { script: evil }));

  it("is good for this token and this card", async () => {
    record(unit.id, claw.id, { script: evil });
    await use(claw, { unit, targets: [tokens.h1], as: GM });
    expect(unit.actor.system.guardDice).toBe(9);
  });

  it("whatever the order of its keys", () => {
    record(unit.id, claw.id, { script: Object.fromEntries(Object.entries(evil).toReversed()) });
    expect(inDoubt(claw)).toEqual([]);
  });

  it.each([
    ["another value", () => record(unit.id, claw.id, { script: t.script({ after: [gain(8)] }) })],
    ["another token", () => record("a2", claw.id, { script: evil })],
    ["another card", () => record(unit.id, "Slash", { script: evil })],
    ["another field", () => record(unit.id, claw.id, { costing: evil })],
    ["one taken back", () => (scene.flags = { "animaprime-reboot": { approved: { a1: { Claw: { script: "" } } } } })],
  ])("is not good for %s", async (_what, write) => {
    write();
    await expectRefusal(use(claw, { unit, targets: [tokens.h1], as: GM }), ...refused(claw));
  });

  it("does not count on a scene that a player may write to", () => {
    record(unit.id, claw.id, { script: evil });
    scene.testUserPermission = () => true;
    expect(inDoubt(claw)).toEqual(["script"]);
  });
});

describe("the other ways a card gets to act", () => {
  it("a boost: armed, or forged once it is", async () => {
    const rage = addItem(unit.actor, "Rage", "boost", { actionTypes: ["strike"] });
    forge(rage, { script: evil });
    await expectRefusal(use(rage, { unit, as: GM }), ...refused(rage));
    forge(rage, { script: t.script() });
    await use(rage, { unit, as: GM });
    forge(rage, { script: evil });
    await expectRefusal(use(claw, { unit, targets: [tokens.h1], as: GM }), ...refused(rage));
  });

  it("a card that waits for its choice", async () => {
    const aim = addItem(unit.actor, "Aim", "strike", { cost: 2, slots: { before: [t.changeRoll("dice", 1)] } });
    const opened = await use(aim, { unit, targets: [tokens.h1], open: true, as: GM });
    const good = aim.system.script;
    forge(aim, { script: { ...good, after: evil.after } });
    const choose = () => ask("useAction", { message: opened.message, targets: [{}] }, { as: GM });
    await expectRefusal(choose(), ...refused(aim));
    expect(cardOf(opened).system.state).toBe("choosing");
    forge(aim, { script: good });
    expect(await choose()).toMatchObject({ state: "committed" });
  });

  it("a card that waits for its commit, which can be repeated once it is done", async () => {
    for (const one of [unit.actor, tokens.a2.actor, foe]) one.type = "character";
    unit.actor.system.reroll = 1;
    const { message } = await use(claw, { unit, targets: [tokens.h1], as: GM });
    const good = claw.system.script;
    const commit = () => ask("commitCard", { message, rerolls: 0 }, { as: GM });
    expect(cardOf({ message }).system.state).toBe("pending");
    forge(claw, { script: evil });
    await expectRefusal(commit(), ...refused(claw));
    forge(claw, { script: good });
    await commit();
    forge(claw, { script: evil });
    expect(await commit()).toMatchObject({ state: "committed" });
    expect(unit.actor.system.guardDice).toBe(1);
  });

  it("a card that fires by itself does not, and nothing else is held up", async () => {
    const spite = addItem(unit.actor, "Spite", "power", { fires: "", slots: {} });
    forge(spite, { fires: "wounded", script: evil });
    await ask("endTurn", { combat: fight.uuid, step: fight.system.step }, { as: GM });
    await take(tokens.m1);
    unit.actor.system.defense = 0;
    faces.push(...Array(12).fill(6));
    await play(addItem(mate, "Jab", "strike"), { unit: tokens.m1, targets: [unit], as: GM });
    expect(unit.actor.system.health.value).toBeGreaterThan(0);
    expect(unit.actor.system.guardDice).toBe(0);
    expect(doubts[0]).toEqual(["animaprime-reboot.inDoubt", spite, false]);
  });
});

it("a linked actor and its cards are never in doubt: the server guards them", () => {
  forge(slash, { script: evil });
  Object.assign(hero.system, { enableEdit: true });
  expect([isTrusted(slash), isTrusted(hero)]).toEqual([true, true]);
});

it("an actor is in doubt by what is its own", () => {
  unit.actor.system.enableEdit = true;
  expect(inDoubt(unit.actor)).toEqual(["enableEdit"]);
  record(unit.id, "actor", { enableEdit: true });
  expect(inDoubt(unit.actor)).toEqual([]);
});

describe("turns that a player gave their own token (WP-027b)", () => {
  const forgeTurns = (turns) => (unit.actor.system.turns = turns);
  const turnsOf = (actor) => turnUnits(fight).find(({ id }) => id === actor.uuid).turns;
  /** The turns it gets when everybody goes on taking theirs until the round is over. */
  async function turnsTaken() {
    let taken = 1;
    await step("endTurn");
    for (let left = 20; fight.system.round === 1; left--) {
      if (!left) throw new Error("The round does not end");
      const [id] = fight.unitsToGo.toSorted((a, b) => (b === unit.actor.uuid) - (a === unit.actor.uuid));
      if (id === unit.actor.uuid) taken++;
      await take(Object.values(tokens).find(({ actor }) => actor.uuid === id));
      await step("endTurn");
    }
    return taken;
  }

  beforeEach(() => {
    for (const { actor } of Object.values(tokens)) actor.system.turns = 1;
    foe.system.turns = 1;
  });

  it("do not count: those of its actor do, and nothing is refused", async () => {
    forgeTurns(5);
    expect([turnsOf(unit.actor), inDoubt(unit.actor)]).toEqual([1, ["turns"]]);
    expect(await turnsTaken()).toBe(1);
  });

  it("count once a GM approved them, or gave them to the actor", async () => {
    forgeTurns(3);
    record(unit.id, "actor", { turns: 3 });
    expect(await turnsTaken()).toBe(3);
    scene.flags = {};
    foe.system.turns = 3;
    expect(turnsOf(unit.actor)).toBe(3);
  });

  it("are read the same on a player's page", () => {
    forgeTurns(5);
    const here = JSON.stringify(turnUnits(fight));
    globalThis.game.user = { id: "player", isGM: false };
    expect(JSON.stringify(turnUnits(fight))).toBe(here);
    record(unit.id, "actor", { turns: 5 });
    expect(turnsOf(unit.actor)).toBe(5);
  });

  it("are asked about after each step, quietly, and not for another field, by looking, or by a request that fails", async () => {
    unit.actor.system.enableEdit = true;
    turnUnits(fight);
    await step("endTurn");
    expect(doubts).toEqual([]);
    forgeTurns(5);
    await take(tokens.m1);
    const asked = ["animaprime-reboot.inDoubt", unit.actor, false];
    expect(doubts).toEqual([asked]);
    await step("endTurn");
    expect(doubts).toEqual([asked, asked]);
    await expect(ask("endTurn", { combat: fight.uuid, step: "old" }, { as: GM })).rejects.toThrow();
    expect(doubts).toHaveLength(2);
    // As a fight begins too.
    fight.system.round = 0;
    await ask("startFight", { combat: fight.uuid, step: fight.system.step }, { as: GM });
    expect(doubts).toHaveLength(3);
  });

  it("keep nobody from restoring the basic actions, which another field is about", () => {
    forgeTurns(5);
    expect([isTrusted(unit.actor, { field: "enableEdit" }), doubts]).toEqual([true, []]);
  });
});

it("compares values all the way down", () => {
  const value = { a: [1, { b: null }], c: "x" };
  expect(isSame(value, structuredClone(value))).toBe(true);
  for (const other of [{ ...value, c: "y" }, { ...value, d: 1 }, { a: [1, { b: 0 }], c: "x" }, { a: value.a }, null, 1])
    expect(isSame(value, other)).toBe(false);
  expect([isSame([], {}), isSame(null, {}), isSame(undefined, null)]).toEqual([false, false, false]);
});

it("the GM is told of every such field in words", () => {
  const read = (path) => JSON.parse(fs.readFileSync(new URL(`../../${path}`, import.meta.url), "utf8"));
  const types = Object.values(read("system.json").documentTypes).flatMap(Object.values);
  const fields = new Set(types.flatMap(({ gmOnlyFields = [] }) => gmOnlyFields));
  expect(new Set(Object.keys(read("lang/en.json").ANIMAPRIME.GMOnly.Field))).toEqual(fields);
});
