/**
 * Cards with scripts of every kind, for reading their text and for checking that none of it is broken: every pool, value,
 * test, condition, change of a roll, trigger and type of card, alone and with one another.
 */
import { ACTOR_TYPES } from "../../../src/config/constants.mjs";
import { CONDITIONS } from "../../../src/rules/conditions.mjs";
import { CAUSED_TRIGGERS, TRIGGER_IDS } from "../../../src/rules/triggers.mjs";
import { READOUTS, ROLL_CHANGES, ROLL_NUMBERS, STATS } from "../../../src/scripting/registry.mjs";
import * as t from "../helpers.mjs";

const { compare, condition, forEach, forEachUnit, n, need, pool, script, stat, transfer, when } = t;

/** Types with a box "Effect" beside "Also". */
export const WITH_EFFECT = ["achievement", "power", "boost", "reaction", "extra"];
const ROLLED = ["maneuver", "strike", "achievement"];
const POOLS = STATS.filter((each) => each.pool).map(({ id }) => id);
const MOVED = ["strike", "charge", "threat", "focus", "rerolls", "edge", "guard", "counter"];
const GROUPS = ["enemies", "allies", "side", "everyone"];
const OPERATORS = ["equal", "notEqual", "atLeast", "atMost", "more", "less"];
const not = (test) => ({ type: "not", test });
const all = (...tests) => ({ type: "all", tests });
const any = (...tests) => ({ type: "any", tests });
const hit = { type: "roll", result: "hit" };
const completed = { type: "roll", result: "completed" };
const onSide = (who) => ({ type: "isOnSide", who });
const isType = (who, actorType) => ({ type: "isType", who, actorType });
const strength = (who, id) => ({ type: "conditionStrength", who, condition: id });
const rolled = (result) => ({ type: "roll", result });
const divide = (left, right) => ({ type: "divide", left, right: typeof right === "number" ? n(right) : right });
const lasting = (who, id, lasts, length, more = {}) => ({
  ...condition(who, "add", id),
  ...{ lasts, length: typeof length === "number" ? n(length) : length, ...more },
});
const units = (group, id) => ({ type: "unitCount", group, ...(id && { condition: id }) });
const eachUnit = (group, id, ...blocks) => ({ ...forEachUnit(group, ...blocks), ...(id && { condition: id }) });
const stop = { type: "stop" };
const note = { type: "note", text: "Remember the weather." };

/** @type {{ name: string, card: object }[]} */
export const SAMPLES = [];
const add = (name, type, slots, more = {}) =>
  SAMPLES.push({ name, card: { type, hasEffect: WITH_EFFECT.includes(type), script: script(slots), ...more } });
const power = (name, blocks, more) => add(name, "power", { after: blocks }, more);
/** The slot in which a card of this type does what it does when nothing says otherwise. */
const does = (name, type, blocks, more) => add(name, type, { [type === "boost" ? "before" : "after"]: blocks }, more);

/* Pools: what is gained, lost and set, by whom. */
for (const id of POOLS)
  for (const change of ["add", "remove", "set"])
    for (const who of ["self", "target"])
      for (const amount of [1, 2]) power(`pool ${id} ${change} ${amount} ${who}`, [pool(who, change, amount, id)]);
for (const id of POOLS) {
  power(`pool ${id} set 0 self`, [pool("self", "set", 0, id)]);
  power(`pool ${id} set 0 target`, [pool("target", "set", 0, id)]);
  power(`pool ${id} add each`, [pool("target", "add", stat("self", id), id)]);
  power(`pool ${id} remove each target`, [forEach(pool("self", "remove", 1, id))]);
  power(`pool ${id} chosen`, [
    t.chooseNumber(0, 3),
    pool("self", "remove", t.chosen, id),
    pool("target", "add", t.chosen, id),
  ]);
  power(`pool ${id} asked`, [when(compare(stat("target", id), "atLeast", n(2)), [pool("target", "remove", 2, id)])]);
  power(`pool ${id} needed`, [pool("self", "remove", 2, id), pool("target", "add", 1, "threat")], {
    script: script({
      requirements: [need(compare(stat("self", id), "atLeast", n(2)))],
      after: [pool("self", "remove", 2, id), pool("target", "add", 1, "threat")],
    }),
  });
}
for (const keep of ["nothing", "threat", "conditions", "both", "everything"])
  for (const change of ["add", "set"])
    power(`wounds ${change} keep ${keep}`, [{ ...pool("target", change, 1, "wounds"), keep }]);
power("focus refill self", [pool("self", "set", stat("self", "focusMax"), "focus")]);
power("focus refill target", [pool("target", "set", stat("target", "focusMax"), "focus")]);
power("wounds set to a value", [pool("target", "set", stat("self", "wounds"), "wounds")]);
power("heal 2 self", [pool("self", "remove", 2, "wounds")]);
power("heal by value", [pool("target", "remove", stat("self", "focus"), "wounds")]);

/* Transfers, each way. */
for (const id of MOVED) {
  power(`transfer ${id} target to self`, [transfer("target", "self", 2, id)]);
  power(`steal ${id}`, [transfer("target", "self", 1, id)], { targetSide: "hostile" });
  power(`give ${id}`, [transfer("self", "target", 2, id)], { targetSide: "friendly" });
}
power("transfer between units", [eachUnit("enemies", null, transfer("unit", "self", 1, "strike"))]);
power("transfer from allies", [eachUnit("allies", null, transfer("unit", "self", 1, "charge"))]);
power("transfer to allies", [eachUnit("allies", "marked", transfer("self", "unit", 1, "focus"))]);
power("transfer from target to units", [eachUnit("side", null, transfer("target", "unit", 1, "threat"))]);
power(
  "transfer chosen",
  [t.chooseNumber(0, 2), transfer("target", "self", t.chosen, "strike"), pool("self", "add", t.chosen, "threat")],
  {
    targetSide: "hostile",
  },
);
power("transfer to self from self", [transfer("self", "self", 2, "strike")]);
power("transfer each target", [forEach(transfer("target", "self", 1, "edge"))], { targetSide: "hostile" });
power("transfer worked out", [transfer("target", "self", stat("self", "focus"), "strike")]);

/* Values, as an amount and in a test. */
const VALUES_ANYWHERE = {
  number: n(3),
  "stat self": stat("self", "charge"),
  "stat target": stat("target", "threat"),
  "stat defense": stat("target", "defense"),
  "stat difficulty": stat("target", "difficulty"),
  "stat focusMax": stat("self", "focusMax"),
  "stat woundsMax": stat("self", "woundsMax"),
  targetCount: t.count,
  round: t.roundNumber,
  "strength self": strength("self", "shielded"),
  "strength target": strength("target", "burning"),
  "math add": t.math(stat("self", "focus"), "add", n(1)),
  "math add left": t.math(n(2), "add", stat("self", "focus")),
  "math subtract": t.math(stat("self", "strike"), "subtract", n(1)),
  "math subtract left": t.math(n(6), "subtract", stat("self", "wounds")),
  "math multiply": t.math(stat("self", "wounds"), "multiply", n(2)),
  "math values": t.math(stat("self", "strike"), "add", stat("target", "strike")),
  "math minus values": t.math(stat("self", "strike"), "subtract", stat("target", "strike")),
  "math times values": t.math(stat("self", "wounds"), "multiply", t.count),
  "math deep": t.math(
    t.math(stat("self", "strike"), "add", stat("self", "charge")),
    "multiply",
    t.math(t.count, "add", n(1)),
  ),
  "math too deep": t.math(
    t.math(t.math(t.math(stat("self", "strike"), "add", t.count), "add", t.roundNumber), "add", stat("self", "wounds")),
    "add",
    stat("self", "focus"),
  ),
  "math numbers": t.math(n(2), "multiply", n(3)),
  "math negative": t.math(n(2), "subtract", n(5)),
  divide: divide(stat("self", "charge"), 2),
  "divide values": divide(stat("self", "charge"), t.count),
  "divide left": divide(n(6), t.count),
  "pick smaller": t.pick("smaller", stat("self", "wounds"), n(3)),
  "pick larger": t.pick("larger", stat("self", "focus"), n(1)),
  "pick values": t.pick("smaller", stat("self", "strike"), stat("target", "strike")),
  "pick larger values": t.pick("larger", t.count, t.roundNumber),
  "plus capped": t.pick("smaller", t.math(t.math(t.count, "multiply", n(2)), "add", n(1)), n(5)),
  ...Object.fromEntries(GROUPS.map((group) => [`units ${group}`, units(group)])),
  ...Object.fromEntries(GROUPS.map((group) => [`units ${group} with`, units(group, "marked")])),
  ...Object.fromEntries(STATS.map(({ id }) => [`each ${id} of target`, stat("target", id)])),
};
for (const [name, value] of Object.entries(VALUES_ANYWHERE)) {
  power(`value ${name}: amount`, [pool("target", "add", value, "threat")]);
  power(`value ${name}: lost`, [pool("target", "remove", value, "strike")]);
  power(`value ${name}: test`, [when(compare(value, "atLeast", n(2)), [pool("self", "add", 1, "charge")])]);
  power(`value ${name}: against a value`, [
    when(compare(value, "more", stat("self", "focus")), [pool("self", "add", 1, "charge")]),
  ]);
  power(`value ${name}: need`, [], { script: script({ requirements: [need(compare(value, "atMost", n(4)))] }) });
}
for (const value of ["math add", "divide", "pick smaller", "targetCount", "stat self"].map(
  (name) => VALUES_ANYWHERE[name],
)) {
  power("value: strength", [condition("target", "add", "shielded", value)]);
  power("value: rounds", [lasting("target", "marked", "rounds", value)]);
  power("value: turns", [lasting("self", "marked", "turns", value)]);
  power("value: repeat", [t.repeat(value, pool("target", "add", 1, "threat"))]);
  power("value: dice", [{ type: "rollDice", dice: value, sides: n(6) }, pool("self", "add", t.total, "charge")]);
  power("value: turns given", [t.changeTurns("target", "extra", value)]);
  power("value: set", [pool("self", "set", value, "strike")]);
  power("value: choice", [t.chooseNumber(1, value), pool("target", "add", t.chosen, "threat")]);
  add("value: bonus dice", "strike", { before: [t.changeRoll("dice", value)] });
  add("value: modifier", "strike", { before: [t.changeRoll("modifier", value)] });
  add("value: factor", "strike", { before: [t.changeRoll("abilityFactor", value)] });
  add("value: transfer", "extra", { after: [transfer("target", "self", value, "strike")] });
}
for (const operator of OPERATORS)
  for (const [name, value] of Object.entries({
    pool: stat("self", "focus"),
    "pool of target": stat("target", "threat"),
    defense: stat("target", "defense"),
    targets: t.count,
    enemies: units("enemies"),
    round: t.roundNumber,
    strength: strength("target", "burning"),
    sum: t.math(stat("self", "focus"), "add", n(1)),
  })) {
    for (const bound of [0, 1, 3])
      power(`${name} ${operator} ${bound}`, [
        when(compare(value, operator, n(bound)), [pool("self", "add", 1, "charge")]),
      ]);
    power(`${name} ${operator} value`, [
      when(compare(value, operator, stat("self", "charge")), [pool("self", "add", 1, "charge")]),
    ]);
    power(`3 ${operator} ${name}`, [when(compare(n(3), operator, value), [pool("self", "add", 1, "charge")])]);
  }
power("focus below most", [], {
  script: script({ requirements: [need(compare(stat("self", "focus"), "less", stat("self", "focusMax")))] }),
});
power("wounds below most, target", [
  when(compare(stat("target", "woundsMax"), "more", stat("target", "wounds")), [pool("target", "remove", 1, "wounds")]),
]);

/* What a roll gives, after it. */
for (const type of [...ROLLED, "boost"])
  for (const { id, actionTypes } of ROLL_NUMBERS) {
    if (!actionTypes.includes(type)) continue;
    add(`${type} roll ${id}: amount`, type, { after: [pool("self", "add", rolled(id), "charge")] });
    add(`${type} roll ${id}: every 2`, type, { after: [pool("self", "add", divide(rolled(id), 2), "charge")] });
    add(`${type} roll ${id}: value`, type, { after: [pool("self", "set", rolled(id), "charge")] });
    for (const operator of OPERATORS)
      add(`${type} roll ${id} ${operator} 2`, type, {
        after: [when(compare(rolled(id), operator, n(2)), [pool("self", "add", 1, "charge")])],
      });
    add(`${type} roll ${id} at least 1`, type, {
      after: [when(compare(rolled(id), "atLeast", n(1)), [pool("self", "add", 1, "charge")])],
    });
    add(`${type} roll ${id} none`, type, {
      after: [when(compare(rolled(id), "equal", n(0)), [pool("self", "add", 1, "charge")])],
    });
  }
for (const type of [...ROLLED, "boost"])
  for (const face of [6, 5, 1]) {
    add(`${type} faces ${face}: amount`, type, { after: [pool("target", "add", t.faces(face), "threat")] });
    add(`${type} faces ${face}: test`, type, {
      after: [when(compare(t.faces(face), "atLeast", n(2)), [pool("self", "add", 1, "strike")])],
    });
    add(`${type} faces ${face}: one`, type, {
      after: [when(compare(t.faces(face), "more", n(0)), [pool("self", "add", 1, "strike")])],
    });
    add(`${type} faces ${face}: value`, type, { after: [pool("self", "set", t.faces(face), "strike")] });
  }
for (const type of ["strike", "boost"]) {
  add(`${type}: on a hit`, type, { after: [when(hit, [pool("target", "add", 2, "threat")])] });
  add(`${type}: on a miss`, type, { after: [when(not(hit), [pool("self", "add", 1, "threat")])] });
  add(`${type}: hit or miss`, type, {
    after: [when(hit, [pool("target", "add", 2, "threat")], [pool("self", "add", 1, "threat")])],
  });
  add(`${type}: each target hit`, type, { after: [forEach(when(hit, [condition("target", "add", "burning")]))] });
  add(`${type}: each target missed`, type, { after: [forEach(when(not(hit), [pool("self", "add", 1, "strike")]))] });
  add(`${type}: hit and marked`, type, {
    after: [forEach(when(all(hit, t.has("target", "marked")), [pool("target", "add", 1, "wounds")]))],
  });
}
for (const type of ["achievement", "boost"]) {
  add(`${type}: completed`, type, { after: [when(completed, [pool("self", "add", 2, "charge")])] });
  add(`${type}: not completed`, type, { after: [when(not(completed), [pool("self", "add", 1, "threat")])] });
}

/* Tests, alone and together, asked and needed. */
const LEAVES = {
  ...Object.fromEntries(CONDITIONS.slice(0, 3).map(({ id }) => [`has ${id}`, (who) => t.has(who, id)])),
  ...Object.fromEntries(ACTOR_TYPES.map((id) => [`is ${id}`, (who) => isType(who, id)])),
  ...Object.fromEntries(READOUTS.map(({ id }) => [`reads ${id}`, (who) => t.lookAt(who, id)])),
  "on side": onSide,
  "has dice": (who) => compare(stat(who, "strike"), "atLeast", n(2)),
  "strength of": (who) => compare(strength(who, "shielded"), "atLeast", n(2)),
};
for (const [name, leaf] of Object.entries(LEAVES))
  for (const who of ["self", "target"])
    for (const [way, test] of Object.entries({ is: leaf(who), "is not": not(leaf(who)) })) {
      power(`${name}: ${way}, ${who}, asked`, [when(test, [pool("self", "add", 1, "charge")])]);
      power(`${name}: ${way}, ${who}, needed`, [pool("target", "add", 1, "threat")], {
        script: script({ requirements: [need(test)], after: [pool("target", "add", 1, "threat")] }),
      });
      power(`${name}: ${way}, each target`, [forEach(when(leaf("target"), [pool("target", "add", 1, "threat")]))]);
      power(`${name}: ${way}, each enemy`, [
        eachUnit(
          "enemies",
          null,
          when(way === "is" ? leaf("unit") : not(leaf("unit")), [pool("unit", "add", 1, "threat")]),
        ),
      ]);
    }
const [marked, dazed, low, many] = [
  t.has("target", "marked"),
  t.has("self", "dazed"),
  compare(stat("self", "focus"), "atLeast", n(2)),
  compare(t.count, "atMost", n(2)),
];
const TOGETHER = {
  "all of two": all(marked, low),
  "all of three": all(marked, low, many),
  "all of five": all(marked, low, many, dazed, onSide("target")),
  "any of two": any(marked, dazed),
  "any of three": any(marked, dazed, low),
  "not all": not(all(marked, low)),
  "not any": not(any(marked, dazed)),
  "not not": not(not(marked)),
  "all with any": all(low, any(marked, dazed)),
  "any with all": any(low, all(marked, dazed)),
  "all in all": all(low, all(marked, many)),
  "any in any": any(low, any(marked, dazed)),
  always: t.always,
  never: t.never,
  "all with never": all(low, t.never),
  "any with always": any(low, t.always),
};
for (const [name, test] of Object.entries(TOGETHER)) {
  power(`tests ${name}: asked`, [when(test, [pool("target", "add", 1, "threat")])]);
  power(`tests ${name}: asked, or else`, [
    when(test, [pool("target", "add", 1, "threat")], [pool("self", "add", 1, "threat")]),
  ]);
  power(`tests ${name}: needed`, [pool("target", "add", 1, "threat")], {
    script: script({ requirements: [need(test)], after: [pool("target", "add", 1, "threat")] }),
  });
}
power("if with two cases", [
  {
    type: "if",
    branches: [
      { test: marked, blocks: [pool("target", "add", 2, "threat")] },
      { test: low, blocks: [pool("target", "add", 1, "threat")] },
    ],
    else: [],
  },
]);
power("if with two cases and else", [
  {
    type: "if",
    branches: [
      { test: marked, blocks: [pool("target", "add", 2, "threat")] },
      { test: low, blocks: [pool("target", "add", 1, "threat")] },
    ],
    else: [pool("self", "add", 1, "threat")],
  },
]);
power("if that does nothing, or else", [when(marked, [], [pool("self", "add", 1, "threat")])]);
power("if with two things", [when(marked, [pool("target", "add", 2, "threat"), condition("target", "add", "dazed")])]);
power("if with four things", [
  when(marked, [
    pool("target", "add", 2, "threat"),
    condition("target", "add", "dazed"),
    pool("self", "add", 1, "charge"),
    t.changeTurns("self", "more"),
  ]),
]);
power("if in if", [when(marked, [when(low, [pool("target", "add", 2, "threat")])])]);
power("if in if, or else", [
  when(marked, [when(low, [pool("target", "add", 2, "threat")], [pool("target", "add", 1, "threat")])]),
]);
power("if in else", [
  when(marked, [pool("target", "add", 2, "threat")], [when(low, [pool("target", "add", 1, "threat")])]),
]);
power("several needs", [pool("target", "add", 1, "threat")], {
  script: script({
    requirements: [need(marked), need(low), need(any(dazed, many))],
    after: [pool("target", "add", 1, "threat")],
  }),
});
power("a need under a test", [pool("target", "add", 1, "threat")], {
  script: script({
    requirements: [when(isType("self", "vehicle"), [need(low)])],
    after: [pool("target", "add", 1, "threat")],
  }),
});
power("a need for each target", [forEach(pool("target", "add", 1, "threat"))], {
  script: script({
    requirements: [forEach(need(not(t.has("target", "shielded"))))],
    after: [forEach(pool("target", "add", 1, "threat"))],
  }),
});
power("a need that never holds", [], { script: script({ requirements: [need(t.never)] }) });
power("a need that always holds", [pool("self", "add", 1, "charge")], {
  script: script({ requirements: [need(t.always)], after: [pool("self", "add", 1, "charge")] }),
});

/* Conditions. */
for (const { id } of CONDITIONS) {
  power(`condition ${id}: add`, [condition("target", "add", id)]);
  power(`condition ${id}: remove from self`, [condition("self", "remove", id)]);
}
power("condition at a strength", [condition("target", "add", "shielded", n(3))]);
power("condition for this round", [lasting("target", "marked", "rounds", 1)]);
power("condition for rounds", [lasting("self", "empowered", "rounds", 3)]);
power("condition for a turn, self", [lasting("self", "quickened", "turns", 1)]);
power("condition for turns, self", [lasting("self", "quickened", "turns", 2)]);
power("condition for a turn", [lasting("target", "dazed", "turns", 1)]);
power("condition for turns", [lasting("target", "dazed", "turns", 2)]);
power("condition at a strength for a time", [lasting("target", "shielded", "rounds", 2, { strength: n(2) })]);
power("two conditions alike", [condition("target", "add", "marked"), condition("target", "add", "dazed")]);
power("three conditions alike", [
  forEach(
    condition("target", "add", "marked"),
    condition("target", "add", "dazed"),
    condition("target", "add", "weakened"),
  ),
]);
power("two conditions removed", [condition("self", "remove", "burning"), condition("self", "remove", "poisoned")]);
power("conditions to each enemy", [eachUnit("enemies", null, condition("unit", "add", "weakened"))]);
power("conditions from each ally", [eachUnit("allies", "poisoned", condition("unit", "remove", "poisoned"))]);

/* What changes a roll. */
for (const type of [...ROLLED, "boost"])
  for (const { id, actionTypes } of ROLL_CHANGES) {
    if (actionTypes && !actionTypes.includes(type)) continue;
    add(`${type} ${id}: 2`, type, { before: [t.changeRoll(id, 2)] });
    add(`${type} ${id}: 1`, type, { before: [t.changeRoll(id, 1)] });
    add(`${type} ${id}: each`, type, { before: [t.changeRoll(id, stat("self", "wounds"))] });
    add(`${type} ${id}: for each target`, type, { before: [forEach(t.changeRoll(id, 2))] });
    add(`${type} ${id}: against some`, type, {
      before: [forEach(when(t.has("target", "marked"), [t.changeRoll(id, 2)]))],
    });
    add(`${type} ${id}: if`, type, {
      before: [when(compare(stat("self", "wounds"), "atLeast", n(2)), [t.changeRoll(id, 2)])],
    });
  }
add("strike modifier down", "strike", { before: [t.changeRoll("modifier", -2)] });
for (const actionTypes of [
  [],
  ["strike"],
  ["maneuver", "strike"],
  ["maneuver", "strike", "achievement"],
  ["power"],
  ["reaction", "extra", "boost"],
])
  add(
    `boost for ${actionTypes.join(", ") || "anything"}`,
    "boost",
    { before: [t.changeRoll("dice", 2)] },
    { actionTypes },
  );

/* Loops. */
for (const group of GROUPS)
  for (const id of [null, "marked"]) {
    power(`each ${group} ${id ?? ""}: pool`, [eachUnit(group, id, pool("unit", "add", 1, "threat"))]);
    power(`each ${group} ${id ?? ""}: two blocks`, [
      eachUnit(group, id, pool("unit", "add", 1, "threat"), pool("unit", "remove", 1, "strike")),
    ]);
    power(`each ${group} ${id ?? ""}: self`, [eachUnit(group, id, pool("self", "add", 1, "charge"))]);
    power(`each ${group} ${id ?? ""}: asked`, [
      eachUnit(group, id, when(t.lookAt("unit", "exposed"), [pool("unit", "add", 1, "wounds")])),
    ]);
    power(`each ${group} ${id ?? ""}: asked of another`, [
      eachUnit(group, id, when(low, [pool("unit", "add", 1, "threat")])),
    ]);
    power(`each ${group} ${id ?? ""}: own number`, [
      eachUnit(group, id, pool("unit", "add", stat("unit", "wounds"), "threat")),
    ]);
  }
for (const side of ["any", "friendly", "hostile"]) {
  power(`each target, ${side}: pool`, [forEach(pool("target", "add", 1, "threat"))], { targetSide: side });
  power(
    `each target, ${side}: two blocks`,
    [forEach(pool("target", "add", 1, "threat"), condition("target", "add", "marked"))],
    { targetSide: side },
  );
  power(
    `each target, ${side}: three blocks`,
    [
      forEach(
        pool("target", "add", 1, "threat"),
        pool("target", "remove", 1, "strike"),
        pool("target", "remove", 1, "charge"),
      ),
    ],
    {
      targetSide: side,
    },
  );
  power(`each target, ${side}: self`, [forEach(pool("self", "add", 1, "charge"))], { targetSide: side });
  power(`each target, ${side}: asked`, [forEach(when(marked, [pool("target", "add", 1, "wounds")]))], {
    targetSide: side,
  });
  power(`each target, ${side}: asked, self`, [forEach(when(marked, [pool("self", "add", 1, "charge")]))], {
    targetSide: side,
  });
  power(
    `each target, ${side}: asked, or else`,
    [forEach(when(marked, [pool("target", "add", 1, "wounds")], [pool("target", "add", 1, "threat")]))],
    {
      targetSide: side,
    },
  );
  power(`target, ${side}: pool`, [pool("target", "add", 1, "threat")], { targetSide: side });
  power(`target, ${side}: twice`, [pool("target", "add", 1, "threat"), condition("target", "add", "marked")], {
    targetSide: side,
  });
  power(`target, ${side}: asked`, [when(marked, [pool("target", "add", 1, "wounds")])], { targetSide: side });
  power(
    `target, ${side}: asked first`,
    [when(marked, [pool("self", "add", 1, "charge")]), pool("target", "add", 1, "threat")],
    { targetSide: side },
  );
  for (const type of ["maneuver", "strike", "reaction", "extra"])
    does(`${type}, ${side}`, type, [pool("target", "add", 1, "threat")], { targetSide: side });
  for (const [name, test] of Object.entries({ friendly: onSide("target"), hostile: not(onSide("target")) }))
    power(`target, ${side}, needs ${name}`, [pool("target", "add", 1, "threat")], {
      targetSide: side,
      script: script({ requirements: [need(test)], after: [pool("target", "add", 1, "threat")] }),
    });
}
power("one target needed", [forEach(pool("target", "add", 1, "threat"))], {
  script: script({
    requirements: [need(compare(t.count, "equal", n(1)))],
    after: [forEach(pool("target", "add", 1, "threat"))],
  }),
});
power("one target needed, never named", [pool("self", "add", 1, "charge")], {
  script: script({ requirements: [need(compare(t.count, "equal", n(1)))], after: [pool("self", "add", 1, "charge")] }),
});
power("a hostile target needed, never named", [pool("self", "add", 1, "charge")], {
  script: script({ requirements: [need(not(onSide("target")))], after: [pool("self", "add", 1, "charge")] }),
});
add("strike with one target", "strike", { after: [forEach(pool("target", "add", 1, "threat"))] }, { targets: 1 });
add("achievement: the goal", "achievement", { after: [forEach(pool("target", "add", 1, "progress"))] });
add("achievement: one goal", "achievement", { after: [pool("target", "add", 1, "progress")] });
add("boost: targets of the action", "boost", { before: [forEach(pool("target", "add", 1, "threat"))] });
add("boost: target of the action", "boost", {
  before: [pool("target", "add", 1, "threat"), condition("target", "add", "marked")],
});
power("loop in a loop", [forEach(eachUnit("allies", null, pool("unit", "add", 1, "charge")))]);
power("repeat twice", [t.repeat(2, pool("target", "add", 1, "threat"))]);
power("repeat once", [t.repeat(1, pool("target", "add", 1, "threat"))]);
power("repeat never", [t.repeat(0, pool("target", "add", 1, "threat"))]);
power("repeat two things", [t.repeat(2, pool("target", "add", 1, "threat"), pool("self", "add", 1, "threat"))]);
power("repeat for each", [t.repeat(stat("self", "focus"), { type: "rollDice", dice: n(1), sides: n(6) })]);

/* Choices. */
const OPTIONS = { Harm: [pool("target", "add", 1, "threat")], Help: [pool("self", "remove", 1, "threat")], Rest: [] };
for (const [least, most] of [
  [1, 1],
  [0, 1],
  [2, 2],
  [0, 2],
  [1, 2],
  [3, 3],
  [0, 0],
])
  power(`choose ${least} to ${most}`, [t.choose(OPTIONS, { least, most })]);
power("choose with two things in one", [
  t.choose({ Both: [pool("target", "add", 1, "threat"), condition("target", "add", "marked")], None: [] }),
]);
power("choose with a test in one", [
  t.choose({ Maybe: [when(marked, [pool("target", "add", 1, "threat")])], Sure: [pool("self", "add", 1, "charge")] }),
]);
power("choose with too much in one", [
  t.choose({
    Much: [when(marked, [pool("target", "add", 1, "threat")], [pool("self", "add", 1, "threat")])],
    None: [],
  }),
]);
power("choose a number, then lose", [
  t.chooseNumber(0, 2),
  pool("self", "remove", t.chosen, "strike"),
  pool("self", "remove", t.chosen, "threat"),
]);
power("choose a number from 1", [
  t.chooseNumber(1, 3),
  pool("self", "remove", t.chosen, "strike"),
  pool("target", "add", t.chosen, "threat"),
]);
power("choose any number", [
  t.chooseNumber(0, stat("self", "focus")),
  pool("self", "remove", t.chosen, "focus"),
  pool("self", "add", t.chosen, "strike"),
]);
power("choose up to what there is", [
  t.chooseNumber(0, t.pick("smaller", stat("self", "focus"), n(3))),
  pool("self", "remove", t.chosen, "focus"),
  pool("self", "add", t.chosen, "strike"),
]);
power("choose a number, then gain", [
  t.chooseNumber(0, 2),
  pool("self", "add", t.chosen, "threat"),
  pool("target", "add", t.chosen, "threat"),
]);
power("choose a number, used later", [
  t.chooseNumber(0, 2),
  condition("target", "add", "marked"),
  pool("target", "add", t.chosen, "threat"),
]);
power("choose a number, in a test", [
  t.chooseNumber(0, 2),
  when(compare(t.chosen, "atLeast", n(2)), [pool("target", "add", 1, "threat")]),
]);
power("choose a number, as a strength", [t.chooseNumber(1, 3), condition("self", "add", "shielded", t.chosen)]);
power("choose a number, twice over", [
  t.chooseNumber(0, 2),
  pool("self", "remove", t.chosen, "strike"),
  pool("target", "add", t.math(t.chosen, "multiply", n(2)), "threat"),
]);
power("choose a number, repeated", [t.chooseNumber(0, 2), t.repeat(t.chosen, pool("target", "add", 1, "threat"))]);
power("choose a number to a value", [t.chooseNumber(1, t.count), pool("self", "add", t.chosen, "threat")]);
add("choose bonus dice", "strike", {
  before: [t.chooseNumber(0, 3), pool("self", "remove", t.chosen, "charge"), t.changeRoll("dice", t.chosen)],
});

/* Dice of the card's own. */
power("roll and gain", [t.rollDice(1, 6), pool("self", "add", t.total, "charge")]);
power("roll and test", [t.rollDice(1, 6), when(compare(t.total, "atLeast", n(5)), [pool("self", "add", 1, "charge")])]);
power("roll and test, or else", [
  t.rollDice(2, 6),
  when(compare(t.total, "atMost", n(4)), [pool("self", "add", 1, "threat")], [pool("target", "add", 1, "threat")]),
]);
power("roll, then two blocks", [
  t.rollDice(1, 6),
  pool("target", "add", t.total, "threat"),
  when(compare(t.total, "equal", n(6)), [condition("target", "add", "dazed")]),
]);
power("roll a d10", [t.rollDice(3, 10), pool("target", "remove", t.total, "strike")]);
power("roll alone", [t.rollDice(1, 6)]);
add("roll before a strike", "strike", { before: [t.rollDice(1, 6), t.changeRoll("dice", t.total)] });

/* Prices. */
const price = (name, requirements, blocks, more = {}, type = "power") =>
  add(
    `price: ${name}`,
    type,
    { requirements, [type === "boost" || ROLLED.includes(type) ? "before" : "after"]: blocks },
    more,
  );
const hasFocus = (amount) => need(compare(stat("self", "focus"), "atLeast", n(amount)));
price("and an effect", [hasFocus(1)], [pool("self", "remove", 1, "focus"), condition("target", "add", "supported")]);
price("two dice", [hasFocus(2)], [pool("self", "remove", 2, "focus"), pool("target", "add", 2, "threat")]);
price("more asked than paid", [hasFocus(3)], [pool("self", "remove", 1, "focus"), pool("target", "add", 2, "threat")]);
price("less asked than paid", [hasFocus(1)], [pool("self", "remove", 2, "focus"), pool("target", "add", 2, "threat")]);
price("alone", [hasFocus(1)], [pool("self", "remove", 1, "focus")]);
price("then a loop", [hasFocus(1)], [pool("self", "remove", 1, "focus"), forEach(pool("target", "add", 1, "threat"))]);
price(
  "then a test",
  [hasFocus(1)],
  [pool("self", "remove", 1, "focus"), when(marked, [pool("target", "add", 1, "wounds")])],
);
price(
  "then two blocks",
  [hasFocus(1)],
  [pool("self", "remove", 1, "focus"), pool("target", "add", 1, "threat"), condition("target", "add", "marked")],
);
price(
  "two prices",
  [hasFocus(1), need(compare(stat("self", "strike"), "more", n(1)))],
  [pool("self", "remove", 1, "focus"), pool("self", "remove", 2, "strike"), pool("target", "add", 1, "wounds")],
);
price("paid late", [hasFocus(1)], [pool("target", "add", 1, "threat"), pool("self", "remove", 1, "focus")]);
price(
  "after something that may take it",
  [hasFocus(1)],
  [forEach(pool("self", "remove", 1, "threat")), pool("self", "remove", 1, "focus")],
);
price(
  "charge beside the cost",
  [need(compare(stat("self", "charge"), "atLeast", n(3)))],
  [pool("self", "remove", 1, "charge"), pool("target", "add", 1, "wounds")],
  { cost: 2 },
);
price(
  "charge the cost eats",
  [need(compare(stat("self", "charge"), "atLeast", n(2)))],
  [pool("self", "remove", 1, "charge"), pool("target", "add", 1, "wounds")],
  { cost: 2 },
);
price(
  "given away",
  [need(compare(stat("self", "strike"), "atLeast", n(2)))],
  [transfer("self", "target", 2, "strike")],
  { targetSide: "friendly" },
);
price("before a strike", [hasFocus(1)], [pool("self", "remove", 1, "focus"), t.changeRoll("dice", 2)], {}, "strike");
price("on a boost", [hasFocus(1)], [pool("self", "remove", 1, "focus"), t.changeRoll("dice", 2)], {}, "boost");
price(
  "with one hostile target",
  [hasFocus(1), need(compare(t.count, "equal", n(1))), need(not(onSide("target")))],
  [pool("self", "remove", 1, "focus"), forEach(condition("target", "add", "marked"))],
);

/* Stops and notes. */
power("stop first", [stop, pool("target", "add", 1, "threat")]);
power("stop last", [pool("target", "add", 1, "threat"), stop]);
power("a way out", [when(marked, [stop]), pool("target", "add", 1, "threat"), condition("target", "add", "dazed")]);
power("two ways out", [
  when(marked, [stop]),
  pool("target", "add", 1, "threat"),
  when(dazed, [stop]),
  condition("target", "add", "dazed"),
]);
power("a stop inside", [
  pool("target", "add", 1, "threat"),
  when(marked, [pool("self", "add", 1, "threat"), stop]),
  condition("target", "add", "dazed"),
]);
power("a note", [note, pool("target", "add", 1, "threat")]);
power("a note alone", [note]);
power("a note inside", [when(marked, [note, pool("target", "add", 1, "threat")])]);

/* Turns and boosts. */
for (const change of ["extra", "lost", "more"])
  for (const who of ["self", "target"])
    for (const amount of [1, 2]) power(`turns ${change} ${amount} ${who}`, [t.changeTurns(who, change, amount)]);
power("turns for each", [t.changeTurns("self", "extra", t.count)]);
power("disarm target", [{ type: "disarmBoost", who: "target" }]);
power("disarm self", [{ type: "disarmBoost", who: "self" }]);
power("disarm each enemy", [eachUnit("enemies", null, { type: "disarmBoost", who: "unit" })]);

/* Types of card, and the sides of their roll. */
const [early, late] = [t.changeRoll("dice", 1), pool("self", "add", 1, "threat")];
for (const type of [...ROLLED, "boost"]) {
  add(`${type}: before`, type, { before: [early] });
  add(`${type}: before, no roll`, type, { before: [pool("self", "remove", 1, "threat")] });
  add(`${type}: after`, type, { after: [late] });
  add(`${type}: both`, type, { before: [early], after: [late] });
  add(`${type}: two each`, type, {
    before: [pool("self", "remove", 1, "threat"), early],
    after: [late, condition("target", "add", "marked")],
  });
  add(`${type}: a test before`, type, { before: [when(low, [pool("self", "remove", 1, "focus")])] });
  add(`${type}: a test after`, type, { after: [when(low, [pool("self", "add", 1, "strike")])] });
  add(`${type}: a need and both`, type, { requirements: [hasFocus(1)], before: [early], after: [late] });
  add(`${type}: three before, three after`, type, {
    before: [early, pool("self", "remove", 1, "threat"), condition("self", "add", "empowered")],
    after: [late, condition("target", "add", "marked"), pool("target", "add", 1, "threat")],
  });
  add(`${type}: dice chosen before, used after`, type, {
    before: [t.chooseNumber(0, 2), pool("self", "remove", t.chosen, "charge"), t.changeRoll("dice", t.chosen)],
    after: [pool("self", "add", 1, "threat")],
  });
}
for (const type of ["power", "extra", "reaction"]) {
  does(`${type}: one block`, type, [pool("target", "add", 1, "threat")]);
  does(`${type}: two blocks`, type, [pool("target", "add", 1, "threat"), pool("self", "add", 1, "charge")]);
  does(`${type}: three blocks`, type, [
    pool("target", "add", 1, "threat"),
    pool("self", "add", 1, "charge"),
    condition("target", "add", "marked"),
  ]);
  does(`${type}: five blocks`, type, [
    pool("target", "add", 1, "threat"),
    pool("self", "add", 1, "charge"),
    condition("target", "add", "marked"),
    when(low, [pool("self", "remove", 1, "focus")]),
    t.changeTurns("self", "more"),
  ]);
  does(`${type}: leaning on the effect, dice`, type, [
    t.rollDice(1, 6),
    pool("target", "add", t.total, "threat"),
    pool("self", "add", t.total, "threat"),
  ]);
  does(`${type}: leaning on the effect, a test of dice`, type, [
    t.rollDice(1, 6),
    pool("target", "add", t.total, "threat"),
    when(compare(t.total, "atLeast", n(5)), [condition("target", "add", "dazed")]),
  ]);
  does(`${type}: leaning on the effect, a number`, type, [
    t.chooseNumber(1, 3),
    condition("self", "add", "shielded", t.chosen),
    pool("self", "add", t.chosen, "threat"),
  ]);
  does(`${type}: nothing`, type, []);
  add(`${type}: only a need`, type, { requirements: [hasFocus(1)] });
}

/* Cards that fire by themselves. */
for (const fires of TRIGGER_IDS) {
  const isCaused = CAUSED_TRIGGERS.includes(fires);
  for (const type of ["power", "reaction", "extra"]) {
    add(`${type} fires ${fires}: self`, type, { after: [pool("self", "add", 1, "charge")] }, { fires });
    add(
      `${type} fires ${fires}: needs`,
      type,
      { requirements: [hasFocus(1)], after: [pool("self", "remove", 1, "focus"), pool("self", "add", 1, "strike")] },
      { fires },
    );
    add(
      `${type} fires ${fires}: needs two`,
      type,
      { requirements: [hasFocus(1), need(dazed)], after: [pool("self", "add", 1, "strike")] },
      { fires },
    );
    add(
      `${type} fires ${fires}: needs one of two`,
      type,
      { requirements: [need(any(low, dazed))], after: [pool("self", "add", 1, "strike")] },
      { fires },
    );
    add(
      `${type} fires ${fires}: enemies`,
      type,
      { after: [eachUnit("enemies", null, pool("unit", "add", 1, "threat"))] },
      { fires },
    );
    if (!isCaused) continue;
    add(
      `${type} fires ${fires}: cause`,
      type,
      { after: [pool("cause", "add", 1, "threat"), condition("cause", "add", "marked")] },
      { fires },
    );
    add(`${type} fires ${fires}: target`, type, { after: [forEach(pool("target", "add", 1, "guard"))] }, { fires });
    add(`${type} fires ${fires}: wounds`, type, { after: [pool("cause", "add", t.eventWounds, "threat")] }, { fires });
    add(
      `${type} fires ${fires}: wounds asked`,
      type,
      { requirements: [need(compare(t.eventWounds, "atLeast", n(2)))], after: [pool("self", "add", 1, "charge")] },
      { fires },
    );
    add(
      `${type} fires ${fires}: wounds none`,
      type,
      { after: [when(compare(t.eventWounds, "equal", n(0)), [pool("self", "add", 1, "charge")])] },
      { fires },
    );
    add(`${type} fires ${fires}: steal`, type, { after: [transfer("cause", "self", 1, "strike")] }, { fires });
    add(
      `${type} fires ${fires}: cause asked`,
      type,
      { requirements: [need(t.has("cause", "marked"))], after: [pool("cause", "add", 1, "wounds")] },
      { fires },
    );
  }
}

/* Every condition, wherever one can be named. */
for (const { id } of CONDITIONS) {
  power(`each enemy with ${id}`, [eachUnit("enemies", id, pool("unit", "add", 1, "threat"))]);
  power(`count of allies with ${id}`, [pool("self", "add", units("allies", id), "strike")]);
  power(`strength of ${id}`, [pool("target", "add", strength("target", id), "threat")]);
  power(`asked: ${id}`, [when(t.has("target", id), [pool("target", "add", 1, "threat")])]);
}

/* Who set the card off, wherever it can be named. */
for (const fires of CAUSED_TRIGGERS) {
  const fired = (name, slots) => add(`fires ${fires}: ${name}`, "reaction", slots, { fires });
  fired("hands over", { after: [transfer("self", "cause", 1, "threat")] });
  fired("disarms", { after: [{ type: "disarmBoost", who: "cause" }] });
  fired("takes turns", { after: [t.changeTurns("cause", "lost")] });
  fired("by its focus", { after: [pool("self", "add", stat("cause", "focus"), "strike")] });
  fired("by its condition", { after: [pool("cause", "add", strength("cause", "burning"), "threat")] });
  fired("asks its type", { requirements: [need(isType("cause", ACTOR_TYPES[0]))], after: [stop] });
  fired("asks its side", { requirements: [need(not(onSide("cause")))], after: [pool("cause", "add", 1, "threat")] });
  for (const { id } of READOUTS)
    fired(`reads ${id}`, { after: [when(t.lookAt("cause", id), [pool("cause", "add", 1, "wounds")])] });
}
power("turns of each enemy", [eachUnit("enemies", null, t.changeTurns("unit", "lost"))]);

/* Every kind of target in every place of a sentence. */
for (const type of ["power", "strike", "achievement", "boost"]) {
  const marked = t.has("target", "marked");
  const gain = pool("self", "add", 1, "strike");
  const family = {
    loses: [pool("target", "remove", 1, "threat")],
    gains: [pool("target", "add", 1, "threat")],
    asked: [when(compare(stat("target", "threat"), "atLeast", n(2)), [gain])],
    "each loses": [forEach(pool("target", "remove", 1, "threat"))],
    "each asked": [forEach(when(marked, [gain]))],
    "each asked and named": [forEach(when(marked, [pool("target", "remove", 1, "threat")]))],
    "each then again": [forEach(pool("target", "add", 1, "threat"), transfer("target", "self", 1, "strike"))],
    "for every two": [pool("self", "add", divide(t.count, 2), "strike")],
    "exactly one": [when(compare(t.count, "equal", n(1)), [gain])],
    none: [when(compare(t.count, "equal", n(0)), [gain])],
    "as many as": [pool("self", "set", t.count, "strike")],
  };
  for (const [name, blocks] of Object.entries(family)) does(`${type} target ${name}`, type, blocks);
}
for (const group of GROUPS) {
  const gain = pool("self", "add", 1, "strike");
  power(`${group}: each hands over`, [eachUnit(group, null, transfer("unit", "self", 1, "strike"))]);
  power(`${group}: each is given`, [eachUnit(group, null, transfer("self", "unit", 1, "strike"))]);
  power(`${group}: each asked`, [eachUnit(group, null, when(t.has("unit", "marked"), [gain]))]);
  power(`${group}: each gains`, [eachUnit(group, null, gain)]);
  power(`${group}: for every two`, [pool("self", "add", divide(units(group), 2), "strike")]);
  power(`${group}: exactly one`, [when(compare(units(group), "equal", n(1)), [gain])]);
  power(`${group}: as many as`, [pool("self", "set", units(group), "strike")]);
}

/* What a number chosen for one block is called by the blocks after it. */
const CHOSEN_FOR = {
  removed: pool("target", "remove", t.chosen, "strike"),
  added: pool("target", "add", t.chosen, "strike"),
  healed: pool("target", "remove", t.chosen, "wounds"),
  dealt: pool("target", "add", t.chosen, "wounds"),
  stolen: transfer("target", "self", t.chosen, "strike"),
  given: transfer("self", "target", t.chosen, "strike"),
};
for (const [name, block] of Object.entries(CHOSEN_FOR)) {
  const targetSide = { stolen: "hostile", given: "friendly" }[name] ?? "any";
  const chosen = (how, least, later) =>
    power(`chosen ${name}, then ${how}`, [t.chooseNumber(least, 3), block, later], { targetSide });
  chosen("for each", 0, pool("self", "add", t.chosen, "threat"));
  chosen("as many", 0, pool("self", "set", t.chosen, "charge"));
  chosen("asked", 0, when(compare(t.chosen, "atLeast", n(2)), [pool("self", "add", 1, "charge")]));
  chosen("for each of at least one", 1, pool("self", "add", t.chosen, "threat"));
}
power("chosen moved, then for each", [
  t.chooseNumber(1, 3),
  eachUnit("allies", null, transfer("target", "unit", t.chosen, "threat"), pool("self", "add", t.chosen, "threat")),
]);
power("chosen moved, then as many", [
  t.chooseNumber(1, 3),
  eachUnit("allies", null, transfer("target", "unit", t.chosen, "threat"), pool("self", "set", t.chosen, "charge")),
]);

/* Amounts that are a value where a number is usual. */
power("dice set", [t.rollDice(1, 6), pool("self", "set", t.total, "strike")]);
power("dice exactly", [t.rollDice(1, 6), when(compare(t.total, "equal", n(6)), [pool("self", "add", 1, "charge")])]);
power("threat set to a value", [pool("self", "set", stat("target", "threat"), "threat")]);
power("progress set to a value", [pool("target", "set", stat("self", "focus"), "progress")]);
power("condition for turns by value", [lasting("target", "marked", "turns", stat("self", "focus"))]);
power("two conditions removed", [condition("target", "remove", "burning"), condition("target", "remove", "bleeding")]);
add("two conditions removed after a strike", "strike", {
  after: [condition("target", "remove", "burning"), condition("target", "remove", "bleeding")],
});
for (const change of ["extra", "more", "lost"])
  for (const who of ["self", "target"])
    power(`turns ${change} by value ${who}`, [t.changeTurns(who, change, stat("self", "focus"))]);
for (const what of ROLL_CHANGES.map(({ id }) => id))
  add(`roll ${what} by value`, "strike", { before: [t.changeRoll(what, stat("self", "focus"))] });
add("no face", "strike", { after: [when(compare(t.faces(6), "equal", n(0)), [pool("self", "add", 1, "charge")])] });
for (const { id } of STATS) {
  power(`none of ${id}`, [when(compare(stat("target", id), "equal", n(0)), [pool("self", "add", 1, "charge")])]);
  power(`own ${id} asked`, [], {
    script: script({ requirements: [need(compare(stat("self", id), "equal", n(0)))], after: [stop] }),
  });
  power(`as many as ${id}`, [pool("self", "set", stat("target", id), "strike")]);
  power(`for every two ${id}`, [pool("self", "add", divide(stat("target", id), 2), "strike")]);
}
for (const fires of CAUSED_TRIGGERS) {
  const wounds = pool("self", "set", t.eventWounds, "strike");
  add(`fires ${fires}: as many as the wounds`, "reaction", { after: [wounds] }, { fires });
  add(
    `fires ${fires}: side asked`,
    "reaction",
    { requirements: [need(not(onSide("target")))], after: [forEach(pool("target", "add", 1, "threat"))] },
    { fires },
  );
}

/* A number that cannot be more than its giver has: then what was chosen is what was lost. */
const HELD = {
  removed: [stat("target", "strike"), pool("target", "remove", t.chosen, "strike")],
  healed: [stat("target", "wounds"), pool("target", "remove", t.chosen, "wounds")],
  stolen: [stat("target", "strike"), transfer("target", "self", t.chosen, "strike")],
  given: [stat("self", "strike"), transfer("self", "target", t.chosen, "strike")],
};
for (const [name, [held, block]] of Object.entries(HELD)) {
  const targetSide = { stolen: "hostile", given: "friendly" }[name] ?? "any";
  const most = t.pick("smaller", held, n(3));
  const chosen = (how, later) =>
    power(`held and ${name}, then ${how}`, [t.chooseNumber(0, most), block, later], { targetSide });
  chosen("for each", pool("self", "add", t.chosen, "threat"));
  chosen("as many", pool("self", "set", t.chosen, "charge"));
  chosen("asked", when(compare(t.chosen, "atLeast", n(2)), [pool("self", "add", 1, "charge")]));
  power(`all held and ${name}`, [t.chooseNumber(0, held), block, pool("self", "add", t.chosen, "threat")]);
}
for (const later of [pool("self", "add", t.chosen, "strike"), pool("self", "set", t.chosen, "charge")])
  power(`held and moved, then ${later.change}`, [
    eachUnit(
      "allies",
      null,
      t.chooseNumber(0, t.pick("smaller", stat("target", "threat"), n(2))),
      transfer("target", "unit", t.chosen, "threat"),
      later,
    ),
  ]);

/* What the cards above leave unsaid. */
const larger = t.pick("larger", stat("self", "focus"), stat("target", "focus"));
for (const change of ["extra", "more"])
  for (const who of ["self", "target"])
    power(`turns ${change} by the larger ${who}`, [t.changeTurns(who, change, larger)]);
for (const what of ROLL_CHANGES.map(({ id }) => id))
  add(`roll ${what} by the larger`, "strike", { before: [t.changeRoll(what, larger)] });
add("two conditions removed on a hit", "strike", {
  after: [when(hit, [condition("target", "remove", "burning"), condition("target", "remove", "bleeding")])],
});
power("each gains, then is asked", [
  forEach(pool("target", "add", 1, "threat"), when(t.has("target", "marked"), [pool("self", "add", 1, "strike")])),
]);
power("each friendly loses", [forEach(pool("target", "remove", 1, "threat"))], { targetSide: "friendly" });
for (const type of ["achievement", "boost"]) {
  does(`${type}: for each target`, type, [forEach(pool("self", "add", 1, "strike"))]);
  does(`${type}: each asked, then gains`, type, [
    forEach(when(t.has("target", "marked"), [pool("target", "add", 1, "threat")])),
  ]);
  does(`${type}: two or more`, type, [when(compare(t.count, "atLeast", n(2)), [pool("self", "add", 1, "strike")])]);
  does(`${type}: gains first`, type, [pool("target", "add", 1, "threat")]);
}
