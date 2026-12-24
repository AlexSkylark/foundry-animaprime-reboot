import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeFoundry } from "./fake-window.mjs";
import { languages } from "./language.mjs";

// A card that is paid and waits for its choice: whatever happens here, it is not lost. Units, dialog and channel are
// replaced; what the GM's client makes of the choice is in tests/net/use-action.test.mjs.

vi.mock("../../src/apps/choice-dialog.mjs", () => ({ chooseFor: vi.fn() }));
vi.mock("../../src/apps/options-dialog.mjs", () => ({ chooseOptions: vi.fn() }));
vi.mock("../../src/apps/request.mjs", async (original) => ({ ...(await original()), request: vi.fn() }));
vi.mock("../../src/documents/units.mjs", () => {
  const unitOfCard = vi.fn();
  return {
    ...{ nameOnCard: vi.fn(), unitOfCard, sideOnSheet: () => "hostile" },
    ...{ uuidOfUnit: ({ id }) => id, findActingUnit: (unit) => unitOfCard({ unit }) },
  };
});
vi.mock("../../src/net/beings.mjs", () => ({
  describeBeing: ({ id, card }) => ({
    ...{ id, name: id, type: id === "hero" ? "character" : "adversity", conditions: {}, resistances: [] },
    ...{ side: id === "hero" ? "friendly" : "hostile", pools: { strikeDice: 5, actionDice: 1, chargeDice: 0 } },
    ...{ role: id === "hero" ? "character" : "adversity", ...card },
  }),
  describeCard: ({ type = "strike", ...card }) => ({ ...card, type, strikeDiceLimit: 3, maxTargets: 3 }),
}));
const { chooseOptions } = await import("../../src/apps/options-dialog.mjs");
const { request } = await import("../../src/apps/request.mjs");
const { nameOnCard, unitOfCard } = await import("../../src/documents/units.mjs");
const { finishCard, rollOpened } = await import("../../src/apps/opened-card.mjs");

const ANSWER = { message: "ChatMessage.a", state: "pending", notices: [] };
const ROLL = { dice: 2, modifier: 0 };
let message;
let item;
let told;

beforeEach(() => {
  for (const mock of [chooseOptions, request, nameOnCard, unitOfCard]) mock.mockReset();
  request.mockResolvedValue(ANSWER);
  chooseOptions.mockResolvedValue({ targets: [{ strikeDice: 1 }, { strikeDice: 2 }] });
  nameOnCard.mockImplementation(({ unit }) => `The ${unit}`);
  unitOfCard.mockImplementation(({ unit }) => (unit === "gone" ? null : { id: unit }));
  item = { name: "Slash", cost: 3, roll: ROLL };
  const aimed = ["foe", "gone", "other"].map((unit) => ({ unit, name: unit }));
  message = {
    uuid: "ChatMessage.a",
    visible: true,
    system: { state: "choosing", rerolls: 0, unit: "hero", item: "Item.a", aimed },
  };
  told = [];
  const tell = (text) => told.push(text.replace("ANIMAPRIME.", ""));
  vi.stubGlobal("ui", { notifications: { warn: tell, info: tell } });
  vi.stubGlobal("game", { user: { isGM: false }, i18n: { localize: (key) => key } });
  vi.stubGlobal("foundry", { utils: { fromUuidSync: (uuid) => (uuid === message?.uuid ? message : item) } });
});

describe("finishCard", () => {
  it("asks for those who are left, by the names on the card, and answers in the order of the card", async () => {
    expect(await finishCard(message)).toBe(ANSWER);
    const options = chooseOptions.mock.calls[0][0]();
    expect(options.targets.map(({ name }) => name)).toEqual(["The foe", "The other"]);
    expect(request).toHaveBeenCalledExactlyOnceWith("useAction", {
      ...{ message: message.uuid, style: undefined, answers: [] },
      targets: [{ strikeDice: 1 }, undefined, { strikeDice: 2 }],
    });
    expect(told).toEqual([]);
  });

  it("keeps unknown who had no name on the card, though it is seen by now, except for its owner and the GM", async () => {
    const seen = async (isOwner, isGM = false) => {
      globalThis.game.user.isGM = isGM;
      unitOfCard.mockImplementation(({ unit }) => ({ id: unit, actor: { isOwner, img: "foe.webp", system: {} } }));
      message.system.aimed = [{ unit: "foe", name: "" }];
      await finishCard(message);
      return chooseOptions.mock.lastCall[0]().targets[0];
    };
    expect(await seen(false)).toMatchObject({ image: "", seen: null });
    expect(await seen(true)).toMatchObject({ image: "foe.webp", seen: { kind: "unit" } });
    expect(await seen(true, true)).toMatchObject({ image: "foe.webp" });
    message.system.aimed = [{ unit: "foe", name: "Foe" }];
    unitOfCard.mockImplementation(({ unit }) => ({ id: unit, actor: { isOwner: false, img: "foe.webp", system: {} } }));
    await finishCard(message);
    expect(chooseOptions.mock.lastCall[0]().targets[0]).toMatchObject({ image: "foe.webp" });
  });

  it("tells the dialog what script and boost gave, with those who are gone left out", async () => {
    message.system.given = {
      dice: [1, 7, 2],
      abilityFactor: [1, 1, 3],
      modifier: [0, 9, -1],
      extraWounds: [0, 0, 4321],
    };
    await finishCard(message);
    const options = chooseOptions.mock.lastCall[0]();
    expect(options.gifts).toEqual([
      { dice: 1, factor: 1, modifier: 0 },
      { dice: 2, factor: 3, modifier: -1 },
    ]);
    expect(JSON.stringify(options)).not.toContain("4321");
  });

  it("goes on by itself with a roll that waits only for what its script asks", async () => {
    unitOfCard.mockImplementation(({ unit }) => ({ id: unit, actor: { type: "character", system: { reroll: 0 } } }));
    request.mockImplementationOnce(async () => {
      Object.assign(message.system, { state: "pending", rerolls: 0 });
      return ANSWER;
    });
    const done = { ...ANSWER, state: "committed" };
    request.mockResolvedValueOnce(done);
    expect(await finishCard(message)).toBe(done);
    expect(request).toHaveBeenLastCalledWith("commitCard", { message: message.uuid, rerolls: 0, answers: [] });
  });

  it("does not ask for the charge again, which is paid", async () => {
    await finishCard(message);
    const [look, check] = chooseOptions.mock.calls[0];
    expect(look().cost).toBe(0);
    expect(check({ targets: [{ strikeDice: 1 }, { strikeDice: 1 }] })).toBeNull();
    expect(check({ targets: [{ strikeDice: 9 }, { strikeDice: 1 }] }).key).toBe("ANIMAPRIME.Refusal.Budget");
  });

  it("says of a style only what the dialog does, and nothing of a target that is hidden since", async () => {
    let foe = {};
    unitOfCard.mockImplementation(({ unit }) => ({ id: unit, card: unit === "foe" ? foe : {} }));
    item = { ...item, type: "maneuver", isBasicManeuver: true };
    message.system.aimed = [{ unit: "foe", name: "foe" }];
    await finishCard(message);
    const [look, check] = chooseOptions.mock.lastCall;
    const said = () => ["cunning", "supportive"].map((style) => check({ style })?.key ?? null);
    const drawn = () => ["cunning", "supportive"].map((id) => look().styles.find((style) => style.id === id).refusal);
    expect(said()).toEqual([null, "ANIMAPRIME.Target.wrongType"]);
    expect(drawn().map((refusal) => refusal?.key ?? null)).toEqual(said());
    for (foe of [{ isHidden: true }, { isHidden: true, isFallen: true }, { isHidden: true, role: "ally" }])
      expect([...said(), ...drawn()]).toEqual([null, null, null, null]);
  });

  it("asks nobody to mark a target for a paid card that has none", async () => {
    unitOfCard.mockImplementation(({ unit }) => ({ id: unit, card: {} }));
    item = { ...item, type: "maneuver", isBasicManeuver: true };
    message.system.aimed = [];
    await finishCard(message);
    const [look, check] = chooseOptions.mock.lastCall;
    expect(check({ style: "cunning" }).key).toBe("ANIMAPRIME.Target.noNew");
    expect(
      look()
        .styles.filter(({ refusal }) => refusal)
        .map(({ refusal }) => refusal.key),
    ).toEqual(Array(3).fill("ANIMAPRIME.Target.noNew"));
  });

  it("has the card rolled whoever is hidden: only the GM's client says what comes of it (Q58)", async () => {
    unitOfCard.mockImplementation(({ unit }) => ({ id: unit, card: unit === "hero" ? {} : { isHidden: true } }));
    request.mockResolvedValue({ ...ANSWER, state: "cancelled" });
    message.system.aimed = [{ unit: "foe", name: "foe" }];
    const targets = [{ strikeDice: 1 }];
    chooseOptions.mockResolvedValue({ targets });
    expect(await finishCard(message)).toMatchObject({ state: "cancelled" });
    expect(chooseOptions.mock.lastCall[1]({ targets })).toBeNull();
    expect(request).toHaveBeenCalledExactlyOnceWith("useAction", expect.objectContaining({ targets }));
    expect(told).toEqual([]);
  });

  it("takes the choices of a macro in the order of the card, those of the gone included", async () => {
    const targets = [{ strikeDice: 1 }, { strikeDice: 0 }, { strikeDice: 2 }];
    await finishCard(message, { choices: { targets } });
    expect(chooseOptions).not.toHaveBeenCalled();
    expect(request.mock.lastCall[1].targets).toBe(targets);
  });

  it("says why when it can no longer be rolled, and asks nobody", async () => {
    const { system } = message;
    await finishCard({ ...message, system: { ...system, state: "pending" } });
    await finishCard({ ...message, system: { ...system, unit: "gone" } });
    item.roll = null;
    await finishCard(message);
    item = null;
    await finishCard(message);
    expect(told).toEqual(["NotPending", "OwnerGone", "BadRoll", "CardGone"].map((key) => `Refusal.${key}`));
    for (const { ANIMAPRIME: texts } of Object.values(languages))
      for (const key of told) expect(texts.Refusal[key.split(".")[1]]).toBeTruthy();
    expect([chooseOptions, request].map(({ mock }) => mock.calls.length)).toEqual([0, 0]);
  });
});

describe("finishCard, for a GM", () => {
  it.each(["OwnerGone", "CardGone"])("ends a card nobody can choose for any more, and says why: %s", async (why) => {
    globalThis.game.user.isGM = true;
    if (why === "OwnerGone") message.system.unit = "gone";
    else item = null;
    expect(await finishCard(message)).toBe(ANSWER);
    expect(request).toHaveBeenCalledExactlyOnceWith("commitCard", { message: message.uuid, rerolls: 0 });
    expect([chooseOptions.mock.calls.length, told]).toEqual([0, [`Refusal.${why}`]]);
  });
});

describe("rollOpened", () => {
  const roll = () => rollOpened({ uuid: "ChatMessage.a", item, unit: { id: "hero" }, targets: [{ id: "foe" }] });

  it("says that the card waits when the dialog is closed or the request came to nothing", async () => {
    chooseOptions.mockResolvedValueOnce(null);
    expect(await roll()).toBeNull();
    expect(request).not.toHaveBeenCalled();
    request.mockResolvedValue(null);
    expect(await roll()).toBeNull();
    expect(told).toEqual(["Action.Waits", "Action.Waits"]);
  });

  it.each([
    ["CardGone", () => (item = null)],
    ["OwnerGone", () => (message.system.unit = "gone")],
  ])(
    "says only that it cannot be rolled any more when that happened while the dialog was open: %s",
    async (why, lose) => {
      chooseOptions.mockImplementation(async () => {
        lose();
        return { targets: [{ strikeDice: 1 }] };
      });
      // The refusal of the GM's client was shown by `request`.
      request.mockResolvedValue(null);
      const { system } = message;
      expect(await roll()).toBeNull();
      expect(told).toEqual([]);
      Object.assign(system, { unit: "hero" });
      item = { name: "Slash", cost: 3, roll: ROLL };
      chooseOptions.mockImplementation(async () => lose() && null);
      expect(await roll()).toBeNull();
      expect(told).toEqual([`Refusal.${why}`]);
    },
  );

  // It is said before a roll, after one and in place of one, of cards and of checks.
  it("says of a unit that is gone only that", () => {
    for (const { ANIMAPRIME } of Object.values(languages))
      expect(ANIMAPRIME.Refusal.OwnerGone).not.toMatch(/again|de novo|roll|rola|card|carta/i);
  });

  it("says that a blind card is with the GM, and nothing when it was rolled after all", async () => {
    request.mockResolvedValue(null);
    message.visible = false;
    await roll();
    message.system.state = "pending";
    await roll();
    // The message is not there yet, or not for this user.
    message = null;
    item = null;
    await rollOpened({ uuid: "ChatMessage.a", item: { name: "Slash", roll: ROLL }, unit: { id: "hero" }, targets: [] });
    expect(told).toEqual(["Action.Blind", "Action.Waits"]);
  });
});

it("is what playing.mjs offers, with the dialog", async () => {
  vi.stubGlobal("foundry", fakeFoundry());
  const playing = await import("../../src/apps/playing.mjs");
  // The entry point makes them public, and the buttons on a card need them.
  const entry = readFileSync(new URL("../../src/animaprime.mjs", import.meta.url), "utf8");
  const [, names] = entry.match(/\[([^\]]*)\]\s*\.map\(playing\)/) ?? entry.match(/\[([^\]]*)\]\.map\(\s*playing/);
  expect(names.match(/\w+/g).sort()).toEqual(Object.keys(playing).sort());
  expect(Object.keys(playing).sort()).toEqual([
    "checkSkill",
    "commitCard",
    "finishCard",
    "rerollCard",
    "retractBoost",
    "rollLuck",
    "useItem",
  ]);
});
