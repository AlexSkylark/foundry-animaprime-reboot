/**
 * The alternating-sides turn order, as a state machine.
 *
 * Two inputs are kept apart. The `TurnState` is the record of the round: plain JSON, changed only by the transitions
 * here and stored whole. The `units` are facts the caller reads from its documents each time: who is in the fight, on
 * which side, fallen or hidden. Whose turn it is and who may go is always worked out from both, so a unit that leaves,
 * falls, hides or changes side needs no transition of its own and cannot lock the fight. One that joins is recorded with
 * `join`, for it waits for the next round.
 *
 * A unit has as many turns in a round as its `turns` says. Cards give it more, for the round in progress, or take its next
 * ones, in this round or a later one (`giveTurns`). So `acted`, `started`, `extra` and `lost` hold an id once for each turn.
 * In a turn a unit has one action, and more if a card gives them (`actionsAllowed`, Q65).
 *
 * No transition mutates its input or throws. One that is not allowed now returns the state it was given and a
 * `rejected` code. Conflict goals are not units and must not be among them.
 *
 * @typedef {"friendly"|"hostile"} Faction
 *
 * @typedef {object} TurnUnit
 * @property {string} id
 * @property {Faction} faction
 * @property {boolean} isAlly
 * @property {boolean} defeated
 * @property {boolean} hidden
 * @property {number} [turns]     In a round; 1 when missing.
 *
 * @typedef {object} TurnState
 * @property {Faction} side        Whose go it is: the side of the acting unit, or the side that is choosing.
 * @property {string|null} acting  The unit whose turn it is. Read it through `actingId`.
 * @property {string[]} acted      Units that took a turn this round, in order, the acting one included.
 * @property {string[]} started    Units whose start of turn was announced this round, for each turn.
 * @property {string[]} joined     Units that joined the fight this round.
 * @property {string[]} extra      Units that may take one turn more this round.
 * @property {string[]} lost       Units that will not get the next turn they would have, however late that is.
 * @property {string[]} more       Turns with one action more, by `turnKey`.
 *
 * @typedef {{ type: "startOfTurn", id: string } | { type: "turnLost", id: string } | { type: "roundEnded" }} TurnEffect
 *
 * @typedef {object} TurnResult
 * @property {TurnState} turn        The state to store; the very object given when nothing changed.
 * @property {TurnEffect[]} effects  What the caller must carry out, in order.
 * @property {string|null} rejected  Why nothing changed, or null when the transition happened.
 */

const accept = (turn, ...effects) => ({ turn, effects, rejected: null });
const reject = (turn, rejected) => ({ turn, effects: [], rejected });

/** Turns one unit can be given or lose at a time, and actions in one turn. */
export const MOST_TURNS = 20;

const opposite = (faction) => (faction === "friendly" ? "hostile" : "friendly");
const countOf = (list = [], id) => list.filter((one) => one === id).length;
/** The list without the last turn of a unit in it. */
const withoutLast = (list, id) => list.toSpliced(list.lastIndexOf(id), 1);

/** Turns a unit has in this round besides those it took. Some of them may be lost. */
const turnsAhead = (turn, { id, turns = 1 }) => Math.max(0, turns + countOf(turn.extra, id) - countOf(turn.acted, id));
const isIn = (turn, { id, hidden, defeated }) => !hidden && !defeated && !turn.joined.includes(id);
const canStillAct = (turn, unit) => isIn(turn, unit) && turnsAhead(turn, unit) > countOf(turn.lost, unit.id);

/**
 * What there is to tell of a unit's turns in this round.
 * @param {TurnState} turn
 * @param {TurnUnit} unit
 * @returns {{ taken: number, left: number, extra: number, lost: number }}  `taken` with the one in progress. `left` are those
 *   it may still take, without those it will lose; none for who cannot act now. `extra` are those of the turns ahead that a
 *   card gave it, which come after its own. `lost` are all it has yet to lose, in this round or a later one.
 */
export function turnsOf(turn, unit) {
  const { id } = unit;
  const ahead = isIn(turn, unit) ? turnsAhead(turn, unit) : 0;
  const lost = countOf(turn.lost, id);
  return {
    ...{ taken: countOf(turn.acted, id), lost },
    left: Math.max(0, ahead - lost),
    extra: Math.min(ahead, countOf(turn.extra, id)),
  };
}

/** What tells the turn in progress from all others of the round: the unit, and from its second turn on which one it is. */
export function turnKey({ acting, acted }) {
  const nth = countOf(acted, acting);
  return nth > 1 ? `${acting}#${nth}` : acting;
}

/** How many actions the turn in progress has. @param {TurnState} turn */
export const actionsAllowed = (turn) => 1 + countOf(turn.more, turnKey(turn));

/**
 * Gives units more turns in this round, takes turns from them, or gives the unit whose turn it is more actions.
 * @param {TurnState} turn
 * @param {{ id: string, turns?: { extra?: number, lost?: number, more?: number } }[]} given
 * @returns {TurnState}  The very object given when there is nothing to give.
 */
export function giveTurns(turn, given) {
  const add = (list = [], one, count = 0) => [
    ...list,
    ...Array(Math.max(0, Math.min(count, MOST_TURNS - countOf(list, one)))).fill(one),
  ];
  return given.reduce((state, { id, turns }) => {
    if (!turns) return state;
    const { extra, lost, more } = turns;
    return {
      ...{ ...state, extra: add(state.extra, id, extra), lost: add(state.lost, id, lost) },
      ...(id === turn.acting && { more: add(state.more, turnKey(turn), more) }),
    };
  }, turn);
}

/** The preferred side if it has a unit left to act, else the other if that has one, else null. */
function sideToGo(turn, units, preferred) {
  const able = units.filter((unit) => canStillAct(turn, unit));
  return [preferred, opposite(preferred)].find((side) => able.some((unit) => unit.faction === side)) ?? null;
}

const withGoTo = (turn, units, side) => ({ ...turn, acting: null, side: sideToGo(turn, units, side) ?? side });

const openRound = (units, lost = []) =>
  withGoTo({ acted: [], started: [], joined: [], extra: [], lost, more: [] }, units, "friendly");

/** The state with the turn of a unit that was hidden or left the fight ended, and `side` following the acting unit. */
function settled(turn, units) {
  if (turn.acting === null) return turn;
  const unit = units.find((u) => u.id === turn.acting);
  const side = unit?.faction ?? turn.side;
  if (!unit || unit.hidden) return withGoTo(turn, units, opposite(side));
  return side === turn.side ? turn : { ...turn, side };
}

/**
 * @param {TurnState} turn
 * @param {TurnUnit[]} units
 * @returns {string|null} the unit whose turn it is, or null when there is none
 */
export function actingId(turn, units) {
  return settled(turn, units).acting;
}

/**
 * @param {TurnState} turn
 * @param {TurnUnit[]} units
 * @returns {Faction|null} the side that has to choose who goes. Null during a turn, and also when nobody is left to
 *   act: then `endTurn` closes the round.
 */
export function choosingSide(turn, units) {
  const now = settled(turn, units);
  return now.acting === null ? sideToGo(now, units, now.side) : null;
}

/**
 * @param {TurnState} turn
 * @param {TurnUnit[]} units
 * @param {string} id
 * @returns {null | "unknownCombatant" | "hidden" | "defeated" | "alreadyActed" | "joined" | "lostTurn" |
 *   "turnInProgress" | "wrongSide" | "allyTooEarly"} why the unit may not take the turn now, or null when it may
 */
export function takeTurnBlocker(turn, units, id) {
  const unit = units.find((u) => u.id === id);
  if (!unit) return "unknownCombatant";
  if (unit.hidden) return "hidden";
  if (unit.defeated) return "defeated";
  if (!turnsAhead(turn, unit)) return "alreadyActed";
  if (turn.joined.includes(id)) return "joined";
  if (!canStillAct(turn, unit)) return "lostTurn";
  if (actingId(turn, units) !== null) return "turnInProgress";
  if (unit.faction !== choosingSide(turn, units)) return "wrongSide";
  const goesBeforeAllies = (u) => !u.isAlly && u.faction === unit.faction && canStillAct(turn, u);
  return unit.isAlly && units.some(goesBeforeAllies) ? "allyTooEarly" : null;
}

/**
 * Begins the first round. The friendly side opens, or the hostile side when no friendly can act.
 * @param {TurnUnit[]} units
 * @returns {TurnResult}
 */
export function start(units) {
  return accept(openRound(units));
}

/**
 * Ends the round, whoever has or has not acted, and begins the next. A turn that a unit did not get in this one because it
 * was to lose it is lost now; who could not have acted anyway has yet to lose it.
 * @param {TurnState} turn
 * @param {TurnUnit[]} units
 * @returns {TurnResult}
 */
export function nextRound(turn, units) {
  let { lost = [] } = turn;
  const effects = [];
  for (const unit of units.filter((one) => isIn(turn, one)))
    for (let left = turnsAhead(turn, unit); left > 0 && lost.includes(unit.id); left--) {
      lost = withoutLast(lost, unit.id);
      effects.push({ type: "turnLost", id: unit.id });
    }
  return accept(openRound(units, lost), ...effects, { type: "roundEnded" });
}

/**
 * Records that the acting unit was hidden or deleted, or changed side. Call it after such a change and store the
 * result if it is a new object. Missing the call locks nothing, but a unit hidden during its turn and revealed again
 * would get that turn back.
 * @param {TurnState} turn
 * @param {TurnUnit[]} units   As they are after the change.
 * @returns {TurnResult}
 */
export function settle(turn, units) {
  return accept(settled(turn, units));
}

/**
 * Records who has joined the running fight: they can act from the next round on (Q51). Call it when they appear among the
 * units, and store the result if it is a new object. Somebody who left and came back joins too.
 * @param {TurnState} turn
 * @param {string[]} ids
 * @returns {TurnState}
 */
export function join(turn, ids) {
  const joined = [...new Set([...turn.joined, ...ids])];
  return joined.length > turn.joined.length ? { ...turn, joined } : turn;
}

/**
 * The start of a unit's turn is announced once, however often the turn is taken and cancelled.
 * @param {TurnState} turn
 * @param {TurnUnit[]} units
 * @param {string} id
 * @returns {TurnResult} rejected with a `takeTurnBlocker()` code
 */
export function takeTurn(turn, units, id) {
  const blocker = takeTurnBlocker(turn, units, id);
  if (blocker) return reject(turn, blocker);

  const { faction } = units.find((u) => u.id === id);
  const taken = { ...turn, side: faction, acting: id, acted: [...turn.acted, id] };
  if (countOf(turn.started, id) >= countOf(taken.acted, id)) return accept(taken);
  return accept({ ...taken, started: [...turn.started, id] }, { type: "startOfTurn", id });
}

/**
 * Ends the current turn: the other side goes if it has a unit left to act, otherwise the same side goes again. When no
 * unit is left to act, the round ends and the next one begins.
 * @param {TurnState} turn
 * @param {TurnUnit[]} units
 * @returns {TurnResult} rejected with "sideStillChoosing"
 */
export function endTurn(turn, units) {
  const now = settled(turn, units);
  if (sideToGo(now, units, now.side) === null) return nextRound(now, units);
  if (now.acting === null) return reject(turn, "sideStillChoosing");
  return accept(withGoTo(now, units, opposite(now.side)));
}

/**
 * Takes back one step of the round. During a turn, the unit has not acted after all and its side chooses again. While
 * a side is choosing, the turn that ended last is resumed, aside from units that are hidden or have joined since. A new
 * round cannot be taken back. What the cards of the turn did is taken back by the caller (src/net/turn-log.mjs), turns that
 * they gave or took included.
 * @param {TurnState} turn
 * @param {TurnUnit[]} units
 * @returns {TurnResult} rejected with "noTurnToCancel"
 */
export function cancelTurn(turn, units) {
  const now = settled(turn, units);
  if (now.acting !== null) {
    // The side is not looked for among the units: they may be about to be as they were before the turn.
    return accept({ ...now, acting: null, acted: withoutLast(now.acted, now.acting) });
  }

  const inFight = (id) => units.find((unit) => unit.id === id && !unit.hidden && !now.joined.includes(id));
  const acting = now.acted.findLast(inFight);
  if (!acting) return reject(turn, "noTurnToCancel");
  // Moved to the end, past those left out, so that `acted` stays in the order in which turns ended.
  const acted = [...withoutLast(now.acted, acting), acting];
  return accept({ ...now, side: inFight(acting).faction, acting, acted });
}
