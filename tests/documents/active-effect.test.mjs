import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";

// A player may give their own actor any effect. What Foundry makes of its path is seen with its own classes in Node
// (Result of WP-027b): `_source.system.category` changes the stored value in memory, on the GM's page too.

const applied = [];
vi.stubGlobal("foundry", {
  documents: {
    ActiveEffect: class {
      static applyChange(target, change, options) {
        applied.push([target, change, options]);
        return { [change.key]: change.value };
      }
    },
  },
});
const { AnimaPrimeActiveEffect, mayChange } = await import("../../src/documents/active-effect.mjs");
const { documentTypes } = JSON.parse(readFileSync(new URL("../../system.json", import.meta.url), "utf8"));

const FIELDS = [
  "name",
  "img",
  "type",
  "_id",
  "ownership",
  "items",
  "effects",
  "delta",
  "actorId",
  "actorLink",
  "light",
];
/** Like Foundry, it finds a field by the first name for these paths. */
const makeTarget = (documentName, type, own) => ({
  ...{ documentName, type },
  getFieldForProperty: (key) => (FIELDS.includes(key.split(".")[0]) ? {} : undefined),
  system: { schema: { fields: Object.fromEntries([...own, "defense", "health"].map((name) => [name, {}])) } },
});
const guarded = Object.entries(documentTypes).flatMap(([documentName, types]) =>
  Object.entries(types).flatMap(([type, { gmOnlyFields = [] }]) =>
    gmOnlyFields.map((field) => [documentName, type, field, gmOnlyFields]),
  ),
);
const hero = makeTarget("Actor", "adversity", ["category", "enableEdit"]);

beforeEach(() => {
  applied.length = 0;
  vi.stubGlobal("game", { system: { documentTypes } });
});

describe("an effect", () => {
  it.each(guarded)("cannot change what only a GM may: %s %s %s", (documentName, type, field, own) => {
    const target = makeTarget(documentName, type, own);
    for (const key of [`system.${field}`, `_source.system.${field}`, `system._source.${field}`, `system.${field}.x`])
      expect(mayChange(target, key), key).toBe(false);
  });

  it.each([
    ...["_source.items", "system.parent._source.system.category", "system", "system.isDefeated", "flags", "statuses.x"],
    ...["flags.animaprime-reboot.isNew", "parent.flags.animaprime-reboot.approved", "ownership.default", "type"],
    ...["items.contents.0.system.script", "token._source.delta", "actorLink", "_id", "constructor.x"],
  ])("does not follow %s", (key) => expect(mayChange(hero, key)).toBe(false));

  it.each(["system.defense", "system.health.max", "name", "img", "light.dim", "flags.other.x"])("changes %s", (key) =>
    expect(mayChange(hero, key)).toBe(true),
  );

  it("does so by Foundry's means, or not at all", () => {
    const options = { replacementData: {} };
    const change = { key: "system.defense", value: 2 };
    expect(AnimaPrimeActiveEffect.applyChange(hero, change, options)).toEqual({ "system.defense": 2 });
    expect(applied).toEqual([[hero, change, options]]);
    expect(AnimaPrimeActiveEffect.applyChange(hero, { key: "system.category", value: "boss" }, options)).toEqual({});
    expect(applied).toHaveLength(1);
  });

  it("of a token knows no system", () => {
    const token = { documentName: "Token", type: "base", getFieldForProperty: () => ({}) };
    expect([mayChange(token, "system.x"), mayChange(token, "light.dim")]).toEqual([false, true]);
  });
});
