import { describe, expect, it, vi } from "vitest";

// Foundry is not here. Its fields only keep what they are given, so that the limits in the schemas can be asked.
const fields = await vi.hoisted(async () => {
  class Field {
    constructor(options = {}) {
      this.options = options;
    }
  }
  class Holder extends Field {
    constructor(element, options) {
      super(options);
      this.element = element;
    }
  }
  const made = Object.fromEntries(
    ["Boolean", "DocumentUUID", "FilePath", "Number", "String"].map((name) => [`${name}Field`, class extends Field {}]),
  );
  Object.assign(made, { ForeignDocumentField: Holder, SchemaField: class extends Holder {} });
  Object.assign(made, { ArrayField: class extends Holder {}, TypedObjectField: class extends Holder {} });
  globalThis.foundry = { abstract: { TypeDataModel: class {} }, data: { fields: made }, documents: {} };
  return made;
});
const { chatModels } = await import("../../src/data/chat-models.mjs");
const { itemModels } = await import("../../src/data/item-models.mjs");

/** Every field of a schema, with its path. */
function* walk(schema, path) {
  for (const [name, field] of Object.entries(schema)) {
    const here = `${path}.${name}`;
    yield [here, field];
    if (field instanceof fields.SchemaField) yield* walk(field.element, here);
    else if (field instanceof fields.ArrayField || field instanceof fields.TypedObjectField) {
      yield* walk({ element: field.element }, here);
    }
  }
}
const all = Object.entries(chatModels).flatMap(([type, model]) => [...walk(model.defineSchema(), type)]);
const at = (path) => all.find(([one]) => one === path)[1].options;

describe("a card refuses what no roll can give", () => {
  const listed = all.filter(([, field]) => field instanceof fields.ArrayField);
  const numbers = all.filter(([, { options }]) => options.integer && !options.choices && !options.max);

  it.each(listed)("too long a list: %s", (_, { options }) => {
    expect(options.validate(Array(101 * 2))).toBe(false);
    expect(options.validate([])).toBe(true);
    // Foundry would cut the list short instead of refusing it.
    expect(options.max).toBeUndefined();
  });

  it.each(numbers)("too large a number: %s", (_, { options }) => {
    expect(options.validate(1e9)).toBe(false);
    expect(options.validate(0)).toBe(true);
  });

  it("longer notes than a card holds, together", () => {
    const { validate } = at("strike.notes");
    const notes = (...lengths) => lengths.map((length) => ({ text: "a".repeat(length), target: null }));
    expect(validate(notes(500, 500))).toBe(true);
    expect(validate(notes(500, 501))).toBe(false);
  });

  it("more dice than a pool lists, together or not rolled", () => {
    const { validate } = at("strike.targets.element.pool");
    expect(validate({ ability: 300, strike: 300 })).toBe(true);
    expect(validate({ ability: 300, strike: 301 })).toBe(false);
    for (const name of ["resisted", "guarded"]) {
      expect(at(`strike.targets.element.${name}`).validate(200)).toBe(true);
      expect(at(`strike.targets.element.${name}`).validate(201)).toBe(false);
    }
    expect(at("strike.targets.element.faces").validate(Array(200))).toBe(true);
    expect(at("strike.targets.element.faces").validate(Array(201))).toBe(false);
  });

  it("another reason for taking nothing than those there are, and leaves it out when there is none", () => {
    for (const path of ["maneuver", "maneuver.target", "strike.targets.element", "achievement.target"]) {
      const { required, choices, initial } = at(`${path}.skipped`);
      expect([required, choices, initial]).toEqual([false, ["gone", "completed", "fallen"], undefined]);
    }
  });

  it("finds the fields it talks about", () => {
    expect(listed.length).toBeGreaterThan(6);
    expect(numbers.length).toBeGreaterThan(15);
  });
});

it("a card has scripts when any of its slots has a block", () => {
  const { get } =
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(itemModels.power.prototype), "hasScripts") ?? {};
  const has = (slots) => get.call({ script: { version: 1, requirements: [], before: [], after: [], ...slots } });
  expect(["requirements", "before", "after"].map((slot) => has({ [slot]: [{}] }))).toEqual([true, true, true]);
  expect(has({})).toBe(false);
});
