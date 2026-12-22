import { expect, it } from "vitest";
import { ACTOR_TYPES } from "../../src/config/constants.mjs";
import { mayReroll } from "../../src/rules/rerolls.mjs";

it("lets characters and vehicles roll again, others never, however many rerolls they have (Q8)", () => {
  expect(ACTOR_TYPES.filter((type) => mayReroll({ type, reroll: 1 }))).toEqual(["character", "vehicle"]);
});

it("needs a reroll left", () => {
  expect(mayReroll({ type: "character", reroll: 0 })).toBe(false);
  expect(mayReroll({ type: "character" })).toBe(false);
});
