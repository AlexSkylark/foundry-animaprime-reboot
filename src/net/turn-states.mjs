/**
 * Back and forward over the turns of the round, as in any editor (rules-spec §8, Q70): what the units of a fight are like is
 * kept as each turn is taken, and put back whole. A cancelled turn is one step back as well. GM's client only.
 *
 * It asks nobody who changed what: what was changed by hand since goes back with the rest. What is gone from the world is
 * passed over, and so is a unit that was not there yet.
 *
 * @typedef {import("../rules/turn-states.mjs").State} State  By uuid, each with the values of its fields by path. The dice go by
 *   "dice" and their key.
 */
import { everybodyIn, goalsInFight, waitingIn } from "../documents/units.mjs";
import { asUsed, packDice, readDice, useOf } from "../rules/known-dice.mjs";
import { packStates, readStates } from "../rules/turn-states.mjs";
import { POOL_PATHS } from "./pools.mjs";

const TURN = "system.turn";
/** Of the fight only what play changes. Who takes part, and since when, stays. */
const FIGHT_PATHS = [TURN, "system.uses", "system.actions", "system.boosts", "system.once"];
const ACTOR_PATHS = Object.values(POOL_PATHS).map((path) => `system.${path}`);

const DICE = "dice ";
/** Between the uuid of an actor and the id of its effect. */
const EFFECT = ".ActiveEffect.";
const isUuid = (name) => !name.startsWith(DICE);

const isSame = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** Not what stands for it now: the copy an unlinked token had is gone once the token is linked. */
function find(uuid) {
  try {
    const found = foundry.utils.fromUuidSync(uuid);
    return found?.uuid === uuid ? found : null;
  } catch {
    return null;
  }
}

/** @returns {Record<string, unknown>} */
function valuesOf(document) {
  const { documentName, _source: source } = document;
  const read = (paths) =>
    Object.fromEntries(
      paths.map((path) => [path, foundry.utils.getProperty(source, path)]).filter(([, value]) => value !== undefined),
    );
  if (documentName === "Combat") return read(FIGHT_PATHS);
  if (documentName === "Combatant") return read(["defeated"]);
  if (documentName === "ChatMessage") return read(Object.keys(source.system).map((field) => `system.${field}`));
  if (documentName === "Actor") return read(ACTOR_PATHS);
  // An effect, without what Foundry notes about it and writes anew.
  const effect = document.toObject();
  delete effect._stats;
  return effect;
}

/**
 * How things are now. What an earlier state knows of is looked at too: a unit that was taken out since, or a card that
 * waited then.
 * @param {Combat} fight
 * @param {Record<string, State>} states
 * @returns {State}
 */
function stateOf(fight, states) {
  const known = new Set([
    ...Object.values(states).flatMap(Object.keys),
    ...fight.system.cards.map((id) => `ChatMessage.${id}`),
  ]);
  const documents = [
    ...[fight, ...fight.combatants, ...waitingIn(fight)],
    ...[...everybodyIn(fight), ...goalsInFight(fight)].map(({ actor }) => actor),
    ...[...known].filter((name) => isUuid(name) && !name.includes(EFFECT)).map(find),
  ].filter(Boolean);
  const effects = documents.flatMap((one) => (one.documentName === "Actor" ? [...one.effects] : []));
  const dice = Object.entries(readDice(fight.system.dice)).map(([key, one]) => [DICE + key, useOf(one)]);
  return Object.fromEntries([...[...documents, ...effects].map((one) => [one.uuid, valuesOf(one)]), ...dice]);
}

/** What to write so that these states are kept, and no others. */
function keep(fight, states) {
  const { system, uuid } = fight;
  const packed = packStates(states, (state) => state[uuid][TURN].acted.at(-1) ?? "");
  const changed = Object.entries(packed).filter(([number, one]) => !isSame(one, system.states[number]));
  const gone = Object.keys(system.states).filter((number) => !(number in packed));
  const { ForcedDeletion } = foundry.data.operators;
  return Object.fromEntries([
    ...changed.map(([number, one]) => [`system.states.${number}`, one]),
    ...gone.map((number) => [`system.states.${number}`, new ForcedDeletion()]),
  ]);
}

/** The states up to a number. */
const upTo = (states, last) => Object.fromEntries(Object.entries(states).filter(([number]) => Number(number) <= last));

/**
 * What to write in a fight as a turn is taken, so that one can go back to before it. Something new is played, so there is
 * nothing left to go forward to.
 */
export function rememberTurn(fight) {
  const { length } = fight.system.turn.acted;
  const states = readStates(fight.system.states);
  // The later ones know cards too that are still there.
  return { ...keep(fight, { ...upTo(states, length - 1), [length]: stateOf(fight, states) }), "system.cards": [] };
}

/** What to write in a fight when something new is played. */
export function forgetForward(fight) {
  const { states, turn } = fight.system;
  const { ForcedDeletion } = foundry.data.operators;
  const ahead = Object.keys(states).filter((number) => Number(number) > turn.acted.length);
  return Object.fromEntries(ahead.map((number) => [`system.states.${number}`, new ForcedDeletion()]));
}

/** What to write in a fight whose round is over. */
export function forgetRound({ system }) {
  const { ForcedReplacement } = foundry.data.operators;
  const filled = ["states", "dice"].filter((field) => Object.keys(system[field]).length);
  return {
    ...Object.fromEntries(filled.map((field) => [`system.${field}`, new ForcedReplacement({})])),
    ...Object.fromEntries(
      ["actions", "cards"].filter((list) => system[list].length).map((list) => [`system.${list}`, []]),
    ),
  };
}

/** What differs, for an update: Foundry would put an object together with what is there, and leave alone what is missing. */
function changesTo(values, now) {
  const { ForcedDeletion, ForcedReplacement } = foundry.data.operators;
  const whole = (value) =>
    value === undefined
      ? new ForcedDeletion()
      : value !== null && typeof value === "object" && !Array.isArray(value)
        ? new ForcedReplacement(value)
        : value;
  const paths = Object.keys({ ...now, ...values }).filter((path) => !isSame(values[path], now[path]));
  return Object.fromEntries(paths.map((path) => [path, whole(values[path])]));
}

/**
 * One turn back or forward.
 * @param {Combat} fight  That has a state there: see `canGoBack` and `canGoForward` of it.
 * @param {1|-1} by
 * @param {boolean} keepsDice  Those of the cards that are undone come again. Else all that are known are forgotten.
 * @returns {{ turn: import("../rules/turn-order.mjs").TurnState, changes: { document: Document, update: object }[],
 *   others: object[] }}  `turn` is not in `changes`, for whoever asks writes the turn order.
 */
export function stepTo(fight, by, keepsDice) {
  const states = readStates(fight.system.states);
  const { acted, joined } = fight.system.turn;
  const now = stateOf(fight, states);
  states[acted.length] = now;
  const { [fight.uuid]: play, ...state } = states[acted.length + by];

  const dice = keepsDice ? packDice(asUsed(readDice(fight.system.dice), (key) => state[DICE + key])) : {};
  const { [TURN]: turn, ...lists } = play;
  const own = {
    ...lists,
    ...keep(fight, states),
    "system.cards": [],
    "system.dice": new foundry.data.operators.ForcedReplacement(dice),
  };
  const changes = [{ document: fight, update: own }];
  const others = [];
  for (const uuid of Object.keys({ ...now, ...state }).filter((name) => isUuid(name) && name !== fight.uuid)) {
    const [document, values] = [now[uuid] && find(uuid), state[uuid]];
    const [actor, isEffect] = uuid.split(EFFECT);
    if (document && values) {
      if (!isSame(values, now[uuid])) changes.push({ document, update: changesTo(values, now[uuid]) });
    } else if (document?.documentName === "ChatMessage")
      changes.push({ document, update: { "system.state": "cancelled" } });
    else if (isEffect && document && actor in state)
      others.push({ ...effectsOf(document.parent, "delete"), ids: [document.id] });
    else if (isEffect && values && find(actor))
      others.push({ ...effectsOf(find(actor), "create"), data: [values], keepId: true });
  }
  return { turn: { ...turn, joined }, changes, others };
}
const effectsOf = (parent, action) => ({ action, documentName: "ActiveEffect", parent });
