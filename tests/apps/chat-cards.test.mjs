import { beforeEach, describe, expect, it, vi } from "vitest";

// What Foundry's chat does with our cards: what the entry hangs onto its hooks, and what a card does once it is drawn.
// Hooks, elements and the channel are replaced.

const request = vi.hoisted(() => vi.fn(async () => {}));
const loadWindow = vi.hoisted(() => vi.fn());
vi.mock("../../src/apps/request.mjs", () => ({ request }));
vi.mock("../../src/apps/windows.mjs", () => ({ loadWindow }));
vi.mock("../../src/documents/units.mjs", () => ({ nameOnCard: ({ name }) => name, unitOfCard: vi.fn() }));
vi.stubGlobal("foundry", {
  abstract: { TypeDataModel: class {} },
  data: { fields: new Proxy({}, { get: () => class {} }) },
});
const { cardRenderers, connectCards } = await import("../../src/apps/chat-cards.mjs");
const { drawCard } = await import("../../src/apps/chat-card.mjs");
const { unitOfCard } = await import("../../src/documents/units.mjs");

let hooks;
let play;
const finishCard = vi.fn();
/** What the template was given last. */
let context;
/** The log it is in. */
let list;
/** The buttons and the parts that open of the card that was drawn last. */
let drawn;

function elementOf({ waiting, sections, textsLabel }) {
  const listening = (more) => ({
    addEventListener(_type, listener) {
      this.fire = listener;
    },
    ...more,
  });
  const buttons = (waiting?.actions ?? []).map(({ action }) => ({
    ...listening({ dataset: { action } }),
    press(event = { detail: 1 }) {
      return this.fire(event);
    },
  }));
  const folds = [
    ...(textsLabel ? ["texts"] : []),
    ...sections.flatMap(({ isFolded }, i) => (isFolded ? [String(i)] : [])),
  ].map((fold) => listening({ dataset: { fold }, open: false }));
  drawn = { buttons, folds };
  return {
    querySelectorAll: (selector) => (selector.includes("data-action") ? buttons : folds),
    closest: () => ({ parentElement: list }),
  };
}

beforeEach(() => {
  hooks = {};
  play = vi.fn();
  unitOfCard.mockReset();
  request.mockClear();
  vi.stubGlobal("Hooks", { on: (name, listener) => (hooks[name] = listener) });
  vi.stubGlobal("CONFIG", { sounds: { dice: "dice.wav" } });
  vi.stubGlobal("game", {
    audio: { play, interface: "own" },
    user: { isGM: false },
    i18n: { localize: (key) => key },
    "animaprime-reboot": { finishCard },
  });
  vi.stubGlobal("foundry", {
    utils: { fromUuidSync: () => null, parseHTML: (html) => html },
    applications: {
      handlebars: {
        loadTemplates: vi.fn(),
        renderTemplate: async (_path, given) => elementOf((context = given)),
      },
    },
  });
  connectCards();
});

describe("in the log", () => {
  const inLog = (action, canClose) => {
    const classes = [];
    const card = { querySelector: (selector) => (action && selector.includes(`"card.${action}"`) ? {} : null) };
    const element = {
      classList: { add: (...names) => classes.push(...names) },
      querySelector: () => card,
      _lifeSpan: 0,
    };
    hooks.renderChatMessageHTML({}, element, { canClose });
    // As Foundry does while it shows the message beside a closed sidebar.
    for (let tick = 0; tick < 20; tick++) element._lifeSpan += 500;
    return { classes, age: element._lifeSpan };
  };

  it("a card that waits for this user does not grow old, any other one does (D4)", () => {
    expect(inLog("choose", true).age).toBe(0);
    expect(inLog("commit", true).age).toBe(0);
    expect(inLog("retract", true).age).toBe(10_000);
    expect(inLog(null, true).age).toBe(10_000);
    expect(inLog("commit", false).age).toBe(10_000);
  });

  it("the message is the frame of its card, and messages of others are left alone", () => {
    expect(inLog(null, false).classes).toContain("ap-message");
    const element = { classList: { add: vi.fn() }, querySelector: () => null };
    hooks.renderChatMessageHTML({}, element, {});
    expect(element.classList.add).not.toHaveBeenCalled();
  });

  it("dice sound when a card that was opened is rolled, for who sees it, and at no other change", () => {
    const update = (system, visible = true) => hooks.updateChatMessage({ visible }, system && { system });
    update({ given: null, state: "cancelled" });
    update({ state: "committed" });
    update({ rerolls: 1, faces: [1] });
    update({ given: null, state: "pending" }, false);
    hooks.updateChatMessage({ visible: true }, { flags: {} });
    expect(play).not.toHaveBeenCalled();
    update({ given: null, state: "pending" });
    expect(play).toHaveBeenCalledExactlyOnceWith("dice.wav", { context: "own" });
  });

  it("every type is drawn by the file that comes with the first card", async () => {
    loadWindow.mockResolvedValue({ drawCard: async ({ type }) => type });
    for (const [type, render] of Object.entries(cardRenderers)) expect(await render({ type })).toBe(type);
    expect(loadWindow).toHaveBeenCalledWith("chat-card");
  });
});

describe("a card", () => {
  const power = { actionType: "power", name: "Focus", img: "", targets: [], notes: [], scriptDice: [], rerolls: 3 };
  const message = (system) => ({ uuid: "ChatMessage.a", type: "action", system: { ...power, ...system } });
  const mine = { actor: { type: "character", isOwner: true, system: { reroll: 2 } } };

  it("asks for what its buttons say, names the roll that was seen, and once at a time", async () => {
    unitOfCard.mockReturnValue(mine);
    await drawCard(message({ state: "pending" }));
    const [reroll, commit] = drawn.buttons;
    const pressed = reroll.press();
    expect([reroll.disabled, commit.disabled]).toEqual([true, true]);
    await pressed;
    expect(request).toHaveBeenCalledExactlyOnceWith("rerollCard", { message: "ChatMessage.a", rerolls: 3 });
    expect(commit.disabled).toBe(false);
    await commit.press();
    expect(request).toHaveBeenLastCalledWith("commitCard", { message: "ChatMessage.a", rerolls: 3 });
  });

  it("gives the keyboard to the new buttons, and leaves a mouse alone", async () => {
    unitOfCard.mockReturnValue(mine);
    const focus = vi.fn();
    const page = { body: {}, activeElement: null };
    page.activeElement = page.body;
    list = { ownerDocument: page, querySelector: vi.fn(() => ({ focus })) };
    await drawCard({ ...message({ state: "pending" }), id: "a" });
    await drawn.buttons[0].press({ detail: 1 });
    expect(focus).not.toHaveBeenCalled();
    await drawn.buttons[0].press({ detail: 0 });
    expect(focus).toHaveBeenCalledOnce();
    expect(list.querySelector.mock.calls[0][0]).toContain('[data-message-id="a"]');
  });

  it("that was opened goes back to the dialog", async () => {
    unitOfCard.mockReturnValue(mine);
    const opened = message({ state: "choosing", charge: 0, given: {}, aimed: [] });
    await drawCard(opened);
    await drawn.buttons[0].press();
    expect(finishCard).toHaveBeenCalledExactlyOnceWith(opened);
  });

  it("has no buttons for others, and does not look for its unit once it is done", async () => {
    unitOfCard.mockReturnValue({ actor: { ...mine.actor, isOwner: false } });
    await drawCard(message({ state: "pending" }));
    expect(context.waiting.actions).toEqual([]);
    unitOfCard.mockClear();
    await drawCard(message({ state: "committed" }));
    expect(unitOfCard).not.toHaveBeenCalled();
  });

  it("keeps open what the user opened when it is drawn again", async () => {
    globalThis.foundry.utils.fromUuidSync = () => ({ system: { description: "Words" } });
    const strike = { ...message({ state: "committed", item: "Item.a", outcomes: [], targets: [] }), type: "strike" };
    await drawCard(strike);
    const [texts] = drawn.folds;
    expect(texts.open).toBe(false);
    texts.open = true;
    texts.fire();
    await drawCard(strike);
    expect(drawn.folds[0].open).toBe(true);
    await drawCard({ ...strike, uuid: "ChatMessage.b" });
    expect(drawn.folds[0].open).toBe(false);
  });
});
