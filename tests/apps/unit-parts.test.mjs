import { describe, expect, it } from "vitest";
import {
  PART_CONTENT,
  cardsPart,
  chipsPart,
  headerPart,
  isBackground,
  poolPart,
  portraitPart,
  stepped,
} from "../../src/apps/unit-parts.mjs";
import { ADVERSITY_CATEGORIES, PASSIONS } from "../../src/config/constants.mjs";
import { languages, sayIn } from "./language.mjs";

const say = sayIn("en");
const card = (id, name, system = {}, type = "strike") => ({
  ...{ id, name, type, img: "a.webp" },
  system: { cost: 0, description: "", basic: false, hasScripts: false, ...system },
});

function viewOf(changes = {}, stored = {}) {
  const system = {
    ...{ health: { value: 1, max: 3 }, defense: 4, powerScale: 0, enableEdit: false },
    ...{ actionDice: 1, actionDiceMax: 2, strikeDice: 3, chargeDice: 2, threatDice: 1, reroll: 2 },
    ...{ edgeDice: 0, guardDice: 0, counter: { value: 0, name: "" } },
    ...{ race: "Hume", profession: "Biologist", passion: "", background: "" },
    traits: { trait1: { name: "Calm" }, trait2: { name: "" }, trait3: { name: "" } },
    ...stored,
  };
  return {
    ...{ type: "character", side: "friendly", isInPack: false },
    ...{ name: "Hero", img: "hero.webp", system, stored: system, defense: 4, isFallen: false },
    ...{ conditions: {}, times: {} },
    items: [
      card("s", "Strike"),
      card("b", "Basic", { basic: true }),
      card("t", "Driving", { rating: 3 }, "skill"),
      card("r", "Fire", { rating: 2 }, "resistance"),
    ],
    allConditions: [
      { id: "burning", icon: "burning.svg" },
      { id: "shielded", icon: "shielded.svg" },
    ],
    ...{ refusalOf: () => null, asking: new Set(), isChoosingConditions: false },
    ...{ isOwner: true, mayChange: false, isEditing: false, isGM: false },
    ...changes,
  };
}
const editing = { mayChange: true, isEditing: true };

describe("an armed boost", () => {
  const boosted = { id: "boosted", icon: "wing.svg" };

  it("is told as a condition is, of an enemy too, and the GM cannot choose it", () => {
    const chip = { condition: "boosted", name: "Boosted", icon: "wing.svg", isHelpful: true, value: "", time: null };
    expect(chipsPart(viewOf({ boosted, isSecret: true }), say)).toMatchObject({ isShown: true, counts: [chip] });
    const choosing = chipsPart(viewOf({ ...editing, boosted, isGM: true, isChoosingConditions: true }), say);
    expect(choosing.counts).toContainEqual(chip);
    expect(choosing.choice.map(({ id }) => id)).not.toContain("boosted");
  });
});

describe("the passion", () => {
  const passion = (stored, changes) => PART_CONTENT.passion(viewOf(changes, { passion: stored }), say);

  it("is told by name, with its trigger", () => {
    expect(passion("glory")).toMatchObject({ passion: "Glory", options: [] });
    expect(passion("glory").about.trigger).toMatch(/^Trigger: Gain 1 charge die each time you defeat/);
    expect(passion("")).toMatchObject({ passion: "", about: null });
  });

  it("is one of the list, in the order of its names", () => {
    const { options } = passion("glory", editing);
    expect(options).toHaveLength(PASSIONS.length + 1);
    expect(options.filter(({ isChosen }) => isChosen)).toEqual([{ value: "glory", label: "Glory", isChosen: true }]);
    expect(options.slice(0, 3).map(({ label }) => label)).toEqual(["—", "Anger", "Bloodlust"]);
  });

  it("keeps what an old sheet says until another is chosen", () => {
    const old = passion("Fame", editing);
    expect(old).toMatchObject({ passion: "Fame", about: null });
    expect(old.options[1]).toEqual({ value: "Fame", label: "Fame", isChosen: true });
  });

  it.each(Object.keys(languages))("has every text in %s", (language) => {
    const { Passion } = languages[language].ANIMAPRIME ?? languages[language];
    for (const id of PASSIONS) {
      for (const key of ["Name", "Description", "Trigger"]) expect(Passion[id][key], id).toBeTruthy();
    }
  });
});

it("shows a trait by what it adds to a generic roll", () => {
  const items = [0, 1, 2, 3, 5].map((rating) => card(`t${rating}`, "Driving", { rating }, "skill"));
  const { traits } = PART_CONTENT.traits(viewOf({ items }), say);
  expect(traits.map(({ level }) => level)).toEqual(["−2", "−1", "+0", "+1", "+3"]);
});

describe("a background", () => {
  it.each([
    ["", true],
    ["Exile", true],
    [" Royal  guard ", true],
    ["Guard of kings", false],
  ])("%j is short enough: %s", (text, expected) => expect(isBackground(text)).toBe(expected));
});

describe("who may change what", () => {
  it("offers nothing to somebody who may not", () => {
    const view = viewOf({ conditions: { burning: true } }, { edgeDice: 2 });
    const all = JSON.stringify(Object.entries(PART_CONTENT).map(([id, part]) => [id, part(view, say)]));
    expect(all).not.toMatch(/step(Pool|Wound|Count)/);
    expect(all).not.toContain('"isEditing":true');
    expect(headerPart(view, say)).toMatchObject({ pencil: null, lock: { isGM: false } });
  });

  it("offers the numbers to the GM of a locked sheet, and a pencil for the rest", () => {
    const view = viewOf({ mayChange: true, isGM: true });
    expect(poolPart("strike", view, say)).toHaveProperty("less");
    expect(headerPart(view, say).pencil).toEqual({ isPressed: false });
    expect(portraitPart(view, say).portrait.track.isEditable).toBe(true);
  });

  it("offers the fields without a pencil while the padlock is open", () => {
    expect(headerPart(viewOf(editing, { enableEdit: true }), say)).toMatchObject({ pencil: null, isEditing: true });
  });

  it("offers conditions and the name of the counter to the GM only", () => {
    expect(chipsPart(viewOf(editing), say)).toMatchObject({ counterName: null, mayChoose: false });
    const seen = chipsPart(viewOf({ ...editing, isGM: true, isChoosingConditions: true }), say);
    expect(seen.counterName).toEqual({ value: "" });
    expect(seen.choice.map(({ id, isOn }) => [id, isOn])).toEqual([
      ["burning", false],
      ["shielded", false],
    ]);
  });
});

describe("the category of an adversity", () => {
  const category = (changes, stored = { category: "boss" }) =>
    headerPart(viewOf({ type: "adversity", isGM: true, ...changes }, stored), say).category;

  it("is told to the GM, and is a choice while the sheet is edited", () => {
    expect(category()).toEqual({ name: "Boss", options: [] });
    const { options } = category(editing);
    expect(options.map(({ value }) => value)).toEqual(ADVERSITY_CATEGORIES);
    expect(options.filter(({ isChosen }) => isChosen)).toEqual([{ value: "boss", label: "Boss", isChosen: true }]);
  });

  it("is nothing on the page of a player, whatever they may change, nor of any other unit", () => {
    for (const changes of [{}, editing]) {
      expect(category({ ...changes, isGM: false })).toBeNull();
      for (const type of ["character", "ally", "vehicle"]) expect(category({ ...changes, type })).toBeNull();
    }
  });
});

describe("numbers", () => {
  it("stops at the limits, and comes back from above them", () => {
    expect(stepped(0, -1)).toBe(0);
    expect(stepped(1, 1, { most: 2 })).toBe(2);
    expect(stepped(2, 1, { most: 2 })).toBe(2);
    expect(stepped(4, 1, { most: 2 })).toBe(4);
    expect(stepped(4, -1, { most: 2 })).toBe(3);
    expect(stepped(0, -1, { least: -Infinity })).toBe(-1);
  });

  it("shows counts only when there is something in them", () => {
    expect(chipsPart(viewOf(), say)).toMatchObject({ isShown: false, counts: [] });
    const fury = chipsPart(viewOf({}, { counter: { value: 0, name: "Fury" } }), say);
    expect(fury.counts.map(({ name, value }) => [name, value])).toEqual([["Fury", "0"]]);
  });

  it("shows the strip to the GM even when it is empty: the first condition is given there", () => {
    expect(chipsPart(viewOf({ isGM: true, mayChange: true }), say)).toMatchObject({ isShown: true, mayChoose: true });
    // In a locked compendium there is nothing to give.
    expect(chipsPart(viewOf({ isGM: true }), say)).toMatchObject({ isShown: false, mayChoose: false });
  });

  it("shows all of them while editing, and lets the power scale go below 0", () => {
    const { isShown, counts } = chipsPart(viewOf(editing), say);
    expect(isShown).toBe(true);
    expect(counts.map(({ kind }) => kind).join(" ")).toBe("edge guard counter focusMax woundsMax defense scale");
    expect(counts.at(-1).less.isDisabled).toBe(false);
    expect(counts[0].less.isDisabled).toBe(true);
  });

  it("has the turns in a round for the GM who edits, and in play when they are not one", () => {
    const turnsOf = (turns, changes) =>
      chipsPart(viewOf(changes, { turns }), say).counts.find(({ kind }) => kind === "turns");
    expect(turnsOf(1)).toBeUndefined();
    expect(turnsOf(1, editing)).toBeUndefined();
    expect(turnsOf(1, { ...editing, isGM: true })).toMatchObject({ name: "Turns each round", value: "1" });
    expect(turnsOf(1, { ...editing, isGM: true }).less.isDisabled).toBe(true);
    expect(turnsOf(2, { ...editing, isGM: true }).less.isDisabled).toBe(false);
    // A player reads it, and has no button for it on an open sheet either.
    for (const changes of [{}, editing]) {
      expect(turnsOf(2, changes)).toMatchObject({ value: "2" });
      expect(turnsOf(2, changes)).not.toHaveProperty("more");
    }
    expect(turnsOf(2, { isSecret: true })).toBeUndefined();
  });

  it("says beside a condition how long it lasts, and in the list of all of them too", () => {
    const changes = { conditions: { shielded: true }, times: { shielded: { kind: "rounds", count: 2 } } };
    const [chip] = chipsPart(viewOf(changes), say).conditions;
    expect(chip.time).toEqual({ count: "2", label: "Rounds left, this one included: 2" });
    const { choice } = chipsPart(viewOf({ ...changes, ...editing, isGM: true, isChoosingConditions: true }), say);
    expect(choice.map((one) => one.chip.time?.count)).toEqual([undefined, "2"]);
  });

  it("shows the maximum of the charge only of who has one, while it is edited", () => {
    const kinds = (changes) => chipsPart(viewOf(changes, { chargeDiceMax: 10 }), say).counts.map(({ kind }) => kind);
    expect(kinds(editing)).toContain("chargeMax");
    expect(kinds({})).toEqual([]);
  });

  it("names the power scale only when it is not 0", () => {
    expect(headerPart(viewOf(), say).scale).toBe("");
    expect(headerPart(viewOf({}, { powerScale: 1 }), say).scale).toBe("Scale +1");
    expect(headerPart(viewOf({}, { powerScale: -2 }), say).scale).toBe("Scale −2");
  });

  it("marks a unit knocked out by the GM although it has wounds left", () => {
    const { track } = portraitPart(viewOf({ isFallen: true }), say).portrait;
    expect(track).toMatchObject({ isDefeated: true, defeated: say("ANIMAPRIME.Component.Defeated") });
  });
});

describe("what goes by the type", () => {
  it("is the origin of characters, and the kind and side of all others", () => {
    expect(headerPart(viewOf(), say)).toMatchObject({ hasOrigin: true, kind: "", side: null });
    const ally = headerPart(viewOf({ type: "ally", side: "hostile" }), say);
    expect(ally).toMatchObject({ hasOrigin: false, side: { text: say("ANIMAPRIME.Sheet.Side.Of.hostile") } });
    expect(ally.kind).toBe(say("TYPES.Actor.ally"));
  });

  it("is on no side in a compendium, and has no cards restored there", () => {
    const view = viewOf({ ...editing, type: "ally", isGM: true, isInPack: true });
    expect(headerPart(view, say).side).not.toHaveProperty("choice");
    expect(cardsPart("basic", view, say).restore).toBeNull();
    expect(cardsPart("basic", { ...view, isInPack: false }, say).restore).not.toBeNull();
  });
});

describe("cards", () => {
  it("lists the basic ones apart", () => {
    const names = (list) => cardsPart(list, viewOf(), say).cards.map(({ name }) => name);
    expect([names("own"), names("basic")]).toEqual([["Strike"], ["Basic"]]);
  });

  it("says why one cannot be used, and marks the cost when that is why", () => {
    const refusalOf = () => ({ key: "ANIMAPRIME.Refusal.Charge", data: { cost: 3, held: 2 } });
    const items = [card("s", "Strike", { cost: 3 })];
    const [{ card: shown }] = cardsPart("own", viewOf({ refusalOf, items }), say).cards;
    expect(shown.isUsable).toBe(false);
    expect(shown.reason).toContain("3");
    expect(shown.cells[0].isCostShort).toBe(true);
  });

  it("tells somebody who does not own the unit no reasons", () => {
    const refusalOf = () => ({ key: "ANIMAPRIME.Turn.KnockedOut" });
    expect(cardsPart("own", viewOf({ refusalOf, isOwner: false }), say).cards[0].card.reason).toBe("");
  });
});

it.each(Object.keys(languages))("has every word it asks for in %s", (language) => {
  const views = [
    viewOf(),
    viewOf({ items: [] }),
    viewOf({ ...editing, isGM: true }, { enableEdit: true, powerScale: 1 }),
    viewOf({ mayChange: true, isGM: true }),
    viewOf({}, { enableEdit: true }),
    ...["adversity", "ally", "vehicle"].flatMap((type) => [
      viewOf({ type, side: "hostile" }),
      viewOf({ ...editing, type, side: null, isGM: true }, { chargeDiceMax: 10 }),
    ]),
  ];
  for (const view of views) for (const part of Object.values(PART_CONTENT)) part(view, sayIn(language));
});
