/**
 * Playing a card from this client: look whether it can be used, let the user choose, ask the GM's client, show what it
 * says (docs/architecture.md §2). Nothing is spent before the choice is made, nor when the dialog is closed.
 */
import { actingUnitOf, distinctUnits, unitOfToken, uuidOfUnit } from "../documents/units.mjs";
import { checkAction, checkChoices } from "../net/action-checks.mjs";
import { describeBeing, describeCard } from "../net/beings.mjs";
import { QueryError, askGM } from "../net/queries.mjs";
import { mayActNow } from "../net/turn-gate.mjs";
import { optionsOf, skillOptions } from "./action-options.mjs";

/** @typedef {import("../net/use-action.mjs").ActionAnswer} ActionAnswer */

const say = ({ key, data }) => game.i18n.localize(key, data);

/** @returns {null} */
function warn(notice) {
  ui.notifications.warn(say(notice), { console: false });
  return null;
}

/**
 * Asks the GM's client and shows why not, if not. Without an answer the request may have gone through, so asking again is
 * offered under the same id, which cannot do it twice.
 * @param {string} name  Of the query.
 * @param {object} data
 * @returns {Promise<ActionAnswer|null>}
 */
export async function request(name, data) {
  const id = foundry.utils.randomID();
  for (;;) {
    try {
      const answer = await askGM(name, data, { id });
      for (const notice of answer?.notices ?? []) ui.notifications.info(say(notice), { console: false });
      return answer;
    } catch (error) {
      if (!(error instanceof QueryError)) throw error;
      if (error.code !== "noAnswer") {
        ui.notifications.warn(error.message, { console: false });
        return null;
      }
      const isAgain = await foundry.applications.api.DialogV2.confirm({
        window: { title: "ANIMAPRIME.Action.NoAnswerTitle" },
        content: `<p>${game.i18n.localize("ANIMAPRIME.Action.AskAgain")}</p>`,
      });
      if (!isAgain) return null;
    }
  }
}

/** Who may see the card, as chosen above the chat's text field. It goes with the request. */
const chatMode = () => game.settings.get("core", "messageMode");

/** Forget the targets once they were used, as the legacy system does. */
function releaseTargets() {
  // Targets are what this user marked on the scene in view, whoever acts.
  // eslint-disable-next-line no-restricted-syntax
  if (game.user.targets.size) canvas.tokens?.setTargets([]);
}

/**
 * @param {(options: import("./action-options.mjs").Options,
 *          check?: (chosen: object) => import("../net/action-checks.mjs").Notice|null) => Promise<object|null>} chooseOptions
 *   Asks the user, and answers with what `readOptions` gives, or null to stop. `check` tells what speaks against a choice;
 *   such a one is not to be answered, but shown and corrected.
 */
export function createPlay(chooseOptions) {
  /**
   * Make a skill check.
   * @param {Actor} actor
   * @param {object} [options]
   * @param {Item} [options.item]            The trait. Without one, the check of the untrained.
   * @param {TokenDocument} [options.token]  Which of the actor's tokens acts.
   * @param {{ difficulty: number, help: boolean }} [options.choices]  Instead of asking.
   * @returns {Promise<ActionAnswer|null>} null when nothing came of it; the user knows why
   */
  async function checkSkill(actor, { item = null, token, choices } = {}) {
    const unit = token ? unitOfToken(token) : actingUnitOf(actor);
    if (!unit) return warn({ key: "ANIMAPRIME.Refusal.NoUnit" });
    const name = item?.name ?? game.i18n.localize("ANIMAPRIME.Card.Untrained");
    const chosen = choices ?? (await chooseOptions(skillOptions(name)));
    if (!chosen) return null;
    const { difficulty, help } = chosen;
    const data = { unit: uuidOfUnit(unit), item: item?.uuid ?? null, difficulty, help, mode: chatMode() };
    return request("checkSkill", data);
  }

  /**
   * Use an item of an actor: an action card, or a trait for a skill check.
   * @param {Item} item
   * @param {object} [options]
   * @param {TokenDocument} [options.token]      Which of the actor's tokens acts.
   * @param {TokenDocument[]} [options.targets]  Instead of the tokens the user has targeted.
   * @param {{ style?: string, targets?: object[] }} [options.choices]  Instead of asking; `targets` in the order of the
   *   beings aimed at.
   * @returns {Promise<ActionAnswer|null>} null when nothing came of it; the user knows why
   */
  async function useItem(item, { token, targets: aimed, choices } = {}) {
    if (item.type === "skill") return checkSkill(item.actor, { item, token, choices });
    const unit = item.actor && (token ? unitOfToken(token) : actingUnitOf(item.actor));
    if (!unit) return warn({ key: "ANIMAPRIME.Refusal.NoUnit" });
    if (!item.isAction) return warn({ key: "ANIMAPRIME.Refusal.NoAction" });

    const tokens = aimed ?? Array.from(game.user.targets, ({ document }) => document);
    const units = distinctUnits(tokens.map(unitOfToken));
    const action = { card: describeCard(item), owner: describeBeing(unit), targets: units.map(describeBeing) };
    const refused = mayActNow(unit, item) ?? checkAction(action);
    if (refused) return warn(refused);

    const chosen = choices ?? (await chooseOptions(optionsOf(action), (chosen) => checkChoices(action, chosen)));
    if (!chosen) return null;
    const answer = await request("useAction", {
      unit: uuidOfUnit(unit),
      item: item.uuid,
      style: chosen.style,
      targets: units.map((target, i) => ({ ...chosen.targets?.[i], unit: uuidOfUnit(target) })),
      mode: chatMode(),
    });
    if (answer && !aimed) releaseTargets();
    return answer;
  }

  /**
   * Roll one die for luck (rules-spec §2). There is nothing to choose.
   * @param {Actor} actor
   * @param {{ token?: TokenDocument }} [options]  Which of the actor's tokens rolls.
   * @returns {Promise<ActionAnswer|null>} null when nothing came of it; the user knows why
   */
  async function rollLuck(actor, { token } = {}) {
    const unit = token ? unitOfToken(token) : actingUnitOf(actor);
    if (!unit) return warn({ key: "ANIMAPRIME.Refusal.NoUnit" });
    return request("rollLuck", { unit: uuidOfUnit(unit), mode: chatMode() });
  }

  return { useItem, checkSkill, rollLuck };
}
