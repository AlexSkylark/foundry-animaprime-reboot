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
const json = (initial) => new StringField({ required: true, blank: false, initial });
const id = () => new StringField({ required: true, blank: false });
/** Left out of the data when there is none. */
const optional = (options) => new StringField({ required: false, blank: false, initial: undefined, ...options });
const numbered = (entry) =>
  new TypedObjectField(new SchemaField(entry), { validateKey: (key) => /^[1-9]\d{0,8}$/.test(key) });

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
        joined: new ArrayField(id()),
        extra: new ArrayField(id()),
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
      /**
       * What happened in this round, for cancelling a turn and going back to one, and all dice of it, which come again:
       * `Entry` in src/net/turn-log.mjs and `KnownCard` in rules/known-dice.mjs. By running number, so that a card sends its
       * own entry and not the whole round. Nothing in it is a secret: every die was on a card.
       */
      timeline: numbered({
        card: id(),
        steps: json("[]"),
        late: new BooleanField({ required: false, initial: undefined }),
        write: optional(),
        mark: optional({ choices: ["start", "end", "cancel", "resume"] }),
        turn: optional(),
      }),
      rolls: numbered({
        ...{ unit: id(), item: id(), rolls: json("{}") },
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
