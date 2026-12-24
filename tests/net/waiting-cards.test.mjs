import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { waitingIn } from "../../src/documents/units.mjs";
import * as t from "../scripting/helpers.mjs";
import {
  GM,
  OTHER,
  PLAYER,
  addActor,
  addFight,
  addItem,
  addToken,
  ask,
  cardOf,
  documents,
  expectRefusal,
  faces,
  fight,
  foe,
  hero,
  setUp,
  slash,
  step,
  take,
  tokens,
  use,
  warnings,
  written,
} from "./play-world.mjs";

// How long a card that is paid waits for its player's choice (Q57), and what comes back when there is nobody left to
// choose for (Q58).

beforeEach(setUp);
afterEach(() => vi.restoreAllMocks());

const { changeRoll, forEach, n } = t;
const ones = () => faces.splice(0, Infinity, ...Array(20).fill(1));
const roll = ({ message }, targets = [{}]) => ask("useAction", { message, targets });
const stateOf = (answer) => cardOf(answer).system.state;

it("what looks after waiting cards is loaded once: a page that is busy later refuses nothing for it", async () => {
  const aim = addItem(hero, "Aim", "strike", { slots: { before: [forEach(changeRoll("dice", 1))] } });
  const opened = await use(aim, { targets: [tokens.a1], open: true });
  const { setTimeout: later } = globalThis;
  // The page was held up for longer than the limit, and its timers come before everything else.
  vi.spyOn(globalThis, "setTimeout").mockImplementation((run, ms) => (ms === 5_000 ? void run() : later(run, ms)));
  ones();
  await expect(roll(opened)).resolves.toMatchObject({ message: opened.message, state: "committed" });
});

describe("a card that waits for its player's choice", () => {
  let aim;
  let opened;
  beforeEach(async () => {
    aim = addItem(hero, "Aim", "strike", { cost: 2, slots: { before: [forEach(changeRoll("dice", 1))] } });
    opened = await use(aim, { targets: [tokens.a1], open: true });
    expect([stateOf(opened), hero.system.chargeDice]).toEqual(["choosing", 4]);
    written.length = 0;
  });

  it("waits beyond the end of its turn", async () => {
    await step("endTurn");
    await take(tokens.a1);
    ones();
    expect(await roll(opened)).toMatchObject({ state: "committed" });
  });

  it("is cancelled when the fight ends, in the same write", async () => {
    await step("endFight");
    expect([stateOf(opened), written.length]).toEqual(["cancelled", 1]);
  });

  it("is cancelled when its unit is knocked out, in the write that does it, and nobody else's is", async () => {
    await step("endTurn");
    await take(tokens.a1);
    hero.system.health.value = 2;
    const claw = addItem(tokens.a1.actor, "Claw", "strike");
    written.length = 0;
    await use(claw, { unit: tokens.a1, targets: [tokens.m1], as: GM });
    expect(stateOf(opened)).toBe("choosing");
    const answer = await use(claw, { unit: tokens.a1, targets: [tokens.h1], as: GM });
    expect(answer.state).toBe("committed");
    expect(hero.system.isDefeated).toBe(true);
    expect([stateOf(opened), written.length]).toEqual(["cancelled", 2]);
    await expect(roll(opened)).resolves.toMatchObject({ state: "cancelled" });
  });

  it.each([
    ["its unit was marked by a GM", () => fight.combatants.forEach((one) => (one.defeated = one.token.actor === hero))],
    ["its fight was deleted", () => (globalThis.game.combats.contents = [])],
  ])("is cancelled at the choice when %s", async (_why, change) => {
    change();
    const answer = await roll(opened);
    expect(answer).toMatchObject({ state: "cancelled", notices: [{ key: "ANIMAPRIME.Action.TooLate" }] });
    expect([stateOf(opened), hero.system.strikeDice, hero.system.chargeDice]).toEqual(["cancelled", 5, 4]);
  });

  it("gives its charge back when all its targets are gone", async () => {
    documents.delete(tokens.a1.uuid);
    documents.delete(tokens.a1.actor.uuid);
    fight.combatants.splice(3, 1);
    const answer = await roll(opened);
    expect(answer).toMatchObject({ state: "cancelled", notices: [{ key: "ANIMAPRIME.Action.UnitGone" }] });
    expect([hero.system.chargeDice, written.length]).toEqual([6, 1]);
  });

  it("tells who used it that its unit is gone, and the others only that it is not theirs", async () => {
    const asked = (as) => ask("useAction", { message: opened.message, targets: [{}] }, { as });
    const ended = (as) => ask("commitCard", { message: opened.message, rerolls: 0 }, { as });
    await expectRefusal(asked(OTHER), "Query.NotOwner");
    documents.delete(tokens.h1.uuid);
    documents.delete(hero.uuid);
    for (const request of [asked, ended]) {
      await expectRefusal(request(PLAYER), "Refusal.OwnerGone");
      await expectRefusal(request(OTHER), "Query.NotOwner");
      cardOf(opened).whisper = ["gm"];
      await expectRefusal(request(PLAYER), "Refusal.OwnerGone");
      await expectRefusal(request(OTHER), "Query.NotFound");
      cardOf(opened).whisper = [];
    }
    expect([stateOf(opened), written]).toEqual(["choosing", []]);
  });

  it("tells who used it nothing of the kind while its unit is there and no longer theirs", async () => {
    hero.owners = [];
    await expectRefusal(roll(opened), "Query.NotOwner");
  });
});

describe("a waiting card and a target that was hidden meanwhile (Q58)", () => {
  const before = [forEach(changeRoll("dice", 1))];
  let aim;
  const open = async (item, targets, more) => {
    const opened = await use(item, { targets, open: true, ...more });
    expect(stateOf(opened)).toBe("choosing");
    return opened;
  };
  /** Hides it as a GM does, who then changes what players must not learn. */
  const hide = (token) => {
    token.hidden = true;
    Object.assign(token.actor.system, { threatDice: 37, powerScale: 4, defense: 41 });
  };
  const textOf = (message) => JSON.stringify([cardOf(message).system, cardOf(message).speaker]);
  beforeEach(() => {
    aim = addItem(hero, "Aim", "strike", { cost: 2, slots: { before } });
  });

  it("is cancelled when nobody else is left, and all comes back, with the action of the turn", async () => {
    const opened = await open(aim, [tokens.a1]);
    const card = textOf(opened);
    hide(tokens.a1);
    written.length = 0;
    const answer = await roll(opened, [{ strikeDice: 2 }]);
    // Word for word what is said of one that was deleted, by the name the card has had from the start.
    const notices = [{ key: "ANIMAPRIME.Action.UnitGone", data: { name: "foe a1" } }];
    expect(answer).toEqual({ message: opened.message, state: "cancelled", notices });
    expect([hero.system.chargeDice, hero.system.strikeDice, fight.system.actions]).toEqual([6, 5, []]);
    expect(written).toHaveLength(1);
    expect(textOf(opened)).toBe(card.replace("choosing", "cancelled"));
    expect(warnings).toEqual([]);
    expect(tokens.a1.actor.system).toMatchObject({ threatDice: 37, guardDice: 0, health: { value: 0 } });
    await expect(roll(opened)).resolves.toMatchObject({ state: "cancelled", notices: [] });
    expect(hero.system.chargeDice).toBe(6);
  });

  it("rolls against the others, and tells of the hidden one no more than of one that is gone", async () => {
    const opened = await open(aim, [tokens.a1, tokens.a2]);
    hide(tokens.a1);
    const answer = await roll(opened, [{ strikeDice: 2, focusDice: 1 }, { strikeDice: 1 }]);
    expect(answer).toEqual({
      ...{ message: opened.message, state: "committed" },
      notices: [{ key: "ANIMAPRIME.Action.UnitGone", data: { name: "foe a1" } }],
    });
    const { targets, aimed } = cardOf(opened).system;
    expect([targets.map(({ unit }) => unit), aimed]).toEqual([[tokens.a2.uuid], []]);
    expect(textOf(opened)).not.toMatch(/37|41|a1/);
    // What was chosen for the hidden one is not spent.
    expect([hero.system.strikeDice, hero.system.actionDice, hero.system.chargeDice]).toEqual([4, 2, 4]);
    expect(tokens.a1.actor.system).toMatchObject({ threatDice: 37, health: { value: 0 } });
  });

  it("is cancelled for a goal too", async () => {
    const system = { progressDice: 0, completed: false, completions: 0, difficulty: 3 };
    const gate = addToken("g1", addActor("gate", "goal", { system }));
    const opened = await open(addItem(hero, "Push", "achievement", { cost: 1, slots: { before } }), [gate]);
    Object.assign(gate, { hidden: true });
    Object.assign(gate.actor.system, { completed: true, difficulty: 37 });
    const answer = await roll(opened);
    const notices = [{ key: "ANIMAPRIME.Action.UnitGone", data: { name: "gate g1" } }];
    expect(answer).toMatchObject({ state: "cancelled", notices });
    expect([hero.system.chargeDice, gate.actor.system.progressDice]).toEqual([6, 0]);
    expect(textOf(opened)).not.toContain("37");
  });

  it("leaves a maneuver its roll, without a target: a style that needs one is refused, and the card waits on", async () => {
    const opened = await open(addItem(hero, "Feint", "maneuver", { slots: { before } }), [tokens.a1]);
    hide(tokens.a1);
    const choose = (style) => ask("useAction", { message: opened.message, style, targets: [] });
    await expectRefusal(choose("cunning"), "Target.noNew");
    expect(await choose("regular")).toMatchObject({ state: "committed", notices: [{ data: { name: "foe a1" } }] });
    expect(cardOf(opened).system).toMatchObject({ target: null, aimed: [] });
    expect(textOf(opened)).not.toMatch(/37|a1/);
  });

  it("goes by who asks: the Gamemaster sees who is hidden and rolls, also for a player's card", async () => {
    const players = await open(aim, [tokens.a2]);
    await step("endTurn");
    await take(tokens.a1);
    const claws = addItem(tokens.a1.actor, "Claws", "strike", { slots: { before } });
    const own = await open(claws, [tokens.m1], { unit: tokens.a1, as: GM });
    for (const token of [tokens.m1, tokens.a2]) token.hidden = true;
    for (const { message } of [own, players]) {
      const answer = await ask("useAction", { message, targets: [{}] }, { as: GM });
      expect(answer).toMatchObject({ state: "committed", notices: [] });
    }
  });

  it("counts one of the player's own as hidden too, as when a card is used", async () => {
    const opened = await open(aim, [tokens.h1]);
    tokens.h1.hidden = true;
    await expectRefusal(use(aim, { targets: [tokens.h1] }), "Query.NotFound");
    expect(await roll(opened)).toMatchObject({ state: "cancelled" });
    expect(hero.system.chargeDice).toBe(6);
  });

  it("rolls as if nothing had been when the target is seen again before the choice", async () => {
    const opened = await open(aim, [tokens.a1]);
    tokens.a1.hidden = true;
    tokens.a1.hidden = false;
    expect(await roll(opened)).toMatchObject({ state: "committed", notices: [] });
  });

  // Only a card that is not rolled was decided on.
  it("stays with a card that was rolled before it was hidden", async () => {
    hero.system.reroll = 1;
    const rolled = await use(slash, { targets: [tokens.a1] });
    expect(stateOf(rolled)).toBe("pending");
    tokens.a1.hidden = true;
    const answer = await ask("commitCard", { message: rolled.message, rerolls: 0 });
    expect(answer).toMatchObject({ state: "committed", notices: [] });
    expect(tokens.a1.actor.system.health.value).toBe(1);
  });

  it("goes back and forward with its turn", async () => {
    const opened = await open(aim, [tokens.a1]);
    tokens.a1.hidden = true;
    await roll(opened);
    const strike = await use(slash, { targets: [tokens.a2] });
    await step("endTurn");
    const [pools, wounds] = [{ ...hero.system }, tokens.a2.actor.system.health.value];
    await step("goBack");
    expect([stateOf(opened), stateOf(strike), hero.system.chargeDice]).toEqual(["cancelled", "cancelled", 6]);
    expect(tokens.a2.actor.system.health.value).toBe(0);
    await step("goForward");
    expect([stateOf(opened), stateOf(strike)]).toEqual(["cancelled", "committed"]);
    expect([{ ...hero.system }, tokens.a2.actor.system.health.value]).toEqual([pools, wounds]);
    await expect(roll(opened)).resolves.toMatchObject({ state: "cancelled" });
  });
});

describe("what still waits when a fight ends (Q66)", () => {
  const pendingStrike = async () => {
    hero.system.reroll = 1;
    ones();
    const answer = await use(slash, { targets: [tokens.a1] });
    expect(stateOf(answer)).toBe("pending");
    return answer;
  };

  it("is cancelled in the same write, rolled or not, and counted before", async () => {
    const aim = addItem(hero, "Aim", "strike", { slots: { before: [forEach(changeRoll("dice", 1))] } });
    const [opened, rolled] = [await use(aim, { targets: [tokens.a1], open: true }), await pendingStrike()];
    const check = await ask("checkSkill", { unit: tokens.h1.uuid, item: null, difficulty: 3 });
    expect(stateOf(check)).toBe("pending");
    expect(waitingIn(fight)).toHaveLength(2);
    written.length = 0;
    await step("endFight");
    expect([stateOf(opened), stateOf(rolled), written.length]).toEqual(["cancelled", "cancelled", 1]);
    expect(stateOf(check)).toBe("pending");
    const commit = ask("commitCard", { message: rolled.message, rerolls: 0, answers: [] });
    await expect(commit).rejects.toMatchObject({ code: "refused" });
  });

  it("is cancelled too when its unit was taken out of the fight before", async () => {
    const rolled = await pendingStrike();
    fight.combatants.splice(0, Infinity, ...fight.combatants.filter(({ token }) => token.actor !== hero));
    await ask("settleFight", { combat: fight.uuid, touched: [hero.uuid] }, { as: GM });
    expect(fight.system.members).not.toContain(hero.uuid);
    expect([stateOf(rolled), waitingIn(fight).length]).toEqual(["pending", 1]);
    await step("endFight");
    expect(stateOf(rolled)).toBe("cancelled");
    const commit = ask("commitCard", { message: rolled.message, rerolls: 0, answers: [] });
    await expect(commit).rejects.toMatchObject({ code: "refused" });
  });

  it("goes on waiting when its unit is in another running fight", async () => {
    const rolled = await pendingStrike();
    const other = addFight("g", [tokens.h1]);
    Object.assign(other.system, { round: 1, members: [hero.uuid] });
    expect(waitingIn(fight)).toEqual([]);
    await step("endFight");
    expect(stateOf(rolled)).toBe("pending");
  });

  it("ends too when its unit is gone but a target took part", async () => {
    const rolled = await pendingStrike();
    for (const { uuid } of [hero, tokens.h1, tokens.h2]) documents.delete(uuid);
    fight.combatants.splice(0, 2);
    await step("endFight");
    expect(stateOf(rolled)).toBe("cancelled");
  });

  it("is told to the GM who is about to end it", async () => {
    let content;
    globalThis.game.i18n.localize = (key, { count = "" } = {}) => `${key}${count}`;
    const confirm = async (options) => ((content = options.content), false);
    globalThis.foundry.applications = { api: { DialogV2: { confirm } } };
    await fight.endCombat();
    expect(content).toBe("<p>ANIMAPRIME.Turn.EndFight</p>");
    await pendingStrike();
    await fight.endCombat();
    expect(content).toContain("ANIMAPRIME.Turn.CardsWait1");
  });
});

describe("cards of a player and units that are hidden (Q56)", () => {
  const storm = { after: [t.forEachUnit("enemies", t.pool("unit", "add", 1, "threat"))] };
  const threats = () => [tokens.a1, tokens.a2, tokens.h1].map(({ actor }) => actor.system.threatDice);
  beforeEach(() => (tokens.a2.hidden = true));

  it("do nothing to them and do not count them", async () => {
    const count = t.pool("self", "add", { type: "unitCount", group: "enemies" }, "edge");
    await use(addItem(hero, "Storm", "power", { slots: { after: [...storm.after, count] } }));
    expect([threats(), hero.system.edgeDice]).toEqual([[1, 0, 0], 1]);
  });

  it("while those of a GM's unit reach whoever is there, itself hidden or not", async () => {
    await step("endTurn");
    await take(tokens.a2);
    const slots = { after: [t.forEachUnit("everyone", t.pool("unit", "add", n(1), "threat"))] };
    await use(addItem(tokens.a2.actor, "Dread", "power", { slots }), { unit: tokens.a2, as: GM });
    expect(threats()).toEqual([1, 1, 1]);
  });
});

describe("a card that fires and takes somebody's boost", () => {
  it("ends it in the write of what set the card off", async () => {
    const boost = addItem(hero, "Power Strike 2", "boost", { cost: 1 });
    const armed = await use(boost);
    foe.system.defense = 1;
    const { actor } = tokens.a1;
    addItem(actor, "Jam", "reaction", { fires: "struck", slots: { after: [{ type: "disarmBoost", who: "cause" }] } });
    addItem(actor, "Jam again", "reaction", {
      ...{ fires: "wounded", useLimit: { times: 1, per: "round" } },
      slots: { after: [t.pool("cause", "add", 1, "threat")] },
    });
    // A mate of the hero has a boost of its own, which stays.
    written.length = 0;
    await use(slash, { targets: [tokens.a1] });
    expect(written).toHaveLength(1);
    // Spent by the strike itself, so there was nothing left to take.
    expect([stateOf(armed), fight.system.boosts]).toEqual(["committed", []]);
    expect(hero.system.threatDice).toBe(1);
    expect(fight.system.uses).toHaveLength(1);
  });

  it("at the start of a turn too", async () => {
    const armed = await use(addItem(hero, "Focus", "boost", { cost: 1 }));
    // Only by hand is one still armed then.
    const { boosts } = fight.system;
    await step("endTurn");
    Object.assign(fight.system, { boosts });
    cardOf(armed).system.state = "pending";
    hero.system.chargeDice = 5;
    const { actor } = tokens.a1;
    addItem(actor, "Hush", "extra", {
      ...{ fires: "turnStart", useLimit: { times: 1, per: "fight" } },
      slots: { after: [t.forEachUnit("enemies", { type: "disarmBoost", who: "unit" })] },
    });
    written.length = 0;
    await take(tokens.a1);
    expect([stateOf(armed), fight.system.boosts, written.length]).toEqual(["cancelled", [], 1]);
    expect([hero.system.chargeDice, fight.system.uses.length]).toEqual([5, 1]);
  });
});
