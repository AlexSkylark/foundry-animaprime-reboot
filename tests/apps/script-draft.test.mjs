import { describe, expect, it } from "vitest";
import { ScriptDraft, isSame, placeAfter } from "../../src/apps/script-draft.mjs";
import { script } from "../scripting/helpers.mjs";

const note = (text) => ({ type: "note", text });
const [one, two, three] = ["1", "2", "3"].map((text) => script({ after: [note(text)] }));

it("compares by what is said, not by the order of the fields", () => {
  expect(isSame({ a: 1, b: [{ c: 2, d: 3 }] }, { b: [{ d: 3, c: 2 }], a: 1 })).toBe(true);
  for (const [a, b] of [
    [{ a: 1 }, { b: 1 }],
    [{ a: undefined }, { b: undefined }],
    [[1, 2], [1]],
    [[], {}],
    [null, {}],
    [1, "1"],
  ])
    expect(isSame(a, b)).toBe(false);
});

it("opens without a change, whatever is stored, and never touches it", () => {
  for (const stored of [
    one,
    undefined,
    null,
    { version: 1 },
    { version: 2, x: 1 },
    "x",
    [],
    { version: 1, after: "?" },
  ])
    expect(new ScriptDraft(stored).isChanged).toBe(false);
  const stored = structuredClone(one);
  const draft = new ScriptDraft(stored);
  stored.after[0].text = "changed in place by somebody";
  expect(draft.script).toEqual(one);
});

describe("undo and redo", () => {
  it("goes back to what is stored, and forward again", () => {
    const draft = new ScriptDraft(one);
    expect(draft.change(structuredClone(one))).toBe(false);
    expect(draft.canUndo).toBe(false);
    draft.change(two, ["after", 0]);
    draft.change(three);
    expect(draft.isChanged).toBe(true);
    draft.undo();
    expect([draft.script, draft.at]).toEqual([two, ["after", 0]]);
    draft.undo();
    draft.undo();
    expect([draft.isChanged, draft.canUndo, draft.canRedo]).toEqual([false, false, true]);
    draft.redo();
    draft.change(one);
    expect(draft.canRedo).toBe(false);
    draft.redo();
    expect(draft.script).toEqual(one);
    // What was given up by going another way does not come back.
    draft.change(two);
    draft.undo();
    draft.change(three);
    draft.undo();
    expect(draft.script).toEqual(one);
  });
  it("does not grow for ever", () => {
    const draft = new ScriptDraft(one);
    for (let i = 0; i < 500; i++) draft.change(script({ after: [note(String(i))] }));
    let steps = 0;
    while (draft.canUndo && steps < 1000) {
      draft.undo();
      steps++;
    }
    expect(steps).toBeLessThan(300);
  });
});

describe("a change made elsewhere", () => {
  it("is taken over when nothing was changed here, and can be undone", () => {
    const draft = new ScriptDraft(one);
    expect(draft.receive(one)).toBe("same");
    expect(draft.receive(two)).toBe("taken");
    expect([draft.script, draft.isChanged]).toEqual([two, false]);
    draft.undo();
    expect([draft.script, draft.isChanged]).toEqual([one, true]);
  });
  it("asks when there are changes here, and nothing is lost either way", () => {
    const draft = new ScriptDraft(one);
    draft.change(two);
    expect(draft.receive(three)).toBe("conflict");
    expect([draft.script, draft.conflict]).toEqual([two, three]);
    draft.keepMine();
    expect([draft.script, draft.conflict, draft.isChanged]).toEqual([two, null, true]);
    const other = new ScriptDraft(one);
    other.change(two);
    other.receive(three);
    other.takeTheirs();
    expect([other.script, other.conflict, other.isChanged]).toEqual([three, null, false]);
    other.undo();
    expect(other.script).toEqual(two);
  });
  it("is none when it is what was sent from here, also if more was changed meanwhile", () => {
    const draft = new ScriptDraft(one);
    draft.change(two);
    expect(draft.send()).toBe(two);
    draft.change(three);
    expect(draft.receive(structuredClone(two))).toBe("same");
    expect([draft.script, draft.isChanged, draft.conflict]).toEqual([three, true, null]);
    // The same again from somebody else, later, is one.
    draft.receive(one);
    expect(draft.receive(two)).toBe("conflict");
  });
  it("stops being one when the other side comes to the same", () => {
    const draft = new ScriptDraft(one);
    draft.change(two);
    draft.receive(three);
    expect(draft.receive(two)).toBe("same");
    expect([draft.conflict, draft.isChanged]).toEqual([null, false]);
  });
});

describe("the place to go on from after another script came", () => {
  const [a, b] = ["a", "b"].map((text) => ({ type: "note", text }));
  const loop = (...blocks) => ({ type: "forEachTarget", blocks });
  const after = (...blocks) => ({ version: 1, requirements: [], before: [], after: blocks });
  it.each([
    ["the block, where it is the same", after(a, b), after(a), ["after", 0], ["after", 0]],
    ["the list, where another one has its place", after(a), after(b, a), ["after", 0], ["after"]],
    ["the list, where it is gone", after(a, b), after(a), ["after", 1], ["after"]],
    ["the list within a block", after(loop(a)), after(loop(b)), ["after", 0, "blocks", 0], ["after", 0, "blocks"]],
    ["a list that was chosen itself", after(a), after(b), ["after"], ["after"]],
  ])("is %s", (_what, old, next, at, want) => expect(placeAfter(old, next, at)).toEqual(want));
});
