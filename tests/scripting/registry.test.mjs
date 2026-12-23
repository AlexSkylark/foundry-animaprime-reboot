import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ACTION_TYPES } from "../../src/config/constants.mjs";
import {
  LIMITS,
  READOUTS,
  ROLL_CHANGES,
  ROLL_NUMBERS,
  ROLL_RESULTS,
  SLOTS,
  STATS,
  completeBlocks,
  defaultOf,
} from "../../src/scripting/registry.mjs";
import { BLOCKS, TESTS, VALUES, createNode, emptyScript, isOffered } from "../../src/scripting/registry.mjs";
import { runScript } from "../../src/scripting/interpret.mjs";
import { PHRASES } from "../../src/scripting/summarize.mjs";
import { threatReadout } from "../../src/rules/readouts.mjs";
import { CAUSED_TRIGGERS, TRIGGERS } from "../../src/rules/triggers.mjs";
import { maneuverPool, resolveManeuver } from "../../src/rules/maneuver.mjs";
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
  [SLOTS, BLOCKS, VALUES, TESTS, STATS, ROLL_NUMBERS, ROLL_RESULTS, ROLL_CHANGES, READOUTS, PHRASES].forEach(visit);
  return [...keys];
}

describe("registry", () => {
  // Adding an id is fine and takes a line here. Removing or renaming one breaks stored scripts.
  it("keeps the ids of version 1", () => {
    expect(Object.keys(SLOTS)).toEqual(["requirements", "before", "after"]);
    expect(Object.keys(BLOCKS)).toEqual([
      ...["if", "forEachTarget", "forEachUnit", "repeat", "stop", "choose", "chooseNumber"],
      ...[
        "require",
        "changePool",
        "transferPool",
        "addDice",
        "rollDice",
        "changeCondition",
        "disarmBoost",
        "changeTurns",
        "note",
      ],
    ]);
    expect(Object.keys(VALUES)).toEqual([
      ...["number", "stat", "targetCount", "unitCount", "round", "conditionStrength"],
      ...["roll", "rollFaces", "dice", "eventWounds", "chosen", "math", "divide", "pick"],
    ]);
    expect(Object.keys(TESTS)).toEqual([
      ...["compare", "hasCondition", "isType", "isOnSide", "threatReads", "roll", "all", "any", "not"],
    ]);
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
      rerolls: "reroll",
      edge: "edgeDice",
      guard: "guardDice",
      counter: "counter.value",
      countdown: "loomingTurns",
      woundsMax: "health.max",
    });
    expect(LIMITS).toEqual({
      ...{ depth: 12, size: 200, number: 999, text: 500 },
      ...{ repeats: 100, steps: 1000, dice: 99, rolls: 50, choices: 20, result: 999_999 },
    });
  });

  it.each(offered(BLOCKS))("makes a new $id block that is valid and runs: $slot, $actionType", ({ entry, place }) => {
    const block = createNode(entry, place);
    // What only the GM can write.
    for (const branch of block.branches ?? []) if ("name" in branch) branch.name = "One";
    const node = script({ [place.slot]: [block] });
    expect(validateScript(node, place)).toEqual([]);
    expect(runScript(node, place.slot, context({ ...place, faces: [[1]] })).status).toMatch(
      entry.asks ? /^(done|needsChoice)$/ : /^(done|refused)$/,
    );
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

  it("leaves the name of an option to the GM", () => {
    const { problems } = runScript(script({ after: [createNode(BLOCKS.choose)] }), "after", context());
    expect(problems).toEqual([
      { path: ["after", 0, "branches", 0, "name"], reason: "ANIMAPRIME.Script.Problem.noName" },
    ]);
  });

  it("keeps the choices of what a wound leaves, everything last (Q37)", () => {
    const { options } = BLOCKS.changePool.fields.find(({ name }) => name === "keep");
    expect(options.map(({ id }) => id)).toEqual(["nothing", "threat", "conditions", "both", "everything"]);
  });

  it("offers who set the card off only on one that somebody sets off, and a target on those and by hand", () => {
    const { options } = BLOCKS.changePool.fields.find(({ name }) => name === "who");
    const offeredAt = (fires) => options.filter((one) => isOffered(one, { fires, inside: [] })).map(({ id }) => id);
    expect(offeredAt("")).toEqual(["self", "target"]);
    for (const { id } of TRIGGERS) {
      const isCaused = CAUSED_TRIGGERS.includes(id);
      expect(offeredAt(id), id).toEqual(isCaused ? ["self", "target", "cause"] : ["self"]);
      expect(isOffered(VALUES.eventWounds, { fires: id }), id).toBe(isCaused);
    }
    expect(isOffered(VALUES.eventWounds, { fires: "" })).toBe(false);
  });

  it("starts dice with six sides, and faces with a six", () => {
    expect(createNode(BLOCKS.rollDice)).toEqual({ type: "rollDice", dice: n(1), sides: n(6) });
    expect(createNode(VALUES.rollFaces)).toEqual({ type: "rollFaces", face: n(6) });
  });

  it("names the readouts as src/rules does, from calm to worst", () => {
    const threats = [0, 1, 3, 4, 5, 9];
    expect(threats.map((threat) => threatReadout(threat, 5).key)).toEqual(READOUTS.map(({ id }) => id));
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
      maneuver: resolveManeuver({ pool: maneuverPool(1), faces, gain: { 1: 0, 2: 0, 3: 1, 4: 1, 5: 2, 6: 2 } }),
    };
    for (const { path, actionTypes } of ROLL_NUMBERS) {
      for (const type of actionTypes.filter((each) => each !== "boost"))
        expect(outcomes[type][path], `${type} ${path}`).toBeTypeOf("number");
    }
    for (const { path, actionTypes } of ROLL_RESULTS) {
      for (const type of actionTypes.filter((each) => each !== "boost"))
        expect(outcomes[type][path], `${type} ${path}`).toBeTypeOf("boolean");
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
