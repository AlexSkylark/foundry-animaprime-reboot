/** The entry point itself, with much of what it imports replaced: what it starts on a player's page and on a GM's. */
import { expect, it, vi } from "vitest";

const gm = vi.hoisted(() => ({ watchActors: vi.fn(), watchTurns: vi.fn(), gmQueries: vi.fn(() => ({})) }));
vi.mock("../../src/gm.mjs", () => gm);
vi.mock("../../src/apps/windows.mjs", () => ({ loadWindow: async () => {}, openWindow: null, sheetOnDemand: null }));
vi.mock("../../src/net/connection.mjs", () => ({ explainReload: () => {}, watchConnection: null }));
vi.mock("../../src/net/queries.mjs", async (original) => ({ ...(await original()), startAnswering: () => {} }));

// Stands for a namespace, a class and a function that makes one, whatever the modules want of Foundry as they load.
const anything = new Proxy(function () {}, {
  get: (target, key) => (key in target ? target[key] : anything),
  apply: () => anything,
});
const once = {};
const settings = { get: () => "#173e4b" };
for (const name of ["Actor", "ChatMessage", "Combat", "Combatant", "Item"]) vi.stubGlobal(name, class {});
vi.stubGlobal("foundry", anything);
vi.stubGlobal("Hooks", { once: (name, hook) => (once[name] = hook), on: () => {} });
await import("../../src/animaprime.mjs");
// Loaded before, so that the player's page would not have to wait for it.
await import("../../src/gm.mjs");

// The player first: the page keeps what it has loaded.
it("a player's page loads none of the GM's queries and starts no watch", async () => {
  vi.stubGlobal("game", { user: { isGM: false }, settings });
  once.ready();
  await new Promise((resolve) => setTimeout(resolve, 50));
  for (const spy of Object.values(gm)) expect(spy).not.toHaveBeenCalled();
});

it("a GM's page loads them and starts both watches, once each", async () => {
  vi.stubGlobal("game", { user: { isGM: true }, settings });
  once.ready();
  // Loading takes its time while all the other tests run.
  await vi.waitFor(() => expect(gm.gmQueries).toHaveBeenCalledOnce(), { timeout: 4_500 });
  expect(gm.watchActors).toHaveBeenCalledOnce();
  expect(gm.watchTurns).toHaveBeenCalledOnce();
});
