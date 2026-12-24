import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { context, script, unit } from "./helpers.mjs";

// Scripts as version 1 stores them. Add to this file, never change or remove what is in it.
// Once it was: no card gives turns any more (owner, 2026-12-24), and no stored script had done so.
const saved = JSON.parse(readFileSync(new URL("saved-v1.json", import.meta.url), "utf8"));

/** The modules, fresh: what a test adds to the registry is really in it, for all of them. */
let registry, validateScript, runScript;
beforeEach(async () => {
  vi.resetModules();
  registry = await import("../../src/scripting/registry.mjs");
  ({ validateScript } = await import("../../src/scripting/validate.mjs"));
  ({ runScript } = await import("../../src/scripting/interpret.mjs"));
});

const situations = {
  "two targets": { targets: [unit("a"), unit("b", { threatDice: 0 }, { conditions: ["marked"] })] },
  "no target": { targets: [] },
  "a hit": {
    rolls: [
      { hit: true, successes: 3, wounds: 2 },
      { hit: false, successes: 1, wounds: 0 },
    ],
  },
  "an event": { cause: unit("a", {}, { side: "hostile" }), eventWounds: 0 },
  "a user who chooses": {
    answers: [
      { path: ["after", 0], chosen: [1] },
      { path: ["after", 1], chosen: 2 },
    ],
  },
  "a fight": {
    ...{ round: 2, faces: Array(9).fill([5, 2]) },
    self: unit("self", {}, { side: "friendly" }),
    targets: [unit("a", {}, { side: "hostile", conditions: ["shielded"], strengths: { shielded: 3 } })],
    units: [
      unit("self", {}, { side: "friendly" }),
      unit("b", {}, { side: "friendly" }),
      unit("a", {}, { side: "hostile" }),
    ],
  },
};

/** Everything the saved scripts do, slot by slot, in every situation. */
const outcomes = () =>
  saved.flatMap(({ actionType, fires, script: value }) =>
    Object.values(situations).flatMap((situation) =>
      ["requirements", "before", "after"].map((slot) =>
        runScript(value, slot, context({ actionType, fires, ...situation })),
      ),
    ),
  );

const entries = () => [registry.BLOCKS, registry.VALUES, registry.TESTS].flatMap(Object.values);

/** An optional field of each kind, with the default of its kind or its own. */
const ADDED = {
  number: { kind: "number" },
  "number 0": { kind: "number", initial: 0 },
  text: { kind: "text" },
  choice: { kind: "choice", options: [{ id: "a", label: "x" }] },
  value: { kind: "value" },
  "value 0": { kind: "value", initial: { type: "number", number: 0 } },
  test: { kind: "test" },
  tests: { kind: "tests" },
  blocks: { kind: "blocks" },
  "blocks of its own": { kind: "blocks", initial: [{ type: "note", text: "x" }] },
  branches: {
    kind: "branches",
    fields: [
      { name: "test", kind: "test", label: "x" },
      { name: "blocks", kind: "blocks", label: "x" },
    ],
  },
};
/** A default may not hold a node that would need the same default again, so these nodes do not get the field. */
const HELD = {
  value: ["number"],
  "value 0": ["number"],
  test: ["number", "compare"],
  tests: ["number", "compare"],
  "blocks of its own": ["note"],
  branches: ["number", "compare"],
};

describe("a script saved today", () => {
  it.each(saved.map((card) => [card.name, card]))("is valid: %s", (_name, card) => {
    expect(validateScript(card.script, card)).toEqual([]);
  });

  it("uses every block, value and test there is, so that all are kept", () => {
    const text = JSON.stringify(saved);
    expect(entries().filter(({ id }) => !text.includes(`"type":"${id}"`))).toEqual([]);
  });

  it.each(Object.entries(ADDED))("does the same once everything has an optional field more: %s", (name, field) => {
    const today = outcomes();
    const added = entries().filter(({ id }) => !HELD[name]?.includes(id));
    for (const { fields } of added) fields.push({ name: "extra", label: "x", optional: true, ...field });

    expect(saved.flatMap((card) => validateScript(card.script, card))).toEqual([]);
    expect(outcomes()).toEqual(today);
    // The field is really there: a new node has it, and a wrong one is a problem.
    expect(registry.createNode(registry.BLOCKS.stop)).toHaveProperty("extra");
    expect(validateScript(script({ after: [{ type: "stop", extra: { type: "gone" } }] }))).not.toEqual([]);
  });

  it("does the same once there are a block and choices more", () => {
    const today = outcomes();
    registry.BLOCKS.heal = { id: "heal", label: "x", summary: "x", fields: [] };
    registry.STATS.push({ id: "level", path: "level", label: "x" });
    expect(validateScript(script({ after: [{ type: "heal" }] }))).toEqual([]);
    expect(outcomes()).toEqual(today);
  });

  it("is refused, not half run, by an older system that lacks one of its blocks", () => {
    const newer = script({ after: [saved[2].script.after[0], { type: "heal" }] });
    expect(validateScript(newer)).toHaveLength(1);
    expect(runScript(newer, "after", context())).toMatchObject({ status: "failed", changes: [] });
  });
});
