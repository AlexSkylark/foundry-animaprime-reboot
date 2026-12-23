import { describe, expect, it } from "vitest";
import { backTo, nextNumber, rewindBlocker, turnsTaken, turnsUndone } from "../../src/rules/turn-record.mjs";

const card = { card: "x" };
const start = (turn) => ({ mark: "start", turn });
const end = (turn) => ({ mark: "end", turn });
const cancel = (turn) => ({ mark: "cancel", turn });
const resume = (turn) => ({ mark: "resume", turn });
const timeline = (...entries) => Object.fromEntries(entries.map((entry, i) => [i + 1, entry]));
const unknown = (id) => ({ id, start: null });

describe("the turns on record", () => {
  it("begin with their start, cards and ends aside, also several of one unit", () => {
    const record = timeline(card, start("a"), card, end("a"), start("b"), end("b"), card, start("a"), card);
    expect(turnsTaken(record, ["a", "b", "a"])).toEqual([
      { id: "a", start: 2, acted: ["a"] },
      { id: "b", start: 5, acted: ["a", "b"] },
      { id: "a", start: 8, acted: ["a", "b", "a"] },
    ]);
  });

  it("are not those that were cancelled, but those that were taken again", () => {
    const record = timeline(start("a"), cancel("a"), start("b"), cancel("b"), start("a"));
    expect(turnsTaken(record, ["a"])).toEqual([{ id: "a", start: 5, acted: ["a"] }]);
  });

  it("keep their beginning when they are taken up again, and move to the end past others", () => {
    const record = timeline(start("a"), end("a"), start("b"), end("b"), resume("a"), end("a"), start("c"));
    expect(turnsTaken(record, ["b", "a", "c"])).toEqual([
      { id: "b", start: 3, acted: ["a", "b"] },
      { id: "a", start: 1, acted: ["a"] },
      { id: "c", start: 7, acted: ["b", "a", "c"] },
    ]);
  });

  it("are unknown when the record began later, and those after it are known", () => {
    const later = timeline(card, end("b"), start("c"), end("c"), start("d"));
    expect(turnsTaken(later, ["a", "b", "c", "d"])).toEqual([
      ...[unknown("a"), unknown("b")],
      { id: "c", start: 3, acted: ["a", "b", "c"] },
      { id: "d", start: 5, acted: ["a", "b", "c", "d"] },
    ]);
    expect(turnsTaken({}, ["a", "b"])).toEqual([unknown("a"), unknown("b")]);
  });

  it("are unknown up to one from before the record that was taken up again or cancelled", () => {
    const record = timeline(start("b"), end("b"), resume("a"), end("a"), start("c"));
    expect(turnsTaken(record, ["b", "a", "c"])).toEqual([
      ...[unknown("b"), unknown("a")],
      { id: "c", start: 5, acted: ["b", "a", "c"] },
    ]);
    expect(turnsTaken(timeline(cancel("a"), start("b")), ["x", "b"])).toEqual([
      unknown("x"),
      { id: "b", start: 2, acted: ["x", "b"] },
    ]);
  });

  it("are all unknown when the record tells of others than there are", () => {
    expect(turnsTaken(timeline(start("a"), start("b")), ["a", "c"])).toEqual([unknown("a"), unknown("c")]);
    expect(turnsTaken(timeline(start("a"), start("b")), ["b"])).toEqual([unknown("b")]);
  });
});

describe("going back", () => {
  const unit = (id, more) => ({ id, faction: "friendly", hidden: false, defeated: false, isAlly: false, ...more });
  const record = timeline(start("a"), end("a"), start("b"), end("b"), resume("a"), end("a"), start("c"));
  const turn = { side: "hostile", acting: "c", acted: ["b", "a", "c"], started: ["a"], joined: ["d"], extra: ["b"] };
  const fight = { turn, timeline: record };
  const units = ["a", "b", "c", "d"].map((id) => unit(id));

  it("is possible to every turn on record whose unit can take it", () => {
    expect([0, 1, 2].map((place) => rewindBlocker(fight, units, place))).toEqual([null, null, null]);
    expect([3, -1, 0.5, "x", undefined].map((place) => rewindBlocker(fight, units, place))).toEqual(
      Array(5).fill("unknown"),
    );
    expect(rewindBlocker({ turn, timeline: {} }, units, 1)).toBe("unknown");
    expect(rewindBlocker(fight, units.slice(1), 1)).toBe("gone");
    expect(rewindBlocker(fight, [unit("a", { hidden: true })], 1)).toBe("hidden");
    expect(rewindBlocker({ ...fight, turn: { ...turn, joined: ["a"] } }, units, 1)).toBe("joined");
    // One that was knocked out by hand has its turn again, and may end it.
    expect(rewindBlocker(fight, [unit("a", { defeated: true })], 1)).toBeNull();
  });

  it("undoes all that began at that turn or later, in that order", () => {
    expect([0, 1, 2].map((place) => turnsUndone(fight, place))).toEqual([["b", "c"], ["a", "b", "c"], ["c"]]);
    const later = { turn: { ...turn, acted: ["x", "c"] }, timeline: timeline(start("c")) };
    expect(turnsUndone(later, 1)).toEqual(["c"]);
  });

  it("leaves who has joined, and what the caller took back", () => {
    const [taken] = turnsTaken(record, turn.acted);
    expect(backTo(turn, units, taken)).toEqual({ ...turn, side: "friendly", acting: "b", acted: ["a", "b"] });
  });
});

it("numbers go on after the last one", () => {
  expect([nextNumber({}), nextNumber({ 3: card, 11: card })]).toEqual([1, 12]);
});
