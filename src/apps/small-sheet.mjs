/** What the small windows of actors share, besides what all windows of actors do: size, look and the name in the title. */
import { templatePath } from "../config/constants.mjs";
import { nameForReader } from "./actor-view.mjs";
import { ActorWindow } from "./actor-window.mjs";

/** An entry of their PARTS. */
export const partAt = (name, more) => ({ template: templatePath(`sheets/${name}.hbs`), ...more });

export class SmallSheet extends ActorWindow {
  /** The build may rename classes, and Foundry makes the names of hooks from this. */
  static name = "SmallSheet";

  static DEFAULT_OPTIONS = {
    classes: ["small-sheet"],
    position: { width: 420, height: "auto" },
  };

  /** @inheritDoc */
  get title() {
    return nameForReader(this.actor);
  }
}
