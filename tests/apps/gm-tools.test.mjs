import { beforeEach, expect, it, vi } from "vitest";
import { FakeWindow, fakeFoundry, settled } from "./fake-window.mjs";
import { sayIn } from "./language.mjs";

vi.stubGlobal("foundry", fakeFoundry());
Object.assign((globalThis.foundry.utils ??= {}), { randomID: () => "r" });
const askGM = vi.fn(async () => ({ notices: [] }));
vi.mock("../../src/net/queries.mjs", () => ({ askGM: (...query) => askGM(...query), QueryError: class {} }));
const { changeCard, changeQuestion } = await import("../../src/apps/change-card.mjs");
const { rollFree } = await import("../../src/apps/free-roll.mjs");

const { chooseSides, sidesQuestion } = await import("../../src/apps/neutral-sides.mjs");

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

it("asks for the words, the faces and the reach of a card that has them", () => {
  const gain = { r1: 0, r2: 0, r3: 1, r4: 1, r5: 1, r6: 2 };
  const words = { damage: "", range: "short", targetSide: "any", raisesFallen: false, gain };
  const { body, read } = changeQuestion({ ...slash, system: words }, { range: "long" });
  const [{ fields }, faces] = body.rows;
  expect(fields.map(({ name, label }) => [name, label])).toEqual([
    ...[
      ["damage", "Damage (—)"],
      ["range", "Range (Short)"],
    ],
    ["targetSide", expect.stringMatching(/\(.+\)$/)],
  ]);
  expect(fields[1].options.filter(({ isChosen }) => isChosen).map(({ value }) => value)).toEqual(["long"]);
  expect(faces.fields).toHaveLength(6);
  expect(body.check).toMatchObject({ name: "raisesFallen", isChosen: false });

  const given = Object.fromEntries([..."001112"].map((one, i) => [`gain.${i + 1}`, one]));
  const same = { damage: "", range: "short", targetSide: "any", ...given };
  expect(read(same)).toEqual({ answer: {} });
  expect(read({ ...same, damage: " Ice ", "gain.1": "2", raisesFallen: "on" })).toEqual({
    answer: { damage: "Ice", gain: "201112", raisesFallen: true },
  });
});

it("reads an empty field as on the card, and says which ones make no sense", () => {
  const { read } = changeQuestion(slash);
  expect(read({ cost: " ", roll: "3d", sdl: "3", targets: "4" })).toEqual({ answer: { roll: "3d", targets: 4 } });
  expect(read({ cost: "-1", roll: "3", sdl: "3", targets: "1" }).refusal).toMatch(/cost.*dice/i);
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

it("asks on which side neutral NPCs are, and moves only who is given one", async () => {
  const units = ["Guard", "Dog", "Cook"].map((name) => ({
    token: { name },
    actor: { uuid: `Actor.${name}`, img: "g.webp" },
  }));
  chooseSides(units);
  await settled();
  typed = { "side.all": "neutral", "side.0": "friendly", "side.1": "neutral", "side.2": "hostile" };
  await FakeWindow.last.submit();
  await settled();
  expect(askGM.mock.calls.map(([query, data]) => [query, data])).toEqual([
    ["changeSide", { actor: "Actor.Guard", side: "friendly" }],
    ["changeSide", { actor: "Actor.Cook", side: "hostile" }],
  ]);
  // Who has a side of their own keeps it.
  const { read, body } = sidesQuestion(units.map(({ token }) => ({ name: token.name, img: "" })));
  expect(read({ ...typed, "side.all": "hostile" }).answer).toEqual(["friendly", "hostile", "hostile"]);
  expect(body.rows).toHaveLength(2);
  expect(sidesQuestion([{ name: "Guard", img: "" }]).body.rows).toHaveLength(1);
});
