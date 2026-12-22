/** Who may read what about an actor, asked in one place by all its windows (visual-identity.md, G25 to G27). */
import { actingUnitOf, nameOf, sideOnSheet } from "../documents/units.mjs";
import { hasSecretDefense } from "../rules/sides.mjs";

/**
 * Whether this user may read the numbers of a unit or a goal. It goes by the side alone, whoever owns it (rules-spec §4).
 * While its tokens are on different sides, the numbers stay secret.
 * @param {Actor} actor
 */
export function mayReadNumbers(actor) {
  if (game.user.isGM) return true;
  const side = sideOnSheet(actor);
  return side !== null && !hasSecretDefense(side);
}

/**
 * What a player may call it: as its token is called, for an actor may have a name that they are not to know yet.
 * @param {Actor} actor
 */
export function nameForReader(actor) {
  const unit = game.user.isGM ? null : actingUnitOf(actor);
  return unit ? nameOf(unit) : actor.name;
}

/**
 * The window this user gets: "full" is the sheet of whoever plays the unit, "brief" what everybody else sees. A goal has
 * one window for all, which leaves out what the reader may not know.
 * @param {Actor} actor
 * @returns {"full"|"brief"|null} null when there is nothing to see
 */
export function viewOf(actor) {
  if (game.user.isGM) return "full";
  const may = (level) => actor.testUserPermission(game.user, level);
  if (!may("LIMITED") || (actor.token?.hidden && !may("OWNER"))) return null;
  if (actor.type === "goal") return "full";
  const isPlayer = may(actor.type === "character" ? "OBSERVER" : "OWNER");
  return isPlayer && mayReadNumbers(actor) ? "full" : "brief";
}
