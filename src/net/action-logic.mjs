/**
 * What using a card, rolling again and committing do: numbers, choices and faces in; a card record and changes out. The
 * one place that decides it (rules-spec §4, "Order of an action"). The rules themselves are in src/rules.
 *
 * Pure: no Foundry, no randomness. Whoever calls this fetches the numbers, rolls, and writes the answer at once.
 *
 * @typedef {import("./action-checks.mjs").Being} Being
 * @typedef {import("./action-checks.mjs").Card} Card
 * @typedef {import("./action-checks.mjs").Notice} Notice
 *
 * @typedef {object} BeingChange
 * @property {string} id
 * @property {Record<string, any>} pools  The numbers that changed, and only those.
 * @property {string[]} ended             Conditions to take away.
 *
 * @typedef {object} Roll
 * @property {number[]} dice  How many to roll, for each target.
 * @property {number} cut     Dice left out because of `MAX_POOL_DICE`.
 * @property {(faces: number[][]) => Result} finish
 *
 * @typedef {object} Result
 * @property {string} [type]    Of the message, for a new card.
 * @property {object} system    The card's data; for a card that exists, the fields that change.
 * @property {BeingChange[]} changes  At most one for each being.
 * @property {Notice[]} notices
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
import { goalAfterAchievement } from "../rules/goals.mjs";
import { resolveLuck } from "../rules/luck.mjs";
import { STYLE_TARGETS, maneuverPool, ownerAfterManeuver, targetAfterManeuver } from "../rules/maneuver.mjs";
import { ownerAfterRoll, targetAfterRoll } from "../rules/payment.mjs";
import { mayReroll } from "../rules/rerolls.mjs";
import { hasSecretDefense, isHampering } from "../rules/sides.mjs";
import { SKILL_DIFFICULTIES, resolveSkillCheck, skillPoolSize } from "../rules/skill.mjs";
import {
  achievementPool,
  defenseChange,
  isWithinBudget,
  powerScaleFactor,
  resistanceAgainst,
  strikePool,
} from "../rules/strike.mjs";
import { hasCompletedGoal } from "../rules/targets.mjs";
import { addWounds, poolsAfterStrike } from "../rules/wounds.mjs";
import { asTarget, budgetOf, checkAction, checkStyle, refusal } from "./action-checks.mjs";

/** Limits of what a request may ask, against nonsense; no rule of the game. */
const MOST_CHOSEN = 99;
const LONGEST_DAMAGE = 200;

/**
 * What was chosen for one target, with what the card says where nothing was chosen.
 * @returns {object|null} null when it is not what a dialog can send
 */
function readChoice(choice, card) {
  const { strikeDice = 0, focusDice = 0, bonusDice = 0, weakness = false } = choice ?? {};
  // A minus on the card counts as 0, as in the legacy system.
  const { modifier = Math.max(0, card.roll.modifier), damage = card.damage ?? "" } = choice ?? {};
  const counts = [strikeDice, focusDice, bonusDice, modifier];
  const isSound =
    counts.every((count) => Number.isInteger(count) && count >= 0) &&
    Math.max(bonusDice, modifier) <= Math.max(MOST_CHOSEN, card.roll.modifier) &&
    typeof weakness === "boolean" &&
    typeof damage === "string" &&
    damage.length <= Math.max(LONGEST_DAMAGE, card.damage?.length ?? 0);
  return isSound ? { strikeDice, focusDice, bonusDice, modifier, weakness, damage } : null;
}

const isSameDamage = (one, other = "") => one.trim().toLowerCase() === other.trim().toLowerCase();

/** @returns {{ refused: Notice } | { chosen: object[], paid: { strikeDice: number, focusDice: number } }} */
function readChoices(choices, card, owner) {
  const chosen = choices.map((choice) => readChoice(choice, card));
  if (chosen.includes(null)) return { refused: refusal("BadChoice") };
  const budget = budgetOf(card, owner);
  if (!isWithinBudget(chosen, budget)) return { refused: refusal("Budget", budget) };
  const total = (kind) => chosen.reduce((sum, choice) => sum + choice[kind], 0);
  return { chosen, paid: { strikeDice: total("strikeDice"), focusDice: total("focusDice") } };
}

/* -------------------------------------------- */
/*  Running numbers                             */
/* -------------------------------------------- */

/**
 * The numbers of all beings of an action while it is worked out. A being that is owner and target, or named by two
 * tokens, has one set of them, so every step sees what the one before left.
 */
function openLedger(beings) {
  const present = beings.filter(Boolean);
  const entries = new Map(present.map((being) => [being.id, { being, pools: { ...being.pools }, ended: new Set() }]));
  return {
    pools: ({ id }) => entries.get(id).pools,

    /** Takes over new values. A pool the being does not have stays unknown. */
    change({ id }, next) {
      const { pools } = entries.get(id);
      for (const pool of Object.keys(pools)) if (Object.hasOwn(next, pool)) pools[pool] = next[pool];
    },

    end({ id, conditions }, ids) {
      for (const condition of ids) if (conditions[condition]) entries.get(id).ended.add(condition);
    },

    /** @returns {BeingChange[]} */
    changes() {
      return [...entries.values()].flatMap(({ being, pools, ended }) => {
        const changed = Object.entries(pools).filter(([pool, value]) => value !== being.pools[pool]);
        if (!changed.length && !ended.size) return [];
        return [{ id: being.id, pools: Object.fromEntries(changed), ended: [...ended] }];
      });
    },
  };
}

/** The unit whose card it is; `name` is that of the item there. */
const actedBy = ({ unit, actor }) => ({ unit, ...(actor && { actor }) });
/** How a card names a being it is aimed at. No name goes to the players of one they do not see. */
const named = (being) => ({ ...actedBy(being), name: being.isHidden ? "" : being.name });

/* -------------------------------------------- */
/*  Each kind of roll                           */
/* -------------------------------------------- */

/**
 * A `prepare…` answers `{ refused }`, or what is rolled and what the roll costs:
 * `pools` for each target, `pay` to take the dice, and `record` to write the faces down.
 */
const PREPARE = {
  strike(card, owner, targets, choices) {
    const { refused, chosen, paid } = readChoices(choices.targets, card, owner);
    if (refused) return { refused };
    const pools = targets.map((target, i) =>
      strikePool({
        ...chosen[i],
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
              modifier: chosen[i].modifier,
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

  achievement(card, owner, [goal], choices) {
    const { refused, chosen, paid } = readChoices(choices.targets, card, owner);
    if (refused) return { refused };
    const hampering = isHampering(owner.side, goal.side);
    const pool = achievementPool({
      ...chosen[0],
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
        const { modifier } = chosen[0];
        return {
          target: recordAchievement({ ...named(goal), pool, faces, modifier, hampering }, goal.difficulty),
        };
      },
    };
  },

  maneuver(card, owner, targets, { style = "regular" }) {
    const refused = checkStyle({ card, owner, targets }, style);
    if (refused) return { refused };
    const { quickened, supported, dazed } = owner.conditions;
    const pool = maneuverPool(card.roll.dice, { style, quickened, supported, edgeDice: owner.pools.edgeDice });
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

/** Powers, boosts, reactions and extras: what they do is text, until scripts run (WP-022). */
const prepareWithoutRoll = (card, _owner, targets) => ({
  pools: [],
  pay() {},
  record: () => ({ actionType: card.type, targets: targets.map(named) }),
});

/* -------------------------------------------- */
/*  Applying outcomes                           */
/* -------------------------------------------- */

const ACTION = "ANIMAPRIME.Action.";
/** Told by the name on the card, which is empty for a being the players did not see. */
const gone = (name) => (name ? { key: `${ACTION}UnitGone`, data: { name } } : { key: `${ACTION}UnknownGone` });
const alreadyCompleted = (name) =>
  name ? { key: `${ACTION}GoalCompleted`, data: { name } } : { key: `${ACTION}UnknownCompleted` };

/**
 * Applies what the card says came of the roll to the numbers as they are now. A being that is gone takes nothing, nor
 * does a goal that was completed meanwhile; nothing is refunded.
 * @param {ReturnType<typeof openLedger>} ledger
 * @param {string} type  Of the message.
 * @param {object} system
 * @param {Being|null} owner
 * @param {(Being|null)[]} targets  In the order of the card.
 * @returns {Notice[]}
 */
function applyOutcome(ledger, type, system, owner, targets) {
  const notices = [];
  const onGoal = (goal, name, change) => {
    if (ledger.pools(goal).completed) notices.push(alreadyCompleted(name));
    else ledger.change(goal, change({ ...ledger.pools(goal), repeatable: goal.repeatable }));
  };

  if (type === "strike") {
    system.targets.forEach((record, i) => {
      const target = targets[i];
      if (!target) return notices.push(gone(record.name));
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

  if (type === "achievement") {
    const { name } = system.target;
    const outcome = readAchievement(system.target);
    if (targets[0]) onGoal(targets[0], name, (goal) => goalAfterAchievement(goal, outcome));
    else notices.push(gone(name));
  }

  if (type === "maneuver") {
    const outcome = readManeuver(system);
    // Only a GM can commit for a unit that is gone, and knows it is.
    if (owner) ledger.change(owner, ownerAfterManeuver(ledger.pools(owner), outcome));
    if (system.target) {
      const { name, hampering } = system.target;
      const [target] = targets;
      const change = (pools) => targetAfterManeuver(pools, outcome.targetEffect, hampering);
      if (!target) notices.push(gone(name));
      else if (target.type === "goal") onGoal(target, name, change);
      else ledger.change(target, change(ledger.pools(target)));
    }
  }
  return notices;
}

/** What a card keeps once it cannot be rolled again. */
const settled = (type, system) => ({
  state: "committed",
  ...(type === "strike" && { targets: system.targets.map(settleStrike) }),
});

/** Whether this unit could still roll again, after what the ledger has taken. */
const canStillReroll = (ledger, owner) => mayReroll({ type: owner.type, reroll: ledger.pools(owner).reroll });

/* -------------------------------------------- */
/*  Using a card, or a trait                    */
/* -------------------------------------------- */

/**
 * @param {object} action
 * @param {Card} action.card
 * @param {Being} action.owner
 * @param {Being[]} action.targets  Each once.
 * @param {{ style?: string, targets: unknown[] }} action.choices  As the player sent them; `targets` in the order of the
 *   beings.
 * @returns {{ refused: Notice } | { roll: Roll }}
 */
export function prepareAction({ card, owner, targets, choices }) {
  const refused = checkAction({ card, owner, targets });
  if (refused) return { refused };
  const prepare = PREPARE[card.type] ?? prepareWithoutRoll;
  const prepared = prepare(card, owner, targets, choices);
  if (prepared.refused) return prepared;

  const { pools, pay, record } = prepared;
  const charge = chargeCost(card.cost, owner.conditions);
  const type = PREPARE[card.type] ? card.type : "action";
  return {
    roll: {
      dice: pools.map(({ rolled }) => rolled.length),
      cut: pools.reduce((sum, { cut }) => sum + cut, 0),
      finish(faces) {
        const ledger = openLedger([owner, ...targets]);
        ledger.change(owner, { chargeDice: owner.pools.chargeDice - charge });
        pay(ledger);
        const { uuid: item, name, img } = card;
        const system = { state: "pending", ...actedBy(owner), item, name, img, charge, ...record(faces) };
        if (pools.length && canStillReroll(ledger, owner)) {
          return { type, system, changes: ledger.changes(), notices: [] };
        }
        const aimed = type === "maneuver" && !system.target ? [] : targets;
        const notices = applyOutcome(ledger, type, system, owner, aimed);
        return { type, system: { ...system, ...settled(type, system) }, changes: ledger.changes(), notices };
      },
    },
  };
}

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

/** The beings a card is aimed at, by the uuid it names them by, in its order. */
export const targetsOf = (type, system) =>
  type === "strike" ? system.targets : type === "skill" || !system.target ? [] : [system.target];

/**
 * @typedef {object} Waiting    A pending card, and those it concerns as they are now.
 * @property {string} type      Of the message.
 * @property {object} system    Its data, plain.
 * @property {Being|null} owner
 * @property {(Being|null)[]} targets  One for each of `targetsOf`; null when it is gone.
 */

/**
 * Rolls everything again for one reroll, against the defense or difficulty of now. When it was the last one, the result is
 * applied in the same step.
 * @param {Waiting} card
 * @returns {{ refused: Notice } | { roll: Roll }}
 */
export function prepareReroll({ type, system, owner, targets }) {
  if (!owner) return { refused: refusal("OwnerGone") };
  if (!mayReroll({ type: owner.type, reroll: owner.pools.reroll })) return { refused: refusal("NoReroll") };
  // Its defense is not written down, so there is nothing to roll against.
  if (type === "strike" || type === "achievement") {
    const missing = targets.findIndex((target) => !target);
    if (missing >= 0) return { refused: gone(targetsOf(type, system)[missing].name) };
    if (hasCompletedGoal(targets.map(asTarget))) return { refused: { key: "ANIMAPRIME.Target.completed" } };
  }
  return {
    roll: {
      dice: rollsOf(type, system).map(({ faces }) => faces.length),
      cut: 0,
      finish(faces) {
        const ledger = openLedger([owner, ...targets]);
        ledger.change(owner, { reroll: owner.pools.reroll - 1 });
        const update = { rerolls: system.rerolls + 1, ...REROLL[type](system, faces, targets) };
        if (canStillReroll(ledger, owner)) return { system: update, changes: ledger.changes(), notices: [] };
        const rolled = { ...system, ...update };
        const notices = applyOutcome(ledger, type, rolled, owner, targets);
        return { system: { ...update, ...settled(type, rolled) }, changes: ledger.changes(), notices };
      },
    },
  };
}

/**
 * Applies the result of a card that waits.
 * @param {Waiting} card
 * @returns {Result}
 */
export function commitCard({ type, system, owner, targets }) {
  const ledger = openLedger([owner, ...targets]);
  const notices = applyOutcome(ledger, type, system, owner, targets);
  return { system: settled(type, system), changes: ledger.changes(), notices };
}
