import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SYSTEM_ID } from "../../src/config/constants.mjs";

const asked = vi.hoisted(() => ({ list: [], fails: false }));
vi.mock("../../src/net/queries.mjs", () => ({
  askGM: async (query, { actor, from }) => {
    asked.list.push(from === undefined ? [query, actor] : [query, actor, from]);
    if (asked.fails) throw new Error("No answer");
  },
}));
const watchNumbers = vi.hoisted(() => vi.fn());
vi.mock("../../src/net/gm-only-watch.mjs", () => ({ watchGMOnly: () => {} }));
vi.mock("../../src/net/token-deltas.mjs", () => ({
  watchDeltas: () => asked.list.push(["deltas", Object.keys(hooks)]),
}));
vi.mock("../../src/net/number-notice.mjs", () => ({ watchNumbers }));
vi.mock("../../src/net/neutral-watch.mjs", () => ({ watchNeutral: () => {} }));
const { watchActors } = await import("../../src/net/actor-watch.mjs");

let hooks;
const settled = () => new Promise((resolve) => setImmediate(resolve));
async function happen(name, ...args) {
  for (const hook of hooks[name]) hook(...args);
  await settled();
}
const user = { isActiveGM: true };
const unmarked = { type: "maneuver", system: { basic: true, basicManeuver: false } };
const marked = { type: "maneuver", system: { basic: true, basicManeuver: true } };

const makeActor = (name, { isNew, items = [], ...data } = {}) => ({
  ...{ uuid: `Actor.${name}`, name, token: null, pack: null, items },
  ...{ flags: isNew ? { [SYSTEM_ID]: { isNew } } : {}, ...data },
});
function makeCopy(name, baseActor, delta) {
  const token = { uuid: `Token.${name}`, actorLink: false, baseActor, _source: { delta } };
  token.actor = makeActor(delta?.name ?? baseActor.name, { uuid: `Token.${name}.Actor`, token });
  return token;
}

async function watch({ actors = [], tokens = [] } = {}) {
  vi.stubGlobal("game", { user, actors, model: { Actor: { npc: {} } }, scenes: { contents: [{ tokens }] } });
  watchActors();
  await settled();
  // Whatever it asks for may change an actor, and the first change is the one that would be lost. The same for what others
  // do on hearing of a new token: hooks run in the order they came in.
  expect(asked.list.shift()).toEqual(["deltas", []]);
  return asked.list.splice(0);
}

beforeEach(() => {
  hooks = {};
  asked.list.length = 0;
  Object.assign(asked, { fails: false });
  user.isActiveGM = true;
  vi.stubGlobal("Hooks", { on: (name, hook) => (hooks[name] ??= []).push(hook) });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("at the start", () => {
  it("asks for what was left while no GM was there: new actors, unmarked cards, those of copies too", async () => {
    const goblin = makeActor("goblin", { items: [marked] });
    const list = await watch({
      actors: [makeActor("new", { isNew: true }), goblin, makeActor("old", { items: [unmarked] })],
      tokens: [
        makeCopy("a", goblin, { items: [unmarked] }),
        makeCopy("b", goblin, { items: [marked, { _id: "x", _tombstone: true }] }),
        makeCopy("c", goblin),
        makeCopy("orphan", null, { name: "x", items: [unmarked] }),
        { ...makeCopy("linked", goblin, { items: [unmarked] }), actorLink: true },
      ],
    });
    expect(list).toEqual([
      ["settleActor", "Actor.new"],
      ["settleActor", "Actor.old"],
      ["settleActor", "Token.a.Actor"],
    ]);
  });

  it("goes on after one that fails", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    asked.fails = true;
    const list = await watch({ actors: [makeActor("a", { isNew: true }), makeActor("b", { isNew: true })] });
    expect(list).toHaveLength(2);
    expect(warn).toHaveBeenCalledTimes(2);
  });

  it("is the business of the active GM; another one takes over when that one leaves", async () => {
    user.isActiveGM = false;
    expect(await watch({ actors: [makeActor("a", { isNew: true })] })).toEqual([]);
    user.isActiveGM = true;
    await happen("userConnected");
    expect(asked.list).toEqual([["settleActor", "Actor.a"]]);
  });
});

it("watches the numbers that players change, too", async () => {
  watchNumbers.mockClear();
  await watch();
  expect(watchNumbers).toHaveBeenCalledOnce();
});

describe("afterwards", () => {
  it("asks for an actor that is created new, not for others, nor in a compendium", async () => {
    await watch();
    await happen("createActor", makeActor("full", { items: [marked] }));
    await happen("createActor", makeActor("shelved", { isNew: true, pack: "world.shelf" }));
    await happen("createActor", makeActor("new", { isNew: true }));
    expect(asked.list).toEqual([["settleActor", "Actor.new"]]);
  });

  it("asks for an actor that is given an unmarked card", async () => {
    await watch();
    const actor = makeActor("a");
    await happen("createItem", { ...marked, actor });
    await happen("createItem", { ...unmarked, actor: null });
    await happen("createItem", { ...unmarked, actor, pack: "world.shelf" });
    await happen("createItem", { ...unmarked, actor });
    expect(asked.list).toEqual([["settleActor", "Actor.a"]]);
  });

  it("leaves both to the active GM", async () => {
    await watch();
    user.isActiveGM = false;
    await happen("createActor", makeActor("new", { isNew: true }));
    await happen("createItem", { ...unmarked, actor: makeActor("a") });
    expect(asked.list).toEqual([]);
  });
});

describe("a rename", () => {
  const rename = (actor, name) => happen("updateActor", Object.assign(actor, { name }), { name });

  it("is passed on with the name before, each time", async () => {
    const goblin = makeActor("Goblin");
    await watch({ actors: [goblin] });
    await rename(goblin, "Orc");
    await rename(goblin, "Troll");
    const late = makeActor("Late");
    await happen("createActor", late);
    await rename(late, "Later");
    expect(asked.list).toEqual([
      ["renameTokens", "Actor.Goblin", "Goblin"],
      ["renameTokens", "Actor.Goblin", "Orc"],
      ["renameTokens", "Actor.Late", "Late"],
    ]);
  });

  it("of a copy knows the name it had: its own, or that of its base actor", async () => {
    const goblin = makeActor("Goblin");
    const [plain, own] = [makeCopy("a", goblin), makeCopy("b", goblin, { name: "Boss" })];
    await watch({ actors: [goblin], tokens: [plain, own] });
    await rename(plain.actor, "Zed");
    await rename(own.actor, "Big Boss");
    await rename(plain.actor, "Moe");
    expect(asked.list).toEqual([
      ["renameTokens", "Token.a.Actor", "Goblin"],
      ["renameTokens", "Token.b.Actor", "Boss"],
      ["renameTokens", "Token.a.Actor", "Zed"],
    ]);
  });

  it("of a copy knows a name it got later: as its token was placed, or as its base actor was renamed", async () => {
    const goblin = makeActor("Goblin");
    await watch({ actors: [goblin] });
    const token = makeCopy("a", goblin, { name: "Goblin (2)" });
    await happen("createToken", token);
    await rename(token.actor, "Zed");
    token._source.delta.name = "Zed the Orc";
    await happen("updateToken", token, { delta: { name: "Zed the Orc" } });
    await rename(token.actor, "Moe");
    const linked = { ...makeCopy("b", goblin, { name: "Old" }), actorLink: true };
    await happen("createToken", linked);
    await rename(goblin, "Orc");
    expect(asked.list).toEqual([
      ["renameTokens", "Token.a.Actor", "Goblin (2)"],
      ["renameTokens", "Token.a.Actor", "Zed the Orc"],
      ["renameTokens", "Actor.Goblin", "Goblin"],
    ]);
  });

  it("of a copy whose own name was taken away knows that of its base actor", async () => {
    const goblin = makeActor("Goblin");
    const token = makeCopy("a", goblin, { name: "Boss" });
    await watch({ actors: [goblin], tokens: [token] });
    token._source.delta = {};
    await happen("updateToken", token, {});
    await rename(token.actor, "Zed");
    expect(asked.list).toEqual([["renameTokens", "Token.a.Actor", "Goblin"]]);
  });

  it("of a copy without a name of its own knows the present name of its base actor", async () => {
    const goblin = makeActor("Goblin");
    const { actor } = makeCopy("a", goblin);
    await watch({ actors: [goblin] });
    await happen("updateActor", actor, { system: { threatDice: 1 } });
    await rename(goblin, "Orc");
    await rename(actor, "Zed");
    expect(asked.list.at(-1)).toEqual(["renameTokens", "Token.a.Actor", "Orc"]);
  });

  it("of a copy whose base actor is gone is not passed on when nobody knows the old name", async () => {
    await watch();
    await rename(makeCopy("a", null, { name: "Zed" }).actor, "Moe");
    expect(asked.list).toEqual([]);
  });

  it("is remembered, though not acted on, by a GM who is not the active one", async () => {
    const goblin = makeActor("Goblin");
    await watch({ actors: [goblin] });
    user.isActiveGM = false;
    await rename(goblin, "Orc");
    user.isActiveGM = true;
    await rename(goblin, "Troll");
    expect(asked.list).toEqual([["renameTokens", "Actor.Goblin", "Orc"]]);
  });

  it("is none when something else changes, when the name is the same, or in a compendium", async () => {
    const goblin = makeActor("Goblin");
    await watch({ actors: [goblin] });
    await happen("updateActor", goblin, { system: { defense: 6 } });
    await rename(goblin, "Goblin");
    const shelved = makeActor("Shelved", { pack: "world.shelf" });
    await rename(shelved, "X");
    await rename(shelved, "Y");
    expect(asked.list).toEqual([]);
  });
});
