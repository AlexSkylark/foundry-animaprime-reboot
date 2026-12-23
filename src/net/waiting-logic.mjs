/**
 * What rolling a waiting card again and committing it do (rules-spec §4, steps 5 and 6). Pure, like action-logic.mjs, which
 * says how a result is applied.
 *
 * @typedef {import("./action-checks.mjs").Being} Being
 * @typedef {import("./action-checks.mjs").Notice} Notice
 * @typedef {import("./action-logic.mjs").Result} Result
 * @typedef {import("./action-logic.mjs").Roll} Roll
 * @typedef {import("./scripted-action.mjs").Scripts} Scripts
 */
import { rerollAchievement, rerollManeuver, rerollStrike } from "../data/roll-record.mjs";
import { mayReroll } from "../rules/rerolls.mjs";
import { resolveSkillCheck } from "../rules/skill.mjs";
import { hasCompletedGoal } from "../rules/targets.mjs";
import { asTarget, refusal } from "./action-checks.mjs";
import { SKIPPED, finishRoll, openFor, reasonToSkip, settle, targetsOf } from "./action-logic.mjs";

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
 * @returns {Result}
 */
export function commitCard({ type, system, owner, targets, aimed, scripts }) {
  const aim = aimOf({ targets, aimed, scripts });
  const ledger = openFor({ owner, targets: aim.all, scripts });
  const { system: update, notices, forGM: gm } = settle(ledger, type, system, owner, aim);
  return { system: update, changes: ledger.changes(), notices, forGM: gm };
}

/** Of a waiting card. Only a maneuver with a script keeps more than those its roll is for. */
const aimOf = ({ targets, aimed = [], scripts }) => ({
  ...{ targets, aimed: aimed.length ? aimed : targets, scripts },
  all: [...targets, ...aimed],
});
