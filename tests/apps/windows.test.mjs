import { readFileSync, readdirSync } from "node:fs";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

// Loading a window when it is opened (ADR-0009). There are no files to load here, so every attempt to import one fails.

const file = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
let links;
let isBroken;
let windows;
let error;
let detached;

function page() {
  const document = {
    createElement: () => ({
      remove() {
        links = links.filter((link) => link !== this);
      },
    }),
    head: {
      append(link) {
        links.push(link);
        queueMicrotask(() => (isBroken ? link.onerror() : link.onload()));
      },
    },
  };
  return Object.assign(new EventTarget(), { document, closed: false });
}

beforeEach(async () => {
  vi.resetModules();
  links = [];
  isBroken = false;
  vi.stubGlobal("window", page());
  error = vi.fn();
  detached = new Map();
  vi.stubGlobal("ui", { notifications: { error } });
  vi.stubGlobal("foundry", {
    applications: { detached: { windows: detached }, api: { DocumentSheetV2: class {} } },
  });
  vi.spyOn(console, "error").mockImplementation(() => {});
  windows = await import("../../src/apps/windows.mjs");
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it("says so when a window cannot be loaded, and tries another address the next time", async () => {
  isBroken = true;
  expect(await windows.openWindow("nothing", "looks")).toBeNull();
  expect(error).toHaveBeenCalledWith("ANIMAPRIME.Window.NotLoaded", expect.anything());
  await vi.waitFor(() => expect(links).toEqual([]));
  isBroken = false;
  await windows.openWindow("nothing", "looks");
  expect(links.map(({ href }) => href.split("/").at(-1))).toEqual(["looks.css?attempt=1"]);
});

it("puts the styles into every window that is popped out, once", async () => {
  detached.set("a", { window: page() });
  await windows.openWindow("nothing", "looks");
  await windows.openWindow("nothing", "looks");
  expect(links).toHaveLength(2);
});

it.each([
  ["and says nothing", (view) => view.dispatchEvent(new Event("pagehide"))],
  // Chrome tells the link that its load was broken off.
  ["and breaks off its load", (view, link) => Object.assign(view, { closed: true }) && link.onerror()],
])("does not wait for a window that is closed before or while the styles load, %s", async (_how, close) => {
  const silent = { ...page().document, head: { append: (link) => links.push(link) } };
  const popped = () => Object.assign(new EventTarget(), { document: silent, closed: false });
  // Foundry still has it in its list.
  detached.set("a", { window: Object.assign(popped(), { closed: true }) });
  const closing = popped();
  detached.set("b", { window: closing });
  await makeReady();
  const opened = vi.fn();
  void windows.openWindow("ready", "looks").then(opened);
  await vi.waitFor(() => expect(links).toHaveLength(2));
  await new Promise((resolve) => setTimeout(resolve));
  expect(opened).not.toHaveBeenCalled();
  close(closing, links[1]);
  await vi.waitFor(() => expect(opened).toHaveBeenCalledWith(expect.objectContaining({ prepare: expect.anything() })));
  expect([links.length, error.mock.calls]).toEqual([2, []]);
});

it("does not load a sheet that is only told of a change", async () => {
  const Stub = windows.sheetOnDemand("SomeSheet", "nothing", "looks");
  const sheet = new Stub();
  expect(Stub.name).toBe("SomeSheet");
  expect(await sheet.render(false, { renderContext: "updateActor" })).toBe(sheet);
  expect(links).toEqual([]);
  await sheet.render(true);
  expect(links).toHaveLength(1);
});

/** Lets the window "ready" be there, unlike all others. */
async function makeReady() {
  const Real = URL;
  const { href } = new Real("./ready-window.mjs", import.meta.url);
  vi.stubGlobal("URL", function (path, base) {
    return path.includes("/ready.mjs") ? { href } : new Real(path, base);
  });
  return import("./ready-window.mjs");
}

it("says so when the templates of a window cannot be loaded, and tries them again", async () => {
  const { state } = await makeReady();
  state.fails = 1;
  expect(await windows.openWindow("ready", "looks")).toBeNull();
  expect(error).toHaveBeenCalledWith("ANIMAPRIME.Window.NotLoaded", expect.anything());
  expect(await windows.openWindow("ready", "looks")).toHaveProperty("prepare");
  expect(error).toHaveBeenCalledOnce();
});

it("puts one sheet in its place, however often it was asked for before it was there", async () => {
  const { ReadySheet, state } = await makeReady();
  const stub = new (windows.sheetOnDemand("ReadySheet", "ready", "looks"))();
  const document = { _sheet: stub };
  Object.defineProperty(document, "sheet", { get: () => document._sheet });
  stub.document = document;
  const [first, second] = await Promise.all([stub.render(true), stub.render({ force: true })]);
  expect(first).toBeInstanceOf(ReadySheet);
  expect(second).toBe(first);
  // A file may hold several, and fetches the templates of the one that is opened.
  expect(state.opened).toBe("ReadySheet");
  // Somebody who still holds the old one gets the same.
  expect(await stub.render(true)).toBe(first);
});

it("keeps windows out of what everybody loads", () => {
  expect(file("styles/animaprime.css")).not.toMatch(/@import[^;]*windows/);
  const [, list] = file("tools/bundle.mjs").match(/const WINDOWS = \{([\s\S]*?)\n\};/);
  const names = Array.from(list.matchAll(/"([\w-]+)"/g), ([, name]) => name);
  expect(names).toEqual(expect.arrayContaining(["unit-sheets", "small-sheets", "gallery"]));
  for (const name of names) expect(file("src/animaprime.mjs")).not.toMatch(new RegExp(`from "[^"]*/${name}\\.mjs"`));
});

/** Foundry puts only the main stylesheet into the layer `system`. */
it.each(readdirSync(new URL("../../styles/windows", import.meta.url)))("has %s in our layer", (name) => {
  const rules = file(`styles/windows/${name}`)
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .trim();
  expect(rules).toMatch(/^@layer system\.animaprime\.apps \{/);
  expect(rules.match(/^\S.*$/gm)).toHaveLength(2);
});
