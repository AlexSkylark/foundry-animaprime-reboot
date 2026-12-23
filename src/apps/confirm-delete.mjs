/** Asks before a card, trait or resistance is deleted. A file of its own: only who edits a sheet needs it (ADR-0009). */
import { footOf } from "./options-view.mjs";
import { Question, partAt } from "./question.mjs";

const say = (key, data) => game.i18n.localize(`ANIMAPRIME.Delete.${key}`, data);
/** What the texts call it. All else is a card. */
const KINDS = ["skill", "resistance"];

export class DeleteDialog extends Question {
  /** The build may rename classes, and Foundry makes hook names from this. */
  static name = "DeleteDialog";

  static PARTS = { body: partAt("confirm"), foot: partAt("foot") };

  #item;

  /** @param {Item} item */
  constructor(item) {
    const kind = KINDS.includes(item.type) ? item.type : "card";
    super({ window: { title: `ANIMAPRIME.Delete.Title.${kind}` }, position: { width: 420 } });
    this.#item = { kind, name: item.name, owner: item.actor?.name ?? "" };
  }

  /** @inheritDoc */
  _describeParts() {
    const { kind, name, owner } = this.#item;
    return {
      body: { question: say("Question", { name }), text: say(`Text.${kind}`, { name: owner }) },
      foot: footOf(say(`Title.${kind}`), (key, data) => game.i18n.localize(key, data), { isDanger: true }),
    };
  }

  /** The harmless one: this cannot be undone. @inheritDoc */
  _firstControl() {
    return this.element.querySelector('[data-action="cancel"]');
  }
}

/** @param {Item} item  @returns {Promise<boolean>} whether it was deleted */
export async function confirmDelete(item) {
  if (!(await new DeleteDialog(item).ask())) return false;
  // Somebody else may have deleted it meanwhile.
  if (item.parent?.items.has(item.id)) await item.delete();
  return true;
}
