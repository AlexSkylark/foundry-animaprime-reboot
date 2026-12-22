import { describe, expect, it } from "vitest";
import { CONDITIONS, chargeCost, resolveDamageOverTime } from "../../src/rules/conditions.mjs";
import { healthReadout, threatReadout } from "../../src/rules/readouts.mjs";
import fs from "node:fs";

describe("CONDITIONS", () => {
  it("has unique ids and an existing icon each", () => {
    const ids = CONDITIONS.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const c of CONDITIONS) expect(fs.existsSync(`assets/icons/${c.icon}`), c.icon).toBe(true);
  });

  it("is fully localized", () => {
    for (const lang of ["en", "pt-BR"]) {
      const names = JSON.parse(fs.readFileSync(`lang/${lang}.json`, "utf8")).ANIMAPRIME.Condition;
      expect(Object.keys(names).sort()).toEqual(CONDITIONS.map((c) => c.id).sort());
    }
  });
});

describe("resolveDamageOverTime", () => {
  it.each([
    ["poisoned", 1],
    ["bleeding", 2],
    ["burning", 6],
  ])("%s ends on a %i and otherwise adds one threat", (id, cleanseFace) => {
    for (let face = 1; face <= 6; face++) {
      const cleansed = face === cleanseFace;
      expect(resolveDamageOverTime(id, face)).toEqual({ cleansed, threatDelta: cleansed ? 0 : 1 });
    }
  });

  it("rejects other conditions", () => expect(() => resolveDamageOverTime("hexed", 1)).toThrow());
});

describe("chargeCost", () => {
  it("is the base cost", () => expect(chargeCost(2)).toBe(2));
  it("costs one more while hexed", () => expect(chargeCost(2, { hexed: true })).toBe(3));
  it("keeps free actions free while hexed", () => expect(chargeCost(0, { hexed: true })).toBe(0));
  it("treats a missing cost as free", () => expect(chargeCost(null, { hexed: true })).toBe(0));
});

describe("threatReadout", () => {
  it.each([
    [0, 5, "guarded", 0],
    [1, 5, "cautious", 1],
    [3, 5, "exposed", 2],
    [4, 5, "vulnerable", 3],
    [5, 5, "defenseless", 4],
    [6, 5, "fatalOpening", 5],
  ])("threat %i vs defense %i is %s", (threat, defense, key, level) => {
    expect(threatReadout(threat, defense)).toEqual({ key, level });
  });
});

describe("healthReadout", () => {
  it("is untouched without wounds", () => expect(healthReadout(0, 4)).toEqual({ key: "untouched", level: 0 }));
  it("is null once defeated", () => expect(healthReadout(2, 2)).toBeNull());
  it("two-wound units go straight to wounded", () => expect(healthReadout(1, 2).key).toBe("wounded"));
  it("three-wound units pass through injured", () => {
    expect(healthReadout(1, 3).key).toBe("injured");
    expect(healthReadout(2, 3).key).toBe("wounded");
  });
  it("larger units have the full ladder", () => {
    expect(healthReadout(1, 6).key).toBe("grazed");
    expect(healthReadout(3, 6).key).toBe("injured");
    expect(healthReadout(4, 6).key).toBe("wounded");
    expect(healthReadout(5, 6).key).toBe("critical");
  });
});
