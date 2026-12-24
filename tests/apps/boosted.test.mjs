import { beforeEach, describe, expect, it, vi } from "vitest";

const SIGN = "systems/animaprime-reboot/assets/icons/curly-wing.svg";
const hooks = new Map();
const drawn = [];

class FoundryToken {
  constructor(uuid) {
    this.document = { baseActor: {}, disposition: 1, actor: { uuid, type: "character" } };
    this.renderFlags = { set: vi.fn() };
  }
  async _drawEffects() {
    drawn.push("conditions");
  }
  async _drawEffect(icon) {
    drawn.push(icon);
  }
}

vi.stubGlobal("CONST", { TOKEN_DISPOSITIONS: { SECRET: -2, HOSTILE: -1, NEUTRAL: 0, FRIENDLY: 1 } });
const { boostedSign, connectTokens } = await import("../../src/apps/boosted.mjs");

let fight;
beforeEach(() => {
  hooks.clear();
  drawn.length = 0;
  fight = { system: { boosts: [{ id: "b1", unit: "Actor.hero" }] } };
  vi.stubGlobal("game", { combats: { contents: [fight] } });
  vi.stubGlobal("CONFIG", { Token: { objectClass: FoundryToken } });
  vi.stubGlobal("Hooks", { on: (event, act) => hooks.set(event, act) });
  connectTokens();
});
const tokenOf = (uuid) => new globalThis.CONFIG.Token.objectClass(uuid);

describe("the sign of an armed boost", () => {
  it("is there while the boost is, for its unit alone", () => {
    expect(boostedSign({ id: "Actor.hero" })).toEqual({ id: "boosted", icon: SIGN });
    expect(boostedSign({ id: "Actor.foe" })).toBeNull();
    fight.system.boosts = [];
    expect(boostedSign({ id: "Actor.hero" })).toBeNull();
  });

  it("stands on the token after the conditions", async () => {
    await tokenOf("Actor.hero")._drawEffects();
    expect(drawn).toEqual(["conditions", SIGN]);
    await tokenOf("Actor.foe")._drawEffects();
    expect(drawn).toEqual(["conditions", SIGN, "conditions"]);
  });

  it("is drawn again when a boost is armed or gone, and at no other change of a fight", () => {
    const token = tokenOf("Actor.hero");
    vi.stubGlobal("canvas", { ready: true, tokens: { placeables: [token] } });
    hooks.get("updateCombat")(fight, { system: { round: 2 } });
    hooks.get("updateCombat")(fight, { round: 2 });
    expect(token.renderFlags.set).not.toHaveBeenCalled();
    hooks.get("updateCombat")(fight, { system: { boosts: [] } });
    expect(token.renderFlags.set).toHaveBeenCalledWith({ redrawEffects: true });
    hooks.get("deleteCombat")(fight);
    expect(token.renderFlags.set).toHaveBeenCalledTimes(2);
    vi.stubGlobal("canvas", { ready: false });
    expect(() => hooks.get("deleteCombat")(fight)).not.toThrow();
  });
});
