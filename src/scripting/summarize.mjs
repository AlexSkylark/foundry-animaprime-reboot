/** Writes out in plain language what a script does. Every word comes from the localization. */
import { BLOCKS, SLOTS, TESTS, VALUES, completeBlocks, matters } from "./registry.mjs";

/** Localization keys that put sentences together. */
export const PHRASES = Object.fromEntries(
  ["nothing", "sequence", "group", "branch", "nextBranch", "option"].map((id) => [
    id,
    `ANIMAPRIME.Script.Phrase.${id}`,
  ]),
);

/**
 * The sentence for one slot of a valid script, as plain text.
 *
 * A node reads as its `summary`. A field with a `clause` stands in it as that text, or as nothing when it is empty or does
 * not matter. Blocks one after another are put together with `sequence`; inside another block, several of them or one that
 * holds blocks itself stand in a `group`.
 * @param {import("./registry.mjs").Script} script
 * @param {import("./registry.mjs").Slot} slot
 * @param {(key: string, data?: Record<string, string>) => string} format  As `game.i18n.format`.
 * @param {string} [words]  For the slot, when the card calls it something else (`slotOf`).
 */
export function summarize(script, slot, format, words = SLOTS[slot].summary) {
  const join = (key, texts) => texts.reduce((left, right) => format(key, { left, right }));

  const sentence = (entries, node) => {
    const { summary, fields, join: joinKey } = entries[node.type];
    const say = (field) => {
      const { name, clause } = field;
      if (clause && (!matters(field, node) || isEmpty(node[name]))) return "";
      const text = phrase(field, node[name], joinKey);
      return clause ? format(clause, { [name]: text }) : text;
    };
    return format(summary, Object.fromEntries(fields.map((field) => [field.name, say(field)])));
  };

  const sequence = (blocks) => {
    if (!blocks.length) return format(PHRASES.nothing);
    return join(
      PHRASES.sequence,
      blocks.map((block) => sentence(BLOCKS, block)),
    );
  };

  const phrase = ({ kind, options }, value, joinKey) => {
    switch (kind) {
      case "choice":
        return format(options.find(({ id }) => id === value).label);
      case "value":
        return sentence(VALUES, value);
      case "test":
        return sentence(TESTS, value);
      case "tests":
        return join(
          joinKey,
          value.map((test) => sentence(TESTS, test)),
        );
      case "blocks": {
        const isPlain = value.length < 2 && !value.some(holdsBlocks);
        return isPlain ? sequence(value) : format(PHRASES.group, { blocks: sequence(value) });
      }
      case "branches":
        return join(
          PHRASES.sequence,
          value.map(({ test, name, blocks }, i) => {
            const what = phrase({ kind: "blocks" }, blocks);
            if (!test) return format(PHRASES.option, { name, blocks: what });
            return format(i ? PHRASES.nextBranch : PHRASES.branch, { test: sentence(TESTS, test), blocks: what });
          }),
        );
      default:
        return String(value);
    }
  };

  const blocks = Object.hasOwn(script, slot) ? completeBlocks(script[slot], { slot }) : [];
  return format(words, { blocks: sequence(blocks) });
}

/** Nothing chosen, nothing written, or no blocks. */
const isEmpty = (value) =>
  value === null || (typeof value === "string" && !value.trim()) || (Array.isArray(value) && !value.length);

const holdsBlocks = ({ type }) => BLOCKS[type].fields.some(({ kind }) => kind === "blocks" || kind === "branches");
