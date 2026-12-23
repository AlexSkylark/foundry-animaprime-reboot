import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SYSTEM_ID } from "../../src/config/constants.mjs";
import { CAUSED_TRIGGERS } from "../../src/rules/triggers.mjs";
import * as t from "../scripting/helpers.mjs";
import {
  GM,
  OTHER,
  addActor,
  addEffect,
  addEffectFrom,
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
  foe,
  hero,
  loadGM,
  mate,
  newId,
  play,
  power,
  scene,
  setUp,
  slash,
  step,
  table,
  take,
  tokens,
  use,
  written,
} from "./play-world.mjs";

// Q55: a cancelled turn leaves no trace of its cards, and is no way to better dice.

beforeEach(setUp);
afterEach(() => vi.restoreAllMocks());

const actors = () => [...documents.values()].filter(({ documentName }) => documentName === "Actor");
const messages = () => [...documents.values()].filter(({ documentName }) => documentName === "ChatMessage");
/** Everything a card may change, and nothing that tells of the turn. */
const state = () =>
  JSON.parse(
    JSON.stringify([
      actors().map(({ uuid, system, effects }) => [
        uuid,
        { ...system },
        effects.map(({ id, statuses, flags }) => [id, [...statuses].sort(), flags]).sort(),
      ]),
      globalThis.game.combats.contents.map(({ system, combatants }) => [
        ...[system.boosts, system.uses, system.actions, system.log],
        ...[system.turn.extra, system.turn.lost, system.turn.more].map((list) => [...list].sort()),
        combatants.map(({ defeated }) => defeated),
      ]),
    ]),
  );
const cancel = (of = fight) => step("cancelTurn", of);
const commit = (answer, rerolls = 0) => ask("commitCard", { message: answer.message, rerolls }, { as: GM });
const reroll = (answer, rerolls = 0) => ask("rerollCard", { message: answer.message, rerolls }, { as: GM });
const facesOf = (answer) => {
  const { targets, target, faces: own } = cardOf(answer).system;
  return own ?? targets?.map((one) => one.faces) ?? target.faces;
};
const lasting = (who, id, lasts, length) => ({ ...t.condition(who, "add", id), lasts, length: t.n(length) });
/** Cancels the hero's turn and takes it again. */
async function again() {
  await cancel();
  await take(tokens.h1);
}
const waits = () => {
  hero.type = "vehicle";
  hero.system.reroll = 3;
};

describe("cancelling a turn takes back", () => {
  let before;
  beforeEach(() => {
    Object.assign(tokens.a1.actor.system, { threatDice: 3, edgeDice: 1, guardDice: 2, defense: 1 });
    addEffect(tokens.a1.actor, "hexed", 3);
    addEffect(hero, "supported");
    hero.system.edgeDice = 2;
    before = state();
  });
  const isUndone = async () => {
    expect(state()).not.toEqual(before);
    const { length } = written;
    await cancel();
    expect(state()).toEqual(before);
    expect(written).toHaveLength(length + 1);
  };

  it("a strike: what it cost, wounds, threat, conditions and momentum", async () => {
    const answer = await use(slash, { targets: [tokens.a1, tokens.a2] });
    expect(tokens.a1.actor.system.health.value).toBeGreaterThan(0);
    await isUndone();
    expect(cardOf(answer).system.state).toBe("cancelled");
  });

  it("a maneuver and an achievement, with the goal it completed", async () => {
    const goal = addActor("goal", "goal", {
      system: { progressDice: 4, difficulty: 2, completed: false, completions: 1, loomingTurns: 2 },
    });
    goal.prototypeToken.disposition = 1;
    const token = addToken("g1", goal);
    before = state();
    const maneuver = addItem(hero, "Move", "maneuver");
    await use(maneuver);
    faces.push(6, 6, 6, 6, 6);
    await use(addItem(hero, "Win", "achievement"), { targets: [token] });
    expect(goal.system).toMatchObject({ completed: true });
    // The cards are new, their owner is as before.
    await isUndone();
  });

  it("a power with conditions given, ended and strengthened, on everybody, hidden ones too", async () => {
    tokens.a2.hidden = true;
    const slots = {
      after: [
        t.condition("self", "add", "shielded"),
        t.condition("self", "remove", "supported"),
        t.forEach(t.condition("target", "add", "hexed", t.n(5)), t.pool("target", "remove", 9, "threat")),
        t.forEachUnit("everyone", t.pool("unit", "add", 2, "guard"), t.condition("unit", "add", "burning")),
      ],
    };
    await use(addItem(hero, "Storm", "power", { cost: 2, slots }), { targets: [tokens.a1] });
    await isUndone();
  });

  it("one effect that gave two conditions, whether it lost one or, one after the other, both", async () => {
    const source = { _id: newId(), name: "Curse", statuses: ["dazed", "burning"], flags: { x: 1 }, changes: [1] };
    const effect = addEffectFrom(hero, source);
    before = state();
    const cleanse = (id) => addItem(hero, id, "extra", { slots: { after: [t.condition("self", "remove", id)] } });
    await use(cleanse("dazed"));
    expect([...effect.statuses]).toEqual(["burning"]);
    await isUndone();
    await take(tokens.h1);
    await use(hero.items.at(-1));
    await use(cleanse("burning"));
    expect(hero.effects).not.toContain(effect);
    // Foundry's own notes on it are not repeated.
    expect(fight.system.log.at(-1).steps).not.toContain("_stats");
    await isUndone();
    expect(hero.effects.find(({ id }) => id === source._id)).toMatchObject({ name: "Curse", changes: [1] });
  });

  it("a condition that one card gave and another ended", async () => {
    const [give, end] = ["add", "remove"].map((change) =>
      addItem(hero, change, "extra", { slots: { after: [t.condition("self", change, "quickened")] } }),
    );
    before = state();
    await use(give);
    await use(end);
    await cancel();
    expect(state()).toEqual(before);
  });

  it("a condition that one card gave and another made stronger, without writing to what goes", async () => {
    const [weak, strong] = [2, 5].map((strength) =>
      addItem(hero, `Hex ${strength}`, "extra", {
        slots: { after: [t.condition("self", "add", "hexed", t.n(strength))] },
      }),
    );
    before = state();
    await use(weak);
    await use(strong);
    // No card changes an effect that a card gave yet. One that will is covered.
    const { uuid: at, name } = hero.effects.at(-1);
    const later = { card: newId(), steps: JSON.stringify([{ at, path: "name", old: "Hex", now: name }]) };
    fight.system.log = [...fight.system.log, later];
    await isUndone();
    const updated = written.at(-1).filter(({ action }) => action === "update");
    expect(updated.map(({ documentName }) => documentName)).not.toContain("ActiveEffect");
  });

  it("a card that waits, whether for its choice, a reroll or the commit, and what followed on it", async () => {
    waits();
    slash.system.script = t.script({ before: [t.pool("self", "add", 2, "edge")] });
    const pay = addItem(hero, "Pay", "strike", { cost: 1 });
    before = state();
    const choosing = await use(slash, { targets: [tokens.a1], open: true });
    const pending = await use(pay, { targets: [tokens.a1] });
    await reroll(pending);
    const done = await use(pay, { targets: [tokens.a2] });
    await commit(done);
    expect(hero.system.reroll).toBe(2);
    await isUndone();
    expect([choosing, pending, done].map((one) => cardOf(one).system.state)).toEqual(Array(3).fill("cancelled"));
    await expectRefusal(commit(pending, 1), "Refusal.NotPending");
    await expectRefusal(reroll(pending, 1), "Refusal.NotPending");
    const { state: told } = await ask("useAction", { message: choosing.message, targets: [{}] });
    expect(told).toBe("cancelled");
    expect(state()).toEqual(before);
  });

  it("a card that a GM ended because its item was gone, and what it had taken", async () => {
    Object.assign(slash.system, { cost: 1, script: t.script({ before: [t.pool("self", "add", 1, "edge")] }) });
    const answer = await use(slash, { targets: [tokens.a1], open: true });
    expect(cardOf(answer).system.state).toBe("choosing");
    documents.delete(slash.uuid);
    hero.items = hero.items.filter((item) => item !== slash);
    expect((await commit(answer)).state).toBe("cancelled");
    expect(hero.system.chargeDice).toBe(5);
    expect(fight.system.actions).toHaveLength(1);
    await isUndone();
  });

  it("a boost that was armed, whether it was used or not, and arms it anew", async () => {
    const armed = cardOf(await use(power));
    await isUndone();
    expect(armed.system.state).toBe("cancelled");
    await take(tokens.h1);
    await use(power);
    const strike = cardOf(await play(slash, { targets: [tokens.a1] }));
    await isUndone();
    expect(strike.system.state).toBe("cancelled");
    await take(tokens.h1);
    await use(power);
    expect(cardOf(await play(slash, { targets: [tokens.a1] })).system.targets[0].pool.bonus).toBe(2);
  });

  it("nothing twice of a boost that was taken back by hand", async () => {
    await use(slash, { targets: [tokens.a1] });
    const { message } = await use(power);
    await ask("retractBoost", { boost: documents.get(message).id });
    await isUndone();
  });

  it("a boost that an enemy's reaction took away, and the reaction", async () => {
    await use(power);
    const roar = addItem(tokens.a1.actor, "Roar", "reaction", {
      cost: 1,
      slots: { after: [t.forEach({ type: "disarmBoost", who: "target" })] },
    });
    await use(roar, { unit: tokens.a1, targets: [tokens.h1], as: GM });
    expect(fight.system.boosts).toEqual([]);
    await isUndone();
  });

  it("the uses of limited cards, its own and those of a reaction", async () => {
    slash.system.useLimit = { times: 1, per: "turn" };
    const parry = addItem(mate, "Parry", "reaction", { cost: 1, useLimit: { times: 2, per: "round" } });
    // One of the turn before stays, though it looks the same as nothing in this one.
    await step("endTurn");
    await take(tokens.a1);
    await use(parry, { unit: tokens.m1, as: OTHER });
    await step("endTurn");
    await step("nextRound");
    await take(tokens.h1);
    before = state();
    await use(slash, { targets: [tokens.a1] });
    await use(parry, { unit: tokens.m1, as: OTHER });
    expect(fight.system.uses).toHaveLength(3);
    await isUndone();
    expect(fight.system.uses).toHaveLength(1);
  });

  it("a unit that was knocked out, or brought back with both of Foundry's marks", async () => {
    Object.assign(foe.system.health, { value: 0 });
    mate.system.health.value = 3;
    addEffect(mate, "dead");
    const own = fight.combatants.find(({ token }) => token === tokens.m1);
    own.defeated = true;
    tokens.a1.actor.system.health.value = 2;
    before = state();
    const slots = { after: [t.forEach(t.pool("target", "remove", 2, "wounds"))] };
    await use(addItem(hero, "Raise", "power", { raisesFallen: true, slots }), { targets: [tokens.m1] });
    expect(own.defeated).toBe(false);
    await use(slash, { targets: [tokens.a1] });
    expect(tokens.a1.actor.system.isDefeated).toBe(true);
    await isUndone();
  });

  it("the cards that fired because of it, with their dice, uses and what they set off in turn", async () => {
    const [guard, strikeBack, rescue] = [
      addItem(tokens.a1.actor, "Guard up", "reaction", {
        ...{ fires: "struck", cost: 1, useLimit: { times: 2, per: "turn" } },
        slots: { after: [t.rollDice(2, 6), t.pool("self", "add", t.total, "guard")] },
      }),
      addItem(tokens.a1.actor, "Strike back", "reaction", {
        ...{ fires: "wounded", slots: { after: [t.forEach(t.pool("target", "add", 1, "wounds"))] } },
      }),
      addItem(mate, "To the rescue", "reaction", {
        fires: "allyWounded",
        slots: { after: [t.forEach(lasting("target", "shielded", "turns", 2), t.rollDice(1, 8))] },
      }),
    ];
    before = state();
    const run = async () => {
      const answer = await use(slash, { targets: [tokens.a1] });
      const fired = messages().filter(({ type, system }) => type === "action" && system.state === "committed");
      expect(fired.map(({ system }) => system.item).sort()).toEqual(
        [guard, strikeBack, rescue].map(({ uuid }) => uuid).sort(),
      );
      return [facesOf(answer), ...fired.map(({ system }) => system.scriptDice)];
    };
    faces.push(6, 6, 1, 1, 1, 2, 5, 7);
    const first = await run();
    expect(first).toContainEqual([expect.objectContaining({ sides: 8, faces: [7] })]);
    expect(fight.system.uses).toHaveLength(1);
    await isUndone();
    expect(messages().filter(({ system }) => system.state !== "cancelled")).toEqual([]);
    await take(tokens.h1);
    await loadGM();
    faces.push(1, 1, 1, 1, 1, 1);
    expect(await run()).toEqual(first);
  });

  it("the choice that somebody waited for whom the turn knocked out", async () => {
    table.hasOneAction = true;
    const wound = { before: [t.pool("self", "add", 1, "edge")] };
    const counter = addItem(tokens.a1.actor, "Counter", "strike", { slots: wound });
    await step("endTurn");
    await take(tokens.a1);
    const choosing = await use(counter, { unit: tokens.a1, targets: [tokens.h1], open: true, as: GM });
    await step("endTurn");
    await take(tokens.m1);
    tokens.a1.actor.system.health.value = 2;
    before = state();
    faces.push(6, 6);
    await use(addItem(mate, "Slash", "strike"), { unit: tokens.m1, targets: [tokens.a1], as: GM });
    expect(cardOf(choosing).system.state).toBe("cancelled");
    await isUndone();
    expect(cardOf(choosing).system.state).toBe("choosing");
  });

  it("conditions for a time, new or renewed, as long as they had left", async () => {
    addEffectFrom(hero, { _id: newId(), statuses: ["quickened"], flags: { [SYSTEM_ID]: { lasts: { turns: 1 } } } });
    before = state();
    const slots = { after: [lasting("self", "quickened", "turns", 3), lasting("self", "shielded", "rounds", 1)] };
    await use(addItem(hero, "Haste", "extra", { slots }));
    await isUndone();
    // The cancelled turn does not count, the one that ends does.
    await take(tokens.h1);
    await step("endTurn");
    expect(hero.effects.some(({ statuses }) => statuses.has("quickened"))).toBe(false);
  });

  it("nothing of the start of the turn, which happens once a round (Q22)", async () => {
    await step("endTurn");
    await take(tokens.a1);
    await step("endTurn");
    addEffect(mate, "doomed");
    await take(tokens.m1);
    const threat = mate.system.threatDice;
    expect(threat).toBeGreaterThan(0);
    await cancel();
    expect(mate.system.threatDice).toBe(threat);
    expect(messages().filter(({ type }) => type === "condition")[0].system.state).toBe("committed");
  });
});

describe("turns that cards gave and took, when the turn is cancelled", () => {
  const { changeTurns } = t;
  const list = (...ids) => ids.map((token) => token.actor.uuid);
  const turn = (of = fight) => of.system.turn;
  /** A card that gives and takes turns. */
  const deal = (actor, name, blocks, more) => addItem(actor, name, "extra", { slots: { after: blocks }, ...more });

  it("are taken back in the write that cancels, with one more action", async () => {
    const before = state();
    const blocks = [
      changeTurns("target", "extra"),
      changeTurns("self", "extra"),
      changeTurns("self", "more"),
      t.forEachUnit("enemies", changeTurns("unit", "lost")),
    ];
    await use(deal(hero, "Rally", blocks), { targets: [tokens.m1] });
    expect(turn()).toMatchObject({
      ...{ extra: list(tokens.h1, tokens.m1), more: list(tokens.h1), lost: list(tokens.a1, tokens.a2) },
    });
    const { length } = written;
    await cancel();
    expect([state(), written.length]).toEqual([before, length + 1]);
    expect(turn()).toMatchObject({ acting: null, acted: [], side: "friendly" });
  });

  it("are only those of that turn: what cards gave in an earlier one stays", async () => {
    const give = (actor) => deal(actor, "Same", [changeTurns("target", "extra"), changeTurns("target", "lost")]);
    await use(give(hero), { targets: [tokens.a1] });
    await step("endTurn");
    await take(tokens.a2);
    await use(give(tokens.a2.actor), { targets: [tokens.a1], unit: tokens.a2, as: GM });
    expect(turn().lost).toEqual(list(tokens.a1, tokens.a1));
    await cancel();
    expect(turn()).toMatchObject({ extra: list(tokens.a1), lost: list(tokens.a1) });
    // Taken up again, the turn of the hero had ended: what it gave is not taken back.
    await cancel();
    expect(fight.actingUnit.id).toBe(hero.uuid);
    await cancel();
    expect(turn()).toMatchObject({ extra: list(tokens.a1), lost: list(tokens.a1) });
  });

  it("are also those of reactions and of cards that fired in it", async () => {
    addItem(tokens.a1.actor, "Hurry", "reaction", {
      fires: "struck",
      slots: { after: [changeTurns("self", "extra")] },
    });
    const help = addItem(mate, "Help", "reaction", { slots: { after: [changeTurns("target", "more")] } });
    const before = state();
    await use(help, { unit: tokens.m1, targets: [tokens.h1], as: OTHER });
    await use(slash, { targets: [tokens.a1] });
    expect(turn()).toMatchObject({ extra: list(tokens.a1), more: list(tokens.h1) });
    await cancel();
    expect(state()).toEqual(before);
  });

  it("are not those of the start of the turn, which does not come again", async () => {
    deal(hero, "Start", [changeTurns("self", "more")], { fires: "turnStart", sort: 0 });
    await step("nextRound");
    await take(tokens.h1);
    expect(turn().more).toEqual(list(tokens.h1));
    await use(deal(hero, "Surge", [changeTurns("self", "more")]));
    expect(turn().more).toEqual(list(tokens.h1, tokens.h1));
    await again();
    expect(turn().more).toEqual(list(tokens.h1));
  });

  it("leave a unit the turn that somebody else gave it, when it cancels that one", async () => {
    await step("endTurn");
    await take(tokens.a1);
    await step("endTurn");
    await take(tokens.m1);
    const pass = deal(mate, "Pass", [changeTurns("target", "extra")]);
    await use(pass, { unit: tokens.m1, targets: [tokens.h1], as: OTHER });
    await step("endTurn");
    await take(tokens.a2);
    await step("endTurn");
    await take(tokens.h1);
    await use(slash, { targets: [tokens.a1] });
    expect(fight.system.actions.at(-1).turn).toBe(`${hero.uuid}#2`);
    await again();
    expect([fight.actingUnit.id, turn().extra, turn().acted.length]).toEqual([hero.uuid, list(tokens.h1), 5]);
    expect(await use(slash, { targets: [tokens.a1] })).toMatchObject({ state: "committed" });
  });

  it("let the same side choose, also when the cards had knocked out the unit and taken every turn", async () => {
    const wound = { ...t.pool("self", "add", 3, "wounds"), keep: "everything" };
    await use(deal(hero, "Doom", [t.forEachUnit("allies", changeTurns("unit", "lost")), wound]));
    expect(hero.system.isDefeated).toBe(true);
    await cancel();
    expect([hero.system.isDefeated, fight.choosingSide, turn().side]).toEqual([false, "friendly", "friendly"]);
    expect(fight.unitsToGo).toEqual(list(tokens.h1, tokens.m1));
  });

  it("outlive a reload of the GM's page", async () => {
    const before = state();
    await use(deal(hero, "Rally", [changeTurns("self", "extra")]));
    await loadGM();
    await cancel();
    expect(state()).toEqual(before);
  });
});

describe("what somebody did meanwhile", () => {
  it("stays: of a number only the part of the card goes, down to 0 and up to all wounds at most", async () => {
    const { system } = tokens.a1.actor;
    system.threatDice = 4;
    const drain = addItem(hero, "Drain", "power", {
      cost: 1,
      slots: { after: [t.forEach(t.pool("target", "remove", 3, "threat"), t.pool("target", "remove", 2, "wounds"))] },
    });
    system.health.value = 2;
    addItem(hero, "Guard", "power", { slots: { after: [t.pool("self", "add", 3, "guard")] } });
    await use(drain, { targets: [tokens.a1] });
    await use(hero.items.at(-1));
    system.threatDice += 2;
    system.health.value = 3;
    hero.system.guardDice = 1;
    hero.system.chargeDice = 9;
    await cancel();
    expect([system.threatDice, system.health.value]).toEqual([6, 3]);
    expect([hero.system.guardDice, hero.system.chargeDice]).toEqual([0, 10]);
  });

  it("stays: a number that somebody put back already, and nothing is written about it", async () => {
    const { actor } = tokens.a1;
    const taunt = addItem(hero, "Taunt", "extra", {
      slots: { after: [t.forEach(t.pool("target", "add", 2, "guard"))] },
    });
    const before = actor.system.guardDice;
    await use(taunt, { targets: [tokens.a1] });
    expect(actor.system.guardDice).toBe(before + 2);
    actor.system.guardDice = 0;
    await cancel();
    expect(actor.system.guardDice).toBe(0);
    expect(written.at(-1).map(({ documentName }) => documentName)).not.toContain("Actor");
  });

  it("stays: a condition that is there again, one that is gone, and a word that was changed again", async () => {
    addEffect(hero, "dazed");
    addEffect(hero, "burning");
    const slots = {
      after: [
        ...["dazed", "burning"].map((id) => t.condition("self", "remove", id)),
        t.condition("self", "add", "hexed"),
      ],
    };
    await use(addItem(hero, "Swap", "power", { slots }));
    const byHand = addEffect(hero, "dazed", 4);
    hero.effects = hero.effects.filter(({ statuses }) => !statuses.has("hexed"));
    // Switched off, it is no condition.
    addEffectFrom(hero, { _id: newId(), statuses: ["burning"], disabled: true, flags: {} });
    await cancel();
    expect(hero.effects.map(({ statuses }) => [...statuses][0]).sort()).toEqual(["burning", "burning", "dazed"]);
    expect(hero.effects).toContain(byHand);
  });

  it("stays: an effect that somebody restored with its own id, and what a card in the chat says by now", async () => {
    const { id: _id } = addEffect(tokens.a1.actor, "dazed");
    waits();
    slash.system.script = t.script({ before: [t.pool("self", "add", 1, "edge")] });
    const choosing = await use(slash, { targets: [tokens.a1], open: true });
    await step("endTurn");
    await take(tokens.a1);
    hero.system.health.value = 2;
    const bite = addItem(tokens.a1.actor, "Bite", "power", {
      slots: { after: [t.condition("self", "remove", "dazed"), t.forEach(t.pool("target", "add", 1, "wounds"))] },
    });
    await use(bite, { unit: tokens.a1, targets: [tokens.h1], as: GM });
    expect(cardOf(choosing).system.state).toBe("cancelled");
    cardOf(choosing).system.state = "committed";
    addEffectFrom(tokens.a1.actor, { _id, statuses: ["dazed"], disabled: true, flags: {} });
    await cancel();
    expect(hero.system.health.value).toBe(2);
    expect(tokens.a1.actor.effects).toHaveLength(1);
    expect(cardOf(choosing).system.state).toBe("committed");
  });

  it("does not matter when a target, its token or a card in the chat is gone", async () => {
    const before = [hero.system.strikeDice, hero.system.chargeDice];
    slash.system.cost = 1;
    addEffect(tokens.a1.actor, "hexed");
    faces.push(6, 6, 6, 6);
    const { message } = await use(slash, { targets: [tokens.a1, tokens.a2] });
    for (const key of [...documents.keys()]) if (key.startsWith(tokens.a1.uuid)) documents.delete(key);
    scene.tokens.splice(scene.tokens.indexOf(tokens.a1), 1);
    documents.delete(message);
    await cancel();
    expect([hero.system.strikeDice, hero.system.chargeDice]).toEqual(before);
    expect(tokens.a2.actor.system.health.value).toBe(0);
  });
});

describe("the log", () => {
  it("ends with the turn, however that ends, and a turn taken up again keeps what it did", async () => {
    await use(slash, { targets: [tokens.a1] });
    expect(fight.system.log).toHaveLength(1);
    await step("endTurn");
    expect([fight.system.log, fight.system.dice]).toEqual([[], []]);
    const ended = state();
    await cancel();
    expect(fight.actingUnit.id).toBe(hero.uuid);
    expect(state()).toEqual(ended);
    await cancel();
    expect(state()).toEqual(ended);

    await take(tokens.h1);
    await use(slash, { targets: [tokens.a1] });
    for (const one of fight.combatants) if (one.actor === hero) one.hidden = true;
    await ask("settleFight", { combat: fight.uuid }, { as: GM });
    expect(fight.system.log).toEqual([]);
  });

  it("tells the use before the end of a turn from the same use after it was taken up again", async () => {
    const twice = addItem(hero, "Twice", "extra", { useLimit: { times: 2, per: "round" } });
    await use(twice);
    await step("endTurn");
    await cancel();
    const { uses } = fight.system;
    await use(twice);
    expect(fight.system.uses).toEqual([...uses, ...uses]);
    await cancel();
    expect(fight.system.uses).toEqual(uses);
  });

  it("does not name what follows on a card from a turn that is over", async () => {
    waits();
    const old = await use(slash, { targets: [tokens.a1] });
    await step("nextRound");
    await take(tokens.h1);
    await reroll(old);
    await commit(old, 1);
    expect([fight.system.log, fight.system.dice]).toEqual([[], []]);
    const after = state();
    await cancel();
    expect(state()).toEqual(after);
    expect(cardOf(old).system.state).toBe("committed");
  });

  it("survives a reload, and a repeated request to cancel does nothing more", async () => {
    const before = state();
    await use(slash, { targets: [tokens.a1] });
    await loadGM();
    const data = { combat: fight.uuid, step: fight.system.step };
    const id = newId();
    await ask("cancelTurn", data, { as: GM, id });
    await loadGM();
    await ask("cancelTurn", data, { as: GM, id });
    expect(state()).toEqual(before);
    expect(fight.actingUnit).toBeNull();
  });

  it("is only for whoever may cancel, and no request can write it", async () => {
    await use(slash, { targets: [tokens.a1], log: [], dice: [{ faces: [6] }] });
    const after = state();
    await expectRefusal(
      ask("cancelTurn", { combat: fight.uuid, step: fight.system.step }, { as: OTHER }),
      "Query.NotOwner",
    );
    expect(state()).toEqual(after);
  });

  it("is written with the card, and a skill check and the luck roll are not in it", async () => {
    await use(slash, { targets: [tokens.a1] });
    expect(written).toHaveLength(1);
    await ask("rollLuck", { unit: tokens.h1.uuid });
    await ask("checkSkill", { unit: tokens.h1.uuid, item: null, difficulty: 3, help: false });
    expect(fight.system.log).toHaveLength(1);
    await cancel();
    const others = messages().filter(({ type }) => type !== "strike");
    expect(others.map(({ system }) => system.state)).toEqual(["committed", "committed"]);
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
    expect(fight.system.log).toHaveLength(1);
  });
});

describe("a fight in two scenes, with another GM", () => {
  it("is taken back on both, and the dice come again", async () => {
    const far = { ...scene, id: "far", tokens: [] };
    const there = addToken("x1", addActor("beast", "adversity"));
    scene.tokens.splice(scene.tokens.indexOf(there), 1);
    far.tokens.push(there);
    there.parent = far;
    const wide = addFight("w", [tokens.h1, there]);
    globalThis.game.combats.contents = [wide];
    await ask("startFight", { combat: wide.uuid, step: "" }, { as: GM });
    hero.system.strikeDice = 5;
    await take(tokens.h1, wide);
    const before = state();
    faces.push(6, 6, 1, 2, 3);
    const first = facesOf(await use(slash, { targets: [there], as: GM }));
    expect(there.actor.system.health.value).toBeGreaterThan(0);

    await loadGM();
    const other = { ...GM, id: "gm2" };
    await step("cancelTurn", wide, other);
    expect(state()).toEqual(before);
    await take(tokens.h1, wide);
    faces.push(4, 4, 4, 4, 4);
    expect(facesOf(await use(slash, { targets: [there], as: GM }))).toEqual(first);
  });
});

describe("in two fights at once", () => {
  let second;
  beforeEach(async () => {
    second = addFight("g", [tokens.h1, tokens.a2]);
    await ask("startFight", { combat: second.uuid, step: "" }, { as: GM });
    hero.system.strikeDice = 5;
    await take(tokens.h1, second);
  });

  it("a cancelled turn takes all back in both, once", async () => {
    slash.system.useLimit = { times: 5, per: "fight" };
    const before = state();
    faces.push(6, 6);
    const answer = await use(slash, { targets: [tokens.a1] });
    expect([fight.system.log.length, second.system.log.length]).toEqual([1, 1]);
    await cancel(second);
    expect(state()).toEqual(before);
    await cancel();
    expect(state()).toEqual(before);
    await take(tokens.h1);
    await take(tokens.h1, second);
    expect(facesOf(await use(slash, { targets: [tokens.a1] }))).toEqual(facesOf(answer));
    expect([fight.system.dice, second.system.dice].map(({ length }) => length)).toEqual([1, 1]);
  });

  it("the one whose turn goes on can still be cancelled after the other", async () => {
    const before = state();
    await use(slash, { targets: [tokens.a1] });
    await step("endTurn");
    await cancel(second);
    expect(state()[0]).toEqual(before[0]);
  });

  describe("where cards gave turns", () => {
    const a2 = () => tokens.a2.actor.uuid;
    const extras = () => [fight, second].map(({ system }) => system.turn.extra);
    const giving = (change) => ({ slots: { after: [t.changeTurns("target", change)] } });
    const finish = () => step("endTurn", second);
    beforeEach(() => use(addItem(hero, "Pass", "extra", giving("extra")), { targets: [tokens.a2] }));

    it("cancelling takes them back in both", async () => {
      expect(extras()).toEqual([[a2()], [a2()]]);
      await cancel();
      expect(extras()).toEqual([[], []]);
      // In the other one its turn goes on.
      expect(second.actingUnit.id).toBe(hero.uuid);
    });

    it("one that is in progress in the other fight goes on, one that is over counts, and there is none after it", async () => {
      await finish();
      await take(tokens.a2, second);
      await finish();
      await take(tokens.a2, second);
      await cancel();
      expect([second.actingUnit.id, second.system.turn.acted.length, extras()]).toEqual([a2(), 3, [[], []]]);
      await finish();
      expect(second.system.round).toBe(2);
    });

    it("one that had not begun is gone, and the round ends without it", async () => {
      await finish();
      await take(tokens.a2, second);
      await cancel();
      await finish();
      expect(second.system.round).toBe(2);
    });

    it("what others gave there in another round stays", async () => {
      const rival = addActor("rival", "adversity");
      const r1 = addToken("r1", rival);
      const combatant = { tokenId: r1.id, token: r1, actor: rival, hidden: false, defeated: false, isDefeated: false };
      second.combatants.push(asDocument("Combatant", `${second.uuid}.Combatant.g9`, { ...combatant, parent: second }));
      await ask("settleFight", { combat: second.uuid, touched: [rival.uuid] }, { as: GM });
      await step("nextRound", second);
      await take(tokens.h1, second);
      await finish();
      await take(r1, second);
      await use(addItem(rival, "Command", "extra", giving("extra")), { unit: r1, targets: [tokens.a2], as: GM });
      expect(extras()).toEqual([[a2(), a2()], [a2()]]);
      await cancel();
      expect(extras()).toEqual([[a2()], [a2()]]);
    });
  });
});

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
    waits();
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
    waits();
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
    waits();
    const blocks = [
      t.choose({ Guard: [t.pool("self", "add", 1, "guard")], Edge: [t.pool("self", "add", 1, "edge")] }),
      t.rollDice(2, 6),
    ];
    slash.system.script = t.script({ after: blocks });
    const run = async (choice) => {
      const { message } = await use(slash, { targets: [tokens.a1] });
      const { log, dice } = fight.system;
      const { length } = written;
      const question = await ask("commitCard", { message, rerolls: 0, answers: [] });
      expect(question.ask).toMatchObject({ options: ["Guard", "Edge"] });
      expect([fight.system.log, fight.system.dice, written.length]).toEqual([log, dice, length]);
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
    waits();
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
    waits();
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

  it("are forgotten with a turn that ends properly, by who used them or waited for them, and with the round", async () => {
    const parry = addItem(mate, "Parry", "reaction", { slots: { after: [t.rollDice(1, 6)] } });
    const react = async () => cardOf(await use(parry, { unit: tokens.m1, as: OTHER })).system.scriptDice[0].faces;
    roll(1, 1, 2);
    await use(slash, { targets: [tokens.a1] });
    expect(await react()).toEqual([2]);
    await again();
    await step("endTurn");
    // The strike is forgotten, the reaction still waits.
    expect(fight.system.dice.map(({ unit }) => unit)).toEqual([mate.uuid]);
    await take(tokens.a1);
    roll(6);
    expect(await react()).toEqual([2]);
    await step("endTurn");
    expect(fight.system.dice).toEqual([]);

    await take(tokens.m1);
    roll(3);
    expect(await react()).toEqual([3]);
    await cancel();
    expect(fight.system.dice).toHaveLength(1);
    await step("nextRound");
    expect(fight.system.dice).toEqual([]);
  });

  it("were all on a card: nothing is rolled ahead", async () => {
    roll(1, 2, 3);
    const answer = await use(slash, { targets: [tokens.a1] });
    const known = JSON.parse(fight.system.dice[0].rolls);
    expect(Object.values(known).map((one) => one.faces)).toEqual(facesOf(answer));
  });
});

/** Reproducible, and spread better than its seed. */
function randomOf(seed) {
  let x = seed * 2654435761;
  return (most) => {
    x = (x + 0x6d2b79f5) | 0;
    let y = Math.imul(x ^ (x >>> 15), 1 | x);
    y = (y + Math.imul(y ^ (y >>> 7), 61 | y)) ^ y;
    return ((y ^ (y >>> 14)) >>> 0) % most;
  };
}

describe("random turns", () => {
  const seen = new Set();
  it.each(Array.from({ length: 60 }, (_, i) => i + 1))("leave nothing behind: %i", async (seed) => {
    const random = randomOf(seed);
    const one = (list) => list[random(list.length)];
    const IDS = ["hexed", "dazed", "burning", "shielded", "supported", "weakened", "quickened"];
    const NAMES = ["strike", "charge", "threat", "edge", "guard", "wounds", "counter"];
    const block = (who) =>
      random(2)
        ? t.pool(who, one(["add", "remove", "set"]), random(4), one(NAMES))
        : random(2)
          ? t.condition(who, one(["add", "remove"]), one(IDS), one([null, t.n(2), t.n(3)]))
          : random(2)
            ? lasting(who, one(IDS), one(["turns", "rounds"]), 1 + random(2))
            : t.changeTurns(who, one(["extra", "lost", "more"]), t.n(1 + random(2)));
    const slots = () => ({
      before: random(3) ? [] : [block("self"), t.changeRoll("dice", random(3)), t.rollDice(1, 6)],
      after: random(3) ? [t.forEach(block("target"), block("self")), t.forEachUnit("everyone", block("unit"))] : [],
    });
    if (random(2)) waits();
    // As it is at the table, and with more cards that take the turn, for more of them to be taken back.
    table.hasOneAction = random(2) > 0;
    const targets = [tokens.a1, tokens.a2, tokens.m1];
    for (const { id, actor } of [...targets, tokens.h1]) {
      Object.assign(actor.system, { threatDice: random(5), edgeDice: random(3), guardDice: random(3), chargeDice: 20 });
      // In every other turn somebody may fall, the acting unit too.
      actor.system.health.max = seed % 2 ? 30 : 3;
      const passive = { fires: one(CAUSED_TRIGGERS), cost: random(2), raisesFallen: random(2) > 0 };
      const useLimit = { times: one([null, 1, 2]), per: one(["turn", "round", "fight"]) };
      const { after } = slots();
      if (random(3))
        // A name of its own, or the copies of one actor would have one card.
        addItem(actor, `Passive ${id}`, "reaction", {
          ...passive,
          useLimit,
          slots: { after: [...after, t.rollDice(1, 6)] },
        });
      for (const id of IDS) if (!random(3)) addEffect(actor, id, random(3));
    }
    hero.system.strikeDice = 30;
    power.system.actionTypes = new Set();
    power.system.script = t.script(slots());
    const types = ["strike", "maneuver", "power", "extra", "strike", "reaction"];
    const cards = types.map((type, i) => addItem(hero, `Card ${i}`, type, { cost: random(3), slots: slots() }));
    cards.push(power);
    const before = state();

    const turn = async (plan) => {
      const told = [];
      for (const { place, aim, isCommitted } of plan) {
        const answer = await play(cards[place], { targets: aim, as: GM }).catch(() => null);
        if (!answer) continue;
        if (answer.state === "pending" && isCommitted && cards[place] !== power) await commit(answer);
        told.push([cardOf(answer).system.faces, cardOf(answer).system.targets?.map((target) => target.faces)]);
      }
      return told;
    };
    const plan = Array.from({ length: 6 }, () => ({
      place: random(cards.length),
      aim: random(2) ? [one(targets)] : [tokens.a1, tokens.a2],
      isCommitted: random(4) > 0,
    }));
    for (const { place } of plan) seen.add(cards[place].type);
    for (let i = 0; i < 300; i += 1) faces.push(1 + random(6));
    const first = await turn(plan);
    for (const { type, system } of messages()) if (type === "action" && system.fired) seen.add("fired");
    const after = state();
    expect(after).not.toEqual(before);
    await cancel();
    expect(state()).toEqual(before);
    // The same cards once more: the same dice and the same results.
    await take(tokens.h1);
    expect(await turn(plan)).toEqual(first);
    const numbers = (all) => all[0].map(([uuid, system]) => [uuid, system]);
    expect(numbers(state())).toEqual(numbers(after));
    await cancel();
    expect(state()).toEqual(before);
  });

  it("used every type of card that was dealt", () => {
    expect([...seen].sort()).toEqual(["boost", "extra", "fired", "maneuver", "power", "reaction", "strike"]);
  });
});
