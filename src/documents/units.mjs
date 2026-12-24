/**
 * Which being a token or combatant stands for, and which side it is on. The only place that answers either question.
 *
 * A linked token stands for the world actor, which it shares with every other token of that actor. An unlinked token
 * has an actor of its own, a copy whose `id` equals that of the actor it was copied from: only the `uuid` tells copies
 * apart. A token's `id` is no better, because duplicating a scene repeats it.
 *
 * @typedef {import("../rules/sides.mjs").Side} Side
 *
 * @typedef {object} Unit   A being in play: a fighter or a goal.
 * @property {string} id    Equal for all tokens of one being, different for every other being.
 * @property {Actor} actor  Where its numbers and conditions are read and written.
 * @property {TokenDocument|null} token  The token in play. Null only for a combatant that never had one.
 * @property {Side} side
 * @property {string} role  What it counts as where sides matter, see `roleOf`.
 */
import { dispositionOf, roleOf, sideOf } from "../rules/sides.mjs";
import { trustedValue } from "./trust.mjs";

function makeUnit(actor, token) {
  if (!actor) return null;
  const { disposition } = token ?? actor.prototypeToken;
  const side = sideOf(actor.type, disposition);
  return { id: actor.uuid, actor, token, side, role: roleOf(actor.type, side) };
}

/**
 * @param {TokenDocument|null|undefined} token  On any scene, viewed or not.
 * @returns {Unit|null} null when there is no token, or its actor was deleted. A copy goes with the actor it was made
 *   from: Foundry keeps it in memory until the page reloads, so without this check clients would disagree about it.
 */
export function unitOfToken(token) {
  return token?.baseActor ? makeUnit(token.actor, token) : null;
}

/**
 * What an action names by the uuid of its token.
 * @param {string} tokenUuid  May come from a player's request, so it may be anything.
 * @returns {Unit|null} null unless it is the uuid of a token that is still there and has an actor
 */
export function findUnit(tokenUuid) {
  let found = null;
  try {
    if (typeof tokenUuid === "string") found = foundry.utils.fromUuidSync(tokenUuid);
  } catch {
    // Not a uuid, or one of a compendium: no token either way.
  }
  return found?.documentName === "Token" ? unitOfToken(found) : null;
}

/**
 * The unit that acts, by the uuid it carries from the click to the commit: that of its token, or of its actor when it has
 * none in play. An actor whose tokens are copies does not act itself, because its numbers are not theirs; a character
 * always may, to roll before there is any scene.
 * @param {string} uuid  May come from a player's request, so it may be anything.
 * @returns {Unit|null}
 */
export function findActingUnit(uuid) {
  const unit = findUnit(uuid);
  if (unit) return unit;
  let found = null;
  try {
    if (typeof uuid === "string") found = foundry.utils.fromUuidSync(uuid);
  } catch {
    // Not a uuid, or one of a compendium.
  }
  if (found?.documentName !== "Actor" || found.pack || found.isToken) return null;
  return found.type === "character" || found.prototypeToken.actorLink ? makeUnit(found, null) : null;
}

/**
 * The unit an actor's sheet or card stands for when nobody says which token is meant. All tokens of a linked actor are the
 * same being, so this only decides the name and side it acts with: those of its token in a fight, else of any token.
 * @param {Actor} actor
 * @returns {Unit|null}
 */
export function actingUnitOf(actor) {
  if (actor.isToken) return unitOfToken(actor.token);
  const tokens = tokensOf(actor);
  const fighting = new Set(game.combats.contents.flatMap(({ combatants }) => combatants.map(({ token }) => token)));
  const token = tokens.find((one) => fighting.has(one)) ?? tokens[0];
  return token ? unitOfToken(token) : findActingUnit(actor.uuid);
}

/** The uuid that `findActingUnit` finds this unit by. */
export const uuidOfUnit = ({ token, actor }) => (token ?? actor).uuid;

/** @param {Unit} unit */
export const nameOf = ({ token, actor }) => token?.name ?? actor.name;

/** The world actor a unit is itself, or null for a copy: what a card keeps so that `unitOfCard` finds it again. */
export const worldActorOf = ({ token, actor }) => (token && !actor.isToken ? actor.uuid : null);

/**
 * The unit a chat card names, as it is now. The token of a linked actor may be gone, but the being is not: it is its
 * actor, with whatever other token it has.
 * @param {{ unit: string|null, actor?: string|null }} named
 * @returns {Unit|null}
 */
export function unitOfCard({ unit, actor }) {
  return findActingUnit(unit) ?? (actor ? unitById(actor) : null);
}

/**
 * The unit of an `id`, with any of its tokens.
 * @param {string} id
 * @returns {Unit|null} null when it is gone
 */
export function unitById(id) {
  const actor = foundry.utils.fromUuidSync(id);
  if (actor?.isToken) return unitOfToken(actor.token);
  return makeUnit(actor, actor && (tokensOf(actor)[0] ?? null));
}

/**
 * The name this user may read on a card. A card leaves out the name of a unit that players did not see when it was made,
 * for every client receives every card whole. Whoever may know it reads it from the unit, as long as that is there.
 * @param {{ unit: string|null, actor?: string|null, name?: string }} named
 */
export function nameOnCard(named) {
  if (named.name) return named.name;
  const unit = unitOfCard(named);
  if (unit && (game.user.isGM || unit.actor.isOwner)) return nameOf(unit);
  return game.i18n.localize("ANIMAPRIME.Card.Unknown");
}

/**
 * @param {Combatant} combatant
 * @returns {Unit|null} null when its token or actor is gone. `combatant.actor` would then be the actor the token was
 *   copied from, and a change to that one reaches all its copies.
 */
export function unitOfCombatant(combatant) {
  return combatant.tokenId ? unitOfToken(combatant.token) : makeUnit(combatant.actor, null);
}

/**
 * Each being once, the first time it appears. Use it on targets, combatants and any other list made from tokens.
 * @param {(Unit|null)[]} units  Nulls are left out.
 * @returns {Unit[]}
 */
export function distinctUnits(units) {
  const byId = new Map();
  for (const unit of units) if (unit && !byId.has(unit.id)) byId.set(unit.id, unit);
  return [...byId.values()];
}

/**
 * The running fights a unit takes part in, hidden or not. On which scene, or whether anybody looks at them, does not
 * matter. Nor does whether it has a combatant: who takes part is on record (rules/roster.mjs).
 */
export const fightsOf = ({ id }) =>
  game.combats.contents.filter(({ system }) => system.hasBegun && system.members.includes(id));

/** Every being in a fight: with a combatant, goals and hidden ones included, or taking part without one. */
export const everybodyIn = ({ combatants, system }) =>
  distinctUnits([...combatants.map(unitOfCombatant), ...system.members.map(unitById)]);

/** Those whom the end of a fight ends it for: who is also in another running one needs pools, conditions and cards there. */
export const leavingWith = (fight) => everybodyIn(fight).filter((unit) => fightsOf(unit).every((one) => one === fight));

/**
 * The cards that wait for a choice, a reroll or to be accepted, and are cancelled with this fight (Q57, Q66). Of a unit that
 * is gone, those aimed at somebody in the fight. Neither armed boosts, which have an end of their own, nor skill checks,
 * which belong to no fight.
 * @param {Combat} fight
 * @returns {ChatMessage[]}
 */
export function waitingIn(fight) {
  if (!fight.system.hasBegun) return [];
  // Who was taken out of the fight may have left a card of it behind.
  const ids = new Set([...everybodyIn(fight).map(({ id }) => id), ...fight.system.entered]);
  const isLeaving = (unit) => unit && ids.has(unit.id) && fightsOf(unit).every((one) => one === fight);
  const isWaiting = ({ type, system, author }) =>
    ["choosing", "pending"].includes(system?.state) &&
    ["maneuver", "strike", "achievement"].includes(type) &&
    author?.isGM;
  return game.messages.filter((message) => {
    if (!isWaiting(message)) return false;
    const { system } = message;
    const unit = unitOfCard(system);
    const aimed = [...(system.aimed ?? []), ...(system.targets ?? []), system.target].filter(Boolean);
    return (unit ? [unit] : aimed.map(unitOfCard)).some(isLeaving);
  });
}

/** Whether anybody in a running fight has a card that fires by itself (rules-spec §7). */
export const hasFiringCards = () =>
  game.combats.contents.some(
    ({ system: { hasBegun }, combatants }) =>
      // eslint-disable-next-line no-restricted-syntax -- decides only what is loaded; what fires asks first
      hasBegun && combatants.some((one) => unitOfCombatant(one)?.actor.items.some(({ system }) => system.fires)),
  );

/**
 * Whether a unit is knocked out (rules-spec §8): by its wounds, or by the GM's mark on it or on its combatant.
 * @param {Unit} unit
 */
export const isFallen = (unit) =>
  unit.actor.system.isDefeated ||
  unit.actor.statuses.has(CONFIG.specialStatusEffects.DEFEATED) ||
  fightsOf(unit).some(({ combatants }) =>
    combatants.some((one) => one.defeated && unitOfCombatant(one)?.id === unit.id),
  );

/**
 * The fighters of a combat, as the turn order wants them: one per being, however many combatants it has. It is hidden
 * only when all of them are, and defeated when any is marked. Goals do not take turns, nor does who
 * is not on record as taking part.
 * @param {Combat} combat
 * @returns {import("../rules/turn-order.mjs").TurnUnit[]}
 */
export function turnUnits(combat) {
  const { hasBegun, members } = combat.system;
  const byId = new Map();
  for (const combatant of combat.combatants) {
    const unit = unitOfCombatant(combatant);
    if (!unit || unit.role === "goal") continue;
    const { id, side, role } = unit;
    if (hasBegun && !members.includes(id)) continue;
    const { hidden, isDefeated } = combatant;
    const known = byId.get(id);
    if (known) {
      known.hidden &&= hidden;
      known.defeated ||= isDefeated;
    } else
      byId.set(id, {
        id,
        faction: side,
        isAlly: role === "ally",
        defeated: isDefeated,
        hidden,
        turns: trustedValue(unit.actor, "turns"),
      });
  }
  return [...byId.values()];
}

/**
 * The goals on the scenes where the combatants are, each with all its tokens there: one goal may stand for its players on
 * several scenes, and be hidden on some.
 * @param {Combat} combat
 * @returns {Unit[][]} for each goal the same being by each of its tokens
 */
export function goalTokensInFight(combat) {
  const scenes = new Set(Array.from(combat.combatants, (combatant) => combatant.token?.parent).filter(Boolean));
  const tokens = [...scenes].flatMap((scene) => [...scene.tokens]);
  // Asking the base actor first spares Foundry building the actor of every unlinked token on the map.
  const units = tokens.filter((token) => token.baseActor?.type === "goal").map(unitOfToken);
  return distinctUnits(units).map(({ id }) => units.filter((unit) => unit?.id === id));
}

/** The same goals, each once. @param {Combat} combat  @returns {Unit[]} */
export const goalsInFight = (combat) => goalTokensInFight(combat).map(([first]) => first);

/** The tokens of this very being, on every scene. */
const tokensOf = (actor) => actor.getDependentTokens({ linked: true, concreteOnly: true });

/**
 * The side to show on an actor's own sheet, which knows no token when the actor is linked. In play, ask for the unit
 * instead.
 * @param {Actor} actor
 * @returns {Side|null} null when its tokens disagree, until `sideChanges` settles it
 */
export function sideOnSheet(actor) {
  const tokens = tokensOf(actor);
  const sources = tokens.length ? tokens : [actor.prototypeToken];
  const sides = new Set(sources.map(({ disposition }) => sideOf(actor.type, disposition)));
  return sides.size === 1 ? [...sides][0] : null;
}

/**
 * What to write to move an adversity, ally, vehicle or goal to a side: of an unlinked copy its token alone, of any other
 * actor its prototype and all its linked tokens. Writes nothing: a query handler passes the result to `applyChanges`,
 * which writes it in one request and throws unless all of it was written.
 * @param {Actor} actor  `unit.actor`, or the actor of the sheet
 * @param {Side} side
 * @returns {{ document: Actor|TokenDocument, update: Record<string, number> }[]}
 */
export function sideChanges(actor, side) {
  const disposition = dispositionOf(side);
  if (sideOf(actor.type, disposition) !== side) throw new Error(`A ${actor.type} cannot be ${side}`);
  if (actor.pack) throw new Error(`${actor.uuid} is in a compendium, so it is on no side`);

  const changes = tokensOf(actor).map((document) => ({ document, update: { disposition } }));
  if (!actor.isToken) changes.unshift({ document: actor, update: { "prototypeToken.disposition": disposition } });
  return changes;
}

/**
 * The boost a unit has armed, in whatever fight.
 * @param {{ id: string }} unit
 * @returns {import("../net/turn-gate.mjs").ArmedBoost|null}
 */
export const armedBoostOf = ({ id }) =>
  game.combats.contents.flatMap(({ system }) => system.boosts).find(({ unit }) => unit === id) ?? null;
