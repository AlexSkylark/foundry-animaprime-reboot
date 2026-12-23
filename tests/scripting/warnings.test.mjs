import { describe, expect, it } from "vitest";
import { validateScript } from "../../src/scripting/validate.mjs";
import { findWarnings } from "../../src/scripting/warnings.mjs";
import * as t from "./helpers.mjs";

const { chooseNumber, forEach, forEachUnit, n, pick, repeat, script, stat, when, never } = t;
const card = { actionType: "power", fires: "" };
const strength = (who, condition) => ({ type: "conditionStrength", who, condition });
const found = (...after) => {
  expect(validateScript(script({ after }), card)).toEqual([]);
  return findWarnings(script({ after }), card).map(({ path }) => path.join("."));
};

describe("a number that is chosen within bounds a player should not know", () => {
  it.each(["threat", "wounds", "woundsMax", "defense", "difficulty", "progress"])(
    "warns of the target's %s",
    (name) => {
      expect(found(chooseNumber(0, stat("target", name)))).toEqual(["after.0.most"]);
      expect(found(chooseNumber(0, stat("self", name)))).toEqual([]);
    },
  );

  it("warns of how strong shielded and unguarded are, and of nothing that players see", () => {
    expect(found(chooseNumber(strength("target", "shielded"), 9))).toEqual(["after.0.least"]);
    expect(found(chooseNumber(0, strength("target", "unguarded")))).toEqual(["after.0.most"]);
    expect(found(chooseNumber(0, strength("target", "burning")))).toEqual([]);
    expect(found(chooseNumber(0, stat("target", "strike")), chooseNumber(0, 3))).toEqual([]);
  });

  it("finds it inside a sum, and wherever the block is", () => {
    const most = pick("smaller", n(4), stat("target", "threat"));
    const ask = chooseNumber(0, most);
    expect(found(forEach(ask))).toEqual(["after.0.blocks.0.most"]);
    expect(found(when(never, [], [repeat(2, ask)]))).toEqual(["after.0.else.0.blocks.0.most"]);
  });

  it("knows whose side a unit in question is on", () => {
    const ask = chooseNumber(0, stat("unit", "threat"));
    expect(found(forEachUnit("enemies", ask))).toEqual(["after.0.blocks.0.most"]);
    expect(found(forEachUnit("everyone", ask))).toEqual(["after.0.blocks.0.most"]);
    expect([found(forEachUnit("allies", ask)), found(forEachUnit("side", ask))]).toEqual([[], []]);
  });

  it("does not keep the card from working, and waits until a script has no problems", () => {
    const after = [chooseNumber(0, stat("target", "defense"))];
    expect(findWarnings(script({ after }), card)[0].reason).toBe("ANIMAPRIME.Script.Warning.tellsSecret");
    for (const wrong of [null, {}, script({ after: [...after, { type: "nothing" }] })])
      expect(findWarnings(wrong, card)).toEqual([]);
  });
});
