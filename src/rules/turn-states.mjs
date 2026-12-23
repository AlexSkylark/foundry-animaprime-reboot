/**
 * What a fight keeps of its round to go back and forward over the turns (rules-spec §8, Q70). Pure.
 *
 * A state is all that play can change, `{ [what]: values }`, each `values` an object of its own. The one numbered n is that
 * after n turns were taken. They are stored as what differs from the one before, so that a round is no list of whole fights.
 *
 * @typedef {Record<string, object|null>} State  null: it is not there, or no longer.
 * @typedef {{ unit: string, changes: string }} StoredState  `unit` whose turn was the last one. JSON, for Foundry would take
 *   the paths in it for its own.
 */
const json = JSON.stringify;

/** @param {Record<string, StoredState>} stored  @returns {Record<string, State>} */
export function readStates(stored) {
  let state = {};
  return Object.fromEntries(
    Object.entries(stored).map(([number, { changes }]) => [number, (state = { ...state, ...JSON.parse(changes) })]),
  );
}

/**
 * @param {Record<string, State>} states
 * @param {(state: State) => string} unitOf
 * @returns {Record<string, StoredState>}
 */
export function packStates(states, unitOf) {
  let before = {};
  return Object.fromEntries(
    Object.entries(states).map(([number, state]) => {
      const names = Object.keys({ ...before, ...state });
      const changed = names.filter((name) => json(before[name] ?? null) !== json(state[name] ?? null));
      before = state;
      return [
        number,
        { unit: unitOf(state), changes: json(Object.fromEntries(changed.map((name) => [name, state[name] ?? null]))) },
      ];
    }),
  );
}
