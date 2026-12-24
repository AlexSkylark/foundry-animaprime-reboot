/**
 * That a card was used: its dice, which come again when its turn is cancelled (rules-spec Q55), its use limit, and the
 * action of the turn. GM's client only, loaded on demand with whatever writes to a fight.
 *
 * @typedef {{ document: Document, update: object }[]} Changes  As `applyChanges` takes them, like `others`.
 */
import { fightsChanging } from "../documents/once.mjs";
import { fightsOf } from "../documents/units.mjs";
import { draw, packDice, readDice, rollsFor, withRolls } from "../rules/known-dice.mjs";
import { takesTurn } from "../rules/turn-actions.mjs";
import { useIn } from "./turn-gate.mjs";
import { forgetForward } from "./turn-states.mjs";

/** The ids of the cards that are made. */
const cardsIn = (others) =>
  others
    .filter(({ action, documentName }) => action === "create" && documentName === "ChatMessage")
    .flatMap(({ data }) => data.map(({ _id }) => _id));

/**
 * One use of a card, what follows on it, or the start of a turn.
 * @param {object} use
 * @param {string} use.card   Id of its card in the chat, there already or not.
 * @param {import("../documents/units.mjs").Unit|null} use.unit  Who uses it. null when it is gone, or this is no card.
 * @param {boolean} [use.isNew]  It is being used now. Else it is there already, and may be from another turn.
 * @param {string} use.item   Uuid.
 * @param {(count: number, sides?: number) => number[]} use.roll  Real dice.
 * @param {Combat[]} [use.of]  The fights it belongs to: all that the unit is in, or in which the card was used.
 */
export function followCard({ card, unit, item, isNew = false, roll, of }) {
  const use = { unit: unit?.id, item, card, isNew };
  const isKnown = ({ system }) => Object.values(system.dice).some((one) => one.card === card);
  const fights = of ?? game.combats.contents.filter((one) => (unit && fightsOf(unit).includes(one)) || isKnown(one));
  const known = fights.map(({ system }) => readDice(system.dice));
  const start = known.map((dice) => rollsFor(dice, use)).find((rolls) => Object.keys(rolls).length) ?? {};
  let rolls = start;

  return {
    /**
     * Dice for one purpose, those that came before the use was undone first.
     * @param {string} purpose
     * @returns {(count: number, sides?: number) => number[]}
     */
    dice:
      (purpose) =>
      (count, sides = 6) => {
        const drawn = draw(rolls, `${purpose} d${sides}`, count, (more) => roll(more, sides));
        rolls = drawn.rolls;
        return drawn.faces;
      },

    /**
     * What to write besides, with what the use writes.
     * @param {object[]} others
     * @param {(fight: Combat) => object} [before]  What to write in the fight before that.
     * @returns {Changes}
     */
    log: (others, before = forgetForward) =>
      fights.map((fight, i) => {
        const dice = isNew || rolls !== start ? packDice(withRolls(known[i], use, rolls)) : {};
        const made = cardsIn(others);
        const { "system.cards": cards = fight.system.cards, ...states } = before(fight);
        const update = {
          ...states,
          ...Object.fromEntries(Object.entries(dice).map(([key, one]) => [`system.dice.${key}`, one])),
          "system.cards": [...cards, ...made],
        };
        return { document: fight, update };
      }),
  };
}

/**
 * What to write, together with the action, so that it counts: for the use limit of the card, and as the action of the turn.
 * @param {import("../documents/units.mjs").Unit} unit
 * @param {Item} item  That `mayActNow` lets pass.
 * @param {string} card  Id of its card in the chat.
 * @returns {{ document: Combat, update: object }[]}  For `applyChanges`.
 */
export const recordUse = (unit, item, card) =>
  fightsOf(unit).flatMap((fight) => {
    const { uses, actions } = fight.system;
    const use = useIn(fight, item);
    // Apart, for the cards that it sets off may have uses to add.
    return [
      ...(item.system.useLimit.times === null ? [] : [{ document: fight, update: { "system.uses": [...uses, use] } }]),
      ...(takesTurn(item.type)
        ? [{ document: fight, update: { "system.actions": [...actions, { turn: use.turn, card }] } }]
        : []),
    ];
  });

/** What to write so that what the GM changed for one use of a card goes with that use. @param {Item} item */
export const spendChange = (item) =>
  fightsChanging(item).map((fight) => ({
    document: fight,
    update: { "system.once": fight.system.once.filter((one) => one.item !== item.uuid) },
  }));

/**
 * What to write when a card that took the action of a turn did nothing after all, so that the turn has it again.
 * @param {string} card  Id of the card in the chat.
 * @returns {{ document: Combat, update: object }[]}
 */
export const freeAction = (card) =>
  game.combats.contents
    .filter(({ system }) => system.actions.some((one) => one.card === card))
    .map((fight) => {
      const left = fight.system.actions.filter((one) => one.card !== card);
      return { document: fight, update: { "system.actions": left } };
    });
