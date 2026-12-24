/** On which side the neutral NPCs are that a GM has just put into a fight. Whoever stays neutral counts as an adversary. */
import { nameOf } from "../documents/units.mjs";
import { ValuesDialog } from "./ask-values.mjs";
import { say } from "./components.mjs";
import { request } from "./request.mjs";

const KEY = "ANIMAPRIME.Neutral.";
const CHOICES = ["neutral", "friendly", "hostile"];

/** What the window asks. @param {{ name: string, img: string }[]} units */
export function sidesQuestion(units) {
  const choices = (name, label) => ({
    ...{ name, label },
    options: CHOICES.map((value) => ({ value, label: say(`${KEY}As.${value}`), isChosen: value === "neutral" })),
  });
  const fields = units.map(({ name }, i) => choices(`side.${i}`, name));
  return {
    title: `${KEY}Title`,
    head: { type: "skill", name: say(`${KEY}Title`), img: units[0].img, facts: [], aside: "" },
    body: {
      text: say(`${KEY}Text`),
      rows: [
        ...(units.length > 1 ? [{ fields: [choices("side.all", say(`${KEY}All`))] }] : []),
        { isRow: units.length > 1, columns: units.length > 1 ? 2 : 0, fields },
      ],
    },
    submit: say(`${KEY}Submit`),
    /** Who is given a side of their own keeps it, whatever is said of all. */
    read(values) {
      const own = units.map((_, i) => values[`side.${i}`]);
      return { answer: own.map((side) => (side === "neutral" ? (values["side.all"] ?? side) : side)) };
    },
  };
}

/** @param {import("../documents/units.mjs").Unit[]} units */
export async function chooseSides(units) {
  const seen = units.map((unit) => ({ name: nameOf(unit), img: unit.actor.img }));
  const sides = (await new ValuesDialog(sidesQuestion(seen)).ask()) ?? [];
  for (const [i, side] of sides.entries())
    if (side !== "neutral") await request("changeSide", { actor: units[i].actor.uuid, side });
}
