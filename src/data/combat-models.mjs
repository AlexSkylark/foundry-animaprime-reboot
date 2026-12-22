/**
 * What a fight remembers: the round and turn order of rules/turn-order.mjs, and how often limited cards were used. Players
 * cannot write any of it, unlike Foundry's own `round` and `turn`, which are only a mirror (ADR-0008).
 *
 * Units are named by the `id` of src/documents/units.mjs, not by combatant: one that is taken out and put back has a new
 * combatant and would act twice.
 */
const { TypeDataModel } = foundry.abstract;
const { ArrayField, NumberField, SchemaField, StringField } = foundry.data.fields;

const count = () => new NumberField({ required: true, nullable: false, integer: true, min: 0, initial: 0 });
const id = () => new StringField({ required: true, blank: false });

export class FightModel extends TypeDataModel {
  static defineSchema() {
    return {
      /** 0 until the fight begins. */
      round: count(),
      /** The `TurnState` of rules/turn-order.mjs, whole. */
      turn: new SchemaField({
        side: new StringField({ required: true, blank: false, choices: ["friendly", "hostile"], initial: "friendly" }),
        acting: new StringField({ required: true, nullable: true, blank: false, initial: null }),
        acted: new ArrayField(id()),
        started: new ArrayField(id()),
      }),
      /**
       * The units that take part. Only a GM lets one in or takes one out. A player can add and delete the combatants of
       * their own units, and make a token stand for another being: none of that gives a second turn or frees from the first.
       */
      members: new ArrayField(id()),
      /** Each use of a card with a limit, see `CardUse` in rules/use-limits.mjs. */
      uses: new ArrayField(new SchemaField({ item: id(), round: count(), turn: id() })),
      /**
       * The request that last changed the turn order. A repeat of it is recognised, and one made while looking at an older
       * state is refused.
       */
      step: new StringField({ required: true, blank: true, initial: "" }),
    };
  }

  get hasBegun() {
    return this.round > 0;
  }
}

/** Foundry creates combats without a type. */
export const combatModels = { base: FightModel };
