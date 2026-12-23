/**
 * Playing a card from this client: look whether it can be used, let the user choose, ask the GM's client, show what it
 * says (docs/architecture.md §2). Nothing is spent before the choice is made, nor when the dialog is closed.
 *
 * Except by a card whose script does something before the roll: that is done and paid when the card is used, and the card
 * waits in the chat until the player has chosen, however long that takes: see opened-card.mjs.
 */
import { actingUnitOf, distinctUnits, unitOfToken, uuidOfUnit } from "../documents/units.mjs";
import { checkAction, checkChoices } from "../net/action-checks.mjs";
import { describeBeing, describeCard } from "../net/beings.mjs";
import { armedBoostOf, mayActNow } from "../net/turn-gate.mjs";
import { isToAsk, optionsOf, skillOptions } from "./action-options.mjs";
import { asksAtOnce } from "./first-question.mjs";
import { latestOf, readerOf } from "./target-reader.mjs";
import { goOnWith, requestWithChoices } from "./asking.mjs";
import { request, tell } from "./request.mjs";

/** @typedef {import("../net/use-action.mjs").ActionAnswer} ActionAnswer */

const warn = (notice) => tell("warn", notice);

/** Who acts: the token that was named, or whom the actor stands for. The user is told when that is nobody. */
const unitFor = (actor, token) =>
  (actor && (token ? unitOfToken(token) : actingUnitOf(actor))) || warn({ key: "ANIMAPRIME.Refusal.NoUnit" });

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
 * @param {typeof import("./opened-card.mjs").rollOpened} rollOpened
 */
export function createPlay(chooseOptions, rollOpened) {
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
    const unit = unitFor(actor, token);
    if (!unit) return null;
    const look = () =>
      skillOptions(item?.name ?? game.i18n.localize("ANIMAPRIME.Card.Untrained"), {
        img: item?.img,
        rating: item?.system.rating,
      });
    const chosen = choices ?? (await chooseOptions(look));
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
    const unit = unitFor(item.actor, token);
    if (!unit) return null;
    if (!item.isAction) return warn({ key: "ANIMAPRIME.Refusal.NoAction" });

    // Who is marked by now: that may change while the dialog is open.
    let tokens;
    let units;
    const aim = () => {
      tokens = aimed ?? Array.from(game.user.targets, ({ document }) => document);
      units = distinctUnits(tokens.map(unitOfToken));
    };
    aim();
    const describe = () => ({
      card: describeCard(item),
      owner: describeBeing(latestOf(unit)),
      targets: units.map((target) => describeBeing(latestOf(target))),
    });
    // Who was marked and is hidden since. The GM's client refuses it in the same words, but only after the dialog.
    const checkAim = () =>
      !game.user.isGM && tokens.some(({ hidden }) => hidden) ? { key: "ANIMAPRIME.Query.NotFound" } : null;
    const refused = mayActNow(unit, item) ?? checkAim() ?? checkAction(describe());
    if (refused) return warn(refused);

    if (item.system.hasScripts || armedBoostOf(unit)) {
      // Only the GM's client runs scripts, the armed boost's too: whether the card may be used, and what they do before the
      // roll.
      const opened = await requestWithChoices("useAction", {
        ...{ open: true, unit: uuidOfUnit(unit), item: item.uuid, mode: chatMode() },
        targets: units.map((target) => ({ unit: uuidOfUnit(target) })),
      });
      if (!opened) return null;
      if (opened.message) {
        if (!aimed) releaseTargets();
        return rollOpened({ uuid: opened.message, item, unit, targets: units, choices });
      }
    }

    /** Pools and turn may have changed while the dialog was open. */
    const checkNow = (some) => {
      aim();
      const now = describe();
      return mayActNow(unit, item) ?? checkAim() ?? checkAction(now) ?? checkChoices(now, some);
    };
    const look = () => {
      aim();
      const now = describe();
      // What is wrong with the targets is said at once, but for one that is hidden by now: of it nothing is told.
      return { ...optionsOf(now, readerOf(units)), refusal: checkAim() ? null : checkAction(now) };
    };
    // With the numbers as they are now: the GM's client may have taken a while.
    const scriptAsks = item.system.hasScripts && !armedBoostOf(unit) && asksAtOnce(describe(), item.system.script);
    const chosen = choices ?? (isToAsk(look(), scriptAsks) ? await chooseOptions(look, checkNow) : {});
    if (!chosen) return null;
    const answer = await requestWithChoices("useAction", {
      unit: uuidOfUnit(unit),
      item: item.uuid,
      style: chosen.style,
      targets: units.map((target, i) => ({ ...chosen.targets?.[i], unit: uuidOfUnit(target) })),
      mode: chatMode(),
    });
    if (answer && !aimed) releaseTargets();
    return goOnWith(answer);
  }

  /**
   * Roll one die for luck (rules-spec §2). There is nothing to choose.
   * @param {Actor} actor
   * @param {{ token?: TokenDocument }} [options]  Which of the actor's tokens rolls.
   * @returns {Promise<ActionAnswer|null>} null when nothing came of it; the user knows why
   */
  async function rollLuck(actor, { token } = {}) {
    const unit = unitFor(actor, token);
    if (!unit) return null;
    return request("rollLuck", { unit: uuidOfUnit(unit), mode: chatMode() });
  }

  /**
   * Take back the boost that an actor has armed. Its charge comes back.
   * @param {Actor} actor
   * @param {{ token?: TokenDocument }} [options]  Which of the actor's tokens has it.
   * @returns {Promise<object|null>} null when nothing came of it; the user knows why
   */
  async function retractBoost(actor, { token } = {}) {
    const unit = unitFor(actor, token);
    if (!unit) return null;
    const armed = armedBoostOf(unit);
    return armed ? request("retractBoost", { boost: armed.id }) : warn({ key: "ANIMAPRIME.Boost.NotArmed" });
  }

  return { useItem, checkSkill, rollLuck, retractBoost };
}
