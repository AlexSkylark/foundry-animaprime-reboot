/** What random cards do, for tests that play many of them. */
import * as t from "../scripting/helpers.mjs";

/** Reproducible, and spread better than its seed. */
export function randomOf(seed) {
  let x = seed * 2654435761;
  return (most) => {
    x = (x + 0x6d2b79f5) | 0;
    let y = Math.imul(x ^ (x >>> 15), 1 | x);
    y = (y + Math.imul(y ^ (y >>> 7), 61 | y)) ^ y;
    return ((y ^ (y >>> 14)) >>> 0) % most;
  };
}

export const IDS = ["hexed", "dazed", "burning", "shielded", "supported", "weakened", "quickened"];
const NAMES = ["strike", "charge", "threat", "edge", "guard", "wounds", "counter"];
export const lasting = (who, id, lasts, length) => ({ ...t.condition(who, "add", id), lasts, length: t.n(length) });

/** @returns {{ one: (list: any[]) => any, slots: () => object }}  `slots` of a script. */
export function dealer(random) {
  const one = (list) => list[random(list.length)];
  const block = (who) =>
    random(2)
      ? t.pool(who, one(["add", "remove", "set"]), random(4), one(NAMES))
      : random(2)
        ? t.condition(who, one(["add", "remove"]), one(IDS), one([null, t.n(2), t.n(3)]))
        : random(2)
          ? lasting(who, one(IDS), one(["turns", "rounds"]), 1 + random(2))
          : random(3) === 0
            ? t.transfer(who, one(["self", who]), random(4), one(NAMES.filter((name) => name !== "wounds")))
            : t.changeTurns(who, one(["extra", "lost", "more"]), t.n(1 + random(2)));
  const slots = () => ({
    before: random(3) ? [] : [block("self"), t.changeRoll("dice", random(3)), ...(random(2) ? [t.rollDice(1, 6)] : [])],
    after: random(3) ? [t.forEach(block("target"), block("self")), t.forEachUnit("everyone", block("unit"))] : [],
  });
  return { one, slots };
}
