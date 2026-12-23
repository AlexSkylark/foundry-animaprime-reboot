/**
 * The reduced window of a unit, for whoever does not play it (docs/visual-identity.md, G26): wounds, defense and threat
 * of a friendly one, the words of G24 for one whose numbers are secret. There is nothing to change in it.
 */
import { templatePath } from "../config/constants.mjs";
import { conditionsOf } from "../data/actor-models.mjs";
import { actingUnitOf, isFallen } from "../documents/units.mjs";
import { mayReadNumbers, nameForReader } from "./actor-view.mjs";
import { ActorWindow, FIGHT_EVENTS, allConditions } from "./actor-window.mjs";
import { BRIEF_CONTENT } from "./brief-parts.mjs";
import { timesOf } from "./lasting.mjs";

const template = (name, more) => ({ template: templatePath(`sheets/${name}.hbs`), ...more });

export class BriefSheet extends ActorWindow {
  /** The build may rename classes, and Foundry makes element ids and hook names from this. */
  static name = "BriefSheet";

  static DEFAULT_OPTIONS = {
    classes: ["small-sheet"],
    position: { width: 420, height: "auto" },
  };

  static view = "brief";
  static EVENTS = FIGHT_EVENTS;

  static PARTS = {
    layout: template("brief-layout", { root: true }),
    header: template("small-header"),
    health: template("brief-line"),
    threat: template("brief-line"),
    chips: template("brief-chips"),
  };

  /** Not even for its owner, while its numbers are secret. @inheritDoc */
  get isEditable() {
    return false;
  }

  /** @inheritDoc */
  get title() {
    return nameForReader(this.actor);
  }

  /** @inheritDoc */
  _describeParts() {
    const { actor } = this;
    const { system, img, type } = actor;
    const unit = actingUnitOf(actor);
    const view = {
      ...{ name: this.title, img, type, system, allConditions },
      stored: system._source,
      defense: system.effectiveDefense,
      isFallen: unit ? isFallen(unit) : system.isDefeated,
      conditions: conditionsOf(actor),
      times: timesOf(actor),
      isSecret: !mayReadNumbers(actor),
    };
    const say = (key, data) => game.i18n.localize(key, data);
    return Object.fromEntries(Object.entries(BRIEF_CONTENT).map(([id, part]) => [id, part(view, say)]));
  }
}

export const prepare = () => BriefSheet.prepare();
