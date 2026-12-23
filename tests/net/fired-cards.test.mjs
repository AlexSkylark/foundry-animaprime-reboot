/**
 * Cards that fire by themselves, on plain values: who fires at what, in which order, where a chain ends, and the effects of
 * the catalogue (docs/card-effects.md) that need it, each written as a script with its result. That all of it is one write is
 * in use-action.test.mjs and fight.test.mjs.
 */
import { describe, expect, it } from "vitest";
import { fireCards } from "../../src/net/fired-cards.mjs";
import { openLedger } from "../../src/net/ledger.mjs";
import { MOST_CHAINED } from "../../src/rules/chain.mjs";
import { TRIGGERS } from "../../src/rules/triggers.mjs";
import { validateScript } from "../../src/scripting/validate.mjs";
import * as t from "../scripting/helpers.mjs";
import { otherCard, unit } from "./action-helpers.mjs";

const { compare, condition, eventWounds, forEachUnit, has, n, need, pool, script, stat, when } = t;

const hero = (more) => unit("hero", more);
const foe = (more) => unit("foe", { type: "adversity", ...more });
/** A card that fires. `slots` is its script. */
const passive = (
  { id: owner },
  fires,
  slots,
  { times = Infinity, type = "reaction", isWrong = false, ...rest } = {},
) => {
  const value = script(slots);
  if (!isWrong) expect(validateScript(value, { actionType: type, fires })).toEqual([]);
  let used = 0;
  return {
    ...{ owner, fires, card: otherCard(type, rest), script: value },
    ...{ isUsedUp: () => used >= times, use: () => (used += 1) },
  };
};
const turnOf = ({ id, side }) => ({ id: "turnStart", unit: id, side, cause: null, wounds: 0 });
const ROUND_END = { id: "roundEnd", unit: null, cause: null, wounds: 0 };
const struck = (target, cause, wounds = 0) => ({
  ...{ id: "struck", unit: target.id, side: target.side, cause: cause?.id ?? null, wounds },
});
const wounded = (target, cause, wounds = 1) => ({ ...struck(target, cause, wounds), id: "wounded" });

function fire(events, passives, fighters, { round = 2, roll = (dice) => Array(dice).fill(5) } = {}) {
  const ledger = openLedger(fighters);
  const { fired, forGM } = fireCards({ ledger, events, passives, fighters, round, roll });
  const pools = Object.fromEntries(ledger.changes().map((change) => [change.id, change.pools]));
  return { fired, forGM, pools, changes: ledger.changes(), names: fired.map(({ system }) => system.name) };
}

const NOTHING = { fired: [], forGM: [], pools: {}, changes: [], names: [] };

describe("effects of the catalogue that fire by themselves", () => {
  it("C7 Mounting Dread: at the end of the round every enemy gains 1 threat", () => {
    const [boss, a, b] = [foe(), hero(), unit("mate")];
    const dread = passive(boss, "roundEnd", { after: [forEachUnit("enemies", pool("unit", "add", 1, "threat"))] });
    expect(fire([ROUND_END], [dread], [boss, a, b]).pools).toEqual({
      hero: { threatDice: 1 },
      mate: { threatDice: 1 },
    });
  });

  it("C7 Regeneration: the bearer loses 1 threat as its turn starts, and nothing below 0", () => {
    const slots = { after: [pool("self", "remove", 1, "threat")] };
    const boss = foe({ pools: { threatDice: 3 } });
    expect(fire([turnOf(boss)], [passive(boss, "turnStart", slots)], [boss]).pools).toEqual({ foe: { threatDice: 2 } });
    const calm = foe();
    expect(fire([turnOf(calm)], [passive(calm, "turnStart", slots)], [calm]).pools).toEqual({});
  });

  it("C7 Withering: who is marked loses a strike die each turn, until a wound takes the mark", () => {
    const blocks = [{ ...forEachUnit("enemies", pool("unit", "remove", 1, "strike")), condition: "marked" }];
    const [boss, a, b] = [foe(), hero({ conditions: { marked: true } }), unit("mate")];
    const withering = passive(boss, "turnStart", { after: blocks });
    expect(fire([turnOf(boss)], [withering], [boss, a, b]).pools).toEqual({ hero: { strikeDice: 4 } });
  });

  it("C8 Slow Fuse: counts down on the target as the user's turn starts, and goes off at 0", () => {
    const burn = when(compare(stat("unit", "counter"), "atLeast", n(1)), [
      pool("unit", "remove", 1, "counter"),
      when(compare(stat("unit", "counter"), "equal", n(0)), [pool("unit", "add", 4, "threat")]),
    ]);
    const user = hero();
    const fuse = () => passive(user, "turnStart", { after: [forEachUnit("enemies", burn)] }, { type: "extra" });
    const at = (counter) => fire([turnOf(user)], [fuse()], [user, foe({ pools: { counter } })]).pools;
    expect([2, 1, 0].map(at)).toEqual([{ foe: { counter: 1 } }, { foe: { counter: 0, threatDice: 4 } }, {}]);
  });

  it("D1 Parry: a strike that fails to wound costs a strike die and gives the attacker threat", () => {
    const slots = {
      requirements: [need(compare(eventWounds, "equal", n(0))), need(compare(stat("self", "strike"), "atLeast", n(1)))],
      after: [pool("self", "remove", 1, "strike"), pool("cause", "add", 1, "threat")],
    };
    const parry = (events, bearer = hero()) => fire(events, [passive(bearer, "struck", slots)], [bearer, foe()]);
    expect(parry([struck(hero(), foe())]).pools).toEqual({ hero: { strikeDice: 4 }, foe: { threatDice: 1 } });
    // It waits for its moment: a wound, or no die to pay with, is not one, and that is no news.
    for (const one of [
      parry([struck(hero(), foe(), 1)]),
      parry([struck(hero(), foe())], hero({ pools: { strikeDice: 0 } })),
    ])
      expect(one).toEqual(NOTHING);
  });

  it("E3 Avenge: when an ally is wounded, 3 strike dice and a focus die", () => {
    const [user, ally] = [hero({ pools: { actionDice: 1 } }), unit("ally", { type: "ally" })];
    const after = [pool("self", "add", 3, "strike"), pool("self", "add", 1, "focus")];
    const avenge = passive(user, "allyWounded", { after });
    const fighters = [user, ally, foe()];
    expect(fire([wounded(ally, foe())], [avenge], fighters).pools).toEqual({ hero: { strikeDice: 8, actionDice: 2 } });
    for (const other of [user, foe()]) expect(fire([wounded(other, ally)], [avenge], fighters).fired).toEqual([]);
  });

  it("E6 Ward: the next wound of an ally is undone, also the one that knocks it out", () => {
    const ward = (user) =>
      passive(
        user,
        "allyWounded",
        {
          requirements: [need(compare(stat("self", "counter"), "atLeast", n(1)))],
          after: [pool("self", "remove", 1, "counter"), pool("target", "remove", eventWounds, "wounds")],
        },
        { raisesFallen: true },
      );
    const user = hero({ pools: { counter: 1 } });
    const ally = unit("ally", { type: "ally", pools: { wounds: 3 } });
    // Two wounds in a row: there is one ward.
    const result = fire([wounded(ally, foe(), 1), wounded(ally, foe(), 1)], [ward(user)], [user, ally]);
    expect(result.pools).toEqual({ hero: { counter: 0 }, ally: { wounds: 2 } });
  });

  it("G4 Bristling Hide: who strikes and fails to wound gains 1 threat", () => {
    const slots = {
      requirements: [need(compare(eventWounds, "equal", n(0)))],
      after: [pool("cause", "add", 1, "threat")],
    };
    const hide = passive(foe(), "struck", slots);
    expect(fire([struck(foe(), hero())], [hide], [hero(), foe()]).pools).toEqual({ hero: { threatDice: 1 } });
    expect(fire([struck(foe(), hero(), 2)], [hide], [hero(), foe()]).pools).toEqual({});
  });

  it("G4 Death Rattle: as it falls the killer gains 1 threat, and the other minions a strike die", () => {
    const after = [pool("cause", "add", 1, "threat"), forEachUnit("allies", pool("unit", "add", 1, "strike"))];
    const down = foe({ pools: { wounds: 3 }, isFallen: true });
    const other = unit("other", { type: "adversity" });
    const event = { ...wounded(down, hero()), id: "defeated" };
    const { pools, fired } = fire([event], [passive(down, "defeated", { after })], [hero(), down, other]);
    expect(pools).toEqual({ hero: { threatDice: 1 }, other: { strikeDice: 6 } });
    expect(fired[0].system).toMatchObject({ fired: "defeated", state: "committed", actionType: "reaction" });
  });
});

describe("a card that fires", () => {
  it("knows nothing of hidden units when a player owns its unit, and all of them when a GM does (Q56)", () => {
    const [mine, seen] = [hero({ isPlayers: true }), foe({ isHidden: true })];
    const hurt = unit("vehicle", { isHidden: true });
    const thorns = { after: [pool("cause", "add", 1, "threat")] };
    const guard = passive(mine, "allyWounded", { after: [pool("self", "add", 1, "strike")] });
    const answer = passive(mine, "struck", thorns);
    const others = [mine, seen, hurt];
    expect(fire([wounded(hurt, seen), struck(mine, seen)], [guard, answer], others)).toEqual(NOTHING);
    const theirs = passive(seen, "struck", thorns);
    expect(fire([struck(seen, hurt)], [theirs], others).pools).toEqual({ vehicle: { threatDice: 1 } });
    // A hidden unit of a player's still finds itself.
    const own = unit("vehicle", { isHidden: true, isPlayers: true });
    const calm = passive(own, "roundEnd", { after: [forEachUnit("side", pool("unit", "add", 1, "guard"))] });
    expect(fire([ROUND_END], [calm], [mine, own]).pools).toEqual({ hero: { guardDice: 1 }, vehicle: { guardDice: 1 } });
  });

  const gain = { after: [pool("self", "add", 1, "strike")] };

  it("pays its charge, hexed included, or stays still", () => {
    const at = (chargeDice, conditions = {}) => {
      const user = hero({ pools: { chargeDice }, conditions });
      return fire([turnOf(user)], [passive(user, "turnStart", gain, { cost: 2 })], [user]);
    };
    expect(at(2).pools.hero).toEqual({ chargeDice: 0, strikeDice: 6 });
    expect(at(2).fired[0].system.charge).toBe(2);
    expect(at(2, { hexed: true })).toEqual(NOTHING);
    expect(at(3, { hexed: true }).pools.hero.chargeDice).toBe(0);
  });

  it("does so once for each event, in the order of the units, as often as its limit lets it", () => {
    const [user, mate] = [hero(), unit("mate")];
    const cards = [passive(user, "roundEnd", gain, { name: "One" }), passive(mate, "roundEnd", gain, { name: "Two" })];
    expect(fire([ROUND_END], cards, [user, mate]).names).toEqual(["One", "Two"]);
    const limited = passive(user, "struck", gain, { times: 1 });
    expect(fire([struck(user, foe()), struck(user, foe())], [limited], [user, foe()]).pools.hero.strikeDice).toBe(6);
  });

  it("sees what the one before it did, and leaves everything as it was when it cannot do its part", () => {
    const user = hero({ pools: { chargeDice: 1 } });
    const pay = passive(user, "turnStart", { after: [pool("self", "add", 1, "charge")] });
    const dear = passive(user, "turnStart", gain, { cost: 2 });
    expect(fire([turnOf(user)], [pay, dear], [user]).pools.hero).toEqual({ chargeDice: 0, strikeDice: 6 });

    const endless = t.repeat(100, t.repeat(100, pool("self", "add", 1, "strike")));
    const stuck = fire([turnOf(user)], [passive(user, "turnStart", { after: [endless] }, { cost: 1 })], [user]);
    expect(stuck).toEqual({ ...NOTHING, forGM: [expect.objectContaining({ key: "ANIMAPRIME.Action.ScriptStopped" })] });
  });

  it("tells the GM of a script that is wrong for its trigger, and does nothing", () => {
    const user = hero();
    for (const who of ["cause", "target"]) {
      const slots = { after: [pool(who, "add", 1, "threat")] };
      const wrong = passive(user, "turnStart", slots, { isWrong: true });
      const { fired, forGM } = fire([turnOf(user)], [wrong], [user]);
      expect(fired).toEqual([]);
      expect(forGM[0].data.reason).toEqual({ key: "ANIMAPRIME.Script.Problem.wrongTrigger" });
    }
  });

  it("does nothing to who did it when nobody did, or when it is gone", () => {
    const user = hero();
    const back = passive(user, "wounded", { after: [pool("cause", "add", 1, "threat")] });
    expect(fire([wounded(user, null)], [back], [user])).toEqual(NOTHING);
  });

  it("is aimed at who did it to the unit itself, and at the ally it happened to", () => {
    const [user, ally] = [hero(), unit("ally", { type: "ally" })];
    const mark = { after: [condition("target", "add", "marked")] };
    const targets = (event, trigger) =>
      fire([event], [passive(user, trigger, mark)], [user, ally, foe()]).fired[0].system.targets.map(
        ({ name }) => name,
      );
    expect(targets(wounded(user, foe()), "wounded")).toEqual(["foe"]);
    expect(targets(wounded(ally, foe()), "allyWounded")).toEqual(["ally"]);
  });

  it("rolls dice, which its card keeps", () => {
    const user = hero();
    const lucky = passive(user, "turnStart", { after: [t.rollDice(2, 6), pool("self", "add", t.total, "strike")] });
    const { fired, pools } = fire([turnOf(user)], [lucky], [user]);
    expect(pools.hero.strikeDice).toBe(15);
    expect(fired[0].system.scriptDice).toEqual([{ sides: 6, faces: [5, 5] }]);
  });

  it("fires whatever its own dice said: what it needs and does not find, or a limit, stops nothing after a die", () => {
    const user = hero();
    const onOne = (...blocks) => ({ after: [t.rollDice(1, 6), when(compare(t.total, "equal", n(1)), blocks)] });
    const tooMuch = t.repeat(t.math(stat("self", "strike"), "multiply", n(99)), pool("self", "add", 1, "guard"));
    for (const slots of [onOne(pool("cause", "add", 1, "threat")), onOne(tooMuch)]) {
      const fires = (face) =>
        fire([wounded(user, null)], [passive(user, "wounded", slots, { cost: 1 })], [user], { roll: () => [face] });
      for (const face of [1, 2]) {
        const { fired, pools } = fires(face);
        expect(fired[0].system).toMatchObject({ charge: 1, scriptDice: [{ faces: [face] }] });
        expect(pools).toEqual({ hero: { chargeDice: 3 } });
      }
      expect([fires(1).forGM.length, fires(2).forGM.length]).toEqual([1, 0]);
    }
  });

  it("does not name a unit that players do not see", () => {
    const [user, ghost] = [hero(), foe({ isHidden: true })];
    const back = passive(user, "struck", { after: [pool("cause", "add", 1, "threat")] });
    expect(fire([struck(user, ghost)], [back], [user, ghost]).fired[0].system.targets).toMatchObject([{ name: "" }]);
  });

  it("tells a player's unit nothing of who did it when players do not see that one, not even that somebody did", () => {
    const ghost = foe({ isHidden: true });
    const targetsOf = (bearer) => {
      const calm = passive(bearer, "struck", { after: [pool("self", "add", 1, "guard")] });
      return fire([struck(bearer, ghost)], [calm], [bearer, ghost]).fired[0].system.targets;
    };
    expect(targetsOf(hero({ isPlayers: true }))).toEqual([]);
    expect(targetsOf(hero())).toMatchObject([{ name: "" }]);
  });

  it("gets back what it paid when its script stops after it did something", () => {
    const user = hero();
    const back = passive(
      user,
      "wounded",
      { after: [pool("self", "add", 1, "strike"), pool("cause", "add", 1, "threat")] },
      { cost: 2 },
    );
    expect(fire([wounded(user, null)], [back], [user])).toEqual(NOTHING);
  });

  it.each(TRIGGERS.map(({ id }) => [id]))("does nothing once its unit is knocked out: %s", (trigger) => {
    const down = hero({ isFallen: true });
    const ally = unit("ally", { type: "ally" });
    const about = trigger.startsWith("ally") ? ally : down;
    const { on } = TRIGGERS.find(({ id }) => id === trigger);
    const event = { ...wounded(about, foe()), id: on };
    // It still does what it does as it falls.
    expect(fire([event], [passive(down, trigger, gain)], [down, ally, foe()]).fired).toHaveLength(
      +(trigger === "defeated"),
    );
  });
});

describe("a chain", () => {
  const hurt = (who) => ({ after: [{ ...pool(who, "add", 1, "wounds"), keep: "everything" }] });
  const tough = { maxWounds: 999 };

  it("goes on with what a card sets off, and knows who did it", () => {
    const [user, ally, enemy] = [hero(), unit("ally", { type: "ally" }), foe()];
    const back = passive(user, "wounded", hurt("cause"), { name: "Back" });
    const joy = passive(enemy, "wounded", { after: [pool("cause", "add", 1, "threat")] }, { name: "Joy" });
    const { names, pools } = fire([wounded(user, enemy)], [back, joy], [user, ally, enemy]);
    expect(names).toEqual(["Back", "Joy"]);
    expect(pools).toEqual({ foe: { wounds: 1 }, hero: { threatDice: 1 } });
  });

  it("of two cards that set each other off ends, and the GM is told", () => {
    const [user, enemy] = [hero(tough), foe(tough)];
    const cards = [passive(user, "wounded", hurt("cause")), passive(enemy, "wounded", hurt("cause"))];
    const { fired, forGM } = fire([wounded(user, enemy)], cards, [user, enemy]);
    // The first was set off by the event itself.
    expect(fired).toHaveLength(MOST_CHAINED + 1);
    expect(forGM).toEqual([{ key: "ANIMAPRIME.Action.ChainCut", data: { name: "The reaction", count: MOST_CHAINED } }]);
  });

  it("ends by itself when one of them falls", () => {
    const [user, enemy] = [hero({ maxWounds: 3 }), foe({ maxWounds: 2 })];
    const cards = [passive(user, "wounded", hurt("cause")), passive(enemy, "wounded", hurt("cause"))];
    const { fired, forGM, pools } = fire([wounded(user, enemy)], cards, [user, enemy]);
    expect(pools).toEqual({ foe: { wounds: 2 }, hero: { wounds: 1 } });
    expect([fired.length, forGM]).toEqual([3, []]);
  });

  it("does not count cards that one event sets off, however many units have one", () => {
    const crowd = Array.from({ length: MOST_CHAINED + 5 }, (_none, i) => unit(`u${i}`));
    const cards = crowd.map((one) => passive(one, "roundEnd", { after: [pool("self", "add", 1, "strike")] }));
    const { fired, forGM } = fire([ROUND_END], cards, crowd);
    expect([fired.length, forGM]).toEqual([crowd.length, []]);
  });
});

it("knows the conditions and the round of now", () => {
  const user = hero({ conditions: { shielded: true } });
  const slots = {
    requirements: [need(has("self", "shielded"))],
    after: [pool("self", "add", t.roundNumber, "strike")],
  };
  const { pools } = fire([turnOf(user)], [passive(user, "turnStart", slots)], [user], { round: 4 });
  expect(pools.hero.strikeDice).toBe(9);
});
