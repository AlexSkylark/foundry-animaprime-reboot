import { describe, expect, it } from "vitest";
import { addLine, amountOf, changeCosting, costView, removeLine } from "../../src/apps/card-cost.mjs";
import { ACTION_TYPES } from "../../src/config/constants.mjs";
import * as PRICES from "../../src/scripting/cost/prices.mjs";
import { recommendCost } from "../../src/scripting/cost/recommend.mjs";
import { CATALOGUE, EXAMPLES } from "../scripting/cost/cards.mjs";
import { languages, sayIn } from "./language.mjs";

const EMPTY = { added: [], corrected: [], ticked: [], moment: "often", targets: null };
const CARDS = Object.values({ ...EXAMPLES, ...CATALOGUE }).map(([, card]) => card);

const viewOf = ({ type, system, script, costing }, more = {}, owner = null, say = sayIn("en")) =>
  costView(
    { type, system: { ...system, script, costing } },
    owner,
    { canEdit: true, canKeep: true, open: new Set(), wrong: new Map(), ...more },
    say,
  );
const chosen = (options) => options.filter(({ isChosen }) => isChosen).map(({ value }) => value);

describe("what the GM says about a card", () => {
  it("reads numbers as people write them", () => {
    expect(["1.5", "1,5", "−2", " 3 ", ""].map(amountOf)).toEqual([1.5, 1.5, -2, 3, null]);
    for (const typed of ["x", "1.2.3", "1e9", "--1", "9999999"]) expect(amountOf(typed)).toBeUndefined();
  });

  it("starts from nothing, and from what is only half there", () => {
    expect(changeCosting(undefined, "moment", "rarely")).toEqual({ ...EMPTY, moment: "rarely" });
    expect(changeCosting({ ticked: ["a"] }, "targets", "3")).toEqual({ ...EMPTY, ticked: ["a"], targets: 3 });
  });

  it("corrects a line, and forgets a correction that says nothing", () => {
    const one = changeCosting(EMPTY, "corrected|target.threat|amount", "4");
    expect(one.corrected).toEqual([{ line: "target.threat", amount: 4, as: null, often: null }]);
    const two = changeCosting(one, "corrected|target.threat|often", "seldom");
    expect(two.corrected).toEqual([{ line: "target.threat", amount: 4, as: null, often: "seldom" }]);
    const back = ["amount", "often"].reduce((it, key) => changeCosting(it, `corrected|target.threat|${key}`, ""), two);
    expect(back).toEqual(EMPTY);
    expect(removeLine(two, "corrected|target.threat")).toEqual(EMPTY);
  });

  it("ticks once, and unticks", () => {
    const on = changeCosting(changeCosting(EMPTY, "ticked|notSelf", true), "ticked|notSelf", true);
    expect(on.ticked).toEqual(["notSelf"]);
    expect(changeCosting(on, "ticked|notSelf", false)).toEqual(EMPTY);
  });

  it("adds lines by hand, changes the right one and removes it", () => {
    const two = addLine(addLine(undefined));
    const changed = ["effect:strike", "amount:2", "note:From the text", "everyTarget:"].reduce((it, pair) => {
      const [key, value] = pair.split(":");
      return changeCosting(it, `added|1|${key}`, key === "everyTarget" ? true : value);
    }, two);
    expect(changed.added[0]).toEqual(two.added[0]);
    expect(changed.added[1]).toMatchObject({ effect: "strike", amount: 2, note: "From the text", everyTarget: true });
    expect(removeLine(changed, "added|0").added).toEqual([changed.added[1]]);
  });

  it("does not take a number that makes no sense", () => {
    expect(changeCosting(EMPTY, "corrected|x|amount", "two")).toBeNull();
    for (const targets of ["0", "1.5", "-1"]) expect(changeCosting(EMPTY, "targets", targets)).toBeNull();
  });
});

describe("what is shown", () => {
  it("is what the calculation says, for every card of the document", () => {
    for (const card of CARDS) {
      const { cost, lines } = recommendCost(card);
      const { summary, total, cost: tab } = viewOf(card);
      expect([summary.cost, total.cost, tab.cost]).toEqual([String(cost), String(cost), String(cost)]);
      // The box beside the script offers the number as the tab does.
      expect(total.use).toBe(tab.use);
      expect(tab.lines.map(({ id }) => id)).toEqual(lines.map(({ id }) => id));
    }
  });

  it("marks what is only a guess, and counts it beside the cost", () => {
    const guessed = CARDS.find((card) => recommendCost(card).lines.some((line) => line.isTypical && line.isCounted));
    const { summary, cost } = viewOf(guessed);
    const guesses = cost.lines.filter(({ isGuess }) => isGuess).length;
    expect(guesses).toBeGreaterThan(0);
    expect(summary.warnings).toEqual([sayIn("en")("ANIMAPRIME.Item.Cost.Guesses", { count: guesses })]);
  });

  it("says when there is no script to read", () => {
    const say = sayIn("en");
    const { summary } = viewOf({ type: "strike", system: { roll: "3d", sdl: 3, targets: 1 } });
    expect(summary.warnings).toEqual([say("ANIMAPRIME.Item.Cost.NoScript")]);
  });

  it("shows the cost before and after the discount of a category", () => {
    const category = Object.keys(PRICES.CATEGORIES).at(-1);
    const card = CARDS.find((it) => recommendCost(it, { category }).discount > 0);
    const { cost, recommended } = recommendCost(card, { category });
    expect(viewOf(card).summary.before).toBe("");
    const { summary } = viewOf(card, {}, { category });
    expect(summary.cost).toBe(String(cost));
    expect(summary.before).toContain(String(recommended));
  });

  it("offers a tick only on the types it is for", () => {
    const ticks = (type) => viewOf({ type, system: {} }).cost.ticks.map(({ name }) => name.split("|")[1]);
    const limited = Object.entries({ ...PRICES.LIMITATIONS, ...PRICES.ENHANCEMENTS }).filter(
      ([, it]) => it.actionTypes,
    );
    expect(limited.length).toBeGreaterThan(0);
    for (const [id, { actionTypes }] of limited)
      for (const type of ACTION_TYPES) expect(ticks(type).includes(id)).toBe(actionTypes.includes(type));
  });

  it("opens a line for correction, with what was corrected and what makes no sense", () => {
    const card = CARDS.find((it) => it.costing?.corrected?.some(({ amount }) => amount));
    const [{ line, amount }] = card.costing.corrected;
    const name = `corrected|${line}|amount`;
    const open = new Set([line]);
    const shown = viewOf(card, { open }).cost.lines.find(({ id }) => id === line);
    expect(shown.amount).toMatchObject({ name, value: String(amount), problem: "" });
    const wrong = viewOf(card, { open, wrong: new Map([[name, "x"]]) }).cost.lines.find(({ id }) => id === line);
    expect(wrong.amount.value).toBe("x");
    expect(wrong.amount.problem).toBeTruthy();
    // Who may only read gets nothing to write in.
    const read = viewOf(card, { open, canEdit: false }).cost;
    expect(read.lines.some(({ isOpen, canCorrect }) => isOpen || canCorrect)).toBe(false);
    expect(read.use).toBe("");
  });

  it("can remove a correction for which there is no line any more", () => {
    const costing = changeCosting(EMPTY, "corrected|target.threat|amount", "3");
    const { advice } = viewOf({ type: "power", system: {}, costing }).cost;
    const { remove } = advice.find((it) => it.remove);
    expect(removeLine(costing, remove)).toEqual(EMPTY);
  });

  it("shows an addition as it is stored", () => {
    const costing = changeCosting(addLine(EMPTY), "added|0|effect", "threat");
    const [added] = viewOf({ type: "power", system: {}, costing }).cost.added;
    expect([added.effect, added.who, added.as, added.often].map(chosen)).toEqual([
      ["threat"],
      ["target"],
      ["gain"],
      [""],
    ]);
  });

  it("offers to use the cost only while the card costs something else", () => {
    const card = { type: "power", system: { cost: 0 } };
    expect(viewOf(card).cost.use).toBe("");
    expect(viewOf({ ...card, system: { cost: 5 } }).cost.use).toBeTruthy();
  });
});

it.each(Object.keys(languages))("has every word in %s", (language) => {
  const say = sayIn(language);
  for (const card of CARDS) {
    const lines = new Set(recommendCost(card).lines.map(({ id }) => id));
    const costing = addLine(changeCosting(card.costing, "corrected|nothing|amount", "1"));
    viewOf(
      { ...card, costing },
      { open: lines, canKeep: false },
      { category: Object.keys(PRICES.CATEGORIES).at(-1) },
      say,
    );
  }
  for (const type of ACTION_TYPES) viewOf({ type, system: {} }, {}, null, say);
  for (const { effect } of viewOf({ type: "power", system: {}, costing: addLine() }, {}, null, say).cost.added)
    for (const { label } of effect) expect(label).toBeTruthy();
});
