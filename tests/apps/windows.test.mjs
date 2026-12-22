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
  return { document };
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

it("does not load a sheet that is only told of a change", async () => {
  const Stub = windows.sheetOnDemand("SomeSheet", "nothing", "looks");
  const sheet = new Stub();
  expect(Stub.name).toBe("SomeSheet");
  expect(await sheet.render(false, { renderContext: "updateActor" })).toBe(sheet);
  expect(links).toEqual([]);
  await sheet.render(true);
  expect(links).toHaveLength(1);
});

it("keeps windows out of what everybody loads", () => {
  expect(file("styles/animaprime.css")).not.toMatch(/@import[^;]*windows/);
  const sheets = ["character-sheet", "item-sheet", "placeholder-sheet"];
  for (const name of [...sheets, "card-cost", "gallery", "hotbar-row", "options-dialog"])
    expect(file("src/animaprime.mjs")).not.toMatch(new RegExp(`from "[^"]*${name}`));
});

/** Foundry puts only the main stylesheet into the layer `system`. */
it.each(readdirSync(new URL("../../styles/windows", import.meta.url)))("has %s in our layer", (name) => {
  const rules = file(`styles/windows/${name}`)
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .trim();
  expect(rules).toMatch(/^@layer system\.animaprime\.apps \{/);
  expect(rules.match(/^\S.*$/gm)).toHaveLength(2);
});
