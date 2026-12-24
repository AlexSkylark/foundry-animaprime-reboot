import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  actionsOf,
  browse,
  confirmDelete,
  create,
  documents,
  drawnBy,
  hooks,
  loadTemplates,
  makeActor,
  makeItems,
  settled,
  stubFoundry,
  stubGame,
  targetOf,
  warn,
} from "./sheet-fakes.mjs";

// The windows of actors (WP-033, WP-034): who gets which, what no window tells a player, and that what is offered is what
// is accepted.

const request = vi.hoisted(() => vi.fn());
const openWindow = vi.hoisted(() => vi.fn());
const tell = vi.hoisted(() => vi.fn(() => null));
vi.mock("../../src/apps/request.mjs", () => ({ request, tell }));
vi.mock("../../src/apps/windows.mjs", () => ({ openWindow }));
stubFoundry();
const { mayReadNumbers, viewOf } = await import("../../src/apps/actor-view.mjs");
const { BriefSheet, GoalSheet } = await import("../../src/apps/small-sheets.mjs");
const sheets = await import("../../src/apps/unit-sheets.mjs");
const SHEETS = {
  character: sheets.CharacterSheet,
  npc: sheets.NpcSheet,
  vehicle: sheets.VehicleSheet,
  goal: GoalSheet,
};
const LEVEL = { none: 0, limited: 1, observer: 2, owner: 3 };
const FIGHTERS = ["npc", "vehicle"];
const DISPOSITION = { friendly: 1, hostile: -1 };

beforeEach(() => {
  documents.clear();
  for (const fake of [request, tell, openWindow, create, browse, warn, ...Object.values(hooks)]) fake.mockClear();
  request.mockResolvedValue(null);
  openWindow.mockImplementation(async (name, _styles, id) =>
    name === "small-sheets" && id === "BriefSheet" ? { BriefSheet } : null,
  );
  loadTemplates.mockReset().mockResolvedValue([]);
  stubGame();
});
afterAll(() => vi.unstubAllGlobals());

describe("which window somebody gets", () => {
  const seen = (of) => viewOf(makeActor(of));

  it("is the full one for the GM, whatever the unit is", () => {
    stubGame({ isGM: true });
    for (const type of Object.keys(SHEETS))
      for (const tokens of ["linked", "unlinked", "none", "split"])
        expect(seen({ type, tokens, level: 0, disposition: -1 })).toBe("full");
  });

  it.each(["linked", "unlinked", "none"])("goes by the rights and the side, with tokens: %s", (tokens) => {
    const row = (type, side) =>
      Object.values(LEVEL).map((level) => seen({ type, tokens, level, disposition: DISPOSITION[side] }));
    for (const type of FIGHTERS) {
      expect(row(type, "friendly")).toEqual([null, "brief", "brief", "full"]);
      expect(row(type, "hostile")).toEqual([null, "brief", "brief", "brief"]);
    }
    // Characters never change sides.
    for (const side of ["friendly", "hostile"]) {
      expect(row("character", side)).toEqual([null, "brief", "full", "full"]);
      expect(row("goal", side)).toEqual([null, "full", "full", "full"]);
    }
  });

  it("keeps the numbers secret while the tokens are on different sides", () => {
    for (const type of [...FIGHTERS, "goal"]) expect(mayReadNumbers(makeActor({ type, tokens: "split" }))).toBe(false);
    for (const type of FIGHTERS) expect(seen({ type, tokens: "split" })).toBe("brief");
  });

  it("shows nothing of a copy on the map that is hidden, but to its owner", () => {
    const actor = makeActor({ type: "npc", tokens: "unlinked", level: LEVEL.observer });
    actor.token.hidden = true;
    expect(viewOf(actor)).toBe(null);
    actor.level = LEVEL.owner;
    expect(viewOf(actor)).toBe("full");
  });
});

describe("handing over", () => {
  /** An actor with its registered sheet, as Foundry finds it. */
  function open(of, Sheet = SHEETS[of.type]) {
    const actor = makeActor(of);
    Object.defineProperty(actor, "sheet", { get: () => (actor._sheet ??= new Sheet({ document: actor })) });
    actor.sheet.rendered = false;
    return actor;
  }

  it("opens the reduced window for whoever may not have the full one", async () => {
    const actor = open({ type: "npc", level: LEVEL.limited, disposition: -1 });
    const [first, second] = await Promise.all([actor.sheet.render({ force: true }), actor.sheet.render(true)]);
    expect(first).toBeInstanceOf(BriefSheet);
    expect(second).toBe(first);
    expect(actor.sheet).toBe(first);
    expect(openWindow).toHaveBeenCalledOnce();
  });

  it("opens nothing because of a mere change", async () => {
    const actor = open({ type: "npc", level: LEVEL.limited });
    await actor.sheet.render({ renderContext: "updateActor" }).catch(() => {});
    expect(openWindow).not.toHaveBeenCalled();
  });

  it("changes the window while it is open, both ways", async () => {
    const actor = open({ type: "npc" });
    const full = await actor.sheet.render({ force: true });
    expect(full).toBeInstanceOf(SHEETS.npc);
    actor.tokens[0].disposition = -1;
    await full.render();
    expect(full.rendered).toBe(false);
    const brief = actor.sheet;
    expect(brief).toBeInstanceOf(BriefSheet);
    actor.tokens[0].disposition = 1;
    await brief.render();
    expect([brief.rendered, actor.sheet]).toEqual([false, expect.any(SHEETS.npc)]);
  });

  it.each([
    ["in the page", {}, { force: true, position: { left: 10, top: 20 } }],
    ["in a browser window of its own", { windowId: "popped-out" }, { force: true }],
  ])("opens the other one where this one was, if that was in the page: %s", async (_where, at, expected) => {
    const actor = open({ type: "npc" });
    const full = await actor.sheet.render({ force: true });
    full.window = at;
    const render = vi.spyOn(BriefSheet.prototype, "render");
    actor.tokens[0].disposition = -1;
    await full.render();
    expect(render).toHaveBeenCalledWith(expected);
    render.mockRestore();
  });

  it("closes when the reader may see nothing any more", async () => {
    const actor = open({ type: "npc" });
    const sheet = await actor.sheet.render({ force: true });
    actor.level = LEVEL.none;
    await sheet.render();
    expect([sheet.rendered, actor.sheet]).toEqual([false, sheet]);
  });

  it("can be tried again when the other window could not be loaded", async () => {
    openWindow.mockResolvedValueOnce(null);
    const actor = open({ type: "npc", level: LEVEL.limited });
    const sheet = await actor.sheet.render({ force: true });
    expect(sheet).toBeInstanceOf(SHEETS.npc);
    expect(sheet.rendered).toBe(false);
    expect(await actor.sheet.render({ force: true })).toBeInstanceOf(BriefSheet);
  });
});

describe("what the page never tells a player", () => {
  // Numbers that nothing else in a window has.
  const SECRET = {
    ...{ health: { value: 1711, max: 1733 }, defense: 1747, effectiveDefense: 1759, powerScale: 1777 },
    ...{ strikeDice: 1783, chargeDice: 1787, threatDice: 1789, reroll: 1801, edgeDice: 1811, guardDice: 1823 },
    ...{ counter: { value: 1831, name: "Fury" } },
  };
  const dazed = {
    statuses: new Set(["dazed"]),
    flags: { "animaprime-reboot": { strength: 1847, lasts: { rounds: 1871 } } },
  };
  const cases = ["en", "pt-BR"].flatMap((language) =>
    [...FIGHTERS, "goal"].flatMap((type) =>
      ["hostile", "undecided"].flatMap((side) =>
        ["limited", "observer", "owner"].map((reader) => ({ language, type, side, reader })),
      ),
    ),
  );

  it.each(cases)("$language: a number of a $side $type to its $reader", async ({ language, type, side, reader }) => {
    stubGame({ language });
    const isSplit = side === "undecided";
    const of = { type, level: LEVEL[reader], disposition: -1, tokens: isSplit ? "split" : "linked" };
    const system =
      type === "goal" ? { difficulty: 1709, progressDice: 427, completions: 1861, repeatable: true } : SECRET;
    const actor = makeActor({ ...of, system, items: makeItems(), appliedEffects: [dazed], name: "Secret name" });
    const Sheet = viewOf(actor) === "brief" ? BriefSheet : SHEETS[type];
    const sheet = new Sheet({ document: actor });
    const context = await sheet._prepareContext({});
    const page = JSON.stringify([context, sheet.title]);
    if (type === "goal") {
      expect(page.match(/\d+/g)).toEqual(["24", "24"]);
      expect(page).toContain("24%");
    } else {
      // The wounds it has suffered, how long a condition lasts and its power scale they may know, but not how many wounds it
      // can take or how strong the condition is (rules-spec Q69, Q67, Q46).
      expect(new Set(page.replace(/"icon":"[^"]*"/g, "").match(/\d+/g))).toEqual(new Set(["1711", "1871", "1777"]));
      expect(page).toMatch(/"(Scale|Escala) \+1777"/);
      expect(page).toContain("Fury");
      // Its name without a number would tell that there is more than one.
    }
    // The token's name is what they know it by.
    expect(page).toContain("Masked");
    expect(page).not.toContain("Secret name");
    // And nothing to press.
    expect(page).not.toContain('"action"');
    expect(sheet.isEditable).toBe(false);
  });

  it.each(FIGHTERS)("the numbers of a friendly one it does: %s", async (type) => {
    const actor = makeActor({ type, level: LEVEL.limited, system: SECRET, appliedEffects: [dazed] });
    const page = JSON.stringify(await new BriefSheet({ document: actor })._prepareContext({}));
    for (const number of [1711, 1733, 1759, 1789, 1777, 1847, 1871]) expect(page).toContain(String(number));
    // What it holds for its own actions is for whoever plays it.
    for (const number of [1783, 1787, 1801]) expect(page).not.toContain(String(number));
  });

  /** The line of the wounds in the reduced window. */
  const healthOf = async (health, of = {}) => {
    const actor = makeActor({ type: "npc", level: LEVEL.limited, system: { health }, ...of });
    return (await new BriefSheet({ document: actor })._prepareContext({})).described.health;
  };

  it("draws a red circle for each wound an enemy has suffered, with the number, and none it could still take", async () => {
    const enemy = (value, max) => healthOf({ value, max }, { disposition: -1 });
    const circles = Array(5).fill({ isTaken: true });
    expect(await enemy(5, 7)).toEqual({
      ...{ id: "health", label: "Wounds", word: "", spoken: "5 wounds", count: "5", circles, isSmall: false },
    });
    expect(await enemy(0, 7)).toMatchObject({ spoken: "No wounds", count: "0", circles: [] });
    expect(await enemy(9, 12)).toMatchObject({ count: "9", isSmall: true, circles: { length: 9 } });
    expect(await enemy(10, 12)).toMatchObject({ count: "10", circles: [] });
    // Whatever it can take, the line is the same.
    for (const wounds of [0, 1, 6, 7, 9, 10]) expect(await enemy(wounds, 11)).toEqual(await enemy(wounds, 99));
  });

  it("draws those a friend can still take too, and beyond nine both numbers without a circle", async () => {
    const circles = [{ isTaken: true }, { isTaken: false }, { isTaken: false }];
    expect(await healthOf({ value: 1, max: 3 })).toEqual({
      ...{ id: "health", label: "Wounds", word: "", spoken: "Wounds: 1 of 3", count: "1", circles, isSmall: false },
    });
    expect(await healthOf({ value: 3, max: 12 })).toMatchObject({ circles: [], count: "3 / 12" });
    expect(await healthOf({ value: 3, max: 3 }, { statuses: new Set(["dead"]) })).toMatchObject({
      ...{ word: "Knocked out", count: "3" },
    });
  });

  it.each(["character", ...FIGHTERS])(
    "has the defense of a friend with its threat dice, not with its wounds: %s",
    async (type) => {
      const system = { threatDice: 14, defense: 10, effectiveDefense: 12 };
      const actor = makeActor({ type, level: LEVEL.limited, system });
      const { described } = await new BriefSheet({ document: actor })._prepareContext({});
      expect(described.threat).toMatchObject({
        word: "14",
        defense: "12",
        defenseLabel: "Defense: 12",
      });
      expect(JSON.stringify(described.health)).not.toMatch(/defense/i);
    },
  );

  it("has for an enemy's threat the word and its colour, and no more", async () => {
    const system = { threatDice: 8, defense: 10, effectiveDefense: 10 };
    const actor = makeActor({ type: "npc", level: LEVEL.limited, disposition: -1, system });
    const { described } = await new BriefSheet({ document: actor })._prepareContext({});
    expect(described.threat).toEqual({ id: "threat", label: "Threat", word: "Vulnerable", band: "vulnerable" });
  });

  it("says of an enemy that is knocked out only that", async () => {
    const actor = makeActor({ type: "npc", level: LEVEL.limited, disposition: -1, statuses: new Set(["dead"]) });
    const { described } = await new BriefSheet({ document: actor })._prepareContext({});
    expect(described.header.isFallen).toBe(true);
    expect(described.health.word).toBe("Knocked out");
    expect(described.health).not.toHaveProperty("count");
  });
});

describe("offered is accepted", () => {
  /** What each action did when it was asked for, however the window looks. */
  const DATA = {
    ...{ stepPool: { pool: "strike", by: "1" }, stepWound: { by: "1" }, stepCount: { kind: "edge", by: "1" } },
    ...{ toggleCondition: { condition: "burning" }, addItem: { type: "skill" }, changeSide: { value: "hostile" } },
    ...{ useCard: { itemId: "strike" }, rollTrait: { itemId: "skill" }, deleteItem: { itemId: "skill" } },
  };
  const CHANGES = "stepPool stepWound stepCount editPortrait addItem deleteItem restoreBasics".split(" ");
  const PLAYS = "useCard rollTrait rollUntrained rollLuck".split(" ");
  const GMS = "toggleLock toggleCondition changeSide".split(" ");
  const names = [...CHANGES, ...PLAYS, ...GMS];

  async function accepted(Sheet, of, isGM) {
    const done = [];
    for (const name of names) {
      const api = { useItem: vi.fn(), checkSkill: vi.fn(), rollLuck: vi.fn() };
      stubGame({ isGM, ...api });
      for (const fake of [request, create, browse, confirmDelete]) fake.mockClear();
      openWindow.mockResolvedValue({ confirmDelete });
      const items = makeItems();
      const actor = makeActor({ ...of, items });
      const sheet = new Sheet({ document: actor });
      sheet.element = { ownerDocument: { activeElement: {}, body: null } };
      await actionsOf(Sheet)[name].call(sheet, {}, targetOf(DATA[name]));
      await settled();
      const effects = [actor.update, actor.toggleStatusEffect, request, create, browse, confirmDelete];
      if ([...effects, ...Object.values(api)].some((fake) => fake.mock.calls.length)) done.push(name);
    }
    return done;
  }

  const rows = FIGHTERS.flatMap((type) =>
    ["linked", "unlinked"].flatMap((tokens) =>
      [false, true].flatMap((isOpen) =>
        ["GM", "owner", "observer", "limited"].map((who) => ({ type, tokens, who, isOpen })),
      ),
    ),
  );

  it.each(rows)("$type, $tokens, open: $isOpen, to the $who", async ({ type, tokens, who, isOpen }) => {
    const isGM = who === "GM";
    const of = { type, tokens, level: isGM ? 0 : LEVEL[who], system: { enableEdit: isOpen } };
    const Sheet = SHEETS[type];
    const wanted = {
      GM: names,
      owner: isOpen ? [...CHANGES, ...PLAYS] : PLAYS,
      observer: [],
      limited: [],
    }[who];
    expect(await accepted(Sheet, of, isGM)).toEqual(wanted);

    // The buttons whose names are in the content. The others stand in the templates, behind `isEditing` or `lock.isGM`.
    stubGame({ isGM });
    const sheet = new Sheet({ document: makeActor({ ...of, items: makeItems() }) });
    const { described } = await sheet._prepareContext({});
    const page = JSON.stringify(described);
    const mayChange = isGM || (who === "owner" && isOpen);
    for (const action of ['"stepPool"', '"stepWound.']) expect(page.includes(action)).toBe(mayChange);
    expect(page.includes('"changeSide"')).toBe(isGM && isOpen);
    expect(page.includes('"isEditing":true')).toBe(isOpen && mayChange);
    expect(page.includes('"restoreBasics"')).toBe(isOpen && mayChange);
    expect(described.header.lock.isGM).toBe(isGM);
    expect(sheet._canDragStart()).toBe(isGM || who === "owner");
    // The gear of a scripted card opens its window.
    expect(described.own.cards[0].card.isGear).toBe(mayChange);
  });

  it("has no generic roll for a vehicle, and takes no trait", async () => {
    const actor = makeActor({ type: "vehicle", system: { enableEdit: true } });
    const sheet = new SHEETS.vehicle({ document: actor });
    const { described } = await sheet._prepareContext({});
    expect(described.rolls.buttons.map(({ action }) => action)).toEqual(["rollLuck"]);
    const toObject = () => ({ type: "resistance", system: {} });
    expect(await sheet._onDropItem({}, { id: "x", type: "skill", system: {}, toObject })).toBeNull();
    expect(create).not.toHaveBeenCalled();
    expect(tell).toHaveBeenCalledWith("warn", { key: "ANIMAPRIME.Sheet.NoTraits" });
    await sheet._onDropItem({}, { id: "y", type: "resistance", system: {}, toObject });
    expect(create).toHaveBeenCalledOnce();
  });
});

describe("the side", () => {
  const change = async (actor, side) => {
    const sheet = new SHEETS.npc({ document: actor });
    await actionsOf(SHEETS.npc).changeSide.call(sheet, {}, targetOf({ value: side }));
  };

  it("is changed by the query, and told when it could not", async () => {
    stubGame({ isGM: true });
    const actor = makeActor({ type: "npc" });
    request.mockResolvedValue({ side: "hostile" });
    await change(actor, "hostile");
    expect(request).toHaveBeenCalledWith("changeSide", { actor: actor.uuid, side: "hostile" });
    expect(tell).not.toHaveBeenCalled();
    request.mockResolvedValue({ side: null });
    await change(actor, "hostile");
    expect(tell).toHaveBeenCalledWith("warn", { key: "ANIMAPRIME.Sheet.Side.Held" });
  });

  it("is left alone when it is that side already, but not while tokens disagree", async () => {
    stubGame({ isGM: true });
    await change(makeActor({ type: "npc" }), "friendly");
    expect(request).not.toHaveBeenCalled();
    await change(makeActor({ type: "npc", tokens: "split" }), "friendly");
    expect(request).toHaveBeenCalledOnce();
  });

  it("is a choice for the GM who edits the sheet, and none is pressed while the tokens disagree", async () => {
    stubGame({ isGM: true });
    const sideOf = async (tokens, enableEdit = true) => {
      const sheet = new SHEETS.npc({ document: makeActor({ type: "npc", tokens, system: { enableEdit } }) });
      return (await sheet._prepareContext({})).described.header.side;
    };
    const one = await sideOf("linked");
    expect(one.choice.options.map(({ isPressed }) => isPressed)).toEqual([true, false, false]);
    expect(one.hint).toBe("");
    const both = await sideOf("split");
    expect(both.choice.options.map(({ isPressed }) => isPressed)).toEqual([false, false, false]);
    expect(both.hint).not.toBe("");
    // Else it is told in words.
    expect(await sideOf("linked", false)).toEqual({ text: "Friendly", hint: "" });
    expect(await sideOf("split", false)).toEqual({ text: "", hint: both.hint });
  });
});

describe("one change draws only its part", () => {
  const change = async (Sheet, of, edit) => {
    const actor = makeActor({ ...of, items: makeItems() });
    const sheet = new Sheet({ document: actor });
    expect(await drawnBy(sheet, true)).toEqual(Object.keys(Sheet.PARTS));
    expect(await drawnBy(sheet)).toEqual([]);
    edit(actor);
    return drawnBy(sheet);
  };
  const system = (values) => (actor) => Object.assign(actor.system, values);

  it.each(FIGHTERS)("of the sheet of: %s", async (type) => {
    const by = (edit) => change(SHEETS[type], { type }, edit);
    expect(await by(system({ strikeDice: 9 }))).toEqual(["strike"]);
    expect(await by(system({ health: { value: 2, max: 3 } }))).toEqual(["portrait"]);
    expect(await by((actor) => (actor.items.get("resistance").system.rating = 5))).toEqual(["resistances"]);
    expect(await by((actor) => (actor.tokens[0].disposition = -1))).toEqual(["header"]);
    expect(await by((actor) => (actor.tokens[0].x = 100))).toEqual([]);
  });

  it("of the reduced window, and not for what the reader does not see", async () => {
    const enemy = { type: "npc", level: LEVEL.limited, disposition: -1 };
    const friend = { ...enemy, disposition: 1 };
    const by = (of, values) => change(BriefSheet, of, system(values));
    expect(await by(friend, { threatDice: 2 })).toEqual(["threat"]);
    expect(await by(friend, { health: { value: 2, max: 3 } })).toEqual(["health"]);
    expect(await by(enemy, { strikeDice: 9, chargeDice: 3, defense: 5 })).toEqual([]);
    expect(await by(friend, { edgeDice: 2 })).toEqual(["chips"]);
  });

  it("of a goal", async () => {
    const by = (values, of = {}) => change(GoalSheet, { type: "goal", ...of }, system(values));
    expect(await by({ progressDice: 3 })).toEqual(["progress"]);
    expect(await by({ loomingTurns: 3 })).toEqual(["state"]);
    expect(await by({ completions: 3 }, { disposition: -1, system: { repeatable: true } })).toEqual([]);
  });
});

describe("a goal", () => {
  const sheetOf = (system = {}, of = {}) => new GoalSheet({ document: makeActor({ type: "goal", system, ...of }) });
  const describeIt = async (sheet) => (await sheet._prepareContext({})).described;
  const press = async (sheet, action, dataset) => {
    await actionsOf(GoalSheet)[action].call(sheet, {}, targetOf(dataset));
    await settled();
  };

  it("shows a friendly one with its numbers, and nothing to press to a player", async () => {
    const parts = await describeIt(sheetOf({ repeatable: true, completions: 2, loomingTurns: 1 }));
    expect(parts.progress).toMatchObject({ text: "2 / 6", width: 33, isHostile: false });
    expect(parts.state).toMatchObject({ completed: "", looming: "1 round left" });
    expect(parts.state.note).toContain("2 times");
    expect(parts.controls).toEqual({ isShown: false });
    expect(parts.header.pencil).toBeNull();
  });

  it("takes nothing from its owner", async () => {
    const sheet = sheetOf();
    await press(sheet, "stepCount", { kind: "progress", by: "1" });
    await press(sheet, "toggleCompleted");
    await press(sheet, "changeSide", { value: "hostile" });
    await press(sheet, "editPortrait");
    expect(sheet.actor.update).not.toHaveBeenCalled();
    expect(request).not.toHaveBeenCalled();
    expect(browse).not.toHaveBeenCalled();
  });

  it("gives the GM its counts, every quick click of them", async () => {
    stubGame({ isGM: true });
    const sheet = sheetOf({}, { level: 0, disposition: -1 });
    const { controls } = await describeIt(sheet);
    expect(controls.counts.map(({ pool, value }) => [pool, value])).toEqual([
      ["progress", "2"],
      ["difficulty", "6"],
      ["rounds", "—"],
    ]);
    for (const kind of ["progress", "progress", "difficulty", "rounds"]) press(sheet, "stepCount", { kind, by: "1" });
    await settled();
    const { progressDice, difficulty, loomingTurns } = sheet.actor.system;
    expect([progressDice, difficulty, loomingTurns]).toEqual([4, 7, 1]);
  });

  it("is completed as an achievement completes it, and opened again", async () => {
    stubGame({ isGM: true });
    const once = sheetOf({ progressDice: 5, loomingTurns: 2 });
    await press(once, "toggleCompleted");
    expect(once.actor.system).toMatchObject({ completed: true, progressDice: 0, completions: 0 });
    const shown = await describeIt(once);
    expect(shown.progress).toMatchObject({ text: "6 / 6", width: 100 });
    expect(shown.state).toMatchObject({ completed: "Completed", looming: "" });
    expect(shown.controls).toEqual({ isShown: true, finish: expect.objectContaining({ label: "Reopen" }) });
    await press(once, "toggleCompleted");
    expect(once.actor.system).toMatchObject({ completed: false, progressDice: 0, loomingTurns: 2 });

    const often = sheetOf({ progressDice: 5, repeatable: true, completions: 1 });
    await press(often, "toggleCompleted");
    expect(often.actor.system).toMatchObject({ completed: false, progressDice: 0, completions: 2 });
  });

  it("says that it was completed once, or can be completed more often", async () => {
    const note = async (system, of) => (await describeIt(sheetOf(system, of))).state.note;
    expect(await note({ completions: 1, repeatable: true })).toContain("once");
    expect(await note({ completions: 0, repeatable: true })).toBe("Can be completed more than once");
    expect(await note({ completions: 3, repeatable: false })).toBe("");
    expect(await note({ completions: 3, repeatable: true }, { disposition: -1 })).toBe(
      "Can be completed more than once",
    );
  });
});

describe("every window", () => {
  it.each([BriefSheet, ...Object.values(SHEETS)].map((Sheet) => [Sheet.name, Sheet]))(
    "fetches its templates before it opens, and passes a failure on: %s",
    async (_name, Sheet) => {
      await Sheet.prepare();
      expect(loadTemplates).toHaveBeenCalledWith(Object.values(Sheet.PARTS).map(({ template }) => template));
      loadTemplates.mockRejectedValue(new Error("gone"));
      await expect(Sheet.prepare()).rejects.toThrow("gone");
    },
  );

  it("listens while it is open, and to what of a token matters", async () => {
    const actor = makeActor({ type: "npc" });
    const sheet = new SHEETS.npc({ document: actor });
    sheet.render = vi.fn();
    vi.useFakeTimers();
    await sheet._onFirstRender({}, {});
    const on = new Map(hooks.on.mock.calls);
    on.get("updateToken")({}, { x: 5 });
    vi.advanceTimersByTime(1000);
    expect(sheet.render).not.toHaveBeenCalled();
    // Two changes at once are drawn once.
    on.get("updateToken")({}, { disposition: 1 });
    on.get("updateCombat")({}, {});
    vi.advanceTimersByTime(1000);
    expect(sheet.render).toHaveBeenCalledOnce();
    sheet._onClose({});
    vi.useRealTimers();
    expect(hooks.off.mock.calls).toEqual(hooks.on.mock.calls);
  });

  it("keeps the old name when the field was emptied", () => {
    stubGame({ isGM: true });
    const sheet = new GoalSheet({ document: makeActor({ type: "goal" }) });
    const form = { elements: { name: { value: " " } } };
    expect(sheet._processFormData(null, form, { name: " ", img: "x" })).toEqual({ img: "x" });
    expect(form.elements.name.value).toBe("Hero");
  });
});
