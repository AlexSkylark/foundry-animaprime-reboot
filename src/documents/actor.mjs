import { ACTOR_TYPES } from "../config/constants.mjs";
import { dispositionOf } from "../rules/sides.mjs";

export class AnimaPrimeActor extends foundry.documents.Actor {
  /**
   * Every client loads this file, but few ever create an actor: what a new one gets is in a file of its own.
   * It is handed `dispositionOf` because an import of its own would make the build split what everybody loads further.
   * @inheritDoc
   */
  async _preCreate(data, options, user) {
    if ((await super._preCreate(data, options, user)) === false) return false;
    const { prepareNew } = await import("./new-actor.mjs");
    prepareNew(this, data, dispositionOf);
  }

  /** Nobody makes a new actor of a retired type. @inheritDoc */
  static createDialog(data, operation, options, ...more) {
    return super.createDialog(data, operation, { types: ACTOR_TYPES, ...options }, ...more);
  }
}
