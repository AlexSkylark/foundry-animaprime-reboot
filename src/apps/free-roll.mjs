/** The GM rolls for somebody without a sheet: a passer-by, a trap, the weather. */
import { MOST_FREE_DICE, SKILL_DIFFICULTIES } from "../rules/skill.mjs";
import { ValuesDialog, numberIn } from "./ask-values.mjs";
import { say } from "./components.mjs";
import { rollPicture } from "../config/constants.mjs";
import { request } from "./request.mjs";

const KEY = "ANIMAPRIME.FreeRoll.";

/** What was asked for last, for as long as the page is open: the same one often rolls again. */
let last = { who: "", what: "", dice: 2, difficulty: SKILL_DIFFICULTIES.regular, isSecret: false };

/** What the window asks. @param {typeof last} now */
export const freeRollQuestion = (now) => ({
  title: `${KEY}Title`,
  head: { type: "skill", name: say(`${KEY}Title`), img: rollPicture("skill", null), facts: [], aside: "" },
  body: {
    rows: [
      { fields: [{ name: "who", label: say(`${KEY}Who`), value: now.who }] },
      { fields: [{ name: "what", label: say(`${KEY}What`), value: now.what }] },
      {
        isRow: true,
        fields: [
          {
            name: "dice",
            label: say(`${KEY}Dice`),
            value: String(now.dice),
            isNumber: true,
            least: 1,
            most: MOST_FREE_DICE,
          },
        ],
      },
    ],
    tiles: Object.values(SKILL_DIFFICULTIES).map((value) => ({
      ...{ value, face: value < 6 ? `${value}+` : "6", name: say(`ANIMAPRIME.Dialog.Difficulty.${value}`) },
      isChosen: value === now.difficulty,
    })),
    check: { name: "isSecret", label: say(`${KEY}Secret`), isChosen: now.isSecret },
  },
  submit: say(`${KEY}Submit`),
  read(values) {
    const dice = numberIn(values.dice);
    if (!(dice >= 1 && dice <= MOST_FREE_DICE)) return { refusal: say(`${KEY}Wrong`, { most: MOST_FREE_DICE }) };
    const [who, what] = [values.who.trim(), values.what.trim()];
    return { answer: { who, what, dice, difficulty: Number(values.difficulty), isSecret: "isSecret" in values } };
  },
});

export async function rollFree() {
  const answer = await new ValuesDialog(freeRollQuestion(last)).ask();
  if (!answer) return null;
  last = answer;
  const { isSecret, what: name, ...roll } = answer;
  return request("rollFree", { ...roll, name, mode: isSecret ? "gm" : "public" });
}
