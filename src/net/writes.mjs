/** What an action or a turn did to units, as what `applyChanges` writes. GM's client only. */
import { SYSTEM_ID } from "../config/constants.mjs";
import { fightsOf, unitOfCard, unitOfCombatant } from "../documents/units.mjs";
import { hasAllWounds } from "../rules/fallen.mjs";
import { giveTurns } from "../rules/turn-order.mjs";
import { POOL_PATHS } from "./pools.mjs";

/**
 * @param {import("./ledger.mjs").BeingChange[]} changes
 * @param {import("../documents/units.mjs").Unit[]} units  All those of the action.
 * @param {Combat} [moved]  A fight whose turn order is written anyway, with the turns that were given and lost in it.
 * @returns {{ changes: { document: Document, update: object }[], others: object[] }}  For `applyChanges`.
 */
export function writesFor(changes, units, moved) {
  const byId = new Map(units.map((unit) => [unit.id, unit]));
  const writes = { changes: turnsIn(changes, moved), others: [] };
  const fallen = changes.filter(({ id, pools: { wounds } }) =>
    hasAllWounds({ wounds, maxWounds: maxWoundsOf(byId.get(id)) }),
  );
  if (fallen.length) writes.changes.push(...endChoices(fallen.map(({ id }) => id)));
  for (const { id, pools, ended, given = [], raised } of changes) {
    const unit = byId.get(id);
    const { actor } = unit;
    const update = Object.fromEntries(
      Object.entries(pools).map(([pool, value]) => [`system.${POOL_PATHS[pool]}`, value]),
    );
    if (Object.keys(update).length) writes.changes.push({ document: actor, update });
    endConditions(actor, raised ? [...ended, CONFIG.specialStatusEffects.DEFEATED] : ended, writes);
    if (raised) unmark(unit, writes);
    if (given.length) {
      const data = given.map(effectOf);
      writes.others.push({ action: "create", documentName: "ActiveEffect", parent: actor, data });
    }
  }
  return writes;
}

/** Turns that units get and lose, in every running fight they are in. */
function turnsIn(changes, moved) {
  const given = changes.filter(({ turns }) => turns);
  const fights = new Set(given.flatMap(fightsOf));
  fights.delete(moved);
  return [...fights].map((fight) => ({ document: fight, update: { "system.turn": withTurns(fight, given) } }));
}

/**
 * The turn order of a fight with the turns that its units get and lose.
 * @param {Combat} fight
 * @param {import("./ledger.mjs").BeingChange[]} changes
 * @param {import("../rules/turn-order.mjs").TurnState} [turn]  Of this fight.
 */
export const withTurns = ({ system }, changes, turn = system.turn) =>
  giveTurns(
    turn,
    changes.filter(({ id }) => system.members.includes(id)),
  );

const maxWoundsOf = ({ actor }) => actor.system.health?.max;

/**
 * Cards of these units that are paid and wait for a choice are cancelled, because the units were knocked out (Q57). What ends
 * with a fight is more: `waitingIn` in documents/units.mjs.
 * @param {string[]} ids
 * @returns {{ document: ChatMessage, update: object }[]}
 */
const endChoices = (ids) =>
  game.messages
    .filter(
      ({ system, author }) => system?.state === "choosing" && author?.isGM && ids.includes(unitOfCard(system)?.id),
    )
    .map(cancelled);

/** @param {ChatMessage} document  A card that waits. */
export const cancelled = (document) => ({ document, update: { "system.state": "cancelled" } });

/** The GM's defeat mark goes from every combatant of a unit that a card brings back. */
function unmark(unit, writes) {
  for (const { combatants } of fightsOf(unit))
    for (const combatant of combatants)
      if (combatant.defeated && unitOfCombatant(combatant)?.id === unit.id)
        writes.changes.push({ document: combatant, update: { defeated: false } });
}

/**
 * An effect as Foundry makes it for a click in its menu (`ActiveEffect.fromStatusEffect`, which has to be waited for). It has
 * no duration that Foundry knows of, whose turns are not ours: `lasts` is counted by durations.mjs.
 */
function effectOf({ id, ...given }) {
  const { name, img } = CONFIG.statusEffects[id];
  return {
    ...{ name: game.i18n.localize(name), img, statuses: [id] },
    showIcon: CONST.ACTIVE_EFFECT_SHOW_ICON.ALWAYS,
    ...(Object.keys(given).length && { flags: { [SYSTEM_ID]: given } }),
  };
}

/**
 * An effect ends with the last condition it gives. One that comes with an item is part of that item and stays, as do
 * effects that are switched off.
 */
function endConditions(actor, ended, writes) {
  const ids = [];
  for (const effect of actor.effects) {
    if (!effect.active || !ended.some((id) => effect.statuses.has(id))) continue;
    const statuses = [...effect.statuses].filter((id) => !ended.includes(id));
    if (statuses.length) writes.changes.push({ document: effect, update: { statuses } });
    else ids.push(effect.id);
  }
  if (ids.length) writes.others.push({ action: "delete", documentName: "ActiveEffect", parent: actor, ids });
}
