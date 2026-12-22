import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/** Stands in for Foundry's class: gives back the options it was drawn with. */
class CoreMessage {
  constructor(data) {
    Object.assign(this, { type: "strike", isContentVisible: true, system: { name: "Obliterator" } }, data);
  }

  async renderHTML(options) {
    return options;
  }
}
vi.stubGlobal("foundry", { documents: { ChatMessage: CoreMessage } });
vi.stubGlobal("game", { i18n: { localize: (key) => key } });
const { AnimaPrimeChatMessage } = await import("../../src/documents/chat-message.mjs");

const gm = { isGM: true };
const player = { isGM: false };
const NOT_BY_GM = "ANIMAPRIME.Card.NotByGM";

describe("a card in the chat", () => {
  const renderer = vi.fn(async ({ system }) => `card of ${system.name}`);
  const draw = (data) => new AnimaPrimeChatMessage(data).renderHTML({ canDelete: true });

  beforeEach(() => {
    AnimaPrimeChatMessage.cardRenderers = { strike: renderer };
  });
  afterEach(() => renderer.mockClear());

  it("is drawn when a GM made it", async () => {
    expect(await draw({ author: gm })).toEqual({ canDelete: true, card: "card of Obliterator" });
  });

  it("is a line of text when a player made it, and its data is not even read", async () => {
    expect(await draw({ author: player })).toEqual({ canDelete: true, card: NOT_BY_GM });
    expect(renderer).not.toHaveBeenCalled();
  });

  it("stays when the user who made it was deleted", async () => {
    expect(await draw({ author: null })).toMatchObject({ card: "card of Obliterator" });
  });

  it("leaves ordinary messages and those this user may not read to Foundry", async () => {
    expect(await draw({ author: player, type: "base" })).toEqual({ canDelete: true });
    expect(await draw({ author: gm, isContentVisible: false })).toEqual({ canDelete: true });
  });

  it("that cannot be drawn does not stop the log", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    renderer.mockRejectedValueOnce(new Error("broken"));
    expect(await draw({ author: gm })).toMatchObject({ card: "ANIMAPRIME.Card.Broken" });
    expect(error).toHaveBeenCalled();
    error.mockRestore();
  });
});
