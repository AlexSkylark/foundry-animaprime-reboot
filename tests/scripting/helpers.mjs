/** Short ways to write scripts and contexts in tests. */
export const n = (number) => ({ type: "number", number });
export const stat = (who, name) => ({ type: "stat", who, stat: name });
export const count = { type: "targetCount" };
export const compare = (left, operator, right) => ({ type: "compare", left, operator, right });
export const math = (left, operator, right) => ({ type: "math", left, operator, right });
export const pool = (who, change, amount, name) => ({
  type: "changePool",
  who,
  change,
  amount: typeof amount === "number" ? n(amount) : amount,
  pool: name,
});
export const condition = (who, change, id, strength) => ({
  type: "changeCondition",
  ...{ who, change, condition: id },
  ...(strength && { strength }),
});
export const forEach = (...blocks) => ({ type: "forEachTarget", blocks });
export const repeat = (times, ...blocks) => ({
  type: "repeat",
  times: typeof times === "number" ? n(times) : times,
  blocks,
});
export const when = (test, blocks, otherwise = []) => ({
  type: "if",
  branches: [{ test, blocks }],
  else: otherwise,
});
export const always = compare(n(1), "equal", n(1));
export const never = compare(n(1), "equal", n(2));
export const script = (slots) => ({ version: 1, requirements: [], before: [], after: [], ...slots });

export const unit = (id, system = {}, more = {}) => ({
  id,
  type: "character",
  conditions: [],
  ...more,
  system: {
    strikeDice: 3,
    chargeDice: 3,
    threatDice: 3,
    actionDice: 1,
    actionDiceMax: 2,
    defense: 5,
    health: { value: 1, max: 4 },
    ...system,
  },
});
export const context = (more = {}) => ({ self: unit("self"), targets: [unit("a"), unit("b")], ...more });
export const changeRoll = (what, amount) => ({
  type: "addDice",
  what,
  amount: typeof amount === "number" ? n(amount) : amount,
});
export const rollDice = (dice, sides) => ({ type: "rollDice", dice: n(dice), sides: n(sides) });
export const forEachUnit = (group, ...blocks) => ({ type: "forEachUnit", group, blocks });
export const unitCount = (group) => ({ type: "unitCount", group });
export const pick = (operator, left, right) => ({ type: "pick", operator, left, right });
export const faces = (face) => ({ type: "rollFaces", face: n(face) });
export const roundNumber = { type: "round" };
export const total = { type: "dice" };
export const eventWounds = { type: "eventWounds" };
export const has = (who, id) => ({ type: "hasCondition", who, condition: id });
export const lookAt = (who, readout) => ({ type: "threatReads", who, readout });
export const need = (test) => ({ type: "require", test });

/** `options` is a name and blocks for each. */
export const choose = (options, { least = 1, most = 1, text } = {}) => ({
  ...{ type: "choose", least, most, ...(text && { text }) },
  branches: Object.entries(options).map(([name, blocks]) => ({ name, blocks })),
});
export const chooseNumber = (least, most) => ({
  ...{ type: "chooseNumber", least: typeof least === "number" ? n(least) : least },
  most: typeof most === "number" ? n(most) : most,
});
export const changeTurns = (who, change, amount = 1) => ({
  ...{ type: "changeTurns", who, change },
  amount: typeof amount === "number" ? n(amount) : amount,
});
export const transfer = (from, to, amount, name) => ({
  ...{ type: "transferPool", from, to },
  ...{ amount: typeof amount === "number" ? n(amount) : amount, pool: name },
});
export const chosen = { type: "chosen" };
