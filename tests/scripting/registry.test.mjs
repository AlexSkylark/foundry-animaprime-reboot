import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ACTION_TYPES } from "../../src/config/constants.mjs";
import {
  LIMITS,
  PHRASES,
  ROLL_NUMBERS,
  ROLL_RESULTS,
  SLOTS,
  STATS,
  completeBlocks,
  defaultOf,
} from "../../src/scripting/registry.mjs";
import { BLOCKS, TESTS, VALUES, createNode, emptyScript, isOffered } from "../../src/scripting/registry.mjs";
import { runScript } from "../../src/scripting/interpret.mjs";
import { resolveManeuver } from "../../src/rules/maneuver.mjs";
import { achievementPool, resolveAchievement, resolveStrike, strikePool } from "../../src/rules/strike.mjs";
import { validateScript } from "../../src/scripting/validate.mjs";
import { always, compare, context, n, script, when } from "./helpers.mjs";

const places = Object.values(SLOTS).flatMap((slot) =>
  ACTION_TYPES.filter((actionType) => isOffered(slot, { actionType })).map((actionType) => ({
    slot: slot.id,
    actionType,
  })),
);
const offered = (entries) =>
  Object.values(entries).flatMap((entry) =>
    places.filter((place) => isOffered(entry, place)).map((place) => ({ entry, place, id: entry.id, ...place })),
  );

/** Every localization key the registry mentions. */
function textKeys() {
  const keys = new Set();
  const visit = (item) => {
    if (typeof item === "string" && /^(ANIMAPRIME|TYPES)\./.test(item)) keys.add(item);
    else if (typeof item === "object" && item !== null) Object.values(item).forEach(visit);
  };
  [SLOTS, BLOCKS, VALUES, TESTS, STATS, ROLL_NUMBERS, ROLL_RESULTS, PHRASES].forEach(visit);
  return [...keys];
}

describe("registry", () => {
  // Adding an id is fine and takes a line here. Removing or renaming one breaks stored scripts.
  it("keeps the ids of version 1", () => {
    expect(Object.keys(SLOTS)).toEqual(["requirements", "before", "after"]);
    expect(Object.keys(BLOCKS)).toEqual([
      ...["if", "forEachTarget", "repeat", "stop"],
      ...["require", "changePool", "addDice", "changeCondition", "note"],
    ]);
    expect(Object.keys(VALUES)).toEqual(["number", "stat", "targetCount", "roll", "math"]);
    expect(Object.keys(TESTS)).toEqual(["compare", "hasCondition", "isType", "roll", "all", "any", "not"]);
  });

  // Changing where a number is stored, or a limit, changes what stored scripts do.
  it("keeps where the numbers of a unit are, and the limits", () => {
    expect(Object.fromEntries(STATS.map(({ id, path }) => [id, path]))).toEqual({
      strike: "strikeDice",
      charge: "chargeDice",
      threat: "threatDice",
      focus: "actionDice",
      progress: "progressDice",
      focusMax: "actionDiceMax",
      difficulty: "difficulty",
      defense: "defense",
      wounds: "health.value",
      woundsMax: "health.max",
    });
    expect(LIMITS).toEqual({
      ...{ depth: 12, size: 200, number: 999, text: 500 },
      ...{ repeats: 100, steps: 1000, dice: 99, result: 999_999 },
    });
  });

  it.each(offered(BLOCKS))("makes a new $id block that is valid and runs: $slot, $actionType", ({ entry, place }) => {
    const node = script({ [place.slot]: [createNode(entry, place)] });
    expect(validateScript(node, place)).toEqual([]);
    expect(runScript(node, place.slot, context(place)).status).toMatch(/^(done|refused)$/);
  });

  it.each(offered(VALUES))("makes a new $id value that is valid and runs: $slot, $actionType", ({ entry, place }) => {
    const node = script({ [place.slot]: [when(compare(createNode(entry, place), "more", n(0)), [])] });
    expect(validateScript(node, place)).toEqual([]);
    expect(runScript(node, place.slot, context(place)).status).toBe("done");
  });

  it.each(offered(TESTS))("makes a new $id test that is valid and runs: $slot, $actionType", ({ entry, place }) => {
    const node = script({ [place.slot]: [when(createNode(entry, place), [])] });
    expect(validateScript(node, place)).toEqual([]);
    expect(runScript(node, place.slot, context(place)).status).toBe("done");
  });

  it("makes new nodes that share nothing", () => {
    expect(createNode(BLOCKS.if).branches[0]).not.toBe(createNode(BLOCKS.if).branches[0]);
    expect(validateScript(emptyScript())).toEqual([]);
    expect(emptyScript().after).not.toBe(emptyScript().after);
  });

  it("reads the roll by the names src/rules uses", () => {
    const faces = [3];
    const outcomes = {
      strike: resolveStrike({ pool: strikePool({ abilityDice: 1 }), faces, defense: 5 }),
      achievement: resolveAchievement({ pool: achievementPool({ abilityDice: 1 }), faces, difficulty: 5 }),
      maneuver: resolveManeuver({ faces, gain: { 1: 0, 2: 0, 3: 1, 4: 1, 5: 2, 6: 2 } }),
    };
    for (const { path, actionTypes } of ROLL_NUMBERS) {
      for (const type of actionTypes) expect(outcomes[type][path], `${type} ${path}`).toBeTypeOf("number");
    }
    for (const { path, actionTypes } of ROLL_RESULTS) {
      for (const type of actionTypes) expect(outcomes[type][path], `${type} ${path}`).toBeTypeOf("boolean");
    }
  });

  it.each(["en.json", "pt-BR.json"])("has all its texts in %s", (file) => {
    const lang = JSON.parse(readFileSync(new URL(`../../lang/${file}`, import.meta.url), "utf8"));
    const text = (key) => key.split(".").reduce((data, part) => data?.[part], lang);
    expect(textKeys().filter((key) => typeof text(key) !== "string")).toEqual([]);
  });
});

describe("stored defaults", () => {
  it("of a field may be its own, and are never shared", () => {
    expect(defaultOf({ name: "sides", kind: "number", initial: 0 })).toBe(0);
    const field = { name: "more", kind: "blocks", initial: [{ type: "stop" }] };
    defaultOf(field).pop();
    expect(defaultOf(field)).toEqual([{ type: "stop" }]);
  });
  it("are filled in at any depth, and what is there is kept", () => {
    const bare = {
      type: "if",
      branches: [{ test: always, blocks: [{ type: "if", branches: [{ test: always, blocks: [] }] }] }],
    };
    const [full] = completeBlocks([bare]);
    expect(full.else).toEqual([]);
    expect(full.branches[0].blocks[0].else).toEqual([]);
    expect(bare.else).toBe(undefined);
    expect(completeBlocks([full])).toEqual([full]);
  });
});
