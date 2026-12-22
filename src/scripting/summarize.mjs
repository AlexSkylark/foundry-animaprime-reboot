/** Writes out in plain language what a script does. Every word comes from the localization. */
import { BLOCKS, PHRASES, SLOTS, TESTS, VALUES, completeBlocks } from "./registry.mjs";

/**
 * The sentence for one slot of a valid script, as plain text.
 *
 * A node reads as its `summary`, plus the `clause` of each field that has one and is not empty. Blocks one after another
 * are put together with `sequence`; inside another block, several of them or one that holds blocks itself stand in a `group`.
 * @param {import("./registry.mjs").Script} script
 * @param {import("./registry.mjs").Slot} slot
 * @param {(key: string, data?: Record<string, string>) => string} format  As `game.i18n.format`.
 */
export function summarize(script, slot, format) {
  const join = (key, texts) => texts.reduce((left, right) => format(key, { left, right }));

  const sentence = (entries, node) => {
    const { summary, fields, join: joinKey } = entries[node.type];
    const data = Object.fromEntries(fields.map((field) => [field.name, phrase(field, node[field.name], joinKey)]));
    const clauses = fields.filter(({ name, clause }) => clause && !isEmpty(node[name]));
    return [format(summary, data), ...clauses.map(({ clause }) => format(clause, data))].join("");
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
          value.map(({ test, blocks }, i) =>
            format(i ? PHRASES.nextBranch : PHRASES.branch, {
              test: sentence(TESTS, test),
              blocks: phrase({ kind: "blocks" }, blocks),
            }),
          ),
        );
      default:
        return String(value);
    }
  };

  const blocks = Object.hasOwn(script, slot) ? completeBlocks(script[slot], { slot }) : [];
  return format(SLOTS[slot].summary, { blocks: sequence(blocks) });
}

const isEmpty = (value) => (typeof value === "string" ? !value.trim() : !value.length);

const holdsBlocks = ({ type }) => BLOCKS[type].fields.some(({ kind }) => kind === "blocks" || kind === "branches");
