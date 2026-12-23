import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { asksAtOnce } from "../../src/apps/first-question.mjs";
import { runScript } from "../../src/scripting/interpret.mjs";
import { otherCard, strikeCard, unit } from "../net/action-helpers.mjs";
import * as t from "../scripting/helpers.mjs";

// The page goes past its own dialog only when the interpreter, which runs on the GM's client, is sure to ask.

const { n, pick, script, stat } = t;
const POOLS = { strikeDice: 1, threatDice: 2, actionDice: 0 };
const owner = (more) => unit("hero", { pools: { ...POOLS, chargeDice: 9 }, ...more });
const number = (least, most) => ({ type: "chooseNumber", text: "", least, most });
const options = (least, most, count) => ({
  ...{ type: "choose", text: "", least, most },
  branches: Array.from({ length: count }, (_, i) => ({ name: `Option ${i}`, blocks: [] })),
});
const asks = (slots, { card = otherCard("power", { cost: 0 }), by = owner() } = {}) =>
  asksAtOnce({ card, owner: by }, script(slots));

/** What the interpreter does with the first slot that holds something. */
function askedFor(slots) {
  const slot = slots.before?.length ? "before" : "after";
  const context = { actionType: "power", ...t.context({ self: t.unit("self", POOLS), targets: [] }) };
  return runScript(script(slots), slot, context).status === "needsChoice";
}

describe("a card asks at once", () => {
  it("only when the interpreter does, whatever the numbers are", () => {
    const bounds = [0, 1, 2, 3]
      .map(n)
      .concat([
        ...["strike", "threat", "focus"].map((id) => stat("self", id)),
        ...["smaller", "larger"].map((operator) => pick(operator, n(2), stat("self", "strike"))),
      ]);
    const blocks = bounds.flatMap((least) => bounds.map((most) => number(least, most)));
    for (const least of [0, 1, 2, 3])
      for (const most of [0, 1, 2, 3]) for (const count of [1, 2, 3]) blocks.push(options(least, most, count));
    const found = blocks.map((block) => asks({ after: [block] }));
    expect(found).toEqual(blocks.map((block) => askedFor({ after: [block] })));
    expect(new Set(found)).toEqual(new Set([true, false]));
  });

  it("not when something comes before the question or its numbers are not known here", () => {
    const question = options(1, 1, 2);
    expect(asks({ before: [question], after: [t.pool("self", "add", 1, "strike")] })).toBe(true);
    const no = [
      { before: [t.pool("self", "add", 1, "strike")], after: [question] },
      { after: [{ type: "stop" }, question] },
      { after: [t.when(t.always, [question])] },
      { after: [number(n(0), stat("self", "charge"))] },
      { after: [number(n(0), stat("target", "strike"))] },
      { after: [number(n(0), t.math(n(1), "add", n(1)))] },
      {},
    ];
    for (const slots of no) expect(asks(slots), JSON.stringify(slots)).toBe(false);
  });

  it("not when there are dice to choose, a boost is only armed, or it costs more than it says", () => {
    const slots = { after: [options(1, 1, 2)] };
    expect(["power", "extra", "reaction", "boost"].map((type) => asks(slots, { card: otherCard(type) }))).toEqual([
      ...[true, true, true, false],
    ]);
    expect(asks(slots, { card: strikeCard() })).toBe(false);
    const hexed = owner({ conditions: { hexed: true } });
    expect(asks(slots, { card: otherCard("power", { cost: 1 }), by: hexed })).toBe(false);
    expect(asks(slots, { card: otherCard("power", { cost: 0 }), by: hexed })).toBe(true);
  });

  it("as the Defensive Maneuvers of vehicles do, as long as there are strike dice to give away", () => {
    const path = "../../packs-src/basic-vehicle-actions/defensive-maneuvers.json";
    const { system } = JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
    const by = (strikeDice) => unit("car", { type: "vehicle", pools: { strikeDice, threatDice: 0, chargeDice: 0 } });
    const card = otherCard("power", { cost: system.cost });
    expect([3, 1, 0].map((dice) => asksAtOnce({ card, owner: by(dice) }, system.script))).toEqual([true, true, false]);
  });
});
