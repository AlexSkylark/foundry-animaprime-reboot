import { describe, expect, it } from "vitest";
import { STYLE_TARGETS } from "../../src/rules/maneuver.mjs";
import { dispositionOf, hasSecretDefense, isHampering, roleOf, sideOf, standOf } from "../../src/rules/sides.mjs";

/** The four values of CONST.TOKEN_DISPOSITIONS: secret, hostile, neutral, friendly. */
const DISPOSITIONS = [-2, -1, 0, 1];
const SIDES = ["friendly", "hostile"];

/** Side by disposition, written out. */
const EXPECTED = {
  character: { "-2": "friendly", "-1": "friendly", 0: "friendly", 1: "friendly" },
  ally: { "-2": "friendly", "-1": "hostile", 0: "friendly", 1: "friendly" },
  adversity: { "-2": "hostile", "-1": "hostile", 0: "hostile", 1: "friendly" },
  npc: { "-2": "hostile", "-1": "hostile", 0: "hostile", 1: "friendly" },
  vehicle: { "-2": "hostile", "-1": "hostile", 0: "hostile", 1: "friendly" },
  goal: { "-2": "hostile", "-1": "hostile", 0: "hostile", 1: "friendly" },
};
const everyCase = Object.keys(EXPECTED).flatMap((type) =>
  DISPOSITIONS.map((disposition) => ({ type, disposition, side: EXPECTED[type][disposition] })),
);

describe("sideOf (rules-spec Q34)", () => {
  it.each(everyCase)("$type with disposition $disposition: $side", ({ type, disposition, side }) => {
    expect(sideOf(type, disposition)).toBe(side);
  });
});

describe("dispositionOf", () => {
  it("gives the disposition that reads back as the side", () => {
    expect(SIDES.map(dispositionOf)).toEqual([1, -1]);
    for (const type of ["npc", "ally", "adversity", "vehicle", "goal"]) {
      for (const side of SIDES) expect(sideOf(type, dispositionOf(side))).toBe(side);
    }
  });

  it("knows neutral, which only an NPC can be", () => {
    expect(dispositionOf("neutral")).toBe(0);
    expect(DISPOSITIONS.map((one) => standOf("npc", one))).toEqual(["neutral", "hostile", "neutral", "friendly"]);
    for (const type of ["character", "vehicle", "goal"])
      for (const one of DISPOSITIONS) expect(standOf(type, one)).toBe(sideOf(type, one));
  });

  it("refuses anything that is not a side", () => {
    expect(() => dispositionOf(1)).toThrow();
    expect(() => dispositionOf(undefined)).toThrow();
  });
});

describe("roleOf (rules-spec Q34)", () => {
  it.each([
    ["character", "friendly", "character"],
    ["npc", "friendly", "ally"],
    ["npc", "hostile", "adversity"],
    ["ally", "friendly", "ally"],
    ["ally", "hostile", "adversity"],
    ["adversity", "friendly", "ally"],
    ["adversity", "hostile", "adversity"],
    ["vehicle", "friendly", "vehicle"],
    ["vehicle", "hostile", "vehicle"],
    ["goal", "friendly", "goal"],
    ["goal", "hostile", "goal"],
  ])("%s, %s: counts as %s", (type, side, role) => {
    expect(roleOf(type, side)).toBe(role);
  });

  it.each(["npc", "ally", "adversity"])("lets %s be supported while friendly and outwitted while hostile", (type) => {
    const fits = (style) => SIDES.map((side) => STYLE_TARGETS[style].includes(roleOf(type, side)));
    expect(fits("supportive")).toEqual([true, false]);
    expect(fits("cunning")).toEqual([false, true]);
  });

  it("refuses a disposition", () => {
    expect(() => roleOf("adversity", 1)).toThrow();
  });
});

describe("hasSecretDefense (rules-spec §4, Q34)", () => {
  it("is secret while hostile and visible while friendly", () => {
    expect(SIDES.map(hasSecretDefense)).toEqual([false, true]);
  });

  it("refuses a type or a disposition, instead of revealing the defense", () => {
    expect(() => hasSecretDefense("adversity")).toThrow();
    expect(() => hasSecretDefense(-1)).toThrow();
  });
});

describe("isHampering (rules-spec §5)", () => {
  it.each([
    ["friendly", "friendly", false],
    ["friendly", "hostile", true],
    ["hostile", "friendly", true],
    ["hostile", "hostile", false],
  ])("a %s unit on a %s goal: %s", (unit, goal, hampers) => {
    expect(isHampering(unit, goal)).toBe(hampers);
  });

  it("follows the sides for every unit and goal, whatever their tokens say", () => {
    // Legacy defect G4: raw dispositions were compared, so everyone hampered a neutral or secret goal.
    const units = everyCase.filter(({ type }) => type !== "goal");
    for (const unit of units) {
      for (const goalDisposition of DISPOSITIONS) {
        const hampers = isHampering(sideOf(unit.type, unit.disposition), sideOf("goal", goalDisposition));
        expect(hampers).toBe((unit.side === "friendly") !== (goalDisposition === 1));
      }
    }
  });

  it("refuses dispositions, which used to be passed here", () => {
    expect(() => isHampering(1, -1)).toThrow();
    expect(() => isHampering("friendly", undefined)).toThrow();
    expect(() => isHampering(undefined, "friendly")).toThrow();
  });
});
