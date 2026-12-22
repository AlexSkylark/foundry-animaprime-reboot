import fs from "node:fs";
import { describe, expect, it } from "vitest";
import { ACTION_TYPES, SYSTEM_ID } from "../../src/config/constants.mjs";
import {
  migrateAchievement,
  migrateAction,
  migrateBoost,
  migrateManeuver,
  migrateStrike,
} from "../../src/data/migrations.mjs";
import { parseRollNotation } from "../../src/rules/dice.mjs";

const root = new URL("../../packs-src/", import.meta.url);
const cards = fs.readdirSync(root).flatMap((pack) =>
  fs.readdirSync(new URL(`${pack}/`, root)).map((file) => ({
    path: `${pack}/${file}`,
    card: JSON.parse(fs.readFileSync(new URL(`${pack}/${file}`, root), "utf8")),
  })),
);

const migrations = {
  maneuver: migrateManeuver,
  strike: migrateStrike,
  achievement: migrateAchievement,
  boost: migrateBoost,
};

/** The fields src/data/item-models.mjs declares, written out because the models cannot be loaded without Foundry. */
const COMMON_FIELDS = [
  "description",
  "additionalEffect",
  "cost",
  "basic",
  "scriptValidations",
  "scriptBeforeResolve",
  "scriptAfterResolve",
];
const FIELDS = {
  maneuver: ["roll", "gain"],
  strike: ["roll", "sdl", "targets", "range", "damage"],
  achievement: ["effect", "roll", "sdl"],
  power: ["effect", "key"],
  boost: ["effect", "actionTypes"],
  reaction: ["effect", "trigger"],
  extra: ["effect"],
};
const NUMBERS = ["cost", "sdl", "targets", "range"];

it("finds the shipped cards", () => {
  expect(cards).toHaveLength(13);
});

describe.each(cards)("$path", ({ card }) => {
  it("is a basic action with an id and a matching key", () => {
    expect(ACTION_TYPES).toContain(card.type);
    expect(card.system.basic).toBe(true);
    expect(card._key).toBe(`!items!${card._id}`);
  });

  it("is stored in the new shape", () => {
    const { system } = card;
    expect(Object.keys(system).sort()).toEqual([...COMMON_FIELDS, ...FIELDS[card.type]].sort());
    for (const key of NUMBERS) if (key in system) expect(system[key]).toBeTypeOf("number");
    const migrate = migrations[card.type] ?? migrateAction;
    expect(migrate(structuredClone(system))).toEqual(system);
  });

  it("has a roll the rules can read, if it rolls", () => {
    if ("roll" in card.system) expect(parseRollNotation(card.system.roll).dice).toBeGreaterThan(0);
  });

  it("carries nothing from the world it was made in", () => {
    expect(card.flags).toEqual({});
    expect(card.ownership).toEqual({ default: 0 });
    expect(card._stats.systemId).toBe(SYSTEM_ID);
    expect(card._stats.exportSource).toBeNull();
    expect(card._stats.compendiumSource).toBeNull();
    expect(card._stats.lastModifiedBy).toBeNull();
  });
});
