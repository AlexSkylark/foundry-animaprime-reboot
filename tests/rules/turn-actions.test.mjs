import { describe, expect, it } from "vitest";
import { ACTION_TYPES } from "../../src/config/constants.mjs";
import { goesWithoutAction, hasActed, takesTurn } from "../../src/rules/turn-actions.mjs";

describe("the action of a turn", () => {
  it("is taken by maneuvers, strikes, achievements and powers (Q65)", () => {
    expect(ACTION_TYPES.filter(takesTurn).sort()).toEqual(["achievement", "maneuver", "power", "strike"]);
  });

  it("is counted for each turn by itself, up to as many as it has", () => {
    const actions = [
      { turn: "a", card: "1" },
      { turn: "b", card: "2" },
      { turn: "a", card: "3" },
    ];
    expect(["a", "b", "c"].map((turn) => hasActed(actions, turn, 1))).toEqual([true, true, false]);
    expect(["a", "b"].map((turn) => hasActed(actions, turn, 2))).toEqual([true, false]);
  });

  it("leaves a boost something when it goes with any card, with extras or with reactions", () => {
    const types = [[], ["strike", "extra"], ["reaction"], ["strike"], ["power", "maneuver"], ["boost", "strike"]];
    expect(types.map((list) => goesWithoutAction(new Set(list)))).toEqual([true, true, true, false, false, false]);
  });
});
