/**
 * Item data models. See the note at the top of actor-models.mjs.
 * Old shapes are repaired on load by migrations.mjs.
 */
import { ACTION_TYPES } from "../config/constants.mjs";
import { parseRollNotation } from "../rules/dice.mjs";
import { GAIN } from "../rules/maneuver.mjs";
import { TARGET_SIDES } from "../rules/targets.mjs";
import { TRIGGER_IDS } from "../rules/triggers.mjs";
import {
  migrateAchievement,
  migrateAction,
  migrateBoost,
  migrateManeuver,
  migrateResistance,
  migrateSkill,
  migrateStrike,
} from "./migrations.mjs";

const { TypeDataModel } = foundry.abstract;
const { AnyField, ArrayField, BooleanField, NumberField, SchemaField, SetField, StringField } = foundry.data.fields;

const count = (initial = 0, options = {}) =>
  new NumberField({ required: true, nullable: false, integer: true, min: 0, initial, ...options });
const text = (initial = "") => new StringField({ required: true, blank: true, initial });

/* -------------------------------------------- */
/*  Traits                                      */
/* -------------------------------------------- */

export class SkillModel extends TypeDataModel {
  static defineSchema() {
    return { rating: count(3) };
  }

  static migrateData(source, options) {
    return super.migrateData(migrateSkill(source), options);
  }
}

export class ResistanceModel extends TypeDataModel {
  static defineSchema() {
    return { rating: count(1) };
  }

  static migrateData(source, options) {
    return super.migrateData(migrateResistance(source), options);
  }
}

/* -------------------------------------------- */
/*  Actions                                     */
/* -------------------------------------------- */

/** Blocks as they are, damaged ones too: src/scripting/validate.mjs refuses what cannot run, and nothing repairs it silently. */
const blocks = () => new ArrayField(new AnyField());

/**
 * What the GM says about the recommended cost: src/scripting/README.md, "The recommended cost". It names no choices on
 * purpose: the calculation passes over a word it does not know, and such a word must neither make a card invalid nor be
 * lost. Words stay as they were written, spaces too: a correction names its line by them.
 */
function costingSchema() {
  const word = (initial = "") => new StringField({ required: true, blank: true, trim: false, initial });
  /** Null for what the GM left open. */
  const open = () => new StringField({ required: true, nullable: true, blank: false, trim: false, initial: null });
  const number = (options) => new NumberField({ required: true, nullable: true, initial: null, ...options });
  return {
    /** What the script does not say. */
    added: new ArrayField(
      new SchemaField({
        effect: word(),
        amount: number(),
        who: word("target"),
        as: word("gain"),
        everyTarget: new BooleanField({ initial: false }),
        often: open(),
        note: word(),
      }),
    ),
    /** What was read wrong. One that fits no line any more stays, and the GM is told. */
    corrected: new ArrayField(new SchemaField({ line: word(), amount: number(), as: open(), often: open() })),
    /** Enhancements and limitations that hold. */
    ticked: new ArrayField(word()),
    /** How often the moment of a reaction comes. */
    moment: word("often"),
    /** How many targets, for a card that does not say. */
    targets: number({ integer: true, min: 1 }),
  };
}

const isOwn = () => new BooleanField({ required: true, nullable: true, initial: null });

/** Fields every action card has. */
function actionSchema() {
  return {
    description: text(),
    additionalEffect: text(),
    /**
     * Whose words a box of a card with automation holds: true for somebody's own, false for those of the automation, which
     * are stored again with each change. Null while nobody has said: see `isOwnText` in src/apps/card-text.mjs.
     */
    ownText: new SchemaField({ effect: isOwn(), additionalEffect: isOwn() }),
    /** Charge dice spent to use the action. */
    cost: count(0),
    /**
     * Whether the GM has set the cost. False: it is the recommended one, stored again with each change of the card. Null, on
     * a card from before: whichever of the two it looks like.
     */
    ownCost: isOwn(),
    /** Basic actions are granted to every unit and listed apart from the unit's own. */
    basic: new BooleanField({ initial: false }),
    /** How often a unit may use the card. Without a number, as often as it likes. A tool for the GM: rules-spec §7. */
    useLimit: new SchemaField({
      times: new NumberField({ required: true, nullable: true, integer: true, min: 1, initial: null }),
      per: new StringField({
        required: true,
        blank: false,
        choices: {
          turn: "ANIMAPRIME.UseLimit.turn",
          round: "ANIMAPRIME.UseLimit.round",
          fight: "ANIMAPRIME.UseLimit.fight",
        },
        initial: "fight",
      }),
    }),
    /**
     * The card can be aimed at the knocked out, and its healing brings them back (rules-spec §8). Only a GM can write it:
     * see system.json.
     */
    raisesFallen: new BooleanField({ initial: false }),
    /**
     * What the card does by itself (ADR-0005), in the format of src/scripting. An update replaces a slot as a whole. Only a
     * GM can write it: see system.json. Read `_source`, which is exactly what is stored.
     */
    script: new SchemaField({
      version: new NumberField({ required: true, nullable: false, integer: true, initial: 1 }),
      requirements: blocks(),
      before: blocks(),
      after: blocks(),
    }),
    /** Advice about the cost, for the GM. Only a GM can write it: see system.json. Hidden from players, but not secret. */
    costing: new SchemaField(costingSchema()),
    /** Scripts of the legacy system, as they were. They do nothing; WP-053 turns them into `script`. */
    scriptValidations: text(),
    scriptBeforeResolve: text(),
    scriptAfterResolve: text(),
  };
}

class ActionModel extends TypeDataModel {
  static defineSchema() {
    return actionSchema();
  }

  static migrateData(source, options) {
    return super.migrateData(migrateAction(source), options);
  }

  get hasScripts() {
    const { requirements, before, after } = this.script;
    return requirements.length + before.length + after.length > 0;
  }
}

/**
 * What makes a card fire by itself (rules-spec §7), of those without a roll and without a card of its own to go with. Blank:
 * it is used by hand. Only a GM can write it: see system.json.
 */
const fires = () =>
  new StringField({
    ...{ required: true, blank: true, initial: "" },
    choices: Object.fromEntries(TRIGGER_IDS.map((id) => [id, `ANIMAPRIME.Fires.${id}`])),
  });

/**
 * Whose side the target is on, seen from the unit that uses the card (rules-spec §4). An achievement is on a goal, and a
 * boost has the targets of the action it goes with, so those two have none.
 */
const targetSide = () =>
  new StringField({
    ...{ required: true, blank: false, initial: "any" },
    choices: Object.fromEntries(TARGET_SIDES.map((id) => [id, `ANIMAPRIME.TargetSide.${id}`])),
  });

/** Actions that roll dice. */
class RolledActionModel extends ActionModel {
  /**
   * The `roll` field as numbers. Throws when the text is not a valid notation.
   * @returns {{ dice: number, modifier: number }}
   */
  get parsedRoll() {
    return parseRollNotation(this.roll);
  }
}

export class ManeuverModel extends RolledActionModel {
  static defineSchema() {
    const face = (initial) =>
      new NumberField({ required: true, nullable: false, integer: true, choices: Object.values(GAIN), initial });
    return {
      ...actionSchema(),
      /**
       * This card is the basic maneuver, the only one with styles (rules-spec §3). `basic` does not say so, nor the name.
       * Set on one card of each basic pack, and copied with it. Only a GM can write it: see system.json.
       */
      basicManeuver: new BooleanField({ initial: false }),
      /** Roll notation, e.g. "6d". Parsed by rules/dice.mjs#parseRollNotation. */
      roll: text("4d"),
      targetSide: targetSide(),
      gain: new SchemaField({
        r1: face(GAIN.FAIL),
        r2: face(GAIN.FAIL),
        r3: face(GAIN.STRIKE),
        r4: face(GAIN.STRIKE),
        r5: face(GAIN.STRIKE),
        r6: face(GAIN.CHARGE),
      }),
    };
  }

  static migrateData(source, options) {
    return super.migrateData(migrateManeuver(source), options);
  }

  /** The gain table keyed by die face, as rules/maneuver.mjs expects it. */
  get gainTable() {
    const { r1, r2, r3, r4, r5, r6 } = this.gain;
    return { 1: r1, 2: r2, 3: r3, 4: r4, 5: r5, 6: r6 };
  }
}

export class StrikeModel extends RolledActionModel {
  static defineSchema() {
    return {
      ...actionSchema(),
      /** Roll notation, e.g. "2d+1". */
      roll: text("1d"),
      /** Strike Dice Limit: most strike dice that may be added to the roll. */
      sdl: count(3),
      /** Maximum number of targets; 99 means "all". */
      targets: count(1, { min: 1 }),
      targetSide: targetSide(),
      /** `short` is the owner's own zone, `long` the adjacent ones and beyond. Shown to the players; blocks nothing. */
      range: new StringField({
        required: true,
        blank: false,
        choices: { short: "ANIMAPRIME.Range.short", long: "ANIMAPRIME.Range.long" },
        initial: "short",
      }),
      /** Free-text damage type(s); matched against the target's resistance names. */
      damage: text("physical"),
    };
  }

  static migrateData(source, options) {
    return super.migrateData(migrateStrike(source), options);
  }
}

export class AchievementModel extends RolledActionModel {
  static defineSchema() {
    return { ...actionSchema(), effect: text(), roll: text("1d"), sdl: count(4) };
  }

  static migrateData(source, options) {
    return super.migrateData(migrateAchievement(source), options);
  }
}

export class PowerModel extends ActionModel {
  static defineSchema() {
    return { ...actionSchema(), effect: text(), key: text(), targetSide: targetSide(), fires: fires() };
  }
}

export class BoostModel extends ActionModel {
  static defineSchema() {
    return {
      ...actionSchema(),
      effect: text(),
      /** Action types this boost may enhance. Empty means any. */
      actionTypes: new SetField(new StringField({ choices: ACTION_TYPES })),
    };
  }

  static migrateData(source, options) {
    return super.migrateData(migrateBoost(source), options);
  }
}

export class ReactionModel extends ActionModel {
  static defineSchema() {
    return { ...actionSchema(), effect: text(), trigger: text(), targetSide: targetSide(), fires: fires() };
  }
}

export class ExtraModel extends ActionModel {
  static defineSchema() {
    return { ...actionSchema(), effect: text(), targetSide: targetSide(), fires: fires() };
  }
}

export const itemModels = {
  skill: SkillModel,
  resistance: ResistanceModel,
  maneuver: ManeuverModel,
  strike: StrikeModel,
  achievement: AchievementModel,
  power: PowerModel,
  boost: BoostModel,
  reaction: ReactionModel,
  extra: ExtraModel,
};
