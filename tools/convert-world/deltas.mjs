/**
 * What an unlinked token has of its own, the "delta", when it has nothing yet. A world may hold such tokens without one,
 * and Foundry 14 leaves them so when it updates the world. Then its server loses the first change of the token's actor:
 * it keeps the scene in memory, and there the second change starts from nothing again (14.371; docs/adr/0010).
 */

const lacksDelta = ({ actorId, actorLink, delta }) => Boolean(actorId) && !actorLink && !delta;

/** As Foundry makes one: under the id of the token. */
export const emptyDelta = ({ _id }) => ({ _id, system: {}, items: [], effects: [], flags: {} });

/** Gives one to a token that is stored whole inside another document. */
export function giveDelta(token, notes) {
  if (!lacksDelta(token)) return;
  token.delta = emptyDelta(token);
  notes.count("deltas");
}

/**
 * The same in a database, where a token holds the id of its delta, and that is a record of its own.
 * @param {Map<string, object>} records  Changed.
 * @param {import("./notes.mjs").Notes} notes
 */
export function giveDeltas(records, notes) {
  for (const [key, token] of [...records]) {
    if (!key.startsWith("!scenes.tokens!")) continue;
    const place = `!scenes.tokens.delta!${key.split("!")[2]}`;
    // An id without its record is as good as none.
    const delta = token.delta && records.has(`${place}.${token.delta}`);
    if (!lacksDelta({ ...token, delta })) continue;
    records.set(key, { ...token, delta: token._id });
    records.set(`${place}.${token._id}`, emptyDelta(token));
    notes.count("deltas");
  }
}
