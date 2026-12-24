/**
 * Chat card data models, one for each kind of card (ADR-0007). A card holds uuids, what the roll fixed and what came of
 * it: no copy of a document, no HTML. Only the GM's client writes them (ADR-0008).
 *
 * Every client receives every message whole, whispers included. So nothing secret may ever become a field here: no
 * defense, difficulty or total needed, and no exact health.
 *
 * Shapes only grow: a new field has an initial value that means what cards without it meant. Anything else needs a
 * `migrateData`, for messages live as long as the world.
 */
import { ACTION_TYPES } from "../config/constants.mjs";
import { CONDITIONS } from "../rules/conditions.mjs";
import { MAX_LISTED_DICE, MAX_POOL_DICE } from "../rules/dice.mjs";
import { LUCK_OUTCOMES } from "../rules/luck.mjs";
import { GAIN, MANEUVER_DICE, MANEUVER_STYLES } from "../rules/maneuver.mjs";
import { SKILL_DIFFICULTIES } from "../rules/skill.mjs";
import { TRIGGER_IDS } from "../rules/triggers.mjs";
import {
  ACHIEVEMENT_DICE,
  GIVEN,
  LONGEST_NOTES,
  MOST_NOTES,
  MOST_SCRIPT_ROLLS,
  MOST_TARGETS,
  SKIPPED,
  STRIKE_DICE,
  readAchievement,
  readManeuver,
  readStrike,
} from "./roll-record.mjs";

const { TypeDataModel } = foundry.abstract;
const {
  ArrayField,
  BooleanField,
  DocumentUUIDField,
  FilePathField,
  ForeignDocumentField,
  NumberField,
  SchemaField,
  StringField,
  TypedObjectField,
} = foundry.data.fields;

/** Limits against damaged or malicious messages, all far above anything in play. What exceeds them is refused. */
const MOST_AMOUNT = 10_000_000;

// Not `max`: Foundry would lower the number or shorten the list without a word, and the record would no longer be true.
const atMost = (most) => (value) => Math.abs(value) <= most;
const integer = (options) =>
  new NumberField({
    required: true,
    nullable: false,
    integer: true,
    initial: 0,
    validate: atMost(MOST_AMOUNT),
    ...options,
  });
const listOf = (element, most, options) =>
  new ArrayField(element, { validate: (list) => list.length <= most, ...options });
const count = () => integer({ min: 0 });
/** Left out of the data when it is 0, which keeps messages small. */
const optional = (options) => integer({ required: false, initial: undefined, ...options });
const flag = () => new BooleanField({ initial: false });
const text = () => new StringField({ required: true, blank: true, initial: "" });
const choice = (choices, initial) => new StringField({ required: true, blank: false, choices, initial });
const faces = () => listOf(integer({ min: 1, max: 6, initial: 1 }), MAX_POOL_DICE);
/** How many dice of each kind; those with none are left out. */
const diceCounts = (kinds) =>
  new TypedObjectField(count(), {
    validateKey: (key) => kinds.includes(key),
    validate: (counts) => Object.values(counts).reduce((sum, dice) => sum + dice, 0) <= MAX_LISTED_DICE,
  });
/** How many of them were not rolled. */
const unrolled = () => optional({ min: 0, validate: atMost(MAX_POOL_DICE) });

/**
 * `choosing`: the charge is paid and the script ran as far as it does before the roll; the card waits for the player to
 * choose dice. `pending`: it waits for a reroll or the commit, and has changed nothing but what the roll cost. A boost is
 * `pending` while it is armed, `committed` once it is used, and `cancelled` when it is taken back or lost.
 */
export const CARD_STATES = /** @type {const} */ (["choosing", "pending", "committed", "cancelled"]);

/** The world actor of a linked token. It finds the being when that token is gone; a copy is gone with its token. */
const worldActor = () => new DocumentUUIDField({ required: false, nullable: false, initial: undefined });

/**
 * A being the card is about: the uuid of its token, and its name in case the being is gone. The name is empty when players
 * did not see the being: `nameOnCard` tells who may read it.
 */
const being = () => ({ unit: new DocumentUUIDField(), actor: worldActor(), name: text() });

/** Why the commit gave this being nothing of the outcome. Missing when it did. */
const skipped = () => new StringField({ required: false, choices: SKIPPED, initial: undefined });

class CardModel extends TypeDataModel {
  static defineSchema() {
    return {
      state: choice(CARD_STATES, "pending"),
      /** Who asked for it. The author of the message is the GM whose client made it. */
      user: new ForeignDocumentField(foundry.documents.BaseUser, { idOnly: true }),
      /** The acting unit: the uuid of its token, or of its actor when it acts without one. */
      unit: new DocumentUUIDField(),
      actor: worldActor(),
    };
  }
}

const lengthOf = (notes) => notes.reduce((sum, { text: words }) => sum + words.length, 0);

/** A card that was played. Its texts are read from it when shown; the name is kept in case it is deleted. */
const played = () => ({ item: new DocumentUUIDField(), name: text() });

class PlayedCardModel extends CardModel {
  static defineSchema() {
    return {
      ...super.defineSchema(),
      ...played(),
      img: new FilePathField({ categories: ["IMAGE"] }),
      /** How often it was rolled again. */
      rerolls: count(),
    };
  }
}

class ActionCardModel extends PlayedCardModel {
  static defineSchema() {
    return {
      ...super.defineSchema(),
      /** Charge dice paid, for a refund. The dice paid are those of the pool. */
      charge: count(),
      /** The card could bring back the knocked out, so its roll counts for them too. Missing when it could not. */
      raisesFallen: new BooleanField({ required: false, initial: undefined }),
      /** The boost it was played with. `scripted` as below, for the boost's own part. */
      boost: new SchemaField(
        { ...played(), scripted: new BooleanField({ required: false, initial: undefined }) },
        { nullable: true, initial: null },
      ),
      /** What the GM changed on the card for this use: src/documents/once.mjs. Missing when nothing was. */
      once: new SchemaField(
        {
          cost: optional({ min: 0 }),
          roll: new StringField({ required: false, blank: false, initial: undefined }),
          sdl: optional({ min: 0 }),
          targets: optional({ min: 1 }),
        },
        { required: false, initial: undefined },
      ),
      /** The script has something to do once the result is applied. Missing when it has not. */
      scripted: new BooleanField({ required: false, initial: undefined }),
      /**
       * Everybody aimed at: until the dice are chosen, and of a maneuver with a script also after, for the maneuver itself
       * knows only the target of its style.
       */
      aimed: listOf(new SchemaField(being()), MOST_TARGETS),
      /** What the script gave the roll, a number for each target. null once it is rolled, for then it is in the record. */
      given: new SchemaField(Object.fromEntries(GIVEN.map((id) => [id, listOf(integer(), MOST_TARGETS)])), {
        nullable: true,
        initial: null,
      }),
      /** What the script says; `target` is a place among those aimed at. */
      notes: listOf(
        new SchemaField({
          text: text(),
          target: integer({ nullable: true, min: 0, initial: null }),
        }),
        MOST_NOTES,
        { validate: (notes) => notes.length <= MOST_NOTES && lengthOf(notes) <= LONGEST_NOTES },
      ),
      /** Dice the script rolled for itself. */
      scriptDice: listOf(
        new SchemaField({
          sides: integer({ min: 1, initial: 6 }),
          faces: listOf(integer({ min: 1, initial: 1 }), MAX_POOL_DICE),
        }),
        MOST_SCRIPT_ROLLS,
      ),
    };
  }
}

export class SkillCardModel extends PlayedCardModel {
  static defineSchema() {
    return {
      ...super.defineSchema(),
      help: flag(),
      difficulty: integer({ choices: Object.values(SKILL_DIFFICULTIES), initial: SKILL_DIFFICULTIES.regular }),
      faces: faces(),
      outcome: choice(["failure", "partial", "success", "critical"], "failure"),
    };
  }
}

/** One die and what it says. It was not played from a card, waits for nothing and changes nothing. */
export class LuckCardModel extends CardModel {
  static defineSchema() {
    return {
      ...super.defineSchema(),
      face: integer({ min: 1, max: 6, initial: 1 }),
      outcome: choice(LUCK_OUTCOMES, "negative"),
    };
  }
}

export class ManeuverCardModel extends ActionCardModel {
  static defineSchema() {
    return {
      ...super.defineSchema(),
      style: choice(MANEUVER_STYLES, "regular"),
      /** Of the styles that need one. `hampering` is for a goal. */
      target: new SchemaField({ ...being(), hampering: flag(), skipped: skipped() }, { nullable: true, initial: null }),
      /** The one who rolled: only what it gains. */
      skipped: skipped(),
      /** The gain table, faces 1 to 6. */
      gain: listOf(integer({ choices: Object.values(GAIN) }), 6, { initial: () => Array(6).fill(GAIN.FAIL) }),
      /** How many successes dazed takes, 0 without it. */
      dazed: count(),
      pool: diceCounts(MANEUVER_DICE),
      faces: faces(),
      outcome: new SchemaField({ strike: count(), charge: count() }),
    };
  }

  /** As the rules answered at the roll, one for each roll, for scripts and for the commit. */
  get outcomes() {
    return [readManeuver(this)];
  }
}

export class StrikeCardModel extends ActionCardModel {
  static defineSchema() {
    return {
      ...super.defineSchema(),
      targets: listOf(
        new SchemaField({
          ...being(),
          /** Its defense was secret at the roll, so what would give it away is for the GM only. */
          secret: new BooleanField({ initial: true }),
          pool: diceCounts(STRIKE_DICE),
          /** Dice of the pool that were not rolled: the last ones to a resistance, those before them to guard dice. */
          resisted: unrolled(),
          guarded: unrolled(),
          /** The damage type chosen for this target, when it is another than the card's. Empty: none. */
          damage: new StringField({ required: false, blank: true, initial: undefined }),
          faces: faces(),
          modifier: optional({ min: 0 }),
          scale: new NumberField({ required: true, nullable: false, positive: true, initial: 1 }),
          /** How many successes weakened takes. */
          weakened: optional({ min: 0 }),
          /** From scripts, if it hits. Only while it may be rolled again: see `settleStrike`. */
          extraWounds: optional({ min: 0 }),
          /** What conditions added to the target's defense. Only while it may be rolled again: see `settleStrike`. */
          defenseChange: optional(),
          skipped: skipped(),
          outcome: new SchemaField({ wounds: optional({ min: 0 }), threatGain: optional({ min: 0 }) }),
        }),
        MOST_TARGETS,
      ),
    };
  }

  /** Read these, not `targets[i].outcome`: numbers that are 0 are missing there. */
  get outcomes() {
    return this.targets.map(readStrike);
  }
}

export class AchievementCardModel extends ActionCardModel {
  static defineSchema() {
    return {
      ...super.defineSchema(),
      target: new SchemaField({
        ...being(),
        pool: diceCounts(ACHIEVEMENT_DICE),
        faces: faces(),
        modifier: count(),
        hampering: flag(),
        skipped: skipped(),
        outcome: new SchemaField({ completed: flag(), progressDelta: integer() }),
      }),
    };
  }

  get outcomes() {
    return [readAchievement(this.target)];
  }
}

/** Actions without a roll: powers, boosts, reactions and extras. */
export class ActionCardWithoutRollModel extends ActionCardModel {
  static defineSchema() {
    return {
      ...super.defineSchema(),
      actionType: choice(ACTION_TYPES, "power"),
      /** What set it off, of a card that fired by itself. Missing when somebody used it. */
      fired: new StringField({ required: false, choices: TRIGGER_IDS, initial: undefined }),
      targets: listOf(new SchemaField(being()), MOST_TARGETS),
    };
  }

  get outcomes() {
    return [];
  }
}

/** What the conditions of a unit did at the start of its turn. */
export class ConditionCardModel extends CardModel {
  static defineSchema() {
    return {
      ...super.defineSchema(),
      conditions: listOf(
        new SchemaField({
          id: choice(
            CONDITIONS.map(({ id }) => id),
            "doomed",
          ),
          /** null when it does not roll. */
          face: new NumberField({ required: true, nullable: true, integer: true, min: 1, max: 6, initial: null }),
          ended: flag(),
          threatGain: count(),
        }),
        CONDITIONS.length,
      ),
    };
  }
}

export const chatModels = {
  skill: SkillCardModel,
  luck: LuckCardModel,
  maneuver: ManeuverCardModel,
  strike: StrikeCardModel,
  achievement: AchievementCardModel,
  action: ActionCardWithoutRollModel,
  condition: ConditionCardModel,
};
