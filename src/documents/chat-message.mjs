import { nameOnCard } from "./units.mjs";

/**
 * Chat cards are drawn from `message.system` each time they are shown (ADR-0007). `content` stays empty.
 *
 * @typedef {(message: AnimaPrimeChatMessage) => Promise<HTMLElement>} CardRenderer
 *   Returns what goes into the message. It runs on every client, so it leaves out what this user may not see: hiding it
 *   with CSS is not enough.
 */
export class AnimaPrimeChatMessage extends foundry.documents.ChatMessage {
  /** By message type, filled by the entry point. Types that are not here are left to Foundry. */
  static cardRenderers = /** @type {Record<string, CardRenderer>} */ ({});

  /**
   * The name in the header. The card of a hidden unit has a speaker without any, where Foundry would name the GM.
   * @inheritDoc
   */
  get alias() {
    const { unit, actor } = this.system ?? {};
    return unit && !this.speaker.alias ? nameOnCard({ unit, actor }) : super.alias;
  }

  /** @inheritDoc */
  async renderHTML(options = {}) {
    const renderCard = this.constructor.cardRenderers[this.type];
    if (!renderCard || !this.isContentVisible) return super.renderHTML(options);
    // Players can create messages of any type, but only as themselves (ADR-0008), so nobody can post as a user who is
    // gone: the cards of a deleted GM stay.
    if (this.author && !this.author.isGM) {
      return super.renderHTML({ ...options, card: game.i18n.localize("ANIMAPRIME.Card.NotByGM") });
    }
    let card;
    try {
      card = await renderCard(this);
    } catch (err) {
      // One card that cannot be drawn must not keep the chat log from showing the others.
      console.error(`${this.uuid} could not be drawn`, err);
      card = game.i18n.localize("ANIMAPRIME.Card.Broken");
    }
    // Foundry hands unknown options on to the hook below.
    return super.renderHTML({ ...options, card });
  }
}

/**
 * Puts the card into the message Foundry has just built. A hook, because modules that decorate messages listen to the
 * same one, and must find the card in place: call this in `init`, before they do.
 */
export function placeCards() {
  Hooks.on("renderChatMessageHTML", (_message, html, context) => {
    if (context?.card) html.querySelector(".message-content").replaceChildren(context.card);
  });
}
