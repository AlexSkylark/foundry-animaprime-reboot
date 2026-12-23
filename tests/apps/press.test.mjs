import { beforeEach, expect, it, vi } from "vitest";
import { watchPress } from "../../src/apps/press.mjs";

let element;
let view;
let act;
const tell = (target, type, more = {}) => target.dispatchEvent(Object.assign(new Event(type), more));
const soon = () => new Promise((resolve) => setTimeout(resolve));

beforeEach(() => {
  view = Object.assign(new EventTarget(), { setTimeout });
  element = Object.assign(new EventTarget(), { ownerDocument: { defaultView: view } });
  act = vi.fn();
});

it("does at once what comes while nothing is pressed", () => {
  watchPress(element)(act);
  expect(act).toHaveBeenCalledOnce();
});

it("waits until the click is over while something is pressed, and only then", async () => {
  const afterPress = watchPress(element);
  tell(element, "pointerdown");
  afterPress(act);
  await soon();
  tell(view, "pointermove", { buttons: 1 });
  await soon();
  expect(act).not.toHaveBeenCalled();
  tell(view, "pointerup");
  // The browser makes the click now, within the same task.
  expect(act).not.toHaveBeenCalled();
  await soon();
  expect(act).toHaveBeenCalledOnce();
  tell(view, "pointerup");
  afterPress(act);
  expect(act).toHaveBeenCalledTimes(2);
});

it.each([["pointercancel"], ["keydown"], ["pointermove", { buttons: 0 }]])(
  "does not wait for ever when the browser tells of no release: %s",
  async (type, more) => {
    const afterPress = watchPress(element);
    tell(element, "pointerdown");
    afterPress(act);
    tell(view, type, more);
    await soon();
    expect(act).toHaveBeenCalledOnce();
  },
);

it("asks the browser window in which the element is now", async () => {
  const afterPress = watchPress(element);
  const other = Object.assign(new EventTarget(), { setTimeout });
  element.ownerDocument = { defaultView: other };
  tell(element, "pointerdown");
  afterPress(act);
  tell(view, "pointerup");
  await soon();
  expect(act).not.toHaveBeenCalled();
  tell(other, "pointerup");
  await soon();
  expect(act).toHaveBeenCalledOnce();
});
