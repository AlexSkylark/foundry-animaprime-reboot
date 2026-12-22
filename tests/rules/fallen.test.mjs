import { expect, it } from "vitest";
import { hasAllWounds, isBarredByFallen } from "../../src/rules/fallen.mjs";

it("all wounds are taken at the maximum and above it, and never by who has none to take", () => {
  const cases = [
    [1, 2],
    [2, 2],
    [3, 2],
    [0, 0],
    [1, 0],
  ].map(([wounds, maxWounds]) => hasAllWounds({ wounds, maxWounds }));
  expect(cases).toEqual([false, true, true, false, false]);
});

it("one who is knocked out bars a card without the ability to bring them back (decided by the owner, see Q49)", () => {
  const [up, down] = [false, true].map((isFallen) => ({ role: "ally", isFallen }));
  expect([[], [up], [up, down]].map((targets) => isBarredByFallen(targets))).toEqual([false, false, true]);
  expect(isBarredByFallen([up, down], true)).toBe(false);
});
