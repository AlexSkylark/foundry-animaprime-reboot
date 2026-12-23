import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.stubGlobal("foundry", {
  abstract: { TypeDataModel: class {} },
  data: { fields: new Proxy({}, { get: () => class {} }) },
});
const { onDemand } = await import("../../src/net/on-demand.mjs");
const { QueryRefusal } = await import("../../src/net/queries.mjs");

const NOT_LOADED = { constructor: QueryRefusal, key: "ANIMAPRIME.Query.NotLoaded" };
let errors;
beforeEach(() => (errors = vi.spyOn(console, "error").mockImplementation(() => {})));
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("handlers loaded on demand", () => {
  it("are there before anything is loaded, and loaded once", async () => {
    const act = vi.fn((data, { user }) => `${data} ${user}`);
    const load = vi.fn(async () => ({ act, other: () => "other" }));
    const { handlers, preload } = onDemand(["act", "other"], load);
    expect(Object.keys(handlers)).toEqual(["act", "other"]);
    expect(load).not.toHaveBeenCalled();
    const answers = [handlers.act("a", { user: "b" }), handlers.other()];
    expect(await Promise.all(answers)).toEqual(["a b", "other"]);
    await preload();
    expect(load).toHaveBeenCalledExactlyOnceWith(0);
  });

  it("refuse when loading fails, and try anew with the next request", async () => {
    const load = vi.fn(async (attempt) => {
      if (attempt < 2) throw new TypeError("Failed to fetch");
      return { act: () => "done" };
    });
    const { handlers, preload } = onDemand(["act"], load);
    await preload();
    // Both wait for the same attempt, which counts once.
    const both = await Promise.allSettled([handlers.act(), handlers.act()]);
    for (const { reason } of both) expect(reason).toMatchObject(NOT_LOADED);
    expect(errors).toHaveBeenCalledTimes(2);
    expect(await handlers.act()).toBe("done");
    expect(load.mock.calls).toEqual([[0], [1], [2]]);
  });

  it("refuse when nothing comes, before the asker gives up", async () => {
    vi.useFakeTimers();
    const load = vi.fn(() => new Promise(() => {}));
    const { handlers } = onDemand(["act"], load);
    const refused = expect(handlers.act()).rejects.toMatchObject(NOT_LOADED);
    await vi.advanceTimersByTimeAsync(9_000);
    await refused;
    load.mockResolvedValue({ act: () => "done" });
    expect(await handlers.act()).toBe("done");
  });

  it("pass on what the handler itself throws, without loading again", async () => {
    const act = vi.fn().mockRejectedValue(new Error("Oops"));
    const load = vi.fn(async () => ({ act }));
    const { handlers } = onDemand(["act"], load);
    for (let i = 0; i < 2; i += 1) await expect(handlers.act()).rejects.toThrow("Oops");
    expect(load).toHaveBeenCalledOnce();
  });
});

it("registers every action query by name, and imports none of its code", async () => {
  const entry = readFileSync(new URL("../../src/animaprime.mjs", import.meta.url), "utf8");
  const names = /onDemand\(([^;]*), *\s*loadGmQueries/.exec(entry)[1].match(/\w+/g);
  const { gmQueries } = await import("../../src/gm.mjs");
  expect(Object.keys(gmQueries())).toEqual(names);
  expect(entry).not.toMatch(/from "\.\/(gm|rules\/index|net\/(use-action|action-logic|fight))\.mjs"/);
});

describe("the files beside gm.mjs", () => {
  it("hold every handler that gm.mjs passes on to them, and what it starts", async () => {
    const { gmQueries } = await import("../../src/gm.mjs");
    const beside = { ...(await import("../../src/gm-fights.mjs")), ...(await import("../../src/gm-actors.mjs")) };
    const names = Object.keys(gmQueries()).filter((name) => name in beside);
    expect(names).toHaveLength(10);
    for (const name of [...names, "watchTurns", "watchActors"]) expect(beside[name]).toBeTypeOf("function");
    // Imported from gm.mjs, their code would count for it.
    const code = readFileSync(new URL("../../src/gm.mjs", import.meta.url), "utf8");
    expect(code).not.toMatch(/from "\.\/(gm-|net\/(fight|turn-watch|actor-|basic-|check-|waiting-))/);
  });

  it("leave the page as it is when they do not come", async () => {
    vi.doMock("../../src/gm-fights.mjs", () => {
      throw new Error("No connection");
    });
    try {
      const { gmQueries, watchTurns } = await import("../../src/gm.mjs");
      await expect(watchTurns()).resolves.toBeUndefined();
      await expect(gmQueries().endTurn({}, {})).rejects.toMatchObject(NOT_LOADED);
      expect(errors).toHaveBeenCalledTimes(2);
    } finally {
      vi.doUnmock("../../src/gm-fights.mjs");
    }
  });

  // A page of their own for each, where nothing is loaded yet.
  it("have what is rolled again, committed and checked, and hand it over before anybody asks", async () => {
    vi.resetModules();
    const files = ["action-logic", "waiting-logic", "check-logic"].map((name) => `../../src/net/${name}.mjs`);
    const [playing, waiting, checking] = await Promise.all(files.map((file) => import(file)));
    const { gmQueries } = await import("../../src/gm.mjs");
    const owner = { type: "character", unit: "Token.a", pools: { reroll: 0 } };
    expect(() => playing.prepareLuckRoll({ owner })).toThrow(TypeError);
    gmQueries();
    await vi.waitFor(() => expect(playing.prepareLuckRoll({ owner })).toHaveProperty("roll"));
    const { roll } = playing.prepareSkillCheck({ owner, skill: null, difficulty: 3, help: true });
    expect(roll.dice).toEqual(checking.prepareSkillCheck({ owner, skill: null, difficulty: 3, help: true }).roll.dice);
    expect(playing.prepareReroll({ owner })).toEqual(waiting.prepareReroll({ owner }));
    const card = { type: "skill", system: { state: "pending" }, owner: null, targets: [] };
    expect(playing.commitCard(card)).toEqual(waiting.commitCard(card));
  });

  it("let a card be played while those for later do not come, and load them anew", async () => {
    vi.resetModules();
    vi.doMock("../../src/gm-later.mjs", () => {
      throw new Error("No connection");
    });
    vi.stubGlobal("game", { messages: new Map(), documentIndex: null });
    vi.stubGlobal("foundry", { ...globalThis.foundry, utils: { fromUuidSync: () => null, parseUuid: () => null } });
    try {
      const { gmQueries } = await import("../../src/gm.mjs");
      const { useAction, rerollCard } = gmQueries();
      const ask = (handler) => handler({}, { user: {}, requestId: "id" });
      const both = await Promise.allSettled([ask(useAction), ask(rerollCard)]);
      // The first got as far as looking for what was asked about.
      expect(both.map(({ reason }) => reason.key)).toEqual(["ANIMAPRIME.Query.NotFound", NOT_LOADED.key]);
      expect(errors).toHaveBeenCalledOnce();
      await expect(ask(rerollCard)).rejects.toMatchObject({ key: "ANIMAPRIME.Query.NotFound" });
    } finally {
      vi.doUnmock("../../src/gm-later.mjs");
    }
  });
});
