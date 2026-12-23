import { actingId, choosingSide, takeTurnBlocker, turnKey } from "../rules/turn-order.mjs";
import { isSure } from "./sure.mjs";
import { turnUnits, unitById, unitOfCombatant, waitingIn } from "./units.mjs";

/** Where a combatant that has not acted stands: characters and vehicles of the friendly side, allies, the others, goals. */
function groupOf(unit) {
  if (!unit || unit.role === "goal") return 3;
  if (unit.side === "hostile") return 2;
  return unit.role === "ally" ? 1 : 0;
}

/** Those who have acted come first, in the order of their last turns, so the acting one stands after all before it. */
function compareIn({ acted }) {
  const placeOf = (unit) => {
    const place = unit ? acted.lastIndexOf(unit.id) : -1;
    return place < 0 ? acted.length + groupOf(unit) : place;
  };
  return (a, b) => placeOf(unitOfCombatant(a)) - placeOf(unitOfCombatant(b)) || (a.id > b.id ? 1 : -1);
}

/**
 * A fight. Its state is in `system`, and only the queries of src/net/fight.mjs change it. Foundry's own `round` and `turn`
 * follow it, for its tracker, the marker on the acting token and the durations of effects.
 */
export class AnimaPrimeCombat extends foundry.documents.Combat {
  /**
   * Asks the GM's client, tells the user why not, and answers null then. Filled by the entry point.
   * @type {(query: string, data: object) => Promise<object|null>}
   */
  static ask = async () => null;

  /** The unit whose turn it is, or null. */
  get actingUnit() {
    if (!this.system.hasBegun) return null;
    const id = actingId(this.system.turn, turnUnits(this));
    return id && this.findUnit(id);
  }

  /** The side that has to choose who goes; null before the fight, during a turn, and when only the round is left to end. */
  get choosingSide() {
    return this.system.hasBegun ? choosingSide(this.system.turn, turnUnits(this)) : null;
  }

  /** @param {string} id  @returns {import("./units.mjs").Unit|null} */
  findUnit(id) {
    for (const combatant of this.combatants) {
      const unit = unitOfCombatant(combatant);
      if (unit?.id === id) return unit;
    }
    return null;
  }

  /** The units that may take the turn now, by id. */
  get unitsToGo() {
    if (!this.system.hasBegun) return [];
    const units = turnUnits(this);
    return units.map(({ id }) => id).filter((id) => !takeTurnBlocker(this.system.turn, units, id));
  }

  /**
   * Whose turn it is in a state of this fight, and what tells that turn from the others in the round (`key`) and from all
   * others (`mark`). Null between turns.
   * @param {{ round: number, turn: import("../rules/turn-order.mjs").TurnState }} [state]
   */
  turnOf({ round, turn } = this.system) {
    const key = turnKey(turn);
    return key && { unit: turn.acting, key, mark: `${this.id} ${round} ${key}` };
  }

  /**
   * What Foundry's `round` and `turn` must be for a state.
   * @param {{ round: number, turn: import("../rules/turn-order.mjs").TurnState }} state
   * @returns {{ round: number, turn: number|null }}
   */
  mirrorOf({ round, turn }) {
    const order = this.combatants.contents.sort(compareIn(turn));
    const place = order.findIndex((one) => !one.hidden && unitOfCombatant(one)?.id === turn.acting);
    return { round, turn: place < 0 ? null : place };
  }

  /** Whether Foundry's numbers are those of the record. Any player can write others, until `settleFight` puts them right. */
  get isInStep() {
    const { round, turn } = this.mirrorOf(this.system);
    return this._source.round === round && (this._source.turn ?? null) === turn;
  }

  /* -------------------------------------------- */
  /*  Foundry's order                             */
  /* -------------------------------------------- */

  /** Foundry calls it without `this`. @override */
  _sortCombatants(a, b) {
    return compareIn(a.parent.system.turn)(a, b);
  }

  /** Foundry sorts when combatants change, but here the order changes with the turn. @inheritDoc */
  prepareDerivedData() {
    super.prepareDerivedData();
    this.turns?.sort(this._sortCombatants);
  }

  /** The numbers whose turn events have happened. */
  #told;

  /**
   * Foundry goes through every turn since the numbers before, and ends the effects whose time is over. Not for numbers that
   * are not true, nor on the way back from them. @override
   */
  async _manageTurnEvents() {
    this.#told ??= { ...this.previous };
    if (!this.isInStep) return;
    this.previous = this.#told;
    this.#told = this.current;
    await super._manageTurnEvents();
  }

  /** For the sound "next up". Who is next is not known before a side has chosen. @override */
  get nextCombatant() {
    return null;
  }

  /* -------------------------------------------- */
  /*  Foundry's controls                          */
  /* -------------------------------------------- */

  /** Asks for a change of this fight, as this user sees it now. */
  #ask(query) {
    return this.constructor.ask(query, { combat: this.uuid, step: this.system.step });
  }

  /** @override */
  async startCombat() {
    if (await this.#ask("startFight")) this._playCombatSound("startEncounter");
    return this;
  }

  /** The turn ends, and with the last one the round. @override */
  async nextTurn() {
    await this.#ask("endTurn");
    return this;
  }

  /** The turn is cancelled. @override */
  async previousTurn() {
    await this.#ask("cancelTurn");
    return this;
  }

  /** Whether there is a turn of this round for a GM to go back over (Q70), or forward to again. */
  get canGoBack() {
    return this.system.turn.acted.length - 1 in this.system.states;
  }
  get canGoForward() {
    return this.system.turn.acted.length + 1 in this.system.states;
  }

  /** The unit whose turn comes again with one step forward; null when it is gone, or there is none. */
  get nextUnit() {
    const next = this.system.states[this.system.turn.acted.length + 1];
    return next ? unitById(next.unit) : null;
  }

  /** Whether this user may go forward: a GM, or who owns the unit of that turn. */
  get canRedo() {
    return this.canGoForward && (game.user.isGM || Boolean(this.nextUnit?.actor.isOwner));
  }

  /** One turn back, for a GM. */
  goBack() {
    return this.#ask("goBack");
  }

  /** The turn that was gone back over, or cancelled, is there again: for whom `canRedo` is true. */
  goForward() {
    return this.#ask("goForward");
  }

  /** @override */
  async nextRound() {
    await this.#ask("nextRound");
    return this;
  }

  /** A round cannot be taken back. @override */
  async previousRound() {
    ui.notifications.warn("ANIMAPRIME.Turn.NoWayBack", { localize: true, console: false });
    return this;
  }

  /** @override */
  async endCombat() {
    const count = waitingIn(this).length;
    const waiting = count ? `<p>${game.i18n.localize("ANIMAPRIME.Turn.CardsWait", { count })}</p>` : "";
    const question = {
      window: { icon: "fa-solid fa-xmark", title: "ANIMAPRIME.Tracker.Step.endCombat" },
      content: `<p>${game.i18n.localize("ANIMAPRIME.Turn.EndFight")}</p>${waiting}`,
      yes: "ANIMAPRIME.Tracker.Step.endCombat",
      modal: true,
    };
    if (await isSure(question)) await this.#ask("endFight");
    return this;
  }

  /** There is no initiative in this game. @override */
  async rollInitiative() {
    return this;
  }
}
