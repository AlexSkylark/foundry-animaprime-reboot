/** The GM changes a card for its next use alone (rules-spec §4). Its sheet stays as it is. */
import { changeOf } from "../documents/once.mjs";
import { fightsOf } from "../documents/units.mjs";
import { MOST, changeable, leastOf, readChange } from "../net/change-logic.mjs";
import { ValuesDialog, numberIn } from "./ask-values.mjs";
import { listed, say } from "./components.mjs";
import { request, tell } from "./request.mjs";

const KEY = "ANIMAPRIME.Once.";
const nameOf = (key) => say(`${KEY}Field.${key}`);

/**
 * What the window asks for a card.
 * @param {object} card
 * @param {string} card.name
 * @param {string} card.img
 * @param {string} card.type
 * @param {object} card.system  As it is stored.
 * @param {import("../documents/once.mjs").Change} [change]  That it has already.
 */
export function changeQuestion({ name, img, type, system }, change = {}) {
  const fields = changeable(system).map((key) => ({
    ...{ name: key, isNumber: key !== "roll", value: String(change[key] ?? system[key]) },
    ...{ least: leastOf(key), most: MOST },
    label: `${nameOf(key)} (${system[key]})`,
  }));
  return {
    title: `${KEY}Title`,
    head: { type, name, img, facts: [], aside: "" },
    body: {
      text: say(`${KEY}Text`) + (system.targets === undefined ? "" : ` ${say(`${KEY}All`)}`),
      rows: [{ isRow: true, fields }],
    },
    submit: say(`${KEY}Submit`),
    /** An empty field is as on the card. */
    read(values) {
      const typed = fields.filter((field) => values[field.name].trim());
      const asked = typed.map(({ name: key, isNumber }) => [
        key,
        isNumber ? (numberIn(values[key]) ?? NaN) : values[key].trim(),
      ]);
      const { change: answer, wrong } = readChange(system, Object.fromEntries(asked));
      return wrong.length ? { refusal: say(`${KEY}Wrong`, { fields: listed(wrong.map(nameOf), say) }) } : { answer };
    },
  };
}

/** @param {Item} item  Of an actor in a running fight. */
export async function changeCard(item) {
  if (!fightsOf({ id: item.actor.uuid }).length) return tell("warn", { key: `${KEY}NoFight` });
  const { name, img, type, _source: stored } = item;
  const card = { name, img, type, system: stored.system };
  const change = await new ValuesDialog(changeQuestion(card, changeOf(item))).ask();
  return change && request("changeCard", { item: item.uuid, change });
}
