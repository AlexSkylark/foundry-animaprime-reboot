/**
 * Every number of the recommended cost, from docs/recommended-cost.md, whose sections are named here. The logic knows
 * none of them, so changing a price is changing this file. What the document leaves open is marked "not in the document".
 *
 * A price is a number for each one, or `{ first: [for 1, for 2, …], then: for each more }`.
 * @typedef {number | { first: number[], then: number }} Price
 */

const THREAT = { first: [1, 2, 3.5, 5, 6.5, 8, 10, 12, 14, 16], then: 2.5 };
const ROLLED = { dice: 1, baseDice: 1, modifier: 1.5, baseLimit: 3, limitAbove: 0.4, limitBelow: 0.2, longRange: 0.4 };

/** 2.1 The card's own numbers. */
export const OWN_NUMBERS = {
  maneuver: { dice: 0.7, baseDice: 6, blankFaces: 2, blankFace: 1, chargeFace: 0.5, noChargeFace: -0.5 },
  strike: ROLLED,
  achievement: ROLLED,
  /** For each type of action after the first (2.2). `any` is how many a boost without a choice counts as: not in the document. */
  boost: { moreTypes: 0.4, any: 4 },
};

/** 2.4 The first points of resources a power gives to its own side are free: a turn is worth them. */
export const TURN_ALLOWANCE = 3;

/** 2.4 What effects beside a roll or on a free card are multiplied by. */
export const DELIVERY = { maneuver: 1.4, strike: 1.4, achievement: 1.4, extra: 1.4, boost: 1.4, power: 1, reaction: 1 };

/**
 * 2.2 and 2.3 Pools, by their id in the registry. `help` is the price of a change that is good for the unit, `harm` of one
 * that is bad for it, `credit` what it pays back as a drawback, `boostCredit` on a boost. Without `harm` it costs as much
 * as helping, without `credit` it pays back `CREDIT_SHARE` of it.
 * @type {Record<string, { help: Price, harm?: Price, credit?: Price, allyCredit?: Price, boostCredit?: Price,
 *   isResource?: boolean, isBetterLow?: boolean, isGainEitherWay?: boolean, isSpentWhenLowered?: boolean }>}
 */
export const POOLS = {
  strike: { help: 0.7, harm: 1, credit: { first: [0.6, 1.2, 1.8], then: 0 }, isResource: true },
  charge: { help: 1, harm: 1, credit: 1, isResource: true },
  focus: { help: 1.5, harm: 1, credit: 1, boostCredit: 0.4, isResource: true },
  threat: { help: 1, harm: THREAT, credit: { first: [1, 2, 2.5, 3], then: 0 }, isResource: true, isBetterLow: true },
  progress: { help: THREAT, isGainEitherWay: true },
  countdown: { help: 3, isGainEitherWay: true },
  wounds: { help: 4, harm: 10, credit: { first: [4], then: 0 }, allyCredit: 2, isBetterLow: true },
  rerolls: { help: 3 },
  edge: { help: 1 },
  guard: { help: 1 },
  counter: { help: 1, credit: 1, isSpentWhenLowered: true },
};

/** 2.3 A condition as a drawback pays back this share of its price. So does what has no credit of its own. */
export const CREDIT_SHARE = 0.5;

/** 2.2 Conditions at the rules' own strength; twice the strength is twice the price. */
export const CONDITION_PRICES = {
  burning: { price: 2, isHarmful: true },
  bleeding: { price: 2, isHarmful: true },
  poisoned: { price: 2, isHarmful: true },
  weakened: { price: 2, isHarmful: true },
  dazed: { price: 2, isHarmful: true },
  hexed: { price: 2, isHarmful: true },
  doomed: { price: 4, isHarmful: true },
  unguarded: { price: 4, isHarmful: true },
  empowered: { price: 2 },
  shielded: { price: 4 },
  quickened: { price: 1 },
  supported: { price: 1 },
  marked: { price: 0.5, isHarmful: true, isFlag: true },
  immobilized: { price: 0.5, isHarmful: true, isFlag: true },
  diseased: { price: 0.5, isHarmful: true, isFlag: true },
};

/** 2.2 Removing one named condition, or a list of them however long. */
export const CLEANSE = { first: [1.5, 3], then: 0 };

/** 2.2 Changes of the roll, by their id in the registry. A die of a maneuver has a price of its own. */
export const ROLL_PRICES = {
  dice: 1,
  modifier: 1.5,
  /** However many points are ignored. */
  ignoredResistance: { first: [1], then: 0 },
  /** For each time the ability dice are added again: a factor of 2 is one. */
  abilityFactor: 2,
  /** A wound that needs no roll of its own, but the strike has to hit. */
  extraWounds: 10,
};
export const MANEUVER_DIE = 0.7;

/** 2.2 */
export const DISARM = 2;

/** 2.2 What only the GM can add. `per` is how many of it the price is for. */
export const BY_HAND = {
  revive: { price: 6 },
  lostTurn: { price: 6 },
  extraTurn: { price: 6, isResource: true },
  extraAction: { price: 6, isResource: true },
  weakness: { price: 2 },
  resistance: { price: 2 },
  cheaperCard: { price: 1 },
  damageType: { price: 1 },
  diceLimit: { price: 0.5 },
  /** Points the GM gives to what a note says, as they are. */
  other: { price: 1, isPlain: true },
};

/** 2.5 Lines that reach every target. The place in the list is the number of targets, the last is for more, or all. */
export const TARGETS = { enemy: [1, 1.5, 2, 3], ownWhenUnknown: 3 };

/** 2.5 They are added up. The GM ticks them. */
export const ENHANCEMENTS = {
  anyWeakness: { factor: 0.5, actionTypes: ["strike"] },
  noHostileReactions: { factor: 0.25 },
  longReach: { factor: 0.2, actionTypes: ["power"] },
};

/** 2.6 and 2.7 They are multiplied. Those with `isTicked` are the GM's; the others are read from the card. */
export const LIMITATIONS = {
  roll: { factor: 0.75 },
  ownCondition: { factor: 0.4 },
  anyCondition: { factor: 0.7 },
  sometimes: { factor: 0.75 },
  seldom: { factor: 0.5 },
  lastBreath: { factor: 0.2 },
  onlySelf: { factor: 0.65 },
  onlyKind: { factor: 0.65 },
  noStyles: { factor: 0.75 },
  oncePerFight: { factor: 0.6 },
  always: { factor: 1 },
  notSelf: { factor: 0.6, isTicked: true },
  noThreat: { factor: 0.6, isTicked: true, actionTypes: ["strike"] },
  noFriendlyReactions: { factor: 0.75, isTicked: true },
  defeatsUser: { factor: 0.5, isTicked: true },
  object: { factor: 0.5, isTicked: true, actionTypes: ["power"] },
  focusPaidByOther: { factor: 0.8, isTicked: true },
  oneDamageType: { factor: 0.7, isTicked: true, actionTypes: ["boost"] },
  later: { factor: 0.75, isTicked: true },
  oneTurn: { factor: 0.5, isTicked: true },
  momentSometimes: { factor: 0.75 },
  momentRarely: { factor: 0.5 },
};
/** 2.6 Together they never go below this. */
export const LEAST_FACTOR = 0.2;

/** 2.6 What the GM may choose for "how often does this hold?". */
export const FREQUENCIES = ["always", "anyCondition", "ownCondition", "sometimes", "seldom", "roll", "onlyKind"];

/** 2.7 How often the moment of a reaction comes, and the limitation it is. */
export const MOMENTS = { often: null, sometimes: "momentSometimes", rarely: "momentRarely" };

/** 3 What a number that is only known in play usually is. */
export const TYPICAL = {
  stats: {
    ...{ strike: 3, charge: 2, focus: 1, threat: 2, wounds: 1, progress: 2 },

    ...{
      focusMax: 2,
      woundsMax: 2,
      defense: 5,
      difficulty: 8,
      rerolls: 1,
      edge: 0,
      guard: 0,
      counter: 2,
      countdown: 3,
    },
  },
  /** Wounds are taken one by one, but for few strikes. */
  eventWounds: 1,
  roll: { successes: 3, progress: 2, strike: 3, charge: 1, wounds: 1 },
  /** Dice in a roll: two in three succeed, which gives the 3 successes. */
  rollDice: 4.5,
  targets: 1,
  round: 3,
  units: { allies: 2, side: 3, enemies: 4, everyone: 7 },
  /** Units of a group that are under a named condition. */
  unitsWithCondition: 1,
};

/** 4 Taken off at the very end, for each category of adversity from the weakest to the strongest. */
export const CATEGORIES = { common: 0, subBoss: 1, boss: 2, majorBoss: 3 };
/** 4 Each turn a round after the first makes the category this much lower. */
export const CATEGORY_STEP_FOR_TURN = 1;
/** 4 The discount stops here on a card that takes no turn and has no use limit. */
export const LEAST_FREE_CARD = 1;
/** 4 and 1 Cards that take no turn. */
export const FREE_CARDS = ["extra", "boost", "reaction"];

/** 1 Advice from this share of the gains on. */
export const MUCH_DRAWBACK = 0.5;
