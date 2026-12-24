import { afterAll, beforeEach, expect, it, vi } from "vitest";
import { n, pool, script } from "../scripting/helpers.mjs";

// No page here: elements that know no more than what the editor asks of them.
const makeRoot = () => {
  const element = (more) => ({ childNodes: [], append: () => {}, contains: () => false, ...more });
  const parts = {};
  const root = element({
    listeners: {},
    ownerDocument: { activeElement: null },
    addEventListener: (name, listener) => (root.listeners[name] = listener),
    querySelector: (selector) => (parts[selector] ??= element({ contains: (field) => field === root.field })),
    querySelectorAll: () => [],
  });
  return root;
};
let root;
// The words do not matter here.
vi.stubGlobal("game", { i18n: { localize: (key) => key } });
const renderTemplate = vi.fn(async (name) => name);
vi.stubGlobal("foundry", {
  applications: { handlebars: { renderTemplate } },
  utils: { parseHTML: (name) => (name === "ap-script-layout" ? root : { childNodes: [] }) },
});
afterAll(() => vi.unstubAllGlobals());
const { ScriptEditor } = await import("../../src/apps/script-editor.mjs");

const mine = script({ after: [pool("self", "add", 1, "threat")] });
const theirs = script({ after: [pool("self", "add", 1, "wounds"), ...mine.after] });
const typed = script({ after: [{ ...mine.after[0], amount: n(7) }] });
let editor;

beforeEach(async () => {
  root = makeRoot();
  editor = new ScriptEditor({ script: mine, card: { actionType: "strike" } });
  await editor.mount({ replaceChildren: () => {} });
  // 7 over the 1, and still in the field: the browser has told nobody.
  root.field = {
    dataset: { change: "number", path: '["after",0,"amount","number"]' },
    defaultValue: "1",
    value: "7",
    matches: (selector) => selector === "input, textarea",
  };
  root.ownerDocument.activeElement = root.field;
});

/** @param {boolean} [isOff]  As the page says it. */
const press = (dataset, isOff = false) => {
  const target = { dataset, getAttribute: () => String(isOff) };
  root.listeners.click({ target: { closest: () => target }, stopPropagation: () => {} });
};

it("keeps what is being typed when somebody else stores a script meanwhile, and asks", async () => {
  await editor.receive(theirs);
  expect([editor.hasConflict, editor.script]).toEqual([true, typed]);
  // Leaving the field tells of it once more.
  root.listeners.change({ target: root.field, stopPropagation: () => {} });
  expect(editor.script).toEqual(typed);
});

it("leaves alone who is typing when what is stored is not new", async () => {
  await editor.receive(structuredClone(mine));
  expect(editor.isChanged).toBe(false);
  editor.finishTyping();
  expect(editor.script).toEqual(typed);
});

const soon = () => new Promise((resolve) => setTimeout(resolve));

it("draws only after the click by which a field was left, and that click may undo it", async () => {
  const view = Object.assign(new EventTarget(), { setTimeout });
  root.ownerDocument.defaultView = view;
  renderTemplate.mockClear();
  root.listeners.pointerdown();
  root.listeners.change({ target: root.field, stopPropagation: () => {} });
  await soon();
  expect([editor.script, renderTemplate.mock.calls]).toEqual([typed, []]);
  view.dispatchEvent(new Event("pointerup"));
  root.ownerDocument.activeElement = null;
  root.querySelectorAll = (selector) => (selector.includes(".script-rows") ? [root.field] : []);
  // The page still says that there is nothing to undo.
  press({ action: "undo" }, true);
  expect(editor.script).toEqual(mine);
  await soon();
  expect(renderTemplate).toHaveBeenCalled();
  expect(root.field.value).toBe("1");
});

it("leaves a click on what is not its own to whoever holds it", () => {
  const stopPropagation = vi.fn();
  const click = (action) =>
    root.listeners.click({
      target: { closest: () => ({ dataset: { action }, getAttribute: () => null }) },
      stopPropagation,
    });
  for (const action of ["openCost", "useCost", "loadCost"]) click(action);
  expect(stopPropagation).not.toHaveBeenCalled();
  click("undo");
  expect(stopPropagation).toHaveBeenCalledOnce();
});

it("goes from problem to problem as they are read, also within one block, and to warnings by the same way", async () => {
  const control = (path) => {
    const it = { dataset: { path }, focus: () => (root.ownerDocument.activeElement = it) };
    return it;
  };
  const controls = ["a", "b"].map((name) => control(name));
  const grip = control("grip");
  const holder = { querySelector: () => grip };
  const line = (at) => ({ dataset: { at }, closest: () => holder });
  root.querySelectorAll = (selector) =>
    ({
      "[aria-description]:not(:disabled)": controls,
      // The lines of an outer block stand below those of the blocks in it.
      ".script-problems > li": ["b", "none", "a"].map(line),
      "[data-path]": [grip, ...controls],
    })[selector] ?? [];
  const visited = [1, 2, 3, 4].map(() => {
    // The browser gives the focus to what is pressed.
    root.ownerDocument.activeElement = null;
    press({ action: "nextProblem" });
    return root.ownerDocument.activeElement.dataset.path;
  });
  expect(visited).toEqual(["grip", "a", "b", "grip"]);
});

it("takes the other script over when nothing was typed", async () => {
  root.field.value = "1";
  await editor.receive(theirs);
  expect([editor.hasConflict, editor.script]).toEqual([false, theirs]);
});

it("does not take a text for changed because the page knows one kind of line break", async () => {
  const text = (words) => script({ after: [{ type: "note", text: words }] });
  editor = new ScriptEditor({ script: text("a\r\nb"), card: {} });
  await editor.mount({ replaceChildren: () => {} });
  Object.assign(root.field, {
    dataset: { change: "text", path: '["after",0,"text"]' },
    defaultValue: "a\nb",
    value: "a\nb",
  });
  await editor.receive(text("c"));
  expect([editor.hasConflict, editor.script]).toEqual([false, text("c")]);
});
