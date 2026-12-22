import { beforeEach, describe, expect, it, vi } from "vitest";

const asked = vi.hoisted(() => []);
vi.mock("../../src/net/queries.mjs", () => ({
  askGM: async (query, { combat, left }) => void asked.push([query, combat, left]),
}));
vi.mock("../../src/net/fight.mjs", () => ({ needsSettling: ({ isOut }) => isOut }));
const { watchTurns } = await import("../../src/net/turn-watch.mjs");

let hooks;
let fights;
const happen = async (name, ...args) => {
  for (const hook of hooks[name] ?? []) hook(...args);
  await Promise.resolve();
};
const GM = { id: "gm", isGM: true };
const USERS = new Map([GM, { id: "player", isGM: false }].map((user) => [user.id, user]));

/** A combatant whose token went with it, as Foundry's hook gives it. */
const combatantOf = (id, parent) => ({ parent, tokenId: "t", token: null, actor: { uuid: id } });

beforeEach(async () => {
  hooks = {};
  fights = [
    { uuid: "Combat.a", isOut: false },
    { uuid: "Combat.b", isOut: false },
  ];
  vi.stubGlobal("Hooks", { on: (name, hook) => (hooks[name] ??= []).push(hook) });
  vi.stubGlobal("game", { user: { isActiveGM: true }, users: USERS, combats: fights });
  watchTurns();
  await Promise.resolve();
  asked.length = 0;
});

describe("the watch over the turn order", () => {
  it("asks for the fights that a change has put out of step, once for changes that come together", async () => {
    fights[1].isOut = true;
    for (const hook of hooks.updateCombatant) hook();
    await happen("deleteActiveEffect");
    expect(asked).toEqual([["settleFight", "Combat.b", []]]);
  });

  it("looks after Foundry has given the token its new side, which comes after the hook", async () => {
    for (const hook of hooks.createActiveEffect) hook();
    fights[0].isOut = true;
    await Promise.resolve();
    expect(asked).toHaveLength(1);
  });

  it.each([
    ...["updateCombat", "createCombatant", "updateCombatant", "deleteToken", "deleteScene", "deleteActor"],
    ...["createActiveEffect", "updateActiveEffect", "deleteActiveEffect", "userConnected"],
  ])("looks after %s", async (name) => {
    fights[0].isOut = true;
    await happen(name);
    expect(asked).toHaveLength(1);
  });

  it("does not look when a token only moves, but when it becomes another being or gets another side", async () => {
    fights[0].isOut = true;
    await happen("updateToken", {}, { x: 5, hidden: true });
    expect(asked).toEqual([]);
    for (const changed of [{ disposition: 1 }, { actorId: "other" }, { actorLink: false }]) {
      await happen("updateToken", {}, changed);
    }
    expect(asked).toHaveLength(3);
  });

  it("tells who has left the fight, when a GM took the combatant out and not its player", async () => {
    await happen("deleteCombatant", combatantOf("Actor.hero", fights[0]), {}, "player");
    expect(asked).toEqual([]);
    fights[1].isOut = true;
    await happen("deleteCombatant", combatantOf("Actor.hero", fights[0]), {}, "gm");
    expect(asked).toEqual([
      ["settleFight", "Combat.a", ["Actor.hero"]],
      ["settleFight", "Combat.b", []],
    ]);
    // Told once.
    await happen("deleteCombatant", combatantOf("Actor.hero", fights[0]), {}, "player");
    expect(asked.slice(2)).toEqual([["settleFight", "Combat.b", []]]);
  });

  it("knows no unit for a combatant without an actor", async () => {
    await happen("deleteCombatant", { parent: fights[0], tokenId: "t", token: null, actor: null }, {}, "gm");
    expect(asked).toEqual([]);
  });

  it("is the business of the active GM alone", async () => {
    globalThis.game.user.isActiveGM = false;
    fights[0].isOut = true;
    await happen("updateCombatant");
    expect(asked).toEqual([]);
  });
});
