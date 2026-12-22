export class AnimaPrimeCombatant extends foundry.documents.Combatant {
  /** All wounds taken count like the mark, so a unit that is healed can act again by itself. @inheritDoc */
  get isDefeated() {
    const { health, isDefeated } = this.actor?.system ?? {};
    return super.isDefeated || Boolean(isDefeated && health.max > 0);
  }

  /** The name of a unit whose token is hidden is not for players, characters aside (rules-spec §4). @inheritDoc */
  get visible() {
    const isKnown = this.isOwner || this.actor?.type === "character" || !this.token?.hidden;
    return super.visible && isKnown;
  }
}
