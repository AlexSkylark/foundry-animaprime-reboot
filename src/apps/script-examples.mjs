/**
 * Ready-made pieces for the script editor, loaded when a GM asks for them: the scripts of the cards in the compendia, and
 * patterns of docs/gm-guide-abilities.md and docs/card-effects.md, which stand in templates/scripts/examples.json as slots
 * by id. What each one does is told by its own summary, so a pattern needs only a name in lang/. The texts in
 * them are localization keys there.
 */
import { SYSTEM_ID, templatePath } from "../config/constants.mjs";

const KEY = "ANIMAPRIME.ScriptEditor.Example.";

/** @typedef {{ name: string, script: import("../scripting/registry.mjs").Script }} Example */

/** @returns {Example[]} */
export const patternsIn = (data, say) =>
  Object.entries(data).map(([id, slots]) => {
    const texts = (_key, value) => (/^ANIMAPRIME\./.test(value) ? say(value) : value);
    const script = { version: 1, requirements: [], before: [], after: [], ...slots };
    return { name: say(KEY + id), script: JSON.parse(JSON.stringify(script), texts) };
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
