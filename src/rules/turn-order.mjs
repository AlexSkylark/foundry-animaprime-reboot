/**
 * The alternating-sides turn order, as a state machine over a plain list of combatants.
 *
 * No transition mutates its input or throws. A transition that is not allowed now returns the list it was given and a
 * `rejected` code. `defeated` and `hidden` are facts the caller sets on the list between transitions. Conflict goals
 * are not units and must not be in the list.
 *
 * Lines marked "legacy" keep behaviour under which a unit can miss its turn, or nobody can act; each is pinned in
 * tests/rules/turn-order.test.mjs.
 *
 * @typedef {"friendly"|"hostile"} Faction
 *
 * @typedef {object} TurnCombatant
 * @property {string} id
 * @property {Faction} faction
 * @property {boolean} isAlly
 * @property {boolean} defeated
 * @property {boolean} hidden
 * @property {"idle"|"waiting"|"acted"} state   waiting: may take the turn now. acted: has taken it this round.
 * @property {number|null} actedOrder   Position among the units that acted this round, null for the others. Only the
 *   order is meaningful, and values are spaced by TURN_SPACING.
 *
 * @typedef {{ type: "startOfTurn", id: string } | { type: "roundEnded" }} TurnEffect
 *
 * @typedef {object} TurnResult
 * @property {TurnCombatant[]} combatants
 * @property {TurnEffect[]} effects   What the caller must carry out, in order.
 * @property {string|null} rejected   Why nothing changed, or null when the transition happened.
 */

export const TURN_STATE = /** @type {const} */ ({ IDLE: "idle", WAITING: "waiting", ACTED: "acted" });

/** Gap between two turns in `actedOrder`, so that `changeFaction` can place a unit behind one that already acted. */
const TURN_SPACING = 10;

const accept = (combatants, ...effects) => ({ combatants, effects, rejected: null });
const reject = (combatants, rejected) => ({ combatants, effects: [], rejected });

const idle = (unit) => ({ ...unit, state: TURN_STATE.IDLE, actedOrder: null });
const waiting = (unit) => ({ ...unit, state: TURN_STATE.WAITING, actedOrder: null });
const acted = (unit, actedOrder) => ({ ...unit, state: TURN_STATE.ACTED, actedOrder });

const isWaiting = (unit) => !unit.hidden && unit.state === TURN_STATE.WAITING;
const hasActed = (unit) => !unit.hidden && unit.state === TURN_STATE.ACTED;
const isPending = (unit) => !unit.hidden && unit.state !== TURN_STATE.ACTED;
const canStillAct = (unit) => isPending(unit) && !unit.defeated;

/** The unit that took the most recent turn. Equal orders need a hidden unit to reappear; the greater id then wins. */
function lastToAct(combatants) {
  let last = null;
  for (const unit of combatants) {
    if (!hasActed(unit)) continue;
    const difference = last ? unit.actedOrder - last.actedOrder : 1;
    if (difference > 0 || (difference === 0 && unit.id > last.id)) last = unit;
  }
  return last;
}

/**
 * Friendlies may go, hostiles may not.
 * Legacy: defeated units are offered the turn too, and hidden units keep the state they had.
 */
function openRound(combatants) {
  return combatants.map((unit) => {
    if (unit.hidden) return unit;
    return unit.faction === "friendly" ? waiting(unit) : idle(unit);
  });
}

/**
 * @param {TurnCombatant[]} combatants
 * @returns {string|null} id of the unit whose turn it is, or null while a side is choosing who goes
 */
export function actingId(combatants) {
  return combatants.some(isWaiting) ? null : (lastToAct(combatants)?.id ?? null);
}

/**
 * @param {TurnCombatant[]} combatants
 * @param {string} id
 * @returns {null | "unknownCombatant" | "hidden" | "defeated" | "alreadyActed" | "turnInProgress" | "noSideChoosing" |
 *   "wrongSide" | "notOffered" | "allyTooEarly"} why the unit may not take the turn now, or null when it may.
 *   notOffered: its side is choosing, but it was not eligible when the side's go began.
 */
export function takeTurnBlocker(combatants, id) {
  const unit = combatants.find((c) => c.id === id);
  if (!unit) return "unknownCombatant";
  if (unit.hidden) return "hidden";
  if (unit.defeated) return "defeated";
  if (unit.state === TURN_STATE.ACTED) return "alreadyActed";

  const choosing = combatants.filter(isWaiting);
  if (unit.state !== TURN_STATE.WAITING) {
    if (!choosing.length) return lastToAct(combatants) ? "turnInProgress" : "noSideChoosing";
    return choosing.some((c) => c.faction === unit.faction) ? "notOffered" : "wrongSide";
  }
  // Legacy: a defeated unit that is waiting holds the allies back too.
  if (unit.isAlly && choosing.some((c) => c.faction === "friendly" && !c.isAlly)) return "allyTooEarly";
  return null;
}

/**
 * Begins the first round. Every combatant must be idle.
 * @param {TurnCombatant[]} combatants
 * @returns {TurnResult}
 */
export function start(combatants) {
  return accept(openRound(combatants));
}

/**
 * Ends the round, whoever has or has not acted, and begins the next.
 * @param {TurnCombatant[]} combatants
 * @returns {TurnResult}
 */
export function nextRound(combatants) {
  return accept(openRound(combatants), { type: "roundEnded" });
}

/**
 * @param {TurnCombatant[]} combatants
 * @param {string} id
 * @returns {TurnResult} rejected with a `takeTurnBlocker()` code
 */
export function takeTurn(combatants, id) {
  const blocker = takeTurnBlocker(combatants, id);
  if (blocker) return reject(combatants, blocker);

  const last = lastToAct(combatants);
  const order = last ? last.actedOrder + TURN_SPACING : 0;
  return accept(
    combatants.map((unit) => (unit.id === id ? acted(unit, order) : isPending(unit) ? idle(unit) : unit)),
    { type: "startOfTurn", id },
  );
}

/**
 * Ends the current turn: the other side goes if it has a unit left to act, otherwise the same side goes again. When no
 * unit is left to act, the round ends and the next one begins.
 * @param {TurnCombatant[]} combatants
 * @returns {TurnResult} rejected with "sideStillChoosing" or "noTurnToEnd"
 */
export function endTurn(combatants) {
  if (combatants.some(isWaiting)) return reject(combatants, "sideStillChoosing");
  const remaining = combatants.filter(canStillAct);
  if (!remaining.length) return nextRound(combatants);
  const last = lastToAct(combatants);
  if (!last) return reject(combatants, "noTurnToEnd");

  const others = remaining.filter((unit) => unit.faction !== last.faction);
  const next = new Set(others.length ? others : remaining);
  return accept(combatants.map((unit) => (next.has(unit) ? waiting(unit) : unit)));
}

/**
 * Takes back one step of the round. During a turn, the unit has not acted after all and its side chooses again. While
 * a side is choosing, the turn that ended last is resumed; that is not a new start of turn. A new round cannot be taken
 * back. The caller disarms any active boost.
 * @param {TurnCombatant[]} combatants
 * @returns {TurnResult} rejected with "noTurnToCancel"
 */
export function cancelTurn(combatants) {
  const last = lastToAct(combatants);
  if (!last) return reject(combatants, "noTurnToCancel");
  if (combatants.some(isWaiting)) return accept(combatants.map((unit) => (isPending(unit) ? idle(unit) : unit)));

  // Legacy: units that `changeFaction` placed right before this one go back to waiting with it.
  const wasPlacedJustBefore = (unit) =>
    hasActed(unit) &&
    unit.actedOrder % TURN_SPACING !== 0 &&
    unit.actedOrder < last.actedOrder &&
    unit.actedOrder > last.actedOrder - TURN_SPACING;
  return accept(
    combatants.map((unit) => {
      const choosesAgain = canStillAct(unit) && unit.faction === last.faction;
      return unit === last || choosesAgain || wasPlacedJustBefore(unit) ? waiting(unit) : unit;
    }),
  );
}

/**
 * Adds a unit during the round. It may go at once if its side is choosing, otherwise when its side's next go comes.
 * @param {TurnCombatant[]} combatants
 * @param {Omit<TurnCombatant, "state"|"actedOrder">} newcomer
 * @returns {TurnResult} rejected with "alreadyInCombat"
 */
export function join(combatants, newcomer) {
  if (combatants.some((unit) => unit.id === newcomer.id)) return reject(combatants, "alreadyInCombat");
  const sideIsChoosing = combatants.some((unit) => isWaiting(unit) && unit.faction === newcomer.faction);
  return accept([...combatants, sideIsChoosing ? waiting(newcomer) : idle(newcomer)]);
}

/**
 * Moves a unit to a side. One that has acted stays that way; any other takes the state of its new side. Call it once
 * per actual change of side: the unit is placed anew even if `faction` is the side it is already on.
 * @param {TurnCombatant[]} combatants
 * @param {string} id
 * @param {Faction} faction
 * @returns {TurnResult} rejected with "unknownCombatant"
 */
export function changeFaction(combatants, id, faction) {
  const unit = combatants.find((c) => c.id === id);
  if (!unit) return reject(combatants, "unknownCombatant");
  const moved = { ...unit, faction };
  const settle = (result) => accept(combatants.map((c) => (c === unit ? result : c)));
  if (unit.state === TURN_STATE.ACTED) return settle(moved);

  const side = combatants.filter((c) => c !== unit && !c.hidden && c.faction === faction);
  const pending = side.filter(isPending);
  if (pending.length) return settle(pending.every(isWaiting) ? waiting(moved) : idle(moved));

  // Legacy: when the new side has nobody left to act, the unit counts as having acted, right behind that side's last
  // turn. If that was the turn in progress, it is now this unit's.
  const orders = side.map((c) => c.actedOrder);
  return settle(acted(moved, Math.max(unit.hidden ? 0 : 1, ...orders) + 1));
}
