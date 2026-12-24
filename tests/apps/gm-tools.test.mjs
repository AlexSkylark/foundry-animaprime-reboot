import { beforeEach, expect, it, vi } from "vitest";
import { FakeWindow, fakeFoundry, settled } from "./fake-window.mjs";
import { sayIn } from "./language.mjs";

vi.stubGlobal("foundry", fakeFoundry());
Object.assign((globalThis.foundry.utils ??= {}), { randomID: () => "r" });
const askGM = vi.fn(async () => ({ notices: [] }));
vi.mock("../../src/net/queries.mjs", () => ({ askGM: (...query) => askGM(...query), QueryError: class {} }));
const { changeCard, changeQuestion } = await import("../../src/apps/change-card.mjs");
const { rollFree } = await import("../../src/apps/free-roll.mjs");

const system = { cost: 2, roll: "2d", sdl: 3, targets: 1 };
const slash = { name: "Slash", img: "s.webp", type: "strike", system };
let typed;
let fight;
const warn = vi.fn();
beforeEach(() => {
  askGM.mockClear();
  fight = { system: { hasBegun: true, members: ["Actor.a"], once: [] } };
  vi.stubGlobal("game", { i18n: { localize: sayIn("en") }, combats: { contents: [fight] } });
  vi.stubGlobal("ui", { notifications: { warn, info: vi.fn() } });
  vi.stubGlobal(
    "FormData",
    class {
      [Symbol.iterator] = () => Object.entries(typed)[Symbol.iterator]();
    },
  );
});

it("asks for each number the card has, with what is on the sheet beside it", () => {
  const { body } = changeQuestion(slash, { cost: 0 });
  const [{ fields }] = body.rows;
  expect(fields.map(({ name, value, label }) => [name, value, /\((.*)\)$/.exec(label)[1]])).toEqual([
    ...[
      ["cost", "0", "2"],
      ["roll", "2d", "2d"],
    ],
    ...[
      ["sdl", "3", "3"],
      ["targets", "1", "1"],
    ],
  ]);
  expect(changeQuestion({ ...slash, type: "power", system: { cost: 1 } }).body.rows[0].fields).toHaveLength(1);
});

it("reads an empty field as on the card, and says which ones make no sense", () => {
  const { read } = changeQuestion(slash);
  expect(read({ cost: " ", roll: "3d", sdl: "3", targets: "4" })).toEqual({ answer: { roll: "3d", targets: 4 } });
  expect(read({ cost: "-1", roll: "3", sdl: "3", targets: "1" }).refusal).toMatch(/cost.*roll/i);
});

const item = { ...slash, uuid: "Actor.a.Item.s", actor: { uuid: "Actor.a" }, _source: { system } };

it("stays open with what is wrong, then sends the change", async () => {
  changeCard(item);
  await settled();
  typed = { cost: "x", roll: "2d", sdl: "3", targets: "1" };
  await FakeWindow.last.submit();
  expect(FakeWindow.last.drawn.refusal.text).toBeTruthy();
  typed.cost = "0";
  await FakeWindow.last.submit();
  expect(askGM.mock.lastCall.slice(0, 2)).toEqual(["changeCard", { item: item.uuid, change: { cost: 0 } }]);
});

it("does not ask outside a running fight", async () => {
  fight.system.members = [];
  await changeCard(item);
  expect(warn).toHaveBeenCalledOnce();
  expect(askGM).not.toHaveBeenCalled();
});

it("rolls for whom the GM names, and remembers it", async () => {
  rollFree();
  await settled();
  typed = { who: " Guard ", what: "Listen", dice: "0", difficulty: "4", isSecret: "on" };
  await FakeWindow.last.submit();
  expect(askGM).not.toHaveBeenCalled();
  typed.dice = "3";
  await FakeWindow.last.submit();
  const roll = { who: "Guard", name: "Listen", dice: 3, difficulty: 4, mode: "gm" };
  expect(askGM.mock.lastCall.slice(0, 2)).toEqual(["rollFree", roll]);
  rollFree();
  await settled();
  expect(FakeWindow.last.drawn.body.rows.flatMap(({ fields }) => fields.map(({ value }) => value))).toEqual([
    ...["Guard", "Listen", "3"],
  ]);
});
