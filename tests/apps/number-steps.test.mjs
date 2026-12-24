import { expect, it, vi } from "vitest";
import { stepped, watchNumbers } from "../../src/apps/number-steps.mjs";

it("counts up and down, within what the field takes", () => {
  expect([stepped("2", 1), stepped("2", -1), stepped(" 3 ", 1)]).toEqual(["3", "1", "4"]);
  expect([stepped("0", -1, { least: 0 }), stepped("50", 1, { most: 50 }), stepped("1", -1, { least: 1 })]).toEqual([
    ...["0", "50", "1"],
  ]);
  // Nothing typed, and what is no number.
  expect([stepped("", 1, { least: 1 }), stepped("", -1, { least: 1 }), stepped("x", 1)]).toEqual(["1", "1", "1"]);
  // Of the cost: parts, and less than nothing.
  expect([stepped("1,5", 1), stepped("0.1", 1), stepped("−2", 1), stepped("0", -1)]).toEqual([
    "2,5",
    "1.1",
    "-1",
    "-1",
  ]);
});

function makeWindow(value, dataset = {}) {
  const listeners = {};
  const field = { value, disabled: false, dispatchEvent: vi.fn(), matches: () => true };
  const holder = { dataset, querySelector: () => field };
  field.closest = (selector) => (selector === "[data-number]" ? holder : null);
  watchNumbers({ addEventListener: (name, listener) => (listeners[name] = listener) });
  const spin = (by) => ({
    dataset: { by: String(by) },
    closest: (what) => (what === "[data-spin]" ? spin(by) : holder),
  });
  const told = () => field.dispatchEvent.mock.calls.map(([{ type, bubbles }]) => [type, bubbles]);
  return { listeners, field, spin, told };
}

it("changes the field as if it had been typed, and tells nobody when nothing changes", () => {
  const { listeners, field, spin, told } = makeWindow("1", { least: "0" });
  listeners.click({ target: spin(-1) });
  expect(field.value).toBe("0");
  expect(told()).toEqual([
    ["input", true],
    ["change", true],
  ]);
  listeners.click({ target: spin(-1) });
  expect(told()).toHaveLength(2);
  listeners.click({ target: { closest: () => null } });
  expect(told()).toHaveLength(2);
});

it("does the same with the arrows, and leaves the others to the field", () => {
  const { listeners, field } = makeWindow("1");
  const preventDefault = vi.fn();
  listeners.keydown({ key: "ArrowUp", target: field, preventDefault });
  listeners.keydown({ key: "ArrowLeft", target: field, preventDefault });
  expect([field.value, preventDefault.mock.calls.length]).toEqual(["2", 1]);
});
