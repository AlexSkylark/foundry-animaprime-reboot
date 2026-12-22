import { beforeEach, describe, expect, it, vi } from "vitest";
import { ACTOR_TYPES, SYSTEM_ID } from "../../src/config/constants.mjs";
import { prepareNew } from "../../src/documents/new-actor.mjs";
import { dispositionOf } from "../../src/rules/sides.mjs";

// That Foundry calls this once, before it writes, was seen with its own client classes: see the Result of WP-017.

const [FRIENDLY, HOSTILE] = [1, -1];
const HOVER = 30;

beforeEach(() => {
  vi.stubGlobal("CONST", { TOKEN_DISPLAY_MODES: { HOVER } });
  vi.stubGlobal("game", { system: { id: SYSTEM_ID } });
  vi.stubGlobal("foundry", {
    utils: {
      mergeObject: (own, given = {}, { insertKeys }) => {
        expect(insertKeys).toBe(false);
        return Object.fromEntries(Object.entries(own).map(([key, value]) => [key, given[key] ?? value]));
      },
    },
  });
});

/** Everything that would be written for a new actor, besides what its creator asked for. */
function create({ type = "character", pack = null, items = [], ...data } = {}) {
  const written = {};
  const actor = { type, pack, items, updateSource: (changes) => Object.assign(written, changes) };
  prepareNew(actor, { type, ...data }, dispositionOf);
  return written;
}
const card = { type: "power", isAction: true };
const trait = { type: "skill", isAction: false };

describe("the token of a new actor", () => {
  it.each([
    ["character", { displayName: HOVER, actorLink: true, disposition: FRIENDLY }],
    ["adversity", { displayName: HOVER, actorLink: false, disposition: HOSTILE }],
    ["ally", { displayName: HOVER, actorLink: true, disposition: FRIENDLY }],
    // The legacy system gave it no side, which made it hostile (WP-025).
    ["vehicle", { displayName: HOVER, actorLink: true, disposition: FRIENDLY }],
    ["goal", { displayName: HOVER, actorLink: true, disposition: FRIENDLY }],
  ])("%s", (type, prototypeToken) => {
    expect(create({ type }).prototypeToken).toEqual(prototypeToken);
  });

  it("keeps what its creator, a copy or an import brings, and nothing else of it is written again", () => {
    const given = { displayName: 0, disposition: HOSTILE, name: "Mask", texture: { src: "a.webp" } };
    const { prototypeToken } = create({ type: "ally", prototypeToken: given });
    expect(prototypeToken).toEqual({ displayName: 0, actorLink: true, disposition: HOSTILE });
  });

  it("gets the same in a compendium", () => {
    expect(create({ type: "vehicle", pack: "world.shelf" }).prototypeToken.disposition).toBe(FRIENDLY);
  });
});

describe("the mark that asks for the basic cards", () => {
  const isMarked = (options) => create(options).flags?.[SYSTEM_ID]?.isNew === true;

  it.each(ACTOR_TYPES)("%s: only for who has basic cards", (type) => {
    expect(isMarked({ type })).toBe(type !== "goal");
  });

  it("not for an actor that brings cards, though for one that has traits only", () => {
    expect(isMarked({ items: [trait, card] })).toBe(false);
    expect(isMarked({ items: [trait] })).toBe(true);
  });

  it("not inside a compendium", () => {
    expect(isMarked({ pack: "world.shelf" })).toBe(false);
  });
});
