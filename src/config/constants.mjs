/** Package id. Also the socket/flag/template namespace. See docs/adr/0002-system-id.md. */
export const SYSTEM_ID = "animaprime-reboot";

export const ACTOR_TYPES = /** @type {const} */ (["character", "npc", "vehicle", "goal"]);

/** What an NPC was before there was one type for both sides: known until a GM's client has changed it (ADR-0011). */
export const RETIRED_ACTOR_TYPES = /** @type {const} */ (["adversity", "ally"]);

/** Actor types that fight: they have health, defense and dice pools. */
export const UNIT_TYPES = /** @type {const} */ (["character", "npc", "vehicle"]);

/** Item types that are played as actions during a conflict. */
export const ACTION_TYPES = /** @type {const} */ ([
  "maneuver",
  "strike",
  "achievement",
  "power",
  "boost",
  "reaction",
  "extra",
]);

export const ITEM_TYPES = /** @type {const} */ (["skill", "resistance", ...ACTION_TYPES]);

/**
 * How big a foe an NPC is, from the weakest: the GM's, for the recommended cost (docs/recommended-cost.md, 4). Their
 * names are in `ANIMAPRIME.Cost.Category`.
 */
export const ADVERSITY_CATEGORIES = /** @type {const} */ (["common", "subBoss", "boss", "majorBoss"]);

/** What drives a character: one of these, by id (docs/rules-spec.md, Q59). Its effect is up to the table, not automatic. */
export const PASSIONS = /** @type {const} */ ([
  "anger",
  "bloodlust",
  "compassion",
  "glory",
  "love",
  "redemption",
  "self-loathing",
  "command",
  "connoisseur",
  "cunning",
  "harmony",
  "impulsiveness",
  "meditative",
  "style",
  "temperance",
  "valor",
]);

/** Default icon per item type, from Foundry's core icon library. */
export const DEFAULT_ITEM_ICONS = {
  skill: "icons/skills/trades/academics-study-reading-book.webp",
  maneuver: "icons/magic/air/air-smoke-casting.webp",
  strike: "icons/weapons/swords/sword-guard-brown.webp",
  power: "icons/magic/light/projectile-smoke-blue.webp",
  boost: "icons/skills/movement/arrow-upward-yellow.webp",
  reaction: "icons/skills/targeting/target-strike-triple-blue.webp",
  extra: "icons/commodities/materials/feather-orange.webp",
  achievement: "icons/sundries/books/book-red-exclamation.webp",
};

/** @param {string} relative path under templates/, e.g. "placeholder/document-sheet.hbs" */
export const templatePath = (relative) => `systems/${SYSTEM_ID}/templates/${relative}`;

/** @param {string} relative path under assets/ */
export const assetPath = (relative) => `systems/${SYSTEM_ID}/assets/${relative}`;

/**
 * The picture of a roll, in its dialog and on its chat card. A trait that was given a picture of its own shows that one.
 * @param {string} type  Of the roll.
 * @param {string|null} [img]  Of the item it was made with.
 */
export function rollPicture(type, img) {
  if (type === "luck") return assetPath("rolls/luck.webp");
  return type === "skill" && (!img || img === DEFAULT_ITEM_ICONS.skill) ? assetPath("rolls/trait.webp") : img;
}
