/**
 * What the record of the round in progress tells of its turns: which of them the GM may go back to (rules-spec Q70). Pure.
 *
 * The record is a list of entries in the order in which things happened, kept by running number, so that a new one goes out
 * alone. Most entries are of a card. Those with a `mark` are of the fight itself: they tell how the turn order moved.
 *
 * @typedef {object} Mark
 * @property {"start"|"end"|"cancel"|"resume"} mark  `resume`: a turn that had ended goes on.
 * @property {string} turn  Whose turn.
 *
 * @typedef {object} TakenTurn
 * @property {string} id           Of the unit.
 * @property {number|null} start   The number of the entry the turn begins with. null when the record does not tell.
 * @property {string[]} [acted]    `acted` of the turn order at that moment, this turn included.
 */

/** The number of the next entry. @param {Record<string, unknown>} record */
export const nextNumber = (record) => Math.max(0, ...Object.keys(record).map(Number)) + 1;

/**
 * The turns of the round, one for each place in `acted`. Of what was before the record began, or cannot be followed in it,
 * only the unit is known.
 * @param {Record<string, Partial<Mark>>} timeline
 * @param {string[]} acted  Of the turn order as it is now.
 * @returns {TakenTurn[]}
 */
export function turnsTaken(timeline, acted) {
  let taken = [];
  for (const [number, { mark, turn: id }] of Object.entries(timeline)) {
    if (!mark || mark === "end") continue;
    if (mark === "start") {
      taken = [...taken, { id, start: Number(number), acted: [...taken.map((one) => one.id), id] }];
      continue;
    }
    const place = taken.findLastIndex((one) => one.id === id);
    // A turn from before the record: whoever stands there now came before it.
    if (place < 0) taken = [];
    else taken = [...taken.toSpliced(place, 1), ...(mark === "resume" ? [taken[place]] : [])];
  }
  const before = acted.length - taken.length;
  if (taken.some(({ id }, i) => id !== acted[before + i])) taken = [];
  const known = acted.length - taken.length;
  return acted.map((id, i) => {
    const one = taken[i - known];
    return one ? { ...one, acted: [...acted.slice(0, known), ...one.acted] } : { id, start: null };
  });
}

/**
 * Why the GM may not go back to a turn, or null when they may.
 * @param {{ turn: import("./turn-order.mjs").TurnState, timeline: Record<string, Partial<Mark>> }} fight
 * @param {import("./turn-order.mjs").TurnUnit[]} units  As they are now.
 * @param {unknown} place  In `turn.acted`.
 * @returns {null|"unknown"|"gone"|"hidden"|"joined"}
 */
export function rewindBlocker({ turn, timeline }, units, place) {
  const taken = Number.isInteger(place) && turnsTaken(timeline, turn.acted)[place];
  if (!taken) return "unknown";
  const unit = units.find(({ id }) => id === taken.id);
  if (!unit) return "gone";
  if (unit.hidden) return "hidden";
  // It was taken out and came back as a new one, which waits for the next round.
  if (turn.joined.includes(unit.id)) return "joined";
  return taken.start === null ? "unknown" : null;
}

/**
 * Whose turns are undone, in the order in which they began: the one at this place and all that began after it. That is not
 * always those behind it, for a turn that is taken up again moves to the end.
 * @returns {string[]}
 */
export function turnsUndone({ turn, timeline }, place) {
  const taken = turnsTaken(timeline, turn.acted);
  const { start } = taken[place];
  return taken
    .filter((one) => one.start !== null && one.start >= start)
    .sort((a, b) => a.start - b.start)
    .map(({ id }) => id);
}

/**
 * The turn order at the beginning of a turn. Who joined since stays.
 * @param {import("./turn-order.mjs").TurnState} turn  Without what was given and taken since.
 * @param {import("./turn-order.mjs").TurnUnit[]} units
 * @param {TakenTurn} taken
 * @returns {import("./turn-order.mjs").TurnState}
 */
export function backTo(turn, units, { id, acted }) {
  // One that has changed sides since goes on with its new one (Q20).
  const { faction } = units.find((unit) => unit.id === id);
  return { ...turn, side: faction, acting: id, acted };
}
