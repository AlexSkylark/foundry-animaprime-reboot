/**
 * Reading and changing a script by paths, the same that `validateScript` names: `["after", 0, "amount"]` is the amount of
 * the first block after the roll. Pure; nothing is changed in place. All it knows about blocks comes from the registry.
 */
import {
  BLOCKS,
  SLOTS,
  TESTS,
  VALUES,
  createNode,
  defaultOf,
  emptyScript,
  isOffered,
  triggerProblem,
} from "../scripting/registry.mjs";
import { validateScript } from "../scripting/validate.mjs";

/**
 * @typedef {(string|number)[]} Path
 * @typedef {import("../scripting/registry.mjs").Script} Script
 * @typedef {import("../scripting/registry.mjs").Node} Node
 * @typedef {{ actionType?: string, fires?: string }} Card  What of the card that holds the script decides what fits: its
 *   type, and what sets it off, "" when it is used by hand. Without them everything fits.
 * @typedef {{ script: Script, path: Path }} Changed  The new script, and where what was changed stands now.
 */

/** The entries a node of each kind may be. */
export const ENTRIES = { value: VALUES, test: TESTS, block: BLOCKS };
const ITEM = { blocks: "block", tests: "test", branches: "branch" };

export const isRecord = (value) => typeof value === "object" && value !== null && !Array.isArray(value);
export const asList = (value) => (Array.isArray(value) ? value : []);
/** The entry of a node, or undefined for one this version does not know. */
export const entryOf = (kind, node) =>
  typeof node?.type === "string" && Object.hasOwn(ENTRIES[kind], node.type) ? ENTRIES[kind][node.type] : undefined;
export const isWithin = (path, outer) => outer.every((key, i) => path[i] === key);

export const read = (root, path) => path.reduce((node, key) => node?.[key], root);

/** @returns {object} a copy of `root` with `value` at the path; undefined removes what is there. */
export function write(root, [key, ...rest], value) {
  const copy = Array.isArray(root) ? [...root] : { ...root };
  if (rest.length) {
    const inner = copy[key];
    const isHolder = typeof inner === "object" && inner !== null;
    copy[key] = write(isHolder ? inner : typeof rest[0] === "number" ? [] : {}, rest, value);
  } else if (value !== undefined) copy[key] = value;
  else if (Array.isArray(copy)) copy.splice(key, 1);
  else delete copy[key];
  return copy;
}

/**
 * What the registry says about the place a path names: a field, or an item of one with the kind `block`, `test` or
 * `branch`. Undefined when this version does not know the way there.
 * @param {Script} script
 * @param {Path} path
 */
export function fieldAt(script, [slot, ...rest]) {
  let field = { name: slot, kind: "blocks", label: SLOTS[slot]?.label };
  let node = script?.[slot];
  for (const key of rest) {
    if (field.kind in ITEM) field = { ...field, kind: ITEM[field.kind] };
    else {
      const fields =
        field.kind === "branch" ? field.fields : field.kind in ENTRIES && entryOf(field.kind, node)?.fields;
      field = fields && fields.find(({ name }) => name === key);
      if (!field) return undefined;
    }
    node = node?.[key];
  }
  return field;
}

/** @returns {import("../scripting/registry.mjs").Place} of what stands at the path. */
export function placeOf(script, path, card) {
  const around = path.slice(1).map((_key, i) => read(script, path.slice(0, i + 1))?.type);
  return { slot: path[0], ...card, inside: around.filter((type) => typeof type === "string") };
}

/** Paths of the lists of blocks right inside a block. */
export function listsIn(block, path) {
  return (entryOf("block", block)?.fields ?? []).flatMap(({ name, kind, fields }) => {
    if (kind === "blocks") return [[...path, name]];
    if (kind !== "branches") return [];
    const inner = fields.filter((field) => field.kind === "blocks");
    return asList(block[name]).flatMap((_branch, i) => inner.map((field) => [...path, name, i, field.name]));
  });
}

/** The path itself or the nearest one around it that is a block, or a list blocks can be put into. */
export function nearest(script, path) {
  for (let at = path; at.length > 1; at = at.slice(0, -1)) {
    const { kind } = fieldAt(script, at) ?? {};
    if (kind === "block" && read(script, at) !== undefined) return at;
    if (kind === "blocks" && isRecord(read(script, at.slice(0, -1)))) return at;
  }
  return path.slice(0, 1);
}

/** Where the next block goes: behind the block at the path, or at the end of the list there. */
export function spotAt(script, at) {
  if (typeof at.at(-1) === "number") return { list: at.slice(0, -1), index: at.at(-1) + 1 };
  return { list: at, index: asList(read(script, at)).length };
}

/* -------------------------------------------- */
/*  Blocks                                      */
/* -------------------------------------------- */

const spliced = (script, list, ...change) => write(script, list, asList(read(script, list)).toSpliced(...change));

/** @returns {Changed} */
export const insert = (script, { list, index }, blocks) => ({
  script: spliced(script, list, index, 0, ...blocks),
  path: [...list, index],
});

/** @returns {Changed} with the path of the neighbour that takes its place, or of the list. */
export function remove(script, path) {
  const list = path.slice(0, -1);
  const next = spliced(script, list, path.at(-1), 1);
  const left = read(next, list).length;
  return { script: next, path: left ? [...list, Math.min(path.at(-1), left - 1)] : list };
}

/** A path after blocks were put into a list (`by` 1) or taken out (−1) at `index`. */
function shifted(path, { list, index }, by) {
  const isBehind = path.length > list.length && isWithin(path, list) && path[list.length] >= index;
  return isBehind ? path.with(list.length, path[list.length] + by) : path;
}

/** Takes a block to another spot, which is counted while the block is still where it was. @returns {Changed} */
export function move(script, from, spot) {
  const inserted = insert(script, spot, [read(script, from)]);
  const old = shifted(from, spot, 1);
  const without = remove(inserted.script, old);
  const gone = { list: old.slice(0, -1), index: old.at(-1) };
  return { script: without.script, path: shifted(inserted.path, gone, -1) };
}

/**
 * Where a block goes with one step up or down, into the block before it, or out of the one around it. One step up from
 * the first place of a list leaves it.
 * @param {"up"|"down"|"in"|"out"} way
 * @param {string[]} slots  In order, those that are shown.
 * @returns {{ list: Path, index: number }|null}  As `move` counts it.
 */
export function step(script, path, way, slots) {
  const list = path.slice(0, -1);
  const index = path.at(-1);
  const count = asList(read(script, list)).length;
  const around = list.length > 1 ? nearest(script, list.slice(0, -1)) : null;
  const beside = (by) => (around ? { list: around.slice(0, -1), index: around.at(-1) + by } : null);
  if (way === "in") {
    const inner = index ? listsIn(read(script, list)[index - 1], [...list, index - 1]).at(-1) : null;
    return inner ? spotAt(script, inner) : null;
  }
  if (way === "out") return beside(1);
  if (way === "up" && index) return { list, index: index - 1 };
  if (way === "down" && index < count - 1) return { list, index: index + 2 };
  if (around) return beside(way === "up" ? 0 : 1);
  const slot = slots[slots.indexOf(path[0]) + (way === "up" ? -1 : 1)];
  return slot ? { list: [slot], index: way === "up" ? asList(script[slot]).length : 0 } : null;
}

/**
 * Why blocks may not be put into a list. Only what they are and the technical limits count: a value in them that makes no
 * sense there is shown as a problem and can be put right.
 * @param {Script} script
 * @param {Path} list
 * @param {Node[]} blocks
 * @param {Card} [card]
 * @param {Path} [from]  Of the one block that is moved.
 * @returns {string|null}  Localization key.
 */
export function whyNot(script, list, blocks, card = {}, from = undefined) {
  const KEY = "ANIMAPRIME.Script.Problem.";
  if (from && isWithin(list, from)) return "ANIMAPRIME.ScriptEditor.IntoItself";
  if (from?.[0] !== list[0])
    for (const block of blocks) {
      const entry = entryOf("block", block);
      if (entry && !isOffered(entry, { slot: list[0] })) return `${KEY}wrongSlot`;
      if (entry && !isOffered(entry, { actionType: card.actionType })) return `${KEY}wrongActionType`;
      if (entry && !isOffered(entry, { fires: card.fires })) return KEY + triggerProblem(entry);
    }
  const spot = spotAt(script, list);
  const next = from ? move(script, from, spot) : insert(script, spot, blocks);
  const count = (it, reason) => validateScript(it, card).filter((each) => each.reason === reason).length;
  if (count(next.script, `${KEY}tooDeep`) > count(script, `${KEY}tooDeep`)) return `${KEY}tooDeep`;
  return !from && count(next.script, `${KEY}tooLarge`) ? `${KEY}tooLarge` : null;
}

/** A new block as it fits a list. */
export const newBlock = (script, id, list, card) => createNode(BLOCKS[id], placeOf(script, [...list, 0], card));

/**
 * Puts blocks at a spot.
 * @returns {Changed|{ refused: string }}  The path is where one goes on: one block that can hold others is about to be
 *   filled. `refused` as `whyNot` says it.
 */
export function put(script, spot, blocks, card) {
  const refused = whyNot(script, spot.list, blocks, card);
  if (refused) return { refused };
  const { script: next, path } = insert(script, spot, blocks);
  const [inner] = blocks.length === 1 ? listsIn(blocks[0], path) : [];
  return { script: next, path: inner && !asList(read(next, inner)).length ? inner : path };
}

/* -------------------------------------------- */
/*  Values and tests                            */
/* -------------------------------------------- */

const NODE_KINDS = { value: "value", test: "test", tests: "test" };

/**
 * Another value or test in the place of this one. What both have in common stays. One that holds others takes the old one
 * in ("2" becomes "2 + 1"), and gives it back when it is changed again.
 * @param {unknown} old
 * @param {"value"|"test"} kind
 * @param {string} type   Id of the new one.
 * @param {import("../scripting/registry.mjs").Place} place
 * @returns {Node}
 */
export function retype(old, kind, type, place) {
  const next = createNode(ENTRIES[kind][type], place);
  const entry = entryOf(kind, old);
  if (!entry) return next;
  const holders = (fields) => fields.filter((field) => NODE_KINDS[field.kind] === kind);
  const held = holders(entry.fields).flatMap(({ name }) => old[name]);
  const { fields } = ENTRIES[kind][type];
  const inner = held.find((node) => node?.type === type);
  if (inner) return inner;
  const kept = fields.filter(({ name, kind: like, options }) => {
    if (!Object.hasOwn(old, name) || !entry.fields.some((field) => field.name === name && field.kind === like))
      return false;
    return !options || options.some((option) => option.id === old[name] && isOffered(option, place));
  });
  for (const { name } of kept) next[name] = old[name];
  const holder = holders(fields)[0];
  if (holder && !kept.some((field) => holders([field]).length))
    next[holder.name] = holder.kind === "tests" ? [old] : old;
  return next;
}

/** What an optional field holds when it is asked for, although a new node lacks it. */
export const wanted = (field, place) => defaultOf({ ...field, initial: undefined }, place);

/** Problems that can be put right without a choice: by what the registry puts there, or by taking away what it does not know. */
const REPAIRS = ["unknownField", "missingField", "emptyList", "badShape", "badText"];
export const canRepair = (script, { path, reason }) => {
  const name = reason.split(".").at(-1);
  return name === "unknownField" || (REPAIRS.includes(name) && Boolean(fieldAt(script, path)));
};

/** @returns {Script} */
export function repair(script, { path, reason }, card) {
  if (reason.endsWith("unknownField")) return write(script, path, undefined);
  const field = fieldAt(script, path);
  if (path.length === 1) return write(script, path, emptyScript()[path[0]] ?? []);
  // An item of a list that is no node at all: nothing in it can be kept.
  if (typeof path.at(-1) === "number") return write(script, path, undefined);
  return write(script, path, wanted(field, placeOf(script, path, card)));
}
