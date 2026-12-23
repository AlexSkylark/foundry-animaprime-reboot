/**
 * The queries that move a fight: begin, take, end or cancel a turn, go back to one, close the round, end (rules-spec §8). GM's client only.
 * Each is one step of rules/turn-order.mjs with all that follows from it, written in one go. So it happens once, however
 * many GMs are connected.
 *
 * All but `takeTurn` name the step they were asked at (`step` of the fight): who looks at an older state is refused, and
 * ends nobody else's turn. `takeTurn` needs no such thing, for a unit that may not go is refused anyway. `retractBoost` moves
 * nothing: it is here because it belongs to the turn in which the boost was armed.
 *
 * @typedef {{ notices: import("./action-checks.mjs").Notice[] }} FightAnswer
 */
import { SYSTEM_ID } from "../config/constants.mjs";
import {
  distinctUnits,
  everybodyIn,
  fightsOf,
  goalsInFight,
  hasFiringCards,
  leavingWith,
  nameOf,
  turnUnits,
  unitById,
  unitOfCard,
  unitOfCombatant,
  waitingIn,
} from "../documents/units.mjs";
import { resolveTurnStart, turnStartDice } from "../rules/conditions.mjs";
import { afterRound, afterTurn } from "../rules/durations.mjs";
import { POOLS_AT_END, poolsAtStart } from "../rules/fight.mjs";
import { loomingAfterRound } from "../rules/goals.mjs";
import { updateRoster } from "../rules/roster.mjs";
import { backTo, rewindBlocker, turnsTaken } from "../rules/turn-record.mjs";
import { cancelTurn, endTurn, join, nextRound, settle, start, takeTurn } from "../rules/turn-order.mjs";
import { describeBeing } from "./beings.mjs";
import { boostsAfter, endBoosts, endCard, findArmed, giveAllBack, giveBack } from "./boosts.mjs";
import { applyChanges, findDocument, requireOwner } from "./documents.mjs";
import { countDown } from "./durations.mjs";
import { turnsAfter, withTurns } from "./given-turns.mjs";
import { isTrusted } from "./gm-only.mjs";
import { QueryRefusal } from "./queries.mjs";
import { followStart, forgetRound, recordStep } from "./turn-log.mjs";
import { takeBack, takeBackTo } from "./turn-undo.mjs";
import { createCards, loadAftermath, rollDice, speakerOf, tellGM } from "./use-action.mjs";
import { cancelled, writesFor } from "./writes.mjs";

const TURN = "ANIMAPRIME.Turn.";
/** What stands for a turn while nobody has one, for the use limits of cards that fire then. */
const NOBODY = "none";
const DONE = Object.freeze({ notices: [] });
const refuse = (key) => {
  throw new QueryRefusal(TURN + key);
};

/* -------------------------------------------- */
/*  Reading the request                         */
/* -------------------------------------------- */

/** Every being in the fight, goals and hidden ones included. */
const beingsIn = (fight) => distinctUnits(fight.combatants.map(unitOfCombatant));

const isRepeat = (fight, { requestId }) => fight.system.step === requestId;

/** The fight to move, if it is still as the asker saw it. Null for a repeat of the request that made it so. */
function findFight(data, context) {
  const fight = findDocument(data?.combat, "Combat");
  if (isRepeat(fight, context)) return null;
  if (fight.system.step !== data.step) refuse("MovedOn");
  return fight;
}

function requireBegun({ system }) {
  if (!system.hasBegun) refuse("NotBegun");
}

function requireGM({ user }) {
  if (!user.isGM) refuse("OnlyGM");
}

/** The card of a boost, if a GM's client made it. */
function boostCard(id) {
  const message = game.messages.get(id);
  return message?.author?.isGM && message.system.actionType === "boost" ? message : null;
}

/** During a turn its unit's owner decides about it, between turns only a GM. */
function requireActing(fight, context) {
  const acting = fight.actingUnit;
  if (acting) requireOwner(context.user, acting.actor);
  else requireGM(context);
}

/* -------------------------------------------- */
/*  What a step brings                          */
/* -------------------------------------------- */

/** The writes of one step, collected. */
class Writes {
  changes = [];
  others = [];
  /** What cards that fired did to units: `move` gives and takes their turns. */
  fired = [];

  add({ changes = [], others = [] }) {
    this.changes.push(...changes);
    this.others.push(...others);
  }

  /** Brings the fight to a new state, Foundry's own numbers included. With another round, nobody goes back to this one. */
  move(fight, { round = fight.system.round, turn: next, roster }, requestId) {
    const turn = withTurns(fight, this.fired, next);
    const update = { "system.round": round, "system.turn": turn, "system.step": requestId };
    if (roster) Object.assign(update, rosterUpdate(roster));
    if (round !== fight.system.round) Object.assign(update, forgetRound(fight));
    this.add({ changes: [{ document: fight, update: { ...update, ...fight.mirrorOf({ round, turn }) } }] });
  }

  /**
   * Puts a step on record.
   * @param {boolean} [isPlain]  It did nothing that would have to be undone; else that is all that is collected so far.
   */
  record(fight, mark, turn, requestId, isPlain = false) {
    this.add({ changes: recordStep(fight, { mark, turn, card: requestId }, isPlain ? undefined : this) });
  }
}

/**
 * How many turns an unlinked token has may be a player's doing. Then it has those of its actor (`turnUnits`), so nothing is
 * held up, and the GM is asked: once for each value.
 */
const askAboutTurns = (fight) => {
  for (const { actor } of everybodyIn(fight)) isTrusted(actor, { field: "turns" });
};

/** The new values of those pools a being has, for `writesFor`. */
function setPools({ id, pools }, values) {
  const own = Object.entries(values).filter(([pool]) => pool in pools);
  return { id, pools: Object.fromEntries(own), ended: [] };
}

/** The pools of units that begin to fight. */
function poolsFor(units) {
  const changes = units.map((unit) => {
    const { type, system } = unit.actor;
    const { actionDiceMax, chargeDiceMax } = system;
    return setPools(describeBeing(unit), poolsAtStart({ type, actionDiceMax, chargeDiceMax }));
  });
  return writesFor(changes, units);
}

/**
 * What the conditions of a unit do as its turn starts, and the card that tells of it.
 * @param {typeof rollDice} roll
 * @returns {{ changes: import("./ledger.mjs").BeingChange[], cards: object[] }}
 */
function startOfTurn(unit, { user, requestId }, roll) {
  const { id, unit: uuid, actor, pools, conditions, isHidden } = describeBeing(unit);
  const outcomes = resolveTurnStart(conditions, roll(turnStartDice(conditions)));
  if (!outcomes.length) return { changes: [], cards: [] };

  const threatDice = outcomes.reduce((sum, { threatGain }) => sum + threatGain, pools.threatDice);
  const ended = outcomes.filter((one) => one.ended).map((one) => one.id);
  const card = {
    _id: requestId,
    type: "condition",
    author: game.user.id,
    speaker: speakerOf(unit),
    // Nobody asked for this card, so it does not tell the players that somebody they do not see takes a turn.
    whisper: isHidden ? game.users.filter(({ isGM }) => isGM).map((gm) => gm.id) : [],
    sound: outcomes.some(({ face }) => face !== null) ? CONFIG.sounds.dice : null,
    system: { state: "committed", user: user.id, unit: uuid, ...(actor && { actor }), conditions: outcomes },
  };
  return { changes: [{ id, pools: { threatDice }, ended }], cards: [card] };
}

/** Needed before a step reads anything, for it waits. Null when nobody in a fight has a card that fires. */
const aftermathIfNeeded = async () => (hasFiringCards() ? loadAftermath() : null);

/**
 * Collects what a step did to units, with the cards it sets off.
 * @param {Awaited<ReturnType<typeof aftermathIfNeeded>>} aftermath
 * @param {import("./aftermath.mjs").Now} now
 * @param {"turnStart"|"roundEnd"} event
 * @param {{ unit?: object, units?: object[], changes?: import("./ledger.mjs").BeingChange[], cards?: object[],
 *   given?: import("./turn-gate.mjs").ArmedBoost[] }} step  Whose turn starts, or those whose boosts are given back, and what
 *   that did already.
 * @param {{ user: User, roll?: typeof rollDice }} context  `roll` for the cards that fire.
 * @returns {() => void}  Tells this GM what there is to tell.
 */
function follow(writes, aftermath, now, event, step, { user, roll }) {
  const { unit = null, units = unit ? [unit] : [], changes = [], cards = [], given = [] } = step;
  const none = { changes, units, cards: [], forGM: [] };
  const after = aftermath?.afterStep(now, event, unit, changes, { user: user.id, roll }, units) ?? none;
  writes.add(writesFor(after.changes, after.units));
  writes.add({ changes: turnsAfter(after.changes, now.fight) });
  writes.fired.push(...after.changes);
  // The cards that fire come after that of the conditions.
  const all = [...cards, ...after.cards];
  if (all.length) writes.others.push(createCards(all));
  const { uses = now.uses } = after;
  if (uses !== now.fight.system.uses)
    writes.add({ changes: [{ document: now.fight, update: { "system.uses": uses } }] });
  writes.add({ changes: boostsAfter({ changes: after.changes, given }) });
  return () => tellGM(after.forGM);
}

/**
 * The countdown of looming goals.
 * @returns {{ changes: object[], tell: () => void }}  `tell` is for this GM alone: a goal may be one the players do not know.
 */
function endOfRound(fight) {
  const changes = [];
  const texts = [];
  for (const goal of goalsInFight(fight)) {
    const { loomingTurns: before, completed } = goal.actor._source.system;
    const { loomingTurns, expired } = loomingAfterRound({ loomingTurns: before, completed });
    if (loomingTurns === before) continue;
    changes.push({ document: goal.actor, update: { "system.loomingTurns": loomingTurns } });
    texts.push([expired ? "Expired" : "Looming", { name: nameOf(goal), count: loomingTurns }]);
  }
  const say = ([key, data]) => ui.notifications.warn(game.i18n.localize(TURN + key, data), { console: false });
  return { changes, tell: () => texts.forEach(say) };
}

/** What is armed goes back as a turn ends, and the cards that fire with the round go on from there, if there are any. */
function endWithBoosts(writes, aftermath, fight, context) {
  const { given, units, charges, uses, changes } = giveAllBack(fight);
  writes.add({ changes });
  const { round, turn } = fight.system;
  const now = { fight, round, turn: NOBODY, acting: null, joined: turn.joined, uses };
  return follow(writes, aftermath, now, "roundEnd", { units, changes: charges, given }, context);
}

/**
 * The conditions that end with the turn in progress, also when its unit was hidden or taken out of the fight in it, and with
 * turns that units have lost.
 * @param {string[]} [lost]  Their ids, one for each turn.
 */
function endTheirTurns(writes, fight, lost = []) {
  const ended = lost.map((unit, i) => ({ unit, mark: `${fight.id} ${fight.system.round} lost ${i}` }));
  const now = fight.turnOf();
  if (now) ended.unshift(now);
  for (const id of new Set(ended.map(({ unit }) => unit))) {
    const marks = ended.filter(({ unit }) => unit === id).map(({ mark }) => mark);
    const count = (lasts) => marks.reduce((left, mark) => left && afterTurn(left, mark), lasts);
    const unit = unitById(id);
    if (unit) writes.add(countDown(unit, count, writes));
  }
}

/** Those that end with the round, after the cards that it sets off. */
function endTheirRound(writes, fight) {
  for (const unit of everybodyIn(fight)) writes.add(countDown(unit, afterRound, writes));
}

/**
 * Foundry does not tell effects of these by itself, because its own turn stands still while a side is choosing. The step is
 * done by then, so nobody waits for it, and it may fail. Not while Foundry's numbers are wrong: an effect would end by them.
 */
async function tellEffects(fight, event) {
  if (!fight.isInStep) return;
  try {
    await foundry.documents.ActiveEffect.implementation.registry.refresh(event, { combat: fight });
  } catch (error) {
    console.warn(`${SYSTEM_ID} | Effects that end with "${event}" may still be there.`, error);
  }
}

/**
 * Who takes part in a fight that runs or is about to, after a change of its combatants.
 * @param {Combat} fight
 * @param {string[]} [touched]  By a GM, see `updateRoster`.
 */
export function rosterOf(fight, touched) {
  const present = fight.combatants.map(unitOfCombatant).filter((unit) => unit && unit.role !== "goal");
  const describe = (unit) => ({
    id: unit.id,
    token: unit.token?.uuid ?? null,
    copyOf: unit.actor.isToken ? unit.token.baseActor.uuid : null,
    copy: unit.token && `${unit.token.uuid}.${unit.actor.uuid}`,
    isElsewhere: fightsOf(unit).some((one) => one !== fight),
  });
  return updateRoster(fight.system, present.map(describe), touched);
}

const rosterUpdate = ({ members, tokens, entered }) => ({
  "system.members": members,
  "system.tokens": tokens,
  "system.entered": entered,
});

/** Whether the record must follow a change of the units, or Foundry's numbers the record. See `settleFight`. */
export function needsSettling(fight) {
  const { hasBegun, turn } = fight.system;
  if (!fight.isInStep || settle(turn, turnUnits(fight)).turn !== turn) return true;
  return hasBegun && rosterOf(fight).isChanged;
}

/** Writes the state after a turn or round has ended. */
async function finishTurn(fight, { turn, effects, rejected }, context, aftermath) {
  if (rejected) refuse(rejected);
  const hadTurn = fight.actingUnit !== null;
  const writes = new Writes();
  const isRoundOver = effects.some(({ type }) => type === "roundEnded");
  const { round } = fight.system;
  // The turn is over before the round is.
  const notices = [endWithBoosts(writes, isRoundOver ? aftermath : null, fight, context)];
  if (isRoundOver) {
    const goals = endOfRound(fight);
    writes.add(goals);
    notices.push(goals.tell);
    endTheirRound(writes, fight);
  }
  endTheirTurns(
    writes,
    fight,
    effects.filter(({ type }) => type === "turnLost").map(({ id }) => id),
  );
  writes.move(fight, { round: round + (isRoundOver ? 1 : 0), turn }, context.requestId);
  if (!isRoundOver) writes.record(fight, "end", fight.system.turn.acting, context.requestId);
  await applyChanges(writes.changes, writes.others);
  askAboutTurns(fight);
  for (const tell of notices) tell();
  if (hadTurn) tellEffects(fight, "turnEnd");
  return DONE;
}

/* -------------------------------------------- */
/*  The queries                                 */
/* -------------------------------------------- */

/** @typedef {{ combat: string, step: string }} AtStep  The uuid of the fight, and its `step` as the asker sees it. */

export const fightQueries = {
  /** @param {AtStep} data */
  async startFight(data, context) {
    requireGM(context);
    const fight = findFight(data, context);
    if (!fight) return DONE;
    if (fight.system.hasBegun) refuse("HasBegun");

    const writes = new Writes();
    writes.add(poolsFor(beingsIn(fight)));
    const units = turnUnits(fight);
    const present = units.map(({ id }) => id);
    const roster = rosterOf(fight, present);
    writes.move(fight, { round: 1, turn: start(units).turn, roster }, context.requestId);
    await applyChanges(writes.changes, writes.others);
    askAboutTurns(fight);
    tellEffects(fight, "combatStart");
    return DONE;
  },

  /** @param {{ combatant: string }} data  Any combatant of the unit. */
  async takeTurn(data, context) {
    const aftermath = await aftermathIfNeeded();
    const combatant = findDocument(data?.combatant, "Combatant");
    const unit = unitOfCombatant(combatant);
    if (!unit) throw new QueryRefusal("ANIMAPRIME.Query.NotFound");
    requireOwner(context.user, unit.actor);
    const fight = combatant.parent;
    requireBegun(fight);
    // Also what a repeat finds, unless the turn is over: then the unit has acted and is refused.
    if (isRepeat(fight, context) || fight.actingUnit?.id === unit.id) return DONE;

    const { turn, effects, rejected } = takeTurn(fight.system.turn, turnUnits(fight), unit.id);
    if (rejected) refuse(`Blocked.${rejected}`);
    const writes = new Writes();
    const followed = followStart(fight, unit.id, context.requestId, rollDice);
    let tell = null;
    if (effects.length) {
      const { round, uses } = fight.system;
      // Not the turn itself: its start is not taken back when it is cancelled, and does not come again (Q22).
      const acting = fight.turnOf({ round, turn });
      const now = { fight, round, turn: `start ${acting.key}`, acting, joined: turn.joined, uses };
      const step = { unit, ...startOfTurn(unit, context, followed.dice("conditions")) };
      tell = follow(writes, aftermath, now, "turnStart", step, { ...context, roll: followed.dice("fired") });
    }
    writes.move(fight, { turn }, context.requestId);
    writes.add({ changes: followed.log(writes.changes, writes.others) });
    await applyChanges(writes.changes, writes.others);
    askAboutTurns(fight);
    tell?.();
    tellEffects(fight, "turnStart");
    return DONE;
  },

  /** @param {AtStep} data */
  async endTurn(data, context) {
    const aftermath = await aftermathIfNeeded();
    const fight = findFight(data, context);
    if (!fight) return DONE;
    requireBegun(fight);
    requireActing(fight, context);
    return finishTurn(fight, endTurn(fight.system.turn, turnUnits(fight)), context, aftermath);
  },

  /** @param {AtStep} data */
  async cancelTurn(data, context) {
    const fight = findFight(data, context);
    if (!fight) return DONE;
    requireBegun(fight);
    requireActing(fight, context);
    const acting = fight.actingUnit;
    // A turn that is only taken up again goes on from where it ended.
    const back = acting ? takeBack(fight) : { turn: fight.system.turn, isKept: false };
    const { turn, rejected } = cancelTurn(back.turn, turnUnits(fight));
    if (rejected) refuse(rejected);
    const writes = new Writes();
    writes.add(back);
    writes.move(fight, { turn }, context.requestId);
    writes.record(fight, acting ? "cancel" : "resume", acting?.id ?? turn.acting, context.requestId, !back.isKept);
    await applyChanges(writes.changes, writes.others);
    return DONE;
  },

  /**
   * Back to a turn of this round, whose unit is acting again, just after its start (Q70). All that happened since is undone,
   * but for what was changed by hand.
   * @param {AtStep & { place: number }} data  `place` is that of the turn in `turn.acted`, as the asker sees it.
   */
  async rewindTurn(data, context) {
    requireGM(context);
    const fight = findFight(data, context);
    if (!fight) return DONE;
    requireBegun(fight);
    const units = turnUnits(fight);
    const blocker = rewindBlocker(fight.system, units, data.place);
    if (blocker) refuse(`Rewind.${blocker}`);
    const taken = turnsTaken(fight.system.timeline, fight.system.turn.acted)[data.place];
    const { turn, ...back } = takeBackTo(fight, taken.start);
    const writes = new Writes();
    writes.add(back);
    writes.move(fight, { turn: backTo(turn, units, taken) }, context.requestId);
    await applyChanges(writes.changes, writes.others);
    return DONE;
  },

  /**
   * Takes an armed boost back, for its owner or a GM, whoever has the turn. A repeat finds its card cancelled.
   * @param {{ boost: string }} data  Its `id`, which is that of its card in the chat.
   */
  async retractBoost(data, context) {
    const key = "ANIMAPRIME.Boost.NotArmed";
    const armed = findArmed(data?.boost);
    const card = armed ? null : boostCard(data?.boost);
    if (!armed && !card) throw new QueryRefusal(key);
    const unit = armed ? unitById(armed.unit) : unitOfCard(card.system);
    if (unit) requireOwner(context.user, unit.actor);
    else requireGM(context);
    if (armed) {
      await applyChanges(giveBack(armed));
      return DONE;
    }
    if (card.system.state === "cancelled") return DONE;
    if (card.system.state !== "pending") throw new QueryRefusal(key);
    // Its fight was deleted, and not by `endFight`. The card must not go on saying that it is armed.
    await applyChanges(endCard(card.id, "cancelled"));
    return { notices: [{ key }] };
  },

  /** Closes the round, whoever has or has not acted. @param {AtStep} data */
  async nextRound(data, context) {
    requireGM(context);
    const aftermath = await aftermathIfNeeded();
    const fight = findFight(data, context);
    if (!fight) return DONE;
    requireBegun(fight);
    return finishTurn(fight, nextRound(fight.system.turn, turnUnits(fight)), context, aftermath);
  },

  /**
   * A repeat after the GM's client was reloaded finds no fight and is refused, which is true enough.
   * @param {AtStep} data
   */
  async endFight(data, context) {
    requireGM(context);
    const fight = findFight(data, context);
    if (!fight) return DONE;
    const writes = new Writes();
    // A fight that never began has changed nothing, so nothing is to be put back.
    if (fight.system.hasBegun) {
      const beings = leavingWith(fight);
      writes.add(
        writesFor(
          beings.map((unit) => setPools(describeBeing(unit), POOLS_AT_END)),
          beings,
        ),
      );
      writes.add({ changes: [...endBoosts(fight), ...waitingIn(fight).map(cancelled)] });
      for (const { actor } of beings) {
        const ids = actor.effects.filter(isTemporary).map(({ id }) => id);
        if (ids.length) writes.others.push({ action: "delete", documentName: "ActiveEffect", parent: actor, ids });
      }
    }
    // Last, so that Foundry finds the effects gone when it looks for those that expire with the fight.
    writes.others.push({ action: "delete", documentName: "Combat", parent: null, ids: [fight.id] });
    await applyChanges(writes.changes, writes.others);
    return DONE;
  },

  /**
   * The units have changed: what follows for the turn in progress (`settle` in rules/turn-order.mjs), for who is in the
   * fight, with the pools of who comes for the first time, and for Foundry's own numbers. Asked by src/net/turn-watch.mjs.
   * @param {{ combat: string, touched?: string[] }} data  `touched` as in rules/roster.mjs.
   */
  async settleFight(data, context) {
    requireGM(context);
    const fight = findDocument(data?.combat, "Combat");
    const { hasBegun, round, turn: before } = fight.system;
    const touched = data.touched ?? [];
    if (!needsSettling(fight) && !(hasBegun && touched.length)) return DONE;

    const settled = settle(before, turnUnits(fight)).turn;
    const roster = hasBegun ? rosterOf(fight, touched) : { ...fight.system, newcomers: [], fresh: [] };
    const turn = join(settled, roster.newcomers);
    const update = { ...fight.mirrorOf({ round, turn }), ...rosterUpdate(roster), "system.turn": turn };
    // Who looks at the fight as it was may still end this turn, unless it is another one.
    if (settled !== before) update["system.step"] = context.requestId;
    const writes = new Writes();
    writes.add({ changes: [{ document: fight, update }] });
    if (turn.acting !== before.acting) {
      endWithBoosts(writes, null, fight, context);
      endTheirTurns(writes, fight);
      writes.record(fight, "end", before.acting, context.requestId);
    }
    // After that: who comes in stays in when the turn is undone.
    writes.add(poolsFor(beingsIn(fight).filter(({ id }) => roster.fresh.includes(id))));
    await applyChanges(writes.changes, writes.others);
    return DONE;
  },
};

/**
 * Conditions last as long as the fight, like everything with a duration. In Version 14 a condition without a duration is
 * not temporary for Foundry.
 */
const isTemporary = (effect) => effect.active && (effect.isTemporary || effect.statuses.size > 0);
