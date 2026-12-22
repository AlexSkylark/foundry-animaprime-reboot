/**
 * Item data models. See the note at the top of actor-models.mjs.
 *
 * The legacy data stored most numbers as strings ("3"), spelled one field two
 * ways (`aditionalEffect` / `additionalEffect`) and encoded gain tables with
 * "fail". `migrateData` normalises all of that on load.
 */
import { ACTION_TYPES } from "../config/constants.mjs";
import { GAIN } from "../rules/maneuver.mjs";

const { TypeDataModel } = foundry.abstract;
const { BooleanField, NumberField, SchemaField, SetField, StringField } = foundry.data.fields;

const count = (initial = 0, options = {}) =>
  new NumberField({ required: true, nullable: false, integer: true, min: 0, initial, ...options });
const text = (initial = "") => new StringField({ required: true, blank: true, initial });

const toInt = (value, fallback) => {
  const n = Number.parseInt(value, 10);
  return Number.isFinite(n) ? n : fallback;
};

/** Coerces legacy string/null numbers in place. */
function migrateNumbers(source, defaults) {
  for (const [key, fallback] of Object.entries(defaults)) {
    if (key in source && typeof source[key] !== "number") source[key] = toInt(source[key], fallback);
  }
}

/* -------------------------------------------- */
/*  Traits                                      */
/* -------------------------------------------- */

export class SkillModel extends TypeDataModel {
  static defineSchema() {
    return { rating: count(3) };
  }

  static migrateData(source) {
    migrateNumbers(source, { rating: 3 });
    return super.migrateData(source);
  }
}

export class ResistanceModel extends TypeDataModel {
  static defineSchema() {
    return { rating: count(1) };
  }

  static migrateData(source) {
    migrateNumbers(source, { rating: 1 });
    return super.migrateData(source);
  }
}

/* -------------------------------------------- */
/*  Actions                                     */
/* -------------------------------------------- */

/** Fields every action card has. */
function actionSchema() {
  return {
    description: text(),
    additionalEffect: text(),
    /** Charge dice spent to use the action. */
    cost: count(0),
    /** Basic actions are granted to every unit and listed apart from the unit's own. */
    basic: new BooleanField({ initial: false }),
    /**
     * Action scripts, stored verbatim from the legacy system. Their format and
     * execution model are being redesigned: docs/adr/0005-action-scripts.md.
     */
    scriptValidations: text(),
    scriptBeforeResolve: text(),
    scriptAfterResolve: text(),
  };
}

class ActionModel extends TypeDataModel {
  static defineSchema() {
    return actionSchema();
  }

  static migrateData(source) {
    if ("aditionalEffect" in source) {
      if (!source.additionalEffect) source.additionalEffect = source.aditionalEffect ?? "";
      delete source.aditionalEffect;
    }
    for (const key of ["description", "effect", "trigger", "key"]) {
      if (source[key] === "-") source[key] = "";
    }
    migrateNumbers(source, { cost: 0 });
    return super.migrateData(source);
  }

  get hasScripts() {
    return Boolean(this.scriptValidations || this.scriptBeforeResolve || this.scriptAfterResolve);
  }
}

export class ManeuverModel extends ActionModel {
  static defineSchema() {
    const face = (initial) =>
      new NumberField({ required: true, nullable: false, integer: true, choices: Object.values(GAIN), initial });
    return {
      ...actionSchema(),
      /** Roll notation, e.g. "6d". Parsed by rules/dice.mjs#parseRollNotation. */
      roll: text("4d"),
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

  static migrateData(source) {
    if (source.gain && typeof source.gain === "object") {
      for (const key of Object.keys(source.gain)) {
        if (typeof source.gain[key] !== "number") source.gain[key] = toInt(source.gain[key], GAIN.FAIL);
      }
    }
    return super.migrateData(source);
  }

  /** The gain table keyed by die face, as rules/maneuver.mjs expects it. */
  get gainTable() {
    const { r1, r2, r3, r4, r5, r6 } = this.gain;
    return { 1: r1, 2: r2, 3: r3, 4: r4, 5: r5, 6: r6 };
  }
}

export class StrikeModel extends ActionModel {
  static defineSchema() {
    return {
      ...actionSchema(),
      /** Roll notation, e.g. "2d+1". */
      roll: text("1d"),
      /** Strike Dice Limit: most strike dice that may be added to the roll. */
      sdl: count(3),
      /** Maximum number of targets; 99 means "all". */
      targets: count(1, { min: 1 }),
      range: count(0),
      /** Free-text damage type(s); matched against the target's resistance names. */
      damage: text("physical"),
    };
  }

  static migrateData(source) {
    migrateNumbers(source, { sdl: 3, targets: 1, range: 0 });
    return super.migrateData(source);
  }
}

export class AchievementModel extends ActionModel {
  static defineSchema() {
    return { ...actionSchema(), effect: text(), roll: text("1d"), sdl: count(4) };
  }

  static migrateData(source) {
    migrateNumbers(source, { sdl: 4 });
    return super.migrateData(source);
  }
}

export class PowerModel extends ActionModel {
  static defineSchema() {
    return { ...actionSchema(), effect: text(), key: text() };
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

  static migrateData(source) {
    if (typeof source.actionTypes === "string") {
      source.actionTypes = source.actionTypes
        .split(",")
        .map((s) => s.trim().toLowerCase())
        .filter((s) => ACTION_TYPES.includes(s));
    }
    return super.migrateData(source);
  }
}

export class ReactionModel extends ActionModel {
  static defineSchema() {
    return { ...actionSchema(), effect: text(), trigger: text() };
  }
}

export class ExtraModel extends ActionModel {
  static defineSchema() {
    return { ...actionSchema(), effect: text() };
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
