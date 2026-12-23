/**
 * Ready-made pieces for the script editor, loaded when a GM asks for them: the scripts of the cards in the compendia, and
 * patterns of docs/gm-guide-abilities.md and docs/card-effects.md, which stand in templates/scripts/examples.json as slots
 * by id. What each one does is told by its own summary, so a pattern needs only a name in lang/. The message of a `require`
 * is a localization key there.
 */
import { SYSTEM_ID, templatePath } from "../config/constants.mjs";

const KEY = "ANIMAPRIME.ScriptEditor.Example.";

/** @typedef {{ name: string, script: import("../scripting/registry.mjs").Script }} Example */

/** @returns {Example[]} */
export const patternsIn = (data, say) =>
  Object.entries(data).map(([id, { requirements = [], before = [], after = [] }]) => {
    const asking = requirements.map((block) => ({ ...block, message: say(block.message) }));
    return { name: say(KEY + id), script: { version: 1, requirements: asking, before, after } };
  });

/** @returns {Promise<Example[]>} */
export async function loadExamples(say) {
  const { fetchJsonWithTimeout, getRoute } = foundry.utils;
  const packs = game.packs.filter(
    ({ metadata, documentName }) => metadata.packageName === SYSTEM_ID && documentName === "Item",
  );
  const [data, ...cards] = await Promise.all([
    fetchJsonWithTimeout(getRoute(templatePath("scripts/examples.json"))),
    ...packs.map((pack) => pack.getDocuments()),
  ]);
  const shipped = cards.flat().map(({ name, _source }) => ({ name, script: _source.system.script }));
  return [...shipped, ...patternsIn(data, say)];
}
