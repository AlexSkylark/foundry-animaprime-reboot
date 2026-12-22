/**
 * What using a card, rolling again and committing do: numbers, choices and faces in; a card record and changes out. The
 * one place that decides it (rules-spec §4, "Order of an action"). The rules themselves are in src/rules.
 *
 * Pure: no Foundry, no randomness. Whoever calls this fetches the numbers, rolls, and writes the answer at once.
 *
 * @typedef {import("./action-checks.mjs").Being} Being
 * @typedef {import("./action-checks.mjs").Card} Card
 * @typedef {import("./action-checks.mjs").Notice} Notice
 * @typedef {import("./scripted-action.mjs").Scripts} Scripts
 * @typedef {import("./ledger.mjs").BeingChange} BeingChange
 *
 * @typedef {object} Roll
 * @property {number[]} dice  How many to roll, for each target.
 * @property {number} cut     Dice left out because of `MAX_POOL_DICE`.
 * @property {(faces: number[][]) => Result|Refused} finish
 *
 * @typedef {{ refused: Notice, forGM?: Notice[] }} Refused  Nothing may be written then.
 *
 * @typedef {object} Result
 * @property {string} [type]    Of the message, for a new card.
 * @property {object} system    The card's data; for a card that exists, the fields that change.
 * @property {BeingChange[]} changes  At most one for each being.
 * @property {Notice[]} notices  For the asker.
 * @property {Notice[]} [forGM]  For the GM alone.
 */
import {
  readAchievement,
  readManeuver,
  readStrike,
  recordAchievement,
  recordManeuver,
  recordStrike,
  rerollAchievement,
  rerollManeuver,
  rerollStrike,
  settleStrike,
} from "../data/roll-record.mjs";
import { CONDITIONS, chargeCost, conditionStrength } from "../rules/conditions.mjs";
import { MAX_POOL_DICE } from "../rules/dice.mjs";
import { isBarredByFallen } from "../rules/fallen.mjs";
import { goalAfterAchievement } from "../rules/goals.mjs";
import { resolveLuck } from "../rules/luck.mjs";
import { STYLE_TARGETS, maneuverPool, ownerAfterManeuver, targetAfterManeuver } from "../rules/maneuver.mjs";
import { ownerAfterRoll, targetAfterRoll } from "../rules/payment.mjs";
import { mayReroll } from "../rules/rerolls.mjs";
import { hasSecretDefense, isHampering } from "../rules/sides.mjs";
import { SKILL_DIFFICULTIES, resolveSkillCheck, skillPoolSize } from "../rules/skill.mjs";
import { achievementPool, defenseChange, powerScaleFactor, resistanceAgainst, strikePool } from "../rules/strike.mjs";
import { hasCompletedGoal } from "../rules/targets.mjs";
import { addWounds, poolsAfterStrike } from "../rules/wounds.mjs";
import { asTarget, checkAction, checkAimed, checkStyle, readChoices, refusal } from "./action-checks.mjs";
import { openLedger } from "./ledger.mjs";

/** The unit whose card it is; `name` is that of the item there. */
const actedBy = ({ unit, actor }) => ({ unit, ...(actor && { actor }) });
/** How a card names a being it is aimed at. No name goes to the players of one they do not see. */
export const named = (being) => ({ ...actedBy(being), name: being.isHidden ? "" : being.name });

/** What a script gave one roll. @param {import("./scripted-action.mjs").Given|null} given  @param {number} i  Which. */
const givenTo = (given, i) => ({
  dice: given?.dice[i] ?? 0,
  modifier: given?.modifier[i] ?? 0,
  ignoredResistance: given?.ignoredResistance[i] ?? 0,
  extraWounds: given?.extraWounds[i] ?? 0,
  abilityFactor: given?.abilityFactor[i] ?? 1,
});

/* -------------------------------------------- */
/*  Each kind of roll                           */
/* -------------------------------------------- */

const isSameDamage = (one, other = "") => one.trim().toLowerCase() === other.trim().toLowerCase();

/**
 * A `prepare…` answers `{ refused }`, or what is rolled and what the roll costs:
 * `pools` for each target, `pay` to take the dice, and `record` to write the faces down. `given` is what a script gave.
 */
export const PREPARE = {
  strike(card, owner, targets, choices, given) {
    const { refused, chosen, paid } = readChoices(choices.targets, card, owner);
    if (refused) return { refused };
    const gifts = targets.map((_target, i) => givenTo(given, i));
    const pools = targets.map((target, i) =>
      strikePool({
        ...chosen[i],
        ...{ abilityFactor: gifts[i].abilityFactor, ignoredResistance: gifts[i].ignoredResistance },
        bonusDice: chosen[i].bonusDice + gifts[i].dice,
        abilityDice: card.roll.dice,
        threatDice: target.pools.threatDice,
        edgeDice: owner.pools.edgeDice,
        empowered: owner.conditions.empowered,
        resistance: resistanceAgainst(chosen[i].damage, target.resistances),
        guardDice: target.pools.guardDice,
      }),
    );
    return {
      pools,
      pay(ledger) {
        ledger.change(owner, ownerAfterRoll(ledger.pools(owner), paid));
        for (const target of targets) ledger.change(target, targetAfterRoll(ledger.pools(target)));
      },
      record: (faces) => ({
        targets: targets.map((target, i) =>
          recordStrike(
            {
              ...named(target),
              secret: hasSecretDefense(target.side),
              pool: pools[i],
              faces: faces[i],
              damage: isSameDamage(chosen[i].damage, card.damage) ? undefined : chosen[i].damage,
              modifier: chosen[i].modifier + gifts[i].modifier,
              extraWounds: gifts[i].extraWounds,
              scale: powerScaleFactor(owner.powerScale, target.powerScale),
              weakened: conditionStrength("weakened", owner.conditions.weakened),
              defenseChange: defenseChange(target.conditions),
            },
            target.defense,
          ),
        ),
      }),
    };
  },

  achievement(card, owner, [goal], choices, given) {
    const { refused, chosen, paid } = readChoices(choices.targets, card, owner);
    if (refused) return { refused };
    const hampering = isHampering(owner.side, goal.side);
    const gift = givenTo(given, 0);
    const pool = achievementPool({
      ...chosen[0],
      bonusDice: chosen[0].bonusDice + gift.dice,
      abilityDice: card.roll.dice,
      progressDice: goal.pools.progressDice,
      edgeDice: owner.pools.edgeDice,
      supported: owner.conditions.supported,
      hampering,
    });
    return {
      pools: [pool],
      pay(ledger) {
        ledger.change(owner, ownerAfterRoll(ledger.pools(owner), { ...paid, hampering }));
        ledger.end(owner, ["supported"]);
      },
      record([faces]) {
        const modifier = chosen[0].modifier + gift.modifier;
        return {
          target: recordAchievement({ ...named(goal), pool, faces, modifier, hampering }, goal.difficulty),
        };
      },
    };
  },

  maneuver(card, owner, targets, { style = "regular" }, given) {
    const refused = checkStyle({ card, owner, targets }, style);
    if (refused) return { refused };
    const { quickened, supported, dazed } = owner.conditions;
    const bonusDice = givenTo(given, 0).dice;
    const { edgeDice } = owner.pools;
    const pool = maneuverPool(card.roll.dice, { style, quickened, supported, bonusDice, edgeDice });
    // The other styles ignore whatever is targeted.
    const [target] = STYLE_TARGETS[style] ? targets : [];
    return {
      pools: [pool],
      pay(ledger) {
        ledger.change(owner, ownerAfterRoll(ledger.pools(owner)));
        ledger.end(owner, ["supported"]);
      },
      record: ([faces]) => ({
        ...recordManeuver({ pool, faces, gain: card.gain, style, dazed: conditionStrength("dazed", dazed) }),
        target: target
          ? {
              ...named(target),
              hampering: target.type === "goal" && isHampering(owner.side, target.side),
            }
          : null,
      }),
    };
  },
};

/** Powers, boosts, reactions and extras: what they do is their script, or text. */
const prepareWithoutRoll = (card, _owner, targets) => ({
  pools: [],
  pay() {},
  record: () => ({ actionType: card.type, targets: targets.map(named) }),
});

/* -------------------------------------------- */
/*  Applying outcomes                           */
/* -------------------------------------------- */

export const ACTION = "ANIMAPRIME.Action.";
/** Told by the name on the card, which is empty for a being the players did not see. @type {Record<string, Function>} */
export const SKIPPED = {
  gone: (name) => (name ? { key: `${ACTION}UnitGone`, data: { name } } : { key: `${ACTION}UnknownGone` }),
  completed: (name) =>
    name ? { key: `${ACTION}GoalCompleted`, data: { name } } : { key: `${ACTION}UnknownCompleted` },
  fallen: (name) => (name ? { key: `${ACTION}UnitFallen`, data: { name } } : { key: `${ACTION}UnknownFallen` }),
};

/**
 * Why somebody a card was aimed at takes nothing of its roll any more.
 * @param {object} system  Of the card.
 * @param {Being|null} target  As it is now.
 * @returns {import("../data/roll-record.mjs").Skipped|undefined}
 */
export function reasonToSkip({ raisesFallen }, target) {
  if (!target) return "gone";
  if (target.pools.completed) return "completed";
  return isBarredByFallen([target], raisesFallen) ? "fallen" : undefined;
}

/**
 * Applies what the card says came of the roll to the numbers as they are now. A being that is gone takes nothing, nor
 * does one that was knocked out meanwhile, or a goal that was completed; nothing is refunded.
 * @param {ReturnType<typeof openLedger>} ledger
 * @param {string} type  Of the message.
 * @param {object} system
 * @param {Being|null} owner
 * @param {(Being|null)[]} targets  In the order of the card.
 * @returns {(import("../data/roll-record.mjs").Skipped|undefined)[]} why targets took nothing, in the same order
 */
function applyOutcome(ledger, type, system, owner, targets) {
  const skipped = [];
  targetsOf(type, system).forEach((_record, i) => {
    const reason = reasonToSkip(system, targets[i]);
    if (reason) skipped[i] = reason;
  });
  const onGoal = (goal, change) => ledger.change(goal, change({ ...ledger.pools(goal), repeatable: goal.repeatable }));

  if (type === "strike") {
    system.targets.forEach((record, i) => {
      if (skipped[i]) return;
      const target = targets[i];
      const outcome = readStrike(record);
      const pools = ledger.pools(target);
      const after = poolsAfterStrike(pools, outcome);
      ledger.change(target, after);
      if (!outcome.hit) return;
      const { maxWounds } = target;
      ledger.change(target, { wounds: addWounds({ wounds: pools.wounds, maxWounds }, outcome.wounds) });
      ledger.end(
        target,
        CONDITIONS.map(({ id }) => id),
      );
    });
  }

  if (type === "achievement" && !skipped[0]) {
    const outcome = readAchievement(system.target);
    onGoal(targets[0], (goal) => goalAfterAchievement(goal, outcome));
  }

  if (type === "maneuver") {
    const outcome = readManeuver(system);
    // Only a GM can commit for a unit that is gone, and knows it is.
    if (owner) ledger.change(owner, ownerAfterManeuver(ledger.pools(owner), outcome));
    if (system.target && !skipped[0]) {
      const { hampering } = system.target;
      const [target] = targets;
      const change = (pools) => targetAfterManeuver(pools, outcome.targetEffect, hampering);
      if (target.type === "goal") onGoal(target, change);
      else ledger.change(target, change(ledger.pools(target)));
    }
  }
  return skipped;
}

/**
 * What an action needs of its scripts, and what it is aimed at.
 * @typedef {object} Aim
 * @property {(Being|null)[]} targets  Those the outcome is for, in the order of `targetsOf`.
 * @property {(Being|null)[]} aimed    All, for scripts: a maneuver may be aimed at some its style does nothing to.
 * @property {Scripts|null} [scripts]  null when the card is gone.
 */

/**
 * Applies the outcome, runs the script after it, and ends the wait of the card, which keeps what it needs from then on: for
 * those who took nothing, why.
 * @param {Aim} aim
 * @returns {{ system: object, notices: Notice[], forGM: Notice[], refused?: Notice }}  Of the card, the fields that change.
 *   `refused` when the script stopped: a card that was rolled goes on without it.
 */
function settle(ledger, type, system, owner, { targets, aimed, scripts }) {
  const skipped = applyOutcome(ledger, type, system, owner, targets);
  const records = targetsOf(type, system).map((record, i) =>
    skipped[i] ? { ...record, skipped: skipped[i] } : record,
  );
  const after = !system.scripted
    ? null
    : owner && scripts
      ? scripts.runAfter(ledger, type, system, owner, aimed)
      : withoutScript(system, owner ? "CardGone" : "OwnerGone");
  return {
    system: {
      state: "committed",
      ...(type === "strike" && { targets: records.map(settleStrike) }),
      ...(type !== "strike" && skipped.length && { target: records[0] }),
      ...(type === "maneuver" && !owner && { skipped: "gone" }),
      ...after?.system,
    },
    notices: [
      ...Object.entries(skipped).map(([i, why]) => SKIPPED[why](records[i].name)),
      ...(after?.refused ? [{ key: `${ACTION}ScriptLeftOut`, data: { name: system.name } }] : []),
    ],
    forGM: after?.forGM ?? [],
    refused: after?.refused,
  };
}

/** The script cannot do its part any more. */
function withoutScript({ name }, why) {
  const refused = refusal(why);
  return { refused, forGM: [{ key: `${ACTION}ScriptStopped`, data: { name, reason: refused.key, path: "after" } }] };
}

/** Whether this unit could still roll again, after what the ledger has taken. */
const canStillReroll = (ledger, owner) => mayReroll({ type: owner.type, reroll: ledger.pools(owner).reroll });

/**
 * The card after its roll: it waits when the owner has a reroll left, else its result is applied at once.
 * @param {object} system  The whole of it.
 * @param {object} update  What of it is new.
 * @param {Aim} aim
 * @returns {Result}
 */
export function finishRoll(ledger, type, system, update, owner, aim) {
  if (canStillReroll(ledger, owner)) return { type, system: update, changes: ledger.changes(), notices: [] };
  const { notices, forGM: gm, ...settled } = settle(ledger, type, { ...system, ...update }, owner, aim);
  return { type, system: { ...update, ...settled.system }, changes: ledger.changes(), notices, forGM: gm };
}

/* -------------------------------------------- */
/*  Using a card, or a trait                    */
/* -------------------------------------------- */

/** @typedef {{ card: Card, owner: Being, targets: Being[], scripts?: Scripts|null }} Action  Each target once. */

/** The ledger of an action. */
export const openFor = ({ owner, targets, scripts }) => openLedger([owner, ...targets, ...(scripts?.fighters ?? [])]);

/**
 * Whether the card may be used like this, its script included. The script's own requirements see the units as they are
 * before anything is paid.
 * @param {Action} action
 * @returns {Refused|null}
 */
export function checkUse(action) {
  const { scripts } = action;
  // A maneuver takes no notice of what its style does not need, but its script does.
  const refused = checkAction(action) ?? (scripts ? checkAimed(action) : null);
  return refused ? { refused } : (scripts?.checkRequirements(action) ?? null);
}

/** What a card says of its use, whether it is rolled at once or not. */
export function played(type, { card, owner, targets, scripts }, charge) {
  const { uuid: item, name, img, raisesFallen } = card;
  return {
    ...{ ...actedBy(owner), item, name, img, charge },
    ...(raisesFallen && { raisesFallen }),
    ...(scripts?.has("after") && { scripted: true }),
    ...(scripts && type === "maneuver" && { aimed: targets.map(named) }),
  };
}

/** Whether the card has to be opened with `openCard` of scripted-action.mjs before anything is chosen. */
export const mustOpen = ({ scripts }) => Boolean(scripts?.has("before"));

/**
 * @param {Action & { choices: { style?: string, targets: unknown[] } }} action  The choices as the player sent them;
 *   `targets` in the order of the beings.
 * @returns {Refused | { roll: Roll }}
 */
export function prepareAction({ choices, ...action }) {
  const { card, owner, targets, scripts } = action;
  const refused = checkUse(action);
  if (refused) return refused;
  if (mustOpen(action)) return { refused: refusal("CardChanged") };
  const prepare = PREPARE[card.type] ?? prepareWithoutRoll;
  const prepared = prepare(card, owner, targets, choices, null);
  if (prepared.refused) return prepared;

  const { pools, pay, record } = prepared;
  const charge = chargeCost(card.cost, owner.conditions);
  const type = PREPARE[card.type] ? card.type : "action";
  return {
    roll: {
      ...diceOf(pools),
      finish(faces) {
        const ledger = openFor(action);
        ledger.change(owner, { chargeDice: owner.pools.chargeDice - charge });
        pay(ledger);
        const system = { state: "pending", ...played(type, action, charge), ...record(faces) };
        const aim = { targets: struckBy(type, system, targets), aimed: targets, scripts };
        if (pools.length) return finishRoll(ledger, type, system, system, owner, aim);
        const settled = settle(ledger, type, system, owner, aim);
        if (settled.refused) return { refused: settled.refused, forGM: settled.forGM };
        const { notices, forGM: gm } = settled;
        return { type, system: { ...system, ...settled.system }, changes: ledger.changes(), notices, forGM: gm };
      },
    },
  };
}

/** What of the pools the roll needs. */
export const diceOf = (pools) => ({
  dice: pools.map(({ rolled }) => rolled.length),
  cut: pools.reduce((sum, { cut }) => sum + cut, 0),
});

/** Those the outcome of a roll is for: a maneuver may do nothing to what it is aimed at. */
export const struckBy = (type, { target }, targets) => (type === "maneuver" && !target ? [] : targets);

/**
 * A skill check: no turn, no cost, and nothing to apply. It may be rerolled like any other roll.
 * @param {object} check
 * @param {Being} check.owner
 * @param {{ uuid: string, name: string, img: string, rating: number }|null} check.skill  null without a fitting trait.
 * @param {unknown} check.difficulty
 * @param {unknown} check.help
 * @returns {{ refused: Notice } | { roll: Roll }}
 */
export function prepareSkillCheck({ owner, skill, difficulty, help = false }) {
  if (owner.type === "goal") return { refused: refusal("GoalsDoNotAct") };
  if (!Object.values(SKILL_DIFFICULTIES).includes(difficulty) || typeof help !== "boolean") {
    return { refused: refusal("BadChoice") };
  }
  const size = skillPoolSize({ rating: skill?.rating, help });
  const dice = Math.min(size, MAX_POOL_DICE);
  return {
    roll: {
      dice: [dice],
      cut: size - dice,
      finish: ([faces]) => ({
        type: "skill",
        system: {
          state: mayReroll({ type: owner.type, reroll: owner.pools.reroll }) ? "pending" : "committed",
          ...actedBy(owner),
          item: skill?.uuid ?? null,
          name: skill?.name ?? "",
          img: skill?.img ?? null,
          help,
          difficulty,
          faces,
          outcome: resolveSkillCheck(faces, difficulty).outcome,
        },
        changes: [],
        notices: [],
      }),
    },
  };
}

/**
 * A luck roll: no turn, no cost, no choice, no reroll, and nothing to apply.
 * @param {{ owner: Being }} luck
 * @returns {{ refused: Notice } | { roll: Roll }}
 */
export function prepareLuckRoll({ owner }) {
  if (owner.type === "goal") return { refused: refusal("GoalsDoNotAct") };
  return {
    roll: {
      dice: [1],
      cut: 0,
      finish: ([[face]]) => ({
        type: "luck",
        system: { state: "committed", ...actedBy(owner), face, outcome: resolveLuck(face) },
        changes: [],
        notices: [],
      }),
    },
  };
}

/* -------------------------------------------- */
/*  A card that is waiting                      */
/* -------------------------------------------- */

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

/** The beings a card is aimed at, by the uuid it names them by, in its order: those its roll is for, once it is rolled. */
export const targetsOf = (type, system) =>
  system.state === "choosing"
    ? system.aimed
    : type === "strike"
      ? system.targets
      : type === "skill" || !system.target
        ? []
        : [system.target];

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
