import fs from "node:fs";
import { describe, expect, it } from "vitest";
import { ACTION_TYPES, SYSTEM_ID, UNIT_TYPES } from "../../src/config/constants.mjs";
import {
  migrateAchievement,
  migrateAction,
  migrateBoost,
  migrateManeuver,
  migrateStrike,
} from "../../src/data/migrations.mjs";
import { parseRollNotation } from "../../src/rules/dice.mjs";
import { emptyScript } from "../../src/scripting/registry.mjs";
import { validateScript } from "../../src/scripting/validate.mjs";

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
  maneuver: ["basicManeuver", "roll", "gain"],
  strike: ["roll", "sdl", "targets", "range", "damage"],
  achievement: ["effect", "roll", "sdl"],
  power: ["effect", "key"],
  boost: ["effect", "actionTypes"],
  reaction: ["effect", "trigger"],
  extra: ["effect"],
};
const NUMBERS = ["cost", "sdl", "targets"];

it("lets only a GM say which card is the basic maneuver, which can bring back the knocked out or fire alone, write scripts and speak about the cost", () => {
  const manifest = JSON.parse(fs.readFileSync(new URL("../../system.json", import.meta.url), "utf8"));
  for (const type of ACTION_TYPES) {
    // Without a roll and without a card of its own to go with.
    const canFire = ["power", "reaction", "extra"].includes(type);
    const marks = [...(type === "maneuver" ? ["basicManeuver"] : []), ...(canFire ? ["fires"] : []), "raisesFallen"];
    const scripts = ["script", "costing", "scriptValidations", "scriptBeforeResolve", "scriptAfterResolve"];
    expect(manifest.documentTypes.Item[type].gmOnlyFields, type).toEqual([...marks, ...scripts]);
  }
});

/** The server guards it on the actor. On the copy of an unlinked token it does not (gate of WP-032, E2). */
it("lets only a GM open the padlock of a unit's sheet, say what an adversity is and give turns", () => {
  const manifest = JSON.parse(fs.readFileSync(new URL("../../system.json", import.meta.url), "utf8"));
  for (const type of UNIT_TYPES) {
    const fields = type === "adversity" ? ["enableEdit", "category", "turns"] : ["enableEdit", "turns"];
    expect(manifest.documentTypes.Actor[type].gmOnlyFields, type).toEqual(fields);
  }
});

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
    const fields = [...COMMON_FIELDS, ...FIELDS[card.type], ...("script" in system ? ["script"] : [])];
    expect(Object.keys(system).sort()).toEqual(fields.sort());
    for (const key of NUMBERS) if (key in system) expect(system[key]).toBeTypeOf("number");
    if ("range" in system) expect(["short", "long"]).toContain(system.range);
    const migrate = migrations[card.type] ?? migrateAction;
    expect(migrate(structuredClone(system))).toEqual(system);
  });

  it("has a script that runs and is written whole, or none, and no text of an old one", () => {
    const { script, scriptValidations, scriptBeforeResolve, scriptAfterResolve } = card.system;
    expect(scriptValidations + scriptBeforeResolve + scriptAfterResolve).toBe("");
    if (!script) return;
    expect(Object.keys(script)).toEqual(Object.keys(emptyScript()));
    expect(validateScript(script, { actionType: card.type })).toEqual([]);
  });

  it("has a roll the rules can read, if it rolls", () => {
    if ("roll" in card.system) expect(parseRollNotation(card.system.roll).dice).toBeGreaterThan(0);
  });

  it("is marked if it is the basic maneuver, the one card with styles", () => {
    expect(card.system.basicManeuver === true).toBe(["Basic Maneuver", "Offensive Maneuvers"].includes(card.name));
  });

  it("costs nothing if it takes the turn (Q39)", () => {
    if (["maneuver", "strike", "achievement", "power"].includes(card.type)) expect(card.system.cost).toBe(0);
  });

  it("carries nothing from the world it was made in", () => {
    // None contains a document yet: an effect would need these checks too.
    expect(card.effects).toEqual([]);
    expect(card.flags).toEqual({});
    expect(card.ownership).toEqual({ default: 0 });
    expect(card._stats.systemId).toBe(SYSTEM_ID);
    expect(card._stats.exportSource).toBeNull();
    expect(card._stats.compendiumSource).toBeNull();
    expect(card._stats.duplicateSource).toBeNull();
    expect(card._stats.lastModifiedBy).toBeNull();
  });
});

it("Attack Support promises what an edge die does", () => {
  const { system } = cards.find(({ path }) => path.endsWith("/attack-support.json")).card;
  expect(system).toMatchObject({ cost: 1, effect: expect.stringMatching(/1 EDGE die.*next roll/) });
});

it("the basic strike of vehicles is a trade, not an upgrade (Q39)", () => {
  const { system } = cards.find(({ path }) => path.endsWith("/ramming.json")).card;
  expect(system).toMatchObject({
    roll: "2d",
    sdl: 3,
    additionalEffect: expect.stringContaining("Add 1 threat to self"),
  });
});

describe("the pictures of the basic actions", () => {
  it.each(cards.map(({ path, card }) => [path, card.img]))("%s has one of its own", (_path, img) => {
    const [, file] = img.split(`systems/${SYSTEM_ID}/`);
    expect(fs.existsSync(new URL(`../../${file}`, import.meta.url))).toBe(true);
  });

  it("are all different", () => {
    expect(new Set(cards.map(({ card }) => card.img)).size).toBe(cards.length);
  });
});
