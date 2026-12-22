import { describe, expect, it } from "vitest";
import {
  CONDITIONS,
  chargeCost,
  conditionStrength,
  heldConditions,
  resolveDamageOverTime,
  resolveTurnStart,
  turnStartDice,
} from "../../src/rules/conditions.mjs";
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

describe("the strength of a condition", () => {
  it("is the rules' own unless one is given", () => {
    const own = Object.fromEntries(CONDITIONS.map(({ id }) => [id, conditionStrength(id, true)]));
    const one = [
      "burning",
      "bleeding",
      "poisoned",
      "dazed",
      "quickened",
      "empowered",
      "weakened",
      "hexed",
      "supported",
    ];
    expect(own).toEqual({
      ...Object.fromEntries(one.map((id) => [id, 1])),
      ...{ doomed: 2, shielded: 2, unguarded: 2, diseased: null, immobilized: null, marked: null },
    });
    expect(conditionStrength("shielded", 5)).toBe(5);
    expect(conditionStrength("marked", 5)).toBe(5);
  });

  it("says the same as the text of its effect", () => {
    for (const { strength, effect } of CONDITIONS) {
      if (strength) expect(effect).toMatch(strength === 1 ? /\+1|one/ : new RegExp(`[+-]${strength}`));
      else expect(effect).toBe("Marker only.");
    }
  });

  it("is 0 without the condition, and the rules' own when damaged", () => {
    for (const held of [false, undefined, null, 0]) expect(conditionStrength("shielded", held)).toBe(0);
    for (const held of [-1, 1.5, Infinity, "3", {}]) expect(conditionStrength("shielded", held)).toBe(2);
  });

  it("does not add up when several effects give it: the strongest counts", () => {
    const from = (...strengths) => heldConditions(strengths.map((strength) => ({ statuses: ["shielded"], strength })));
    expect(from(undefined)).toEqual({ shielded: true });
    expect(from(1)).toEqual({ shielded: 1 });
    for (const both of [from(1, undefined), from(undefined, 1)]) expect(both).toEqual({ shielded: true });
    for (const both of [from(3, undefined), from(undefined, 3), from(3, 1), from(1, 3)])
      expect(both).toEqual({ shielded: 3 });
    expect(from("3")).toEqual({ shielded: true });
  });

  it("belongs to every condition of the effect, whatever its id", () => {
    const sources = [{ statuses: new Set(["dead", "marked"]), strength: 2 }, { statuses: ["marked", "__proto__"] }];
    const held = heldConditions(sources);
    expect(Object.entries(held)).toEqual([
      ["dead", 2],
      ["marked", 2],
      ["__proto__", true],
    ]);
    expect(heldConditions([])).toEqual({});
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

  it("adds as much threat as the condition is strong", () => {
    expect(resolveDamageOverTime("burning", 1, 3)).toEqual({ cleansed: false, threatDelta: 3 });
    expect(resolveDamageOverTime("burning", 6, 3)).toEqual({ cleansed: true, threatDelta: 0 });
  });

  it("rejects other conditions", () => expect(() => resolveDamageOverTime("hexed", 1)).toThrow());
});

describe("chargeCost", () => {
  it("is the base cost", () => expect(chargeCost(2)).toBe(2));
  it("costs one more while hexed", () => expect(chargeCost(2, { hexed: true })).toBe(3));
  it("costs as much more as hexed is strong", () => expect(chargeCost(2, { hexed: 3 })).toBe(5));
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

describe("the start of a turn", () => {
  const all = { burning: true, bleeding: true, doomed: true, poisoned: true, dazed: true };

  it("rolls one die for each condition that burns down, and none for the others", () => {
    expect(turnStartDice(all)).toBe(3);
    expect(turnStartDice({ doomed: true, marked: true })).toBe(0);
    expect(turnStartDice({})).toBe(0);
  });

  it("gives threat for each, and ends the one whose face came up", () => {
    // Poisoned ends on 1, burning on 6, bleeding on 2: the same 6 only ends the burn.
    expect(resolveTurnStart(all, [6, 6, 6])).toEqual([
      { id: "doomed", face: null, ended: false, threatGain: 2 },
      { id: "poisoned", face: 6, ended: false, threatGain: 1 },
      { id: "burning", face: 6, ended: true, threatGain: 0 },
      { id: "bleeding", face: 6, ended: false, threatGain: 1 },
    ]);
  });

  it("counts with the strength a card gave", () => {
    expect(resolveTurnStart({ doomed: 5, bleeding: 3 }, [4]).map(({ threatGain }) => threatGain)).toEqual([5, 3]);
    expect(resolveTurnStart({ bleeding: 3 }, [2])).toEqual([{ id: "bleeding", face: 2, ended: true, threatGain: 0 }]);
  });

  it("does nothing without such a condition", () => {
    expect(resolveTurnStart({ shielded: true }, [])).toEqual([]);
  });
});
