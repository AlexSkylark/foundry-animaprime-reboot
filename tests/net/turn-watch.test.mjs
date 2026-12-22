import { beforeEach, describe, expect, it, vi } from "vitest";

const asked = vi.hoisted(() => []);
vi.mock("../../src/net/queries.mjs", () => ({ askGM: async (query, { combat }) => void asked.push([query, combat]) }));
const { watchTurns } = await import("../../src/net/turn-watch.mjs");

let hooks;
let fights;
const happen = async (name, ...args) => {
  for (const hook of hooks[name] ?? []) hook(...args);
  await Promise.resolve();
};

beforeEach(async () => {
  hooks = {};
  fights = [
    { uuid: "Combat.a", needsSettling: false },
    { uuid: "Combat.b", needsSettling: false },
  ];
  vi.stubGlobal("Hooks", { on: (name, hook) => (hooks[name] ??= []).push(hook) });
  vi.stubGlobal("game", { user: { isActiveGM: true }, combats: fights });
  watchTurns();
  await Promise.resolve();
  asked.length = 0;
});

describe("the watch over the turn order", () => {
  it("asks for the fights that a change has put out of step, once for changes that come together", async () => {
    fights[1].needsSettling = true;
    for (const hook of hooks.deleteCombatant) hook();
    await happen("deleteActiveEffect");
    expect(asked).toEqual([["settleFight", "Combat.b"]]);
  });

  it("looks after Foundry has given the token its new side, which comes after the hook", async () => {
    for (const hook of hooks.createActiveEffect) hook();
    fights[0].needsSettling = true;
    await Promise.resolve();
    expect(asked).toHaveLength(1);
  });

  it("does not look when a token only moves", async () => {
    fights[0].needsSettling = true;
    await happen("updateToken", {}, { x: 5, hidden: true });
    expect(asked).toEqual([]);
    await happen("updateToken", {}, { disposition: 1 });
    expect(asked).toHaveLength(1);
  });

  it("is the business of the active GM alone", async () => {
    globalThis.game.user.isActiveGM = false;
    fights[0].needsSettling = true;
    await happen("updateCombatant");
    expect(asked).toEqual([]);
  });
});
