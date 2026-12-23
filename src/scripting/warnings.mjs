/** What a valid script may do that its GM should know. For the editor only: nothing here keeps a card from being used. */
import { innerOf } from "./questions.mjs";
import { SLOTS, VALUES } from "./registry.mjs";
import { validateScript } from "./validate.mjs";

/** Numbers of an enemy that players do not see as numbers (rules-spec §4 and §8), and conditions whose strength is secret. */
const SECRET_STATS = ["threat", "wounds", "woundsMax", "defense", "difficulty", "progress"];
const SECRET_STRENGTHS = ["shielded", "unguarded"];

/**
 * Bounds of a choice that come from such a number: the question tells them to the player who uses the card.
 * @param {unknown} script
 * @param {Parameters<typeof validateScript>[1]} [card]
 * @returns {import("./validate.mjs").Problem[]}  Like problems, but of a script that has none. One with problems has no
 *   warnings yet.
 */
export function findWarnings(script, card) {
  if (validateScript(script, card).length) return [];
  return Object.keys(SLOTS).flatMap((slot) => telling(script[slot] ?? [], [slot], null));
}

/** @param {string|null} group  Whom "the unit in question" is one of. */
const telling = (blocks, path, group) =>
  blocks.flatMap((block, i) => {
    const at = [...path, i];
    const bounds = block.type === "chooseNumber" ? ["least", "most"] : [];
    const inside = block.type === "forEachUnit" ? block.group : group;
    return [
      ...bounds
        .filter((name) => block[name] && tells(block[name], group))
        .map((name) => ({ path: [...at, name], reason: "ANIMAPRIME.Script.Warning.tellsSecret" })),
      ...innerOf(block).flatMap((inner) => telling(inner.blocks, [...at, ...inner.at], inside)),
    ];
  });

/** Whether a value has a secret number in it. Those of the user and its own side are none. */
function tells(value, group) {
  const { type, who, stat, condition } = value;
  const isOwn = who === "self" || (who === "unit" && ["allies", "side"].includes(group));
  if (type === "stat") return !isOwn && SECRET_STATS.includes(stat);
  if (type === "conditionStrength") return !isOwn && SECRET_STRENGTHS.includes(condition);
  return VALUES[type].fields.some(({ name, kind }) => kind === "value" && value[name] && tells(value[name], group));
}
