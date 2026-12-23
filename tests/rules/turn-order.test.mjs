import { describe, expect, it } from "vitest";
import {
  MOST_TURNS,
  actingId,
  actionsAllowed,
  cancelTurn,
  choosingSide,
  endTurn,
  giveTurns,
  join,
  nextRound,
  settle,
  start,
  takeTurn,
  takeTurnBlocker,
  turnKey,
  turnsOf,
} from "../../src/rules/turn-order.mjs";

const unit = (id, faction, extra = {}) => ({
  id,
  faction,
  isAlly: false,
  defeated: false,
  hidden: false,
  ...extra,
});
const pc = (id, extra) => unit(id, "friendly", extra);
const ally = (id, extra) => unit(id, "friendly", { isAlly: true, ...extra });
const foe = (id, extra) => unit(id, "hostile", extra);

const DOWN = { defeated: true };
const HIDDEN = { hidden: true };

/** A fight: the record of the round and the units as they are now. Methods return a new fight. */
class Fight {
  constructor(turn, units, effects = []) {
    Object.assign(this, { turn, units, effects });
  }
  /** After a transition that must have been allowed. */
  after({ turn, effects, rejected }) {
    expect(rejected).toBeNull();
    return new Fight(turn, this.units, effects);
  }
  take(id) {
    return this.after(takeTurn(this.turn, this.units, id));
  }
  end() {
    return this.after(endTurn(this.turn, this.units));
  }
  cancel() {
    return this.after(cancelTurn(this.turn, this.units));
  }
  /** Each named unit takes its turn and ends it. */
  play(...ids) {
    return ids.reduce((fight, id) => fight.take(id).end(), this);
  }
  /** The GM changes who is in the fight; the caller tells the module, as it should. */
  with(units) {
    return new Fight(settle(this.turn, units).turn, units);
  }
  set(id, changes) {
    return this.with(this.units.map((u) => (u.id === id ? { ...u, ...changes } : u)));
  }
  add(newcomer) {
    const units = [...this.units, newcomer];
    return new Fight(settle(join(this.turn, [newcomer.id]), units).turn, units);
  }
  remove(id) {
    return this.with(this.units.filter((u) => u.id !== id));
  }
  /** What cards give a unit and take from it. */
  give(id, { extra = 0, lost = 0 }) {
    return new Fight(giveTurns(this.turn, [{ id, turns: { extra, lost } }]), this.units);
  }
  get key() {
    return turnKey(this.turn);
  }
  get acting() {
    return actingId(this.turn, this.units);
  }
  get choosing() {
    return choosingSide(this.turn, this.units);
  }
  get available() {
    return this.units.filter((u) => this.blocker(u.id) === null).map((u) => u.id);
  }
  blocker(id) {
    return takeTurnBlocker(this.turn, this.units, id);
  }
}

const begin = (...units) => new Fight(start(units).turn, units);
const ROUND_ENDED = [{ type: "roundEnded" }];

describe("a round", () => {
  it("opens with the friendly side choosing", () => {
    const units = [pc("a"), pc("b"), foe("x")];
    expect(start(units)).toEqual({
      turn: { side: "friendly", acting: null, acted: [], started: [], joined: [], extra: [], lost: [], more: [] },
      effects: [],
      rejected: null,
    });
    const fight = begin(...units);
    expect(fight.choosing).toBe("friendly");
    expect(fight.acting).toBeNull();
    expect(fight.available).toEqual(["a", "b"]);
  });

  it("taking a turn closes the choice and announces the start of the turn", () => {
    const fight = begin(pc("a"), pc("b"), foe("x")).take("b");
    expect(fight.acting).toBe("b");
    expect(fight.choosing).toBeNull();
    expect(fight.available).toEqual([]);
    expect(fight.effects).toEqual([{ type: "startOfTurn", id: "b" }]);
  });

  it("alternates sides", () => {
    let fight = begin(pc("a"), pc("b"), foe("x"), foe("y")).play("a");
    expect(fight.available).toEqual(["x", "y"]);
    fight = fight.play("y");
    expect(fight.available).toEqual(["b"]);
    expect(fight.play("b").available).toEqual(["x"]);
  });

  it("a side goes on when the other has nobody left to act", () => {
    const fight = begin(pc("a"), pc("b"), pc("c"), foe("x")).play("a", "x", "b");
    expect(fight.available).toEqual(["c"]);
    expect(fight.take("c").end().effects).toEqual(ROUND_ENDED);
  });

  it("holds allies back until every other friendly unit has acted", () => {
    let fight = begin(ally("z"), pc("a"), pc("b"), foe("x"), foe("y"));
    expect(fight.available).toEqual(["a", "b"]);
    fight = fight.play("a", "x");
    expect(fight.available).toEqual(["b"]);
    expect(fight.play("b", "y").available).toEqual(["z"]);
  });

  it("skips defeated and hidden units", () => {
    let fight = begin(pc("a"), pc("b", DOWN), pc("c", HIDDEN), foe("x", DOWN), foe("y"), foe("w", HIDDEN));
    expect(fight.available).toEqual(["a"]);
    fight = fight.play("a");
    expect(fight.available).toEqual(["y"]);
    expect(fight.take("y").end().effects).toEqual(ROUND_ENDED);
  });

  it("ends after the last unit's turn and opens the next with everybody fresh", () => {
    const fight = begin(pc("a"), foe("x"));
    const next = fight.play("a").take("x").end();
    expect(next.effects).toEqual(ROUND_ENDED);
    expect(next.turn).toEqual(fight.turn);
  });

  it("can be cut short", () => {
    const { units } = begin(pc("a"), pc("b"), foe("x"));
    expect(nextRound(start(units).turn, units)).toEqual({ ...start(units), effects: ROUND_ENDED });
  });

  it("ends when every unit that has not acted is defeated during the last turn", () => {
    expect(begin(pc("a"), foe("x")).take("a").set("x", DOWN).end().effects).toEqual(ROUND_ENDED);
  });
});

describe("cancelTurn", () => {
  it("during a turn, gives the choice back to the unit's side", () => {
    const opening = begin(pc("a"), pc("b"), ally("z"), foe("x"), foe("y"));
    const fight = opening.take("a").cancel();
    expect(fight.effects).toEqual([]);
    expect(fight.turn).toEqual({ ...opening.turn, started: ["a"] });
    expect(fight.available).toEqual(["a", "b"]);
  });

  it("keeps the side of a unit that fell in it, for whoever cancels brings it back in the same write", () => {
    const fight = begin(pc("a"), foe("x")).take("a").set("a", DOWN).cancel();
    expect(fight.turn).toMatchObject({ side: "friendly", acting: null, acted: [] });
    expect([fight.choosing, fight.available]).toEqual(["hostile", ["x"]]);
    expect(fight.set("a", { defeated: false }).choosing).toBe("friendly");
  });

  it("while a side is choosing, resumes the turn that ended last without starting it again", () => {
    const during = begin(pc("a"), foe("x"), foe("y")).play("a").take("x");
    const fight = during.end().cancel();
    expect(fight.turn).toEqual(during.turn);
    expect(fight.effects).toEqual([]);
    expect(fight.acting).toBe("x");
  });

  it("walks back step by step to the opening of the round, and no further", () => {
    const history = [begin(pc("a"), pc("b"), foe("x"))];
    for (const id of ["a", "x"]) {
      history.push(history.at(-1).take(id));
      history.push(history.at(-1).end());
    }
    let fight = history.pop();
    const { started } = fight.turn;
    while (history.length) {
      fight = fight.cancel();
      expect(fight.turn).toEqual({ ...history.pop().turn, started });
    }
    expect(cancelTurn(fight.turn, fight.units)).toEqual({ turn: fight.turn, effects: [], rejected: "noTurnToCancel" });
  });

  it("passes over a hidden unit, and keeps the order in which turns ended", () => {
    let fight = begin(pc("a"), foe("x"), foe("y")).play("a", "x").set("x", HIDDEN).cancel();
    expect(fight.acting).toBe("a");
    fight = fight.end().set("x", { hidden: false }).cancel();
    expect(fight.acting).toBe("a");
  });
});

describe("joining (Q51)", () => {
  it("gives a turn from the next round on, whichever side is choosing", () => {
    for (const comes of [pc("n"), foe("n")]) {
      const fight = begin(pc("a"), foe("x")).add(comes);
      expect(fight.available).toEqual(["a"]);
      expect(fight.blocker("n")).toBe("joined");
      expect(fight.play("a").available).toEqual(["x"]);
      const next = fight.play("a", "x");
      expect(next.turn.joined).toEqual([]);
      expect(next.blocker("n")).toBe(comes.faction === "friendly" ? null : "wrongSide");
    }
    expect(begin(pc("a"), foe("x")).add(pc("n")).play("a", "x").available).toEqual(["a", "n"]);
  });

  it("neither interrupts a turn nor extends the round", () => {
    const fight = begin(pc("a")).take("a").add(pc("n"));
    expect(fight.acting).toBe("a");
    const next = fight.end();
    expect(next.effects).toEqual(ROUND_ENDED);
    expect(next.available).toEqual(["a", "n"]);
  });

  it("does not hold back the allies of the round", () => {
    expect(begin(ally("z"), foe("x")).add(pc("n")).available).toEqual(["z"]);
  });

  it("leaves a round to be ended by hand when only newcomers are left", () => {
    const fight = begin(pc("a"), foe("x")).add(pc("n")).remove("a").remove("x");
    expect([fight.acting, fight.choosing, fight.available]).toEqual([null, null, []]);
    expect(fight.end().available).toEqual(["n"]);
  });

  it("is what somebody does who left and came back, before or after acting", () => {
    const fight = begin(pc("a"), pc("b"), foe("x"));
    const early = fight.remove("b").add(pc("b"));
    expect(early.available).toEqual(["a"]);
    const late = fight.play("a").remove("a").add(pc("a"));
    expect(late.available).toEqual(["x"]);
    expect(late.play("x", "b").available).toEqual(["b", "a"]);
  });

  it("cancelling does not resume the turn that somebody had before leaving", () => {
    const fight = begin(pc("a"), foe("x"), foe("y")).play("a", "x");
    const back = fight.remove("x").add(foe("x"));
    expect(back.cancel().acting).toBe("a");
    expect(back.remove("a").add(pc("a")).turn).toMatchObject({ acted: ["a", "x"], joined: ["x", "a"] });
    const { turn, units } = back.remove("a").add(pc("a"));
    expect(cancelTurn(turn, units).rejected).toBe("noTurnToCancel");
  });

  it("is recorded once, and gives back the very state when there is nothing new", () => {
    const { turn } = begin(pc("a")).add(pc("n"));
    expect(join(turn, ["n", "m", "m"]).joined).toEqual(["n", "m"]);
    expect(join(turn, ["n"])).toBe(turn);
    expect(join(turn, [])).toBe(turn);
  });
});

describe("transitions that are not allowed", () => {
  const opening = begin(pc("a"), pc("b"), ally("z"), foe("x"), pc("h", HIDDEN), pc("d", DOWN));
  const during = opening.take("a");

  it.each([
    ["the other side's unit", opening, "x", "wrongSide"],
    ["a unit that has acted", during.end(), "a", "alreadyActed"],
    ["the acting unit again", during, "a", "alreadyActed"],
    ["anybody during a turn", during, "b", "turnInProgress"],
    ["an ally too early", opening, "z", "allyTooEarly"],
    ["a defeated unit", opening, "d", "defeated"],
    ["a hidden unit", opening, "h", "hidden"],
    ["a unit that is not there", opening, "nobody", "unknownCombatant"],
  ])("takeTurn by %s", (_, { turn, units }, id, reason) => {
    expect(takeTurnBlocker(turn, units, id)).toBe(reason);
    const result = takeTurn(turn, units, id);
    expect(result).toEqual({ turn, effects: [], rejected: reason });
    expect(result.turn).toBe(turn);
  });

  it("endTurn while a side is choosing", () => {
    const { turn, units } = opening;
    expect(endTurn(turn, units)).toEqual({ turn, effects: [], rejected: "sideStillChoosing" });
  });
});

describe("fallen units (Q18)", () => {
  it("an ally may act when every character is down as the round opens", () => {
    expect(begin(pc("a", DOWN), ally("z"), foe("x")).available).toEqual(["z"]);
  });

  it("a side with only fallen units is passed over", () => {
    expect(begin(pc("a", DOWN), foe("x")).available).toEqual(["x"]);
    expect(begin(pc("a"), pc("b"), foe("x", DOWN)).play("a").available).toEqual(["b"]);
  });

  it("the other side chooses when the last unit that could go falls during the choice", () => {
    expect(begin(pc("a"), pc("b"), foe("x")).play("a").set("x", DOWN).available).toEqual(["b"]);
  });

  it("the round can be ended when the last unit left to act falls during the choice", () => {
    const fight = begin(pc("a"), foe("x")).play("a").set("x", DOWN);
    expect(fight.choosing).toBeNull();
    expect(fight.acting).toBeNull();
    expect(fight.end().effects).toEqual(ROUND_ENDED);
  });

  it("cancelling the turn of a unit that fell during it lets the fight go on", () => {
    expect(begin(pc("a"), foe("x")).take("a").set("a", DOWN).cancel().available).toEqual(["x"]);
  });

  it("a character revived while its side chooses goes at once, before the allies", () => {
    const fight = begin(pc("a"), pc("d", DOWN), ally("z"), foe("x")).play("a", "x");
    expect(fight.available).toEqual(["z"]);
    expect(fight.set("d", { defeated: false }).available).toEqual(["d"]);
  });

  it("falling during its own turn does not end the turn", () => {
    expect(begin(pc("a"), foe("x")).take("a").set("a", DOWN).acting).toBe("a");
  });
});

describe("a round no friendly can open (Q19)", () => {
  it("is opened by the hostile side", () => {
    const fight = begin(foe("x"), foe("y"));
    expect(fight.available).toEqual(["x", "y"]);
    expect(fight.play("x", "y").available).toEqual(["x", "y"]);
  });

  it("gives the opening of the next one to a friendly that joins", () => {
    const fight = begin(foe("x"), foe("y")).add(pc("n"));
    expect(fight.play("x").available).toEqual(["y"]);
    expect(fight.play("x", "y").available).toEqual(["n"]);
  });
});

describe("changing side (Q20)", () => {
  const toFriendly = { faction: "friendly" };
  const toHostile = { faction: "hostile" };

  it("before acting, to a side that has finished: the unit still acts this round", () => {
    const fight = begin(pc("a"), foe("v"), foe("x")).play("a").take("x").set("v", toFriendly);
    expect(fight.acting).toBe("x");
    expect(fight.end().available).toEqual(["v"]);
  });

  it("does not take over the turn in progress", () => {
    const fight = begin(pc("a"), foe("v"), foe("x")).take("a").set("v", toFriendly);
    expect(fight.acting).toBe("a");
    expect(fight.end().play("x").available).toEqual(["v"]);
  });

  it("goes at once when the new side is choosing, whoever else is down there", () => {
    const fight = begin(pc("a"), pc("d", DOWN), pc("b"), foe("v"), foe("x")).play("a", "x").set("v", toFriendly);
    expect(fight.available).toEqual(["b", "v"]);
  });

  it("loses the choice when the new side is not choosing", () => {
    const fight = begin(pc("a"), pc("v"), foe("x")).set("v", toHostile);
    expect(fight.available).toEqual(["a"]);
    expect(fight.play("a").available).toEqual(["v", "x"]);
  });

  it("hands the choice over when the unit was the last to have it", () => {
    const fight = begin(pc("a"), pc("b"), foe("v")).play("a").set("v", toFriendly);
    expect(fight.acting).toBeNull();
    expect(fight.available).toEqual(["b", "v"]);
  });

  it("after acting, gives no second turn", () => {
    const fight = begin(pc("v"), pc("a"), foe("x")).play("v").set("v", toHostile);
    expect(fight.blocker("v")).toBe("alreadyActed");
    expect(fight.available).toEqual(["x"]);
  });

  it("cancelling never offers the turn to both sides", () => {
    const fight = begin(pc("a"), pc("b"), pc("v"), foe("x")).play("a", "x").take("b").set("v", toHostile).cancel();
    expect(fight.available).toEqual(["b"]);
  });

  // legacy behaviour: the turn counts for the side the unit is on when it ends
  it("during its own turn, the side opposite its new one goes next", () => {
    const fight = begin(pc("a"), pc("b"), foe("v"), foe("x")).play("a").take("v").set("v", toFriendly);
    expect(fight.acting).toBe("v");
    expect(fight.end().available).toEqual(["x"]);
    expect(fight.remove("v").available).toEqual(["x"]);
  });
});

describe("hiding and removing (Q21)", () => {
  const show = { hidden: false };

  it("a unit hidden after acting and revealed in the next round acts in it", () => {
    let fight = begin(pc("a"), foe("x"), foe("y")).play("a", "x").set("x", HIDDEN).play("y");
    fight = fight.set("x", show).play("a");
    expect(fight.available).toEqual(["x", "y"]);
  });

  it("a unit hidden after acting and revealed in the same round does not act again", () => {
    const fight = begin(pc("a"), foe("x"), foe("y")).play("a", "x").set("x", HIDDEN).set("x", show);
    expect(fight.available).toEqual(["y"]);
  });

  it.each([
    ["hiding", (fight, id) => fight.set(id, HIDDEN)],
    ["removing", (fight, id) => fight.remove(id)],
  ])("%s the acting unit ends its turn, and the other side goes", (_, leave) => {
    // The first unit of the round, where legacy locked the fight.
    let fight = leave(begin(pc("a"), pc("b"), foe("x")).take("a"), "a");
    expect(fight.acting).toBeNull();
    expect(fight.available).toEqual(["x"]);

    // A later one, where legacy gave the turn back to the unit before it.
    fight = leave(begin(pc("a"), pc("b"), foe("x"), foe("y")).play("a").take("x"), "x");
    expect(fight.acting).toBeNull();
    expect(fight.available).toEqual(["b"]);

    // The last of the round.
    fight = leave(begin(pc("a"), foe("x")).play("a").take("x"), "x");
    expect(fight.end().effects).toEqual(ROUND_ENDED);
  });

  it("the turn of a unit that was hidden during it stays ended when it is revealed", () => {
    const fight = begin(pc("a"), foe("x")).take("a").set("a", HIDDEN).set("a", show);
    expect(fight.acting).toBeNull();
    expect(fight.available).toEqual(["x"]);
    expect(fight.cancel().acting).toBe("a");
  });

  it.each([
    ["hiding", (fight, id) => fight.set(id, HIDDEN)],
    ["removing", (fight, id) => fight.remove(id)],
  ])("%s the last unit that could go hands the choice to the other side", (_, leave) => {
    let fight = leave(begin(pc("a"), pc("b"), foe("x")).play("a"), "x");
    expect(fight.acting).toBeNull();
    expect(fight.available).toEqual(["b"]);

    fight = leave(begin(pc("a"), foe("x")), "a");
    expect(fight.available).toEqual(["x"]);
  });

  it("removing a unit that went because the other side had nobody still passes the go to that side", () => {
    const fight = begin(pc("a"), pc("b"), pc("c"), foe("x")).play("a").set("x", DOWN).take("b");
    expect(fight.with([pc("a"), pc("c"), foe("x"), foe("y")]).available).toEqual(["x", "y"]);
  });

  it("revealing a unit during a turn does not stop the turn", () => {
    const fight = begin(pc("a"), pc("b"), foe("x")).set("b", HIDDEN).take("a").set("b", show);
    expect(fight.acting).toBe("a");
    expect(fight.end().play("x").available).toEqual(["b"]);
  });

  it("settle returns the very state it was given when there is nothing to record", () => {
    const { turn, units } = begin(pc("a"), foe("x")).take("a");
    expect(settle(turn, units).turn).toBe(turn);
    expect(settle(turn, [...units, pc("n")]).turn).toBe(turn);
  });

  it("the fight goes on even if the caller does not settle", () => {
    const { turn } = begin(pc("a"), pc("b"), foe("x")).take("a");
    const units = [pc("b"), foe("x")];
    expect(actingId(turn, units)).toBeNull();
    expect(choosingSide(turn, units)).toBe("hostile");
    expect(takeTurn(turn, units, "x").rejected).toBeNull();
  });
});

describe("start of turn (Q22)", () => {
  it("is announced once per round, however often the turn is taken and cancelled", () => {
    let fight = begin(pc("a"), pc("b"), foe("x")).take("a").cancel().take("a");
    expect(fight.acting).toBe("a");
    expect(fight.effects).toEqual([]);
    fight = fight.cancel().take("b");
    expect(fight.effects).toEqual([{ type: "startOfTurn", id: "b" }]);
  });

  it("is announced again in the next round", () => {
    const fight = begin(pc("a")).take("a").cancel().take("a").end();
    expect(fight.take("a").effects).toEqual([{ type: "startOfTurn", id: "a" }]);
  });
});

const turnLost = (id) => ({ type: "turnLost", id });

describe("several turns in a round", () => {
  const TWO = { turns: 2 };

  it("are taken with the go of the unit's side, each with a start and a key of its own", () => {
    let fight = begin(pc("a"), pc("b"), foe("x", TWO)).play("a").take("x");
    expect([fight.key, fight.effects]).toEqual(["x", [{ type: "startOfTurn", id: "x" }]]);
    fight = fight.end();
    expect(fight.available).toEqual(["b"]);
    expect(fight.blocker("x")).toBe("wrongSide");
    fight = fight.play("b").take("x");
    expect([fight.key, fight.effects]).toEqual(["x#2", [{ type: "startOfTurn", id: "x" }]]);
    fight = fight.end();
    expect(fight.effects).toEqual(ROUND_ENDED);
    expect(fight.turn).toEqual(begin(pc("a"), foe("x")).turn);
  });

  it("follow each other when nobody else is left", () => {
    const fight = begin(foe("x", { turns: 3 })).play("x", "x");
    expect(fight.available).toEqual(["x"]);
    expect(fight.blocker("x")).toBeNull();
    expect(fight.take("x").end().effects).toEqual(ROUND_ENDED);
  });

  it("hold the allies back until the last of them is taken", () => {
    const fight = begin(pc("a", TWO), ally("z"), foe("x", TWO)).play("a", "x");
    expect(fight.available).toEqual(["a"]);
    expect(fight.play("a", "x").available).toEqual(["z"]);
  });

  it("are cancelled one by one, the last first, without another start", () => {
    let fight = begin(pc("a", TWO), foe("x")).play("a", "x").take("a").cancel();
    expect(fight.turn.acted).toEqual(["a", "x"]);
    fight = fight.take("a");
    expect([fight.key, fight.effects]).toEqual(["a#2", []]);
    fight = fight.cancel().cancel().cancel().cancel();
    expect([fight.acting, fight.key, fight.turn.acted]).toEqual(["a", "a", ["a"]]);
    expect(fight.cancel().turn.acted).toEqual([]);
  });

  it("resume the last of them when a side is choosing", () => {
    const fight = begin(pc("a", TWO), foe("x")).play("a", "x").take("a").end();
    // The round went on to the next, which cannot be taken back.
    expect(cancelTurn(fight.turn, fight.units).rejected).toBe("noTurnToCancel");
    const open = begin(pc("a", TWO), pc("b"), foe("x")).play("a", "x", "a").cancel();
    expect([open.key, open.turn.acted]).toEqual(["a#2", ["a", "x", "a"]]);
  });

  it("change with the unit in the middle of a round", () => {
    const fight = begin(pc("a"), pc("b"), foe("x")).play("a", "x");
    expect(fight.set("a", TWO).available).toEqual(["a", "b"]);
    expect(begin(foe("x", TWO)).play("x").set("x", { turns: 1 }).blocker("x")).toBe("alreadyActed");
  });
});

describe("a turn that a card gives", () => {
  it("is one more in this round, also after the last, and is gone with the round", () => {
    let fight = begin(pc("a"), foe("x")).play("a").take("x").give("a", { extra: 1 }).end();
    expect([fight.effects, fight.available]).toEqual([[], ["a"]]);
    fight = fight.take("a");
    expect(fight.key).toBe("a#2");
    fight = fight.end();
    expect([fight.effects, fight.turn.extra]).toEqual([ROUND_ENDED, []]);
    expect(fight.play("a", "x").effects).toEqual(ROUND_ENDED);
  });

  it("goes with the round when it is not taken", () => {
    const fight = begin(pc("a"), foe("x")).take("a").give("a", { extra: 2 });
    const next = fight.after(nextRound(fight.turn, fight.units)).play("a", "x");
    expect(next.effects).toEqual(ROUND_ENDED);
  });

  it("is of no use to who has just joined or is knocked out", () => {
    const fight = begin(pc("a"), foe("x")).add(pc("n")).give("n", { extra: 1 });
    expect(fight.blocker("n")).toBe("joined");
    expect(begin(pc("a"), pc("d", DOWN)).give("d", { extra: 1 }).available).toEqual(["a"]);
  });

  it("changes nothing in the state it was given, and gives it back when there is nothing to give", () => {
    const { turn } = begin(pc("a"));
    Object.values(turn).forEach((value) => Object.freeze(value));
    Object.freeze(turn);
    expect(giveTurns(turn, [{ id: "a" }])).toBe(turn);
    expect(giveTurns(turn, [{ id: "a", turns: { extra: 1, lost: 2 } }])).toEqual({
      ...turn,
      extra: ["a"],
      lost: ["a", "a"],
    });
  });

  it("has a limit for each unit", () => {
    const many = { extra: 999_999, lost: 999_999 };
    const given = [
      { id: "a", turns: many },
      { id: "a", turns: many },
      { id: "b", turns: { extra: 1, lost: 0 } },
    ];
    const { extra, lost } = giveTurns(begin(pc("a")).turn, given);
    expect([extra.length, lost.length, extra.at(-1)]).toEqual([MOST_TURNS + 1, MOST_TURNS, "b"]);
  });
});

describe("one more action (Q65)", () => {
  const more = (fight, id, count = 1) =>
    new Fight(giveTurns(fight.turn, [{ id, turns: { more: count } }]), fight.units);
  const allowed = ({ turn }) => actionsAllowed(turn);

  it("is for the turn in progress alone, also when that is cancelled and taken again", () => {
    let fight = begin(pc("a", { turns: 2 }), foe("x")).take("a");
    expect(allowed(fight)).toBe(1);
    fight = more(fight, "a", 2);
    expect(allowed(fight)).toBe(3);
    expect(allowed(fight.cancel().take("a"))).toBe(3);
    fight = fight.end().take("x");
    expect(allowed(fight)).toBe(1);
    fight = fight.end().take("a");
    expect([fight.key, allowed(fight)]).toEqual(["a#2", 1]);
    fight = more(fight, "a");
    expect([fight.turn.more, allowed(fight)]).toEqual([["a", "a", "a#2"], 2]);
    expect(fight.end().turn.more).toEqual([]);
  });

  it("is nothing for who does not have the turn, and has a limit", () => {
    const fight = begin(pc("a"), foe("x")).take("a");
    expect(more(fight, "x").turn.more).toEqual([]);
    expect(allowed(more(fight, "a", 999_999))).toBe(MOST_TURNS + 1);
    expect(allowed(more(begin(pc("a")), "a"))).toBe(1);
  });
});

describe("a turn that is lost", () => {
  it("is the one the unit has yet to take, and is made up for at the end of the round", () => {
    let fight = begin(pc("a"), pc("b"), foe("x")).take("a").give("b", { lost: 1 }).end();
    expect(fight.blocker("b")).toBe("lostTurn");
    fight = fight.take("x").end();
    expect(fight.effects).toEqual([turnLost("b"), ...ROUND_ENDED]);
    expect([fight.turn.lost, fight.available]).toEqual([[], ["a", "b"]]);
  });

  it("is that of the next round for who has acted, or is acting", () => {
    let fight = begin(pc("a"), pc("b"), foe("x")).play("a").take("x").give("a", { lost: 1 }).give("x", { lost: 1 });
    expect([fight.acting, fight.blocker("a")]).toEqual(["x", "alreadyActed"]);
    fight = fight.end().take("b").end();
    expect(fight.effects).toEqual(ROUND_ENDED);
    expect([fight.available, fight.blocker("a"), fight.blocker("x")]).toEqual([["b"], "lostTurn", "lostTurn"]);
    fight = fight.take("b").end();
    expect(fight.effects).toEqual([turnLost("a"), turnLost("x"), ...ROUND_ENDED]);
    expect([fight.available, fight.turn.lost]).toEqual([["a", "b"], []]);
  });

  it("takes one of several, and an extra one makes up for it", () => {
    let fight = begin(pc("a"), foe("x", { turns: 2 }))
      .give("x", { lost: 1 })
      .play("a")
      .take("x")
      .end();
    expect(fight.effects).toEqual([turnLost("x"), ...ROUND_ENDED]);
    fight = begin(pc("a"), foe("x")).give("x", { extra: 1, lost: 1 }).play("a").take("x").end();
    expect([fight.effects, fight.turn.lost]).toEqual([[turnLost("x"), ...ROUND_ENDED], []]);
  });

  it("frees the allies who wait for the unit", () => {
    expect(begin(pc("a"), ally("z")).give("a", { lost: 1 }).available).toEqual(["z"]);
  });

  it("is still to come for who could not have acted: knocked out, hidden or just joined", () => {
    for (const state of [DOWN, HIDDEN]) {
      let fight = begin(pc("a"), foe("x", state)).give("x", { lost: 1 }).take("a").end();
      expect([fight.effects, fight.turn.lost]).toEqual([ROUND_ENDED, ["x"]]);
      fight = fight.set("x", { hidden: false, defeated: false }).take("a").end();
      expect([fight.effects, fight.turn.lost]).toEqual([[turnLost("x"), ...ROUND_ENDED], []]);
    }
    const fight = begin(pc("a")).add(foe("n")).give("n", { lost: 1 }).take("a").end();
    expect(fight.turn.lost).toEqual(["n"]);
  });

  it("that everybody loses leaves rounds that are ended by hand, until they are made up for", () => {
    let fight = begin(pc("a"), foe("x")).give("a", { lost: 2 }).give("x", { lost: 1 });
    expect([fight.choosing, fight.available, fight.acting]).toEqual([null, [], null]);
    fight = fight.end();
    expect(fight.effects).toEqual([turnLost("a"), turnLost("x"), ...ROUND_ENDED]);
    expect([fight.choosing, fight.available]).toEqual(["hostile", ["x"]]);
    fight = fight.play("x");
    expect([fight.choosing, fight.available, fight.turn.lost]).toEqual(["friendly", ["a"], []]);
  });

  it("goes when a GM closes the round", () => {
    const { turn, units } = begin(pc("a"), foe("x")).give("x", { lost: 1 });
    expect(nextRound(turn, units).effects).toEqual([turnLost("x"), ...ROUND_ENDED]);
  });
});

it("a record of before there were such turns goes on", () => {
  const units = [pc("a"), foe("x")];
  const old = { side: "friendly", acting: "a", acted: ["a"], started: ["a"], joined: [] };
  const next = endTurn(old, units).turn;
  expect([actingId(old, units), choosingSide(next, units)]).toEqual(["a", "hostile"]);
  expect(endTurn(takeTurn(next, units, "x").turn, units)).toMatchObject({ effects: ROUND_ENDED, turn: { lost: [] } });
  expect(actionsAllowed(old)).toBe(1);
  const given = { extra: ["a"], lost: ["a"], more: ["a"] };
  expect(giveTurns(old, [{ id: "a", turns: { extra: 1, lost: 1, more: 1 } }])).toMatchObject(given);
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

/**
 * The legacy turn order in ordinary rounds: `initiative` arithmetic transcribed from reference/legacy-v11,
 * AnimaPrimeCombat.js and AnimaPrimeCombatTracker.js, for units that are neither hidden nor defeated.
 */
class LegacyCombat {
  constructor(units) {
    this.units = units.map((u) => ({ ...u, initiative: null }));
    this.nextRound();
  }
  get turns() {
    const value = (c) => c.initiative ?? -Infinity;
    return [...this.units].sort((a, b) => (value(a) === value(b) ? (a.id > b.id ? 1 : -1) : value(b) - value(a)));
  }
  get onQueue() {
    return this.turns.filter((c) => c.initiative > 1000);
  }
  get outOfQueue() {
    return this.turns.filter((c) => c.initiative <= 1000);
  }
  get waitingTurn() {
    return this.outOfQueue.filter((c) => c.initiative > 0);
  }
  side(faction) {
    return this.turns.filter((c) => c.faction === faction);
  }
  reset(units, takeTurn) {
    units.forEach((c, i) => (c.initiative = (takeTurn ? 1000 : 0) - i));
  }
  /** The units with a Take Turn button in combat-tracker.hbs. */
  get available() {
    const othersFirst = this.waitingTurn.some((c) => c.faction === "friendly" && !c.isAlly);
    return this.units.filter((c) => c.initiative <= 1000 && c.initiative > 0 && !(c.isAlly && othersFirst));
  }
  nextRound() {
    this.reset(this.side("friendly"), true);
    this.reset(this.side("hostile"), false);
  }
  takeTurn(id) {
    const last = this.onQueue.at(-1);
    this.units.find((c) => c.id === id).initiative = last ? last.initiative - 10 : 10000;
    this.reset(this.outOfQueue, false);
  }
  endTurn() {
    if (this.waitingTurn.length) return;
    if (!this.outOfQueue.length) return this.nextRound();
    const { faction } = this.onQueue.at(-1);
    const others = this.outOfQueue.filter((c) => c.faction !== faction);
    this.reset(others.length ? others : this.outOfQueue, true);
  }
  cancelTurn() {
    const last = this.onQueue.at(-1);
    if (!last) return;
    if (this.waitingTurn.length) return this.reset(this.outOfQueue, false);
    this.reset([last, ...this.outOfQueue.filter((c) => c.faction === last.faction)], true);
  }
  join(newcomer) {
    const joined = { ...newcomer, initiative: null };
    const waiting = this.waitingTurn;
    this.units.push(joined);
    if (waiting[0]?.faction === joined.faction) joined.initiative = waiting.at(-1).initiative - 1;
  }
  get actingId() {
    return this.waitingTurn.length ? null : (this.onQueue.at(-1)?.id ?? null);
  }
}

describe("ordinary rounds, compared with the legacy initiative arithmetic", () => {
  it("reach the same state after every operation", () => {
    const random = generator(20110);
    const counts = {};

    for (let game = 0; game < 500; game++) {
      const newcomer = (id) => random.pick([pc, pc, ally, foe, foe])(id);
      let units = [random.pick([pc, ally])("u0"), ...Array.from({ length: game % 7 }, (_, i) => newcomer(`u${i + 1}`))];
      let { turn } = start(units);
      const legacy = new LegacyCombat(units);

      for (let step = 0; step < 60; step++) {
        const name = random.pick("take take take take end end end end cancel nextRound join".split(" "));
        let result = { turn };
        if (name === "take") {
          const { id } = random.pick(units);
          result = takeTurn(turn, units, id);
          if (result.rejected === null) legacy.takeTurn(id);
        } else if (name === "end") {
          result = endTurn(turn, units);
          legacy.endTurn();
        } else if (name === "cancel") {
          result = cancelTurn(turn, units);
          legacy.cancelTurn();
        } else if (name === "nextRound" && random.chance(0.2)) {
          result = nextRound(start(units).turn, units);
          legacy.nextRound();
        } else if (name === "join" && units.length < 9) {
          // In the legacy system whoever joined could go at once. Now `join` holds them back (Q51); it is left out here.
          units = [...units, newcomer(`j${step}`)];
          legacy.join(units.at(-1));
        } else continue;

        turn = result.turn;
        const outcome = result.rejected ? `${name} rejected` : name;
        counts[outcome] = (counts[outcome] ?? 0) + 1;
        const fight = new Fight(turn, units);
        expect(fight.available).toEqual(legacy.available.map((c) => c.id));
        expect(fight.acting).toBe(legacy.actingId);
        expect(turn.acted).toEqual(legacy.onQueue.map((c) => c.id));
      }
    }
    for (const name of ["take", "end", "cancel", "nextRound", "join"]) {
      expect(counts[name], name).toBeGreaterThan(200);
    }
  });
});

describe("whatever the GM does", () => {
  const isNew = (fight, { id }) => fight.turn.joined.includes(id);
  const able = (fight, taken) =>
    fight.units.filter((u) => !u.hidden && !u.defeated && !taken.has(u.id) && !isNew(fight, u));

  /** Plays the round to its end with random choices; returns the units that took a turn meanwhile, in order. */
  function finishRound(random, fight) {
    const order = [];
    for (let guard = 0; guard < 100; guard++) {
      const choices = fight.available;
      if (choices.length) {
        order.push(random.pick(choices));
        fight = fight.take(order.at(-1));
      } else {
        fight = fight.end();
        if (fight.effects.length) return order;
      }
    }
    throw new Error("The round does not end");
  }

  /*
   * Every operation at any moment, on any unit, with no situation left out. The ledger (`taken`, `announced`) is kept
   * from what the transitions report, not from the state. Half of the changes by the GM are not followed by `settle`.
   */
  it("the fight never locks, and each unit able to act does so exactly once per round", () => {
    const random = generator(11);
    const counts = {};
    const kinds = [pc, pc, ally, foe, foe];
    const newcomer = (id) => random.pick(kinds)(id, { defeated: random.chance(0.15), hidden: random.chance(0.15) });
    const operations = [
      ..."play play play play play play play play cancel cancel".split(" "),
      ..."join rejoin remove defeat hide side removeActing hideActing sideActing".split(" "),
      "nextRound",
    ];

    for (let game = 0; game < 400; game++) {
      let fight = begin(...Array.from({ length: game % 7 }, (_, i) => newcomer(`u${i}`)));
      let taken = new Set();
      let announced = new Set();
      let removed = [];

      for (let step = 0; step < 60; step++) {
        const { acting, available } = fight;

        // Whoever can still act does so exactly once if the round is played on from here, and nobody else does.
        expect(finishRound(random, fight).sort()).toEqual(
          able(fight, taken)
            .map((u) => u.id)
            .sort(),
        );
        if (acting !== null) expect(available).toEqual([]);

        let name = random.pick(operations);
        const before = fight;
        if (name === "nextRound") {
          if (random.chance(0.8)) continue;
          fight = fight.after(nextRound(fight.turn, fight.units));
          expect(fight.turn.joined).toEqual([]);
          [taken, announced] = [new Set(), new Set()];
        } else if (name === "play" && available.length) {
          const id = random.pick(available);
          const { isAlly, faction } = fight.units.find((u) => u.id === id);
          if (isAlly) expect(able(fight, taken).filter((u) => u.faction === faction && !u.isAlly)).toEqual([]);
          fight = fight.take(id);
          expect(fight.acting).toBe(id);
          expect(taken.has(id)).toBe(false);
          expect(fight.effects).toEqual(announced.has(id) ? [] : [{ type: "startOfTurn", id }]);
          taken.add(id);
          announced.add(id);
        } else if (name === "play") {
          fight = fight.end();
          if (fight.effects.length) {
            name = "endOfRound";
            expect(fight.effects).toEqual(ROUND_ENDED);
            expect(able(before, taken)).toEqual([]);
            expect(fight.turn.joined).toEqual([]);
            [taken, announced] = [new Set(), new Set()];
          } else {
            const ended = before.units.find((u) => u.id === acting);
            const othersLeft = able(before, taken).some((u) => u.faction !== ended.faction);
            expect(fight.choosing === ended.faction).toBe(!othersLeft);
          }
        } else if (name === "cancel") {
          const { turn, rejected } = cancelTurn(fight.turn, fight.units);
          fight = new Fight(turn, fight.units);
          if (rejected) {
            expect(fight.units.some((u) => taken.has(u.id) && !u.hidden && !isNew(fight, u))).toBe(false);
          } else if (acting !== null) {
            expect(fight.acting).toBeNull();
            taken.delete(acting);
          } else {
            expect(taken.has(fight.acting)).toBe(true);
            expect(fight.turn.joined).not.toContain(fight.acting);
          }
        } else {
          const id = name.endsWith("Acting") ? acting : random.pick(fight.units)?.id;
          const isJoining = name.endsWith("join");
          if (!isJoining && (id ?? null) === null) continue;
          if (name === "rejoin" && !removed.length) continue;
          const change = (changes) =>
            fight.units.map((u) => (u.id === id ? Object.freeze({ ...u, ...changes(u) }) : u));
          let units;
          const comes = name === "rejoin" ? random.pick(removed) : newcomer(`j${step}`);
          if (isJoining) units = [...fight.units, comes];
          else if (name.startsWith("remove")) units = fight.units.filter((u) => u.id !== id);
          else if (name === "defeat") units = change((u) => ({ defeated: !u.defeated }));
          else if (name.startsWith("hide")) units = change((u) => ({ hidden: !u.hidden }));
          else units = change((u) => ({ faction: u.faction === "friendly" ? "hostile" : "friendly" }));
          if (units.length > 9) continue;
          if (isJoining) {
            fight = new Fight(join(fight.turn, [comes.id]), fight.units);
            removed = removed.filter((u) => u !== comes);
          } else removed.push(...fight.units.filter((u) => !units.some((one) => one.id === u.id)));

          fight = random.chance(0.5) ? fight.with(units) : new Fight(fight.turn, units);
          const gone = !units.some((u) => u.id === acting && !u.hidden);
          if (acting !== null) expect(fight.acting).toBe(gone ? null : acting);
          // A unit gets its turn back only if it was hidden and the state was never settled since.
          else expect([null, before.turn.acting]).toContain(fight.acting);
        }
        Object.values(fight.turn).forEach((value) => Object.freeze(value));
        Object.freeze(fight.turn);
        counts[name] = (counts[name] ?? 0) + 1;
      }
    }
    for (const name of [...new Set(operations), "endOfRound"]) expect(counts[name], name).toBeGreaterThan(100);
  });
});

describe("whatever cards do to turns", () => {
  /*
   * Units with one to three turns, given more and robbed of some at any moment, knocked out and hidden, turns cancelled. The
   * ledger is kept from what the transitions report. In every round of everybody present all along: turns taken and lost are
   * those it had, and what is not lost yet is what was taken from it.
   */
  it("each round ends, and every turn is taken, lost or neither, once", () => {
    const random = generator(27);
    const counts = {};
    const zero = () => ({ taken: 0, starts: 0, extra: 0, isAway: false });
    for (let game = 0; game < 400; game++) {
      const sides = [pc, pc, ally, foe, foe];
      let fight = begin(...sides.map((side, i) => side(`u${i}`, { turns: 1 + (random.chance(0.3) ? 1 : 0) })));
      const debt = Object.fromEntries(fight.units.map(({ id }) => [id, 0]));
      let round = Object.fromEntries(fight.units.map(({ id }) => [id, zero()]));

      const close = () => {
        const lost = fight.effects.filter(({ type }) => type === "turnLost").map(({ id }) => id);
        for (const unit of fight.units) {
          const { taken, extra, isAway } = round[unit.id];
          const gone = lost.filter((id) => id === unit.id).length;
          debt[unit.id] -= gone;
          expect(debt[unit.id]).toBe(fight.turn.lost.filter((id) => id === unit.id).length);
          if (isAway) continue;
          const had = unit.turns + extra;
          expect(taken + gone).toBeLessThanOrEqual(had);
          // Nobody who had a turn left went without it, unless a GM closed the round.
          if (!isClosed) expect(taken + gone).toBe(had);
          if (taken + gone < had) expect(debt[unit.id]).toBe(0);
        }
        round = Object.fromEntries(fight.units.map(({ id }) => [id, zero()]));
        // Who is away when a round opens is away in it.
        for (const { id, hidden, defeated } of fight.units) round[id].isAway = hidden || defeated;
      };

      let isClosed = false;
      for (let step = 0; step < 80; step++) {
        const name = random.pick("play play play play play play play cancel extra lost fall close".split(" "));
        counts[name] = (counts[name] ?? 0) + 1;
        isClosed = false;
        const { acting, available } = fight;
        const { id } = random.pick(fight.units);
        if (name === "play" && available.length) {
          const taker = random.pick(available);
          fight = fight.take(taker);
          round[taker].taken += 1;
          round[taker].starts += fight.effects.length;
          expect(round[taker].starts).toBeGreaterThanOrEqual(round[taker].taken);
          expect(fight.key).toBe(round[taker].taken > 1 ? `${taker}#${round[taker].taken}` : taker);
        } else if (name === "play") {
          fight = fight.end();
          if (fight.effects.length) close();
        } else if (name === "cancel") {
          const { turn, rejected } = cancelTurn(fight.turn, fight.units);
          if (rejected) continue;
          fight = new Fight(turn, fight.units);
          if (acting) round[acting].taken -= 1;
        } else if (name === "extra") {
          fight = fight.give(id, { extra: 1 });
          round[id].extra += 1;
        } else if (name === "lost") {
          if (debt[id] > 3) continue;
          fight = fight.give(id, { lost: 1 });
          debt[id] += 1;
        } else if (name === "fall") {
          const { defeated } = fight.units.find((unit) => unit.id === id);
          fight = fight.set(id, { defeated: !defeated });
          round[id].isAway = true;
        } else if (random.chance(0.3)) {
          isClosed = true;
          fight = fight.after(nextRound(fight.turn, fight.units));
          close();
        }
        // From anywhere, ending what can be ended leads on.
        let on = fight;
        for (let guard = 0; ; guard++) {
          expect(guard).toBeLessThan(200);
          on = on.available.length ? on.take(on.available[0]) : on.end();
          if (on.effects.some(({ type }) => type === "roundEnded")) break;
        }
      }
    }
    for (const [name, number] of Object.entries(counts)) expect(number, name).toBeGreaterThan(1000);
  });
});

// F4 of the gate of WP-020.
describe("what the caller stores", () => {
  it("is the very object given when a transition is refused, also when the acting unit is hidden and not settled", () => {
    const { turn } = begin(pc("a"), pc("b"), foe("x")).take("a");
    const units = [pc("a", HIDDEN), pc("b"), foe("x")];
    expect(endTurn(turn, units)).toEqual({ turn, effects: [], rejected: "sideStillChoosing" });
    expect(endTurn(turn, units).turn).toBe(turn);
    expect(cancelTurn(turn, units).rejected).toBe("noTurnToCancel");
    expect(cancelTurn(turn, units).turn).toBe(turn);
  });

  it("keeps the side that was to choose when nobody can act", () => {
    const { turn } = begin(pc("a"), foe("x")).take("a").end();
    expect(turn.side).toBe("hostile");
    const down = begin(pc("a", DOWN), foe("x", DOWN));
    expect([down.turn.side, down.choosing]).toEqual(["friendly", null]);
    const lastFell = new Fight({ ...turn, acting: null }, [pc("a"), foe("x", DOWN)]);
    expect([settle(lastFell.turn, lastFell.units).turn.side, lastFell.choosing]).toEqual(["hostile", null]);
  });
});

describe("what there is to tell of a unit's turns", () => {
  const empty = { side: "friendly", acting: null, acted: [], started: [], joined: [], extra: [], lost: [], more: [] };
  const of = (turn, more) => turnsOf({ ...empty, ...turn }, pc("a", more));

  it("is one left, then none, for who has one in a round", () => {
    expect(of({})).toEqual({ taken: 0, left: 1, extra: 0, lost: 0 });
    expect(of({ acted: ["b", "a"] })).toEqual({ taken: 1, left: 0, extra: 0, lost: 0 });
  });

  it("counts its own turns first, and then those it was given", () => {
    const turn = { extra: ["a", "b"] };
    expect(of(turn, { turns: 2 })).toMatchObject({ left: 3, extra: 1 });
    expect(of({ ...turn, acted: ["a", "a"] }, { turns: 2 })).toMatchObject({ left: 1, extra: 1 });
    expect(of({ ...turn, acted: ["a", "a", "a"] }, { turns: 2 })).toMatchObject({ left: 0, extra: 0 });
  });

  it("leaves out what it will lose, in this round or a later one", () => {
    expect(of({ lost: ["a"] })).toMatchObject({ taken: 0, left: 0, lost: 1 });
    expect(of({ lost: ["a"], extra: ["a"] })).toMatchObject({ left: 1, extra: 1, lost: 1 });
    expect(of({ lost: ["a", "a"], acted: ["a"] })).toMatchObject({ left: 0, lost: 2 });
  });

  it("is none for who cannot act now", () => {
    for (const [turn, more] of [
      [{}, DOWN],
      [{}, HIDDEN],
      [{ joined: ["a"] }, {}],
    ])
      expect(of({ extra: ["a"], ...turn }, { turns: 2, ...more })).toMatchObject({ left: 0, extra: 0 });
  });

  it("agrees with who may take a turn, whatever was given, lost and taken", () => {
    const [none, one, two] = [[], ["a"], ["a", "a"]];
    for (const turns of [1, 2])
      for (const acted of [none, one, two])
        for (const extra of [none, one, two])
          for (const lost of [none, one, two]) {
            const turn = { ...empty, acted, extra, lost };
            const units = [pc("a", { turns })];
            expect(turnsOf(turn, units[0]).left > 0).toBe(takeTurnBlocker(turn, units, "a") === null);
          }
  });
});
