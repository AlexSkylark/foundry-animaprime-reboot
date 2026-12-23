import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { watchDeltas } from "../../src/net/token-deltas.mjs";

let hooks;
const user = { isActiveGM: true };
const settled = () => new Promise((resolve) => setImmediate(resolve));
async function happen(name, ...args) {
  for (const hook of hooks[name]) hook(...args);
  await settled();
}

const empty = { system: {}, items: [], effects: [], flags: {} };

/** Like Foundry, a token builds the delta it does not have when it is read; only `_source` tells. */
const makeToken = (id, data = {}) => ({
  ...{ id, delta: { _id: id, ...empty } },
  _source: { _id: id, actorId: "goblin", actorLink: false, delta: null, ...data },
});
function makeScene(name, tokens, data = {}) {
  const scene = { uuid: `Scene.${name}`, pack: null, tokens, ...data };
  scene.updateEmbeddedDocuments = vi.fn(async (_type, updates) => {
    for (const { _id } of updates) tokens.find(({ id }) => id === _id)._source.delta = { _id, ...empty };
  });
  for (const token of tokens) token.parent = scene;
  return scene;
}
const given = ({ updateEmbeddedDocuments }) =>
  updateEmbeddedDocuments.mock.calls.map(([, updates]) => updates.map(({ _id }) => _id));

async function watch(...scenes) {
  vi.stubGlobal("game", { user, scenes: { contents: scenes } });
  watchDeltas();
  await settled();
}

beforeEach(() => {
  hooks = {};
  user.isActiveGM = true;
  vi.stubGlobal("Hooks", { on: (name, hook) => (hooks[name] ??= []).push(hook) });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("at the start", () => {
  it("gives an empty delta to the unlinked tokens without one, in one request for a scene", async () => {
    const scene = makeScene("old", [
      makeToken("a"),
      makeToken("missing", { delta: undefined }),
      makeToken("linked", { actorLink: true }),
      makeToken("plain", { actorId: null }),
      makeToken("own", { delta: { _id: "own", ...empty } }),
    ]);
    await watch(scene);
    const updates = [
      { _id: "a", delta: {} },
      { _id: "missing", delta: {} },
    ];
    // With a difference to look for, Foundry sends nothing at all.
    expect(scene.updateEmbeddedDocuments.mock.calls).toEqual([["Token", updates, { diff: false }]]);
  });

  it("writes nothing where nothing is missing, and nothing twice", async () => {
    const fine = makeScene("fine", [makeToken("own", { delta: { _id: "own" } }), makeToken("l", { actorLink: true })]);
    const old = makeScene("old", [makeToken("a")]);
    await watch(fine, old);
    await happen("userConnected");
    expect([given(fine), given(old)]).toEqual([[], [["a"]]]);
  });

  it("goes on after a scene that fails", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const [bad, good] = [makeScene("bad", [makeToken("a")]), makeScene("good", [makeToken("b")])];
    bad.updateEmbeddedDocuments.mockRejectedValue(new Error("No"));
    await watch(bad, good);
    expect(given(good)).toEqual([["b"]]);
    expect(warn).toHaveBeenCalledOnce();
    await happen("userConnected");
    expect(given(bad)).toEqual([["a"], ["a"]]);
  });

  it("sends every request before this page can write anything else", () => {
    const scenes = [makeScene("1", [makeToken("a")]), makeScene("2", [makeToken("b")])];
    vi.stubGlobal("game", { user, scenes: { contents: scenes } });
    watchDeltas();
    expect(scenes.map(given)).toEqual([[["a"]], [["b"]]]);
  });
});

describe("later", () => {
  it("does it for a scene that brings tokens with it, but not in a compendium", async () => {
    await watch();
    const [scene, packed] = [makeScene("new", [makeToken("a")]), makeScene("p", [makeToken("a")], { pack: "world.x" })];
    await happen("createScene", scene);
    await happen("createScene", packed);
    expect([given(scene), given(packed)]).toEqual([[["a"]], []]);
  });

  it("does it for a token that is created without one", async () => {
    const scene = makeScene("s", []);
    await watch(scene);
    const token = Object.assign(makeToken("a"), { parent: scene });
    scene.tokens.push(token);
    await happen("createToken", token);
    expect(given(scene)).toEqual([["a"]]);
  });

  it("asks once for a batch, with the first hook, and again only for what comes meanwhile", async () => {
    const batch = ["a", "b", "c"].map((id) => makeToken(id, { actorLink: true }));
    const scene = makeScene("s", [...batch]);
    await watch(scene);
    // The server takes its time.
    const store = scene.updateEmbeddedDocuments.getMockImplementation();
    let answer;
    const answered = new Promise((resolve) => (answer = resolve));
    scene.updateEmbeddedDocuments.mockImplementation(async (...args) => {
      await answered;
      return store(...args);
    });
    // Foundry changes them all before it calls a hook.
    for (const token of batch) token._source.actorLink = false;
    hooks.updateToken[0](batch[0], { actorLink: false });
    expect(given(scene)).toEqual([["a", "b", "c"]]);
    for (const token of batch.slice(1)) hooks.updateToken[0](token, { actorLink: false });
    const late = Object.assign(makeToken("d"), { parent: scene });
    scene.tokens.push(late);
    await happen("createToken", late);
    expect(given(scene)).toEqual([["a", "b", "c"], ["d"]]);
    answer();
    await settled();
    await happen("userConnected");
    expect(given(scene)).toHaveLength(2);
  });

  it("does it when a token is unlinked or gets an actor, and not when it moves", async () => {
    const [unlinked, dressed] = [makeToken("a", { actorLink: true }), makeToken("b", { actorId: null })];
    const scene = makeScene("s", [unlinked, dressed]);
    await watch(scene);
    unlinked._source.actorLink = false;
    await happen("updateToken", unlinked, { x: 100 });
    expect(given(scene)).toEqual([]);
    await happen("updateToken", unlinked, { actorLink: false });
    dressed._source.actorId = "goblin";
    await happen("updateToken", dressed, { actorId: "goblin" });
    expect(given(scene)).toEqual([["a"], ["b"]]);
  });

  it("leaves it to the active GM, and does it when this one becomes active", async () => {
    user.isActiveGM = false;
    const scene = makeScene("s", [makeToken("a")]);
    await watch(scene);
    await happen("createScene", scene);
    expect(given(scene)).toEqual([]);
    user.isActiveGM = true;
    await happen("userConnected");
    expect(given(scene)).toEqual([["a"]]);
  });
});
