import { describe, expect, it } from "vitest";
import { isSetOff, woundsBetween } from "../../src/rules/chain.mjs";
import { CAUSED_TRIGGERS, TRIGGER_IDS } from "../../src/rules/triggers.mjs";

const state = (id, more = {}) => ({ id, side: "friendly", wounds: 0, isFallen: false, ...more });
const happened = (id, more = {}) => ({ id, unit: "a", side: "friendly", cause: "x", wounds: 1, ...more });

describe("what sets off a card", () => {
  const [own, ally, foe] = [state("a"), state("b"), state("c", { side: "hostile" })];
  const setOffBy = (event, bearer) => TRIGGER_IDS.filter((trigger) => isSetOff(trigger, event, bearer));

  it.each([
    ["turnStart", ["turnStart"], [], []],
    ["struck", ["struck"], [], []],
    ["wounded", ["wounded"], ["allyWounded"], []],
    ["defeated", ["defeated"], ["allyDefeated"], []],
  ])("%s, for the unit itself, its ally and its enemy", (id, ...expected) => {
    expect([own, ally, foe].map((bearer) => setOffBy(happened(id), bearer))).toEqual(expected);
  });

  it("is the end of a round for everybody", () => {
    const event = happened("roundEnd", { unit: null, side: undefined, cause: null });
    expect([own, foe].map((bearer) => setOffBy(event, bearer))).toEqual([["roundEnd"], ["roundEnd"]]);
  });

  it("is nothing for who is knocked out, but for its own fall", () => {
    const fallen = state("a", { isFallen: true });
    const all = ["turnStart", "roundEnd", "struck", "wounded", "defeated"];
    expect(all.flatMap((id) => setOffBy(happened(id), fallen))).toEqual(["defeated"]);
    expect(setOffBy(happened("wounded"), state("b", { isFallen: true }))).toEqual([]);
  });

  it("has a unit to it, but for turns and rounds", () => {
    expect(CAUSED_TRIGGERS).toEqual(["struck", "wounded", "defeated", "allyWounded", "allyDefeated"]);
  });

  it("is nothing on a card without a trigger, or with one that this version does not know", () => {
    expect(["", undefined, "someday"].map((trigger) => isSetOff(trigger, happened("struck"), own))).toEqual([
      ...[false, false, false],
    ]);
  });
});

describe("wounds between two moments", () => {
  const events = (before, after) => woundsBetween([before], [after], "x").map(({ id, wounds }) => [id, wounds]);

  it("are told with how many, and once the unit falls by them", () => {
    expect(events(state("a"), state("a", { wounds: 2 }))).toEqual([["wounded", 2]]);
    expect(events(state("a"), state("a", { wounds: 3, isFallen: true }))).toEqual([
      ["wounded", 3],
      ["defeated", 3],
    ]);
    expect(woundsBetween([state("a")], [state("a", { wounds: 1 })], "x")[0]).toMatchObject({
      ...{ unit: "a", side: "friendly", cause: "x" },
    });
  });

  it("are none for healing, a mark of the GM, or who takes none", () => {
    expect(events(state("a", { wounds: 2 }), state("a", { wounds: 1 }))).toEqual([]);
    expect(events(state("a"), state("a", { isFallen: true }))).toEqual([]);
    expect(events(state("a", { wounds: undefined }), state("a", { wounds: undefined }))).toEqual([]);
    // Another wound knocks nobody out twice.
    const down = state("a", { wounds: 3, isFallen: true });
    expect(events(down, { ...down, wounds: 4 })).toEqual([["wounded", 1]]);
  });
});
