import { SYSTEM_ID } from "../config/constants.mjs";
import { fieldsOf } from "./trust.mjs";

/** Who a document is, whose it is, and what stands in it: no effect has any business there. */
const FIXED = ["_id", "type", "ownership", "items", "effects", "delta", "actorId", "actorLink"];

/**
 * Whether an effect may change this path of a document: a field of its data model that players may write themselves. A
 * player can give their own actor any effect, and Foundry follows its path wherever it leads, on the GM's page too.
 * `system.category` changes what is read after effects, `_source.system.category` even the stored value in memory, which the
 * GM's client goes by.
 * @param {Actor|Item|TokenDocument} target
 * @param {string} key
 */
export function mayChange(target, key) {
  const [root, name] = key.split(".");
  if (root === "system") return Boolean(target.system?.schema?.fields[name]) && !fieldsOf(target).includes(name);
  if (root === "flags") return Boolean(name) && name !== SYSTEM_ID;
  return !FIXED.includes(root) && Boolean(target.getFieldForProperty(key));
}

/** The text for the name of a condition, when that is all an effect gives. */
function nameOfCondition({ statuses }) {
  const [id, ...others] = statuses;
  return others.length ? null : (CONFIG.statusEffects[id]?.name ?? null);
}

export class AnimaPrimeActiveEffect extends foundry.documents.ActiveEffect {
  /**
   * A condition gets its name in the language of whoever applies it. That it is the usual name is noted with it, so that
   * everybody reads their own, until somebody gives the effect another name.
   * @inheritDoc
   */
  async _preCreate(data, options, user) {
    if ((await super._preCreate(data, options, user)) === false) return false;
    const name = nameOfCondition(this);
    if (name && game.i18n.localize(name) === this._source.name)
      this.updateSource({ [`flags.${SYSTEM_ID}.usualName`]: this._source.name });
  }

  /** @inheritDoc */
  prepareBaseData() {
    super.prepareBaseData();
    const { name, flags } = this._source;
    const usual = flags[SYSTEM_ID]?.usualName === name && nameOfCondition(this);
    if (usual) this.name = game.i18n.localize(usual);
  }

  /** @override */
  static applyChange(target, change, options) {
    return mayChange(target, change.key) ? super.applyChange(target, change, options) : {};
  }
}
