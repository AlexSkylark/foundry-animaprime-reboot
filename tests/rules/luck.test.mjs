import { expect, it } from "vitest";
import { LUCK_OUTCOMES, resolveLuck } from "../../src/rules/luck.mjs";

// New with the reboot; the legacy system has no such roll (rules-spec §2).
it("luck is negative from 1 to 3 and positive from 4 to 6", () => {
  const outcomes = [1, 2, 3, 4, 5, 6].map(resolveLuck);
  expect(outcomes).toEqual([...Array(3).fill("negative"), ...Array(3).fill("positive")]);
  expect(new Set(outcomes)).toEqual(new Set(LUCK_OUTCOMES));
});
