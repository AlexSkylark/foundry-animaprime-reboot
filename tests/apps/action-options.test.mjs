import { describe, expect, it } from "vitest";
import { optionsOf, readOptions, skillOptions } from "../../src/apps/action-options.mjs";
import { prepareAction } from "../../src/net/action-logic.mjs";
import { achievementCard, goal, maneuverCard, otherCard, strikeCard, unit } from "../net/action-helpers.mjs";

const hero = unit("hero");
const foe = unit("foe", { type: "adversity", defense: 4321, pools: { threatDice: 1234 } });

describe("optionsOf", () => {
  it("shares a budget among the targets of a strike and starts from what the card says", () => {
    const card = strikeCard({ cost: 1, roll: { dice: 2, modifier: 1 }, damage: "fire", maxTargets: 2 });
    const owner = unit("hero", { conditions: { hexed: true } });
    expect(optionsOf({ card, owner, targets: [foe, unit("b", { type: "adversity" })] })).toEqual({
      ...{ name: "The strike", type: "strike", cost: 2, styles: [] },
      budget: { strikeDice: 3, focusDice: 2 },
      targets: ["foe", "b"].map((name) => ({ name, bonusCounts: true, modifier: 1, damage: "fire" })),
    });
  });

  it("holds no defense, threat or difficulty of a target", () => {
    const secrets = [
      optionsOf({ card: strikeCard(), owner: hero, targets: [foe] }),
      optionsOf({ card: maneuverCard(), owner: hero, targets: [foe] }),
      optionsOf({ card: achievementCard(), owner: hero, targets: [goal("ritual", { difficulty: 4321 })] }),
      optionsOf({ card: otherCard("power"), owner: hero, targets: [foe] }),
    ];
    expect(JSON.stringify(secrets)).not.toMatch(/4321|1234/);
  });

  it("offers styles with the marked maneuver only, and says which do not go with the targets", () => {
    const { styles } = optionsOf({ card: maneuverCard(), owner: hero, targets: [foe] });
    const open = styles.filter(({ refusal }) => !refusal).map(({ id }) => id);
    expect(open).toEqual(["regular", "aggressive", "cunning", "defensive", "reckless"]);
    expect(styles.find(({ id }) => id === "methodical").refusal.key).toBe("ANIMAPRIME.Target.wrongType");
    const other = maneuverCard({ isBasicManeuver: false });
    expect(optionsOf({ card: other, owner: hero, targets: [] }).styles).toEqual([]);
    expect(optionsOf({ card: maneuverCard(), owner: unit("car", { type: "vehicle" }), targets: [] }).styles).toEqual(
      [],
    );
  });

  it("offers no bonus dice against a goal it hampers, where they do not count (Q38)", () => {
    const counts = (side) =>
      optionsOf({ card: achievementCard(), owner: hero, targets: [goal("g", { side })] }).targets[0].bonusCounts;
    expect([counts("friendly"), counts("hostile")]).toEqual([true, false]);
  });
});

describe("readOptions", () => {
  it("gives what the GM's client takes, target by target", () => {
    const targets = [foe, unit("b", { type: "adversity" })];
    const card = strikeCard({ maxTargets: 2 });
    const form = {
      ...{ "strikeDice.0": 2, "focusDice.0": 1, "bonusDice.0": null, "modifier.0": 3, "damage.0": "ice" },
      ...{ "weakness.0": true, "strikeDice.1": 1, "damage.1": "", "weakness.1": false },
    };
    const choices = readOptions(optionsOf({ card, owner: hero, targets }), form);
    expect(choices.targets).toEqual([
      { strikeDice: 2, focusDice: 1, bonusDice: 0, modifier: 3, damage: "ice", weakness: true },
      { strikeDice: 1, focusDice: 0, bonusDice: 0, modifier: 0, damage: "", weakness: false },
    ]);
    expect(prepareAction({ card, owner: hero, targets, choices }).refused).toBeUndefined();
  });

  it("of an achievement has neither weakness nor damage", () => {
    const options = optionsOf({ card: achievementCard(), owner: hero, targets: [goal("ritual")] });
    expect(readOptions(options, {}).targets).toEqual([{ strikeDice: 0, focusDice: 0, bonusDice: 0, modifier: 0 }]);
  });

  it("gives the style, or nothing when there is nothing to choose", () => {
    const options = optionsOf({ card: maneuverCard(), owner: hero, targets: [] });
    expect(readOptions(options, { style: "reckless" })).toEqual({ style: "reckless" });
    expect(readOptions(optionsOf({ card: otherCard("power"), owner: hero, targets: [foe] }), {})).toEqual({});
  });

  it("of a skill check gives difficulty and help", () => {
    expect(readOptions(skillOptions("Stealth"), { difficulty: "5", help: true })).toEqual({
      difficulty: 5,
      help: true,
    });
  });
});
