/**
 * Actor data models. They replace the legacy template.json (deprecated since
 * Foundry 14.352) and are the single definition of what is stored on an actor.
 * Field names are kept from the legacy system so existing worlds load as they
 * are; see docs/legacy-analysis.md §3 for the mapping and what was dropped.
 */
import { effectiveDefense } from "../rules/strike.mjs";
import { migrateCharacter, migrateUnit, migrateVehicle } from "./migrations.mjs";

const { TypeDataModel } = foundry.abstract;
const { BooleanField, NumberField, SchemaField, StringField } = foundry.data.fields;

const count = (initial = 0, options = {}) =>
  new NumberField({ required: true, nullable: false, integer: true, min: 0, initial, ...options });
const text = () => new StringField({ required: true, blank: true, initial: "" });

/** Fields shared by every actor that fights. */
function unitSchema() {
  return {
    /** `value` counts wounds TAKEN; the unit is defeated when it reaches `max`. */
    health: new SchemaField({ value: count(0), max: count(2) }),
    defense: count(5),
    /** Each step doubles (or halves) strike successes against a unit of another scale. */
    powerScale: new NumberField({ required: true, nullable: false, integer: true, initial: 0 }),
    strikeDice: count(0),
    chargeDice: count(0),
    threatDice: count(0),
    reroll: count(0),
    /** When true, the owning player may edit the sheet; otherwise only the GM can. */
    enableEdit: new BooleanField({ initial: false }),
  };
}

class UnitModel extends TypeDataModel {
  static defineSchema() {
    return unitSchema();
  }

  static migrateData(source, options) {
    return super.migrateData(migrateUnit(source), options);
  }

  /** What a strike has to beat: `defense` plus what the unit's conditions add. */
  get effectiveDefense() {
    return effectiveDefense(this.defense, { shielded: this.parent.statuses.has("shielded") });
  }

  /** Wounds the unit can still take. */
  get woundsRemaining() {
    return Math.max(0, this.health.max - this.health.value);
  }

  get isDefeated() {
    return this.health.value >= this.health.max;
  }
}

export class CharacterModel extends UnitModel {
  static defineSchema() {
    const trait = () => new SchemaField({ name: text() });
    return {
      ...unitSchema(),
      /** Focus dice ("action dice" in the legacy data). */
      actionDice: count(0),
      actionDiceMax: count(2),
      race: text(),
      concept: text(),
      passion: text(),
      profession: text(),
      background: text(),
      exp: count(0),
      expFragment: count(0),
      traits: new SchemaField({ trait1: trait(), trait2: trait(), trait3: trait() }),
    };
  }

  static migrateData(source, options) {
    return super.migrateData(migrateCharacter(source), options);
  }
}

export class AdversityModel extends UnitModel {}

export class AllyModel extends UnitModel {}

export class VehicleModel extends UnitModel {
  static defineSchema() {
    return { ...unitSchema(), chargeDiceMax: count(10) };
  }

  static migrateData(source, options) {
    return super.migrateData(migrateVehicle(source), options);
  }
}

export class GoalModel extends TypeDataModel {
  static defineSchema() {
    return {
      difficulty: count(0),
      progressDice: count(0),
      /** Whether completing it leaves it open, to be completed again. */
      repeatable: new BooleanField({ initial: false }),
      /** It is no target until the GM sets this back to false. Set on its own only when the goal is not repeatable. */
      completed: new BooleanField({ initial: false }),
      /** Times it was completed while repeatable. */
      completions: count(0),
      looming: new BooleanField({ initial: false }),
      /** Rounds left before a looming goal expires; 0 means it is not counting down. Stands still while completed. */
      loomingTurns: count(0),
    };
  }

  /** Progress as a whole percentage of difficulty, as shown to players for hostile goals. */
  get progressPercent() {
    return this.difficulty > 0 ? Math.floor((this.progressDice / this.difficulty) * 100) : 0;
  }
}

export const actorModels = {
  character: CharacterModel,
  adversity: AdversityModel,
  ally: AllyModel,
  vehicle: VehicleModel,
  goal: GoalModel,
};

/** Attributes offered for token bars and as trackable values. */
export const trackableAttributes = {
  character: { bar: ["health"], value: ["defense", "actionDice", "strikeDice", "chargeDice", "threatDice"] },
  adversity: { bar: ["health"], value: ["defense", "strikeDice", "chargeDice", "threatDice"] },
  ally: { bar: ["health"], value: ["defense", "strikeDice", "chargeDice", "threatDice"] },
  vehicle: { bar: ["health"], value: ["defense", "strikeDice", "chargeDice", "threatDice"] },
  goal: { bar: [], value: ["difficulty", "progressDice", "loomingTurns"] },
};
