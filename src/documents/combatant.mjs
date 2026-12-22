export class AnimaPrimeCombatant extends foundry.documents.Combatant {
  /** All wounds taken count like the mark (rules-spec §8). @inheritDoc */
  get isDefeated() {
    return super.isDefeated || Boolean(this.actor?.system.isDefeated);
  }

  /** The name of a unit whose token is hidden is not for players, characters aside (rules-spec §4). @inheritDoc */
  get visible() {
    const isKnown = this.isOwner || this.actor?.type === "character" || !this.token?.hidden;
    return super.visible && isKnown;
  }
}
