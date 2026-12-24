/**
 * The sign that a unit has a boost armed, drawn as though it were a condition. It is none: nobody gives or takes it, no
 * script asks for it, and a wound does not end it. It is read from the fights, so it is there exactly as long as the boost:
 * until an action uses it, somebody takes it back, or the turn ends.
 */
import { assetPath } from "../config/constants.mjs";
import { unitOfToken } from "../documents/units.mjs";
import { armedBoostOf } from "../net/turn-gate.mjs";
import { CONDITIONS } from "../rules/conditions.mjs";

/** With the picture of `supported` (owner, 2026-12-23). */
const { icon } = CONDITIONS.find(({ id }) => id === "supported");
const SIGN = { id: "boosted", icon: assetPath(`icons/${icon}`) };

/** @param {{ id: string }} unit  @returns {{ id: string, icon: string }|null} */
export const boostedSign = (unit) => (armedBoostOf(unit) ? SIGN : null);

/** Call once, in `init`: tokens show it too, after their conditions. */
export function connectTokens() {
  CONFIG.Token.objectClass = class extends CONFIG.Token.objectClass {
    /** @inheritDoc */
    async _drawEffects() {
      await super._drawEffects();
      const unit = unitOfToken(this.document);
      const sign = unit && boostedSign(unit);
      if (!sign) return;
      await this._drawEffect(sign.icon, null);
      this.renderFlags.set({ refreshEffects: true });
    }
  };

  // Not a change of the actor, so Foundry does not draw its tokens again.
  const redraw = () => {
    if (!canvas.ready) return;
    // eslint-disable-next-line no-restricted-syntax -- only what is looked at is drawn
    for (const token of canvas.tokens.placeables) token.renderFlags.set({ redrawEffects: true });
  };
  Hooks.on("updateCombat", (_fight, { system }) => system?.boosts && redraw());
  Hooks.on("deleteCombat", ({ system }) => system.boosts.length && redraw());
}
