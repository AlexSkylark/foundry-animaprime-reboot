/**
 * Repairs for data stored by the legacy system. Pure, so they are tested without Foundry (tests/data/).
 *
 * Foundry runs these on every load and on every partial update. Each one therefore changes only the keys that are
 * present, does nothing to data already in the new shape, and leaves anything it does not recognise to validation:
 * in particular, an update may hold one of Foundry's update operators in place of a value.
 *
 * Keys the models do not declare (`originalValues`, `gainText`, `system.img`, …) need no repair: Foundry drops them.
 * The shapes found in a real world are listed in work/packages/WP-003-legacy-world-survey.md §2.
 */
import { ACTION_TYPES, PASSIONS } from "../config/constants.mjs";
import { GAIN } from "../rules/maneuver.mjs";

/** The target limit that means "all". */
export const ALL_TARGETS = 99;

/** What the legacy template stored in text fields nobody filled in. */
const EMPTY_PLACEHOLDER = "-";

/* -------------------------------------------- */
/*  Actors                                      */
/* -------------------------------------------- */

// Only the numbers the legacy sheets edited in text inputs. Foundry itself casts well-formed numeric strings.

export function migrateUnit(source) {
  return migrateNumbers(source, { powerScale: 0 });
}

export function migrateCharacter(source) {
  // It was free text. Only what names one of the list is taken for it; anything else stays as it was written.
  if (typeof source.passion === "string") {
    const id = source.passion.trim().toLowerCase().replaceAll(/\s+/g, "-");
    if (PASSIONS.includes(id)) source.passion = id;
  }
  return migrateNumbers(migrateUnit(source), { actionDiceMax: 2 });
}

export function migrateVehicle(source) {
  return migrateNumbers(migrateUnit(source), { chargeDiceMax: 10 });
}

/* -------------------------------------------- */
/*  Items                                       */
/* -------------------------------------------- */

export function migrateSkill(source) {
  return migrateNumbers(source, { rating: 3 });
}

export function migrateResistance(source) {
  return migrateNumbers(source, { rating: 1 });
}

/**
 * Who asked for the type adversity or ally meant the side (owner, ADR-0011). A reviver for `JSON.parse`, so what is inside
 * a node comes before it. Users are always on their own side, so of them only the type can be asked.
 */
function askForSide(_key, node) {
  if (node?.type === "not" && node.test?.type === "not") return node.test.test;
  if (node?.type !== "isType" || !["adversity", "ally"].includes(node.actorType)) return node;
  if (node.who === "self") return { ...node, actorType: "npc" };
  const isOnSide = { type: "isOnSide", who: node.who };
  return node.actorType === "ally" ? isOnSide : { type: "not", test: isOnSide };
}

/** Repairs common to every action. The functions below include it. */
export function migrateAction(source) {
  if ("aditionalEffect" in source) {
    if (!source.additionalEffect) source.additionalEffect = source.aditionalEffect ?? "";
    delete source.aditionalEffect;
  }
  for (const key of ["description", "effect", "trigger", "key"]) {
    if (source[key] === EMPTY_PLACEHOLDER) source[key] = "";
  }
  const script = JSON.stringify(source.script) ?? "";
  if (/"actorType":"(adversity|ally)"/.test(script)) source.script = JSON.parse(script, askForSide);
  return migrateNumbers(source, { cost: 0 });
}

export function migrateManeuver(source) {
  const { gain } = source;
  if (gain && typeof gain === "object") {
    for (const face of ["r1", "r2", "r3", "r4", "r5", "r6"]) {
      if (!isLegacyValue(gain[face])) continue;
      // As in the legacy roll: a face that is neither strike nor charge gains nothing.
      const value = Number(gain[face]);
      gain[face] = Object.values(GAIN).includes(value) ? value : GAIN.FAIL;
    }
  }
  return migrateAction(source);
}

export function migrateStrike(source) {
  if (source.targets === null) source.targets = 1;
  else if (typeof source.targets === "string") {
    // The legacy check was `chosen > targets`, never true for text that is not a number: "All", but also "3 targets".
    const limit = Number(source.targets);
    // The limit cannot be below 1 here. In the legacy an empty text or "0" refused every target.
    source.targets = Number.isFinite(limit) ? Math.max(1, Math.floor(limit)) : ALL_TARGETS;
  }
  return migrateAction(migrateRange(migrateStrikeDiceLimit(source)));
}

/** The range was a number of zones. Text that holds no number, an empty one included, was 0 (WP-012). */
function migrateRange(source) {
  const { range } = source;
  if (range === "short" || range === "long") return source;
  if (isLegacyValue(range) || typeof range === "number") {
    source.range = Number.parseInt(range, 10) >= 1 ? "long" : "short";
  }
  return source;
}

export function migrateAchievement(source) {
  return migrateAction(migrateStrikeDiceLimit(source));
}

/** An unreadable limit is 0: the legacy options dialog then let no strike dice be added. */
function migrateStrikeDiceLimit(source) {
  if (isLegacyValue(source.sdl)) {
    const limit = Number(source.sdl);
    source.sdl = Number.isFinite(limit) ? Math.max(0, Math.floor(limit)) : 0;
  }
  return source;
}

/**
 * The legacy looked for the type's name anywhere in the text, in lower case, and allowed any type when the text was empty.
 * Text that names no type allowed nothing, which the list cannot say, because an empty list means any type. Such text is
 * left as it is for validation to refuse.
 */
export function migrateBoost(source) {
  const text = source.actionTypes;
  if (typeof text === "string") {
    const types = ACTION_TYPES.filter((type) => text.includes(type));
    if (types.length || text === "") source.actionTypes = types;
  }
  return migrateAction(source);
}

/* -------------------------------------------- */

/** Numbers were stored as text or null. A real number was written by the new system: validation judges it. */
function isLegacyValue(value) {
  return value === null || typeof value === "string";
}

/** Turns numbers stored as text, or as null, into integers. Text that holds no number becomes the fallback. */
function migrateNumbers(source, fallbacks) {
  for (const [key, fallback] of Object.entries(fallbacks)) {
    if (!isLegacyValue(source[key])) continue;
    const number = Number.parseInt(source[key], 10);
    source[key] = Number.isFinite(number) ? number : fallback;
  }
  return source;
}
