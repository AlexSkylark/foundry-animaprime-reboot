/**
 * What a fight remembers: the round and turn order of rules/turn-order.mjs, and how often limited cards were used. Players
 * cannot write any of it, unlike Foundry's own `round` and `turn`, which are only a mirror (ADR-0008).
 *
 * Units are named by the `id` of src/documents/units.mjs, not by combatant: one that is taken out and put back has a new
 * combatant and would act twice.
 */
const { TypeDataModel } = foundry.abstract;
const { ArrayField, BooleanField, NumberField, SchemaField, StringField, TypedObjectField } = foundry.data.fields;

const count = () => new NumberField({ required: true, nullable: false, integer: true, min: 0, initial: 0 });
/** Text, for Foundry would take the paths and numbers in it for its own. */
const json = () => new StringField({ required: true, blank: false, initial: "{}" });
const id = () => new StringField({ required: true, blank: false });
const open = { required: true, nullable: true, initial: null };
/** Not `max`: Foundry would lower the number without a word. */
const changed = (min) => new NumberField({ ...open, integer: true, min, validate: (value) => value <= 99 });
const said = () => new StringField({ ...open, blank: false });
const keyed = (keys, entry) => new TypedObjectField(new SchemaField(entry), { validateKey: (key) => keys.test(key) });

/** What a GM changed on a card for one use: src/documents/once.mjs. Null for what is as on the card. */
export const changeFields = () => ({
  ...{ cost: changed(0), roll: said(), sdl: changed(0), targets: changed(1) },
  ...{ damage: said(), range: said(), targetSide: said(), gain: said(), raisesFallen: new BooleanField(open) },
});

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
        joined: new ArrayField(id()),
        lost: new ArrayField(id()),
        more: new ArrayField(id()),
      }),
      /** Who takes part: the `Roster` of rules/roster.mjs. */
      members: new ArrayField(id()),
      tokens: new ArrayField(new SchemaField({ token: id(), unit: id() })),
      entered: new ArrayField(id()),
      /** Each use of a card with a limit, see `CardUse` in rules/use-limits.mjs. */
      uses: new ArrayField(new SchemaField({ item: id(), round: count(), turn: id() })),
      /** The cards that took the action of a turn in this round: `TurnAction` in rules/turn-actions.mjs. */
      actions: new ArrayField(new SchemaField({ turn: id(), card: id() })),
      /** One for each unit that has a boost armed: `ArmedBoost` in src/net/turn-gate.mjs. */
      boosts: new ArrayField(new SchemaField({ id: id(), unit: id(), item: id(), charge: count(), round: count() })),
      /** What a GM changed on cards for their next use alone. */
      once: new ArrayField(new SchemaField({ item: id(), ...changeFields() })),
      /**
       * The round as it was after each number of turns, to go back and forward: `StoredState` in rules/turn-states.mjs. Then
       * the ids of the cards made since the last of them, and the dice of the round, which come again when a turn is
       * cancelled: `KnownCard` in rules/known-dice.mjs. Nothing in it is a secret: every die was on a card.
       */
      states: keyed(/^\d{1,4}$/, {
        unit: new StringField({ required: true, blank: true, initial: "" }),
        changes: json(),
      }),
      cards: new ArrayField(id()),
      dice: keyed(/^[a-zA-Z0-9]{16}$/, {
        ...{ unit: id(), item: id(), rolls: json() },
        card: new StringField({ required: true, blank: true, initial: "" }),
      }),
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
