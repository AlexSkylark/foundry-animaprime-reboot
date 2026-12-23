import { beforeEach, describe, expect, it, vi } from "vitest";

// What a card says of itself on the sheet: the same as a click would, but for the two things that only a click can know.

const mayActNow = vi.hoisted(() => vi.fn());
const checkAction = vi.hoisted(() => vi.fn());
const actingUnitOf = vi.hoisted(() => vi.fn());
const describeBeing = vi.hoisted(() => vi.fn(() => "being"));
vi.mock("../../src/net/turn-gate.mjs", () => ({ mayActNow }));
vi.mock("../../src/net/action-checks.mjs", () => ({ checkAction }));
vi.mock("../../src/net/beings.mjs", () => ({ describeBeing, describeCard: (item) => `card ${item}` }));
vi.mock("../../src/documents/units.mjs", () => ({ actingUnitOf }));
const { cardCheck } = await import("../../src/apps/card-check.mjs");

const refusal = (key) => ({ key: `ANIMAPRIME.${key}` });

beforeEach(() => {
  for (const fake of [mayActNow, checkAction, describeBeing]) fake.mockClear();
  mayActNow.mockReturnValue(null);
  checkAction.mockReturnValue(null);
  actingUnitOf.mockReturnValue("unit");
});

describe("a card on the sheet", () => {
  it("is usable when nothing speaks against it", () => {
    expect(cardCheck("actor")("item")).toBeNull();
    expect(mayActNow).toHaveBeenCalledWith("unit", "item");
    expect(checkAction).toHaveBeenCalledWith({ card: "card item", owner: "being", targets: [] });
  });

  it("says first that it is not its turn, then what else is missing", () => {
    checkAction.mockReturnValue(refusal("Refusal.Charge"));
    expect(cardCheck("actor")("item")).toEqual(refusal("Refusal.Charge"));
    mayActNow.mockReturnValue(refusal("Turn.SomebodyElse"));
    expect(cardCheck("actor")("item")).toEqual(refusal("Turn.SomebodyElse"));
  });

  it("does not say that there is no fight, nor that no target is marked", () => {
    checkAction.mockReturnValue(refusal("Target.none"));
    expect(cardCheck("actor")("item")).toBeNull();
    mayActNow.mockReturnValue(refusal("Turn.NoFight"));
    expect(cardCheck("actor")("item")).toBeNull();
  });

  it("says nothing of an actor that is no unit in play", () => {
    actingUnitOf.mockReturnValue(null);
    expect(cardCheck("actor")({ system: { fires: "" } })).toBeNull();
    expect(mayActNow).not.toHaveBeenCalled();
  });

  it("says of one that fires by itself that nobody uses it, in play or not", () => {
    mayActNow.mockReturnValue(refusal("Turn.FiresAlone"));
    for (const unit of ["unit", null]) {
      actingUnitOf.mockReturnValue(unit);
      expect(cardCheck("actor")({ system: { fires: "struck" } })).toEqual(refusal("Turn.FiresAlone"));
    }
  });

  it("reads the unit once for all cards", () => {
    const refusalOf = cardCheck("actor");
    refusalOf("one");
    refusalOf("two");
    expect(describeBeing).toHaveBeenCalledOnce();
  });
});
