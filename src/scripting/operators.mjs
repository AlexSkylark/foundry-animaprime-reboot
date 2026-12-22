/** What the operators of the `compare` test and the `math`, `divide` and `pick` values do. */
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
  divide: (a, b) => Math.floor(a / b),
  smaller: Math.min,
  larger: Math.max,
};

/** @returns {boolean} */
export const compare = (operator, left, right) => COMPARE[operator](left, right);

/** @returns {number|null} Within the limit for results. Null for a division by 0. */
export function calculate(operator, left, right) {
  if (operator === "divide" && right === 0) return null;
  return Math.min(LIMITS.result, Math.max(-LIMITS.result, CALCULATE[operator](left, right)));
}
