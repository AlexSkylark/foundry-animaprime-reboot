import { describe, expect, it } from "vitest";
import { ACTION_TYPES, UNIT_TYPES } from "../../src/config/constants.mjs";
import { CATEGORIES, MOMENTS } from "../../src/scripting/cost/prices.mjs";
import { recommendCost } from "../../src/scripting/cost/recommend.mjs";
import { schemaOf } from "../apps/item-models.mjs";
import { languages, sayIn } from "../apps/language.mjs";

// What the models declare, with stand-ins for Foundry's fields. How Foundry repairs a stored value cannot be tested here.

const OPEN = { added: [], corrected: [], ticked: [], moment: "often", targets: null };

describe.each(ACTION_TYPES)("what the GM says about the cost of a card (%s)", (type) => {
  const system = schemaOf(type).first;
  const costing = schemaOf(type).getField("costing");

  it("is empty until the GM says something, and then changes nothing", () => {
    expect(system.costing).toEqual(OPEN);
    expect(Object.hasOwn(MOMENTS, OPEN.moment)).toBe(true);
    expect(recommendCost({ type, system, costing: system.costing })).toEqual(recommendCost({ type, system }));
  });

  it("has a place for every part of an addition and a correction", () => {
    const { added, corrected } = costing.fields;
    expect(added.element.first).toEqual({
      ...{ effect: "", amount: null, who: "target", as: "gain", everyTarget: false, often: null, note: "" },
    });
    expect(corrected.element.first).toEqual({ line: "", amount: null, as: null, often: null });
  });

  it("refuses no word and changes none, so that an unknown one never makes a card invalid", () => {
    const { added, corrected, ticked, moment } = costing.fields;
    const all = [added, corrected].flatMap(({ element }) => Object.entries(element.fields));
    const words = all.filter(([key]) => !["amount", "everyTarget"].includes(key)).map(([, field]) => field);
    for (const field of [...words, ticked.element, moment]) {
      expect(field.trim).toBe(false);
      expect(field).not.toHaveProperty("choices");
    }
  });
});

describe("the category of an adversity", () => {
  it("is one that the recommended cost knows, and common to begin with", () => {
    const { choices, initial } = schemaOf("adversity").getField("category");
    expect(Object.keys(choices)).toEqual(Object.keys(CATEGORIES));
    expect(initial).toBe("common");
    for (const language of Object.keys(languages))
      for (const label of Object.values(choices)) expect(sayIn(language)(label)).toBeTruthy();
  });

  it("is on no other actor", () => {
    const others = [...UNIT_TYPES.filter((type) => type !== "adversity"), "goal"];
    for (const type of others) expect(schemaOf(type).getField("category"), type).toBeUndefined();
  });

  it("makes the cards of a boss cheaper", () => {
    const { choices } = schemaOf("adversity").getField("category");
    const costing = { ...OPEN, added: [{ effect: "threat", amount: 8, who: "target", as: "gain" }] };
    const costs = Object.keys(choices).map((category) => recommendCost({ type: "strike", costing }, { category }).cost);
    expect(costs[0]).toBeGreaterThan(3);
    expect(costs).toEqual([0, 1, 2, 3].map((less) => costs[0] - less));
  });
});
