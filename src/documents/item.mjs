import { ACTION_TYPES, DEFAULT_ITEM_ICONS } from "../config/constants.mjs";

export class AnimaPrimeItem extends foundry.documents.Item {
  /** True for items that are played as actions in a conflict. */
  get isAction() {
    return ACTION_TYPES.includes(this.type);
  }

  /** @inheritDoc */
  async _preCreate(data, options, user) {
    if ((await super._preCreate(data, options, user)) === false) return false;
    const icon = DEFAULT_ITEM_ICONS[this.type];
    if (icon && (!data.img || data.img === this.constructor.DEFAULT_ICON)) this.updateSource({ img: icon });
  }
}
