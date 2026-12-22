import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createHeartbeat,
  createQueue,
  createRepeatGuard,
  groupUpdates,
  isRequestId,
  mayReload,
  whatToDoWithoutLogin,
  withDeadline,
} from "../../src/net/logic.mjs";

/** A promise settled from outside. */
const deferred = () => Promise.withResolvers();
/** Let every already-settled promise run its callbacks. */
const settle = () => new Promise((resolve) => setImmediate(resolve));

describe("isRequestId", () => {
  it("accepts what Foundry's randomID makes", () => {
    expect(isRequestId("aB3dE6gH9jK2mN5p")).toBe(true);
  });

  it.each([
    undefined,
    null,
    1234567890123456,
    "",
    "short",
    "aB3dE6gH9jK2mN5pX",
    "aB3dE6gH9jK2mN5.",
    "aB3dE6gH9jK2mN5_",
    ["aB3dE6gH9jK2mN5p"],
  ])("rejects %j", (value) => {
    expect(isRequestId(value)).toBe(false);
  });
});

describe("createQueue", () => {
  it("starts a task only when the previous one has finished", async () => {
    const enqueue = createQueue();
    const log = [];
    const gate = deferred();
    const first = enqueue(async () => {
      log.push("first starts");
      await gate.promise;
      log.push("first ends");
      return 1;
    });
    const second = enqueue(() => {
      log.push("second");
      return 2;
    });

    await settle();
    expect(log).toEqual(["first starts"]);
    gate.resolve();
    expect(await Promise.all([first, second])).toEqual([1, 2]);
    expect(log).toEqual(["first starts", "first ends", "second"]);
  });

  it("goes on after a task that rejects and one that throws, and reports each failure to its own caller", async () => {
    const enqueue = createQueue();
    const rejects = enqueue(() => Promise.reject(new Error("rejected")));
    const throws = enqueue(() => {
      throw new Error("thrown");
    });
    const works = enqueue(() => "done");

    await expect(rejects).rejects.toThrow("rejected");
    await expect(throws).rejects.toThrow("thrown");
    expect(await works).toBe("done");
  });

  it("runs a task added while another is running after it", async () => {
    const enqueue = createQueue();
    const log = [];
    let inner;
    await enqueue(async () => {
      inner = enqueue(() => log.push("inner"));
      await settle();
      log.push("outer");
    });
    await inner;
    expect(log).toEqual(["outer", "inner"]);
  });
});

describe("createRepeatGuard", () => {
  it("runs a key once and gives every repeat the same answer", async () => {
    const once = createRepeatGuard(10);
    let runs = 0;
    const task = async () => ++runs;
    expect(await once("user", "a", task)).toBe(1);
    expect(await once("user", "a", task)).toBe(1);
    expect(await once("user", "b", task)).toBe(2);
    expect(runs).toBe(2);
  });

  it("recognises a repeat that arrives while the first is still running", async () => {
    const once = createRepeatGuard(10);
    const gate = deferred();
    let runs = 0;
    const task = () => {
      runs++;
      return gate.promise;
    };
    const answers = [once("user", "a", task), once("user", "a", task)];
    gate.resolve("applied");
    expect(await Promise.all(answers)).toEqual(["applied", "applied"]);
    expect(runs).toBe(1);
  });

  it("does not run a failed request again", async () => {
    const once = createRepeatGuard(10);
    let runs = 0;
    const task = async () => {
      runs++;
      throw new Error("half done");
    };
    await expect(once("user", "a", task)).rejects.toThrow("half done");
    await expect(once("user", "a", task)).rejects.toThrow("half done");
    expect(runs).toBe(1);
  });

  it("forgets the key that finished first beyond its limit, and only that one", async () => {
    const once = createRepeatGuard(2);
    const runs = [];
    const ask = (key) => once("user", key, async () => runs.push(key));
    for (const key of ["a", "b", "c", "b", "c", "a"]) await ask(key);
    expect(runs).toEqual(["a", "b", "c", "a"]);
  });

  it("does not let one user push out or take another user's answers", async () => {
    const once = createRepeatGuard(2);
    expect(await once("victim", "a", async () => "first")).toBe("first");
    for (let i = 0; i < 10; i++) await once("flooder", `x${i}`, async () => i);
    expect(await once("flooder", "a", async () => "flooder's own")).toBe("flooder's own");
    expect(await once("victim", "a", async () => "again")).toBe("first");
  });

  it("never forgets a request that is still running", async () => {
    const once = createRepeatGuard(1);
    const gate = deferred();
    const running = once("user", "slow", () => gate.promise);
    for (const key of ["a", "b", "c"]) await once("user", key, async () => key);
    const repeat = once("user", "slow", async () => "ran twice");
    gate.resolve("ran once");
    expect(await Promise.all([running, repeat])).toEqual(["ran once", "ran once"]);
  });
});

describe("withDeadline", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());
  const late = new Error("late");

  it("passes on a result or a failure that comes in time, and leaves no timer behind", async () => {
    await expect(withDeadline(Promise.resolve(1), 100, late)).resolves.toBe(1);
    await expect(withDeadline(Promise.reject(new Error("failed")), 100, late)).rejects.toThrow("failed");
    expect(vi.getTimerCount()).toBe(0);
  });

  it("rejects with the given error once the time is up, not before", async () => {
    const outcome = vi.fn();
    withDeadline(new Promise(() => {}), 100, late).catch(outcome);
    await vi.advanceTimersByTimeAsync(99);
    expect(outcome).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(outcome).toHaveBeenCalledExactlyOnceWith(late);
  });

  it("lets the queue go on past a task that never settles", async () => {
    const enqueue = createQueue();
    const stuck = enqueue(() => withDeadline(new Promise(() => {}), 100, late));
    const next = enqueue(() => "next");
    const failure = expect(stuck).rejects.toBe(late);
    await vi.advanceTimersByTimeAsync(100);
    await failure;
    expect(await next).toBe("next");
  });
});

describe("createHeartbeat", () => {
  it("calls the connection dead after that many unanswered questions in a row, each given a full period", () => {
    const heart = createHeartbeat(2);
    expect([heart.beat(), heart.beat(), heart.beat()]).toEqual(["ask", "ask", "dead"]);
  });

  it("starts again at any sign of life, however late", () => {
    const heart = createHeartbeat(2);
    heart.beat();
    heart.beat();
    expect(heart.unanswered).toBe(2);
    heart.showsLife();
    expect(heart.unanswered).toBe(0);
    expect([heart.beat(), heart.beat(), heart.beat()]).toEqual(["ask", "ask", "dead"]);
  });

  it("counts a shrinking upload as a sign of life, and nothing else about it", () => {
    const heart = createHeartbeat(2);
    const beats = (...bytes) => bytes.map((toSend) => heart.beat(toSend));
    expect(beats(0, 900, 800, 700, 100, 0)).toEqual(["ask", "ask", "ask", "ask", "ask", "ask"]);
    expect(beats(0, 0)).toEqual(["ask", "dead"]);
    expect(beats(500, 500, 500)).toEqual(["ask", "ask", "dead"]);
    expect(beats(600, 700, 800)).toEqual(["ask", "ask", "dead"]);
  });

  it("gives the next connection a fresh start", () => {
    const heart = createHeartbeat(1);
    expect([heart.beat(), heart.beat(), heart.beat(), heart.beat()]).toEqual(["ask", "dead", "ask", "dead"]);
  });
});

describe("mayReload", () => {
  const rule = { limit: 2, within: 1000 };

  it("allows a reload until the limit is reached within the time", () => {
    expect(mayReload([], 5000, rule)).toBe(true);
    expect(mayReload([4500], 5000, rule)).toBe(true);
    expect(mayReload([4500, 4900], 5000, rule)).toBe(false);
  });

  it("forgets reloads older than that", () => {
    expect(mayReload([4000, 4900], 5000, rule)).toBe(true);
    expect(mayReload([4001, 4900], 5000, rule)).toBe(false);
  });
});

describe("whatToDoWithoutLogin", () => {
  const nobody = { userId: null };
  const decide = (session, isWorldReady, wasWorldReady = false) =>
    whatToDoWithoutLogin({ session, userId: "me", isWorldReady, wasWorldReady });

  it.each([[nobody], [{ userId: "other" }]])("waits while no world is running: %j", (session) => {
    expect(decide(session, false)).toBe("wait");
    expect(decide(session, false, true)).toBe("wait");
  });

  it("connects anew once the world is running, because the login is only assigned then", () => {
    expect(decide(nobody, true)).toBe("reconnect");
  });

  it("believes that the login ended when the world was running before that connection too", () => {
    expect(decide(nobody, true, true)).toBe("reload");
  });

  it("needs no second connection when somebody else is logged in", () => {
    expect(decide({ userId: "other" }, true)).toBe("reload");
  });

  it("does nothing when a late answer finds the login back", () => {
    for (const isWorldReady of [true, false]) expect(decide({ userId: "me" }, isWorldReady, true)).toBe("none");
  });
});

describe("groupUpdates", () => {
  const combat = { uuid: "Combat.c1", id: "c1", documentName: "Combat", parent: null };
  const actor = (id) => ({ uuid: `Actor.${id}`, id, documentName: "Actor", parent: null });
  const combatant = (id, parent = combat) => ({
    uuid: `${parent.uuid}.Combatant.${id}`,
    id,
    documentName: "Combatant",
    parent,
  });

  it("merges the changes to one document into one update", () => {
    const operations = groupUpdates([
      { document: actor("a"), update: { "system.threatDice": 3 } },
      { document: actor("a"), update: { "system.charge": 0, "system.threatDice": 3 } },
    ]);
    expect(operations).toEqual([
      {
        action: "update",
        documentName: "Actor",
        parent: null,
        updates: [{ _id: "a", "system.threatDice": 3, "system.charge": 0 }],
      },
    ]);
  });

  it("makes one operation per document type and parent", () => {
    const other = { ...combat, uuid: "Combat.c2", id: "c2" };
    const operations = groupUpdates([
      { document: actor("a"), update: { "system.threatDice": 1 } },
      { document: combatant("x"), update: { defeated: true } },
      { document: actor("b"), update: { "system.threatDice": 2 } },
      { document: combatant("y"), update: { defeated: true } },
      { document: combatant("z", other), update: { defeated: true } },
    ]);
    expect(operations.map((o) => [o.documentName, o.parent, o.updates.map((u) => u._id)])).toEqual([
      ["Actor", null, ["a", "b"]],
      ["Combatant", combat, ["x", "y"]],
      ["Combatant", other, ["z"]],
    ]);
  });

  it("keeps types without a parent apart, whether the parent is null or missing", () => {
    const operations = groupUpdates([
      { document: actor("a"), update: { name: "A" } },
      { document: { uuid: "Item.i", id: "i", documentName: "Item" }, update: { name: "I" } },
      { document: { uuid: "Actor.b", id: "b", documentName: "Actor" }, update: { name: "B" } },
    ]);
    expect(operations).toEqual([
      {
        action: "update",
        documentName: "Actor",
        parent: null,
        updates: [
          { _id: "a", name: "A" },
          { _id: "b", name: "B" },
        ],
      },
      { action: "update", documentName: "Item", parent: null, updates: [{ _id: "i", name: "I" }] },
    ]);
  });

  it("keeps two unlinked tokens of the same actor apart", () => {
    const synthetic = (token) => {
      const parent = { uuid: `Scene.s.Token.${token}`, id: token, documentName: "Token" };
      return { uuid: `${parent.uuid}.Actor.a`, id: "a", documentName: "Actor", parent };
    };
    const operations = groupUpdates([
      { document: synthetic("t1"), update: { "system.threatDice": 1 } },
      { document: synthetic("t2"), update: { "system.threatDice": 2 } },
    ]);
    expect(operations.map((o) => o.updates)).toEqual([
      [{ _id: "a", "system.threatDice": 1 }],
      [{ _id: "a", "system.threatDice": 2 }],
    ]);
  });

  it.each([
    ["the same field", { "system.threatDice": 1 }, { "system.threatDice": 2 }],
    ["the same field, as number and text", { "system.threatDice": 1 }, { "system.threatDice": "1" }],
    ["a field inside an earlier one", { "system.health": { value: 1 } }, { "system.health.value": 2 }],
    ["a field around an earlier one", { "system.health.value": 2 }, { "system.health": { value: 1 } }],
  ])("refuses two values for %s", (_case, first, second) => {
    const changes = [first, second].map((update) => ({ document: actor("a"), update }));
    expect(() => groupUpdates(changes)).toThrow("Actor.a");
  });

  it("does not take a longer name for a nested field, in either order", () => {
    const changes = [
      { "system.threat": 1 },
      { "system.threatDice": 2 },
      { "system.charge": 3 },
      { "system.char": 4 },
    ].map((update) => ({
      document: actor("a"),
      update,
    }));
    expect(groupUpdates(changes)[0].updates).toHaveLength(1);
  });

  it("never lets an update choose another document, and leaves empty ones out", () => {
    const operations = groupUpdates([
      { document: actor("a"), update: { _id: "b", name: "A" } },
      { document: actor("c"), update: {} },
    ]);
    expect(operations).toHaveLength(1);
    expect(operations[0].updates).toEqual([{ _id: "a", name: "A" }]);
  });
});
