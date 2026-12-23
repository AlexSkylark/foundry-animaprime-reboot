/**
 * The reduced window of a unit, for whoever does not play it (docs/visual-identity.md, G26): wounds, defense and threat
 * of a friendly one, the words of G24 for one whose numbers are secret. There is nothing to change in it.
 */
import { mayReadNumbers } from "./actor-view.mjs";
import { FIGHT_EVENTS, unitView } from "./actor-window.mjs";
import { BRIEF_CONTENT } from "./brief-parts.mjs";
import { SmallSheet, partAt } from "./small-sheet.mjs";

export class BriefSheet extends SmallSheet {
  /** The build may rename classes, and Foundry makes element ids and hook names from this. */
  static name = "BriefSheet";

  static view = "brief";
  static EVENTS = FIGHT_EVENTS;

  static PARTS = {
    layout: partAt("brief-layout", { root: true }),
    header: partAt("small-header"),
    health: partAt("brief-line"),
    threat: partAt("brief-line"),
    chips: partAt("brief-chips"),
  };

  /** Not even for its owner, while its numbers are secret. @inheritDoc */
  get isEditable() {
    return false;
  }

  /** @inheritDoc */
  _describeParts() {
    const { actor, title: name } = this;
    return this._describe(BRIEF_CONTENT, { ...unitView(actor), name, isSecret: !mayReadNumbers(actor) });
  }
}
