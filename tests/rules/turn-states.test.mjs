import { expect, it } from "vitest";
import { packStates, readStates } from "../../src/rules/turn-states.mjs";

const states = { 0: { a: { n: 1 }, b: { n: 1 } }, 2: { a: { n: 2 }, b: { n: 1 }, c: {} }, 3: { a: { n: 2 }, c: {} } };
const pack = (some) => packStates(some, ({ a }) => `u${a.n}`);

it("states are stored as what differs from the one before, and come back whole", () => {
  const packed = pack(states);
  expect(packed[2]).toEqual({ unit: "u2", changes: '{"a":{"n":2},"c":{}}' });
  expect(packed[3].changes).toBe('{"b":null}');
  // null: no longer there.
  expect(readStates(packed)).toEqual({ ...states, 3: { ...states[3], b: null } });
  expect(pack(readStates(packed))).toEqual(packed);
});

it("changing one touches only it and the next", () => {
  const [before, after] = [pack(states), pack({ ...states, 0: { ...states[0], b: { n: 5 } } })];
  expect(["0", "2", "3"].filter((n) => before[n].changes !== after[n].changes)).toEqual(["0", "2"]);
});
