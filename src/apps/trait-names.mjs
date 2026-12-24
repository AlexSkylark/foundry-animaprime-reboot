/** Names to choose from for a trait: those of the list, and those that somebody in this world has already. Pure. */
import { TRAIT_NAMES } from "../config/trait-names.mjs";

/** @typedef {{ name: string, group: string }} Known  `group` is a key of TRAIT_NAMES, or "world". */

/** The same for what is read as the same: without accents, capitals and spaces too many. */
export const plain = (text) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/\s+/g, " ").trim();

/** A name that Foundry gave, and nobody has changed: "Trait", "Trait (2)". */
export const isFresh = (name, word) => name.replace(/ \(\d+\)$/, "") === word;

/**
 * @param {string[]} used  Names in this world, in any order.
 * @param {string} word    What Foundry names a new one.
 * @returns {Known[]}
 */
export function knownNames(used, word) {
  const listed = Object.entries(TRAIT_NAMES).flatMap(([group, names]) => names.map((name) => ({ name, group })));
  const seen = new Set(listed.map(({ name }) => plain(name)));
  const own = [];
  for (const name of used.map((one) => one.trim()).toSorted((a, b) => a.localeCompare(b))) {
    if (!name || seen.has(plain(name)) || isFresh(name, word)) continue;
    seen.add(plain(name));
    own.push({ name, group: "world" });
  }
  return [...listed, ...own];
}

/**
 * Those that have every word that was typed, first the ones that begin with it. None when it is one of them already.
 * @param {Known[]} known
 * @param {string} typed
 */
export function matching(known, typed) {
  const text = plain(typed);
  if (known.some(({ name }) => plain(name) === text)) return [];
  const words = text.split(" ");
  const found = known.filter(({ name }) => words.every((one) => plain(name).includes(one)));
  const begins = ({ name }) => plain(name).startsWith(text);
  return [...found.filter(begins), ...found.filter((one) => !begins(one))];
}

/** From where to where the part is that is to be written over, or null. */
export function gapOf(name) {
  const found = /<[^<>]*>/.exec(name);
  return found && [found.index, found.index + found[0].length];
}
