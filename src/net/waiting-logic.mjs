/**
 * What opening a card does, rolling one that waits, for the first time or again, and committing it (rules-spec §4, steps 2
 * to 6). Pure, like action-logic.mjs, which says how a result is applied.
 *
 * @typedef {import("./action-checks.mjs").Being} Being
 * @typedef {import("./action-checks.mjs").Notice} Notice
 * @typedef {import("./action-logic.mjs").Result} Result
 * @typedef {import("./action-logic.mjs").Roll} Roll
 * @typedef {import("./scripted-action.mjs").Scripts} Scripts
 */
import { rerollAchievement, rerollManeuver, rerollStrike } from "../data/roll-record.mjs";
import { chargeCost } from "../rules/conditions.mjs";
import { mayReroll } from "../rules/rerolls.mjs";
import { resolveSkillCheck } from "../rules/skill.mjs";
import { hasCompletedGoal } from "../rules/targets.mjs";
import { asTarget, refusal } from "./action-checks.mjs";
import {
  PREPARE,
  SKIPPED,
  diceOf,
  finishRoll,
  leftOut,
  named,
  openFor,
  played,
  reasonToSkip,
  settle,
  struckBy,
  targetsOf,
} from "./action-logic.mjs";

/**
 * Pays the charge of a card and runs what its script does before the roll. The card then waits for the player's choice.
 * @param {import("./action-logic.mjs").Action} action  One that `checkUse` let pass and `mustOpen` is true for.
 * @returns {Result|import("./action-logic.mjs").Refused|{ ask: import("./scripted-action.mjs").Ask }}
 */
export function openCard(action) {
  const { card, owner, targets, scripts } = action;
  const charge = chargeCost(card.cost, owner.conditions);
  const ledger = openFor(action);
  ledger.change(owner, { chargeDice: owner.pools.chargeDice - charge });
  const told = scripts.runBefore(ledger, owner, targets);
  if (told.refused && !told.scriptDice.length) return { refused: told.refused, forGM: told.forGM };
  if (told.ask) return told;
  return {
    type: card.type,
    system: {
      ...{ state: "choosing", ...played(card.type, action, charge) },
      ...{ aimed: targets.map(named), given: told.given, ...told.system },
    },
    changes: ledger.changes(),
    notices: told.refused ? [leftOut({ name: told.leftOut })] : [],
    forGM: told.forGM,
  };
}

/** The records with new faces, against what the targets have now. */
const REROLL = {
  strike: ({ targets }, faces, beings) => ({
    targets: targets.map((record, i) => rerollStrike(record, faces[i], beings[i].defense)),
  }),
  achievement: ({ target }, [faces], [goal]) => ({ target: rerollAchievement(target, faces, goal.difficulty) }),
  maneuver(system, [faces]) {
    const { outcome } = rerollManeuver(system, faces);
    return { faces, outcome };
  },
  skill: ({ difficulty }, [faces]) => ({ faces, outcome: resolveSkillCheck(faces, difficulty).outcome }),
};

/** The records of a card's rolls. Every roll again uses as many dice as the first. */
const rollsOf = (type, system) =>
  type === "strike" ? system.targets : type === "achievement" ? [system.target] : [system];

/**
 * @typedef {object} Waiting    A pending card, and those it concerns as they are now.
 * @property {string} type      Of the message.
 * @property {object} system    Its data, plain.
 * @property {Being|null} owner
 * @property {(Being|null)[]} targets  One for each of `targetsOf`; null when it is gone.
 * @property {(Being|null)[]} [aimed]  The same for `aimed` on the card, when it has any.
 * @property {Scripts|null} [scripts]  Of a card with `scripted`, unless it is gone.
 */

/**
 * Rolls everything again for one reroll, against the defense or difficulty of now. When it was the last one, the result is
 * applied in the same step.
 * @param {Waiting} card
 * @returns {{ refused: Notice } | { roll: Roll }}
 */
export function prepareReroll({ type, system, owner, targets, aimed, scripts }) {
  if (!owner) return { refused: refusal("OwnerGone") };
  if (!mayReroll({ type: owner.type, reroll: owner.pools.reroll })) return { refused: refusal("NoReroll") };
  // Its defense is not written down, so there is nothing to roll against.
  if (type === "strike" || type === "achievement") {
    const missing = targets.findIndex((target) => !target);
    if (missing >= 0) return { refused: SKIPPED.gone(targetsOf(type, system)[missing].name) };
    if (hasCompletedGoal(targets.map(asTarget))) return { refused: { key: "ANIMAPRIME.Target.completed" } };
    // With others left the roll still matters.
    if (targets.every((target) => reasonToSkip(system, target)))
      return { refused: SKIPPED.fallen(targetsOf(type, system)[0].name) };
  }
  return {
    roll: {
      dice: rollsOf(type, system).map(({ faces }) => faces.length),
      cut: 0,
      finish(faces) {
        const aim = aimOf({ targets, aimed, scripts });
        const ledger = openFor({ owner, targets: aim.all, scripts });
        ledger.change(owner, { reroll: owner.pools.reroll - 1 });
        const update = { rerolls: system.rerolls + 1, ...REROLL[type](system, faces, targets) };
        return finishRoll(ledger, type, system, update, owner, aim);
      },
    },
  };
}

/**
 * Applies the result of a card that waits.
 * @param {Waiting} card
 * @returns {Result|{ ask: import("./scripted-action.mjs").Ask }}
 */
export function commitCard({ type, system, owner, targets, aimed, scripts }) {
  const aim = aimOf({ targets, aimed, scripts });
  const ledger = openFor({ owner, targets: aim.all, scripts });
  const { ask, system: update, notices, forGM: gm } = settle(ledger, type, system, owner, aim);
  if (ask) return { ask };
  return { system: update, changes: ledger.changes(), notices, forGM: gm };
}

/** Of a waiting card. Only a maneuver with a script keeps more than those its roll is for. */
const aimOf = ({ targets, aimed = [], scripts }) => ({
  ...{ targets, aimed: aimed.length ? aimed : targets, scripts },
  all: [...targets, ...aimed],
});

/**
 * Rolls a card that `openCard` made, with the choices of its player. Its charge is paid. Who is gone by now, or hidden from
 * who chooses, is left out; with nobody left it is cancelled and its charge comes back (Q58). Who was knocked out, and a
 * goal that was completed, stay on the card, and settling it says that they took nothing.
 * @param {Waiting} waiting  `targets` are all it is aimed at, null for a hidden one too.
 * @param {{ card: import("./action-checks.mjs").Card, choices: { style?: string, targets: unknown[] } }} chosen  The choices
 *   in the order of `aimed` on the card.
 * @returns {{ refused: Notice } | { roll: Roll }}
 */
export function prepareChosen({ type, system, owner, targets: aimed, scripts }, { card, choices }) {
  if (!owner) return { refused: refusal("OwnerGone") };
  if (!card.roll) return { refused: refusal("BadRoll", { name: card.name }) };
  const places = aimed.flatMap((being, i) => (being ? [i] : []));
  const targets = places.map((i) => aimed[i]);
  const gone = system.aimed.filter((_named, i) => !aimed[i]).map(({ name }) => SKIPPED.gone(name));
  const isManeuver = type === "maneuver";
  if (!targets.length && !isManeuver) {
    const finish = () => {
      const ledger = openFor({ owner, targets: [], scripts: null });
      if (system.charge) ledger.change(owner, { chargeDice: owner.pools.chargeDice + system.charge });
      return { system: { state: "cancelled" }, changes: ledger.changes(), notices: gone };
    };
    return { roll: { dice: [], cut: 0, finish } };
  }

  const left = ([id, amounts]) => [id, isManeuver ? amounts : places.map((i) => amounts[i])];
  const given = Object.fromEntries(Object.entries(system.given).map(left));
  const chosen = { style: choices.style, targets: places.map((i) => choices.targets[i]) };
  const prepared = PREPARE[type](card, owner, targets, chosen, given);
  if (prepared.refused) return prepared;
  const { pools, pay, record } = prepared;
  return {
    roll: {
      ...diceOf(pools),
      finish(faces) {
        const ledger = openFor({ owner, targets, scripts });
        pay(ledger);
        const placeOf = (target) => (places.includes(target) ? places.indexOf(target) : null);
        const update = {
          ...{ state: "pending", given: null, ...record(faces) },
          // A note about somebody who is gone stays, but about nobody.
          notes: system.notes.map(({ text, target }) => ({ text, target: placeOf(target) })),
          aimed: isManeuver ? places.map((i) => system.aimed[i]) : [],
        };
        const aim = { targets: struckBy(type, update, targets), aimed: targets, scripts };
        const result = finishRoll(ledger, type, system, update, owner, aim);
        return { ...result, notices: [...gone, ...result.notices] };
      },
    },
  };
}
