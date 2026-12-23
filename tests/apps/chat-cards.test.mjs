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
/** What the file of the cards hangs onto the hooks when it is loaded. */
const onLoad = {};
vi.stubGlobal("Hooks", { on: (name, listener) => (onLoad[name] = listener) });
const { cardRenderers, connectCards } = await import("../../src/apps/chat-cards.mjs");
const { drawCard } = await import("../../src/apps/chat-card.mjs");
const { unitOfCard } = await import("../../src/documents/units.mjs");

let hooks;
let play;
const finishCard = vi.fn();
const rerollCard = vi.fn(async () => {});
const commitCard = vi.fn(async () => {});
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
  for (const fake of [request, rerollCard, commitCard]) fake.mockClear();
  vi.stubGlobal("ui", { chat: null });
  vi.stubGlobal("Hooks", { on: (name, listener) => (hooks[name] = listener) });
  vi.stubGlobal("CONFIG", { sounds: { dice: "dice.wav" } });
  vi.stubGlobal("game", {
    audio: { play, interface: "own" },
    user: { isGM: false },
    i18n: { localize: (key) => key },
    "animaprime-reboot": { finishCard, rerollCard, commitCard },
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

  it("whoever is at the bottom stays there when a card in the log is drawn higher, and nobody else is moved", () => {
    const logOf = ({ isAtBottom = true, isThere = true, scrollTop = 100 } = {}) => {
      const frames = [];
      const scroll = {
        scrollTop,
        ownerDocument: { defaultView: { requestAnimationFrame: (draw) => frames.push(draw) } },
      };
      const message = { closest: (selector) => (selector === ".chat-scroll" ? scroll : null) };
      const element = {
        querySelector: (selector) => (isThere && selector === '.chat-scroll [data-message-id="a"]' ? message : null),
      };
      return { isAtBottom, element, scroll, scrollBottom: vi.fn(), draw: () => frames.forEach((frame) => frame()) };
    };
    const moved = (options, { canClose, meanwhile = () => {}, popout } = {}) => {
      const log = logOf(options);
      vi.stubGlobal("ui", { chat: { ...log, popout } });
      const element = { classList: { add: vi.fn() }, querySelector: () => ({ querySelector: () => null }) };
      hooks.renderChatMessageHTML({ id: "a" }, element, { canClose });
      expect(log.scrollBottom).not.toHaveBeenCalled();
      meanwhile(log.scroll);
      log.draw();
      return log.scrollBottom.mock.calls.length;
    };
    expect(moved()).toBe(1);
    // Scrolled up before, or while it was drawn.
    expect(moved({ isAtBottom: false })).toBe(0);
    expect(moved({}, { meanwhile: (scroll) => (scroll.scrollTop = 40) })).toBe(0);
    // A new message is Foundry's, and what is shown beside a closed sidebar is not in the log.
    expect(moved({ isThere: false })).toBe(0);
    expect(moved({}, { canClose: true })).toBe(0);
    const popout = logOf();
    moved({ isAtBottom: false }, { popout });
    popout.draw();
    expect(popout.scrollBottom).toHaveBeenCalledOnce();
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
  const rolled = (system) => ({ ...message({ outcomes: [], ...system }), type: "strike" });
  const mine = { actor: { type: "character", isOwner: true, system: { reroll: 2 } } };

  it("asks for what its buttons say, names the roll that was seen, and once at a time", async () => {
    unitOfCard.mockReturnValue(mine);
    await drawCard(rolled({ state: "pending" }));
    const [reroll, commit] = drawn.buttons;
    const pressed = reroll.press();
    expect([reroll.disabled, commit.disabled]).toEqual([true, true]);
    await pressed;
    expect(rerollCard.mock.calls).toMatchObject([[{ uuid: "ChatMessage.a" }, { rerolls: 3 }]]);
    expect(commit.disabled).toBe(false);
    await commit.press();
    expect(commitCard.mock.calls).toMatchObject([[{ uuid: "ChatMessage.a" }, { rerolls: 3 }]]);
  });

  it("gives the keyboard to the new buttons, and leaves a mouse alone", async () => {
    unitOfCard.mockReturnValue(mine);
    const focus = vi.fn();
    const page = { body: {}, activeElement: null };
    page.activeElement = page.body;
    list = { ownerDocument: page, querySelector: vi.fn(() => ({ focus })) };
    await drawCard({ ...rolled({ state: "pending" }), id: "a" });
    await drawn.buttons[0].press({ detail: 1 });
    expect(focus).not.toHaveBeenCalled();
    await drawn.buttons[0].press({ detail: 0 });
    expect(focus).toHaveBeenCalledOnce();
    expect(list.querySelector.mock.calls[0][0]).toContain('[data-message-id="a"]');
  });

  it("of an armed boost is taken back by the id of its card, not by a roll", async () => {
    unitOfCard.mockReturnValue(mine);
    await drawCard({ ...message({ state: "pending" }), id: "a" });
    expect(drawn.buttons).toHaveLength(1);
    await drawn.buttons[0].press();
    expect(request).toHaveBeenCalledExactlyOnceWith("retractBoost", { boost: "a" });
  });

  it("that waits is drawn again when its unit has other rerolls left, but not while its own button works", async () => {
    unitOfCard.mockReturnValue(mine);
    const updateMessage = vi.fn();
    const inLog = { querySelector: (selector) => (selector.includes("old") ? null : {}) };
    vi.stubGlobal("ui", { chat: { element: inLog, updateMessage } });
    const [a, b] = ["a", "b"].map((id) => ({ ...rolled({ state: "pending" }), id }));
    const others = [
      { ...rolled({ state: "committed" }), id: "c" },
      { ...a, id: "old" },
      { id: "d", type: "base" },
    ];
    globalThis.game.messages = [a, b, ...others];
    const drawnAgain = () => updateMessage.mock.calls.map(([{ id }]) => id);
    onLoad.updateActor(mine.actor, { system: { strikeDice: 1 } });
    onLoad.updateActor({}, { system: { reroll: 1 } });
    onLoad.updateActor(mine.actor, { name: "Hero" });
    expect(drawnAgain()).toEqual([]);
    await drawCard(a);
    rerollCard.mockImplementationOnce(async () => onLoad.updateActor(mine.actor, { system: { reroll: 1 } }));
    await drawn.buttons[0].press();
    expect(drawnAgain()).toEqual(["b"]);
    onLoad.updateActor(mine.actor, { system: { reroll: 0 } });
    expect(drawnAgain()).toEqual(["b", "a", "b"]);
  });

  it("that was opened goes back to the dialog", async () => {
    unitOfCard.mockReturnValue(mine);
    const opened = message({ state: "choosing", charge: 0, given: {}, aimed: [] });
    globalThis.foundry.utils.fromUuidSync = () => ({ system: {} });
    await drawCard(opened);
    await drawn.buttons[0].press();
    expect(finishCard).toHaveBeenCalledExactlyOnceWith(opened);
  });

  it("that nobody can choose for any more is ended by a GM", async () => {
    unitOfCard.mockReturnValue(mine);
    globalThis.game.user.isGM = true;
    const stuck = rolled({ state: "choosing", charge: 1, given: {}, aimed: [], item: "Item.gone" });
    await drawCard(stuck);
    await drawn.buttons[0].press();
    expect(request).toHaveBeenCalledExactlyOnceWith("commitCard", { message: "ChatMessage.a", rerolls: 3 });
    globalThis.foundry.utils.fromUuidSync = () => ({ system: {} });
    await drawCard(stuck);
    expect(drawn.buttons.map(({ dataset }) => dataset.action)).toEqual(["card.choose"]);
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
