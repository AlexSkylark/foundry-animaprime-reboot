/**
 * Who takes part in a running fight (rules-spec §8, rule 5). Players can add and take out combatants of their own units and
 * change whom a token stands for, so what is on the map is not enough: that would be a way to a second turn.
 *
 * @typedef {object} Roster
 * @property {string[]} members  Units that take part, also those without a combatant at the moment.
 * @property {{ token: string, unit: string }[]} tokens  For whom each token has stood in this fight, by uuid. Never
 *   forgotten, or a token could become somebody else while its combatant is out.
 * @property {string[]} entered  Units that have ever taken part. Coming back gives nobody new dice.
 *
 * @typedef {object} Present   A unit with a combatant, once for each of them. No goals.
 * @property {string} id   That of a copy ends with a dot and the id of `copyOf`, as uuids do.
 * @property {string|null} token
 * @property {string|null} copyOf   For a copy, the actor it was made from: a unit too, that of the linked tokens.
 * @property {string|null} copy     The other way round: the unit that its token would be, unlinked. Of no use for a copy.
 * @property {boolean} isElsewhere  It takes part in another running fight.
 */

const hasUnitOf = (actor, members) => [...members].some((id) => id === actor || id.endsWith(`.${actor}`));

/**
 * Lets in who has come, whoever added them. Not by a player's doing alone: a token that stood for another unit, a second
 * unit of one actor, linked or a copy, and a unit of another fight, whose player would lock it out of its turn there.
 * @param {Roster} roster
 * @param {Present[]} present
 * @param {string[]} [touched]  Units of which a GM has added or taken out a combatant, or that a GM has made a token stand
 *   for. They take part when they are present, and only then.
 * @returns {Roster & { newcomers: string[], fresh: string[], isChanged: boolean }}  `newcomers` are for `join` in
 *   turn-order.mjs. `fresh` are those of them whose pools are set as at the start of a fight (Q54): who was in this one
 *   before, linked or as a copy, or is in another one, keeps what it has.
 */
export function updateRoster(roster, present, touched = []) {
  const members = new Set(roster.members);
  const units = new Map(roster.tokens.map(({ token, unit }) => [token, unit]));
  const newcomers = [];
  const fresh = [];

  // Also out by a GM's doing is whom a token stood for until then, or its player could switch between two that take part.
  const replaced = present.filter(({ id }) => touched.includes(id)).map(({ token }) => units.get(token));
  for (const id of [...touched, ...replaced]) if (!present.some((one) => one.id === id)) members.delete(id);
  for (const { id, token, copyOf, copy, isElsewhere } of present) {
    const isByGM = touched.includes(id);
    if (!members.has(id)) {
      const isOther = (units.get(token) ?? id) !== id;
      if (!isByGM && (isOther || isElsewhere || hasUnitOf(copyOf ?? id, members))) continue;
      members.add(id);
      newcomers.push(id);
      if (!isElsewhere && ![id, copyOf, copy].some((one) => roster.entered.includes(one))) fresh.push(id);
    }
    if (token && (isByGM || !units.has(token))) units.set(token, id);
  }

  const isChanged = touched.length > 0 || newcomers.length > 0 || units.size > roster.tokens.length;
  const tokens = Array.from(units, ([token, unit]) => ({ token, unit }));
  const entered = [...new Set([...roster.entered, ...newcomers])];
  return { members: [...members], tokens, entered, newcomers, fresh, isChanged };
}
