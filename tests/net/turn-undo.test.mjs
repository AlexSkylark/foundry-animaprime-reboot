import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { turnsTaken } from "../../src/rules/turn-record.mjs";
import { endTurn } from "../../src/rules/turn-order.mjs";
import { CAUSED_TRIGGERS } from "../../src/rules/triggers.mjs";
import { turnUnits } from "../../src/documents/units.mjs";
import * as t from "../scripting/helpers.mjs";
import {
  GM,
  OTHER,
  PLAYER,
  addActor,
  addEffect,
  addFight,
  addItem,
  addToken,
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
  setUp,
  slash,
  step,
  table,
  take,
  tokens,
  use,
  written,
} from "./play-world.mjs";
import { IDS, dealer, randomOf } from "./random-cards.mjs";

// Q70: the GM goes back to a turn of the round, and nothing is left of what came after its beginning.

beforeEach(setUp);
afterEach(() => vi.restoreAllMocks());

const messages = () => [...documents.values()].filter(({ documentName }) => documentName === "ChatMessage");
const copy = (value) => JSON.parse(JSON.stringify(value));
const sorted = (list) => [...list].sort();
/** All that a card or a turn may change, the cards in the chat apart. */
const state = (of = fight) => {
  const { system, combatants, round, turn } = of;
  const { side, acting, acted, joined, ...lists } = system.turn;
  return copy({
    actors: [...documents.values()]
      .filter(({ documentName }) => documentName === "Actor")
      .map((actor) => [
        ...[actor.uuid, { ...actor.system }],
        sorted(actor.effects.map(({ id, statuses, flags }) => JSON.stringify([id, sorted(statuses), flags]))),
      ]),
    ...{ round, turn, boosts: system.boosts, joined, side, acting, acted, defeated: combatants.map((c) => c.defeated) },
    uses: sorted(system.uses.map((one) => JSON.stringify(one))),
    // Without the limit of one action the tests empty it by hand.
    actions: table.hasOneAction && sorted(system.actions.map((one) => JSON.stringify(one))),
    ...Object.fromEntries(Object.entries(lists).map(([list, ids]) => [list, sorted(ids)])),
  });
};
const chat = () => new Map(messages().map(({ id, system }) => [id, copy(system)]));
const taken = (of = fight) => turnsTaken(of.system.timeline, of.system.turn.acted);
const rewind = (place, { of = fight, as = GM, at = of.system.step, id } = {}) =>
  ask("rewindTurn", { combat: of.uuid, step: at, place }, { as, id });

describe("going back to a turn", () => {
  const RAGE = "Rage";
  /** Hits whom it is aimed at. */
  let bite;
  let calm;
  beforeEach(() => {
    bite = addItem(tokens.a1.actor, "Bite", "strike", { cost: 1 });
    calm = state();
  });
  const end = () => step("endTurn");
  const settle = (touched = []) => ask("settleFight", { combat: fight.uuid, touched }, { as: GM });
  const hide = async (token, hidden = true) => {
    for (const one of fight.combatants) if (one.token.actor === token.actor) one.hidden = hidden;
    await settle();
  };
  const strike = (token, item, aim) => use(item, { unit: token, targets: [aim], as: GM });
  /** The hero strikes a1, a1 bites back, the mate has the turn. */
  async function three() {
    const cards = [await use(slash, { targets: [tokens.a1] })];
    await end();
    await take(tokens.a1);
    const second = state();
    cards.push(await strike(tokens.a1, bite, tokens.h1));
    await end();
    await take(tokens.m1);
    return { cards, second };
  }

  it("undoes it and all later ones, in one write, and its unit goes on at its beginning", async () => {
    const { cards, second } = await three();
    addEffect(mate, "dazed");
    const { length } = written;
    await rewind(1);
    expect(written).toHaveLength(length + 1);
    mate.effects = [];
    expect(state()).toEqual(second);
    expect(cards.map((one) => cardOf(one).system.state)).toEqual(["committed", "cancelled"]);
    expect(taken().map(({ id }) => id)).toEqual([hero.uuid, tokens.a1.actor.uuid]);
    await strike(tokens.a1, bite, tokens.h1);
    await rewind(0);
    expect(state()).toEqual(calm);
    expect(fight.actingUnit.id).toBe(hero.uuid);
  });

  it("lets the GM cancel that turn too, and the side choose somebody else", async () => {
    await three();
    await rewind(0);
    await step("cancelTurn");
    expect(fight.system.turn).toMatchObject({ acting: null, acted: [], side: "friendly" });
    expect(fight.unitsToGo).toEqual([hero.uuid, mate.uuid]);
    await take(tokens.m1);
    expect(taken()).toEqual([{ id: mate.uuid, start: expect.any(Number), acted: [mate.uuid] }]);
  });

  it("is for a GM, at the step they see, and once", async () => {
    await three();
    const after = state();
    await expectRefusal(rewind(0, { as: PLAYER }), "Turn.OnlyGM");
    await expectRefusal(rewind(0, { at: "old" }), "Turn.MovedOn");
    for (const place of [3, -1, "length", null, undefined]) await expectRefusal(rewind(place), "Turn.Rewind.unknown");
    expect(state()).toEqual(after);

    const [at, id] = [fight.system.step, newId()];
    await rewind(1, { at, id });
    const { length } = written;
    await rewind(1, { at, id });
    await loadGM();
    await rewind(1, { at, id });
    expect(written).toHaveLength(length);
    await expectRefusal(rewind(0, { at }), "Turn.MovedOn");
    await expectRefusal(rewind(1, { as: OTHER }), "Turn.OnlyGM");
  });

  it("gives the same dice for the same cards, those of later turns too, whatever the page has forgotten", async () => {
    const says = (answer) => cardOf(answer).system.targets.map((target) => target.faces);
    faces.push(1, 6, 2, 3, 4, 4);
    const { cards } = await three();
    cards.push(await strike(tokens.m1, addItem(mate, "Slash", "strike"), tokens.a2));
    const first = cards.map(says);
    expect(first.flat(2)).toEqual([1, 6, 2, 3, 4, 4]);
    await rewind(0);
    await loadGM();
    faces.splice(0, faces.length, ...Array(20).fill(5));
    const again = [await use(slash, { targets: [tokens.a1] })];
    await end();
    await take(tokens.a1);
    again.push(await strike(tokens.a1, bite, tokens.h1));
    await end();
    await take(tokens.m1);
    again.push(await strike(tokens.m1, mate.items.at(-1), tokens.a2));
    expect(again.map(says)).toEqual(first);
  });

  it("leaves what was changed by hand", async () => {
    await three();
    const foe = tokens.a1.actor;
    foe.system.threatDice += 4;
    hero.system.edgeDice = 7;
    const marked = addEffect(hero, "marked");
    await rewind(0);
    expect([foe.system.threatDice, hero.system.edgeDice]).toEqual([4, 7]);
    expect(hero.effects).toEqual([marked]);
  });

  it("undoes start and end of later turns, whose dice come again, and keeps the start of its own", async () => {
    const poison = (actor) => ["burning", "doomed"].forEach((id) => addEffect(actor, id));
    poison(tokens.a1.actor);
    poison(mate);
    addItem(mate, RAGE, "reaction", {
      ...{ fires: "turnStart", slots: { after: [t.rollDice(2, 6), t.pool("self", "add", t.total, "edge")] } },
    });
    // It ends with the turn of its bearer.
    addEffect(tokens.a1.actor, "shielded");
    tokens.a1.actor.effects.at(-1).flags["animaprime-reboot"] = { lasts: { turns: 1 } };
    const conditions = () =>
      messages()
        .filter(({ type }) => type === "condition")
        .map(({ system }) => [system.state, system.conditions.map(({ face }) => face)]);
    const began = async (token) => {
      await take(token);
      return state();
    };
    await end();
    faces.push(2);
    const second = await began(tokens.a1);
    await end();
    expect([...tokens.a1.actor.statuses]).not.toContain("shielded");
    faces.push(1, 5, 6);
    const third = await began(tokens.m1);
    expect(mate.system.edgeDice).toBe(11);

    await rewind(1);
    expect(state()).toEqual(second);
    expect(mate.system).toMatchObject({ edgeDice: 0, threatDice: 0 });
    expect(conditions().map(([how]) => how)).toEqual(["committed", "cancelled"]);
    await end();
    faces.splice(0, faces.length, 6, 6, 6, 6, 6, 6);
    const again = await began(tokens.m1);
    const numbers = ({ actors }) => actors.map(([id, system]) => [id, system]);
    expect(numbers(again)).toEqual(numbers(third));
    expect(conditions()[2][1]).toEqual(conditions()[1][1]);
    // Cancelling is no going back: the start stays, and does not come again (Q22).
    await step("cancelTurn");
    await take(tokens.m1);
    expect(mate.system.edgeDice).toBe(11);
    expect(conditions()).toHaveLength(3);
  });

  it("arms no boost that was given back at the end of a turn", async () => {
    const before = state();
    const answer = await use(power);
    await end();
    expect([hero.system.chargeDice, cardOf(answer).system.state]).toEqual([6, "cancelled"]);
    await rewind(0);
    expect(state()).toEqual(before);
    expect(cardOf(answer).system.state).toBe("cancelled");
    expect(await use(power)).toMatchObject({ state: "pending" });
  });

  it("lets a card of an earlier turn wait again that was rolled again and committed since, with the same dice", async () => {
    hero.type = "vehicle";
    hero.system.reroll = 3;
    slash.system.script = t.script({ after: [t.rollDice(1, 8), t.pool("self", "add", 1, "guard")] });
    faces.push(1, 2, 3, 4, 6, 6, 7);
    const answer = await use(slash, { targets: [tokens.a1] });
    const ask1 = (name, rerolls) => ask(name, { message: answer.message, rerolls }, { as: GM });
    await ask1("rerollCard", 0);
    await end();
    const waiting = copy(cardOf(answer).system);
    await take(tokens.a1);
    const then = state();
    await ask1("rerollCard", 1);
    await ask1("commitCard", 2);
    const committed = copy(cardOf(answer).system);
    expect(committed).toMatchObject({ state: "committed", rerolls: 2, targets: [{ faces: [6, 6] }] });
    expect(committed.scriptDice[0].faces).toEqual([7]);
    const later = state();

    // Cancelling the turn it was committed in leaves it: it is no card of that turn.
    await step("cancelTurn");
    expect(cardOf(answer).system).toEqual(committed);
    await take(tokens.a1);
    expect(state()).toEqual(later);
    await rewind(1);
    // The turn began anew, so what came between belongs to the one before.
    expect(cardOf(answer).system).toEqual(committed);

    await rewind(0);
    expect(cardOf(answer).system.state).toBe("cancelled");
    expect(state()).toMatchObject({ actors: calmActors() });
    // Once more, without the cancelled turn between.
    const second = await use(slash, { targets: [tokens.a1] });
    const ask2 = (name, rerolls) => ask(name, { message: second.message, rerolls }, { as: GM });
    await ask2("rerollCard", 0);
    await end();
    await take(tokens.a1);
    await ask2("rerollCard", 1);
    await ask2("commitCard", 2);
    expect(state().actors).toEqual(later.actors);
    await rewind(1);
    expect(state()).toEqual(then);
    const now = copy(cardOf(second).system);
    expect(now).toEqual(waiting);
    faces.splice(0, faces.length, 1, 1, 1, 1);
    await ask2("rerollCard", 1);
    await ask2("commitCard", 2);
    expect(copy(cardOf(second).system)).toEqual(committed);
  });
  const calmActors = () =>
    calm.actors.map(([id, system, effects]) => [id, id === hero.uuid ? { ...system, reroll: 3 } : system, effects]);

  it("undoes what a card of the round before did in it, and leaves that card waiting", async () => {
    hero.type = "vehicle";
    hero.system.reroll = 3;
    const answer = await use(slash, { targets: [tokens.a1] });
    await step("nextRound");
    await take(tokens.m1);
    const before = state();
    await ask("commitCard", { message: answer.message, rerolls: 0 }, { as: GM });
    expect(state()).not.toEqual(before);
    await rewind(0);
    expect(state()).toEqual(before);
    expect(cardOf(answer).system.state).toBe("pending");
  });

  describe("past a turn that was cancelled around a card of an earlier one", () => {
    const EARLIER = { flags: { "animaprime-reboot": { strength: 2, lasts: { turns: 3 } } } };
    let supported;
    let answer;
    let before;
    /** The hero's strike is accepted in the turn of a1, in which a card also ended what the hero was under. */
    beforeEach(async () => {
      hero.type = "vehicle";
      hero.system.reroll = 1;
      supported = addEffect(hero, "supported");
      Object.assign(supported.flags, copy(EARLIER.flags));
      before = state();
      answer = await use(slash, { targets: [tokens.a1] });
      await end();
      await take(tokens.a1);
      const drop = { slots: { after: [t.condition("target", "remove", "supported")] } };
      await strike(tokens.a1, addItem(tokens.a1.actor, "Drop", "extra", drop), tokens.h1);
      expect(hero.effects).toEqual([]);
      await ask("commitCard", { message: answer.message, rerolls: 0 }, { as: GM });
      await step("cancelTurn");
      expect(hero.effects.map(({ id }) => id)).toEqual([supported.id]);
    });

    it("keeps the condition that came back with the cancelling, as it was then", async () => {
      // The end of the hero's own turn has made it shorter.
      expect(hero.effects[0].flags["animaprime-reboot"].lasts).toMatchObject({ turns: 2 });
      const [effect] = hero.effects;
      await rewind(0);
      expect(state()).toEqual(before);
      expect(hero.effects).toEqual([effect]);
      expect(cardOf(answer).system.state).toBe("cancelled");
    });

    it("goes back turn by turn, too", async () => {
      await take(tokens.a1);
      await end();
      await take(tokens.m1);
      for (const place of [2, 1, 0]) await rewind(place);
      expect(state()).toEqual(before);
    });

    const flags = () => hero.effects[0].flags["animaprime-reboot"];

    it("keeps the strength that a GM has given it after it came back, and undoes what the turns did to its time", async () => {
      flags().strength = 5;
      await rewind(0);
      expect(hero.effects[0].id).toBe(supported.id);
      expect(flags()).toEqual({ strength: 5, lasts: { turns: 3 } });
    });

    it("keeps the time that a GM has given it", async () => {
      flags().lasts = { turns: 9 };
      await rewind(0);
      expect(flags()).toEqual({ strength: 2, lasts: { turns: 9 } });
    });

    it("undoes what later turns did to it, too", async () => {
      flags().strength = 5;
      // Another turn of the hero in this round makes it shorter once more.
      hero.system.turns = 2;
      await take(tokens.a1);
      await end();
      await take(tokens.h1);
      const { lasts } = copy(flags());
      await end();
      expect(flags().lasts.turns).toBe(lasts.turns - 1);
      await rewind(2);
      expect(flags()).toEqual({ strength: 5, lasts });
      await end();
      await rewind(0);
      expect(flags()).toEqual({ strength: 5, lasts: { turns: 3 } });
    });

    it("gives it back with the strength of the GM when a later card has ended it once more", async () => {
      flags().strength = 5;
      await take(tokens.a1);
      await strike(tokens.a1, tokens.a1.actor.items.at(-1), tokens.h1);
      expect(hero.effects).toEqual([]);
      await rewind(0);
      expect(hero.effects.map(({ id }) => id)).toEqual([supported.id]);
      expect(flags()).toEqual({ strength: 5, lasts: { turns: 3 } });
    });

    it("does not give a condition again that a GM has ended after it came back", async () => {
      hero.effects = [];
      await rewind(0);
      expect(hero.effects).toEqual([]);
    });
  });

  it.each([
    ["taken out", false],
    ["deleted with its token", true],
  ])("undoes what a card did whose unit was %s before this round began", async (_how, isGone) => {
    const { actor, baseActor } = tokens.a2;
    for (const one of [baseActor, tokens.a1.actor, actor]) one.type = "vehicle";
    actor.system.reroll = 1;
    const hit = addItem(actor, "Hit", "strike", { slots: { after: [t.pool("self", "add", 1, "guard")] } });
    await end();
    await take(tokens.a2);
    const answer = await strike(tokens.a2, hit, tokens.m1);
    await step("nextRound");
    const place = fight.combatants.findIndex(({ token }) => token === tokens.a2);
    fight.combatants.splice(place, 1);
    await settle([actor.uuid]);
    if (isGone) for (const uuid of [...documents.keys()]) if (uuid.startsWith(tokens.a2.uuid)) documents.delete(uuid);
    await take(tokens.m1);
    const then = state();
    faces.push(6, 6);
    await ask("commitCard", { message: answer.message, rerolls: 0 }, { as: GM });
    expect(mate.system.health.value).toBeGreaterThan(0);
    await rewind(0);
    expect(state()).toEqual(then);
    expect(cardOf(answer).system.state).toBe("pending");
  });

  it("leaves a skill check as it is, whenever it was made and accepted", async () => {
    hero.type = "vehicle";
    hero.system.reroll = 1;
    const check = () => ask("checkSkill", { unit: tokens.h1.uuid, item: null, difficulty: 3, help: false });
    const [one, two] = [await check(), await check()];
    expect(cardOf(one).system.state).toBe("pending");
    await end();
    await take(tokens.a1);
    await ask("commitCard", { message: one.message, rerolls: 0 });
    await rewind(1);
    await rewind(0);
    expect([one, two].map((answer) => cardOf(answer).system.state)).toEqual(["committed", "pending"]);
  });

  it("undoes what a card did after a GM had taken its unit out of the fight", async () => {
    mate.type = "vehicle";
    mate.system.reroll = 1;
    const hit = addItem(mate, "Slash", "strike");
    await end();
    await take(tokens.a1);
    await end();
    await take(tokens.m1);
    const answer = await strike(tokens.m1, hit, tokens.a1);
    const place = fight.combatants.findIndex(({ token }) => token === tokens.m1);
    fight.combatants.splice(place, 1);
    await settle([mate.uuid]);
    faces.push(6, 6);
    await ask("commitCard", { message: answer.message, rerolls: 0 }, { as: GM });
    expect(tokens.a1.actor.system.health.value).toBeGreaterThan(0);
    await rewind(1);
    expect(tokens.a1.actor.system.health.value).toBe(0);
    expect(cardOf(answer).system.state).toBe("cancelled");
  });

  it("undoes the turn it was taken up again, whole, unlike cancelling it", async () => {
    await use(slash, { targets: [tokens.a1] });
    await end();
    await step("cancelTurn");
    await use(addItem(hero, RAGE, "extra", { slots: { after: [t.pool("self", "add", 2, "edge")] } }));
    await rewind(0);
    expect(state()).toEqual(calm);
  });

  it("undoes a cancelled turn with what others did in it", async () => {
    hero.type = "vehicle";
    hero.system.reroll = 1;
    const answer = await use(slash, { targets: [tokens.a1] });
    await end();
    await take(tokens.a1);
    const before = state();
    // The bite gives a condition, which the late card then ends: cancelled, it must not come back.
    const give = addItem(tokens.a1.actor, "Hex", "extra", { slots: { after: [t.condition("self", "add", "hexed")] } });
    slash.system.script = t.script({ after: [t.forEach(t.condition("target", "remove", "hexed"))] });
    cardOf(answer).system.scripted = true;
    await use(give, { unit: tokens.a1, as: GM });
    expect([...tokens.a1.actor.statuses]).toEqual(["hexed"]);
    await ask("commitCard", { message: answer.message, rerolls: 0 }, { as: GM });
    expect([...tokens.a1.actor.statuses]).toEqual([]);
    await step("cancelTurn");
    expect([...tokens.a1.actor.statuses]).toEqual([]);
    expect(cardOf(answer).system.state).toBe("committed");
    await take(tokens.a1);
    await rewind(1);
    expect([...tokens.a1.actor.statuses]).toEqual([]);
    await rewind(0);
    expect(tokens.a1.actor.effects).toEqual([]);
    expect(before.actors.length).toBe(state().actors.length);
  });

  describe("when the units are others by now", () => {
    it("refuses one that is hidden until it is revealed, and goes past it to an earlier turn", async () => {
      await three();
      await hide(tokens.a1);
      await expectRefusal(rewind(1), "Turn.Rewind.hidden");
      expect(fight.rewindBlocker(1)).toBe("ANIMAPRIME.Turn.Rewind.hidden");
      expect([0, 2].map((place) => fight.rewindBlocker(place))).toEqual([null, null]);
      await hide(tokens.a1, false);
      await rewind(1);
      expect(fight.actingUnit.id).toBe(tokens.a1.actor.uuid);
      await hide(tokens.a1);
      expect(fight.actingUnit).toBeNull();
      await rewind(0);
      expect(fight.system.turn.acted).toEqual([hero.uuid]);
      expect(state().actors).toEqual(calm.actors);
    });

    it("refuses one that a GM has taken out, also when it is back as a new one, and goes past it", async () => {
      await three();
      const place = fight.combatants.findIndex(({ token }) => token === tokens.a1);
      const [own] = fight.combatants.splice(place, 1);
      const id = tokens.a1.actor.uuid;
      await settle([id]);
      await expectRefusal(rewind(1), "Turn.Rewind.gone");
      fight.combatants.push(own);
      await settle([id]);
      await expectRefusal(rewind(1), "Turn.Rewind.joined");
      await rewind(0);
      expect(fight.system.turn).toMatchObject({ acted: [hero.uuid], joined: [id] });
      expect(tokens.a1.actor.system.health.value).toBe(0);
    });

    it("keeps who joined since, with the pools it came with", async () => {
      await end();
      const wolf = addActor("wolf", "adversity");
      const token = addToken("w1", wolf);
      const combatant = { tokenId: token.id, token, actor: wolf, hidden: false, defeated: false, isDefeated: false };
      fight.combatants.push(asDocument("Combatant", `${fight.uuid}.Combatant.f9`, { ...combatant, parent: fight }));
      wolf.system.strikeDice = 3;
      // In the write that ends the turn of a unit that is hidden at that moment.
      await take(tokens.a1);
      for (const one of fight.combatants) if (one.token === tokens.a1) one.hidden = true;
      await settle([wolf.uuid]);
      const pools = copy(wolf.system);
      await rewind(0);
      expect(fight.system.turn).toMatchObject({ acting: hero.uuid, joined: [wolf.uuid] });
      expect(fight.system.members).toContain(wolf.uuid);
      expect(copy(wolf.system)).toEqual(pools);
    });

    it("goes on with the side a unit has now, and with one that was knocked out by hand", async () => {
      await three();
      tokens.a1.disposition = 1;
      for (const one of fight.combatants) if (one.token === tokens.a1) one.isDefeated = true;
      await rewind(1);
      expect(fight.system.turn).toMatchObject({ side: "friendly", acting: tokens.a1.actor.uuid });
      expect(fight.isInStep).toBe(true);
    });

    it("undoes what it can when a being is gone from the world", async () => {
      await three();
      for (const key of [...documents.keys()]) if (key.startsWith(tokens.a1.uuid)) documents.delete(key);
      await rewind(0);
      expect(state().actors.find(([id]) => id === hero.uuid)).toEqual(calm.actors.find(([id]) => id === hero.uuid));
    });
  });

  describe("in a round of which not all is on record", () => {
    it("refuses the turns before, whole, and allows those after", async () => {
      await three();
      fight.system.timeline = {};
      const before = state();
      for (const place of [0, 1, 2]) await expectRefusal(rewind(place), "Turn.Rewind.unknown");
      await end();
      await take(tokens.a2);
      const fourth = state();
      await strike(tokens.a2, addItem(tokens.a2.actor, "Bite", "strike"), tokens.h1);
      await expectRefusal(rewind(2), "Turn.Rewind.unknown");
      expect([0, 1, 2, 3].map((place) => fight.rewindBlocker(place) === null)).toEqual([false, false, false, true]);
      await rewind(3);
      expect(state()).toEqual(fourth);
      expect(state().acted).toEqual([...before.acted, tokens.a2.actor.uuid]);
    });

    it("never goes back to an earlier round, whose record is gone with it", async () => {
      await three();
      await step("nextRound");
      expect([fight.system.timeline, fight.system.rolls]).toEqual([{}, {}]);
      await expectRefusal(rewind(0), "Turn.Rewind.unknown");
      fight.system.round = 0;
      expect(fight.rewindBlocker(0)).toBe("ANIMAPRIME.Turn.NotBegun");
      await expectRefusal(rewind(0), "Turn.NotBegun");
    });
  });

  describe("of a unit in two fights", () => {
    let second;
    beforeEach(async () => {
      second = addFight("g", [tokens.h1, tokens.a2]);
      await ask("startFight", { combat: second.uuid, step: "" }, { as: GM });
      hero.system.strikeDice = 5;
      await take(tokens.h1, second);
    });

    it("undoes its cards in both, and moves only the one", async () => {
      const before = [state(), state(second)];
      await use(slash, { targets: [tokens.a1] });
      await end();
      await take(tokens.a1);
      await rewind(0);
      expect([state(), state(second)]).toEqual(before);
      expect(second.actingUnit.id).toBe(hero.uuid);
      // Undone once: the other one has nothing left to undo.
      await rewind(0, { of: second });
      expect([state(), state(second)]).toEqual(before);
      const dice = [fight, second].map(({ system }) => Object.values(system.rolls));
      expect(dice.map((all) => all.map(({ card }) => card))).toEqual([[""], [""]]);
    });

    it("undoes in both what followed in a later turn of one of them", async () => {
      hero.type = "vehicle";
      hero.system.reroll = 1;
      faces.push(3, 4, 6, 6);
      const answer = await use(slash, { targets: [tokens.a1] });
      await end();
      await take(tokens.a1);
      const before = [state(), state(second)];
      const { rolls } = copy(second.system);
      await ask("rerollCard", { message: answer.message, rerolls: 0 }, { as: GM });
      await ask("commitCard", { message: answer.message, rerolls: 1 }, { as: GM });
      await rewind(1);
      expect([state(), state(second)]).toEqual(before);
      expect(Object.keys(second.system.rolls)).toEqual(Object.keys(rolls));
      expect(Object.values(second.system.timeline).filter(({ card }) => card === cardOf(answer).id)).toHaveLength(1);
      await ask("rerollCard", { message: answer.message, rerolls: 0 }, { as: GM });
      expect(cardOf(answer).system.targets[0].faces).toEqual([6, 6]);
      await rewind(0, { of: second });
      expect(cardOf(answer).system.state).toBe("cancelled");
    });

    it("gives back no condition whose card was undone in the other, though only one knows that it ended", async () => {
      const lasting = { slots: { after: [t.condition("self", "add", "shielded")] } };
      const before = [state(), state(second)];
      const calmly = addEffect(hero, "supported");
      await use(addItem(hero, "Guard", "power", lasting));
      const given = hero.effects.at(-1);
      expect([...given.statuses]).toEqual(["shielded"]);
      given.flags["animaprime-reboot"] = { lasts: { turns: 1 } };
      calmly.flags["animaprime-reboot"] = { lasts: { turns: 1 } };
      await end();
      expect(hero.effects).toEqual([]);
      await rewind(0, { of: second });
      expect(hero.effects).toEqual([]);
      await rewind(0);
      // What was there before the card is there again.
      expect([...hero.statuses]).toEqual(["supported"]);
      hero.effects = [];
      expect([state(), state(second)]).toEqual(before);
    });

    it("gives back a condition from before the round that a turn of the other has ended", async () => {
      hero.type = "vehicle";
      hero.system.reroll = 1;
      const supported = addEffect(hero, "supported");
      const answer = await use(slash, { targets: [tokens.a1] });
      await end();
      await take(tokens.a1);
      const drop = { slots: { after: [t.condition("target", "remove", "supported")] } };
      await strike(tokens.a1, addItem(tokens.a1.actor, "Drop", "extra", drop), tokens.h1);
      await ask("commitCard", { message: answer.message, rerolls: 0 }, { as: GM });
      // It comes back, and that is on record in this fight only.
      await step("cancelTurn");
      hero.effects[0].flags["animaprime-reboot"] = { lasts: { turns: 1 } };
      await step("endTurn", second);
      expect(hero.effects).toEqual([]);
      await rewind(0);
      expect(hero.effects).toEqual([]);
      await rewind(0, { of: second });
      expect(hero.effects.map(({ id }) => id)).toEqual([supported.id]);
    });
  });

  it("sends of the round no more than its own entry and its own dice with each card", async () => {
    await three();
    const paths = () =>
      written
        .at(-1)
        .filter(({ documentName }) => documentName === "Combat")
        .flatMap(({ updates }) => updates.flatMap(Object.keys))
        .filter((path) => /timeline|rolls/.test(path));
    await strike(tokens.m1, addItem(mate, "Slash", "strike"), tokens.a2);
    const { timeline, rolls } = fight.system;
    expect(paths()).toEqual([
      `system.timeline.${Object.keys(timeline).at(-1)}`,
      `system.rolls.${Object.keys(rolls).at(-1)}`,
    ]);
  });

  it("asks the GM first, names whose turns are undone, and looks at the fight as it was then", async () => {
    await three();
    const asked = [];
    const confirm = vi.fn(async () => true);
    fight.constructor.ask = async (...request) => void asked.push(request);
    vi.stubGlobal("ui", { notifications: { warn: vi.fn() } });
    globalThis.foundry.applications = { api: { DialogV2: { confirm } } };
    globalThis.foundry.utils.escapeHTML = (text) => text.replaceAll("<", "&lt;");
    const { i18n } = globalThis.game;
    i18n.getListFormatter = () => new Intl.ListFormat("en");
    tokens.a1.name = "Wolf <1>";
    await fight.rewindTo(1);
    const [{ content }] = confirm.mock.calls[0];
    expect(content).toContain("<p>Wolf &lt;1> will be acting again");
    expect(content).toContain("The 2 turns of Wolf &lt;1> and mate m1 are undone");
    expect(asked).toEqual([["rewindTurn", { combat: fight.uuid, step: fight.system.step, place: 1 }]]);
    confirm.mockResolvedValue(false);
    await fight.rewindTo(1);
    await fight.rewindTo(9);
    expect(asked).toHaveLength(1);
    expect(globalThis.ui.notifications.warn.mock.calls.map(([key]) => key)).toEqual(["ANIMAPRIME.Turn.Rewind.unknown"]);

    // The turn of the one that acts starts over. Of who is gone from the fight the name is still known.
    confirm.mockClear();
    await fight.rewindTo(2);
    const goneId = fight.system.turn.acted[2];
    fight.combatants.splice(0, Infinity, ...fight.combatants.filter(({ token }) => token.actor.uuid !== goneId));
    await fight.rewindTo(1);
    const texts = confirm.mock.calls.map(([question]) => [question.window.title.split(".").at(-2), question.content]);
    expect(texts[0]).toEqual(["Restart", expect.stringContaining("mate m1 goes on acting")]);
    expect(texts[1]).toEqual(["Back", expect.stringContaining("The 2 turns of Wolf &lt;1> and mate m1 are undone")]);
  });
});

it("tells the GM when the question cannot be loaded, and asks for nothing", async () => {
  await step("endTurn");
  vi.doMock("../../src/documents/going-back.mjs", () => Promise.reject(new Error("Failed to fetch")));
  const error = vi.fn();
  vi.stubGlobal("ui", { notifications: { error } });
  const { length } = written;
  await fight.rewindTo(0);
  vi.doUnmock("../../src/documents/going-back.mjs");
  expect(error.mock.calls.map(([key]) => key)).toEqual(["ANIMAPRIME.Window.NotLoaded"]);
  expect(written).toHaveLength(length);
});

describe("random rounds", () => {
  const seen = {};
  const count = (what) => (seen[what] = (seen[what] ?? 0) + 1);

  const seeds = (length) => Array.from({ length }, (_, i) => i + 1);

  it.each([
    ...seeds(80).map((seed) => ["go back to any turn, and on again", seed, false]),
    ...seeds(40).map((seed) => ["go back to any turn, and leave what a GM changed in conditions", seed, true]),
  ])("%s: %i", async (_what, seed, isByHand) => {
    const random = randomOf(seed + (isByHand ? 5560 : 1000));
    const { one, slots } = dealer(random);
    const rolls = (many) => faces.splice(0, faces.length, ...Array.from({ length: many }, () => 1 + random(6)));
    table.hasOneAction = random(2) > 0;
    await step("cancelTurn");
    const units = [tokens.h1, tokens.m1, tokens.a1, tokens.a2];
    hero.system.turns = 2;
    const cards = new Map();
    for (const token of units) {
      const { actor, id } = token;
      Object.assign(actor.system, { threatDice: random(5), edgeDice: random(3), chargeDice: 25, strikeDice: 25 });
      actor.system.health.max = random(3) ? 40 : 3;
      if (random(2)) Object.assign(actor.type === "character" ? actor : {}, { type: "vehicle" });
      actor.system.reroll = 4;
      const types = ["strike", "maneuver", "power", "extra", "strike", "reaction", "boost"];
      cards.set(
        token,
        types.map((type, i) =>
          addItem(actor, `${id} ${i}`, type, {
            ...{ cost: random(3), slots: slots() },
            useLimit: { times: one([null, null, 2]), per: one(["turn", "round", "fight"]) },
          }),
        ),
      );
      for (const fires of ["turnStart", one(CAUSED_TRIGGERS)])
        if (random(2))
          addItem(actor, `${id} ${fires}`, "reaction", {
            ...{ fires, cost: random(2), raisesFallen: random(2) > 0 },
            useLimit: { times: one([null, 1, 2]), per: one(["turn", "round"]) },
            slots: { after: [...slots().after, t.rollDice(1, 6)] },
          });
      for (const status of IDS) if (!random(3)) addEffect(actor, status, random(3));
      if (random(2)) addEffect(actor, "poisoned");
      // Conditions that are there from the start, end by cards, and come back with cancelled turns.
      if (isByHand) {
        cards.get(token)[5] = addItem(actor, `${id} Drop`, "reaction", {
          slots: { after: [t.forEach(...IDS.map((status) => t.condition("target", "remove", status)))] },
        });
        for (const { flags } of actor.effects)
          flags["animaprime-reboot"] = {
            strength: 1 + random(3),
            ...(random(2) && { lasts: { turns: 2 + random(3) } }),
          };
      }
    }
    /** What a GM changed: in which effect, after how many deeds, and to what. */
    const byHand = [];
    const changeByHand = () => {
      const effect = one(one(units).actor.effects.filter(({ flags }) => flags["animaprime-reboot"]));
      if (!effect) return;
      const strength = 5 + random(90);
      effect.flags["animaprime-reboot"].strength = strength;
      byHand.push({ id: effect.id, after: done.length, strength });
    };

    /** By the number of the entry each turn begins with. */
    const snapshots = new Map();
    /** What was done, and what it gave: to do it again from any point. */
    const done = [];
    const answers = [];
    const tokenOf = (id) => units.find(({ actor }) => actor.uuid === id);
    const run = async (op) => {
      const { what, id, token, place, aim, card, choice } = op;
      if (what === "take") {
        const combatant = fight.combatants.find((c) => c.token === tokenOf(id));
        await ask("takeTurn", { combatant: combatant.uuid }, { as: GM });
        return null;
      }
      if (what === "step") {
        if (choice === "endTurn" && isLast()) return "last";
        await step(choice);
        return null;
      }
      if (what === "play") {
        const targets = cards.get(token)[place].type === "boost" ? [] : aim;
        const answer = await play(cards.get(token)[place], { unit: token, targets, as: GM }).catch(() => null);
        return answer && { answer, says: says(answer) };
      }
      const answer = answers[card];
      if (!answer) return null;
      const { rerolls } = cardOf(answer).system;
      const request = { message: answer.message, rerolls };
      const later = await ask(what === "commit" ? "commitCard" : "rerollCard", request, { as: GM }).catch(() => null);
      return later && { says: says(answer) };
    };
    const says = (answer) => {
      const { faces: own, targets, target, scriptDice, state: how, rerolls } = cardOf(answer).system;
      return copy([own ?? target?.faces ?? targets?.map((aimed) => aimed.faces), scriptDice, how, rerolls]);
    };
    const isLast = () =>
      endTurn(fight.system.turn, turnUnits(fight)).effects.some(({ type }) => type === "roundEnded") ||
      !fight.actingUnit;
    const act = async (op) => {
      if (isByHand && random(2)) changeByHand();
      const result = await run(op);
      if (result === "last") return false;
      answers[done.length] = result?.answer;
      done.push({ op, says: result?.says ?? null });
      if (result) count(op.what);
      if (op.what === "take")
        snapshots.set(taken().at(-1).start, { state: state(), chat: chat(), ops: done.length, answers: [...answers] });
      return true;
    };

    const targets = () => (random(2) ? [one(units)] : [tokens.a1, tokens.m1]);
    const deed = () => {
      const old = answers.flatMap((answer, i) => (answer && cardOf(answer).system.state === "pending" ? [i] : []));
      const kind = random(6);
      if (kind < 3 && old.length) return { what: kind ? "commit" : "reroll", card: one(old) };
      const acting = tokenOf(fight.actingUnit?.id);
      const token = acting && random(4) ? acting : one(units);
      const place = token === acting && !(isByHand && random(2)) ? random(7) : 5;
      return { what: "play", token, place, aim: targets() };
    };
    rolls(600);
    for (let round = 0; round < 7; round += 1) {
      if (!random(3)) await act(deed());
      const ids = fight.unitsToGo;
      if (!ids.length) break;
      await act({ what: "take", id: one(ids) });
      for (let i = random(4); i >= 0; i -= 1) await act(deed());
      const how = isByHand && random(2) ? 0 : random(8);
      if (how === 0) await act({ what: "step", choice: "cancelTurn" });
      else if (!(await act({ what: "step", choice: "endTurn" }))) break;
      else if (how === 1) {
        // Taken up again, and ended or cancelled.
        await act({ what: "step", choice: "cancelTurn" });
        await act(deed());
        if (!(await act({ what: "step", choice: one(["cancelTurn", "endTurn"]) }))) break;
      }
    }
    if (!random(2)) await act(deed());

    const isAsAt = (snapshot) => {
      expect(state()).toEqual(snapshot.state);
      const now = chat();
      for (const [id, system] of now) {
        const before = snapshot.chat.get(id);
        if (before) expect(system).toEqual(before);
        else expect(system.state).toBe("cancelled");
      }
    };
    for (let i = 0; i < 3 && fight.system.turn.acted.length; i += 1) {
      const all = taken();
      const place = random(all.length);
      const { start } = all[place];
      expect(start).not.toBeNull();
      const snapshot = snapshots.get(start);
      for (const [, , effects] of snapshot.state.actors)
        for (const [i, text] of effects.entries()) {
          const [id, statuses, flags] = JSON.parse(text);
          const change = byHand.findLast((hand) => hand.id === id && hand.after >= snapshot.ops);
          if (!change) continue;
          flags["animaprime-reboot"].strength = change.strength;
          effects[i] = JSON.stringify([id, statuses, flags]);
          count("kept");
        }
      const end = { state: state(), says: done.slice(snapshot.ops).map((one) => one.says) };
      await rewind(place);
      count("rewind");
      isAsAt(snapshot);
      if (isByHand) break;
      if (random(2)) {
        // The same once more: the same dice, and it ends the same.
        const again = done.splice(snapshot.ops);
        for (const number of [...snapshots.keys()]) if (number > start) snapshots.delete(number);
        answers.splice(0, answers.length, ...snapshot.answers);
        rolls(600);
        for (const { op } of again) await act(op);
        expect(done.slice(snapshot.ops).map((one) => one.says)).toEqual(end.says);
        const numbers = ({ actors }) => actors.map(([uuid, system]) => [uuid, system]);
        expect(numbers(state())).toEqual(numbers(end.state));
        count("replay");
      } else {
        for (const number of [...snapshots.keys()]) if (number > start) snapshots.delete(number);
        done.splice(snapshot.ops);
        answers.splice(0, answers.length, ...snapshot.answers);
        // Another unit instead: the side chooses again.
        if (random(2)) {
          const { acted } = fight.system.turn;
          await step("cancelTurn");
          expect(state()).toMatchObject({ acting: null, acted: acted.slice(0, -1), actors: snapshot.state.actors });
          break;
        }
      }
    }
  });

  it("did enough of everything", () => {
    expect(seen.rewind).toBeGreaterThan(120);
    expect(seen.replay).toBeGreaterThan(50);
    expect(seen.kept).toBeGreaterThan(20);
    for (const what of ["play", "commit", "reroll"]) expect(seen[what]).toBeGreaterThan(30);
  });
});
