/** The GM changes a card for its next use alone (rules-spec §4). Its sheet stays as it is. */
import { changeOf } from "../documents/once.mjs";
import { fightsOf } from "../documents/units.mjs";
import { MOST, RANGES, changeable, leastOf, readChange, valueOn } from "../net/change-logic.mjs";
import { TARGET_SIDES } from "../rules/targets.mjs";
import { ValuesDialog, numberIn } from "./ask-values.mjs";
import { listed, say } from "./components.mjs";
import { request, tell } from "./request.mjs";

const KEY = "ANIMAPRIME.Once.";
const nameOf = (key) => say(`${KEY}Field.${key}`);
const NUMBERS = ["cost", "sdl", "targets"];
const FACES = [1, 2, 3, 4, 5, 6];
/** The words of the lists, by the value that is stored. */
const CHOICES = {
  range: () => RANGES.map((value) => [value, say(`ANIMAPRIME.Range.${value}`)]),
  targetSide: () => TARGET_SIDES.map((value) => [value, say(`ANIMAPRIME.TargetSide.${value}`)]),
  gain: () =>
    ["nothing", "strike", "charge"].map((word, given) => [String(given), say(`ANIMAPRIME.Item.Gain.${word}`)]),
};

/** A list, with what is on the card beside its name. */
function choiceOf(name, label, value, onCard, choices) {
  const [, old] = choices.find(([one]) => one === onCard) ?? ["", onCard];
  const options = choices.map(([one, text]) => ({ value: one, label: text, isChosen: one === value }));
  return { name, label: `${label} (${old})`, options };
}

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
  const keys = changeable(system);
  const at = (key) => change[key] ?? valueOn(system, key);
  const field = (key) => {
    if (key in CHOICES) {
      // Of its longest words two columns.
      const isWide = key === "targetSide";
      return { ...choiceOf(key, nameOf(key), at(key), system[key], CHOICES[key]()), isWide };
    }
    const label = `${nameOf(key)} (${system[key] === "" ? "—" : system[key]})`;
    const isNumber = NUMBERS.includes(key);
    return { name: key, label, value: String(at(key)), isNumber, least: leastOf(key), most: MOST };
  };
  const fields = keys.filter((key) => key !== "gain" && key !== "raisesFallen").map(field);
  const [now, onCard] = keys.includes("gain") ? [at("gain"), valueOn(system, "gain")] : ["", ""];
  const faces = Array.from(now, (given, i) =>
    choiceOf(`gain.${FACES[i]}`, say(`${KEY}Face`, { face: FACES[i] }), given, onCard[i], CHOICES.gain()),
  );
  const reach = keys.includes("raisesFallen") && {
    ...{ name: "raisesFallen", label: say(`${KEY}Reach.true`), isChosen: at("raisesFallen") },
  };
  return {
    title: `${KEY}Title`,
    head: { type, name, img, facts: [], aside: "" },
    body: {
      text: say(`${KEY}Text`) + (system.targets === undefined ? "" : ` ${say(`${KEY}All`)}`),
      rows: [{ isRow: true, fields }, ...(faces.length ? [{ isRow: true, columns: 3, fields: faces }] : [])],
      check: reach || null,
    },
    submit: say(`${KEY}Submit`),
    /** An empty field is as on the card. */
    read(values) {
      const typed = fields.filter((one) => values[one.name].trim());
      const asked = typed.map(({ name: key, isNumber }) => [
        key,
        isNumber ? (numberIn(values[key]) ?? NaN) : values[key].trim(),
      ]);
      const { change: answer, wrong } = readChange(system, {
        ...Object.fromEntries(asked),
        ...(faces.length && { gain: faces.map((face) => values[face.name]).join("") }),
        ...(reach && { raisesFallen: reach.name in values }),
      });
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
