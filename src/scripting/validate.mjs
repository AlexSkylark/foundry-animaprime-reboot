/** Finds everything that is wrong with a stored script. Reads the registry; knows no block by name. */
import { BLOCKS, LIMITS, SLOTS, TESTS, VALUES, isOffered } from "./registry.mjs";

/**
 * @typedef {object} Problem
 * @property {(string|number)[]} path  Where it is: `["after", 0, "amount"]` is the amount of the first block after the roll.
 * @property {string} reason           Localization key.
 */

const KEY = "ANIMAPRIME.Script.Problem.";

const isRecord = (value) => typeof value === "object" && value !== null && !Array.isArray(value);

/**
 * Every problem of a script; none means that it can run. Any plain data may be given.
 * @param {unknown} script
 * @param {{ actionType?: string }} [options]  The type of the card that holds it. Without it, blocks that make no
 *   sense for the card pass.
 * @returns {Problem[]}
 */
export function validateScript(script, { actionType } = {}) {
  /** @type {Problem[]} */
  const problems = [];
  let size = 0;

  const report = (path, reason) => problems.push({ path, reason: KEY + reason });

  /** Counts whatever is looked at, so that no script, however large, takes long. */
  const isWithinSize = (path) => {
    size += 1;
    if (size === LIMITS.size + 1) report(path, "tooLarge");
    return size <= LIMITS.size;
  };

  /** Checks the fields of a node or branch, and that it has no others. */
  const checkFields = (record, fields, path, depth, slot, allowed = []) => {
    for (const key of Object.keys(record)) {
      if (allowed.includes(key) || fields.some(({ name }) => name === key)) continue;
      if (!isWithinSize(path)) return;
      report([...path, key], "unknownField");
    }
    for (const field of fields) {
      const at = [...path, field.name];
      if (Object.hasOwn(record, field.name)) checkField(record[field.name], field, at, depth, slot);
      else if (!field.optional) report(at, "missingField");
    }
  };

  const checkField = (value, field, path, depth, slot) => {
    switch (field.kind) {
      case "number":
        if (!Number.isInteger(value) || Math.abs(value) > LIMITS.number) report(path, "badNumber");
        return;
      case "text":
        if (typeof value !== "string") report(path, "badText");
        else if (value.length > LIMITS.text) report(path, "textTooLong");
        return;
      case "choice": {
        const option = field.options.find(({ id }) => id === value);
        if (!option) report(path, "badChoice");
        else if (!isOffered(option, { slot, actionType })) report(path, "wrongActionType");
        return;
      }
      case "value":
        return checkNode(value, VALUES, path, depth, slot);
      case "test":
        return checkNode(value, TESTS, path, depth, slot);
      case "tests":
        return checkList(value, path, true, (item, at) => checkNode(item, TESTS, at, depth, slot));
      case "blocks":
        return checkList(value, path, false, (item, at) => checkNode(item, BLOCKS, at, depth, slot));
      case "branches":
        return checkList(value, path, true, (item, at) => {
          if (!isWithinSize(at)) return;
          if (isRecord(item)) checkFields(item, field.fields, at, depth, slot);
          else report(at, "badShape");
        });
    }
  };

  const checkList = (list, path, needsItem, check) => {
    if (!Array.isArray(list)) return report(path, "badShape");
    if (needsItem && !list.length) report(path, "emptyList");
    for (let i = 0; i < list.length && size <= LIMITS.size; i++) check(list[i], [...path, i]);
  };

  const checkNode = (node, entries, path, depth, slot) => {
    if (!isWithinSize(path)) return;
    if (depth === LIMITS.depth) return report(path, "tooDeep");
    if (!isRecord(node)) return report(path, "badShape");
    const type = Object.hasOwn(node, "type") ? node.type : undefined;
    if (typeof type !== "string" || !Object.hasOwn(entries, type)) return report(path, "unknownType");
    const entry = entries[type];
    if (!isOffered(entry, { slot })) report(path, "wrongSlot");
    else if (!isOffered(entry, { actionType })) report(path, "wrongActionType");
    checkFields(node, entry.fields, path, depth + 1, slot, ["type"]);
  };

  if (!isRecord(script)) report([], "notAScript");
  else if (!Object.hasOwn(script, "version") || script.version !== 1) report(["version"], "unknownVersion");
  else {
    for (const key of Object.keys(script)) {
      if (key === "version") continue;
      if (!isWithinSize([key])) break;
      if (!Object.hasOwn(SLOTS, key)) report([key], "unknownField");
      else {
        const slot = SLOTS[key];
        if (script[key]?.length && !isOffered(slot, { actionType })) report([key], "unusedSlot");
        checkList(script[key], [key], false, (item, at) => checkNode(item, BLOCKS, at, 0, key));
      }
    }
  }
  return problems;
}
