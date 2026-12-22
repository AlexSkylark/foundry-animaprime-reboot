import { afterEach, beforeEach, expect, it, vi } from "vitest";
import fs from "node:fs";

const getProperty = (object, path) => path.split(".").reduce((value, key) => value?.[key], object);
const TEXTS = JSON.parse(fs.readFileSync(new URL("../../lang/en.json", import.meta.url), "utf8"));
vi.stubGlobal("foundry", { utils: { getProperty } });
const { watchNumbers } = await import("../../src/net/number-notice.mjs");

let hooks;
let notices;
const users = new Map([
  ["ana", { name: "Ana" }],
  ["bob", { name: "Bob" }],
  ["gm", { name: "GM", isGM: true }],
]);
const localize = (key) => {
  const text = getProperty(TEXTS, key);
  if (!text) throw new Error(`No text for ${key}`);
  return text;
};
const makeActor = (name, data) => ({
  ...{ uuid: `Actor.${name}`, name, token: null, pack: null, system: { counter: { value: 0, name: "" } }, ...data },
});
/** What Foundry tells every client after a write, with the changed values alone. */
const change = (actor, system, user = "ana") => hooks.forEach((hook) => hook(actor, { system, _id: "x" }, {}, user));

beforeEach(() => {
  vi.useFakeTimers();
  [hooks, notices] = [[], []];
  vi.stubGlobal("Hooks", { on: (name, hook) => name === "updateActor" && hooks.push(hook) });
  vi.stubGlobal("game", { users, i18n: { localize } });
  // Foundry fills in the text itself, with every value escaped, only when it gets them apart from it.
  const info = (key, { format }) =>
    notices.push(localize(key).replace(/\{(\w+)\}/g, (_match, name) => `<${format[name]}>`));
  vi.stubGlobal("ui", { notifications: { info } });
  watchNumbers();
});
afterEach(() => {
  vi.runAllTimers();
  vi.useRealTimers();
});

it("tells who changed which number of which unit, and its new value", () => {
  change(makeActor("Hero"), { strikeDice: 4 });
  vi.advanceTimersByTime(1_000);
  expect(notices).toEqual(["<Ana> changed <Hero>: <Strike Dice 4>"]);
});

it("makes one notice of several clicks, with the last value of each number", () => {
  const hero = makeActor("Hero");
  for (const strikeDice of [1, 2, 3]) {
    change(hero, { strikeDice });
    vi.advanceTimersByTime(900);
  }
  change(hero, { health: { value: 0 } });
  expect(notices).toEqual([]);
  vi.advanceTimersByTime(1_000);
  expect(notices).toEqual(["<Ana> changed <Hero>: <Strike Dice 3, Wounds 0>"]);
  change(hero, { strikeDice: 2 });
  vi.advanceTimersByTime(1_000);
  expect(notices.at(-1)).toBe("<Ana> changed <Hero>: <Strike Dice 2>");
});

it("keeps players and units apart, and calls a copy by its token", () => {
  const token = { name: "Goblin (2)" };
  change(makeActor("Hero"), { reroll: 1 });
  change(makeActor("Hero"), { reroll: 2 }, "bob");
  change(makeActor("Goblin", { uuid: "Scene.s.Token.t.Actor.g", token }), { defense: 6 });
  vi.advanceTimersByTime(1_000);
  expect(notices).toEqual([
    "<Ana> changed <Hero>: <Rerolls 1>",
    "<Bob> changed <Hero>: <Rerolls 2>",
    "<Ana> changed <Goblin (2)>: <Defense 6>",
  ]);
});

it("knows every number, and the counter by the name the GM gave it", () => {
  const all = {
    ...{ actionDice: 1, actionDiceMax: 2, strikeDice: 3, chargeDice: 4, chargeDiceMax: 5, threatDice: 6 },
    ...{ health: { value: 7, max: 8 }, defense: 9, powerScale: -1, reroll: 11, edgeDice: 12, guardDice: 13 },
    counter: { value: 14 },
  };
  change(makeActor("Hero"), all);
  change(makeActor("Other", { system: { counter: { value: 0, name: "Cracks" } } }), {
    guardDice: 2,
    counter: { value: 3 },
  });
  vi.advanceTimersByTime(1_000);
  expect(notices).toEqual([
    "<Ana> changed <Hero>: <Focus Dice 1, Maximum focus 2, Strike Dice 3, Charge Dice 4, Maximum charge 5, Threat Dice 6, " +
      "Wounds 7, Maximum wounds 8, Defense 9, Power scale -1, Rerolls 11, Edge 12, Guard 13, Counter 14>",
    "<Ana> changed <Other>: <Guard 2, Cracks 3>",
  ]);
});

it("tells nothing of what a GM's client writes, of texts, of cards, or of a compendium", () => {
  const hero = makeActor("Hero");
  change(hero, { strikeDice: 1 }, "gm");
  change(hero, { strikeDice: 1 }, "somebody deleted");
  change(hero, { race: "Elf", counter: { name: "Cracks" }, exp: 3, enableEdit: true });
  hooks.forEach((hook) => hook(hero, { name: "Heroine", items: [] }, {}, "ana"));
  change(makeActor("Shelved", { pack: "world.shelf" }), { strikeDice: 1 });
  vi.runAllTimers();
  expect(notices).toEqual([]);
});

it("tells it once when the GM's file was loaded twice", () => {
  watchNumbers();
  change(makeActor("Hero"), { strikeDice: 4 });
  vi.runAllTimers();
  expect(notices).toHaveLength(1);
});
