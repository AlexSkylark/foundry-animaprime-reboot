/** What the operators of the `compare` test and the `math` and `pick` values do. */
import { LIMITS } from "./registry.mjs";

const COMPARE = {
  equal: (a, b) => a === b,
  notEqual: (a, b) => a !== b,
  atLeast: (a, b) => a >= b,
  atMost: (a, b) => a <= b,
  more: (a, b) => a > b,
  less: (a, b) => a < b,
};

const CALCULATE = {
  add: (a, b) => a + b,
  subtract: (a, b) => a - b,
  multiply: (a, b) => a * b,
  smaller: Math.min,
  larger: Math.max,
};

/** @returns {boolean} */
export const compare = (operator, left, right) => COMPARE[operator](left, right);

/** @returns {number} Within the limit for results. */
export const calculate = (operator, left, right) =>
  Math.min(LIMITS.result, Math.max(-LIMITS.result, CALCULATE[operator](left, right)));
