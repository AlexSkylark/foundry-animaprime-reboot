/**
 * The window of a goal (docs/visual-identity.md, G27). The GM has its numbers and switches in it; everybody else reads,
 * and of a goal of the enemies no more than the percentage.
 */
import { sideOnSheet } from "../documents/units.mjs";
import { goalAfterAchievement } from "../rules/goals.mjs";
import { mayReadNumbers } from "./actor-view.mjs";
import { GOAL_CONTENT, GOAL_COUNTS } from "./goal-parts.mjs";
import { SmallSheet, partAt } from "./small-sheet.mjs";

export class GoalSheet extends SmallSheet {
  /** The build may rename classes, and Foundry makes element ids and hook names from this. */
  static name = "GoalSheet";

  static DEFAULT_OPTIONS = {
    actions: { stepCount: GoalSheet.#stepCount, toggleCompleted: GoalSheet.#toggleCompleted },
  };

  static PARTS = {
    layout: partAt("goal-layout", { root: true }),
    header: partAt("small-header"),
    progress: partAt("goal-progress"),
    state: partAt("goal-state"),
    controls: partAt("goal-controls"),
  };

  /** A goal has no padlock: it is the GM's. @inheritDoc */
  get isEditable() {
    return super.isEditable && game.user.isGM;
  }

  /** @inheritDoc */
  _describeParts() {
    const { actor, isEditing } = this;
    const { img, system } = actor;
    return this._describe(GOAL_CONTENT, {
      ...{ name: this.title, img, system, isEditing },
      stored: system._source,
      side: sideOnSheet(actor),
      isInPack: Boolean(actor.pack),
      isSecret: !mayReadNumbers(actor),
      mayChange: this.isEditable,
    });
  }

  static #stepCount(_event, target) {
    this._step(GOAL_COUNTS[target.dataset.kind], target);
  }

  /** The GM completes it by hand as an achievement would, or opens it again. */
  static #toggleCompleted() {
    this._change(() => {
      const goal = this.actor.system._source;
      const system = goal.completed ? { completed: false } : goalAfterAchievement(goal, { completed: true });
      return { system };
    });
  }
}
