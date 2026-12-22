import { describe, expect, it } from "vitest";
import {
  actingId,
  cancelTurn,
  changeFaction,
  endTurn,
  join,
  nextRound,
  start,
  takeTurn,
  takeTurnBlocker,
} from "../../src/rules/turn-order.mjs";

const unit = (id, faction, extra = {}) => ({
  id,
  faction,
  isAlly: false,
  defeated: false,
  hidden: false,
  state: "idle",
  actedOrder: null,
  ...extra,
});
const pc = (id, extra) => unit(id, "friendly", extra);
const ally = (id, extra) => unit(id, "friendly", { isAlly: true, ...extra });
const foe = (id, extra) => unit(id, "hostile", extra);

/** The list after a transition that must have been allowed. */
const done = (result) => {
  expect(result.rejected).toBeNull();
  return result.combatants;
};
const begin = (...units) => done(start(units));
/** Each named unit takes its turn and ends it. */
const play = (list, ...ids) => ids.reduce((l, id) => done(endTurn(done(takeTurn(l, id)))), list);
const set = (list, id, changes) => list.map((c) => (c.id === id ? { ...c, ...changes } : c));
const states = (list) => Object.fromEntries(list.map((c) => [c.id, c.state]));
const available = (list) => list.filter((c) => takeTurnBlocker(list, c.id) === null).map((c) => c.id);
const deepFreeze = (list) => Object.freeze(list.map((c) => Object.freeze({ ...c })));

const expectRejected = (result, list, reason) => {
  expect(result).toEqual({ combatants: list, effects: [], rejected: reason });
  expect(result.combatants).toBe(list);
};

describe("a round", () => {
  it("opens with the friendly side choosing", () => {
    const result = start([pc("a"), pc("b"), foe("x")]);
    expect(states(result.combatants)).toEqual({ a: "waiting", b: "waiting", x: "idle" });
    expect(result.effects).toEqual([]);
    expect(actingId(result.combatants)).toBeNull();
  });

  it("taking a turn closes the choice and announces the start of the turn", () => {
    const result = takeTurn(begin(pc("a"), pc("b"), foe("x")), "b");
    expect(states(result.combatants)).toEqual({ a: "idle", b: "acted", x: "idle" });
    expect(result.effects).toEqual([{ type: "startOfTurn", id: "b" }]);
    expect(actingId(result.combatants)).toBe("b");
  });

  it("alternates sides", () => {
    let list = begin(pc("a"), pc("b"), foe("x"), foe("y"));
    list = play(list, "a");
    expect(available(list)).toEqual(["x", "y"]);
    list = play(list, "y");
    expect(available(list)).toEqual(["b"]);
    list = play(list, "b");
    expect(available(list)).toEqual(["x"]);
  });

  it("a side goes on when the other has nobody left to act", () => {
    let list = play(begin(pc("a"), pc("b"), pc("c"), foe("x")), "a", "x", "b");
    expect(available(list)).toEqual(["c"]);
    list = done(takeTurn(list, "c"));
    expect(endTurn(list).effects).toEqual([{ type: "roundEnded" }]);
  });

  it("holds allies back until every other friendly unit has acted", () => {
    let list = begin(ally("z"), pc("a"), pc("b"), foe("x"), foe("y"));
    expect(available(list)).toEqual(["a", "b"]);
    list = play(list, "a", "x");
    expect(available(list)).toEqual(["b"]);
    list = play(list, "b", "y");
    expect(available(list)).toEqual(["z"]);
  });

  it("skips defeated units", () => {
    let list = begin(pc("a"), pc("b", { defeated: true }), foe("x", { defeated: true }), foe("y"));
    expect(available(list)).toEqual(["a"]);
    list = play(list, "a");
    expect(available(list)).toEqual(["y"]);
    expect(endTurn(done(takeTurn(list, "y"))).effects).toEqual([{ type: "roundEnded" }]);
  });

  it("skips hidden units", () => {
    let list = begin(pc("a"), pc("b", { hidden: true }), foe("x", { hidden: true }), foe("y"));
    expect(states(list)).toEqual({ a: "waiting", b: "idle", x: "idle", y: "idle" });
    list = play(list, "a");
    expect(states(list)).toEqual({ a: "acted", b: "idle", x: "idle", y: "waiting" });
    expect(endTurn(done(takeTurn(list, "y"))).effects).toEqual([{ type: "roundEnded" }]);
  });

  it("offers a unit revived before the end of the round its turn", () => {
    let list = play(begin(pc("a"), foe("x", { defeated: true }), foe("y")), "a");
    list = done(takeTurn(list, "y"));
    list = done(endTurn(set(list, "x", { defeated: false })));
    expect(available(list)).toEqual(["x"]);
  });

  it("ends after the last unit's turn and opens the next with everybody fresh", () => {
    const last = done(takeTurn(play(begin(pc("a"), foe("x")), "a"), "x"));
    const result = endTurn(last);
    expect(result).toEqual({
      combatants: [pc("a", { state: "waiting" }), foe("x")],
      effects: [{ type: "roundEnded" }],
      rejected: null,
    });
  });

  it("can be cut short", () => {
    const list = done(takeTurn(begin(pc("a"), pc("b"), foe("x")), "a"));
    const result = nextRound(list);
    expect(states(result.combatants)).toEqual({ a: "waiting", b: "waiting", x: "idle" });
    expect(result.effects).toEqual([{ type: "roundEnded" }]);
  });

  it("ends when every unit that has not acted is defeated during the last turn", () => {
    const list = done(takeTurn(begin(pc("a"), foe("x")), "a"));
    expect(endTurn(set(list, "x", { defeated: true })).effects).toEqual([{ type: "roundEnded" }]);
  });
});

describe("cancelTurn", () => {
  it("during a turn, restores the state from before it was taken", () => {
    const opening = begin(pc("a"), pc("b"), ally("z"), foe("x"), foe("y"));
    expect(cancelTurn(done(takeTurn(opening, "a")))).toEqual({ combatants: opening, effects: [], rejected: null });

    const later = play(opening, "a", "x", "b");
    expect(done(cancelTurn(done(takeTurn(later, "y"))))).toEqual(later);
  });

  it("while a side is choosing, resumes the turn that ended last without starting it again", () => {
    const during = done(takeTurn(play(begin(pc("a"), foe("x"), foe("y")), "a"), "x"));
    const result = cancelTurn(done(endTurn(during)));
    expect(result).toEqual({ combatants: during, effects: [], rejected: null });
    expect(actingId(result.combatants)).toBe("x");
  });

  it("walks back step by step to the opening of the round, and no further", () => {
    const history = [begin(pc("a"), pc("b"), foe("x"))];
    for (const id of ["a", "x"]) {
      history.push(done(takeTurn(history.at(-1), id)));
      history.push(done(endTurn(history.at(-1))));
    }
    let list = history.pop();
    while (history.length) {
      list = done(cancelTurn(list));
      expect(list).toEqual(history.pop());
    }
    expectRejected(cancelTurn(list), list, "noTurnToCancel");
  });

  it("does not offer the turn again to units defeated meanwhile", () => {
    const list = done(takeTurn(begin(pc("a"), pc("b")), "a"));
    expect(states(done(cancelTurn(set(list, "b", { defeated: true }))))).toEqual({ a: "waiting", b: "idle" });
  });
});

describe("join", () => {
  const newcomer = { id: "n", isAlly: false, defeated: false, hidden: false };

  it("may go at once when its side is choosing", () => {
    const list = done(join(begin(pc("a"), foe("x")), { ...newcomer, faction: "friendly" }));
    expect(available(list)).toEqual(["a", "n"]);
  });

  it("waits for its side's next go when the other side is choosing", () => {
    let list = done(join(begin(pc("a"), foe("x")), { ...newcomer, faction: "hostile" }));
    expect(states(list)).toEqual({ a: "waiting", x: "idle", n: "idle" });
    list = play(list, "a");
    expect(available(list)).toEqual(["x", "n"]);
  });

  it("does not interrupt a turn in progress, and extends the round", () => {
    let list = done(takeTurn(begin(pc("a")), "a"));
    list = done(join(list, { ...newcomer, faction: "friendly" }));
    expect(actingId(list)).toBe("a");
    list = done(endTurn(list));
    expect(available(list)).toEqual(["n"]);
  });

  it("refuses a unit that is already there, so that it cannot act twice", () => {
    const list = play(begin(pc("a"), foe("x")), "a");
    expectRejected(join(list, { ...newcomer, id: "a", faction: "friendly" }), list, "alreadyInCombat");
  });
});

describe("changeFaction", () => {
  it("lets the unit go with its new side when that side is choosing", () => {
    const list = done(changeFaction(begin(pc("a"), foe("v"), foe("x")), "v", "friendly"));
    expect(list.find((c) => c.id === "v")).toMatchObject({ faction: "friendly", state: "waiting" });
  });

  it("takes the choice away when the new side is not choosing", () => {
    const list = done(changeFaction(begin(pc("a"), pc("v"), foe("x")), "v", "hostile"));
    expect(available(list)).toEqual(["a"]);
    expect(available(play(list, "a"))).toEqual(["v", "x"]);
  });

  it("does not give a second turn to a unit that has acted", () => {
    const list = done(changeFaction(play(begin(pc("v"), pc("a"), foe("x")), "v"), "v", "hostile"));
    expect(list.find((c) => c.id === "v")).toMatchObject({ faction: "hostile", state: "acted", actedOrder: 0 });
    expect(available(list)).toEqual(["x"]);
  });
});

describe("transitions that are not allowed", () => {
  const opening = begin(pc("a"), pc("b"), ally("z"), foe("x"), pc("h", { hidden: true }), pc("d", { defeated: true }));
  const during = done(takeTurn(opening, "a"));
  const hostilesChoose = done(endTurn(during));

  it.each([
    ["the other side's unit", opening, "x", "wrongSide"],
    ["a unit that has acted", hostilesChoose, "a", "alreadyActed"],
    ["the acting unit again", during, "a", "alreadyActed"],
    ["anybody during a turn", during, "b", "turnInProgress"],
    ["an ally too early", opening, "z", "allyTooEarly"],
    ["a defeated unit", opening, "d", "defeated"],
    ["a hidden unit", opening, "h", "hidden"],
    ["a unit that is not there", opening, "nobody", "unknownCombatant"],
    ["anybody before the start", [pc("a")], "a", "noSideChoosing"],
  ])("takeTurn by %s", (_, list, id, reason) => {
    expect(takeTurnBlocker(list, id)).toBe(reason);
    expectRejected(takeTurn(list, id), list, reason);
  });

  it("takeTurn by a unit revived after its side began choosing", () => {
    let list = play(begin(pc("a"), pc("b"), pc("d", { defeated: true }), foe("x")), "a", "x");
    list = set(list, "d", { defeated: false });
    expectRejected(takeTurn(list, "d"), list, "notOffered");
    expect(available(play(list, "b"))).toEqual(["d"]);
  });

  it("endTurn while a side is choosing", () => expectRejected(endTurn(opening), opening, "sideStillChoosing"));
  it("cancelTurn before anybody has acted", () => expectRejected(cancelTurn(opening), opening, "noTurnToCancel"));
  it("changeFaction of a unit that is not there", () =>
    expectRejected(changeFaction(opening, "nobody", "hostile"), opening, "unknownCombatant"));
});

/*
 * Situations where the legacy rules break "every eligible unit acts exactly once per round". They are pinned, not
 * endorsed: see rules-spec Q18 to Q21.
 */
describe("legacy behaviour that breaks once per round", () => {
  // legacy behaviour, see Q18
  it("nobody can act when the only standing friendlies are allies as the round opens", () => {
    const list = begin(pc("a", { defeated: true }), ally("z"), foe("x"));
    expect(available(list)).toEqual([]);
    expect(takeTurnBlocker(list, "z")).toBe("allyTooEarly");
    expect(endTurn(list).rejected).toBe("sideStillChoosing");
    expect(cancelTurn(list).rejected).toBe("noTurnToCancel");
    expect(available(done(nextRound(list)))).toEqual([]);
  });

  // legacy behaviour, see Q18
  it("nobody can act when every friendly is defeated as the round opens", () => {
    const list = begin(pc("a", { defeated: true }), foe("x"));
    expect(available(list)).toEqual([]);
    expect(endTurn(list).rejected).toBe("sideStillChoosing");
  });

  // legacy behaviour, see Q18
  it("nobody can act when the last unit that could go is defeated while its side is choosing", () => {
    const list = set(play(begin(pc("a"), foe("x"), foe("y", { defeated: true })), "a"), "x", { defeated: true });
    expect(available(list)).toEqual([]);
    expect(endTurn(list).rejected).toBe("sideStillChoosing");
    expect(endTurn(done(cancelTurn(list))).effects).toEqual([{ type: "roundEnded" }]);
  });

  // legacy behaviour, see Q18
  it("nobody can act when the turn of a unit defeated during it is cancelled and its side has nobody else", () => {
    const list = done(cancelTurn(set(done(takeTurn(begin(pc("a"), foe("x")), "a")), "a", { defeated: true })));
    expect(states(list)).toEqual({ a: "waiting", x: "idle" });
    expect(available(list)).toEqual([]);
    expect(endTurn(list).rejected).toBe("sideStillChoosing");
  });

  // legacy behaviour, see Q19
  it("nobody can act in a combat without friendlies", () => {
    const list = begin(foe("x"), foe("y"));
    expect(takeTurnBlocker(list, "x")).toBe("noSideChoosing");
    expect(endTurn(list).rejected).toBe("noTurnToEnd");
  });

  // legacy behaviour, see Q20
  it("a unit changing to a side that has finished loses its turn", () => {
    let list = done(takeTurn(play(begin(pc("a"), foe("v"), foe("x")), "a"), "x"));
    list = done(changeFaction(list, "v", "friendly"));
    expect(list.find((c) => c.id === "v").state).toBe("acted");
    expect(actingId(list)).toBe("x");
    expect(endTurn(list).effects).toEqual([{ type: "roundEnded" }]);
  });

  // legacy behaviour, see Q20
  it("a unit changing to the acting side as it finishes takes over the turn in progress", () => {
    const before = done(takeTurn(begin(pc("a"), foe("v"), foe("x")), "a"));
    const result = changeFaction(before, "v", "friendly");
    expect(actingId(result.combatants)).toBe("v");
    expect(result.effects).toEqual([]);
    expect(states(done(cancelTurn(result.combatants)))).toEqual({ a: "acted", v: "waiting", x: "idle" });
  });

  // legacy behaviour, see Q20
  it("cancelling takes back every unit that changed side since the last turn was taken", () => {
    let list = done(takeTurn(begin(pc("a"), foe("v"), foe("w"), foe("x")), "a"));
    list = done(changeFaction(done(changeFaction(list, "v", "friendly")), "w", "friendly"));
    expect(actingId(list)).toBe("w");
    expect(states(done(cancelTurn(list)))).toEqual({ a: "acted", v: "waiting", w: "waiting", x: "idle" });
  });

  // legacy behaviour, see Q21
  it("a unit that acted, hidden as the round ends and revealed in the next, misses that round", () => {
    let list = play(begin(pc("a"), foe("x"), foe("y")), "a", "x");
    list = done(endTurn(done(takeTurn(set(list, "x", { hidden: true }), "y"))));
    list = set(list, "x", { hidden: false });
    expect(states(list)).toEqual({ a: "waiting", x: "acted", y: "idle" });
    // It even counts as the latest to act once the first unit of the new round takes its turn.
    list = begin(pc("a"), foe("x", { hidden: true, state: "acted", actedOrder: 10 }), foe("y"));
    expect(actingId(set(done(takeTurn(list, "a")), "x", { hidden: false }))).toBe("x");
  });

  // legacy behaviour, see Q21
  it("hiding the acting unit hands the turn back to the unit that acted before it", () => {
    const list = done(takeTurn(play(begin(pc("a"), foe("x"), foe("y")), "a"), "x"));
    expect(actingId(set(list, "x", { hidden: true }))).toBe("a");
  });

  // legacy behaviour, see Q21
  it("nobody can act when the only friendly is hidden as the round opens", () => {
    const list = set(begin(pc("a"), foe("x")), "a", { hidden: true });
    expect(available(list)).toEqual([]);
    expect(endTurn(list).rejected).toBe("noTurnToEnd");
  });

  // legacy behaviour, see Q21
  it("revealing a unit that was hidden while waiting interrupts the turn in progress", () => {
    let list = set(begin(pc("a"), pc("b"), foe("x")), "b", { hidden: true });
    list = set(done(takeTurn(list, "a")), "b", { hidden: false });
    expect(actingId(list)).toBeNull();
    expect(available(list)).toEqual(["b"]);
  });
});

/* -------------------------------------------- */
/*  Generated sequences                         */
/* -------------------------------------------- */

/** mulberry32: a small seeded generator, so that a failure can be reproduced. */
function generator(seed) {
  const next = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
  return { chance: (p) => next() < p, pick: (array) => array[Math.floor(next() * array.length)] };
}

function randomUnits(random, prefix, count) {
  return Array.from({ length: count }, (_, i) => {
    const kind = random.pick([pc, pc, ally, foe, foe]);
    return kind(`${prefix}${i}`, { defeated: random.chance(0.15), hidden: random.chance(0.1) });
  });
}

function randomNewcomer(random, step) {
  const { id, faction, isAlly, defeated, hidden } = randomUnits(random, `j${step}-`, 1)[0];
  return { id, faction, isAlly, defeated, hidden };
}

/**
 * The legacy turn order: `initiative` arithmetic transcribed from reference/legacy-v11, AnimaPrimeCombat.js and
 * AnimaPrimeCombatTracker.js, with Foundry's sort. An operation that threw there throws here.
 */
class LegacyCombat {
  constructor(units) {
    this.units = units.map(({ id, faction, isAlly, defeated, hidden }) => {
      return { id, faction, isAlly, defeated, hidden, initiative: null };
    });
  }
  get turns() {
    const value = (c) => c.initiative ?? -Infinity;
    return [...this.units].sort((a, b) => (value(a) === value(b) ? (a.id > b.id ? 1 : -1) : value(b) - value(a)));
  }
  get onQueue() {
    return this.turns.filter((c) => c.initiative > 1000 && !c.hidden);
  }
  get outOfQueue() {
    return this.turns.filter((c) => c.initiative <= 1000 && !c.hidden);
  }
  get waitingTurn() {
    return this.turns.filter((c) => c.initiative <= 1000 && c.initiative > 0 && !c.hidden);
  }
  get notWaitingTurn() {
    return this.turns.filter((c) => c.initiative <= 0 && !c.hidden);
  }
  side(faction) {
    return this.turns.filter((c) => c.faction === faction && !c.hidden);
  }
  min(units) {
    return units.length ? units.reduce((prev, curr) => (prev.initiative < curr.initiative ? prev : curr)) : null;
  }
  get(id) {
    return this.units.find((c) => c.id === id);
  }
  reset(units, takeTurn) {
    units.forEach((c, i) => (c.initiative = (takeTurn ? 1000 : 0) - i));
  }
  /** The conditions on the Take Turn button in combat-tracker.hbs. */
  hasButton(id) {
    const c = this.get(id);
    const othersFirst = this.waitingTurn.some((o) => o.faction === "friendly" && !o.isAlly);
    return !c.hidden && c.initiative <= 1000 && c.initiative > 0 && !c.defeated && !(c.isAlly && othersFirst);
  }
  nextRound() {
    this.reset(this.side("friendly"), true);
    this.reset(this.side("hostile"), false);
  }
  takeTurn(id) {
    const last = this.min(this.onQueue);
    this.get(id).initiative = last ? last.initiative - 10 : 10000;
    this.reset(this.outOfQueue, false);
  }
  endTurn() {
    if (this.waitingTurn.length) return;
    if (this.outOfQueue.every((c) => c.defeated)) return this.nextRound();
    let faction = this.min(this.onQueue).faction;
    let next = [];
    while (!next.length) {
      faction = faction === "friendly" ? "hostile" : "friendly";
      next = this.outOfQueue.filter((c) => c.faction === faction && !c.defeated);
    }
    this.reset(next, true);
  }
  cancelTurn() {
    const last = this.min(this.onQueue);
    if (!last) return;
    if (this.waitingTurn.length) return this.reset(this.outOfQueue, false);
    this.reset(
      [
        last,
        ...this.onQueue.filter(
          (c) => c.initiative % 10 !== 0 && c.initiative > last.initiative && c.initiative < last.initiative + 10,
        ),
        ...this.outOfQueue.filter((c) => c.faction === last.faction && !c.defeated),
      ],
      true,
    );
  }
  join(newcomer) {
    const joined = { ...newcomer, initiative: null };
    this.units.push(joined);
    if (!this.waitingTurn.length) return;
    const { faction } = this.waitingTurn.find((c) => c.initiative === 1000);
    if (joined.faction === faction) joined.initiative = this.min(this.waitingTurn).initiative - 1;
  }
  changeFaction(id, faction) {
    const moved = this.get(id);
    moved.faction = faction;
    if (moved.initiative > 1000) return;
    moved.initiative = 9999;
    moved.initiative = this.min(this.side(faction)).initiative - 1;
    this.reset(this.waitingTurn, true);
    this.reset(this.notWaitingTurn, false);
  }
  /** The same state in the new terms. */
  get combatants() {
    return this.units.map(({ initiative, ...c }) => ({
      ...c,
      state: initiative > 1000 ? "acted" : initiative > 0 ? "waiting" : "idle",
      actedOrder: initiative > 1000 ? 10000 - initiative : null,
    }));
  }
  get actingId() {
    return this.waitingTurn.length ? null : (this.min(this.onQueue)?.id ?? null);
  }
}

describe("compared with the legacy initiative arithmetic", () => {
  it("reaches the same state after every operation", () => {
    const random = generator(20110);
    const counts = {};
    const count = (name) => (counts[name] = (counts[name] ?? 0) + 1);

    for (let game = 0; game < 500; game++) {
      let list = randomUnits(random, "u", random.pick([2, 3, 4, 5, 6, 8]));
      const legacy = new LegacyCombat(list);
      list = done(start(list));
      legacy.nextRound();

      for (let step = 0; step < 60; step++) {
        const name = random.pick(
          "take take take take take end end end end cancel nextRound defeat hide side join remove".split(" "),
        );
        const target = random.pick(list);
        let result = null;
        let threw = false;
        const inLegacy = (operation) => {
          try {
            operation();
          } catch (error) {
            if (!(error instanceof TypeError)) throw error;
            threw = true;
          }
        };

        if (name === "take") {
          const allowed = legacy.hasButton(target.id);
          result = takeTurn(list, target.id);
          expect(result.rejected === null).toBe(allowed);
          if (allowed) legacy.takeTurn(target.id);
        } else if (name === "end") {
          result = endTurn(list);
          inLegacy(() => legacy.endTurn());
          // With nobody to hand the turn over from, legacy crashed without changing anything.
          expect(result.rejected === "noTurnToEnd").toBe(threw);
        } else if (name === "cancel") {
          result = cancelTurn(list);
          legacy.cancelTurn();
        } else if (name === "nextRound") {
          if (random.chance(0.8)) continue;
          result = nextRound(list);
          legacy.nextRound();
        } else if (name === "defeat" || name === "hide") {
          const field = name === "defeat" ? "defeated" : "hidden";
          list = set(list, target.id, { [field]: !target[field] });
          legacy.get(target.id)[field] = !target[field];
        } else if (name === "side") {
          const faction = target.faction === "friendly" ? "hostile" : "friendly";
          if (target.isAlly) continue;
          result = changeFaction(list, target.id, faction);
          // A hidden unit joining an empty side crashed after its state had been changed; the state still agrees.
          inLegacy(() => legacy.changeFaction(target.id, faction));
        } else if (name === "join") {
          const choosing = legacy.waitingTurn;
          const headless = choosing.length > 0 && !choosing.some((c) => c.initiative === 1000);
          const bothSides = new Set(choosing.map((c) => c.faction)).size > 1;
          // Legacy crashed, or picked a side by accident of numbering, in these two cases. See WP-011.
          if (list.length > 9 || headless || bothSides) continue;
          const newcomer = randomNewcomer(random, step);
          result = join(list, newcomer);
          legacy.join(newcomer);
        } else {
          if (list.length < 3 || random.chance(0.7)) continue;
          list = list.filter((c) => c.id !== target.id);
          legacy.units = legacy.units.filter((c) => c.id !== target.id);
        }

        if (result) list = result.combatants;
        count(result?.rejected ? `${name} rejected` : name);
        expect(list).toEqual(legacy.combatants);
        expect(actingId(list)).toBe(legacy.actingId);
      }
    }
    // The comparison is worth something only if every operation really took place, often.
    for (const name of "take end cancel nextRound defeat hide side join remove".split(" ")) {
      expect(counts[name], name).toBeGreaterThan(200);
    }
  });
});

describe("once per round", () => {
  /** Plays the round to its end with random choices; returns how many turns each unit started meanwhile. */
  function finishRound(random, list) {
    const taken = new Map();
    for (let guard = 0; guard < 100; guard++) {
      const choices = available(list);
      if (choices.length) {
        const result = takeTurn(list, random.pick(choices));
        const [{ id }] = result.effects;
        taken.set(id, (taken.get(id) ?? 0) + 1);
        list = result.combatants;
      } else {
        const result = endTurn(list);
        if (result.rejected) throw new Error(`Nobody can go on: ${JSON.stringify(list)}`);
        if (result.effects.some((e) => e.type === "roundEnded")) return taken;
        list = result.combatants;
      }
    }
    throw new Error("The round does not end");
  }

  /** Whether nobody can take a turn and there is none to end: Q18, Q19 and Q21. */
  const isStuck = (list) => !available(list).length && endTurn(list).rejected !== null;

  /*
   * The walk avoids the situations pinned above, and only those: a character "hero" keeps standing on the friendly
   * side (Q18, Q19); a change by the GM, or cancelling the turn of a unit defeated during it, is skipped if it leaves
   * nobody able to go on (Q18, Q19, Q21); nobody changes to a side that has finished (Q20); nobody is hidden after having
   * acted (Q21).
   */
  it("from any state, each unit still able to act does so exactly once and the others not again", () => {
    const random = generator(11);
    let rounds = 0;
    let changes = 0;

    for (let game = 0; game < 150; game++) {
      let list = begin(pc("hero"), ...randomUnits(random, "u", random.pick([1, 2, 3, 5, 7])));
      let turns = new Map();

      for (let step = 0; step < 60; step++) {
        const frozen = deepFreeze(list);

        // From here, whatever is chosen, the round completes.
        const rest = finishRound(random, frozen);
        for (const c of frozen) {
          const eligible = !c.defeated && !c.hidden && c.state !== "acted";
          expect(rest.get(c.id) ?? 0, c.id).toBe(eligible ? 1 : 0);
        }

        // Then the walk itself goes on, with interference from the GM.
        const target = random.pick(frozen.filter((c) => c.id !== "hero"));
        const name = random.pick("play play play play play play play cancel join defeat hide side".split(" "));
        let result = { combatants: frozen, effects: [] };
        if (name === "play") {
          const choices = available(frozen);
          result = choices.length ? takeTurn(frozen, random.pick(choices)) : endTurn(frozen);
          expect(result.rejected).toBeNull();
        } else if (name === "cancel") {
          result = cancelTurn(frozen);
        } else if (name === "join" && frozen.length < 10) {
          result = join(frozen, randomNewcomer(random, step));
        } else if (name === "defeat") {
          result.combatants = set(frozen, target.id, { defeated: !target.defeated });
        } else if (name === "hide" && target.state !== "acted") {
          result.combatants = set(frozen, target.id, { hidden: !target.hidden });
        } else if (name === "side" && !target.isAlly) {
          const faction = target.faction === "friendly" ? "hostile" : "friendly";
          const newSidePending = frozen.some((c) => c.faction === faction && !c.hidden && c.state !== "acted");
          if (newSidePending || target.state === "acted") result = changeFaction(frozen, target.id, faction);
        }
        if (name !== "play" && isStuck(result.combatants)) {
          if (name === "cancel") expect(frozen.find((c) => c.id === actingId(frozen)).defeated).toBe(true);
          continue;
        }
        if (name !== "play" && result.combatants !== frozen) changes++;

        list = result.combatants;
        for (const effect of result.effects) {
          if (effect.type === "startOfTurn") turns.set(effect.id, (turns.get(effect.id) ?? 0) + 1);
        }
        if (result.effects.some((e) => e.type === "roundEnded")) {
          for (const c of frozen) if (!c.defeated && !c.hidden) expect(turns.get(c.id), c.id).toBe(1);
          for (const count of turns.values()) expect(count).toBeLessThanOrEqual(1);
          turns = new Map();
          rounds++;
        } else {
          // A cancelled turn was not taken.
          for (const c of frozen) {
            const now = list.find((u) => u.id === c.id);
            if (c.state === "acted" && now.state !== "acted") turns.set(c.id, turns.get(c.id) - 1);
          }
        }
      }
    }
    expect(rounds).toBeGreaterThan(200);
    expect(changes).toBeGreaterThan(500);
  });
});
