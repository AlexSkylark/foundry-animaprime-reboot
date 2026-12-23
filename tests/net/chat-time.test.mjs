/**
 * When the cards of one write are dated. The three clocks are apart here as in Foundry: the server's time of day, that of the
 * GM's computer, and `game.time.serverTime`, which counts from the start of the world.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const MINUTE = 60_000;
/** The server's time of day. */
let now;
/** How far the GM's own clock is ahead of it. */
let skew;
/** What this page has counted since it was loaded. */
let elapsed;
let chat;
let users;
let page;
let isServed;
let asked;

const pass = (time) => {
  now += time;
  elapsed += time;
};
const load = async () => {
  vi.resetModules();
  elapsed = 50;
  for (const user of users) user.lastActivityTime = 0;
  page = await import("../../src/net/chat-time.mjs");
};
/** What the server does with messages, dating those that bring no time, and the page after it. */
const store = (cards) => {
  for (const card of cards) chat.push({ timestamp: now, ...card });
  users[0].lastActivityTime = now;
};
const creation = (...ids) => ({
  ...{ action: "create", documentName: "ChatMessage", data: ids.map((_id) => ({ _id })) },
});
const write = (...operations) => {
  page.dateCards(operations);
  store(operations.flatMap(({ data }) => data));
};
/** As the chat is after F5. */
const order = () =>
  chat
    .toSorted((a, b) => a.timestamp - b.timestamp || a._id.localeCompare(b._id))
    .map(({ _id }) => _id)
    .join("");
const timeOf = (id) => chat.find(({ _id }) => _id === id).timestamp;

beforeEach(async () => {
  now = 1_800_000_000_400;
  skew = 0;
  chat = [];
  users = [{ id: "gm" }, { id: "player" }];
  isServed = true;
  asked = [];
  vi.stubGlobal("fetch", async (address, options) => {
    asked.push([address, options.method]);
    if (!isServed) throw new TypeError("Failed to fetch");
    // Whole seconds, cut off.
    return new Response(null, { headers: { date: new Date(now).toUTCString() } });
  });
  vi.stubGlobal("game", {
    ...{ users, time: { serverTime: 1000 } },
    messages: { map: (change) => chat.map(change) },
  });
  vi.spyOn(Date, "now").mockImplementation(() => now + skew);
  vi.spyOn(performance, "now").mockImplementation(() => elapsed);
  await load();
});
afterEach(() => vi.restoreAllMocks());

describe("several cards of one write", () => {
  it.each([0, 7 * MINUTE, -7 * MINUTE])("keep their order in the chat, with the GM's clock %i ms ahead", async (by) => {
    skew = by;
    await page.askServerTime();
    store([{ _id: "a" }]);
    // Too soon after: nothing has passed on the server's clock.
    write(creation("c", "b"));
    pass(5 * MINUTE);
    write(creation("e", "d"));
    pass(1);
    store([{ _id: "0" }]);
    pass(3);
    write(creation("z", "y", "x"));
    pass(5);
    store([{ _id: "1" }]);
    expect(order()).toBe("acbed0zyx1");
    expect(now - timeOf("e")).toBeLessThan(1000);
    expect(Math.max(...chat.map(({ timestamp }) => timestamp))).toBe(now);
  });

  it("are counted over all operations, and leave other documents alone", () => {
    const effect = { action: "create", documentName: "ActiveEffect", data: [{ _id: "e" }] };
    const gone = { action: "delete", documentName: "ChatMessage", ids: ["x"] };
    const [first, second] = [creation("b"), creation("a")];
    page.dateCards([effect, first, gone, second]);
    expect(second.data[0].timestamp - first.data[0].timestamp).toBe(1);
    expect(effect.data).toEqual([{ _id: "e" }]);
  });

  it("are not needed for a single card: the server dates it", () => {
    const one = creation("a");
    page.dateCards([one]);
    expect(one.data).toEqual([{ _id: "a" }]);
  });
});

describe("after F5, before this page has written anything", () => {
  beforeEach(async () => {
    skew = 7 * MINUTE;
    store([{ _id: "a" }]);
    pass(3 * MINUTE);
    await load();
  });

  it("the server says what time it is", async () => {
    await page.askServerTime();
    expect(asked).toEqual([[expect.stringMatching(/chat-time\.mjs/), "HEAD"]]);
    pass(10 * MINUTE);
    write(creation("c", "b"));
    pass(1);
    store([{ _id: "0" }]);
    expect(order()).toBe("acb0");
    expect(now - timeOf("c")).toBeLessThan(1500);
  });

  it("the last thing a player did tells it, if the server does not", async () => {
    isServed = false;
    await page.askServerTime();
    users[1].lastActivityTime = now - 2000;
    write(creation("c", "b"));
    pass(1);
    store([{ _id: "0" }]);
    expect(order()).toBe("acb0");
    expect(now - timeOf("c")).toBeLessThan(3000);
  });

  it("the clock of this computer has to do when nothing else is known, and the order is still kept", async () => {
    isServed = false;
    skew = -7 * MINUTE;
    await page.askServerTime();
    write(creation("c", "b"));
    pass(1);
    store([{ _id: "0" }]);
    expect(order()).toBe("acb0");
  });
});

it("a message dated far ahead does not take our cards with it", async () => {
  await page.askServerTime();
  store([{ _id: "z", timestamp: now + 60 * MINUTE }]);
  write(creation("c", "b"));
  pass(1);
  store([{ _id: "0" }]);
  expect(order()).toBe("cb0z");
});
