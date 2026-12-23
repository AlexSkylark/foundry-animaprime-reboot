/**
 * Finds out before a script runs whether it is certain to need a target when there is none. Numbers typed in and the
 * number of targets, which is 0, are known; everything about units and rolls is not, and is taken to go either way.
 */
import { calculate, compare } from "./operators.mjs";
import { BLOCKS, TESTS, VALUES } from "./registry.mjs";

/** How blocks can end: every way through needs a target, some way may `stop` before needing one, or neither. */
const NEEDS = "needs";
const MAY_STOP = "mayStop";
const GOES_ON = "goesOn";

/**
 * @param {import("./registry.mjs").Node[]} blocks  Completed, of one slot.
 * @returns {number} Index of the block that is certain to need a target, or -1.
 */
export function findTargetNeed(blocks) {
  const index = blocks.findIndex((block) => afterBlock(block) !== GOES_ON);
  return index >= 0 && afterBlock(blocks[index]) === NEEDS ? index : -1;
}

function afterBlocks(blocks) {
  for (const block of blocks) {
    const end = afterBlock(block);
    if (end !== GOES_ON) return end;
  }
  return GOES_ON;
}

function afterBlock(block) {
  switch (block.type) {
    case "stop":
      return MAY_STOP;
    case "forEachTarget":
      return GOES_ON;
    case "if":
      return afterBranches(block);
    case "choose": {
      const ends = block.branches.map(({ blocks }) => afterBlocks(blocks));
      if (block.least < 1) ends.push(GOES_ON);
      return together(ends);
    }
    case "forEachUnit":
      return afterRounds(block.blocks);
    case "repeat":
      if (usesTarget(VALUES, block.times)) return NEEDS;
      return afterRounds(block.blocks, knownValue(block.times));
    default:
      return usesTarget(BLOCKS, block) ? NEEDS : GOES_ON;
  }
}

/** After a loop that goes round so many times; undefined when that is not known, so perhaps never. */
function afterRounds(blocks, times) {
  if (times <= 0) return GOES_ON;
  const end = afterBlocks(blocks);
  return end === NEEDS && times === undefined ? GOES_ON : end;
}

function afterBranches({ branches, else: otherwise }) {
  const ends = [];
  let isSettled = false;
  for (const { test, blocks } of branches) {
    if (usesTarget(TESTS, test)) {
      ends.push(NEEDS);
      isSettled = true;
      break;
    }
    const holds = knownTest(test);
    if (holds !== false) ends.push(afterBlocks(blocks));
    if (holds) {
      isSettled = true;
      break;
    }
  }
  if (!isSettled) ends.push(afterBlocks(otherwise));
  return together(ends);
}

/** Of ways of which any may be taken. */
function together(ends) {
  if (ends.includes(MAY_STOP)) return MAY_STOP;
  return ends.includes(GOES_ON) ? GOES_ON : NEEDS;
}

/** Whether a node is certain to look at the target when it is evaluated. */
function usesTarget(entries, node) {
  if (node.type === "all" || node.type === "any") {
    for (const test of node.tests) {
      if (usesTarget(TESTS, test)) return true;
      // The next one is looked at only if this one leaves the answer open.
      if (knownTest(test) !== (node.type === "all")) return false;
    }
    return false;
  }
  return entries[node.type].fields.some(({ name, kind }) => {
    if (node[name] === null) return false;
    if (kind === "value") return usesTarget(VALUES, node[name]);
    if (kind === "test") return usesTarget(TESTS, node[name]);
    return ["who", "from", "to"].includes(name) && node[name] === "target";
  });
}

/** @returns {number|undefined}  undefined when it depends on a unit or a roll. */
function knownValue(node) {
  if (node.type === "number") return node.number;
  if (node.type === "targetCount") return 0;
  if (!["math", "divide", "pick"].includes(node.type)) return undefined;
  const left = knownValue(node.left);
  const right = knownValue(node.right);
  return left === undefined || right === undefined
    ? undefined
    : (calculate(node.operator ?? node.type, left, right) ?? undefined);
}

/** @returns {boolean|undefined}  undefined when it depends on a unit or a roll. */
function knownTest(node) {
  switch (node.type) {
    case "compare": {
      const left = knownValue(node.left);
      const right = knownValue(node.right);
      return left === undefined || right === undefined ? undefined : compare(node.operator, left, right);
    }
    case "not": {
      const holds = knownTest(node.test);
      return holds === undefined ? undefined : !holds;
    }
    case "all":
    case "any": {
      const answers = node.tests.map(knownTest);
      const settling = node.type === "any";
      if (answers.includes(settling)) return settling;
      return answers.includes(undefined) ? undefined : !settling;
    }
    default:
      return undefined;
  }
}
