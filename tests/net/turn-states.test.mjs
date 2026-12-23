import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CAUSED_TRIGGERS } from "../../src/rules/triggers.mjs";
import * as t from "../scripting/helpers.mjs";
import {
  GM,
  OTHER,
  PLAYER,
  addActor,
  addEffect,
  addEffectFrom,
  addFight,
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
import { IDS, dealer, lasting, randomOf } from "./random-cards.mjs";

// Q70 and Q55: back and forward over the turns of the round, for a GM; cancelling a turn is one step back.

beforeEach(setUp);
afterEach(() => vi.restoreAllMocks());

const copy = (value) => JSON.parse(JSON.stringify(value));
const all = (name) => [...documents.values()].filter(({ documentName }) => documentName === name);
const lists = ({ turn, uses, actions, boosts }) => copy({ turn, uses, actions, boosts });
/** All that play can change, the cards in the chat apart. */
const state = (of = fight) =>
  copy({
    actors: all("Actor").map(({ uuid, system, effects }) => [
      ...[uuid, { ...system }],
      effects.map(({ id, statuses, flags }) => JSON.stringify([id, [...statuses].sort(), flags])).sort(),
    ]),
    ...{ round: of.round, turn: of.turn, defeated: of.combatants.map(({ defeated }) => defeated) },
    fight: lists(of.system),
  });
const chat = () => Object.fromEntries(all("ChatMessage").map(({ id, system }) => [id, copy(system)]));
const back = (as = GM, of = fight) => step("goBack", of, as);
const forward = (as = GM, of = fight) => step("goForward", of, as);
const end = () => step("endTurn");
/** Cards that were not there yet are cancelled, the others as they were. */
const expectChat = (before) => {
  for (const [id, system] of Object.entries(chat()))
    if (before[id]) expect(system).toEqual(before[id]);
    else expect(system.state).toBe("cancelled");
};
/** What is known of a moment is as it was then. Who came since keeps what they had. */
const expectState = (then, before) => {
  const now = state();
  const isNew = ([uuid]) => !then.actors.some(([known]) => known === uuid);
  expect(now.actors.filter((one) => !isNew(one))).toEqual(then.actors);
  expect(now.actors.filter(isNew)).toEqual(before.actors.filter(isNew));
  const { joined } = before.fight.turn;
  expect({ ...now, defeated: now.defeated.slice(0, then.defeated.length), actors: [] }).toEqual({
    ...{ ...then, actors: [] },
    fight: { ...then.fight, turn: { ...then.fight.turn, joined } },
  });
};
/** Somebody comes into the running fight. */
const join = async (token) => {
  const one = { token, tokenId: token.id, actor: token.actor, id: token.id, hidden: false, defeated: false };
  const data = { ...one, parent: fight, documentName: "Combatant", uuid: `Combat.f.Combatant.${token.id}` };
  fight.combatants.push({ ...data, isDefeated: false });
  await ask("settleFight", { combat: fight.uuid, touched: [token.actor.uuid] }, { as: GM });
};
const seen = (canGoBack, canGoForward) => expect(fight).toMatchObject({ canGoBack, canGoForward });

describe("going back and forward", () => {
  let bite;
  let calm;
  beforeEach(async () => {
    await back();
    bite = addItem(tokens.a1.actor, "Bite", "strike", { cost: 1 });
    Object.assign(tokens.a1.actor.system, { threatDice: 3, guardDice: 1 });
    addEffect(tokens.a1.actor, "hexed", 3);
    calm = state();
    await take(tokens.h1);
  });
  const strike = (token, item, aim) => use(item, { unit: token, targets: [aim], as: GM });

  it("goes turn by turn down to the start of the round, and up again to the last, in one write each", async () => {
    const [states, chats] = [[calm], [chat()]];
    const keep = (place) => ([states[place], chats[place]] = [state(), chat()]);
    await strike(tokens.h1, slash, tokens.a1);
    await end();
    keep(1);
    await take(tokens.a1);
    await strike(tokens.a1, bite, tokens.h1);
    await end();
    keep(2);
    await take(tokens.m1);
    keep(3);
    seen(true, false);
    for (const place of [2, 1, 0]) {
      const { length } = written;
      await back();
      expect(written).toHaveLength(length + 1);
      expect(state()).toEqual(states[place]);
      expectChat(chats[place]);
      expect(fight.actingUnit).toBeNull();
    }
    seen(false, true);
    await expectRefusal(back(), "Turn.NoSuchTurn");
    // Also when the GM's page was loaded anew in between.
    await loadGM();
    for (const place of [1, 2, 3]) {
      await forward();
      expect(state()).toEqual(states[place]);
      expect(chat()).toEqual(chats[3] && { ...chat(), ...chats[place] });
    }
    expect(chat()).toEqual(chats[3]);
    seen(true, false);
    await expectRefusal(forward(), "Turn.NoSuchTurn");
  });

  it("forgets what is ahead once something new is played: a turn, a roll that is accepted", async () => {
    let rolled;
    hero.type = "vehicle";
    const news = [() => take(tokens.m1), () => ask("commitCard", { message: rolled.message, rerolls: 0 }, { as: GM })];
    for (const play of news) {
      await step("nextRound");
      await take(tokens.h1);
      Object.assign(hero.system, { reroll: 1, strikeDice: 5 });
      rolled = await use(slash, { targets: [tokens.a1], as: GM });
      await end();
      await take(tokens.a1);
      await back();
      if (play === news[0]) await back();
      seen(play !== news[0], true);
      await play();
      expect(fight.canGoForward).toBe(false);
    }
  });

  it("ends with the round", async () => {
    await end();
    seen(true, false);
    await step("nextRound");
    seen(false, false);
    expect(fight.system).toMatchObject({ states: {}, dice: {}, cards: [] });
    await expectRefusal(back(), "Turn.NoSuchTurn");
  });

  it("takes what was changed by hand with it, and brings it back", async () => {
    await strike(tokens.h1, slash, tokens.a1);
    hero.system.edgeDice = 9;
    mate.system.health.value = 2;
    addEffect(mate, "dazed", 4);
    tokens.a1.actor.effects = [];
    const after = state();
    await back();
    expect(state()).toEqual(calm);
    await forward();
    expect(state()).toEqual(after);
  });

  it("lets a card of an earlier turn wait again that was accepted since, with the choice it asks for", async () => {
    Object.assign(hero, { type: "vehicle" }).system.reroll = 3;
    slash.system.script = t.script({ before: [t.pool("self", "add", 1, "edge")] });
    const [open, rolled] = [
      await use(slash, { targets: [tokens.a1], open: true }),
      await use(addItem(hero, "Cut", "strike"), { targets: [tokens.a1] }),
    ];
    await step("nextRound");
    await take(tokens.a1).catch(() => {});
    await take(tokens.h1);
    const before = chat();
    expect([open, rolled].map((one) => cardOf(one).system.state)).toEqual(["choosing", "pending"]);
    const accept = ({ message }, rerolls = 0) => ask("commitCard", { message, rerolls }, { as: GM });
    await ask("rerollCard", { message: rolled.message, rerolls: 0 }, { as: GM });
    await accept(rolled, 1);
    await ask("useAction", { message: open.message, targets: [{}] }, { as: GM });
    const after = [state(), chat()];
    await back();
    expect(chat()).toEqual(before);
    await forward();
    expect([state(), chat()]).toEqual(after);
    // An undone card cannot be accepted.
    const late = await use(addItem(hero, "Late", "strike"), { targets: [tokens.a1] });
    await back();
    await expectRefusal(accept(late), "Refusal.NotPending");
  });

  it("brings back an effect with its id and all it had, and a boost with its card", async () => {
    await back();
    const curse = { _id: newId(), name: "Curse", statuses: ["dazed", "burning"], flags: { x: 1 }, changes: [1] };
    addEffectFrom(hero, curse);
    addEffectFrom(hero, { ...curse, _id: newId(), statuses: ["shielded"] });
    await take(tokens.h1);
    const cleanse = (id) => addItem(hero, id, "extra", { slots: { after: [t.condition("self", "remove", id)] } });
    for (const id of ["dazed", "shielded"]) await use(cleanse(id));
    const boost = await use(power);
    expect(hero.effects.map(({ statuses }) => [...statuses])).toEqual([["burning"]]);
    const after = state();
    await back();
    expect(hero.effects.map((one) => one.toObject().name)).toEqual(["Curse", "Curse"]);
    expect(hero.effects[0]).toMatchObject({ id: curse._id, changes: [1] });
    expect([...hero.effects[0].statuses]).toEqual(curse.statuses);
    expect([fight.system.boosts, cardOf(boost).system.state]).toEqual([[], "cancelled"]);
    await forward();
    expect(state()).toEqual(after);
    expect([fight.system.boosts.length, cardOf(boost).system.state]).toEqual([1, "pending"]);
  });

  it("undoes the start of a turn and what a goal has gained, and leaves skill checks and luck", async () => {
    const goal = addActor("goal", "goal", {
      system: { progressDice: 4, difficulty: 2, completed: false, completions: 1 },
    });
    goal.prototypeToken.disposition = 1;
    const token = addToken("g1", goal);
    token.baseActor = goal;
    await end();
    await take(tokens.a1);
    await end();
    addEffect(mate, "doomed");
    const before = state();
    await take(tokens.m1);
    expect(mate.system.threatDice).toBeGreaterThan(0);
    faces.push(6, 6, 6, 6, 6);
    await use(addItem(mate, "Win", "achievement"), { unit: tokens.m1, targets: [token], as: GM });
    expect(goal.system.completed).toBe(true);
    await ask("rollLuck", { unit: tokens.h1.uuid });
    await ask("checkSkill", { unit: tokens.h1.uuid, item: null, difficulty: 3, help: false });
    await back();
    expect(state()).toEqual(before);
    const states = all("ChatMessage").map(({ type, system }) => [type, system.state]);
    expect(Object.fromEntries(states)).toEqual({
      ...{ condition: "cancelled", achievement: "cancelled", luck: "committed", skill: "committed" },
    });
  });

  it("is stopped by nobody who is hidden, was taken out or is gone from the world", async () => {
    await strike(tokens.h1, slash, tokens.a1);
    await end();
    await take(tokens.a1);
    await strike(tokens.a1, bite, tokens.h1);
    await end();
    await take(tokens.m1);
    const settle = (touched = []) => ask("settleFight", { combat: fight.uuid, touched }, { as: GM });
    for (const one of fight.combatants) if (one.actor === hero) one.hidden = true;
    const [place, wounds] = [fight.combatants.findIndex(({ token }) => token === tokens.a1), hero.system.health.value];
    fight.combatants.splice(place, 1);
    await settle([tokens.a1.actor.uuid]);
    await back();
    await back();
    await back();
    expect(state().actors).toEqual(calm.actors);
    documents.delete(tokens.a1.uuid);
    documents.delete(tokens.a1.actor.uuid);
    await forward();
    await forward();
    expect(hero.system.health.value).toBe(wounds);
    seen(true, true);
  });

  it("keeps out who joined since until the next round", async () => {
    const late = addToken("late", addActor("late", "character"));
    await join(late);
    await back();
    expect(fight.system.turn.joined).toEqual([late.actor.uuid]);
    expect(fight.unitsToGo).not.toContain(late.actor.uuid);
  });

  it("leaves who joined since what they came with, and puts them back as they were with forward", async () => {
    const late = addToken("late", addActor("late", "character"));
    addEffect(late.actor, "shielded", 2);
    await join(late);
    const before = state();
    await back();
    expectState(calm, before);
    late.actor.effects = [];
    await forward();
    expect(state()).toEqual(before);
  });

  it("passes over the copy that a token stood for, once it is linked", async () => {
    const { actor } = tokens.a1;
    const [{ id }] = actor.effects;
    await end();
    await take(tokens.a1);
    // Foundry answers with the actor of the world to the uuid of the copy.
    const base = tokens.a1.baseActor;
    addEffect(base, "hexed", 3, id);
    tokens.a1.actor = base;
    documents.set(actor.uuid, base);
    const { effects } = base;
    await back();
    await back();
    expect(fight.system.turn.acted).toEqual([]);
    expect(base.effects).toEqual(effects);
  });

  describe("with a linked token beside the copies of the same actor", () => {
    let boss;
    let curse;
    beforeEach(async () => {
      // First in the fight, so that what it has comes and goes before that of its copies.
      boss = addToken("boss", tokens.a1.baseActor);
      await join(boss);
      fight.combatants.unshift(fight.combatants.pop());
      await step("nextRound");
      calm = state();
      await take(tokens.h1);
      curse = addItem(hero, "Curse", "extra", { slots: { after: [t.forEach(t.condition("target", "add", "dazed"))] } });
    });
    const dazed = () => [boss, tokens.a1, tokens.a2].map(({ actor }) => actor.statuses.has("dazed"));

    it("undoes and brings back once what the copies have from it", async () => {
      await use(curse, { targets: [boss] });
      expect(dazed()).toEqual([true, true, true]);
      const after = state();
      for (const undo of [() => step("cancelTurn"), back]) {
        await undo();
        expect(state()).toEqual(calm);
        expect(dazed()).toEqual([false, false, false]);
        await forward();
        expect(state()).toEqual(after);
      }
    });

    it("brings back what a copy alone lost, and takes it again", async () => {
      await use(curse, { targets: [boss] });
      const before = state();
      await end();
      await take(tokens.a1);
      const heal = addItem(tokens.a1.actor, "Heal", "extra", {
        slots: { after: [t.condition("self", "remove", "dazed")] },
      });
      await use(heal, { unit: tokens.a1, as: GM });
      expect(dazed()).toEqual([true, false, true]);
      const after = state();
      await back();
      expect(state().actors).toEqual(before.actors);
      await forward();
      expect(state()).toEqual(after);
    });

    it("lets a card, the time and the end of the fight end a condition for all of them at once", async () => {
      const cure = addItem(hero, "Cure", "extra", {
        slots: { after: [t.forEach(t.condition("target", "remove", "dazed"))] },
      });
      await use(curse, { targets: [boss] });
      await use(cure, { targets: [boss, tokens.a1, tokens.a2] });
      expect(dazed()).toEqual([false, false, false]);
      const last = { slots: { after: [t.forEach(lasting("target", "dazed", "rounds", 1))] } };
      await use(addItem(hero, "Daze", "extra", last), { targets: [boss] });
      expect(dazed()).toEqual([true, true, true]);
      await step("nextRound");
      expect(dazed()).toEqual([false, false, false]);
      await take(tokens.h1);
      await use(curse, { targets: [boss] });
      await step("endFight");
      expect(dazed()).toEqual([false, false, false]);
    });
  });

  it("cancels the cards of an earlier turn, also when a later one was gone back over and taken again", async () => {
    addEffect(mate, "doomed");
    const { message } = await strike(tokens.h1, slash, tokens.a1);
    await end();
    await take(tokens.a1);
    await end();
    await take(tokens.m1);
    await end();
    await take(tokens.a2);
    const cards = all("ChatMessage").map(({ type, system }) => [type, system.state]);
    expect(cards).toEqual([
      ["strike", "committed"],
      ["condition", "committed"],
    ]);
    await back();
    await take(tokens.a2);
    for (let i = 0; i < 2; i += 1) await back();
    expect(all("ChatMessage").map(({ system }) => system.state)).toEqual(["committed", "cancelled"]);
    await take(tokens.m1);
    for (let i = 0; i < 3; i += 1) await back();
    expect(cardOf({ message }).system.state).toBe("cancelled");
    expect(all("ChatMessage").every(({ system }) => system.state === "cancelled")).toBe(true);
  });

  it("lets a card of an earlier round be rolled again and accepted, with dice of its script", async () => {
    const cut = addItem(hero, "Cut", "strike", { slots: { after: [t.rollDice(1, 6)] } });
    Object.assign(hero, { type: "vehicle" }).system.reroll = 3;
    const { message } = await use(cut, { targets: [tokens.a1] });
    await end();
    await step("nextRound");
    await take(tokens.h1);
    await ask("rerollCard", { message, rerolls: 0 }, { as: GM });
    await ask("commitCard", { message, rerolls: 1 }, { as: GM });
    expect(cardOf({ message }).system).toMatchObject({ state: "committed", rerolls: 1 });
    expect(Object.keys(fight.system.dice)).toContain(message.split(".")[1]);
  });

  it("rolls everything anew after a GM went back", async () => {
    const says = async () => cardOf(await strike(tokens.h1, slash, tokens.a2)).system.targets[0].faces;
    faces.push(1, 1);
    expect(await says()).toEqual([1, 1]);
    await step("cancelTurn");
    await forward();
    await back();
    expect(fight.system.dice).toEqual({});
    await take(tokens.h1);
    faces.push(6, 6);
    expect(await says()).toEqual([6, 6]);
  });

  it("has nothing to go back to in a fight from before there was a record, and goes on", async () => {
    await strike(tokens.h1, slash, tokens.a1);
    Object.assign(fight.system, { states: {}, cards: [], dice: {} });
    seen(false, false);
    await expectRefusal(back(), "Turn.NoSuchTurn");
    await expectRefusal(step("cancelTurn"), "Turn.NoSuchTurn");
    await end();
    await take(tokens.a1);
    seen(true, false);
  });
});

describe("cancelling", () => {
  it("undoes the turn and brings it back as it was, for its player", async () => {
    await back();
    const before = state();
    await take(tokens.h1);
    await use(slash, { targets: [tokens.a1] });
    const after = [state(), chat()];
    await step("cancelTurn", fight, PLAYER);
    expect(state()).toEqual(before);
    expect(fight.canGoForward).toBe(true);
    await expectRefusal(forward(OTHER), "Turn.OnlyGM");
    await forward(PLAYER);
    expect([state(), chat()]).toEqual(after);
    expect(fight.actingUnit.id).toBe(hero.uuid);
  });

  it("is the only step back of a player, and forward goes only to a turn of their own", async () => {
    await expectRefusal(back(PLAYER), "Turn.OnlyGM");
    await expectRefusal(step("cancelTurn", fight, OTHER), "Query.NotOwner");
    await end();
    await take(tokens.a1);
    await expectRefusal(back(PLAYER), "Turn.OnlyGM");
    await back();
    await expectRefusal(forward(PLAYER), "Turn.OnlyGM");
    await back();
    for (const [user, isOwner] of [
      [{ isGM: true }, false],
      [{ isGM: false }, true],
      [{ isGM: false }, false],
    ]) {
      Object.assign(globalThis.game.user, user);
      hero.isOwner = isOwner;
      expect(fight.canRedo).toBe(user.isGM || isOwner);
    }
    Object.assign(globalThis.game.user, { isGM: true });
    await forward(PLAYER);
    expect(fight.canRedo).toBe(true);
    await expectRefusal(forward(PLAYER), "Turn.OnlyGM");
    await forward();
    expect(fight.canRedo).toBe(false);
  });

  it("keeps the dice of each card where they are, also after bringing the turn back", async () => {
    const says = async () => cardOf(await use(slash, { targets: [tokens.a1] })).system.targets[0].faces;
    faces.push(1, 1, 2, 2);
    await says();
    await step("cancelTurn");
    await forward();
    // The first strike has its own, so this is another one.
    expect(await says()).toEqual([2, 2]);
    await step("cancelTurn");
    await take(tokens.h1);
    faces.push(6, 6);
    expect([await says(), await says(), await says()]).toEqual([
      [1, 1],
      [2, 2],
      [6, 6],
    ]);
  });

  it("applies the start of a turn once, however often it is taken (Q22), with the same dice", async () => {
    await end();
    await take(tokens.a1);
    await end();
    addEffect(mate, "burning", 2);
    faces.push(1);
    await take(tokens.m1);
    const after = state().actors;
    await step("cancelTurn");
    expect(mate.system.threatDice).toBe(0);
    faces.push(6);
    await take(tokens.m1);
    expect(state().actors).toEqual(after);
  });

  it("is no way back over a turn that has ended", async () => {
    await end();
    await expectRefusal(step("cancelTurn"), "Turn.NoSuchTurn");
  });
});

it("a request is done once, only as the asker sees the fight, and nobody writes the record", async () => {
  await use(slash, { targets: [tokens.a1], states: {} });
  const [data, id] = [{ combat: fight.uuid, step: fight.system.step }, newId()];
  await expectRefusal(ask("goBack", { ...data, step: "old" }, { as: GM }), "Turn.MovedOn");
  await ask("goBack", data, { as: GM, id });
  await loadGM();
  const { length } = written;
  await ask("goBack", data, { as: GM, id });
  expect(written).toHaveLength(length);
  await expectRefusal(ask("goForward", data, { as: GM }), "Turn.MovedOn");
});

it("of a unit in two fights, only the one that is asked moves", async () => {
  const other = addFight("g", [tokens.h1, tokens.a2]);
  await ask("startFight", { combat: other.uuid, step: "" }, { as: GM });
  await take(tokens.h1, other);
  const strikeDice = hero.system.strikeDice;
  await use(slash, { targets: [tokens.a1], as: GM });
  await back(GM, other);
  expect(hero.system.strikeDice).toBe(strikeDice);
  expect(other.system.turn.acted).toEqual([]);
  expect(fight.system.turn.acted).toEqual([hero.uuid]);
});

it("a turn costs what it changed, not the whole fight", async () => {
  for (const { actor } of Object.values(tokens)) for (const id of IDS) addEffect(actor, id, 2);
  await step("nextRound");
  await take(tokens.h1);
  await use(slash, { targets: [tokens.a1] });
  await end();
  await take(tokens.a1);
  const [whole, turn] = Object.values(fight.system.states).map((one) => JSON.stringify(one).length);
  expect(whole).toBeGreaterThan(5000);
  expect(turn).toBeLessThan(2500);
});

describe("random rounds", () => {
  const counts = {};
  const count = (what) => (counts[what] = (counts[what] ?? 0) + 1);

  it.each(Array.from({ length: 100 }, (_, i) => i + 1))("back gives what was, forward what is: %i", async (seed) => {
    const random = randomOf(seed + 1000);
    const { one, slots } = dealer(random);
    table.hasOneAction = random(2) > 0;
    await back();
    const units = [tokens.h1, tokens.m1, tokens.a1, tokens.a2];
    hero.system.turns = 2;
    const cards = new Map();
    const equip = (token) => {
      const { actor, id } = token;
      Object.assign(actor.system, { threatDice: random(5), edgeDice: random(3), chargeDice: 25, strikeDice: 25 });
      actor.system.health.max = random(3) ? 40 : 3;
      if (random(2) && actor.type === "character") actor.type = "vehicle";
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
            ...{
              fires,
              cost: random(2),
              raisesFallen: random(2) > 0,
              slots: { after: [...slots().after, t.rollDice(1, 6)] },
            },
          });
      for (const status of IDS) if (!random(3)) addEffect(actor, status, random(3));
    };
    units.forEach(equip);
    faces.push(...Array.from({ length: 600 }, () => 1 + random(6)));

    /** What there was before each turn was taken, and is now, by the number of turns taken. */
    const known = [];
    const placeNow = () => fight.system.turn.acted.length;
    const keep = () => (known[placeNow()] = { state: state(), chat: chat() });
    // An error is one, whoever is refused what.
    const refused = ({ code, message }) => expect(code, message).toBe("refused");
    const deed = async () => {
      const waiting = all("ChatMessage").filter(({ system }) => system.state === "pending");
      if (random(2) && waiting.length) {
        const { uuid: message, system } = one(waiting);
        const query = one(["commitCard", "rerollCard"]);
        if (await ask(query, { message, rerolls: system.rerolls }, { as: GM }).catch(refused)) count(query);
        return;
      }
      if (!random(4)) one(units).actor.system.edgeDice = random(9);
      const token =
        tokens[random(4) ? units.find(({ actor }) => actor.uuid === fight.actingUnit?.id)?.id : one(units).id];
      const item = token && one(cards.get(token));
      const targets = item?.type === "boost" ? [] : [one(units), ...(random(2) ? [tokens.a1] : [])];
      if (item && (await play(item, { unit: token, targets, as: GM }).catch(refused))) count("play");
    };
    const goTo = async (by) => {
      const [place, before] = [placeNow() + by, state()];
      await (by < 0 ? back() : forward());
      expect(placeNow()).toBe(place);
      expectState(known[place].state, before);
      const now = chat();
      expect(now).toMatchObject(known[place].chat);
      for (const id in now) if (!known[place].chat[id]) expect(now[id].state).toBe("cancelled");
      count(by < 0 ? "back" : "forward");
    };
    // The actor of the copies takes part itself.
    if (random(2)) {
      units.push((tokens.boss = addToken("boss", tokens.a1.baseActor)));
      equip(tokens.boss);
      await join(tokens.boss);
      fight.combatants.unshift(fight.combatants.pop());
      count("boss");
    }
    // Cards that wait from an earlier round.
    await take(tokens.h1);
    for (let i = 0; i < 3; i += 1) await deed();
    await step("nextRound");
    for (let i = 0; i < 7; i += 1) {
      if (!random(4) && placeNow()) {
        keep();
        for (let many = random(placeNow()); many >= 0; many -= 1) await goTo(-1);
        count("another way");
      }
      if (!random(5) && !tokens.late) {
        units.push(
          (tokens.late = addToken(
            "late",
            addActor("late", one(["character", "adversity"]), { system: { chargeDiceMax: 9 } }),
          )),
        );
        equip(tokens.late);
        await join(tokens.late);
        count("join");
      }
      const ids = fight.unitsToGo;
      if (!ids.length) break;
      keep();
      await take(units.find(({ actor }) => actor.uuid === one(ids)) ?? units[0]).catch(refused);
      if (!fight.actingUnit) break;
      for (let many = random(4); many >= 0; many -= 1) await deed();
      if (!random(4)) break;
      const { round } = fight.system;
      await end();
      if (fight.system.round !== round) return;
      if (!random(3)) await deed();
    }
    keep();
    const last = placeNow();
    while (placeNow() > 0) await goTo(-1);
    for (let i = 0; i < 6; i += 1) {
      const by = random(2) ? 1 : -1;
      if (placeNow() + by >= 0 && placeNow() + by <= last) await goTo(by);
    }
    while (placeNow() < last) await goTo(1);
    expect(chat()).toEqual(known[last].chat);
  });

  it("did enough of everything", () => {
    for (const what of ["back", "forward", "play"]) expect(counts[what]).toBeGreaterThan(200);
    for (const what of ["commitCard", "rerollCard", "another way", "join", "boss"])
      expect(counts[what], what).toBeGreaterThan(30);
  });
});
