import { beforeEach, describe, expect, it, vi } from "vitest";

const asked = vi.hoisted(() => []);
vi.mock("../../src/net/queries.mjs", () => ({
  askGM: async (query, { combat, touched }) => void asked.push([query, combat, touched]),
}));
vi.mock("../../src/net/fight.mjs", () => ({
  needsSettling: ({ isOut }) => isOut,
  // Who comes in without a GM: here whose id says so. The rule is in rules/roster.test.mjs.
  rosterOf: ({ system: { members }, combatants }) => ({
    members: [...members, ...combatants.map(({ token }) => token.actor.uuid).filter((id) => id.includes("late"))],
  }),
}));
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
const actorOf = (id, type = "character") => ({ uuid: id, type, name: id });
const tokenOf = (actor, name = "Zed") => ({ actor, baseActor: actor, name, disposition: 1 });
const isIn = (fight, token) => {
  const combatant = { parent: fight, tokenId: "t", token };
  fight.combatants.push(combatant);
  return combatant;
};
const byPlayer = [{}, "player"];
const byGM = [{}, "gm"];
let warnings;

beforeEach(async () => {
  hooks = {};
  fights = [
    { uuid: "Combat.a", isOut: false, combatants: [], system: { hasBegun: true, members: ["Actor.hero"] } },
    { uuid: "Combat.b", isOut: false, combatants: [], system: { hasBegun: false, members: [] } },
  ];
  // Foundry's collection is iterable and has its documents in `contents` too.
  fights.contents = fights;
  warnings = [];
  vi.stubGlobal("ui", { notifications: { warn: (text) => warnings.push(text) } });
  vi.stubGlobal("Hooks", { on: (name, hook) => (hooks[name] ??= []).push(hook) });
  vi.stubGlobal("game", {
    user: { isActiveGM: true },
    users: USERS,
    combats: fights,
    i18n: { localize: (key, { name }) => `${key} ${name}` },
  });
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
    ...["updateCombat", "deleteCombat", "updateCombatant", "deleteToken", "deleteScene", "deleteActor"],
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
      await happen("updateToken", {}, changed, ...byPlayer);
    }
    expect(asked).toHaveLength(3);
  });

  it("tells who a GM has added to a fight, or made another being", async () => {
    const token = tokenOf(actorOf("Actor.late"));
    await happen("createCombatant", isIn(fights[0], token), ...byGM);
    expect(asked).toEqual([["settleFight", "Combat.a", ["Actor.late"]]]);
    isIn(fights[0], tokenOf(actorOf("Actor.other")));
    isIn(fights[1], token);
    token.actor = actorOf("Scene.s.Token.t.Actor.late");
    await happen("updateToken", token, { actorLink: false }, ...byGM);
    await happen("updateToken", token, { disposition: 1 }, ...byGM);
    expect(asked.slice(1)).toEqual([
      ["settleFight", "Combat.a", ["Scene.s.Token.t.Actor.late"]],
      ["settleFight", "Combat.b", ["Scene.s.Token.t.Actor.late"]],
    ]);
    expect(warnings).toEqual([]);
  });

  it("tells the GM of who takes no part, when a player has added or changed them", async () => {
    const token = tokenOf(actorOf("Actor.hero"), "H1");
    // A member that comes back, a goal, a fight that has not begun.
    await happen("createCombatant", isIn(fights[0], token), ...byPlayer);
    await happen("createCombatant", isIn(fights[0], tokenOf(actorOf("Actor.goal", "goal"))), ...byPlayer);
    await happen("createCombatant", isIn(fights[1], tokenOf(actorOf("Actor.other"))), ...byPlayer);
    await happen("createCombatant", isIn(fights[0], tokenOf(actorOf("Actor.late"))), ...byPlayer);
    expect(warnings).toEqual([]);
    token.actor = actorOf("Scene.s.Token.t.Actor.hero");
    await happen("updateToken", token, { actorLink: false }, ...byPlayer);
    await happen("createCombatant", isIn(fights[0], tokenOf(actorOf("Actor.busy"), "Busy")), ...byPlayer);
    expect(warnings).toEqual(["H1", "Busy"].map((name) => `ANIMAPRIME.Turn.NotLetIn ${name}`));
    expect(asked).toEqual([]);
  });

  it("remembers nothing on the page of a GM who is not the active one", async () => {
    globalThis.game.user.isActiveGM = false;
    await happen("deleteCombatant", combatantOf("Actor.hero", fights[0]), ...byGM);
    await happen("createCombatant", isIn(fights[0], tokenOf(actorOf("Actor.late"))), ...byGM);
    await happen("createCombatant", isIn(fights[0], tokenOf(actorOf("Actor.busy"))), ...byPlayer);
    globalThis.game.user.isActiveGM = true;
    await happen("userConnected");
    expect([asked, warnings]).toEqual([[], []]);
  });

  it("tells who has left the fight, when a GM took the combatant out and not its player", async () => {
    await happen("deleteCombatant", combatantOf("Actor.hero", fights[0]), ...byPlayer);
    expect(asked).toEqual([]);
    fights[1].isOut = true;
    await happen("deleteCombatant", combatantOf("Actor.hero", fights[0]), ...byGM);
    expect(asked).toEqual([
      ["settleFight", "Combat.a", ["Actor.hero"]],
      ["settleFight", "Combat.b", []],
    ]);
    // Told once.
    await happen("deleteCombatant", combatantOf("Actor.hero", fights[0]), ...byPlayer);
    expect(asked.slice(2)).toEqual([["settleFight", "Combat.b", []]]);
  });

  it("knows no unit for a combatant without an actor", async () => {
    const nobody = { parent: fights[0], tokenId: "t", token: null, actor: null };
    for (const hook of ["createCombatant", "deleteCombatant"]) await happen(hook, nobody, ...byGM);
    expect(asked).toEqual([]);
  });

  it("is the business of the active GM alone", async () => {
    globalThis.game.user.isActiveGM = false;
    fights[0].isOut = true;
    await happen("updateCombatant");
    expect(asked).toEqual([]);
  });
});
