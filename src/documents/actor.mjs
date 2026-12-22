import { UNIT_TYPES } from "../config/constants.mjs";

export class AnimaPrimeActor extends foundry.documents.Actor {
  /** True for actors that fight (everything except goals). */
  get isUnit() {
    return UNIT_TYPES.includes(this.type);
  }

  /** @param {string} conditionId  A status id from rules/conditions.mjs */
  hasCondition(conditionId) {
    return this.statuses.has(conditionId);
  }

  /** Token disposition of this actor: its own token's when unlinked, else the prototype's. */
  get disposition() {
    return this.token?.disposition ?? this.prototypeToken.disposition;
  }
}
