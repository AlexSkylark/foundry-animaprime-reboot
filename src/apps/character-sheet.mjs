/** The sheet of a character (docs/visual-identity.md, page 1 of the proofs). Loaded when one is opened. */
import { isBackground } from "./unit-parts.mjs";
import { UnitSheet, partsOf } from "./unit-sheet.mjs";

export class CharacterSheet extends UnitSheet {
  /** The build may rename classes, and Foundry makes element ids and hook names from this. */
  static name = "CharacterSheet";

  static PARTS = partsOf("character", [
    ...["portrait", "background", "traits", "rolls", "header", "passion", "resistances", "rerolls"],
    ...["focus", "strike", "charge", "threat", "chips", "tabs", "own", "basic"],
  ]);

  static DEFAULT_OPTIONS = { actions: { explainPassion: CharacterSheet.#explainPassion } };

  /** A background that is too long is not taken: the one before stands there again. @inheritDoc */
  _onChangeForm(formConfig, event) {
    const { target } = event;
    if (target.name === "system.background" && !isBackground(target.value)) {
      target.value = this.actor.system._source.background;
      ui.notifications.warn("ANIMAPRIME.Sheet.BackgroundHint", { localize: true, console: false });
      return;
    }
    super._onChangeForm(formConfig, event);
  }

  /** What the mouse is shown by resting on it, for the keyboard and for a finger. Pressed again, or left, it goes. */
  static #explainPassion(_event, target) {
    const { tooltip } = game;
    if (tooltip.element === target) {
      tooltip.deactivate();
      return;
    }
    tooltip.activate(target);
    target.addEventListener("blur", () => tooltip.element === target && tooltip.deactivate(), { once: true });
  }
}

export const prepare = () => CharacterSheet.prepare();
