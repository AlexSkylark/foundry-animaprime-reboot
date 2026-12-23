import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import * as tree from "../../src/apps/script-tree.mjs";
import { BLOCKS, LIMITS, SLOTS, TESTS, VALUES, createNode, isOffered } from "../../src/scripting/registry.mjs";
import { validateScript } from "../../src/scripting/validate.mjs";
import { ACTION_TYPES } from "../../src/config/constants.mjs";
import { always, compare, forEach, forEachUnit, n, need, pool, script, stat, when } from "../scripting/helpers.mjs";

const note = (text) => ({ type: "note", text });
const [a, b, c, d] = ["a", "b", "c", "d"].map(note);
const frozen = (value) => {
  if (typeof value === "object" && value) Object.values(value).forEach(frozen);
  return Object.freeze(value);
};
const saved = JSON.parse(readFileSync(new URL("../scripting/saved-v1.json", import.meta.url), "utf8"));

describe("changing a script by paths", () => {
  const before = frozen(script({ after: [a, forEach(b, c), when(always, [d])] }));

  it("writes and takes away without touching the old one", () => {
    const next = tree.write(before, ["after", 1, "blocks", 0, "text"], "new");
    expect(next.after[1].blocks).toEqual([note("new"), c]);
    expect(next.after[2]).toBe(before.after[2]);
    expect(tree.write(before, ["after", 1, "blocks", 0], undefined).after[1].blocks).toEqual([c]);
    expect(tree.write(before, ["after", 0, "text"], undefined).after[0]).toEqual({ type: "note" });
    expect(tree.write({}, ["after", 0], a)).toEqual({ after: [a] });
  });

  it("puts blocks into a list, also one that is missing or damaged", () => {
    expect(tree.insert(before, { list: ["after"], index: 1 }, [d])).toEqual({
      script: script({ after: [a, d, forEach(b, c), when(always, [d])] }),
      path: ["after", 1],
    });
    const bare = { version: 1, after: [{ type: "if", branches: [{ test: always, blocks: "?" }] }] };
    const list = ["after", 0, "else"];
    expect(tree.insert(bare, { list, index: 0 }, [a]).script.after[0].else).toEqual([a]);
    const damaged = ["after", 0, "branches", 0, "blocks"];
    expect(tree.insert(bare, tree.spotAt(bare, damaged), [a]).script.after[0].branches[0].blocks).toEqual([a]);
  });

  it("chooses the neighbour of a block that is removed", () => {
    expect(tree.remove(before, ["after", 0]).path).toEqual(["after", 0]);
    expect(tree.remove(before, ["after", 2]).path).toEqual(["after", 1]);
    expect(tree.remove(script({ after: [a] }), ["after", 0]).path).toEqual(["after"]);
  });

  /** Moves the block at a path and says what stands where it says the block is now. */
  const moved = (from, list, index) => {
    const { script: next, path } = tree.move(before, from, { list, index });
    expect(tree.read(next, path)).toEqual(tree.read(before, from));
    return next.after;
  };
  it("moves blocks up, down, in and out, counted from where they were", () => {
    expect(moved(["after", 0], ["after"], 3)).toEqual([forEach(b, c), when(always, [d]), a]);
    expect(moved(["after", 0], ["after", 1, "blocks"], 1)).toEqual([forEach(b, a, c), when(always, [d])]);
    expect(moved(["after", 1, "blocks", 1], ["after"], 1)).toEqual([a, c, forEach(b), when(always, [d])]);
    expect(moved(["after", 1, "blocks", 0], ["after"], 2)).toEqual([a, forEach(c), b, when(always, [d])]);
    expect(moved(["after", 1, "blocks", 0], ["after", 1, "blocks"], 0)).toEqual(before.after);
    expect(moved(["after", 2, "branches", 0, "blocks", 0], ["after", 1, "blocks"], 2)[1]).toEqual(forEach(b, c, d));
    expect(tree.move(before, ["after", 1], { list: ["before"], index: 0 }).script).toEqual(
      script({ before: [forEach(b, c)], after: [a, when(always, [d])] }),
    );
  });

  it("goes through the whole script step by step", () => {
    const slots = ["requirements", "before", "after"];
    const go = (path, way) => {
      const spot = tree.step(before, path, way, slots);
      return spot && tree.move(before, path, spot).path;
    };
    expect(go(["after", 1], "up")).toEqual(["after", 0]);
    expect(go(["after", 1], "down")).toEqual(["after", 2]);
    expect(go(["after", 0], "up")).toEqual(["before", 0]);
    expect(go(["after", 2], "down")).toBeNull();
    expect(go(["after", 2], "in")).toEqual(["after", 1, "blocks", 2]);
    expect(go(["after", 1], "in")).toBeNull();
    expect(go(["after", 0], "in")).toBeNull();
    expect(go(["after", 1, "blocks", 0], "out")).toEqual(["after", 2]);
    expect(go(["after", 1, "blocks", 0], "up")).toEqual(["after", 1]);
    expect(go(["after", 1, "blocks", 1], "down")).toEqual(["after", 2]);
    expect(go(["after", 2, "branches", 0, "blocks", 0], "out")).toEqual(["after", 3]);
    expect(go(["after", 0], "out")).toBeNull();
  });

  it("finds the block or list around a place that is gone", () => {
    expect(tree.nearest(before, ["after", 1, "blocks", 5])).toEqual(["after", 1, "blocks"]);
    expect(tree.nearest(before, ["after", 0, "blocks", 5])).toEqual(["after", 0]);
    expect(tree.nearest(before, ["after", 2, "branches", 0, "test", "left"])).toEqual(["after", 2]);
    expect(tree.nearest(before, ["after", 9, "blocks"])).toEqual(["after"]);
  });
});

describe("where a block may stand", () => {
  const empty = script({});
  it("follows the registry for the block itself", () => {
    expect(tree.whyNot(empty, ["after"], [need(always)])).toMatch(/wrongSlot$/);
    expect(tree.whyNot(empty, ["requirements"], [need(always)])).toBeNull();
    expect(tree.whyNot(empty, ["before"], [createNode(BLOCKS.addDice)], "strike")).toBeNull();
  });
  it("not in itself, and nothing beyond the technical limits", () => {
    const full = script({ after: [forEach(a)] });
    expect(tree.whyNot(full, ["after", 0, "blocks"], [full.after[0]], undefined, ["after", 0])).toMatch(/IntoItself$/);
    // The three slots count too.
    const many = (length) => script({ after: Array.from({ length }, () => a) });
    expect(tree.whyNot(many(LIMITS.size - 4), ["after"], [a])).toBeNull();
    expect(tree.whyNot(many(LIMITS.size - 4), ["after"], [a, a])).toMatch(/tooLarge$/);
    expect(tree.whyNot(many(LIMITS.size), ["after"], [a])).toMatch(/tooLarge$/);
    expect(tree.whyNot(many(LIMITS.size), ["before"], [a], undefined, ["after", 0])).toBeNull();
    let nested = a;
    for (let depth = 2; depth < LIMITS.depth; depth++) nested = forEach(nested);
    expect(tree.whyNot(empty, ["after"], [forEach(nested)])).toBeNull();
    expect(tree.whyNot(script({ after: [forEach()] }), ["after", 0, "blocks"], [forEach(nested)])).toMatch(/tooDeep$/);
  });
  it("puts it there or says why not, and goes on in what is still to be filled", () => {
    const value = script({ after: [a] });
    const spot = { list: ["after"], index: 1 };
    const wrong = { list: ["requirements"], index: 0 };
    expect(tree.put(value, wrong, [a])).toEqual({ refused: "ANIMAPRIME.Script.Problem.wrongSlot" });
    expect(tree.put(value, spot, [b])).toEqual({ script: script({ after: [a, b] }), path: ["after", 1] });
    expect(tree.put(value, spot, [forEach()]).path).toEqual(["after", 1, "blocks"]);
    expect(tree.put(value, spot, [forEach(b)]).path).toEqual(["after", 1]);
    expect(tree.put(value, spot, [forEach(), b]).path).toEqual(["after", 1]);
  });
  it("lets a block be moved in its slot although it does not belong there", () => {
    const wrong = script({ after: [need(always), a] });
    expect(tree.whyNot(wrong, ["after"], [wrong.after[0]], "strike", ["after", 0])).toBeNull();
  });
});

describe("another value or test in the place of one", () => {
  const place = { slot: "after", actionType: "strike", inside: [] };
  const change = (old, kind, ...types) => types.reduce((node, type) => tree.retype(node, kind, type, place), old);
  it("keeps what both have", () => {
    const threat = stat("target", "threat");
    expect(change(threat, "value", "conditionStrength").who).toBe("target");
    // Outside "for each unit" there is no unit in question.
    expect(change(stat("unit", "threat"), "value", "conditionStrength").who).toBe("self");
    const sum = { type: "math", left: threat, operator: "add", right: n(3) };
    expect(change(sum, "value", "divide")).toEqual({ type: "divide", left: threat, right: n(3) });
    // The operator of a sum is no choice between smaller and larger.
    expect(change(sum, "value", "pick")).toEqual({ type: "pick", operator: "smaller", left: threat, right: n(3) });
    expect(change({ type: "all", tests: [always, always] }, "test", "any").tests).toHaveLength(2);
  });
  it("takes the old one in, and gives it back", () => {
    expect(change(n(7), "value", "math").left).toEqual(n(7));
    expect(change(n(7), "value", "math", "number")).toEqual(n(7));
    const test = compare(n(4), "less", n(5));
    expect(change(test, "test", "not")).toEqual({ type: "not", test });
    expect(change(test, "test", "all")).toEqual({ type: "all", tests: [test] });
    expect(change(test, "test", "all", "not", "all", "compare")).toEqual(test);
  });
  it("puts something that runs in the place of anything", () => {
    for (const old of [undefined, null, 5, "x", [], {}, { type: "gone" }, { type: "constructor" }])
      expect(change(old, "value", "number")).toEqual(n(1));
  });
});

describe("the whole registry", () => {
  const places = ACTION_TYPES.flatMap((actionType) =>
    Object.values(SLOTS)
      .filter((slot) => isOffered(slot, { actionType }))
      .map(({ id }) => ({ slot: id, actionType })),
  );
  const holders = { value: (node) => when(compare(node, "equal", n(1)), []), test: (node) => when(node, []) };
  /** Every way to fill in the choices of a node, one at a time. */
  function* filled(value, path, actionType) {
    const place = tree.placeOf(value, [...path, "?"], { actionType });
    const kind = tree.fieldAt(value, path).kind;
    for (const { name, options = [] } of tree.entryOf(kind, tree.read(value, path)).fields)
      for (const option of options) if (isOffered(option, place)) yield tree.write(value, [...path, name], option.id);
  }

  it("can be placed and filled in wherever it is offered, and runs", () => {
    const seen = new Set();
    for (const { slot, actionType } of places) {
      const check = (value, path) => {
        // A name for an option is all that a new block may lack.
        const problems = (it) => validateScript(it, { actionType }).filter(({ reason }) => !reason.endsWith("noName"));
        expect(problems(value)).toEqual([]);
        for (const next of filled(value, path, actionType)) expect(problems(next)).toEqual([]);
        seen.add(`${tree.fieldAt(value, path).kind}.${tree.read(value, path).type}`);
      };
      for (const entry of Object.values(BLOCKS)) {
        if (!isOffered(entry, { slot, actionType })) continue;
        const block = createNode(entry, { slot, actionType, inside: [] });
        const placed = tree.insert(script({}), { list: [slot], index: 0 }, [block]);
        check(placed.script, placed.path);
      }
      const inUnit = [slot, 0, "blocks", 0, "branches", 0, "test"];
      for (const [kind, entries] of [
        ["value", VALUES],
        ["test", TESTS],
      ])
        for (const entry of Object.values(entries)) {
          if (!isOffered(entry, { slot, actionType })) continue;
          const path = kind === "value" ? [...inUnit, "left"] : inUnit;
          const start = script({ [slot]: [forEachUnit("enemies", holders[kind](n(1)))] });
          const node = tree.retype(undefined, kind, entry.id, tree.placeOf(start, path, { actionType }));
          check(tree.write(start, path, node), path);
        }
    }
    const all = [
      ["block", BLOCKS],
      ["value", VALUES],
      ["test", TESTS],
    ].flatMap(([kind, entries]) => Object.keys(entries).map((id) => `${kind}.${id}`));
    expect([...seen].toSorted()).toEqual(all.toSorted());
  });

  it("knows every step of the way in the saved scripts", () => {
    const walk = (value, path, root) => {
      if (typeof value !== "object" || value === null) return;
      for (const [key, inner] of Object.entries(value)) {
        if (key === "type") continue;
        const at = [...path, Array.isArray(value) ? Number(key) : key];
        expect(tree.fieldAt(root, at), JSON.stringify(at)).toBeDefined();
        walk(inner, at, root);
      }
    };
    for (const card of saved) for (const slot of Object.keys(SLOTS)) walk(card.script[slot], [slot], card.script);
  });
});

describe("repairing what needs no choice", () => {
  const fixed = (value, actionType = "strike") => {
    let next = value;
    for (let i = 0; i < 9; i++) {
      const problem = validateScript(next, { actionType }).find((each) => tree.canRepair(next, each));
      if (!problem) break;
      next = tree.repair(next, problem, { actionType });
    }
    return next;
  };
  it("puts the default there or takes the unknown away", () => {
    const bare = tree.write(pool("self", "add", 1, "threat"), ["amount"], undefined);
    expect(fixed(script({ after: [{ ...bare, "a.b": 1 }] })).after).toEqual([pool("self", "add", 1, "threat")]);
    expect(
      fixed(script({ after: [when({ type: "all", tests: [] }, [])] })).after[0].branches[0].test.tests,
    ).toHaveLength(1);
    expect(fixed(script({ after: [{ type: "if", branches: [], else: 5 }] })).after[0].else).toEqual([]);
    expect(fixed(script({ after: "?" })).after).toEqual([]);
    expect(fixed(script({ after: [5, a] })).after).toEqual([a]);
    expect(fixed(script({ after: [{ ...a, text: 5 }] })).after).toEqual([note("")]);
    expect(fixed({ ...script({}), later: [] })).toEqual(script({}));
  });
  it("leaves a choice to the GM", () => {
    const wrong = script({ after: [{ ...pool("self", "add", 1, "nothing") }] });
    expect(fixed(wrong)).toEqual(wrong);
  });
});
